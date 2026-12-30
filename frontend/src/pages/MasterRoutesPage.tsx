import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ResponsiveList } from '../components/ResponsiveList'
import { PageHeader, Panel, StatusBadge } from '../components/ui'
import { apiFetch } from '../lib/api'

interface Terminal {
  id: string
  code: string
  name: string
  city: string
}

interface RouteItem {
  id: string
  code: string
  name: string
  distance_km: number
  estimated_duration_min: number
  is_long_trip: boolean
  stops: { id: string }[]
}

export function MasterRoutesPage() {
  const qc = useQueryClient()
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [origId, setOrigId] = useState('')
  const [destId, setDestId] = useState('')
  const [distKm, setDistKm] = useState('250')
  const [durMin, setDurMin] = useState('360')
  const [err, setErr] = useState<string | null>(null)

  const { data = [], isLoading, error } = useQuery({
    queryKey: ['routes'],
    queryFn: () => apiFetch<RouteItem[]>('/master/routes'),
  })
  const { data: terminals = [] } = useQuery({
    queryKey: ['terminals'],
    queryFn: () => apiFetch<Terminal[]>('/master/terminals'),
  })

  const createMut = useMutation({
    mutationFn: () =>
      apiFetch('/master/routes', {
        method: 'POST',
        body: JSON.stringify({
          code,
          name,
          origin_terminal_id: origId,
          destination_terminal_id: destId,
          distance_km: Number(distKm) || 100,
          estimated_duration_min: Number(durMin) || 180,
          stops: [
            { terminal_id: origId, sequence_no: 1, stop_type: 'BOARDING', offset_minutes: 0, distance_from_origin_km: 0 },
            { terminal_id: destId, sequence_no: 2, stop_type: 'BOARDING', offset_minutes: Number(durMin) || 180, distance_from_origin_km: Number(distKm) || 100 },
          ],
        }),
      }),
    onSuccess: () => {
      setCode('')
      setName('')
      setErr(null)
      void qc.invalidateQueries({ queryKey: ['routes'] })
    },
    onError: (e: Error) => setErr(e.message),
  })

  const deleteMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/master/routes/${id}`, { method: 'DELETE' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['routes'] }),
    onError: (e: Error) => setErr(e.message),
  })

  return (
    <div className="space-y-5">
      <PageHeader
        title="Routes & Ordered Stops"
        subtitle="Intercity routes, boarding vs intermediate stops, and 2-driver long-trip flags."
      />

      <Panel className="p-4 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-7 gap-3">
        <input placeholder="Code (e.g. DHK-PAB)" value={code} onChange={(e) => setCode(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
        <input placeholder="Route Name" value={name} onChange={(e) => setName(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
        <select value={origId} onChange={(e) => setOrigId(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
          <option value="">Origin...</option>
          {terminals.map((t) => <option key={t.id} value={t.id}>{t.city} ({t.code})</option>)}
        </select>
        <select value={destId} onChange={(e) => setDestId(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
          <option value="">Destination...</option>
          {terminals.map((t) => <option key={t.id} value={t.id}>{t.city} ({t.code})</option>)}
        </select>
        <input type="number" placeholder="Km" value={distKm} onChange={(e) => setDistKm(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm tabular-nums" />
        <input type="number" placeholder="Min" value={durMin} onChange={(e) => setDurMin(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm tabular-nums" />
        <button
          type="button"
          disabled={!code || !name || !origId || !destId || origId === destId || createMut.isPending}
          onClick={() => createMut.mutate()}
          className="min-h-[44px] rounded-lg bg-teal-700 text-white text-sm font-semibold disabled:opacity-50"
        >
          Add Route
        </button>
        {err && <p className="sm:col-span-full text-sm text-red-600">{err}</p>}
      </Panel>

      <ResponsiveList
        data={data}
        rowKey={(r) => r.id}
        loading={isLoading}
        error={error instanceof Error ? error.message : null}
        columns={[
          { key: 'code', header: 'Code', render: (r) => <span className="font-mono font-semibold">{r.code}</span> },
          { key: 'name', header: 'Route', render: (r) => r.name },
          { key: 'dist', header: 'Distance', render: (r) => <span className="font-mono tabular-nums">{r.distance_km} km</span> },
          { key: 'dur', header: 'Duration', render: (r) => <span className="font-mono tabular-nums">{r.estimated_duration_min} min</span> },
          { key: 'stops', header: 'Stops', render: (r) => <span className="font-mono tabular-nums">{r.stops.length}</span> },
          {
            key: 'long',
            header: 'Crew Rule',
            render: (r) => (
              <StatusBadge label={r.is_long_trip ? '2 Drivers' : '1 Driver'} tone={r.is_long_trip ? 'warning' : 'neutral'} />
            ),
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
