const db = require('../config/db');

const CONDITIONS = ['Baik', 'Rusak Ringan', 'Rusak Berat'];

function parseBookQr(payload) {
  const m = /^PERPUS-BOOK:(\d+)$/.exec(payload || '');
  return m ? Number(m[1]) : null;
}

exports.borrow = (req, res) => {
  const bookId = parseBookQr(req.body.book_qr);
  const borrower = (req.body.borrower_name || '').trim();

  if (!bookId) {
    return res.status(400).json({ message: 'QR buku tidak valid' });
  }

  if (borrower.length < 2) {
    return res.status(400).json({ message: 'Nama peminjam wajib diisi' });
  }

  const run = db.transaction(() => {
    const book = db.prepare(
      'SELECT * FROM books WHERE id = ?'
    ).get(bookId);

    if (!book) {
      throw { status: 404, message: 'Buku tidak ditemukan' };
    }

    if (book.available_stock < 1) {
      throw { status: 409, message: 'Stok buku habis' };
    }

    const dup = db.prepare(
      `SELECT 1 FROM transactions
       WHERE book_id = ? AND LOWER(borrower_name) = LOWER(?)
       AND status = 'Dipinjam'`
    ).get(bookId, borrower);

    if (dup) {
      throw {
        status: 409,
        message: 'Peminjam ini masih meminjam buku yang sama'
      };
    }

    const days = parseInt(process.env.LOAN_DAYS, 10) || 7;
    const now = new Date();
    const due = new Date(now.getTime() + days * 86400000);

    db.prepare(
      'UPDATE books SET available_stock = available_stock - 1 WHERE id = ?'
    ).run(bookId);

    const info = db.prepare(
      `INSERT INTO transactions
       (book_id, borrower_name, borrow_date, due_date, status)
       VALUES (?, ?, ?, ?, 'Dipinjam')`
    ).run(bookId, borrower, now.toISOString(), due.toISOString());

    return {
      id: info.lastInsertRowid,
      book_title: book.title,
      borrower_name: borrower,
      due_date: due.toISOString(),
      available_stock: book.available_stock - 1
    };
  });

  try {
    res.status(201).json(run());
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ message: err.message });
    }
    console.error(err);
    res.status(500).json({ message: 'Kesalahan server' });
  }
};

exports.returnBook = (req, res) => {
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

  const run = db.transaction(() => {
    const book = db.prepare(
      'SELECT * FROM books WHERE id = ?'
    ).get(bookId);

    if (!book) {
      throw { status: 404, message: 'Buku tidak ditemukan' };
    }

    const active = db.prepare(
      `SELECT * FROM transactions
       WHERE book_id = ? AND status = 'Dipinjam'
       ${trxId ? 'AND id = ?' : ''}`
    ).all(...(trxId ? [bookId, trxId] : [bookId]));

    if (active.length === 0) {
      throw {
        status: 404,
        message: 'Tidak ada peminjaman aktif untuk buku ini'
      };
    }

    if (active.length > 1) {
      throw {
        status: 409,
        message: 'Buku ini dipinjam beberapa orang, pilih peminjamnya'
      };
    }

    const trx = active[0];
    const now = new Date().toISOString();

    db.prepare(
      `UPDATE transactions SET
       status='Dikembalikan',
       return_date=?,
       condition_on_return=?,
       damage_notes=?
       WHERE id=?`
    ).run(now, condition, notes, trx.id);

    if (condition === 'Rusak Berat') {
      db.prepare(
        'UPDATE books SET damaged_stock = damaged_stock + 1 WHERE id = ?'
      ).run(bookId);
    } else {
      db.prepare(
        'UPDATE books SET available_stock = available_stock + 1 WHERE id = ?'
      ).run(bookId);
    }

    return {
      id: trx.id,
      book_title: book.title,
      borrower_name: trx.borrower_name,
      condition_on_return: condition,
      terlambat: new Date(now) > new Date(trx.due_date)
    };
  });

  try {
    res.json(run());
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ message: err.message });
    }
    console.error(err);
    res.status(500).json({ message: 'Kesalahan server' });
  }
};

exports.listAll = (req, res) => {
  const { status } = req.query;

  const rows = db.prepare(
    `SELECT t.*, b.title
     FROM transactions t
     JOIN books b ON b.id = t.book_id
     ${status ? 'WHERE t.status = ?' : ''}
     ORDER BY t.borrow_date DESC`
  ).all(...(status ? [status] : []));

  res.json(rows);
};

exports.damageLog = (req, res) => {
  const rows = db.prepare(
    `SELECT t.id, t.return_date,
            t.condition_on_return, t.damage_notes,
            b.title, t.borrower_name
     FROM transactions t
     JOIN books b ON b.id = t.book_id
     WHERE t.condition_on_return IN ('Rusak Ringan','Rusak Berat')
     ORDER BY t.return_date DESC`
  ).all();

  res.json(rows);
};

exports.stats = (req, res) => {
  const books = db.prepare(
    `SELECT COUNT(*) AS judul,
            COALESCE(SUM(total_stock),0) AS total,
            COALESCE(SUM(available_stock),0) AS tersedia,
            COALESCE(SUM(damaged_stock),0) AS rusak
     FROM books`
  ).get();

  const dipinjam = db.prepare(
    "SELECT COUNT(*) AS n FROM transactions WHERE status='Dipinjam'"
  ).get().n;

  const terlambat = db.prepare(
    "SELECT COUNT(*) AS n FROM transactions WHERE status='Dipinjam' AND due_date < ?"
  ).get(new Date().toISOString()).n;

  res.json({ ...books, dipinjam, terlambat });
};