require('dotenv').config();

const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

fs.mkdirSync(path.join(__dirname, 'uploads', 'covers'), { recursive: true });
fs.mkdirSync(path.join(__dirname, 'uploads', 'qrcodes'), { recursive: true });
fs.mkdirSync(path.join(__dirname, 'uploads', 'damages'), { recursive: true });

require('./config/db');
require('./config/damageSchema');

const app = express();

app.use(cors({
  origin: process.env.CLIENT_URL || 'http://localhost:5173'
}));

app.use(express.json());

app.use('/uploads', express.static(
  path.join(__dirname, 'uploads')
));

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

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`PerpusKatalog API jalan di http://localhost:${PORT}`);
});