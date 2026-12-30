import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bus, CheckCircle2, ShieldAlert, Users } from 'lucide-react'
import { useToast } from '../components/Toast'
import { PageHeader, Panel, StatusBadge } from '../components/ui'
import { apiFetch, formatDhakaTime } from '../lib/api'

interface TripItem {
  id: string
  route_name: string
  bus_type_name: string
  departure_utc: string
  service_date: string
  bus_id: string | null
  bus_registration_no: string | null
  status: string
}
interface BusItem { id: string; registration_no: string; status: string }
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
  const [feedback, setFeedback] = useState<string | null>(null)

  const { data: trips = [] } = useQuery({ queryKey: ['trips', 'all'], queryFn: () => apiFetch<TripItem[]>('/schedules/trips') })
  const { data: buses = [] } = useQuery({ queryKey: ['buses'], queryFn: () => apiFetch<BusItem[]>('/fleet/buses') })
  const { data: crew = [] } = useQuery({ queryKey: ['crew'], queryFn: () => apiFetch<CrewItem[]>('/fleet/crew') })
  const { data: assignedCrew = [] } = useQuery({
    queryKey: ['trip-crew', selectedTrip],
    enabled: !!selectedTrip,
    queryFn: () => apiFetch<AssignedCrew[]>(`/schedules/trips/${selectedTrip}/crew`),
  })

  const activeTrip = trips.find((t) => t.id === selectedTrip)

  const assignBusMut = useMutation({
    mutationFn: () =>
      apiFetch(`/schedules/trips/${selectedTrip}/assign-bus`, {
        method: 'POST',
        body: JSON.stringify({ bus_id: selectedBus }),
      }),
    onSuccess: () => {
      setFeedback('Bus assigned cleanly.')
      notify('Bus assigned to trip')
      void qc.invalidateQueries({ queryKey: ['trips'] })
    },
    onError: (e: Error) => {
      setFeedback(`Blocked: ${e.message}`)
      notify(e.message, 'error')
    },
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
      const msg = res.needs_second_driver
        ? 'Crew assigned. Long trip (>250km) requires a second driver (DRIVER_2).'
        : 'Crew assigned cleanly.'
      setFeedback(msg)
      notify(msg)
      void qc.invalidateQueries({ queryKey: ['trip-crew', selectedTrip] })
    },
    onError: (e: Error) => {
      setFeedback(`Blocked: ${e.message}`)
      notify(e.message, 'error')
    },
  })

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dispatch & Compliance Assignment"
        subtitle="Select a trip card to view assigned bus & crew, and enforce FIT/licence/rest rules."
      />

      {feedback && (
        <div className={`p-3.5 rounded-xl border text-sm font-medium ${feedback.startsWith('Blocked') ? 'bg-red-50 border-red-200 text-red-800' : 'bg-emerald-50 border-emerald-200 text-emerald-800'}`}>
          {feedback}
        </div>
      )}

      {/* Visual Trip Selector Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {trips.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setSelectedTrip(t.id)
              setSelectedBus(t.bus_id ?? '')
              setFeedback(null)
            }}
            className={`text-left p-4 rounded-xl border transition-all ${
              selectedTrip === t.id ? 'bg-teal-50/70 border-teal-700 ring-2 ring-teal-600/20' : 'bg-white border-stone-200 hover:border-stone-300'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-sm text-slate-900 truncate">{t.route_name}</span>
              <StatusBadge label={t.bus_registration_no ? 'BUS READY' : 'NEEDS BUS'} tone={t.bus_registration_no ? 'success' : 'warning'} />
            </div>
            <div className="text-xs text-slate-600 mt-1">{t.bus_type_name}</div>
            <div className="flex items-center justify-between mt-2 text-xs font-mono text-slate-500">
              <span>{formatDhakaTime(t.departure_utc)}</span>
              <span>{t.bus_registration_no ?? 'Unassigned'}</span>
            </div>
          </button>
        ))}
      </div>

      {activeTrip && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Panel className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-sm flex items-center gap-2"><Bus size={16} className="text-teal-700" /> Bus Assignment</h2>
              <span className="text-xs font-mono text-slate-500">{activeTrip.bus_registration_no || 'None'}</span>
            </div>
            <select value={selectedBus} onChange={(e) => setSelectedBus(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
              <option value="">Select FIT Bus...</option>
              {buses.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.registration_no} [{b.status}]
                </option>
              ))}
            </select>
            <button type="button" disabled={!selectedBus || assignBusMut.isPending} onClick={() => assignBusMut.mutate()} className="w-full min-h-[44px] rounded-lg bg-teal-700 text-white text-sm font-semibold disabled:opacity-50">
              Assign Bus (Compliance Checked)
            </button>
          </Panel>

          <Panel className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-sm flex items-center gap-2"><Users size={16} className="text-teal-700" /> Crew Assignment</h2>
              <span className="text-xs font-semibold text-slate-500">{assignedCrew.length} assigned</span>
            </div>

            {assignedCrew.length > 0 && (
              <div className="space-y-1.5 bg-stone-50 p-2.5 rounded-lg border border-stone-200">
                {assignedCrew.map((ac) => (
                  <div key={ac.id} className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                      <CheckCircle2 size={13} className="text-emerald-600" />
                      {ac.full_name}
                    </span>
                    <StatusBadge label={ac.role_on_trip} tone="info" />
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <select value={selectedCrew} onChange={(e) => setSelectedCrew(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
                <option value="">Select Crew...</option>
                {crew.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.full_name} ({c.crew_role})
                  </option>
                ))}
              </select>
              <select value={crewRole} onChange={(e) => setCrewRole(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
                <option value="DRIVER_1">Driver 1</option>
                <option value="DRIVER_2">Driver 2</option>
                <option value="SUPERVISOR">Supervisor</option>
                <option value="HELPER">Helper</option>
              </select>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input type="checkbox" checked={overrideRest} onChange={(e) => setOverrideRest(e.target.checked)} />
              <ShieldAlert size={13} className="text-amber-600" />
              Override rest rule (Ops Manager only)
            </label>
            {overrideRest && (
              <input type="text" placeholder="Mandatory override reason (min 5 chars)" value={overrideReason} onChange={(e) => setOverrideReason(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
            )}
            <button type="button" disabled={!selectedCrew || assignCrewMut.isPending} onClick={() => assignCrewMut.mutate()} className="w-full min-h-[44px] rounded-lg bg-slate-900 text-white text-sm font-semibold disabled:opacity-50">
              Assign Crew Member
            </button>
          </Panel>
        </div>
      )}
    </div>
  )
}
