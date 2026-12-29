import { useQuery } from '@tanstack/react-query'
import { ResponsiveList } from '../components/ResponsiveList'
import { apiFetch } from '../lib/api'

interface JobCard {
  id: string
  bus_id: string
  title: string
  status: string
  odometer_km: number
}

interface ComplianceAlert {
  kind: string
  tier?: string
  days_left?: number
  doc_type?: string
  name?: string
  registration_no?: string
  km_to_service?: number
}

export function WorkshopPage() {
  const { data: jobs = [], isLoading, error } = useQuery({
    queryKey: ['job-cards'],
    queryFn: () => apiFetch<JobCard[]>('/accounts/workshop/job-cards'),
  })
  const { data: alerts = [] } = useQuery({
    queryKey: ['compliance-alerts'],
    queryFn: () => apiFetch<ComplianceAlert[]>('/accounts/compliance/alerts'),
  })

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Workshop, Parts, Tyres & Service Alerts</h1>
        <p className="text-sm text-slate-600">Job cards, km-based service reminders, and expiring compliance papers (30/15/7 days).</p>
      </div>

      {alerts.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-2">
          <h2 className="text-sm font-bold text-amber-900">Active Alerts ({alerts.length})</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {alerts.map((a, idx) => (
              <div key={idx} className="bg-white border border-amber-200 rounded-lg p-2.5 text-xs">
                <span className="font-bold">{a.kind}</span> · {a.doc_type || a.name || a.registration_no}{' '}
                {a.tier && <span className="ml-1 px-1.5 py-0.5 rounded bg-red-100 text-red-700 font-semibold">{a.tier}</span>}
                {a.km_to_service !== undefined && <span className="ml-1">({a.km_to_service} km left)</span>}
              </div>
            ))}
          </div>
        </div>
      )}

      <ResponsiveList
        data={jobs}
        rowKey={(r) => r.id}
        loading={isLoading}
        error={error instanceof Error ? error.message : null}
        columns={[
          { key: 'title', header: 'Job Card', render: (r) => r.title },
          { key: 'odo', header: 'Odometer', render: (r) => <span className="tabular-nums">{r.odometer_km.toLocaleString()} km</span> },
          { key: 'status', header: 'Status', render: (r) => r.status },
        ]}
      />
    </div>
  )
}
