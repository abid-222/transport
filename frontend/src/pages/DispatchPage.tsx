import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Bus,
  CheckCircle2,
  Clock,
  MapPin,
  Navigation,
  Search,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react'
import { useToast } from '../components/Toast'
import { PageHeader, Panel, StatusBadge } from '../components/ui'
import { apiFetch, formatDhakaTime } from '../lib/api'

interface StopPoint {
  sequence_no: number
  terminal_name: string
  city: string
  offset_minutes?: number
}

interface TripItem {
  id: string
  route_name: string
  route_code: string
  origin_terminal_name: string
  bus_type_name: string
  bus_class: string
  departure_utc: string
  arrival_utc_est: string
  service_date: string
  bus_id: string | null
  bus_registration_no: string | null
  bay_no: string | null
  stops: StopPoint[]
  status: string
}

interface BusItem {
  id: string
  registration_no: string
  odometer_km: number
  next_service_km: number
  status: string
}

interface CrewItem {
  id: string
  full_name: string
  crew_role: string
  licence_valid_to: string | null
}

interface AssignedCrew {
  id: string
  crew_id: string
  full_name: string
  phone: string
  role_on_trip: string
}

export function DispatchPage() {
  const qc = useQueryClient()
  const { notify } = useToast()

  const [tripSearch, setTripSearch] = useState('')
  const [tripFilter, setTripFilter] = useState<'ALL' | 'UNASSIGNED_BUS'>('ALL')
  const [selectedTrip, setSelectedTrip] = useState('')

  // Unified assignment fields
  const [selectedBus, setSelectedBus] = useState('')
  const [driver1Id, setDriver1Id] = useState('')
  const [driver2Id, setDriver2Id] = useState('')
  const [supervisorId, setSupervisorId] = useState('')
  const [helperId, setHelperId] = useState('')
  const [overrideRest, setOverrideRest] = useState(false)
  const [overrideReason, setOverrideReason] = useState('')

  const { data: trips = [], isLoading: tripsLoading } = useQuery({
    queryKey: ['trips', 'all'],
    queryFn: () => apiFetch<TripItem[]>('/schedules/trips'),
  })
  const { data: buses = [] } = useQuery({
    queryKey: ['buses'],
    queryFn: () => apiFetch<BusItem[]>('/fleet/buses'),
  })
  const { data: crew = [] } = useQuery({
    queryKey: ['crew'],
    queryFn: () => apiFetch<CrewItem[]>('/fleet/crew'),
  })
  const { data: assignedCrew = [] } = useQuery({
    queryKey: ['trip-crew', selectedTrip],
    enabled: !!selectedTrip,
    queryFn: () => apiFetch<AssignedCrew[]>(`/schedules/trips/${selectedTrip}/crew`),
  })

  useEffect(() => {
    if (!selectedTrip && trips.length > 0) {
      setSelectedTrip(trips[0].id)
      setSelectedBus(trips[0].bus_id ?? '')
    }
  }, [trips, selectedTrip])

  // Sync dropdowns when switching trips
  const handleSelectTrip = (t: TripItem) => {
    setSelectedTrip(t.id)
    setSelectedBus(t.bus_id ?? '')
    setDriver1Id('')
    setDriver2Id('')
    setSupervisorId('')
    setHelperId('')
  }

  const filteredTrips = useMemo(() => {
    const q = tripSearch.trim().toLowerCase()
    return trips.filter((t) => {
      if (tripFilter === 'UNASSIGNED_BUS' && t.bus_id) return false
      if (q) {
        const hay = `${t.route_name} ${t.route_code} ${t.bus_type_name} ${t.bus_registration_no ?? ''} ${formatDhakaTime(t.departure_utc)}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [trips, tripSearch, tripFilter])

  const activeTrip = trips.find((t) => t.id === selectedTrip) ?? null
  const activeBus = buses.find((b) => b.id === (activeTrip?.bus_id || selectedBus)) ?? null

  const drivers = useMemo(() => crew.filter((c) => c.crew_role === 'DRIVER'), [crew])
  const supervisors = useMemo(() => crew.filter((c) => c.crew_role === 'SUPERVISOR' || c.crew_role === 'DRIVER'), [crew])
  const helpers = useMemo(() => crew.filter((c) => c.crew_role === 'HELPER' || c.crew_role === 'SUPERVISOR'), [crew])

  const assignAllMut = useMutation({
    mutationFn: async () => {
      if (!selectedTrip) throw new Error('Select a trip first')
      const results: string[] = []

      if (selectedBus && selectedBus !== activeTrip?.bus_id) {
        await apiFetch(`/schedules/trips/${selectedTrip}/assign-bus`, {
          method: 'POST',
          body: JSON.stringify({ bus_id: selectedBus }),
        })
        results.push('Bus')
      }

      const crewAssignments: { crew_id: string; role_on_trip: string }[] = []
      if (driver1Id) crewAssignments.push({ crew_id: driver1Id, role_on_trip: 'DRIVER_1' })
      if (driver2Id) crewAssignments.push({ crew_id: driver2Id, role_on_trip: 'DRIVER_2' })
      if (supervisorId) crewAssignments.push({ crew_id: supervisorId, role_on_trip: 'SUPERVISOR' })
      if (helperId) crewAssignments.push({ crew_id: helperId, role_on_trip: 'HELPER' })

      for (const item of crewAssignments) {
        const res = await apiFetch<{ needs_second_driver?: boolean }>(`/schedules/trips/${selectedTrip}/assign-crew`, {
          method: 'POST',
          body: JSON.stringify({
            crew_id: item.crew_id,
            role_on_trip: item.role_on_trip,
            override_rest: overrideRest,
            override_reason: overrideRest ? overrideReason : null,
          }),
        })
        results.push(res.needs_second_driver ? `${item.role_on_trip} (2nd driver needed)` : item.role_on_trip)
      }

      if (results.length === 0) {
        throw new Error('Select a bus or at least one crew member to assign')
      }
      return results
    },
    onSuccess: (results) => {
      notify(`Assigned cleanly: ${results.join(', ')}`)
      setDriver1Id('')
      setDriver2Id('')
      setSupervisorId('')
      setHelperId('')
      void qc.invalidateQueries({ queryKey: ['trips'] })
      void qc.invalidateQueries({ queryKey: ['trip-crew', selectedTrip] })
    },
    onError: (e: Error) => notify(`Compliance Block: ${e.message}`, 'error'),
  })

  const readinessSteps = [
    activeTrip?.bus_id ? 1 : 0,
    assignedCrew.some((c) => c.role_on_trip === 'DRIVER_1') ? 1 : 0,
    activeBus?.status === 'FIT' ? 1 : 0,
  ].reduce((a, b) => a + b, 0)

  const hasPendingSelection = Boolean(
    (selectedBus && selectedBus !== activeTrip?.bus_id) || driver1Id || driver2Id || supervisorId || helperId,
  )

  return (
    <div className="space-y-5">
      <PageHeader
        title="Dispatch & Compliance Assignment"
        subtitle="Instant bus & crew assignment with automated FIT, paper expiry, licence & rest-hour checks."
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Instant Searchable Trip Queue */}
        <Panel className="lg:col-span-5 p-4 flex flex-col gap-3 max-h-[720px]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900">Trips Queue ({filteredTrips.length})</h2>
            <div className="inline-flex rounded-lg border border-stone-200 bg-stone-50 p-0.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setTripFilter('ALL')}
                className={`px-2.5 py-1 rounded-md ${tripFilter === 'ALL' ? 'bg-teal-700 text-white' : 'text-slate-600'}`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setTripFilter('UNASSIGNED_BUS')}
                className={`px-2.5 py-1 rounded-md ${tripFilter === 'UNASSIGNED_BUS' ? 'bg-teal-700 text-white' : 'text-slate-600'}`}
              >
                No Bus
              </button>
            </div>
          </div>

          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={tripSearch}
              onChange={(e) => setTripSearch(e.target.value)}
              placeholder="Search route, coach, time or reg..."
              className="w-full min-h-[40px] pl-8 pr-3 rounded-xl border border-stone-300 bg-white text-xs"
            />
          </div>

          <div className="flex-1 overflow-y-auto space-y-2 pr-1">
            {tripsLoading ? (
              <div className="p-4 text-xs text-slate-500 text-center">Loading trips...</div>
            ) : filteredTrips.length === 0 ? (
              <div className="p-6 text-xs text-slate-500 text-center">No matching trips.</div>
            ) : (
              filteredTrips.map((t) => {
                const active = t.id === selectedTrip
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handleSelectTrip(t)}
                    className={`w-full text-left p-3.5 rounded-xl border transition-all ${
                      active
                        ? 'bg-teal-50/80 border-teal-700 ring-2 ring-teal-600/20'
                        : 'bg-white border-stone-200 hover:border-stone-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 truncate">{t.route_name}</span>
                      <StatusBadge label={t.bus_class} tone="info" />
                    </div>
                    <div className="flex items-center justify-between mt-1.5 text-[11px] text-slate-500 font-mono">
                      <span className="flex items-center gap-1">
                        <Clock size={11} className="text-teal-700" /> {formatDhakaTime(t.departure_utc)}
                      </span>
                      <span className={t.bus_registration_no ? 'text-emerald-700 font-bold' : 'text-amber-700 font-semibold'}>
                        {t.bus_registration_no || 'Bus Unassigned'}
                      </span>
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </Panel>

        {/* Right: Unified Assignment + Route Readiness Panel */}
        <div className="lg:col-span-7 space-y-4">
          {!activeTrip ? (
            <Panel className="p-8 text-center text-sm text-slate-500">Select a trip on the left to assign bus and crew.</Panel>
          ) : (
            <>
              {/* Dark Compliance & Readiness Header Card */}
              <div className="rounded-2xl bg-[#0c1219] text-white p-5 border border-slate-800 shadow-sm space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-teal-500/20 text-teal-300 text-[11px] font-bold">
                      <ShieldCheck size={12} /> Departure Readiness ({readinessSteps}/3)
                    </div>
                    <h2 className="text-lg font-bold mt-2">{activeTrip.route_name}</h2>
                    <p className="text-xs text-slate-400 font-mono mt-0.5">
                      {formatDhakaTime(activeTrip.departure_utc)} · {activeTrip.bus_type_name} · Bay {activeTrip.bay_no || 'TBD'}
                    </p>
                  </div>
                  <StatusBadge
                    label={activeBus ? `${activeBus.registration_no} (${activeBus.status})` : 'No Bus Assigned'}
                    tone={activeBus?.status === 'FIT' ? 'success' : 'warning'}
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: 'Bus Assigned', ok: !!activeTrip.bus_id },
                    { label: 'Bus FIT Status', ok: activeBus?.status === 'FIT' },
                    { label: 'Driver 1 Ready', ok: assignedCrew.some((c) => c.role_on_trip === 'DRIVER_1') },
                  ].map((step) => (
                    <div key={step.label} className="space-y-1.5">
                      <div className={`h-1.5 rounded-full ${step.ok ? 'bg-teal-500' : 'bg-slate-700'}`} />
                      <div className="text-[11px] text-slate-300 flex items-center gap-1">
                        <CheckCircle2 size={11} className={step.ok ? 'text-teal-400' : 'text-slate-600'} />
                        {step.label}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Lightweight Instant Corridor Stop Strip */}
                {activeTrip.stops.length > 0 && (
                  <div className="pt-2 border-t border-slate-800 flex items-center gap-2 overflow-x-auto pb-1">
                    <Navigation size={13} className="text-teal-400 shrink-0" />
                    {activeTrip.stops.map((st, idx) => (
                      <div key={st.sequence_no} className="flex items-center gap-2 shrink-0 text-xs">
                        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/5 border border-white/10 text-slate-200">
                          <MapPin size={11} className="text-teal-400" />
                          {st.sequence_no}. {st.city}
                        </span>
                        {idx < activeTrip.stops.length - 1 && <span className="text-slate-600">→</span>}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Currently Assigned Crew Chips */}
              <Panel className="p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <Users size={14} className="text-teal-700" /> Currently Assigned Crew ({assignedCrew.length})
                  </h3>
                </div>
                {assignedCrew.length === 0 ? (
                  <p className="text-xs text-slate-500">No crew assigned yet. Use the unified form below to assign bus &amp; crew together.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {assignedCrew.map((ac) => (
                      <div
                        key={ac.id}
                        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-teal-50 border border-teal-200 text-xs"
                      >
                        <CheckCircle2 size={13} className="text-teal-700" />
                        <span className="font-bold text-slate-900">{ac.full_name}</span>
                        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-teal-700 text-white font-bold">
                          {ac.role_on_trip}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </Panel>

              {/* Unified One-Click Assign Bus + Full Crew Form */}
              <Panel className="p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Bus size={16} className="text-teal-700" /> Unified Bus &amp; Crew Assignment
                  </h3>
                  <span className="text-[11px] text-slate-500">Assign bus + crew in one step</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Physical Bus (FIT)</label>
                    <select
                      value={selectedBus}
                      onChange={(e) => setSelectedBus(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 bg-white text-sm"
                    >
                      <option value="">Keep current / Select FIT bus...</option>
                      {buses.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.registration_no} ({b.status} · {b.odometer_km.toLocaleString()} km)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Driver 1 (Primary)</label>
                    <select
                      value={driver1Id}
                      onChange={(e) => setDriver1Id(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 bg-white text-xs"
                    >
                      <option value="">Select Driver 1...</option>
                      {drivers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.full_name} {c.licence_valid_to ? `(Lic: ${c.licence_valid_to})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Driver 2 (Long Trip / Optional)</label>
                    <select
                      value={driver2Id}
                      onChange={(e) => setDriver2Id(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 bg-white text-xs"
                    >
                      <option value="">Select Driver 2...</option>
                      {drivers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.full_name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Supervisor</label>
                    <select
                      value={supervisorId}
                      onChange={(e) => setSupervisorId(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 bg-white text-xs"
                    >
                      <option value="">Select Supervisor...</option>
                      {supervisors.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.full_name} ({c.crew_role})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">Helper / Guide</label>
                    <select
                      value={helperId}
                      onChange={(e) => setHelperId(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl border border-stone-300 bg-white text-xs"
                    >
                      <option value="">Select Helper...</option>
                      {helpers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.full_name} ({c.crew_role})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="pt-2 border-t border-stone-100 space-y-2">
                  <label className="flex items-center gap-2 text-xs text-slate-700">
                    <input type="checkbox" checked={overrideRest} onChange={(e) => setOverrideRest(e.target.checked)} />
                    <ShieldAlert size={14} className="text-amber-600" /> Override rest rule (Ops Manager audited)
                  </label>
                  {overrideRest && (
                    <input
                      placeholder="Mandatory override reason (audited)"
                      value={overrideReason}
                      onChange={(e) => setOverrideReason(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl border border-stone-300 text-xs"
                    />
                  )}
                </div>

                <button
                  type="button"
                  disabled={!hasPendingSelection || assignAllMut.isPending}
                  onClick={() => assignAllMut.mutate()}
                  className="w-full min-h-[46px] rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {assignAllMut.isPending ? 'Assigning & Checking Compliance...' : 'Assign Bus & Selected Crew Together'}
                </button>
              </Panel>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
