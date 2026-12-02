const multer = require('multer');

// Gambar ditahan di memori lalu diteruskan ke Supabase Storage
const storage = multer.memoryStorage();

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
    fileSize: 4 * 1024 * 1024
  }
});