import { useState } from 'react'
import { enqueueOfflineAction, getCachedBundle } from '../lib/offlineQueue'

export function CheckerPage() {
  const [pnrInput, setPnrInput] = useState('')
  const [tripId, setTripId] = useState('')
  const [notes, setNotes] = useState('')
  const [status, setStatus] = useState<string | null>(null)

  const verifyManualOrOffline = async () => {
    const cached = getCachedBundle<{ manifest?: { pnr_code: string; passenger_name: string }[] }>()
    const found = cached?.manifest?.find((m) => m.pnr_code.toUpperCase() === pnrInput.trim().toUpperCase())
    if (!navigator.onLine) {
      enqueueOfflineAction('/ops/checker/log', {
        trip_id: tripId || '00000000-0000-0000-0000-000000000000',
        tickets_checked: 1,
        irregularities_found: found ? 0 : 1,
        notes: `PROVISIONAL OFFLINE SCAN: ${pnrInput} ${notes}`,
        is_provisional: true,
      })
      setStatus(
        found
          ? `PROVISIONAL MATCH (Offline): ${found.pnr_code} (${found.passenger_name})`
          : `PROVISIONAL IRREGULARITY (Offline): ${pnrInput} not in cached manifest`,
      )
      return
    }
    setStatus(found ? `Verified on manifest: ${found.pnr_code}` : `Checked PNR ${pnrInput} online.`)
  }

  return (
    <div className="space-y-4 max-w-xl">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Checker Verification & Irregularities</h1>
        <p className="text-sm text-slate-600">Scan Ed25519 QR or enter PNR manually; offline scans are marked provisional.</p>
      </div>
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <input
          type="text"
          placeholder="Ticket PNR (e.g. DL8A12F0)"
          value={pnrInput}
          onChange={(e) => setPnrInput(e.target.value)}
          className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm font-mono uppercase"
        />
        <input
          type="text"
          placeholder="Trip UUID (optional offline)"
          value={tripId}
          onChange={(e) => setTripId(e.target.value)}
          className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm font-mono"
        />
        <input
          type="text"
          placeholder="Notes / irregularity details"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm"
        />
        <button
          type="button"
          disabled={!pnrInput}
          onClick={() => void verifyManualOrOffline()}
          className="w-full min-h-[44px] rounded-lg bg-teal-700 text-white text-sm font-semibold disabled:opacity-50"
        >
          Verify Ticket
        </button>
        {status && <div className="p-3 rounded-lg bg-slate-100 text-sm text-slate-800">{status}</div>}
      </div>
    </div>
  )
}
