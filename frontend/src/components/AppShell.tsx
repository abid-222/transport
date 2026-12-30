import React, { useEffect, useState } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  Bell,
  Bus,
  Calendar,
  CheckSquare,
  ChevronRight,
  ClipboardCheck,
  Compass,
  CreditCard,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  MessageSquareWarning,
  Package,
  Radio,
  Route,
  Search,
  Settings,
  ShieldAlert,
  Ticket,
  Users,
  Wallet,
  WifiOff,
  Wrench,
  X,
} from 'lucide-react'
import { en } from '../i18n/en'
import { apiFetch, formatDhakaTime } from '../lib/api'
import { useAuth } from '../lib/auth'

interface NavItem {
  to: string
  label: string
  shortLabel: string
  icon: React.ReactNode
  roles: string[]
}

const NAV_ITEMS: NavItem[] = [
  { to: '/dashboard', label: en.nav.dashboard, shortLabel: 'Home', icon: <LayoutDashboard size={18} />, roles: ['ops_manager', 'central_dispatcher', 'accounts'] },
  { to: '/dispatch', label: en.nav.dispatch, shortLabel: 'Dispatch', icon: <Compass size={18} />, roles: ['central_dispatcher', 'ops_manager'] },
  { to: '/booking', label: en.nav.booking, shortLabel: 'Booking', icon: <Ticket size={18} />, roles: ['counter_manager', 'booking_clerk', 'ops_manager'] },
  { to: '/booking/manage', label: en.nav.bookingManage, shortLabel: 'Refunds', icon: <CreditCard size={18} />, roles: ['counter_manager', 'booking_clerk', 'ops_manager'] },
  { to: '/counter/shift', label: en.nav.counterShift, shortLabel: 'Shift', icon: <Wallet size={18} />, roles: ['counter_manager', 'booking_clerk', 'accounts'] },
  { to: '/schedules', label: en.nav.schedules, shortLabel: 'Trips', icon: <Calendar size={18} />, roles: ['central_dispatcher', 'ops_manager'] },
  { to: '/ops/lineman', label: en.nav.lineman, shortLabel: 'Lineman', icon: <CheckSquare size={18} />, roles: ['lineman', 'central_dispatcher'] },
  { to: '/ops/supervisor', label: en.nav.supervisor, shortLabel: 'Board', icon: <ClipboardCheck size={18} />, roles: ['supervisor', 'ops_manager'] },
  { to: '/ops/checker', label: en.nav.checker, shortLabel: 'Checker', icon: <Search size={18} />, roles: ['checker', 'ops_manager'] },
  { to: '/incidents', label: en.nav.incidents, shortLabel: 'Incidents', icon: <AlertTriangle size={18} />, roles: ['central_dispatcher', 'ops_manager', 'workshop_engineer', 'supervisor'] },
  { to: '/parcels', label: en.nav.parcels, shortLabel: 'Parcels', icon: <Package size={18} />, roles: ['counter_manager', 'booking_clerk', 'supervisor'] },
  { to: '/complaints', label: en.nav.complaints, shortLabel: 'Support', icon: <MessageSquareWarning size={18} />, roles: ['counter_manager', 'ops_manager', 'central_dispatcher'] },
  { to: '/lost-and-found', label: en.nav.lostAndFound, shortLabel: 'L&F', icon: <ShieldAlert size={18} />, roles: ['counter_manager', 'supervisor', 'ops_manager'] },
  { to: '/workshop', label: en.nav.workshop, shortLabel: 'Workshop', icon: <Wrench size={18} />, roles: ['workshop_engineer', 'ops_manager'] },
  { to: '/fleet/bus-types', label: en.nav.fleetBusTypes, shortLabel: 'Layouts', icon: <Bus size={18} />, roles: ['ops_manager'] },
  { to: '/fleet/buses', label: en.nav.fleetBuses, shortLabel: 'Fleet', icon: <Bus size={18} />, roles: ['ops_manager', 'workshop_engineer'] },
  { to: '/fleet/crew', label: en.nav.fleetCrew, shortLabel: 'Crew', icon: <Users size={18} />, roles: ['crew_roster', 'ops_manager'] },
  { to: '/accounts', label: en.nav.accounts, shortLabel: 'Accounts', icon: <Wallet size={18} />, roles: ['accounts', 'ops_manager'] },
  { to: '/master/terminals', label: en.nav.masterTerminals, shortLabel: 'Terminals', icon: <MapPin size={18} />, roles: ['ops_manager'] },
  { to: '/master/routes', label: en.nav.masterRoutes, shortLabel: 'Routes', icon: <Route size={18} />, roles: ['ops_manager'] },
  { to: '/master/fares', label: en.nav.masterFares, shortLabel: 'Fares', icon: <CreditCard size={18} />, roles: ['ops_manager'] },
  { to: '/admin/users', label: en.nav.adminUsers, shortLabel: 'Admin', icon: <Settings size={18} />, roles: ['super_admin'] },
]

