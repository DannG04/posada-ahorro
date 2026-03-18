function getByStudent(db) {
  return (req, res) => {
    try {
      const { id } = req.params;
      if (!Number.isInteger(Number(id))) {
        return res.status(400).json({ success: false, message: 'ID de alumno inválido.' });
      }

      const student = db.prepare('SELECT id FROM students WHERE id = ?').get(Number(id));
      if (!student) {
        return res.status(404).json({ success: false, message: 'Alumno no encontrado.' });
      }

      const transactions = db.prepare(
        `SELECT id, student_id, amount, type, notes, date
         FROM transactions
         WHERE student_id = ?
         ORDER BY date DESC`
      ).all(Number(id));

      return res.json({ success: true, data: transactions });
    } catch (err) {
      console.error('Error al obtener transacciones:', err);
      return res.status(500).json({ success: false, message: 'Error al obtener transacciones.' });
    }
  };
}

function createTransaction(db) {
  // Prepared statements defined once for reuse
  const getStudent = db.prepare('SELECT id, balance_total FROM students WHERE id = ?');
  const insertTx = db.prepare(
    'INSERT INTO transactions (student_id, amount, type, notes) VALUES (?, ?, ?, ?)'
  );
  const updateBalance = db.prepare(
    'UPDATE students SET balance_total = ? WHERE id = ?'
  );

  // Atomic transaction: insert record + update balance
  const executeTransaction = db.transaction((studentId, amount, type, notes) => {
    const student = getStudent.get(studentId);
    if (!student) throw new Error('STUDENT_NOT_FOUND');

    let newBalance;
    if (type === 'abono') {
      newBalance = student.balance_total + amount;
    } else {
      newBalance = student.balance_total - amount;
      if (newBalance < 0) throw new Error('INSUFFICIENT_BALANCE');
    }

    insertTx.run(studentId, amount, type, notes || null);
    updateBalance.run(newBalance, studentId);

    return newBalance;
  });

  return (req, res) => {
    try {
      const { id } = req.params;
      const { amount, type, notes } = req.body;

      // Validate inputs
      const studentId = Number(id);
      if (!Number.isInteger(studentId) || studentId <= 0) {
        return res.status(400).json({ success: false, message: 'ID de alumno inválido.' });
      }

      const parsedAmount = parseFloat(amount);
      if (isNaN(parsedAmount) || parsedAmount <= 0) {
        return res.status(400).json({ success: false, message: 'El monto debe ser un número positivo.' });
      }

      if (!['abono', 'retiro'].includes(type)) {
        return res.status(400).json({ success: false, message: 'Tipo debe ser "abono" o "retiro".' });
      }

      // Round to 2 decimal places to avoid floating point issues
      const safeAmount = Math.round(parsedAmount * 100) / 100;
      const safeNotes = notes ? String(notes).trim().slice(0, 255) : null;

      const newBalance = executeTransaction(studentId, safeAmount, type, safeNotes);

      return res.status(201).json({
        success: true,
        data: { newBalance, message: `${type === 'abono' ? 'Abono' : 'Retiro'} registrado correctamente.` }
      });
    } catch (err) {
      if (err.message === 'STUDENT_NOT_FOUND') {
        return res.status(404).json({ success: false, message: 'Alumno no encontrado.' });
      }
      if (err.message === 'INSUFFICIENT_BALANCE') {
        return res.status(400).json({ success: false, message: 'Saldo insuficiente para realizar el retiro.' });
      }
      console.error('Error en transacción:', err);
      return res.status(500).json({ success: false, message: 'Error al registrar la transacción.' });
    }
  };
}

module.exports = { getByStudent, createTransaction };
