# CRUD Personas — Panel de Administrador — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Agregar CRUD completo de personas al panel admin de Posada Ahorro, con campos adicionales (apodo, número de lista, imagen de perfil) y una nueva pestaña "Personas" en la interfaz.

**Architecture:** Backend Express + better-sqlite3 sin framework de testing — se valida con curl. Frontend es un único `index.html` con Vue 3 desde CDN (sin build step). Los cambios de BD son migraciones aditivas (ALTER TABLE) que no rompen datos existentes.

**Tech Stack:** Node.js, Express 5, better-sqlite3, multer (nuevo), Vue 3 CDN, Axios CDN.

**Nota sobre tests:** Este proyecto no tiene framework de testing configurado. Cada tarea de backend incluye validación con `curl`. El frontend se valida en el navegador. No se agrega un framework de testing (fuera de alcance del CRUD).

---

## Mapa de archivos

| Archivo | Acción | Responsabilidad |
|---------|--------|-----------------|
| `package.json` | Modificar | Agregar multer |
| `src/initDb.js` | Modificar | Migración: 3 columnas nuevas en students |
| `src/controllers/studentsController.js` | Modificar | getAll/getOne + 5 nuevas funciones CRUD + avatar |
| `src/routes/students.js` | Modificar | 5 nuevas rutas + configuración multer |
| `server.js` | Modificar | fs.mkdirSync para public/uploads/ |
| `public/index.html` | Modificar | Nueva tab, nueva vista, 2 modales, avatares |

---

## Task 1: Instalar multer y preparar directorio de uploads

**Files:**
- Modify: `package.json`
- Modify: `server.js`

- [ ] **Step 1: Instalar multer**

```bash
cd /home/pruebas/posada-ahorro
npm install multer
```

Verificar que aparece en `package.json` bajo `dependencies`.

- [ ] **Step 2: Agregar mkdirSync en server.js**

En `server.js`, después de los `require` iniciales y antes de `const db = initDb()`, agregar:

```js
const fs = require('fs');
// Asegurar que el directorio de uploads exista al arrancar
fs.mkdirSync(path.join(__dirname, 'public', 'uploads'), { recursive: true });
```

`path` ya está disponible como `require('path')` — verificar que el require esté al inicio del archivo; si no está, agregarlo.

- [ ] **Step 3: Verificar que el servidor arranca sin errores**

```bash
cd /home/pruebas/posada-ahorro
node server.js &
sleep 2
ls public/uploads/
kill %1
```

Resultado esperado: directorio `public/uploads/` existe (vacío), servidor arranca en puerto 3000 sin errores.

- [ ] **Step 4: Commit**

```bash
cd /home/pruebas/posada-ahorro
git add package.json package-lock.json server.js
git commit -m "feat: instalar multer y crear directorio public/uploads"
```

---

## Task 2: Migración de base de datos

**Files:**
- Modify: `src/initDb.js`

- [ ] **Step 1: Agregar migración de columnas en initDb.js**

En `src/initDb.js`, después del bloque `db.exec(...)` que crea las tablas, agregar:

```js
// Migración: agregar campos opcionales a students (idempotente)
const migrations = [
  "ALTER TABLE students ADD COLUMN nickname TEXT",
  "ALTER TABLE students ADD COLUMN list_number INTEGER",
  "ALTER TABLE students ADD COLUMN avatar_path TEXT",
];
for (const sql of migrations) {
  try {
    db.exec(sql);
  } catch (e) {
    // La columna ya existe — ignorar
  }
}
```

- [ ] **Step 2: Verificar que la migración corre correctamente**

```bash
cd /home/pruebas/posada-ahorro
node -e "
const { initDb } = require('./src/initDb');
const db = initDb();
const cols = db.pragma('table_info(students)');
console.log(cols.map(c => c.name));
"
```

Resultado esperado: `[ 'id', 'name', 'balance_total', 'created_at', 'nickname', 'list_number', 'avatar_path' ]`

- [ ] **Step 3: Verificar que correr initDb dos veces no falla (idempotencia)**

```bash
node -e "
const { initDb } = require('./src/initDb');
initDb(); initDb();
console.log('OK — idempotente');
"
```

Resultado esperado: `OK — idempotente` sin errores.

- [ ] **Step 4: Commit**

```bash
git add src/initDb.js
git commit -m "feat: migración db — añadir nickname, list_number, avatar_path a students"
```

---

## Task 3: Actualizar getAll y getOne para incluir campos nuevos

**Files:**
- Modify: `src/controllers/studentsController.js`

- [ ] **Step 1: Actualizar las queries SELECT en getAll y getOne**

En `src/controllers/studentsController.js`, reemplazar ambas queries:

`getAll` — cambiar:
```js
'SELECT id, name, balance_total FROM students ORDER BY name ASC'
```
por:
```js
'SELECT id, name, nickname, list_number, balance_total, avatar_path FROM students ORDER BY name ASC'
```

`getOne` — cambiar:
```js
'SELECT id, name, balance_total FROM students WHERE id = ?'
```
por:
```js
'SELECT id, name, nickname, list_number, balance_total, avatar_path FROM students WHERE id = ?'
```

