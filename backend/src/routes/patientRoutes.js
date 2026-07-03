import { Router } from 'express'
import { requireRole, verifyToken } from '../middleware/authMiddleware.js'
import { Appointment } from '../models/Appointment.js'
import { Doctor } from '../models/Doctor.js'
import { Leave } from '../models/Leave.js'
import { sendBookingConfirmationEmail, sendCancellationEmail, sendRescheduleEmail } from '../services/emailService.js'
import { syncAppointmentGoogleCalendars } from '../services/googleCalendarService.js'
import { generateSymptomSummary } from '../services/symptomSummaryService.js'
import {
    generateSlots,
    getDateRange,
    getDayName,
    normalizeDateOnly,
} from '../utils/schedule.js'

const patientRouter = Router()

patientRouter.use(verifyToken)
patientRouter.use(requireRole('patient'))

function serializeDoctor(doctor) {
  return {
    id: doctor._id,
    specialisation: doctor.specialisation,
    workingHours: doctor.workingHours,
    slotDuration: doctor.slotDuration,
    user: doctor.user
      ? {
          id: doctor.user._id,
          name: doctor.user.name,
          email: doctor.user.email,
          role: doctor.user.role,
        }
      : null,
    createdAt: doctor.createdAt,
    updatedAt: doctor.updatedAt,
  }
}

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
    createdAt: appointment.createdAt,
    updatedAt: appointment.updatedAt,
  }
}

async function getAvailabilityForDoctor(doctorId, dateValue, excludedAppointmentId = null) {
  const date = normalizeDateOnly(dateValue)
  const { start, end } = getDateRange(date)
  const dayName = getDayName(date)

  const doctor = await Doctor.findById(doctorId).populate('user')

  if (!doctor) {
    return null
  }

  const matchingWorkingHours = doctor.workingHours.filter(
    (entry) => entry.dayOfWeek === dayName,
  )

  const overlappingLeaves = await Leave.find({
    doctor: doctor._id,
    startDate: { $lte: end },
    endDate: { $gte: start },
  }).sort({ startDate: 1 })

  const bookedAppointments = await Appointment.find({
    doctor: doctor._id,
    date: { $gte: start, $lt: end },
    status: 'scheduled',
    ...(excludedAppointmentId ? { _id: { $ne: excludedAppointmentId } } : {}),
  }).select('timeSlot')

  const bookedSlotSet = new Set(bookedAppointments.map((appointment) => appointment.timeSlot))
  const availableSlots =
    overlappingLeaves.length > 0
      ? []
      : generateSlots(matchingWorkingHours, doctor.slotDuration).filter(
          (slot) => !bookedSlotSet.has(slot),
        )

  return {
    doctor,
    date,
    leaves: overlappingLeaves,
    availableSlots,
    bookedSlots: Array.from(bookedSlotSet),
  }
}

patientRouter.post('/symptom-summary', async (req, res) => {
  try {
    const { symptoms } = req.body

    const summary = await generateSymptomSummary(symptoms)

    return res.json({
      summary,
    })
  } catch (error) {
    return res.status(502).json({
      message: 'Unable to generate symptom summary',
      error: error.message,
    })
  }
})

patientRouter.get('/doctors/search', async (req, res) => {
  try {
    const specialisation = String(req.query.specialisation || '').trim()
    const query = specialisation
      ? {
          specialisation: {
            $regex: specialisation,
            $options: 'i',
          },
        }
      : {}

    const doctors = await Doctor.find(query).populate('user').sort({ createdAt: -1 })

    return res.json({ doctors: doctors.map(serializeDoctor) })
  } catch (error) {
    return res.status(500).json({ message: 'Failed to search doctors', error: error.message })
  }
})

patientRouter.get('/doctors/:doctorId/available-slots', async (req, res) => {
  try {
    const { doctorId } = req.params
    const { date } = req.query

    if (!date) {
      return res.status(400).json({ message: 'date is required' })
    }

    const availability = await getAvailabilityForDoctor(doctorId, date)

    if (!availability) {
      return res.status(404).json({ message: 'Doctor not found' })
    }

    return res.json({
      doctor: serializeDoctor(availability.doctor),
      date: availability.date,
      isOnLeave: availability.leaves.length > 0,
      leaves: availability.leaves.map((leave) => ({
        id: leave._id,
        startDate: leave.startDate,
        endDate: leave.endDate,
        reason: leave.reason,
      })),
      availableSlots: availability.availableSlots,
      bookedSlots: availability.bookedSlots,
    })
  } catch (error) {
    return res.status(500).json({ message: 'Failed to fetch available slots', error: error.message })
  }
})

