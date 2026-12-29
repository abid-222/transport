import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { apiFetch } from '../lib/api'

export function IncidentsPage() {
  const [tripId, setTripId] = useState('')
  const [incidentType, setIncidentType] = useState('DEFECT')
  const [description, setDescription] = useState('')
  const [msg, setMsg] = useState<string | null>(null)

  const reportMut = useMutation({
    mutationFn: () =>
      apiFetch<{ incident_id: string; job_card_id: string | null }>('/support/incidents', {
        method: 'POST',
        body: JSON.stringify({ trip_id: tripId.trim(), incident_type: incidentType, description }),
      }),
    onSuccess: (r) =>
      setMsg(`Incident ${r.incident_id} logged.${r.job_card_id ? ` Auto-created Workshop Job Card: ${r.job_card_id}` : ''}`),
    onError: (e: Error) => setMsg(`Error: ${e.message}`),
  })

  return (
    <div className="space-y-5 max-w-xl">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Incidents, Bus Swaps & Merges</h1>
        <p className="text-sm text-slate-600">Log defects/breakdowns (auto-opens workshop job card) and manage swaps/merges.</p>
      </div>
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <input
          type="text"
          placeholder="Trip UUID"
          value={tripId}
          onChange={(e) => setTripId(e.target.value)}
          className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 text-sm font-mono"
        />
        <select
          value={incidentType}
          onChange={(e) => setIncidentType(e.target.value)}
          className="w-full min-h-[44px] px-3 rounded-lg border border-slate-300 bg-white text-sm"
        >
          <option value="DEFECT">Defect</option>
          <option value="BREAKDOWN">Breakdown</option>
          <option value="DELAY">Delay</option>
          <option value="ACCIDENT">Accident</option>
        </select>
        <textarea
          placeholder="Description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="w-full min-h-[88px] p-3 rounded-lg border border-slate-300 text-sm"
        />
        <button
          type="button"
          disabled={!tripId || !description || reportMut.isPending}
          onClick={() => reportMut.mutate()}
          className="w-full min-h-[44px] rounded-lg bg-teal-700 text-white text-sm font-semibold disabled:opacity-50"
        >
          Report Incident
        </button>
        {msg && <div className="p-3 rounded-lg bg-slate-100 text-sm text-slate-800">{msg}</div>}
      </div>
    </div>
  )
}