- [ ] **Step 2: Verificar con curl**

Arrancar el servidor, hacer login y probar:

```bash
cd /home/pruebas/posada-ahorro
node server.js &
sleep 2

# Login para obtener sesión
curl -s -c /tmp/cookies.txt -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"admin123"}' | node -e "process.stdin.resume();let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>console.log(JSON.parse(d)))"

# Verificar que los nuevos campos aparecen
curl -s -b /tmp/cookies.txt http://localhost:3000/api/students | \
  node -e "process.stdin.resume();let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{const r=JSON.parse(d);console.log(Object.keys(r.data[0]))})"

kill %1
```

Resultado esperado: `[ 'id', 'name', 'nickname', 'list_number', 'balance_total', 'avatar_path' ]`

**Nota:** Si la contraseña del admin no es `admin123`, verificar en la BD: `node -e "const {initDb}=require('./src/initDb');const db=initDb();console.log(db.prepare('SELECT username FROM users').all())"` y ajustar el curl.

- [ ] **Step 3: Commit**

```bash
git add src/controllers/studentsController.js
git commit -m "feat: getAll y getOne devuelven campos nickname, list_number, avatar_path"
```

---

## Task 4: Implementar create y update en studentsController

**Files:**
- Modify: `src/controllers/studentsController.js`

- [ ] **Step 1: Agregar función `create`**

Al final de `src/controllers/studentsController.js`, antes de `module.exports`, agregar:

```js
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
```

- [ ] **Step 2: Agregar función `update`**

```js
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
```

- [ ] **Step 3: Actualizar module.exports**

Reemplazar la línea final:
```js
module.exports = { getAll, getOne };
```
por:
```js
module.exports = { getAll, getOne, create, update };
```

- [ ] **Step 4: Verificar create con curl**

```bash
node server.js &
sleep 2
curl -s -c /tmp/cookies.txt -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"admin123"}'

# Crear alumno
curl -s -b /tmp/cookies.txt -X POST http://localhost:3000/api/students \
  -H "Content-Type: application/json" \
  -d '{"name":"Test Persona","nickname":"TestNick","list_number":99}' | \
  node -e "process.stdin.resume();let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>console.log(JSON.parse(d)))"

kill %1
```

Resultado esperado: `{ success: true, data: { id: <n>, name: 'Test Persona', nickname: 'TestNick', list_number: 99, balance_total: 0, avatar_path: null } }`

- [ ] **Step 5: Verificar update y validaciones con curl**

```bash
node server.js &
sleep 2
curl -s -c /tmp/cookies.txt -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"admin123"}'

# Obtener id del alumno creado antes
STUDENT_ID=$(curl -s -b /tmp/cookies.txt http://localhost:3000/api/students | \
  node -e "process.stdin.resume();let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{const s=JSON.parse(d).data.find(x=>x.name==='Test Persona');console.log(s.id)})")

# Editar
curl -s -b /tmp/cookies.txt -X PUT http://localhost:3000/api/students/$STUDENT_ID \
  -H "Content-Type: application/json" \
  -d '{"name":"Test Editado","nickname":"NickEditado"}' | \
  node -e "process.stdin.resume();let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>console.log(JSON.parse(d)))"

# Verificar 409 en list_number duplicado
curl -s -b /tmp/cookies.txt -X PUT http://localhost:3000/api/students/$STUDENT_ID \
  -H "Content-Type: application/json" \
  -d '{"list_number":1}' | \
  node -e "process.stdin.resume();let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>console.log(JSON.parse(d)))"

kill %1
```

Resultado esperado para editar: `{ success: true, data: { name: 'Test Editado', nickname: 'NickEditado', ... } }`. Para el 409: verificar que el list_number 1 ya existe; si no, usar otro número que sí exista.

- [ ] **Step 6: Commit**

```bash
git add src/controllers/studentsController.js
git commit -m "feat: controller — funciones create y update para students"
```

---

## Task 5: Implementar remove, uploadAvatar y removeAvatar en studentsController

**Files:**
- Modify: `src/controllers/studentsController.js`

- [ ] **Step 1: Agregar require fs y path al inicio del controller**

Al inicio de `src/controllers/studentsController.js`, agregar:

```js
const fs = require('fs');
const path = require('path');
```

- [ ] **Step 2: Agregar función `remove`**

```js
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
        const filePath = path.join(__dirname, '..', 'public', student.avatar_path);
        fs.unlink(filePath, () => {}); // ignorar si no existe
      }

      return res.json({ success: true, data: { deletedTransactions } });
    } catch (err) {
      console.error('Error al eliminar alumno:', err);
      return res.status(500).json({ success: false, message: 'Error al eliminar alumno.' });
    }
  };
}
```

- [ ] **Step 3: Agregar función `uploadAvatar`**

```js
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
        const oldPath = path.join(__dirname, '..', 'public', student.avatar_path);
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
```

- [ ] **Step 4: Agregar función `removeAvatar`**

```js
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
        const filePath = path.join(__dirname, '..', 'public', student.avatar_path);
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
```

