const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(
  path.join(__dirname, '..', 'database.sqlite')
);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    username TEXT NOT NULL UNIQUE,
    password TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role = 'admin') DEFAULT 'admin'
  );

  CREATE TABLE IF NOT EXISTS books (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    author TEXT NOT NULL,
    category TEXT NOT NULL CHECK (
      category IN ('Islam','Novel','Komik','Sains/Pendidikan','Umum')
    ),
    cover_image TEXT,
    qr_code_url TEXT,
    total_stock INTEGER NOT NULL DEFAULT 0,
    available_stock INTEGER NOT NULL DEFAULT 0,
    damaged_stock INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    book_id INTEGER NOT NULL REFERENCES books(id),
    borrower_name TEXT NOT NULL,
    borrow_date TEXT NOT NULL,
    due_date TEXT NOT NULL,
    return_date TEXT,
    status TEXT NOT NULL CHECK (
      status IN ('Dipinjam','Dikembalikan')
    ) DEFAULT 'Dipinjam',
    condition_on_return TEXT CHECK (
      condition_on_return IN ('Baik','Rusak Ringan','Rusak Berat')
    ),
    damage_notes TEXT
  );
`);

const cols = (table) =>
  db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name);

// Kolom info tambahan buku (ditambahkan jika belum ada)
for (const [name, type] of [
  ['pages', 'INTEGER'],
  ['publisher', 'TEXT'],
  ['published_year', 'INTEGER'],
]) {
  if (!cols('books').includes(name)) {
    db.exec(`ALTER TABLE books ADD COLUMN ${name} ${type}`);
  }
}

// Migrasi database lama: buang sisa fitur anggota dan booking
db.exec('DROP TABLE IF EXISTS reservations');

const oldTransactions = cols('transactions').includes('member_id');
const oldUsers =
  cols('users').includes('qr_code') || cols('users').includes('damage_count');

if (oldTransactions || oldUsers) {
  db.pragma('foreign_keys = OFF');

  db.transaction(() => {
    if (oldTransactions) {
      // peminjam dicatat sebagai nama (diambil dari data anggota lama)
      db.exec(`
        CREATE TABLE transactions_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          book_id INTEGER NOT NULL REFERENCES books(id),
          borrower_name TEXT NOT NULL,
          borrow_date TEXT NOT NULL,
          due_date TEXT NOT NULL,
          return_date TEXT,
          status TEXT NOT NULL CHECK (
            status IN ('Dipinjam','Dikembalikan')
          ) DEFAULT 'Dipinjam',
          condition_on_return TEXT CHECK (
            condition_on_return IN ('Baik','Rusak Ringan','Rusak Berat')
          ),
          damage_notes TEXT
        )
      `);

      db.exec(`
        INSERT INTO transactions_new
          (id, book_id, borrower_name, borrow_date, due_date,
           return_date, status, condition_on_return, damage_notes)
        SELECT t.id, t.book_id, COALESCE(u.name, 'Peminjam'), t.borrow_date,
               t.due_date, t.return_date, t.status, t.condition_on_return, t.damage_notes
        FROM transactions t
        LEFT JOIN users u ON u.id = t.member_id
      `);

      db.exec('DROP TABLE transactions');
      db.exec('ALTER TABLE transactions_new RENAME TO transactions');
    }

    if (oldUsers) {
      // users: hanya petugas
      db.exec(`
        CREATE TABLE users_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          username TEXT NOT NULL UNIQUE,
          password TEXT NOT NULL,
          role TEXT NOT NULL CHECK (role = 'admin') DEFAULT 'admin'
        )
      `);

      db.exec(`
        INSERT INTO users_new (id, name, username, password, role)
        SELECT id, name, username, password, 'admin'
        FROM users WHERE role = 'admin'
      `);

      db.exec('DROP TABLE users');
      db.exec('ALTER TABLE users_new RENAME TO users');
    }
  })();

  db.pragma('foreign_keys = ON');
}

module.exports = db;