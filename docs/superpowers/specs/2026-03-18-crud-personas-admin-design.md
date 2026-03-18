# Spec: CRUD de Personas en Panel de Administrador

**Fecha:** 2026-03-18
**Proyecto:** Posada Ahorro — Informática UNSIS
**Stack:** Vue 3 (CDN, SPA en un solo `index.html`) + Express.js + better-sqlite3 (SQLite)

---

## Contexto

El sistema ya tiene una tabla `students` con `id`, `name`, `balance_total`, `created_at`. El panel admin lista los alumnos con búsqueda, modal de abono e historial de transacciones, pero **no permite crear, editar ni eliminar personas**. Este spec define el CRUD completo con campos adicionales y subida de imagen de perfil.

---

## Alcance

1. Migración de BD para nuevos campos en `students`
2. Nuevos endpoints REST (crear, editar, eliminar, subir/quitar avatar)
3. Nueva pestaña "Personas" en el panel admin con tabla CRUD
4. Modales de crear/editar y de confirmación de eliminación
5. Actualización de avatares en la vista "Administrar" existente

---

## 1. Base de Datos

### Migración (`src/initDb.js`)

Agregar columnas a `students` usando `ALTER TABLE ... ADD COLUMN` envuelto en un bloque try/catch **por columna** para no fallar si ya existen (SQLite no soporta `IF NOT EXISTS` en `ALTER TABLE`):

```sql
ALTER TABLE students ADD COLUMN nickname TEXT;
ALTER TABLE students ADD COLUMN list_number INTEGER;
ALTER TABLE students ADD COLUMN avatar_path TEXT;
```

Los tres campos son opcionales (nullable). `list_number` debe ser único entre los registros que lo tengan — restricción aplicada en el backend (no con constraint de BD) porque SQLite trata múltiples NULLs como distintos en UNIQUE, pero aquí queremos que NULL no participe en la verificación de unicidad.

**Nota sobre FK y eliminación:** La tabla `transactions` tiene `FOREIGN KEY (student_id) REFERENCES students(id)` sin `ON DELETE CASCADE`, y `foreign_keys = ON` está activo. Por ello, el DELETE de un alumno **debe** eliminar primero sus transacciones y luego al alumno (en ese orden), en una transacción SQLite. Invertir el orden produce error de FK.

---

## 2. Backend

### Dependencia nueva

- `multer` — manejo de subida de archivos multipart/form-data

### Directorio de uploads y `avatar_path`

`public/uploads/` es servido automáticamente por el `express.static('public')` existente.

Al arrancar el servidor, crear el directorio si no existe en `server.js`:
```js
const fs = require('fs');
const path = require('path');
fs.mkdirSync(path.join(__dirname, 'public', 'uploads'), { recursive: true });
```
(Usar `path.join(__dirname, ...)` siempre, no rutas relativas, para independencia del `cwd`.)

**Formato de `avatar_path` en BD:** Se almacena como `/uploads/avatar-{studentId}-{Date.now()}.{ext}` (con barra inicial). Esto permite usarlo directamente como `src` en el navegador sin transformación.

**Fórmula para eliminar el archivo desde el backend:**
```js
const filePath = path.join(__dirname, '..', 'public', avatar_path);
// o desde server.js: path.join(__dirname, 'public', avatar_path)
fs.unlink(filePath, err => { /* ignorar si no existe */ });
```

### Endpoints nuevos

Todos los endpoints requieren autenticación (`requireAuth` middleware existente).

#### Estudiantes

| Método | Ruta | Descripción |
|--------|------|-------------|
| `POST` | `/api/students` | Crear persona |
| `PUT` | `/api/students/:id` | Editar nombre, apodo, número de lista |
| `DELETE` | `/api/students/:id` | Eliminar persona, transacciones y avatar |

**POST `/api/students`**
- Body: `{ name: string, nickname?: string, list_number?: number|null }`
- Valida:
  - `name` no vacío
  - `list_number`: solo enteros positivos ≥ 1; si viene como `""`, `null` o ausente → guardar como `NULL`
  - Si tiene valor, verificar unicidad: `SELECT id FROM students WHERE list_number = ?`
- Responde: `{ success: true, data: { id, name, nickname, list_number, balance_total, avatar_path } }`
- Error unicidad: HTTP 409

**PUT `/api/students/:id`**
- Body: `{ name?: string, nickname?: string, list_number?: number|null }`
- `avatar_path` **no debe incluirse ni modificarse** en este endpoint; el avatar se gestiona exclusivamente con `POST/DELETE /api/students/:id/avatar`
- Valida:
  - `name` no vacío si se envía
  - `list_number`: mismas reglas que en POST; unicidad excluyendo el propio registro: `SELECT id FROM students WHERE list_number = ? AND id != ?`
- Responde: registro actualizado completo (todos los campos incluidos `avatar_path`)

