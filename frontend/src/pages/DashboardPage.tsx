import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, Clock, FileWarning, Package, Ticket, TrendingUp } from 'lucide-react'
import { ResponsiveList } from '../components/ResponsiveList'
import { PageHeader, Panel, StatusBadge } from '../components/ui'
import { apiFetch, formatBDT, formatDhakaTime } from '../lib/api'

interface DashboardSummary {
  ticket_sales_poisha: number
  parcel_sales_poisha: number
  expenses_poisha: number
  net_pnl_poisha: number
  occupancy_pct: number
  delayed_trips_count: number
  expiring_papers_count: number
  trip_risks: {
    trip_id: string
    service_date: string
    departure_utc: string
    booked_pct: number
    risk_score: number
    suggestion: string
  }[]
}

export function DashboardPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: () => apiFetch<DashboardSummary>('/dashboard/summary'),
  })

  if (isLoading) {
    return (
      <div className="space-y-4">
        <PageHeader title="Executive Operations Dashboard" subtitle="Loading live metrics..." />
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-24 rounded-xl bg-white border border-stone-200 animate-pulse" />
          ))}
        </div>
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">
        Failed to load dashboard: {error instanceof Error ? error.message : 'Unknown error'}
      </div>
    )
  }

  const cards = [
    { label: 'Ticket Sales', value: formatBDT(data.ticket_sales_poisha), icon: <Ticket size={18} className="text-teal-700" /> },
    { label: 'Parcel Revenue', value: formatBDT(data.parcel_sales_poisha), icon: <Package size={18} className="text-sky-700" /> },
    { label: 'Net P&L', value: formatBDT(data.net_pnl_poisha), icon: <TrendingUp size={18} className="text-emerald-700" /> },
    { label: 'Fleet Occupancy', value: `${data.occupancy_pct}%`, icon: <TrendingUp size={18} className="text-teal-700" />, bar: data.occupancy_pct },
    { label: 'Delayed Trips (>15m)', value: String(data.delayed_trips_count), icon: <Clock size={18} className="text-amber-700" /> },
    { label: 'Expiring Papers (<=30d)', value: String(data.expiring_papers_count), icon: <FileWarning size={18} className="text-red-700" /> },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Executive Operations Dashboard"
        subtitle="Live sales, occupancy, delays, expiring papers, P&L, and rule-based trip risk suggestions."
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {cards.map((c) => (
          <Panel key={c.label} className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{c.label}</span>
              <span className="p-1.5 rounded-lg bg-stone-100">{c.icon}</span>
            </div>
            <div className="mt-2 text-2xl font-extrabold text-slate-900 font-mono tabular-nums tracking-tight">
              {c.value}
            </div>
            {c.bar !== undefined && (
              <div className="mt-2.5 h-1.5 w-full rounded-full bg-stone-100 overflow-hidden">
                <div className="h-full bg-teal-700 rounded-full" style={{ width: `${Math.min(100, c.bar)}%` }} />
              </div>
            )}
          </Panel>
        ))}
      </div>

      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <AlertTriangle size={16} className="text-amber-600" />
          <h2 className="text-base font-bold text-slate-900">Trip Risk Suggestions (Human Decides)</h2>
        </div>
        <ResponsiveList
          data={data.trip_risks}
          rowKey={(r) => r.trip_id}
          columns={[
            { key: 'dep', header: 'Departure (Dhaka)', render: (r) => <span className="font-mono tabular-nums">{formatDhakaTime(r.departure_utc)}</span> },
            { key: 'occ', header: 'Booked %', render: (r) => <span className="font-mono tabular-nums">{r.booked_pct}%</span> },
            { key: 'score', header: 'Risk Score', render: (r) => <span className="font-mono tabular-nums font-bold">{r.risk_score}/100</span> },
            {
              key: 'sug',
              header: 'Suggestion',
              render: (r) => (
                <StatusBadge
                  label={r.suggestion}
                  tone={r.risk_score >= 60 ? 'danger' : r.risk_score >= 30 ? 'warning' : 'success'}
                />
              ),
            },
          ]}
        />
      </div>
    </div>
  )
}
