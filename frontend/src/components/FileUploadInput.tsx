import { useState } from 'react'
import { Upload } from 'lucide-react'
import { getAccessToken } from '../lib/api'

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api/v1'

export function FileUploadInput({
  folder = 'uploads',
  label = 'Attach Receipt / Photo (JPG, PNG, PDF <= 5MB)',
  onUploaded,
}: {
  folder?: string
  label?: string
  onUploaded: (fileId: string) => void
}) {
  const [status, setStatus] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)

  const handleFile = async (file: File | undefined) => {
    if (!file) return
    setUploading(true)
    setStatus(null)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const token = getAccessToken()
      const res = await fetch(`${API_BASE}/files/upload?folder=${encodeURIComponent(folder)}`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include',
        body: fd,
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: res.statusText }))
        throw new Error(err.detail || 'Upload failed')
      }
      const data = (await res.json()) as { id: string; size_bytes: number }
      onUploaded(data.id)
      setStatus(`Uploaded (${Math.round(data.size_bytes / 1024)} KB)`)
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Upload failed')
    } finally {
      setUploading(false)
    }
  }

  return (
    <label className="flex items-center justify-between gap-2 min-h-[44px] px-3 rounded-lg border border-dashed border-stone-300 bg-stone-50 text-xs text-slate-700 cursor-pointer hover:bg-stone-100">
      <span className="flex items-center gap-2 truncate">
        <Upload size={14} className="text-teal-700 shrink-0" />
        <span className="truncate">{uploading ? 'Uploading...' : status || label}</span>
      </span>
      <input
        type="file"
        accept="image/jpeg,image/png,application/pdf"
        className="hidden"
        onChange={(e) => void handleFile(e.target.files?.[0])}
      />
    </label>
  )
}
