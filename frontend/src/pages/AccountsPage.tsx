import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ResponsiveList } from '../components/ResponsiveList'
import { PageHeader, Panel, StatusBadge } from '../components/ui'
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
  const [ownerId, setOwnerId] = useState('')
  const [start, setStart] = useState('2026-12-01')
  const [end, setEnd] = useState('2026-12-31')

  const { data = [], isLoading, error } = useQuery({
    queryKey: ['owner-settlements'],
    queryFn: () => apiFetch<SettlementItem[]>('/accounts/owner-settlements'),
  })
  const { data: owners = [] } = useQuery({
    queryKey: ['owners'],
    queryFn: () => apiFetch<{ id: string; name: string }[]>('/fleet/owners'),
  })

  const genMut = useMutation({
    mutationFn: () =>
      apiFetch('/accounts/owner-settlements', {
        method: 'POST',
        body: JSON.stringify({ owner_id: ownerId, period_start: start, period_end: end }),
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['owner-settlements'] }),
  })

  const closeMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/accounts/owner-settlements/${id}/close`, { method: 'POST' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['owner-settlements'] }),
  })

  return (
    <div className="space-y-5">
      <PageHeader title="Accounts & Owner Settlements" subtitle="Commission & fixed-rent owner statements, trip expenses, and P&L." />

      <Panel className="p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
        <select value={ownerId} onChange={(e) => setOwnerId(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
          <option value="">Select Owner...</option>
          {owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
        <input type="date" value={start} onChange={(e) => setStart(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
        <input type="date" value={end} onChange={(e) => setEnd(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
        <button
          type="button"
          disabled={!ownerId || genMut.isPending}
          onClick={() => genMut.mutate()}
          className="min-h-[44px] rounded-lg bg-teal-700 text-white text-sm font-semibold disabled:opacity-50"
        >
          Generate Statement
        </button>
      </Panel>

      <ResponsiveList
        data={data}
        rowKey={(r) => r.id}
        loading={isLoading}
        error={error instanceof Error ? error.message : null}
        columns={[
          { key: 'period', header: 'Period', render: (r) => <span className="font-mono tabular-nums">{r.period_start} → {r.period_end}</span> },
          { key: 'tkt', header: 'Tickets', render: (r) => <span className="font-mono tabular-nums">{formatBDT(r.ticket_sales_poisha)}</span> },
          { key: 'pcl', header: 'Parcels', render: (r) => <span className="font-mono tabular-nums">{formatBDT(r.parcel_sales_poisha)}</span> },
          { key: 'exp', header: 'Expenses', render: (r) => <span className="font-mono tabular-nums">{formatBDT(r.trip_expenses_poisha)}</span> },
          { key: 'net', header: 'Owner Payable', render: (r) => <span className="font-mono tabular-nums font-bold">{formatBDT(r.net_payable_poisha)}</span> },
          { key: 'st', header: 'Status', render: (r) => <StatusBadge label={r.status} tone={r.status === 'CLOSED' ? 'success' : 'warning'} /> },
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
