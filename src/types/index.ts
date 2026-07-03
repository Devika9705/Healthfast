export type AuthMode = 'login' | 'signup'
export type Role = 'patient' | 'doctor' | 'admin'

export type AuthUser = {
  id: string
  name: string
  email: string
  role: Role
  googleCalendarConnected?: boolean
}

export type WorkingHour = {
  dayOfWeek: string
  startTime: string
  endTime: string
}

export type DoctorRecord = {
  id: string
  specialisation: string
  workingHours: WorkingHour[]
  slotDuration: number
  user: AuthUser | null
}

export type MedicationFormValue = {
  name: string
  dosage: string
  frequency: string
  duration: string
  instructions: string
}

export type PostVisitSummaryDetails = {
  patientFriendlySummary: string
  medicationSchedule: MedicationFormValue[]
  followUpSteps: string[]
  analyzedAt: string
}

export type SymptomSummary = {
  urgencyLevel: 'Low' | 'Medium' | 'High'
  chiefComplaint: string
  suggestedQuestions: string[]
  analyzedAt: string
}

export type AppointmentRecord = {
  id: string
  patient: AuthUser | null
  doctor: {
    id: string
    specialisation: string
    user: AuthUser | null
  } | null
  date: string
  timeSlot: string
  status: string
  preVisitSummary: string
  postVisitSummary: string
  symptoms?: string
  symptomSummary?: SymptomSummary | null
  manualReviewRequired?: boolean
  doctorNotes?: string
  prescriptionDetails?: MedicationFormValue[]
  postVisitSummaryDetails?: PostVisitSummaryDetails | null
  postVisitManualReviewRequired?: boolean
  postVisitAnalysisError?: string
  symptomAnalysisError?: string
}

export type AvailabilityResponse = {
  doctor: DoctorRecord
  date: string
  isOnLeave: boolean
  leaves: Array<{
    id: string
    startDate: string
    endDate: string
    reason: string
  }>
  availableSlots: string[]
  bookedSlots: string[]
}

export type PostVisitResponse = {
  message?: string
  appointment?: AppointmentRecord
  prescription?: {
    id: string
    appointment: string
    medications: MedicationFormValue[]
  } | null
  summaryGenerated?: boolean
  manualReviewRequired?: boolean
  analysisError?: string
}

export type SymptomSummaryResponse = {
  summary: SymptomSummary
}