import { useState } from 'react'
import { Ban, Check, Clock, Disc, DoorOpen, Layers, Lock } from 'lucide-react'

export interface SeatNode {
  seat_id: string
  seat_label: string
  deck: 'LOWER' | 'UPPER'
  row_no: number
  col_no: number
  seat_type: string
  state: 'AVAILABLE' | 'HELD' | 'SOLD' | 'BLOCKED' | 'PARTIAL'
}

interface SeatMap2DProps {
  seats: SeatNode[]
  selectedIds: string[]
  onToggleSeat: (seat: SeatNode) => void
}

const STATE_CLASSES: Record<string, string> = {
  AVAILABLE: 'bg-white border-emerald-400 text-slate-900 hover:bg-emerald-50',
  SELECTED: 'bg-teal-700 border-teal-800 text-white ring-2 ring-teal-500/40 shadow-sm',
  HELD: 'bg-amber-50 border-amber-300 text-amber-900 cursor-not-allowed opacity-85',
  SOLD: 'bg-sky-50 border-sky-300 text-sky-900 cursor-not-allowed opacity-85',
  BLOCKED: 'bg-red-50 border-red-300 text-red-900 cursor-not-allowed opacity-80',
  PARTIAL: 'bg-violet-50 border-violet-300 text-violet-900 hover:bg-violet-100',
}

function stateIcon(state: string) {
  switch (state) {
    case 'SELECTED':
      return <Check size={12} aria-hidden="true" />
    case 'HELD':
      return <Clock size={12} aria-hidden="true" />
    case 'SOLD':
      return <Lock size={12} aria-hidden="true" />
    case 'BLOCKED':
      return <Ban size={12} aria-hidden="true" />
    case 'PARTIAL':
      return <Layers size={12} aria-hidden="true" />
    default:
      return null
  }
}

export function SeatMap2D({ seats, selectedIds, onToggleSeat }: SeatMap2DProps) {
  const decks = Array.from(new Set(seats.map((s) => s.deck)))
  const [preferredDeck, setActiveDeck] = useState<'LOWER' | 'UPPER'>('LOWER')
  const activeDeck = decks.includes(preferredDeck) ? preferredDeck : (decks[0] ?? 'LOWER')

  const deckSeats = seats.filter((s) => s.deck === activeDeck)
  const rows = Array.from(new Set(deckSeats.map((s) => s.row_no))).sort((a, b) => a - b)
  const maxCol = Math.max(1, ...deckSeats.map((s) => s.col_no))
  const aisleAfterCol = maxCol === 4 ? 2 : 1

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5 text-xs">
          {[
            ['AVAILABLE', 'Available', 'bg-white border-emerald-400 text-slate-900'],
            ['SELECTED', 'Selected', 'bg-teal-700 border-teal-800 text-white'],
            ['HELD', 'Held', 'bg-amber-50 border-amber-300 text-amber-900'],
            ['SOLD', 'Sold', 'bg-sky-50 border-sky-300 text-sky-900'],
            ['PARTIAL', 'Partial', 'bg-violet-50 border-violet-300 text-violet-900'],
          ].map(([k, label, cls]) => (
            <span key={k} className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border font-medium ${cls}`}>
              {stateIcon(k)}
              {label}
            </span>
          ))}
        </div>

        {decks.length > 1 && (
          <div className="inline-flex rounded-lg border border-stone-200 bg-white p-0.5">
            {decks.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setActiveDeck(d)}
                className={`min-h-[36px] px-3 rounded-md text-xs font-semibold ${
                  activeDeck === d ? 'bg-slate-900 text-white' : 'text-slate-600'
                }`}
              >
                {d} DECK
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Bus chassis outline */}
      <div className="bg-white border-2 border-stone-300 rounded-2xl p-4 max-w-md mx-auto shadow-xs">
        <div className="flex items-center justify-between pb-3 mb-3 border-b-2 border-dashed border-stone-200 text-xs font-bold text-slate-600">
          <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded bg-stone-100">
            <DoorOpen size={14} className="text-teal-700" />
            ENTRY DOOR
          </span>
          <span className="text-[10px] tracking-widest text-slate-400">FRONT WINDSHIELD</span>
          <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded bg-slate-900 text-white">
            <Disc size={14} />
            DRIVER
          </span>
        </div>

        <div role="grid" aria-label={`${activeDeck} deck seat map`} className="space-y-2">
          {rows.map((r) => {
            const rowSeats = deckSeats.filter((s) => s.row_no === r).sort((a, b) => a.col_no - b.col_no)
            const left = rowSeats.filter((s) => s.col_no <= aisleAfterCol)
            const right = rowSeats.filter((s) => s.col_no > aisleAfterCol)
            const renderSeat = (seat: SeatNode) => {
              const isSelected = selectedIds.includes(seat.seat_id)
              const effective = isSelected ? 'SELECTED' : seat.state
              const disabled = seat.state === 'HELD' || seat.state === 'SOLD' || seat.state === 'BLOCKED'
              return (
                <button
                  key={seat.seat_id}
                  type="button"
                  disabled={disabled}
                  onClick={() => onToggleSeat(seat)}
                  aria-label={`Seat ${seat.seat_label}, ${effective}`}
                  aria-pressed={isSelected}
                  className={`min-h-[46px] min-w-[46px] flex-1 rounded-lg border text-xs font-mono font-bold tabular-nums flex flex-col items-center justify-center gap-0.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                    STATE_CLASSES[effective]
                  }`}
                >
                  <span className="flex items-center gap-1">
                    {stateIcon(effective)}
                    {seat.seat_label}
                  </span>
                </button>
              )
            }

            return (
              <div key={r} className="flex items-center gap-2">
                <div className="flex flex-1 gap-2">{left.map(renderSeat)}</div>
                <div className="w-6 text-center text-[10px] font-mono text-stone-300 select-none">|</div>
                <div className="flex flex-1 gap-2">{right.map(renderSeat)}</div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
