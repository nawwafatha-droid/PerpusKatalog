const pool = require('../config/db');
const { uploadBuffer, removeByUrl, makeName } = require('../config/storage');

const LEVELS = ['Rusak Ringan', 'Rusak Sedang', 'Rusak Berat', 'Hilang Total'];
const SCHEMES = ['Bayar Denda', 'Ganti Buku', 'Perbaikan Mandiri'];

const todayStr = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD
const validDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !Number.isNaN(new Date(s).getTime());

const toMoney = (v) => {
  if (v === undefined || v === null || String(v).trim() === '') return 0;
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 ? n : NaN;
};

const SELECT_CASE = `
  SELECT d.*, b.title, b.author, b.category, b.cover_image
  FROM damage_cases d
  JOIN books b ON b.id = d.book_id`;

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
exports.list = async (req, res) => {
  try {
    const result = await pool.query(
      `${SELECT_CASE} ORDER BY (d.status = 'Selesai'), d.due_date ASC, d.id DESC`
    );
    const rows = result.rows.map(decorate);
    res.json(rows);
  } catch (err) {
    console.error('damage list:', err.message);
    res.status(500).json({ message: 'Gagal mengambil data kerusakan' });
  }
};

// GET /api/damages/lookup?q=
exports.lookup = async (req, res) => {
  try {
    const q = (req.query.q || '').trim();
    const like = `%${q}%`;

    const result = await pool.query(
      `SELECT t.id AS transaction_id, t.book_id, t.borrower_name, t.status,
              t.borrow_date, t.due_date, t.return_date,
              t.condition_on_return, t.damage_notes,
              b.title, b.author, b.category, b.cover_image,
              (SELECT COUNT(*) FROM transactions x
                WHERE LOWER(x.borrower_name) = LOWER(t.borrower_name)
                  AND x.status = 'Dipinjam') AS active_loans
       FROM transactions t
       JOIN books b ON b.id = t.book_id
       WHERE (b.title ILIKE $1 OR t.borrower_name ILIKE $1)
         AND NOT EXISTS (SELECT 1 FROM damage_cases d WHERE d.transaction_id = t.id)
       ORDER BY (t.condition_on_return IN ('Rusak Ringan','Rusak Berat')) DESC,
                t.borrow_date DESC
       LIMIT 8`,
      [like]
    );

    res.json(result.rows);
  } catch (err) {
    console.error('damage lookup:', err.message);
    res.status(500).json({ message: 'Gagal mencari transaksi pinjam' });
  }
};

// GET /api/damages/:id
exports.detail = async (req, res) => {
  try {
    const caseRes = await pool.query(`${SELECT_CASE} WHERE d.id = $1`, [req.params.id]);
    if (!caseRes.rows.length) {
      return res.status(404).json({ message: 'Kasus tidak ditemukan' });
    }

    const row = caseRes.rows[0];

    const extRes = await pool.query(
      'SELECT * FROM damage_extensions WHERE damage_case_id = $1 ORDER BY id DESC',
      [row.id]
    );

    res.json({ ...decorate(row), extensions: extRes.rows });
  } catch (err) {
    console.error('damage detail:', err.message);
    res.status(500).json({ message: 'Gagal mengambil detail kasus' });
  }
};

// POST /api/damages
exports.create = async (req, res) => {
  const b = req.body;
  const fail = (status, message) => res.status(status).json({ message });

  const bookId = Number(b.book_id);
  const trxId = b.transaction_id ? Number(b.transaction_id) : null;
  const borrower = (b.borrower_name || '').trim();
  const contact = (b.borrower_contact || '').trim() || null;
  const notes = (b.damage_notes || '').trim();
  const fine = toMoney(b.fine_amount);
  const value = toMoney(b.book_value);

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

  let photo = null;

  try {
    const bookRes = await pool.query('SELECT id FROM books WHERE id = $1', [bookId]);
    if (!bookRes.rows.length) return fail(404, 'Buku tidak ditemukan');

    if (trxId) {
      const trxRes = await pool.query('SELECT * FROM transactions WHERE id = $1', [trxId]);
      if (!trxRes.rows.length || trxRes.rows[0].book_id !== bookId) {
        return fail(400, 'Catatan pinjaman tidak cocok dengan buku');
      }

      const dupRes = await pool.query('SELECT 1 FROM damage_cases WHERE transaction_id = $1', [trxId]);
      if (dupRes.rows.length) return fail(409, 'Kasus untuk peminjaman ini sudah pernah dicatat');
    }

    if (req.file) {
      photo = await uploadBuffer(
        'damages',
        makeName('damage', req.file.mimetype),
        req.file.buffer,
        req.file.mimetype
      );
    }

    const insertRes = await pool.query(
      `INSERT INTO damage_cases
       (book_id, transaction_id, borrower_name, borrower_contact, damage_level,
        damage_notes, photo, scheme, fine_amount, book_value, due_date)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING id`,
      [
        bookId, trxId, borrower, contact, b.damage_level,
        notes, photo, b.scheme,
        b.scheme === 'Bayar Denda' ? fine : 0,
        value, b.due_date
      ]
    );

    res.status(201).json({ id: insertRes.rows[0].id });
  } catch (err) {
    console.error('damage create:', err.message);
    await removeByUrl(photo);
    res.status(500).json({ message: 'Gagal mencatat kasus kerusakan' });
  }
};

