import { useQuery } from '@tanstack/react-query'
import { ResponsiveList } from '../components/ResponsiveList'
import { apiFetch } from '../lib/api'

interface BusType {
  id: string
  code: string
  name: string
  bus_class: string
  layout_type: string
  total_seats: number
  has_upper_deck: boolean
}

export function FleetBusTypesPage() {
  const { data = [], isLoading, error } = useQuery({
    queryKey: ['bus-types'],
    queryFn: () => apiFetch<BusType[]>('/fleet/bus-types'),
  })

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Bus Types & Seat Layouts</h1>
        <p className="text-sm text-slate-600">Seat configurations (2x2, 2x1, Sleeper upper/lower decks) decoupled from physical buses.</p>
      </div>

      <ResponsiveList
        data={data}
        rowKey={(r) => r.id}
        loading={isLoading}
        error={error instanceof Error ? error.message : null}
        columns={[
          { key: 'code', header: 'Code', render: (r) => <span className="font-mono">{r.code}</span> },
          { key: 'name', header: 'Name', render: (r) => r.name },
          { key: 'cls', header: 'Class', render: (r) => r.bus_class },
          { key: 'layout', header: 'Layout', render: (r) => r.layout_type },
          { key: 'seats', header: 'Seats', render: (r) => <span className="tabular-nums">{r.total_seats}</span> },
          { key: 'deck', header: 'Decks', render: (r) => (r.has_upper_deck ? 'Lower + Upper' : 'Single') },
        ]}
      />
    </div>
  )
}
