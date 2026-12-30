import React, { lazy, Suspense, useEffect, useRef, useState } from 'react'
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

const HeroLanding3D = lazy(() => import('../components/HeroLanding3D'))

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

function useCountUp(target: number, durationMs = 1100): number {
  const [val, setVal] = useState(0)
  useEffect(() => {
    let raf = 0
    const start = performance.now()
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / durationMs)
      const eased = 1 - Math.pow(1 - p, 3)
      setVal(Math.round(target * eased))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, durationMs])
  return val
}

type LandingSection = 'home' | 'about' | 'services' | 'contact'

export function LoginPage() {
  const { login, user } = useAuth()
  const navigate = useNavigate()
  const [activePage, setActivePage] = useState<LandingSection>('home')
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [cardTab, setCardTab] = useState<'login' | 'routes'>('login')
  const loginInputRef = useRef<HTMLInputElement | null>(null)

  const routesCount = useCountUp(10)
  const terminalsCount = useCountUp(11)
  const seatsCount = useCountUp(390)
  const uptimeCount = useCountUp(24)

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
    setTimeout(() => loginInputRef.current?.focus(), 120)
  }

  const navItems: { id: LandingSection; label: string; icon: React.ReactNode }[] = [
    { id: 'home', label: 'Home', icon: <Home size={14} /> },
    { id: 'about', label: 'About', icon: <Info size={14} /> },
    { id: 'services', label: 'Services', icon: <Wrench size={14} /> },
    { id: 'contact', label: 'Contact', icon: <Phone size={14} /> },
  ]

  return (
    <div className="min-h-screen bg-[#070b10] text-white flex flex-col relative overflow-hidden">
      {/* Layer 1: 3D Gerstner Waves, PBR Highway Deck & Procedural Instanced Pylons */}
      <Suspense fallback={null}>
        <HeroLanding3D />
      </Suspense>

      {/* Top Navbar with 3D Page Switcher */}
      <header className="relative z-30 h-16 bg-[#0c1219]/80 backdrop-blur-md border-b border-white/10 px-4 sm:px-8 flex items-center justify-between">
        <button type="button" onClick={() => setActivePage('home')} className="flex items-center gap-2.5 cursor-pointer">
          <div className="w-9 h-9 rounded-xl bg-teal-600/20 border border-teal-500/40 text-teal-400 flex items-center justify-center">
            <Bus size={18} />
          </div>
          <span className="font-bold text-amber-400 tracking-tight text-base">DeshLine</span>
        </button>

        <nav className="flex items-center gap-1.5 sm:gap-5 text-xs sm:text-sm font-medium">
          {navItems.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => setActivePage(n.id)}
              className={`px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                activePage === n.id
                  ? 'text-amber-400 bg-white/10 border border-amber-400/30 font-semibold'
                  : 'text-slate-300 hover:text-white hover:bg-white/5'
              }`}
            >
              {n.icon}
              <span className="hidden sm:inline">{n.label}</span>
            </button>
          ))}
          <button
            type="button"
            onClick={focusLogin}
            className="min-h-[38px] px-4 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs sm:text-sm transition-colors cursor-pointer"
          >
            Login
          </button>
        </nav>
      </header>

      {/* Main Stage: 3D Swap-Up Page View + Animated Glassmorphic Login Card */}
      <main className="relative z-20 flex-1 flex items-center py-8 sm:py-12 px-4 sm:px-8">
        <div className="max-w-6xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Left Stage: Swaps with 3D perspective transition */}
          <div key={activePage} className="lg:col-span-7 space-y-6 animate-swap-up-3d">
            {activePage === 'home' && (
              <>
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-600/20 border border-teal-500/30 text-teal-300 text-xs font-semibold">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" /> Intercity Operations Portal
                </div>
                <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.1] text-white">
                  Smart Fleet. <span className="text-amber-400">Live Dispatch.</span>
                </h1>
                <p className="text-sm sm:text-base text-slate-300 max-w-lg">
                  Counter ticketing, 3D seat selection, departure control, parcel cargo, and owner settlements.
                </p>

                {/* Live Animated Counting Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                  <div className="p-3.5 rounded-xl bg-white/[0.06] border border-white/10 backdrop-blur-md">
                    <div className="text-2xl font-extrabold font-mono text-amber-400 tabular-nums">{routesCount}+</div>
                    <div className="text-[11px] font-semibold text-slate-300 mt-0.5">Intercity Routes</div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-white/[0.06] border border-white/10 backdrop-blur-md">
                    <div className="text-2xl font-extrabold font-mono text-teal-300 tabular-nums">{terminalsCount}</div>
                    <div className="text-[11px] font-semibold text-slate-300 mt-0.5">Terminal Hubs</div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-white/[0.06] border border-white/10 backdrop-blur-md">
                    <div className="text-2xl font-extrabold font-mono text-emerald-400 tabular-nums">{seatsCount}+</div>
                    <div className="text-[11px] font-semibold text-slate-300 mt-0.5">Active 3D Seats</div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-white/[0.06] border border-white/10 backdrop-blur-md">
                    <div className="text-2xl font-extrabold font-mono text-white tabular-nums">{uptimeCount}/7</div>
                    <div className="text-[11px] font-semibold text-slate-300 mt-0.5">Live Dispatch</div>
                  </div>
                </div>

                {/* Fleet Classes Strip */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {FLEET_CLASSES.map((fc) => (
                    <div key={fc.name} className="p-3 rounded-xl bg-white/[0.04] border border-white/10 backdrop-blur-sm">
                      <span className={`inline-block px-2 py-0.5 rounded-md border text-[10px] font-bold ${fc.tone}`}>
                        {fc.badge}
                      </span>
                      <div className="text-xs font-bold text-white mt-2">{fc.name}</div>
                    </div>
                  ))}
                </div>
              </>
            )}

            {activePage === 'about' && (
              <div className="rounded-2xl bg-white/[0.06] backdrop-blur-xl border border-white/15 p-6 sm:p-8 space-y-5">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-400">About DeshLine</span>
                <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white">
                  One OS for Counter, Dispatch &amp; Fleet
                </h2>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Built for Bangladeshi intercity bus operators. Connects counter clerks, dispatchers, terminal linemen,
                  supervisors, checkers, workshop engineers, and accounts in real time with segment-lock double-booking protection.
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                  <div className="p-3 rounded-xl bg-black/30 border border-white/10">
                    <div className="text-xl font-extrabold text-teal-300 font-mono">{routesCount}+</div>
                    <div className="text-[11px] text-slate-300">Routes</div>
                  </div>
                  <div className="p-3 rounded-xl bg-black/30 border border-white/10">
                    <div className="text-xl font-extrabold text-teal-300 font-mono">{terminalsCount}</div>
                    <div className="text-[11px] text-slate-300">Terminals</div>
                  </div>
                  <div className="p-3 rounded-xl bg-black/30 border border-white/10">
                    <div className="text-xl font-extrabold text-amber-400 font-mono">3D</div>
                    <div className="text-[11px] text-slate-300">Seat Maps</div>
                  </div>
                  <div className="p-3 rounded-xl bg-black/30 border border-white/10">
                    <div className="text-xl font-extrabold text-emerald-400 font-mono">PWA</div>
                    <div className="text-[11px] text-slate-300">Offline Sync</div>
                  </div>
                </div>
              </div>
            )}

            {activePage === 'services' && (
              <div className="rounded-2xl bg-white/[0.06] backdrop-blur-xl border border-white/15 p-6 sm:p-8 space-y-5">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-400">Services &amp; Modules</span>
                <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                  End-to-End Transit Operations
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="p-4 rounded-xl bg-black/30 border border-white/10 flex items-start gap-3">
                    <div className="w-9 h-9 rounded-lg bg-teal-600 text-white flex items-center justify-center shrink-0">
                      <Bus size={17} />
                    </div>
                    <div>
                      <h3 className="font-bold text-sm text-white">2D &amp; 3D Ticketing</h3>
                      <p className="text-xs text-slate-300 mt-0.5">Segment lock &amp; 80mm Ed25519 QR print</p>
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-black/30 border border-white/10 flex items-start gap-3">
                    <div className="w-9 h-9 rounded-lg bg-teal-600 text-white flex items-center justify-center shrink-0">
                      <Package size={17} />
                    </div>
                    <div>
                      <h3 className="font-bold text-sm text-white">Parcel &amp; Cargo</h3>
                      <p className="text-xs text-slate-300 mt-0.5">QR labels &amp; OTP receiver handover</p>
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-black/30 border border-white/10 flex items-start gap-3">
                    <div className="w-9 h-9 rounded-lg bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
                      <Wrench size={17} />
                    </div>
                    <div>
                      <h3 className="font-bold text-sm text-white">Workshop &amp; Papers</h3>
                      <p className="text-xs text-slate-300 mt-0.5">Job cards &amp; 30/15/7d compliance alerts</p>
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-black/30 border border-white/10 flex items-start gap-3">
                    <div className="w-9 h-9 rounded-lg bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
                      <Headphones size={17} />
                    </div>
                    <div>
                      <h3 className="font-bold text-sm text-white">Accounts &amp; Support</h3>
                      <p className="text-xs text-slate-300 mt-0.5">Cash close, owner P&amp;L &amp; SLA claims</p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activePage === 'contact' && (
              <div className="rounded-2xl bg-white/[0.06] backdrop-blur-xl border border-white/15 p-6 sm:p-8 space-y-5">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-400">Contact &amp; Hubs</span>
                <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                  24/7 Operations Control Desk
                </h2>
                <div className="space-y-3 text-sm text-slate-200">
                  <div className="p-3.5 rounded-xl bg-black/30 border border-white/10 flex items-center gap-3">
                    <MapPin size={18} className="text-teal-400 shrink-0" />
                    <span>Gabtoli · Mohakhali · Sayedabad Bus Terminals, Dhaka</span>
                  </div>
                  <div className="p-3.5 rounded-xl bg-black/30 border border-white/10 flex items-center gap-3">
                    <Phone size={18} className="text-amber-400 shrink-0" />
                    <span className="font-mono">+880 1700-000000 (Central Dispatch)</span>
                  </div>
                  <div className="p-3.5 rounded-xl bg-black/30 border border-white/10 flex items-center gap-3">
                    <Mail size={18} className="text-amber-400 shrink-0" />
                    <span className="font-mono">ops@deshline.bd</span>
                  </div>
                  <div className="p-3.5 rounded-xl bg-black/30 border border-white/10 flex items-center gap-3">
                    <Globe size={18} className="text-teal-400 shrink-0" />
                    <span>Dhaka · Chattogram · Cox’s Bazar · Sylhet · Rajshahi · Khulna</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right Animated Glassmorphic Card: Staff Login */}
          <div className="lg:col-span-5 animate-swap-up-3d">
            <div className="relative rounded-2xl bg-white/10 backdrop-blur-xl border border-white/15 p-6 sm:p-7 shadow-2xl overflow-hidden">
              <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-teal-400 via-emerald-400 to-amber-400" />
              <div className="flex items-center justify-between gap-2 mb-5">
                <h2 className="text-xl font-bold text-white flex items-center gap-2">
                  <ShieldCheck size={18} className="text-teal-400" />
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
      </main>

      {/* Compact Footer */}
      <footer className="relative z-20 border-t border-white/10 bg-[#0c1219]/70 backdrop-blur-md px-4 sm:px-8 py-3.5 text-xs text-slate-400">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-white font-semibold">
            <Clock size={13} className="text-teal-400" /> DeshLine Transport Ltd. · Asia/Dhaka
          </span>
          <span>Staff-only Operations System</span>
        </div>
      </footer>
    </div>
  )
}
