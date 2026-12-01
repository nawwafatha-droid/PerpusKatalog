import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import api, { fileUrl } from '../../services/api'
import Navbar from '../../components/Navbar'
import { fmtDate } from '../../utils/format'

const PAGE_SIZE = 15

// Kartu statistik. Kalau diberi onClick, kartu bisa ditekan (tanpa petunjuk visual)
function Stat({ label, value, tone = 'text-slate-800', onClick, active }) {
  const base = 'bg-white border rounded-xl p-4 text-left w-full h-full'

  if (!onClick) {
    return (
      <div className={`${base} border-slate-200`}>
        <p className="text-xs text-slate-500">{label}</p>
        <p className={`text-2xl font-bold ${tone}`}>{value}</p>
      </div>
    )
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className={`${base} cursor-default focus:outline-none ${
        active ? 'border-emerald-500 ring-2 ring-emerald-100' : 'border-slate-200'
      }`}
    >
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`text-2xl font-bold ${tone}`}>{value}</p>
    </button>
  )
}

// Kartu kecil mengambang berisi daftar nama
// stacked = true -> nama di baris 1, keterangan (judul buku) di baris 2
function Popover({ title, items, pos, stacked = false }) {
  return (
    <div
      className={`absolute top-full mt-2 z-30 w-full ${
        stacked ? 'min-w-[18rem]' : 'min-w-[16rem]'
      } bg-white border border-slate-200 rounded-xl shadow-lg p-3 ${pos}`}
    >
      <p className="text-xs font-semibold text-slate-500 mb-1">
        {title} ({items.length})
      </p>

      {items.length === 0 ? (
        <p className="text-xs text-slate-500 py-1">Tidak ada data.</p>
      ) : (
        <ul className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
          {items.map((it, i) => (
            <li key={it.key} className="py-1.5 text-xs flex items-start gap-2">
              <span className="text-slate-400 shrink-0">{i + 1}.</span>

              {stacked ? (
                <span className="flex-1 min-w-0" title={it.sub ? `${it.main} · ${it.sub}` : it.main}>
                  <span className="block truncate font-medium text-slate-800">{it.main}</span>
                  {it.sub && <span className="block truncate text-slate-500">{it.sub}</span>}
                </span>
              ) : (
                <span
                  className="truncate flex-1 min-w-0"
                  title={it.sub ? `${it.main} · ${it.sub}` : it.main}
                >
                  <span className="font-medium text-slate-800">{it.main}</span>
                  {it.sub && <span className="text-slate-500"> · {it.sub}</span>}
                </span>
              )}

              {it.note && (
                <span className="shrink-0 whitespace-nowrap text-red-600 font-medium">{it.note}</span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// Daftar nomor halaman: 1 ... 4 5 6 ... 12
function pageList(current, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)

  const wanted = [1, total, current - 1, current, current + 1]
  const sorted = [...new Set(wanted)]
    .filter((p) => p >= 1 && p <= total)
    .sort((a, b) => a - b)

  const out = []
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) out.push('...')
    out.push(p)
  })
  return out
}

function Pagination({ current, total, onChange }) {
  const btn =
    'min-w-9 h-9 px-3 rounded-lg border text-sm font-medium disabled:opacity-40 disabled:cursor-not-allowed'

  return (
    <nav aria-label="Halaman" className="flex flex-wrap items-center justify-center gap-1.5 pt-2">
      <button
        onClick={() => onChange(current - 1)}
        disabled={current === 1}
        className={`${btn} bg-white border-slate-300 text-slate-600 hover:bg-slate-100`}
      >
        ‹ Sebelumnya
      </button>

      {pageList(current, total).map((p, i) =>
        p === '...' ? (
          <span key={`gap-${i}`} className="px-1 text-slate-400">
            …
          </span>
        ) : (
          <button
            key={p}
            onClick={() => onChange(p)}
            aria-current={p === current ? 'page' : undefined}
            className={`${btn} ${
              p === current
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-100'
            }`}
          >
            {p}
          </button>
        ),
      )}

      <button
        onClick={() => onChange(current + 1)}
        disabled={current === total}
        className={`${btn} bg-white border-slate-300 text-slate-600 hover:bg-slate-100`}
      >
        Berikutnya ›
      </button>
    </nav>
  )
}

export default function AdminDashboard() {
  const [stats, setStats] = useState(null)
  const [books, setBooks] = useState([])
  const [loans, setLoans] = useState([])
  const [page, setPage] = useState(1)
  const [editId, setEditId] = useState(null)
  const [editVal, setEditVal] = useState('')
  const [msg, setMsg] = useState(null)
  const [open, setOpen] = useState(null) // null | 'dipinjam' | 'terlambat' | 'rusak'
  const statsRef = useRef(null)

  const load = useCallback(async () => {
    const [s, b, l] = await Promise.all([
      api.get('/transactions/stats'),
      api.get('/books'),
      api.get('/transactions', { params: { status: 'Dipinjam' } }),
    ])
    setStats(s.data)
    setBooks(b.data)
    setLoans(l.data)
  }, [])

  useEffect(() => {
    load().catch(() => setMsg({ type: 'error', text: 'Gagal memuat data' }))
  }, [load])

  // Tutup kartu kecil saat menyentuh area di luar kartu, atau menekan Esc
  useEffect(() => {
    if (!open) return

    const onDown = (e) => {
      if (statsRef.current && !statsRef.current.contains(e.target)) setOpen(null)
    }
    const onKey = (e) => e.key === 'Escape' && setOpen(null)

    document.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  const toggle = (key) => setOpen((cur) => (cur === key ? null : key))

  const saveStock = async (id) => {
    try {
      await api.put(`/books/${id}`, { total_stock: Number(editVal) })
      setEditId(null)
      setMsg({ type: 'success', text: 'Stok diperbarui' })
      load()
    } catch (err) {
      setMsg({ type: 'error', text: err.response?.data?.message || 'Gagal menyimpan stok' })
    }
  }

  const remove = async (book) => {
    if (!confirm(`Hapus buku "${book.title}"?`)) return
    try {
      await api.delete(`/books/${book.id}`)
      setMsg({ type: 'success', text: 'Buku dihapus' })
      load()
    } catch (err) {
      setMsg({ type: 'error', text: err.response?.data?.message || 'Gagal menghapus' })
    }
  }

  // Isi daftar nama untuk tiap kartu
  const now = new Date()
  const daysLate = (t) => Math.max(1, Math.ceil((now - new Date(t.due_date)) / 86400000))

  const panels = {
        dipinjam: {
      title: 'Sedang dipinjam',
      stacked: true,
      items: loans.map((t) => ({
        key: t.id,
        main: t.borrower_name,
        sub: t.title,
      })),
    },
        terlambat: {
      title: 'Terlambat',
      items: loans
        .filter((t) => new Date(t.due_date) < now)
        .map((t) => ({
          key: t.id,
          main: t.borrower_name,
          note: `terlambat ${daysLate(t)} hari`,
        })),
    },
    rusak: {
      title: 'Stok rusak',
      items: books
        .filter((b) => b.damaged_stock > 0)
        .map((b) => ({
          key: b.id,
          main: b.title,
          sub: b.author,
          note: `${b.damaged_stock} eksemplar rusak`,
          warn: true,
        })),
    },
  }

  // Pembagian halaman daftar buku
  const totalPages = Math.max(1, Math.ceil(books.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const start = (currentPage - 1) * PAGE_SIZE
  const pageBooks = books.slice(start, start + PAGE_SIZE)

  const goToPage = (p) => {
    setPage(p)
    setEditId(null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <>
      <Navbar />
      <main className="max-w-6xl mx-auto px-4 py-6 space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold">Dashboard Admin</h1>
          <Link
            to="/admin/books/new"
            className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm hover:bg-emerald-700"
          >
            + Tambah Buku
          </Link>
        </div>

        {msg && (
          <div
            className={`text-sm p-2 rounded-lg ${
              msg.type === 'success' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
            }`}
          >
            {msg.text}
          </div>
        )}

        {stats && (
          <div ref={statsRef} className="grid grid-cols-2 md:grid-cols-5 gap-3">
            <Stat label="Judul buku" value={stats.judul} />
            <Stat label="Tersedia" value={stats.tersedia} tone="text-emerald-700" />

            <div className="relative">
              <Stat
                label="Sedang dipinjam"
                value={stats.dipinjam}
                tone="text-amber-600"
                active={open === 'dipinjam'}
                onClick={() => toggle('dipinjam')}
              />
              {open === 'dipinjam' && <Popover {...panels.dipinjam} pos="left-0" />}
            </div>

            <div className="relative">
              <Stat
                label="Terlambat"
                value={stats.terlambat}
                tone="text-red-600"
                active={open === 'terlambat'}
                onClick={() => toggle('terlambat')}
              />
              {open === 'terlambat' && (
                <Popover {...panels.terlambat} pos="right-0 md:right-auto md:left-0" />
              )}
            </div>

            <div className="relative">
              <Stat
                label="Stok rusak"
                value={stats.rusak}
                tone="text-red-600"
                active={open === 'rusak'}
                onClick={() => toggle('rusak')}
              />
              {open === 'rusak' && (
                <Popover {...panels.rusak} pos="left-0 md:left-auto md:right-0" />
              )}
            </div>
          </div>
        )}

        <section className="space-y-2">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h2 className="font-semibold">Daftar Buku</h2>
            {books.length > 0 && (
              <p className="text-sm text-slate-500">
                Menampilkan {start + 1}–{start + pageBooks.length} dari {books.length} buku
              </p>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-500 text-left">
                <tr>
                  <th className="p-3 w-12">No</th>
                  <th className="p-3">Judul</th>
                  <th className="p-3">Kategori</th>
                  <th className="p-3">Total</th>
                  <th className="p-3">Tersedia</th>
                  <th className="p-3">Dipinjam</th>
                  <th className="p-3">Rusak</th>
                  <th className="p-3">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {books.length === 0 && (
                  <tr>
                    <td colSpan="8" className="p-4 text-center text-slate-500">
                      Belum ada buku.
                    </td>
                  </tr>
                )}
                {pageBooks.map((b, i) => (
                  <tr key={b.id} className="border-t border-slate-100">
                    <td className="p-3 text-slate-500">{start + i + 1}</td>
                    <td className="p-3">
                      <div className="font-medium">{b.title}</div>
                      <div className="text-xs text-slate-500">{b.author}</div>
                    </td>
                    <td className="p-3">{b.category}</td>
                    <td className="p-3">
                      {editId === b.id ? (
                        <input
                          type="number"
                          min="0"
                          value={editVal}
                          onChange={(e) => setEditVal(e.target.value)}
                          className="w-20 border border-slate-300 rounded px-2 py-1"
                        />
                      ) : (
                        b.total_stock
                      )}
                    </td>
                    <td className="p-3">{b.available_stock}</td>
                    <td className="p-3">{b.total_stock - b.available_stock - b.damaged_stock}</td>
                    <td className="p-3">{b.damaged_stock}</td>
                    <td className="p-3 space-x-2 whitespace-nowrap">
                      {editId === b.id ? (
                        <>
                          <button onClick={() => saveStock(b.id)} className="text-emerald-700 font-medium">
                            Simpan
                          </button>
                          <button onClick={() => setEditId(null)} className="text-slate-500">
                            Batal
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            onClick={() => {
                              setEditId(b.id)
                              setEditVal(b.total_stock)
                            }}
                            className="text-blue-700"
                          >
                            Ubah stok
                          </button>
                          {b.qr_code_url && (
                            <a href={fileUrl(b.qr_code_url)} target="_blank" rel="noreferrer" className="text-slate-700">
                              QR
                            </a>
                          )}
                          <button onClick={() => remove(b)} className="text-red-600">
                            Hapus
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <Pagination current={currentPage} total={totalPages} onChange={goToPage} />
          )}
        </section>

        <section className="space-y-2">
          <h2 className="font-semibold">Sedang Dipinjam</h2>
          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-500 text-left">
                <tr>
                  <th className="p-3">Buku</th>
                  <th className="p-3">Peminjam</th>
                  <th className="p-3">Dipinjam</th>
                  <th className="p-3">Jatuh tempo</th>
                </tr>
              </thead>
              <tbody>
                {loans.length === 0 && (
                  <tr>
                    <td colSpan="4" className="p-4 text-center text-slate-500">
                      Tidak ada peminjaman aktif.
                    </td>
                  </tr>
                )}
                {loans.map((t) => {
                  const telat = new Date(t.due_date) < new Date()
                  return (
                    <tr key={t.id} className="border-t border-slate-100">
                      <td className="p-3">{t.title}</td>
                      <td className="p-3">{t.borrower_name}</td>
                      <td className="p-3">{fmtDate(t.borrow_date)}</td>
                      <td className={`p-3 ${telat ? 'text-red-600 font-medium' : ''}`}>
                        {fmtDate(t.due_date)}
                        {telat && ' (terlambat)'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </>
  )
}