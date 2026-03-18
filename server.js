const express = require('express');
const session = require('express-session');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const { initDb } = require('./src/initDb');

const authRouter = require('./src/routes/auth');
const studentsRouter = require('./src/routes/students');
const transactionsRouter = require('./src/routes/transactions');

const PORT = process.env.PORT || 3000;
const SESSION_SECRET = process.env.SESSION_SECRET || 'posada-ahorro-secret-key-2024';

// Asegurar que el directorio de uploads exista al arrancar
fs.mkdirSync(path.join(__dirname, 'public', 'uploads'), { recursive: true });

// Initialize database
const db = initDb();

const app = express();

// Middleware
app.use(cors({
  origin: ['http://localhost:5173', 'http://localhost:8080', 'http://127.0.0.1:5173'],
  credentials: true
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(session({
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: false, // set to true in production with HTTPS
    maxAge: 8 * 60 * 60 * 1000 // 8 hours
  }
}));

// Serve static frontend files
app.use(express.static(path.join(__dirname, 'public')));

// API Routes
app.use('/api/auth', authRouter(db));
app.use('/api/students', studentsRouter(db));
app.use('/api/transactions', transactionsRouter(db));

// Summary endpoint: total balance across all students (protected)
app.get('/api/summary', (req, res) => {
  if (!req.session || !req.session.userId) {
    return res.status(401).json({ success: false, message: 'No autorizado.' });
  }
  try {
    const result = db.prepare(
      'SELECT COUNT(*) as total_students, COALESCE(SUM(balance_total), 0) as grand_total FROM students'
    ).get();
    return res.json({ success: true, data: result });
  } catch (err) {
    console.error('Error en summary:', err);
    return res.status(500).json({ success: false, message: 'Error al obtener resumen.' });
  }
});

// PUBLIC endpoint — no auth required: students + totals for the public board
app.get('/api/public/board', (req, res) => {
  try {
    const students = db.prepare(
      `SELECT id, name, balance_total,
        (SELECT COUNT(*) FROM transactions WHERE student_id = students.id AND type = 'abono') as abono_count,
        (SELECT COUNT(*) FROM transactions WHERE student_id = students.id) as tx_count
       FROM students
       ORDER BY name ASC`
    ).all();

    const summary = db.prepare(
      'SELECT COUNT(*) as total_students, COALESCE(SUM(balance_total), 0) as grand_total, MAX(balance_total) as max_balance FROM students'
    ).get();

    return res.json({ success: true, data: { students, summary } });
  } catch (err) {
    console.error('Error en board público:', err);
    return res.status(500).json({ success: false, message: 'Error al obtener datos.' });
  }
});

// Abonos over time — aggregated daily (protected)
app.get('/api/abonos-over-time', (req, res) => {
  if (!req.session || !req.session.userId) {
    return res.status(401).json({ success: false, message: 'No autorizado.' });
  }
  try {
    const rows = db.prepare(`
      SELECT DATE(date) as day, SUM(amount) as total
      FROM transactions
      WHERE type = 'abono'
      GROUP BY DATE(date)
      ORDER BY day ASC
    `).all();

    // Build cumulative totals
    let cumulative = 0;
    const data = rows.map(r => {
      cumulative += r.total;
      return { day: r.day, daily: r.total, cumulative };
    });

    return res.json({ success: true, data });
  } catch (err) {
    console.error('Error en abonos-over-time:', err);
    return res.status(500).json({ success: false, message: 'Error al obtener datos.' });
  }
});

// Global error handler
app.use((err, req, res, _next) => {
  console.error('Error no manejado:', err);
  res.status(500).json({ success: false, message: 'Error interno del servidor.' });
});

// SPA fallback — serve index.html for any non-API route
app.get('/{*path}', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`✓ Servidor corriendo en http://localhost:${PORT}`);
  console.log(`✓ API disponible en http://localhost:${PORT}/api`);
});

module.exports = app;
