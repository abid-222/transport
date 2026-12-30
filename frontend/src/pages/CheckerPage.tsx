import { useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Camera, CameraOff, CheckCircle2, ShieldAlert } from 'lucide-react'
import { ResponsiveList } from '../components/ResponsiveList'
import { useToast } from '../components/Toast'
import { PageHeader, Panel, StatusBadge } from '../components/ui'
import { apiFetch, formatDhakaTime } from '../lib/api'
import { cacheTodayBundle, enqueueOfflineAction, getCachedBundle } from '../lib/offlineQueue'

interface OpsTrip { id: string; route_name: string; departure_utc: string }
interface ManifestRow { booking_id: string; pnr_code: string; trip_id: string; passenger_name: string; passenger_phone: string }
interface CheckerLogRow { id: string; tickets_checked: number; irregularities_found: number; notes: string | null; is_provisional: boolean; created_at: string }

export function CheckerPage() {
  const qc = useQueryClient()
  const { notify } = useToast()
  const [bundle, setBundle] = useState<{ trips: OpsTrip[]; manifest: ManifestRow[] }>(() => getCachedBundle() ?? { trips: [], manifest: [] })
  const [pnrInput, setPnrInput] = useState('')
  const [tripId, setTripId] = useState('')
  const [irregularities, setIrregularities] = useState('0')
  const [notes, setNotes] = useState('')
  const [scanResult, setScanResult] = useState<{ ok: boolean; text: string } | null>(null)
  const [scanning, setScanning] = useState(false)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)

  const { data: logs = [], isLoading: logsLoading } = useQuery({
    queryKey: ['checker-logs'],
    queryFn: () => apiFetch<CheckerLogRow[]>('/ops/checker/logs'),
  })

  useEffect(() => {
    apiFetch<{ trips: OpsTrip[]; manifest: ManifestRow[] }>('/ops/today')
      .then((b) => {
        setBundle(b)
        cacheTodayBundle(b)
        if (!tripId && b.trips[0]) setTripId(b.trips[0].id)
      })
      .catch(() => {})
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    setScanning(false)
  }

  const startCameraScan = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
      streamRef.current = stream
      setScanning(true)
      if (videoRef.current) videoRef.current.srcObject = stream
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
                setPnrInput(String(parsed?.p?.pnr || raw))
              } catch {
                setPnrInput(raw)
              }
              stopCamera()
              window.clearInterval(timer)
              notify('QR code scanned!')
            }
          } catch {
            // ignore
          }
        }, 400)
      }
    } catch {
      notify('Camera unavailable; enter PNR manually.', 'error')
    }
  }

  const verifyAndLog = async () => {
    const cleanPnr = pnrInput.trim().toUpperCase()
    const found = bundle.manifest?.find((m) => m.pnr_code.toUpperCase() === cleanPnr)
    const activeTripId = tripId || bundle.trips[0]?.id
    const payload = {
      trip_id: activeTripId,
      tickets_checked: 1,
      irregularities_found: Number(irregularities) || (found ? 0 : 1),
      notes: `PNR ${cleanPnr}: ${notes}`,
      is_provisional: !navigator.onLine,
    }
    if (!navigator.onLine) {
      enqueueOfflineAction('/ops/checker/log', payload)
      setScanResult({
        ok: !!found,
        text: found ? `PROVISIONAL MATCH (Offline): ${found.pnr_code} · ${found.passenger_name}` : `PROVISIONAL IRREGULARITY (Offline): ${cleanPnr} not in manifest`,
      })
      return
    }
    if (!activeTripId) {
      notify('Select a trip first', 'error')
      return
    }
    await apiFetch('/ops/checker/log', {
      method: 'POST',
      body: JSON.stringify({ ...payload, idempotency_key: crypto.randomUUID() }),
    })
    setScanResult({
      ok: !!found,
      text: found ? `VERIFIED ON MANIFEST: ${found.pnr_code} · ${found.passenger_name}` : `LOGGED IRREGULARITY: ${cleanPnr} not found on manifest`,
    })
    notify('Checker verification logged')
    void qc.invalidateQueries({ queryKey: ['checker-logs'] })
  }

  const tripManifest = bundle.manifest.filter((m) => !tripId || m.trip_id === tripId)

  return (
    <div className="space-y-6">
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
        <Panel className="p-2 overflow-hidden max-w-xl">
          <video ref={videoRef} autoPlay playsInline muted className="w-full h-56 object-cover rounded-lg bg-black" />
        </Panel>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Panel className="p-4 space-y-3">
          <h2 className="font-bold text-sm text-slate-900">Verify Ticket</h2>
          <select value={tripId} onChange={(e) => setTripId(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
            <option value="">Select trip...</option>
            {bundle.trips.map((t) => (
              <option key={t.id} value={t.id}>{t.route_name} · {formatDhakaTime(t.departure_utc)}</option>
            ))}
          </select>
          <input type="text" placeholder="Ticket PNR (e.g. DL8A12F0)" value={pnrInput} onChange={(e) => setPnrInput(e.target.value)} className="w-full min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm font-mono uppercase" />
          <div className="grid grid-cols-2 gap-2">
            <input type="number" min={0} placeholder="Irregularities" value={irregularities} onChange={(e) => setIrregularities(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm tabular-nums" />
            <input type="text" placeholder="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
          </div>
          <button type="button" disabled={!pnrInput} onClick={() => void verifyAndLog()} className="w-full min-h-[44px] rounded-lg bg-teal-700 text-white text-sm font-semibold disabled:opacity-50">
            Verify & Log Check
          </button>

          {scanResult && (
            <div className={`p-3 rounded-xl border text-sm font-semibold flex items-center gap-2 ${scanResult.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-amber-50 border-amber-200 text-amber-900'}`}>
              {scanResult.ok ? <CheckCircle2 size={16} /> : <ShieldAlert size={16} />}
              <span>{scanResult.text}</span>
            </div>
          )}
        </Panel>

        <Panel className="p-4 space-y-3">
          <h2 className="font-bold text-sm text-slate-900">Trip Manifest ({tripManifest.length} Passengers)</h2>
          {tripManifest.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">No confirmed passengers on this trip yet.</p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {tripManifest.map((m) => (
                <button
                  key={m.booking_id}
                  type="button"
                  onClick={() => setPnrInput(m.pnr_code)}
                  className="w-full text-left p-2.5 rounded-lg border border-stone-200 hover:bg-stone-50 flex items-center justify-between text-xs"
                >
                  <span><strong className="font-mono">{m.pnr_code}</strong> · {m.passenger_name}</span>
                  <span className="font-mono text-slate-500">{m.passenger_phone}</span>
                </button>
              ))}
            </div>
          )}
        </Panel>
      </div>

      <div className="space-y-2">
        <h2 className="text-base font-bold text-slate-900">Recent Checker Logs</h2>
        <ResponsiveList
          data={logs}
          rowKey={(r) => r.id}
          loading={logsLoading}
          columns={[
            { key: 'tm', header: 'Time', render: (r) => <span className="font-mono tabular-nums">{formatDhakaTime(r.created_at)}</span> },
            { key: 'chk', header: 'Checked', render: (r) => <span className="font-mono">{r.tickets_checked}</span> },
            { key: 'irr', header: 'Irregularities', render: (r) => <StatusBadge label={String(r.irregularities_found)} tone={r.irregularities_found > 0 ? 'danger' : 'success'} /> },
            { key: 'nt', header: 'Notes', render: (r) => r.notes || '—' },
            { key: 'prov', header: 'Mode', render: (r) => <StatusBadge label={r.is_provisional ? 'PROVISIONAL' : 'VERIFIED'} tone={r.is_provisional ? 'warning' : 'info'} /> },
          ]}
        />
      </div>
    </div>
  )
}
