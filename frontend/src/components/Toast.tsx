import React, { createContext, useCallback, useContext, useState } from 'react'
import { CheckCircle2, AlertCircle, X } from 'lucide-react'

interface ToastItem {
  id: string
  message: string
  tone: 'success' | 'error'
}

interface ToastContextValue {
  notify: (message: string, tone?: 'success' | 'error') => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])

  const notify = useCallback((message: string, tone: 'success' | 'error' = 'success') => {
    const id = crypto.randomUUID()
    setItems((prev) => [...prev, { id, message, tone }])
    window.setTimeout(() => {
      setItems((prev) => prev.filter((i) => i.id !== id))
    }, 4000)
  }, [])

  return (
    <ToastContext.Provider value={{ notify }}>
      {children}
      <div className="no-print fixed bottom-20 md:bottom-5 right-4 z-50 space-y-2 max-w-sm w-[calc(100vw-2rem)]">
        {items.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`flex items-center justify-between gap-2 px-4 py-3 rounded-xl shadow-lg border text-sm font-medium ${
              t.tone === 'error'
                ? 'bg-red-950 text-red-100 border-red-800'
                : 'bg-slate-900 text-white border-slate-700'
            }`}
          >
            <span className="flex items-center gap-2">
              {t.tone === 'error' ? <AlertCircle size={16} className="text-red-400 shrink-0" /> : <CheckCircle2 size={16} className="text-teal-400 shrink-0" />}
              <span>{t.message}</span>
            </span>
            <button
              type="button"
              onClick={() => setItems((prev) => prev.filter((i) => i.id !== t.id))}
              aria-label="Dismiss"
              className="p-1 rounded hover:bg-white/10"
            >
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside ToastProvider')
  return ctx
}
