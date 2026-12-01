import { fileUrl } from '../services/api'

export default function BookCard({ book, onClick }) {
  const habis = book.available_stock < 1
  const clickable = typeof onClick === 'function'

  return (
    <div
      onClick={onClick}
      onKeyDown={
        clickable ? (e) => (e.key === 'Enter' || e.key === ' ') && onClick() : undefined
      }
      role={clickable ? 'button' : undefined}
      tabIndex={clickable ? 0 : undefined}
      className={`bg-white rounded-xl border border-slate-200 overflow-hidden flex flex-col ${
        clickable ? 'cursor-pointer hover:shadow-md hover:border-emerald-300 transition' : ''
      }`}
    >
      <div className="aspect-[3/4] bg-slate-100">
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

      <div className="p-3 flex-1 flex flex-col gap-1">
        <span className="text-xs text-emerald-700 font-medium">{book.category}</span>
        <h3 className="font-semibold leading-snug line-clamp-2">{book.title}</h3>
        <p className="text-sm text-slate-500">{book.author}</p>

        {(book.pages || book.publisher || book.published_year) && (
          <p className="text-xs text-slate-400">
            {[book.pages && `${book.pages} hlm`, book.publisher, book.published_year]
              .filter(Boolean)
              .join(' · ')}
          </p>
        )}

        <div className="mt-auto pt-2">
          <span
            className={`inline-block text-xs px-2 py-1 rounded-full ${
              habis ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'
            }`}
          >
            {habis ? 'Sedang dipinjam' : `Tersedia ${book.available_stock} / ${book.total_stock}`}
          </span>
        </div>
      </div>
    </div>
  )
}