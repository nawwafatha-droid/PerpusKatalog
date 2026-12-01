const fs = require('fs');
const db = require('../config/db');

const LEVELS = ['Rusak Ringan', 'Rusak Sedang', 'Rusak Berat', 'Hilang Total'];
const SCHEMES = ['Bayar Denda', 'Ganti Buku', 'Perbaikan Mandiri'];

const todayStr = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD
const validDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !Number.isNaN(new Date(s).getTime());

// Angka rupiah opsional: kosong -> 0, tidak valid -> NaN
const toMoney = (v) => {
  if (v === undefined || v === null || String(v).trim() === '') return 0;
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 ? n : NaN;
};

const SELECT_CASE = `
  SELECT d.*, b.title, b.author, b.category, b.cover_image
  FROM damage_cases d
  JOIN books b ON b.id = d.book_id`;

// Status "Jatuh Tempo" dihitung dari tanggal, tidak disimpan
function decorate(row) {
  const today = todayStr();
  const overdue = row.status === 'Sedang Proses' && row.due_date < today;
  return {
    ...row,
    display_status:
      row.status === 'Selesai' ? 'Selesai' : overdue ? 'Jatuh Tempo' : 'Sedang Proses',
    days_left: Math.round((new Date(row.due_date) - new Date(today)) / 86400000),
  };
}

// GET /api/damages
exports.list = (req, res) => {
  const rows = db
    .prepare(`${SELECT_CASE} ORDER BY (d.status = 'Selesai'), d.due_date ASC, d.id DESC`)
    .all()
    .map(decorate);
  res.json(rows);
};

// GET /api/damages/lookup?q=  (cari catatan pinjaman untuk form catat)
exports.lookup = (req, res) => {
  const like = `%${(req.query.q || '').trim()}%`;

  const rows = db
    .prepare(
      `SELECT t.id AS transaction_id, t.book_id, t.borrower_name, t.status,
              t.borrow_date, t.due_date, t.return_date,
              t.condition_on_return, t.damage_notes,
              b.title, b.author, b.category, b.cover_image,
              (SELECT COUNT(*) FROM transactions x
                WHERE LOWER(x.borrower_name) = LOWER(t.borrower_name)
                  AND x.status = 'Dipinjam') AS active_loans
       FROM transactions t
       JOIN books b ON b.id = t.book_id
       WHERE (b.title LIKE ? OR t.borrower_name LIKE ?)
         AND NOT EXISTS (SELECT 1 FROM damage_cases d WHERE d.transaction_id = t.id)
       ORDER BY (t.condition_on_return IN ('Rusak Ringan','Rusak Berat')) DESC,
                t.borrow_date DESC
       LIMIT 8`
    )
    .all(like, like);

  res.json(rows);
};

// GET /api/damages/:id
exports.detail = (req, res) => {
  const row = db.prepare(`${SELECT_CASE} WHERE d.id = ?`).get(req.params.id);
  if (!row) return res.status(404).json({ message: 'Kasus tidak ditemukan' });

  const extensions = db
    .prepare('SELECT * FROM damage_extensions WHERE damage_case_id = ? ORDER BY id DESC')
    .all(row.id);

  res.json({ ...decorate(row), extensions });
};

