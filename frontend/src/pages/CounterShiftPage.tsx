import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { apiFetch, formatBDT } from '../lib/api'
import { useAuth } from '../lib/auth'

export function CounterShiftPage() {
  const { user } = useAuth()
  const [shiftId, setShiftId] = useState('')
  const [openingBdt, setOpeningBdt] = useState('5000')
  const [actualBdt, setActualBdt] = useState('5000')
  const [explanation, setExplanation] = useState('')
  const [msg, setMsg] = useState<string | null>(null)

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
    },
    onError: (e: Error) => setMsg(`Error: ${e.message}`),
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
    onSuccess: (r) =>
      setMsg(
        `Closed (${r.status}). Expected ${formatBDT(r.expected_cash_poisha)}, Actual ${formatBDT(r.actual_cash_poisha)}${
          r.discrepancy_id ? ` · Discrepancy Ticket: ${r.discrepancy_id}` : ''
        }`,
      ),
    onError: (e: Error) => setMsg(`Error: ${e.message}`),
  })

  return (
    <div className="space-y-5 max-w-xl">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Counter Shift & Cash Close</h1>
        <p className="text-sm text-slate-600">Expected = opening + cash sales - cash refunds - approved petty cash.</p>
      </div>

      {msg && <div className="p-3 rounded-lg bg-slate-100 border border-slate-200 text-sm text-slate-800">{msg}</div>}

      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <h2 className="font-semibold text-sm">Open Shift</h2>
        <input
          type="number"
          value={openingBdt}
          onChange={(e) => setOpeningBdt(e.target.value)}
          placeholder="Opening Cash (BDT)"
          className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm tabular-nums"
        />
        <button
          type="button"
          disabled={!user?.counter_id || openMut.isPending}
          onClick={() => openMut.mutate()}
          className="w-full min-h-[44px] rounded-lg bg-teal-700 text-white text-sm font-semibold disabled:opacity-50"
        >
          Open Counter Shift
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <h2 className="font-semibold text-sm">Close Shift</h2>
        <input
          type="text"
          value={shiftId}
          onChange={(e) => setShiftId(e.target.value)}
          placeholder="Shift UUID"
          className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm font-mono"
        />
        <input
          type="number"
          value={actualBdt}
          onChange={(e) => setActualBdt(e.target.value)}
          placeholder="Actual Cash Counted (BDT)"
          className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm tabular-nums"
        />
        <input
          type="text"
          value={explanation}
          onChange={(e) => setExplanation(e.target.value)}
          placeholder="Discrepancy note (if any)"
          className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm"
        />
        <button
          type="button"
          disabled={!shiftId || closeMut.isPending}
          onClick={() => closeMut.mutate()}
          className="w-full min-h-[44px] rounded-lg bg-slate-900 text-white text-sm font-semibold disabled:opacity-50"
        >
          Submit Shift Close
        </button>
      </div>
    </div>
  )
}