- [ ] **Step 5: Actualizar module.exports**

```js
module.exports = { getAll, getOne, create, update, remove, uploadAvatar, removeAvatar };
```

- [ ] **Step 6: Verificar remove con curl**

```bash
node server.js &
sleep 2
curl -s -c /tmp/cookies.txt -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"admin123"}'

STUDENT_ID=$(curl -s -b /tmp/cookies.txt http://localhost:3000/api/students | \
  node -e "process.stdin.resume();let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>{const s=JSON.parse(d).data.find(x=>x.name==='Test Editado');console.log(s?s.id:'no encontrado')})")

echo "Eliminando student ID: $STUDENT_ID"
curl -s -b /tmp/cookies.txt -X DELETE http://localhost:3000/api/students/$STUDENT_ID | \
  node -e "process.stdin.resume();let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>console.log(JSON.parse(d)))"

kill %1
```

Resultado esperado: `{ success: true, data: { deletedTransactions: 0 } }`

- [ ] **Step 7: Commit**

```bash
git add src/controllers/studentsController.js
git commit -m "feat: controller — funciones remove, uploadAvatar y removeAvatar"
```

---

## Task 6: Configurar rutas y multer en students router

**Files:**
- Modify: `src/routes/students.js`

- [ ] **Step 1: Reescribir src/routes/students.js**

Reemplazar el contenido completo del archivo:

```js
const express = require('express');
const multer = require('multer');
const path = require('path');
const { getAll, getOne, create, update, remove, uploadAvatar, removeAvatar } = require('../controllers/studentsController');
const { requireAuth } = require('../middleware/auth');

// Extensiones permitidas para imágenes
const ALLOWED_EXTS = ['.jpg', '.jpeg', '.png', '.gif', '.webp'];

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, path.join(__dirname, '..', '..', 'public', 'uploads'));
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `avatar-${req.params.id}-${Date.now()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 }, // 2 MB
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!file.mimetype.startsWith('image/') || !ALLOWED_EXTS.includes(ext)) {
      return cb(new Error('Solo se permiten imágenes (jpg, jpeg, png, gif, webp) de hasta 2 MB.'));
    }
    cb(null, true);
  },
});

function studentsRouter(db) {
  const router = express.Router();

  router.use(requireAuth);

  // Lectura
  router.get('/', getAll(db));
  router.get('/:id', getOne(db));

  // CRUD
  router.post('/', create(db));
  router.put('/:id', update(db));
  router.delete('/:id', remove(db));

  // Avatar
  router.post('/:id/avatar', upload.single('avatar'), uploadAvatar(db));
  router.delete('/:id/avatar', removeAvatar(db));

  // Manejo de error de multer (archivo muy grande o tipo incorrecto)
  router.use((err, req, res, next) => {
    if (err.code === 'LIMIT_FILE_SIZE' || err.message.includes('Solo se permiten')) {
      return res.status(400).json({ success: false, message: err.message || 'Archivo inválido.' });
    }
    next(err);
  });

  return router;
}

module.exports = studentsRouter;
```

- [ ] **Step 2: Verificar subida de avatar con curl**

```bash
node server.js &
sleep 2
curl -s -c /tmp/cookies.txt -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"admin123"}'

# Obtener primer student ID
STUDENT_ID=$(curl -s -b /tmp/cookies.txt http://localhost:3000/api/students | \
  node -e "process.stdin.resume();let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>console.log(JSON.parse(d).data[0].id))")

# Crear una imagen de prueba pequeña (1x1 pixel PNG en base64)
echo 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' | base64 -d > /tmp/test.png

# Subir avatar
curl -s -b /tmp/cookies.txt -X POST http://localhost:3000/api/students/$STUDENT_ID/avatar \
  -F "avatar=@/tmp/test.png" | \
  node -e "process.stdin.resume();let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>console.log(JSON.parse(d)))"

# Verificar que el archivo existe en disco
ls public/uploads/

kill %1
```

Resultado esperado: `{ success: true, data: { avatar_path: '/uploads/avatar-<id>-<ts>.png' } }` y el archivo existe en `public/uploads/`.

- [ ] **Step 3: Verificar removeAvatar con curl**

```bash
node server.js &
sleep 2
curl -s -c /tmp/cookies.txt -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"admin123"}'

STUDENT_ID=$(curl -s -b /tmp/cookies.txt http://localhost:3000/api/students | \
  node -e "process.stdin.resume();let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>console.log(JSON.parse(d).data[0].id))")

curl -s -b /tmp/cookies.txt -X DELETE http://localhost:3000/api/students/$STUDENT_ID/avatar | \
  node -e "process.stdin.resume();let d='';process.stdin.on('data',c=>d+=c);process.stdin.on('end',()=>console.log(JSON.parse(d)))"

ls public/uploads/