// POST /api/damages  (multipart: photo opsional)
exports.create = (req, res) => {
  const b = req.body;
  const fail = (status, message) => {
    if (req.file) fs.unlink(req.file.path, () => {});
    return res.status(status).json({ message });
  };

  const bookId = Number(b.book_id);
  const trxId = b.transaction_id ? Number(b.transaction_id) : null;
  const borrower = (b.borrower_name || '').trim();
  const contact = (b.borrower_contact || '').trim() || null;
  const notes = (b.damage_notes || '').trim();
  const fine = toMoney(b.fine_amount);
  const value = toMoney(b.book_value);
  const photo = req.file ? `/uploads/damages/${req.file.filename}` : null;

  if (!Number.isInteger(bookId)) return fail(400, 'Buku wajib dipilih');
  if (borrower.length < 2) return fail(400, 'Nama peminjam wajib diisi');
  if (!LEVELS.includes(b.damage_level)) return fail(400, 'Tingkat kerusakan tidak valid');
  if (!notes) return fail(400, 'Catatan temuan kerusakan wajib diisi');
  if (!SCHEMES.includes(b.scheme)) return fail(400, 'Skema penyelesaian tidak valid');
  if (Number.isNaN(fine) || Number.isNaN(value)) return fail(400, 'Nominal tidak valid');
  if (b.scheme === 'Bayar Denda' && fine < 1) return fail(400, 'Nominal denda wajib diisi');
  if (b.scheme === 'Perbaikan Mandiri' && b.damage_level === 'Hilang Total') {
    return fail(400, 'Buku hilang tidak bisa diperbaiki sendiri');
  }
  if (!validDate(b.due_date) || b.due_date < todayStr()) {
    return fail(400, 'Batas waktu penyelesaian tidak valid');
  }

  const book = db.prepare('SELECT id FROM books WHERE id = ?').get(bookId);
  if (!book) return fail(404, 'Buku tidak ditemukan');

  if (trxId) {
    const trx = db.prepare('SELECT * FROM transactions WHERE id = ?').get(trxId);
    if (!trx || trx.book_id !== bookId) return fail(400, 'Catatan pinjaman tidak cocok dengan buku');

    const dup = db.prepare('SELECT 1 FROM damage_cases WHERE transaction_id = ?').get(trxId);
    if (dup) return fail(409, 'Kasus untuk peminjaman ini sudah pernah dicatat');
  }

  const info = db
    .prepare(
      `INSERT INTO damage_cases
       (book_id, transaction_id, borrower_name, borrower_contact, damage_level,
        damage_notes, photo, scheme, fine_amount, book_value, due_date)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      bookId, trxId, borrower, contact, b.damage_level,
      notes, photo, b.scheme,
      b.scheme === 'Bayar Denda' ? fine : 0,
      value, b.due_date
    );

  res.status(201).json({ id: info.lastInsertRowid });
};

// PUT /api/damages/:id/resolve  body: { keep_in_stock, resolution_notes }
exports.resolve = (req, res) => {
  const kasus = db.prepare('SELECT * FROM damage_cases WHERE id = ?').get(req.params.id);
  if (!kasus) return res.status(404).json({ message: 'Kasus tidak ditemukan' });
  if (kasus.status === 'Selesai') return res.status(409).json({ message: 'Kasus sudah selesai' });

  const keep = req.body.keep_in_stock === true || req.body.keep_in_stock === 'true';
  const notes = (req.body.resolution_notes || '').trim() || null;

  const run = db.transaction(() => {
    const book = db.prepare('SELECT * FROM books WHERE id = ?').get(kasus.book_id);
    const trx = kasus.transaction_id
      ? db.prepare('SELECT * FROM transactions WHERE id = ?').get(kasus.transaction_id)
      : null;

    // Posisi fisik buku saat ini
    let posisi = 'rak'; // tercatat di stok tersedia
    if (trx) {
      if (trx.status === 'Dipinjam') posisi = 'dipinjam';
      else if (trx.condition_on_return === 'Rusak Berat') posisi = 'rusak'; // di stok rusak
    }

    // Nasib buku setelah kasus selesai
    let nasib;
    if (kasus.scheme === 'Ganti Buku') nasib = 'ganti';
    else if (kasus.scheme === 'Perbaikan Mandiri') nasib = 'tetap';
    else nasib = kasus.damage_level !== 'Hilang Total' && keep ? 'tetap' : 'keluar';

    let { total_stock: total, available_stock: avail, damaged_stock: dmg } = book;

    if (nasib === 'keluar') {
      total -= 1;
      if (posisi === 'rak') avail -= 1;
      if (posisi === 'rusak') dmg -= 1;
    } else {
      // 'tetap' (buku layak kembali) dan 'ganti' (buku lama diganti baru): total tidak berubah
      if (posisi === 'dipinjam') avail += 1;
      if (posisi === 'rusak') {
        dmg -= 1;
        avail += 1;
      }
    }

    if (total < 0 || avail < 0 || dmg < 0) {
      throw { status: 409, message: 'Stok buku tidak sinkron, cek stok buku ini terlebih dahulu' };
    }

    db.prepare(
      'UPDATE books SET total_stock = ?, available_stock = ?, damaged_stock = ? WHERE id = ?'
    ).run(total, avail, dmg, book.id);

    // Peminjaman yang masih aktif ikut ditutup
    if (trx && trx.status === 'Dipinjam') {
      const kondisi =
        kasus.damage_level === 'Rusak Berat' || kasus.damage_level === 'Hilang Total'
          ? 'Rusak Berat'
          : 'Rusak Ringan';
      db.prepare(
        `UPDATE transactions SET status = 'Dikembalikan', return_date = ?,
         condition_on_return = ?, damage_notes = ? WHERE id = ?`
      ).run(new Date().toISOString(), kondisi, kasus.damage_notes, trx.id);
    }

    db.prepare(
      `UPDATE damage_cases SET status = 'Selesai', resolved_date = ?,
       resolution_notes = ?, kept_in_stock = ? WHERE id = ?`
    ).run(todayStr(), notes, nasib === 'keluar' ? 0 : 1, kasus.id);
  });

  try {
    run();
    res.json({ message: 'Kasus diselesaikan' });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ message: err.message });
    console.error(err);
    res.status(500).json({ message: 'Kesalahan server' });
  }
};

// PUT /api/damages/:id/extend  body: { due_date, reason }
exports.extend = (req, res) => {
  const kasus = db.prepare('SELECT * FROM damage_cases WHERE id = ?').get(req.params.id);
  if (!kasus) return res.status(404).json({ message: 'Kasus tidak ditemukan' });
  if (kasus.status === 'Selesai') return res.status(409).json({ message: 'Kasus sudah selesai' });

  const { due_date } = req.body;
  const reason = (req.body.reason || '').trim();

  if (!validDate(due_date)) return res.status(400).json({ message: 'Tanggal tidak valid' });
  if (!reason) return res.status(400).json({ message: 'Alasan wajib diisi' });
  if (due_date === kasus.due_date) return res.status(400).json({ message: 'Tanggal sama dengan sebelumnya' });

  db.transaction(() => {
    db.prepare(
      'INSERT INTO damage_extensions (damage_case_id, old_due_date, new_due_date, reason) VALUES (?, ?, ?, ?)'
    ).run(kasus.id, kasus.due_date, due_date, reason);
    db.prepare('UPDATE damage_cases SET due_date = ? WHERE id = ?').run(due_date, kasus.id);
  })();

  res.json({ message: 'Batas waktu diperbarui' });
};