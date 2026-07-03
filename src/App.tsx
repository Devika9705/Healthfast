import { useEffect, useState } from 'react'
import type { AuthUser } from './types'
import { API_BASE_URL, TOKEN_STORAGE_KEY } from './lib/constants'
import { bearerHeader } from './lib/api'
import { AuthScreen } from './components/AuthScreen'
import { AdminDashboard } from './components/AdminDashboard'
import { DoctorDashboard } from './components/DoctorDashboard'
import { PatientDashboard } from './components/PatientDashboard'

function App() {
  const [token, setToken] = useState<string | null>(null)
  const [user, setUser] = useState<AuthUser | null>(null)
  const [checkingSession, setCheckingSession] = useState(true)

  useEffect(() => {
    const storedToken = window.localStorage.getItem(TOKEN_STORAGE_KEY)

    if (!storedToken) {
      setCheckingSession(false)
      return
    }

    setToken(storedToken)
    void fetchCurrentUser(storedToken).finally(() => setCheckingSession(false))
  }, [])

  async function fetchCurrentUser(currentToken: string) {
    try {
      const response = await fetch(`${API_BASE_URL}/api/auth/me`, {
        headers: bearerHeader(currentToken),
      })

      if (!response.ok) {
        throw new Error('Session expired')
      }

      const data = (await response.json()) as { user: AuthUser }
      setUser(data.user)
    } catch {
      handleSignOut()
    }
  }

  function handleAuthenticated(newToken: string, newUser: AuthUser) {
    setToken(newToken)
    setUser(newUser)
  }

  function handleSignOut() {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY)
    setToken(null)
    setUser(null)
  }

  if (checkingSession) {
    return (
      <main className="flex min-h-screen items-center justify-center px-6 py-12">
        <p className="text-sm font-medium text-slate-500">Loading...</p>
      </main>
    )
  }

  if (!token || !user) {
    return <AuthScreen onAuthenticated={handleAuthenticated} />
  }

  if (user.role === 'admin') {
    return <AdminDashboard token={token} onSignOut={handleSignOut} />
  }

  if (user.role === 'doctor') {
    return (
      <DoctorDashboard
        token={token}
        user={user}
        onSignOut={handleSignOut}
        onUserUpdated={() => void fetchCurrentUser(token)}
      />
    )
  }

  if (user.role === 'patient') {
    return (
      <PatientDashboard
        token={token}
        user={user}
        onSignOut={handleSignOut}
        onUserUpdated={() => void fetchCurrentUser(token)}
      />
    )
  }

  // Unknown role — shouldn't normally happen, but keep a safe fallback
  // instead of a blank screen.
  return (
    <main className="flex min-h-screen items-center justify-center px-6 py-12">
      <section className="w-full max-w-xl rounded-3xl border border-slate-200 bg-white/90 p-8 shadow-2xl shadow-slate-300/40 backdrop-blur">
        <p className="text-sm font-semibold uppercase tracking-[0.3em] text-sky-600">Authenticated</p>
        <h1 className="mt-4 text-4xl font-black tracking-tight text-slate-900">Welcome, {user.name}</h1>
        <p className="mt-3 text-base text-slate-600">
          {user.email} · {user.role}
        </p>
        <p className="mt-4 text-sm text-slate-500">
          This account role isn't recognized by the app yet.
        </p>
        <button
          type="button"
          onClick={handleSignOut}
          className="mt-6 inline-flex items-center justify-center rounded-full bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-700"
        >
          Sign out
        </button>
      </section>
    </main>
  )
}

export default App