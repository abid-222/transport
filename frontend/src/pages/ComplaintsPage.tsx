import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ResponsiveList } from '../components/ResponsiveList'
import { PageHeader, Panel, StatusBadge } from '../components/ui'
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
  const [category, setCategory] = useState('DELAY')
  const [paxName, setPaxName] = useState('')
  const [paxPhone, setPaxPhone] = useState('')
  const [desc, setDesc] = useState('')

  const { data = [], isLoading, error } = useQuery({
    queryKey: ['complaints'],
    queryFn: () => apiFetch<ComplaintItem[]>('/support/complaints'),
  })

  const createMut = useMutation({
    mutationFn: () =>
      apiFetch('/support/complaints', {
        method: 'POST',
        body: JSON.stringify({ category, passenger_name: paxName, passenger_phone: paxPhone, description: desc }),
      }),
    onSuccess: () => {
      setPaxName('')
      setPaxPhone('')
      setDesc('')
      void qc.invalidateQueries({ queryKey: ['complaints'] })
    },
  })

  const escMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/support/complaints/${id}/escalate`, { method: 'POST' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['complaints'] }),
  })

  return (
    <div className="space-y-5">
      <PageHeader title="Passenger Complaints & SLA" subtitle="24h first-response SLA, 7-day resolution SLA, and escalation." />

      <Panel className="p-4 grid grid-cols-1 sm:grid-cols-5 gap-3">
        <select value={category} onChange={(e) => setCategory(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
          <option value="DELAY">Delay</option>
          <option value="AC_FAILURE">AC Failure</option>
          <option value="STAFF_BEHAVIOR">Staff Behavior</option>
          <option value="REFUND">Refund Issue</option>
        </select>
        <input placeholder="Passenger Name" value={paxName} onChange={(e) => setPaxName(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
        <input placeholder="Phone" value={paxPhone} onChange={(e) => setPaxPhone(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm font-mono" />
        <input placeholder="Description" value={desc} onChange={(e) => setDesc(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
        <button
          type="button"
          disabled={!paxName || !paxPhone || !desc || createMut.isPending}
          onClick={() => createMut.mutate()}
          className="min-h-[44px] rounded-lg bg-teal-700 text-white text-sm font-semibold disabled:opacity-50"
        >
          Log Complaint
        </button>
      </Panel>

      <ResponsiveList
        data={data}
        rowKey={(r) => r.id}
        loading={isLoading}
        error={error instanceof Error ? error.message : null}
        columns={[
          { key: 'tkt', header: 'Ticket', render: (r) => <span className="font-mono font-semibold">{r.ticket_no}</span> },
          { key: 'cat', header: 'Category', render: (r) => r.category },
          { key: 'pax', header: 'Passenger', render: (r) => r.passenger_name },
          { key: 'sla', header: 'Resolution Due', render: (r) => <span className="font-mono tabular-nums">{formatDhakaTime(r.resolution_due_at)}</span> },
          { key: 'st', header: 'Status', render: (r) => <StatusBadge label={r.status} tone={r.status === 'ESCALATED' ? 'danger' : 'warning'} /> },
          {
            key: 'act',
            header: 'Action',
            render: (r) => (
              <button
                type="button"
                onClick={() => escMut.mutate(r.id)}
                disabled={r.status === 'ESCALATED'}
                className="min-h-[36px] px-3 rounded border border-stone-300 text-xs font-medium disabled:opacity-40"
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
