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

module.exports = { getAll, getOne };
