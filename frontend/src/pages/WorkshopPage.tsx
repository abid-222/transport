import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ResponsiveList } from '../components/ResponsiveList'
import { PageHeader, Panel, StatusBadge } from '../components/ui'
import { apiFetch, formatBDT } from '../lib/api'

interface JobCard {
  id: string
  bus_id: string
  title: string
  status: string
  odometer_km: number
}

interface PartItem {
  id: string
  sku: string
  name: string
  unit: string
  stock_qty: number
  min_stock_qty: number
  unit_cost_poisha: number
}

interface TyreItem {
  id: string
  serial_no: string
  brand: string
  purchase_cost_poisha: number
  installed_km: number
  status: string
}

interface ComplianceAlert {
  kind: string
  tier?: string
  doc_type?: string
  name?: string
  registration_no?: string
  km_to_service?: number
}

export function WorkshopPage() {
  const qc = useQueryClient()
  const [tab, setTab] = useState<'JOBS' | 'PARTS' | 'TYRES'>('JOBS')
  const [busId, setBusId] = useState('')
  const [title, setTitle] = useState('')
  const [odo, setOdo] = useState('45000')
  const [sku, setSku] = useState('')
  const [partName, setPartName] = useState('')
  const [partQty, setPartQty] = useState('10')
  const [partCost, setPartCost] = useState('1200')
  const [tyreSerial, setTyreSerial] = useState('')
  const [tyreBrand, setTyreBrand] = useState('MRF')
  const [tyreCost, setTyreCost] = useState('32000')
  const [consumePartId, setConsumePartId] = useState('')
  const [consumeJobId, setConsumeJobId] = useState('')
  const [consumeQty, setConsumeQty] = useState('1')
  const [cpkMsg, setCpkMsg] = useState<string | null>(null)

  const { data: jobs = [], isLoading: jobsLoading, error } = useQuery({
    queryKey: ['job-cards'],
    queryFn: () => apiFetch<JobCard[]>('/accounts/workshop/job-cards'),
  })
  const { data: parts = [], isLoading: partsLoading } = useQuery({
    queryKey: ['workshop-parts'],
    queryFn: () => apiFetch<PartItem[]>('/accounts/workshop/parts'),
  })
  const { data: tyres = [], isLoading: tyresLoading } = useQuery({
    queryKey: ['workshop-tyres'],
    queryFn: () => apiFetch<TyreItem[]>('/accounts/workshop/tyres'),
  })
  const { data: buses = [] } = useQuery({
    queryKey: ['buses'],
    queryFn: () => apiFetch<{ id: string; registration_no: string }[]>('/fleet/buses'),
  })
  const { data: alerts = [] } = useQuery({
    queryKey: ['compliance-alerts'],
    queryFn: () => apiFetch<ComplianceAlert[]>('/accounts/compliance/alerts'),
  })

  const createJobMut = useMutation({
    mutationFn: () =>
      apiFetch('/accounts/workshop/job-cards', {
        method: 'POST',
        body: JSON.stringify({ bus_id: busId, title, odometer_km: Number(odo) || 0 }),
      }),
    onSuccess: () => {
      setTitle('')
      void qc.invalidateQueries({ queryKey: ['job-cards'] })
    },
  })

  const createPartMut = useMutation({
    mutationFn: () =>
      apiFetch('/accounts/workshop/parts', {
        method: 'POST',
        body: JSON.stringify({
          sku,
          name: partName,
          stock_qty: Number(partQty) || 0,
          unit_cost_poisha: Math.round((Number(partCost) || 0) * 100),
        }),
      }),
    onSuccess: () => {
      setSku('')
      setPartName('')
      void qc.invalidateQueries({ queryKey: ['workshop-parts'] })
    },
  })

  const createTyreMut = useMutation({
    mutationFn: () =>
      apiFetch('/accounts/workshop/tyres', {
        method: 'POST',
        body: JSON.stringify({
          serial_no: tyreSerial,
          bus_id: busId || null,
          brand: tyreBrand,
          purchase_cost_poisha: Math.round((Number(tyreCost) || 0) * 100),
          installed_km: Number(odo) || 0,
        }),
      }),
    onSuccess: () => {
      setTyreSerial('')
      void qc.invalidateQueries({ queryKey: ['workshop-tyres'] })
    },
  })

  const consumeMut = useMutation({
    mutationFn: () =>
      apiFetch<{ remaining_stock: number; low_stock: boolean }>('/accounts/workshop/parts/consume', {
        method: 'POST',
        body: JSON.stringify({ part_id: consumePartId, job_card_id: consumeJobId, qty_used: Number(consumeQty) || 1 }),
      }),
    onSuccess: (r) => {
      setCpkMsg(`Part issued. Remaining stock: ${r.remaining_stock}${r.low_stock ? ' (LOW STOCK ALERT!)' : ''}`)
      void qc.invalidateQueries({ queryKey: ['workshop-parts'] })
    },
  })

  const checkTyreCpk = async (id: string, installedKm: number) => {
    const res = await apiFetch<{ serial_no: string; km_run: number; cost_per_km_poisha: number }>(
      `/accounts/workshop/tyres/${id}/cost-per-km?current_km=${installedKm + 25000}`,
    )
    setCpkMsg(`Tyre ${res.serial_no}: ${formatBDT(res.cost_per_km_poisha)}/km over ${res.km_run.toLocaleString()} km`)
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Workshop, Parts, Tyres & Service Alerts"
        subtitle="Job cards, spare parts inventory, tyre lifecycle, and expiring compliance papers (30/15/7 days)."
        actions={
          <div className="inline-flex rounded-lg border border-stone-300 bg-white p-0.5">
            {(['JOBS', 'PARTS', 'TYRES'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={`min-h-[38px] px-3 rounded-md text-xs font-semibold ${
                  tab === t ? 'bg-teal-700 text-white' : 'text-slate-700'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        }
      />

      {alerts.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-2">
          <h2 className="text-sm font-bold text-amber-900">Active Alerts ({alerts.length})</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {alerts.map((a, idx) => (
              <div key={idx} className="bg-white border border-amber-200 rounded-lg p-2.5 text-xs flex items-center justify-between">
                <span>
                  <span className="font-bold">{a.kind}</span> · {a.doc_type || a.name || a.registration_no}
                </span>
                {a.tier && <StatusBadge label={a.tier} tone="danger" />}
                {a.km_to_service !== undefined && <span className="font-mono">{a.km_to_service} km left</span>}
              </div>
            ))}
          </div>
        </div>
      )}

      {cpkMsg && <div className="p-3 rounded-lg bg-stone-100 border border-stone-200 text-sm text-slate-800">{cpkMsg}</div>}

      {tab === 'JOBS' && (
        <>
          <Panel className="p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
            <select value={busId} onChange={(e) => setBusId(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
              <option value="">Select Bus...</option>
              {buses.map((b) => <option key={b.id} value={b.id}>{b.registration_no}</option>)}
            </select>
            <input placeholder="Job Card Title" value={title} onChange={(e) => setTitle(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
            <input type="number" placeholder="Odometer km" value={odo} onChange={(e) => setOdo(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm tabular-nums" />
            <button type="button" disabled={!busId || !title || createJobMut.isPending} onClick={() => createJobMut.mutate()} className="min-h-[44px] rounded-lg bg-teal-700 text-white text-sm font-semibold disabled:opacity-50">
              Open Job Card
            </button>
          </Panel>
          <ResponsiveList
            data={jobs}
            rowKey={(r) => r.id}
            loading={jobsLoading}
            error={error instanceof Error ? error.message : null}
            columns={[
              { key: 'title', header: 'Job Card', render: (r) => <span className="font-semibold">{r.title}</span> },
              { key: 'odo', header: 'Odometer', render: (r) => <span className="font-mono tabular-nums">{r.odometer_km.toLocaleString()} km</span> },
              { key: 'status', header: 'Status', render: (r) => <StatusBadge label={r.status} tone="info" /> },
            ]}
          />
        </>
      )}

      {tab === 'PARTS' && (
        <>
          <Panel className="p-4 grid grid-cols-1 sm:grid-cols-5 gap-3">
            <input placeholder="SKU (e.g. BRK-01)" value={sku} onChange={(e) => setSku(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm font-mono" />
            <input placeholder="Part Name" value={partName} onChange={(e) => setPartName(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
            <input type="number" placeholder="Stock Qty" value={partQty} onChange={(e) => setPartQty(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm tabular-nums" />
            <input type="number" placeholder="Unit Cost (BDT)" value={partCost} onChange={(e) => setPartCost(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm tabular-nums" />
            <button type="button" disabled={!sku || !partName || createPartMut.isPending} onClick={() => createPartMut.mutate()} className="min-h-[44px] rounded-lg bg-teal-700 text-white text-sm font-semibold disabled:opacity-50">
              Add Part
            </button>
          </Panel>
          <Panel className="p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
            <select value={consumePartId} onChange={(e) => setConsumePartId(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
              <option value="">Issue Part...</option>
              {parts.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.stock_qty})</option>)}
            </select>
            <select value={consumeJobId} onChange={(e) => setConsumeJobId(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
              <option value="">For Job Card...</option>
              {jobs.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}
            </select>
            <input type="number" min={1} value={consumeQty} onChange={(e) => setConsumeQty(e.target.value)} placeholder="Qty" className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm tabular-nums" />
            <button type="button" disabled={!consumePartId || !consumeJobId || consumeMut.isPending} onClick={() => consumeMut.mutate()} className="min-h-[44px] rounded-lg bg-slate-900 text-white text-sm font-semibold disabled:opacity-50">
              Issue to Job Card
            </button>
          </Panel>
          <ResponsiveList
            data={parts}
            rowKey={(r) => r.id}
            loading={partsLoading}
            columns={[
              { key: 'sku', header: 'SKU', render: (r) => <span className="font-mono font-semibold">{r.sku}</span> },
              { key: 'name', header: 'Part', render: (r) => r.name },
              { key: 'qty', header: 'Stock', render: (r) => <span className="font-mono tabular-nums">{r.stock_qty} {r.unit}</span> },
              { key: 'cost', header: 'Unit Cost', render: (r) => <span className="font-mono tabular-nums">{formatBDT(r.unit_cost_poisha)}</span> },
            ]}
          />
        </>
      )}

      {tab === 'TYRES' && (
        <>
          <Panel className="p-4 grid grid-cols-1 sm:grid-cols-5 gap-3">
            <input placeholder="Tyre Serial #" value={tyreSerial} onChange={(e) => setTyreSerial(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm font-mono" />
            <input placeholder="Brand" value={tyreBrand} onChange={(e) => setTyreBrand(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
            <input type="number" placeholder="Cost (BDT)" value={tyreCost} onChange={(e) => setTyreCost(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm tabular-nums" />
            <select value={busId} onChange={(e) => setBusId(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
              <option value="">In Stock (Unmounted)</option>
              {buses.map((b) => <option key={b.id} value={b.id}>{b.registration_no}</option>)}
            </select>
            <button type="button" disabled={!tyreSerial || createTyreMut.isPending} onClick={() => createTyreMut.mutate()} className="min-h-[44px] rounded-lg bg-teal-700 text-white text-sm font-semibold disabled:opacity-50">
              Register Tyre
            </button>
          </Panel>
          <ResponsiveList
            data={tyres}
            rowKey={(r) => r.id}
            loading={tyresLoading}
            columns={[
              { key: 'ser', header: 'Serial #', render: (r) => <span className="font-mono font-semibold">{r.serial_no}</span> },
              { key: 'brd', header: 'Brand', render: (r) => r.brand },
              { key: 'cost', header: 'Purchase Cost', render: (r) => <span className="font-mono tabular-nums">{formatBDT(r.purchase_cost_poisha)}</span> },
              { key: 'km', header: 'Installed km', render: (r) => <span className="font-mono tabular-nums">{r.installed_km.toLocaleString()}</span> },
              { key: 'st', header: 'Status', render: (r) => <StatusBadge label={r.status} tone="info" /> },
              {
                key: 'cpk',
                header: 'Cost/km',
                render: (r) => (
                  <button type="button" onClick={() => void checkTyreCpk(r.id, r.installed_km)} className="min-h-[36px] px-3 rounded border border-stone-300 text-xs font-semibold">
                    Calc Cost/km
                  </button>
                ),
              },
            ]}
          />
        </>
      )}
    </div>
  )
}
