# Plan-Z

Aplicación móvil de actividades con Expo SDK 58, React Native y TypeScript
Las cuentas se autentican con Django y las actividades se guardan en SQLite
localmente en el celular

## Requisitos

- Node.js de la rama 22, versión 22.13 o posterior. Versión utilizada: 22.22.3.
- npm, incluido con Node.js. El proyecto utiliza `package-lock.json`.
- Celular Android o iOS con Expo Go compatible con SDK 58 o una compilación de
  desarrollo compatible con las dependencias del proyecto.
- Computadora y celular en la misma Wi-Fi para abrir Expo por red local.
- Python 3.11 y la carpeta `Plan-Z-backend` si se ejecutará Django localmente, actualmente funciona con un server en python anyware

Comprueba la instalación:

```bash
node --version
npm --version
```

Si usas NVM y aparece `No active Node.js version is configured`, activa la
versión instalada; por ejemplo, `nvm use 22.22.3`.

## Ejecutar con PythonAnywhere

Abre una terminal en la carpeta `Plan-Z` y ejecuta:

```bash
npm ci
npm run start:remoto
```

Este comando utiliza el backend configurado en:

```text
https://inventarioqr307.pythonanywhere.com
```

Mantén abierta la terminal y escanea el QR con Expo Go. En iOS físico, Expo CLI
y Expo Go deben utilizar la misma cuenta de Expo; puedes iniciar sesión en el
CLI con `npx expo login`.

Crea tu cuenta desde **¿Quieres una cuenta?** y luego inicia sesión. No hay
credenciales de prueba predefinidas. Esta opción no requiere ejecutar Django
ni configurar su clave secreta en tu computadora.

## URLs y variables de entorno de la app

| Comando                | Backend                                            |
| ---------------------- | -------------------------------------------------- |
| `npm run start:local`  | `http://192.168.1.70:8000`                         |
| `npm run start:remoto` | `https://inventarioqr307.pythonanywhere.com`       |
| `npm start`            | Usa `EXPO_PUBLIC_API_URL` del entorno o de `.env`. |

Los comandos `start:local` y `start:remoto` establecen la URL para esa ejecución
mediante `scripts/start-expo.js`. No necesitas crear o editar `.env` para usarlos.
Para alternar entre servidores, detén Expo con **Ctrl+C**, ejecuta el otro comando
y vuelve a cargar la app.

Si prefieres `npm start`, crea un `.env` junto a `package.json` con una sola
asignación de esta variable:

```dotenv
EXPO_PUBLIC_API_URL=https://inventarioqr307.pythonanywhere.com
```

Para el backend local, el valor sería:

```dotenv
EXPO_PUBLIC_API_URL=http://192.168.1.70:8000
```

La URL no debe terminar en `/` ni incluir `/api/`: el servicio agrega rutas como
`/api/login/`. Si ya existe `.env`, revisa su contenido en lugar de sobrescribirlo.
Después de cambiar la variable, recarga completamente la app.

**No se necesita una API key adicional en la app.** El usuario y contraseña
registrados permiten obtener los tokens JWT. `DJANGO_SECRET_KEY` pertenece al
backend: no la incluyas en la app ni en variables `EXPO_PUBLIC_`, cuyos valores
son visibles en el código compilado.

## Ejecutar con Django local

Se necesitan dos terminales: una para Django y otra para Expo. Los comandos de
inicio de la app no arrancan Django automáticamente.

### Terminal del backend

Desde PowerShell, abre la carpeta del backend. En este equipo está junto a
`Plan-Z`:

```powershell
cd ..\Plan-Z-backend
```

Si todavía no existe el entorno virtual, créalo e instala las dependencias:

```powershell
python -m venv venv
.\venv\Scripts\python.exe -m pip install -r requirements.txt
```

Si ya existe `venv`, reutilízalo. Para una instalación nueva, crea `.env` junto
a `manage.py` tomando como referencia el `.env.example` del backend. Si ya existe
el archivo, conserva su clave y revisa solo los valores necesarios.

| Variable del backend | Configuración local                                      |
| -------------------- | -------------------------------------------------------- |
| `DJANGO_SECRET_KEY`  | Clave propia de Django; no se comparte con la app móvil. |
| `DEBUG`              | `True`                                                   |
| `ALLOWED_HOSTS`      | `localhost,127.0.0.1,192.168.1.70`                       |

Para generar una clave en una instalación nueva:

```powershell
.\venv\Scripts\python.exe -c "from django.core.management.utils import get_random_secret_key; print(get_random_secret_key())"
```

Copia el resultado entre comillas simples en el `.env` del backend:

```dotenv
DJANGO_SECRET_KEY='PEGA_AQUI_TU_CLAVE_GENERADA'
DEBUG=True
ALLOWED_HOSTS=localhost,127.0.0.1,192.168.1.70
```

Después prepara la base de datos e inicia el servidor:

```powershell
.\venv\Scripts\python.exe manage.py migrate
.\venv\Scripts\python.exe manage.py runserver 0.0.0.0:8000
```

### Terminal de la app

Dentro de la carpeta `Plan-Z`, ejecuta:

```bash
npm ci
npm run start:local
```

Abre el QR en el celular y mantén ambos procesos ejecutándose. La computadora
debe permitir conexiones al puerto 8000 y al puerto que indique Expo, normalmente 8081. El celular debe tener acceso a la computadora a través de la Wi-Fi.

### Si cambia la dirección IP

Ejecuta `ipconfig` en Windows y consulta la IPv4 del adaptador Wi-Fi. La IP
`192.168.1.70` es la configurada en el proyecto; puede cambiar en otra red o equipo.

Actualiza la URL de `start:local` en `package.json` y `ALLOWED_HOSTS` en el `.env`
del backend. Si usas `npm start`, actualiza también el `.env` de la app. Reinicia
los procesos correspondientes.

