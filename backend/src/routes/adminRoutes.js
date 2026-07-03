import bcrypt from 'bcryptjs'
import { Router } from 'express'
import { requireRole, verifyToken } from '../middleware/authMiddleware.js'
import { Appointment } from '../models/Appointment.js'
import { Doctor } from '../models/Doctor.js'
import { Leave } from '../models/Leave.js'
import { User } from '../models/User.js'
import { sendLeaveConflictEmail } from '../services/emailService.js'
import { getDateRange, normalizeDateOnly } from '../utils/schedule.js'

const adminRouter = Router()

adminRouter.use(verifyToken)
adminRouter.use(requireRole('admin'))

function normalizeWorkingHours(workingHours) {
  if (!Array.isArray(workingHours)) {
    return []
  }

  return workingHours
    .map((entry) => ({
      dayOfWeek: String(entry.dayOfWeek || '').toLowerCase(),
      startTime: String(entry.startTime || '').trim(),
      endTime: String(entry.endTime || '').trim(),
    }))
    .filter((entry) => entry.dayOfWeek && entry.startTime && entry.endTime)
}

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
    createdAt: appointment.createdAt,
    updatedAt: appointment.updatedAt,
  }
}

adminRouter.get('/doctors', async (_req, res) => {
  try {
    const doctors = await Doctor.find().populate('user').sort({ createdAt: -1 })

    return res.json({ doctors: doctors.map(serializeDoctor) })
  } catch (error) {
    return res.status(500).json({ message: 'Failed to fetch doctors', error: error.message })
  }
})

adminRouter.post('/doctors', async (req, res) => {
  try {
    const { name, email, password, specialisation, workingHours, slotDuration } = req.body

    if (!name || !email || !password || !specialisation || !slotDuration) {
      return res.status(400).json({
        message: 'name, email, password, specialisation, and slotDuration are required',
      })
    }

    const normalizedEmail = String(email).toLowerCase().trim()
    const existingUser = await User.findOne({ email: normalizedEmail })

    if (existingUser) {
      return res.status(409).json({ message: 'A user with this email already exists' })
    }

    const hashedPassword = await bcrypt.hash(String(password), 10)

    const user = await User.create({
      name: String(name).trim(),
      email: normalizedEmail,
      password: hashedPassword,
      role: 'doctor',
    })

    const doctor = await Doctor.create({
      user: user._id,
      specialisation: String(specialisation).trim(),
      workingHours: normalizeWorkingHours(workingHours),
      slotDuration: Number(slotDuration),
    })

    const populatedDoctor = await Doctor.findById(doctor._id).populate('user')

    return res.status(201).json({
      message: 'Doctor profile created',
      doctor: serializeDoctor(populatedDoctor),
    })
  } catch (error) {
    return res.status(500).json({ message: 'Failed to create doctor', error: error.message })
  }
})

adminRouter.put('/doctors/:doctorId', async (req, res) => {
  try {
    const { doctorId } = req.params
    const { name, email, specialisation, workingHours, slotDuration } = req.body

    const doctor = await Doctor.findById(doctorId).populate('user')

    if (!doctor) {
      return res.status(404).json({ message: 'Doctor profile not found' })
    }

    if (typeof name === 'string' && name.trim()) {
      doctor.user.name = name.trim()
    }

    if (typeof email === 'string' && email.trim()) {
      const normalizedEmail = email.toLowerCase().trim()
      const emailOwner = await User.findOne({ email: normalizedEmail, _id: { $ne: doctor.user._id } })

      if (emailOwner) {
        return res.status(409).json({ message: 'Another user already uses this email' })
      }

      doctor.user.email = normalizedEmail
    }

    if (doctor.user.isModified('name') || doctor.user.isModified('email')) {
      await doctor.user.save()
    }

    if (typeof specialisation === 'string' && specialisation.trim()) {
      doctor.specialisation = specialisation.trim()
    }

    if (Array.isArray(workingHours)) {
      doctor.workingHours = normalizeWorkingHours(workingHours)
    }

    if (slotDuration !== undefined) {
      doctor.slotDuration = Number(slotDuration)
    }

    await doctor.save()

    const updatedDoctor = await Doctor.findById(doctor._id).populate('user')

    return res.json({
      message: 'Doctor profile updated',
      doctor: serializeDoctor(updatedDoctor),
    })
  } catch (error) {
    return res.status(500).json({ message: 'Failed to update doctor', error: error.message })
  }
})

