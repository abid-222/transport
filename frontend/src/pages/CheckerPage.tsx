import { useEffect, useRef, useState } from 'react'
import { Camera, CameraOff } from 'lucide-react'
import { PageHeader, Panel } from '../components/ui'
import { apiFetch, formatDhakaTime } from '../lib/api'
import { cacheTodayBundle, enqueueOfflineAction, getCachedBundle } from '../lib/offlineQueue'

interface OpsTrip {
  id: string
  route_name: string
  departure_utc: string
}

export function CheckerPage() {
  const [bundle, setBundle] = useState<{ trips: OpsTrip[]; manifest: { pnr_code: string; passenger_name: string }[] }>(
    () => getCachedBundle() ?? { trips: [], manifest: [] },
  )
  const [pnrInput, setPnrInput] = useState('')
  const [tripId, setTripId] = useState('')
  const [irregularities, setIrregularities] = useState('0')
  const [notes, setNotes] = useState('')
  const [status, setStatus] = useState<string | null>(null)
  const [scanning, setScanning] = useState(false)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)

  useEffect(() => {
    apiFetch<{ trips: OpsTrip[]; manifest: { pnr_code: string; passenger_name: string }[] }>('/ops/today')
      .then((b) => {
        setBundle(b)
        cacheTodayBundle(b)
      })
      .catch(() => {})
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  const startCameraScan = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
      streamRef.current = stream
      setScanning(true)
      if (videoRef.current) {
        videoRef.current.srcObject = stream
      }
      const BD = (window as unknown as { BarcodeDetector?: new (opts: { formats: string[] }) => { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> } }).BarcodeDetector
      if (BD && videoRef.current) {
        const detector = new BD({ formats: ['qr_code'] })
        const timer = window.setInterval(async () => {
          if (!videoRef.current || !streamRef.current) {
            window.clearInterval(timer)
            return
          }
          try {
            const codes = await detector.detect(videoRef.current)
            if (codes.length > 0) {
              const raw = codes[0].rawValue
              try {
                const parsed = JSON.parse(raw)
                const pnr = parsed?.p?.pnr || raw
                setPnrInput(String(pnr))
              } catch {
                setPnrInput(raw)
              }
              stopCamera()
              window.clearInterval(timer)
            }
          } catch {
            // ignore frame detect error
          }
        }, 400)
      }
    } catch {
      setStatus('Camera permission denied or unavailable. Enter PNR manually below.')
    }
  }

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    setScanning(false)
  }

  const verifyAndLog = async () => {
    const found = bundle.manifest?.find((m) => m.pnr_code.toUpperCase() === pnrInput.trim().toUpperCase())
    const payload = {
      trip_id: tripId || bundle.trips[0]?.id,
      tickets_checked: 1,
      irregularities_found: Number(irregularities) || (found ? 0 : 1),
      notes: `PNR ${pnrInput.toUpperCase()}: ${notes}`,
      is_provisional: !navigator.onLine,
    }
    if (!navigator.onLine) {
      enqueueOfflineAction('/ops/checker/log', payload)
      setStatus(
        found
          ? `PROVISIONAL MATCH (Offline): ${found.pnr_code} (${found.passenger_name})`
          : `PROVISIONAL IRREGULARITY (Offline): ${pnrInput} not in cached manifest`,
      )
      return
    }
    if (!payload.trip_id) {
      setStatus('Please select a trip to log checker verification.')
      return
    }
    await apiFetch('/ops/checker/log', {
      method: 'POST',
      body: JSON.stringify({ ...payload, idempotency_key: crypto.randomUUID() }),
    })
    setStatus(found ? `Verified & logged: ${found.pnr_code} (${found.passenger_name})` : `Logged check for PNR ${pnrInput}.`)
  }

  return (
    <div className="space-y-4 max-w-xl">
      <PageHeader
        title="Checker QR Scan & Irregularities"
        subtitle="Scan Ed25519 QR with phone camera or enter PNR manually; offline scans are marked provisional."
        actions={
          scanning ? (
            <button type="button" onClick={stopCamera} className="min-h-[44px] px-3.5 rounded-lg bg-red-600 text-white text-xs font-semibold flex items-center gap-1.5">
              <CameraOff size={15} /> Stop Camera
            </button>
          ) : (
            <button type="button" onClick={() => void startCameraScan()} className="min-h-[44px] px-3.5 rounded-lg bg-slate-900 text-white text-xs font-semibold flex items-center gap-1.5">
              <Camera size={15} /> Scan QR Camera
            </button>
          )
        }
      />

      {scanning && (
        <Panel className="p-2 overflow-hidden">
          <video ref={videoRef} autoPlay playsInline muted className="w-full h-56 object-cover rounded-lg bg-black" />
        </Panel>
      )}

      <Panel className="p-4 space-y-3">
        <select
          value={tripId}
          onChange={(e) => setTripId(e.target.value)}
          className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm"
        >
          <option value="">Select trip...</option>
          {bundle.trips.map((t) => (
            <option key={t.id} value={t.id}>
              {t.route_name} · {formatDhakaTime(t.departure_utc)}
            </option>
          ))}
        </select>
        <input
          type="text"
          placeholder="Ticket PNR (e.g. DL8A12F0)"
          value={pnrInput}
          onChange={(e) => setPnrInput(e.target.value)}
          className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm font-mono uppercase"
        />
        <input
          type="number"
          min={0}
          placeholder="Irregularities count"
          value={irregularities}
          onChange={(e) => setIrregularities(e.target.value)}
          className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm tabular-nums"
        />
        <input
          type="text"
          placeholder="Notes / irregularity details"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm"
        />
        <button
          type="button"
          disabled={!pnrInput}
          onClick={() => void verifyAndLog()}
          className="w-full min-h-[44px] rounded-lg bg-teal-700 text-white text-sm font-semibold disabled:opacity-50"
        >
          Verify & Log Check
        </button>
        {status && <div className="p-3 rounded-lg bg-stone-100 text-sm text-slate-800">{status}</div>}
      </Panel>
    </div>
  )
}
