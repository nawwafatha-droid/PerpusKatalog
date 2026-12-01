require('dotenv').config();

const bcrypt = require('bcryptjs');
const db = require('./config/db');

db.prepare(
  `INSERT OR IGNORE INTO users (name, username, password, role)
   VALUES (?, ?, ?, 'admin')`
).run('Petugas Perpus', 'admin', bcrypt.hashSync('admin123', 10));

console.log('Seed selesai. Login petugas: admin / admin123');