kill %1
```

Resultado esperado: `{ success: true }` y `public/uploads/` vacío.

- [ ] **Step 4: Commit**

```bash
git add src/routes/students.js
git commit -m "feat: rutas CRUD students + multer para subida de avatares"
```

---

## Task 7: Frontend — Nuevo estado Vue y filteredPersonas

**Files:**
- Modify: `public/index.html` (sección `setup()`)

Este task y los siguientes modifican el único archivo grande `public/index.html`. Aplicar cambios quirúrgicos para no romper funcionalidad existente.

- [ ] **Step 1: Agregar adminView ref y estado CRUD personas en setup()**

En `public/index.html`, en la sección `// ── State ──` dentro de `setup()`, agregar después de `const loading = ref(false);`:

```js
// Admin sub-view
const adminView = ref('students'); // 'students' | 'personas'

// CRUD personas
const personasModal = ref(false);
const personaEditing = ref(null);      // null = crear, objeto = editar
const personaForm = ref({ name: '', nickname: '', list_number: '' });
const personaAvatarFile = ref(null);
const personaAvatarPreview = ref('');
const personaLoading = ref(false);
const personaError = ref('');
const personasSearch = ref('');

// Eliminar persona
const deleteModal = ref(false);
const deleteTarget = ref(null);        // { id, name, txCount }
const deleteLoading = ref(false);
```

- [ ] **Step 2: Agregar computed filteredPersonas**

En la sección `// ── Computed ──`, después de `const studentsWithAbonos = computed(...)`, agregar:

```js
const filteredPersonas = computed(() => {
  if (!personasSearch.value) return students.value;
  const q = personasSearch.value.toLowerCase();
  return students.value.filter(s =>
    s.name.toLowerCase().includes(q) ||
    (s.nickname && s.nickname.toLowerCase().includes(q))
  );
});
```

- [ ] **Step 3: Agregar funciones CRUD en sección Methods**

En la sección `// ── Methods ──`, después de `function closeHist() { histModal.value = false; }`, agregar:

```js
// ── Personas CRUD ──
function openPersonaCreate() {
  personaEditing.value = null;
  personaForm.value = { name: '', nickname: '', list_number: '' };
  personaAvatarFile.value = null;
  personaAvatarPreview.value = '';
  personaError.value = '';
  personasModal.value = true;
}

function openPersonaEdit(student) {
  personaEditing.value = { ...student };
  personaForm.value = {
    name: student.name,
    nickname: student.nickname || '',
    list_number: student.list_number || '',
  };
  personaAvatarFile.value = null;
  personaAvatarPreview.value = '';
  personaError.value = '';
  personasModal.value = true;
}

function closePersonaModal() {
  personasModal.value = false;
  personaEditing.value = null;
  personaForm.value = { name: '', nickname: '', list_number: '' };
  personaAvatarFile.value = null;
  personaAvatarPreview.value = '';
  personaError.value = '';
}

function onAvatarFileChange(e) {
  const file = e.target.files[0];
  if (!file) return;
  personaAvatarFile.value = file;
  const reader = new FileReader();
  reader.onload = ev => { personaAvatarPreview.value = ev.target.result; };
  reader.readAsDataURL(file);
}

async function removeCurrentAvatar() {
  if (!personaEditing.value || !personaEditing.value.avatar_path) return;
  try {
    await api.delete(`/students/${personaEditing.value.id}/avatar`);
    personaEditing.value.avatar_path = null;
    const s = students.value.find(x => x.id === personaEditing.value.id);
    if (s) s.avatar_path = null;
  } catch {
    toast('Error al quitar la imagen.', 'error');
  }
}

async function submitPersona() {
  personaError.value = '';
  const name = (personaForm.value.name || '').trim();
  if (!name) { personaError.value = 'El nombre es requerido.'; return; }

  const listNum = personaForm.value.list_number;
  if (listNum !== '' && listNum !== null) {
    const n = parseInt(listNum, 10);
    if (isNaN(n) || n < 1) { personaError.value = 'El número de lista debe ser un entero positivo.'; return; }
  }

  personaLoading.value = true;
  try {
    const payload = {
      name,
      nickname: personaForm.value.nickname.trim() || null,
      list_number: listNum !== '' ? parseInt(listNum, 10) : null,
    };

    let savedStudent;
    if (!personaEditing.value) {
      // Crear
      const { data } = await api.post('/students', payload);
      savedStudent = data.data;
      students.value.push(savedStudent);
      students.value.sort((a, b) => a.name.localeCompare(b.name));
    } else {
      // Editar
      const { data } = await api.put(`/students/${personaEditing.value.id}`, payload);
      savedStudent = data.data;
      const idx = students.value.findIndex(x => x.id === savedStudent.id);
      if (idx !== -1) students.value.splice(idx, 1, savedStudent);
      students.value.sort((a, b) => a.name.localeCompare(b.name));
    }

    // Subir avatar si hay archivo seleccionado
    if (personaAvatarFile.value) {
      try {
        const formData = new FormData();
        formData.append('avatar', personaAvatarFile.value);
        const { data: avatarData } = await api.post(`/students/${savedStudent.id}/avatar`, formData);
        const idx = students.value.findIndex(x => x.id === savedStudent.id);
        if (idx !== -1) students.value[idx].avatar_path = avatarData.data.avatar_path;
      } catch {
        toast('Persona guardada pero la imagen no se pudo subir.', 'error');
      }
    }

    const wasEditing = !!personaEditing.value; // capturar ANTES de closePersonaModal que lo resetea
    personasModal.value = false;
    closePersonaModal();
    toast(wasEditing ? 'Persona actualizada.' : 'Persona creada.');
    summary.value.total_students = students.value.length;
  } catch (e) {
    personaError.value = e.response?.data?.message || 'Error al guardar.';
  } finally {
    personaLoading.value = false;
  }
}

async function openDeleteModal(student) {
  deleteTarget.value = { id: student.id, name: student.name, txCount: 0 };
  deleteModal.value = true;
  try {
    const { data } = await api.get(`/transactions/student/${student.id}`);
    deleteTarget.value.txCount = data.data.length;
  } catch { /* mantener 0 */ }
}

function closeDeleteModal() {
  deleteModal.value = false;
  deleteTarget.value = null;
}

async function confirmDelete() {
  if (!deleteTarget.value) return;
  deleteLoading.value = true;
  try {
    await api.delete(`/students/${deleteTarget.value.id}`);
    students.value = students.value.filter(s => s.id !== deleteTarget.value.id);
    summary.value.total_students = students.value.length;
    summary.value.grand_total = students.value.reduce((a, s) => a + s.balance_total, 0);
    toast(`${deleteTarget.value.name} eliminado.`);
    closeDeleteModal();
  } catch (e) {
    toast(e.response?.data?.message || 'Error al eliminar.', 'error');
  } finally {
    deleteLoading.value = false;
  }
}
```