**DELETE `/api/students/:id`**
- Implementación con `db.transaction()` para atomicidad en BD:
  ```js
  const deleteFn = db.transaction((id) => {
    const count = db.prepare('SELECT COUNT(*) as n FROM transactions WHERE student_id = ?').get(id).n;
    db.prepare('DELETE FROM transactions WHERE student_id = ?').run(id);
    db.prepare('DELETE FROM students WHERE id = ?').run(id);
    return count;
  });
  const deletedTransactions = deleteFn(id);
  // FUERA de la transacción SQLite, después del commit:
  if (student.avatar_path) fs.unlink(path.join(__dirname, 'public', student.avatar_path), () => {});
  ```
- Responde: `{ success: true, data: { deletedTransactions: number } }`

#### Avatar

| Método | Ruta | Descripción |
|--------|------|-------------|
| `POST` | `/api/students/:id/avatar` | Subir/reemplazar imagen de perfil |
| `DELETE` | `/api/students/:id/avatar` | Quitar imagen de perfil |

**POST `/api/students/:id/avatar`**
- Multipart field: `avatar` (archivo)
- Límite: 2 MB
- Validación: `file.mimetype.startsWith('image/')` + extensión en lista blanca (`jpg`, `jpeg`, `png`, `gif`, `webp`). Nota: validación de MIME confiable para uso interno admin.
- Si ya existe `avatar_path`, borrar el archivo anterior (fórmula de path indicada arriba)
- Guardar en `path.join(__dirname, 'public', 'uploads', filename)`
- `avatar_path` en BD: `/uploads/{filename}`
- Responde: `{ success: true, data: { avatar_path: string } }`

**DELETE `/api/students/:id/avatar`**
- Borra archivo de disco si existe
- Pone `avatar_path = NULL` en BD
- Responde: `{ success: true }`

### Actualización de `getAll` y `getOne`

Las funciones existentes seleccionan solo `id, name, balance_total`. **Deben actualizarse** para incluir los nuevos campos:

```sql
-- getAll
SELECT id, name, nickname, list_number, balance_total, avatar_path FROM students ORDER BY name ASC
-- getOne
SELECT id, name, nickname, list_number, balance_total, avatar_path FROM students WHERE id = ?
```

### Archivos a modificar/crear

| Archivo | Cambio |
|---------|--------|
| `src/initDb.js` | Migración: 3 columnas nuevas en `students` |
| `src/controllers/studentsController.js` | Actualizar `getAll` y `getOne`; agregar 5 funciones: `create`, `update`, `remove`, `uploadAvatar`, `removeAvatar` |
| `src/routes/students.js` | +5 rutas nuevas + configuración multer |
| `server.js` | `fs.mkdirSync` con path absoluto para `public/uploads/` |
| `public/index.html` | Nueva tab, nueva vista, 2 modales, actualizar avatares |
| `package.json` | Agregar `multer` |

---

## 3. Frontend (`public/index.html`)

### Nueva pestaña en navbar

El navbar del dashboard tiene actualmente tres elementos en `nav-tabs`: "Administrar" (hardcoded `active`, sin `@click`) y "Tablero Público". Se reemplaza el tab "Administrar" por dos tabs dinámicos, manteniendo "Tablero Público" intacto:

```
[Administrar] [Personas] [Tablero Público]
```

- **"Administrar"** → `adminView = 'students'` (vista existente: tabla de alumnos con abonos/historial, sin cambios en su contenido)
- **"Personas"** → `adminView = 'personas'` (nueva vista CRUD)
- **"Tablero Público"** → sin cambios, `@click="switchToPublic"` como antes

Clases activas con binding dinámico:
```html
:class="['nav-tab', adminView === 'students' ? 'active' : '']"
:class="['nav-tab', adminView === 'personas' ? 'active' : '']"
```

### Estado Vue nuevo

```js
const adminView = ref('students'); // 'students' | 'personas'

// CRUD personas
const personasModal = ref(false);       // modal crear/editar
const personaEditing = ref(null);       // null = crear, objeto = editar
const personaForm = ref({ name:'', nickname:'', list_number:'' });
const personaAvatarFile = ref(null);    // File a subir
const personaAvatarPreview = ref('');   // data URL para previsualizar
const personaLoading = ref(false);
const personaError = ref('');
const personasSearch = ref('');         // buscador independiente de la vista personas

// Eliminar
const deleteModal = ref(false);
const deleteTarget = ref(null);         // { id, name, txCount }
const deleteLoading = ref(false);
```

`personasSearch` es un `ref` separado del `searchQuery` existente (que pertenece a la vista "Administrar"), para no mezclar estados.

El `filteredStudents` computed existente se mantiene igual. Se agrega:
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
(Mismo patrón que `filteredStudents`: case-insensitive substring.)

### Vista "Gestión de Personas"

- Tabla con columnas: **#** (list_number o `—`), **Avatar**, **Nombre**, **Apodo**, **Saldo**, **Acciones**
- Buscador vinculado a `personasSearch`
- Botón "Nueva Persona" abre `personasModal` en modo crear

### Modal Crear/Editar

