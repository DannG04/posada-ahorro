const bcrypt = require('bcrypt');

function login(db) {
  return async (req, res) => {
    try {
      const { username, password } = req.body;

      if (!username || !password) {
        return res.status(400).json({ success: false, message: 'Usuario y contraseña requeridos.' });
      }

      // Sanitize input
      const sanitizedUsername = String(username).trim().slice(0, 64);

      const user = db.prepare('SELECT * FROM users WHERE username = ?').get(sanitizedUsername);
      if (!user) {
        return res.status(401).json({ success: false, message: 'Credenciales inválidas.' });
      }

      const match = await bcrypt.compare(String(password), user.password);
      if (!match) {
        return res.status(401).json({ success: false, message: 'Credenciales inválidas.' });
      }

      req.session.userId = user.id;
      req.session.username = user.username;

      return res.json({ success: true, data: { username: user.username } });
    } catch (err) {
      console.error('Error en login:', err);
      return res.status(500).json({ success: false, message: 'Error interno del servidor.' });
    }
  };
}

function logout(req, res) {
  req.session.destroy((err) => {
    if (err) {
      return res.status(500).json({ success: false, message: 'Error al cerrar sesión.' });
    }
    res.clearCookie('connect.sid');
    return res.json({ success: true, message: 'Sesión cerrada.' });
  });
}

function me(req, res) {
  return res.json({ success: true, data: { username: req.session.username } });
}

function changePassword(db) {
  return async (req, res) => {
    try {
      const { currentPassword, newPassword } = req.body;

      if (!currentPassword || !newPassword) {
        return res.status(400).json({ success: false, message: 'Todos los campos son requeridos.' });
      }

      const nwRaw = String(newPassword);
      if (nwRaw.length < 6 || nwRaw.length > 64) {
        return res.status(400).json({ success: false, message: 'La nueva contraseña debe tener entre 6 y 64 caracteres.' });
      }

      const cur = String(currentPassword).slice(0, 64);
      const nw  = nwRaw.slice(0, 64);

      const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.session.userId);
      if (!user) {
        return res.status(401).json({ success: false, message: 'Usuario no encontrado.' });
      }

      const match = await bcrypt.compare(cur, user.password);
      if (!match) {
        return res.status(401).json({ success: false, message: 'Contraseña actual incorrecta.' });
      }

      const hash = await bcrypt.hash(nw, 10);
      db.prepare('UPDATE users SET password = ? WHERE id = ?').run(hash, req.session.userId);

      return res.json({ success: true, message: 'Contraseña actualizada.' });
    } catch (err) {
      console.error('Error en changePassword:', err);
      return res.status(500).json({ success: false, message: 'Error interno del servidor.' });
    }
  };
}

module.exports = { login, logout, me, changePassword };
