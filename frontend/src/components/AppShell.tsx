import React, { useEffect, useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import {
  AlertTriangle,
  Bell,
  Bus,
  Calendar,
  CheckSquare,
  ClipboardCheck,
  Compass,
  CreditCard,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  MessageSquareWarning,
  Package,
  Route,
  Search,
  Settings,
  ShieldAlert,
  Ticket,
  Users,
  Wallet,
  Wifi,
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
  group: 'COUNTER' | 'DISPATCH & FIELD' | 'SUPPORT & FLEET' | 'FINANCE & ADMIN'
  icon: React.ReactNode
  roles: string[]
}

const NAV_ITEMS: NavItem[] = [
  { to: '/dashboard', label: en.nav.dashboard, shortLabel: 'Home', group: 'COUNTER', icon: <LayoutDashboard size={17} />, roles: ['ops_manager', 'central_dispatcher', 'accounts'] },
  { to: '/booking', label: en.nav.booking, shortLabel: 'Booking', group: 'COUNTER', icon: <Ticket size={17} />, roles: ['counter_manager', 'booking_clerk', 'ops_manager'] },
  { to: '/booking/manage', label: en.nav.bookingManage, shortLabel: 'Refunds', group: 'COUNTER', icon: <CreditCard size={17} />, roles: ['counter_manager', 'booking_clerk', 'ops_manager'] },
  { to: '/counter/shift', label: en.nav.counterShift, shortLabel: 'Shift', group: 'COUNTER', icon: <Wallet size={17} />, roles: ['counter_manager', 'booking_clerk', 'accounts'] },
  { to: '/schedules', label: en.nav.schedules, shortLabel: 'Trips', group: 'DISPATCH & FIELD', icon: <Calendar size={17} />, roles: ['central_dispatcher', 'ops_manager'] },
  { to: '/dispatch', label: en.nav.dispatch, shortLabel: 'Dispatch', group: 'DISPATCH & FIELD', icon: <Compass size={17} />, roles: ['central_dispatcher', 'ops_manager'] },
  { to: '/ops/lineman', label: en.nav.lineman, shortLabel: 'Lineman', group: 'DISPATCH & FIELD', icon: <CheckSquare size={17} />, roles: ['lineman', 'central_dispatcher'] },
  { to: '/ops/supervisor', label: en.nav.supervisor, shortLabel: 'Board', group: 'DISPATCH & FIELD', icon: <ClipboardCheck size={17} />, roles: ['supervisor', 'ops_manager'] },
  { to: '/ops/checker', label: en.nav.checker, shortLabel: 'Checker', group: 'DISPATCH & FIELD', icon: <Search size={17} />, roles: ['checker', 'ops_manager'] },
  { to: '/incidents', label: en.nav.incidents, shortLabel: 'Incidents', group: 'SUPPORT & FLEET', icon: <AlertTriangle size={17} />, roles: ['central_dispatcher', 'ops_manager', 'workshop_engineer', 'supervisor'] },
  { to: '/parcels', label: en.nav.parcels, shortLabel: 'Parcels', group: 'SUPPORT & FLEET', icon: <Package size={17} />, roles: ['counter_manager', 'booking_clerk', 'supervisor'] },
  { to: '/complaints', label: en.nav.complaints, shortLabel: 'Support', group: 'SUPPORT & FLEET', icon: <MessageSquareWarning size={17} />, roles: ['counter_manager', 'ops_manager', 'central_dispatcher'] },
  { to: '/lost-and-found', label: en.nav.lostAndFound, shortLabel: 'L&F', group: 'SUPPORT & FLEET', icon: <ShieldAlert size={17} />, roles: ['counter_manager', 'supervisor', 'ops_manager'] },
  { to: '/workshop', label: en.nav.workshop, shortLabel: 'Workshop', group: 'SUPPORT & FLEET', icon: <Wrench size={17} />, roles: ['workshop_engineer', 'ops_manager'] },
  { to: '/fleet/bus-types', label: en.nav.fleetBusTypes, shortLabel: 'Layouts', group: 'SUPPORT & FLEET', icon: <Bus size={17} />, roles: ['ops_manager'] },
  { to: '/fleet/buses', label: en.nav.fleetBuses, shortLabel: 'Fleet', group: 'SUPPORT & FLEET', icon: <Bus size={17} />, roles: ['ops_manager', 'workshop_engineer'] },
  { to: '/fleet/crew', label: en.nav.fleetCrew, shortLabel: 'Crew', group: 'SUPPORT & FLEET', icon: <Users size={17} />, roles: ['crew_roster', 'ops_manager'] },
  { to: '/accounts', label: en.nav.accounts, shortLabel: 'Accounts', group: 'FINANCE & ADMIN', icon: <Wallet size={17} />, roles: ['accounts', 'ops_manager'] },
  { to: '/master/terminals', label: en.nav.masterTerminals, shortLabel: 'Terminals', group: 'FINANCE & ADMIN', icon: <MapPin size={17} />, roles: ['ops_manager'] },
  { to: '/master/routes', label: en.nav.masterRoutes, shortLabel: 'Routes', group: 'FINANCE & ADMIN', icon: <Route size={17} />, roles: ['ops_manager'] },
  { to: '/master/fares', label: en.nav.masterFares, shortLabel: 'Fares', group: 'FINANCE & ADMIN', icon: <CreditCard size={17} />, roles: ['ops_manager'] },
  { to: '/admin/users', label: en.nav.adminUsers, shortLabel: 'Admin', group: 'FINANCE & ADMIN', icon: <Settings size={17} />, roles: ['super_admin'] },
]

const GROUPS: NavItem['group'][] = ['COUNTER', 'DISPATCH & FIELD', 'SUPPORT & FLEET', 'FINANCE & ADMIN']

function useDhakaClock() {
  const [clock, setClock] = useState(() =>
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Dhaka',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date()),
  )
  useEffect(() => {
    const id = window.setInterval(() => {
      setClock(
        new Intl.DateTimeFormat('en-GB', {
          timeZone: 'Asia/Dhaka',
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        }).format(new Date()),
      )
    }, 30_000)
    return () => window.clearInterval(id)
  }, [])
  return clock
}

export function AppShell({ pendingSyncCount = 0 }: { pendingSyncCount?: number }) {
  const { user, logout, hasAnyRole } = useAuth()
  const location = useLocation()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [alerts, setAlerts] = useState<{ kind: string; tier?: string; doc_type?: string; name?: string; registration_no?: string; days_left?: number }[]>([])
  const [notifs, setNotifs] = useState<{ id: string; template: string; recipient_phone: string; created_at: string }[]>([])
  const [online, setOnline] = useState(() => navigator.onLine)
  const dhakaClock = useDhakaClock()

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

  const renderGroupedLinks = (onNavigate?: () => void) => (
    <div className="space-y-4">
      {GROUPS.map((group) => {
        const items = visibleNav.filter((i) => i.group === group)
        if (items.length === 0) return null
        return (
          <div key={group}>
            <div className="px-3 mb-1.5 text-[10px] font-bold tracking-[0.08em] text-slate-400 uppercase">
              {group}
            </div>
            <div className="space-y-0.5">
              {items.map((item) => {
                const active = location.pathname === item.to
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={onNavigate}
                    className={`flex items-center gap-2.5 px-3 min-h-[40px] rounded-lg text-[13px] font-medium transition-colors ${
                      active
                        ? 'bg-teal-600/20 text-teal-300 border border-teal-500/30'
                        : 'text-slate-300 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <span className={active ? 'text-teal-400' : 'text-slate-400'}>{item.icon}</span>
                    <span className="truncate">{item.label}</span>
                  </Link>
                )
              })}
            </div>
          </div>
        )
      })}
    </div>
  )

  return (
    <div className="min-h-screen bg-stone-100 text-slate-900 flex flex-col md:flex-row">
      {/* Mobile top bar */}
      <header className="no-print md:hidden sticky top-0 z-30 flex items-center justify-between bg-[#0C1219] text-white px-3 h-14 border-b border-slate-800">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="Open navigation menu"
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-slate-200 hover:bg-white/10"
        >
          <Menu size={22} />
        </button>
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2 h-2 rounded-full bg-teal-400 shrink-0" />
          <span className="font-bold text-sm tracking-tight truncate">DeshLine OS</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setNotifOpen(true)}
            aria-label="Open notifications"
            className="relative min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-200 hover:bg-white/10"
          >
            <Bell size={18} />
            {alerts.length + notifs.length > 0 && (
              <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-amber-400" />
            )}
          </button>
          <span className="font-mono text-[11px] text-slate-300 tabular-nums">{dhakaClock}</span>
          <span
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold ${
              online ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
            }`}
          >
            {online ? <Wifi size={12} /> : <WifiOff size={12} />}
            {pendingSyncCount > 0 ? pendingSyncCount : ''}
          </span>
        </div>
      </header>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 md:hidden flex">
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-50 w-72 max-w-[85vw] bg-[#0C1219] text-white h-full flex flex-col border-r border-slate-800">
            <div className="flex items-center justify-between px-4 h-14 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-teal-400" />
                <span className="font-bold tracking-tight">DeshLine OS</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-slate-300 hover:bg-white/10"
              >
                <X size={20} />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3">{renderGroupedLinks(() => setMobileOpen(false))}</nav>
            <div className="p-3 border-t border-slate-800 space-y-2">
              <div className="text-xs font-medium text-slate-200 truncate">{user?.full_name}</div>
              <div className="text-[11px] font-mono text-slate-400 truncate">{user?.roles.join(' · ')}</div>
              <button
                type="button"
                onClick={() => void logout()}
                className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-lg bg-white/10 text-white text-sm font-medium hover:bg-white/15"
              >
                <LogOut size={16} />
                {en.common.logout}
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Desktop Obsidian Command Rail */}
      <aside className="no-print hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 bg-[#0C1219] text-white border-r border-slate-800">
        <div className="px-4 h-14 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-teal-400" />
            <span className="font-bold tracking-tight text-sm">DeshLine OS</span>
          </div>
          <span
            title={online ? en.common.online : en.common.offline}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold ${
              online ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
            }`}
          >
            {online ? <Wifi size={12} /> : <WifiOff size={12} />}
            {pendingSyncCount > 0 ? pendingSyncCount : online ? 'LIVE' : 'OFF'}
          </span>
        </div>

        <div className="px-4 py-2 border-b border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
          <span>DHAKA: <strong className="font-mono text-slate-200 tabular-nums">{dhakaClock}</strong></span>
          <button
            type="button"
            onClick={() => setNotifOpen(true)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white/10 text-slate-200 hover:bg-white/15 font-semibold"
          >
            <Bell size={12} className="text-amber-400" />
            <span>{alerts.length + notifs.length}</span>
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-2.5">{renderGroupedLinks()}</nav>

        <div className="p-3 border-t border-slate-800 space-y-2 bg-black/20">
          <div className="text-xs font-semibold text-white truncate">{user?.full_name}</div>
          <div className="text-[11px] font-mono text-teal-300/90 truncate">{user?.roles.join(' · ')}</div>
          <button
            type="button"
            onClick={() => void logout()}
            className="w-full min-h-[40px] flex items-center justify-center gap-2 rounded-lg border border-slate-700 text-slate-200 text-xs font-medium hover:bg-white/10"
          >
            <LogOut size={14} />
            {en.common.logout}
          </button>
        </div>
      </aside>

      {/* Notification Center Drawer */}
      {notifOpen && (
        <div className="no-print fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-slate-950/50" onClick={() => setNotifOpen(false)} />
          <div className="relative z-50 w-96 max-w-[92vw] bg-white h-full shadow-2xl border-l border-stone-200 flex flex-col">
            <div className="px-4 h-14 border-b border-stone-200 flex items-center justify-between">
              <span className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <Bell size={16} className="text-teal-700" />
                Alerts & Notifications ({alerts.length + notifs.length})
              </span>
              <button type="button" onClick={() => setNotifOpen(false)} className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg hover:bg-stone-100">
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
                      <div key={i} className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs">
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
                      <div key={n.id} className="p-2.5 rounded-lg bg-stone-50 border border-stone-200 text-xs">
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

      {/* Main content */}
      <main className="flex-1 md:pl-64 min-w-0 pb-20 md:pb-6">
        <div className="max-w-7xl mx-auto p-3 sm:p-6">
          <Outlet />
        </div>
      </main>

      {/* Mobile Bottom Quick Bar */}
      <nav
        aria-label="Quick navigation"
        className="no-print md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-stone-200 grid grid-cols-4 h-16 px-1"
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
