import { lazy, Suspense, useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { MapStopPoint, RouteMap } from '../components/RouteMap'
import { SeatMap2D, SeatNode } from '../components/SeatMap2D'
import { PageHeader, Panel, StatusBadge } from '../components/ui'
import { useToast } from '../components/Toast'
import { en } from '../i18n/en'
import { apiFetch, formatBDT, formatDhakaTime } from '../lib/api'

const BusSeatScene3D = lazy(() => import('../components/BusSeatScene3D'))

interface StopInfo extends MapStopPoint {
  terminal_id: string
}

interface TripItem {
  id: string
  route_id: string
  route_code: string
  route_name: string
  bus_type_name: string
  bus_class: string
  bus_id: string | null
  bus_registration_no: string | null
  stops: StopInfo[]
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
  const { notify } = useToast()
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

  const selectedTrip = trips.find((t) => t.id === selectedTripId) ?? null

  const { data: seatData, isLoading: seatsLoading, error: seatsError, refetch: refetchSeats } = useQuery({
    queryKey: ['trip-seats', selectedTripId, fromStop, toStop],
    enabled: !!selectedTripId,
    queryFn: () =>
      apiFetch<{ trip_id: string; fare_poisha: number; seats: SeatNode[] }>(
        `/bookings/trips/${selectedTripId}/seats?from_stop_seq=${fromStop}&to_stop_seq=${toStop}`,
      ),
  })

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedSeats([])
      if (e.altKey && e.key === '2') setView3D(false)
      if (e.altKey && e.key === '3') open3D()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (!selectedTripId) return
    const wsBase =
      import.meta.env.VITE_WS_BASE_URL ||
      `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}/api/v1/ws`
    const ws = new WebSocket(`${wsBase}/trips/${selectedTripId}`)
    ws.onmessage = () => {
      void refetchSeats()
    }
    return () => ws.close()
  }, [selectedTripId, refetchSeats])

  const selectTrip = (t: TripItem) => {
    setSelectedTripId(t.id)
    setSelectedSeats([])
    setErr(null)
    if (t.stops && t.stops.length >= 2) {
      setFromStop(t.stops[0].sequence_no)
      setToStop(t.stops[t.stops.length - 1].sequence_no)
    } else {
      setFromStop(1)
      setToStop(2)
    }
  }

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
        notify(`Ticket confirmed! PNR ${res.pnr_code}`)
        navigate(`/booking/ticket/${res.pnr_code}`, { state: res })
      } else {
        notify(`Phone hold created: PNR ${res.pnr_code}`)
        setErr(`Phone hold created: PNR ${res.pnr_code}`)
      }
    },
    onError: (e: Error) => {
      setErr(e.message)
      notify(e.message, 'error')
    },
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
  const unitFare = seatData?.fare_poisha ?? 50000
  const fromName = selectedTrip?.stops?.find((s) => s.sequence_no === fromStop)?.city || `Stop ${fromStop}`
  const toName = selectedTrip?.stops?.find((s) => s.sequence_no === toStop)?.city || `Stop ${toStop}`

  return (
    <div className="space-y-5">
      <PageHeader
        title={en.nav.booking}
        subtitle="Select a trip, choose boarding & drop-off stops, pick seats in 2D or 3D, and issue Ed25519 QR ticket."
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

      {tripsLoading ? (
        <Panel className="p-4 text-sm text-slate-500">{en.common.loading}</Panel>
      ) : trips.length === 0 ? (
        <Panel className="p-6 text-sm text-slate-500 text-center">No scheduled trips available.</Panel>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {trips.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => selectTrip(t)}
              className={`text-left p-4 rounded-xl border transition-all min-h-[88px] ${
                selectedTripId === t.id
                  ? 'bg-teal-50/70 border-teal-700 ring-2 ring-teal-600/20'
                  : 'bg-white border-stone-200 hover:border-stone-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-slate-900 truncate">{t.route_name}</span>
                <StatusBadge label={t.bus_class} tone="info" />
              </div>
              <div className="text-xs text-slate-600 mt-1 truncate">{t.bus_type_name}</div>
              <div className="flex items-center justify-between mt-2 text-xs text-slate-500 font-mono tabular-nums">
                <span>{formatDhakaTime(t.departure_utc)}</span>
                <span>{t.bus_registration_no ?? t.status}</span>
              </div>
            </button>
          ))}
        </div>
      )}

      {selectedTrip && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-4">
            <Panel className="p-4 flex flex-wrap gap-3 items-end">
              <div className="flex-1 min-w-[140px]">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Boarding Stop</label>
                {selectedTrip.stops.length >= 2 ? (
                  <select
                    value={fromStop}
                    onChange={(e) => setFromStop(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm"
                  >
                    {selectedTrip.stops.slice(0, -1).map((s) => (
                      <option key={s.sequence_no} value={s.sequence_no}>
                        {s.sequence_no}. {s.city} ({s.terminal_name})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="number"
                    min={1}
                    value={fromStop}
                    onChange={(e) => setFromStop(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm"
                  />
                )}
              </div>
              <div className="flex-1 min-w-[140px]">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Drop-off Stop</label>
                {selectedTrip.stops.length >= 2 ? (
                  <select
                    value={toStop}
                    onChange={(e) => setToStop(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm"
                  >
                    {selectedTrip.stops
                      .filter((s) => s.sequence_no > fromStop)
                      .map((s) => (
                        <option key={s.sequence_no} value={s.sequence_no}>
                          {s.sequence_no}. {s.city} ({s.terminal_name})
                        </option>
                      ))}
                  </select>
                ) : (
                  <input
                    type="number"
                    min={fromStop + 1}
                    value={toStop}
                    onChange={(e) => setToStop(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm"
                  />
                )}
              </div>
              <div className="text-right">
                <div className="text-[11px] font-semibold text-slate-500 uppercase">Seat Fare</div>
                <div className="text-lg font-extrabold text-teal-800 font-mono tabular-nums">{formatBDT(unitFare)}</div>
              </div>
              {fallbackNote && <span className="w-full text-xs text-amber-700">{fallbackNote}</span>}
            </Panel>

            {seatsLoading ? (
              <Panel className="p-8 text-center text-sm text-slate-500">Loading seat map...</Panel>
            ) : seatsError ? (
              <div role="alert" className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
                Failed to load seats: {seatsError instanceof Error ? seatsError.message : 'Error'}
              </div>
            ) : view3D ? (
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
                  farePoisha={unitFare}
                  segmentLabel={`${fromName} → ${toName}`}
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

            {selectedTrip.stops.length > 0 && (
              <Panel className="p-3 space-y-2">
                <div className="text-xs font-bold text-slate-700">Live Route Map ({selectedTrip.route_name})</div>
                <RouteMap stops={selectedTrip.stops} heightClass="h-56" />
              </Panel>
            )}
          </div>

          <Panel className="p-4 space-y-3 h-fit">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-slate-900">Passenger & Checkout</h2>
              {selectedSeats.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedSeats([])}
                  className="text-xs font-semibold text-red-600 hover:underline"
                >
                  Clear ({selectedSeats.length})
                </button>
              )}
            </div>
            <div className="text-xs text-slate-600 space-y-1 bg-stone-50 p-3 rounded-lg border border-stone-200">
              <div>
                Route: <span className="font-semibold text-slate-900">{selectedTrip.route_name}</span>
              </div>
              <div>
                Selected seats: <span className="font-semibold text-slate-900">{selectedSeats.length}</span> · Total:{' '}
                <span className="font-bold font-mono tabular-nums text-teal-800">
                  {formatBDT(Math.max(0, selectedSeats.length * unitFare - Math.round((Number(discountBdt) || 0) * 100)))}
                </span>
              </div>
            </div>

            {err && (
              <div role="alert" className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                {err}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Passenger Name</label>
              <input
                type="text"
                placeholder={en.booking.passengerName}
                value={passengerName}
                onChange={(e) => setPassengerName(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Passenger Phone</label>
              <input
                type="tel"
                placeholder={en.booking.passengerPhone}
                value={passengerPhone}
                onChange={(e) => setPassengerPhone(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm font-mono"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Payment</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm"
                >
                  <option value="CASH">Cash</option>
                  <option value="BKASH">bKash</option>
                  <option value="NAGAD">Nagad</option>
                  <option value="CARD">Card</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Discount (BDT)</label>
                <input
                  type="number"
                  min={0}
                  placeholder="0"
                  value={discountBdt}
                  onChange={(e) => setDiscountBdt(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                disabled={selectedSeats.length === 0 || !passengerName || !passengerPhone || bookMut.isPending}
                onClick={() => bookMut.mutate(true)}
                className="min-h-[44px] rounded-lg border border-stone-300 text-slate-800 text-sm font-semibold disabled:opacity-50"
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
          </Panel>
        </div>
      )}
    </div>
  )
}
