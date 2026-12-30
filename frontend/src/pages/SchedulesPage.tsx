import { useMemo, useState } from 'react'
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
interface BusItem { id: string; registration_no: string; status: string }
interface CrewItem { id: string; full_name: string; crew_role: string }
interface TerminalItem { id: string; name: string; city: string }
interface TemplateItem { id: string; route_id: string; bus_type_id: string; departure_time_local: string; rotation_group: string | null; is_active: boolean }

export function SchedulesPage() {
  const qc = useQueryClient()
  const { notify } = useToast()
  const [serviceDate, setServiceDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [routeId, setRouteId] = useState('')
  const [originTerminalId, setOriginTerminalId] = useState('')
  const [busTypeId, setBusTypeId] = useState('')
  const [busId, setBusId] = useState('')
  const [driverId, setDriverId] = useState('')
  const [supervisorId, setSupervisorId] = useState('')
  const [tripKind, setTripKind] = useState('REGULAR')
  const [depTime, setDepTime] = useState('22:00')
  const [bayNo, setBayNo] = useState('Bay-1')

  const { data = [], isLoading, error } = useQuery({ queryKey: ['trips', serviceDate], queryFn: () => apiFetch<TripItem[]>(`/schedules/trips?service_date=${serviceDate}`) })
  const { data: routes = [] } = useQuery({ queryKey: ['routes'], queryFn: () => apiFetch<RouteItem[]>('/master/routes') })
  const { data: terminals = [] } = useQuery({ queryKey: ['terminals'], queryFn: () => apiFetch<TerminalItem[]>('/master/terminals') })
  const { data: busTypes = [] } = useQuery({ queryKey: ['bus-types'], queryFn: () => apiFetch<BusTypeItem[]>('/fleet/bus-types') })
  const { data: buses = [] } = useQuery({ queryKey: ['buses'], queryFn: () => apiFetch<BusItem[]>('/fleet/buses') })
  const { data: crew = [] } = useQuery({ queryKey: ['crew'], queryFn: () => apiFetch<CrewItem[]>('/fleet/crew') })
  const { data: templates = [] } = useQuery({ queryKey: ['schedule-templates'], queryFn: () => apiFetch<TemplateItem[]>('/schedules/templates') })

  const drivers = useMemo(() => crew.filter((c) => c.crew_role === 'DRIVER'), [crew])
  const supervisors = useMemo(() => crew.filter((c) => c.crew_role === 'SUPERVISOR' || c.crew_role === 'DRIVER'), [crew])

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
          bus_id: busId || null,
          driver_id: driverId || null,
          supervisor_id: supervisorId || null,
        }),
      }),
    onSuccess: () => {
      notify(`Trip added for ${serviceDate} at ${depTime}`)
      setBusId('')
      setDriverId('')
      setSupervisorId('')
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
        title="Trips, Departure Terminal & Schedules"
        subtitle="Add or remove trips right here with departure terminal, bus, driver & supervisor — or assign later in Dispatch."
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
              Auto-Generate Trips
            </button>
          </div>
        }
      />

      {/* TOP: Unified Add Trip + Terminal + Bus + Driver + Supervisor */}
      <Panel className="p-5 space-y-4 border-teal-200 bg-gradient-to-br from-white to-stone-50">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-teal-700 text-white flex items-center justify-center">
              <CalendarPlus size={18} />
            </div>
            <div>
              <h2 className="font-bold text-sm text-slate-900">Quick Add Trip (+ Optional Bus, Driver &amp; Supervisor)</h2>
              <p className="text-xs text-slate-500">Pick route &amp; departure terminal, and optionally attach bus + crew right now or assign later.</p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Route *</label>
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
            <label className="block text-xs font-semibold text-slate-600 mb-1">Bus Type *</label>
            <select value={busTypeId} onChange={(e) => setBusTypeId(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
              <option value="">Select Bus Type...</option>
              {busTypes.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Time (Dhaka) &amp; Bay</label>
            <div className="flex gap-1.5">
              <input type="time" value={depTime} onChange={(e) => setDepTime(e.target.value)} className="flex-1 min-h-[44px] px-2.5 rounded-lg border border-stone-300 bg-white text-sm" />
              <input placeholder="Bay" value={bayNo} onChange={(e) => setBayNo(e.target.value)} className="w-20 min-h-[44px] px-2.5 rounded-lg border border-stone-300 bg-white text-sm" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Physical Bus (Optional FIT)</label>
            <select value={busId} onChange={(e) => setBusId(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-xs">
              <option value="">Assign later...</option>
              {buses.map((b) => <option key={b.id} value={b.id}>{b.registration_no} ({b.status})</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Driver 1 (Optional)</label>
            <select value={driverId} onChange={(e) => setDriverId(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-xs">
              <option value="">Assign later...</option>
              {drivers.map((d) => <option key={d.id} value={d.id}>{d.full_name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Supervisor (Optional)</label>
            <select value={supervisorId} onChange={(e) => setSupervisorId(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-xs">
              <option value="">Assign later...</option>
              {supervisors.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Trip Kind &amp; Actions</label>
            <div className="flex gap-1.5">
              <select value={tripKind} onChange={(e) => setTripKind(e.target.value)} className="w-28 min-h-[44px] px-2 rounded-lg border border-stone-300 bg-white text-xs">
                <option value="REGULAR">Regular</option>
                <option value="SPECIAL">Special</option>
                <option value="STANDBY">Standby</option>
              </select>
              <button
                type="button"
                disabled={!routeId || !busTypeId || createTripMut.isPending}
                onClick={() => createTripMut.mutate()}
                className="flex-1 min-h-[44px] px-3 rounded-lg bg-teal-700 text-white text-xs font-bold hover:bg-teal-800 disabled:opacity-50"
              >
                {createTripMut.isPending ? 'Adding...' : '+ Add Trip'}
              </button>
              <button
                type="button"
                disabled={!routeId || !busTypeId || tplMut.isPending}
                onClick={() => tplMut.mutate()}
                title="Save as daily recurring template"
                className="min-h-[44px] px-2.5 rounded-lg border border-stone-300 bg-white text-slate-700 text-xs font-semibold hover:bg-stone-50 disabled:opacity-50"
              >
                Tpl
              </button>
            </div>
          </div>
        </div>
      </Panel>

      {/* Active Trips List with Easy Remove */}
      <div className="space-y-2">
        <h2 className="text-sm font-bold text-slate-800">Active Trips on {serviceDate} ({data.length})</h2>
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
      </div>

      {/* Saved Templates */}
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
