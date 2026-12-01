
require('dotenv').config();

const pool = require('./config/postgres');

async function testConnection() {
  try {
    const result = await pool.query('SELECT NOW() AS waktu');

    console.log('✅ KONEKSI SUPABASE BERHASIL!');
    console.log('Waktu database:', result.rows[0].waktu);
  } catch (error) {
    console.error('❌ KONEKSI GAGAL:', error.message);
  } finally {
    await pool.end();
  }
}

testConnection();
