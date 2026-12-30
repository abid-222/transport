import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ResponsiveList } from '../components/ResponsiveList'
import { PageHeader, Panel, StatusBadge } from '../components/ui'
import { apiFetch, formatDhakaTime } from '../lib/api'

interface TripItem {
  id: string
  route_name: string
  departure_utc: string
}

interface BusItem {
  id: string
  registration_no: string
  status: string
}

interface IncidentRow {
  id: string
  trip_id: string
  incident_type: string
  severity: string
  description: string
  status: string
  created_at: string
}

export function IncidentsPage() {
  const qc = useQueryClient()
  const [tripId, setTripId] = useState('')
  const [incidentType, setIncidentType] = useState('DEFECT')
  const [description, setDescription] = useState('')
  const [swapBusId, setSwapBusId] = useState('')
  const [swapReason, setSwapReason] = useState('')
  const [targetTripId, setTargetTripId] = useState('')
  const [msg, setMsg] = useState<string | null>(null)

  const { data: trips = [] } = useQuery({ queryKey: ['trips', 'all'], queryFn: () => apiFetch<TripItem[]>('/schedules/trips') })
  const { data: buses = [] } = useQuery({ queryKey: ['buses'], queryFn: () => apiFetch<BusItem[]>('/fleet/buses') })
  const { data: incidents = [], isLoading } = useQuery({ queryKey: ['incidents'], queryFn: () => apiFetch<IncidentRow[]>('/support/incidents') })

  const reportMut = useMutation({
    mutationFn: () =>
      apiFetch<{ incident_id: string; job_card_id: string | null }>('/support/incidents', {
        method: 'POST',
        body: JSON.stringify({ trip_id: tripId, incident_type: incidentType, description }),
      }),
    onSuccess: (r) => {
      setDescription('')
      setMsg(`Incident logged.${r.job_card_id ? ` Auto-created Workshop Job Card: ${r.job_card_id}` : ''}`)
      void qc.invalidateQueries({ queryKey: ['incidents'] })
    },
    onError: (e: Error) => setMsg(`Error: ${e.message}`),
  })

  const swapMut = useMutation({
    mutationFn: () =>
      apiFetch('/support/bus-swap', {
        method: 'POST',
        body: JSON.stringify({ trip_id: tripId, new_bus_id: swapBusId, reason: swapReason || 'Mechanical breakdown' }),
      }),
    onSuccess: () => setMsg('Bus swapped cleanly & audited.'),
    onError: (e: Error) => setMsg(`Error: ${e.message}`),
  })

  const mergeMut = useMutation({
    mutationFn: () =>
      apiFetch<{ passengers_notified: number }>('/support/trip-merge', {
        method: 'POST',
        body: JSON.stringify({ source_trip_id: tripId, target_trip_id: targetTripId, reason: swapReason || 'Low occupancy merge' }),
      }),
    onSuccess: (r) => setMsg(`Trips merged. ${r.passengers_notified} passenger(s) notified via SMS.`),
    onError: (e: Error) => setMsg(`Error: ${e.message}`),
  })

  return (
    <div className="space-y-5">
      <PageHeader title="Incidents, Bus Swaps & Trip Merges" subtitle="Log defects/breakdowns (auto-opens workshop job card) and manage bus swaps or trip merges." />

      {msg && <div className="p-3 rounded-lg bg-stone-100 border border-stone-200 text-sm text-slate-800">{msg}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Panel className="p-4 space-y-3">
          <h2 className="font-semibold text-sm">Report Defect / Breakdown</h2>
          <select value={tripId} onChange={(e) => setTripId(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
            <option value="">Select Trip...</option>
            {trips.map((t) => <option key={t.id} value={t.id}>{t.route_name} · {formatDhakaTime(t.departure_utc)}</option>)}
          </select>
          <select value={incidentType} onChange={(e) => setIncidentType(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
            <option value="DEFECT">Defect</option>
            <option value="BREAKDOWN">Breakdown</option>
            <option value="DELAY">Delay</option>
            <option value="ACCIDENT">Accident</option>
          </select>
          <textarea placeholder="Description" value={description} onChange={(e) => setDescription(e.target.value)} className="w-full min-h-[76px] p-3 rounded-lg border border-stone-300 text-sm" />
          <button type="button" disabled={!tripId || !description || reportMut.isPending} onClick={() => reportMut.mutate()} className="w-full min-h-[44px] rounded-lg bg-teal-700 text-white text-sm font-semibold disabled:opacity-50">
            Report Incident
          </button>
        </Panel>

        <Panel className="p-4 space-y-3">
          <h2 className="font-semibold text-sm">Bus Swap / Trip Merge</h2>
          <select value={swapBusId} onChange={(e) => setSwapBusId(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
            <option value="">Replacement FIT Bus...</option>
            {buses.filter((b) => b.status === 'FIT').map((b) => <option key={b.id} value={b.id}>{b.registration_no}</option>)}
          </select>
          <select value={targetTripId} onChange={(e) => setTargetTripId(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
            <option value="">Target Trip for Merge (optional)...</option>
            {trips.filter((t) => t.id !== tripId).map((t) => <option key={t.id} value={t.id}>{t.route_name} · {formatDhakaTime(t.departure_utc)}</option>)}
          </select>
          <input placeholder="Reason for swap/merge" value={swapReason} onChange={(e) => setSwapReason(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
          <div className="grid grid-cols-2 gap-2">
            <button type="button" disabled={!tripId || !swapBusId || swapMut.isPending} onClick={() => swapMut.mutate()} className="min-h-[44px] rounded-lg bg-slate-900 text-white text-sm font-semibold disabled:opacity-50">
              Swap Bus
            </button>
            <button type="button" disabled={!tripId || !targetTripId || mergeMut.isPending} onClick={() => mergeMut.mutate()} className="min-h-[44px] rounded-lg border border-stone-300 text-slate-800 text-sm font-semibold disabled:opacity-50">
              Merge Trips
            </button>
          </div>
        </Panel>
      </div>

      <ResponsiveList
        data={incidents}
        rowKey={(r) => r.id}
        loading={isLoading}
        columns={[
          { key: 'type', header: 'Type', render: (r) => <StatusBadge label={r.incident_type} tone="danger" /> },
          { key: 'desc', header: 'Description', render: (r) => r.description },
          { key: 'st', header: 'Status', render: (r) => r.status },
          { key: 'dt', header: 'Reported', render: (r) => <span className="font-mono tabular-nums">{formatDhakaTime(r.created_at)}</span> },
        ]}
      />
    </div>
  )
}
