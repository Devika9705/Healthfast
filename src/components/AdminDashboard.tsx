import { useEffect, useMemo, useState, type FormEvent } from 'react'
import type { AppointmentRecord, DoctorRecord } from '../types'
import { API_BASE_URL } from '../lib/constants'
import { authHeaders, bearerHeader } from '../lib/api'
import { formatDateForInput, parseWorkingHours, stringifyWorkingHours } from '../lib/utils'
import { DEFAULT_WORKING_HOURS } from '../lib/constants'

type AdminDashboardProps = {
  token: string
  onSignOut: () => void
}

function getInitials(name: string | undefined) {
  if (!name) return 'DR'
  const parts = name.trim().split(/\s+/)
  const initials = parts.slice(0, 2).map((part) => part[0]?.toUpperCase() || '')
  return initials.join('') || 'DR'
}

export function AdminDashboard({ token, onSignOut }: AdminDashboardProps) {
  const [doctors, setDoctors] = useState<DoctorRecord[]>([])
  const [selectedDoctorId, setSelectedDoctorId] = useState('')
  const [createName, setCreateName] = useState('')
  const [createEmail, setCreateEmail] = useState('')
  const [createPassword, setCreatePassword] = useState('')
  const [createSpecialisation, setCreateSpecialisation] = useState('')
  const [createSlotDuration, setCreateSlotDuration] = useState('30')
  const [createWorkingHours, setCreateWorkingHours] = useState(stringifyWorkingHours(DEFAULT_WORKING_HOURS))
  const [editName, setEditName] = useState('')
  const [editEmail, setEditEmail] = useState('')
  const [editSpecialisation, setEditSpecialisation] = useState('')
  const [editSlotDuration, setEditSlotDuration] = useState('30')
  const [editWorkingHours, setEditWorkingHours] = useState(stringifyWorkingHours(DEFAULT_WORKING_HOURS))
  const [leaveStartDate, setLeaveStartDate] = useState('')
  const [leaveEndDate, setLeaveEndDate] = useState('')
  const [leaveReason, setLeaveReason] = useState('')
  const [affectedAppointments, setAffectedAppointments] = useState<AppointmentRecord[]>([])
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const selectedDoctor = useMemo(
    () => doctors.find((doctor) => doctor.id === selectedDoctorId) || null,
    [doctors, selectedDoctorId],
  )

  useEffect(() => {
    void loadDoctors()
  }, [])

  useEffect(() => {
    if (!selectedDoctor && doctors.length > 0) {
      selectDoctor(doctors[0])
    }
  }, [doctors, selectedDoctor])

  async function loadDoctors() {
    try {
      const response = await fetch(`${API_BASE_URL}/api/admin/doctors`, {
        headers: bearerHeader(token),
      })

      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { message?: string; error?: string }
        throw new Error(data.message || data.error || 'Unable to load doctors')
      }

      const data = (await response.json()) as { doctors: DoctorRecord[] }
      setDoctors(data.doctors || [])
      setMessage('')
      setError('')
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load doctors')
    }
  }

  function selectDoctor(doctor: DoctorRecord) {
    setSelectedDoctorId(doctor.id)
    setEditName(doctor.user?.name || '')
    setEditEmail(doctor.user?.email || '')
    setEditSpecialisation(doctor.specialisation)
    setEditSlotDuration(String(doctor.slotDuration))
    setEditWorkingHours(stringifyWorkingHours(doctor.workingHours))
    setLeaveStartDate('')
    setLeaveEndDate('')
    setLeaveReason('')
    setAffectedAppointments([])
    setError('')
    setMessage('')
  }

  async function createDoctor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLoading(true)
    setMessage('')
    setError('')

    try {
      const response = await fetch(`${API_BASE_URL}/api/admin/doctors`, {
        method: 'POST',
        headers: authHeaders(token),
        body: JSON.stringify({
          name: createName,
          email: createEmail,
          password: createPassword,
          specialisation: createSpecialisation,
          slotDuration: Number(createSlotDuration),
          workingHours: parseWorkingHours(createWorkingHours),
        }),
      })

      const data = (await response.json()) as {
        message?: string
        doctor?: DoctorRecord
        error?: string
      }

      if (!response.ok || !data.doctor) {
        throw new Error(data.message || data.error || 'Failed to create doctor')
      }

      setMessage(data.message || 'Doctor profile created')
      setCreateName('')
      setCreateEmail('')
      setCreatePassword('')
      setCreateSpecialisation('')
      setCreateSlotDuration('30')
      setCreateWorkingHours(stringifyWorkingHours(DEFAULT_WORKING_HOURS))
      await loadDoctors()
      selectDoctor(data.doctor)
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Failed to create doctor')
    } finally {
      setLoading(false)
    }
  }

  async function updateDoctor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!selectedDoctorId) {
      setError('Select a doctor first')
      return
    }

    setLoading(true)
    setMessage('')
    setError('')

    try {
      const response = await fetch(`${API_BASE_URL}/api/admin/doctors/${selectedDoctorId}`, {
        method: 'PUT',
        headers: authHeaders(token),
        body: JSON.stringify({
          name: editName,
          email: editEmail,
          specialisation: editSpecialisation,
          slotDuration: Number(editSlotDuration),
          workingHours: parseWorkingHours(editWorkingHours),
        }),
      })

      const data = (await response.json()) as {
        message?: string
        doctor?: DoctorRecord
        error?: string
      }

      if (!response.ok || !data.doctor) {
        throw new Error(data.message || data.error || 'Failed to update doctor')
      }

      setMessage(data.message || 'Doctor profile updated')
      await loadDoctors()
      selectDoctor(data.doctor)
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Failed to update doctor')
    } finally {
      setLoading(false)
    }
  }

  async function deleteDoctor(doctorId: string) {
    const confirmed = window.confirm('Delete this doctor profile and linked account?')

    if (!confirmed) {
      return
    }

    setLoading(true)
    setMessage('')
    setError('')

    try {
      const response = await fetch(`${API_BASE_URL}/api/admin/doctors/${doctorId}`, {
        method: 'DELETE',
        headers: bearerHeader(token),
      })

      const data = (await response.json()) as { message?: string; error?: string }

      if (!response.ok) {
        throw new Error(data.message || data.error || 'Failed to delete doctor')
      }

      setMessage(data.message || 'Doctor profile deleted')
      setSelectedDoctorId('')
      setAffectedAppointments([])
      await loadDoctors()
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Failed to delete doctor')
    } finally {
      setLoading(false)
    }
  }

  async function markLeave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!selectedDoctorId) {
      setError('Select a doctor first')
      return
    }

    setLoading(true)
    setMessage('')
    setError('')

    try {
      const response = await fetch(`${API_BASE_URL}/api/admin/doctors/${selectedDoctorId}/leaves`, {
        method: 'POST',
        headers: authHeaders(token),
        body: JSON.stringify({
          startDate: leaveStartDate,
          endDate: leaveEndDate,
          reason: leaveReason,
        }),
      })

      const data = (await response.json()) as {
        message?: string
        affectedAppointments?: AppointmentRecord[]
        error?: string
      }

      if (!response.ok) {
        throw new Error(data.message || data.error || 'Failed to mark leave')
      }

      setMessage(data.message || 'Leave marked')
      setAffectedAppointments(data.affectedAppointments || [])
      setLeaveStartDate('')
      setLeaveEndDate('')
      setLeaveReason('')
    } catch (leaveError) {
      setError(leaveError instanceof Error ? leaveError.message : 'Failed to mark leave')
    } finally {
      setLoading(false)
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
        .hf-field {
          width: 100%;
          border-radius: 0.75rem;
          border: 1px solid #D8E6E2;
          background: #fff;
          padding: 0.75rem 1rem;
          font-size: 0.875rem;
          outline: none;
          transition: border-color 0.15s ease, box-shadow 0.15s ease;
        }
        .hf-field:focus { border-color: #0E7C7B; box-shadow: 0 0 0 4px rgba(14,124,123,0.12); }
        .hf-label { display: block; margin-bottom: 0.375rem; font-size: 13px; font-weight: 500; color: #3F5952; }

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
                Admin console
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onSignOut}
            className="rounded-full border border-white/20 px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 hover:bg-white/10"
          >
            Sign out
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-10">
        {/* PAGE INTRO */}
        <div className="hf-card mb-6">
          <p className="hf-mono text-xs font-semibold uppercase tracking-[0.3em] text-[#0E7C7B]">
            Clinic management
          </p>
          <h1 className="hf-display mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
            Manage doctor profiles and leave conflicts
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-[#3F5952]">
            Create doctor accounts, edit profiles, and mark leave windows while checking for
            affected appointments. Doctors don't self-register — every account starts here.
          </p>
        </div>

        {(message || error) && (
          <div className="hf-card mb-6 space-y-3">
            {message ? (
              <p className="rounded-2xl bg-[#0E7C7B]/8 px-4 py-3 text-sm text-[#0E7C7B]">{message}</p>
            ) : null}
            {error ? (
              <p className="rounded-2xl bg-[#FF6B4A]/10 px-4 py-3 text-sm text-[#B23A22]">{error}</p>
            ) : null}
          </div>
        )}

        <section className="grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
          <div className="space-y-6">
            {/* CREATE DOCTOR */}
            <div className="hf-card rounded-[28px] border border-[#0A1F1C]/8 bg-white p-6 shadow-[0_20px_50px_-30px_rgba(10,31,28,0.25)] sm:p-8">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0E7C7B]/12 text-[#0E7C7B]">
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                </span>
                <div>
                  <h2 className="hf-display text-xl font-semibold tracking-tight">Create doctor</h2>
                  <p className="text-sm text-[#3F5952]">Creates the linked doctor user and profile together.</p>
                </div>
              </div>

              <form className="mt-6 grid gap-4 sm:grid-cols-2" onSubmit={createDoctor}>
                <label className="block">
                  <span className="hf-label">Name</span>
                  <input
                    value={createName}
                    onChange={(event) => setCreateName(event.target.value)}
                    className="hf-field"
                    placeholder="Dr. Maya Rao"
                  />
                </label>

                <label className="block">
                  <span className="hf-label">Email</span>
                  <input
                    type="email"
                    value={createEmail}
                    onChange={(event) => setCreateEmail(event.target.value)}
                    className="hf-field"
                    placeholder="doctor@example.com"
                  />
                </label>

                <label className="block">
                  <span className="hf-label">Password</span>
                  <input
                    type="password"
                    value={createPassword}
                    onChange={(event) => setCreatePassword(event.target.value)}
                    className="hf-field"
                    placeholder="Temporary password"
                  />
                </label>

                <label className="block">
                  <span className="hf-label">Specialisation</span>
                  <input
                    value={createSpecialisation}
                    onChange={(event) => setCreateSpecialisation(event.target.value)}
                    className="hf-field"
                    placeholder="Cardiology"
                  />
                </label>

                <label className="block sm:col-span-2">
                  <span className="hf-label">Slot duration (minutes)</span>
                  <input
                    type="number"
                    min="5"
                    value={createSlotDuration}
                    onChange={(event) => setCreateSlotDuration(event.target.value)}
                    className="hf-field sm:max-w-[200px]"
                  />
                </label>

                <label className="block sm:col-span-2">
                  <span className="hf-label">Working hours JSON</span>
                  <textarea
                    value={createWorkingHours}
                    onChange={(event) => setCreateWorkingHours(event.target.value)}
                    rows={8}
                    className="hf-field hf-mono !text-[13px] leading-6"
                  />
                </label>

                <button
                  type="submit"
                  disabled={loading}
                  className="group relative sm:col-span-2 overflow-hidden rounded-xl bg-[#0A1F1C] px-4 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#123832] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span className="relative z-10">{loading ? 'Saving...' : 'Create doctor profile'}</span>
                  <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/10 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
                </button>
              </form>
            </div>

            {/* SELECTED DOCTOR: EDIT + LEAVE */}
            <div className="hf-card rounded-[28px] border border-[#0A1F1C]/8 bg-white p-6 shadow-[0_20px_50px_-30px_rgba(10,31,28,0.25)] sm:p-8">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="hf-display text-xl font-semibold tracking-tight">Selected doctor</h2>
                  <p className="mt-1 text-sm text-[#3F5952]">
                    Update profile details or mark leave for the selected doctor.
                  </p>
                </div>
                <div className="rounded-full bg-[#E7EFEC] px-4 py-2 text-sm font-medium text-[#3F5952]">
                  {selectedDoctor ? selectedDoctor.user?.name || selectedDoctor.specialisation : 'None selected'}
                </div>
              </div>

              <form className="mt-6 grid gap-4 sm:grid-cols-2" onSubmit={updateDoctor}>
                <label className="block">
                  <span className="hf-label">Name</span>
                  <input value={editName} onChange={(event) => setEditName(event.target.value)} className="hf-field" />
                </label>

                <label className="block">
                  <span className="hf-label">Email</span>
                  <input
                    type="email"
                    value={editEmail}
                    onChange={(event) => setEditEmail(event.target.value)}
                    className="hf-field"
                  />
                </label>

                <label className="block">
                  <span className="hf-label">Specialisation</span>
                  <input
                    value={editSpecialisation}
                    onChange={(event) => setEditSpecialisation(event.target.value)}
                    className="hf-field"
                  />
                </label>

                <label className="block">
                  <span className="hf-label">Slot duration (minutes)</span>
                  <input
                    type="number"
                    min="5"
                    value={editSlotDuration}
                    onChange={(event) => setEditSlotDuration(event.target.value)}
                    className="hf-field"
                  />
                </label>

                <label className="block sm:col-span-2">
                  <span className="hf-label">Working hours JSON</span>
                  <textarea
                    value={editWorkingHours}
                    onChange={(event) => setEditWorkingHours(event.target.value)}
                    rows={8}
                    className="hf-field hf-mono !text-[13px] leading-6"
                  />
                </label>

                <button
                  type="submit"
                  disabled={loading || !selectedDoctorId}
                  className="rounded-xl bg-[#0E7C7B] px-4 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#12938F] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loading ? 'Updating...' : 'Update doctor profile'}
                </button>

                <button
                  type="button"
                  disabled={loading || !selectedDoctorId}
                  onClick={() => {
                    if (selectedDoctorId) {
                      void deleteDoctor(selectedDoctorId)
                    }
                  }}
                  className="rounded-xl bg-[#FF6B4A]/10 px-4 py-3 text-sm font-semibold text-[#B23A22] ring-1 ring-[#FF6B4A]/30 transition-colors duration-150 hover:bg-[#FF6B4A]/16 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Delete doctor
                </button>
              </form>

              <div className="mt-8 border-t border-[#E7EFEC] pt-6">
                <div className="flex items-center gap-2">
                  <span className="hf-mono rounded-full bg-[#F5A524]/12 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#96650C]">
                    Leave
                  </span>
                  <p className="text-sm text-[#3F5952]">Mark time off and detect booking conflicts.</p>
                </div>

                <form className="mt-4 grid gap-4 sm:grid-cols-2" onSubmit={markLeave}>
                  <label className="block">
                    <span className="hf-label">Leave start date</span>
                    <input
                      type="date"
                      value={leaveStartDate}
                      onChange={(event) => setLeaveStartDate(event.target.value)}
                      className="hf-field"
                    />
                  </label>

                  <label className="block">
                    <span className="hf-label">Leave end date</span>
                    <input
                      type="date"
                      value={leaveEndDate}
                      onChange={(event) => setLeaveEndDate(event.target.value)}
                      className="hf-field"
                    />
                  </label>

                  <label className="block sm:col-span-2">
                    <span className="hf-label">Reason</span>
                    <textarea
                      value={leaveReason}
                      onChange={(event) => setLeaveReason(event.target.value)}
                      rows={4}
                      className="hf-field"
                      placeholder="Vacation, conference, emergency, etc."
                    />
                  </label>

                  <button
                    type="submit"
                    disabled={loading || !selectedDoctorId}
                    className="sm:col-span-2 rounded-xl bg-[#F5A524]/14 px-4 py-3 text-sm font-semibold text-[#96650C] ring-1 ring-[#F5A524]/30 transition-colors duration-150 hover:bg-[#F5A524]/22 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {loading ? 'Checking appointments...' : 'Mark leave and detect conflicts'}
                  </button>
                </form>

                <div className="mt-6 rounded-2xl bg-[#F7FAF9] p-5">
                  <h3 className="hf-display font-semibold text-[#0A1F1C]">Affected appointments</h3>
                  <p className="mt-1 text-sm text-[#3F5952]">
                    These bookings overlap with the marked leave window.
                  </p>
                  <div className="mt-4 space-y-2.5">
                    {affectedAppointments.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-[#D8E6E2] px-4 py-5 text-sm text-[#7C948C]">
                        No affected appointments yet.
                      </p>
                    ) : (
                      affectedAppointments.map((appointment) => (
                        <article
                          key={appointment.id}
                          className="hf-lift rounded-xl bg-white px-4 py-3.5 ring-1 ring-[#E7EFEC]"
                        >
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                              <p className="font-semibold text-[#0A1F1C]">
                                {appointment.patient?.name || 'Unknown patient'}
                              </p>
                              <p className="hf-mono mt-0.5 text-xs text-[#7C948C]">
                                {formatDateForInput(appointment.date)} · {appointment.timeSlot}
                              </p>
                            </div>
                            <span className="hf-mono inline-flex w-fit rounded-full bg-[#FF6B4A]/12 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#B23A22]">
                              {appointment.status}
                            </span>
                          </div>
                        </article>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* DOCTOR LIST */}
          <div className="hf-card rounded-[28px] border border-[#0A1F1C]/8 bg-white p-6 shadow-[0_20px_50px_-30px_rgba(10,31,28,0.25)] sm:p-8">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="hf-display text-xl font-semibold tracking-tight">Doctors</h2>
                <p className="mt-1 text-sm text-[#3F5952]">Select a doctor to edit their profile or mark leave.</p>
              </div>
              <button
                type="button"
                onClick={() => void loadDoctors()}
                className="rounded-full bg-[#E7EFEC] px-4 py-2 text-sm font-semibold text-[#3F5952] transition-colors duration-150 hover:bg-[#DBE7E2]"
              >
                Refresh
              </button>
            </div>

            <div className="mt-6 space-y-3">
              {doctors.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-[#D8E6E2] px-4 py-6 text-center text-sm text-[#7C948C]">
                  No doctors created yet.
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
                          <p className="font-semibold text-[#0A1F1C]">{doctor.user?.name || 'Unnamed doctor'}</p>
                          <p className="text-sm text-[#3F5952]">
                            {doctor.user?.email || 'No email'} · {doctor.specialisation}
                          </p>
                          <p className="hf-mono mt-1.5 text-[11px] uppercase tracking-[0.15em] text-[#7C948C]">
                            {doctor.slotDuration} min slots
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 gap-2">
                        <button
                          type="button"
                          onClick={() => selectDoctor(doctor)}
                          className="rounded-full bg-[#0A1F1C] px-4 py-2 text-xs font-semibold text-white transition-colors duration-150 hover:bg-[#123832]"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteDoctor(doctor.id)}
                          className="rounded-full bg-[#FF6B4A]/10 px-4 py-2 text-xs font-semibold text-[#B23A22] ring-1 ring-[#FF6B4A]/30 transition-colors duration-150 hover:bg-[#FF6B4A]/18"
                        >
                          Delete
                        </button>
                      </div>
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
        </section>
      </main>
    </div>
  )
}