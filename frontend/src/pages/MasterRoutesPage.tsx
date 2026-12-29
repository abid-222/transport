import { useQuery } from '@tanstack/react-query'
import { ResponsiveList } from '../components/ResponsiveList'
import { apiFetch } from '../lib/api'

interface RouteStop {
  id: string
  sequence_no: number
  stop_type: string
  offset_minutes: number
  distance_from_origin_km: number
}

interface RouteItem {
  id: string
  code: string
  name: string
  distance_km: number
  estimated_duration_min: number
  is_long_trip: boolean
  stops: RouteStop[]
}

export function MasterRoutesPage() {
  const { data = [], isLoading, error } = useQuery({
    queryKey: ['routes'],
    queryFn: () => apiFetch<RouteItem[]>('/master/routes'),
  })

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Routes & Ordered Stops</h1>
        <p className="text-sm text-slate-600">Intercity routes, boarding vs intermediate stops, and 2-driver long-trip flags.</p>
      </div>

      <ResponsiveList
        data={data}
        rowKey={(r) => r.id}
        loading={isLoading}
        error={error instanceof Error ? error.message : null}
        columns={[
          { key: 'code', header: 'Code', render: (r) => <span className="font-mono">{r.code}</span> },
          { key: 'name', header: 'Route', render: (r) => r.name },
          { key: 'dist', header: 'Distance', render: (r) => <span className="tabular-nums">{r.distance_km} km</span> },
          { key: 'dur', header: 'Duration', render: (r) => <span className="tabular-nums">{r.estimated_duration_min} min</span> },
          { key: 'stops', header: 'Stops', render: (r) => <span className="tabular-nums">{r.stops.length}</span> },
          {
            key: 'long',
            header: 'Crew Rule',
            render: (r) => (
              <span
                className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                  r.is_long_trip ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-700'
                }`}
              >
                {r.is_long_trip ? '2 Drivers' : '1 Driver'}
              </span>
            ),
          },
        ]}
      />
    </div>
  )
}
