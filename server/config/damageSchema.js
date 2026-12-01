// Membuat tabel kasus buku rusak (otomatis saat server jalan)
const db = require('./db');

// Sisa versi lama fitur ini punya struktur berbeda, buang agar diganti yang baru
const caseCols = db.prepare('PRAGMA table_info(damage_cases)').all().map((c) => c.name);
if (caseCols.length && !caseCols.includes('scheme')) {
  db.exec('DROP TABLE IF EXISTS damage_extensions; DROP TABLE IF EXISTS damage_cases;');
}

db.exec(`
  CREATE TABLE IF NOT EXISTS damage_cases (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    book_id INTEGER NOT NULL REFERENCES books(id),
    transaction_id INTEGER REFERENCES transactions(id),
    borrower_name TEXT NOT NULL,
    borrower_contact TEXT,
    damage_level TEXT NOT NULL CHECK (
      damage_level IN ('Rusak Ringan','Rusak Sedang','Rusak Berat','Hilang Total')
    ),
    damage_notes TEXT,
    photo TEXT,
    scheme TEXT NOT NULL CHECK (
      scheme IN ('Bayar Denda','Ganti Buku','Perbaikan Mandiri')
    ),
    fine_amount INTEGER NOT NULL DEFAULT 0,
    book_value INTEGER NOT NULL DEFAULT 0,
    due_date TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Sedang Proses' CHECK (
      status IN ('Sedang Proses','Selesai')
    ),
    resolved_date TEXT,
    resolution_notes TEXT,
    kept_in_stock INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  );

  CREATE TABLE IF NOT EXISTS damage_extensions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    damage_case_id INTEGER NOT NULL REFERENCES damage_cases(id) ON DELETE CASCADE,
    old_due_date TEXT NOT NULL,
    new_due_date TEXT NOT NULL,
    reason TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  );
`);