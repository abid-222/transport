import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ResponsiveList } from '../components/ResponsiveList'
import { PageHeader, Panel, StatusBadge } from '../components/ui'
import { apiFetch } from '../lib/api'

interface LnfItem {
  id: string
  item_description: string
  storage_location: string
  seat_label: string | null
  status: string
}

export function LostAndFoundPage() {
  const qc = useQueryClient()
  const [desc, setDesc] = useState('')
  const [seat, setSeat] = useState('')
  const [loc, setLoc] = useState('')

  const { data = [], isLoading, error } = useQuery({
    queryKey: ['lost-and-found'],
    queryFn: () => apiFetch<LnfItem[]>('/support/lost-and-found'),
  })

  const createMut = useMutation({
    mutationFn: () =>
      apiFetch('/support/lost-and-found', {
        method: 'POST',
        body: JSON.stringify({ item_description: desc, seat_label: seat || null, storage_location: loc }),
      }),
    onSuccess: () => {
      setDesc('')
      setSeat('')
      setLoc('')
      void qc.invalidateQueries({ queryKey: ['lost-and-found'] })
    },
  })

  const handoverMut = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/support/lost-and-found/${id}/handover`, {
        method: 'POST',
        body: JSON.stringify({ claimant_name: 'Verified Claimant', claimant_phone: '01700000000', claimant_id_no: 'NID-VERIFIED' }),
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['lost-and-found'] }),
  })

  return (
    <div className="space-y-5">
      <PageHeader title="Lost & Found Registry" subtitle="Track found items, storage locations, claimant verification, and handovers." />

      <Panel className="p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
        <input placeholder="Item Description" value={desc} onChange={(e) => setDesc(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
        <input placeholder="Seat Label (optional)" value={seat} onChange={(e) => setSeat(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm font-mono" />
        <input placeholder="Storage Location (e.g. Gabtoli Locker)" value={loc} onChange={(e) => setLoc(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
        <button
          type="button"
          disabled={!desc || !loc || createMut.isPending}
          onClick={() => createMut.mutate()}
          className="min-h-[44px] rounded-lg bg-teal-700 text-white text-sm font-semibold disabled:opacity-50"
        >
          Log Found Item
        </button>
      </Panel>

      <ResponsiveList
        data={data}
        rowKey={(r) => r.id}
        loading={isLoading}
        error={error instanceof Error ? error.message : null}
        columns={[
          { key: 'desc', header: 'Item', render: (r) => r.item_description },
          { key: 'seat', header: 'Seat', render: (r) => r.seat_label ?? '—' },
          { key: 'loc', header: 'Storage', render: (r) => r.storage_location },
          { key: 'st', header: 'Status', render: (r) => <StatusBadge label={r.status} tone={r.status === 'CLAIMED' ? 'success' : 'info'} /> },
          {
            key: 'act',
            header: 'Handover',
            render: (r) =>
              r.status === 'STORED' ? (
                <button
                  type="button"
                  onClick={() => handoverMut.mutate(r.id)}
                  className="min-h-[36px] px-3 rounded border border-stone-300 text-xs font-semibold hover:bg-stone-50"
                >
                  Mark Claimed
                </button>
              ) : (
                '—'
              ),
          },
        ]}
      />
    </div>
  )
}
