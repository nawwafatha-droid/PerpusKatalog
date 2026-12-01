
const path = require('path');
const fs = require('fs');
const QRCode = require('qrcode');
const pool = require('../config/postgres');

const CATEGORIES = [
  'Islam',
  'Novel',
  'Komik',
  'Sains/Pendidikan',
  'Umum'
];

const QR_DIR = path.join(__dirname, '..', 'uploads', 'qrcodes');

function optInt(value, min, max) {
  if (
    value === undefined ||
    value === null ||
    String(value).trim() === ''
  ) return null;

  const n = Number(value);

  return Number.isInteger(n) && n >= min && n <= max
    ? n
    : NaN;
}

function removeUploadedFile(file) {
  if (file) fs.unlink(file.path, () => {});
}

exports.listCategories = (req, res) => {
  res.json(CATEGORIES);
};

exports.listBooks = async (req, res) => {
  try {
    const { q, category } = req.query;
    const conditions = [];
    const params = [];

    if (q) {
      params.push(`%${q}%`);
      conditions.push(
        `(title ILIKE $${params.length} OR author ILIKE $${params.length})`
      );
    }

    if (category && category !== 'Semua') {
      params.push(category);
      conditions.push(`category = $${params.length}`);
    }

    const sql = `
      SELECT * FROM books
      ${conditions.length ? 'WHERE ' + conditions.join(' AND ') : ''}
      ORDER BY id DESC
    `;

    const result = await pool.query(sql, params);
    res.json(result.rows);
  } catch (err) {
    console.error('listBooks:', err.message);
    res.status(500).json({ message: 'Gagal mengambil data buku' });
  }
};

exports.getBook = async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM books WHERE id = $1',
      [req.params.id]
    );

    if (!result.rows.length) {
      return res.status(404).json({
        message: 'Buku tidak ditemukan'
      });
    }

    res.json(result.rows[0]);
  } catch (err) {
    console.error('getBook:', err.message);
    res.status(500).json({ message: 'Gagal mengambil data buku' });
  }
};

exports.getBookByQr = async (req, res) => {
  const match = /^PERPUS-BOOK:(\d+)$/.exec(req.params.payload || '');

  if (!match) {
    return res.status(400).json({
      message: 'QR buku tidak valid'
    });
  }

  try {
    const result = await pool.query(
      'SELECT * FROM books WHERE id = $1',
      [Number(match[1])]
    );

    if (!result.rows.length) {
      return res.status(404).json({
        message: 'Buku tidak ditemukan'
      });
    }

    res.json(result.rows[0]);
  } catch (err) {
    console.error('getBookByQr:', err.message);
    res.status(500).json({ message: 'Gagal mencari buku' });
  }
};

exports.bookStatus = async (req, res) => {
  try {
    const bookId = Number(req.params.id);

    const result = await pool.query(
      'SELECT * FROM books WHERE id = $1',
      [bookId]
    );

    if (!result.rows.length) {
      return res.status(404).json({
        message: 'Buku tidak ditemukan'
      });
    }

    const book = result.rows[0];

    const borrowed =
      Number(book.total_stock) -
      Number(book.available_stock) -
      Number(book.damaged_stock);

    const expectedResult = await pool.query(
      `SELECT MIN(due_date) AS d
       FROM transactions
       WHERE book_id = $1 AND status = 'Dipinjam'`,
      [bookId]
    );

    res.json({
      free_now: book.available_stock,
      borrowed,
      expected_return: expectedResult.rows[0].d
    });
  } catch (err) {
    console.error('bookStatus:', err.message);
    res.status(500).json({ message: 'Gagal mengambil status buku' });
  }
};

