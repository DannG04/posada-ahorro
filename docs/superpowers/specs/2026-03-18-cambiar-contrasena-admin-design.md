# Diseño: Cambio de Contraseña del Administrador

**Fecha:** 2026-03-18
**Proyecto:** Posada Ahorro — Informática UNSIS
**Estado:** Aprobado

---

## Contexto

El sistema actualmente no permite cambiar la contraseña de la cuenta de administrador desde la interfaz. El único mecanismo de cambio sería directo en la base de datos. Se necesita una forma segura y accesible desde el dashboard.

---

## Decisiones de diseño

- **Ubicación UI:** Menú desplegable en la navbar, al hacer clic en el bloque de usuario (avatar + nombre).
- **Formulario:** Modal independiente — patrón ya establecido en el proyecto.
- **Seguridad:** El formulario exige la contraseña actual antes de aceptar la nueva (verificación con bcrypt).

---

## Backend

### Endpoint: `PUT /api/auth/password`

- **Middleware:** `requireAuth` (sesión activa requerida)
- **Body:** `{ currentPassword: string, newPassword: string }`
- **Validaciones (en orden):**
  1. Ambos campos presentes y no vacíos
  2. Longitud de `newPassword`: mínimo 6, máximo 64 caracteres (bcrypt trunca silenciosamente a 72 bytes; 64 es un límite práctico seguro)
  3. `currentPassword` también se limita a 64 caracteres antes de pasarlo a `bcrypt.compare` (previene DoS por strings enormes en bcrypt)
  4. `currentPassword` verificado contra el hash en DB con `bcrypt.compare`
- **Identificación del usuario:** Se usa `req.session.userId` (entero PK) como clave del `WHERE` en el `UPDATE`:
  ```sql
  UPDATE users SET password = ? WHERE id = req.session.userId
  ```
- **Acción:** Genera nuevo hash con `bcrypt.hash(newPassword, 10)` y ejecuta el UPDATE anterior
- **Respuestas:**
  - `200 { success: true, message: 'Contraseña actualizada.' }`
  - `400` — campos faltantes, nueva contraseña fuera de rango (< 6 o > 64 chars)
  - `401` — contraseña actual incorrecta (`{ success: false, message: 'Contraseña actual incorrecta.' }`)
  - `500` — error interno

### Archivos modificados (backend)

| Archivo | Cambio |
|---|---|
| `src/controllers/authController.js` | Agregar función `changePassword(db)` y exportarla en `module.exports` |
| `src/routes/auth.js` | Agregar ruta `router.put('/password', requireAuth, changePassword(db))` después de `GET /me` |

**Nota importante:** La línea `module.exports = { login, logout, me }` en `authController.js` debe actualizarse a `module.exports = { login, logout, me, changePassword }`. El import en `auth.js` debe incluirla: `const { login, logout, me, changePassword } = require(...)`.

**Orden de rutas en `auth.js`** (para evitar confusión):
```
POST /login
POST /logout
GET  /me
PUT  /password   ← nueva, va aquí
```

---

## Frontend

### Estado Vue nuevo

```js
const userMenuOpen = ref(false)   // dropdown navbar
const pwModal = ref(false)
const pwCurrent = ref('')
const pwNew = ref('')
const pwConfirm = ref('')
const pwLoading = ref(false)
const pwError = ref('')
```

### Dropdown de usuario (navbar)

El bloque `.nav-user` (actualmente contiene avatar + nombre de usuario) se convierte en un contenedor con `@click.stop="userMenuOpen = !userMenuOpen"`. El botón "Salir" existente se elimina de su posición actual y se mueve al interior del dropdown.

El dropdown muestra:
1. **Cambiar contraseña** → llama a `openPwModal()`
2. **Salir** → llama a `doLogout()` (comportamiento existente)

**Click-outside:** Se registra un único listener persistente en `document` con una función nombrada para poder removerlo si fuera necesario. El patrón recomendado es:

