import React, { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { terminal as hairlineTerminal } from '@lucasmarkes/hairline'
import { ArrowRight, Bus, Eye, EyeOff } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { getDefaultRouteForUser } from '../lib/routing'

const DEMO_ROLES = [
  { label: 'Ops', email: 'ops_manager@demo.deshline.bd' },
  { label: 'Clerk', email: 'booking_clerk@demo.deshline.bd' },
  { label: 'Dispatch', email: 'central_dispatcher@demo.deshline.bd' },
  { label: 'Lineman', email: 'lineman@demo.deshline.bd' },
  { label: 'Accounts', email: 'accounts@demo.deshline.bd' },
]

export function LoginPage() {
  const { login, user } = useAuth()
  const navigate = useNavigate()
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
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
      const instance = hairlineTerminal(node, { intensity: 0.35, theme: 'dark' })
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
      setError(err instanceof Error ? err.message : 'Invalid credentials')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-stone-100 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-[880px] bg-white border border-stone-200/90 rounded-3xl shadow-[0_24px_60px_-15px_rgba(12,18,25,0.12)] overflow-hidden grid grid-cols-1 md:grid-cols-12">
        {/* Left Aesthetic Brand Panel */}
        <div className="hidden md:flex md:col-span-5 flex-col justify-between bg-[#0C1219] text-white p-8 relative overflow-hidden">
          <div className="absolute -top-24 -left-24 w-64 h-64 rounded-full bg-teal-500/10 blur-3xl pointer-events-none" />
          <div className="absolute -bottom-24 -right-24 w-64 h-64 rounded-full bg-teal-400/10 blur-3xl pointer-events-none" />

          <div className="relative z-10 flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-teal-600/20 border border-teal-500/30 flex items-center justify-center text-teal-400">
              <Bus size={18} />
            </div>
            <span className="font-bold tracking-tight text-base">DeshLine</span>
          </div>

          <div ref={artRef} className="relative z-10 w-full max-w-[210px] mx-auto my-4 opacity-90" aria-hidden="true" />

          <div className="relative z-10">
            <p className="text-lg font-bold tracking-tight text-white leading-snug">
              Intercity Transit OS
            </p>
            <p className="mt-1 text-xs text-slate-400">Dhaka · Chattogram · Nationwide</p>
          </div>
        </div>

        {/* Right Clean Form */}
        <div className="md:col-span-7 p-7 sm:p-11 flex flex-col justify-center">
          <div className="md:hidden flex items-center gap-2 mb-6">
            <div className="w-8 h-8 rounded-lg bg-teal-700 text-white flex items-center justify-center">
              <Bus size={16} />
            </div>
            <span className="font-bold text-slate-900 tracking-tight">DeshLine</span>
          </div>

          <h1 className="text-2xl font-extrabold tracking-[-0.02em] text-slate-900">Sign in</h1>
          <p className="mt-1 text-sm text-slate-500">Staff operations portal</p>

          <form onSubmit={handleSubmit} className="mt-7 space-y-4">
            {error && (
              <div
                role="alert"
                className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-700"
              >
                {error}
              </div>
            )}

            <div>
              <label htmlFor="identifier" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Email or Phone
              </label>
              <input
                id="identifier"
                type="text"
                required
                autoComplete="username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="name@deshline.bd"
                className="w-full min-h-[46px] px-3.5 rounded-xl border border-stone-300 bg-stone-50/50 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700 transition-all"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPw ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full min-h-[46px] pl-3.5 pr-11 rounded-xl border border-stone-300 bg-stone-50/50 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-700 transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700"
                >
                  {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[46px] rounded-xl bg-teal-700 text-white font-semibold text-sm hover:bg-teal-800 disabled:opacity-60 transition-all flex items-center justify-center gap-2 cursor-pointer shadow-sm"
            >
              <span>{submitting ? 'Signing in...' : 'Continue'}</span>
              {!submitting && <ArrowRight size={16} />}
            </button>
          </form>

          <div className="mt-7 pt-5 border-t border-stone-100 flex items-center justify-between gap-2 flex-wrap">
            <span className="text-[11px] font-medium text-slate-400">Demo:</span>
            <div className="flex flex-wrap gap-1.5">
              {DEMO_ROLES.map((r) => (
                <button
                  key={r.email}
                  type="button"
                  onClick={() => {
                    setIdentifier(r.email)
                    setPassword('DemoPass123!')
                  }}
                  className="px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-stone-200/70 text-[11px] font-semibold text-slate-700 transition-colors"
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