exports.createBook = async (req, res) => {
  const { title, author, category } = req.body;

  const total = Number(req.body.total_stock);
  const pages = optInt(req.body.pages, 1, 10000);
  const year = optInt(
    req.body.published_year,
    1000,
    new Date().getFullYear() + 1
  );

  const publisher = (req.body.publisher || '').trim() || null;

  if (
    !title ||
    !author ||
    !CATEGORIES.includes(category) ||
    !Number.isInteger(total) ||
    total < 0 ||
    req.body.total_stock === undefined ||
    req.body.total_stock === '' ||
    Number.isNaN(pages) ||
    Number.isNaN(year)
  ) {
    removeUploadedFile(req.file);

    return res.status(400).json({
      message: 'Data buku tidak valid'
    });
  }

  const cover = req.file
    ? `/uploads/covers/${req.file.filename}`
    : null;

  let id;

  try {
    const result = await pool.query(
      `INSERT INTO books
       (title, author, category, cover_image,
        total_stock, available_stock, damaged_stock,
        pages, publisher, published_year)
       VALUES ($1, $2, $3, $4, $5, $5, 0, $6, $7, $8)
       RETURNING id`,
      [title, author, category, cover, total, pages, publisher, year]
    );

    id = result.rows[0].id;

    if (!fs.existsSync(QR_DIR)) {
      fs.mkdirSync(QR_DIR, { recursive: true });
    }

    const fileName = `book-${id}.png`;

    await QRCode.toFile(
      path.join(QR_DIR, fileName),
      `PERPUS-BOOK:${id}`,
      { width: 400, margin: 2 }
    );

    await pool.query(
      'UPDATE books SET qr_code_url = $1 WHERE id = $2',
      [`/uploads/qrcodes/${fileName}`, id]
    );

    const book = await pool.query(
      'SELECT * FROM books WHERE id = $1',
      [id]
    );

    res.status(201).json(book.rows[0]);
  } catch (err) {
    console.error('createBook:', err.message);

    if (id) {
      await pool.query('DELETE FROM books WHERE id = $1', [id])
        .catch(() => {});
    }

    removeUploadedFile(req.file);

    res.status(500).json({
      message: 'Gagal menyimpan buku atau membuat QR code'
    });
  }
};

exports.updateBook = async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM books WHERE id = $1',
      [req.params.id]
    );

    if (!result.rows.length) {
      removeUploadedFile(req.file);

      return res.status(404).json({
        message: 'Buku tidak ditemukan'
      });
    }

    const book = result.rows[0];

    const title = req.body.title || book.title;
    const author = req.body.author || book.author;
    const category = req.body.category || book.category;

    const total = req.body.total_stock !== undefined
      ? Number(req.body.total_stock)
      : Number(book.total_stock);

    if (
      !CATEGORIES.includes(category) ||
      !Number.isInteger(total) ||
      total < 0
    ) {
      removeUploadedFile(req.file);

      return res.status(400).json({
        message: 'Data buku tidak valid'
      });
    }

    const borrowed =
      Number(book.total_stock) -
      Number(book.available_stock) -
      Number(book.damaged_stock);

    const newAvailable =
      total - borrowed - Number(book.damaged_stock);

    if (newAvailable < 0) {
      removeUploadedFile(req.file);

      return res.status(400).json({
        message: 'Total stok terlalu kecil'
      });
    }

    const cover = req.file
      ? `/uploads/covers/${req.file.filename}`
      : book.cover_image;

    await pool.query(
      `UPDATE books SET
       title = $1,
       author = $2,
       category = $3,
       cover_image = $4,
       total_stock = $5,
       available_stock = $6
       WHERE id = $7`,
      [title, author, category, cover, total, newAvailable, book.id]
    );

    if (req.file && book.cover_image) {
      const oldPath = path.join(__dirname, '..', book.cover_image);
      fs.unlink(oldPath, () => {});
    }

    const updated = await pool.query(
      'SELECT * FROM books WHERE id = $1',
      [book.id]
    );

    res.json(updated.rows[0]);
  } catch (err) {
    console.error('updateBook:', err.message);
    removeUploadedFile(req.file);

    res.status(500).json({ message: 'Gagal memperbarui buku' });
  }
};

exports.deleteBook = async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM books WHERE id = $1',
      [req.params.id]
    );

    if (!result.rows.length) {
      return res.status(404).json({
        message: 'Buku tidak ditemukan'
      });
    }

    const book = result.rows[0];

    const used = await pool.query(
      'SELECT 1 FROM transactions WHERE book_id = $1 LIMIT 1',
      [book.id]
    );

    if (used.rows.length) {
      return res.status(409).json({
        message: 'Buku memiliki riwayat transaksi'
      });
    }

    await pool.query(
      'DELETE FROM books WHERE id = $1',
      [book.id]
    );

    for (const url of [book.cover_image, book.qr_code_url]) {
      if (url) {
        const filePath = path.join(__dirname, '..', url);
        fs.unlink(filePath, () => {});
      }
    }

    res.json({ message: 'Buku dihapus' });
  } catch (err) {
    console.error('deleteBook:', err.message);
    res.status(500).json({ message: 'Gagal menghapus buku' });
  }
};
