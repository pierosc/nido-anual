# API de Nido

La [función de Neon](https://neon.com/docs/compute/functions/deploy) contiene la sincronización del presupuesto y el importador de anuncios. El acceso a las cuentas usa un token de sesión de Clerk en el encabezado `Authorization: Bearer …`. El servidor verifica la firma con las claves públicas de la instancia y comprueba el emisor, la sesión, la vigencia y el origen autorizado. Las consultas usan exclusivamente la identidad verificada del token.

## Desarrollo

Se necesita Node.js 24. Ejecuta `npm ci` en la raíz y en `api/`. Dentro de `api/`, usa `npm test` para las pruebas locales con PGlite y `npm run build` para obtener `dist/neon.zip`. Su archivo de entrada es `index.mjs`.

## Configuración

1. Aplica [schema.sql](schema.sql) en la rama de PostgreSQL de destino.
2. Despliega el ZIP en esa rama como una función de Node.js 24. Neon inyecta `DATABASE_URL` en el servidor.
3. Configura `CLERK_ISSUER` con la URL HTTPS exacta del emisor de los tokens de tu instancia de Clerk. Configura `ALLOWED_ORIGIN` con el origen del sitio, sin la ruta del proyecto ni barra final. El origen predeterminado es `https://pierosc.github.io`.
4. Comprueba `GET /health`. Esta ruta revisa que PostgreSQL responda y que la tabla exista. Las consultas de salud correctas se reutilizan hasta 30 segundos. Valida también el inicio de sesión en la web.

## Rutas

| Ruta | Acceso | Resultado |
| --- | --- | --- |
| `GET /state` | Sesión | Devuelve `{revision, data}`. Sin datos devuelve revisión cero y datos nulos. |
| `PUT /state` | Sesión | Recibe `{revision, data: {book, plans}}` y devuelve la nueva revisión. Límite de 1 MiB. |
| `POST /import` | Público | Recibe únicamente `{url}` y devuelve los campos del anuncio que se pudieron leer. |
| `GET /health` | Público | Devuelve `{ok:true}` si la comprobación de PostgreSQL fue correcta. |

Si otra sesión guardó antes, la API devuelve HTTP 409. Vuelve a consultar el estado antes de combinar los cambios. El importador valida destinos públicos en cada redirección y limita la descarga, la descompresión y el tiempo de respuesta. La cuota de importaciones y el límite de consultas simultáneas se aplican por instancia. En un servicio de gran volumen conviene limitar también las solicitudes en la entrada de la red.

[Verificación de sesiones de Clerk](https://clerk.com/docs/guides/sessions/manual-jwt-verification) · [Autenticación de Neon Functions](https://neon.com/docs/compute/functions/authentication)
