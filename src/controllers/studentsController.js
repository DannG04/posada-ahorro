const fs = require('fs');
const path = require('path');

function getAll(db) {
  return (req, res) => {
    try {
      const students = db.prepare(
        'SELECT id, name, nickname, list_number, balance_total, avatar_path FROM students ORDER BY name ASC'
      ).all();
      return res.json({ success: true, data: students });
    } catch (err) {
      console.error('Error al obtener alumnos:', err);
      return res.status(500).json({ success: false, message: 'Error al obtener alumnos.' });
    }
  };
}

function getOne(db) {
  return (req, res) => {
    try {
      const { id } = req.params;
      if (!Number.isInteger(Number(id))) {
        return res.status(400).json({ success: false, message: 'ID inválido.' });
      }

      const student = db.prepare(
        'SELECT id, name, nickname, list_number, balance_total, avatar_path FROM students WHERE id = ?'
      ).get(Number(id));

      if (!student) {
        return res.status(404).json({ success: false, message: 'Alumno no encontrado.' });
      }

      return res.json({ success: true, data: student });
    } catch (err) {
      console.error('Error al obtener alumno:', err);
      return res.status(500).json({ success: false, message: 'Error al obtener alumno.' });
    }
  };
}

function create(db) {
  return (req, res) => {
    try {
      let { name, nickname, list_number } = req.body;

      name = (name || '').trim();
      if (!name) {
        return res.status(400).json({ success: false, message: 'El nombre es requerido.' });
      }

      nickname = nickname ? String(nickname).trim() || null : null;

      // Coerce list_number
      let listNum = null;
      if (list_number !== undefined && list_number !== null && list_number !== '') {
        listNum = parseInt(list_number, 10);
        if (isNaN(listNum) || listNum < 1) {
          return res.status(400).json({ success: false, message: 'El número de lista debe ser un entero positivo.' });
        }
        // Unicidad
        const existing = db.prepare('SELECT id FROM students WHERE list_number = ?').get(listNum);
        if (existing) {
          return res.status(409).json({ success: false, message: `El número de lista ${listNum} ya está en uso.` });
        }
      }

      const result = db.prepare(
        'INSERT INTO students (name, nickname, list_number, balance_total) VALUES (?, ?, ?, 0)'
      ).run(name, nickname, listNum);

      const student = db.prepare(
        'SELECT id, name, nickname, list_number, balance_total, avatar_path FROM students WHERE id = ?'
      ).get(result.lastInsertRowid);

      return res.status(201).json({ success: true, data: student });
    } catch (err) {
      console.error('Error al crear alumno:', err);
      return res.status(500).json({ success: false, message: 'Error al crear alumno.' });
    }
  };
}

function update(db) {
  return (req, res) => {
    try {
      const { id } = req.params;
      const studentId = Number(id);
      if (!Number.isInteger(studentId) || studentId <= 0) {
        return res.status(400).json({ success: false, message: 'ID inválido.' });
      }

      const existing = db.prepare(
        'SELECT id, name, nickname, list_number, balance_total, avatar_path FROM students WHERE id = ?'
      ).get(studentId);
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Alumno no encontrado.' });
      }

      let { name, nickname, list_number } = req.body;

      // name
      if (name !== undefined) {
        name = String(name).trim();
        if (!name) {
          return res.status(400).json({ success: false, message: 'El nombre no puede estar vacío.' });
        }
      } else {
        name = existing.name;
      }

      // nickname
      nickname = (nickname !== undefined)
        ? (String(nickname).trim() || null)
        : existing.nickname;

      // list_number
      let listNum;
      if (list_number !== undefined && list_number !== null && list_number !== '') {
        listNum = parseInt(list_number, 10);
        if (isNaN(listNum) || listNum < 1) {
          return res.status(400).json({ success: false, message: 'El número de lista debe ser un entero positivo.' });
        }
        const conflict = db.prepare(
          'SELECT id FROM students WHERE list_number = ? AND id != ?'
        ).get(listNum, studentId);
        if (conflict) {
          return res.status(409).json({ success: false, message: `El número de lista ${listNum} ya está en uso.` });
        }
      } else {
        listNum = (list_number === null || list_number === '') ? null : existing.list_number;
      }

      db.prepare(
        'UPDATE students SET name = ?, nickname = ?, list_number = ? WHERE id = ?'
      ).run(name, nickname, listNum, studentId);

      const updated = db.prepare(
        'SELECT id, name, nickname, list_number, balance_total, avatar_path FROM students WHERE id = ?'
      ).get(studentId);

      return res.json({ success: true, data: updated });
    } catch (err) {
      console.error('Error al actualizar alumno:', err);
      return res.status(500).json({ success: false, message: 'Error al actualizar alumno.' });
    }
  };
}

