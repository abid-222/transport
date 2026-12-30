import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bus, CheckCircle2, Clock, MapPin, Navigation, ShieldAlert, ShieldCheck, Users } from 'lucide-react'
import { MapStopPoint, RouteMap } from '../components/RouteMap'
import { useToast } from '../components/Toast'
import { StatusBadge } from '../components/ui'
import { apiFetch, formatDhakaTime } from '../lib/api'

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
  stops: MapStopPoint[]
  status: string
}
interface BusItem { id: string; registration_no: string; odometer_km: number; next_service_km: number; status: string }
interface CrewItem { id: string; full_name: string; crew_role: string; licence_valid_to: string | null }
interface AssignedCrew { id: string; crew_id: string; full_name: string; phone: string; role_on_trip: string }

export function DispatchPage() {
  const qc = useQueryClient()
  const { notify } = useToast()
  const [selectedTrip, setSelectedTrip] = useState('')
  const [selectedBus, setSelectedBus] = useState('')
  const [selectedCrew, setSelectedCrew] = useState('')
  const [crewRole, setCrewRole] = useState('DRIVER_1')
  const [overrideRest, setOverrideRest] = useState(false)
  const [overrideReason, setOverrideReason] = useState('')

  const { data: trips = [] } = useQuery({ queryKey: ['trips', 'all'], queryFn: () => apiFetch<TripItem[]>('/schedules/trips') })
  const { data: buses = [] } = useQuery({ queryKey: ['buses'], queryFn: () => apiFetch<BusItem[]>('/fleet/buses') })
  const { data: crew = [] } = useQuery({ queryKey: ['crew'], queryFn: () => apiFetch<CrewItem[]>('/fleet/crew') })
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

  const activeTrip = trips.find((t) => t.id === selectedTrip) ?? null
  const activeBus = buses.find((b) => b.id === (activeTrip?.bus_id || selectedBus)) ?? null
  const driver = assignedCrew.find((c) => c.role_on_trip === 'DRIVER_1')

  const assignBusMut = useMutation({
    mutationFn: () =>
      apiFetch(`/schedules/trips/${selectedTrip}/assign-bus`, {
        method: 'POST',
        body: JSON.stringify({ bus_id: selectedBus }),
      }),
    onSuccess: () => {
      notify('Bus assigned & compliance verified!')
      void qc.invalidateQueries({ queryKey: ['trips'] })
    },
    onError: (e: Error) => notify(`Blocked: ${e.message}`, 'error'),
  })

  const assignCrewMut = useMutation({
    mutationFn: () =>
      apiFetch<{ needs_second_driver?: boolean }>(`/schedules/trips/${selectedTrip}/assign-crew`, {
        method: 'POST',
        body: JSON.stringify({
          crew_id: selectedCrew,
          role_on_trip: crewRole,
          override_rest: overrideRest,
          override_reason: overrideRest ? overrideReason : null,
        }),
      }),
    onSuccess: (res) => {
      notify(res.needs_second_driver ? 'Crew assigned (Long trip requires 2nd driver)' : 'Crew assigned cleanly!')
      void qc.invalidateQueries({ queryKey: ['trip-crew', selectedTrip] })
    },
    onError: (e: Error) => notify(`Blocked: ${e.message}`, 'error'),
  })

  const readinessSteps = [
    activeTrip?.bus_id ? 1 : 0,
    assignedCrew.some((c) => c.role_on_trip === 'DRIVER_1') ? 1 : 0,
    activeBus?.status === 'FIT' ? 1 : 0,
  ].reduce((a, b) => a + b, 0)

  return (
    <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-white shadow-sm">
      {/* Real Interactive Bangladesh Map */}
      <RouteMap stops={activeTrip?.stops ?? []} heightClass="h-[520px] lg:h-[680px]" />

      {/* Floating Left Dispatch & Route Timeline Panel (Prato TMS style) */}
      <div className="lg:absolute lg:top-4 lg:left-4 lg:bottom-4 lg:w-[370px] z-10 bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl shadow-lg flex flex-col overflow-hidden m-3 lg:m-0">
        {/* Driver / Trip Header */}
        <div className="p-4 border-b border-slate-100 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-full bg-teal-700 text-white font-bold text-xs flex items-center justify-center shrink-0">
                {driver ? driver.full_name.slice(0, 2).toUpperCase() : 'DR'}
              </div>
              <div className="min-w-0">
                <div className="font-bold text-sm text-slate-900 truncate flex items-center gap-1.5">
                  {driver ? driver.full_name : 'Unassigned Driver'}
                  <StatusBadge label={driver ? 'Assigned' : 'Pending'} tone={driver ? 'info' : 'warning'} />
                </div>
                <div className="text-xs text-slate-500 truncate">{activeTrip?.route_name || 'Select a trip'}</div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1 text-[11px] bg-slate-50 p-2.5 rounded-xl border border-slate-100">
            <div>
              <div className="text-slate-400">Coach</div>
              <div className="font-mono font-bold text-slate-800 truncate">{activeTrip?.bus_class || '—'}</div>
            </div>
            <div>
              <div className="text-slate-400">Bus Reg</div>
              <div className="font-mono font-bold text-slate-800 truncate">{activeTrip?.bus_registration_no || 'None'}</div>
            </div>
            <div>
              <div className="text-slate-400">Bay</div>
              <div className="font-mono font-bold text-slate-800">{activeTrip?.bay_no || 'TBD'}</div>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">Select Trip</label>
            <select
              value={selectedTrip}
              onChange={(e) => {
                const tid = e.target.value
                setSelectedTrip(tid)
                const found = trips.find((x) => x.id === tid)
                setSelectedBus(found?.bus_id ?? '')
              }}
              className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-800"
            >
              {trips.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.route_name} · {formatDhakaTime(t.departure_utc)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Scrollable Route Timeline & Assignments */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Route Stop Timeline */}
          {activeTrip && activeTrip.stops.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                <span className="flex items-center gap-1.5"><Navigation size={13} className="text-teal-700" /> Route Stops</span>
                <span className="text-[11px] font-mono text-slate-500">{activeTrip.stops.length} stops</span>
              </div>
              <div className="space-y-2">
                {activeTrip.stops.map((st, idx) => (
                  <div key={st.sequence_no} className="p-2.5 rounded-xl border border-stone-200 bg-white flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2">
                      <span className={`w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5 ${idx === 0 ? 'bg-teal-700 text-white' : 'bg-stone-200 text-slate-700'}`}>
                        {st.sequence_no}
                      </span>
                      <div>
                        <div className="text-xs font-bold text-slate-900">{st.city}</div>
                        <div className="text-[11px] text-slate-500">{st.terminal_name}</div>
                      </div>
                    </div>
                    <span className="text-[10px] font-semibold text-slate-500">{idx === 0 ? 'Start' : idx === activeTrip.stops.length - 1 ? 'Dest' : 'Stop'}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Bus Assign */}
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5"><Bus size={14} className="text-teal-700" /> Assign FIT Bus</label>
            <div className="flex gap-2">
              <select value={selectedBus} onChange={(e) => setSelectedBus(e.target.value)} className="flex-1 min-h-[40px] px-2.5 rounded-xl border border-stone-200 bg-white text-xs">
                <option value="">Select bus...</option>
                {buses.map((b) => <option key={b.id} value={b.id}>{b.registration_no} ({b.status})</option>)}
              </select>
              <button type="button" disabled={!selectedTrip || !selectedBus || assignBusMut.isPending} onClick={() => assignBusMut.mutate()} className="min-h-[40px] px-3.5 rounded-xl bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 disabled:opacity-50">
                Assign
              </button>
            </div>
          </div>

          {/* Crew Assign */}
          <div className="space-y-2 pt-2 border-t border-stone-100">
            <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5"><Users size={14} className="text-teal-700" /> Assign Crew</label>
            {assignedCrew.length > 0 && (
              <div className="space-y-1">
                {assignedCrew.map((ac) => (
                  <div key={ac.id} className="flex items-center justify-between text-xs bg-teal-50/70 px-2.5 py-1.5 rounded-lg">
                    <span className="font-semibold text-slate-800 flex items-center gap-1"><CheckCircle2 size={12} className="text-teal-700" /> {ac.full_name}</span>
                    <span className="font-mono text-[10px] text-teal-700 font-bold">{ac.role_on_trip}</span>
                  </div>
                ))}
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <select value={selectedCrew} onChange={(e) => setSelectedCrew(e.target.value)} className="min-h-[40px] px-2.5 rounded-xl border border-slate-200 bg-white text-xs">
                <option value="">Select crew...</option>
                {crew.map((c) => <option key={c.id} value={c.id}>{c.full_name} ({c.crew_role})</option>)}
              </select>
              <select value={crewRole} onChange={(e) => setCrewRole(e.target.value)} className="min-h-[40px] px-2.5 rounded-xl border border-slate-200 bg-white text-xs">
                <option value="DRIVER_1">Driver 1</option>
                <option value="DRIVER_2">Driver 2</option>
                <option value="SUPERVISOR">Supervisor</option>
                <option value="HELPER">Helper</option>
              </select>
            </div>
            <label className="flex items-center gap-1.5 text-[11px] text-slate-600">
              <input type="checkbox" checked={overrideRest} onChange={(e) => setOverrideRest(e.target.checked)} />
              <ShieldAlert size={12} className="text-amber-600" /> Override rest rule (Ops Mgr)
            </label>
            {overrideRest && (
              <input placeholder="Override reason" value={overrideReason} onChange={(e) => setOverrideReason(e.target.value)} className="w-full min-h-[38px] px-2.5 rounded-xl border border-slate-200 text-xs" />
            )}
            <button type="button" disabled={!selectedTrip || !selectedCrew || assignCrewMut.isPending} onClick={() => assignCrewMut.mutate()} className="w-full min-h-[40px] rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50">
              Assign Crew Member
            </button>
          </div>
        </div>
      </div>

      {/* Floating Top-Right Coach & Load Info Card */}
      {activeTrip && (
        <div className="hidden lg:block absolute top-4 right-4 z-10 w-72 bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl shadow-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center"><Bus size={18} /></div>
              <div>
                <div className="text-xs font-bold text-slate-900 truncate max-w-[140px]">{activeTrip.bus_type_name}</div>
                <div className="text-[11px] text-slate-500">{activeBus?.status || 'Unassigned'}</div>
              </div>
            </div>
            <StatusBadge label={activeBus?.status === 'FIT' ? 'FIT' : 'PENDING'} tone={activeBus?.status === 'FIT' ? 'success' : 'warning'} />
          </div>
          <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-100 space-y-1.5 text-xs">
            <div className="flex items-center justify-between text-slate-600">
              <span className="flex items-center gap-1"><Clock size={12} /> Departure</span>
              <span className="font-mono font-semibold text-slate-900">{formatDhakaTime(activeTrip.departure_utc)}</span>
            </div>
            <div className="flex items-center justify-between text-slate-600">
              <span className="flex items-center gap-1"><MapPin size={12} /> Origin</span>
              <span className="font-semibold text-slate-900">{activeTrip.origin_terminal_name || 'Terminal'}</span>
            </div>
          </div>
        </div>
      )}

      {/* Floating Bottom-Right Dark Filing / Compliance Approval Card */}
      <div className="hidden lg:block absolute bottom-14 right-4 z-10 w-72 bg-[#0c1219] text-white rounded-2xl shadow-xl p-4 space-y-2.5 border border-slate-800">
        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-teal-500/20 text-teal-300 text-[10px] font-bold">
          <ShieldCheck size={12} /> Compliance & Dispatch
        </div>
        <div className="text-sm font-bold">Departure Approval</div>
        <div className="text-xs text-slate-400">Check bus FIT papers, driver licence & rest ({readinessSteps}/3 ready)</div>
        <div className="grid grid-cols-3 gap-1.5 pt-1">
          {[0, 1, 2].map((step) => (
            <div key={step} className={`h-1.5 rounded-full ${step < readinessSteps ? 'bg-teal-500' : 'bg-slate-700'}`} />
          ))}
        </div>
      </div>
    </div>
  )
}
