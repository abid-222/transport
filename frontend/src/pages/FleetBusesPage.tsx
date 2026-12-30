import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ResponsiveList } from '../components/ResponsiveList'
import { PageHeader, Panel, StatusBadge } from '../components/ui'
import { apiFetch } from '../lib/api'

interface BusItem {
  id: string
  registration_no: string
  odometer_km: number
  status: 'FIT' | 'HOLD' | 'BREAKDOWN'
  is_attached: boolean
  next_service_km: number
}

export function FleetBusesPage() {
  const qc = useQueryClient()
  const [regNo, setRegNo] = useState('')
  const [busTypeId, setBusTypeId] = useState('')
  const [ownerId, setOwnerId] = useState('')
  const [odo, setOdo] = useState('25000')

  const { data = [], isLoading, error } = useQuery({ queryKey: ['buses'], queryFn: () => apiFetch<BusItem[]>('/fleet/buses') })
  const { data: busTypes = [] } = useQuery({ queryKey: ['bus-types'], queryFn: () => apiFetch<{ id: string; name: string }[]>('/fleet/bus-types') })
  const { data: owners = [] } = useQuery({ queryKey: ['owners'], queryFn: () => apiFetch<{ id: string; name: string }[]>('/fleet/owners') })

  const createMut = useMutation({
    mutationFn: () =>
      apiFetch('/fleet/buses', {
        method: 'POST',
        body: JSON.stringify({
          registration_no: regNo,
          bus_type_id: busTypeId,
          owner_id: ownerId,
          odometer_km: Number(odo) || 0,
          status: 'FIT',
        }),
      }),
    onSuccess: () => {
      setRegNo('')
      void qc.invalidateQueries({ queryKey: ['buses'] })
    },
  })

  const statusMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiFetch(`/fleet/buses/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['buses'] }),
  })

  const deleteMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/fleet/buses/${id}`, { method: 'DELETE' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['buses'] }),
  })

  return (
    <div className="space-y-5">
      <PageHeader
        title="Physical Fleet & Status"
        subtitle="Registration numbers, odometer, owned vs attached, and FIT/HOLD/BREAKDOWN control."
      />

      <Panel className="p-4 grid grid-cols-1 sm:grid-cols-5 gap-3">
        <input placeholder="Reg No (e.g. DM-BA-11-5555)" value={regNo} onChange={(e) => setRegNo(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm font-mono" />
        <select value={busTypeId} onChange={(e) => setBusTypeId(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
          <option value="">Bus Type...</option>
          {busTypes.map((bt) => <option key={bt.id} value={bt.id}>{bt.name}</option>)}
        </select>
        <select value={ownerId} onChange={(e) => setOwnerId(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
          <option value="">Owner...</option>
          {owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
        <input type="number" placeholder="Odometer km" value={odo} onChange={(e) => setOdo(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm tabular-nums" />
        <button
          type="button"
          disabled={!regNo || !busTypeId || !ownerId || createMut.isPending}
          onClick={() => createMut.mutate()}
          className="min-h-[44px] rounded-lg bg-teal-700 text-white text-sm font-semibold disabled:opacity-50"
        >
          Register Bus
        </button>
      </Panel>

      <ResponsiveList
        data={data}
        rowKey={(r) => r.id}
        loading={isLoading}
        error={error instanceof Error ? error.message : null}
        columns={[
          { key: 'reg', header: 'Registration', render: (r) => <span className="font-mono font-semibold">{r.registration_no}</span> },
          { key: 'odo', header: 'Odometer', render: (r) => <span className="font-mono tabular-nums">{r.odometer_km.toLocaleString()} km</span> },
          { key: 'svc', header: 'Next Service', render: (r) => <span className="font-mono tabular-nums">{r.next_service_km.toLocaleString()} km</span> },
          { key: 'own', header: 'Ownership', render: (r) => (r.is_attached ? 'Attached' : 'Owned') },
          {
            key: 'status',
            header: 'Status',
            render: (r) => <StatusBadge label={r.status} tone={r.status === 'FIT' ? 'success' : r.status === 'HOLD' ? 'warning' : 'danger'} />,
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
                    className="min-h-[36px] px-2 rounded border border-stone-200 text-xs font-medium hover:bg-stone-100 disabled:opacity-40"
                  >
                    {st}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => deleteMut.mutate(r.id)}
                  className="min-h-[36px] px-2 rounded border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50"
                >
                  Delete
                </button>
              </div>
            ),
          },
        ]}
      />
    </div>
  )
}
