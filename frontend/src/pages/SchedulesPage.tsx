import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ResponsiveList } from '../components/ResponsiveList'
import { PageHeader, Panel, StatusBadge } from '../components/ui'
import { apiFetch, formatDhakaTime } from '../lib/api'

interface TripItem {
  id: string
  route_name: string
  bus_type_name: string
  bus_id: string | null
  bus_registration_no: string | null
  service_date: string
  departure_utc: string
  trip_kind: string
  status: string
}

interface RouteItem {
  id: string
  name: string
}

interface BusTypeItem {
  id: string
  name: string
}

export function SchedulesPage() {
  const qc = useQueryClient()
  const [serviceDate, setServiceDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [routeId, setRouteId] = useState('')
  const [busTypeId, setBusTypeId] = useState('')
  const [tripKind, setTripKind] = useState('SPECIAL')
  const [depTime, setDepTime] = useState('22:00')
  const [msg, setMsg] = useState<string | null>(null)

  const { data = [], isLoading, error } = useQuery({
    queryKey: ['trips', serviceDate],
    queryFn: () => apiFetch<TripItem[]>(`/schedules/trips?service_date=${serviceDate}`),
  })
  const { data: routes = [] } = useQuery({ queryKey: ['routes'], queryFn: () => apiFetch<RouteItem[]>('/master/routes') })
  const { data: busTypes = [] } = useQuery({ queryKey: ['bus-types'], queryFn: () => apiFetch<BusTypeItem[]>('/fleet/bus-types') })

  const genMut = useMutation({
    mutationFn: () =>
      apiFetch<{ created_count: number }>('/schedules/generate', {
        method: 'POST',
        body: JSON.stringify({ service_date: serviceDate }),
      }),
    onSuccess: (res) => {
      setMsg(`Generated ${res.created_count} trips for ${serviceDate}.`)
      void qc.invalidateQueries({ queryKey: ['trips', serviceDate] })
    },
  })

  const createSpecialMut = useMutation({
    mutationFn: () => {
      const localIso = `${serviceDate}T${depTime}:00+06:00`
      return apiFetch('/schedules/trips', {
        method: 'POST',
        body: JSON.stringify({
          route_id: routeId,
          bus_type_id: busTypeId,
          service_date: serviceDate,
          departure_utc: new Date(localIso).toISOString(),
          trip_kind: tripKind,
        }),
      })
    },
    onSuccess: () => {
      setMsg(`${tripKind} trip created for ${serviceDate}.`)
      void qc.invalidateQueries({ queryKey: ['trips', serviceDate] })
    },
    onError: (e: Error) => setMsg(`Error: ${e.message}`),
  })

  const deleteMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/schedules/trips/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setMsg('Trip deleted.')
      void qc.invalidateQueries({ queryKey: ['trips', serviceDate] })
    },
    onError: (e: Error) => setMsg(`Error: ${e.message}`),
  })

  return (
    <div className="space-y-5">
      <PageHeader
        title="Schedules & Daily Trips"
        subtitle="Generate daily trips from templates or add special/standby trips."
        actions={
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={serviceDate}
              onChange={(e) => setServiceDate(e.target.value)}
              className="min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm tabular-nums"
            />
            <button
              type="button"
              onClick={() => genMut.mutate()}
              disabled={genMut.isPending}
              className="min-h-[44px] px-4 rounded-lg bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800"
            >
              Generate Trips
            </button>
          </div>
        }
      />

      {msg && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">{msg}</div>}

      <Panel className="p-4 grid grid-cols-1 sm:grid-cols-5 gap-3">
        <select value={routeId} onChange={(e) => setRouteId(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
          <option value="">Select Route...</option>
          {routes.map((r) => (
            <option key={r.id} value={r.id}>{r.name}</option>
          ))}
        </select>
        <select value={busTypeId} onChange={(e) => setBusTypeId(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
          <option value="">Select Bus Type...</option>
          {busTypes.map((b) => (
            <option key={b.id} value={b.id}>{b.name}</option>
          ))}
        </select>
        <input type="time" value={depTime} onChange={(e) => setDepTime(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
        <select value={tripKind} onChange={(e) => setTripKind(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
          <option value="REGULAR">Regular</option>
          <option value="SPECIAL">Special</option>
          <option value="STANDBY">Standby</option>
        </select>
        <button
          type="button"
          disabled={!routeId || !busTypeId || createSpecialMut.isPending}
          onClick={() => createSpecialMut.mutate()}
          className="min-h-[44px] rounded-lg bg-slate-900 text-white text-sm font-semibold disabled:opacity-50"
        >
          Add Trip
        </button>
      </Panel>

      <ResponsiveList
        data={data}
        rowKey={(r) => r.id}
        loading={isLoading}
        error={error instanceof Error ? error.message : null}
        columns={[
          { key: 'route', header: 'Route', render: (r) => <span className="font-semibold">{r.route_name}</span> },
          { key: 'bt', header: 'Bus Type', render: (r) => r.bus_type_name },
          { key: 'dep', header: 'Departure (Dhaka)', render: (r) => <span className="font-mono tabular-nums">{formatDhakaTime(r.departure_utc)}</span> },
          { key: 'kind', header: 'Kind', render: (r) => r.trip_kind },
          { key: 'bus', header: 'Assigned Bus', render: (r) => r.bus_registration_no ?? 'Unassigned' },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge label={r.status} tone="info" /> },
          {
            key: 'del',
            header: 'Remove',
            render: (r) => (
              <button
                type="button"
                onClick={() => deleteMut.mutate(r.id)}
                className="min-h-[36px] px-3 rounded border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50"
              >
                Delete
              </button>
            ),
          },
        ]}
      />
    </div>
  )
}
