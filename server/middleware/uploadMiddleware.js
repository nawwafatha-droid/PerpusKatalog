
const multer = require('multer');
const path = require('path');

// Lokasi penyimpanan gambar buku
const storage = multer.diskStorage({
  destination: path.join(
    __dirname,
    '..',
    'uploads',
    'covers'
  ),

  filename: (req, file, cb) => {
    const ext = path.extname(
      file.originalname
    ).toLowerCase();

    cb(
      null,
      `cover-${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`
    );
  }
});

// Memeriksa jenis file gambar
const fileFilter = (req, file, cb) => {
  if (/^image\/(jpeg|png|webp)$/.test(file.mimetype)) {
    return cb(null, true);
  }

  cb(new Error(
    'File harus berupa gambar JPG, PNG, atau WEBP'
  ));
};

module.exports = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024
  }
});
