# Calendario, constancia y avisos precisos

## Permisos y avisos

En Android 12+ aparece la tarjeta **Avisos precisos** en Ajustes, junto a
Notificaciones y Micrófono. Reutiliza el mismo diálogo de permisos: icono,
explicación, botón principal y **Por ahora no**. El botón abre el acceso especial
**Alarmas y recordatorios** de Android, no un permiso de la aplicación Reloj.

Al guardar una actividad con recordatorio se comprueban primero las notificaciones
y después el acceso a alarmas exactas. Los rechazos se conservan y, tras dos,
dejan de aparecer solicitudes automáticas. Se puede volver a intentar desde
Ajustes. Una consulta de estado nunca abre ajustes por sí sola.

Se añadió `android.permission.SCHEDULE_EXACT_ALARM` al app config. Hay que crear
e instalar **un nuevo development build** para que el permiso exista en Android:

```sh
npx eas-cli@latest build --profile development --platform android
npx expo start --dev-client
```

Expo SDK 58 comprueba y solicita el acceso con
`getExactAlarmPermissionsAsync` y `requestExactAlarmPermissionsAsync`.
La programación usa la entrega normal de recordatorios: con permiso, Android
usa alarmas exactas; sin él, conserva avisos aproximados. Al volver de los ajustes
se comprueba el acceso y se recrean los avisos si cambió. No se convierte cada
actividad en una alarma de despertador (`alarmClock`).

El volumen, el canal de notificaciones, No molestar y las políticas del fabricante
pueden afectar el sonido o la entrega. Verificar en un teléfono real: actividad a
dos minutos, pantalla bloqueada y app cerrada normalmente; repetir con el permiso
desactivado y después de concederlo. Forzar la detención desde los ajustes del
sistema no equivale a cerrar la app normalmente.

En iOS y Android anteriores a 12 no se muestra la tarjeta de acceso especial.

Referencias: [Expo Notifications SDK 58](https://docs.expo.dev/versions/v58.0.0/sdk/notifications/),
[alarmas de Android](https://developer.android.com/develop/background-work/services/alarms/schedule).

## Gráficas bajo Calendario

- **Tu semana**: barras apiladas con realizadas, no realizadas y pendientes.
  Su altura compara cantidades. Tocar una barra selecciona su día.
- **Tu mes en colores**: intensidad según realizadas / actividades con
  seguimiento. Tocar un día muestra sus cantidades y selecciona su semana.
- **Detalle por lista**: conserva la vista anterior en una sección desplegable.

La consulta cubre todo el mes y la semana seleccionada, incluso cuando cruza de
mes. Las casillas distinguen descanso (`—`), ausencia de seguimiento (`?`),
ninguna realizada (`0%`) y fechas futuras (`·`). Hoy muestra un avance
provisional. Los resúmenes mantienen el cálculo anterior: realizadas /
(realizadas + no realizadas); las pendientes de hoy y futuras no penalizan.

## Selector de fecha

El formulario abre un calendario mensual completo. Permite avanzar por meses,
saltar a mes/año, regresar a hoy, cancelar y confirmar. No permite elegir días
pasados en nuevas actividades; al editar permite conservar su fecha original.
Funciona sin conexión y respeta el tema claro/oscuro.

## Comprobaciones

```sh
npm run test:calendar-reminders
npm run test:offline
npx expo lint
npx tsc --noEmit
```

Las pruebas de recordatorios simulan la API nativa para comprobar las transiciones
de permisos y la reprogramación, no miden la entrega física de Android.
