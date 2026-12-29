import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ResponsiveList } from '../components/ResponsiveList'
import { PageHeader, Panel, StatusBadge } from '../components/ui'
import { apiFetch, formatBDT } from '../lib/api'

interface BookingRow {
  id: string
  pnr_code: string
  route_name: string
  passenger_name: string
  passenger_phone: string
  status: string
  total_poisha: number
}

export function BookingManagePage() {
  const qc = useQueryClient()
  const [bookingId, setBookingId] = useState('')
  const [reasonType, setReasonType] = useState('PASSENGER_CANCEL')
  const [downgradeDiff, setDowngradeDiff] = useState('0')
  const [result, setResult] = useState<string | null>(null)

  const { data: bookings = [], isLoading } = useQuery({
    queryKey: ['bookings-list'],
    queryFn: () => apiFetch<BookingRow[]>('/bookings'),
  })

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
    onSuccess: (r) => {
      setResult(
        `Processed: Refund ${formatBDT(r.refund_poisha)} · Retained Fee ${formatBDT(r.retained_fee_poisha)} · Status: ${r.booking_status}`,
      )
      void qc.invalidateQueries({ queryKey: ['bookings-list'] })
    },
    onError: (e: Error) => setResult(`Error: ${e.message}`),
  })

  return (
    <div className="space-y-5">
      <PageHeader
        title="Cancellations & Refunds"
        subtitle="24h+ (90%), 12-24h (75%), 6-12h (50%), <6h (0%). Company cancel, merge, or 3h+ delay = 100%."
      />

      <Panel className="p-4 space-y-3 max-w-xl">
        <select
          value={bookingId}
          onChange={(e) => setBookingId(e.target.value)}
          className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm"
        >
          <option value="">Select booking by PNR...</option>
          {bookings.map((b) => (
            <option key={b.id} value={b.id}>
              {b.pnr_code} · {b.passenger_name} ({b.route_name}) — {formatBDT(b.total_poisha)} [{b.status}]
            </option>
          ))}
        </select>
        <select
          value={reasonType}
          onChange={(e) => setReasonType(e.target.value)}
          className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm"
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
            className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm tabular-nums"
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
        {result && <div className="p-3 rounded-lg bg-stone-100 text-sm text-slate-800">{result}</div>}
      </Panel>

      <ResponsiveList
        data={bookings}
        rowKey={(r) => r.id}
        loading={isLoading}
        onRowClick={(r) => setBookingId(r.id)}
        columns={[
          { key: 'pnr', header: 'PNR', render: (r) => <span className="font-mono font-bold">{r.pnr_code}</span> },
          { key: 'rt', header: 'Route', render: (r) => r.route_name },
          { key: 'pax', header: 'Passenger', render: (r) => `${r.passenger_name} (${r.passenger_phone})` },
          { key: 'tot', header: 'Total', render: (r) => <span className="font-mono tabular-nums">{formatBDT(r.total_poisha)}</span> },
          { key: 'st', header: 'Status', render: (r) => <StatusBadge label={r.status} tone={r.status === 'CONFIRMED' ? 'success' : 'neutral'} /> },
        ]}
      />
    </div>
  )
}