- Título: "Nueva Persona" (si `personaEditing === null`) o "Editar Persona"
- Campos:
  - Nombre (input text, requerido)
  - Apodo (input text, opcional)
  - Número de lista (input number min=1, opcional)
  - Zona de imagen:
    - Si hay `personaAvatarPreview`: muestra la previsualización del archivo seleccionado
    - Si no hay preview pero el alumno editado tiene `avatar_path`: muestra `<img :src="personaEditing.avatar_path">` + botón "Quitar" (llama `DELETE /api/students/:id/avatar`, luego limpia `personaEditing.avatar_path`)
    - Botón "Cambiar foto" / "Agregar foto" que abre file picker (`<input type="file" accept="image/*">`)
    - Al seleccionar un archivo: leer con `FileReader` y actualizar `personaAvatarPreview`
- Al cerrar/cancelar el modal: resetear `personaAvatarFile = null`, `personaAvatarPreview = ''`, `personaForm = { name:'', nickname:'', list_number:'' }`, `personaEditing = null`, `personaError = ''`
- Flujo al guardar:
  1. `POST /api/students` o `PUT /api/students/:id`
  2. Si hay `personaAvatarFile`, hacer `POST /api/students/:id/avatar` con el archivo
  3. Si la subida de avatar falla: el alumno ya fue creado/editado; mostrar toast de advertencia "Persona guardada pero la imagen no se pudo subir" (no revertir la operación principal)
  4. Actualizar `students.value` con el registro devuelto, cerrar modal, mostrar toast de éxito

### Modal Eliminar

- Abrir modal: llamar `GET /api/transactions/student/:id` para obtener `txCount = data.data.length` (total de movimientos). Este valor es el **canónico para el modal de confirmación**. El `deletedTransactions` en la respuesta del DELETE es redundante (se puede usar para el toast post-eliminación o ignorar; se elige usarlo en el toast: "Eliminado. X transacciones borradas.").
- Mensaje en modal: "Vas a eliminar a **[nombre]**. Esta acción eliminará también sus **X transacciones** y no se puede deshacer."
- Si `txCount === 0`: "Esta persona no tiene transacciones registradas. Esta acción no se puede deshacer."
- Botones: Cancelar (gris) / Eliminar (rojo, `--terra`)
- Al confirmar: `DELETE /api/students/:id`, remover de `students.value`, cerrar modal, toast de éxito

### Actualización de avatares en vista "Administrar"

El `student-avatar` en la vista existente se actualiza para mostrar `<img>` si `avatar_path` existe, con fallback a las iniciales:

```html
<div class="student-avatar" :style="{ background: avatarColor(s.name)[0] }">
  <img v-if="s.avatar_path" :src="s.avatar_path" style="width:100%;height:100%;border-radius:50%;object-fit:cover;" />
  <span v-else :style="{ color: avatarColor(s.name)[1] }">{{ getInitials(s.name) }}</span>
</div>
```

---

## 4. Flujos de error

| Escenario | Comportamiento |
|-----------|---------------|
| Nombre vacío al crear/editar | Validación client-side, `personaError` en el modal |
| Número de lista < 1 o no entero | Validación client-side, `personaError` en el modal |
| Número de lista duplicado | Backend responde 409, se muestra en `personaError` del modal |
| Archivo > 2MB o tipo no permitido | Multer rechaza, toast de error |
| Fallo en subida de avatar tras crear alumno | Toast de advertencia; el alumno queda creado sin avatar |
| Eliminar persona con transacciones | Modal de confirmación con conteo; el admin confirma |
| Error de red genérico | Toast rojo con el mensaje del servidor |
| Stale preview al reabrir modal | Al cerrar/cancelar siempre se resetean `personaAvatarFile` y `personaAvatarPreview` |

---

## 5. Limitaciones conocidas y aceptadas

- **Imágenes sin autenticación:** Los archivos en `/uploads/` son servidos por `express.static` sin verificar sesión. Cualquier persona con la URL directa puede ver las fotos. Aceptable para una herramienta interna de un solo administrador.
- **Validación de imagen:** Solo por MIME type (declarado por cliente) y extensión. No se verifica el contenido (magic bytes).

---

## 6. Archivos afectados (resumen)

| Archivo | Cambio |
|---------|--------|
| `src/initDb.js` | Migración: 3 columnas nuevas en `students` |
| `src/controllers/studentsController.js` | Actualizar `getAll`/`getOne`; +5 funciones nuevas |
| `src/routes/students.js` | +5 rutas nuevas + configuración multer |
| `server.js` | `fs.mkdirSync` con path absoluto para `public/uploads/` |
| `public/index.html` | Nueva tab (3 tabs total), nueva vista, 2 modales, actualizar avatares, `filteredPersonas`, `personasSearch` |
| `package.json` | Agregar `multer` |

---

## 7. Fuera de alcance

- Paginación de la lista de personas
- Roles de usuario (ya solo hay un admin)
- Exportación de datos
- Autenticación para servir imágenes de perfil
- Validación de imagen por contenido (magic bytes)
