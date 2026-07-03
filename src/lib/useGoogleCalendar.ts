import { useState } from 'react'
import { API_BASE_URL } from './constants'
import { authHeaders, bearerHeader } from './api'

export function useGoogleCalendar(token: string, onDisconnected: () => void) {
  const [calendarActionLoading, setCalendarActionLoading] = useState(false)
  const [calendarMessage, setCalendarMessage] = useState('')
  const [calendarError, setCalendarError] = useState('')

  async function connect() {
    setCalendarActionLoading(true)
    setCalendarMessage('')
    setCalendarError('')

    try {
      const response = await fetch(`${API_BASE_URL}/api/google/calendar/connect-url`, {
        headers: bearerHeader(token),
      })

      const data = (await response.json()) as { url?: string; message?: string; error?: string }

      if (!response.ok || !data.url) {
        throw new Error(data.message || data.error || 'Failed to start Google Calendar connection')
      }

      window.location.assign(data.url)
    } catch (connectError) {
      setCalendarError(
        connectError instanceof Error ? connectError.message : 'Failed to start Google Calendar connection',
      )
    } finally {
      setCalendarActionLoading(false)
    }
  }

  async function disconnect() {
    setCalendarActionLoading(true)
    setCalendarMessage('')
    setCalendarError('')

    try {
      const response = await fetch(`${API_BASE_URL}/api/google/calendar/disconnect`, {
        method: 'POST',
        headers: authHeaders(token),
      })

      const data = (await response.json()) as { message?: string; error?: string }

      if (!response.ok) {
        throw new Error(data.message || data.error || 'Failed to disconnect Google Calendar')
      }

      setCalendarMessage(data.message || 'Google Calendar disconnected')
      onDisconnected()
    } catch (disconnectError) {
      setCalendarError(
        disconnectError instanceof Error ? disconnectError.message : 'Failed to disconnect Google Calendar',
      )
    } finally {
      setCalendarActionLoading(false)
    }
  }

  return { calendarActionLoading, calendarMessage, calendarError, connect, disconnect }
}