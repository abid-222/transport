import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ResponsiveList } from '../components/ResponsiveList'
import { PageHeader, Panel } from '../components/ui'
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
  const qc = useQueryClient()
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [busClass, setBusClass] = useState('AC')
  const [layoutType, setLayoutType] = useState('2x2')
  const [totalSeats, setTotalSeats] = useState('40')

  const { data = [], isLoading, error } = useQuery({
    queryKey: ['bus-types'],
    queryFn: () => apiFetch<BusType[]>('/fleet/bus-types'),
  })

  const createMut = useMutation({
    mutationFn: () =>
      apiFetch('/fleet/bus-types', {
        method: 'POST',
        body: JSON.stringify({
          code,
          name,
          bus_class: busClass,
          layout_type: layoutType,
          total_seats: Number(totalSeats) || 40,
          has_upper_deck: busClass === 'SLEEPER',
          layout_json: { rows: 10, cols: layoutType === '2x2' ? 4 : 3 },
        }),
      }),
    onSuccess: () => {
      setCode('')
      setName('')
      void qc.invalidateQueries({ queryKey: ['bus-types'] })
    },
  })

  const deleteMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/fleet/bus-types/${id}`, { method: 'DELETE' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['bus-types'] }),
  })

  return (
    <div className="space-y-5">
      <PageHeader
        title="Bus Types & Seat Layouts"
        subtitle="Seat configurations (2x2, 2x1, Sleeper upper/lower decks) decoupled from physical buses."
      />

      <Panel className="p-4 grid grid-cols-1 sm:grid-cols-6 gap-3">
        <input placeholder="Code (e.g. AC-36)" value={code} onChange={(e) => setCode(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
        <input placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
        <select value={busClass} onChange={(e) => setBusClass(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
          <option value="NON_AC">NON_AC</option>
          <option value="AC">AC</option>
          <option value="SLEEPER">SLEEPER</option>
        </select>
        <select value={layoutType} onChange={(e) => setLayoutType(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
          <option value="2x2">2x2</option>
          <option value="2x1">2x1</option>
          <option value="SLEEPER">SLEEPER</option>
        </select>
        <input type="number" placeholder="Seats" value={totalSeats} onChange={(e) => setTotalSeats(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm tabular-nums" />
        <button
          type="button"
          disabled={!code || !name || createMut.isPending}
          onClick={() => createMut.mutate()}
          className="min-h-[44px] rounded-lg bg-teal-700 text-white text-sm font-semibold disabled:opacity-50"
        >
          Add Bus Type
        </button>
      </Panel>

      <ResponsiveList
        data={data}
        rowKey={(r) => r.id}
        loading={isLoading}
        error={error instanceof Error ? error.message : null}
        columns={[
          { key: 'code', header: 'Code', render: (r) => <span className="font-mono font-semibold">{r.code}</span> },
          { key: 'name', header: 'Name', render: (r) => r.name },
          { key: 'cls', header: 'Class', render: (r) => r.bus_class },
          { key: 'layout', header: 'Layout', render: (r) => r.layout_type },
          { key: 'seats', header: 'Seats', render: (r) => <span className="font-mono tabular-nums">{r.total_seats}</span> },
          { key: 'deck', header: 'Decks', render: (r) => (r.has_upper_deck ? 'Lower + Upper' : 'Single') },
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
