// Membaca judul & penulis dari foto sampul buku (OCR berjalan di browser)

// Kompatibel dengan format hasil Tesseract versi lama (lines) dan baru (blocks)
function getLines(data) {
  if (Array.isArray(data.lines) && data.lines.length) return data.lines
  const out = []
  for (const block of data.blocks || [])
    for (const para of block.paragraphs || [])
      for (const line of para.lines || []) out.push(line)
  return out
}

const clean = (s) =>
  s
    .replace(/[^\p{L}\p{N}\s.,:'’&-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()

// "JUDUL BUKU" -> "Judul Buku"
const nice = (s) =>
  s === s.toUpperCase()
    ? s.toLowerCase().replace(/(^|\s)(\p{L})/gu, (m, a, b) => a + b.toUpperCase())
    : s

export async function readCover(file, onProgress) {
  const { createWorker } = await import('tesseract.js')

  const worker = await createWorker('eng', 1, {
    logger: (m) => {
      if (m.status === 'recognizing text') onProgress?.(Math.round(m.progress * 100))
    },
  })

  try {
    const { data } = await worker.recognize(file, {}, { blocks: true })

    const lines = getLines(data)
      .map((l) => ({
        text: clean(l.text || ''),
        h: (l.bbox?.y1 ?? 0) - (l.bbox?.y0 ?? 0),
        y: l.bbox?.y0 ?? 0,
        conf: l.confidence ?? 0,
      }))
      .filter((l) => l.text.length >= 3 && /\p{L}{2,}/u.test(l.text) && l.conf >= 40 && l.h > 0)

    if (lines.length === 0) return { title: '', author: '' }

    // Judul = baris dengan huruf terbesar (digabung jika judul lebih dari 1 baris)
    const maxH = Math.max(...lines.map((l) => l.h))
    const titleLines = lines.filter((l) => l.h >= maxH * 0.7).sort((a, b) => a.y - b.y)
    const title = nice(titleLines.map((l) => l.text).join(' '))

    // Penulis = baris terbesar berikutnya
    const rest = lines.filter((l) => !titleLines.includes(l)).sort((a, b) => b.h - a.h)
    const author = rest[0]
      ? nice(rest[0].text.replace(/^(oleh|by|karya|penulis)\s*[:-]?\s*/i, ''))
      : ''

    return { title, author }
  } finally {
    await worker.terminate()
  }
}