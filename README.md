# Nido

[Presupuesto anual y metas de ahorro](https://pierosc.github.io/nido-anual/)

Nido organiza los ingresos y gastos de una o varias personas por año. Permite distinguir movimientos recurrentes y puntuales, revisar meses, filtrar por persona y descargar un CSV anual. El módulo de metas incluye vivienda al contado o con cuota inicial y objetivos personalizados.

## Uso

- La portada permite iniciar sesión con Google o probar la web guardando los datos en este navegador. La barra de navegación aparece al iniciar sesión. Los gráficos del presupuesto aparecen al registrar el primer ingreso o gasto.
- **Nueva meta** guía el proceso en cinco pasos. Elige una tarjeta de casa, departamento, terreno, auto, viaje u otra meta. Indica el monto, los aportes de cada persona y el plazo deseado. Revisa el resumen y guarda la meta. Puedes volver a los pasos completados sin perder datos.
- **Metas de ahorro** reúne todas las metas guardadas. Al abrir una tarjeta puedes revisar el resumen, editar cada paso o crear una copia para comparar escenarios. Usa las flechas para pasar de una meta a otra. Al salir, la aplicación avisa si quedan cambios sin guardar. Cada cálculo es independiente.
- El acceso con Google en Clerk abre un espacio propio, separado de los datos de invitado del navegador. La API de Neon asocia los registros a la identidad verificada. Cada cuenta administra sus personas y sus metas. Una persona en el presupuesto es una partida que puedes editar, sin acceso automático a la cuenta.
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
