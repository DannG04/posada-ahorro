# Cambio de Contraseña del Administrador — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Agregar un menú desplegable en la navbar del dashboard y un modal para que el admin pueda cambiar su contraseña verificando la contraseña actual.

**Architecture:** Backend: nuevo endpoint `PUT /api/auth/password` en el controlador y ruta de auth existentes. Frontend: estado Vue nuevo (dropdown + modal), modificación del bloque `.nav-user` en la navbar, y un modal nuevo reutilizando los estilos CSS existentes.

**Tech Stack:** Node.js + Express 5, better-sqlite3, bcrypt, Vue 3 (CDN, Options-API-like con `setup()`), HTML/CSS inline en `public/index.html`.

> **Nota sobre tests:** El proyecto no tiene framework de testing instalado. Las verificaciones se hacen con `curl` contra el servidor en ejecución. Asegúrate de que el servidor esté corriendo con `npm run dev` o `node server.js` antes de ejecutar los comandos de verificación.

---

## Archivos modificados

| Archivo | Tipo | Cambio |
|---|---|---|
| `src/controllers/authController.js` | Modify | Agregar función `changePassword(db)` + actualizar `module.exports` |
| `src/routes/auth.js` | Modify | Agregar `PUT /password` + actualizar destructuring del import |
| `public/index.html` | Modify | Estado Vue + dropdown navbar + modal cambio de contraseña |

---

## Task 1: Endpoint backend `PUT /api/auth/password`

**Files:**
- Modify: `src/controllers/authController.js`
- Modify: `src/routes/auth.js`

- [ ] **Step 1: Verificar estado actual del endpoint (debe devolver 404)**

Con el servidor corriendo:
```bash
curl -s -X PUT http://localhost:3000/api/auth/password \
  -H "Content-Type: application/json" \
  -d '{"currentPassword":"x","newPassword":"y"}' | jq .
```
Expected: respuesta HTML 404 o similar (la ruta no existe aún).

- [ ] **Step 2: Agregar la función `changePassword(db)` en `authController.js`**

En `src/controllers/authController.js`, añadir antes de la línea `module.exports`:

```js
function changePassword(db) {
  return async (req, res) => {
    try {
      const { currentPassword, newPassword } = req.body;

      if (!currentPassword || !newPassword) {
        return res.status(400).json({ success: false, message: 'Todos los campos son requeridos.' });
      }

      const cur = String(currentPassword).slice(0, 64);
      const nw  = String(newPassword).slice(0, 64);

      if (nw.length < 6 || nw.length > 64) {
        return res.status(400).json({ success: false, message: 'La nueva contraseña debe tener entre 6 y 64 caracteres.' });
      }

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
```

- [ ] **Step 3: Actualizar `module.exports` en `authController.js`**

Cambiar la última línea:
```js
// antes:
module.exports = { login, logout, me };
// después:
module.exports = { login, logout, me, changePassword };
```

- [ ] **Step 4: Registrar la ruta en `src/routes/auth.js`**

```js
// antes:
const { login, logout, me } = require('../controllers/authController');
// después:
const { login, logout, me, changePassword } = require('../controllers/authController');
```

Y agregar la ruta después de `router.get('/me', ...)`:
```js
router.put('/password', requireAuth, changePassword(db));
```

El archivo completo debe quedar así:
```js
const express = require('express');
const { login, logout, me, changePassword } = require('../controllers/authController');
const { requireAuth } = require('../middleware/auth');

function authRouter(db) {
  const router = express.Router();

  router.post('/login', login(db));
  router.post('/logout', requireAuth, logout);
  router.get('/me', requireAuth, me);
  router.put('/password', requireAuth, changePassword(db));

  return router;
}

module.exports = authRouter;
```

- [ ] **Step 5: Verificar que el endpoint responde correctamente sin sesión (debe dar 401)**

```bash
curl -s -X PUT http://localhost:3000/api/auth/password \
  -H "Content-Type: application/json" \
  -d '{"currentPassword":"test","newPassword":"nueva123"}' | jq .
```
Expected:
```json
{ "success": false, "message": "No autorizado. Inicia sesión." }
```

- [ ] **Step 6: Verificar validaciones (campos vacíos → 400)**

Primero hacer login para obtener cookie de sesión (necesaria para pasar `requireAuth`):
```bash
curl -s -c /tmp/posada_cookie.txt -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"admin123"}' | jq .

curl -s -b /tmp/posada_cookie.txt -X PUT http://localhost:3000/api/auth/password \
  -H "Content-Type: application/json" \
  -d '{}' | jq .
```
Expected (segunda llamada):
```json
{ "success": false, "message": "Todos los campos son requeridos." }
```

