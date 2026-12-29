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
| `POST /import` | Público | Recibe únicamente `{url}` y devuelve los campos del anuncio que se pudieron leer. |
| `GET /health` | Público | Devuelve `{ok:true}` si la comprobación de PostgreSQL fue correcta. |
| `GET /health?storage=1` | Público | Comprueba también el acceso al bucket privado y reutiliza el resultado durante un minuto. |

Si otra sesión guardó antes, la API devuelve HTTP 409. Vuelve a consultar el estado antes de combinar los cambios. El importador valida destinos públicos en cada redirección y limita la descarga, la descompresión y el tiempo de respuesta. La cuota de importaciones y el límite de consultas simultáneas se aplican por instancia. En un servicio de gran volumen conviene limitar también las solicitudes en la entrada de la red.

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
