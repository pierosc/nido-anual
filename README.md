# Nido

[Presupuesto anual y metas de ahorro](https://pierosc.github.io/nido-anual/)

Nido organiza los ingresos y gastos de una o varias personas por año. Permite distinguir movimientos recurrentes y puntuales, revisar meses, filtrar por persona y descargar un CSV anual. El módulo de metas incluye vivienda al contado o con cuota inicial y objetivos personalizados.

## Uso

- El ejemplo inicial sirve para explorar las gráficas. **Empezar de cero** elimina sus cifras del año seleccionado. El modo invitado usa el almacenamiento local del navegador.
- La sesión de Clerk abre un espacio propio, separado de los datos de invitado. La API de Neon asocia los registros a la identidad verificada. Cada cuenta administra sus personas y sus planes. Una persona en el presupuesto es una partida que puedes editar, sin acceso automático a la cuenta.
- **Usar en meta de ahorro** lleva a la proyección el ahorro previo y el saldo mensual medio del año o persona seleccionada. Si el grupo tiene déficits, se descuentan antes de distribuir los aportes positivos. El presupuesto puede actualizarse sin cambiar las simulaciones guardadas.
- La aplicación interpreta los enlaces de venta públicos y, cuando corresponde, envía la URL al importador. Verifica siempre el precio y su moneda. Si el portal bloquea la lectura, puedes pegar el texto del anuncio para procesarlo en el navegador.
- Para tasas de ahorro y de aumento de precios se usan tasas efectivas anuales convertidas a mensuales. Los aportes se suman a fin de mes. La simulación de una cuota inicial excluye cuotas de préstamos posteriores.

## Desarrollo

Usa Node.js 24. Instala con `npm ci` y `npm --prefix api ci`. La configuración del cliente usa variables públicas de Vite en `.env.local`. Consulta [.env.example](.env.example). Las claves privadas y las credenciales de PostgreSQL no se incluyen en Vite. Sin clave pública, la aplicación arranca en modo invitado.

| Comando | Función |
| --- | --- |
| `npm run dev` | Aplicación local |
| `npm test` | Cálculos, presupuestos e importación |
| `npm --prefix api test` | API, acceso por usuario, conflictos y límites |
| `npm run build` | Verificación de tipos y compilación del sitio en docs |
| `npm run preview` | Vista previa del sitio compilado |

GitHub Pages sirve el directorio `docs` de la rama principal. Se debe compilar antes de enviar cambios. [La API](api/README.md) se despliega por separado en Neon. Para un entorno independiente de desarrollo hay que configurar el origen del cliente en esa API y usar la instancia de Clerk correspondiente.

Las ilustraciones de la vivienda y el paisaje de la costa se generaron para Nido. Las tipografías DM Sans y Plus Jakarta Sans se sirven con el sitio.
