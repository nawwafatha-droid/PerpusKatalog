import { useEffect, useState } from 'react'
import api from '../services/api'
import Navbar from '../components/Navbar'
import BookCard from '../components/BookCard'
import BookDetailModal from '../components/BookDetailModal'
import CategoryFilter from '../components/CategoryFilter'

const PAGE_SIZE = 2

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

export default function HomeCatalog() {
  const [categories, setCategories] = useState([])
  const [category, setCategory] = useState('Semua')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const [books, setBooks] = useState([])
  const [selected, setSelected] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    api.get('/books/categories').then((res) => setCategories(res.data))
  }, [])

  // Cari otomatis 400 ms setelah berhenti mengetik
  useEffect(() => {
    const timer = setTimeout(async () => {
      setLoading(true)
      setError('')
      try {
        const { data } = await api.get('/books', { params: { q, category } })
        setBooks(data)
      } catch {
        setError('Gagal memuat katalog')
      } finally {
        setLoading(false)
      }
    }, 400)

    return () => clearTimeout(timer)
  }, [q, category])

  const changeQuery = (value) => {
    setQ(value)
    setPage(1)
  }

  const changeCategory = (value) => {
    setCategory(value)
    setPage(1)
  }

  const totalPages = Math.max(1, Math.ceil(books.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const start = (currentPage - 1) * PAGE_SIZE
  const pageBooks = books.slice(start, start + PAGE_SIZE)

  const goToPage = (p) => {
    setPage(p)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <>
      <Navbar />
      <main className="max-w-6xl mx-auto px-4 py-6 space-y-4">
        <h1 className="text-xl font-bold">Katalog Buku</h1>

        <input
          value={q}
          onChange={(e) => changeQuery(e.target.value)}
          placeholder="Cari judul atau penulis..."
          className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white"
        />

        <CategoryFilter categories={categories} active={category} onChange={changeCategory} />

        {error && <div className="bg-red-50 text-red-700 p-3 rounded-lg">{error}</div>}

        {loading ? (
          <p className="text-slate-500">Memuat...</p>
        ) : books.length === 0 ? (
          <p className="text-slate-500">Belum ada buku yang cocok.</p>
        ) : (
          <>
            <p className="text-sm text-slate-500">
              Menampilkan {start + 1}–{start + pageBooks.length} dari {books.length} buku
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {pageBooks.map((b) => (
                <BookCard key={b.id} book={b} onClick={() => setSelected(b)} />
              ))}
            </div>

            {totalPages > 1 && (
              <Pagination current={currentPage} total={totalPages} onChange={goToPage} />
            )}
          </>
        )}
      </main>

      {selected && <BookDetailModal book={selected} onClose={() => setSelected(null)} />}
    </>
  )
}