- [ ] **Step 7: Verificar validación de longitud mínima y máxima**

```bash
# Contraseña demasiado corta (< 6 chars)
curl -s -b /tmp/posada_cookie.txt -X PUT http://localhost:3000/api/auth/password \
  -H "Content-Type: application/json" \
  -d '{"currentPassword":"admin123","newPassword":"abc"}' | jq .
```
Expected:
```json
{ "success": false, "message": "La nueva contraseña debe tener entre 6 y 64 caracteres." }
```

- [ ] **Step 8: Verificar flujo completo — login + cambio de contraseña exitoso**

```bash
# 1. Login y guardar cookie de sesión
curl -s -c /tmp/posada_cookie.txt -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"admin123"}' | jq .

# 2. Cambiar contraseña con la sesión activa
curl -s -b /tmp/posada_cookie.txt -X PUT http://localhost:3000/api/auth/password \
  -H "Content-Type: application/json" \
  -d '{"currentPassword":"admin123","newPassword":"nueva123"}' | jq .
```
Expected paso 2:
```json
{ "success": true, "message": "Contraseña actualizada." }
```

- [ ] **Step 9: Verificar que la contraseña incorrecta devuelve 401**

```bash
curl -s -b /tmp/posada_cookie.txt -X PUT http://localhost:3000/api/auth/password \
  -H "Content-Type: application/json" \
  -d '{"currentPassword":"wrongpass","newPassword":"nueva456"}' | jq .
```
Expected:
```json
{ "success": false, "message": "Contraseña actual incorrecta." }
```

- [ ] **Step 10: Restaurar contraseña original para no romper el sistema**

```bash
curl -s -b /tmp/posada_cookie.txt -X PUT http://localhost:3000/api/auth/password \
  -H "Content-Type: application/json" \
  -d '{"currentPassword":"nueva123","newPassword":"admin123"}' | jq .
```
Expected:
```json
{ "success": true, "message": "Contraseña actualizada." }
```

- [ ] **Step 11: Commit**

```bash
git add src/controllers/authController.js src/routes/auth.js
git commit -m "feat: endpoint PUT /api/auth/password para cambio de contraseña"
```

---

## Task 2: Frontend — Estado Vue y funciones

**Files:**
- Modify: `public/index.html`

Esta tarea agrega el estado Vue y las funciones JS. No toca el template aún.

- [ ] **Step 1: Agregar las refs nuevas en el bloque `setup()`**

En `public/index.html`, dentro de `setup()`, después de la declaración de `const toasts = ref([]);` (aprox. línea 395), agregar:

```js
// Dropdown de usuario en navbar
const userMenuOpen = ref(false);

// Modal cambio de contraseña
const pwModal = ref(false);
const pwCurrent = ref('');
const pwNew = ref('');
const pwConfirm = ref('');
const pwLoading = ref(false);
const pwError = ref('');
```

- [ ] **Step 2: Agregar el listener click-outside para el dropdown**

Dentro de `onMounted()`, al final del bloque (antes del cierre `}`), agregar:

```js
document.addEventListener('click', () => { userMenuOpen.value = false; });
```

- [ ] **Step 3: Agregar las funciones `openPwModal`, `closePwModal` y `submitPw`**

Después de la función `closeDeleteModal()` (aprox. línea 780), agregar:

```js
// ── Cambio de contraseña ──
function openPwModal() {
  pwCurrent.value = ''; pwNew.value = ''; pwConfirm.value = '';
  pwError.value = ''; pwLoading.value = false;
  userMenuOpen.value = false;
  pwModal.value = true;
}

function closePwModal() {
  pwModal.value = false;
  pwCurrent.value = ''; pwNew.value = ''; pwConfirm.value = '';
  pwError.value = ''; pwLoading.value = false;
}

async function submitPw() {
  pwError.value = '';
  if (!pwCurrent.value || !pwNew.value || !pwConfirm.value) {
    pwError.value = 'Todos los campos son requeridos.'; return;
  }
  if (pwNew.value !== pwConfirm.value) {
    pwError.value = 'Las contraseñas nuevas no coinciden.'; return;
  }
  if (pwNew.value.length < 6 || pwNew.value.length > 64) {
    pwError.value = 'La nueva contraseña debe tener entre 6 y 64 caracteres.'; return;
  }
  pwLoading.value = true;
  try {
    await api.put('/auth/password', { currentPassword: pwCurrent.value, newPassword: pwNew.value });
    closePwModal();
    toast('Contraseña actualizada.');
  } catch (e) {
    const msg = e.response?.data?.message || 'Error al cambiar contraseña.';
    if (e.response?.status === 401 && msg.includes('No autorizado')) {
      doLogout();
    } else {
      pwError.value = msg;
    }
  } finally {
    pwLoading.value = false;
  }
}
```