function remove(db) {
  return (req, res) => {
    try {
      const { id } = req.params;
      const studentId = Number(id);
      if (!Number.isInteger(studentId) || studentId <= 0) {
        return res.status(400).json({ success: false, message: 'ID inválido.' });
      }

      const student = db.prepare(
        'SELECT id, avatar_path FROM students WHERE id = ?'
      ).get(studentId);
      if (!student) {
        return res.status(404).json({ success: false, message: 'Alumno no encontrado.' });
      }

      // Eliminar en transacción SQLite (transacciones primero, luego alumno)
      const deleteFn = db.transaction((sid) => {
        const count = db.prepare(
          'SELECT COUNT(*) as n FROM transactions WHERE student_id = ?'
        ).get(sid).n;
        db.prepare('DELETE FROM transactions WHERE student_id = ?').run(sid);
        db.prepare('DELETE FROM students WHERE id = ?').run(sid);
        return count;
      });

      const deletedTransactions = deleteFn(studentId);

      // Borrar archivo de imagen FUERA de la transacción SQLite
      if (student.avatar_path) {
        const filePath = path.join(__dirname, '..', '..', 'public', student.avatar_path);
        fs.unlink(filePath, () => {}); // ignorar si no existe
      }

      return res.json({ success: true, data: { deletedTransactions } });
    } catch (err) {
      console.error('Error al eliminar alumno:', err);
      return res.status(500).json({ success: false, message: 'Error al eliminar alumno.' });
    }
  };
}

function uploadAvatar(db) {
  return (req, res) => {
    try {
      const { id } = req.params;
      const studentId = Number(id);
      if (!Number.isInteger(studentId) || studentId <= 0) {
        return res.status(400).json({ success: false, message: 'ID inválido.' });
      }

      const student = db.prepare(
        'SELECT id, avatar_path FROM students WHERE id = ?'
      ).get(studentId);
      if (!student) {
        return res.status(404).json({ success: false, message: 'Alumno no encontrado.' });
      }

      if (!req.file) {
        return res.status(400).json({ success: false, message: 'No se recibió ningún archivo.' });
      }

      // Borrar imagen anterior si existe
      if (student.avatar_path) {
        const oldPath = path.join(__dirname, '..', '..', 'public', student.avatar_path);
        fs.unlink(oldPath, () => {});
      }

      // avatar_path se almacena con barra inicial: /uploads/filename
      const avatarPath = '/uploads/' + req.file.filename;
      db.prepare('UPDATE students SET avatar_path = ? WHERE id = ?').run(avatarPath, studentId);

      return res.json({ success: true, data: { avatar_path: avatarPath } });
    } catch (err) {
      console.error('Error al subir avatar:', err);
      return res.status(500).json({ success: false, message: 'Error al subir imagen.' });
    }
  };
}

function removeAvatar(db) {
  return (req, res) => {
    try {
      const { id } = req.params;
      const studentId = Number(id);
      if (!Number.isInteger(studentId) || studentId <= 0) {
        return res.status(400).json({ success: false, message: 'ID inválido.' });
      }

      const student = db.prepare(
        'SELECT id, avatar_path FROM students WHERE id = ?'
      ).get(studentId);
      if (!student) {
        return res.status(404).json({ success: false, message: 'Alumno no encontrado.' });
      }

      if (student.avatar_path) {
        const filePath = path.join(__dirname, '..', '..', 'public', student.avatar_path);
        fs.unlink(filePath, () => {});
        db.prepare('UPDATE students SET avatar_path = NULL WHERE id = ?').run(studentId);
      }

      return res.json({ success: true });
    } catch (err) {
      console.error('Error al quitar avatar:', err);
      return res.status(500).json({ success: false, message: 'Error al quitar imagen.' });
    }
  };
}

module.exports = { getAll, getOne, create, update, remove, uploadAvatar, removeAvatar };