- [ ] **Step 4: Exponer nuevas variables y funciones en el return de setup()**

En el objeto `return { ... }` al final de `setup()`, agregar:

```js
adminView,
filteredPersonas, personasSearch,
personasModal, personaEditing, personaForm,
personaAvatarFile, personaAvatarPreview, personaLoading, personaError,
openPersonaCreate, openPersonaEdit, closePersonaModal,
onAvatarFileChange, removeCurrentAvatar, submitPersona,
deleteModal, deleteTarget, deleteLoading,
openDeleteModal, closeDeleteModal, confirmDelete,
```

- [ ] **Step 5: Verificar que el servidor arranca sin errores JS**

```bash
node server.js &
sleep 2
curl -s http://localhost:3000/ | grep -c "vue" && echo "HTML OK"
kill %1
```

- [ ] **Step 6: Commit**

```bash
git add public/index.html
git commit -m "feat: frontend — estado Vue y métodos para CRUD personas"
```

---

## Task 8: Frontend — Actualizar navbar con 3 tabs

**Files:**
- Modify: `public/index.html` (sección template, navbar del dashboard)

- [ ] **Step 1: Actualizar los nav-tabs en el template**

En el template del dashboard, localizar el bloque `<div class="nav-tabs">` que contiene los dos botones actuales:

```html
<div class="nav-tabs">
  <button class="nav-tab active">
    <span v-html="icons.users"></span> Administrar
  </button>
  <button class="nav-tab" @click="switchToPublic">
    <span v-html="icons.eye"></span> Tablero Público
  </button>
</div>
```

Reemplazarlo por:

```html
<div class="nav-tabs">
  <button :class="['nav-tab', adminView === 'students' ? 'active' : '']"
          @click="adminView = 'students'">
    <span v-html="icons.users"></span> Administrar
  </button>
  <button :class="['nav-tab', adminView === 'personas' ? 'active' : '']"
          @click="adminView = 'personas'">
    <span v-html="icons.user"></span> Personas
  </button>
  <button class="nav-tab" @click="switchToPublic">
    <span v-html="icons.eye"></span> Tablero Público
  </button>
</div>
```

- [ ] **Step 2: Verificar en navegador**

Arrancar servidor y abrir `http://localhost:3000/admin`. Verificar:
- Al cargar, "Administrar" está activo (la tabla existente se ve)
- Click en "Personas" cambia el tab activo (la vista de personas aún está vacía — OK)
- Click en "Tablero Público" lleva al tablero público
- Los botones "Administrar" y "Personas" regresan al dashboard correctamente

- [ ] **Step 3: Commit**

```bash
git add public/index.html
git commit -m "feat: frontend — navbar con 3 tabs (Administrar, Personas, Tablero Público)"
```

---

## Task 9: Frontend — Vista "Gestión de Personas" y CSS

**Files:**
- Modify: `public/index.html` (CSS + template)

- [ ] **Step 1: Agregar CSS para la vista personas**

En el bloque `<style>`, al final (antes del cierre `</style>`), agregar:

