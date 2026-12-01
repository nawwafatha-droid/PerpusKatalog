const path = require('path');
const fs = require('fs');
const QRCode = require('qrcode');
const db = require('../config/db');

const CATEGORIES = [
  'Islam', 'Novel', 'Komik',
  'Sains/Pendidikan', 'Umum'
];

const QR_DIR = path.join(__dirname, '..', 'uploads', 'qrcodes');

// Angka opsional: kosong -> null, tidak valid -> NaN
function optInt(value, min, max) {
  if (value === undefined || value === null || String(value).trim() === '') return null;
  const n = Number(value);
  return Number.isInteger(n) && n >= min && n <= max ? n : NaN;
}

exports.listCategories = (req, res) => res.json(CATEGORIES);

exports.listBooks = (req, res) => {
  const { q, category } = req.query;
  const where = [];
  const params = [];

  if (q) {
    where.push('(title LIKE ? OR author LIKE ?)');
    params.push(`%${q}%`, `%${q}%`);
  }

  if (category && category !== 'Semua') {
    where.push('category = ?');
    params.push(category);
  }

  const sql = `SELECT * FROM books ${
    where.length ? 'WHERE ' + where.join(' AND ') : ''
  } ORDER BY id DESC`;

  res.json(db.prepare(sql).all(...params));
};

exports.getBook = (req, res) => {
  const book = db.prepare(
    'SELECT * FROM books WHERE id = ?'
  ).get(req.params.id);

  if (!book) {
    return res.status(404).json({
      message: 'Buku tidak ditemukan'
    });
  }

  res.json(book);
};

exports.getBookByQr = (req, res) => {
  const match = /^PERPUS-BOOK:(\d+)$/.exec(req.params.payload || '');

  if (!match) {
    return res.status(400).json({
      message: 'QR buku tidak valid'
    });
  }

  const book = db.prepare(
    'SELECT * FROM books WHERE id = ?'
  ).get(Number(match[1]));

  if (!book) {
    return res.status(404).json({
      message: 'Buku tidak ditemukan'
    });
  }

  res.json(book);
};

// Status ketersediaan (dipakai jendela detail di katalog)
exports.bookStatus = (req, res) => {
  const bookId = Number(req.params.id);
  const book = db.prepare('SELECT * FROM books WHERE id = ?').get(bookId);

  if (!book) {
    return res.status(404).json({ message: 'Buku tidak ditemukan' });
  }

  const borrowed = book.total_stock - book.available_stock - book.damaged_stock;

  const expected = db.prepare(
    "SELECT MIN(due_date) AS d FROM transactions WHERE book_id = ? AND status = 'Dipinjam'"
  ).get(bookId).d;

  res.json({
    free_now: book.available_stock,
    borrowed,
    expected_return: expected
  });
};

exports.createBook = async (req, res) => {
  const { title, author, category } = req.body;
  const total = Number(req.body.total_stock);
  const pages = optInt(req.body.pages, 1, 10000);
  const year = optInt(req.body.published_year, 1000, new Date().getFullYear() + 1);
  const publisher = (req.body.publisher || '').trim() || null;

  if (
    !title || !author ||
    !CATEGORIES.includes(category) ||
    !Number.isInteger(total) || total < 0 ||
    req.body.total_stock === undefined ||
    req.body.total_stock === '' ||
    Number.isNaN(pages) || Number.isNaN(year)
  ) {
    if (req.file) fs.unlink(req.file.path, () => {});
    return res.status(400).json({
      message: 'Data buku tidak valid'
    });
  }

  const cover = req.file
    ? `/uploads/covers/${req.file.filename}`
    : null;

  const info = db.prepare(
    `INSERT INTO books
     (title, author, category, cover_image,
      total_stock, available_stock, damaged_stock,
      pages, publisher, published_year)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`
  ).run(title, author, category, cover, total, total, pages, publisher, year);

  const id = info.lastInsertRowid;
  const fileName = `book-${id}.png`;

  try {
    await QRCode.toFile(
      path.join(QR_DIR, fileName),
      `PERPUS-BOOK:${id}`,
      { width: 400, margin: 2 }
    );

    db.prepare(
      'UPDATE books SET qr_code_url = ? WHERE id = ?'
    ).run(`/uploads/qrcodes/${fileName}`, id);
  } catch (err) {
    return res.status(500).json({
      message: 'Buku tersimpan, tetapi gagal membuat QR code'
    });
  }

  res.status(201).json(
    db.prepare('SELECT * FROM books WHERE id = ?').get(id)
  );
};

exports.updateBook = (req, res) => {
  const book = db.prepare(
    'SELECT * FROM books WHERE id = ?'
  ).get(req.params.id);

  if (!book) {
    if (req.file) fs.unlink(req.file.path, () => {});
    return res.status(404).json({
      message: 'Buku tidak ditemukan'
    });
  }

  const title = req.body.title || book.title;
  const author = req.body.author || book.author;
  const category = req.body.category || book.category;

  const total = req.body.total_stock !== undefined
    ? Number(req.body.total_stock)
    : book.total_stock;

  if (
    !CATEGORIES.includes(category) ||
    !Number.isInteger(total) || total < 0
  ) {
    if (req.file) fs.unlink(req.file.path, () => {});
    return res.status(400).json({
      message: 'Data buku tidak valid'
    });
  }

  const borrowed = book.total_stock -
    book.available_stock - book.damaged_stock;

  const newAvailable = total - borrowed - book.damaged_stock;

  if (newAvailable < 0) {
    if (req.file) fs.unlink(req.file.path, () => {});
    return res.status(400).json({
      message: 'Total stok terlalu kecil'
    });
  }

  let cover = book.cover_image;

  if (req.file) {
    cover = `/uploads/covers/${req.file.filename}`;
  }

  db.prepare(
    `UPDATE books SET
     title=?, author=?, category=?, cover_image=?,
     total_stock=?, available_stock=?
     WHERE id=?`
  ).run(title, author, category, cover, total, newAvailable, book.id);

  if (req.file && book.cover_image) {
    fs.unlink(
      path.join(__dirname, '..', book.cover_image),
      () => {}
    );
  }

  res.json(
    db.prepare('SELECT * FROM books WHERE id = ?').get(book.id)
  );
};

exports.deleteBook = (req, res) => {
  const book = db.prepare(
    'SELECT * FROM books WHERE id = ?'
  ).get(req.params.id);

  if (!book) {
    return res.status(404).json({
      message: 'Buku tidak ditemukan'
    });
  }

  const used = db.prepare(
    'SELECT 1 FROM transactions WHERE book_id = ? LIMIT 1'
  ).get(book.id);

  if (used) {
    return res.status(409).json({
      message: 'Buku memiliki riwayat transaksi'
    });
  }

  db.prepare('DELETE FROM books WHERE id = ?').run(book.id);

  for (const url of [book.cover_image, book.qr_code_url]) {
    if (url) {
      fs.unlink(path.join(__dirname, '..', url), () => {});
    }
  }

  res.json({ message: 'Buku dihapus' });
};