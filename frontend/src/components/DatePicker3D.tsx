import { useEffect, useMemo, useRef, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react'

interface DatePicker3DProps {
  value: string // YYYY-MM-DD or ''
  onChange: (dateStr: string) => void
  allowClear?: boolean
  placeholder?: string
  label?: string
  compact?: boolean
}

function toDhakaYMD(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(d)
}

function addDaysYMD(baseYmd: string, days: number): string {
  const [y, m, d] = baseYmd.split('-').map(Number)
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1))
  dt.setUTCDate(dt.getUTCDate() + days)
  return dt.toISOString().slice(0, 10)
}

function formatReadable(ymd: string): string {
  if (!ymd) return 'All Dates'
  const [y, m, d] = ymd.split('-').map(Number)
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1))
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(dt)
}

function getCardParts(ymd: string, todayYmd: string) {
  const [y, m, d] = ymd.split('-').map(Number)
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1))
  const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' }).format(dt)
  const month = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' }).format(dt)
  const day = String(d).padStart(2, '0')
  const tag = ymd === todayYmd ? 'Today' : ymd === addDaysYMD(todayYmd, 1) ? 'Tomorrow' : weekday
  return { weekday, month, day, tag }
}

export function DatePicker3D({
  value,
  onChange,
  allowClear = false,
  placeholder = 'Select Date',
  compact = false,
}: DatePicker3DProps) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement | null>(null)
  const todayYmd = useMemo(() => toDhakaYMD(new Date()), [])
  const [windowStart, setWindowStart] = useState(todayYmd)

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    if (open) document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [open])

  const upcomingDays = useMemo(
    () => Array.from({ length: 8 }, (_, i) => addDaysYMD(windowStart, i)),
    [windowStart],
  )

  return (
    <div ref={rootRef} className="relative">
      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`w-full flex items-center justify-between gap-2 rounded-xl border bg-white text-left transition-all cursor-pointer ${
          compact ? 'min-h-[40px] px-2.5 text-xs' : 'min-h-[42px] px-3 text-xs'
        } ${
          open
            ? 'border-teal-700 ring-2 ring-teal-600/20 shadow-sm'
            : 'border-stone-300 hover:border-teal-600'
        }`}
      >
        <span className="flex items-center gap-2 min-w-0">
          <CalendarDays size={15} className="text-teal-700 shrink-0" />
          <span className={`truncate font-semibold ${value ? 'text-slate-900' : 'text-slate-500'}`}>
            {value ? formatReadable(value) : placeholder}
          </span>
        </span>
        {allowClear && value && (
          <span
            role="button"
            tabIndex={0}
            aria-label="Clear date"
            onClick={(e) => {
              e.stopPropagation()
              onChange('')
              setOpen(false)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.stopPropagation()
                onChange('')
                setOpen(false)
              }
            }}
            className="w-5 h-5 rounded-md flex items-center justify-center text-slate-400 hover:bg-stone-100 hover:text-slate-700"
          >
            <X size={12} />
          </span>
        )}
      </button>

      {/* 3D Perspective Date Selector Popover */}
      {open && (
        <div
          className="absolute right-0 sm:left-0 mt-2 w-[320px] sm:w-[390px] z-50 rounded-2xl bg-[#0c1219] text-white border border-slate-700/90 shadow-[0_24px_60px_-12px_rgba(12,18,25,0.65)] p-4 space-y-3.5 animate-swap-up-3d"
          style={{ perspective: '1000px' }}
        >
          <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
            <div>
              <div className="text-xs font-bold text-amber-400 uppercase tracking-wider">3D Date Selector</div>
              <div className="text-[11px] text-slate-400">Pick journey date (Asia/Dhaka)</div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setWindowStart((w) => addDaysYMD(w, -4))}
                aria-label="Previous days"
                className="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/15 flex items-center justify-center text-slate-300"
              >
                <ChevronLeft size={15} />
              </button>
              <button
                type="button"
                onClick={() => setWindowStart(todayYmd)}
                className="px-2 h-8 rounded-lg bg-white/5 hover:bg-white/15 text-[11px] font-semibold text-teal-300"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setWindowStart((w) => addDaysYMD(w, 4))}
                aria-label="Next days"
                className="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/15 flex items-center justify-center text-slate-300"
              >
                <ChevronRight size={15} />
              </button>
            </div>
          </div>

          {/* 3D Floating Date Cards Grid */}
          <div className="grid grid-cols-4 gap-2" style={{ transformStyle: 'preserve-3d' }}>
            {upcomingDays.map((ymd) => {
              const parts = getCardParts(ymd, todayYmd)
              const active = value === ymd
              return (
                <button
                  key={ymd}
                  type="button"
                  onClick={() => {
                    onChange(ymd)
                    setOpen(false)
                  }}
                  className={`group p-2.5 rounded-xl border text-center transition-all duration-200 cursor-pointer ${
                    active
                      ? 'bg-gradient-to-b from-teal-500 to-teal-700 border-teal-300 text-white shadow-[0_10px_24px_-4px_rgba(20,184,166,0.55)] -translate-y-1 scale-[1.03]'
                      : 'bg-white/[0.06] border-white/10 text-slate-200 hover:bg-white/15 hover:border-amber-400/50 hover:-translate-y-1 hover:shadow-lg'
                  }`}
                >
                  <div className={`text-[10px] font-bold uppercase ${active ? 'text-teal-100' : 'text-amber-400'}`}>
                    {parts.tag}
                  </div>
                  <div className="text-lg font-extrabold font-mono leading-tight mt-0.5">{parts.day}</div>
                  <div className={`text-[10px] ${active ? 'text-teal-100' : 'text-slate-400'}`}>{parts.month}</div>
                </button>
              )
            })}
          </div>

          {/* Custom Calendar Jump + Clear */}
          <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2">
            <input
              type="date"
              value={value}
              onChange={(e) => {
                onChange(e.target.value)
                if (e.target.value) setOpen(false)
              }}
              className="flex-1 min-h-[36px] px-2.5 rounded-lg bg-black/40 border border-white/15 text-xs text-white tabular-nums"
            />
            {allowClear && (
              <button
                type="button"
                onClick={() => {
                  onChange('')
                  setOpen(false)
                }}
                className="min-h-[36px] px-3 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-slate-200"
              >
                All Dates
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