```css
/* ── Vista Personas ── */
.personas-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 24px; }
.personas-actions { display: flex; align-items: center; gap: 12px; }
.btn-danger { background: var(--terra-15); color: var(--terra); }
.btn-edit { background: var(--blue-15); color: var(--blue); }
.avatar-img { width: 32px; height: 32px; border-radius: 50%; object-fit: cover; }
.avatar-placeholder { width: 32px; height: 32px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 600; flex-shrink: 0; }

/* ── Modal personas ── */
.persona-avatar-zone { display: flex; align-items: center; gap: 16px; }
.persona-avatar-preview { width: 72px; height: 72px; border-radius: 50%; object-fit: cover; border: 2px solid var(--border); }
.persona-avatar-placeholder { width: 72px; height: 72px; border-radius: 50%; background: var(--bg); border: 2px dashed var(--border-2); display: flex; align-items: center; justify-content: center; font-size: 24px; color: var(--text-tertiary); }
.persona-avatar-btns { display: flex; flex-direction: column; gap: 8px; }
.btn-sm { height: 28px; padding: 0 12px; font-size: 12px; border-radius: 6px; cursor: pointer; border: 1px solid var(--border); background: var(--bg); font-family: inherit; font-weight: 500; color: var(--text-secondary); }
.btn-sm-danger { border-color: var(--terra-15); background: var(--terra-15); color: var(--terra); }
```

- [ ] **Step 2: Agregar vista personas en el template del dashboard**

En el template del dashboard, después del bloque `<!-- chart card -->` (o al final del contenido de la vista dashboard, dentro del `v-else-if="view === 'dashboard'"`), localizar la sección que contiene `v-if="!loading"` con la tabla de students. Envolver el contenido existente en `<div v-if="adminView === 'students'">` y agregar la nueva vista:

La estructura del dashboard actualmente tiene un `<div class="page">` con el contenido. Dentro de ese div, envolver todo el contenido existente (summary-grid, chart-card, table-card) en:

```html
<!-- ══ VISTA: ADMINISTRAR ══ -->
<div v-if="adminView === 'students'">
  <!-- ... contenido existente sin cambios ... -->
</div>

<!-- ══ VISTA: PERSONAS ══ -->
<div v-else-if="adminView === 'personas'">
  <div class="personas-header">
    <h2 class="page-title">Gestión de Personas</h2>
    <div class="personas-actions">
      <div class="table-search">
        <span v-html="icons.search"></span>
        <input v-model="personasSearch" type="text" placeholder="Buscar por nombre o apodo..." />
      </div>
      <button class="btn btn-primary" @click="openPersonaCreate">
        <span v-html="icons.plus"></span> Nueva Persona
      </button>
    </div>
  </div>

  <div class="table-card">
    <div class="table-head" style="grid-template-columns: 48px 52px 1fr 160px 120px 180px;">
      <span class="th">#</span>
      <span class="th"></span>
      <span class="th">NOMBRE</span>
      <span class="th">APODO</span>
      <span class="th">SALDO</span>
      <span class="th">ACCIONES</span>
    </div>
    <div class="divider"></div>
    <div class="table-body">
      <div v-if="loading" class="loading">
        <div class="spinner"></div> Cargando...
      </div>
      <div v-else-if="filteredPersonas.length === 0" class="hist-empty">
        <span v-html="icons.inbox"></span>
        No hay personas registradas.
      </div>
      <div v-else
           v-for="(s, i) in filteredPersonas"
           :key="s.id"
           class="table-row"
           style="grid-template-columns: 48px 52px 1fr 160px 120px 180px;">
        <span class="row-num">{{ s.list_number || '—' }}</span>
        <div>
          <img v-if="s.avatar_path" :src="s.avatar_path" class="avatar-img" :alt="s.name" />
          <div v-else class="avatar-placeholder"
               :style="{ background: avatarColor(s.name)[0], color: avatarColor(s.name)[1] }">
            {{ getInitials(s.name) }}
          </div>
        </div>
        <div class="student-name">{{ s.name }}</div>
        <span style="font-size:13px; color: var(--text-secondary);">{{ s.nickname || '—' }}</span>
        <span class="row-balance" :class="{ zero: s.balance_total === 0 }">{{ fmtCurrency(s.balance_total) }}</span>
        <div class="row-actions">
          <button class="btn btn-edit" @click="openPersonaEdit(s)">
            <span v-html="icons.calendar" style="display:none"></span>Editar
          </button>
          <button class="btn btn-danger" @click="openDeleteModal(s)">Eliminar</button>
        </div>
      </div>
    </div>
  </div>
</div>
```

**Nota:** El icono de editar puede usar cualquier icono disponible en `icons`. Si se quiere un icono lápiz, se puede usar `icons.calendar` como placeholder o agregar el SVG al objeto `icons`. Usar texto "Editar" como label es suficiente.

- [ ] **Step 3: Verificar en navegador**

Abrir `http://localhost:3000/admin`, hacer login, hacer click en "Personas". Verificar:
- La tabla aparece con los alumnos existentes
- Los campos #, Avatar (iniciales como fallback), Nombre, Apodo (—), Saldo, botones Editar y Eliminar se muestran correctamente
- El buscador filtra por nombre o apodo

- [ ] **Step 4: Commit**

```bash
git add public/index.html
git commit -m "feat: frontend — vista Gestión de Personas con tabla y buscador"
```

---

## Task 10: Frontend — Modal Crear/Editar persona

**Files:**
- Modify: `public/index.html` (template — modales)