patientRouter.post('/appointments/book', async (req, res) => {
  try {
    const { doctorId, date, timeSlot, preVisitSummary, symptoms, symptomSummary } = req.body

    if (!doctorId || !date || !timeSlot) {
      return res.status(400).json({ message: 'doctorId, date, and timeSlot are required' })
    }

    const availability = await getAvailabilityForDoctor(doctorId, date)

    if (!availability) {
      return res.status(404).json({ message: 'Doctor not found' })
    }

    if (availability.leaves.length > 0) {
      return res.status(409).json({ message: 'Doctor is on leave for this date' })
    }

    if (!availability.availableSlots.includes(String(timeSlot))) {
      return res.status(409).json({ message: 'Selected slot is not available' })
    }

    const normalizedDate = normalizeDateOnly(date)

    let analyzedSymptomSummary = null
    let manualReviewRequired = false
    let symptomAnalysisError = ''

    if (symptoms && String(symptoms).trim()) {
      if (symptomSummary && typeof symptomSummary === 'object') {
        analyzedSymptomSummary = {
          urgencyLevel: symptomSummary.urgencyLevel,
          chiefComplaint: symptomSummary.chiefComplaint,
          suggestedQuestions: Array.isArray(symptomSummary.suggestedQuestions)
            ? symptomSummary.suggestedQuestions.slice(0, 3)
            : [],
          analyzedAt: new Date(),
        }
      } else {
        try {
          const summary = await generateSymptomSummary(symptoms)
          analyzedSymptomSummary = {
            urgencyLevel: summary.urgencyLevel,
            chiefComplaint: summary.chiefComplaint,
            suggestedQuestions: summary.suggestedQuestions,
            analyzedAt: new Date(summary.analyzedAt),
          }
        } catch (analysisError) {
          manualReviewRequired = true
          symptomAnalysisError = analysisError.message
        }
      }
    }

    try {
      const appointment = await Appointment.create({
        patient: req.user._id,
        doctor: availability.doctor._id,
        date: normalizedDate,
        timeSlot: String(timeSlot),
        status: 'scheduled',
        preVisitSummary: preVisitSummary || '',
        postVisitSummary: '',
        symptoms: String(symptoms || '').trim(),
        symptomSummary: analyzedSymptomSummary || undefined,
        manualReviewRequired,
        symptomAnalysisError,
      })

      await syncAppointmentGoogleCalendars({ appointmentId: appointment._id, action: 'create' })

      const populatedAppointment = await Appointment.findById(appointment._id)
        .populate({ path: 'patient', select: 'name email role' })
        .populate({ path: 'doctor', populate: { path: 'user', select: 'name email role' } })

      // Dummy email — logged, not actually sent. Non-fatal if it fails.
      sendBookingConfirmationEmail({
        patient: populatedAppointment.patient,
        doctor: populatedAppointment.doctor,
        appointment: populatedAppointment,
      }).catch((emailError) => {
        console.error('Failed to send booking confirmation email:', emailError.message)
      })

      return res.status(201).json({
        message: 'Appointment booked',
        appointment: serializeAppointment(populatedAppointment),
      })
    } catch (error) {
      if (error?.code === 11000) {
        return res.status(409).json({ message: 'That slot was just booked by another patient' })
      }

      throw error
    }
  } catch (error) {
    return res.status(500).json({ message: 'Failed to book appointment', error: error.message })
  }
})

patientRouter.put('/appointments/:appointmentId/reschedule', async (req, res) => {
  try {
    const { appointmentId } = req.params
    const { date, timeSlot } = req.body

    if (!date || !timeSlot) {
      return res.status(400).json({ message: 'date and timeSlot are required' })
    }

    const appointment = await Appointment.findOne({
      _id: appointmentId,
      patient: req.user._id,
      status: 'scheduled',
    }).populate({ path: 'doctor', populate: { path: 'user', select: 'name email role googleCalendar' } })

    if (!appointment) {
      return res.status(404).json({ message: 'Appointment not found' })
    }

    const availability = await getAvailabilityForDoctor(appointment.doctor._id, date, appointment._id)

    if (!availability) {
      return res.status(404).json({ message: 'Doctor not found' })
    }

    if (availability.leaves.length > 0) {
      return res.status(409).json({ message: 'Doctor is on leave for this date' })
    }

    if (!availability.availableSlots.includes(String(timeSlot))) {
      return res.status(409).json({ message: 'Selected slot is not available' })
    }

    appointment.date = normalizeDateOnly(date)
    appointment.timeSlot = String(timeSlot)
    await appointment.save()

    await syncAppointmentGoogleCalendars({ appointmentId: appointment._id, action: 'update' })

    const populatedAppointment = await Appointment.findById(appointment._id)
      .populate({ path: 'patient', select: 'name email role' })
      .populate({ path: 'doctor', populate: { path: 'user', select: 'name email role' } })

    // Dummy email — logged, not actually sent. Non-fatal if it fails.
    sendRescheduleEmail({
      patient: populatedAppointment.patient,
      doctor: populatedAppointment.doctor,
      appointment: populatedAppointment,
    }).catch((emailError) => {
      console.error('Failed to send reschedule email:', emailError.message)
    })

    return res.json({
      message: 'Appointment rescheduled',
      appointment: serializeAppointment(populatedAppointment),
    })
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ message: 'That slot was just booked by another patient' })
    }

    return res.status(500).json({ message: 'Failed to reschedule appointment', error: error.message })
  }
})

patientRouter.post('/appointments/:appointmentId/cancel', async (req, res) => {
  try {
    const { appointmentId } = req.params

    const appointment = await Appointment.findOne({
      _id: appointmentId,
      patient: req.user._id,
      status: 'scheduled',
    })
      .populate({ path: 'patient', select: 'name email role' })
      .populate({ path: 'doctor', populate: { path: 'user', select: 'name email role' } })

    if (!appointment) {
      return res.status(404).json({ message: 'Appointment not found' })
    }

    appointment.status = 'cancelled'
    await appointment.save()

    await syncAppointmentGoogleCalendars({ appointmentId: appointment._id, action: 'delete' })

    // Dummy email — logged, not actually sent. Non-fatal if it fails.
    sendCancellationEmail({
      patient: appointment.patient,
      doctor: appointment.doctor,
      appointment,
    }).catch((emailError) => {
      console.error('Failed to send cancellation email:', emailError.message)
    })

    return res.json({
      message: 'Appointment cancelled',
      appointment: serializeAppointment(appointment),
    })
  } catch (error) {
    return res.status(500).json({ message: 'Failed to cancel appointment', error: error.message })
  }
})

export { getAvailabilityForDoctor, patientRouter }