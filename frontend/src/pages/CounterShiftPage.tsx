import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FileUploadInput } from '../components/FileUploadInput'
import { ResponsiveList } from '../components/ResponsiveList'
import { PageHeader, Panel, StatusBadge } from '../components/ui'
import { apiFetch, formatBDT, formatDhakaTime } from '../lib/api'
import { useAuth } from '../lib/auth'

interface ShiftRow {
  id: string
  counter_id: string
  opened_at: string
  opening_cash_poisha: number
  expected_cash_poisha: number
  actual_cash_poisha: number | null
  status: string
}

interface PettyRow {
  id: string
  shift_id: string
  amount_poisha: number
  purpose: string
  status: string
}

export function CounterShiftPage() {
  const qc = useQueryClient()
  const { user, hasAnyRole } = useAuth()
  const [shiftId, setShiftId] = useState('')
  const [openingBdt, setOpeningBdt] = useState('5000')
  const [actualBdt, setActualBdt] = useState('5000')
  const [explanation, setExplanation] = useState('')
  const [pcBdt, setPcBdt] = useState('200')
  const [pcPurpose, setPcPurpose] = useState('')
  const [pcFileId, setPcFileId] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)

  const { data: shifts = [], isLoading } = useQuery({
    queryKey: ['counter-shifts'],
    queryFn: () => apiFetch<ShiftRow[]>('/finance/shifts'),
  })
  const { data: pettyList = [] } = useQuery({
    queryKey: ['petty-cash'],
    queryFn: () => apiFetch<PettyRow[]>('/finance/shifts/petty-cash'),
  })

  const openMut = useMutation({
    mutationFn: () =>
      apiFetch<{ shift_id: string }>('/finance/shifts/open', {
        method: 'POST',
        body: JSON.stringify({
          counter_id: user?.counter_id,
          opening_cash_poisha: Math.round((Number(openingBdt) || 0) * 100),
        }),
      }),
    onSuccess: (r) => {
      setShiftId(r.shift_id)
      setMsg(`Shift opened: ${r.shift_id}`)
      void qc.invalidateQueries({ queryKey: ['counter-shifts'] })
    },
    onError: (e: Error) => setMsg(`Error: ${e.message}`),
  })

  const pettyMut = useMutation({
    mutationFn: () =>
      apiFetch('/finance/shifts/petty-cash', {
        method: 'POST',
        body: JSON.stringify({
          shift_id: shiftId,
          amount_poisha: Math.round((Number(pcBdt) || 0) * 100),
          purpose: pcPurpose,
          receipt_file_id: pcFileId,
        }),
      }),
    onSuccess: () => {
      setPcPurpose('')
      setPcFileId(null)
      setMsg('Petty cash request submitted.')
      void qc.invalidateQueries({ queryKey: ['petty-cash'] })
    },
    onError: (e: Error) => setMsg(`Error: ${e.message}`),
  })

  const approvePettyMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/finance/shifts/petty-cash/${id}/approve`, { method: 'POST' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['petty-cash'] }),
  })

  const closeMut = useMutation({
    mutationFn: () =>
      apiFetch<{ expected_cash_poisha: number; actual_cash_poisha: number; discrepancy_id: string | null; status: string }>(
        `/finance/shifts/${shiftId}/close`,
        {
          method: 'POST',
          body: JSON.stringify({
            actual_cash_poisha: Math.round((Number(actualBdt) || 0) * 100),
            explanation,
          }),
        },
      ),
    onSuccess: (r) => {
      setMsg(
        `Closed (${r.status}). Expected ${formatBDT(r.expected_cash_poisha)}, Actual ${formatBDT(r.actual_cash_poisha)}${
          r.discrepancy_id ? ` · Discrepancy Ticket: ${r.discrepancy_id}` : ''
        }`,
      )
      void qc.invalidateQueries({ queryKey: ['counter-shifts'] })
    },
    onError: (e: Error) => setMsg(`Error: ${e.message}`),
  })

  const approveMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/finance/shifts/${id}/approve-close`, { method: 'POST' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['counter-shifts'] }),
  })

  return (
    <div className="space-y-6">
      <PageHeader
        title="Counter Shift, Petty Cash & Cash Close"
        subtitle="Expected = opening + cash sales - cash refunds - approved petty cash."
      />

      {msg && <div className="p-3 rounded-lg bg-stone-100 border border-stone-200 text-sm text-slate-800">{msg}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Panel className="p-4 space-y-3">
          <h2 className="font-semibold text-sm">1. Open Shift</h2>
          <input type="number" value={openingBdt} onChange={(e) => setOpeningBdt(e.target.value)} placeholder="Opening Cash (BDT)" className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm tabular-nums" />
          <button type="button" disabled={!user?.counter_id || openMut.isPending} onClick={() => openMut.mutate()} className="w-full min-h-[44px] rounded-lg bg-teal-700 text-white text-sm font-semibold disabled:opacity-50">
            {user?.counter_id ? 'Open Counter Shift' : 'No Counter Assigned to User'}
          </button>
        </Panel>

        <Panel className="p-4 space-y-3">
          <h2 className="font-semibold text-sm">2. Petty Cash Request</h2>
          <select value={shiftId} onChange={(e) => setShiftId(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
            <option value="">Select open shift...</option>
            {shifts.filter((s) => s.status === 'OPEN').map((s) => (
              <option key={s.id} value={s.id}>{formatDhakaTime(s.opened_at)}</option>
            ))}
          </select>
          <input type="number" value={pcBdt} onChange={(e) => setPcBdt(e.target.value)} placeholder="Amount (BDT)" className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm tabular-nums" />
          <input type="text" value={pcPurpose} onChange={(e) => setPcPurpose(e.target.value)} placeholder="Purpose (e.g. Terminal tea/print)" className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
          <FileUploadInput folder="petty-cash" onUploaded={setPcFileId} />
          <button type="button" disabled={!shiftId || !pcPurpose || pettyMut.isPending} onClick={() => pettyMut.mutate()} className="w-full min-h-[44px] rounded-lg bg-slate-800 text-white text-sm font-semibold disabled:opacity-50">
            Request Petty Cash
          </button>
        </Panel>

        <Panel className="p-4 space-y-3">
          <h2 className="font-semibold text-sm">3. Close Shift</h2>
          <input type="number" value={actualBdt} onChange={(e) => setActualBdt(e.target.value)} placeholder="Actual Cash Counted (BDT)" className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm tabular-nums" />
          <input type="text" value={explanation} onChange={(e) => setExplanation(e.target.value)} placeholder="Discrepancy note (if any)" className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
          <button type="button" disabled={!shiftId || closeMut.isPending} onClick={() => closeMut.mutate()} className="w-full min-h-[44px] rounded-lg bg-slate-900 text-white text-sm font-semibold disabled:opacity-50">
            Submit Shift Close
          </button>
        </Panel>
      </div>

      <ResponsiveList
        data={shifts}
        rowKey={(r) => r.id}
        loading={isLoading}
        columns={[
          { key: 'open', header: 'Opened', render: (r) => <span className="font-mono tabular-nums">{formatDhakaTime(r.opened_at)}</span> },
          { key: 'op', header: 'Opening', render: (r) => <span className="font-mono tabular-nums">{formatBDT(r.opening_cash_poisha)}</span> },
          { key: 'exp', header: 'Expected', render: (r) => <span className="font-mono tabular-nums">{formatBDT(r.expected_cash_poisha)}</span> },
          { key: 'act', header: 'Actual', render: (r) => <span className="font-mono tabular-nums">{r.actual_cash_poisha !== null ? formatBDT(r.actual_cash_poisha) : '—'}</span> },
          { key: 'st', header: 'Status', render: (r) => <StatusBadge label={r.status} tone={r.status === 'CLOSED' ? 'success' : 'warning'} /> },
          {
            key: 'mgr',
            header: 'Manager Lock',
            render: (r) =>
              r.status === 'PENDING_APPROVAL' && hasAnyRole('counter_manager', 'ops_manager', 'accounts') ? (
                <button type="button" onClick={() => approveMut.mutate(r.id)} className="min-h-[36px] px-3 rounded bg-teal-700 text-white text-xs font-semibold">
                  Approve & Lock
                </button>
              ) : (
                '—'
              ),
          },
        ]}
      />

      <div className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">Petty Cash Requests</h2>
        <ResponsiveList
          data={pettyList}
          rowKey={(r) => r.id}
          columns={[
            { key: 'purp', header: 'Purpose', render: (r) => r.purpose },
            { key: 'amt', header: 'Amount', render: (r) => <span className="font-mono tabular-nums">{formatBDT(r.amount_poisha)}</span> },
            { key: 'st', header: 'Status', render: (r) => <StatusBadge label={r.status} tone={r.status === 'APPROVED' ? 'success' : 'warning'} /> },
            {
              key: 'app',
              header: 'Approve',
              render: (r) =>
                r.status === 'PENDING' && hasAnyRole('counter_manager', 'ops_manager', 'accounts') ? (
                  <button type="button" onClick={() => approvePettyMut.mutate(r.id)} className="min-h-[36px] px-3 rounded bg-teal-700 text-white text-xs font-semibold">
                    Approve
                  </button>
                ) : (
                  '—'
                ),
            },
          ]}
        />
      </div>
    </div>
  )
}