// PUT /api/damages/:id/resolve
exports.resolve = async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const caseRes = await client.query('SELECT * FROM damage_cases WHERE id = $1 FOR UPDATE', [req.params.id]);
    if (!caseRes.rows.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'Kasus tidak ditemukan' });
    }

    const kasus = caseRes.rows[0];
    if (kasus.status === 'Selesai') {
      await client.query('ROLLBACK');
      return res.status(409).json({ message: 'Kasus sudah selesai' });
    }

    const keep = req.body.keep_in_stock === true || req.body.keep_in_stock === 'true';
    const notes = (req.body.resolution_notes || '').trim() || null;

    const bookRes = await client.query('SELECT * FROM books WHERE id = $1', [kasus.book_id]);
    const book = bookRes.rows[0];

    let trx = null;
    if (kasus.transaction_id) {
      const trxRes = await client.query('SELECT * FROM transactions WHERE id = $1', [kasus.transaction_id]);
      trx = trxRes.rows[0] || null;
    }

    let posisi = 'rak';
    if (trx) {
      if (trx.status === 'Dipinjam') posisi = 'dipinjam';
      else if (trx.condition_on_return === 'Rusak Berat') posisi = 'rusak';
    }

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
      if (posisi === 'dipinjam') avail += 1;
      if (posisi === 'rusak') {
        dmg -= 1;
        avail += 1;
      }
    }

    if (total < 0 || avail < 0 || dmg < 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({ message: 'Stok buku tidak sinkron, cek stok buku ini terlebih dahulu' });
    }

    await client.query(
      'UPDATE books SET total_stock = $1, available_stock = $2, damaged_stock = $3 WHERE id = $4',
      [total, avail, dmg, book.id]
    );

    if (trx && trx.status === 'Dipinjam') {
      const kondisi =
        kasus.damage_level === 'Rusak Berat' || kasus.damage_level === 'Hilang Total'
          ? 'Rusak Berat'
          : 'Rusak Ringan';
      await client.query(
        `UPDATE transactions SET status = 'Dikembalikan', return_date = $1,
         condition_on_return = $2, damage_notes = $3 WHERE id = $4`,
        [new Date().toISOString(), kondisi, kasus.damage_notes, trx.id]
      );
    }

    await client.query(
      `UPDATE damage_cases SET status = 'Selesai', resolved_date = $1,
       resolution_notes = $2, kept_in_stock = $3 WHERE id = $4`,
      [todayStr(), notes, nasib === 'keluar' ? 0 : 1, kasus.id]
    );

    await client.query('COMMIT');
    res.json({ message: 'Kasus diselesaikan' });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('damage resolve:', err.message);
    res.status(500).json({ message: 'Kesalahan server' });
  } finally {
    client.release();
  }
};

// PUT /api/damages/:id/extend
exports.extend = async (req, res) => {
  try {
    const caseRes = await pool.query('SELECT * FROM damage_cases WHERE id = $1', [req.params.id]);
    if (!caseRes.rows.length) return res.status(404).json({ message: 'Kasus tidak ditemukan' });

    const kasus = caseRes.rows[0];
    if (kasus.status === 'Selesai') return res.status(409).json({ message: 'Kasus sudah selesai' });

    const { due_date } = req.body;
    const reason = (req.body.reason || '').trim();

    if (!validDate(due_date)) return res.status(400).json({ message: 'Tanggal tidak valid' });
    if (!reason) return res.status(400).json({ message: 'Alasan wajib diisi' });
    if (due_date === kasus.due_date) return res.status(400).json({ message: 'Tanggal sama dengan sebelumnya' });

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        'INSERT INTO damage_extensions (damage_case_id, old_due_date, new_due_date, reason) VALUES ($1, $2, $3, $4)',
        [kasus.id, kasus.due_date, due_date, reason]
      );
      await client.query('UPDATE damage_cases SET due_date = $1 WHERE id = $2', [due_date, kasus.id]);
      await client.query('COMMIT');
      res.json({ message: 'Batas waktu diperbarui' });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } catch (err) {
    console.error('damage extend:', err.message);
    res.status(500).json({ message: 'Kesalahan server' });
  }
};