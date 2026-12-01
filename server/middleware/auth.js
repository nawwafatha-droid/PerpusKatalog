
const jwt = require('jsonwebtoken');

// Memeriksa token login pengguna
function verifyToken(req, res, next) {
  const header = req.headers.authorization || '';

  const token = header.startsWith('Bearer ')
    ? header.slice(7)
    : null;

  if (!token) {
    return res.status(401).json({
      message: 'Token tidak ditemukan'
    });
  }

  try {
    req.user = jwt.verify(
      token,
      process.env.JWT_SECRET
    );

    next();
  } catch {
    res.status(401).json({
      message: 'Token tidak valid atau kedaluwarsa'
    });
  }
}

// Membatasi akses berdasarkan role
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        message: 'Akses ditolak'
      });
    }

    next();
  };
}

module.exports = {
  verifyToken,
  requireRole
};