```js
document.addEventListener('click', () => { userMenuOpen.value = false; });
```

El toggle del dropdown usa `@click.stop` para que el clic sobre él no se propague al document y cierre el dropdown inmediatamente después de abrirlo.

### Modal de cambio de contraseña

**`openPwModal()`** — resetea todos los campos y abre el modal:
```js
function openPwModal() {
  pwCurrent.value = ''; pwNew.value = ''; pwConfirm.value = '';
  pwError.value = ''; pwLoading.value = false;
  userMenuOpen.value = false;
  pwModal.value = true;
}
```

**`closePwModal()`** — cierra y limpia (misma limpieza que `openPwModal`):
```js
function closePwModal() {
  pwModal.value = false;
  pwCurrent.value = ''; pwNew.value = ''; pwConfirm.value = '';
  pwError.value = ''; pwLoading.value = false;
}
```

**`submitPw()`** — flujo:
1. Limpiar `pwError`
2. Validar localmente:
   - Todos los campos completos
   - `pwNew === pwConfirm` → error inline si no coinciden (sin llamada al servidor)
   - `pwNew.length >= 6` y `pwNew.length <= 64`
3. Llamar `PUT /api/auth/password` con `{ currentPassword: pwCurrent, newPassword: pwNew }`
4. **Éxito:** llamar `closePwModal()` explícitamente (limpia campos) + `toast('Contraseña actualizada.')`
5. **Error 401 "Contraseña actual incorrecta":** mostrar mensaje en `pwError` dentro del modal
6. **Error 401 "No autorizado" (sesión expirada):** llamar `doLogout()` para regresar al login (el modal se cierra implícitamente al cambiar `view`)
7. **Otros errores:** `pwError.value = e.response?.data?.message || 'Error al cambiar contraseña.'`

**UI del modal:**
- Título: "Cambiar contraseña"
- Subtítulo: `"Cuenta: {{ username }}"` — `username` es el `ref` ya existente en el setup, poblado por `checkSession()` al cargar el dashboard vía `GET /api/auth/me`
- Campo: Contraseña actual (`type="password"`, `autocomplete="current-password"`)
- Campo: Nueva contraseña (`type="password"`, `autocomplete="new-password"`)
- Campo: Confirmar nueva contraseña (`type="password"`, `autocomplete="new-password"`)
- Error inline (estilo `.login-error` ya existente), visible solo cuando `pwError` no está vacío
- Botones: "Cancelar" (`.btn-secondary`, llama `closePwModal`) + "Guardar" (`.btn-primary`, llama `submitPw`, deshabilitado si `pwLoading`)

Reutiliza estilos: `.modal`, `.modal-head`, `.modal-body`, `.modal-footer`, `.field-input`, `.field-label`, `.btn-primary`, `.btn-secondary`, `.login-error`.

### Archivos modificados (frontend)

| Archivo | Cambio |
|---|---|
| `public/index.html` | Agregar estado dropdown + modal, modificar bloque nav-user, agregar template del modal |

---

## Flujo completo

```
Admin hace clic en avatar/nombre (@ click.stop)
  → userMenuOpen = true → dropdown aparece
    → elige "Cambiar contraseña"
      → openPwModal() → modal se abre con campos vacíos
        → llena contraseña actual, nueva y confirmación
          → [validación local pasa]
            → PUT /api/auth/password
              → [200 éxito] closePwModal() + toast "Contraseña actualizada."
              → [401 contraseña incorrecta] pwError muestra mensaje
              → [401 sesión expirada] doLogout() → vista login
              → [otro error] pwError muestra mensaje genérico
```

---

## Lo que NO se implementa

- **No se invalida la sesión al cambiar la contraseña:** decisión deliberada. El contexto es un admin único en dispositivo de confianza; forzar re-login sería molesto sin beneficio práctico en este escenario.
- No se envía correo de confirmación
- No hay historial de contraseñas
- No hay indicador de fortaleza de contraseña
