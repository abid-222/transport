import { useEffect, useState } from 'react'
import { PageHeader, Panel } from '../components/ui'
import { apiFetch, formatDhakaTime } from '../lib/api'
import { cacheTodayBundle, enqueueOfflineAction, getCachedBundle, syncOutbox } from '../lib/offlineQueue'

interface OpsTrip {
  id: string
  route_name: string
  departure_utc: string
}

interface ManifestRow {
  booking_id: string
  pnr_code: string
  trip_id: string
  passenger_name: string
  passenger_phone: string
}

export function SupervisorPage() {
  const [bundle, setBundle] = useState<{ trips: OpsTrip[]; manifest: ManifestRow[] }>(
    () => getCachedBundle<{ trips: OpsTrip[]; manifest: ManifestRow[] }>() ?? { trips: [], manifest: [] },
  )
  const [tripId, setTripId] = useState('')
  const [stopSeq, setStopSeq] = useState('1')
  const [paxCount, setPaxCount] = useState('0')
  const [expCat, setExpCat] = useState('FUEL')
  const [expBdt, setExpBdt] = useState('1500')
  const [msg, setMsg] = useState<string | null>(null)

  useEffect(() => {
    apiFetch<{ trips: OpsTrip[]; manifest: ManifestRow[] }>('/ops/today')
      .then((b) => {
        setBundle(b)
        cacheTodayBundle(b)
      })
      .catch(() => {})
  }, [])

  const markBoarded = async (row: ManifestRow) => {
    const payload = { booking_id: row.booking_id, trip_id: row.trip_id, stop_seq: 1, boarded: true }
    if (!navigator.onLine) {
      enqueueOfflineAction('/ops/supervisor/boarding', payload)
      setMsg(`Queued boarding for ${row.pnr_code} (offline)`)
      return
    }
    await apiFetch('/ops/supervisor/boarding', {
      method: 'POST',
      body: JSON.stringify({ ...payload, idempotency_key: crypto.randomUUID() }),
    })
    setMsg(`Marked ${row.pnr_code} as boarded.`)
  }

  const submitWaybill = async () => {
    if (!tripId) return
    await apiFetch('/ops/supervisor/waybill', {
      method: 'POST',
      body: JSON.stringify({ trip_id: tripId, stop_seq: Number(stopSeq) || 1, passenger_count: Number(paxCount) || 0, cash_collected_poisha: 0 }),
    })
    setMsg('Digital waybill submitted.')
  }

  const submitExpense = async () => {
    if (!tripId) return
    await apiFetch('/accounts/expenses', {
      method: 'POST',
      body: JSON.stringify({ trip_id: tripId, category: expCat, amount_poisha: Math.round((Number(expBdt) || 0) * 100) }),
    })
    setMsg('Trip expense submitted for Accounts approval.')
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Supervisor Manifest, Waybill & Expenses"
        subtitle="Cached offline manifest, digital waybill per boarding point, and trip expense logging."
        actions={
          <button
            type="button"
            onClick={() => void syncOutbox().then((r) => setMsg(`Synced ${r.synced} offline action(s).`))}
            className="min-h-[44px] px-4 rounded-lg bg-slate-900 text-white text-sm font-semibold"
          >
            Sync Offline Queue
          </button>
        }
      />

      {msg && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">{msg}</div>}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Panel className="p-4 space-y-3">
          <h2 className="font-semibold text-sm">Digital Waybill</h2>
          <select value={tripId} onChange={(e) => setTripId(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
            <option value="">Select today&apos;s trip...</option>
            {bundle.trips.map((t) => (
              <option key={t.id} value={t.id}>{t.route_name} · {formatDhakaTime(t.departure_utc)}</option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <input type="number" min={1} placeholder="Stop #" value={stopSeq} onChange={(e) => setStopSeq(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm tabular-nums" />
            <input type="number" min={0} placeholder="Pax Count" value={paxCount} onChange={(e) => setPaxCount(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm tabular-nums" />
          </div>
          <button type="button" disabled={!tripId} onClick={() => void submitWaybill()} className="w-full min-h-[44px] rounded-lg bg-teal-700 text-white text-sm font-semibold disabled:opacity-50">
            Generate Waybill
          </button>
        </Panel>

        <Panel className="p-4 space-y-3">
          <h2 className="font-semibold text-sm">Trip Expense (Fuel / Toll / Food)</h2>
          <div className="grid grid-cols-2 gap-2">
            <select value={expCat} onChange={(e) => setExpCat(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
              <option value="FUEL">FUEL</option>
              <option value="TOLL">TOLL</option>
              <option value="FOOD">FOOD</option>
              <option value="REPAIR">REPAIR</option>
            </select>
            <input type="number" min={1} placeholder="Amount (BDT)" value={expBdt} onChange={(e) => setExpBdt(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm tabular-nums" />
          </div>
          <button type="button" disabled={!tripId} onClick={() => void submitExpense()} className="w-full min-h-[44px] rounded-lg bg-slate-900 text-white text-sm font-semibold disabled:opacity-50">
            Submit Expense
          </button>
        </Panel>
      </div>

      <div className="space-y-2">
        <h2 className="text-sm font-bold text-slate-700 uppercase tracking-wide">Passenger Manifest ({bundle.manifest.length})</h2>
        {bundle.manifest.length === 0 ? (
          <Panel className="p-6 text-sm text-slate-500 text-center">No confirmed passengers on today&apos;s cached manifest.</Panel>
        ) : (
          bundle.manifest.map((m) => (
            <Panel key={m.booking_id} className="p-4 flex items-center justify-between gap-3">
              <div>
                <div className="font-mono font-bold text-sm">{m.pnr_code}</div>
                <div className="text-sm text-slate-700">{m.passenger_name} · {m.passenger_phone}</div>
              </div>
              <button type="button" onClick={() => void markBoarded(m)} className="min-h-[44px] px-4 rounded-lg bg-teal-700 text-white text-sm font-semibold">
                Board
              </button>
            </Panel>
          ))
        )}
      </div>
    </div>
  )
}
