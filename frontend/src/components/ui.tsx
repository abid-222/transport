import React from 'react'

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string
  subtitle?: string
  actions?: React.ReactNode
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b border-stone-200">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-[-0.02em] text-slate-900 leading-tight">
          {title}
        </h1>
        {subtitle && <p className="mt-1 text-sm text-slate-600">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Panel({
  children,
  className = '',
}: {
  children: React.ReactNode
  className?: string
}) {
  return (
    <div className={`bg-white border border-stone-200 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] ${className}`}>
      {children}
    </div>
  )
}

const TONE_MAP: Record<string, string> = {
  success: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  warning: 'bg-amber-50 text-amber-800 border-amber-200',
  danger: 'bg-red-50 text-red-800 border-red-200',
  info: 'bg-sky-50 text-sky-800 border-sky-200',
  neutral: 'bg-stone-100 text-slate-700 border-stone-200',
}

export function StatusBadge({
  label,
  tone = 'neutral',
}: {
  label: string
  tone?: 'success' | 'warning' | 'danger' | 'info' | 'neutral'
}) {
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-xs font-semibold tracking-wide ${
        TONE_MAP[tone] || TONE_MAP.neutral
      }`}
    >
      {label}
    </span>
  )
}