- [ ] **Step 1: Agregar modal en el template**

Después del modal de historial (`<!-- Modal historial -->`) y antes del cierre `</div>` del `v-else-if="view === 'dashboard'"`, agregar:

```html
<!-- ══ MODAL CREAR/EDITAR PERSONA ══ -->
<div v-if="personasModal" class="modal-overlay" @click.self="closePersonaModal">
  <div class="modal">
    <div class="modal-head">
      <div>
        <div class="modal-title">{{ personaEditing ? 'Editar Persona' : 'Nueva Persona' }}</div>
        <div class="modal-subtitle">{{ personaEditing ? personaEditing.name : 'Agregar nuevo alumno al sistema' }}</div>
      </div>
      <button class="modal-close" @click="closePersonaModal">
        <span v-html="icons.x"></span>
      </button>
    </div>
    <div class="divider"></div>
    <div class="modal-body">

      <!-- Nombre -->
      <div>
        <label class="field-label">Nombre <span style="color:var(--terra)">*</span></label>
        <div class="field-input">
          <span v-html="icons.user"></span>
          <input v-model="personaForm.name" type="text" placeholder="Nombre completo" />
        </div>
      </div>

      <!-- Apodo -->
      <div>
        <label class="field-label">Apodo <span style="font-weight:400;color:var(--text-tertiary)">(opcional)</span></label>
        <div class="field-input">
          <input v-model="personaForm.nickname" type="text" placeholder="Apodo o alias" style="margin-left:0" />
        </div>
      </div>

      <!-- Número de lista -->
      <div>
        <label class="field-label">Número de lista <span style="font-weight:400;color:var(--text-tertiary)">(opcional)</span></label>
        <div class="field-input">
          <input v-model="personaForm.list_number" type="number" min="1" placeholder="Ej. 12" style="margin-left:0" />
        </div>
      </div>

      <!-- Imagen de perfil -->
      <div>
        <label class="field-label">Foto de perfil <span style="font-weight:400;color:var(--text-tertiary)">(opcional)</span></label>
        <div class="persona-avatar-zone">
          <img v-if="personaAvatarPreview" :src="personaAvatarPreview" class="persona-avatar-preview" />
          <img v-else-if="personaEditing && personaEditing.avatar_path"
               :src="personaEditing.avatar_path" class="persona-avatar-preview" />
          <div v-else class="persona-avatar-placeholder">👤</div>
          <div class="persona-avatar-btns">
            <label class="btn-sm" style="cursor:pointer;display:flex;align-items:center;gap:6px;">
              <input type="file" accept="image/*" style="display:none" @change="onAvatarFileChange" />
              {{ (personaEditing && personaEditing.avatar_path) || personaAvatarPreview ? 'Cambiar foto' : 'Agregar foto' }}
            </label>
            <button v-if="(personaEditing && personaEditing.avatar_path) || personaAvatarPreview"
                    class="btn-sm btn-sm-danger"
                    @click="personaAvatarPreview ? (personaAvatarFile=null, personaAvatarPreview='') : removeCurrentAvatar()">
              Quitar foto
            </button>
          </div>
        </div>
      </div>

      <!-- Error -->
      <div v-if="personaError" class="login-error">{{ personaError }}</div>

    </div>
    <div class="modal-footer">
      <button class="btn btn-secondary" @click="closePersonaModal" :disabled="personaLoading">Cancelar</button>
      <button class="btn btn-primary" @click="submitPersona" :disabled="personaLoading">
        {{ personaLoading ? 'Guardando...' : (personaEditing ? 'Guardar cambios' : 'Crear persona') }}
      </button>
    </div>
  </div>
</div>
```

- [ ] **Step 2: Verificar en navegador — flujo crear**

Abrir `http://localhost:3000/admin` > Personas > "Nueva Persona":
1. Ingresar nombre + apodo + número de lista + imagen → Crear
2. El alumno aparece en la tabla con avatar
3. Intentar crear con nombre vacío → mensaje de error en el modal
4. Intentar crear con list_number duplicado → mensaje 409 del backend en el modal
5. Cerrar modal y volver a abrir → form limpio, sin preview stale

- [ ] **Step 3: Verificar en navegador — flujo editar**

Click en "Editar" de un alumno:
1. El modal abre con los datos pre-cargados
2. Editar nombre → "Guardar cambios" → tabla actualizada
3. Cambiar foto → previsualización inmediata → guardar → avatar actualizado
4. Quitar foto (si tiene) → avatar regresa a iniciales

- [ ] **Step 4: Commit**

```bash
git add public/index.html
git commit -m "feat: frontend — modal crear/editar persona con subida de avatar"
```

---

## Task 11: Frontend — Modal eliminar persona

**Files:**
- Modify: `public/index.html` (template — modal eliminar)

- [ ] **Step 1: Agregar modal de confirmación en el template**

Después del modal crear/editar, agregar:

