import { useCallback, useEffect, useState } from 'react'
import api, { fileUrl } from '../../services/api'
import Modal from './Modal'
import { caseCode, rupiah, addDays, levelBadge, statusBadge } from '../../utils/damage'
import { fmtDate } from '../../utils/format'

export default function DamageDetailModal({ id, onClose, onChanged }) {
  const [d, setD] = useState(null)
  const [due, setDue] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    try {
      const { data } = await api.get(`/damages/${id}`)
      setD(data)
      setDue(data.due_date)
    } catch {
      setError('Gagal memuat detail kasus')
    }
  }, [id])

  useEffect(() => {
    load()
  }, [load])

  const saveDue = async (e) => {
    e.preventDefault()
    setError('')
    setSaving(true)
    try {
      await api.put(`/damages/${id}/extend`, { due_date: due, reason })
      setReason('')
      await load()
      onChanged()
    } catch (err) {
      setError(err.response?.data?.message || 'Gagal mengubah batas waktu')
    } finally {
      setSaving(false)
    }
  }

  const row = (label, value) => (
    <div className="flex gap-3 text-sm">
      <dt className="w-32 shrink-0 text-slate-500">{label}</dt>
      <dd className="font-medium min-w-0">{value}</dd>
    </div>
  )

  return (
    <Modal title="Detail Kasus" onClose={onClose}>
      {error && <div className="bg-red-50 text-red-700 text-sm p-2 rounded-lg mb-3">{error}</div>}
      {!d ? (
        <p className="text-sm text-slate-500">Memuat...</p>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400">{caseCode(d.id)}</span>
            <span className={`text-xs px-2 py-1 rounded-full ${statusBadge[d.display_status]}`}>
              {d.display_status}
            </span>
          </div>

          <dl className="space-y-2">
            {row('Buku', `${d.title} (${d.author})`)}
            {row('Peminjam', d.borrower_name + (d.borrower_contact ? ` · ${d.borrower_contact}` : ''))}
            {row(
              'Kondisi',
              <span className={`text-xs px-2 py-1 rounded-full ${levelBadge[d.damage_level]}`}>
                {d.damage_level}
              </span>,
            )}
            {row('Catatan', d.damage_notes)}
            {row(
              'Skema',
              d.scheme === 'Bayar Denda'
                ? `Bayar Denda ${rupiah(d.fine_amount)}`
                : d.scheme + (d.book_value ? ` (nilai buku ${rupiah(d.book_value)})` : ''),
            )}
            {row('Batas waktu', fmtDate(d.due_date))}
            {row('Dicatat', fmtDate(d.created_at.replace(' ', 'T')))}
            {d.status === 'Selesai' && row('Selesai', fmtDate(d.resolved_date))}
            {d.resolution_notes && row('Catatan selesai', d.resolution_notes)}
          </dl>

          {d.photo && (
            <a href={fileUrl(d.photo)} target="_blank" rel="noreferrer">
              <img src={fileUrl(d.photo)} alt="Bukti kerusakan" className="max-h-48 rounded-lg border border-slate-200" />
            </a>
          )}

          {d.status === 'Sedang Proses' && (
            <form onSubmit={saveDue} className="border-t border-slate-100 pt-4 space-y-2">
              <p className="text-sm font-semibold">Ubah batas waktu</p>
              <input
                type="date"
                value={due}
                min={addDays(0)}
                onChange={(e) => setDue(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                required
              />
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Alasan perubahan (wajib)"
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                required
              />
              <button
                disabled={saving || due === d.due_date}
                className="px-4 py-2 rounded-lg bg-slate-800 text-white text-sm disabled:opacity-50"
              >
                {saving ? 'Menyimpan...' : 'Simpan batas waktu'}
              </button>
            </form>
          )}

          {d.extensions.length > 0 && (
            <div className="border-t border-slate-100 pt-3">
              <p className="text-sm font-semibold mb-2">Riwayat perubahan batas waktu</p>
              <ul className="space-y-1 text-xs text-slate-500">
                {d.extensions.map((x) => (
                  <li key={x.id}>
                    {fmtDate(x.old_due_date)} → <b>{fmtDate(x.new_due_date)}</b> · {x.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}