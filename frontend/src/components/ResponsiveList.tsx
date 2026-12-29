import React from 'react'
import { en } from '../i18n/en'

export interface Column<T> {
  key: string
  header: string
  render: (row: T) => React.ReactNode
  className?: string
}

interface ResponsiveListProps<T> {
  data: T[]
  columns: Column<T>[]
  rowKey: (row: T) => string
  loading?: boolean
  error?: string | null
  emptyText?: string
  onRowClick?: (row: T) => void
}

export function ResponsiveList<T>({
  data,
  columns,
  rowKey,
  loading,
  error,
  emptyText = en.common.empty,
  onRowClick,
}: ResponsiveListProps<T>) {
  if (loading) {
    return (
      <div className="bg-white border border-stone-200 rounded-xl p-4 space-y-3" aria-busy="true">
        {[1, 2, 3].map((n) => (
          <div key={n} className="h-10 rounded-lg bg-stone-100 animate-pulse" />
        ))}
      </div>
    )
  }

  if (error) {
    return (
      <div role="alert" className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700">
        {en.common.errorPrefix} {error}
      </div>
    )
  }

  if (data.length === 0) {
    return (
      <div className="bg-white border border-stone-200 rounded-xl p-8 text-sm text-slate-500 text-center">
        {emptyText}
      </div>
    )
  }

  return (
    <>
      {/* Desktop table */}
      <div className="hidden md:block bg-white border border-stone-200 rounded-xl overflow-x-auto shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-stone-200 bg-stone-50 text-[11px] font-bold text-slate-600 uppercase tracking-[0.06em]">
              {columns.map((c) => (
                <th key={c.key} className={`px-4 py-3 ${c.className ?? ''}`}>
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100 text-sm">
            {data.map((row) => (
              <tr
                key={rowKey(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={onRowClick ? 'hover:bg-stone-50 cursor-pointer transition-colors' : 'hover:bg-stone-50/60'}
              >
                {columns.map((c) => (
                  <td key={c.key} className={`px-4 py-3 ${c.className ?? ''}`}>
                    {c.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile cards (360px+) */}
      <div className="md:hidden space-y-2.5">
        {data.map((row) => (
          <div
            key={rowKey(row)}
            onClick={onRowClick ? () => onRowClick(row) : undefined}
            className="bg-white border border-stone-200 rounded-xl p-4 space-y-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
          >
            {columns.map((c) => (
              <div key={c.key} className="flex items-start justify-between gap-3 text-sm">
                <span className="text-xs font-semibold text-slate-500 shrink-0">{c.header}</span>
                <div className="text-right text-slate-900 font-medium break-words">{c.render(row)}</div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </>
  )
}
