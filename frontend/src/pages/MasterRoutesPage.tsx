import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ResponsiveList } from '../components/ResponsiveList'
import { useToast } from '../components/Toast'
import { PageHeader, Panel, StatusBadge } from '../components/ui'
import { apiFetch } from '../lib/api'

interface Terminal { id: string; code: string; name: string; city: string }
interface RouteStop { id: string; terminal_id: string; sequence_no: number; stop_type: string }
interface RouteItem { id: string; code: string; name: string; distance_km: number; estimated_duration_min: number; is_long_trip: boolean; stops: RouteStop[] }
interface PermitItem { id: string; route_id: string; permit_number: string; issuing_authority: string; valid_from: string; valid_to: string }

export function MasterRoutesPage() {
  const qc = useQueryClient()
  const { notify } = useToast()
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [origId, setOrigId] = useState('')
  const [midId, setMidId] = useState('')
  const [destId, setDestId] = useState('')
  const [distKm, setDistKm] = useState('250')
  const [durMin, setDurMin] = useState('360')
  const [permRouteId, setPermRouteId] = useState('')
  const [permNo, setPermNo] = useState('')
  const [permFrom, setPermFrom] = useState('2026-01-01')
  const [permTo, setPermTo] = useState('2028-01-01')

  const { data = [], isLoading, error } = useQuery({ queryKey: ['routes'], queryFn: () => apiFetch<RouteItem[]>('/master/routes') })
  const { data: terminals = [] } = useQuery({ queryKey: ['terminals'], queryFn: () => apiFetch<Terminal[]>('/master/terminals') })
  const { data: permits = [] } = useQuery({ queryKey: ['permits'], queryFn: () => apiFetch<PermitItem[]>('/master/permits') })

  const termName = (tid: string) => terminals.find((t) => t.id === tid)?.city ?? 'Stop'

  const createMut = useMutation({
    mutationFn: () => {
      const d = Number(distKm) || 100
      const m = Number(durMin) || 180
      const stops = midId
        ? [
            { terminal_id: origId, sequence_no: 1, stop_type: 'BOARDING', offset_minutes: 0, distance_from_origin_km: 0 },
            { terminal_id: midId, sequence_no: 2, stop_type: 'INTERMEDIATE', offset_minutes: Math.round(m / 2), distance_from_origin_km: Math.round(d / 2) },
            { terminal_id: destId, sequence_no: 3, stop_type: 'BOARDING', offset_minutes: m, distance_from_origin_km: d },
          ]
        : [
            { terminal_id: origId, sequence_no: 1, stop_type: 'BOARDING', offset_minutes: 0, distance_from_origin_km: 0 },
            { terminal_id: destId, sequence_no: 2, stop_type: 'BOARDING', offset_minutes: m, distance_from_origin_km: d },
          ]
      return apiFetch('/master/routes', {
        method: 'POST',
        body: JSON.stringify({ code, name, origin_terminal_id: origId, destination_terminal_id: destId, distance_km: d, estimated_duration_min: m, stops }),
      })
    },
    onSuccess: () => { setCode(''); setName(''); setMidId(''); notify('Route created'); void qc.invalidateQueries({ queryKey: ['routes'] }) },
    onError: (e: Error) => notify(e.message, 'error'),
  })

  const deleteMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/master/routes/${id}`, { method: 'DELETE' }),
    onSuccess: () => { notify('Route removed'); void qc.invalidateQueries({ queryKey: ['routes'] }) },
    onError: (e: Error) => notify(e.message, 'error'),
  })

  const permMut = useMutation({
    mutationFn: () => apiFetch('/master/permits', { method: 'POST', body: JSON.stringify({ route_id: permRouteId, permit_number: permNo, valid_from: permFrom, valid_to: permTo }) }),
    onSuccess: () => { setPermNo(''); notify('Route permit added'); void qc.invalidateQueries({ queryKey: ['permits'] }) },
    onError: (e: Error) => notify(e.message, 'error'),
  })

  return (
    <div className="space-y-6">
      <PageHeader title="Routes, Ordered Stops & Permits" subtitle="Create routes with ordered boarding/intermediate stops and manage BRTA route permits." />

      <Panel className="p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
        <input placeholder="Code (e.g. DHK-COM-CTG)" value={code} onChange={(e) => setCode(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm font-mono" />
        <input placeholder="Route Name" value={name} onChange={(e) => setName(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
        <select value={origId} onChange={(e) => setOrigId(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
          <option value="">Origin Stop...</option>
          {terminals.map((t) => <option key={t.id} value={t.id}>{t.city} ({t.code})</option>)}
        </select>
        <select value={midId} onChange={(e) => setMidId(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
          <option value="">Intermediate Stop (Optional)...</option>
          {terminals.map((t) => <option key={t.id} value={t.id}>{t.city} ({t.code})</option>)}
        </select>
        <select value={destId} onChange={(e) => setDestId(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
          <option value="">Destination Stop...</option>
          {terminals.map((t) => <option key={t.id} value={t.id}>{t.city} ({t.code})</option>)}
        </select>
        <input type="number" placeholder="Distance Km" value={distKm} onChange={(e) => setDistKm(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm tabular-nums" />
        <input type="number" placeholder="Duration Min" value={durMin} onChange={(e) => setDurMin(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm tabular-nums" />
        <button type="button" disabled={!code || !name || !origId || !destId || origId === destId || createMut.isPending} onClick={() => createMut.mutate()} className="min-h-[44px] rounded-lg bg-teal-700 text-white text-sm font-semibold disabled:opacity-50">Add Route</button>
      </Panel>

      <ResponsiveList
        data={data}
        rowKey={(r) => r.id}
        loading={isLoading}
        error={error instanceof Error ? error.message : null}
        columns={[
          { key: 'code', header: 'Code', render: (r) => <span className="font-mono font-semibold">{r.code}</span> },
          { key: 'name', header: 'Route', render: (r) => <span className="font-semibold">{r.name}</span> },
          {
            key: 'stops',
            header: 'Ordered Stops',
            render: (r) => (
              <span className="text-xs text-slate-600">
                {r.stops.map((s) => `${s.sequence_no}. ${termName(s.terminal_id)}`).join(' → ')}
              </span>
            ),
          },
          { key: 'dist', header: 'Distance', render: (r) => <span className="font-mono tabular-nums">{r.distance_km} km</span> },
          { key: 'long', header: 'Crew Rule', render: (r) => <StatusBadge label={r.is_long_trip ? '2 Drivers' : '1 Driver'} tone={r.is_long_trip ? 'warning' : 'neutral'} /> },
          { key: 'del', header: 'Remove', render: (r) => <button type="button" onClick={() => deleteMut.mutate(r.id)} className="min-h-[36px] px-3 rounded border border-red-200 text-red-700 text-xs font-semibold">Delete</button> },
        ]}
      />

      <div className="space-y-3">
        <h2 className="text-base font-bold text-slate-900">BRTA Route Permits ({permits.length})</h2>
        <Panel className="p-4 grid grid-cols-1 sm:grid-cols-5 gap-3">
          <select value={permRouteId} onChange={(e) => setPermRouteId(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
            <option value="">Route for Permit...</option>
            {data.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
          <input placeholder="Permit Number" value={permNo} onChange={(e) => setPermNo(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm font-mono" />
          <input type="date" value={permFrom} onChange={(e) => setPermFrom(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
          <input type="date" value={permTo} onChange={(e) => setPermTo(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
          <button type="button" disabled={!permRouteId || !permNo || permMut.isPending} onClick={() => permMut.mutate()} className="min-h-[44px] rounded-lg bg-slate-900 text-white text-sm font-semibold disabled:opacity-50">Add Route Permit</button>
        </Panel>

        <ResponsiveList
          data={permits}
          rowKey={(r) => r.id}
          columns={[
            { key: 'rt', header: 'Route', render: (r) => data.find((x) => x.id === r.route_id)?.name ?? 'Route' },
            { key: 'no', header: 'Permit #', render: (r) => <span className="font-mono font-semibold">{r.permit_number}</span> },
            { key: 'auth', header: 'Authority', render: (r) => r.issuing_authority },
            { key: 'val', header: 'Validity', render: (r) => <span className="font-mono tabular-nums">{r.valid_from} → {r.valid_to}</span> },
          ]}
        />
      </div>
    </div>
  )
}
