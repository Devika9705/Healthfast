import type { WorkingHour } from '../types'
import { DEFAULT_WORKING_HOURS } from './constants'

export function formatDateForInput(value: string) {
  return value ? new Date(value).toISOString().slice(0, 10) : ''
}

export function formatDateForDisplay(value: string) {
  if (!value) {
    return ''
  }

  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString(undefined, {
        weekday: 'short',
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
}

export function stringifyWorkingHours(hours: WorkingHour[]) {
  return JSON.stringify(hours.length > 0 ? hours : DEFAULT_WORKING_HOURS, null, 2)
}

export function parseWorkingHours(value: string): WorkingHour[] {
  const parsed = JSON.parse(value) as WorkingHour[]

  if (!Array.isArray(parsed)) {
    throw new Error('Working hours must be a JSON array')
  }

  return parsed
    .map((entry) => ({
      dayOfWeek: String(entry.dayOfWeek || '').toLowerCase(),
      startTime: String(entry.startTime || '').trim(),
      endTime: String(entry.endTime || '').trim(),
    }))
    .filter((entry) => entry.dayOfWeek && entry.startTime && entry.endTime)
}