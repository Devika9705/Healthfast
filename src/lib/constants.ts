import type { WorkingHour } from '../types'

export const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000'
export const TOKEN_STORAGE_KEY = 'healthcare_auth_token'

export const DEFAULT_WORKING_HOURS: WorkingHour[] = [
  {
    dayOfWeek: 'monday',
    startTime: '09:00',
    endTime: '17:00',
  },
]