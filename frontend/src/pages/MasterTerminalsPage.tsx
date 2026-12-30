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
  is_active: boolean
}

interface CounterArea {
  id: string
  terminal_id: string
  name: string
}

interface Counter {
  id: string
  counter_area_id: string
  code: string
  name: string
  is_active: boolean
}

export function MasterTerminalsPage() {
  const qc = useQueryClient()
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [city, setCity] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [areaTermId, setAreaTermId] = useState('')
  const [areaName, setAreaName] = useState('')
  const [ctrAreaId, setCtrAreaId] = useState('')
  const [ctrCode, setCtrCode] = useState('')
  const [ctrName, setCtrName] = useState('')
  const [err, setErr] = useState<string | null>(null)

  const { data = [], isLoading, error } = useQuery({ queryKey: ['terminals'], queryFn: () => apiFetch<Terminal[]>('/master/terminals') })
  const { data: areas = [] } = useQuery({ queryKey: ['counter-areas'], queryFn: () => apiFetch<CounterArea[]>('/master/counter-areas') })
  const { data: counters = [] } = useQuery({ queryKey: ['counters'], queryFn: () => apiFetch<Counter[]>('/master/counters') })

  const saveMut = useMutation({
    mutationFn: () =>
      editingId
        ? apiFetch(`/master/terminals/${editingId}`, { method: 'PUT', body: JSON.stringify({ code, name, city }) })
        : apiFetch('/master/terminals', { method: 'POST', body: JSON.stringify({ code, name, city }) }),
    onSuccess: () => {
      setCode(''); setName(''); setCity(''); setEditingId(null); setErr(null)
      void qc.invalidateQueries({ queryKey: ['terminals'] })
    },
    onError: (e: Error) => setErr(e.message),
  })

  const deleteMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/master/terminals/${id}`, { method: 'DELETE' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['terminals'] }),
    onError: (e: Error) => setErr(e.message),
  })

  const areaMut = useMutation({
    mutationFn: () => apiFetch('/master/counter-areas', { method: 'POST', body: JSON.stringify({ terminal_id: areaTermId, name: areaName }) }),
    onSuccess: () => { setAreaName(''); void qc.invalidateQueries({ queryKey: ['counter-areas'] }) },
    onError: (e: Error) => setErr(e.message),
  })

  const ctrMut = useMutation({
    mutationFn: () => apiFetch('/master/counters', { method: 'POST', body: JSON.stringify({ counter_area_id: ctrAreaId, code: ctrCode, name: ctrName }) }),
    onSuccess: () => { setCtrCode(''); setCtrName(''); void qc.invalidateQueries({ queryKey: ['counters'] }) },
    onError: (e: Error) => setErr(e.message),
  })

  return (
    <div className="space-y-6">
      <PageHeader title="Terminals, Counter Areas & Counters" subtitle="Manage intercity terminals, counter areas, and physical booking counters." />

      {err && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{err}</div>}

      <Panel className="p-4">
        <form onSubmit={(e) => { e.preventDefault(); saveMut.mutate() }} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input required placeholder="Terminal Code (e.g. DHK-GAB)" value={code} onChange={(e) => setCode(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm font-mono" />
          <input required placeholder="Terminal Name" value={name} onChange={(e) => setName(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
          <input required placeholder="City" value={city} onChange={(e) => setCity(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
          <div className="flex gap-2">
            <button type="submit" disabled={saveMut.isPending} className="flex-1 min-h-[44px] rounded-lg bg-teal-700 text-white text-sm font-semibold">
              {editingId ? 'Update Terminal' : 'Add Terminal'}
            </button>
            {editingId && (
              <button type="button" onClick={() => { setEditingId(null); setCode(''); setName(''); setCity('') }} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm">
                Cancel
              </button>
            )}
          </div>
        </form>
      </Panel>

      <ResponsiveList
        data={data}
        rowKey={(r) => r.id}
        loading={isLoading}
        error={error instanceof Error ? error.message : null}
        columns={[
          { key: 'code', header: 'Code', render: (r) => <span className="font-mono font-semibold">{r.code}</span> },
          { key: 'name', header: 'Name', render: (r) => r.name },
          { key: 'city', header: 'City', render: (r) => r.city },
          { key: 'active', header: 'Status', render: (r) => <StatusBadge label={r.is_active ? 'Active' : 'Inactive'} tone={r.is_active ? 'success' : 'neutral'} /> },
          {
            key: 'act',
            header: 'Actions',
            render: (r) => (
              <div className="flex gap-1.5 justify-end">
                <button type="button" onClick={() => { setEditingId(r.id); setCode(r.code); setName(r.name); setCity(r.city) }} className="min-h-[36px] px-3 rounded border border-stone-300 text-xs font-semibold">Edit</button>
                <button type="button" onClick={() => deleteMut.mutate(r.id)} className="min-h-[36px] px-3 rounded border border-red-200 text-red-700 text-xs font-semibold">Delete</button>
              </div>
            ),
          },
        ]}
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Panel className="p-4 space-y-3">
          <h2 className="font-semibold text-sm">Add Counter Area</h2>
          <select value={areaTermId} onChange={(e) => setAreaTermId(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
            <option value="">Select Terminal...</option>
            {data.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          <input placeholder="Area Name (e.g. Main Hall)" value={areaName} onChange={(e) => setAreaName(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
          <button type="button" disabled={!areaTermId || !areaName || areaMut.isPending} onClick={() => areaMut.mutate()} className="w-full min-h-[44px] rounded-lg bg-slate-900 text-white text-sm font-semibold disabled:opacity-50">
            Create Counter Area
          </button>
        </Panel>

        <Panel className="p-4 space-y-3">
          <h2 className="font-semibold text-sm">Add Counter</h2>
          <select value={ctrAreaId} onChange={(e) => setCtrAreaId(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
            <option value="">Select Counter Area...</option>
            {areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <input placeholder="Code (GAB-02)" value={ctrCode} onChange={(e) => setCtrCode(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm font-mono" />
            <input placeholder="Counter Name" value={ctrName} onChange={(e) => setCtrName(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
          </div>
          <button type="button" disabled={!ctrAreaId || !ctrCode || !ctrName || ctrMut.isPending} onClick={() => ctrMut.mutate()} className="w-full min-h-[44px] rounded-lg bg-teal-700 text-white text-sm font-semibold disabled:opacity-50">
            Create Counter
          </button>
        </Panel>
      </div>

      <ResponsiveList
        data={counters}
        rowKey={(r) => r.id}
        columns={[
          { key: 'code', header: 'Counter Code', render: (r) => <span className="font-mono font-semibold">{r.code}</span> },
          { key: 'name', header: 'Counter Name', render: (r) => r.name },
          { key: 'st', header: 'Status', render: (r) => <StatusBadge label={r.is_active ? 'Active' : 'Inactive'} tone="success" /> },
        ]}
      />
    </div>
  )
}
