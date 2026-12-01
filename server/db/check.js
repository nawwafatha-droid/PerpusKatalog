require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const pool = require('../config/postgres');

async function main() {
  const u = new URL(process.env.DATABASE_URL);
  console.log('Host database:', u.host);
  console.log('Nama database:', u.pathname.slice(1));
  console.log('');

  const result = await pool.query(
    `SELECT table_name, column_name
     FROM information_schema.columns
     WHERE table_schema = 'public'
     ORDER BY table_name, ordinal_position`
  );

  const tables = {};
  for (const r of result.rows) {
    (tables[r.table_name] ||= []).push(r.column_name);
  }

  for (const [t, cols] of Object.entries(tables)) {
    console.log(`${t}: ${cols.join(', ')}`);
  }

  if (!result.rows.length) console.log('(tidak ada tabel)');
}

main()
  .catch((err) => console.error('Gagal:', err.message))
  .finally(() => pool.end());