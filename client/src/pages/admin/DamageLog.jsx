import { useCallback, useEffect, useMemo, useState } from 'react'
import api, { fileUrl } from '../../services/api'
import Navbar from '../../components/Navbar'
import ReportDamageModal from '../../components/damage/ReportDamageModal'
import ResolveModal from '../../components/damage/ResolveModal'
import DamageDetailModal from '../../components/damage/DamageDetailModal'
import { caseCode, rupiah, levelBadge, statusBadge, resolveLabel } from '../../utils/damage'
import { fmtDate } from '../../utils/format'

const PAGE_SIZE = 5
const TABS = ['Semua', 'Sedang Proses', 'Jatuh Tempo', 'Selesai']

function Stat({ label, value, tone = 'text-slate-800', children }) {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4">
      <p className="text-xs font-semibold tracking-wide text-slate-400 uppercase">{label}</p>
      <p className={`text-3xl font-bold mt-1 ${tone}`}>{value}</p>
      {children}
    </div>
  )
}

function Tenggang({ k }) {
  if (k.display_status === 'Selesai') {
    return (
      <>
        <span className="text-xs px-2 py-1 rounded-full bg-emerald-100 text-emerald-700">Selesai</span>
        <p className="text-xs text-slate-400 mt-1">{fmtDate(k.resolved_date)}</p>
      </>
    )
  }

  const d = k.days_left
  let text = `Tenggat ${d} hari`
  let tone = 'bg-slate-100 text-slate-600'
  if (d < 0) {
    text = `Terlambat ${-d} hari`
    tone = 'bg-red-100 text-red-700'
  } else if (d <= 2) {
    text = d === 0 ? 'Batas hari ini' : `Sisa ${d} hari lagi`
    tone = 'bg-orange-100 text-orange-700'
  }

  return (
    <>
      <span className={`text-xs px-2 py-1 rounded-full whitespace-nowrap ${tone}`}>{text}</span>
      <p className="text-xs text-slate-400 mt-1">Batas: {fmtDate(k.due_date)}</p>
    </>
  )
}

function pageList(current, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)
  const sorted = [...new Set([1, total, current - 1, current, current + 1])]
    .filter((p) => p >= 1 && p <= total)
    .sort((a, b) => a - b)
  const out = []
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) out.push('...')
    out.push(p)
  })
  return out
}

