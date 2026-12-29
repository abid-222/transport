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
      <div className="no-print flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void handlePrint(false)}
          className="min-h-[44px] px-4 rounded-lg bg-teal-700 text-white text-sm font-semibold"
        >
          Print 80mm Thermal / A4 PDF
        </button>
        <button
          type="button"
          onClick={() => void handlePrint(true)}
          className="min-h-[44px] px-4 rounded-lg border border-slate-300 bg-white text-slate-800 text-sm font-semibold"
        >
          Log Reprint (Duplicate)
        </button>
      </div>

      <div className="thermal-80mm bg-white border border-slate-300 rounded-xl p-5 max-w-sm mx-auto space-y-3 text-slate-900">
        <div className="text-center border-b border-dashed border-slate-300 pb-2">
          <div className="font-bold text-base">DeshLine Intercity</div>
          <div className="text-xs text-slate-600">Official Passenger Ticket</div>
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
              <span className="font-bold">{formatBDT(state.total_poisha)}</span>
            </div>
          )}
        </div>

        <div className="flex justify-center py-2">
          <QRCodeSVG value={qrValue} size={156} level="M" />
        </div>

        <div className="text-[11px] text-center text-slate-500 border-t border-dashed border-slate-300 pt-2">
          Signed with Ed25519 · Show QR or PNR {pnr} to Checker
        </div>
      </div>
    </div>
  )
}
