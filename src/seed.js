const bcrypt = require('bcrypt');
const { initDb } = require('./initDb');

const STUDENTS = [
  "JOAN MANUEL ABELDAÑO",
  "HUGO NICOLAS ARAGON MAYA",
  "VIDAL CANSECO LEYVA",
  "MAYRA CASTELLANOS PACHECO",
  "DERGIO ELIEZER FIGUEROA CORTES",
  "SANDRA ISABEL GARCIA CANSECO",
  "GAEL EDUARDO GARCIA PINACHO",
  "DANIEL GONZALEZ RUIZ",
  "GIOVANY HERRERA LÓPEZ",
  "ALUMNO 10",
  "ELEAZAR JARQUIN RAMOS",
  "JORGE LOPEZ LOPEZ",
  "YHOSMAR BELTRAN MARTINEZ HERNANDEZ",
  "ALUMNO 14",
  "KAREN CITLALI PACHECO RODRIGUEZ",
  "MANUEL ALEJANDRO PINACHO HERNANDEZ",
  "DANIEL BERNARDINO REYES NOLASCO",
  "ELISA SANCHEZ MARTINEZ",
  "GONZALO MARCIANO SANTIAGO GARCIA",
  "REYDER JAVIER TINEO TINEO",
  "AMERICA YARIDSAIDA VILLALOBOS RODRIGUEZ"
];

async function seed() {
  const db = initDb();

  // Seed admin user
  const existing = db.prepare('SELECT id FROM users WHERE username = ?').get('admin');
  if (!existing) {
    const hash = await bcrypt.hash('password123', 12);
    db.prepare('INSERT INTO users (username, password) VALUES (?, ?)').run('admin', hash);
    console.log('✓ Admin creado: admin / password123');
  } else {
    console.log('✓ Admin ya existe, omitiendo.');
  }

  // Seed students
  const insertStudent = db.prepare('INSERT OR IGNORE INTO students (name, balance_total) VALUES (?, 0)');
  const insertMany = db.transaction((students) => {
    for (const name of students) {
      insertStudent.run(name);
    }
  });

  insertMany(STUDENTS);
  console.log(`✓ ${STUDENTS.length} alumnos registrados.`);

  db.close();
  console.log('✓ Base de datos inicializada correctamente.');
}

seed().catch(console.error);
