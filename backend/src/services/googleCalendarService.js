import jwt from 'jsonwebtoken'
import { google } from 'googleapis'
import { Appointment } from '../models/Appointment.js'
import { User } from '../models/User.js'

const GOOGLE_SCOPES = ['https://www.googleapis.com/auth/calendar.events']

function getRedirectUri() {
  const redirectUri = process.env.GOOGLE_REDIRECT_URI

  if (!redirectUri) {
    throw new Error('GOOGLE_REDIRECT_URI is not set')
  }

  return redirectUri
}

function getClientId() {
  const clientId = process.env.GOOGLE_CLIENT_ID

  if (!clientId) {
    throw new Error('GOOGLE_CLIENT_ID is not set')
  }

  return clientId
}

function getClientSecret() {
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET

  if (!clientSecret) {
    throw new Error('GOOGLE_CLIENT_SECRET is not set')
  }

  return clientSecret
}

function getFrontendUrl() {
  return process.env.FRONTEND_URL || process.env.CLIENT_ORIGIN || 'http://localhost:5173'
}

function getTimeZone() {
  return process.env.GOOGLE_CALENDAR_TIME_ZONE || 'UTC'
}

function getOAuthClient() {
  return new google.auth.OAuth2(getClientId(), getClientSecret(), getRedirectUri())
}

function getOAuthState(userId) {
  return jwt.sign({ userId }, process.env.JWT_SECRET, { expiresIn: '10m' })
}

function verifyOAuthState(state) {
  const payload = jwt.verify(state, process.env.JWT_SECRET)
  return payload.userId
}

function buildDateTimeRange(dateValue, timeSlot, durationMinutes) {
  const [hoursString, minutesString] = String(timeSlot).split(':')
  const start = new Date(dateValue)
  start.setUTCHours(Number(hoursString), Number(minutesString), 0, 0)

  const end = new Date(start.getTime() + durationMinutes * 60000)

  return {
    start: {
      dateTime: start.toISOString(),
      timeZone: getTimeZone(),
    },
    end: {
      dateTime: end.toISOString(),
      timeZone: getTimeZone(),
    },
  }
}

function buildCalendarEvent({ appointment, audience }) {
  const otherPartyName =
    audience === 'patient'
      ? `Dr. ${appointment.doctor?.user?.name || appointment.doctor?.specialisation || 'Doctor'}`
      : appointment.patient?.name || 'Patient'

  const details = [
    `Appointment ID: ${appointment._id}`,
    `Date: ${new Date(appointment.date).toISOString().slice(0, 10)}`,
    `Time: ${appointment.timeSlot}`,
    appointment.preVisitSummary ? `Pre-visit summary: ${appointment.preVisitSummary}` : '',
    appointment.symptoms ? `Symptoms: ${appointment.symptoms}` : '',
    appointment.doctorNotes ? `Doctor notes: ${appointment.doctorNotes}` : '',
  ]
    .filter(Boolean)
    .join('\n')

  return {
    summary: audience === 'patient' ? `Appointment with ${otherPartyName}` : `Appointment with ${otherPartyName}`,
    description: details,
    ...buildDateTimeRange(appointment.date, appointment.timeSlot, appointment.doctor.slotDuration),
  }
}

async function loadConnectedUser(userId) {
  return User.findById(userId).select(
    '+googleCalendar.refreshToken +googleCalendar.accessToken +googleCalendar.expiryDate +googleCalendar.scope',
  )
}

function createCalendarClientForUser(user) {
  if (!user?.googleCalendar?.refreshToken) {
    return null
  }

  const client = getOAuthClient()
  client.setCredentials({
    refresh_token: user.googleCalendar.refreshToken,
    access_token: user.googleCalendar.accessToken || undefined,
    expiry_date: user.googleCalendar.expiryDate ? new Date(user.googleCalendar.expiryDate).getTime() : undefined,
  })

  return client
}

