import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ResponsiveList } from '../components/ResponsiveList'
import { apiFetch, formatDhakaTime } from '../lib/api'

interface ComplaintItem {
  id: string
  ticket_no: string
  category: string
  passenger_name: string
  status: string
  first_response_due_at: string
  resolution_due_at: string
}

export function ComplaintsPage() {
  const qc = useQueryClient()
  const { data = [], isLoading, error } = useQuery({
    queryKey: ['complaints'],
    queryFn: () => apiFetch<ComplaintItem[]>('/support/complaints'),
  })

  const escMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/support/complaints/${id}/escalate`, { method: 'POST' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['complaints'] }),
  })

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Passenger Complaints & SLA</h1>
        <p className="text-sm text-slate-600">24h first-response SLA, 7-day resolution SLA, and escalation.</p>
      </div>
      <ResponsiveList
        data={data}
        rowKey={(r) => r.id}
        loading={isLoading}
        error={error instanceof Error ? error.message : null}
        columns={[
          { key: 'tkt', header: 'Ticket', render: (r) => <span className="font-mono font-semibold">{r.ticket_no}</span> },
          { key: 'cat', header: 'Category', render: (r) => r.category },
          { key: 'pax', header: 'Passenger', render: (r) => r.passenger_name },
          { key: 'sla', header: 'Resolution Due', render: (r) => <span className="tabular-nums">{formatDhakaTime(r.resolution_due_at)}</span> },
          { key: 'st', header: 'Status', render: (r) => r.status },
          {
            key: 'act',
            header: 'Action',
            render: (r) => (
              <button
                type="button"
                onClick={() => escMut.mutate(r.id)}
                disabled={r.status === 'ESCALATED'}
                className="min-h-[36px] px-3 rounded border border-slate-300 text-xs font-medium disabled:opacity-40"
              >
                Escalate
              </button>
            ),
          },
        ]}
      />
    </div>
  )
}
