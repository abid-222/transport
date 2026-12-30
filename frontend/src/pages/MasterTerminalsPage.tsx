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
  address: string | null
  is_active: boolean
}

interface Counter {
  id: string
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
  const [err, setErr] = useState<string | null>(null)

  const { data = [], isLoading, error } = useQuery({
    queryKey: ['terminals'],
    queryFn: () => apiFetch<Terminal[]>('/master/terminals'),
  })
  const { data: counters = [] } = useQuery({
    queryKey: ['counters'],
    queryFn: () => apiFetch<Counter[]>('/master/counters'),
  })

  const saveMut = useMutation({
    mutationFn: () =>
      editingId
        ? apiFetch(`/master/terminals/${editingId}`, { method: 'PUT', body: JSON.stringify({ code, name, city }) })
        : apiFetch('/master/terminals', { method: 'POST', body: JSON.stringify({ code, name, city }) }),
    onSuccess: () => {
      setCode('')
      setName('')
      setCity('')
      setEditingId(null)
      setErr(null)
      void qc.invalidateQueries({ queryKey: ['terminals'] })
    },
    onError: (e: Error) => setErr(e.message),
  })

  const deleteMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/master/terminals/${id}`, { method: 'DELETE' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['terminals'] }),
    onError: (e: Error) => setErr(e.message),
  })

  return (
    <div className="space-y-6">
      <PageHeader title="Terminals & Counters" subtitle="Create, edit, or remove intercity terminals and view active booking counters." />

      <Panel className="p-4">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            saveMut.mutate()
          }}
          className="grid grid-cols-1 sm:grid-cols-4 gap-3"
        >
          <input required placeholder="Code (e.g. DHK-GAB)" value={code} onChange={(e) => setCode(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm font-mono" />
          <input required placeholder="Terminal Name" value={name} onChange={(e) => setName(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
          <input required placeholder="City" value={city} onChange={(e) => setCity(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
          <div className="flex gap-2">
            <button type="submit" disabled={saveMut.isPending} className="flex-1 min-h-[44px] rounded-lg bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800">
              {editingId ? 'Update Terminal' : 'Add Terminal'}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(null)
                  setCode('')
                  setName('')
                  setCity('')
                }}
                className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm"
              >
                Cancel
              </button>
            )}
          </div>
          {err && <p className="sm:col-span-4 text-sm text-red-600">{err}</p>}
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
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(r.id)
                    setCode(r.code)
                    setName(r.name)
                    setCity(r.city)
                  }}
                  className="min-h-[36px] px-3 rounded border border-stone-300 text-xs font-semibold hover:bg-stone-50"
                >
                  Edit
                </button>
                <button type="button" onClick={() => deleteMut.mutate(r.id)} className="min-h-[36px] px-3 rounded border border-red-200 text-red-700 text-xs font-semibold hover:bg-red-50">
                  Delete
                </button>
              </div>
            ),
          },
        ]}
      />

      <div className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">Booking Counters ({counters.length})</h2>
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
    </div>
  )
}
