import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ResponsiveList } from '../components/ResponsiveList'
import { PageHeader, Panel } from '../components/ui'
import { apiFetch, formatDhakaTime } from '../lib/api'

interface UserItem {
  id: string
  email: string
  phone: string
  full_name: string
  roles: string[]
  is_active: boolean
}

interface AuditItem {
  id: string
  action: string
  entity_type: string
  entity_id: string | null
  reason: string | null
  created_at: string
}

export function AdminUsersPage() {
  const qc = useQueryClient()
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [fullName, setFullName] = useState('')
  const [password, setPassword] = useState('')
  const [roleCode, setRoleCode] = useState('booking_clerk')
  const [err, setErr] = useState<string | null>(null)

  const { data: users = [], isLoading } = useQuery({ queryKey: ['admin-users'], queryFn: () => apiFetch<UserItem[]>('/admin/users') })
  const { data: roles = [] } = useQuery({ queryKey: ['admin-roles'], queryFn: () => apiFetch<{ code: string; name: string }[]>('/admin/roles') })
  const { data: logs = [] } = useQuery({ queryKey: ['admin-audit'], queryFn: () => apiFetch<AuditItem[]>('/admin/audit-logs?limit=50') })

  const createMut = useMutation({
    mutationFn: () =>
      apiFetch('/admin/users', {
        method: 'POST',
        body: JSON.stringify({ email, phone, full_name: fullName, password, roles: [roleCode] }),
      }),
    onSuccess: () => {
      setEmail('')
      setPhone('')
      setFullName('')
      setPassword('')
      setErr(null)
      void qc.invalidateQueries({ queryKey: ['admin-users'] })
      void qc.invalidateQueries({ queryKey: ['admin-audit'] })
    },
    onError: (e: Error) => setErr(e.message),
  })

  const toggleMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/admin/users/${id}/toggle-active`, { method: 'PATCH' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-users'] }),
  })

  return (
    <div className="space-y-6">
      <PageHeader title="Users, Roles & Audit Log" subtitle="Manage staff accounts and review security/money audit trails." />

      <Panel className="p-4 grid grid-cols-1 sm:grid-cols-6 gap-3">
        <input placeholder="Full Name" value={fullName} onChange={(e) => setFullName(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
        <input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
        <input placeholder="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm font-mono" />
        <input type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
        <select value={roleCode} onChange={(e) => setRoleCode(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
          {roles.map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}
        </select>
        <button
          type="button"
          disabled={!email || !phone || !fullName || !password || createMut.isPending}
          onClick={() => createMut.mutate()}
          className="min-h-[44px] rounded-lg bg-teal-700 text-white text-sm font-semibold disabled:opacity-50"
        >
          Create User
        </button>
        {err && <p className="sm:col-span-full text-sm text-red-600">{err}</p>}
      </Panel>

      <ResponsiveList
        data={users}
        rowKey={(r) => r.id}
        loading={isLoading}
        columns={[
          { key: 'name', header: 'Name', render: (r) => <span className="font-semibold">{r.full_name}</span> },
          { key: 'email', header: 'Email', render: (r) => r.email },
          { key: 'phone', header: 'Phone', render: (r) => <span className="font-mono">{r.phone}</span> },
          { key: 'roles', header: 'Roles', render: (r) => r.roles.join(', ') },
          {
            key: 'act',
            header: 'Status',
            render: (r) => (
              <button
                type="button"
                onClick={() => toggleMut.mutate(r.id)}
                className={`min-h-[36px] px-3 rounded border text-xs font-semibold ${
                  r.is_active ? 'border-emerald-200 text-emerald-700 bg-emerald-50' : 'border-red-200 text-red-700 bg-red-50'
                }`}
              >
                {r.is_active ? 'Active (Disable)' : 'Disabled (Enable)'}
              </button>
            ),
          },
        ]}
      />

      <div>
        <h2 className="text-base font-bold text-slate-900 mb-2">Recent Audit Events</h2>
        <ResponsiveList
          data={logs}
          rowKey={(r) => r.id}
          columns={[
            { key: 'time', header: 'Time (Dhaka)', render: (r) => <span className="font-mono tabular-nums">{formatDhakaTime(r.created_at)}</span> },
            { key: 'act', header: 'Action', render: (r) => <span className="font-mono text-xs font-semibold">{r.action}</span> },
            { key: 'ent', header: 'Entity', render: (r) => `${r.entity_type} ${r.entity_id ?? ''}` },
            { key: 'rsn', header: 'Reason', render: (r) => r.reason ?? '—' },
          ]}
        />
      </div>
    </div>
  )
}
