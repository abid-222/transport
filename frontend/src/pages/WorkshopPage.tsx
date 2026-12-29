import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ResponsiveList } from '../components/ResponsiveList'
import { PageHeader, Panel, StatusBadge } from '../components/ui'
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
  const qc = useQueryClient()
  const [busId, setBusId] = useState('')
  const [title, setTitle] = useState('')
  const [odo, setOdo] = useState('45000')

  const { data: jobs = [], isLoading, error } = useQuery({
    queryKey: ['job-cards'],
    queryFn: () => apiFetch<JobCard[]>('/accounts/workshop/job-cards'),
  })
  const { data: buses = [] } = useQuery({
    queryKey: ['buses'],
    queryFn: () => apiFetch<{ id: string; registration_no: string }[]>('/fleet/buses'),
  })
  const { data: alerts = [] } = useQuery({
    queryKey: ['compliance-alerts'],
    queryFn: () => apiFetch<ComplianceAlert[]>('/accounts/compliance/alerts'),
  })

  const createJobMut = useMutation({
    mutationFn: () =>
      apiFetch('/accounts/workshop/job-cards', {
        method: 'POST',
        body: JSON.stringify({ bus_id: busId, title, odometer_km: Number(odo) || 0 }),
      }),
    onSuccess: () => {
      setTitle('')
      void qc.invalidateQueries({ queryKey: ['job-cards'] })
    },
  })

  return (
    <div className="space-y-5">
      <PageHeader title="Workshop, Parts, Tyres & Service Alerts" subtitle="Job cards, km-based service reminders, and expiring compliance papers (30/15/7 days)." />

      {alerts.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-2">
          <h2 className="text-sm font-bold text-amber-900">Active Alerts ({alerts.length})</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {alerts.map((a, idx) => (
              <div key={idx} className="bg-white border border-amber-200 rounded-lg p-2.5 text-xs flex items-center justify-between">
                <span>
                  <span className="font-bold">{a.kind}</span> · {a.doc_type || a.name || a.registration_no}
                </span>
                {a.tier && <StatusBadge label={a.tier} tone="danger" />}
                {a.km_to_service !== undefined && <span className="font-mono">{a.km_to_service} km left</span>}
              </div>
            ))}
          </div>
        </div>
      )}

      <Panel className="p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
        <select value={busId} onChange={(e) => setBusId(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
          <option value="">Select Bus...</option>
          {buses.map((b) => <option key={b.id} value={b.id}>{b.registration_no}</option>)}
        </select>
        <input placeholder="Job Card Title (e.g. Brake Pad Service)" value={title} onChange={(e) => setTitle(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
        <input type="number" placeholder="Odometer km" value={odo} onChange={(e) => setOdo(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm tabular-nums" />
        <button
          type="button"
          disabled={!busId || !title || createJobMut.isPending}
          onClick={() => createJobMut.mutate()}
          className="min-h-[44px] rounded-lg bg-teal-700 text-white text-sm font-semibold disabled:opacity-50"
        >
          Open Job Card
        </button>
      </Panel>

      <ResponsiveList
        data={jobs}
        rowKey={(r) => r.id}
        loading={isLoading}
        error={error instanceof Error ? error.message : null}
        columns={[
          { key: 'title', header: 'Job Card', render: (r) => <span className="font-semibold">{r.title}</span> },
          { key: 'odo', header: 'Odometer', render: (r) => <span className="font-mono tabular-nums">{r.odometer_km.toLocaleString()} km</span> },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge label={r.status} tone="info" /> },
        ]}
      />
    </div>
  )
}
