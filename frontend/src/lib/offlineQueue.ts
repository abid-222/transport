import { apiFetch } from './api'

export interface OutboxItem {
  id: string
  endpoint: string
  payload: Record<string, unknown>
  createdAt: string
  status: 'PENDING' | 'CONFLICT'
  conflictMessage?: string
}

const OUTBOX_KEY = 'deshline_ops_outbox'
const BUNDLE_KEY = 'deshline_offline_manifest'

export function loadOutbox(): OutboxItem[] {
  try {
    return JSON.parse(localStorage.getItem(OUTBOX_KEY) || '[]')
  } catch {
    return []
  }
}

export function saveOutbox(items: OutboxItem[]) {
  localStorage.setItem(OUTBOX_KEY, JSON.stringify(items))
}

export function enqueueOfflineAction(endpoint: string, payload: Record<string, unknown>): OutboxItem {
  const item: OutboxItem = {
    id: crypto.randomUUID(),
    endpoint,
    payload: { ...payload, idempotency_key: payload.idempotency_key || crypto.randomUUID() },
    createdAt: new Date().toISOString(),
    status: 'PENDING',
  }
  const current = loadOutbox()
  current.push(item)
  saveOutbox(current)
  return item
}

export function cacheTodayBundle(bundle: unknown) {
  localStorage.setItem(BUNDLE_KEY, JSON.stringify(bundle))
}

export function getCachedBundle<T>(): T | null {
  try {
    const raw = localStorage.getItem(BUNDLE_KEY)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

export async function syncOutbox(): Promise<{ synced: number; conflicts: OutboxItem[] }> {
  const items = loadOutbox()
  const remaining: OutboxItem[] = []
  let synced = 0

  for (const item of items) {
    if (item.status === 'CONFLICT') {
      remaining.push(item)
      continue
    }
    try {
      await apiFetch(item.endpoint, {
        method: 'POST',
        body: JSON.stringify(item.payload),
      })
      synced += 1
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sync error'
      if (msg.toLowerCase().includes('conflict')) {
        remaining.push({ ...item, status: 'CONFLICT', conflictMessage: msg })
      } else {
        remaining.push(item)
      }
    }
  }

  saveOutbox(remaining)
  return { synced, conflicts: remaining.filter((i) => i.status === 'CONFLICT') }
}
