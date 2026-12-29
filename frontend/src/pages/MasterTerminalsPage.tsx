import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ResponsiveList } from '../components/ResponsiveList'
import { apiFetch } from '../lib/api'

interface Terminal {
  id: string
  code: string
  name: string
  city: string
  address: string | null
  is_active: boolean
}

export function MasterTerminalsPage() {
  const qc = useQueryClient()
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [city, setCity] = useState('')
  const [err, setErr] = useState<string | null>(null)

  const { data = [], isLoading, error } = useQuery({
    queryKey: ['terminals'],
    queryFn: () => apiFetch<Terminal[]>('/master/terminals'),
  })

  const createMut = useMutation({
    mutationFn: () =>
      apiFetch('/master/terminals', {
        method: 'POST',
        body: JSON.stringify({ code, name, city }),
      }),
    onSuccess: () => {
      setCode('')
      setName('')
      setCity('')
      setErr(null)
      void qc.invalidateQueries({ queryKey: ['terminals'] })
    },
    onError: (e: Error) => setErr(e.message),
  })

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Terminals & Counters</h1>
        <p className="text-sm text-slate-600">Manage intercity bus terminals and boarding points.</p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          createMut.mutate()
        }}
        className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-4 gap-3"
      >
        <input
          required
          placeholder="Code (e.g. DHK-GAB)"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          className="min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm"
        />
        <input
          required
          placeholder="Terminal Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm"
        />
        <input
          required
          placeholder="City"
          value={city}
          onChange={(e) => setCity(e.target.value)}
          className="min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm"
        />
        <button
          type="submit"
          disabled={createMut.isPending}
          className="min-h-[44px] rounded-lg bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800"
        >
          Add Terminal
        </button>
        {err && <p className="sm:col-span-4 text-sm text-red-600">{err}</p>}
      </form>

      <ResponsiveList
        data={data}
        rowKey={(r) => r.id}
        loading={isLoading}
        error={error instanceof Error ? error.message : null}
        columns={[
          { key: 'code', header: 'Code', render: (r) => <span className="font-mono">{r.code}</span> },
          { key: 'name', header: 'Name', render: (r) => r.name },
          { key: 'city', header: 'City', render: (r) => r.city },
          {
            key: 'active',
            header: 'Status',
            render: (r) => (
              <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700">
                {r.is_active ? 'Active' : 'Inactive'}
              </span>
            ),
          },
        ]}
      />
    </div>
  )
}
