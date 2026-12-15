# Plan-Z

Aplicación para Android e iOS con Expo SDK 58, React Native, Expo Router y TypeScript, usa una API de Django para guardar actividades, historial y post-its

## Preparar el proyecto

Usa Node.js 22 LTS desde la versión 22.13, npm y el backend Django

Para usar el micrófono necesitas una compilación de desarrollo de Plan Z con el módulo de reconocimiento de voz, Expo Go permite la entrada manual, pero no incluye este módulo

Instala las dependencias desde la carpeta del proyecto

```sh
npm ci
```

Para crear la compilación de desarrollo de Android en la nube

```sh
npx eas-cli@latest build --profile development --platform android
```

Instala la compilación en el teléfono, después inicia Metro y abre el proyecto desde el QR, el APK de desarrollo necesita conectarse a Metro para cargar el código

## Usar el backend local

En una terminal dentro de `Plan-Z-backend`

```powershell
.\venv\Scripts\python.exe manage.py migrate
.\venv\Scripts\python.exe manage.py runserver 0.0.0.0:8000
```

En otra terminal dentro de `Plan-Z`

```sh
npm run start:local -- --dev-client --clear
```

Computadora y teléfono deben estar en la misma red, `start:local` usa `http://192.168.1.74:8000`, si cambia la IP de la computadora actualízala en `package.json` y revisa `ALLOWED_HOSTS` en el backend

## Usar el backend remoto

```sh
npm run start:remoto -- --dev-client --clear
```

Este comando usa `https://inventarioqr307.pythonanywhere.com`, el backend debe tener desplegada la API compatible y sus migraciones, si actualizas Django en PythonAnywhere recarga también su aplicación web

La app necesita los endpoints `/api/health/`, `/api/agenda/` y `/api/tablero/`, cambiar al backend remoto no elimina la necesidad de Metro cuando usas un APK de desarrollo

También puedes configurar la URL con `EXPO_PUBLIC_API_URL` en el entorno o en `.env`, `npm start` utiliza ese valor

```dotenv
EXPO_PUBLIC_API_URL=http://192.168.1.74:8000
```

Puedes copiar `.env.example` como punto de partida, `.env` se excluye de Git, las variables `EXPO_PUBLIC_` son públicas y no deben contener contraseñas ni claves del servidor

HTTP solo se permite durante el desarrollo, las compilaciones de distribución necesitan una URL HTTPS

Los perfiles `development`, `preview` y `production` de `eas.json` incluyen la URL
del backend remoto, porque el archivo `.env` local no se envía a EAS Build.
Si un APK muestra **No está configurada EXPO_PUBLIC_API_URL**, en un cliente de
desarrollo inicia `npm run start:remoto -- --dev-client --clear` y recarga la app
desde Metro. Para un APK independiente, genera e instala una nueva compilación
con `npx eas-cli@latest build --profile preview --platform android`.

## Conexión y sesión

- La app comprueba la conexión y el servidor al abrir, regresar del segundo plano y recuperar la red, también lo comprueba cada 15 segundos mientras está activa
- Las actividades y notas se leen de SQLite y pueden modificarse sin conexión; un fallo de red no borra la sesión
- Las descargas de la semana visible actualizan la copia local sin sobrescribir cambios pendientes
- Cada cambio guardado se registra en una cola persistente y se envía al recuperar conexión; los borradores sin guardar permanecen en memoria
- SecureStore guarda la sesión del teléfono, la app renueva los tokens cuando corresponde y solicita revocar la sesión al cerrarla

El contrato de autenticación está en [AUTH_API.md](../Plan-Z-backend/AUTH_API.md)

La puesta en marcha, las pruebas y los límites del guardado local están en [Guardado local](docs/guardado-local.md). Esta actualización requiere la migración 0003 del backend y un nuevo development build por la incorporación de `expo-sqlite`.

## Actividades e historial

Desde Inicio puedes crear actividades con el botón **+**, mantén pulsada una actividad para editarla y usa su casilla para marcarla como realizada

Las listas son Personal, Escuela y Trabajo, las repeticiones disponibles son diaria, semanal, mensual, anual o ninguna

La app envía las fechas como `YYYY-MM-DD` y las horas como `HH:mm`, cada actividad conserva su zona horaria. SQLite conserva el historial y genera recurrencias sin conexión; Django actualiza las ocurrencias al sincronizar

La opción de eliminar solicita archivar la actividad, el historial existente se conserva según las reglas del backend, no se permite completar fechas futuras, actividades archivadas ni registros sin seguimiento

Las actividades y operaciones conservan identificadores estables. El backend registra las operaciones aceptadas para evitar duplicados cuando se pierde una respuesta

## Constancia semanal

Debajo de Calendario hay barras semanales y un calendario mensual de intensidad.
Toca un día para consultar su avance; el detalle por lista se puede desplegar.
El selector de fecha del formulario también muestra el calendario mensual completo.
Ver [Calendario y avisos](docs/calendario-y-avisos.md) para su funcionamiento y pruebas.

El porcentaje se calcula como `realizadas / (realizadas + no realizadas) × 100`, el resultado se redondea al entero más cercano

Las realizadas de hoy ya cuentan, las pendientes de días anteriores cuentan como no realizadas, las pendientes de hoy y futuras no entran en el cálculo

Los registros sin seguimiento tampoco cuentan, si no hay actividades evaluadas se muestra un guion en lugar de un porcentaje

El resultado de hoy es provisional, las actividades que sigan pendientes pasarán a no realizadas cuando cambie el día

## Recordatorios

Android e iOS programan avisos con `expo-notifications`, usan la hora y la zona horaria guardadas en cada actividad

