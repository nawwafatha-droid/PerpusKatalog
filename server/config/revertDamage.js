// server/config/revertDamage.js
// Jalankan sekali: node config/revertDamage.js
const path = require('path');
const Database = require('better-sqlite3');

const db = new Database(path.join(__dirname, '..', 'database.sqlite'));

db.exec('DROP TABLE IF EXISTS damage_extensions;');
db.exec('DROP TABLE IF EXISTS damage_cases;');
console.log('✔ Tabel damage_extensions dan damage_cases dihapus');

const hasPrice = db.prepare('PRAGMA table_info(books)').all().some((c) => c.name === 'price');
if (hasPrice) {
  try {
    db.exec('ALTER TABLE books DROP COLUMN price');
    console.log('✔ Kolom books.price dihapus');
  } catch (err) {
    console.log('• Kolom books.price tidak bisa dihapus (' + err.message + '), dibiarkan saja, tidak mengganggu');
  }
}

db.close();
console.log('Selesai.');