export function AppShell({ pendingSyncCount = 0 }: { pendingSyncCount?: number }) {
  const { user, logout, hasAnyRole } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [railExpanded, setRailExpanded] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [alerts, setAlerts] = useState<{ kind: string; tier?: string; doc_type?: string; name?: string; registration_no?: string; days_left?: number }[]>([])
  const [notifs, setNotifs] = useState<{ id: string; template: string; recipient_phone: string; created_at: string }[]>([])
  const [online, setOnline] = useState(() => navigator.onLine)

  useEffect(() => {
    if (!user) return
    apiFetch<typeof alerts>('/accounts/compliance/alerts').then(setAlerts).catch(() => {})
    apiFetch<typeof notifs>('/support/notifications').then(setNotifs).catch(() => {})
  }, [user, location.pathname])

  useEffect(() => {
    const onOnline = () => setOnline(true)
    const onOffline = () => setOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  const visibleNav = NAV_ITEMS.filter((item) => hasAnyRole(...item.roles))
  const bottomQuickNav = visibleNav.slice(0, 4)
  const searchMatches = searchQuery.trim()
    ? visibleNav.filter((n) => n.label.toLowerCase().includes(searchQuery.trim().toLowerCase()))
    : []

  const totalAlerts = alerts.length + notifs.length

  return (
    <div className="min-h-screen bg-[#f5f5f4] text-slate-900 flex flex-col">
      {/* Top Bar */}
      <header className="no-print sticky top-0 z-40 h-14 bg-white border-b border-stone-200 px-3 sm:px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            className="md:hidden min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-600 hover:bg-stone-100"
          >
            <Menu size={20} />
          </button>

          <Link to="/" className="flex items-center gap-2.5 shrink-0">
            <div className="w-8 h-8 rounded-lg bg-teal-700 text-white flex items-center justify-center shadow-xs">
              <Bus size={17} />
            </div>
            <span className="font-bold text-slate-900 text-sm tracking-tight hidden sm:inline">DeshLine TMS</span>
          </Link>

          {/* Search bar */}
          <div className="relative hidden sm:block w-64 lg:w-80 ml-2">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search screens..."
              className="w-full h-9 pl-9 pr-12 rounded-lg border border-stone-200 bg-stone-50 text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-600"
            />
            <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-mono text-slate-400 border border-stone-200 rounded px-1">
              ⌘F
            </span>
            {searchMatches.length > 0 && (
              <div className="absolute top-10 inset-x-0 bg-white border border-stone-200 rounded-xl shadow-lg p-1.5 z-50">
                {searchMatches.slice(0, 6).map((m) => (
                  <button
                    key={m.to}
                    type="button"
                    onClick={() => {
                      navigate(m.to)
                      setSearchQuery('')
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg text-xs font-medium text-slate-700 hover:bg-teal-50 hover:text-teal-700 flex items-center gap-2"
                  >
                    {m.icon}
                    <span>{m.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Controls: Alerts, Live status, User Profile, Logout */}
        <div className="flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => setNotifOpen(true)}
            aria-label="Open notifications"
            className="relative w-9 h-9 rounded-lg border border-stone-200 flex items-center justify-center text-slate-600 hover:bg-stone-50"
          >
            <Bell size={16} />
            {totalAlerts > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-teal-700 text-white text-[10px] font-bold flex items-center justify-center">
                {totalAlerts}
              </span>
            )}
          </button>

          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-semibold ${
              online ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-amber-50 border-amber-200 text-amber-700'
            }`}
          >
            {online ? <Radio size={13} /> : <WifiOff size={13} />}
            <span className="hidden sm:inline">{pendingSyncCount > 0 ? `${pendingSyncCount} pending` : online ? 'Live' : 'Offline'}</span>
          </span>

          <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-stone-200">
            <div className="w-8 h-8 rounded-full bg-teal-700 text-white text-xs font-bold flex items-center justify-center">
              {user?.full_name?.slice(0, 2).toUpperCase() || 'DL'}
            </div>
            <div className="leading-tight">
              <div className="text-xs font-semibold text-slate-900 max-w-[120px] truncate">{user?.full_name}</div>
              <div className="text-[10px] text-slate-500 capitalize">{user?.roles[0]?.replace('_', ' ')}</div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void logout()}
            title={en.common.logout}
            className="min-w-[36px] min-h-[36px] px-2.5 rounded-lg border border-stone-200 text-slate-600 hover:bg-red-50 hover:text-red-700 hover:border-red-200 flex items-center gap-1 text-xs font-semibold"
          >
            <LogOut size={14} />
          </button>
        </div>
      </header>

      <div className="flex-1 flex min-w-0">
        {/* Desktop Slim Icon Rail (expandable, dark #0c1219 theme) */}
        <aside
          className={`no-print hidden md:flex flex-col bg-[#0c1219] border-r border-slate-800 transition-all duration-200 shrink-0 ${
            railExpanded ? 'w-56' : 'w-16'
          }`}
        >
          <div className="p-2 flex justify-end border-b border-slate-800/80">
            <button
              type="button"
              onClick={() => setRailExpanded((v) => !v)}
              title={railExpanded ? 'Collapse sidebar' : 'Expand sidebar'}
              className="w-10 h-9 rounded-lg flex items-center justify-center text-slate-400 hover:bg-white/5 hover:text-white"
            >
              <ChevronRight size={16} className={railExpanded ? 'rotate-180 transition-transform' : 'transition-transform'} />
            </button>
          </div>
          <nav className="flex-1 overflow-y-auto p-2 space-y-1">
            {visibleNav.map((item) => {
              const active = location.pathname === item.to
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  title={item.label}
                  className={`flex items-center gap-3 px-3 min-h-[42px] rounded-xl text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-teal-600/20 text-teal-300 border border-teal-500/30'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white'
                  } ${railExpanded ? '' : 'justify-center px-0'}`}
                >
                  <span className={`shrink-0 ${active ? 'text-teal-400' : 'text-slate-400'}`}>{item.icon}</span>
                  {railExpanded && <span className="truncate">{item.label}</span>}
                </Link>
              )
            })}
          </nav>
        </aside>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="no-print fixed inset-0 z-50 md:hidden flex">
            <div className="fixed inset-0 bg-slate-950/60" onClick={() => setMobileOpen(false)} />
            <aside className="relative z-50 w-72 max-w-[85vw] bg-[#0c1219] text-white h-full flex flex-col border-r border-slate-800">
              <div className="flex items-center justify-between px-4 h-14 border-b border-slate-800">
                <span className="font-bold text-teal-300">DeshLine TMS</span>
                <button type="button" onClick={() => setMobileOpen(false)} className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white">
                  <X size={20} />
                </button>
              </div>
              <nav className="flex-1 overflow-y-auto p-2 space-y-1">
                {visibleNav.map((item) => {
                  const active = location.pathname === item.to
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      onClick={() => setMobileOpen(false)}
                      className={`flex items-center gap-3 px-3 min-h-[44px] rounded-xl text-sm font-medium ${
                        active
                          ? 'bg-teal-600/20 text-teal-300 border border-teal-500/30 font-semibold'
                          : 'text-slate-300 hover:bg-white/5 hover:text-white'
                      }`}
                    >
                      <span className={active ? 'text-teal-400' : 'text-slate-400'}>{item.icon}</span>
                      <span>{item.label}</span>
                    </Link>
                  )
                })}
              </nav>
            </aside>
          </div>
        )}

        {/* Main Workspace */}
        <main className="flex-1 min-w-0 pb-20 md:pb-6">
          <div className="max-w-[1440px] mx-auto p-3 sm:p-5">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Notification Center Drawer */}
      {notifOpen && (
        <div className="no-print fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-slate-950/40" onClick={() => setNotifOpen(false)} />
          <div className="relative z-50 w-96 max-w-[92vw] bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
            <div className="px-4 h-14 border-b border-slate-200 flex items-center justify-between">
              <span className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <Bell size={16} className="text-teal-700" />
                Alerts & Notifications ({totalAlerts})
              </span>
              <button type="button" onClick={() => setNotifOpen(false)} className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg hover:bg-slate-100">
                <X size={18} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              <div>
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">Compliance & Service Alerts ({alerts.length})</h3>
                {alerts.length === 0 ? (
                  <p className="text-xs text-slate-500">All papers & vehicles compliant.</p>
                ) : (
                  <div className="space-y-2">
                    {alerts.map((a, i) => (
                      <div key={i} className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs">
                        <div className="font-bold text-amber-900">{a.kind} {a.tier ? `· ${a.tier}` : ''}</div>
                        <div className="text-amber-800 mt-0.5">{a.doc_type || a.name || a.registration_no} {a.days_left !== undefined ? `(${a.days_left}d)` : ''}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">Recent SMS & System Events ({notifs.length})</h3>
                {notifs.length === 0 ? (
                  <p className="text-xs text-slate-500">No recent notifications.</p>
                ) : (
                  <div className="space-y-2">
                    {notifs.map((n) => (
                      <div key={n.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                        <div className="font-mono font-semibold text-slate-800">{n.template} → {n.recipient_phone}</div>
                        <div className="text-slate-500 mt-0.5">{formatDhakaTime(n.created_at)}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Quick Bar */}
      <nav
        aria-label="Quick navigation"
        className="no-print md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 grid grid-cols-4 h-16 px-1"
      >
        {bottomQuickNav.map((item) => {
          const active = location.pathname === item.to
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium min-h-[44px] ${
                active ? 'text-teal-700 font-semibold' : 'text-slate-500'
              }`}
            >
              {item.icon}
              <span className="truncate max-w-full px-1">{item.shortLabel}</span>
            </Link>
          )
        })}
      </nav>
    </div>
  )
}
