import React, { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  Bus,
  Clock,
  Eye,
  EyeOff,
  Globe,
  Headphones,
  Home,
  Info,
  Mail,
  MapPin,
  Package,
  Phone,
  ShieldCheck,
  Wrench,
} from 'lucide-react'
import { useAuth } from '../lib/auth'
import { getDefaultRouteForUser } from '../lib/routing'

const DEMO_ROLES = [
  { label: 'Ops', email: 'ops_manager@demo.deshline.bd' },
  { label: 'Clerk', email: 'booking_clerk@demo.deshline.bd' },
  { label: 'Dispatch', email: 'central_dispatcher@demo.deshline.bd' },
  { label: 'Lineman', email: 'lineman@demo.deshline.bd' },
  { label: 'Accounts', email: 'accounts@demo.deshline.bd' },
]

const CORRIDORS = [
  { route: 'Dhaka — Chattogram', time: '5h 30m', coaches: 'AC · Non-AC' },
  { route: 'Dhaka — Cox’s Bazar', time: '8h 45m', coaches: 'Sleeper · AC' },
  { route: 'Dhaka — Sylhet', time: '5h 15m', coaches: 'AC · Non-AC' },
  { route: 'Dhaka — Rajshahi', time: '5h 40m', coaches: 'AC · Non-AC' },
]

