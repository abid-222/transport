import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ResponsiveList } from '../components/ResponsiveList'
import { apiFetch, formatDhakaTime } from '../lib/api'

interface TripItem {
  id: string
  route_id: string
  bus_id: string | null
  service_date: string
  departure_utc: string
  trip_kind: string
  status: string
}

export function SchedulesPage() {
  const qc = useQueryClient()
  const [serviceDate, setServiceDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [msg, setMsg] = useState<string | null>(null)

  const { data = [], isLoading, error } = useQuery({
    queryKey: ['trips', serviceDate],
    queryFn: () => apiFetch<TripItem[]>(`/schedules/trips?service_date=${serviceDate}`),
  })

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

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Schedules & Daily Trips</h1>
          <p className="text-sm text-slate-600">Generate daily trips from active timetable templates.</p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={serviceDate}
            onChange={(e) => setServiceDate(e.target.value)}
            className="min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white text-sm tabular-nums"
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
      </div>

      {msg && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">
          {msg}
        </div>
      )}

      <ResponsiveList
        data={data}
        rowKey={(r) => r.id}
        loading={isLoading}
        error={error instanceof Error ? error.message : null}
        columns={[
          { key: 'dep', header: 'Departure (Dhaka)', render: (r) => <span className="tabular-nums">{formatDhakaTime(r.departure_utc)}</span> },
          { key: 'kind', header: 'Kind', render: (r) => r.trip_kind },
          { key: 'bus', header: 'Bus Assigned', render: (r) => (r.bus_id ? 'Assigned' : 'Unassigned') },
          { key: 'status', header: 'Status', render: (r) => r.status },
        ]}
      />
    </div>
  )
}
