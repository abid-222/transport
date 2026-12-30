import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarPlus, MapPin, Trash2 } from 'lucide-react'
import { ResponsiveList } from '../components/ResponsiveList'
import { useToast } from '../components/Toast'
import { PageHeader, Panel, StatusBadge } from '../components/ui'
import { apiFetch, formatDhakaTime } from '../lib/api'

interface TripItem {
  id: string
  route_name: string
  origin_terminal_name: string
  bus_type_name: string
  bus_registration_no: string | null
  bay_no: string | null
  service_date: string
  departure_utc: string
  trip_kind: string
  status: string
}
interface RouteItem { id: string; name: string; origin_terminal_id: string }
interface BusTypeItem { id: string; name: string }
interface TerminalItem { id: string; name: string; city: string }
interface TemplateItem { id: string; route_id: string; bus_type_id: string; departure_time_local: string; rotation_group: string | null; is_active: boolean }

export function SchedulesPage() {
  const qc = useQueryClient()
  const { notify } = useToast()
  const [serviceDate, setServiceDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [routeId, setRouteId] = useState('')
  const [originTerminalId, setOriginTerminalId] = useState('')
  const [busTypeId, setBusTypeId] = useState('')
  const [tripKind, setTripKind] = useState('REGULAR')
  const [depTime, setDepTime] = useState('22:00')
  const [bayNo, setBayNo] = useState('Bay-1')

  const { data = [], isLoading, error } = useQuery({ queryKey: ['trips', serviceDate], queryFn: () => apiFetch<TripItem[]>(`/schedules/trips?service_date=${serviceDate}`) })
  const { data: routes = [] } = useQuery({ queryKey: ['routes'], queryFn: () => apiFetch<RouteItem[]>('/master/routes') })
  const { data: terminals = [] } = useQuery({ queryKey: ['terminals'], queryFn: () => apiFetch<TerminalItem[]>('/master/terminals') })
  const { data: busTypes = [] } = useQuery({ queryKey: ['bus-types'], queryFn: () => apiFetch<BusTypeItem[]>('/fleet/bus-types') })
  const { data: templates = [] } = useQuery({ queryKey: ['schedule-templates'], queryFn: () => apiFetch<TemplateItem[]>('/schedules/templates') })

  const genMut = useMutation({
    mutationFn: () => apiFetch<{ created_count: number }>('/schedules/generate', { method: 'POST', body: JSON.stringify({ service_date: serviceDate }) }),
    onSuccess: (res) => {
      notify(`Generated ${res.created_count} trips for ${serviceDate}`)
      void qc.invalidateQueries({ queryKey: ['trips', serviceDate] })
    },
    onError: (e: Error) => notify(e.message, 'error'),
  })

  const tplMut = useMutation({
    mutationFn: () => apiFetch('/schedules/templates', { method: 'POST', body: JSON.stringify({ route_id: routeId, bus_type_id: busTypeId, departure_time_local: depTime, days_of_week_mask: 127 }) }),
    onSuccess: () => {
      notify(`Timetable template saved (${depTime})`)
      void qc.invalidateQueries({ queryKey: ['schedule-templates'] })
    },
    onError: (e: Error) => notify(e.message, 'error'),
  })

  const createTripMut = useMutation({
    mutationFn: () =>
      apiFetch('/schedules/trips', {
        method: 'POST',
        body: JSON.stringify({
          route_id: routeId,
          bus_type_id: busTypeId,
          service_date: serviceDate,
          departure_utc: new Date(`${serviceDate}T${depTime}:00+06:00`).toISOString(),
          trip_kind: tripKind,
          bay_no: bayNo || null,
          origin_terminal_id: originTerminalId || null,
        }),
      }),
    onSuccess: () => {
      notify(`Trip added for ${serviceDate} at ${depTime}`)
      void qc.invalidateQueries({ queryKey: ['trips', serviceDate] })
    },
    onError: (e: Error) => notify(e.message, 'error'),
  })

  const deleteMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/schedules/trips/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      notify('Trip removed')
      void qc.invalidateQueries({ queryKey: ['trips', serviceDate] })
    },
    onError: (e: Error) => notify(e.message, 'error'),
  })

  const handleRouteChange = (id: string) => {
    setRouteId(id)
    const r = routes.find((x) => x.id === id)
    if (r?.origin_terminal_id) setOriginTerminalId(r.origin_terminal_id)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Schedules, Templates & Daily Trips"
        subtitle="Set departure terminal & bay, add or remove trips, and generate daily trips from timetable templates."
        actions={
          <div className="flex items-center gap-2">
            <input type="date" value={serviceDate} onChange={(e) => setServiceDate(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm tabular-nums" />
            <button type="button" onClick={() => genMut.mutate()} disabled={genMut.isPending} className="min-h-[44px] px-4 rounded-lg bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800">
              Auto-Generate Trips
            </button>
          </div>
        }
      />

      {/* Dedicated Friendly Add / Remove Trip Section */}
      <Panel className="p-5 space-y-4 border-teal-200/80 bg-gradient-to-br from-white to-stone-50">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-teal-700/10 text-teal-800 flex items-center justify-center">
            <CalendarPlus size={18} />
          </div>
          <div>
            <h2 className="font-bold text-sm text-slate-900">Add New Trip (Select Route, Departure Terminal & Bay)</h2>
            <p className="text-xs text-slate-500">Choose where the bus departs from, bus type, departure time, and bay number.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Route</label>
            <select value={routeId} onChange={(e) => handleRouteChange(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
              <option value="">Select Route...</option>
              {routes.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Departure Terminal</label>
            <select value={originTerminalId} onChange={(e) => setOriginTerminalId(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
              <option value="">Select Terminal...</option>
              {terminals.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.city})</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Bus Type</label>
            <select value={busTypeId} onChange={(e) => setBusTypeId(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
              <option value="">Select Bus Type...</option>
              {busTypes.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Time (Dhaka) & Bay</label>
            <div className="flex gap-1.5">
              <input type="time" value={depTime} onChange={(e) => setDepTime(e.target.value)} className="flex-1 min-h-[44px] px-2.5 rounded-lg border border-stone-300 text-sm" />
              <input placeholder="Bay" value={bayNo} onChange={(e) => setBayNo(e.target.value)} className="w-20 min-h-[44px] px-2.5 rounded-lg border border-stone-300 text-sm" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Trip Kind</label>
            <select value={tripKind} onChange={(e) => setTripKind(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
              <option value="REGULAR">Regular</option>
              <option value="SPECIAL">Special (Eid)</option>
              <option value="STANDBY">Standby</option>
            </select>
          </div>
          <div className="flex items-end gap-2">
            <button type="button" disabled={!routeId || !busTypeId || createTripMut.isPending} onClick={() => createTripMut.mutate()} className="flex-1 min-h-[44px] rounded-lg bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 disabled:opacity-50">
              + Add Trip
            </button>
            <button type="button" disabled={!routeId || !busTypeId || tplMut.isPending} onClick={() => tplMut.mutate()} title="Save as daily recurring template" className="min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-slate-800 text-xs font-semibold disabled:opacity-50">
              Template
            </button>
          </div>
        </div>
      </Panel>

      <ResponsiveList
        data={data}
        rowKey={(r) => r.id}
        loading={isLoading}
        error={error instanceof Error ? error.message : null}
        columns={[
          { key: 'route', header: 'Route', render: (r) => <span className="font-semibold text-slate-900">{r.route_name}</span> },
          {
            key: 'orig',
            header: 'Departs From',
            render: (r) => (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-700">
                <MapPin size={13} className="text-teal-700" />
                {r.origin_terminal_name || 'Origin'} {r.bay_no ? `(${r.bay_no})` : ''}
              </span>
            ),
          },
          { key: 'bt', header: 'Bus Type', render: (r) => r.bus_type_name },
          { key: 'dep', header: 'Departure (Dhaka)', render: (r) => <span className="font-mono tabular-nums">{formatDhakaTime(r.departure_utc)}</span> },
          { key: 'kind', header: 'Kind', render: (r) => <StatusBadge label={r.trip_kind} tone="neutral" /> },
          { key: 'bus', header: 'Assigned Bus', render: (r) => r.bus_registration_no ?? <span className="text-amber-700 text-xs">Unassigned</span> },
          {
            key: 'del',
            header: 'Remove',
            render: (r) => (
              <button
                type="button"
                onClick={() => deleteMut.mutate(r.id)}
                className="min-h-[36px] px-3 rounded-lg border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50 inline-flex items-center gap-1"
              >
                <Trash2 size={13} />
                Remove
              </button>
            ),
          },
        ]}
      />

      <div className="space-y-2">
        <h2 className="text-sm font-bold text-slate-700 uppercase tracking-wide">Saved Timetable Templates ({templates.length})</h2>
        <ResponsiveList
          data={templates}
          rowKey={(r) => r.id}
          columns={[
            { key: 'rt', header: 'Route', render: (r) => routes.find((x) => x.id === r.route_id)?.name ?? 'Route' },
            { key: 'bt', header: 'Bus Type', render: (r) => busTypes.find((x) => x.id === r.bus_type_id)?.name ?? 'Bus Type' },
            { key: 'tm', header: 'Local Time (Dhaka)', render: (r) => <span className="font-mono font-bold">{r.departure_time_local}</span> },
            { key: 'st', header: 'Status', render: (r) => <StatusBadge label={r.is_active ? 'Active' : 'Paused'} tone="success" /> },
          ]}
        />
      </div>
    </div>
  )
}
