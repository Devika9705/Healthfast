import { useEffect, useMemo, useState, type FormEvent } from 'react'
import type {
  AppointmentRecord,
  AuthUser,
  AvailabilityResponse,
  DoctorRecord,
  SymptomSummaryResponse,
} from '../types'
import { API_BASE_URL } from '../lib/constants'
import { authHeaders, bearerHeader } from '../lib/api'
import { formatDateForDisplay } from '../lib/utils'
import { useGoogleCalendar } from '../lib/useGoogleCalendar'

type PatientDashboardProps = {
  token: string
  user: AuthUser
  onSignOut: () => void
  onUserUpdated: () => void
}

function getInitials(name: string | undefined) {
  if (!name) return 'DR'
  const parts = name.trim().split(/\s+/)
  const initials = parts.slice(0, 2).map((part) => part[0]?.toUpperCase() || '')
  return initials.join('') || 'DR'
}

const URGENCY_STYLES: Record<string, string> = {
  Low: 'bg-[#1FA98B]/12 text-[#0E7C7B] ring-1 ring-[#1FA98B]/25',
  Medium: 'bg-[#F5A524]/12 text-[#96650C] ring-1 ring-[#F5A524]/30',
  High: 'bg-[#FF6B4A]/14 text-[#B23A22] ring-1 ring-[#FF6B4A]/30',
}

