import { useEffect, useState } from 'react'
import api, { fileUrl } from '../services/api'
import { fmtDate } from '../utils/format'

export default function BookDetailModal({ book, onClose }) {
  const [info, setInfo] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api
      .get(`/books/${book.id}/status`)
      .then((res) => setInfo(res.data))
      .catch(() => setError('Gagal memuat status buku'))
  }, [book.id])

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const details = [
    ['Kategori', book.category],
    ['Halaman', book.pages ? `${book.pages} halaman` : null],
    ['Penerbit', book.publisher],
    ['Tahun terbit', book.published_year],
    ['Jumlah eksemplar', `${book.total_stock} eksemplar`],
  ].filter(([, v]) => v)

  const renderStatus = () => {
    if (error) return <p className="text-sm text-red-600">{error}</p>
    if (!info) return <p className="text-sm text-slate-500">Memuat status...</p>

    if (info.free_now > 0) {
      return (
        <div className="rounded-xl border p-4 bg-emerald-50 border-emerald-200 text-emerald-900">
          <p className="font-semibold">Belum dipinjam · tersedia {info.free_now} eksemplar</p>
          <p className="text-sm mt-1">Buku ada di rak dan siap dipinjamkan.</p>
        </div>
      )
    }

    if (info.borrowed > 0) {
      return (
        <div className="rounded-xl border p-4 bg-amber-50 border-amber-200 text-amber-900">
          <p className="font-semibold">Sedang dipinjam</p>
          <p className="text-sm mt-1">
            Semua eksemplar sedang dipinjam
            {info.expected_return ? `, perkiraan kembali ${fmtDate(info.expected_return)}` : ''}.
          </p>
        </div>
      )
    }

    return (
      <div className="rounded-xl border p-4 bg-slate-50 border-slate-200 text-slate-700">
        <p className="font-semibold">Belum bisa dipinjam</p>
        <p className="text-sm mt-1">Eksemplar buku ini sedang tidak tersedia.</p>
      </div>
    )
  }

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-5 space-y-4 relative"
      >
        <button
          onClick={onClose}
          aria-label="Tutup"
          className="absolute top-3 right-4 text-2xl leading-none text-slate-400 hover:text-slate-700"
        >
          ×
        </button>

        <div className="flex gap-4">
          <div className="w-32 sm:w-44 shrink-0 aspect-[3/4] bg-slate-100 rounded-lg overflow-hidden">
            {book.cover_image ? (
              <img
                src={fileUrl(book.cover_image)}
                alt={book.title}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-slate-400 text-sm">
                Tanpa cover
              </div>
            )}
          </div>

          <div className="min-w-0 pr-6">
            <h2 className="text-lg font-bold leading-snug">{book.title}</h2>
            <p className="text-slate-500 mb-3">oleh {book.author}</p>

            <dl className="text-sm space-y-1">
              {details.map(([label, value]) => (
                <div key={label} className="flex gap-2">
                  <dt className="w-28 shrink-0 text-slate-500">{label}</dt>
                  <dd className="font-medium">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>

        {renderStatus()}
      </div>
    </div>
  )
}