import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { apiFetch, formatBDT } from '../lib/api'

export function BookingManagePage() {
  const [bookingId, setBookingId] = useState('')
  const [reasonType, setReasonType] = useState('PASSENGER_CANCEL')
  const [downgradeDiff, setDowngradeDiff] = useState('0')
  const [result, setResult] = useState<string | null>(null)

  const refundMut = useMutation({
    mutationFn: () =>
      apiFetch<{ refund_poisha: number; retained_fee_poisha: number; booking_status: string }>(
        '/finance/refunds',
        {
          method: 'POST',
          body: JSON.stringify({
            booking_id: bookingId.trim(),
            reason_type: reasonType,
            downgrade_diff_poisha: Math.round((Number(downgradeDiff) || 0) * 100),
          }),
        },
      ),
    onSuccess: (r) =>
      setResult(
        `Processed: Refund ${formatBDT(r.refund_poisha)} · Retained Fee ${formatBDT(r.retained_fee_poisha)} · Status: ${r.booking_status}`,
      ),
    onError: (e: Error) => setResult(`Error: ${e.message}`),
  })

  return (
    <div className="space-y-5 max-w-xl">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Cancellations & Refunds</h1>
        <p className="text-sm text-slate-600">
          24h+ (90%), 12-24h (75%), 6-12h (50%), &lt;6h (0%). Company cancel, merge, or 3h+ delay = 100%.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <input
          type="text"
          placeholder="Booking UUID"
          value={bookingId}
          onChange={(e) => setBookingId(e.target.value)}
          className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm font-mono"
        />
        <select
          value={reasonType}
          onChange={(e) => setReasonType(e.target.value)}
          className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white text-sm"
        >
          <option value="PASSENGER_CANCEL">Passenger Cancel</option>
          <option value="COMPANY_CANCEL">Company Cancel (100%)</option>
          <option value="MERGE">Trip Merge (100%)</option>
          <option value="DELAY_3H">Breakdown Delay &gt;3h (100%)</option>
          <option value="DOWNGRADE">Bus Class Downgrade (Diff)</option>
        </select>
        {reasonType === 'DOWNGRADE' && (
          <input
            type="number"
            min={0}
            placeholder="Fare difference (BDT)"
            value={downgradeDiff}
            onChange={(e) => setDowngradeDiff(e.target.value)}
            className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm tabular-nums"
          />
        )}
        <button
          type="button"
          disabled={!bookingId || refundMut.isPending}
          onClick={() => refundMut.mutate()}
          className="w-full min-h-[44px] rounded-lg bg-teal-700 text-white text-sm font-semibold disabled:opacity-50"
        >
          Process Cancellation / Refund
        </button>
        {result && <div className="p-3 rounded-lg bg-slate-100 text-sm text-slate-800">{result}</div>}
      </div>
    </div>
  )
}
