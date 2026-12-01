CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE,
  password TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'petugas'
);

CREATE TABLE IF NOT EXISTS books (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  author TEXT NOT NULL,
  category TEXT NOT NULL,
  cover_image TEXT,
  qr_code_url TEXT,
  total_stock INTEGER NOT NULL DEFAULT 0,
  available_stock INTEGER NOT NULL DEFAULT 0,
  damaged_stock INTEGER NOT NULL DEFAULT 0,
  pages INTEGER,
  publisher TEXT,
  published_year INTEGER
);

CREATE TABLE IF NOT EXISTS transactions (
  id SERIAL PRIMARY KEY,
  book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  borrower_name TEXT NOT NULL,
  borrow_date TEXT NOT NULL,
  due_date TEXT NOT NULL,
  return_date TEXT,
  status TEXT NOT NULL DEFAULT 'Dipinjam',
  condition_on_return TEXT,
  damage_notes TEXT
);

CREATE TABLE IF NOT EXISTS damage_cases (
  id SERIAL PRIMARY KEY,
  book_id INTEGER NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  transaction_id INTEGER REFERENCES transactions(id) ON DELETE SET NULL,
  borrower_name TEXT NOT NULL,
  borrower_contact TEXT,
  damage_level TEXT NOT NULL,
  damage_notes TEXT NOT NULL,
  photo TEXT,
  scheme TEXT NOT NULL,
  fine_amount INTEGER NOT NULL DEFAULT 0,
  book_value INTEGER NOT NULL DEFAULT 0,
  due_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Sedang Proses',
  resolved_date TEXT,
  resolution_notes TEXT,
  kept_in_stock INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS damage_extensions (
  id SERIAL PRIMARY KEY,
  damage_case_id INTEGER NOT NULL REFERENCES damage_cases(id) ON DELETE CASCADE,
  old_due_date TEXT NOT NULL,
  new_due_date TEXT NOT NULL,
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);