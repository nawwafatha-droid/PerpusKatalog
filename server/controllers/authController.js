const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');

function signToken(user) {
  return jwt.sign(
    { id: user.id, role: user.role, name: user.name },
    process.env.JWT_SECRET,
    { expiresIn: '1d' }
  );
}

exports.login = async (req, res) => {
  try {
    const { username, password } = req.body;

    const result = await pool.query(
      'SELECT * FROM users WHERE username = $1',
      [username]
    );

    const user = result.rows[0];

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
  } catch (err) {
    console.error('login:', err.message);
    res.status(500).json({ message: 'Kesalahan server' });
  }
};

exports.me = async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, name, username, role FROM users WHERE id = $1',
      [req.user.id]
    );

    const user = result.rows[0];

    if (!user) {
      return res.status(404).json({
        message: 'Pengguna tidak ditemukan'
      });
    }

    res.json(user);
  } catch (err) {
    console.error('me:', err.message);
    res.status(500).json({ message: 'Kesalahan server' });
  }
};