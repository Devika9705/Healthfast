import { useState, type FormEvent } from 'react'
import type { AuthMode, AuthUser } from '../types'
import { API_BASE_URL, TOKEN_STORAGE_KEY } from '../lib/constants'

type AuthScreenProps = {
  onAuthenticated: (token: string, user: AuthUser) => void
}

// A stylised heartbeat trace — flat, then a spike, then a settle. Reused
// twice: once as a faint static "track" and once as the animated pulse
// that runs along it, so the line always looks continuous.
const ECG_PATH =
  'M0,40 L60,40 L75,10 L95,70 L115,20 L130,40 L180,40 L195,15 L215,65 L235,25 L250,40 L400,40'

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [status, setStatus] = useState('')
  const [statusTone, setStatusTone] = useState<'neutral' | 'error'>('neutral')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLoading(true)
    setStatus('')

    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/signup'
      const payload =
        mode === 'login' ? { email, password } : { name, email, password, role: 'patient' }

      const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      })

      const data = (await response.json()) as {
        message?: string
        token?: string
        user?: AuthUser
        error?: string
      }

      if (!response.ok || !data.token || !data.user) {
        throw new Error(data.message || data.error || 'Authentication failed')
      }

      window.localStorage.setItem(TOKEN_STORAGE_KEY, data.token)
      setStatus(data.message || 'Authenticated')
      setStatusTone('neutral')
      onAuthenticated(data.token, data.user)
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Something went wrong')
      setStatusTone('error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="hf-auth relative flex min-h-screen items-center justify-center overflow-hidden bg-[#EFF5F2] px-4 py-10 sm:px-6">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@500&display=swap');

        .hf-auth { font-family: 'IBM Plex Sans', ui-sans-serif, system-ui, sans-serif; }
        .hf-display { font-family: 'Space Grotesk', ui-sans-serif, system-ui, sans-serif; }
        .hf-mono { font-family: 'IBM Plex Mono', ui-monospace, monospace; }

        .hf-ecg-track {
          stroke-dasharray: 1400;
          stroke-dashoffset: 1400;
          animation: hf-ecg-run 3.6s linear infinite;
        }
        .hf-ecg-track.hf-fast { animation-duration: 1s; }
        @keyframes hf-ecg-run { to { stroke-dashoffset: 0; } }

        @keyframes hf-drift {
          0%, 100% { transform: translate3d(0, 0, 0); }
          50% { transform: translate3d(0, -14px, 0); }
        }
        .hf-orb { animation: hf-drift 9s ease-in-out infinite; }

        .hf-rise { animation: hf-rise 0.7s cubic-bezier(0.16, 1, 0.3, 1) both; }
        @keyframes hf-rise {
          from { opacity: 0; transform: translateY(22px); }
          to { opacity: 1; transform: translateY(0); }
        }

        @media (prefers-reduced-motion: reduce) {
          .hf-ecg-track, .hf-orb, .hf-rise { animation: none !important; }
        }
      `}</style>

      {/* ambient background glow */}
      <div
        aria-hidden="true"
        className="hf-orb pointer-events-none absolute -left-24 top-10 h-72 w-72 rounded-full bg-[#1FA98B]/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="hf-orb pointer-events-none absolute -right-16 bottom-0 h-80 w-80 rounded-full bg-[#FF6B4A]/15 blur-3xl"
        style={{ animationDelay: '3s' }}
      />

      <section className="hf-rise relative w-full max-w-5xl overflow-hidden rounded-[28px] border border-[#0A1F1C]/10 bg-white shadow-[0_30px_80px_-30px_rgba(10,31,28,0.45)]">
        <div className="grid lg:grid-cols-[1.05fr_0.95fr]">
          {/* LEFT — clinical hero panel */}
          <div className="relative flex flex-col justify-between overflow-hidden bg-[#0A1F1C] px-8 py-10 text-[#F4FBF8] sm:px-12 sm:py-14">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-[0.05]"
              style={{
                backgroundImage:
                  'linear-gradient(#F4FBF8 1px, transparent 1px), linear-gradient(90deg, #F4FBF8 1px, transparent 1px)',
                backgroundSize: '28px 28px',
              }}
            />

            <div className="relative">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#FF6B4A] text-[#0A1F1C]">
                  <svg
                    viewBox="0 0 24 24"
                    className="h-5 w-5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M20.5 8.5c0 5-8.5 10.5-8.5 10.5S3.5 13.5 3.5 8.5a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20.5 8.5Z" />
                  </svg>
                </span>
                <span className="hf-display text-lg font-semibold tracking-tight">Healthfast</span>
              </div>

              <p className="mt-10 text-xs font-semibold uppercase tracking-[0.3em] text-[#7FD9C4]">
                Patient · Doctor · Admin
              </p>
              <h1 className="hf-display mt-4 text-4xl font-semibold leading-[1.08] tracking-tight sm:text-[2.75rem]">
                Care that moves
                <br />
                as fast as you need it.
              </h1>
              <p className="mt-5 max-w-md text-[15px] leading-7 text-[#C7DDD5]">
                One account for booking visits, sharing symptoms ahead of time, and
                getting a clear summary after — built to keep patients and doctors
                moving in sync.
              </p>
            </div>

            {/* signature element — animated ECG trace, speeds up while submitting */}
            <div className="relative mt-12">
              <svg viewBox="0 0 400 80" className="h-16 w-full text-[#FF6B4A]" preserveAspectRatio="none">
                <path d={ECG_PATH} fill="none" stroke="currentColor" strokeOpacity="0.18" strokeWidth="2" />
                <path
                  d={ECG_PATH}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.25"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className={`hf-ecg-track ${loading ? 'hf-fast' : ''}`}
                />
              </svg>
              <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-4 text-xs">
                <div className="flex items-center gap-2 text-[#7FD9C4]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#7FD9C4]" />
                  <span className="hf-mono">system status: online</span>
                </div>
                <span className="hf-mono text-[#C7DDD5]/70">v1.0 · MERN</span>
              </div>
            </div>
          </div>

          {/* RIGHT — auth form panel */}
          <div className="flex flex-col justify-center bg-[#F7FAF9] px-8 py-10 sm:px-12 sm:py-14">
            <div className="mx-auto w-full max-w-sm">
              <p className="hf-mono text-[11px] font-semibold uppercase tracking-[0.25em] text-[#0E7C7B]">
                {mode === 'login' ? 'Welcome back' : 'Create your account'}
              </p>
              <h2 className="hf-display mt-2 text-2xl font-semibold tracking-tight text-[#0A1F1C]">
                {mode === 'login' ? 'Sign in to Healthfast' : 'Join as a patient'}
              </h2>

              <div className="mt-6 flex rounded-full bg-[#E7EFEC] p-1 text-sm font-semibold text-[#3F5952]">
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className={`flex-1 rounded-full px-4 py-2.5 transition-all duration-200 ${
                    mode === 'login' ? 'bg-[#0A1F1C] text-white shadow-sm' : 'hover:text-[#0A1F1C]'
                  }`}
                >
                  Log in
                </button>
                <button
                  type="button"
                  onClick={() => setMode('signup')}
                  className={`flex-1 rounded-full px-4 py-2.5 transition-all duration-200 ${
                    mode === 'signup' ? 'bg-[#0A1F1C] text-white shadow-sm' : 'hover:text-[#0A1F1C]'
                  }`}
                >
                  Sign up
                </button>
              </div>

              <form className="mt-7 space-y-4" onSubmit={handleSubmit}>
                {mode === 'signup' ? (
                  <label className="block">
                    <span className="mb-1.5 block text-[13px] font-medium text-[#3F5952]">Full name</span>
                    <input
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      className="w-full rounded-xl border border-[#D8E6E2] bg-white px-4 py-3 text-[#0A1F1C] outline-none transition-all duration-150 placeholder:text-[#9FB6AF] focus:border-[#0E7C7B] focus:ring-4 focus:ring-[#0E7C7B]/12"
                      placeholder="Aarav Shah"
                    />
                  </label>
                ) : null}

                <label className="block">
                  <span className="mb-1.5 block text-[13px] font-medium text-[#3F5952]">Email</span>
                  <input
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className="w-full rounded-xl border border-[#D8E6E2] bg-white px-4 py-3 text-[#0A1F1C] outline-none transition-all duration-150 placeholder:text-[#9FB6AF] focus:border-[#0E7C7B] focus:ring-4 focus:ring-[#0E7C7B]/12"
                    placeholder="you@example.com"
                  />
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-[13px] font-medium text-[#3F5952]">Password</span>
                  <input
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className="w-full rounded-xl border border-[#D8E6E2] bg-white px-4 py-3 text-[#0A1F1C] outline-none transition-all duration-150 placeholder:text-[#9FB6AF] focus:border-[#0E7C7B] focus:ring-4 focus:ring-[#0E7C7B]/12"
                    placeholder="••••••••"
                  />
                </label>

                {mode === 'signup' ? (
                  <p className="rounded-xl bg-[#0E7C7B]/8 px-4 py-3 text-[13px] leading-5 text-[#0E7C7B]">
                    New accounts are registered as <span className="font-semibold">patients</span>.
                    Doctor and admin access is set up by your clinic administrator.
                  </p>
                ) : null}

                <button
                  type="submit"
                  disabled={loading}
                  className="group relative w-full overflow-hidden rounded-xl bg-[#0A1F1C] px-4 py-3.5 text-sm font-semibold text-white transition-all duration-200 hover:bg-[#123832] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span className="relative z-10 flex items-center justify-center gap-2">
                    {loading ? (
                      <>
                        <span className="h-1.5 w-1.5 animate-ping rounded-full bg-[#FF6B4A]" />
                        Please wait...
                      </>
                    ) : mode === 'login' ? (
                      'Sign in'
                    ) : (
                      'Create account'
                    )}
                  </span>
                  <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/10 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
                </button>
              </form>

              {status ? (
                <p
                  className={`mt-5 rounded-xl px-4 py-3 text-sm ${
                    statusTone === 'error' ? 'bg-[#FF6B4A]/10 text-[#B23A22]' : 'bg-[#0E7C7B]/8 text-[#0E7C7B]'
                  }`}
                >
                  {status}
                </p>
              ) : null}

              <p className="mt-8 text-center text-xs text-[#7C948C]">
                Protected access for patients, doctors, and clinic admins.
              </p>
            </div>
          </div>
        </div>
      </section>
    </main>
  )
}