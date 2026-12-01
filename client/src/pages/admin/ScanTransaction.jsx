import { useCallback, useState } from 'react'
import api from '../../services/api'
import Navbar from '../../components/Navbar'
import QRScanner from '../../components/QRScanner'
import { fmtDate } from '../../utils/format'

const CONDITIONS = ['Baik', 'Rusak Ringan', 'Rusak Berat']

export default function ScanTransaction() {
  const [mode, setMode] = useState('borrow')
  const [bookQr, setBookQr] = useState('')
  const [book, setBook] = useState(null)
  const [borrower, setBorrower] = useState('')
  const [loans, setLoans] = useState([])
  const [trxId, setTrxId] = useState('')
  const [condition, setCondition] = useState('Baik')
  const [notes, setNotes] = useState('')
  const [cameraOn, setCameraOn] = useState(false)
  const [manual, setManual] = useState('')
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)

  const clearBook = () => {
    setBook(null)
    setBookQr('')
    setLoans([])
    setTrxId('')
  }

  const switchMode = (m) => {
    setMode(m)
    clearBook()
    setBorrower('')
    setCondition('Baik')
    setNotes('')
    setMsg(null)
  }

  const handleCode = useCallback(
    async (raw) => {
      const text = raw.trim()
      const code = /^\d+$/.test(text) ? `PERPUS-BOOK:${text}` : text

      if (!code.startsWith('PERPUS-BOOK:')) {
        setMsg({ type: 'error', text: 'QR bukan QR buku PerpusKatalog' })
        return
      }

      try {
        const { data } = await api.get(`/books/qr/${encodeURIComponent(code)}`)
        setBookQr(code)
        setBook(data)
        setTrxId('')
        setMsg(null)

        if (mode === 'return') {
          const res = await api.get('/transactions', { params: { status: 'Dipinjam' } })
          const active = res.data.filter((t) => t.book_id === data.id)
          setLoans(active)
          if (active.length === 1) setTrxId(String(active[0].id))
          if (active.length === 0) {
            setMsg({ type: 'error', text: 'Buku ini tidak sedang dipinjam.' })
          }
        }
      } catch (err) {
        clearBook()
        setMsg({ type: 'error', text: err.response?.data?.message || 'Gagal membaca QR buku' })
      }
    },
    [mode],
  )

  const submitManual = (e) => {
    e.preventDefault()
    if (manual.trim()) handleCode(manual)
    setManual('')
  }

  const submit = async () => {
    setBusy(true)
    setMsg(null)
    try {
      if (mode === 'borrow') {
        const { data } = await api.post('/transactions/borrow', {
          book_qr: bookQr,
          borrower_name: borrower,
        })
        setMsg({
          type: 'success',
          text: `${data.borrower_name} meminjam "${data.book_title}". Jatuh tempo ${fmtDate(data.due_date)}. Sisa stok: ${data.available_stock}.`,
        })
        setBorrower('')
      } else {
        const { data } = await api.post('/transactions/return', {
          book_qr: bookQr,
          transaction_id: trxId,
          condition_on_return: condition,
          damage_notes: notes,
        })
        setMsg({
          type: 'success',
          text: `"${data.book_title}" dikembalikan oleh ${data.borrower_name} (${data.condition_on_return})${
            data.terlambat ? ' - TERLAMBAT' : ''
          }.`,
        })
        setCondition('Baik')
        setNotes('')
      }
      clearBook()
    } catch (err) {
      setMsg({ type: 'error', text: err.response?.data?.message || 'Gagal memproses transaksi' })
    } finally {
      setBusy(false)
    }
  }

  const canSubmit =
    bookQr &&
    (mode === 'borrow'
      ? borrower.trim().length >= 2
      : trxId && (condition === 'Baik' || notes.trim()))

  return (
    <>
      <Navbar />
      <main className="max-w-2xl mx-auto px-4 py-6 space-y-4">
        <h1 className="text-xl font-bold">Catatan Pinjaman</h1>

        <div className="flex gap-2">
          {[
            ['borrow', 'Pinjam'],
            ['return', 'Kembali'],
          ].map(([key, label]) => (
            <button
              key={key}
              onClick={() => switchMode(key)}
              className={`flex-1 py-2 rounded-lg border text-sm font-medium ${
                mode === key
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-white border-slate-300 text-slate-600'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {msg && (
          <div
            className={`text-sm p-3 rounded-lg ${
              msg.type === 'success' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
            }`}
          >
            {msg.text}
          </div>
        )}

        <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-sm">Scan QR buku</h2>
            <button
              onClick={() => setCameraOn(!cameraOn)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm hover:bg-slate-100"
            >
              {cameraOn ? 'Tutup kamera' : 'Buka kamera'}
            </button>
          </div>

          {cameraOn && (
            <QRScanner
              onScan={handleCode}
              onError={(text) => {
                setCameraOn(false)
                setMsg({ type: 'error', text })
              }}
            />
          )}

          <form onSubmit={submitManual} className="flex gap-2">
            <input
              value={manual}
              onChange={(e) => setManual(e.target.value)}
              placeholder="Input manual: ID buku atau PERPUS-BOOK:1"
              className="flex-1 border border-slate-300 rounded-lg px-3 py-2 text-sm"
            />
            <button className="px-3 py-2 rounded-lg bg-slate-800 text-white text-sm">Baca</button>
          </form>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
          <div>
            <p className="text-sm font-medium">Buku</p>
            {book ? (
              <div className="mt-1 text-sm bg-slate-50 rounded-lg p-3">
                <p className="font-semibold">{book.title}</p>
                <p className="text-slate-500">
                  {book.author} · Tersedia {book.available_stock} / {book.total_stock}
                </p>
              </div>
            ) : (
              <p className="mt-1 text-sm text-slate-500">Belum ada buku yang discan.</p>
            )}
          </div>

          {mode === 'borrow' && (
            <div>
              <label className="text-sm font-medium">Nama peminjam</label>
              <input
                value={borrower}
                onChange={(e) => setBorrower(e.target.value)}
                placeholder="Ketik nama peminjam"
                className="mt-1 w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              />
            </div>
          )}

          {mode === 'return' && loans.length > 0 && (
            <div>
              <p className="text-sm font-medium">Peminjam</p>
              <div className="mt-1 space-y-2">
                {loans.map((t) => (
                  <label
                    key={t.id}
                    className={`flex items-center gap-2 border rounded-lg p-2 text-sm cursor-pointer ${
                      trxId === String(t.id) ? 'border-emerald-500 bg-emerald-50' : 'border-slate-300'
                    }`}
                  >
                    <input
                      type="radio"
                      name="peminjam"
                      checked={trxId === String(t.id)}
                      onChange={() => setTrxId(String(t.id))}
                    />
                    <span className="font-medium">{t.borrower_name}</span>
                    <span className="text-slate-500">
                      · dipinjam {fmtDate(t.borrow_date)} · jatuh tempo {fmtDate(t.due_date)}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {mode === 'return' && (
            <>
              <div>
                <p className="text-sm font-medium">Kondisi buku saat dikembalikan</p>
                <div className="mt-1 flex gap-2">
                  {CONDITIONS.map((c) => (
                    <button
                      key={c}
                      onClick={() => setCondition(c)}
                      className={`flex-1 py-2 rounded-lg border text-sm ${
                        condition === c
                          ? c === 'Baik'
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-red-600 text-white border-red-600'
                          : 'bg-white border-slate-300 text-slate-600'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>

              {condition !== 'Baik' && (
                <div>
                  <label className="text-sm font-medium">Catatan kerusakan (wajib)</label>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    rows="3"
                    placeholder="Contoh: halaman 20-25 sobek, sampul terkena air"
                    className="mt-1 w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              )}
            </>
          )}

          <button
            onClick={submit}
            disabled={busy || !canSubmit}
            className="w-full bg-emerald-600 text-white py-2.5 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
          >
            {busy ? 'Memproses...' : mode === 'borrow' ? 'Proses Peminjaman' : 'Proses Pengembalian'}
          </button>
        </section>
      </main>
    </>
  )
}