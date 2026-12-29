import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ResponsiveList } from '../components/ResponsiveList'
import { apiFetch, formatBDT } from '../lib/api'

interface SettlementItem {
  id: string
  owner_id: string
  period_start: string
  period_end: string
  ticket_sales_poisha: number
  parcel_sales_poisha: number
  refunds_poisha: number
  commission_poisha: number
  trip_expenses_poisha: number
  net_payable_poisha: number
  status: string
}

export function AccountsPage() {
  const qc = useQueryClient()
  const { data = [], isLoading, error } = useQuery({
    queryKey: ['owner-settlements'],
    queryFn: () => apiFetch<SettlementItem[]>('/accounts/owner-settlements'),
  })

  const closeMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/accounts/owner-settlements/${id}/close`, { method: 'POST' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['owner-settlements'] }),
  })

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Accounts & Owner Settlements</h1>
        <p className="text-sm text-slate-600">Commission & fixed-rent owner statements, trip expenses, and P&L.</p>
      </div>
      <ResponsiveList
        data={data}
        rowKey={(r) => r.id}
        loading={isLoading}
        error={error instanceof Error ? error.message : null}
        columns={[
          { key: 'period', header: 'Period', render: (r) => <span className="tabular-nums">{r.period_start} → {r.period_end}</span> },
          { key: 'tkt', header: 'Tickets', render: (r) => <span className="tabular-nums">{formatBDT(r.ticket_sales_poisha)}</span> },
          { key: 'pcl', header: 'Parcels', render: (r) => <span className="tabular-nums">{formatBDT(r.parcel_sales_poisha)}</span> },
          { key: 'exp', header: 'Expenses', render: (r) => <span className="tabular-nums">{formatBDT(r.trip_expenses_poisha)}</span> },
          { key: 'net', header: 'Owner Payable', render: (r) => <span className="tabular-nums font-bold">{formatBDT(r.net_payable_poisha)}</span> },
          { key: 'st', header: 'Status', render: (r) => r.status },
          {
            key: 'act',
            header: 'Action',
            render: (r) =>
              r.status === 'DRAFT' ? (
                <button
                  type="button"
                  onClick={() => closeMut.mutate(r.id)}
                  className="min-h-[36px] px-3 rounded bg-slate-900 text-white text-xs font-semibold"
                >
                  Close & Lock
                </button>
              ) : (
                <span className="text-xs text-slate-400">Immutable</span>
              ),
          },
        ]}
      />
    </div>
  )
}
