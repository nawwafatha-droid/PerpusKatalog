const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/db');

function signToken(user) {
  return jwt.sign(
    { id: user.id, role: user.role, name: user.name },
    process.env.JWT_SECRET,
    { expiresIn: '1d' }
  );
}

exports.login = (req, res) => {
  const { username, password } = req.body;

  const user = db.prepare(
    'SELECT * FROM users WHERE username = ?'
  ).get(username);

  if (!user || !bcrypt.compareSync(password || '', user.password)) {
    return res.status(401).json({
      message: 'Username atau password salah'
    });
  }

  res.json({
    token: signToken(user),
    user: {
      id: user.id,
      name: user.name,
      role: user.role
    }
  });
};

exports.me = (req, res) => {
  const user = db.prepare(
    'SELECT id, name, username, role FROM users WHERE id = ?'
  ).get(req.user.id);

  if (!user) {
    return res.status(404).json({
      message: 'Pengguna tidak ditemukan'
    });
  }

  res.json(user);
};