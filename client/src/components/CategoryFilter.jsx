export default function CategoryFilter({ categories, active, onChange }) {
  const all = ['Semua', ...categories]

  return (
    <div className="flex flex-wrap gap-2">
      {all.map((c) => (
        <button
          key={c}
          onClick={() => onChange(c)}
          className={`px-3 py-1.5 rounded-full text-sm border ${
            active === c
              ? 'bg-emerald-600 text-white border-emerald-600'
              : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
          }`}
        >
          {c}
        </button>
      ))}
    </div>
  )
}