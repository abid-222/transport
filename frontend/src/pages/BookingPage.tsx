import { lazy, Suspense, useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { SeatMap2D, SeatNode } from '../components/SeatMap2D'
import { PageHeader, Panel, StatusBadge } from '../components/ui'
import { en } from '../i18n/en'
import { apiFetch, formatBDT, formatDhakaTime } from '../lib/api'

const BusSeatScene3D = lazy(() => import('../components/BusSeatScene3D'))

interface TripItem {
  id: string
  route_id: string
  bus_id: string | null
  service_date: string
  departure_utc: string
  status: string
}

function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas')
    return !!(window.WebGLRenderingContext && (canvas.getContext('webgl') || canvas.getContext('webgl2')))
  } catch {
    return false
  }
}

export function BookingPage() {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [selectedTripId, setSelectedTripId] = useState('')
  const [fromStop, setFromStop] = useState(1)
  const [toStop, setToStop] = useState(2)
  const [view3D, setView3D] = useState(false)
  const [fallbackNote, setFallbackNote] = useState<string | null>(null)
  const [selectedSeats, setSelectedSeats] = useState<string[]>([])
  const [passengerName, setPassengerName] = useState('')
  const [passengerPhone, setPassengerPhone] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('CASH')
  const [discountBdt, setDiscountBdt] = useState('0')
  const [err, setErr] = useState<string | null>(null)

  const { data: trips = [], isLoading: tripsLoading } = useQuery({
    queryKey: ['trips', 'booking'],
    queryFn: () => apiFetch<TripItem[]>('/schedules/trips'),
  })

  const { data: seatData, refetch: refetchSeats } = useQuery({
    queryKey: ['trip-seats', selectedTripId, fromStop, toStop],
    enabled: !!selectedTripId,
    queryFn: () =>
      apiFetch<{ trip_id: string; seats: SeatNode[] }>(
        `/bookings/trips/${selectedTripId}/seats?from_stop_seq=${fromStop}&to_stop_seq=${toStop}`,
      ),
  })

  // Live WebSocket updates across counters
  useEffect(() => {
    if (!selectedTripId) return
    const wsBase = import.meta.env.VITE_WS_BASE_URL || `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}/api/v1/ws`
    const ws = new WebSocket(`${wsBase}/trips/${selectedTripId}`)
    ws.onmessage = () => {
      void refetchSeats()
    }
    return () => ws.close()
  }, [selectedTripId, refetchSeats])

  const toggleSeat = (seat: SeatNode) => {
    setSelectedSeats((prev) =>
      prev.includes(seat.seat_id) ? prev.filter((id) => id !== seat.seat_id) : [...prev, seat.seat_id],
    )
  }

  const bookMut = useMutation({
    mutationFn: async (holdOnly: boolean) => {
      const hold = await apiFetch<{ booking_id: string; pnr_code: string; total_poisha: number }>(
        '/bookings/hold',
        {
          method: 'POST',
          body: JSON.stringify({
            trip_id: selectedTripId,
            seat_ids: selectedSeats,
            from_stop_seq: fromStop,
            to_stop_seq: toStop,
            passenger_name: passengerName,
            passenger_phone: passengerPhone,
            hold_type: holdOnly ? 'PHONE_HOLD' : 'HELD',
          }),
        },
      )
      if (holdOnly) return hold
      const discPoisha = Math.round((Number(discountBdt) || 0) * 100)
      return apiFetch<{
        booking_id: string
        pnr_code: string
        total_poisha: number
        qr_payload: Record<string, unknown>
        qr_signature: string
      }>(`/bookings/${hold.booking_id}/confirm`, {
        method: 'POST',
        body: JSON.stringify({
          discount_poisha: discPoisha,
          payment_provider: paymentMethod,
          idempotency_key: `pay-${hold.booking_id}`,
        }),
      })
    },
    onSuccess: (res) => {
      setSelectedSeats([])
      setErr(null)
      void qc.invalidateQueries({ queryKey: ['trip-seats', selectedTripId] })
      if ('qr_signature' in res) {
        navigate(`/booking/ticket/${res.pnr_code}`, { state: res })
      } else {
        setErr(`Phone hold created: PNR ${res.pnr_code}`)
      }
    },
    onError: (e: Error) => setErr(e.message),
  })

  const open3D = () => {
    if (!hasWebGL()) {
      setFallbackNote('WebGL not available on this device — using 2D seat map.')
      setView3D(false)
      return
    }
    setFallbackNote(null)
    setView3D(true)
  }

  const seats = seatData?.seats ?? []

  return (
    <div className="space-y-5">
      <PageHeader
        title={en.nav.booking}
        subtitle="Select a trip, choose stop segment, pick seats in 2D or 3D, and issue Ed25519 QR ticket."
        actions={
          <div className="inline-flex rounded-lg border border-stone-300 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setView3D(false)}
              className={`min-h-[40px] px-3.5 rounded-md text-xs font-semibold transition-colors ${
                !view3D ? 'bg-teal-700 text-white' : 'text-slate-700 hover:bg-stone-50'
              }`}
            >
              {en.booking.seatMap2D}
            </button>
            <button
              type="button"
              onClick={open3D}
              className={`min-h-[40px] px-3.5 rounded-md text-xs font-semibold transition-colors ${
                view3D ? 'bg-teal-700 text-white' : 'text-slate-700 hover:bg-stone-50'
              }`}
            >
              {en.booking.seatMap3D}
            </button>
          </div>
        }
      />

      {/* Trip cards */}
      {tripsLoading ? (
        <Panel className="p-4 text-sm text-slate-500">{en.common.loading}</Panel>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {trips.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setSelectedTripId(t.id)
                setSelectedSeats([])
              }}
              className={`text-left p-4 rounded-xl border transition-all min-h-[76px] ${
                selectedTripId === t.id
                  ? 'bg-teal-50/70 border-teal-700 ring-2 ring-teal-600/20'
                  : 'bg-white border-stone-200 hover:border-stone-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-slate-900 font-mono tabular-nums">
                  {formatDhakaTime(t.departure_utc)}
                </span>
                <StatusBadge label={t.status} tone={t.status === 'SCHEDULED' ? 'success' : 'neutral'} />
              </div>
              <div className="text-xs text-slate-500 mt-1.5 font-mono">{t.service_date}</div>
            </button>
          ))}
        </div>
      )}

      {selectedTripId && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-3 items-end">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">From Stop #</label>
                <input
                  type="number"
                  min={1}
                  value={fromStop}
                  onChange={(e) => setFromStop(Number(e.target.value))}
                  className="w-24 min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">To Stop #</label>
                <input
                  type="number"
                  min={fromStop + 1}
                  value={toStop}
                  onChange={(e) => setToStop(Number(e.target.value))}
                  className="w-24 min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm tabular-nums"
                />
              </div>
              {fallbackNote && <span className="text-xs text-amber-700">{fallbackNote}</span>}
            </div>

            {view3D ? (
              <Suspense
                fallback={
                  <div className="h-[360px] rounded-xl bg-slate-900 text-slate-200 flex items-center justify-center text-sm">
                    Loading 3D Bus Interior...
                  </div>
                }
              >
                <BusSeatScene3D
                  seats={seats}
                  selectedIds={selectedSeats}
                  farePoisha={50000}
                  segmentLabel={`Stop ${fromStop} → ${toStop}`}
                  onToggleSeat={toggleSeat}
                  onFallbackTo2D={(reason) => {
                    setFallbackNote(`Switched to 2D: ${reason}`)
                    setView3D(false)
                  }}
                />
              </Suspense>
            ) : (
              <SeatMap2D seats={seats} selectedIds={selectedSeats} onToggleSeat={toggleSeat} />
            )}
          </div>

          {/* Checkout panel */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 h-fit">
            <h2 className="font-bold text-slate-900">Passenger & Checkout</h2>
            <div className="text-xs text-slate-600">
              Selected seats: <span className="font-semibold text-slate-900">{selectedSeats.length}</span> · Est:{' '}
              <span className="font-semibold tabular-nums">{formatBDT(selectedSeats.length * 50000)}</span>
            </div>

            {err && (
              <div role="alert" className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                {err}
              </div>
            )}

            <input
              type="text"
              placeholder={en.booking.passengerName}
              value={passengerName}
              onChange={(e) => setPassengerName(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm"
            />
            <input
              type="tel"
              placeholder={en.booking.passengerPhone}
              value={passengerPhone}
              onChange={(e) => setPassengerPhone(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white text-sm"
              >
                <option value="CASH">Cash</option>
                <option value="BKASH">bKash</option>
                <option value="NAGAD">Nagad</option>
                <option value="CARD">Card</option>
              </select>
              <input
                type="number"
                min={0}
                placeholder="Discount (BDT)"
                value={discountBdt}
                onChange={(e) => setDiscountBdt(e.target.value)}
                className="min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm tabular-nums"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                disabled={selectedSeats.length === 0 || !passengerName || !passengerPhone || bookMut.isPending}
                onClick={() => bookMut.mutate(true)}
                className="min-h-[44px] rounded-lg border border-slate-300 text-slate-800 text-sm font-semibold disabled:opacity-50"
              >
                {en.booking.phoneHold}
              </button>
              <button
                type="button"
                disabled={selectedSeats.length === 0 || !passengerName || !passengerPhone || bookMut.isPending}
                onClick={() => bookMut.mutate(false)}
                className="min-h-[44px] rounded-lg bg-teal-700 text-white text-sm font-semibold disabled:opacity-50"
              >
                {en.booking.confirmSale}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
