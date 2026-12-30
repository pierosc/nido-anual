# API de Nido

La [función de Neon](https://neon.com/docs/compute/functions/deploy) contiene la sincronización del presupuesto y el importador de anuncios. El acceso a las cuentas usa un token de sesión de Clerk en el encabezado `Authorization: Bearer …`. El servidor verifica la firma con las claves públicas de la instancia y comprueba el emisor, la sesión, la vigencia y el origen autorizado. Las consultas usan exclusivamente la identidad verificada del token.

## Desarrollo

Se necesita Node.js 24. Ejecuta `npm ci` en la raíz y en `api/`. Dentro de `api/`, usa `npm test` para las pruebas locales con PGlite y `npm run build` para obtener `dist/neon.zip`. Su archivo de entrada es `index.mjs`.

## Configuración

1. Aplica [schema.sql](schema.sql) en la rama de PostgreSQL de destino antes de actualizar la función. Este archivo se puede volver a aplicar. Conserva las cuentas y añade las tablas de perfiles y miembros, su índice y un disparador para revocar accesos.
2. Crea el bucket privado `nido-wishes` en [Neon Object Storage](https://neon.com/object-storage) en la misma rama y despliega el ZIP como una función de Node.js 24. Neon inyecta `DATABASE_URL` y las [variables de la función](https://neon.com/docs/compute/functions/environment-variables) para S3 en el servidor.
3. Configura `CLERK_ISSUER` con la URL HTTPS exacta del emisor de los tokens de tu instancia de Clerk. Configura `ALLOWED_ORIGIN` con el origen del sitio, sin la ruta del proyecto ni barra final. El origen predeterminado es `https://pierosc.github.io`.
4. Comprueba `GET /health`. Esta ruta revisa que PostgreSQL responda y que la tabla exista. Las consultas de salud correctas se reutilizan hasta 30 segundos. Valida también el inicio de sesión en la web.

## Rutas

| Ruta | Acceso | Resultado |
| --- | --- | --- |
| `GET /state` | Sesión | Devuelve `{revision, data}`. Sin datos devuelve revisión cero y datos nulos. |
| `PUT /state` | Sesión | Recibe `{revision, data: {book, plans}}` y devuelve la nueva revisión y, si hay fotos, `photoKeys` con los pares `{id,key}`. Límite persistido de 1 MiB. |
| `GET /photos/{key}` | Sesión | Devuelve la imagen privada de esa cuenta o 404. |
| `GET /network` | Sesión | Devuelve `{username, outgoing, incoming}` con el alias propio y las metas compartidas. |
| `PUT /username` | Sesión | Recibe `{username}` para crear o cambiar un alias único. |
| `GET /users?q=ana` | Sesión | Devuelve `{users}` con hasta ocho alias que comienzan por el prefijo, sin incluir al solicitante. |
| `POST /invite` | Sesión | Recibe `{goalId, username}` para invitar desde una meta propia ya guardada. |
| `POST /membership` | Sesión | Recibe `{id, action, saved?, monthly?}`. El identificador es el de la invitación. |
| `GET /calendar/connections` | Sesión | Devuelve `{enabled, accounts: [{email, subject, expired}]}` sin credenciales. |
| `POST /calendar/connect` | Sesión | Recibe `{code, email?, subject?}` y verifica la cuenta elegida con Google. |
| `POST /calendar/refresh` | Sesión | Recibe `{subject}` y renueva el acceso temporal de esa conexión. |
| `POST /calendar/disconnect` | Sesión | Recibe `{subject}` y elimina el permiso guardado para esa cuenta de Nido. |
| `POST /import` | Público | Recibe únicamente `{url}` y devuelve los campos del anuncio que se pudieron leer. |
| `GET /health` | Público | Devuelve `{ok:true}` si la comprobación de PostgreSQL fue correcta. |
| `GET /health?storage=1` | Público | Comprueba también el acceso al bucket privado y reutiliza el resultado durante un minuto. |

Si otra sesión guardó antes, la API devuelve HTTP 409. Vuelve a consultar el estado antes de combinar los cambios. El importador valida destinos públicos en cada redirección y limita la descarga, la descompresión y el tiempo de respuesta. La cuota de importaciones y el límite de consultas simultáneas se aplican por instancia. En un servicio de gran volumen conviene limitar también las solicitudes en la entrada de la red.

## Renovación de Google Calendar

1. Para una base existente aplica [calendar.sql](calendar.sql). En una instalación nueva, [schema.sql](schema.sql) ya incluye la tabla. Se puede conectar Google antes de guardar el primer presupuesto.
2. Usa el [flujo de código con ventana emergente de Google](https://developers.google.com/identity/oauth2/web/guides/use-code-model). El origen JavaScript registrado en el cliente web debe coincidir con `ALLOWED_ORIGIN`. La función usa ese mismo origen como `redirect_uri`, sin ruta ni barra final. Activa Calendar API y solicita `openid`, `email` y `https://www.googleapis.com/auth/calendar.events.owned`.
3. En la función de Neon configura `CALENDAR_CLIENT_ID` con el mismo identificador público que `VITE_CALENDAR_CLIENT_ID`. Configura `CALENDAR_CLIENT_SECRET` y `CALENDAR_ENCRYPTION_KEY` como secretos de la función. Genera para esta última 32 bytes aleatorios independientes y codifícalos en base64 estándar con relleno. Conserva la clave entre despliegues. Para cambiarla hay que volver a cifrar las autorizaciones con la clave nueva o pedir una nueva conexión. Mantén los dos secretos fuera de Vite, Git, los registros de diagnóstico y las imágenes de la aplicación.
4. Tras desplegar, comprueba con sesión que `GET /calendar/connections` devuelve `enabled: true`. Autoriza una cuenta, recarga la página y comprueba que el calendario se actualiza sin volver a autorizar. Desconecta esa cuenta y verifica que no reaparece al recargar. Sin configuración válida la respuesta inicial es `{enabled: false, accounts: []}`.

Además del token de Clerk, las rutas de calendario requieren el encabezado `X-Requested-With: XMLHttpRequest` y el origen exacto del sitio. Cada conexión pertenece a la pareja formada por el identificador verificado de Clerk y el campo `sub` que devuelve Google. La función comprueba los permisos y verifica el correo con [UserInfo](https://developers.google.com/identity/openid-connect/openid-connect) antes de devolver `{email, subject, grant: {token, expires}}` en las rutas de conexión y renovación. El navegador usa ese acceso temporal en memoria hasta la fecha indicada en milisegundos desde la época Unix.

El servidor guarda en PostgreSQL el correo, los identificadores y el permiso de renovación cifrado con AES-256-GCM y ligado a ambas identidades. Los eventos se consultan directamente en Google. Si Google conserva un permiso entregado antes, la API reutiliza el de esa misma conexión. Si no hay ninguno disponible, puede ser necesario [retirar el acceso desde Google](https://myaccount.google.com/connections) y autorizar de nuevo. Retirar el acceso en Google puede afectar a las demás conexiones de esa cuenta con el mismo proyecto. La acción **Desconectar** de Nido solo elimina la conexión seleccionada del usuario actual.

Cuando Google rechaza definitivamente el permiso de renovación, la API borra su valor cifrado y devuelve HTTP 410. El correo sigue disponible para reconectar. Una conexión eliminada devuelve HTTP 404 al intentar renovarla. Los errores transitorios devuelven HTTP 5xx y mantienen la autorización existente.

## Fotos de Deseos

La aplicación manda las fotos nuevas en `book.wishes.items[].photo` con `PUT /state?photos=1`. Esta ruta admite 3 MiB en tránsito. La API verifica la sesión, la revisión y el formato de cada miniatura (JPG, PNG o WebP de hasta 140 KiB). Sube cada objeto con un identificador aleatorio bajo un prefijo derivado de la cuenta. PostgreSQL guarda `photoKey` en la ficha del producto. Los cambios siguientes reutilizan esa clave. Las credenciales de almacenamiento quedan en la función.

La carga de una cuenta con fotos antiguas inicia la misma escritura con control de revisión. Si falla la subida, el contenido anterior se conserva. Una vez confirmada la actualización, se retiran los archivos que perdieron su última referencia.

## Metas compartidas

El alias es opcional hasta que el usuario quiera enviar o recibir invitaciones. Se normaliza a minúsculas, admite de 3 a 24 letras ASCII, dígitos y guiones bajos, y puede escribirse con una arroba inicial. Los resultados de búsqueda incluyen solo alias. Los cambios de nombre conservan las relaciones porque las filas usan las identidades de Clerk verificadas en el servidor.

Las mutaciones de perfil, invitación y membresía devuelven el mismo formato que `GET /network`. Antes de aceptar, la persona invitada ve el alias del creador y los datos básicos de la meta, incluidos el título, el tipo, la moneda y el método de cálculo. Al aceptar, recibe también los parámetros de ahorro y los importes de cada participante. El creador y los demás usuarios invitados aparecen con su alias. Los nombres de participantes manuales se sustituyen por etiquetas genéricas. El presupuesto, las otras metas, las notas, los anuncios, el crédito y los identificadores de Clerk siguen siendo privados.

La persona invitada puede usar `accept` o `decline` si la invitación está pendiente. Una vez aceptada puede editar su propio ahorro con `contribute` o retirarse con `leave`. Los importes de `accept` y `contribute` se expresan en la moneda de la meta con hasta dos decimales. Los omitidos conservan el valor anterior, inicialmente cero. El dueño usa `revoke` para retirar una invitación o un acceso vigente. Eliminar la meta, cambiar su moneda o marcar la inicial como disponible retira los accesos de esa meta en la misma escritura del estado.

## Cumpleaños

El campo opcional `birthdayDay` de un movimiento exige un gasto puntual con un día válido del mes y del año presupuestado. El monto se cuenta en ese mismo movimiento.

[Verificación de sesiones de Clerk](https://clerk.com/docs/guides/sessions/manual-jwt-verification) · [Autenticación de Neon Functions](https://neon.com/docs/compute/functions/authentication)
