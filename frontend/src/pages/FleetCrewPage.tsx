import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ResponsiveList } from '../components/ResponsiveList'
import { useToast } from '../components/Toast'
import { PageHeader, Panel, StatusBadge } from '../components/ui'
import { apiFetch, formatDhakaTime } from '../lib/api'

interface CrewMember { id: string; full_name: string; phone: string; crew_role: string; licence_no: string | null; licence_valid_to: string | null; rest_until: string | null }
interface LeaveItem { id: string; crew_id: string; leave_from: string; leave_to: string; reason: string }

function licenceBadge(validTo: string | null, role: string): { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral' } {
  if (role !== 'DRIVER') return { label: 'N/A', tone: 'neutral' }
  if (!validTo) return { label: 'MISSING', tone: 'danger' }
  const days = Math.ceil((new Date(validTo).getTime() - Date.now()) / 86400000)
  if (days < 0) return { label: 'EXPIRED', tone: 'danger' }
  if (days <= 30) return { label: `${days}d left`, tone: 'warning' }
  return { label: validTo, tone: 'success' }
}

export function FleetCrewPage() {
  const qc = useQueryClient()
  const { notify } = useToast()
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [role, setRole] = useState('DRIVER')
  const [licNo, setLicNo] = useState('')
  const [licValid, setLicValid] = useState('2028-12-31')
  const [leaveCrewId, setLeaveCrewId] = useState('')
  const [leaveFrom, setLeaveFrom] = useState('2026-12-31')
  const [leaveTo, setLeaveTo] = useState('2027-01-02')
  const [leaveReason, setLeaveReason] = useState('')

  const { data = [], isLoading, error } = useQuery({ queryKey: ['crew'], queryFn: () => apiFetch<CrewMember[]>('/fleet/crew') })
  const { data: leaves = [] } = useQuery({ queryKey: ['crew-leaves'], queryFn: () => apiFetch<LeaveItem[]>('/fleet/crew-leaves') })

  const createMut = useMutation({
    mutationFn: () => apiFetch('/fleet/crew', { method: 'POST', body: JSON.stringify({ full_name: fullName, phone, crew_role: role, licence_no: licNo || null, licence_valid_to: role === 'DRIVER' ? licValid : null, base_salary_poisha: 2500000 }) }),
    onSuccess: () => { setFullName(''); setPhone(''); setLicNo(''); notify('Crew member added'); void qc.invalidateQueries({ queryKey: ['crew'] }) },
    onError: (e: Error) => notify(e.message, 'error'),
  })
  const deleteMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/fleet/crew/${id}`, { method: 'DELETE' }),
    onSuccess: () => { notify('Crew member removed'); void qc.invalidateQueries({ queryKey: ['crew'] }) },
    onError: (e: Error) => notify(e.message, 'error'),
  })
  const leaveMut = useMutation({
    mutationFn: () => apiFetch('/fleet/crew-leaves', { method: 'POST', body: JSON.stringify({ crew_id: leaveCrewId, leave_from: leaveFrom, leave_to: leaveTo, reason: leaveReason }) }),
    onSuccess: () => { setLeaveReason(''); notify('Leave approved'); void qc.invalidateQueries({ queryKey: ['crew-leaves'] }) },
    onError: (e: Error) => notify(e.message, 'error'),
  })

  return (
    <div className="space-y-6">
      <PageHeader title="Crew, Rest Roster & Leaves" subtitle="Drivers, supervisors, helpers, licence expiry alerts, rest-hour tracking, and leave management." />

      <Panel className="p-4 grid grid-cols-1 sm:grid-cols-6 gap-3">
        <input placeholder="Full Name" value={fullName} onChange={(e) => setFullName(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
        <input placeholder="Phone (017...)" value={phone} onChange={(e) => setPhone(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm font-mono" />
        <select value={role} onChange={(e) => setRole(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
          <option value="DRIVER">DRIVER</option>
          <option value="SUPERVISOR">SUPERVISOR</option>
          <option value="HELPER">HELPER</option>
        </select>
        <input placeholder="Licence No (for Driver)" value={licNo} onChange={(e) => setLicNo(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm font-mono" />
        <input type="date" value={licValid} onChange={(e) => setLicValid(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
        <button type="button" disabled={!fullName || !phone || createMut.isPending} onClick={() => createMut.mutate()} className="min-h-[44px] rounded-lg bg-teal-700 text-white text-sm font-semibold disabled:opacity-50">Add Crew</button>
      </Panel>

      <ResponsiveList
        data={data}
        rowKey={(r) => r.id}
        loading={isLoading}
        error={error instanceof Error ? error.message : null}
        columns={[
          { key: 'name', header: 'Name', render: (r) => <span className="font-semibold text-slate-900">{r.full_name}</span> },
          { key: 'role', header: 'Role', render: (r) => <StatusBadge label={r.crew_role} tone="info" /> },
          { key: 'phone', header: 'Phone', render: (r) => <span className="font-mono">{r.phone}</span> },
          {
            key: 'lic',
            header: 'Licence',
            render: (r) => {
              const b = licenceBadge(r.licence_valid_to, r.crew_role)
              return <StatusBadge label={b.label} tone={b.tone} />
            },
          },
          { key: 'rest', header: 'Rest Until', render: (r) => <span className="font-mono tabular-nums text-xs">{formatDhakaTime(r.rest_until)}</span> },
          { key: 'del', header: 'Remove', render: (r) => <button type="button" onClick={() => deleteMut.mutate(r.id)} className="min-h-[36px] px-3 rounded border border-red-200 text-red-700 text-xs font-semibold">Delete</button> },
        ]}
      />

      <div className="space-y-3">
        <h2 className="text-base font-bold text-slate-900">Crew Leaves ({leaves.length})</h2>
        <Panel className="p-4 grid grid-cols-1 sm:grid-cols-5 gap-3">
          <select value={leaveCrewId} onChange={(e) => setLeaveCrewId(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
            <option value="">Select Crew...</option>
            {data.map((c) => <option key={c.id} value={c.id}>{c.full_name} ({c.crew_role})</option>)}
          </select>
          <input type="date" value={leaveFrom} onChange={(e) => setLeaveFrom(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
          <input type="date" value={leaveTo} onChange={(e) => setLeaveTo(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
          <input placeholder="Leave Reason" value={leaveReason} onChange={(e) => setLeaveReason(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
          <button type="button" disabled={!leaveCrewId || !leaveReason || leaveMut.isPending} onClick={() => leaveMut.mutate()} className="min-h-[44px] rounded-lg bg-slate-900 text-white text-sm font-semibold disabled:opacity-50">Approve Leave</button>
        </Panel>

        <ResponsiveList
          data={leaves}
          rowKey={(r) => r.id}
          columns={[
            { key: 'crew', header: 'Crew Member', render: (r) => data.find((c) => c.id === r.crew_id)?.full_name ?? 'Crew' },
            { key: 'dates', header: 'Dates', render: (r) => <span className="font-mono tabular-nums">{r.leave_from} → {r.leave_to}</span> },
            { key: 'rsn', header: 'Reason', render: (r) => r.reason },
          ]}
        />
      </div>
    </div>
  )
}
