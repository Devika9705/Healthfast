import { useEffect, useMemo, useState, type FormEvent } from 'react'
import type { AppointmentRecord, AuthUser, MedicationFormValue, PostVisitResponse } from '../types'
import { API_BASE_URL } from '../lib/constants'
import { authHeaders, bearerHeader } from '../lib/api'
import { formatDateForDisplay } from '../lib/utils'
import { useGoogleCalendar } from '../lib/useGoogleCalendar'

const EMPTY_MEDICATION: MedicationFormValue = {
  name: '',
  dosage: '',
  frequency: '',
  duration: '',
  instructions: '',
}

type DoctorDashboardProps = {
  token: string
  user: AuthUser
  onSignOut: () => void
  onUserUpdated: () => void
}

function getInitials(name: string | undefined) {
  if (!name) return 'PT'
  const parts = name.trim().split(/\s+/)
  const initials = parts.slice(0, 2).map((part) => part[0]?.toUpperCase() || '')
  return initials.join('') || 'PT'
}

const URGENCY_STYLES: Record<string, string> = {
  Low: 'bg-[#1FA98B]/12 text-[#0E7C7B] ring-1 ring-[#1FA98B]/25',
  Medium: 'bg-[#F5A524]/12 text-[#96650C] ring-1 ring-[#F5A524]/30',
  High: 'bg-[#FF6B4A]/14 text-[#B23A22] ring-1 ring-[#FF6B4A]/30',
}