const FLEET_CLASSES = [
  { name: 'Scania AC Coach', badge: '2×2 Luxury', tone: 'bg-teal-500/20 text-teal-300 border-teal-500/30' },
  { name: 'Hino Non-AC', badge: 'Highway Express', tone: 'bg-sky-500/20 text-sky-300 border-sky-500/30' },
  { name: 'Double-Deck Sleeper', badge: 'Upper & Lower', tone: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
]

export function LoginPage() {
  const { login, user } = useAuth()
  const navigate = useNavigate()
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [cardTab, setCardTab] = useState<'login' | 'routes'>('login')
  const loginInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (user) {
      navigate(getDefaultRouteForUser(user), { replace: true })
    }
  }, [user, navigate])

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

  const focusLogin = () => {
    setCardTab('login')
    window.scrollTo({ top: 0, behavior: 'smooth' })
    setTimeout(() => loginInputRef.current?.focus(), 200)
  }

  return (
    <div id="home" className="min-h-screen bg-[#0c1219] text-white flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 h-16 bg-[#0c1219]/90 backdrop-blur-md border-b border-white/10 px-4 sm:px-8 flex items-center justify-between">
        <a href="#home" className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-teal-600/20 border border-teal-500/40 text-teal-400 flex items-center justify-center">
            <Bus size={18} />
          </div>
          <span className="font-bold text-amber-400 tracking-tight text-base">DeshLine</span>
        </a>

        <nav className="flex items-center gap-2 sm:gap-6 text-xs sm:text-sm font-medium">
          <a href="#home" className="hidden md:inline-flex items-center gap-1.5 text-amber-400 border-b-2 border-amber-400 pb-0.5">
            <Home size={14} /> Home
          </a>
          <a href="#about" className="hidden md:inline-flex items-center gap-1.5 text-slate-300 hover:text-white transition-colors">
            <Info size={14} /> About
          </a>
          <a href="#services" className="hidden md:inline-flex items-center gap-1.5 text-slate-300 hover:text-white transition-colors">
            <Wrench size={14} /> Services
          </a>
          <a href="#contact" className="hidden sm:inline-flex items-center gap-1.5 text-slate-300 hover:text-white transition-colors">
            <Phone size={14} /> Contact
          </a>
          <button
            type="button"
            onClick={focusLogin}
            className="min-h-[38px] px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs sm:text-sm transition-colors cursor-pointer"
          >
            Login
          </button>
        </nav>
      </header>

      {/* Atmospheric Dark Hero + Glassmorphic Login Card */}
      <section className="relative overflow-hidden py-12 sm:py-16 lg:py-20 px-4 sm:px-8 border-b border-white/10">
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 18% 72%, rgba(245, 158, 11, 0.16), transparent 44%), radial-gradient(circle at 76% 24%, rgba(15, 118, 110, 0.34), transparent 50%), linear-gradient(135deg, #070b10 0%, #0d1720 55%, #13222b 100%)',
          }}
        />
        <div
          className="absolute inset-0 opacity-[0.07] pointer-events-none"
          style={{
            backgroundImage: 'radial-gradient(#94a3b8 1px, transparent 1px)',
            backgroundSize: '24px 24px',
          }}
        />

        <div className="relative z-10 max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Left Hero Copy + Live Fleet Showcase Strip */}
          <div className="lg:col-span-7 space-y-6 animate-fade-up">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-600/20 border border-teal-500/30 text-teal-300 text-xs font-semibold">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" /> Intercity Operations Portal
            </div>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.1] text-white">
              Smart Fleet. <span className="text-amber-400">Live Dispatch.</span>
            </h1>
            <p className="text-sm sm:text-base text-slate-300 max-w-lg">
              Counter ticketing, 3D seat selection, departure control, parcel cargo, and owner settlements.
            </p>

            {/* Sleek Fleet Classes Preview */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
              {FLEET_CLASSES.map((fc) => (
                <div key={fc.name} className="p-3 rounded-xl bg-white/[0.04] border border-white/10 backdrop-blur-sm">
                  <span className={`inline-block px-2 py-0.5 rounded-md border text-[10px] font-bold ${fc.tone}`}>
                    {fc.badge}
                  </span>
                  <div className="text-xs font-bold text-white mt-2">{fc.name}</div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
              <div className="flex items-center gap-2 text-xs text-slate-300">
                <Clock size={14} className="text-amber-400 shrink-0" /> 24/7 Dispatch
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-300">
                <ShieldCheck size={14} className="text-teal-300 shrink-0" /> Ed25519 QR
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-300">
                <Bus size={14} className="text-teal-300 shrink-0" /> 2D &amp; 3D Seats
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-300">
                <Globe size={14} className="text-amber-400 shrink-0" /> 11 Hubs
              </div>
            </div>
          </div>

          {/* Right Glassmorphic Card: Staff Login */}
          <div className="lg:col-span-5 animate-fade-up">
            <div className="relative rounded-2xl bg-white/10 backdrop-blur-xl border border-white/15 p-6 sm:p-7 shadow-2xl overflow-hidden">
              <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-teal-400 via-emerald-400 to-amber-400" />
              <div className="flex items-center justify-between gap-2 mb-5">
                <h2 className="text-xl font-bold text-white">
                  {cardTab === 'login' ? 'Staff Login' : 'Active Routes'}
                </h2>
                <div className="inline-flex rounded-lg bg-black/30 p-0.5 border border-white/10">
                  <button
                    type="button"
                    onClick={() => setCardTab('login')}
                    className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold transition-colors ${
                      cardTab === 'login' ? 'bg-teal-600 text-white' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => setCardTab('routes')}
                    className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold transition-colors ${
                      cardTab === 'routes' ? 'bg-teal-600 text-white' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Routes
                  </button>
                </div>
              </div>

              {cardTab === 'login' ? (
                <>
                  <form onSubmit={handleSubmit} className="space-y-4">
                    {error && (
                      <div
                        role="alert"
                        className="px-3.5 py-2.5 rounded-xl bg-red-500/20 border border-red-400/40 text-xs font-medium text-red-200"
                      >
                        {error}
                      </div>
                    )}

                    <div>
                      <label htmlFor="identifier" className="block text-xs font-semibold text-slate-200 mb-1.5">
                        Email or Phone
                      </label>
                      <input
                        ref={loginInputRef}
                        id="identifier"
                        type="text"
                        required
                        autoComplete="username"
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        placeholder="name@deshline.bd"
                        className="w-full min-h-[46px] px-3.5 rounded-xl border border-white/20 bg-black/30 text-sm text-white placeholder:text-slate-400 focus:bg-black/40 focus:outline-none focus:ring-2 focus:ring-teal-500/50 focus:border-teal-400 transition-all"
                      />
                    </div>

                    <div>
                      <label htmlFor="password" className="block text-xs font-semibold text-slate-200 mb-1.5">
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
                          className="w-full min-h-[46px] pl-3.5 pr-11 rounded-xl border border-white/20 bg-black/30 text-sm text-white placeholder:text-slate-400 focus:bg-black/40 focus:outline-none focus:ring-2 focus:ring-teal-500/50 focus:border-teal-400 transition-all"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPw((v) => !v)}
                          aria-label={showPw ? 'Hide password' : 'Show password'}
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center rounded-lg text-slate-300 hover:text-white"
                        >
                          {showPw ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full min-h-[46px] rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm disabled:opacity-60 transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg"
                    >
                      <span>{submitting ? 'Signing in...' : 'Sign In'}</span>
                      {!submitting && <ArrowRight size={16} />}
                    </button>
                  </form>

                  <div className="mt-5 pt-4 border-t border-white/10">
                    <div className="text-[11px] font-medium text-slate-400 mb-2">Demo roles:</div>
                    <div className="flex flex-wrap gap-1.5">
                      {DEMO_ROLES.map((r) => (
                        <button
                          key={r.email}
                          type="button"
                          onClick={() => {
                            setIdentifier(r.email)
                            setPassword('DemoPass123!')
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-teal-600/40 border border-white/10 text-[11px] font-semibold text-white transition-colors"
                        >
                          {r.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <div className="space-y-2.5">
                  {CORRIDORS.map((c) => (
                    <div key={c.route} className="p-3 rounded-xl bg-black/25 border border-white/10 flex items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-white">{c.route}</div>
                        <div className="text-[11px] text-slate-300">{c.coaches}</div>
                      </div>
                      <span className="text-xs font-mono font-semibold text-amber-400">{c.time}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Compact About Strip */}
      <section id="about" className="bg-[#f5f5f4] text-slate-900 py-10 px-4 sm:px-8 border-b border-stone-200">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="max-w-xl">
            <span className="text-xs font-bold uppercase tracking-wider text-teal-700">About DeshLine</span>
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 mt-1">
              One OS for Counter, Dispatch &amp; Fleet
            </h2>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="px-4 py-3 rounded-xl bg-white border border-stone-200 shadow-xs">
              <div className="text-xl font-extrabold text-teal-700 font-mono">10+</div>
              <div className="text-[11px] font-semibold text-slate-600">Routes</div>
            </div>
            <div className="px-4 py-3 rounded-xl bg-white border border-stone-200 shadow-xs">
              <div className="text-xl font-extrabold text-teal-700 font-mono">11</div>
              <div className="text-[11px] font-semibold text-slate-600">Terminals</div>
            </div>
            <div className="px-4 py-3 rounded-xl bg-white border border-stone-200 shadow-xs">
              <div className="text-xl font-extrabold text-teal-700 font-mono">3D</div>
              <div className="text-[11px] font-semibold text-slate-600">Seat Maps</div>
            </div>
            <div className="px-4 py-3 rounded-xl bg-white border border-stone-200 shadow-xs">
              <div className="text-xl font-extrabold text-teal-700 font-mono">PWA</div>
              <div className="text-[11px] font-semibold text-slate-600">Offline Sync</div>
            </div>
          </div>
        </div>
      </section>

      {/* Compact Services Grid */}
      <section id="services" className="bg-white text-slate-900 py-10 px-4 sm:px-8 border-b border-stone-200">
        <div className="max-w-6xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl bg-[#f5f5f4] border border-stone-200 hover:border-teal-300 transition-colors flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-teal-700 text-white flex items-center justify-center shrink-0">
              <Bus size={17} />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900">2D &amp; 3D Ticketing</h3>
              <p className="text-xs text-slate-600 mt-0.5">Segment lock &amp; 80mm QR print</p>
            </div>
          </div>
          <div className="p-4 rounded-xl bg-[#f5f5f4] border border-stone-200 hover:border-teal-300 transition-colors flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-teal-700 text-white flex items-center justify-center shrink-0">
              <Package size={17} />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900">Parcel &amp; Cargo</h3>
              <p className="text-xs text-slate-600 mt-0.5">QR labels &amp; OTP delivery</p>
            </div>
          </div>
          <div className="p-4 rounded-xl bg-[#f5f5f4] border border-stone-200 hover:border-teal-300 transition-colors flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-teal-700 text-white flex items-center justify-center shrink-0">
              <Wrench size={17} />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900">Workshop &amp; Papers</h3>
              <p className="text-xs text-slate-600 mt-0.5">Job cards &amp; 30/15/7d alerts</p>
            </div>
          </div>
          <div className="p-4 rounded-xl bg-[#f5f5f4] border border-stone-200 hover:border-teal-300 transition-colors flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-teal-700 text-white flex items-center justify-center shrink-0">
              <Headphones size={17} />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900">Accounts &amp; Support</h3>
              <p className="text-xs text-slate-600 mt-0.5">Shift close, P&amp;L &amp; claims</p>
            </div>
          </div>
        </div>
      </section>

      {/* Contact Footer */}
      <footer id="contact" className="bg-[#0c1219] text-slate-300 py-8 px-4 sm:px-8">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2 text-white font-bold">
            <Bus size={16} className="text-teal-400" /> DeshLine Transport Ltd.
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <span className="flex items-center gap-1.5"><MapPin size={13} className="text-teal-400" /> Gabtoli · Mohakhali, Dhaka</span>
            <span className="flex items-center gap-1.5"><Phone size={13} className="text-amber-400" /> +880 1700-000000</span>
            <span className="flex items-center gap-1.5"><Mail size={13} className="text-amber-400" /> ops@deshline.bd</span>
          </div>
        </div>
      </footer>
    </div>
  )
}
