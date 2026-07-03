import { Router } from 'express'
import { requireRole, verifyToken } from '../middleware/authMiddleware.js'
import { Appointment } from '../models/Appointment.js'
import { Doctor } from '../models/Doctor.js'
import { Prescription } from '../models/Prescription.js'
import { sendPostVisitSummaryEmail } from '../services/emailService.js'
import { generatePostVisitSummary } from '../services/postVisitSummaryService.js'
import { getDateRange, normalizeDateOnly } from '../utils/schedule.js'

const doctorRouter = Router()

doctorRouter.use(verifyToken)
doctorRouter.use(requireRole('doctor'))

function serializeAppointment(appointment) {
  return {
    id: appointment._id,
    patient: appointment.patient
      ? {
          id: appointment.patient._id,
          name: appointment.patient.name,
          email: appointment.patient.email,
          role: appointment.patient.role,
        }
      : null,
    doctor: appointment.doctor
      ? {
          id: appointment.doctor._id,
          specialisation: appointment.doctor.specialisation,
          user: appointment.doctor.user
            ? {
                id: appointment.doctor.user._id,
                name: appointment.doctor.user.name,
                email: appointment.doctor.user.email,
                role: appointment.doctor.user.role,
              }
            : null,
        }
      : null,
    date: appointment.date,
    timeSlot: appointment.timeSlot,
    status: appointment.status,
    preVisitSummary: appointment.preVisitSummary,
    postVisitSummary: appointment.postVisitSummary,
    postVisitSummaryDetails: appointment.postVisitSummaryDetails || null,
    doctorNotes: appointment.doctorNotes,
    prescriptionDetails: appointment.prescriptionDetails || [],
    symptoms: appointment.symptoms,
    symptomSummary: appointment.symptomSummary
      ? {
          urgencyLevel: appointment.symptomSummary.urgencyLevel,
          chiefComplaint: appointment.symptomSummary.chiefComplaint,
          suggestedQuestions: appointment.symptomSummary.suggestedQuestions,
          analyzedAt: appointment.symptomSummary.analyzedAt,
        }
      : null,
    manualReviewRequired: appointment.manualReviewRequired,
    symptomAnalysisError: appointment.symptomAnalysisError,
    postVisitManualReviewRequired: appointment.postVisitManualReviewRequired,
    postVisitAnalysisError: appointment.postVisitAnalysisError,
    createdAt: appointment.createdAt,
    updatedAt: appointment.updatedAt,
  }
}

function normalizePrescriptionDetails(prescriptionDetails) {
  if (!Array.isArray(prescriptionDetails)) {
    return []
  }

  return prescriptionDetails
    .map((entry) => ({
      name: String(entry.name || '').trim(),
      dosage: String(entry.dosage || '').trim(),
      frequency: String(entry.frequency || '').trim(),
      duration: String(entry.duration || '').trim(),
      instructions: String(entry.instructions || '').trim(),
    }))
    .filter((entry) => entry.name || entry.dosage || entry.frequency || entry.duration || entry.instructions)
}

doctorRouter.get('/upcoming-appointments', async (req, res) => {
  try {
    const doctorProfile = await Doctor.findOne({ user: req.user._id })

    if (!doctorProfile) {
      return res.status(404).json({ message: 'Doctor profile not found' })
    }

    const today = normalizeDateOnly(new Date())
    const { start } = getDateRange(today)

    const appointments = await Appointment.find({
      doctor: doctorProfile._id,
      date: { $gte: start },
      status: 'scheduled',
    })
      .populate({ path: 'patient', select: 'name email role' })
      .populate({ path: 'doctor', populate: { path: 'user', select: 'name email role' } })
      .sort({ date: 1, timeSlot: 1 })

    return res.json({ appointments: appointments.map(serializeAppointment) })
  } catch (error) {
    return res.status(500).json({ message: 'Failed to fetch upcoming appointments', error: error.message })
  }
})

doctorRouter.post('/appointments/:appointmentId/post-visit', async (req, res) => {
  try {
    const { appointmentId } = req.params
    const { doctorNotes, prescriptionDetails } = req.body

    if (!doctorNotes || !String(doctorNotes).trim()) {
      return res.status(400).json({ message: 'doctorNotes are required' })
    }

    const doctorProfile = await Doctor.findOne({ user: req.user._id })

    if (!doctorProfile) {
      return res.status(404).json({ message: 'Doctor profile not found' })
    }

    const appointment = await Appointment.findOne({
      _id: appointmentId,
      doctor: doctorProfile._id,
    })
      .populate({ path: 'patient', select: 'name email role' })
      .populate({ path: 'doctor', populate: { path: 'user', select: 'name email role' } })

    if (!appointment) {
      return res.status(404).json({ message: 'Appointment not found' })
    }

    if (appointment.status !== 'scheduled') {
      return res.status(409).json({ message: 'Only scheduled appointments can be updated' })
    }

    const normalizedPrescriptionDetails = normalizePrescriptionDetails(prescriptionDetails)

    await Prescription.findOneAndUpdate(
      { appointment: appointment._id },
      {
        appointment: appointment._id,
        medications: normalizedPrescriptionDetails,
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    )

    let summaryPayload = null
    let postVisitManualReviewRequired = false
    let postVisitAnalysisError = ''

    try {
      summaryPayload = await generatePostVisitSummary({
        doctorNotes,
        prescriptionDetails: normalizedPrescriptionDetails,
      })
    } catch (summaryError) {
      postVisitManualReviewRequired = true
      postVisitAnalysisError = summaryError.message
    }

    appointment.doctorNotes = String(doctorNotes).trim()
    appointment.prescriptionDetails = normalizedPrescriptionDetails
    appointment.status = 'completed'
    appointment.postVisitManualReviewRequired = postVisitManualReviewRequired
    appointment.postVisitAnalysisError = postVisitAnalysisError

    if (summaryPayload) {
      appointment.postVisitSummary = summaryPayload.patientFriendlySummary
      appointment.postVisitSummaryDetails = {
        patientFriendlySummary: summaryPayload.patientFriendlySummary,
        medicationSchedule: summaryPayload.medicationSchedule,
        followUpSteps: summaryPayload.followUpSteps,
        analyzedAt: new Date(summaryPayload.analyzedAt),
      }
    }

    await appointment.save()

    const populatedAppointment = await Appointment.findById(appointment._id)
      .populate({ path: 'patient', select: 'name email role' })
      .populate({ path: 'doctor', populate: { path: 'user', select: 'name email role' } })

    const prescription = await Prescription.findOne({ appointment: appointment._id })

    if (summaryPayload) {
      // Dummy email — logged, not actually sent. Non-fatal if it fails.
      sendPostVisitSummaryEmail({
        patient: populatedAppointment.patient,
        appointment: populatedAppointment,
      }).catch((emailError) => {
        console.error('Failed to send post-visit summary email:', emailError.message)
      })
    }

    return res.json({
      message: summaryPayload
        ? 'Visit notes saved and patient summary generated'
        : 'Visit notes saved. Manual review required because the summary could not be generated.',
      appointment: serializeAppointment(populatedAppointment),
      prescription: prescription
        ? {
            id: prescription._id,
            appointment: prescription.appointment,
            medications: prescription.medications,
          }
        : null,
      summaryGenerated: Boolean(summaryPayload),
      manualReviewRequired: postVisitManualReviewRequired,
      analysisError: postVisitAnalysisError,
    })
  } catch (error) {
    return res.status(500).json({ message: 'Failed to save post-visit notes', error: error.message })
  }
})

export { doctorRouter }