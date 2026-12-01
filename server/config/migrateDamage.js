// server/config/migrateDamage.js
// Jalankan sekali: node config/migrateDamage.js
const path = require('path');
const Database = require('better-sqlite3');

const dbPath = path.join(__dirname, '..', 'database.sqlite');
const db = new Database(dbPath);

db.pragma('foreign_keys = ON');

// 1) Tambah kolom price di tabel books (kalau belum ada)
const bookColumns = db.prepare("PRAGMA table_info(books)").all();
const hasPrice = bookColumns.some((c) => c.name === 'price');

if (!hasPrice) {
  db.exec("ALTER TABLE books ADD COLUMN price INTEGER DEFAULT 0");
  console.log('✔ Kolom books.price ditambahkan');
} else {
  console.log('• Kolom books.price sudah ada, dilewati');
}

// 2) Buat tabel damage_cases
db.exec(`
  CREATE TABLE IF NOT EXISTS damage_cases (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    transaction_id TEXT,
    book_id TEXT NOT NULL,
    borrower_name TEXT NOT NULL,
    borrower_contact TEXT,
    damage_level TEXT NOT NULL
      CHECK (damage_level IN ('Rusak Ringan', 'Rusak Berat', 'Hilang')),
    damage_notes TEXT,
    resolution_type TEXT
      CHECK (resolution_type IN (
        'Ganti Buku Sama',
        'Ganti Buku Lain',
        'Bayar Denda',
        'Perbaiki Sendiri',
        'Dibebaskan'
      )),
    fine_amount INTEGER DEFAULT 0,
    replacement_title TEXT,
    due_date TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Menunggu'
      CHECK (status IN ('Menunggu', 'Selesai')),
    resolved_date TEXT,
    resolution_notes TEXT,
    created_at TEXT DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (book_id) REFERENCES books(id)
  );
`);
console.log('✔ Tabel damage_cases siap');

// 3) Tabel riwayat perpanjangan tenggat
db.exec(`
  CREATE TABLE IF NOT EXISTS damage_extensions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    damage_case_id INTEGER NOT NULL,
    old_due_date TEXT NOT NULL,
    new_due_date TEXT NOT NULL,
    reason TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (damage_case_id) REFERENCES damage_cases(id) ON DELETE CASCADE
  );
`);
console.log('✔ Tabel damage_extensions siap');

db.close();
console.log('Migrasi selesai.');