require('dotenv').config();

const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

// Di Vercel filesystem read-only, jadi folder upload hanya dibuat saat jalan lokal
if (!process.env.VERCEL) {
  fs.mkdirSync(path.join(__dirname, 'uploads', 'covers'), { recursive: true });
  fs.mkdirSync(path.join(__dirname, 'uploads', 'qrcodes'), { recursive: true });
  fs.mkdirSync(path.join(__dirname, 'uploads', 'damages'), { recursive: true });
}

require('./config/db');

const app = express();

app.use(cors({
  origin: process.env.CLIENT_URL || 'http://localhost:5173'
}));

app.use(express.json());

// CLIENT_URL boleh berisi beberapa alamat, dipisah koma
const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((s) => s.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use(cors({
  origin: (origin, cb) => {
    if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
    cb(null, false);
  }
}));

app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/books', require('./routes/bookRoutes'));
app.use('/api/transactions', require('./routes/transactionRoutes'));
app.use('/api/damages', require('./routes/damageRoutes'));

app.get('/api/health', (req, res) => {
  res.json({ ok: true });
});

app.use((err, req, res, next) => {
  console.error(err.message);
  res.status(400).json({
    message: err.message || 'Terjadi kesalahan'
  });
});

// Lokal: jalankan server biasa. Di Vercel: app diekspor, tidak perlu listen
if (!process.env.VERCEL) {
  const PORT = process.env.PORT || 5000;

  app.listen(PORT, () => {
    console.log(`PerpusKatalog API jalan di http://localhost:${PORT}`);
  });
}

module.exports = app;