En el celular, `localhost` y `127.0.0.1` apuntan al propio celular; para acceder al
backend de la computadora se usa su IP de red. PythonAnywhere utiliza su dominio
HTTPS y no depende de esa IP local.

## Comprobar que funciona

1. Registra una cuenta en el servidor elegido e inicia sesión.
2. Desde Inicio, toca el botón verde **+**.
3. Escribe un título, elige una fecha de hoy en adelante y selecciona la hora.
4. Selecciona lista, recurrencia y recordatorio, y pulsa **Guardar actividad**.
5. Revisa la actividad en la fecha correspondiente de Inicio.
6. Cierra y vuelve a abrir la app con conexión para comprobar que permanece.

Las cuentas de Django local y PythonAnywhere son independientes. Las actividades
locales también se separan por cuenta y URL del servidor.

## Almacenamiento y alcance actual

- `src/storage/activities.ts` abre `plan-z.db` en el celular.
- `src/storage/activities-repository.ts` contiene el esquema y las consultas SQL.
- `src/utils/sesion.ts` almacena los tokens mediante SecureStore.
- La base SQLite se crea en el almacenamiento de la app, no en la carpeta `src`.
- Cerrar sesión conserva las actividades; otra cuenta consulta sus propios datos.
- El arranque todavía verifica la sesión con Django. La sincronización entre
  dispositivos, la entrada por voz y las notificaciones siguen pendientes.
- Las actividades se consultan desde Inicio; Calendario muestra la cuadrícula
  mensual, las actividades de la semana seleccionada y su dashboard de constancia.

## Palomitas y constancia semanal

- En Inicio y Calendario, toca la casilla de una actividad para marcarla como
  realizada o deshacer la palomita. El estado se guarda por cuenta, actividad y
  fecha: completar una actividad diaria no completa los demás días.
- En Calendario, toca cualquier día para elegir su semana de lunes a domingo.
  El dashboard debajo del calendario muestra el porcentaje general y por
  categoría (Personal, Escuela y Trabajo), con el detalle de actividades realizadas.
  Las flechas del dashboard permiten cambiar de semana, incluso entre meses o años.
- El porcentaje es `realizadas / (realizadas + no realizadas) × 100`. Una actividad
  sin palomita pasa a no realizada al terminar su día. Las pendientes de hoy y las
  futuras no reducen el porcentaje; sin actividades evaluadas se muestra `—`.
- Las fechas futuras tienen la casilla deshabilitada. Puedes completar una fecha
  anterior que ya tenga seguimiento; se contabiliza en su semana programada.
- La base se migra automáticamente sin borrar las actividades existentes. Su
  seguimiento empieza el día de la migración (o en su fecha inicial, si es futura).
  Los días previos aparecen como «Sin seguimiento anterior» y no cuentan como fallos.
- Al abrir o recargar, se generan los días transcurridos desde el último seguimiento,
  aunque no se haya abierto la app. Se conserva una copia del título y categoría
  de cada fecha ya registrada. El almacenamiento continúa siendo local al dispositivo.

## Editar y eliminar actividades

- Mantén presionado el contenido de una actividad en Inicio o Calendario para
  abrir el mismo formulario en modo **Editar actividad**, con los datos cargados.
  En web también puedes abrirlo con un clic.
- El botón final cambia a **Guardar cambios** y la basurita roja aparece a la
  derecha del título. La casilla de realización sigue siendo un control independiente.
- Los cambios afectan la programación pendiente de hoy y las fechas futuras.
  Se conservan las realizaciones de hoy y los registros de días anteriores con
  su título y categoría originales. Una recurrencia que empezó antes de hoy puede
  conservar su fecha de inicio; una fecha nueva debe ser de hoy en adelante.
- La basurita abre una confirmación con **Cancelar** y **Eliminar actividad**.
  Eliminar archiva la actividad: retira sus pendientes de hoy y futuros, detiene
  las repeticiones y conserva los días anteriores y las realizaciones del dashboard.
  El historial archivado permanece visible, con las casillas deshabilitadas.
- La migración de la base a la versión 3 se aplica automáticamente y conserva
  las actividades y palomitas existentes.

## Verificación del proyecto

```bash
npm run lint
npx tsc --noEmit
npm run test:activities
```

## Problemas frecuentes

| Situación                                        | Qué revisar                                                                            |
| ------------------------------------------------ | -------------------------------------------------------------------------------------- |
| `Network request failed` con Django local        | Que escuche en `0.0.0.0:8000`; revisa IP, Wi-Fi y firewall.                            |
| `DisallowedHost` o HTTP 400 relacionado con Host | Agrega la IP a `ALLOWED_HOSTS` del backend.                                            |
| El QR no abre el proyecto                        | Versión compatible de Expo Go, red y puerto de Expo; en iOS físico, la cuenta de Expo. |
| Registro o login falla en PythonAnywhere         | Lee el mensaje del servidor y usa una cuenta registrada en ese backend.                |
| GET a `/api/login/` devuelve HTTP 405            | Esa ruta espera POST; abrirla en un navegador no inicia sesión.                        |

Puedes transmitir opciones adicionales a Expo, por ejemplo:

```bash
npm run start:remoto -- --android
```

## Documentación

La [documentación funcional en PDF](output/pdf/Documentacion_Plan_Z.pdf) incluye
las funciones desarrolladas, sus archivos y líneas y una guía para capturas.

Referencias oficiales: [variables de entorno de Expo](https://docs.expo.dev/guides/environment-variables/),
[ejecución del proyecto](https://docs.expo.dev/get-started/start-developing/) y
[servidor de desarrollo de Django](https://docs.djangoproject.com/en/5.2/ref/django-admin/#runserver).