- [ ] **Step 4: Exponer las nuevas refs y funciones en el `return` del setup**

Buscar el bloque `return { ... }` (aprox. línea 809) y agregar al final, antes del cierre `}`:

```js
userMenuOpen,
pwModal, pwCurrent, pwNew, pwConfirm, pwLoading, pwError,
openPwModal, closePwModal, submitPw,
```

- [ ] **Step 5: Verificar que el servidor arranca sin errores JS**

Reiniciar el servidor y abrir la consola del navegador en `http://localhost:3000/admin`. No debe haber errores de JavaScript en la consola.

- [ ] **Step 6: Commit**

```bash
git add public/index.html
git commit -m "feat: estado Vue y funciones para cambio de contraseña"
```

---

## Task 3: Frontend — Dropdown de usuario en navbar

**Files:**
- Modify: `public/index.html` (template + css)

- [ ] **Step 1: Agregar estilos CSS para el dropdown**

En el bloque `<style>`, al final (antes de `</style>`), agregar:

```css
/* ── User dropdown ── */
.nav-user-wrap { position: relative; }
.nav-user-btn { display: flex; align-items: center; gap: 8px; cursor: pointer; padding: 4px 8px; border-radius: var(--radius-btn); transition: background .15s; }
.nav-user-btn:hover { background: var(--bg); }
.nav-dropdown {
  position: absolute; top: calc(100% + 8px); right: 0;
  background: var(--card); border: 1px solid var(--border);
  border-radius: var(--radius-card); box-shadow: 0 8px 30px rgba(0,0,0,.1);
  min-width: 180px; overflow: hidden; z-index: 300;
}
.nav-dropdown-item {
  display: flex; align-items: center; gap: 10px;
  padding: 12px 16px; font-size: 13px; font-weight: 500;
  cursor: pointer; border: none; background: transparent;
  width: 100%; text-align: left; font-family: inherit;
  color: var(--text-secondary); transition: background .1s;
}
.nav-dropdown-item:hover { background: var(--bg); }
.nav-dropdown-item svg { width: 14px; height: 14px; flex-shrink: 0; }
.nav-dropdown-divider { height: 1px; background: var(--border); }
.nav-dropdown-item.danger { color: var(--terra); }
```

- [ ] **Step 2: Reemplazar el bloque `.nav-user` + botón logout en el template**

Buscar en el template el bloque:
```html
          <div class="nav-user">
            <div class="nav-avatar">A</div>
            <span class="nav-username">{{ username }}</span>
          </div>
          <button class="btn-logout" @click="doLogout">
            <span v-html="icons.logOut"></span> Salir
          </button>
```

Reemplazarlo con:
```html
          <div class="nav-user-wrap" @click.stop="userMenuOpen = !userMenuOpen">
            <div class="nav-user-btn">
              <div class="nav-avatar">A</div>
              <span class="nav-username">{{ username }}</span>
            </div>
            <div v-if="userMenuOpen" class="nav-dropdown" @click.stop>
              <button class="nav-dropdown-item" @click="openPwModal">
                <span v-html="icons.lock"></span> Cambiar contraseña
              </button>
              <div class="nav-dropdown-divider"></div>
              <button class="nav-dropdown-item danger" @click="doLogout">
                <span v-html="icons.logOut"></span> Salir
              </button>
            </div>
          </div>
```

- [ ] **Step 3: Verificar el dropdown en el navegador**

1. Iniciar sesión en `http://localhost:3000/admin`
2. Hacer clic en el avatar/nombre de usuario → debe aparecer el dropdown con "Cambiar contraseña" y "Salir"
3. Hacer clic fuera del dropdown → debe cerrarse
4. Hacer clic en "Salir" → debe cerrar la sesión

- [ ] **Step 4: Commit**

```bash
git add public/index.html
git commit -m "feat: dropdown de usuario en navbar con opción cambiar contraseña"
```

---

## Task 4: Frontend — Modal de cambio de contraseña

**Files:**
- Modify: `public/index.html` (template)

- [ ] **Step 1: Agregar el modal en el template**

En el template, después del modal de eliminar persona (buscar `<!-- Modal eliminar persona -->` o el último `</div>` que cierra un `v-if="deleteModal"`), agregar:

```html
    <!-- Modal cambio de contraseña -->
    <div v-if="pwModal" class="modal-overlay" @click.self="closePwModal">
      <div class="modal">
        <div class="modal-head">
          <div>
            <div class="modal-title">Cambiar contraseña</div>
            <div class="modal-subtitle">Cuenta: {{ username }}</div>
          </div>
          <button class="modal-close" @click="closePwModal">
            <span v-html="icons.x"></span>
          </button>
        </div>
        <hr class="divider" />
        <div class="modal-body">
          <div>
            <label class="field-label">Contraseña actual</label>
            <div class="field-input">
              <span v-html="icons.lock"></span>
              <input v-model="pwCurrent" type="password" placeholder="••••••••"
                     autocomplete="current-password" />
            </div>
          </div>
          <div>
            <label class="field-label">Nueva contraseña</label>
            <div class="field-input">
              <span v-html="icons.lock"></span>
              <input v-model="pwNew" type="password" placeholder="Mínimo 6 caracteres"
                     autocomplete="new-password" />
            </div>
          </div>
          <div>
            <label class="field-label">Confirmar nueva contraseña</label>
            <div class="field-input">
              <span v-html="icons.lock"></span>
              <input v-model="pwConfirm" type="password" placeholder="Repite la nueva contraseña"
                     autocomplete="new-password" />
            </div>
          </div>
          <div v-if="pwError" class="login-error">{{ pwError }}</div>
        </div>
        <div class="modal-footer">
          <button class="btn btn-secondary" @click="closePwModal" style="flex:1">Cancelar</button>
          <button class="btn btn-primary" @click="submitPw" :disabled="pwLoading" style="flex:1;justify-content:center">
            {{ pwLoading ? 'Guardando...' : 'Guardar' }}
          </button>
        </div>
      </div>
    </div>
```

- [ ] **Step 2: Verificar apertura del modal desde el dropdown**

1. Login en `http://localhost:3000/admin`
2. Clic en avatar → dropdown aparece
3. Clic en "Cambiar contraseña" → modal se abre con los 3 campos vacíos y subtítulo "Cuenta: admin"
4. Clic en "Cancelar" → modal se cierra
5. Clic fuera del modal (en el overlay) → modal se cierra

- [ ] **Step 3: Verificar validaciones frontend**

1. Abrir el modal y hacer clic en "Guardar" sin llenar nada → error: "Todos los campos son requeridos."
2. Llenar los tres campos con nueva contraseña "abc" (< 6 chars) → error de longitud
3. Poner nueva = "nueva123" y confirmar = "diferente" → error "no coinciden"
4. Verificar que ninguno de estos casos hace llamada al servidor (inspeccionar Network en DevTools — no debe aparecer una petición PUT)

- [ ] **Step 4: Verificar flujo exitoso completo**

1. Abrir el modal
2. Contraseña actual: `admin123` (o la contraseña real), nueva: `admin456`, confirmación: `admin456`
3. Clic "Guardar" → botón dice "Guardando..." brevemente → modal se cierra → toast "Contraseña actualizada."
4. Hacer logout y volver a hacer login con la nueva contraseña `admin456` → debe funcionar
5. Cambiar la contraseña de vuelta a `admin123` para no dejar el sistema con una contraseña de prueba

- [ ] **Step 5: Verificar error de contraseña actual incorrecta**

1. Abrir el modal
2. Contraseña actual: `wrongpassword`, nueva: `admin999`, confirmación: `admin999`
3. Clic "Guardar" → debe mostrar error inline "Contraseña actual incorrecta." dentro del modal (el modal NO se cierra)

- [ ] **Step 6: Commit**

```bash
git add public/index.html
git commit -m "feat: modal cambio de contraseña con validaciones y flujo completo"
```

---

## Verificación final

- [ ] **Smoke test completo**

Con el servidor corriendo, recorrer el flujo completo una vez más desde cero:
1. Login
2. Abrir dropdown → clic "Cambiar contraseña"
3. Cambiar contraseña exitosamente
4. Hacer logout
5. Login con nueva contraseña → debe funcionar
6. Restaurar contraseña original

- [ ] **Verificar que el botón "Salir" del dropdown funciona**

Desde el dashboard, abrir el dropdown y hacer clic en "Salir" → debe regresar a la pantalla de login.

- [ ] **Verificar que no hay regresiones en el resto de la app**

Navegar por Administrar, Personas y Tablero Público — todo debe funcionar igual que antes.
