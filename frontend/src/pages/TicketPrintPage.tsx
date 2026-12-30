import { useState } from 'react'
import { useLocation, useParams } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import { apiFetch, formatBDT } from '../lib/api'

export function TicketPrintPage() {
  const { pnr } = useParams<{ pnr: string }>()
  const location = useLocation()
  const state = (location.state as {
    pnr_code?: string
    total_poisha?: number
    qr_payload?: Record<string, unknown>
    qr_signature?: string
  } | null) ?? {}
  const [format, setFormat] = useState<'80MM' | 'A4'>('80MM')
  const [isDuplicate, setIsDuplicate] = useState(false)
  const [reprintCount, setReprintCount] = useState(0)

  const handlePrint = async (reprint = false) => {
    if (reprint && pnr) {
      const res = await apiFetch<{ reprint_count: number; is_duplicate: boolean }>(
        `/bookings/${pnr}/reprint`,
        { method: 'POST' },
      )
      setReprintCount(res.reprint_count)
      setIsDuplicate(res.is_duplicate)
    }
    window.print()
  }

  const qrValue = JSON.stringify({
    p: state.qr_payload ?? { pnr },
    s: state.qr_signature ?? '',
  })

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-lg border border-stone-300 bg-white p-0.5">
          <button
            type="button"
            onClick={() => setFormat('80MM')}
            className={`min-h-[40px] px-3 rounded-md text-xs font-semibold ${format === '80MM' ? 'bg-slate-900 text-white' : 'text-slate-700'}`}
          >
            80mm Thermal
          </button>
          <button
            type="button"
            onClick={() => setFormat('A4')}
            className={`min-h-[40px] px-3 rounded-md text-xs font-semibold ${format === 'A4' ? 'bg-slate-900 text-white' : 'text-slate-700'}`}
          >
            A4 / PDF Backup
          </button>
        </div>
        <button
          type="button"
          onClick={() => void handlePrint(false)}
          className="min-h-[44px] px-4 rounded-lg bg-teal-700 text-white text-sm font-semibold"
        >
          Print / Save PDF
        </button>
        <button
          type="button"
          onClick={() => void handlePrint(true)}
          className="min-h-[44px] px-4 rounded-lg border border-stone-300 bg-white text-slate-800 text-sm font-semibold"
        >
          Log Reprint (Duplicate)
        </button>
      </div>

      <div
        className={`${
          format === '80MM' ? 'thermal-80mm max-w-sm' : 'max-w-2xl p-8'
        } bg-white border border-stone-300 rounded-xl p-5 mx-auto space-y-3 text-slate-900`}
      >
        <div className="text-center border-b border-dashed border-stone-300 pb-2">
          <div className="font-bold text-base">DeshLine Intercity</div>
          <div className="text-xs text-slate-600">
            {format === 'A4' ? 'Official A4 Passenger Ticket & Receipt' : 'Official Passenger Ticket'}
          </div>
          {isDuplicate && (
            <div className="mt-1 inline-block px-2 py-0.5 bg-red-100 text-red-800 text-xs font-bold rounded">
              DUPLICATE COPY #{reprintCount}
            </div>
          )}
        </div>

        <div className="text-sm space-y-1 tabular-nums">
          <div className="flex justify-between">
            <span className="text-slate-600">PNR:</span>
            <span className="font-mono font-bold">{pnr}</span>
          </div>
          {state.total_poisha !== undefined && (
            <div className="flex justify-between">
              <span className="text-slate-600">Total Paid:</span>
              <span className="font-bold font-mono">{formatBDT(state.total_poisha)}</span>
            </div>
          )}
        </div>

        <div className="flex justify-center py-2">
          <QRCodeSVG value={qrValue} size={format === 'A4' ? 180 : 156} level="M" />
        </div>

        <div className="text-[11px] text-center text-slate-500 border-t border-dashed border-stone-300 pt-2">
          Signed with Ed25519 · Show QR or PNR {pnr} to Checker
        </div>
      </div>
    </div>
  )
}
