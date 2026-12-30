import React, { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { terminal as hairlineTerminal } from '@lucasmarkes/hairline'
import { Lock, ShieldCheck } from 'lucide-react'
import { en } from '../i18n/en'
import { useAuth } from '../lib/auth'
import { getDefaultRouteForUser } from '../lib/routing'

const DEMO_ROLES = [
  { label: 'Ops Manager', email: 'ops_manager@demo.deshline.bd' },
  { label: 'Booking Clerk', email: 'booking_clerk@demo.deshline.bd' },
  { label: 'Dispatcher', email: 'central_dispatcher@demo.deshline.bd' },
  { label: 'Lineman', email: 'lineman@demo.deshline.bd' },
  { label: 'Accounts', email: 'accounts@demo.deshline.bd' },
]

export function LoginPage() {
  const { login, user } = useAuth()
  const navigate = useNavigate()
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const artRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (user) {
      navigate(getDefaultRouteForUser(user), { replace: true })
    }
  }, [user, navigate])

  useEffect(() => {
    const node = artRef.current
    if (!node) return
    try {
      const instance = hairlineTerminal(node, { intensity: 0.45, theme: 'dark' })
      return () => instance?.destroy?.()
    } catch {
      return undefined
    }
  }, [])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      await login(identifier.trim(), password)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-stone-100 flex items-center justify-center p-4">
      <div className="w-full max-w-4xl bg-white border border-stone-200 rounded-2xl shadow-[0_10px_30px_rgba(12,18,25,0.08)] overflow-hidden grid grid-cols-1 md:grid-cols-2">
        <div className="hidden md:flex flex-col justify-between bg-[#0C1219] text-slate-100 p-8 relative">
          <div>
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-teal-500/15 border border-teal-400/20 text-teal-300 text-[11px] font-bold tracking-[0.08em] uppercase">
              <ShieldCheck size={13} />
              STAFF-ONLY TRANSIT OS
            </div>
            <h1 className="mt-4 text-2xl font-extrabold tracking-[-0.02em] text-white">
              DeshLine Intercity Operations
            </h1>
            <p className="mt-2 text-sm text-slate-400 leading-relaxed">
              Unified dispatch, 2D/3D segment ticketing, Ed25519 QR verification, workshop, parcels, and owner settlements.
            </p>
          </div>
          <div ref={artRef} className="w-full max-w-[240px] mx-auto my-6" aria-hidden="true" />
          <div className="flex items-center gap-2 text-xs text-slate-400 border-t border-slate-800 pt-4">
            <Lock size={13} className="text-teal-400 shrink-0" />
            <span>{en.login.idleNotice}</span>
          </div>
        </div>

        <div className="p-6 sm:p-9 flex flex-col justify-center">
          <div className="md:hidden mb-4 flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-teal-700" />
            <span className="text-xs font-bold text-teal-800 uppercase tracking-[0.08em]">
              DeshLine Transit OS
            </span>
          </div>
          <h2 className="text-2xl font-bold tracking-[-0.02em] text-slate-900">{en.login.title}</h2>
          <p className="mt-1 text-sm text-slate-600">{en.login.subtitle}</p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {error && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700"
              >
                {error}
              </div>
            )}

            <div>
              <label htmlFor="identifier" className="block text-xs font-semibold uppercase tracking-wide text-slate-700 mb-1.5">
                {en.login.identifierLabel}
              </label>
              <input
                id="identifier"
                type="text"
                required
                autoComplete="username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder={en.login.identifierPlaceholder}
                className="w-full min-h-[44px] px-3.5 rounded-lg border border-stone-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-xs font-semibold uppercase tracking-wide text-slate-700 mb-1.5">
                {en.login.passwordLabel}
              </label>
              <input
                id="password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-lg border border-stone-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] rounded-lg bg-teal-700 text-white font-semibold text-sm hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting ? en.login.signingIn : en.login.submit}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-stone-200">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Demo Quick Fill (Password: DemoPass123!)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {DEMO_ROLES.map((r) => (
                <button
                  key={r.email}
                  type="button"
                  onClick={() => {
                    setIdentifier(r.email)
                    setPassword('DemoPass123!')
                  }}
                  className="px-2.5 py-1.5 rounded-md border border-stone-200 bg-stone-50 text-xs font-medium text-slate-700 hover:bg-stone-100"
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
