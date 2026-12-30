import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ResponsiveList } from '../components/ResponsiveList'
import { PageHeader, Panel, StatusBadge } from '../components/ui'
import { apiFetch, formatBDT } from '../lib/api'

interface FareChart {
  id: string
  name: string
  effective_from: string
  effective_to: string
  priority: number
  is_eid_special: boolean
  max_non_ac_rate_per_km_poisha: number
}

export function MasterFaresPage() {
  const qc = useQueryClient()
  const [name, setName] = useState('')
  const [fromDate, setFromDate] = useState('2026-01-01')
  const [toDate, setToDate] = useState('2026-12-31')
  const [priority, setPriority] = useState('10')
  const [isEid, setIsEid] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  const { data = [], isLoading, error } = useQuery({
    queryKey: ['fare-charts'],
    queryFn: () => apiFetch<FareChart[]>('/master/fare-charts'),
  })

  const createMut = useMutation({
    mutationFn: () =>
      apiFetch('/master/fare-charts', {
        method: 'POST',
        body: JSON.stringify({
          name,
          effective_from: fromDate,
          effective_to: toDate,
          priority: Number(priority) || 1,
          is_eid_special: isEid,
          max_non_ac_rate_per_km_poisha: 220,
        }),
      }),
    onSuccess: () => {
      setName('')
      setErr(null)
      void qc.invalidateQueries({ queryKey: ['fare-charts'] })
    },
    onError: (e: Error) => setErr(e.message),
  })

  const deleteMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/master/fare-charts/${id}`, { method: 'DELETE' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['fare-charts'] }),
    onError: (e: Error) => setErr(e.message),
  })

  return (
    <div className="space-y-5">
      <PageHeader
        title="Fare Charts & BRTA Caps"
        subtitle="Date-ranged fare versions with Eid priority and Non-AC per-km maximums."
      />

      <Panel className="p-4 grid grid-cols-1 sm:grid-cols-6 gap-3 items-center">
        <input placeholder="Chart Name (e.g. Eid 2027)" value={name} onChange={(e) => setName(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
        <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
        <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
        <input type="number" placeholder="Priority" value={priority} onChange={(e) => setPriority(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm tabular-nums" />
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={isEid} onChange={(e) => setIsEid(e.target.checked)} />
          Eid Special
        </label>
        <button
          type="button"
          disabled={!name || createMut.isPending}
          onClick={() => createMut.mutate()}
          className="min-h-[44px] rounded-lg bg-teal-700 text-white text-sm font-semibold disabled:opacity-50"
        >
          Add Chart
        </button>
        {err && <p className="sm:col-span-full text-sm text-red-600">{err}</p>}
      </Panel>

      <ResponsiveList
        data={data}
        rowKey={(r) => r.id}
        loading={isLoading}
        error={error instanceof Error ? error.message : null}
        columns={[
          { key: 'name', header: 'Chart', render: (r) => <span className="font-semibold">{r.name}</span> },
          { key: 'range', header: 'Effective', render: (r) => <span className="font-mono tabular-nums">{r.effective_from} → {r.effective_to}</span> },
          { key: 'prio', header: 'Priority', render: (r) => <span className="font-mono tabular-nums">{r.priority}</span> },
          { key: 'cap', header: 'BRTA Non-AC Cap/km', render: (r) => <span className="font-mono tabular-nums">{formatBDT(r.max_non_ac_rate_per_km_poisha)}</span> },
          {
            key: 'eid',
            header: 'Type',
            render: (r) => <StatusBadge label={r.is_eid_special ? 'Eid Special' : 'Regular'} tone={r.is_eid_special ? 'info' : 'neutral'} />,
          },
          {
            key: 'del',
            header: 'Remove',
            render: (r) => (
              <button
                type="button"
                onClick={() => deleteMut.mutate(r.id)}
                className="min-h-[36px] px-3 rounded border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50"
              >
                Delete
              </button>
            ),
          },
        ]}
      />
    </div>
  )
}