adminRouter.delete('/doctors/:doctorId', async (req, res) => {
  try {
    const { doctorId } = req.params

    const doctor = await Doctor.findById(doctorId)

    if (!doctor) {
      return res.status(404).json({ message: 'Doctor profile not found' })
    }

    const linkedUserId = doctor.user

    // FIX: the previous version deleted the Doctor + User but left behind
    // orphaned Leave documents (pointing at a doctorId that no longer
    // exists) and left any still-scheduled Appointments pointing at a
    // doctor who no longer exists in the system (they'd populate as
    // doctor: null on the frontend, permanently "ghost" bookings nobody
    // could act on). Clean both up: cancel their scheduled appointments
    // and remove their leave records before deleting the profile.
    await Appointment.updateMany(
      { doctor: doctorId, status: 'scheduled' },
      { $set: { status: 'cancelled' } },
    )
    await Leave.deleteMany({ doctor: doctorId })
    await Doctor.deleteOne({ _id: doctorId })
    await User.deleteOne({ _id: linkedUserId })

    return res.json({ message: 'Doctor profile deleted' })
  } catch (error) {
    return res.status(500).json({ message: 'Failed to delete doctor', error: error.message })
  }
})

adminRouter.post('/doctors/:doctorId/leaves', async (req, res) => {
  try {
    const { doctorId } = req.params
    const { startDate, endDate, reason } = req.body

    if (!startDate || !endDate) {
      return res.status(400).json({ message: 'startDate and endDate are required' })
    }

    const doctor = await Doctor.findById(doctorId).populate('user')

    if (!doctor) {
      return res.status(404).json({ message: 'Doctor profile not found' })
    }

    const leave = await Leave.create({
      doctor: doctor._id,
      startDate: normalizeDateOnly(startDate),
      endDate: normalizeDateOnly(endDate),
      reason: reason || '',
    })

    const startRange = normalizeDateOnly(startDate)
    const endRange = getDateRange(endDate).end

    const affectedAppointments = await Appointment.find({
      doctor: doctor._id,
      status: 'scheduled',
      date: {
        $gte: startRange,
        $lt: endRange,
      },
    })
      .populate({
        path: 'patient',
        select: 'name email role',
      })
      .populate({
        path: 'doctor',
        populate: {
          path: 'user',
          select: 'name email role',
        },
      })
      .sort({ date: 1, timeSlot: 1 })

    // Notify each affected patient (dummy email — logged, not actually sent).
    // Failures here are non-fatal: the leave itself is already saved and
    // the admin still sees the affected list in the response either way.
    await Promise.all(
      affectedAppointments.map((appointment) =>
        sendLeaveConflictEmail({
          patient: appointment.patient,
          doctorName: doctor.user?.name,
          appointment,
          leave,
        }).catch((emailError) => {
          console.error('Failed to send leave conflict email:', emailError.message)
        }),
      ),
    )

    return res.status(201).json({
      message: 'Leave marked',
      leave: {
        id: leave._id,
        doctor: doctor._id,
        startDate: leave.startDate,
        endDate: leave.endDate,
        reason: leave.reason,
      },
      affectedAppointments: affectedAppointments.map(serializeAppointment),
    })
  } catch (error) {
    return res.status(500).json({ message: 'Failed to mark leave', error: error.message })
  }
})

export { adminRouter }