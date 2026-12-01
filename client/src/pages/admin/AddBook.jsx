import { useEffect, useState } from 'react'
import api, { fileUrl } from '../../services/api'
import Navbar from '../../components/Navbar'
import BookCard from '../../components/BookCard'
import { readCover } from '../../utils/ocrCover'

const emptyForm = {
  title: '',
  author: '',
  category: '',
  total_stock: 1,
  pages: '',
  publisher: '',
  published_year: '',
}

export default function AddBook() {
  const [categories, setCategories] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [cover, setCover] = useState(null)
  const [preview, setPreview] = useState(null)
  const [created, setCreated] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [ocr, setOcr] = useState({ busy: false, progress: 0, note: '' })
  const [mode, setMode] = useState('manual') // 'manual' atau 'auto'

  useEffect(() => {
    api.get('/books/categories').then((res) => {
      setCategories(res.data)
      setForm((f) => ({ ...f, category: res.data[0] }))
    })
  }, [])

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })

  // Baca judul & penulis dari foto. overwrite=false: tidak menimpa yang sudah diketik
  const runOcr = async (file, overwrite = false) => {
    setOcr({ busy: true, progress: 0, note: '' })
    try {
      const { title, author } = await readCover(file, (p) =>
        setOcr((o) => ({ ...o, progress: p })),
      )

      if (!title && !author) {
        setOcr({
          busy: false,
          progress: 0,
          note: 'Teks pada cover tidak terbaca. Isi judul dan penulis secara manual.',
        })
        return
      }

      setForm((f) => ({
        ...f,
        title: overwrite || !f.title.trim() ? title || f.title : f.title,
        author: overwrite || !f.author.trim() ? author || f.author : f.author,
      }))

      setOcr({
        busy: false,
        progress: 0,
        note: 'Judul dan penulis terisi otomatis. Periksa dan perbaiki jika ada yang salah.',
      })
    } catch {
      setOcr({
        busy: false,
        progress: 0,
        note: 'Pembacaan otomatis gagal (pertama kali butuh internet). Isi manual saja.',
      })
    }
  }

  const chooseMode = (m) => {
    setMode(m)
    setOcr({ busy: false, progress: 0, note: '' })
    // Kalau pindah ke otomatis dan foto sudah dipilih, langsung dibaca
    if (m === 'auto' && cover) runOcr(cover)
  }

  const handleCover = (e) => {
    const file = e.target.files[0]
    if (!file) return

    if (file.size > 5 * 1024 * 1024) {
      setError('Ukuran cover maksimal 5 MB')
      e.target.value = ''
      return
    }

    setError('')
    if (preview) URL.revokeObjectURL(preview)
    setCover(file)
    setPreview(URL.createObjectURL(file))
    if (mode === 'auto') runOcr(file)
    e.target.value = ''
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const fd = new FormData()
      fd.append('title', form.title)
      fd.append('author', form.author)
      fd.append('category', form.category)
      fd.append('total_stock', form.total_stock)
      if (form.pages) fd.append('pages', form.pages)
      if (form.publisher) fd.append('publisher', form.publisher)
      if (form.published_year) fd.append('published_year', form.published_year)
      if (cover) fd.append('cover', cover)

      const { data } = await api.post('/books', fd)
      setCreated(data)
    } catch (err) {
      setError(err.response?.data?.message || 'Gagal menyimpan buku')
    } finally {
      setLoading(false)
    }
  }

  const reset = () => {
    if (preview) URL.revokeObjectURL(preview)
    setCreated(null)
    setForm({ ...emptyForm, category: categories[0] || '' })
    setCover(null)
    setPreview(null)
    setOcr({ busy: false, progress: 0, note: '' })
  }

  const previewBook = {
    title: form.title || 'Judul buku',
    author: form.author || 'Penulis',
    category: form.category,
    cover_image: preview,
    total_stock: Number(form.total_stock) || 0,
    available_stock: Number(form.total_stock) || 0,
    pages: Number(form.pages) || null,
    publisher: form.publisher.trim() || null,
    published_year: Number(form.published_year) || null,
  }

  if (created) {
    return (
      <>
        <Navbar />
        <main className="max-w-md mx-auto px-4 py-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 text-center space-y-3">
            <div className="bg-emerald-50 text-emerald-700 text-sm p-2 rounded-lg">
              Buku berhasil didata
            </div>
            <h2 className="font-bold text-lg">{created.title}</h2>
            <p className="text-sm text-slate-500">
              {created.author} · {created.category} · {created.total_stock} eksemplar
              {created.pages ? ` · ${created.pages} hlm` : ''}
            </p>

            <img
              src={fileUrl(created.qr_code_url)}
              alt="QR code buku"
              className="mx-auto w-56 h-56 border border-slate-200 rounded-lg"
            />
            <p className="text-xs text-slate-500">
              QR ini permanen. Cetak dan tempel di buku fisik.
            </p>

            <div className="flex gap-2 justify-center">
              <a
                href={fileUrl(created.qr_code_url)}
                target="_blank"
                rel="noreferrer"
                className="px-4 py-2 rounded-lg border border-slate-300 hover:bg-slate-100 text-sm"
              >
                Buka QR (simpan/cetak)
              </a>
              <button
                onClick={reset}
                className="px-4 py-2 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 text-sm"
              >
                Tambah buku lagi
              </button>
            </div>
          </div>
        </main>
      </>
    )
  }

  return (
    <>
      <Navbar />
      <main className="max-w-4xl mx-auto px-4 py-6">
        <div className="grid md:grid-cols-[1fr_240px] gap-6 items-start">
          <form
            onSubmit={handleSubmit}
            className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
          >
            <h1 className="text-xl font-bold">Tambah Buku</h1>

            {error && (
              <div className="bg-red-50 text-red-700 text-sm p-2 rounded-lg">{error}</div>
            )}

            <div>
              <p className="text-sm font-medium">Cara mengisi data</p>
              <div className="mt-1 grid grid-cols-2 gap-2">
                {[
                  ['manual', 'Isi kolom sendiri'],
                  ['auto', 'Baca otomatis dari foto cover'],
                ].map(([key, label]) => (
                  <button
                    type="button"
                    key={key}
                    onClick={() => chooseMode(key)}
                    className={`py-2 px-3 rounded-lg border text-sm font-medium ${
                      mode === key
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {mode === 'auto' && (
                <p className="mt-2 text-xs text-slate-600 bg-slate-50 rounded-lg p-2">
                  Catatan akurasi: OCR membaca teks di cover, jadi hasilnya bergantung pada
                  desain cover. Cover dengan huruf dekoratif atau tulisan Arab (banyak buku
                  kategori Islam) bisa gagal terbaca atau salah. Hasilnya hanya mengisi kolom
                  dan tetap bisa Anda perbaiki sebelum disimpan. Pembacaan pertama butuh
                  internet karena mengunduh data bahasa sekali, lalu tersimpan di browser.
                  Tips foto: cahaya terang, cover rata, dan kamera lurus dari depan.
                </p>
              )}
            </div>

            <div>
              <label className="text-sm font-medium">Foto cover (maks. 5 MB)</label>
              <div className="mt-1 flex flex-wrap gap-2">
                <label className="cursor-pointer px-3 py-2 rounded-lg bg-slate-800 text-white text-sm hover:bg-slate-700">
                  Ambil foto
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleCover}
                    className="hidden"
                  />
                </label>

                <label className="cursor-pointer px-3 py-2 rounded-lg border border-slate-300 text-sm hover:bg-slate-100">
                  Pilih dari galeri
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleCover}
                    className="hidden"
                  />
                </label>

                {mode === 'auto' && cover && (
                  <button
                    type="button"
                    disabled={ocr.busy}
                    onClick={() => runOcr(cover, true)}
                    className="px-3 py-2 rounded-lg border border-slate-300 text-sm hover:bg-slate-100 disabled:opacity-50"
                  >
                    Baca ulang judul & penulis
                  </button>
                )}
              </div>

              {ocr.busy && (
                <p className="mt-2 text-sm text-slate-500">
                  Membaca teks cover{ocr.progress ? ` ${ocr.progress}%` : ''}... (pertama kali
                  butuh mengunduh data bahasa)
                </p>
              )}
              {!ocr.busy && ocr.note && (
                <p className="mt-2 text-sm bg-blue-50 text-blue-800 p-2 rounded-lg">{ocr.note}</p>
              )}
            </div>

            <div>
              <label className="text-sm font-medium">Judul</label>
              <input
                value={form.title}
                onChange={set('title')}
                className="mt-1 w-full border border-slate-300 rounded-lg px-3 py-2"
                required
              />
            </div>

            <div>
              <label className="text-sm font-medium">Penulis</label>
              <input
                value={form.author}
                onChange={set('author')}
                className="mt-1 w-full border border-slate-300 rounded-lg px-3 py-2"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium">Kategori</label>
                <select
                  value={form.category}
                  onChange={set('category')}
                  className="mt-1 w-full border border-slate-300 rounded-lg px-3 py-2 bg-white"
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-sm font-medium">Total stok (eksemplar)</label>
                <input
                  type="number"
                  min="0"
                  value={form.total_stock}
                  onChange={set('total_stock')}
                  className="mt-1 w-full border border-slate-300 rounded-lg px-3 py-2"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="text-sm font-medium">Halaman</label>
                <input
                  type="number"
                  min="1"
                  value={form.pages}
                  onChange={set('pages')}
                  placeholder="mis. 320"
                  className="mt-1 w-full border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>

              <div>
                <label className="text-sm font-medium">Penerbit</label>
                <input
                  value={form.publisher}
                  onChange={set('publisher')}
                  className="mt-1 w-full border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>

              <div>
                <label className="text-sm font-medium">Tahun terbit</label>
                <input
                  type="number"
                  min="1000"
                  value={form.published_year}
                  onChange={set('published_year')}
                  placeholder="mis. 2020"
                  className="mt-1 w-full border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>
            </div>

            <button
              disabled={loading || ocr.busy}
              className="w-full bg-emerald-600 text-white py-2 rounded-lg hover:bg-emerald-700 disabled:opacity-60"
            >
              {loading ? 'Menyimpan...' : 'Simpan & Buat QR'}
            </button>
          </form>

          <aside className="md:sticky md:top-4">
            <p className="text-sm font-medium mb-2">Tampilan di katalog</p>
            <BookCard book={previewBook} />
          </aside>
        </div>
      </main>
    </>
  )
}