import { useEffect, useState } from 'react'
import api from '../../services/api'
import Modal from './Modal'
import { LEVELS, SCHEMES, rupiah, addDays, daysBetween } from '../../utils/damage'
import { fmtDate } from '../../utils/format'

const input =
  'w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:border-emerald-500'

function Step({ n, title, right }) {
  return (
    <div className="flex items-center justify-between mb-3">
      <div className="flex items-center gap-2">
        <span className="h-6 w-6 rounded-full bg-emerald-700 text-white text-xs font-bold flex items-center justify-center">
          {n}
        </span>
        <h3 className="font-semibold">{title}</h3>
      </div>
      {right}
    </div>
  )
}

export default function ReportDamageModal({ onClose, onSaved }) {
  // Bagian 1: buku & peminjam
  const [manual, setManual] = useState(false)
  const [q, setQ] = useState('')
  const [results, setResults] = useState([])
  const [picked, setPicked] = useState(null)
  const [books, setBooks] = useState([])
  const [bookId, setBookId] = useState('')
  const [borrower, setBorrower] = useState('')
  const [contact, setContact] = useState('')

  // Bagian 2: kerusakan
  const [level, setLevel] = useState('Rusak Ringan')
  const [notes, setNotes] = useState('')
  const [photo, setPhoto] = useState(null)
  const [preview, setPreview] = useState(null)

  // Bagian 3: skema
  const [scheme, setScheme] = useState('Bayar Denda')
  const [value, setValue] = useState('')
  const [fine, setFine] = useState('')
  const [due, setDue] = useState(addDays(7))
  const [dueTouched, setDueTouched] = useState(false)

  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const jam = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })

  // Cari catatan pinjaman (tunggu 300 ms setelah berhenti mengetik)
  useEffect(() => {
    if (manual || picked) return
    const t = setTimeout(() => {
      api
        .get('/damages/lookup', { params: { q } })
        .then((res) => setResults(res.data))
        .catch(() => setError('Gagal mencari catatan pinjaman'))
    }, 300)
    return () => clearTimeout(t)
  }, [q, manual, picked])

  // Daftar buku untuk mode manual
  useEffect(() => {
    if (manual && books.length === 0) {
      api.get('/books').then((res) => setBooks(res.data)).catch(() => {})
    }
  }, [manual, books.length])

  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview])

  const changeLevel = (key) => {
    setLevel(key)
    if (!dueTouched) setDue(addDays(LEVELS.find((l) => l.key === key).days))
    if (key === 'Hilang Total' && scheme === 'Perbaikan Mandiri') setScheme('Bayar Denda')
  }

  const pick = (row) => {
    setPicked(row)
    setBorrower(row.borrower_name)
    if (row.condition_on_return === 'Rusak Berat') changeLevel('Rusak Berat')
    else if (row.condition_on_return === 'Rusak Ringan') changeLevel('Rusak Ringan')
    if (row.damage_notes && !notes) setNotes(row.damage_notes)
  }

  const unpick = () => {
    setPicked(null)
    setBorrower('')
  }

  const handlePhoto = (e) => {
    const file = e.target.files[0]
    if (!file) return
    if (file.size > 5 * 1024 * 1024) {
      setError('Ukuran foto maksimal 5 MB')
      e.target.value = ''
      return
    }
    setError('')
    setPhoto(file)
    setPreview(URL.createObjectURL(file))
    e.target.value = ''
  }

  const pct = LEVELS.find((l) => l.key === level).pct
  const suggested = Math.round((Number(value) || 0) * pct)
  const sisaHari = daysBetween(due)

  const manualBook = books.find((b) => String(b.id) === String(bookId))
  const bookInfo = picked
    ? { title: picked.title, author: picked.author, category: picked.category, id: picked.book_id }
    : manualBook
      ? { title: manualBook.title, author: manualBook.author, category: manualBook.category, id: manualBook.id }
      : null

  const submit = async (e) => {
    e.preventDefault()
    setError('')

    const book_id = picked ? picked.book_id : bookId
    if (!book_id) return setError('Pilih buku terlebih dahulu')
    if (borrower.trim().length < 2) return setError('Nama peminjam wajib diisi')
    if (!notes.trim()) return setError('Catatan temuan kerusakan wajib diisi')
    if (scheme === 'Bayar Denda' && !(Number(fine) > 0)) {
      return setError('Nominal denda wajib diisi')
    }

    const fd = new FormData()
    fd.append('book_id', book_id)
    if (picked) fd.append('transaction_id', picked.transaction_id)
    fd.append('borrower_name', borrower.trim())
    if (contact.trim()) fd.append('borrower_contact', contact.trim())
    fd.append('damage_level', level)
    fd.append('damage_notes', notes.trim())
    fd.append('scheme', scheme)
    fd.append('fine_amount', scheme === 'Bayar Denda' ? fine : 0)
    fd.append('book_value', value || 0)
    fd.append('due_date', due)
    if (photo) fd.append('photo', photo)

    setSaving(true)
    try {
      await api.post('/damages', fd)
      onSaved()
    } catch (err) {
      setError(err.response?.data?.message || 'Gagal menyimpan kasus')
    } finally {
      setSaving(false)
    }
  }

  const schemeCard = (key) =>
    `border rounded-xl p-3 cursor-pointer text-sm ${
      scheme === key ? 'border-emerald-500 bg-emerald-50' : 'border-slate-200 bg-white'
    }`

  return (
    <Modal title="Catat Buku Rusak" onClose={onClose} wide>
      <form onSubmit={submit} className="space-y-6">
        {error && <div className="bg-red-50 text-red-700 text-sm p-2 rounded-lg">{error}</div>}

        {/* 1. Buku & peminjam */}
        <section>
          <Step
            n="1"
            title="Identitas Buku & Peminjam"
            right={
              picked ? (
                <span className="text-xs px-2 py-1 rounded-full bg-emerald-100 text-emerald-700">
                  Sesuai catatan pinjaman
                </span>
              ) : manual ? (
                <span className="text-xs px-2 py-1 rounded-full bg-amber-100 text-amber-700">
                  Input manual
                </span>
              ) : null
            }
          />

          {!picked && !manual && (
            <div className="space-y-2">
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Cari judul buku atau nama peminjam..."
                className={input}
              />
              <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-56 overflow-y-auto">
                {results.length === 0 && (
                  <p className="p-3 text-sm text-slate-500">Tidak ada catatan pinjaman yang cocok.</p>
                )}
                {results.map((r) => (
                  <button
                    type="button"
                    key={r.transaction_id}
                    onClick={() => pick(r)}
                    className="w-full text-left p-3 hover:bg-slate-50 text-sm"
                  >
                    <p className="font-medium">{r.title}</p>
                    <p className="text-slate-500">
                      {r.borrower_name} · dipinjam {fmtDate(r.borrow_date)} ·{' '}
                      {r.status === 'Dipinjam'
                        ? 'masih dipinjam'
                        : `dikembalikan (${r.condition_on_return})`}
                    </p>
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setManual(true)}
                className="text-sm text-emerald-700 hover:underline"
              >
                Tidak ada di catatan pinjaman? Isi manual
              </button>
            </div>
          )}

          {manual && !picked && (
            <div className="space-y-3">
              <select value={bookId} onChange={(e) => setBookId(e.target.value)} className={input}>
                <option value="">— pilih buku —</option>
                {books.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title}
                  </option>
                ))}
              </select>
              <div className="grid sm:grid-cols-2 gap-3">
                <input
                  value={borrower}
                  onChange={(e) => setBorrower(e.target.value)}
                  placeholder="Nama peminjam"
                  className={input}
                />
                <input
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="Kontak (opsional)"
                  className={input}
                />
              </div>
              <button
                type="button"
                onClick={() => setManual(false)}
                className="text-sm text-emerald-700 hover:underline"
              >
                ← Kembali cari dari catatan pinjaman
              </button>
            </div>
          )}

          {(picked || (manual && bookInfo)) && (
            <div className="grid sm:grid-cols-2 gap-3 mt-3">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm">
                <p className="text-xs font-semibold text-slate-400 mb-1">INFORMASI BUKU</p>
                {bookInfo ? (
                  <>
                    <p className="font-semibold">{bookInfo.title}</p>
                    <p className="text-slate-500">
                      {bookInfo.author} · {bookInfo.category}
                    </p>
                    <p className="text-xs text-slate-400 mt-1">ID buku: {bookInfo.id}</p>
                  </>
                ) : (
                  <p className="text-slate-500">Pilih buku di atas.</p>
                )}
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm">
                <p className="text-xs font-semibold text-slate-400 mb-1">INFORMASI PEMINJAM</p>
                <p className="font-semibold">{borrower || '-'}</p>
                {picked && (
                  <p className="text-slate-500">
                    {picked.active_loans} pinjaman aktif · dipinjam {fmtDate(picked.borrow_date)}
                  </p>
                )}
                {picked && (
                  <input
                    value={contact}
                    onChange={(e) => setContact(e.target.value)}
                    placeholder="Kontak peminjam (opsional)"
                    className={`${input} mt-2`}
                  />
                )}
              </div>
            </div>
          )}

          {picked && (
            <button
              type="button"
              onClick={unpick}
              className="mt-2 text-sm text-emerald-700 hover:underline"
            >
              Ganti catatan pinjaman
            </button>
          )}
        </section>

        {/* 2. Tingkat kerusakan */}
        <section>
          <Step
            n="2"
            title="Tingkat Kerusakan Fisik"
            right={<span className="text-xs text-slate-400">Waktu lapor: {jam}</span>}
          />

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {LEVELS.map((l) => (
              <label
                key={l.key}
                className={`border rounded-xl p-3 cursor-pointer text-sm ${
                  level === l.key
                    ? l.key === 'Hilang Total'
                      ? 'border-red-500 bg-red-50'
                      : 'border-emerald-500 bg-emerald-50'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <input
                  type="radio"
                  name="level"
                  className="mr-2"
                  checked={level === l.key}
                  onChange={() => changeLevel(l.key)}
                />
                <span className={`font-medium ${l.key === 'Hilang Total' ? 'text-red-600' : ''}`}>
                  {l.key}
                </span>
                <span className="block text-xs text-slate-500 mt-1">{l.hint}</span>
              </label>
            ))}
          </div>

          <div className="grid sm:grid-cols-[1fr_200px] gap-3 mt-3">
            <div>
              <label className="text-sm font-medium">Catatan temuan kerusakan</label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows="4"
                placeholder="Contoh: cover sobek, beberapa lembar bab 3 terlepas karena tersangkut."
                className={`${input} mt-1`}
              />
            </div>

            <div>
              <label className="text-sm font-medium">Foto bukti (opsional)</label>
              <label className="mt-1 flex h-[104px] cursor-pointer items-center justify-center overflow-hidden rounded-lg border-2 border-dashed border-slate-300 text-xs text-slate-500 hover:bg-slate-50">
                {preview ? (
                  <img src={preview} alt="Bukti" className="h-full w-full object-cover" />
                ) : (
                  'Unggah foto kerusakan'
                )}
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handlePhoto} className="hidden" />
              </label>
            </div>
          </div>
        </section>

        {/* 3. Skema ganti rugi */}
        <section>
          <Step n="3" title="Skema Ganti Rugi & Penyelesaian" />

          <div className="mb-3">
            <label className="text-sm font-medium">Perkiraan harga buku baru (opsional)</label>
            <div className="mt-1 flex items-center gap-2">
              <span className="text-sm text-slate-500">Rp</span>
              <input
                type="number"
                min="0"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder="mis. 120000"
                className={`${input} max-w-xs`}
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <label className={schemeCard('Bayar Denda')}>
              <input type="radio" name="scheme" className="mr-2" checked={scheme === 'Bayar Denda'} onChange={() => setScheme('Bayar Denda')} />
              <span className="font-semibold">Bayar Denda</span>
              <span className="block text-xs text-slate-500 mt-1 mb-2">Nominal diisi petugas</span>
              <div className="flex items-center gap-1">
                <span className="text-xs text-slate-500">Rp</span>
                <input
                  type="number"
                  min="0"
                  value={fine}
                  onChange={(e) => setFine(e.target.value)}
                  onFocus={() => setScheme('Bayar Denda')}
                  className={input}
                />
              </div>
              {suggested > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setScheme('Bayar Denda')
                    setFine(String(suggested))
                  }}
                  className="mt-1 text-xs text-emerald-700 hover:underline"
                >
                  Pakai saran {rupiah(suggested)} ({pct * 100}% nilai buku)
                </button>
              )}
            </label>

            <label className={schemeCard('Ganti Buku')}>
              <input type="radio" name="scheme" className="mr-2" checked={scheme === 'Ganti Buku'} onChange={() => setScheme('Ganti Buku')} />
              <span className="font-semibold">Ganti Buku</span>
              <span className="block text-xs text-slate-500 mt-1">
                Peminjam membawa buku pengganti dengan judul dan edisi sama.
              </span>
              {Number(value) > 0 && (
                <span className="block text-xs text-slate-600 mt-2">Nilai buku: {rupiah(value)}</span>
              )}
            </label>

            <label
              className={`${schemeCard('Perbaikan Mandiri')} ${level === 'Hilang Total' ? 'opacity-40 cursor-not-allowed' : ''}`}
            >
              <input
                type="radio"
                name="scheme"
                className="mr-2"
                disabled={level === 'Hilang Total'}
                checked={scheme === 'Perbaikan Mandiri'}
                onChange={() => setScheme('Perbaikan Mandiri')}
              />
              <span className="font-semibold">Perbaikan Mandiri</span>
              <span className="block text-xs text-slate-500 mt-1">
                Peminjam memperbaiki buku sendiri (bebas biaya), lalu petugas memeriksa hasilnya.
              </span>
            </label>
          </div>

          <div className="mt-4 max-w-xs">
            <label className="text-sm font-medium">Batas waktu penyelesaian</label>
            <input
              type="date"
              value={due}
              min={addDays(0)}
              onChange={(e) => {
                setDue(e.target.value)
                setDueTouched(true)
              }}
              className={`${input} mt-1`}
              required
            />
            <p className="text-xs text-slate-500 mt-1">
              {sisaHari <= 0 ? 'Hari ini' : `${sisaHari} hari lagi`} · bisa diubah sesuai kebijakan petugas
            </p>
          </div>
        </section>

        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg text-sm text-slate-600 hover:bg-slate-100">
            Batal
          </button>
          <button
            disabled={saving}
            className="px-4 py-2 rounded-lg bg-emerald-700 text-white text-sm font-medium hover:bg-emerald-800 disabled:opacity-60"
          >
            {saving ? 'Menyimpan...' : 'Simpan & Catat Kasus'}
          </button>
        </div>
      </form>
    </Modal>
  )
}