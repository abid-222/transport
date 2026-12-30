import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ResponsiveList } from '../components/ResponsiveList'
import { useToast } from '../components/Toast'
import { PageHeader, Panel, StatusBadge } from '../components/ui'
import { apiFetch, formatBDT } from '../lib/api'

interface FareChart { id: string; name: string; effective_from: string; effective_to: string; priority: number; is_eid_special: boolean; max_non_ac_rate_per_km_poisha: number }
interface FareRule { id: string; fare_chart_id: string; route_id: string; from_stop_seq: number; to_stop_seq: number; bus_class: string; fare_poisha: number }
interface DiscountPolicy { role_code: string; max_percent: number; max_amount_poisha: number; requires_approval: boolean }

export function MasterFaresPage() {
  const qc = useQueryClient()
  const { notify } = useToast()
  const [name, setName] = useState('')
  const [fromDate, setFromDate] = useState('2026-01-01')
  const [toDate, setToDate] = useState('2026-12-31')
  const [priority, setPriority] = useState('10')
  const [isEid, setIsEid] = useState(false)
  const [ruleChartId, setRuleChartId] = useState('')
  const [ruleRouteId, setRuleRouteId] = useState('')
  const [ruleClass, setRuleClass] = useState('AC')
  const [ruleFareBdt, setRuleFareBdt] = useState('1200')
  const [discRole, setDiscRole] = useState('counter_manager')
  const [discPct, setDiscPct] = useState('10')
  const [discAmtBdt, setDiscAmtBdt] = useState('200')

  const { data = [], isLoading, error } = useQuery({ queryKey: ['fare-charts'], queryFn: () => apiFetch<FareChart[]>('/master/fare-charts') })
  const { data: routes = [] } = useQuery({ queryKey: ['routes'], queryFn: () => apiFetch<{ id: string; name: string }[]>('/master/routes') })
  const { data: rules = [] } = useQuery({ queryKey: ['fare-rules'], queryFn: () => apiFetch<FareRule[]>('/master/fare-rules') })
  const { data: policies = [] } = useQuery({ queryKey: ['discount-policies'], queryFn: () => apiFetch<DiscountPolicy[]>('/master/discount-policies') })

  const createMut = useMutation({
    mutationFn: () => apiFetch('/master/fare-charts', { method: 'POST', body: JSON.stringify({ name, effective_from: fromDate, effective_to: toDate, priority: Number(priority) || 1, is_eid_special: isEid, max_non_ac_rate_per_km_poisha: 220 }) }),
    onSuccess: () => { setName(''); notify('Fare chart created'); void qc.invalidateQueries({ queryKey: ['fare-charts'] }) },
    onError: (e: Error) => notify(e.message, 'error'),
  })

  const deleteMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/master/fare-charts/${id}`, { method: 'DELETE' }),
    onSuccess: () => { notify('Fare chart removed'); void qc.invalidateQueries({ queryKey: ['fare-charts'] }) },
    onError: (e: Error) => notify(e.message, 'error'),
  })

  const ruleMut = useMutation({
    mutationFn: () => apiFetch('/master/fare-rules', { method: 'POST', body: JSON.stringify({ fare_chart_id: ruleChartId, route_id: ruleRouteId, from_stop_seq: 1, to_stop_seq: 2, bus_class: ruleClass, fare_poisha: Math.round((Number(ruleFareBdt) || 0) * 100) }) }),
    onSuccess: () => { notify('Segment fare rule saved'); void qc.invalidateQueries({ queryKey: ['fare-rules'] }) },
    onError: (e: Error) => notify(e.message, 'error'),
  })

  const discMut = useMutation({
    mutationFn: () => apiFetch('/master/discount-policies', { method: 'PUT', body: JSON.stringify({ role_code: discRole, max_percent: Number(discPct) || 0, max_amount_poisha: Math.round((Number(discAmtBdt) || 0) * 100), requires_approval: false }) }),
    onSuccess: () => { notify('Discount policy updated'); void qc.invalidateQueries({ queryKey: ['discount-policies'] }) },
    onError: (e: Error) => notify(e.message, 'error'),
  })

  return (
    <div className="space-y-6">
      <PageHeader title="Fare Charts, Segment Rules & Role Discounts" subtitle="Date-ranged fare versions with Eid priority, BRTA Non-AC caps, and audited role discount limits." />

      <Panel className="p-4 grid grid-cols-1 sm:grid-cols-6 gap-3 items-center">
        <input placeholder="Chart Name (e.g. Eid 2027)" value={name} onChange={(e) => setName(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
        <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
        <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
        <input type="number" placeholder="Priority" value={priority} onChange={(e) => setPriority(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm tabular-nums" />
        <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={isEid} onChange={(e) => setIsEid(e.target.checked)} />Eid Special</label>
        <button type="button" disabled={!name || createMut.isPending} onClick={() => createMut.mutate()} className="min-h-[44px] rounded-lg bg-teal-700 text-white text-sm font-semibold disabled:opacity-50">Add Chart</button>
      </Panel>

      <ResponsiveList
        data={data}
        rowKey={(r) => r.id}
        loading={isLoading}
        error={error instanceof Error ? error.message : null}
        columns={[
          { key: 'name', header: 'Chart', render: (r) => <span className="font-semibold">{r.name}</span> },
          { key: 'range', header: 'Effective', render: (r) => <span className="font-mono tabular-nums">{r.effective_from} → {r.effective_to}</span> },
          { key: 'prio', header: 'Priority', render: (r) => <span className="font-mono tabular-nums">{r.priority}</span> },
          { key: 'cap', header: 'BRTA Non-AC Cap/km', render: (r) => <span className="font-mono tabular-nums">{formatBDT(r.max_non_ac_rate_per_km_poisha)}</span> },
          { key: 'eid', header: 'Type', render: (r) => <StatusBadge label={r.is_eid_special ? 'Eid Special' : 'Regular'} tone={r.is_eid_special ? 'info' : 'neutral'} /> },
          { key: 'del', header: 'Remove', render: (r) => <button type="button" onClick={() => deleteMut.mutate(r.id)} className="min-h-[36px] px-3 rounded border border-red-200 text-red-700 text-xs font-semibold">Delete</button> },
        ]}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Panel className="p-4 space-y-3">
          <h2 className="font-semibold text-sm">Add Stop-Pair Fare Rule (BRTA Cap Checked)</h2>
          <div className="grid grid-cols-2 gap-2">
            <select value={ruleChartId} onChange={(e) => setRuleChartId(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
              <option value="">Fare Chart...</option>
              {data.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select value={ruleRouteId} onChange={(e) => setRuleRouteId(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
              <option value="">Route...</option>
              {routes.map((rt) => <option key={rt.id} value={rt.id}>{rt.name}</option>)}
            </select>
            <select value={ruleClass} onChange={(e) => setRuleClass(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
              <option value="NON_AC">NON_AC</option>
              <option value="AC">AC</option>
              <option value="SLEEPER">SLEEPER</option>
            </select>
            <input type="number" placeholder="Fare (BDT)" value={ruleFareBdt} onChange={(e) => setRuleFareBdt(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm tabular-nums" />
          </div>
          <button type="button" disabled={!ruleChartId || !ruleRouteId || ruleMut.isPending} onClick={() => ruleMut.mutate()} className="w-full min-h-[44px] rounded-lg bg-slate-900 text-white text-sm font-semibold disabled:opacity-50">Save Fare Rule</button>
        </Panel>

        <Panel className="p-4 space-y-3">
          <h2 className="font-semibold text-sm">Role Discount Limits</h2>
          <div className="grid grid-cols-3 gap-2">
            <select value={discRole} onChange={(e) => setDiscRole(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
              <option value="counter_manager">Counter Manager</option>
              <option value="booking_clerk">Booking Clerk</option>
              <option value="ops_manager">Ops Manager</option>
            </select>
            <input type="number" placeholder="Max %" value={discPct} onChange={(e) => setDiscPct(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm tabular-nums" />
            <input type="number" placeholder="Max BDT" value={discAmtBdt} onChange={(e) => setDiscAmtBdt(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm tabular-nums" />
          </div>
          <button type="button" disabled={discMut.isPending} onClick={() => discMut.mutate()} className="w-full min-h-[44px] rounded-lg bg-teal-700 text-white text-sm font-semibold">Update Discount Policy</button>
        </Panel>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="space-y-2">
          <h2 className="text-base font-bold text-slate-900">Active Fare Rules ({rules.length})</h2>
          <ResponsiveList
            data={rules}
            rowKey={(r) => r.id}
            columns={[
              { key: 'rt', header: 'Route', render: (r) => routes.find((x) => x.id === r.route_id)?.name ?? 'Route' },
              { key: 'cls', header: 'Class', render: (r) => <StatusBadge label={r.bus_class} tone="info" /> },
              { key: 'seg', header: 'Stops', render: (r) => <span className="font-mono">{r.from_stop_seq} → {r.to_stop_seq}</span> },
              { key: 'fare', header: 'Fare', render: (r) => <span className="font-mono font-bold tabular-nums">{formatBDT(r.fare_poisha)}</span> },
            ]}
          />
        </div>

        <div className="space-y-2">
          <h2 className="text-base font-bold text-slate-900">Configured Role Discounts ({policies.length})</h2>
          <ResponsiveList
            data={policies}
            rowKey={(r) => r.role_code}
            columns={[
              { key: 'role', header: 'Role', render: (r) => <span className="font-mono font-semibold">{r.role_code}</span> },
              { key: 'pct', header: 'Max %', render: (r) => <span className="font-mono">{r.max_percent}%</span> },
              { key: 'amt', header: 'Max BDT', render: (r) => <span className="font-mono tabular-nums">{formatBDT(r.max_amount_poisha)}</span> },
            ]}
          />
        </div>
      </div>
    </div>
  )
}
