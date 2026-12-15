# Guardado local

Plan-Z usa `expo-sqlite` para actividades, ocurrencias e historial. Las notas se
guardan como un documento en la misma base. La base `plan-z.db` se crea al abrir
la app y se migra con `PRAGMA user_version`.

Cada dato incluye el servidor y el usuario (`accountKey`). Los tokens y el perfil
necesario para restaurar una sesión permanecen en SecureStore. Debes entrar con
internet al menos una vez para asociar el perfil a la sesión guardada; las
sesiones de una versión anterior necesitan una conexión para completar ese paso.

Las pantallas leen de SQLite. Cada escritura local y su operación pendiente se
guardan en la misma transacción. Se reintenta al reconectar, al guardar y cada
30 segundos mientras la app está abierta y el servidor está disponible. No se
promete sincronización con la app cerrada.

Los datos pendientes sobreviven a un cierre y se mantienen separados al cambiar
de cuenta. Cerrar sesión elimina sus credenciales y el perfil local, pero conserva
los datos y pendientes de esa cuenta para cuando vuelva a entrar. Desinstalar la
app o borrar sus datos elimina la base local.

El calendario genera recurrencias offline y conserva el historial descargado o
generado localmente. El historial antiguo de otra configuración que nunca se
descargó necesita conexión. Las palomitas históricas tienen prioridad sobre la
configuración actual. Las notificaciones se programan desde los datos locales.

## Puesta en marcha

1. Actualizar Plan-Z-backend con el endpoint `/api/sync/` y ejecutar
   `python manage.py migrate`.
2. Crear un nuevo development build de la app, porque se añadió un módulo nativo:
   `npx eas-cli@latest build --profile development --platform android`.
3. Iniciar con `npx expo start --dev-client` y entrar con internet una vez.
4. Activar modo avión, crear/editar actividades, marcar palomitas y editar notas.
   Cerrar y abrir la app: todo debe seguir guardado. Quitar modo avión y comprobar
   que desaparece el aviso de cambios pendientes.

La app conserva los cambios si el backend todavía no está actualizado y muestra
un aviso. Un rechazo de validación o conflicto también conserva la operación y
muestra el motivo; no se descartan cambios silenciosamente.

El tablero conserva ambas versiones de una nota cuando dos dispositivos la
editaron a la vez. Para actividades, se aplica la última edición aceptada por el
servidor. Ver `OFFLINE_API.md` en el backend para la política completa.

## Web

Metro admite los archivos WASM de SQLite. El servidor web debe enviar
`Cross-Origin-Embedder-Policy: credentialless` y
`Cross-Origin-Opener-Policy: same-origin`. Estos encabezados están configurados
para desarrollo y Expo Hosting; otros alojamientos deben configurarlos también.
El sistema de credenciales actual usa SecureStore, por lo que la validación
funcional de esta implementación se centra en Android/iOS.

## Validación

- `npm run test:offline`: repositorio real con SQLite de Node 22.13+; persistencia,
  rollback, cuentas, historial y protección frente a respuestas antiguas.
- `npx expo lint`
- `npx tsc --noEmit`
- Backend: `python manage.py test actividades usuarios`

Las pruebas del repositorio no sustituyen una prueba en un teléfono con el nuevo
development build.
