import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ResponsiveList } from '../components/ResponsiveList'
import { apiFetch } from '../lib/api'

interface BusItem {
  id: string
  registration_no: string
  odometer_km: number
  status: 'FIT' | 'HOLD' | 'BREAKDOWN'
  is_attached: boolean
  next_service_km: number
}

const STATUS_STYLE: Record<string, string> = {
  FIT: 'bg-emerald-50 text-emerald-700',
  HOLD: 'bg-amber-100 text-amber-800',
  BREAKDOWN: 'bg-red-100 text-red-700',
}

export function FleetBusesPage() {
  const qc = useQueryClient()
  const { data = [], isLoading, error } = useQuery({
    queryKey: ['buses'],
    queryFn: () => apiFetch<BusItem[]>('/fleet/buses'),
  })

  const statusMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiFetch(`/fleet/buses/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['buses'] }),
  })

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Physical Fleet & Status</h1>
        <p className="text-sm text-slate-600">Registration numbers, odometer, owned vs attached, and FIT/HOLD/BREAKDOWN control.</p>
      </div>

      <ResponsiveList
        data={data}
        rowKey={(r) => r.id}
        loading={isLoading}
        error={error instanceof Error ? error.message : null}
        columns={[
          { key: 'reg', header: 'Registration', render: (r) => <span className="font-mono font-semibold">{r.registration_no}</span> },
          { key: 'odo', header: 'Odometer', render: (r) => <span className="tabular-nums">{r.odometer_km.toLocaleString()} km</span> },
          { key: 'svc', header: 'Next Service', render: (r) => <span className="tabular-nums">{r.next_service_km.toLocaleString()} km</span> },
          { key: 'own', header: 'Ownership', render: (r) => (r.is_attached ? 'Attached' : 'Owned') },
          {
            key: 'status',
            header: 'Status',
            render: (r) => (
              <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${STATUS_STYLE[r.status] || 'bg-slate-100'}`}>
                {r.status}
              </span>
            ),
          },
          {
            key: 'actions',
            header: 'Set Status',
            render: (r) => (
              <div className="flex gap-1 justify-end">
                {(['FIT', 'HOLD', 'BREAKDOWN'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => statusMut.mutate({ id: r.id, status: st })}
                    disabled={r.status === st}
                    className="min-h-[36px] px-2 rounded border border-slate-200 text-xs font-medium hover:bg-slate-100 disabled:opacity-40"
                  >
                    {st}
                  </button>
                ))}
              </div>
            ),
          },
        ]}
      />
    </div>
  )
}
