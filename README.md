# Plan-Z

Aplicación móvil con Expo SDK 58, React Native, Expo Router y TypeScript.
Funciona online: Django guarda actividades, recurrencias, palomitas, historial y
post-its del tablero. La app no lee ni guarda esos datos en SQLite o localStorage.

## Ejecutar en desarrollo

Se requieren Node.js 22.13 o posterior, npm y el backend Django.

En una terminal dentro de `Plan-Z-backend`:

```powershell
.\venv\Scripts\python.exe manage.py migrate
.\venv\Scripts\python.exe manage.py runserver 0.0.0.0:8000
```

En otra terminal dentro de `Plan-Z`:

```sh
npm ci
npm run start:local -- --clear
```

Abre el QR en un celular con Expo Go compatible con SDK 58. Computadora y celular
necesitan estar en la misma red para usar el backend local.

`start:local` usa actualmente `http://192.168.1.74:8000`. Si cambia la IPv4 Wi-Fi,
actualiza ese valor en `package.json` y `ALLOWED_HOSTS` en el `.env` del backend.
Reinicia Django y Expo. El inicio mediante `runserver` vuelve a cargar el `.env`
local para no heredar valores antiguos del recargador.

## Backend remoto

```sh
npm run start:remoto
```

Usa `https://inventarioqr307.pythonanywhere.com`. Antes de usarlo, desplegar la API
actual, ejecutar sus migraciones y recargar la aplicación web de PythonAnywhere.
El backend remoto anterior no contiene necesariamente `/api/health/`, `/api/agenda/`
ni `/api/tablero/`: la pantalla de conexión bloquea el uso si no están disponibles.

`npm start` toma `EXPO_PUBLIC_API_URL` del entorno o de una única asignación en `.env`:

```dotenv
EXPO_PUBLIC_API_URL=http://192.168.1.74:8000
```

Las variables `EXPO_PUBLIC_` son públicas: aquí solo va la URL, nunca claves del servidor.

Puedes copiar `.env.example` a `.env` para configurar la URL. `.env` y sus variantes
locales se excluyen de Git; la plantilla se conserva sin secretos. Las versiones
de producción rechazan HTTP antes de enviar peticiones. HTTP solo se permite
durante el desarrollo; las compilaciones de producción necesitan una URL HTTPS.

## Comportamiento online

- La app comprueba el estado de red y `/api/health/` al abrir, reconectar y regresar
  del segundo plano. También comprueba el servidor periódicamente mientras está activa.
- La pérdida de red o disponibilidad del servidor bloquea las pantallas con opción
  de reintento. Los fallos de red no borran las credenciales.
- Actividades e historial se consultan por la semana visible. Al regresar a una
  pestaña, cambiar semana, deslizar para actualizar o recuperar conexión se consultan
  de nuevo. Una escritura confirmada invalida la consulta.
- No hay cola offline ni reenvío automático de cambios pendientes. Los formularios
  abiertos conservan su borrador únicamente en memoria durante la sesión de la app.
- Los datos locales anteriores ya no se consultan ni se importan. Las bases antiguas
  que pudiera conservar una instalación previa quedan sin uso; no se transfieren.
- SecureStore conserva únicamente la sesión móvil. La API renueva los tokens y
  revoca el refresh al cerrar sesión. Ver el [contrato de autenticación](../Plan-Z-backend/AUTH_API.md).

## Actividades e historial

Se pueden crear, editar, archivar y completar actividades desde Inicio y Calendario.
Las categorías son Personal, Escuela y Trabajo. La fecha usa `YYYY-MM-DD`, la hora
`HH:mm` y cada actividad conserva su zona horaria IANA.

Django calcula las repeticiones diaria, semanal, mensual y anual. Los días que no
existen, como el 31 de febrero, se omiten. Las palomitas se guardan por actividad y
fecha; no se permite completar fechas futuras ni actividades archivadas.

El servidor materializa los días transcurridos cuando se consulta o modifica la
agenda. Así conserva el historial aunque no se haya abierto la app durante varios
días. Editar conserva las fechas anteriores y las realizaciones de hoy; archivar
quita los pendientes de hoy y las fechas futuras sin borrar el historial.

El porcentaje semanal continúa siendo `realizadas / (realizadas + no realizadas)`.
Las pendientes de hoy/futuras y los días sin seguimiento no reducen el porcentaje.

La creación utiliza un UUID estable del formulario para evitar duplicados si el
servidor guarda pero se pierde la respuesta. Cambiar el borrador después de ese
caso puede producir un conflicto: consulta la agenda antes de volver a crearlo.

## Tablero

Los post-its guardan título, color, renglones, palomitas, posición y orden en el
servidor. Se guarda al soltar el arrastre. Los cambios de contenido esperan la
confirmación del servidor antes de cerrar el editor.

El tablero tiene una versión: si otro dispositivo lo cambió, se rechaza el guardado
obsoleto, se recarga y se avisa. No se sobrescriben silenciosamente sus cambios.
Límites de la API: 100 notas por cuenta, 50 renglones por nota, títulos de 80 y
renglones de 500 caracteres. Los post-its no tienen recordatorios ni notificaciones.

## Pendientes

Los recordatorios de actividades se guardan como preferencia; todavía no envían
notificaciones. La captura/transcripción local por voz con `expo-speech-recognition`
y el llenado automático de actividades y post-its quedan para otra fase.
No se ha incorporado ninguna librería de voz en este cambio.

## Verificar

```sh
npm run test:activities
npm run test:auth
npx expo lint
npx tsc --noEmit
npx expo export --platform android --output-dir tmp/online-export
```

El contrato online, permisos, migraciones y pasos de despliegue están en
[ONLINE_API.md](../Plan-Z-backend/ONLINE_API.md).


## Acceso a la cuenta

El inicio de sesión utiliza correo y contraseña. El nombre para mostrar puede repetirse; el correo es único sin distinguir mayúsculas. La migración usuarios.0001_email_identity del backend conserva los IDs y las actividades/notas existentes. Actualizar ambos proyectos y ejecutar migrate en el servidor antes de usar el login nuevo.
