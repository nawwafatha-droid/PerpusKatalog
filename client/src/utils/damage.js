export const LEVELS = [
  { key: 'Rusak Ringan', hint: 'Lipatan / coretan', days: 7, pct: 0.25 },
  { key: 'Rusak Sedang', hint: 'Robek / jilid longgar', days: 7, pct: 0.5 },
  { key: 'Rusak Berat', hint: 'Halaman lepas / basah', days: 14, pct: 1 },
  { key: 'Hilang Total', hint: 'Buku tidak kembali', days: 14, pct: 1 },
]

export const SCHEMES = ['Bayar Denda', 'Ganti Buku', 'Perbaikan Mandiri']

export const rupiah = (n) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(n || 0)

export const caseCode = (id) => `KR-${String(id).padStart(4, '0')}`

export const todayStr = () => new Date().toLocaleDateString('en-CA')

export const addDays = (days) => {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d.toLocaleDateString('en-CA')
}

export const daysBetween = (dateStr) =>
  Math.round((new Date(dateStr) - new Date(todayStr())) / 86400000)

export const levelBadge = {
  'Rusak Ringan': 'bg-amber-100 text-amber-700',
  'Rusak Sedang': 'bg-orange-100 text-orange-700',
  'Rusak Berat': 'bg-red-100 text-red-700',
  'Hilang Total': 'bg-red-600 text-white',
}

export const statusBadge = {
  'Sedang Proses': 'bg-sky-100 text-sky-700',
  'Jatuh Tempo': 'bg-red-100 text-red-700',
  Selesai: 'bg-emerald-100 text-emerald-700',
}

export const resolveLabel = {
  'Bayar Denda': 'Terima Pembayaran',
  'Ganti Buku': 'Terima Buku Pengganti',
  'Perbaikan Mandiri': 'Verifikasi Perbaikan',
}