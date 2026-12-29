import { useEffect, useState } from 'react'
import { apiFetch } from '../lib/api'
import { cacheTodayBundle, enqueueOfflineAction, getCachedBundle } from '../lib/offlineQueue'

interface ManifestRow {
  booking_id: string
  pnr_code: string
  trip_id: string
  passenger_name: string
  passenger_phone: string
}

export function SupervisorPage() {
  const [manifest, setManifest] = useState<ManifestRow[]>(
    () => getCachedBundle<{ manifest: ManifestRow[] }>()?.manifest ?? [],
  )
  const [msg, setMsg] = useState<string | null>(null)

  useEffect(() => {
    apiFetch<{ manifest: ManifestRow[] }>('/ops/today')
      .then((b) => {
        setManifest(b.manifest)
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

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Supervisor Manifest & Boarding</h1>
        <p className="text-sm text-slate-600">Cached offline manifest for weak-network terminals.</p>
      </div>
      {msg && <div className="p-3 rounded-lg bg-emerald-50 text-sm text-emerald-800">{msg}</div>}
      <div className="space-y-2">
        {manifest.length === 0 ? (
          <div className="p-6 bg-white border border-slate-200 rounded-xl text-sm text-slate-500 text-center">
            No confirmed passengers on today&apos;s cached manifest.
          </div>
        ) : (
          manifest.map((m) => (
            <div key={m.booking_id} className="bg-white border border-slate-200 rounded-xl p-4 flex items-center justify-between gap-3">
              <div>
                <div className="font-mono font-bold text-sm">{m.pnr_code}</div>
                <div className="text-sm text-slate-700">{m.passenger_name} · {m.passenger_phone}</div>
              </div>
              <button
                type="button"
                onClick={() => void markBoarded(m)}
                className="min-h-[44px] px-4 rounded-lg bg-teal-700 text-white text-sm font-semibold"
              >
                Board
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