```html
<!-- ══ MODAL ELIMINAR PERSONA ══ -->
<div v-if="deleteModal" class="modal-overlay" @click.self="closeDeleteModal">
  <div class="modal" style="width:420px">
    <div class="modal-head">
      <div>
        <div class="modal-title" style="color:var(--terra)">Eliminar persona</div>
        <div class="modal-subtitle">Esta acción no se puede deshacer</div>
      </div>
      <button class="modal-close" @click="closeDeleteModal">
        <span v-html="icons.x"></span>
      </button>
    </div>
    <div class="divider"></div>
    <div class="modal-body" v-if="deleteTarget">
      <div class="saldo-info warn">
        <span v-html="icons.alertCircle"></span>
        <span v-if="deleteTarget.txCount > 0">
          Vas a eliminar a <strong>{{ deleteTarget.name }}</strong>.
          Esta acción eliminará también sus <strong>{{ deleteTarget.txCount }} transacciones</strong> y no se puede deshacer.
        </span>
        <span v-else>
          Vas a eliminar a <strong>{{ deleteTarget.name }}</strong>.
          Esta persona no tiene transacciones registradas. Esta acción no se puede deshacer.
        </span>
      </div>
    </div>
    <div class="modal-footer">
      <button class="btn btn-secondary" @click="closeDeleteModal" :disabled="deleteLoading">Cancelar</button>
      <button class="btn" style="background:var(--terra);color:#fff;padding:0 22px;height:48px;border-radius:var(--radius-btn);font-size:14px;"
              @click="confirmDelete" :disabled="deleteLoading">
        {{ deleteLoading ? 'Eliminando...' : 'Eliminar' }}
      </button>
    </div>
  </div>
</div>
```

- [ ] **Step 2: Verificar en navegador — flujo eliminar**

Click en "Eliminar" de un alumno sin transacciones:
1. Modal aparece instantáneamente con txCount=0 (se carga async)
2. Mensaje correcto: "no tiene transacciones registradas"
3. Confirmar → alumno desaparece de la tabla, toast de éxito

Click en "Eliminar" de un alumno con transacciones:
1. Modal aparece con conteo de transacciones (después del fetch)
2. Mensaje correcto con el número de transacciones
3. Confirmar → alumno eliminado, toast de éxito

- [ ] **Step 3: Commit**

```bash
git add public/index.html
git commit -m "feat: frontend — modal confirmación eliminar persona con conteo de transacciones"
```

---

## Task 12: Frontend — Actualizar avatares en vista "Administrar"

**Files:**
- Modify: `public/index.html` (template — vista Administrar)

- [ ] **Step 1: Localizar el student-avatar en la vista Administrar**

En el template, dentro de la vista Administrar (el `table-body` de students), buscar el elemento con clase `student-avatar`. Actualmente luce así:

```html
<div class="student-avatar" :style="{ background: avatarColor(s.name)[0] }">
  {{ getInitials(s.name) }}
</div>
```

Reemplazarlo por:

```html
<div class="student-avatar" :style="{ background: avatarColor(s.name)[0] }">
  <img v-if="s.avatar_path" :src="s.avatar_path"
       style="width:100%;height:100%;border-radius:50%;object-fit:cover;" :alt="s.name" />
  <span v-else :style="{ color: avatarColor(s.name)[1] }">{{ getInitials(s.name) }}</span>
</div>
```

- [ ] **Step 2: Verificar en navegador**

Ir a la vista "Administrar". Verificar:
- Los alumnos que tienen `avatar_path` muestran su foto
- Los que no tienen avatar muestran las iniciales como antes
- No hay regresión en el layout de la tabla

- [ ] **Step 3: Commit**

```bash
git add public/index.html
git commit -m "feat: frontend — avatares reales en vista Administrar con fallback a iniciales"
```

---

## Task 13: Verificación integral final

- [ ] **Step 1: Smoke test completo en navegador**

Arrancar servidor y ejecutar el flujo completo:

1. Ir a `/admin` → Login
2. **Vista Personas:**
   - Crear una persona con nombre, apodo, número de lista y foto → aparece en tabla
   - Crear otra persona sin apodo ni foto → aparece con `—` en apodo y avatar de iniciales
   - Intentar crear con nombre vacío → error en modal
   - Intentar asignar el mismo número de lista → error 409
   - Editar persona → cambiar nombre + agregar foto → verificar actualización
   - Quitar foto → avatar vuelve a iniciales
   - Eliminar persona sin transacciones → confirmación correcta → eliminada
   - Eliminar persona con transacciones → conteo correcto → eliminada con sus transacciones
3. **Vista Administrar:**
   - Las personas creadas aparecen con sus avatares
   - Abono a una persona → funciona igual que antes (sin regresión)
   - Historial → funciona igual que antes
4. **Tablero Público:** funciona sin cambios

- [ ] **Step 2: Verificar que public/uploads/ no tiene archivos huérfanos**

Después de quitar/eliminar imágenes, verificar que los archivos se borran del disco:

```bash
ls -la /home/pruebas/posada-ahorro/public/uploads/
```

- [ ] **Step 3: Commit final si hay cambios pendientes**

```bash
git status
# Si hay archivos sin commitear:
git add .
git commit -m "fix: ajustes finales post smoke-test"
```
