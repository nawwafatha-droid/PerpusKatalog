const pool = require('../config/db');

const CONDITIONS = ['Baik', 'Rusak Ringan', 'Rusak Berat'];

function parseBookQr(payload) {
  const m = /^PERPUS-BOOK:(\d+)$/.exec(payload || '');
  return m ? Number(m[1]) : null;
}

exports.borrow = async (req, res) => {
  const bookId = parseBookQr(req.body.book_qr);
  const borrower = (req.body.borrower_name || '').trim();

  if (!bookId) {
    return res.status(400).json({ message: 'QR buku tidak valid' });
  }

  if (borrower.length < 2) {
    return res.status(400).json({ message: 'Nama peminjam wajib diisi' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const bookRes = await client.query(
      'SELECT * FROM books WHERE id = $1 FOR UPDATE',
      [bookId]
    );

    if (bookRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'Buku tidak ditemukan' });
    }

    const book = bookRes.rows[0];

    if (book.available_stock < 1) {
      await client.query('ROLLBACK');
      return res.status(409).json({ message: 'Stok buku habis' });
    }

    const dupRes = await client.query(
      `SELECT 1 FROM transactions
       WHERE book_id = $1 AND LOWER(borrower_name) = LOWER($2)
       AND status = 'Dipinjam'`,
      [bookId, borrower]
    );

    if (dupRes.rows.length > 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        message: 'Peminjam ini masih meminjam buku yang sama'
      });
    }

    const days = parseInt(process.env.LOAN_DAYS, 10) || 7;
    const now = new Date();
    const due = new Date(now.getTime() + days * 86400000);

    await client.query(
      'UPDATE books SET available_stock = available_stock - 1 WHERE id = $1',
      [bookId]
    );

    const insertRes = await client.query(
      `INSERT INTO transactions
       (book_id, borrower_name, borrow_date, due_date, status)
       VALUES ($1, $2, $3, $4, 'Dipinjam')
       RETURNING id`,
      [bookId, borrower, now.toISOString(), due.toISOString()]
    );

    await client.query('COMMIT');

    res.status(201).json({
      id: insertRes.rows[0].id,
      book_title: book.title,
      borrower_name: borrower,
      due_date: due.toISOString(),
      available_stock: book.available_stock - 1
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('borrow:', err.message);
    res.status(500).json({ message: 'Kesalahan server' });
  } finally {
    client.release();
  }
};

exports.returnBook = async (req, res) => {
  const bookId = parseBookQr(req.body.book_qr);
  const condition = req.body.condition_on_return || 'Baik';
  const notes = (req.body.damage_notes || '').trim() || null;
  const trxId = req.body.transaction_id
    ? Number(req.body.transaction_id)
    : null;

  if (!bookId) {
    return res.status(400).json({ message: 'QR buku tidak valid' });
  }

  if (!CONDITIONS.includes(condition)) {
    return res.status(400).json({ message: 'Kondisi tidak valid' });
  }

  if (condition !== 'Baik' && !notes) {
    return res.status(400).json({
      message: 'Catatan kerusakan wajib diisi'
    });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const bookRes = await client.query(
      'SELECT * FROM books WHERE id = $1 FOR UPDATE',
      [bookId]
    );

    if (bookRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'Buku tidak ditemukan' });
    }

    const book = bookRes.rows[0];

    let activeRes;
    if (trxId) {
      activeRes = await client.query(
        `SELECT * FROM transactions
         WHERE book_id = $1 AND status = 'Dipinjam' AND id = $2`,
        [bookId, trxId]
      );
    } else {
      activeRes = await client.query(
        `SELECT * FROM transactions
         WHERE book_id = $1 AND status = 'Dipinjam'`,
        [bookId]
      );
    }

    const active = activeRes.rows;

    if (active.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({
        message: 'Tidak ada peminjaman aktif untuk buku ini'
      });
    }

    if (active.length > 1) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        message: 'Buku ini dipinjam beberapa orang, pilih peminjamnya'
      });
    }

    const trx = active[0];
    const now = new Date().toISOString();

    await client.query(
      `UPDATE transactions SET
       status = 'Dikembalikan',
       return_date = $1,
       condition_on_return = $2,
       damage_notes = $3
       WHERE id = $4`,
      [now, condition, notes, trx.id]
    );

    if (condition === 'Rusak Berat') {
      await client.query(
        'UPDATE books SET damaged_stock = damaged_stock + 1 WHERE id = $1',
        [bookId]
      );
    } else {
      await client.query(
        'UPDATE books SET available_stock = available_stock + 1 WHERE id = $1',
        [bookId]
      );
    }

    await client.query('COMMIT');

    res.json({
      id: trx.id,
      book_title: book.title,
      borrower_name: trx.borrower_name,
      condition_on_return: condition,
      terlambat: new Date(now) > new Date(trx.due_date)
    });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('returnBook:', err.message);
    res.status(500).json({ message: 'Kesalahan server' });
  } finally {
    client.release();
  }
};

exports.listAll = async (req, res) => {
  try {
    const { status } = req.query;
    let query = `
      SELECT t.*, b.title
      FROM transactions t
      JOIN books b ON b.id = t.book_id
    `;
    const params = [];

    if (status) {
      query += ' WHERE t.status = $1 ';
      params.push(status);
    }

    query += ' ORDER BY t.borrow_date DESC';

    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (err) {
    console.error('listAll:', err.message);
    res.status(500).json({ message: 'Gagal mengambil data transaksi' });
  }
};

exports.damageLog = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT t.id, t.return_date,
              t.condition_on_return, t.damage_notes,
              b.title, t.borrower_name
       FROM transactions t
       JOIN books b ON b.id = t.book_id
       WHERE t.condition_on_return IN ('Rusak Ringan','Rusak Berat')
       ORDER BY t.return_date DESC`
    );
    res.json(result.rows);
  } catch (err) {
    console.error('damageLog:', err.message);
    res.status(500).json({ message: 'Gagal mengambil log kerusakan' });
  }
};

exports.stats = async (req, res) => {
  try {
    const booksRes = await pool.query(
      `SELECT COUNT(*) AS judul,
              COALESCE(SUM(total_stock),0) AS total,
              COALESCE(SUM(available_stock),0) AS tersedia,
              COALESCE(SUM(damaged_stock),0) AS rusak
       FROM books`
    );

    const dipinjamRes = await pool.query(
      "SELECT COUNT(*) AS n FROM transactions WHERE status = 'Dipinjam'"
    );

    const terlambatRes = await pool.query(
      "SELECT COUNT(*) AS n FROM transactions WHERE status = 'Dipinjam' AND due_date < $1",
      [new Date().toISOString()]
    );

    const books = booksRes.rows[0];
    const dipinjam = Number(dipinjamRes.rows[0].n);
    const terlambat = Number(terlambatRes.rows[0].n);

    res.json({
      judul: Number(books.judul),
      total: Number(books.total),
      tersedia: Number(books.tersedia),
      rusak: Number(books.rusak),
      dipinjam,
      terlambat
    });
  } catch (err) {
    console.error('stats:', err.message);
    res.status(500).json({ message: 'Gagal mengambil statistik' });
  }
};