export function DoctorDashboard({ token, user, onSignOut, onUserUpdated }: DoctorDashboardProps) {
  const [appointments, setAppointments] = useState<AppointmentRecord[]>([])
  const [selectedAppointmentId, setSelectedAppointmentId] = useState('')
  const [doctorNotes, setDoctorNotes] = useState('')
  const [medications, setMedications] = useState<MedicationFormValue[]>([EMPTY_MEDICATION])
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [submitLoading, setSubmitLoading] = useState(false)
  const [result, setResult] = useState<PostVisitResponse | null>(null)

  const { calendarActionLoading, calendarMessage, calendarError, connect, disconnect } = useGoogleCalendar(
    token,
    onUserUpdated,
  )

  const selectedAppointment = useMemo(
    () => appointments.find((appointment) => appointment.id === selectedAppointmentId) || null,
    [appointments, selectedAppointmentId],
  )

  useEffect(() => {
    void loadAppointments()
  }, [])

  useEffect(() => {
    if (!selectedAppointment && appointments.length > 0) {
      selectAppointment(appointments[0])
    }
  }, [appointments, selectedAppointment])

  async function loadAppointments() {
    setLoading(true)
    setError('')

    try {
      const response = await fetch(`${API_BASE_URL}/api/doctor/upcoming-appointments`, {
        headers: bearerHeader(token),
      })

      const data = (await response.json()) as { appointments?: AppointmentRecord[]; message?: string; error?: string }

      if (!response.ok) {
        throw new Error(data.message || data.error || 'Failed to load appointments')
      }

      setAppointments(data.appointments || [])
      setMessage('')

      if (data.appointments?.length === 0) {
        setSelectedAppointmentId('')
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Failed to load appointments')
    } finally {
      setLoading(false)
    }
  }

  function selectAppointment(appointment: AppointmentRecord) {
    setSelectedAppointmentId(appointment.id)
    setDoctorNotes('')
    setMedications([EMPTY_MEDICATION])
    setResult(null)
    setMessage('')
    setError('')
  }

  function updateMedication(index: number, field: keyof MedicationFormValue, value: string) {
    setMedications((current) =>
      current.map((medication, medicationIndex) =>
        medicationIndex === index ? { ...medication, [field]: value } : medication,
      ),
    )
  }

  function addMedication() {
    setMedications((current) => [...current, EMPTY_MEDICATION])
  }

  function removeMedication(index: number) {
    setMedications((current) => current.filter((_medication, medicationIndex) => medicationIndex !== index))
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!selectedAppointmentId) {
      setError('Select an appointment first')
      return
    }

    const prescriptionDetails = medications.filter(
      (medication) => medication.name || medication.dosage || medication.frequency || medication.duration || medication.instructions,
    )

    setSubmitLoading(true)
    setMessage('')
    setError('')

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/doctor/appointments/${selectedAppointmentId}/post-visit`,
        {
          method: 'POST',
          headers: authHeaders(token),
          body: JSON.stringify({
            doctorNotes,
            prescriptionDetails,
          }),
        },
      )

      const data = (await response.json()) as PostVisitResponse & { message?: string; error?: string }

      if (!response.ok || !data.appointment) {
        throw new Error(data.message || data.error || 'Failed to save post-visit notes')
      }

      setResult(data)
      setMessage(data.message || 'Visit notes saved')
      setDoctorNotes('')
      setMedications([EMPTY_MEDICATION])
      await loadAppointments()
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Failed to save post-visit notes')
    } finally {
      setSubmitLoading(false)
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
                Doctor dashboard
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
            Review visits
          </p>
          <h1 className="hf-display mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
            Upcoming visits and post-visit notes
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-[#3F5952]">
            Review pre-visit summaries, enter your notes and prescriptions, and generate a
            patient-friendly summary. If summary generation fails, the visit is still saved
            and flagged for manual review — nothing blocks on it.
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

        <section className="grid gap-6 xl:grid-cols-[0.95fr_1.05fr]">
          {/* APPOINTMENT LIST */}
          <div className="hf-card rounded-[28px] border border-[#0A1F1C]/8 bg-white p-6 shadow-[0_20px_50px_-30px_rgba(10,31,28,0.25)] sm:p-8">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="hf-display text-xl font-semibold tracking-tight">Upcoming appointments</h2>
                <p className="mt-1 text-sm text-[#3F5952]">
                  Select a visit to review the patient's pre-visit summary.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadAppointments()}
                className="rounded-full bg-[#E7EFEC] px-4 py-2 text-sm font-semibold text-[#3F5952] transition-colors duration-150 hover:bg-[#DBE7E2]"
              >
                Refresh
              </button>
            </div>

            <div className="mt-6 space-y-3">
              {loading ? (
                <p className="rounded-2xl border border-dashed border-[#D8E6E2] px-4 py-6 text-center text-sm text-[#7C948C]">
                  Loading appointments...
                </p>
              ) : appointments.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-[#D8E6E2] px-4 py-6 text-center text-sm text-[#7C948C]">
                  No upcoming appointments.
                </p>
              ) : (
                appointments.map((appointment) => (
                  <article
                    key={appointment.id}
                    className={`hf-lift rounded-2xl border p-5 ${
                      selectedAppointmentId === appointment.id
                        ? 'border-[#0E7C7B] bg-[#0E7C7B]/6 ring-1 ring-[#0E7C7B]/20'
                        : 'border-[#E7EFEC] bg-[#FBFDFC]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-start gap-3">
                        <span className="hf-display flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#0A1F1C] text-sm font-semibold text-[#F4FBF8]">
                          {getInitials(appointment.patient?.name)}
                        </span>
                        <div>
                          <p className="font-semibold text-[#0A1F1C]">
                            {appointment.patient?.name || 'Patient'}
                          </p>
                          <p className="hf-mono mt-0.5 text-xs text-[#7C948C]">
                            {formatDateForDisplay(appointment.date)} · {appointment.timeSlot}
                          </p>
                          <p className="mt-2 text-sm text-[#3F5952]">
                            {appointment.preVisitSummary || 'No pre-visit summary provided'}
                          </p>
                          {appointment.symptomSummary ? (
                            <span
                              className={`mt-2 inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                                URGENCY_STYLES[appointment.symptomSummary.urgencyLevel] || URGENCY_STYLES.Medium
                              }`}
                            >
                              {appointment.symptomSummary.urgencyLevel} urgency
                            </span>
                          ) : null}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => selectAppointment(appointment)}
                        className="shrink-0 rounded-full bg-[#0A1F1C] px-4 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#123832]"
                      >
                        Review
                      </button>
                    </div>
                  </article>
                ))
              )}
            </div>
          </div>

          {/* POST-VISIT FORM */}
          <div className="hf-card rounded-[28px] border border-[#0A1F1C]/8 bg-white p-6 shadow-[0_20px_50px_-30px_rgba(10,31,28,0.25)] sm:p-8">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="hf-display text-xl font-semibold tracking-tight">Post-visit notes</h2>
                <p className="mt-1 text-sm text-[#3F5952]">
                  Submit notes and prescriptions for the selected appointment.
                </p>
              </div>
              <div className="rounded-full bg-[#E7EFEC] px-4 py-2 text-sm font-medium text-[#3F5952]">
                {selectedAppointment ? selectedAppointment.patient?.name || 'Selected visit' : 'No visit selected'}
              </div>
            </div>

            {selectedAppointment ? (
              <div className="mt-5 rounded-2xl bg-[#F7FAF9] p-5">
                <p className="hf-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-[#7C948C]">
                  Pre-visit summary
                </p>
                <p className="mt-2 text-sm text-[#0A1F1C]">
                  {selectedAppointment.preVisitSummary || 'No summary provided.'}
                </p>
                {selectedAppointment.symptomSummary ? (
                  <div className="mt-4 rounded-xl bg-white p-4">
                    <p className="text-sm font-semibold text-[#0A1F1C]">Symptom summary</p>
                    <span
                      className={`mt-2 inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                        URGENCY_STYLES[selectedAppointment.symptomSummary.urgencyLevel] || URGENCY_STYLES.Medium
                      }`}
                    >
                      {selectedAppointment.symptomSummary.urgencyLevel} urgency
                    </span>
                    <p className="mt-2 text-sm text-[#3F5952]">
                      {selectedAppointment.symptomSummary.chiefComplaint}
                    </p>
                  </div>
                ) : null}
              </div>
            ) : null}

            <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
              <label className="block">
                <span className="mb-1.5 block text-[13px] font-medium text-[#3F5952]">Doctor notes</span>
                <textarea
                  value={doctorNotes}
                  onChange={(event) => setDoctorNotes(event.target.value)}
                  rows={6}
                  className="w-full rounded-xl border border-[#D8E6E2] bg-white px-4 py-3 text-sm outline-none transition-all duration-150 placeholder:text-[#9FB6AF] focus:border-[#0E7C7B] focus:ring-4 focus:ring-[#0E7C7B]/12"
                  placeholder="Visit findings, examination results, diagnosis, and advice"
                />
              </label>

              <div className="rounded-2xl border border-[#E7EFEC] bg-[#F7FAF9] p-5">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <h3 className="hf-display font-semibold text-[#0A1F1C]">Prescription details</h3>
                    <p className="text-sm text-[#3F5952]">Add one or more medications and the schedule.</p>
                  </div>
                  <button
                    type="button"
                    onClick={addMedication}
                    className="shrink-0 rounded-full bg-[#0A1F1C] px-4 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#123832]"
                  >
                    + Add medication
                  </button>
                </div>

                <div className="mt-4 space-y-3">
                  {medications.map((medication, index) => (
                    <div key={`${index}-${medication.name}`} className="hf-lift rounded-xl bg-white p-4 ring-1 ring-[#E7EFEC]">
                      <div className="flex items-center justify-between gap-4">
                        <p className="hf-mono text-xs font-semibold uppercase tracking-[0.15em] text-[#7C948C]">
                          Medication {index + 1}
                        </p>
                        {medications.length > 1 ? (
                          <button
                            type="button"
                            onClick={() => removeMedication(index)}
                            className="text-xs font-semibold text-[#B23A22] transition-colors hover:text-[#8C2C19]"
                          >
                            Remove
                          </button>
                        ) : null}
                      </div>

                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        <input
                          value={medication.name}
                          onChange={(event) => updateMedication(index, 'name', event.target.value)}
                          className="rounded-lg border border-[#D8E6E2] bg-white px-3.5 py-2.5 text-sm outline-none transition-all duration-150 focus:border-[#0E7C7B] focus:ring-4 focus:ring-[#0E7C7B]/12"
                          placeholder="Medication name"
                        />
                        <input
                          value={medication.dosage}
                          onChange={(event) => updateMedication(index, 'dosage', event.target.value)}
                          className="rounded-lg border border-[#D8E6E2] bg-white px-3.5 py-2.5 text-sm outline-none transition-all duration-150 focus:border-[#0E7C7B] focus:ring-4 focus:ring-[#0E7C7B]/12"
                          placeholder="Dosage"
                        />
                        <input
                          value={medication.frequency}
                          onChange={(event) => updateMedication(index, 'frequency', event.target.value)}
                          className="rounded-lg border border-[#D8E6E2] bg-white px-3.5 py-2.5 text-sm outline-none transition-all duration-150 focus:border-[#0E7C7B] focus:ring-4 focus:ring-[#0E7C7B]/12"
                          placeholder="Frequency"
                        />
                        <input
                          value={medication.duration}
                          onChange={(event) => updateMedication(index, 'duration', event.target.value)}
                          className="rounded-lg border border-[#D8E6E2] bg-white px-3.5 py-2.5 text-sm outline-none transition-all duration-150 focus:border-[#0E7C7B] focus:ring-4 focus:ring-[#0E7C7B]/12"
                          placeholder="Duration"
                        />
                        <textarea
                          value={medication.instructions}
                          onChange={(event) => updateMedication(index, 'instructions', event.target.value)}
                          rows={3}
                          className="sm:col-span-2 rounded-lg border border-[#D8E6E2] bg-white px-3.5 py-2.5 text-sm outline-none transition-all duration-150 focus:border-[#0E7C7B] focus:ring-4 focus:ring-[#0E7C7B]/12"
                          placeholder="Instructions"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={submitLoading || !selectedAppointmentId}
                className="group relative w-full overflow-hidden rounded-xl bg-[#FF6B4A] px-4 py-3.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#F0593A] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <span className="relative z-10">
                  {submitLoading ? 'Saving visit notes...' : 'Save visit notes and generate patient summary'}
                </span>
                <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/15 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
              </button>
            </form>

            {result ? (
              <div className="hf-card mt-6 rounded-2xl border border-[#1FA98B]/25 bg-[#1FA98B]/8 p-5">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#0E7C7B] text-white">
                    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M20 6 9 17l-5-5" />
                    </svg>
                  </span>
                  <h3 className="hf-display font-semibold text-[#0A1F1C]">Generated patient summary</h3>
                </div>
                <p className="mt-2 text-sm text-[#3F5952]">
                  {result.summaryGenerated ? 'Summary generated successfully.' : 'Summary saved with manual review.'}
                </p>
                <p className="mt-3 text-sm font-medium text-[#0A1F1C]">
                  {result.appointment?.postVisitSummary || 'No summary generated.'}
                </p>
                {result.appointment?.postVisitSummaryDetails ? (
                  <div className="mt-4 space-y-3">
                    <div className="rounded-xl bg-white p-4">
                      <p className="hf-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-[#7C948C]">
                        Medication schedule
                      </p>
                      <ul className="mt-2 space-y-2 text-sm text-[#0A1F1C]">
                        {result.appointment.postVisitSummaryDetails.medicationSchedule.map((medication) => (
                          <li key={`${medication.name}-${medication.dosage}`} className="rounded-lg bg-[#F7FAF9] px-3 py-2">
                            {medication.name} - {medication.dosage} - {medication.frequency}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="rounded-xl bg-white p-4">
                      <p className="hf-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-[#7C948C]">
                        Follow-up steps
                      </p>
                      <ul className="mt-2 space-y-2 text-sm text-[#0A1F1C]">
                        {result.appointment.postVisitSummaryDetails.followUpSteps.map((step) => (
                          <li key={step} className="rounded-lg bg-[#F7FAF9] px-3 py-2">
                            {step}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                ) : null}
                {result.manualReviewRequired ? (
                  <p className="mt-4 text-sm font-semibold text-[#96650C]">
                    Manual review required. The raw notes and prescriptions were saved.
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        </section>
      </main>
    </div>
  )
}