async function syncSide({ appointment, audience, action, existingCalendarSync }) {
  const targetUser = audience === 'patient' ? appointment.patient : appointment.doctor?.user
  const syncKey = audience
  const fallbackSync = existingCalendarSync?.[syncKey] || {}
  const result = {
    connected: Boolean(targetUser?.googleCalendar?.connected),
    eventId: fallbackSync.eventId || '',
    calendarId: fallbackSync.calendarId || 'primary',
    status: 'skipped',
    syncedAt: undefined,
    lastError: '',
  }

  if (!targetUser?.googleCalendar?.connected || !targetUser.googleCalendar.refreshToken) {
    return result
  }

  const client = createCalendarClientForUser(targetUser)

  if (!client) {
    return result
  }

  const calendar = google.calendar({ version: 'v3', auth: client })
  const calendarId = 'primary'
  const requestBody = buildCalendarEvent({ appointment, audience })

  try {
    if (action === 'delete') {
      if (result.eventId) {
        await calendar.events.delete({ calendarId, eventId: result.eventId })
      }

      result.status = 'synced'
      result.syncedAt = new Date()
      result.lastError = ''
      return result
    }

    if (result.eventId) {
      await calendar.events.update({ calendarId, eventId: result.eventId, requestBody })
    } else {
      const created = await calendar.events.insert({ calendarId, requestBody })
      result.eventId = created.data.id || ''
    }

    result.calendarId = calendarId
    result.status = 'synced'
    result.syncedAt = new Date()
    result.lastError = ''
    return result
  } catch (error) {
    result.status = 'failed'
    result.lastError = error.message
    return result
  }
}

export function getGoogleCalendarConnectUrl(userId) {
  const client = getOAuthClient()

  return client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: GOOGLE_SCOPES,
    include_granted_scopes: true,
    state: getOAuthState(userId),
  })
}

export async function storeGoogleCalendarTokensFromCode({ code, state }) {
  const userId = verifyOAuthState(state)
  const client = getOAuthClient()
  const { tokens } = await client.getToken(code)

  const existingUser = await loadConnectedUser(userId)

  if (!existingUser) {
    throw new Error('User not found')
  }

  const refreshToken = tokens.refresh_token || existingUser.googleCalendar.refreshToken || ''

  existingUser.googleCalendar = {
    connected: true,
    refreshToken,
    accessToken: tokens.access_token || existingUser.googleCalendar.accessToken || '',
    expiryDate: tokens.expiry_date ? new Date(tokens.expiry_date) : existingUser.googleCalendar.expiryDate,
    scope: Array.isArray(tokens.scope) ? tokens.scope : String(tokens.scope || '').split(' ').filter(Boolean),
    connectedAt: new Date(),
    disconnectedAt: undefined,
  }

  await existingUser.save()

  return existingUser
}

export async function disconnectGoogleCalendar(userId) {
  const user = await loadConnectedUser(userId)

  if (!user) {
    throw new Error('User not found')
  }

  user.googleCalendar = {
    connected: false,
    refreshToken: '',
    accessToken: '',
    expiryDate: undefined,
    scope: [],
    connectedAt: user.googleCalendar.connectedAt,
    disconnectedAt: new Date(),
  }

  await user.save()

  return user
}

export async function syncAppointmentGoogleCalendars({ appointmentId, action }) {
  const appointment = await Appointment.findById(appointmentId)
    .populate({ path: 'patient', select: 'name email role googleCalendar' })
    .populate({ path: 'doctor', populate: { path: 'user', select: 'name email role googleCalendar' } })

  if (!appointment) {
    throw new Error('Appointment not found')
  }

  const existingCalendarSync = appointment.calendarSync || {}
  const patientSync = await syncSide({ appointment, audience: 'patient', action, existingCalendarSync })
  const doctorSync = await syncSide({ appointment, audience: 'doctor', action, existingCalendarSync })

  const statuses = [patientSync.status, doctorSync.status]
  let overallStatus = 'skipped'

  if (statuses.every((status) => status === 'synced')) {
    overallStatus = 'synced'
  } else if (statuses.some((status) => status === 'failed') && statuses.some((status) => status === 'synced')) {
    overallStatus = 'partial'
  } else if (statuses.some((status) => status === 'failed')) {
    overallStatus = 'failed'
  } else if (statuses.some((status) => status === 'synced')) {
    overallStatus = 'partial'
  }

  appointment.calendarSync = {
    overallStatus,
    lastSyncedAt: new Date(),
    patient: patientSync,
    doctor: doctorSync,
  }

  await appointment.save()

  return appointment.calendarSync
}

export function getGoogleCalendarFrontendUrl() {
  return getFrontendUrl()
}