export function PatientDashboard({ token, user, onSignOut, onUserUpdated }: PatientDashboardProps) {
  const [searchTerm, setSearchTerm] = useState('')
  const [doctors, setDoctors] = useState<DoctorRecord[]>([])
  const [selectedDoctorId, setSelectedDoctorId] = useState('')
  const [selectedDate, setSelectedDate] = useState('')
  const [availableSlots, setAvailableSlots] = useState<string[]>([])
  const [selectedSlot, setSelectedSlot] = useState('')
  const [symptoms, setSymptoms] = useState('')
  const [symptomSummary, setSymptomSummary] = useState<SymptomSummaryResponse['summary'] | null>(null)
  const [symptomAnalysisMessage, setSymptomAnalysisMessage] = useState('')
  const [symptomAnalysisError, setSymptomAnalysisError] = useState('')
  const [symptomAnalysisLoading, setSymptomAnalysisLoading] = useState(false)
  const [preVisitSummary, setPreVisitSummary] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [searchLoading, setSearchLoading] = useState(false)
  const [slotLoading, setSlotLoading] = useState(false)
  const [bookingLoading, setBookingLoading] = useState(false)
  const [lastBookedAppointment, setLastBookedAppointment] = useState<AppointmentRecord | null>(null)

  const { calendarActionLoading, calendarMessage, calendarError, connect, disconnect } = useGoogleCalendar(
    token,
    onUserUpdated,
  )

  const selectedDoctor = useMemo(
    () => doctors.find((doctor) => doctor.id === selectedDoctorId) || null,
    [doctors, selectedDoctorId],
  )

  useEffect(() => {
    void loadDoctors('')
  }, [])

  useEffect(() => {
    if (selectedDoctorId && selectedDate) {
      void loadAvailableSlots(selectedDoctorId, selectedDate)
    }
  }, [selectedDoctorId, selectedDate])

  async function loadDoctors(term: string) {
    setSearchLoading(true)
    setError('')
    setMessage('')

    try {
      const query = term.trim() ? `?specialisation=${encodeURIComponent(term.trim())}` : ''
      const response = await fetch(`${API_BASE_URL}/api/patient/doctors/search${query}`, {
        headers: bearerHeader(token),
      })

      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { message?: string; error?: string }
        throw new Error(data.message || data.error || 'Failed to search doctors')
      }

      const data = (await response.json()) as { doctors: DoctorRecord[] }
      setDoctors(data.doctors || [])

      if (data.doctors?.length > 0) {
        selectDoctor(data.doctors[0])
      } else {
        setSelectedDoctorId('')
        setAvailableSlots([])
        setSelectedSlot('')
      }
    } catch (searchError) {
      setError(searchError instanceof Error ? searchError.message : 'Failed to search doctors')
    } finally {
      setSearchLoading(false)
    }
  }

  async function loadAvailableSlots(doctorId: string, dateValue: string) {
    if (!doctorId || !dateValue) {
      return
    }

    setSlotLoading(true)
    setError('')

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/patient/doctors/${doctorId}/available-slots?date=${encodeURIComponent(dateValue)}`,
        {
          headers: bearerHeader(token),
        },
      )

      const data = (await response.json()) as AvailabilityResponse & { message?: string; error?: string }

      if (!response.ok) {
        throw new Error(data.message || data.error || 'Failed to load available slots')
      }

      setAvailableSlots(data.availableSlots || [])
      setSelectedSlot('')

      if (data.isOnLeave) {
        setMessage('Doctor is on leave for this date. No slots are available.')
      } else {
        setMessage(data.availableSlots.length > 0 ? 'Select a slot to book.' : 'No slots available for this date.')
      }
    } catch (slotError) {
      setError(slotError instanceof Error ? slotError.message : 'Failed to load available slots')
      setAvailableSlots([])
    } finally {
      setSlotLoading(false)
    }
  }

  function selectDoctor(doctor: DoctorRecord) {
    setSelectedDoctorId(doctor.id)
    setAvailableSlots([])
    setSelectedSlot('')
    setMessage('')
    setError('')
    setLastBookedAppointment(null)
    setSymptomSummary(null)
    setSymptomAnalysisMessage('')
    setSymptomAnalysisError('')
    setSymptoms('')
    setPreVisitSummary('')
  }

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await loadDoctors(searchTerm)
  }

  async function handleBookAppointment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!selectedDoctorId || !selectedDate || !selectedSlot) {
      setError('Select a doctor, date, and slot first')
      return
    }

    setBookingLoading(true)
    setError('')
    setMessage('')

    try {
      const response = await fetch(`${API_BASE_URL}/api/patient/appointments/book`, {
        method: 'POST',
        headers: authHeaders(token),
        body: JSON.stringify({
          doctorId: selectedDoctorId,
          date: selectedDate,
          timeSlot: selectedSlot,
          preVisitSummary,
          symptoms,
          symptomSummary,
        }),
      })

      const data = (await response.json()) as {
        message?: string
        appointment?: AppointmentRecord
        error?: string
      }

      if (!response.ok || !data.appointment) {
        throw new Error(data.message || data.error || 'Failed to book appointment')
      }

      setLastBookedAppointment(data.appointment)
      setMessage(data.message || 'Appointment booked')
      setPreVisitSummary('')
      setSymptoms('')
      setSymptomSummary(null)
      setSymptomAnalysisMessage('')
      setSymptomAnalysisError('')
      await loadAvailableSlots(selectedDoctorId, selectedDate)
    } catch (bookError) {
      setError(bookError instanceof Error ? bookError.message : 'Failed to book appointment')
    } finally {
      setBookingLoading(false)
    }
  }

  async function handleAnalyzeSymptoms(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!symptoms.trim()) {
      setSymptomAnalysisError('Enter symptoms before asking for a summary')
      return
    }

    setSymptomAnalysisLoading(true)
    setSymptomAnalysisMessage('')
    setSymptomAnalysisError('')

    try {
      const response = await fetch(`${API_BASE_URL}/api/patient/symptom-summary`, {
        method: 'POST',
        headers: authHeaders(token),
        body: JSON.stringify({ symptoms }),
      })

      const data = (await response.json()) as SymptomSummaryResponse & {
        message?: string
        error?: string
      }

      if (!response.ok || !data.summary) {
        throw new Error(data.message || data.error || 'Unable to analyze symptoms')
      }

      setSymptomSummary(data.summary)
      setSymptomAnalysisMessage('Symptom summary ready. You can confirm the booking now.')
    } catch (analysisError) {
      setSymptomSummary(null)
      setSymptomAnalysisError(
        analysisError instanceof Error
          ? `${analysisError.message}. You can still confirm the booking and we will store the raw symptoms for manual review.`
          : 'Unable to analyze symptoms. You can still confirm the booking and we will store the raw symptoms for manual review.',
      )
    } finally {
      setSymptomAnalysisLoading(false)
    }
  }

  return (
    <div className="hf-shell min-h-screen bg-[#EFF5F2] text-[#0A1F1C]">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@500&display=swap');
        .hf-shell { font-family: 'IBM Plex Sans', ui-sans-serif, system-ui, sans-serif; }
        .hf-display { font-family: 'Space Grotesk', ui-sans-serif, system-ui, sans-serif; }
        .hf-mono { font-family: 'IBM Plex Mono', ui-monospace, monospace; }

        .hf-card { animation: hf-card-in 0.5s cubic-bezier(0.16, 1, 0.3, 1) both; }
        @keyframes hf-card-in {
          from { opacity: 0; transform: translateY(14px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .hf-lift { transition: transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease; }
        .hf-lift:hover { transform: translateY(-2px); box-shadow: 0 16px 32px -20px rgba(10,31,28,0.35); }

        @media (prefers-reduced-motion: reduce) {
          .hf-card, .hf-lift { animation: none !important; transition: none !important; }
        }
      `}</style>

      {/* HEADER */}
      <header className="sticky top-0 z-20 border-b border-[#0A1F1C]/10 bg-[#0A1F1C] text-[#F4FBF8]">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-5 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-10">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#FF6B4A] text-[#0A1F1C]">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20.5 8.5c0 5-8.5 10.5-8.5 10.5S3.5 13.5 3.5 8.5a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20.5 8.5Z" />
              </svg>
            </span>
            <div>
              <span className="hf-display block text-base font-semibold tracking-tight">Healthfast</span>
              <span className="hf-mono block text-[11px] uppercase tracking-[0.25em] text-[#7FD9C4]">
                Patient portal
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="rounded-full bg-white/10 px-4 py-2 text-sm font-medium text-[#F4FBF8]">
              {user.name} · {user.role}
            </div>
            <div
              className={`rounded-full px-4 py-2 text-sm font-semibold ${
                user.googleCalendarConnected ? 'bg-[#1FA98B]/20 text-[#7FD9C4]' : 'bg-[#FF6B4A]/20 text-[#FFB199]'
              }`}
            >
              Calendar {user.googleCalendarConnected ? 'connected' : 'not connected'}
            </div>
            <button
              type="button"
              onClick={user.googleCalendarConnected ? () => void disconnect() : () => void connect()}
              disabled={calendarActionLoading}
              className="rounded-full bg-[#0E7C7B] px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#12938F] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {calendarActionLoading
                ? 'Please wait...'
                : user.googleCalendarConnected
                  ? 'Disconnect'
                  : 'Connect calendar'}
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="rounded-full border border-white/20 px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-white/10"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-10">
        {/* PAGE INTRO */}
        <div className="hf-card mb-6">
          <p className="hf-mono text-xs font-semibold uppercase tracking-[0.3em] text-[#0E7C7B]">
            Book a visit
          </p>
          <h1 className="hf-display mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
            Search doctors and book an appointment
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-[#3F5952]">
            Search by specialisation, check live availability for a date, and book a slot.
            Booking uses a unique appointment index so two patients can never claim the same
            slot at once.
          </p>
        </div>

        {(message || error || calendarMessage || calendarError) && (
          <div className="hf-card mb-6 space-y-3">
            {message ? (
              <p className="rounded-2xl bg-[#0E7C7B]/8 px-4 py-3 text-sm text-[#0E7C7B]">{message}</p>
            ) : null}
            {error ? (
              <p className="rounded-2xl bg-[#FF6B4A]/10 px-4 py-3 text-sm text-[#B23A22]">{error}</p>
            ) : null}
            {calendarMessage ? (
              <p className="rounded-2xl bg-[#0E7C7B]/8 px-4 py-3 text-sm text-[#0E7C7B]">{calendarMessage}</p>
            ) : null}
            {calendarError ? (
              <p className="rounded-2xl bg-[#FF6B4A]/10 px-4 py-3 text-sm text-[#B23A22]">{calendarError}</p>
            ) : null}
          </div>
        )}

        <section className="grid gap-6 xl:grid-cols-[0.9fr_1.1fr]">
          {/* SEARCH DOCTORS */}
          <div className="hf-card space-y-6">
            <div className="rounded-[28px] border border-[#0A1F1C]/8 bg-white p-6 shadow-[0_20px_50px_-30px_rgba(10,31,28,0.25)] sm:p-8">
              <h2 className="hf-display text-xl font-semibold tracking-tight">Search doctors</h2>
              <p className="mt-1 text-sm text-[#3F5952]">
                Filter by specialisation to find the right provider.
              </p>

              <form className="mt-5 flex gap-3" onSubmit={handleSearch}>
                <input
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                  className="min-w-0 flex-1 rounded-xl border border-[#D8E6E2] bg-white px-4 py-3 text-sm outline-none transition-all duration-150 placeholder:text-[#9FB6AF] focus:border-[#0E7C7B] focus:ring-4 focus:ring-[#0E7C7B]/12"
                  placeholder="Cardiology, dermatology, pediatrics..."
                />
                <button
                  type="submit"
                  disabled={searchLoading}
                  className="rounded-xl bg-[#0A1F1C] px-5 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#123832] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {searchLoading ? 'Searching...' : 'Search'}
                </button>
              </form>

              <div className="mt-6 space-y-3">
                {doctors.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-[#D8E6E2] px-4 py-6 text-center text-sm text-[#7C948C]">
                    No doctors found.
                  </p>
                ) : (
                  doctors.map((doctor) => (
                    <article
                      key={doctor.id}
                      className={`hf-lift rounded-2xl border p-5 ${
                        selectedDoctorId === doctor.id
                          ? 'border-[#0E7C7B] bg-[#0E7C7B]/6 ring-1 ring-[#0E7C7B]/20'
                          : 'border-[#E7EFEC] bg-[#FBFDFC]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex items-start gap-3">
                          <span className="hf-display flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#0A1F1C] text-sm font-semibold text-[#F4FBF8]">
                            {getInitials(doctor.user?.name)}
                          </span>
                          <div>
                            <p className="font-semibold text-[#0A1F1C]">{doctor.user?.name || 'Doctor'}</p>
                            <p className="mt-0.5 text-sm text-[#3F5952]">
                              {doctor.specialisation} · {doctor.user?.email || 'No email'}
                            </p>
                            <p className="hf-mono mt-1.5 text-[11px] uppercase tracking-[0.15em] text-[#7C948C]">
                              {doctor.slotDuration} min slots
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => selectDoctor(doctor)}
                          className="shrink-0 rounded-full bg-[#0A1F1C] px-4 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#123832]"
                        >
                          Select
                        </button>
                      </div>

                      {doctor.workingHours.length > 0 ? (
                        <div className="mt-4 flex flex-wrap gap-1.5">
                          {doctor.workingHours.map((slot) => (
                            <span
                              key={`${slot.dayOfWeek}-${slot.startTime}-${slot.endTime}`}
                              className="hf-mono rounded-full bg-[#1FA98B]/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.15em] text-[#0E7C7B]"
                            >
                              {slot.dayOfWeek} {slot.startTime}–{slot.endTime}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </article>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* BOOKING PANEL */}
          <div className="hf-card space-y-6">
            <div className="rounded-[28px] border border-[#0A1F1C]/8 bg-white p-6 shadow-[0_20px_50px_-30px_rgba(10,31,28,0.25)] sm:p-8">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h2 className="hf-display text-xl font-semibold tracking-tight">Pick a slot</h2>
                  <p className="mt-1 text-sm text-[#3F5952]">
                    Choose a date to calculate the doctor's available slots.
                  </p>
                </div>
                <div className="rounded-full bg-[#E7EFEC] px-4 py-2 text-sm font-medium text-[#3F5952]">
                  {selectedDoctor ? selectedDoctor.user?.name || selectedDoctor.specialisation : 'No doctor selected'}
                </div>
              </div>

              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1.5 block text-[13px] font-medium text-[#3F5952]">Appointment date</span>
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(event) => setSelectedDate(event.target.value)}
                    className="w-full rounded-xl border border-[#D8E6E2] bg-white px-4 py-3 text-sm outline-none transition-all duration-150 focus:border-[#0E7C7B] focus:ring-4 focus:ring-[#0E7C7B]/12"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => {
                    if (selectedDoctorId && selectedDate) {
                      void loadAvailableSlots(selectedDoctorId, selectedDate)
                    }
                  }}
                  disabled={!selectedDoctorId || !selectedDate || slotLoading}
                  className="mt-auto rounded-xl bg-[#0E7C7B] px-4 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#12938F] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {slotLoading ? 'Checking...' : 'Load slots'}
                </button>
              </div>

              <div className="mt-6 rounded-2xl bg-[#F7FAF9] p-5">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <h3 className="font-semibold text-[#0A1F1C]">Available slots</h3>
                  {selectedDate ? (
                    <span className="hf-mono text-xs text-[#7C948C]">{formatDateForDisplay(selectedDate)}</span>
                  ) : null}
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  {availableSlots.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-[#D8E6E2] px-4 py-5 text-sm text-[#7C948C]">
                      No slots available yet.
                    </p>
                  ) : (
                    availableSlots.map((slot) => (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => setSelectedSlot(slot)}
                        className={`hf-mono rounded-full px-4 py-2 text-sm font-semibold transition-all duration-150 ${
                          selectedSlot === slot
                            ? 'bg-[#0A1F1C] text-white'
                            : 'bg-white text-[#3F5952] ring-1 ring-[#D8E6E2] hover:ring-[#0E7C7B]/40'
                        }`}
                      >
                        {slot}
                      </button>
                    ))
                  )}
                </div>
              </div>

              <form className="mt-6 space-y-3" onSubmit={handleAnalyzeSymptoms}>
                <label className="block">
                  <span className="mb-1.5 block text-[13px] font-medium text-[#3F5952]">Symptoms</span>
                  <textarea
                    value={symptoms}
                    onChange={(event) => setSymptoms(event.target.value)}
                    rows={5}
                    className="w-full rounded-xl border border-[#D8E6E2] bg-white px-4 py-3 text-sm outline-none transition-all duration-150 placeholder:text-[#9FB6AF] focus:border-[#0E7C7B] focus:ring-4 focus:ring-[#0E7C7B]/12"
                    placeholder="Describe what you are feeling, how long it has been happening, and anything that makes it better or worse"
                  />
                </label>

                <button
                  type="submit"
                  disabled={symptomAnalysisLoading || !selectedDoctorId || !selectedDate || !selectedSlot}
                  className="w-full rounded-xl bg-[#0E7C7B]/10 px-4 py-3 text-sm font-semibold text-[#0E7C7B] ring-1 ring-[#0E7C7B]/25 transition-all duration-150 hover:bg-[#0E7C7B]/16 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {symptomAnalysisLoading ? 'Analyzing symptoms...' : 'Analyze symptoms'}
                </button>
              </form>

              {symptomAnalysisMessage ? (
                <p className="mt-4 rounded-xl bg-[#0E7C7B]/8 px-4 py-3 text-sm text-[#0E7C7B]">
                  {symptomAnalysisMessage}
                </p>
              ) : null}

              {symptomAnalysisError ? (
                <p className="mt-4 rounded-xl bg-[#F5A524]/10 px-4 py-3 text-sm text-[#96650C]">
                  {symptomAnalysisError}
                </p>
              ) : null}

              {symptomSummary ? (
                <div className="mt-4 rounded-2xl border border-[#E7EFEC] bg-[#F7FAF9] p-5">
                  <h3 className="hf-display font-semibold text-[#0A1F1C]">Symptom summary</h3>
                  <div className="mt-3 grid gap-3 sm:grid-cols-3">
                    <div className="rounded-xl bg-white p-4">
                      <p className="hf-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-[#7C948C]">
                        Urgency
                      </p>
                      <span
                        className={`mt-2 inline-flex rounded-full px-3 py-1 text-sm font-semibold ${
                          URGENCY_STYLES[symptomSummary.urgencyLevel] || URGENCY_STYLES.Medium
                        }`}
                      >
                        {symptomSummary.urgencyLevel}
                      </span>
                    </div>
                    <div className="rounded-xl bg-white p-4 sm:col-span-2">
                      <p className="hf-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-[#7C948C]">
                        Chief complaint
                      </p>
                      <p className="mt-2 text-sm text-[#0A1F1C]">{symptomSummary.chiefComplaint}</p>
                    </div>
                  </div>

                  <div className="mt-3 rounded-xl bg-white p-4">
                    <p className="hf-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-[#7C948C]">
                      Suggested questions
                    </p>
                    <ul className="mt-3 space-y-2 text-sm text-[#0A1F1C]">
                      {symptomSummary.suggestedQuestions.map((question) => (
                        <li key={question} className="rounded-lg bg-[#F7FAF9] px-3 py-2">
                          {question}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ) : null}

              <form className="mt-6 space-y-3" onSubmit={handleBookAppointment}>
                <label className="block">
                  <span className="mb-1.5 block text-[13px] font-medium text-[#3F5952]">Pre-visit summary</span>
                  <textarea
                    value={preVisitSummary}
                    onChange={(event) => setPreVisitSummary(event.target.value)}
                    rows={4}
                    className="w-full rounded-xl border border-[#D8E6E2] bg-white px-4 py-3 text-sm outline-none transition-all duration-150 placeholder:text-[#9FB6AF] focus:border-[#0E7C7B] focus:ring-4 focus:ring-[#0E7C7B]/12"
                    placeholder="Describe symptoms or reason for visit"
                  />
                </label>

                <button
                  type="submit"
                  disabled={bookingLoading || !selectedDoctorId || !selectedDate || !selectedSlot}
                  className="group relative w-full overflow-hidden rounded-xl bg-[#FF6B4A] px-4 py-3.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#F0593A] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span className="relative z-10">{bookingLoading ? 'Booking...' : 'Confirm booking'}</span>
                  <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/15 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
                </button>
              </form>

              {lastBookedAppointment ? (
                <div className="hf-card mt-6 rounded-2xl border border-[#1FA98B]/25 bg-[#1FA98B]/8 p-5">
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#0E7C7B] text-white">
                      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M20 6 9 17l-5-5" />
                      </svg>
                    </span>
                    <h3 className="hf-display font-semibold text-[#0A1F1C]">Booked appointment</h3>
                  </div>
                  <p className="mt-2 text-sm text-[#3F5952]">
                    {lastBookedAppointment.doctor?.user?.name || 'Doctor'} on{' '}
                    {formatDateForDisplay(lastBookedAppointment.date)} at {lastBookedAppointment.timeSlot}
                  </p>
                  {lastBookedAppointment.manualReviewRequired ? (
                    <p className="mt-2 text-sm font-semibold text-[#96650C]">
                      Manual review required because symptom analysis could not be completed.
                    </p>
                  ) : null}
                  {lastBookedAppointment.symptomSummary ? (
                    <p className="mt-2 text-sm text-[#0E7C7B]">
                      Summary saved with urgency {lastBookedAppointment.symptomSummary.urgencyLevel}.
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        </section>
      </main>
    </div>
  )
}