En Android 12+ se puede activar **Avisos precisos** con el mismo estilo de diálogo
de Micrófono y Notificaciones. Abre el acceso especial **Alarmas y recordatorios**.
Este permiso requiere instalar un nuevo development build; al concederlo se
reprograman los avisos. Sin él, se conservan avisos aproximados.

La app consulta un horizonte de 30 días y conserva hasta 60 avisos cercanos, los actualiza al abrir o regresar a la app, recuperar conexión, cambiar de día o modificar actividades

Completar cancela el aviso de esa fecha, editar o archivar cancela los avisos afectados, cerrar sesión elimina los avisos de esa cuenta en el teléfono

Al guardar una actividad con recordatorio sin permiso aparece una ventana, **Permitir notificaciones** abre la solicitud del sistema y ofrece hasta dos reintentos, **Configuración de notificaciones** abre los ajustes del teléfono

Si rechazas el permiso la actividad se guarda igualmente, puedes habilitarlo después desde los ajustes del teléfono y volver a abrir la app para actualizar los avisos, la pantalla Ajustes de Plan Z no tiene una sección de recordatorios

Los avisos se programan desde los datos locales y pueden renovarse sin conexión. Android puede retrasarlos por ahorro de batería y la app no solicita permisos de alarma exacta

Para probarlos crea una actividad unos minutos adelante con **A la hora**, cierra la app y espera el aviso, comprueba también la cancelación al completar, editar, eliminar o cerrar sesión

## Tablero

Puedes crear tableros con **+**, a la izquierda de las categorías. Mantén presionada una categoría para editar su nombre; el botón de eliminar está dentro de ese diálogo. Las notas existentes aparecen en **General**. Cada tablero tiene sus propias notas y posiciones, también sin conexión. Eliminar un tablero elimina sus notas tras confirmarlo; si otro dispositivo lo editó mientras tanto, la eliminación del tablero prevalece.

Los post-its guardan título, color, renglones, palomitas, posición y orden en SQLite y se sincronizan con el servidor, toca **+** para crear uno y arrástralo desde su parte superior para moverlo

La posición se guarda al soltar la nota y el editor se cierra al confirmar el guardado local

El espacio crece hacia abajo al arrastrar una nota al borde inferior. La sincronización requiere el backend actualizado y la migración `0004_tablero_boards` (`python manage.py migrate` en el servidor). Los errores y el botón de reintento se muestran en Ajustes, entre la información de cuenta y los permisos.

En Inicio, el icono de calendario alterna la semana compacta y el mes completo. Las flechas cambian un día en modo compacto y un mes en modo expandido. Al volver a Inicio se selecciona hoy y el calendario se compacta. La nube indica conexión: verde conectado, tono de pendientes sin conexión y desvanecimiento entre ambos mientras sincroniza.

El tablero combina los cambios independientes de otros dispositivos. Si una misma nota se editó de dos formas conserva ambas versiones y marca una como “(otra versión)”. Los límites y la validación final dependen del backend; un rechazo conserva el cambio pendiente en el dispositivo

Los post-its no tienen recordatorios ni notificaciones

## Crear actividades por voz

Pulsa **+** y mantén pulsado el micrófono rojo en **Nueva actividad**, ambos botones comparten tamaño y margen derecho, la posición del micrófono toma como referencia la altura medida de la barra inferior y el área segura del teléfono

Puedes decir algo como

> Estudiar matemáticas mañana a las cinco y media de la tarde, recuérdame quince minutos antes, cada día, en la lista Escuela

La transcripción aparece arriba, al soltar se espera el resultado final y se reemplazan los campos del formulario, revisa los datos y pulsa **Guardar actividad**

Cada nuevo dictado sustituye el borrador anterior, soltar durante la preparación cancela el intento, salir de la pantalla o pasar a segundo plano cancela el dictado, durante una descarga de idioma se permite seguir esperando su resultado

Se necesita permiso de micrófono y reconocimiento local en español, en Android se prefiere español de México (`es-MX`), después España (`es-ES`) y después otra variante española instalada

Si el teléfono no permite consultar los idiomas se intenta `es-MX`, la disponibilidad y los paquetes descargables dependen del servicio de reconocimiento del dispositivo

Si falta español aparece **Descargar español**, en Android 13 o posterior el botón solicita la descarga al sistema, puede abrir una confirmación, terminar o quedar pendiente de Wi-Fi

La app solo informa que se descargó cuando Android confirma el éxito, después mantén pulsado de nuevo el micrófono para dictar, si la descarga no está disponible instala el idioma desde los ajustes de reconocimiento sin conexión del teléfono

No se usa reconocimiento remoto como alternativa, el audio no se guarda y la transcripción permanece en memoria, el backend recibe los campos revisados al guardar la actividad

Estas reglas se aplican al completar el formulario por voz

- Si no dices una fecha se usa hoy, aunque hayas abierto el formulario desde otro día del calendario
- Si no indicas recordatorio se usa **A la hora**, sin repetición se usa **No repetir** y sin lista se usa **Personal**
- El título y la hora son obligatorios, una hora como **a las cinco** necesita indicar mañana o tarde, o seleccionarla manualmente
- Un día de la semana indica su próxima aparición, incluido hoy, una fecha sin año usa el actual y una fecha pasada no se cambia automáticamente a otro año
- Si un dato se menciona pero no se entiende queda pendiente de selección, los errores aparecen junto al campo correspondiente
- Los recordatorios disponibles son a la hora, 5, 15, 30 o 60 minutos antes, o ninguno
- Las repeticiones en varios días semanales y los intervalos personalizados no se sustituyen por otra opción, deben revisarse manualmente
