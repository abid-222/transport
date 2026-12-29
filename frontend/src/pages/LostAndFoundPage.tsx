import { useQuery } from '@tanstack/react-query'
import { ResponsiveList } from '../components/ResponsiveList'
import { apiFetch } from '../lib/api'

interface LnfItem {
  id: string
  item_description: string
  storage_location: string
  seat_label: string | null
  status: string
}

export function LostAndFoundPage() {
  const { data = [], isLoading, error } = useQuery({
    queryKey: ['lost-and-found'],
    queryFn: () => apiFetch<LnfItem[]>('/support/lost-and-found'),
  })

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Lost & Found Registry</h1>
        <p className="text-sm text-slate-600">Track found items, storage locations, claimant verification, and handovers.</p>
      </div>
      <ResponsiveList
        data={data}
        rowKey={(r) => r.id}
        loading={isLoading}
        error={error instanceof Error ? error.message : null}
        columns={[
          { key: 'desc', header: 'Item', render: (r) => r.item_description },
          { key: 'seat', header: 'Seat', render: (r) => r.seat_label ?? '—' },
          { key: 'loc', header: 'Storage', render: (r) => r.storage_location },
          { key: 'st', header: 'Status', render: (r) => r.status },
        ]}
      />
    </div>
  )
}
