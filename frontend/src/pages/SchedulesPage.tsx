import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, CalendarDays, CalendarPlus, Clock, MapPin, Pencil, Sparkles, Trash2, X } from 'lucide-react'
import { DatePicker3D } from '../components/DatePicker3D'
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

function getDhakaDateOffset(days: number): string {
  const d = new Date(Date.now() + days * 86400_000)
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(d)
}

function getDhakaToday(): string {
  return getDhakaDateOffset(0)
}

function getDhakaDateAndTime(iso: string): { date: string; time: string } {
  const d = new Date(iso)
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(d)
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d)
  const hh = parts.find((p) => p.type === 'hour')?.value ?? '22'
  const mm = parts.find((p) => p.type === 'minute')?.value ?? '00'
  return { date, time: `${hh}:${mm}` }
}

function addMinutesDhaka(mins: number): { date: string; time: string } {
  return getDhakaDateAndTime(new Date(Date.now() + mins * 60000).toISOString())
}

export function SchedulesPage() {
  const qc = useQueryClient()
  const { notify } = useToast()

  // Filter date for Active Trips list
  const [serviceDate, setServiceDate] = useState(getDhakaToday)

  // Quick Add Trip fields (dedicated date & time)
  const [tripDate, setTripDate] = useState(getDhakaToday)
  const [depTime, setDepTime] = useState(() => addMinutesDhaka(60).time)
  const [routeId, setRouteId] = useState('')
  const [originTerminalId, setOriginTerminalId] = useState('')
  const [busTypeId, setBusTypeId] = useState('')
  const [busId, setBusId] = useState('')
  const [driverId, setDriverId] = useState('')
  const [supervisorId, setSupervisorId] = useState('')
  const [tripKind, setTripKind] = useState('REGULAR')
  const [bayNo, setBayNo] = useState('Bay-1')

  // Edit Trip Modal state
  const [editingTrip, setEditingTrip] = useState<TripItem | null>(null)
  const [editDate, setEditDate] = useState('')
  const [editTime, setEditTime] = useState('')
  const [editBay, setEditBay] = useState('')
  const [editKind, setEditKind] = useState('REGULAR')
  const [editStatus, setEditStatus] = useState('SCHEDULED')

  const { data = [], isLoading, error } = useQuery({
    queryKey: ['trips', serviceDate],
    queryFn: () => apiFetch<TripItem[]>(`/schedules/trips?service_date=${serviceDate}`),
  })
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
          service_date: tripDate,
          departure_utc: new Date(`${tripDate}T${depTime}:00+06:00`).toISOString(),
          trip_kind: tripKind,
          bay_no: bayNo || null,
          origin_terminal_id: originTerminalId || null,
          bus_id: busId || null,
          driver_id: driverId || null,
          supervisor_id: supervisorId || null,
        }),
      }),
    onSuccess: () => {
      notify(`Trip added for ${tripDate} at ${depTime}`)
      setServiceDate(tripDate)
      setBusId('')
      setDriverId('')
      setSupervisorId('')
      void qc.invalidateQueries({ queryKey: ['trips'] })
    },
    onError: (e: Error) => notify(e.message, 'error'),
  })

  const updateTripMut = useMutation({
    mutationFn: () => {
      if (!editingTrip) throw new Error('No trip selected')
      return apiFetch(`/schedules/trips/${editingTrip.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          service_date: editDate,
          departure_utc: new Date(`${editDate}T${editTime}:00+06:00`).toISOString(),
          bay_no: editBay || null,
          trip_kind: editKind,
          status: editStatus,
        }),
      })
    },
    onSuccess: () => {
      notify(`Trip updated (${editDate} ${editTime})`)
      setEditingTrip(null)
      setServiceDate(editDate)
      void qc.invalidateQueries({ queryKey: ['trips'] })
    },
    onError: (e: Error) => notify(e.message, 'error'),
  })

  const deleteMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/schedules/trips/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      notify('Trip removed')
      void qc.invalidateQueries({ queryKey: ['trips'] })
    },
    onError: (e: Error) => notify(e.message, 'error'),
  })

  const moveNextDayMut = useMutation({
    mutationFn: (t: TripItem) => {
      const dt = getDhakaDateAndTime(t.departure_utc)
      const cur = new Date(`${t.service_date}T00:00:00Z`)
      cur.setUTCDate(cur.getUTCDate() + 1)
      const nextDate = cur.toISOString().slice(0, 10)
      return apiFetch(`/schedules/trips/${t.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          service_date: nextDate,
          departure_utc: new Date(`${nextDate}T${dt.time}:00+06:00`).toISOString(),
        }),
      })
    },
    onSuccess: () => {
      notify('Trip moved to next day (+1 day)')
      void qc.invalidateQueries({ queryKey: ['trips'] })
    },
    onError: (e: Error) => notify(e.message, 'error'),
  })

  const deleteTplMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/schedules/templates/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      notify('Fixed route schedule removed')
      void qc.invalidateQueries({ queryKey: ['schedule-templates'] })
    },
    onError: (e: Error) => notify(e.message, 'error'),
  })

  const handleRouteChange = (id: string) => {
    setRouteId(id)
    const r = routes.find((x) => x.id === id)
    if (r?.origin_terminal_id) setOriginTerminalId(r.origin_terminal_id)
  }

  const openEditModal = (t: TripItem) => {
    const dt = getDhakaDateAndTime(t.departure_utc)
    setEditingTrip(t)
    setEditDate(t.service_date || dt.date)
    setEditTime(dt.time)
    setEditBay(t.bay_no || '')
    setEditKind(t.trip_kind || 'REGULAR')
    setEditStatus(t.status || 'SCHEDULED')
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Date-Wise Trips & Fixed Route Schedules"
        subtitle="Pick a date, load your fixed daily route trips in 1 click, move trips between dates, or add/remove extra trips."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {[
              { label: 'Today', offset: 0 },
              { label: 'Tomorrow', offset: 1 },
              { label: '+2 Days', offset: 2 },
            ].map((d) => {
              const target = getDhakaDateOffset(d.offset)
              return (
                <button
                  key={d.label}
                  type="button"
                  onClick={() => {
                    setServiceDate(target)
                    setTripDate(target)
                  }}
                  className={`min-h-[40px] px-3 rounded-lg border text-xs font-bold transition-colors ${
                    serviceDate === target
                      ? 'bg-teal-700 text-white border-teal-700'
                      : 'bg-white text-slate-700 border-stone-300 hover:bg-stone-50'
                  }`}
                >
                  {d.label}
                </button>
              )
            })}
            <div className="w-48">
              <DatePicker3D
                value={serviceDate}
                compact
                onChange={(d) => {
                  if (d) {
                    setServiceDate(d)
                    setTripDate(d)
                  }
                }}
              />
            </div>
            <button
              type="button"
              onClick={() => genMut.mutate()}
              disabled={genMut.isPending}
              className="min-h-[40px] px-3.5 rounded-lg bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 inline-flex items-center gap-1.5"
            >
              <CalendarDays size={14} /> Load Fixed Trips ({templates.length})
            </button>
          </div>
        }
      />

      {/* TOP: Quick Add Trip with Date, Time Presets, Terminal, Bus, Driver & Supervisor */}
      <Panel className="p-5 space-y-4 border-teal-200 bg-gradient-to-br from-white to-stone-50">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-teal-700 text-white flex items-center justify-center">
              <CalendarPlus size={18} />
            </div>
            <div>
              <h2 className="font-bold text-sm text-slate-900">Quick Add Trip (Date, Time, Terminal + Optional Bus &amp; Crew)</h2>
              <p className="text-xs text-slate-500">Pick exact Dhaka departure date &amp; time, or use a quick preset.</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1"><Clock size={12} /> Quick time:</span>
            {[
              { label: '+45m (Live)', mins: 45 },
              { label: '+1.5h (Live)', mins: 90 },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  const res = addMinutesDhaka(p.mins)
                  setTripDate(res.date)
                  setDepTime(res.time)
                }}
                className="px-2.5 py-1 rounded-lg bg-teal-50 border border-teal-200 text-teal-800 text-[11px] font-bold hover:bg-teal-100"
              >
                {p.label}
              </button>
            ))}
            {['20:00', '22:00', '23:30'].map((tm) => (
              <button
                key={tm}
                type="button"
                onClick={() => setDepTime(tm)}
                className="px-2.5 py-1 rounded-lg bg-white border border-stone-200 text-slate-700 text-[11px] font-mono font-semibold hover:bg-stone-100"
              >
                {tm}
              </button>
            ))}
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
            <label className="block text-xs font-semibold text-slate-600 mb-1">Departure Date (3D) &amp; Time</label>
            <div className="flex gap-1.5">
              <div className="flex-1 min-w-[140px]">
                <DatePicker3D value={tripDate} onChange={(d) => d && setTripDate(d)} />
              </div>
              <input type="time" value={depTime} onChange={(e) => setDepTime(e.target.value)} className="w-28 min-h-[42px] px-2 rounded-xl border border-stone-300 bg-white text-xs tabular-nums" />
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
            <label className="block text-xs font-semibold text-slate-600 mb-1">Bay, Kind &amp; Save</label>
            <div className="flex gap-1.5">
              <input placeholder="Bay" value={bayNo} onChange={(e) => setBayNo(e.target.value)} className="w-16 min-h-[44px] px-2 rounded-lg border border-stone-300 bg-white text-xs" />
              <select value={tripKind} onChange={(e) => setTripKind(e.target.value)} className="w-24 min-h-[44px] px-1.5 rounded-lg border border-stone-300 bg-white text-xs">
                <option value="REGULAR">Regular</option>
                <option value="SPECIAL">Special</option>
                <option value="STANDBY">Standby</option>
              </select>
              <button
                type="button"
                disabled={!routeId || !busTypeId || createTripMut.isPending}
                onClick={() => createTripMut.mutate()}
                className="flex-1 min-h-[44px] px-2.5 rounded-lg bg-teal-700 text-white text-xs font-bold hover:bg-teal-800 disabled:opacity-50"
              >
                {createTripMut.isPending ? 'Adding...' : '+ Add Trip'}
              </button>
              <button
                type="button"
                disabled={!routeId || !busTypeId || tplMut.isPending}
                onClick={() => tplMut.mutate()}
                title="Save as daily recurring template"
                className="min-h-[44px] px-2 rounded-lg border border-stone-300 bg-white text-slate-700 text-xs font-semibold hover:bg-stone-50 disabled:opacity-50"
              >
                Tpl
              </button>
            </div>
          </div>
        </div>
      </Panel>

      {/* Fixed / Regular Trips for Selected Date */}
      {(() => {
        const fixedTrips = data.filter((t) => t.trip_kind === 'REGULAR')
        const extraTrips = data.filter((t) => t.trip_kind !== 'REGULAR')
        const tripColumns = [
          { key: 'route', header: 'Route', render: (r: TripItem) => <span className="font-semibold text-slate-900">{r.route_name}</span> },
          {
            key: 'orig',
            header: 'Departs From',
            render: (r: TripItem) => (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-700">
                <MapPin size={13} className="text-teal-700" />
                {r.origin_terminal_name || 'Origin'} {r.bay_no ? `(${r.bay_no})` : ''}
              </span>
            ),
          },
          { key: 'bt', header: 'Bus Type', render: (r: TripItem) => r.bus_type_name },
          { key: 'dep', header: 'Departure (Dhaka)', render: (r: TripItem) => <span className="font-mono tabular-nums">{formatDhakaTime(r.departure_utc)}</span> },
          { key: 'kind', header: 'Status', render: (r: TripItem) => <StatusBadge label={`${r.trip_kind} · ${r.status}`} tone={r.status === 'CANCELLED' ? 'danger' : r.trip_kind !== 'REGULAR' ? 'warning' : 'neutral'} /> },
          { key: 'bus', header: 'Assigned Bus', render: (r: TripItem) => r.bus_registration_no ?? <span className="text-amber-700 text-xs">Unassigned</span> },
          {
            key: 'actions',
            header: 'Edit / Move / Remove',
            render: (r: TripItem) => (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openEditModal(r)}
                  className="min-h-[36px] px-2.5 rounded-lg border border-stone-300 text-slate-700 text-xs font-semibold hover:bg-stone-100 inline-flex items-center gap-1"
                >
                  <Pencil size={12} />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => moveNextDayMut.mutate(r)}
                  disabled={moveNextDayMut.isPending}
                  title="Move this trip to the next date (+1 day)"
                  className="min-h-[36px] px-2.5 rounded-lg border border-teal-200 text-teal-800 text-xs font-semibold hover:bg-teal-50 inline-flex items-center gap-1"
                >
                  <ArrowRight size={12} />
                  +1 Day
                </button>
                <button
                  type="button"
                  onClick={() => deleteMut.mutate(r.id)}
                  className="min-h-[36px] px-2.5 rounded-lg border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50 inline-flex items-center gap-1"
                >
                  <Trash2 size={12} />
                  Remove
                </button>
              </div>
            ),
          },
        ]

        return (
          <div className="space-y-5">
            <div className="space-y-2">
              <h2 className="text-sm font-bold text-slate-800">
                Fixed / Regular Trips on {serviceDate} ({fixedTrips.length})
              </h2>
              <ResponsiveList
                data={fixedTrips}
                rowKey={(r) => r.id}
                loading={isLoading}
                error={error instanceof Error ? error.message : null}
                columns={tripColumns}
              />
            </div>

            {extraTrips.length > 0 && (
              <Panel className="p-4 border-amber-200 bg-amber-50/30 space-y-2.5">
                <h2 className="text-sm font-bold text-amber-900 flex items-center gap-1.5">
                  <Sparkles size={15} className="text-amber-600" />
                  Extra Trips (Special &amp; Standby) on {serviceDate} ({extraTrips.length})
                </h2>
                <ResponsiveList
                  data={extraTrips}
                  rowKey={(r) => r.id}
                  columns={tripColumns}
                />
              </Panel>
            )}
          </div>
        )
      })()}

      {/* Edit Trip Modal */}
      {editingTrip && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50">
          <Panel className="w-full max-w-md p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <div>
                <h3 className="font-bold text-sm text-slate-900">Edit Trip Date &amp; Time</h3>
                <p className="text-xs text-slate-500">{editingTrip.route_name}</p>
              </div>
              <button type="button" onClick={() => setEditingTrip(null)} className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-500 hover:bg-stone-100">
                <X size={18} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Service Date</label>
                <input type="date" value={editDate} onChange={(e) => setEditDate(e.target.value)} className="w-full min-h-[42px] px-2.5 rounded-lg border border-stone-300 text-xs" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Time (Dhaka)</label>
                <input type="time" value={editTime} onChange={(e) => setEditTime(e.target.value)} className="w-full min-h-[42px] px-2.5 rounded-lg border border-stone-300 text-xs" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Bay No</label>
                <input value={editBay} onChange={(e) => setEditBay(e.target.value)} className="w-full min-h-[42px] px-2.5 rounded-lg border border-stone-300 text-xs" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Kind</label>
                <select value={editKind} onChange={(e) => setEditKind(e.target.value)} className="w-full min-h-[42px] px-2.5 rounded-lg border border-stone-300 bg-white text-xs">
                  <option value="REGULAR">Regular</option>
                  <option value="SPECIAL">Special</option>
                  <option value="STANDBY">Standby</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Status</label>
                <select value={editStatus} onChange={(e) => setEditStatus(e.target.value)} className="w-full min-h-[42px] px-2.5 rounded-lg border border-stone-300 bg-white text-xs">
                  <option value="SCHEDULED">SCHEDULED</option>
                  <option value="DEPARTED">DEPARTED</option>
                  <option value="CANCELLED">CANCELLED</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingTrip(null)} className="min-h-[40px] px-4 rounded-lg border border-stone-300 text-xs font-semibold text-slate-700">
                Cancel
              </button>
              <button
                type="button"
                disabled={updateTripMut.isPending}
                onClick={() => updateTripMut.mutate()}
                className="min-h-[40px] px-4 rounded-lg bg-teal-700 text-white text-xs font-bold hover:bg-teal-800 disabled:opacity-50"
              >
                {updateTripMut.isPending ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </Panel>
        </div>
      )}

      {/* Fixed Daily Route Trips (Templates) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="text-sm font-bold text-slate-700 uppercase tracking-wide">
            Fixed Daily Route Trips ({templates.length}) — Click “Load Fixed Trips” above to add to any date
          </h2>
        </div>
        <ResponsiveList
          data={templates}
          rowKey={(r) => r.id}
          columns={[
            { key: 'rt', header: 'Route', render: (r) => routes.find((x) => x.id === r.route_id)?.name ?? 'Route' },
            { key: 'bt', header: 'Bus Type', render: (r) => busTypes.find((x) => x.id === r.bus_type_id)?.name ?? 'Bus Type' },
            { key: 'tm', header: 'Fixed Time (Dhaka)', render: (r) => <span className="font-mono font-bold">{r.departure_time_local}</span> },
            { key: 'st', header: 'Status', render: (r) => <StatusBadge label={r.is_active ? 'Fixed Daily' : 'Paused'} tone="success" /> },
            {
              key: 'del',
              header: 'Remove',
              render: (r) => (
                <button
                  type="button"
                  onClick={() => deleteTplMut.mutate(r.id)}
                  className="min-h-[34px] px-2.5 rounded-lg border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50 inline-flex items-center gap-1"
                >
                  <Trash2 size={12} /> Remove
                </button>
              ),
            },
          ]}
        />
      </div>
    </div>
  )
}