export default function DamageLog() {
  const [cases, setCases] = useState([])
  const [tab, setTab] = useState('Semua')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [msg, setMsg] = useState('')

  const [showReport, setShowReport] = useState(false)
  const [resolving, setResolving] = useState(null)
  const [detailId, setDetailId] = useState(null)

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/damages')
      setCases(data)
      setError('')
    } catch {
      setError('Gagal memuat data buku rusak')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const counts = useMemo(() => {
    const c = { Semua: cases.length, 'Sedang Proses': 0, 'Jatuh Tempo': 0, Selesai: 0 }
    cases.forEach((k) => (c[k.display_status] += 1))
    return c
  }, [cases])

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase()
    return cases.filter((k) => {
      if (tab !== 'Semua' && k.display_status !== tab) return false
      if (!term) return true
      return `${caseCode(k.id)} ${k.title} ${k.borrower_name}`.toLowerCase().includes(term)
    })
  }, [cases, tab, q])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const current = Math.min(page, totalPages)
  const start = (current - 1) * PAGE_SIZE
  const rows = filtered.slice(start, start + PAGE_SIZE)

  const progress = cases.length ? Math.round((counts.Selesai / cases.length) * 100) : 0
  const ganti = cases.filter((k) => k.scheme === 'Ganti Buku').length
  const denda = cases.filter((k) => k.scheme === 'Bayar Denda').length

  const refresh = (text) => {
    setShowReport(false)
    setResolving(null)
    if (text) setMsg(text)
    load()
  }

  const btn = 'min-w-9 h-9 px-3 rounded-lg border text-sm disabled:opacity-40 disabled:cursor-not-allowed'

  return (
    <>
      <Navbar />
      <main className="max-w-6xl mx-auto px-4 py-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">Buku Rusak</h1>
            <p className="text-sm text-slate-500">
              Pantau buku rusak, pemijam ganti rugi, dan tenggat waktu penyelesaiannya.
            </p>
          </div>
          <button
            onClick={() => setShowReport(true)}
            className="px-4 py-2.5 rounded-xl bg-emerald-800 text-white text-sm font-semibold hover:bg-emerald-900"
          >
            + Catat Buku Rusak
          </button>
        </div>

        {msg && (
          <div className="bg-emerald-50 text-emerald-700 text-sm p-2 rounded-lg flex justify-between">
            <span>{msg}</span>
            <button onClick={() => setMsg('')}>×</button>
          </div>
        )}
        {error && <div className="bg-red-50 text-red-700 text-sm p-2 rounded-lg">{error}</div>}

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Stat label="Total kasus" value={cases.length}>
            <div className="mt-3 h-1.5 rounded-full bg-slate-100">
              <div className="h-1.5 rounded-full bg-emerald-600" style={{ width: `${progress}%` }} />
            </div>
            <p className="text-xs text-slate-400 mt-1">{progress}% sudah selesai</p>
          </Stat>
          <Stat label="Ganti buku" value={ganti} />
          <Stat label="Bayar denda" value={denda} tone="text-red-600" />
          <Stat label="Selesai" value={counts.Selesai} tone="text-emerald-700" />
        </div>

        <section className="bg-white border border-slate-200 rounded-2xl">
          <div className="p-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100">
            <input
              value={q}
              onChange={(e) => {
                setQ(e.target.value)
                setPage(1)
              }}
              placeholder="Cari nama peminjam, judul buku, atau ID kasus..."
              className="w-full md:w-80 border border-slate-200 bg-slate-50 rounded-xl px-3 py-2 text-sm"
            />
            <div className="flex flex-wrap gap-2">
              {TABS.map((t) => (
                <button
                  key={t}
                  onClick={() => {
                    setTab(t)
                    setPage(1)
                  }}
                  className={`px-3 py-1.5 rounded-full text-sm font-medium ${
                    tab === t
                      ? 'bg-emerald-800 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {t} ({counts[t]})
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-400 text-left">
                <tr>
                  <th className="p-3">Judul buku</th>
                  <th className="p-3">Peminjam</th>
                  <th className="p-3">Kondisi</th>
                  <th className="p-3">Skema</th>
                  <th className="p-3">Masa tenggang</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan="7" className="p-6 text-center text-slate-500">Memuat...</td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="p-6 text-center text-slate-500">
                      {cases.length === 0 ? 'Belum ada kasus buku rusak.' : 'Tidak ada kasus yang cocok.'}
                    </td>
                  </tr>
                ) : (
                  rows.map((k) => (
                    <tr key={k.id} className="border-t border-slate-100 align-top">
                      <td className="p-3">
                        <div className="flex gap-3 min-w-[220px]">
                          <div className="h-14 w-10 shrink-0 rounded bg-slate-100 overflow-hidden">
                            {k.cover_image && (
                              <img src={fileUrl(k.cover_image)} alt="" className="h-full w-full object-cover" />
                            )}
                          </div>
                          <div>
                            <p className="font-semibold leading-snug">{k.title}</p>
                            <p className="text-xs text-emerald-700">{k.category}</p>
                            <p className="text-xs text-slate-400">{caseCode(k.id)}</p>
                          </div>
                        </div>
                      </td>
                      <td className="p-3 font-medium">
                        {k.borrower_name}
                        {k.borrower_contact && (
                          <p className="text-xs font-normal text-slate-400">{k.borrower_contact}</p>
                        )}
                      </td>
                      <td className="p-3 max-w-[180px]">
                        <span className={`text-xs px-2 py-1 rounded-full ${levelBadge[k.damage_level]}`}>
                          {k.damage_level}
                        </span>
                        <p className="text-xs text-slate-500 mt-1 line-clamp-2">{k.damage_notes}</p>
                      </td>
                      <td className="p-3">
                        <p className="font-medium">{k.scheme}</p>
                        <p className="text-xs text-slate-500">
                          {k.scheme === 'Bayar Denda'
                            ? rupiah(k.fine_amount)
                            : k.scheme === 'Ganti Buku'
                              ? k.book_value ? `Nilai ${rupiah(k.book_value)}` : 'Judul & edisi sama'
                              : 'Bebas biaya'}
                        </p>
                      </td>
                      <td className="p-3">
                        <Tenggang k={k} />
                      </td>
                      <td className="p-3">
                        <span className={`text-xs px-2 py-1 rounded-full whitespace-nowrap ${statusBadge[k.display_status]}`}>
                          {k.display_status}
                        </span>
                      </td>
                      <td className="p-3 text-right whitespace-nowrap">
                        {k.status === 'Sedang Proses' && (
                          <button
                            onClick={() => setResolving(k)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-800 text-white text-xs font-medium hover:bg-emerald-900"
                          >
                            {resolveLabel[k.scheme]}
                          </button>
                        )}
                        <button
                          onClick={() => setDetailId(k.id)}
                          aria-label="Detail kasus"
                          className="ml-2 px-2 py-1 rounded-lg text-slate-400 hover:bg-slate-100"
                        >
                          ›
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {filtered.length > 0 && (
            <div className="p-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100">
              <p className="text-xs text-slate-500">
                Menampilkan {start + 1}–{start + rows.length} dari {filtered.length} kasus
              </p>
              <div className="flex items-center gap-1.5">
                <button disabled={current === 1} onClick={() => setPage(current - 1)} className={`${btn} border-slate-200`}>
                  ‹
                </button>
                {pageList(current, totalPages).map((p, i) =>
                  p === '...' ? (
                    <span key={`g${i}`} className="px-1 text-slate-400">…</span>
                  ) : (
                    <button
                      key={p}
                      onClick={() => setPage(p)}
                      className={`${btn} ${
                        p === current ? 'bg-emerald-800 text-white border-emerald-800' : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      {p}
                    </button>
                  ),
                )}
                <button disabled={current === totalPages} onClick={() => setPage(current + 1)} className={`${btn} border-slate-200`}>
                  ›
                </button>
              </div>
            </div>
          )}
        </section>
      </main>

      {showReport && (
        <ReportDamageModal onClose={() => setShowReport(false)} onSaved={() => refresh('Kasus buku rusak dicatat')} />
      )}
      {resolving && (
        <ResolveModal kasus={resolving} onClose={() => setResolving(null)} onSaved={() => refresh('Kasus diselesaikan dan stok diperbarui')} />
      )}
      {detailId && <DamageDetailModal id={detailId} onClose={() => setDetailId(null)} onChanged={load} />}
    </>
  )
}