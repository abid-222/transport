import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ResponsiveList } from '../components/ResponsiveList'
import { useToast } from '../components/Toast'
import { PageHeader, Panel, StatusBadge } from '../components/ui'
import { apiFetch, formatBDT, formatDhakaTime } from '../lib/api'

interface SettlementItem {
  id: string
  owner_id: string
  period_start: string
  period_end: string
  ticket_sales_poisha: number
  parcel_sales_poisha: number
  refunds_poisha: number
  commission_poisha: number
  trip_expenses_poisha: number
  net_payable_poisha: number
  status: string
}

interface ExpenseItem { id: string; category: string; amount_poisha: number; status: string }
interface PayrollRunItem { id: string; period_month: string; status: string; staff_count: number; total_net_poisha: number; created_at: string }

export function AccountsPage() {
  const qc = useQueryClient()
  const { notify } = useToast()
  const [ownerId, setOwnerId] = useState('')
  const [start, setStart] = useState('2026-12-01')
  const [end, setEnd] = useState('2026-12-31')
  const [payrollMonth, setPayrollMonth] = useState(() => new Date().toISOString().slice(0, 7))
  const [newOwnerName, setNewOwnerName] = useState('')
  const [newOwnerPhone, setNewOwnerPhone] = useState('')
  const [newOwnerModel, setNewOwnerModel] = useState('COMMISSION')
  const [newOwnerRate, setNewOwnerRate] = useState('15')

  const { data = [], isLoading, error } = useQuery({ queryKey: ['owner-settlements'], queryFn: () => apiFetch<SettlementItem[]>('/accounts/owner-settlements') })
  const { data: expenses = [] } = useQuery({ queryKey: ['trip-expenses'], queryFn: () => apiFetch<ExpenseItem[]>('/accounts/expenses') })
  const { data: payrolls = [] } = useQuery({ queryKey: ['payroll-runs'], queryFn: () => apiFetch<PayrollRunItem[]>('/accounts/payroll') })
  const { data: owners = [] } = useQuery({ queryKey: ['owners'], queryFn: () => apiFetch<{ id: string; name: string; settlement_model: string }[]>('/fleet/owners') })

  const genMut = useMutation({
    mutationFn: () => apiFetch('/accounts/owner-settlements', { method: 'POST', body: JSON.stringify({ owner_id: ownerId, period_start: start, period_end: end }) }),
    onSuccess: () => { notify('Owner settlement generated'); void qc.invalidateQueries({ queryKey: ['owner-settlements'] }) },
    onError: (e: Error) => notify(e.message, 'error'),
  })

  const closeMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/accounts/owner-settlements/${id}/close`, { method: 'POST' }),
    onSuccess: () => { notify('Statement closed & locked'); void qc.invalidateQueries({ queryKey: ['owner-settlements'] }) },
  })

  const approveExpMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/accounts/expenses/${id}/approve`, { method: 'POST' }),
    onSuccess: () => { notify('Trip expense approved'); void qc.invalidateQueries({ queryKey: ['trip-expenses'] }) },
  })

  const payrollMut = useMutation({
    mutationFn: () => apiFetch<{ total_net_poisha: number }>(`/accounts/payroll/${payrollMonth}`, { method: 'POST' }),
    onSuccess: (r) => { notify(`Payroll generated: ${formatBDT(r.total_net_poisha)}`); void qc.invalidateQueries({ queryKey: ['payroll-runs'] }) },
    onError: (e: Error) => notify(e.message, 'error'),
  })

  const createOwnerMut = useMutation({
    mutationFn: () =>
      apiFetch('/fleet/owners', {
        method: 'POST',
        body: JSON.stringify({
          name: newOwnerName,
          phone: newOwnerPhone,
          settlement_model: newOwnerModel,
          commission_rate_bps: Math.round((Number(newOwnerRate) || 15) * 100),
          fixed_rent_poisha: newOwnerModel === 'FIXED_RENT' ? Math.round((Number(newOwnerRate) || 0) * 100) : 0,
        }),
      }),
    onSuccess: () => { setNewOwnerName(''); setNewOwnerPhone(''); notify('Bus owner registered'); void qc.invalidateQueries({ queryKey: ['owners'] }) },
    onError: (e: Error) => notify(e.message, 'error'),
  })

  const totalPayable = data.reduce((acc, s) => acc + s.net_payable_poisha, 0)
  const pendingExpCount = expenses.filter((e) => e.status === 'PENDING').length

  return (
    <div className="space-y-6">
      <PageHeader
        title="Accounts, Payroll & Owner Settlements"
        subtitle="Commission & fixed-rent owner statements, trip expense approvals, and monthly crew payroll."
        actions={
          <div className="flex items-center gap-2">
            <input type="month" value={payrollMonth} onChange={(e) => setPayrollMonth(e.target.value)} className="min-h-[40px] px-3 rounded-lg border border-stone-300 bg-white text-sm" />
            <button type="button" onClick={() => payrollMut.mutate()} className="min-h-[40px] px-3.5 rounded-lg bg-slate-900 text-white text-xs font-semibold">Run Payroll</button>
          </div>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Panel className="p-4"><div className="text-xs text-slate-500 font-semibold uppercase">Total Owner Payable</div><div className="mt-1 text-xl font-extrabold font-mono">{formatBDT(totalPayable)}</div></Panel>
        <Panel className="p-4"><div className="text-xs text-slate-500 font-semibold uppercase">Pending Trip Expenses</div><div className="mt-1 text-xl font-extrabold font-mono">{pendingExpCount}</div></Panel>
        <Panel className="p-4"><div className="text-xs text-slate-500 font-semibold uppercase">Payroll Runs</div><div className="mt-1 text-xl font-extrabold font-mono">{payrolls.length}</div></Panel>
      </div>

      <Panel className="p-4 grid grid-cols-1 sm:grid-cols-5 gap-3">
        <input placeholder="New Owner Name" value={newOwnerName} onChange={(e) => setNewOwnerName(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
        <input placeholder="Owner Phone" value={newOwnerPhone} onChange={(e) => setNewOwnerPhone(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm font-mono" />
        <select value={newOwnerModel} onChange={(e) => setNewOwnerModel(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
          <option value="COMMISSION">COMMISSION (%)</option>
          <option value="FIXED_RENT">FIXED_RENT (BDT)</option>
        </select>
        <input type="number" placeholder={newOwnerModel === 'COMMISSION' ? 'Commission %' : 'Rent (BDT)'} value={newOwnerRate} onChange={(e) => setNewOwnerRate(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm tabular-nums" />
        <button type="button" disabled={!newOwnerName || !newOwnerPhone || createOwnerMut.isPending} onClick={() => createOwnerMut.mutate()} className="min-h-[44px] rounded-lg bg-slate-900 text-white text-sm font-semibold disabled:opacity-50">Add Bus Owner</button>
      </Panel>

      <Panel className="p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
        <select value={ownerId} onChange={(e) => setOwnerId(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 bg-white text-sm">
          <option value="">Select Owner for Statement...</option>
          {owners.map((o) => <option key={o.id} value={o.id}>{o.name} ({o.settlement_model})</option>)}
        </select>
        <input type="date" value={start} onChange={(e) => setStart(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
        <input type="date" value={end} onChange={(e) => setEnd(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-stone-300 text-sm" />
        <button type="button" disabled={!ownerId || genMut.isPending} onClick={() => genMut.mutate()} className="min-h-[44px] rounded-lg bg-teal-700 text-white text-sm font-semibold disabled:opacity-50">Generate Statement</button>
      </Panel>

      <ResponsiveList
        data={data}
        rowKey={(r) => r.id}
        loading={isLoading}
        error={error instanceof Error ? error.message : null}
        columns={[
          { key: 'own', header: 'Owner', render: (r) => <span className="font-semibold">{owners.find((o) => o.id === r.owner_id)?.name ?? 'Owner'}</span> },
          { key: 'period', header: 'Period', render: (r) => <span className="font-mono tabular-nums">{r.period_start} → {r.period_end}</span> },
          { key: 'tkt', header: 'Tickets', render: (r) => <span className="font-mono tabular-nums">{formatBDT(r.ticket_sales_poisha)}</span> },
          { key: 'exp', header: 'Expenses', render: (r) => <span className="font-mono tabular-nums">{formatBDT(r.trip_expenses_poisha)}</span> },
          { key: 'net', header: 'Owner Payable', render: (r) => <span className="font-mono tabular-nums font-bold">{formatBDT(r.net_payable_poisha)}</span> },
          { key: 'st', header: 'Status', render: (r) => <StatusBadge label={r.status} tone={r.status === 'CLOSED' ? 'success' : 'warning'} /> },
          {
            key: 'act',
            header: 'Action',
            render: (r) =>
              r.status === 'DRAFT' ? (
                <button type="button" onClick={() => closeMut.mutate(r.id)} className="min-h-[36px] px-3 rounded bg-slate-900 text-white text-xs font-semibold">Close & Lock</button>
              ) : (
                <span className="text-xs text-slate-400">Immutable</span>
              ),
          },
        ]}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="space-y-2">
          <h2 className="text-base font-bold text-slate-900">Trip Expense Approvals</h2>
          <ResponsiveList
            data={expenses}
            rowKey={(r) => r.id}
            columns={[
              { key: 'cat', header: 'Category', render: (r) => r.category },
              { key: 'amt', header: 'Amount', render: (r) => <span className="font-mono tabular-nums">{formatBDT(r.amount_poisha)}</span> },
              { key: 'st', header: 'Status', render: (r) => <StatusBadge label={r.status} tone={r.status === 'APPROVED' ? 'success' : 'warning'} /> },
              {
                key: 'app',
                header: 'Approve',
                render: (r) =>
                  r.status === 'PENDING' ? (
                    <button type="button" onClick={() => approveExpMut.mutate(r.id)} className="min-h-[36px] px-3 rounded bg-teal-700 text-white text-xs font-semibold">Approve</button>
                  ) : (
                    '—'
                  ),
              },
            ]}
          />
        </div>

        <div className="space-y-2">
          <h2 className="text-base font-bold text-slate-900">Payroll Runs</h2>
          <ResponsiveList
            data={payrolls}
            rowKey={(r) => r.id}
            columns={[
              { key: 'mo', header: 'Month', render: (r) => <span className="font-mono font-bold">{r.period_month}</span> },
              { key: 'stf', header: 'Staff', render: (r) => <span className="font-mono">{r.staff_count}</span> },
              { key: 'net', header: 'Total Net', render: (r) => <span className="font-mono tabular-nums font-bold">{formatBDT(r.total_net_poisha)}</span> },
              { key: 'dt', header: 'Created', render: (r) => <span className="font-mono text-xs">{formatDhakaTime(r.created_at)}</span> },
            ]}
          />
        </div>
      </div>
    </div>
  )
}
