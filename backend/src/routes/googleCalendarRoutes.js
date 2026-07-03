import { Router } from 'express'
import { verifyToken } from '../middleware/authMiddleware.js'
import {
  disconnectGoogleCalendar,
  getGoogleCalendarConnectUrl,
  getGoogleCalendarFrontendUrl,
  storeGoogleCalendarTokensFromCode,
} from '../services/googleCalendarService.js'

const googleCalendarRouter = Router()

googleCalendarRouter.get('/connect-url', verifyToken, async (req, res) => {
  try {
    const url = getGoogleCalendarConnectUrl(req.user._id.toString())
    return res.json({ url })
  } catch (error) {
    return res.status(500).json({ message: 'Failed to build connect URL', error: error.message })
  }
})

googleCalendarRouter.get('/status', verifyToken, async (req, res) => {
  return res.json({ connected: Boolean(req.user.googleCalendar?.connected) })
})

googleCalendarRouter.get('/callback', async (req, res) => {
  try {
    const { code, state, error } = req.query

    if (error) {
      return res.redirect(`${getGoogleCalendarFrontendUrl()}/?googleCalendar=error&message=${encodeURIComponent(String(error))}`)
    }

    if (!code || !state) {
      return res.redirect(`${getGoogleCalendarFrontendUrl()}/?googleCalendar=error&message=${encodeURIComponent('Missing code or state')}`)
    }

    await storeGoogleCalendarTokensFromCode({ code: String(code), state: String(state) })

    return res.redirect(`${getGoogleCalendarFrontendUrl()}/?googleCalendar=connected`)
  } catch (callbackError) {
    return res.redirect(
      `${getGoogleCalendarFrontendUrl()}/?googleCalendar=error&message=${encodeURIComponent(callbackError.message)}`,
    )
  }
})

googleCalendarRouter.post('/disconnect', verifyToken, async (req, res) => {
  try {
    await disconnectGoogleCalendar(req.user._id)
    return res.json({ message: 'Google Calendar disconnected' })
  } catch (error) {
    return res.status(500).json({ message: 'Failed to disconnect Google Calendar', error: error.message })
  }
})

export { googleCalendarRouter }