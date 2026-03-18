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
- **Validaciones:**
  - Ambos campos presentes y no vacíos
  - `newPassword` mínimo 6 caracteres
  - `currentPassword` verificado contra el hash en DB con `bcrypt.compare`
- **Acción:** Genera nuevo hash con `bcrypt.hash(newPassword, 10)` y actualiza la columna `password` del usuario en la tabla `users`
- **Respuestas:**
  - `200 { success: true, message: 'Contraseña actualizada.' }`
  - `400` — campos faltantes o nueva contraseña muy corta
  - `401` — contraseña actual incorrecta
  - `500` — error interno

### Archivos modificados (backend)

| Archivo | Cambio |
|---|---|
| `src/controllers/authController.js` | Agregar función `changePassword(db)` |
| `src/routes/auth.js` | Agregar ruta `router.put('/password', requireAuth, changePassword(db))` |

---

## Frontend

### Dropdown de usuario (navbar)

El bloque `.nav-user` (actualmente contiene avatar + nombre de usuario + botón Salir) se convierte en un componente con estado `userMenuOpen` (ref booleano).

- Al hacer clic en el bloque avatar+nombre se abre/cierra el dropdown
- El dropdown muestra dos opciones:
  1. **Cambiar contraseña** → abre el modal de cambio
  2. **Salir** → llama a `doLogout()` (comportamiento existente)
- Se cierra al hacer clic fuera (directiva o listener `document.addEventListener('click', ...)`)
- El botón "Salir" existente en la navbar se elimina (queda solo dentro del dropdown)

### Modal de cambio de contraseña

Estado Vue nuevo:
```
pwModal: ref(false)
pwCurrent: ref('')
pwNew: ref('')
pwConfirm: ref('')
pwLoading: ref(false)
pwError: ref('')
```

Funciones:
- `openPwModal()` — resetea campos y abre el modal
- `closePwModal()` — cierra y limpia
- `submitPw()` — valida localmente, llama a `PUT /api/auth/password`, muestra toast de éxito o error inline

**Validaciones locales (antes de llamar al API):**
- Los tres campos deben estar completos
- `pwNew === pwConfirm` (si no coinciden → error inline, sin llamada al servidor)
- `pwNew.length >= 6`

**UI del modal:**
- Título: "Cambiar contraseña"
- Subtítulo: "Cuenta: `{{ username }}`"
- Campo: Contraseña actual (type=password)
- Campo: Nueva contraseña (type=password)
- Campo: Confirmar nueva contraseña (type=password)
- Error inline (estilo `.login-error` ya existente)
- Botones: "Cancelar" (`.btn-secondary`) + "Guardar" (`.btn-primary`)

Reutiliza estilos: `.modal`, `.modal-head`, `.modal-body`, `.modal-footer`, `.field-input`, `.field-label`, `.btn-primary`, `.btn-secondary`.

### Archivos modificados (frontend)

| Archivo | Cambio |
|---|---|
| `public/index.html` | Agregar estado dropdown + modal, modificar bloque nav-user, agregar template del modal |

---

## Flujo completo

```
Admin hace clic en avatar/nombre
  → dropdown aparece
    → elige "Cambiar contraseña"
      → modal se abre con campos vacíos
        → llena contraseña actual, nueva y confirmación
          → [validación local pasa]
            → PUT /api/auth/password
              → [éxito] modal cierra + toast "Contraseña actualizada."
              → [error] mensaje de error inline en el modal
```

---

## Lo que NO se implementa

- No se invalida la sesión actual al cambiar la contraseña (el admin sigue logueado)
- No se envía correo de confirmación
- No hay historial de contraseñas
- No hay indicador de fortaleza de contraseña
