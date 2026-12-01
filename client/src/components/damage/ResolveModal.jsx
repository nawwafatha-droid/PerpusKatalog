import { useState } from 'react'
import api from '../../services/api'
import Modal from './Modal'
import { caseCode, rupiah, resolveLabel } from '../../utils/damage'

export default function ResolveModal({ kasus, onClose, onSaved }) {
  const hilang = kasus.damage_level === 'Hilang Total'
  const bisaPilihStok = kasus.scheme === 'Bayar Denda' && !hilang

  const [confirmed, setConfirmed] = useState(false)
  const [keep, setKeep] = useState(
    kasus.damage_level === 'Rusak Ringan' || kasus.damage_level === 'Rusak Sedang',
  )
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const confirmText = {
    'Bayar Denda': `Pembayaran denda ${rupiah(kasus.fine_amount)} sudah diterima`,
    'Ganti Buku': 'Buku pengganti (judul dan edisi sama) sudah diterima dan dicek fisik',
    'Perbaikan Mandiri': 'Perbaikan sudah diperiksa dan buku layak dipinjam',
  }[kasus.scheme]

  const dampak =
    kasus.scheme === 'Ganti Buku'
      ? 'Buku lama diganti buku pengganti. Jumlah total eksemplar tidak berubah.'
      : kasus.scheme === 'Perbaikan Mandiri' || (bisaPilihStok && keep)
        ? 'Buku dikembalikan ke stok tersedia.'
        : 'Buku dikeluarkan dari koleksi (total eksemplar berkurang 1).'

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setSaving(true)
    try {
      await api.put(`/damages/${kasus.id}/resolve`, {
        keep_in_stock: bisaPilihStok ? keep : false,
        resolution_notes: notes,
      })
      onSaved()
    } catch (err) {
      setError(err.response?.data?.message || 'Gagal menyelesaikan kasus')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title={resolveLabel[kasus.scheme]} onClose={onClose}>
      <div className="bg-slate-50 rounded-xl p-3 text-sm mb-4">
        <p className="text-xs text-slate-400">{caseCode(kasus.id)}</p>
        <p className="font-semibold">{kasus.title}</p>
        <p className="text-slate-500">
          {kasus.borrower_name} · {kasus.damage_level} · {kasus.scheme}
        </p>
      </div>

      <form onSubmit={submit} className="space-y-3">
        {error && <div className="bg-red-50 text-red-700 text-sm p-2 rounded-lg">{error}</div>}

        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
          <span>{confirmText}</span>
        </label>

        {bisaPilihStok && (
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
            <span>Buku masih layak dipinjam (kembalikan ke stok tersedia)</span>
          </label>
        )}

        <p className="text-xs bg-blue-50 text-blue-800 rounded-lg p-2">Dampak ke stok: {dampak}</p>

        <div>
          <label className="text-sm font-medium">Catatan (opsional)</label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows="2"
            className="mt-1 w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg text-sm text-slate-600 hover:bg-slate-100">
            Batal
          </button>
          <button
            disabled={!confirmed || saving}
            className="px-4 py-2 rounded-lg bg-emerald-700 text-white text-sm font-medium hover:bg-emerald-800 disabled:opacity-50"
          >
            {saving ? 'Menyimpan...' : resolveLabel[kasus.scheme]}
          </button>
        </div>
      </form>
    </Modal>
  )
}