import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FileUploadInput } from '../components/FileUploadInput'
import { ResponsiveList } from '../components/ResponsiveList'
import { useToast } from '../components/Toast'
import { PageHeader, Panel, StatusBadge } from '../components/ui'
import { apiFetch } from '../lib/api'

interface BusItem { id: string; registration_no: string; bus_type_id: string; owner_id: string; odometer_km: number; status: 'FIT' | 'HOLD' | 'BREAKDOWN'; is_attached: boolean; next_service_km: number }
interface BusDoc { id: string; bus_id: string; doc_type: string; doc_number: string; valid_from: string; valid_to: string }

function docExpiryTone(validTo: string): { label: string; tone: 'success' | 'warning' | 'danger' } {
  const days = Math.ceil((new Date(validTo).getTime() - Date.now()) / 86400000)
  if (days < 0) return { label: 'EXPIRED', tone: 'danger' }
  if (days <= 7) return { label: `${days}d left`, tone: 'danger' }
  if (days <= 30) return { label: `${days}d left`, tone: 'warning' }
  return { label: `${days}d valid`, tone: 'success' }
}

export function FleetBusesPage() {
  const qc = useQueryClient()
  const { notify } = useToast()
  const [regNo, setRegNo] = useState('')
  const [busTypeId, setBusTypeId] = useState('')
  const [ownerId, setOwnerId] = useState('')
  const [odo, setOdo] = useState('25000')
  const [docBusId, setDocBusId] = useState('')
  const [docType, setDocType] = useState('FITNESS')
  const [docNo, setDocNo] = useState('')
  const [docTo, setDocTo] = useState('2027-12-31')
  const [docFileId, setDocFileId] = useState<string | null>(null)

  const { data = [], isLoading, error } = useQuery({ queryKey: ['buses'], queryFn: () => apiFetch<BusItem[]>('/fleet/buses') })
  const { data: docs = [] } = useQuery({ queryKey: ['bus-documents'], queryFn: () => apiFetch<BusDoc[]>('/fleet/bus-documents') })
  const { data: busTypes = [] } = useQuery({ queryKey: ['bus-types'], queryFn: () => apiFetch<{ id: string; name: string }[]>('/fleet/bus-types') })
  const { data: owners = [] } = useQuery({ queryKey: ['owners'], queryFn: () => apiFetch<{ id: string; name: string }[]>('/fleet/owners') })

  const createMut = useMutation({
    mutationFn: () => apiFetch('/fleet/buses', { method: 'POST', body: JSON.stringify({ registration_no: regNo, bus_type_id: busTypeId, owner_id: ownerId, odometer_km: Number(odo) || 0, status: 'FIT' }) }),
    onSuccess: () => { setRegNo(''); notify('Bus registered'); void qc.invalidateQueries({ queryKey: ['buses'] }) },
    onError: (e: Error) => notify(e.message, 'error'),
  })
  const statusMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => apiFetch(`/fleet/buses/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    onSuccess: () => { notify('Bus status updated'); void qc.invalidateQueries({ queryKey: ['buses'] }) },
  })
  const deleteMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/fleet/buses/${id}`, { method: 'DELETE' }),
    onSuccess: () => { notify('Bus removed'); void qc.invalidateQueries({ queryKey: ['buses'] }) },
  })
  const docMut = useMutation({
    mutationFn: () => apiFetch('/fleet/bus-documents', { method: 'POST', body: JSON.stringify({ bus_id: docBusId, doc_type: docType, doc_number: docNo, valid_from: '2026-01-01', valid_to: docTo, file_id: docFileId }) }),
    onSuccess: () => { setDocNo(''); setDocFileId(null); notify('Compliance paper added'); void qc.invalidateQueries({ queryKey: ['bus-documents'] }) },
    onError: (e: Error) => notify(e.message, 'error'),
  })

  return (
    <div className="space-y-6">
      <PageHeader title="Physical Fleet & Compliance Papers" subtitle="Manage buses, service intervals, FIT/HOLD/BREAKDOWN status, and Fitness/Permit/Tax/Insurance expiry." />

      <Panel className="p-4 grid grid-cols-1 sm:grid-cols-5 gap-3">
        <input placeholder="Reg No (DM-BA-11-5555)" value={regNo} onChange={(e) => setRegNo(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm font-mono" />
        <select value={busTypeId} onChange={(e) => setBusTypeId(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
          <option value="">Bus Type...</option>
          {busTypes.map((bt) => <option key={bt.id} value={bt.id}>{bt.name}</option>)}
        </select>
        <select value={ownerId} onChange={(e) => setOwnerId(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
          <option value="">Owner...</option>
          {owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
        <input type="number" placeholder="Odometer km" value={odo} onChange={(e) => setOdo(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm tabular-nums" />
        <button type="button" disabled={!regNo || !busTypeId || !ownerId || createMut.isPending} onClick={() => createMut.mutate()} className="min-h-[44px] rounded-lg bg-teal-700 text-white text-sm font-semibold disabled:opacity-50">Register Bus</button>
      </Panel>

      <ResponsiveList
        data={data}
        rowKey={(r) => r.id}
        loading={isLoading}
        error={error instanceof Error ? error.message : null}
        columns={[
          {
            key: 'reg',
            header: 'Bus & Coach Type',
            render: (r) => (
              <div>
                <div className="font-mono font-bold text-slate-900">{r.registration_no}</div>
                <div className="text-xs text-slate-500">{busTypes.find((b) => b.id === r.bus_type_id)?.name ?? 'Coach'} · {owners.find((o) => o.id === r.owner_id)?.name ?? 'Owner'}</div>
              </div>
            ),
          },
          {
            key: 'odo',
            header: 'Odometer / Service',
            render: (r) => (
              <div className="font-mono text-xs tabular-nums">
                <div>{r.odometer_km.toLocaleString()} km</div>
                <div className="text-slate-500">Next svc: {r.next_service_km.toLocaleString()} km</div>
              </div>
            ),
          },
          { key: 'status', header: 'Status', render: (r) => <StatusBadge label={r.status} tone={r.status === 'FIT' ? 'success' : r.status === 'HOLD' ? 'warning' : 'danger'} /> },
          {
            key: 'actions',
            header: 'Actions',
            render: (r) => (
              <div className="flex gap-1 justify-end">
                {(['FIT', 'HOLD', 'BREAKDOWN'] as const).map((st) => (
                  <button key={st} type="button" onClick={() => statusMut.mutate({ id: r.id, status: st })} disabled={r.status === st} className="min-h-[36px] px-2 rounded border border-stone-200 text-xs font-medium disabled:opacity-40">{st}</button>
                ))}
                <button type="button" onClick={() => deleteMut.mutate(r.id)} className="min-h-[36px] px-2 rounded border border-red-200 text-red-700 text-xs font-semibold">Delete</button>
              </div>
            ),
          },
        ]}
      />

      <div className="space-y-3">
        <h2 className="text-base font-bold text-slate-900">Compliance Papers (Fitness, Route Permit, Tax Token, Insurance)</h2>
        <Panel className="p-4 grid grid-cols-1 sm:grid-cols-6 gap-3">
          <select value={docBusId} onChange={(e) => setDocBusId(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
            <option value="">Select Bus...</option>
            {data.map((b) => <option key={b.id} value={b.id}>{b.registration_no}</option>)}
          </select>
          <select value={docType} onChange={(e) => setDocType(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
            <option value="FITNESS">FITNESS</option>
            <option value="ROUTE_PERMIT">ROUTE_PERMIT</option>
            <option value="TAX_TOKEN">TAX_TOKEN</option>
            <option value="INSURANCE">INSURANCE</option>
          </select>
          <input placeholder="Doc Number" value={docNo} onChange={(e) => setDocNo(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm font-mono" />
          <input type="date" value={docTo} onChange={(e) => setDocTo(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
          <FileUploadInput folder="bus-docs" label="Scan (PDF/IMG)" onUploaded={setDocFileId} />
          <button type="button" disabled={!docBusId || !docNo || docMut.isPending} onClick={() => docMut.mutate()} className="min-h-[44px] rounded-lg bg-slate-900 text-white text-sm font-semibold disabled:opacity-50">Add Paper</button>
        </Panel>

        <ResponsiveList
          data={docs}
          rowKey={(r) => r.id}
          columns={[
            { key: 'bus', header: 'Bus', render: (r) => <span className="font-mono font-semibold">{data.find((b) => b.id === r.bus_id)?.registration_no ?? 'Bus'}</span> },
            { key: 'type', header: 'Document', render: (r) => <StatusBadge label={r.doc_type} tone="info" /> },
            { key: 'no', header: 'Number', render: (r) => <span className="font-mono">{r.doc_number}</span> },
            { key: 'exp', header: 'Valid To', render: (r) => <span className="font-mono tabular-nums">{r.valid_to}</span> },
            {
              key: 'rem',
              header: 'Alert',
              render: (r) => {
                const badge = docExpiryTone(r.valid_to)
                return <StatusBadge label={badge.label} tone={badge.tone} />
              },
            },
          ]}
        />
      </div>
    </div>
  )
}
