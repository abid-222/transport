import { useQuery } from '@tanstack/react-query'
import { ResponsiveList } from '../components/ResponsiveList'
import { apiFetch, formatBDT } from '../lib/api'

interface FareChart {
  id: string
  name: string
  effective_from: string
  effective_to: string
  priority: number
  is_eid_special: boolean
  max_non_ac_rate_per_km_poisha: number
  is_active: boolean
}

export function MasterFaresPage() {
  const { data = [], isLoading, error } = useQuery({
    queryKey: ['fare-charts'],
    queryFn: () => apiFetch<FareChart[]>('/master/fare-charts'),
  })

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Fare Charts & BRTA Caps</h1>
        <p className="text-sm text-slate-600">Date-ranged fare versions with Eid priority and Non-AC per-km maximums.</p>
      </div>

      <ResponsiveList
        data={data}
        rowKey={(r) => r.id}
        loading={isLoading}
        error={error instanceof Error ? error.message : null}
        columns={[
          { key: 'name', header: 'Chart', render: (r) => r.name },
          { key: 'range', header: 'Effective', render: (r) => <span className="tabular-nums">{r.effective_from} → {r.effective_to}</span> },
          { key: 'prio', header: 'Priority', render: (r) => <span className="tabular-nums">{r.priority}</span> },
          {
            key: 'cap',
            header: 'BRTA Non-AC Cap/km',
            render: (r) => <span className="tabular-nums">{formatBDT(r.max_non_ac_rate_per_km_poisha)}</span>,
          },
          {
            key: 'eid',
            header: 'Type',
            render: (r) => (
              <span
                className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                  r.is_eid_special ? 'bg-violet-100 text-violet-800' : 'bg-slate-100 text-slate-700'
                }`}
              >
                {r.is_eid_special ? 'Eid Special' : 'Regular'}
              </span>
            ),
          },
        ]}
      />
    </div>
  )
}
