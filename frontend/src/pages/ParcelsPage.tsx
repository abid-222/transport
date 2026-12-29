import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ResponsiveList } from '../components/ResponsiveList'
import { apiFetch, formatBDT } from '../lib/api'

interface ParcelItem {
  id: string
  tracking_code: string
  sender_name: string
  receiver_name: string
  weight_kg: number
  item_type: string
  charge_poisha: number
  status: string
}

export function ParcelsPage() {
  const qc = useQueryClient()
  const [senderName, setSenderName] = useState('')
  const [senderPhone, setSenderPhone] = useState('')
  const [receiverName, setReceiverName] = useState('')
  const [receiverPhone, setReceiverPhone] = useState('')
  const [weightKg, setWeightKg] = useState('2')
  const [itemType, setItemType] = useState('Box')
  const [chargeBdt, setChargeBdt] = useState('250')
  const [msg, setMsg] = useState<string | null>(null)

  const { data = [], isLoading, error } = useQuery({
    queryKey: ['parcels'],
    queryFn: () => apiFetch<ParcelItem[]>('/support/parcels'),
  })

  const createMut = useMutation({
    mutationFn: () =>
      apiFetch<{ tracking_code: string; delivery_otp_preview: string }>('/support/parcels', {
        method: 'POST',
        body: JSON.stringify({
          sender_name: senderName,
          sender_phone: senderPhone,
          receiver_name: receiverName,
          receiver_phone: receiverPhone,
          weight_kg: Number(weightKg) || 1,
          item_type: itemType,
          charge_poisha: Math.round((Number(chargeBdt) || 0) * 100),
        }),
      }),
    onSuccess: (r) => {
      setMsg(`Parcel ${r.tracking_code} booked. Receiver OTP: ${r.delivery_otp_preview}`)
      void qc.invalidateQueries({ queryKey: ['parcels'] })
    },
    onError: (e: Error) => setMsg(`Error: ${e.message}`),
  })

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Parcel & Cargo</h1>
        <p className="text-sm text-slate-600">Book parcels with QR label, OTP delivery verification, and shift cash tracking.</p>
      </div>

      {msg && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">{msg}</div>}

      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
        <input placeholder="Sender Name" value={senderName} onChange={(e) => setSenderName(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm" />
        <input placeholder="Sender Phone" value={senderPhone} onChange={(e) => setSenderPhone(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm" />
        <input placeholder="Receiver Name" value={receiverName} onChange={(e) => setReceiverName(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm" />
        <input placeholder="Receiver Phone" value={receiverPhone} onChange={(e) => setReceiverPhone(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm" />
        <input type="number" placeholder="Weight (kg)" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm" />
        <input placeholder="Item Type" value={itemType} onChange={(e) => setItemType(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm" />
        <input type="number" placeholder="Charge (BDT)" value={chargeBdt} onChange={(e) => setChargeBdt(e.target.value)} className="min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm tabular-nums" />
        <button
          type="button"
          disabled={!senderName || !receiverName || createMut.isPending}
          onClick={() => createMut.mutate()}
          className="min-h-[44px] rounded-lg bg-teal-700 text-white text-sm font-semibold disabled:opacity-50"
        >
          Book Parcel
        </button>
      </div>

      <ResponsiveList
        data={data}
        rowKey={(r) => r.id}
        loading={isLoading}
        error={error instanceof Error ? error.message : null}
        columns={[
          { key: 'trk', header: 'Tracking', render: (r) => <span className="font-mono font-semibold">{r.tracking_code}</span> },
          { key: 'snd', header: 'Sender', render: (r) => r.sender_name },
          { key: 'rcv', header: 'Receiver', render: (r) => r.receiver_name },
          { key: 'wt', header: 'Weight', render: (r) => <span className="tabular-nums">{r.weight_kg} kg</span> },
          { key: 'chg', header: 'Charge', render: (r) => <span className="tabular-nums">{formatBDT(r.charge_poisha)}</span> },
          { key: 'st', header: 'Status', render: (r) => r.status },
        ]}
      />
    </div>
  )
}
