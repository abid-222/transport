import { useEffect, useState } from 'react'
import { PageHeader, Panel } from '../components/ui'
import { apiFetch, formatDhakaTime } from '../lib/api'
import { cacheTodayBundle, enqueueOfflineAction, getCachedBundle, loadOutbox, OutboxItem, syncOutbox } from '../lib/offlineQueue'

interface OpsTrip {
  id: string
  route_name: string
  origin_terminal_id: string | null
  origin_terminal_name: string
  departure_utc: string
  status: string
  bay_no: string | null
  serial_no: number | null
}

interface OpsBundle {
  trips: OpsTrip[]
}

export function LinemanPage() {
  const [bundle, setBundle] = useState<OpsBundle>(() => getCachedBundle<OpsBundle>() ?? { trips: [] })
  const [tripId, setTripId] = useState('')
  const [serialNo, setSerialNo] = useState('1')
  const [bayNo, setBayNo] = useState('B-1')
  const [outbox, setOutbox] = useState<OutboxItem[]>(() => loadOutbox())
  const [statusMsg, setStatusMsg] = useState<string | null>(null)

  useEffect(() => {
    apiFetch<OpsBundle>('/ops/today')
      .then((b) => {
        setBundle(b)
        cacheTodayBundle(b)
      })
      .catch(() => {})
  }, [])

  const selectedTrip = bundle.trips.find((t) => t.id === tripId)

  const recordSerial = async () => {
    if (!selectedTrip?.origin_terminal_id) {
      setStatusMsg('Error: Selected trip has no origin terminal.')
      return
    }
    const payload = {
      trip_id: tripId,
      terminal_id: selectedTrip.origin_terminal_id,
      serial_no: Number(serialNo),
      bay_no: bayNo,
      actual_departure_utc: new Date().toISOString(),
    }
    if (!navigator.onLine) {
      enqueueOfflineAction('/ops/lineman/serial', payload)
      setOutbox(loadOutbox())
      setStatusMsg('Saved offline to sync queue.')
      return
    }
    try {
      await apiFetch('/ops/lineman/serial', {
        method: 'POST',
        body: JSON.stringify({ ...payload, idempotency_key: crypto.randomUUID() }),
      })
      setStatusMsg(`Departure serial #${serialNo} recorded for ${selectedTrip.route_name}.`)
    } catch (e) {
      setStatusMsg(e instanceof Error ? e.message : 'Failed')
    }
  }

  const handleSync = async () => {
    const res = await syncOutbox()
    setOutbox(loadOutbox())
    setStatusMsg(`Synced ${res.synced} item(s). Conflicts: ${res.conflicts.length}`)
  }

  return (
    <div className="space-y-5 max-w-2xl">
      <PageHeader
        title="Lineman Departure Control"
        subtitle="Works offline: queue departure serials & bay times, sync with conflict surfacing."
        actions={
          <button
            type="button"
            onClick={() => void handleSync()}
            className="min-h-[44px] px-4 rounded-lg bg-slate-900 text-white text-sm font-semibold"
          >
            Sync ({outbox.length})
          </button>
        }
      />

      {statusMsg && <div className="p-3 rounded-lg bg-stone-100 border border-stone-200 text-sm text-slate-800">{statusMsg}</div>}

      {outbox.filter((o) => o.status === 'CONFLICT').map((c) => (
        <div key={c.id} role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
          Conflict needs manual resolution: {c.conflictMessage}
        </div>
      ))}

      <Panel className="p-4 space-y-3">
        <select
          value={tripId}
          onChange={(e) => setTripId(e.target.value)}
          className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm"
        >
          <option value="">Select today&apos;s trip...</option>
          {bundle.trips.map((t) => (
            <option key={t.id} value={t.id}>
              {t.route_name} · {formatDhakaTime(t.departure_utc)} ({t.origin_terminal_name}) {t.serial_no ? `#${t.serial_no}` : ''}
            </option>
          ))}
        </select>
        <div className="grid grid-cols-2 gap-3">
          <input
            type="number"
            min={1}
            value={serialNo}
            onChange={(e) => setSerialNo(e.target.value)}
            placeholder="Serial #"
            className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm tabular-nums"
          />
          <input
            type="text"
            value={bayNo}
            onChange={(e) => setBayNo(e.target.value)}
            placeholder="Bay (e.g. B-1)"
            className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm"
          />
        </div>
        <button
          type="button"
          disabled={!tripId}
          onClick={() => void recordSerial()}
          className="w-full min-h-[44px] rounded-lg bg-teal-700 text-white text-sm font-semibold disabled:opacity-50"
        >
          Record Departure Serial
        </button>
      </Panel>
    </div>
  )
}
