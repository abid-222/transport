import { useQuery } from '@tanstack/react-query'
import { ResponsiveList } from '../components/ResponsiveList'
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
  const { data: users = [], isLoading } = useQuery({
    queryKey: ['admin-users'],
    queryFn: () => apiFetch<UserItem[]>('/admin/users'),
  })
  const { data: logs = [] } = useQuery({
    queryKey: ['admin-audit'],
    queryFn: () => apiFetch<AuditItem[]>('/admin/audit-logs?limit=50'),
  })

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Users, Roles & Audit Log</h1>
        <p className="text-sm text-slate-600">Manage staff accounts and review security/money audit trails.</p>
      </div>

      <ResponsiveList
        data={users}
        rowKey={(r) => r.id}
        loading={isLoading}
        columns={[
          { key: 'name', header: 'Name', render: (r) => r.full_name },
          { key: 'email', header: 'Email', render: (r) => r.email },
          { key: 'phone', header: 'Phone', render: (r) => <span className="font-mono">{r.phone}</span> },
          { key: 'roles', header: 'Roles', render: (r) => r.roles.join(', ') },
        ]}
      />

      <div>
        <h2 className="text-base font-bold text-slate-900 mb-2">Recent Audit Events</h2>
        <ResponsiveList
          data={logs}
          rowKey={(r) => r.id}
          columns={[
            { key: 'time', header: 'Time (Dhaka)', render: (r) => <span className="tabular-nums">{formatDhakaTime(r.created_at)}</span> },
            { key: 'act', header: 'Action', render: (r) => <span className="font-mono text-xs">{r.action}</span> },
            { key: 'ent', header: 'Entity', render: (r) => `${r.entity_type} ${r.entity_id ?? ''}` },
            { key: 'rsn', header: 'Reason', render: (r) => r.reason ?? '—' },
          ]}
        />
      </div>
    </div>
  )
}
