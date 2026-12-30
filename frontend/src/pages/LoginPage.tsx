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
  Star,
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
  { route: 'Dhaka — Chattogram', time: '5h 30m', coaches: 'AC / Business / Non-AC' },
  { route: 'Dhaka — Cox’s Bazar', time: '8h 45m', coaches: 'Sleeper / Scania AC' },
  { route: 'Dhaka — Sylhet', time: '5h 15m', coaches: 'AC / Non-AC' },
  { route: 'Dhaka — Rajshahi', time: '5h 40m', coaches: 'AC / Non-AC' },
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
    setTimeout(() => loginInputRef.current?.focus(), 250)
  }

  return (
    <div id="home" className="min-h-screen bg-[#0c1219] text-white flex flex-col">
      {/* Top Navbar (reference-inspired dark header) */}
      <header className="sticky top-0 z-40 h-16 bg-[#0c1219]/90 backdrop-blur-md border-b border-white/10 px-4 sm:px-8 flex items-center justify-between">
        <a href="#home" className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-teal-600/20 border border-teal-500/40 text-teal-400 flex items-center justify-center">
            <Bus size={18} />
          </div>
          <div>
            <span className="font-bold text-amber-400 tracking-tight text-base">DeshLine</span>
            <span className="hidden sm:inline text-xs text-slate-400 ml-2">Intercity Transit OS</span>
          </div>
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
            className="min-h-[40px] px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs sm:text-sm transition-colors cursor-pointer"
          >
            Login
          </button>
        </nav>
      </header>

      {/* Hero Section with Atmospheric Night-Highway Backdrop & Glassmorphic Staff Login Card */}
      <section className="relative overflow-hidden py-12 sm:py-16 lg:py-20 px-4 sm:px-8 border-b border-white/10">
        {/* Atmospheric CSS + SVG Coach Backdrop */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 20% 75%, rgba(245, 158, 11, 0.20), transparent 45%), radial-gradient(circle at 75% 25%, rgba(15, 118, 110, 0.30), transparent 50%), linear-gradient(135deg, #090e14 0%, #0f1b24 55%, #16222c 100%)',
          }}
        />
        <svg
          className="absolute -bottom-8 -left-16 w-[620px] max-w-none opacity-15 text-teal-300 pointer-events-none"
          viewBox="0 0 640 240"
          fill="none"
          aria-hidden="true"
        >
          <rect x="40" y="45" width="520" height="135" rx="26" stroke="currentColor" strokeWidth="3" />
          <path d="M55 95 H545 M150 45 V95 M250 45 V95 M350 45 V95 M450 45 V95" stroke="currentColor" strokeWidth="2.5" />
          <circle cx="155" cy="185" r="24" stroke="currentColor" strokeWidth="3" />
          <circle cx="455" cy="185" r="24" stroke="currentColor" strokeWidth="3" />
          <circle cx="530" cy="145" r="8" fill="#fbbf24" />
        </svg>

        <div className="relative z-10 max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Left Hero Copy & 4 Highlights */}
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-600/20 border border-teal-500/30 text-teal-300 text-xs font-semibold">
              <ShieldCheck size={14} /> Staff Operations &amp; Counter Portal
            </div>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.12] text-white">
              Begin Your Journey with <span className="text-amber-400">Comfort &amp; Style</span>
            </h1>
            <p className="text-sm sm:text-base text-slate-300 max-w-xl leading-relaxed">
              Unified Bangladeshi intercity bus operations — live counter ticketing, 2D &amp; 3D seat allocation,
              lineman departure control, compliance tracking, parcel cargo, and owner settlements in one system.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="flex items-start gap-3 p-3.5 rounded-xl bg-white/5 border border-white/10">
                <div className="w-9 h-9 rounded-lg bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                  <Clock size={18} />
                </div>
                <div>
                  <div className="text-sm font-bold text-white">24/7 Dispatch Control</div>
                  <div className="text-xs text-slate-400 mt-0.5">Live departure serials, delays &amp; standby swaps</div>
                </div>
              </div>
              <div className="flex items-start gap-3 p-3.5 rounded-xl bg-white/5 border border-white/10">
                <div className="w-9 h-9 rounded-lg bg-teal-500/15 text-teal-300 flex items-center justify-center shrink-0">
                  <Star size={18} />
                </div>
                <div>
                  <div className="text-sm font-bold text-white">Premium Fleet &amp; 3D Seats</div>
                  <div className="text-xs text-slate-400 mt-0.5">AC, Business &amp; Sleeper with segment booking</div>
                </div>
              </div>
              <div className="flex items-start gap-3 p-3.5 rounded-xl bg-white/5 border border-white/10">
                <div className="w-9 h-9 rounded-lg bg-teal-500/15 text-teal-300 flex items-center justify-center shrink-0">
                  <ShieldCheck size={18} />
                </div>
                <div>
                  <div className="text-sm font-bold text-white">Secure QR Ticketing</div>
                  <div className="text-xs text-slate-400 mt-0.5">Ed25519 signed 80mm thermal &amp; PDF receipts</div>
                </div>
              </div>
              <div className="flex items-start gap-3 p-3.5 rounded-xl bg-white/5 border border-white/10">
                <div className="w-9 h-9 rounded-lg bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                  <Globe size={18} />
                </div>
                <div>
                  <div className="text-sm font-bold text-white">Nationwide Network</div>
                  <div className="text-xs text-slate-400 mt-0.5">10+ intercity routes &amp; 11 terminal hubs</div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Glassmorphic Card: Staff Sign In & Network Routes */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl bg-white/10 backdrop-blur-xl border border-white/15 p-6 sm:p-7 shadow-2xl">
              <div className="flex items-center justify-between gap-2 mb-5">
                <div>
                  <h2 className="text-xl font-bold text-white">
                    {cardTab === 'login' ? 'Staff Portal Login' : 'Active Corridors'}
                  </h2>
                  <p className="text-xs text-slate-300 mt-0.5">
                    {cardTab === 'login'
                      ? 'Authorized counter, dispatch, crew & accounts access'
                      : 'Core intercity routes served by DeshLine'}
                  </p>
                </div>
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
                      <span>{submitting ? 'Signing in...' : 'Sign In to Operations'}</span>
                      {!submitting && <ArrowRight size={16} />}
                    </button>
                  </form>

                  <div className="mt-5 pt-4 border-t border-white/10">
                    <div className="text-[11px] font-medium text-slate-300 mb-2">Quick Demo Accounts (click to fill):</div>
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
                  <p className="text-[11px] text-slate-300 pt-2">
                    Counter staff can sign in to view live schedules, 2D/3D seat maps, and issue tickets.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* About Section */}
      <section id="about" className="bg-[#f5f5f4] text-slate-900 py-14 sm:py-16 px-4 sm:px-8 border-b border-stone-200">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <span className="text-xs font-bold uppercase tracking-wider text-teal-700">About DeshLine</span>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
              Built for Bangladeshi Intercity Bus Operations
            </h2>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              DeshLine connects central dispatch, terminal linemen, booking counters, onboard supervisors, route
              checkers, workshop engineers, and accounts on a single real-time platform. Every bus departure follows
              strict BRTA fare rules, vehicle fitness verification, and crew rest compliance.
            </p>
          </div>
          <div className="lg:col-span-5 grid grid-cols-2 gap-3">
            <div className="p-4 rounded-2xl bg-white border border-stone-200">
              <div className="text-2xl font-extrabold text-teal-700 font-mono">10+</div>
              <div className="text-xs font-semibold text-slate-600 mt-1">Intercity Routes</div>
            </div>
            <div className="p-4 rounded-2xl bg-white border border-stone-200">
              <div className="text-2xl font-extrabold text-teal-700 font-mono">11</div>
              <div className="text-xs font-semibold text-slate-600 mt-1">Terminal Hubs</div>
            </div>
            <div className="p-4 rounded-2xl bg-white border border-stone-200">
              <div className="text-2xl font-extrabold text-teal-700 font-mono">100%</div>
              <div className="text-xs font-semibold text-slate-600 mt-1">Segment Lock Safety</div>
            </div>
            <div className="p-4 rounded-2xl bg-white border border-stone-200">
              <div className="text-2xl font-extrabold text-teal-700 font-mono">24/7</div>
              <div className="text-xs font-semibold text-slate-600 mt-1">Offline PWA Sync</div>
            </div>
          </div>
        </div>
      </section>

      {/* Services Section */}
      <section id="services" className="bg-white text-slate-900 py-14 sm:py-16 px-4 sm:px-8 border-b border-stone-200">
        <div className="max-w-6xl mx-auto">
          <div className="max-w-2xl mb-8">
            <span className="text-xs font-bold uppercase tracking-wider text-teal-700">Services &amp; Modules</span>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 mt-1">
              End-to-End Transit &amp; Cargo Suite
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-2xl bg-[#f5f5f4] border border-stone-200 space-y-2">
              <div className="w-10 h-10 rounded-xl bg-teal-700 text-white flex items-center justify-center">
                <Bus size={18} />
              </div>
              <h3 className="font-bold text-slate-900">Counter &amp; 3D Ticketing</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Segment-based seat inventory with 2D keyboard map, interactive 3D bus interior, and 80mm QR thermal print.
              </p>
            </div>
            <div className="p-5 rounded-2xl bg-[#f5f5f4] border border-stone-200 space-y-2">
              <div className="w-10 h-10 rounded-xl bg-teal-700 text-white flex items-center justify-center">
                <Package size={18} />
              </div>
              <h3 className="font-bold text-slate-900">Parcel &amp; Cargo</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Weight-tiered parcel booking, QR cargo labels, trip loading, and OTP-verified receiver handover.
              </p>
            </div>
            <div className="p-5 rounded-2xl bg-[#f5f5f4] border border-stone-200 space-y-2">
              <div className="w-10 h-10 rounded-xl bg-teal-700 text-white flex items-center justify-center">
                <Wrench size={18} />
              </div>
              <h3 className="font-bold text-slate-900">Workshop &amp; Compliance</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Job cards, tyre life tracking, km service reminders, and 30/15/7-day fitness &amp; permit alerts.
              </p>
            </div>
            <div className="p-5 rounded-2xl bg-[#f5f5f4] border border-stone-200 space-y-2">
              <div className="w-10 h-10 rounded-xl bg-teal-700 text-white flex items-center justify-center">
                <Headphones size={18} />
              </div>
              <h3 className="font-bold text-slate-900">Accounts &amp; Support</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Counter cash close, trip P&amp;L, owner commission settlements, passenger complaints SLA &amp; lost-and-found.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Contact & Terminals Footer */}
      <footer id="contact" className="bg-[#0c1219] text-slate-300 py-12 px-4 sm:px-8">
        <div className="max-w-6xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-white font-bold text-base">
              <Bus size={18} className="text-teal-400" /> DeshLine Transport Ltd.
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Central Dispatch &amp; Operations Control Center, Gabtoli &amp; Mohakhali Bus Terminals, Dhaka, Bangladesh.
            </p>
          </div>
          <div className="space-y-2 text-xs">
            <div className="font-bold text-white uppercase tracking-wider mb-2">Terminal Hubs</div>
            <div className="flex items-center gap-2"><MapPin size={13} className="text-teal-400" /> Dhaka (Gabtoli · Mohakhali · Sayedabad)</div>
            <div className="flex items-center gap-2"><MapPin size={13} className="text-teal-400" /> Chattogram · Cox’s Bazar · Sylhet</div>
            <div className="flex items-center gap-2"><MapPin size={13} className="text-teal-400" /> Rajshahi · Khulna · Rangpur · Barishal</div>
          </div>
          <div className="space-y-2 text-xs">
            <div className="font-bold text-white uppercase tracking-wider mb-2">24/7 Operations Desk</div>
            <div className="flex items-center gap-2"><Phone size={13} className="text-amber-400" /> +880 1700-000000 (Central Dispatch)</div>
            <div className="flex items-center gap-2"><Mail size={13} className="text-amber-400" /> ops@deshline.bd</div>
            <div className="pt-2 text-[11px] text-slate-500">Staff-only operations system · Asia/Dhaka (UTC+6)</div>
          </div>
        </div>
      </footer>
    </div>
  )
}
