import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, formatDhakaTime } from '../lib/api'

interface TripItem {
  id: string
  departure_utc: string
  service_date: string
  bus_id: string | null
  status: string
}
interface BusItem {
  id: string
  registration_no: string
  status: string
}
interface CrewItem {
  id: string
  full_name: string
  crew_role: string
}

export function DispatchPage() {
  const qc = useQueryClient()
  const [selectedTrip, setSelectedTrip] = useState('')
  const [selectedBus, setSelectedBus] = useState('')
  const [selectedCrew, setSelectedCrew] = useState('')
  const [crewRole, setCrewRole] = useState('DRIVER_1')
  const [overrideRest, setOverrideRest] = useState(false)
  const [overrideReason, setOverrideReason] = useState('')
  const [feedback, setFeedback] = useState<string | null>(null)

  const { data: trips = [] } = useQuery({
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

  const assignBusMut = useMutation({
    mutationFn: () =>
      apiFetch(`/schedules/trips/${selectedTrip}/assign-bus`, {
        method: 'POST',
        body: JSON.stringify({ bus_id: selectedBus }),
      }),
    onSuccess: () => {
      setFeedback('Bus assigned cleanly.')
      void qc.invalidateQueries({ queryKey: ['trips'] })
    },
    onError: (e: Error) => setFeedback(`Blocked: ${e.message}`),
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
    onSuccess: (res: { needs_second_driver?: boolean }) => {
      setFeedback(
        res.needs_second_driver
          ? 'Crew assigned. Notice: Long trip requires a second driver (DRIVER_2).'
          : 'Crew assigned cleanly.',
      )
    },
    onError: (e: Error) => setFeedback(`Blocked: ${e.message}`),
  })

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Dispatch & Compliance Assignment</h1>
        <p className="text-sm text-slate-600">Assign FIT buses and compliant crew; Ops Manager may override rest rules with an audit reason.</p>
      </div>

      {feedback && (
        <div className="p-3 rounded-lg bg-slate-100 border border-slate-200 text-sm text-slate-800">
          {feedback}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Trip</label>
          <select
            value={selectedTrip}
            onChange={(e) => setSelectedTrip(e.target.value)}
            className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white text-sm"
          >
            <option value="">Select trip...</option>
            {trips.map((t) => (
              <option key={t.id} value={t.id}>
                {t.service_date} · {formatDhakaTime(t.departure_utc)} ({t.status})
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="border border-slate-200 rounded-lg p-3 space-y-3">
            <h2 className="font-semibold text-sm">Assign Bus</h2>
            <select
              value={selectedBus}
              onChange={(e) => setSelectedBus(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white text-sm"
            >
              <option value="">Select bus...</option>
              {buses.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.registration_no} ({b.status})
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!selectedTrip || !selectedBus || assignBusMut.isPending}
              onClick={() => assignBusMut.mutate()}
              className="w-full min-h-[44px] rounded-lg bg-teal-700 text-white text-sm font-semibold disabled:opacity-50"
            >
              Assign Bus
            </button>
          </div>

          <div className="border border-slate-200 rounded-lg p-3 space-y-3">
            <h2 className="font-semibold text-sm">Assign Crew</h2>
            <select
              value={selectedCrew}
              onChange={(e) => setSelectedCrew(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white text-sm"
            >
              <option value="">Select crew member...</option>
              {crew.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.full_name} ({c.crew_role})
                </option>
              ))}
            </select>
            <select
              value={crewRole}
              onChange={(e) => setCrewRole(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white text-sm"
            >
              <option value="DRIVER_1">Driver 1</option>
              <option value="DRIVER_2">Driver 2</option>
              <option value="SUPERVISOR">Supervisor</option>
              <option value="HELPER">Helper</option>
            </select>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input type="checkbox" checked={overrideRest} onChange={(e) => setOverrideRest(e.target.checked)} />
              Override rest rule (Ops Manager only)
            </label>
            {overrideRest && (
              <input
                type="text"
                placeholder="Mandatory override reason"
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm"
              />
            )}
            <button
              type="button"
              disabled={!selectedTrip || !selectedCrew || assignCrewMut.isPending}
              onClick={() => assignCrewMut.mutate()}
              className="w-full min-h-[44px] rounded-lg bg-slate-900 text-white text-sm font-semibold disabled:opacity-50"
            >
              Assign Crew
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
