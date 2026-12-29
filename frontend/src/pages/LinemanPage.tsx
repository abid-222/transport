import { useEffect, useState } from 'react'
import { apiFetch, formatDhakaTime } from '../lib/api'
import { cacheTodayBundle, enqueueOfflineAction, getCachedBundle, loadOutbox, OutboxItem, syncOutbox } from '../lib/offlineQueue'

interface OpsBundle {
  trips: { id: string; departure_utc: string; status: string; bay_no: string | null; serial_no: number | null }[]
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
      .catch(() => {
        // Offline: keep cached bundle
      })
  }, [])

  const recordSerial = async () => {
    const payload = {
      trip_id: tripId,
      terminal_id: tripId, // resolved on server or selected terminal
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
      setStatusMsg('Departure serial recorded.')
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
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Lineman Departure Control</h1>
          <p className="text-sm text-slate-600">Works offline: queue serials & bay times, sync with conflict surfacing.</p>
        </div>
        <button
          type="button"
          onClick={() => void handleSync()}
          className="min-h-[44px] px-4 rounded-lg bg-slate-900 text-white text-sm font-semibold"
        >
          Sync ({outbox.length})
        </button>
      </div>

      {statusMsg && <div className="p-3 rounded-lg bg-slate-100 text-sm text-slate-800">{statusMsg}</div>}

      {outbox.filter((o) => o.status === 'CONFLICT').map((c) => (
        <div key={c.id} role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
          Conflict needs manual resolution: {c.conflictMessage}
        </div>
      ))}

      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <select
          value={tripId}
          onChange={(e) => setTripId(e.target.value)}
          className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white text-sm"
        >
          <option value="">Select today&apos;s trip...</option>
          {bundle.trips.map((t) => (
            <option key={t.id} value={t.id}>
              {formatDhakaTime(t.departure_utc)} · {t.status} {t.serial_no ? `(#${t.serial_no})` : ''}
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
            className="min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm tabular-nums"
          />
          <input
            type="text"
            value={bayNo}
            onChange={(e) => setBayNo(e.target.value)}
            placeholder="Bay (e.g. B-1)"
            className="min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm"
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
      </div>
    </div>
  )
}
