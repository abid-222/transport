import { useQuery } from '@tanstack/react-query'
import { ResponsiveList } from '../components/ResponsiveList'
import { apiFetch, formatDhakaTime } from '../lib/api'

interface CrewMember {
  id: string
  full_name: string
  phone: string
  crew_role: string
  licence_no: string | null
  licence_valid_to: string | null
  rest_until: string | null
  is_active: boolean
}

export function FleetCrewPage() {
  const { data = [], isLoading, error } = useQuery({
    queryKey: ['crew'],
    queryFn: () => apiFetch<CrewMember[]>('/fleet/crew'),
  })

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Crew & Rest Roster</h1>
        <p className="text-sm text-slate-600">Drivers, supervisors, helpers, licence expiry, and rest-hour tracking.</p>
      </div>

      <ResponsiveList
        data={data}
        rowKey={(r) => r.id}
        loading={isLoading}
        error={error instanceof Error ? error.message : null}
        columns={[
          { key: 'name', header: 'Name', render: (r) => r.full_name },
          { key: 'role', header: 'Role', render: (r) => r.crew_role },
          { key: 'phone', header: 'Phone', render: (r) => <span className="font-mono">{r.phone}</span> },
          { key: 'lic', header: 'Licence Expiry', render: (r) => <span className="tabular-nums">{r.licence_valid_to ?? '—'}</span> },
          { key: 'rest', header: 'Rest Until', render: (r) => <span className="tabular-nums">{formatDhakaTime(r.rest_until)}</span> },
        ]}
      />
    </div>
  )
}
