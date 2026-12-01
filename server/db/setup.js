require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const pool = require('../config/postgres');

async function main() {
  const username = process.env.ADMIN_USERNAME || 'admin';
  const password = process.env.ADMIN_PASSWORD;
  const name = process.env.ADMIN_NAME || 'Petugas';

  if (!password) {
    throw new Error('Isi ADMIN_PASSWORD di server/.env dulu');
  }
    if (process.argv.includes('--reset')) {
    await pool.query(
      'DROP TABLE IF EXISTS damage_extensions, damage_cases, transactions, books, users CASCADE'
    );
    console.log('Tabel lama dihapus.');
  }
  
  const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  await pool.query(sql);
  console.log('Tabel siap.');

  const hash = bcrypt.hashSync(password, 10);
  const result = await pool.query(
    `INSERT INTO users (name, username, password, role)
     VALUES ($1, $2, $3, 'petugas')
     ON CONFLICT (username) DO NOTHING
     RETURNING id`,
    [name, username, hash]
  );

  console.log(
    result.rows.length
      ? `Akun "${username}" dibuat.`
      : `Akun "${username}" sudah ada, dilewati.`
  );
}

main()
  .catch((err) => {
    console.error('Gagal:', err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());