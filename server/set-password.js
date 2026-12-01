require('dotenv').config();
const bcrypt = require('bcryptjs');
const db = require('./config/db');

const [, , username, newPassword] = process.argv;

if (!username || !newPassword) {
  console.log('Cara pakai: node set-password.js <username> <passwordBaru>');
  process.exit(1);
}

if (newPassword.length < 6) {
  console.log('Password minimal 6 karakter');
  process.exit(1);
}

const info = db
  .prepare('UPDATE users SET password = ? WHERE username = ?')
  .run(bcrypt.hashSync(newPassword, 10), username);

console.log(info.changes ? `Password "${username}" berhasil diubah` : 'Username tidak ditemukan');