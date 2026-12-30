import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, Clock, Flame, MapPin, Search, Sparkles, Ticket, X } from 'lucide-react'
import { DatePicker3D } from '../components/DatePicker3D'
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
  trip_kind?: string
  status: string
  total_seats?: number
  booked_seats?: number
  occupancy_pct?: number
  omit_probability?: number
  omit_risk_label?: 'HIGH' | 'MEDIUM' | 'LOW'
}

function getMinutesUntil(iso: string): number {
  const ts = new Date(iso).getTime()
  return Math.round((ts - Date.now()) / 60000)
}

function formatCountdown(mins: number): string {
  if (mins < 0) return `${Math.abs(mins)}m ago`
  if (mins < 60) return `in ${mins}m`
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return `in ${h}h ${m}m`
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
  const [searchText, setSearchText] = useState('')
  const [filterFromCity, setFilterFromCity] = useState('')
  const [filterToCity, setFilterToCity] = useState('')
  const [filterClass, setFilterClass] = useState('ALL')
  const [filterDate, setFilterDate] = useState('')
  const [filterWindow, setFilterWindow] = useState<'LIVE_2H' | 'ALL' | 'NEXT_6H' | 'OMIT_RISK'>('LIVE_2H')
  const [tripFinderOpen, setTripFinderOpen] = useState(true)

  const { data: trips = [], isLoading: tripsLoading } = useQuery({
    queryKey: ['trips', 'booking', filterDate],
    queryFn: () => apiFetch<TripItem[]>(filterDate ? `/schedules/trips?service_date=${filterDate}` : '/schedules/trips'),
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
    setTripFinderOpen(false)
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

  const allCities = useMemo(() => {
    const set = new Set<string>()
    trips.forEach((t) => t.stops?.forEach((s) => s.city && set.add(s.city)))
    return Array.from(set).sort()
  }, [trips])

  const liveUrgentTrips = useMemo(() => {
    const upcoming = trips
      .filter((t) => t.status === 'SCHEDULED')
      .map((t) => ({ trip: t, mins: getMinutesUntil(t.departure_utc) }))
      .filter((x) => x.mins >= -15 && x.mins <= 120)
      .sort((a, b) => a.mins - b.mins)
    if (upcoming.length > 0) return upcoming.slice(0, 6)
    return trips
      .filter((t) => t.status === 'SCHEDULED')
      .map((t) => ({ trip: t, mins: getMinutesUntil(t.departure_utc) }))
      .filter((x) => x.mins >= 0)
      .sort((a, b) => a.mins - b.mins)
      .slice(0, 3)
  }, [trips])

  const isSearching = Boolean(
    searchText.trim() || filterFromCity || filterToCity || filterClass !== 'ALL' || filterDate || filterWindow !== 'LIVE_2H',
  )

  const filteredTrips = useMemo(() => {
    const q = searchText.trim().toLowerCase()
    return trips.filter((t) => {
      if (filterDate && t.service_date !== filterDate) return false
      if (filterClass !== 'ALL' && t.bus_class !== filterClass) return false
      if (filterFromCity) {
        const fromIdx = t.stops.findIndex((s) => s.city === filterFromCity)
        if (fromIdx === -1 || fromIdx === t.stops.length - 1) return false
      }
      if (filterToCity) {
        const fromIdx = filterFromCity ? t.stops.findIndex((s) => s.city === filterFromCity) : -1
        const toIdx = t.stops.findIndex((s) => s.city === filterToCity)
        if (toIdx === -1 || (fromIdx !== -1 && toIdx <= fromIdx)) return false
      }
      const mins = getMinutesUntil(t.departure_utc)
      if (filterWindow === 'LIVE_2H' && !q && !filterFromCity && !filterToCity && !filterDate && filterClass === 'ALL') {
        if (mins < -15 || mins > 120) return false
      }
      if (filterWindow === 'NEXT_6H' && (mins < -15 || mins > 360)) return false
      if (filterWindow === 'OMIT_RISK' && (t.omit_probability ?? 0) < 35) return false
      if (q) {
        const hay = `${t.route_name} ${t.route_code} ${t.bus_type_name} ${t.bus_registration_no ?? ''} ${t.service_date} ${formatDhakaTime(t.departure_utc)} ${t.stops.map((s) => s.city).join(' ')}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [trips, searchText, filterFromCity, filterToCity, filterClass, filterDate, filterWindow])

  return (
    <div className="space-y-5">
      <PageHeader
        title={en.nav.booking}
        subtitle="1. Pick live trip  ·  2. Select seats (2D/3D)  ·  3. Issue QR ticket"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {selectedTrip && (
              <button
                type="button"
                onClick={() => setTripFinderOpen((v) => !v)}
                className="min-h-[40px] px-3 rounded-lg border border-stone-300 bg-white text-xs font-semibold text-slate-700 hover:bg-stone-50 inline-flex items-center gap-1.5"
              >
                {tripFinderOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                {tripFinderOpen ? 'Hide Trip List' : 'Change Trip'}
              </button>
            )}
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
          </div>
        }
      />

      {/* Clerk 3-Step Workflow Bar */}
      <div className="grid grid-cols-3 gap-2">
        {[
          { step: '1. Trip', done: !!selectedTrip, active: !selectedTrip },
          { step: '2. Seats', done: selectedSeats.length > 0, active: !!selectedTrip && selectedSeats.length === 0 },
          { step: '3. Issue', done: false, active: selectedSeats.length > 0 },
        ].map((s) => (
          <div
            key={s.step}
            className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-between ${
              s.done
                ? 'bg-teal-50 border-teal-300 text-teal-800'
                : s.active
                  ? 'bg-white border-teal-600 text-slate-900 shadow-xs'
                  : 'bg-stone-100/70 border-stone-200 text-slate-500'
            }`}
          >
            <span>{s.step}</span>
            {s.done && <CheckCircle2 size={14} className="text-teal-700" />}
          </div>
        ))}
      </div>

      {/* Selected Trip Summary Banner (when trip list is collapsed) */}
      {selectedTrip && !tripFinderOpen && (
        <Panel className="p-3.5 bg-teal-50/50 border-teal-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-teal-700 text-white flex items-center justify-center shrink-0">
              <Ticket size={17} />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-slate-900 truncate flex items-center gap-2">
                {selectedTrip.route_name}
                <StatusBadge label={selectedTrip.bus_class} tone="info" />
              </div>
              <div className="text-xs text-slate-600 font-mono">
                {formatDhakaTime(selectedTrip.departure_utc)} · {selectedTrip.bus_type_name} · {selectedTrip.booked_seats ?? 0}/{selectedTrip.total_seats ?? 40} sold
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setTripFinderOpen(true)}
            className="min-h-[38px] px-3 rounded-lg bg-white border border-stone-300 text-xs font-semibold text-slate-700 hover:border-teal-600 hover:text-teal-700"
          >
            Switch Trip
          </button>
        </Panel>
      )}

      {!tripFinderOpen ? null : tripsLoading ? (
        <Panel className="p-4 text-sm text-slate-500">{en.common.loading}</Panel>
      ) : trips.length === 0 ? (
        <Panel className="p-6 text-sm text-slate-500 text-center">No scheduled trips available.</Panel>
      ) : (
        <div className="space-y-4">
          {/* Live Departing Soon (1-2 Hours) Priority Strip */}
          {liveUrgentTrips.length > 0 && (
            <Panel className="p-4 border-l-4 border-l-teal-700 bg-gradient-to-r from-teal-50/60 to-white">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-teal-700 text-white text-[11px] font-bold">
                    <Flame size={12} /> LIVE FOR SALE
                  </span>
                  <h2 className="text-sm font-bold text-slate-900">Departing Soon (Next 1–2 Hours) &amp; Omit Risk</h2>
                </div>
                <span className="text-xs text-slate-500">Click any trip to sell seats immediately</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {liveUrgentTrips.map(({ trip: t, mins }) => {
                  const omitProb = t.omit_probability ?? 0
                  const riskTone = omitProb >= 65 ? 'danger' : omitProb >= 35 ? 'warning' : 'success'
                  return (
                    <button
                      key={`live-${t.id}`}
                      type="button"
                      onClick={() => selectTrip(t)}
                      className={`text-left p-3.5 rounded-xl border transition-all ${
                        selectedTripId === t.id
                          ? 'bg-teal-50 border-teal-700 ring-2 ring-teal-600/20'
                          : 'bg-white border-stone-200 hover:border-teal-500'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 truncate">{t.route_name}</span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-stone-100 text-[11px] font-mono font-bold text-slate-800 shrink-0">
                          <Clock size={11} className="text-teal-700" /> {formatCountdown(mins)}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1 flex items-center justify-between">
                        <span>{t.bus_type_name} · {t.bus_class}</span>
                        <span className="font-mono font-semibold text-slate-700">{formatDhakaTime(t.departure_utc)}</span>
                      </div>
                      <div className="mt-2.5 pt-2 border-t border-stone-100 flex items-center justify-between gap-2">
                        <span className="text-[11px] font-mono text-slate-600">
                          Sold: <strong>{t.booked_seats ?? 0}/{t.total_seats ?? 40}</strong> ({t.occupancy_pct ?? 0}%)
                        </span>
                        <StatusBadge
                          label={`Omit Risk ${omitProb}%`}
                          tone={riskTone}
                        />
                      </div>
                    </button>
                  )
                })}
              </div>
            </Panel>
          )}

          {/* Fast Multi-Filter Search Bar (scales to 1,000+ trips) */}
          <Panel className="p-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2.5 items-end">
              <div className="lg:col-span-2">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Search Bus / Route / Time
                </label>
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder="e.g. Dhaka, Scania, 08:30, DHK-CTG..."
                    className="w-full min-h-[42px] pl-8 pr-3 rounded-lg border border-stone-300 bg-white text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">Date (3D)</label>
                <DatePicker3D
                  value={filterDate}
                  onChange={(d) => setFilterDate(d)}
                  allowClear
                  placeholder="All Dates"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">From</label>
                <select
                  value={filterFromCity}
                  onChange={(e) => setFilterFromCity(e.target.value)}
                  className="w-full min-h-[42px] px-2.5 rounded-lg border border-stone-300 bg-white text-xs"
                >
                  <option value="">All Origins</option>
                  {allCities.map((c) => <option key={`from-${c}`} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">To</label>
                <select
                  value={filterToCity}
                  onChange={(e) => setFilterToCity(e.target.value)}
                  className="w-full min-h-[42px] px-2.5 rounded-lg border border-stone-300 bg-white text-xs"
                >
                  <option value="">All Destinations</option>
                  {allCities.map((c) => <option key={`to-${c}`} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">Class</label>
                <select
                  value={filterClass}
                  onChange={(e) => setFilterClass(e.target.value)}
                  className="w-full min-h-[42px] px-2.5 rounded-lg border border-stone-300 bg-white text-xs"
                >
                  <option value="ALL">All Classes</option>
                  <option value="AC">AC</option>
                  <option value="NON_AC">Non-AC</option>
                  <option value="SLEEPER">Sleeper</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">Window / Risk</label>
                <select
                  value={filterWindow}
                  onChange={(e) => setFilterWindow(e.target.value as typeof filterWindow)}
                  className="w-full min-h-[42px] px-2.5 rounded-lg border border-stone-300 bg-white text-xs"
                >
                  <option value="LIVE_2H">Live Now (Next 1–2 Hours)</option>
                  <option value="NEXT_6H">Next 6 Hours</option>
                  <option value="OMIT_RISK">High Omit Risk (&ge;35%)</option>
                  <option value="ALL">All Trips ({trips.length})</option>
                </select>
              </div>
            </div>
            <div className="mt-2.5 flex items-center justify-between text-xs text-slate-500">
              <span>
                {isSearching
                  ? <>Search results: <strong className="text-slate-900">{filteredTrips.length}</strong> of {trips.length} trips</>
                  : <>Live window (next 2h): <strong className="text-slate-900">{filteredTrips.length}</strong> trips · Use search above to find later trips</>}
              </span>
              {isSearching && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchText('')
                    setFilterFromCity('')
                    setFilterToCity('')
                    setFilterClass('ALL')
                    setFilterDate('')
                    setFilterWindow('LIVE_2H')
                  }}
                  className="inline-flex items-center gap-1 text-teal-700 font-semibold hover:underline"
                >
                  <X size={12} /> Back to Live 2h
                </button>
              )}
            </div>
          </Panel>

          {/* Filtered Trip Grid: Fixed Trips + Separate Extra Trips Section */}
          {!isSearching ? null : filteredTrips.length === 0 ? (
            <Panel className="p-6 text-center text-sm text-slate-500">
              No trips match your search filters. Try clearing filters or selecting another route.
            </Panel>
          ) : (() => {
            const fixedTrips = filteredTrips.filter((t) => (t.trip_kind || 'REGULAR') === 'REGULAR')
            const extraTrips = filteredTrips.filter((t) => t.trip_kind && t.trip_kind !== 'REGULAR')
            const renderTripCard = (t: TripItem, isExtra = false) => {
              const omitProb = t.omit_probability ?? 0
              const mins = getMinutesUntil(t.departure_utc)
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => selectTrip(t)}
                  className={`text-left p-4 rounded-xl border transition-all min-h-[100px] ${
                    selectedTripId === t.id
                      ? 'bg-teal-50/70 border-teal-700 ring-2 ring-teal-600/20'
                      : isExtra
                        ? 'bg-amber-50/40 border-amber-200 hover:border-amber-400'
                        : 'bg-white border-stone-200 hover:border-stone-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-900 truncate flex items-center gap-1.5">
                      <MapPin size={13} className={isExtra ? 'text-amber-600 shrink-0' : 'text-teal-700 shrink-0'} />
                      {t.route_name}
                    </span>
                    <StatusBadge label={isExtra ? `${t.trip_kind} · ${t.bus_class}` : t.bus_class} tone={isExtra ? 'warning' : 'info'} />
                  </div>
                  <div className="text-xs text-slate-600 mt-1 flex items-center justify-between gap-2">
                    <span className="truncate">{t.bus_type_name}</span>
                    <span className="font-mono text-[11px] text-slate-500">{t.booked_seats ?? 0}/{t.total_seats ?? 40} sold</span>
                  </div>
                  <div className="flex items-center justify-between mt-2.5 text-xs text-slate-500 font-mono tabular-nums">
                    <span>{formatDhakaTime(t.departure_utc)} ({formatCountdown(mins)})</span>
                    {omitProb >= 35 ? (
                      <span className={`inline-flex items-center gap-1 font-sans font-bold text-[11px] ${omitProb >= 65 ? 'text-red-600' : 'text-amber-600'}`}>
                        <AlertTriangle size={11} /> Omit {omitProb}%
                      </span>
                    ) : (
                      <span>{t.bus_registration_no ?? t.status}</span>
                    )}
                  </div>
                </button>
              )
            }

            return (
              <div className="space-y-4">
                {fixedTrips.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center justify-between">
                      <span>Fixed / Regular Trips ({fixedTrips.length})</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[320px] overflow-y-auto pr-1">
                      {fixedTrips.map((t) => renderTripCard(t, false))}
                    </div>
                  </div>
                )}

                {extraTrips.length > 0 && (
                  <Panel className="p-4 border-amber-200 bg-amber-50/30 space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-800">
                      <Sparkles size={14} className="text-amber-600" />
                      Extra / Special &amp; Standby Trips ({extraTrips.length})
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {extraTrips.map((t) => renderTripCard(t, true))}
                    </div>
                  </Panel>
                )}
              </div>
            )
          })()}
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
                  busClass={selectedTrip.bus_class}
                  busTypeName={selectedTrip.bus_type_name}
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
            <div className="text-xs text-slate-600 space-y-2 bg-stone-50 p-3 rounded-xl border border-stone-200">
              <div className="flex items-center justify-between">
                <span>Segment</span>
                <span className="font-semibold text-slate-900">{fromName} → {toName}</span>
              </div>
              <div>
                <div className="mb-1">Selected Seats ({selectedSeats.length})</div>
                {selectedSeats.length === 0 ? (
                  <span className="text-[11px] text-slate-400">Tap seats on the 2D/3D map</span>
                ) : (
                  <div className="flex flex-wrap gap-1">
                    {seats
                      .filter((s) => selectedSeats.includes(s.seat_id))
                      .map((s) => (
                        <span
                          key={s.seat_id}
                          className="px-2 py-0.5 rounded-md bg-teal-700 text-white font-mono text-[11px] font-bold"
                        >
                          {s.seat_label}
                        </span>
                      ))}
                  </div>
                )}
              </div>
              <div className="pt-1.5 border-t border-stone-200 flex items-center justify-between">
                <span className="font-semibold text-slate-700">Net Payable</span>
                <span className="text-base font-extrabold font-mono tabular-nums text-teal-800">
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
