# Nido

[Presupuesto anual y metas de ahorro](https://pierosc.github.io/nido-anual/)

Nido organiza los ingresos y gastos de una o varias personas por año. Permite distinguir movimientos recurrentes y puntuales, revisar meses, filtrar por persona y descargar un CSV anual. El módulo de metas incluye vivienda al contado o con cuota inicial y objetivos personalizados.

## Uso

- La portada permite iniciar sesión con Google o probar la web guardando los datos en este navegador. La barra de navegación aparece al iniciar sesión. Los gráficos del presupuesto aparecen al registrar el primer ingreso o gasto.
- **Gastos mensuales** permite añadir pagos periódicos por persona, con meses de inicio y fin dentro del año. Por ejemplo, Netflix de enero a diciembre y la universidad de marzo a junio. Cada pago figura una vez en Movimientos. El selector de mes muestra los cobros recurrentes y el saldo tras todos los gastos. Los pagos anteriores sin fechas cubren el año entero.
- La galería de Inicio y Presupuesto alterna cada 2,8 segundos entre cuatro escenas de ahorro y planificación para la vivienda, la universidad, el mes y los viajes. Puedes elegir una ilustración, pausar y reanudar la rotación. Si el dispositivo pide reducir el movimiento, empieza en pausa.
- **Nueva meta** adapta los pasos a cada cálculo. Elige una tarjeta de casa, departamento, terreno, auto, viaje u otra meta. Solo el monto es obligatorio en el paso del precio. Puedes completar los datos a mano o usar un anuncio.
- **Calcular mi aporte** reparte el ahorro mensual necesario entre los participantes para el plazo en años y meses que elijas. **Calcular mi plazo** usa los aportes de cada persona para determinar el primer mes en que se alcanza el objetivo. Revisa el resumen y guarda la meta.
- Para vivienda puedes planificar el pago al contado, solo la inicial o la inicial seguida de un crédito. Indica la inicial como porcentaje o importe sobre el precio de hoy. El porcentaje se mantiene si cambia el precio. **Ya tengo la inicial** supone que dispones del pago inicial y los gastos de compra hoy. Permite pasar directamente a la simulación del préstamo.
- **Metas de ahorro** reúne todas las metas guardadas. Al abrir una tarjeta puedes revisar el resumen, editar cada paso o crear una copia para comparar escenarios. Usa las flechas para pasar de una meta a otra. Al salir, la aplicación avisa si quedan cambios sin guardar. Cada cálculo es independiente.
- El acceso con Google en Clerk abre un espacio propio, separado de los datos de invitado del navegador. La API de Neon asocia los registros a la identidad verificada. Cada cuenta administra sus personas y sus metas. Una persona en el presupuesto es una partida que puedes editar, sin acceso automático a la cuenta.
- **Usar en meta de ahorro** lleva a la proyección el ahorro previo y el saldo mensual medio del año o persona seleccionada. Si el grupo tiene déficits, se descuentan antes de distribuir los aportes positivos. El presupuesto puede actualizarse sin cambiar las simulaciones guardadas.
- La aplicación interpreta los enlaces de venta públicos y, cuando corresponde, envía la URL al importador. Verifica siempre el precio y su moneda. Si el portal bloquea la lectura, puedes pegar el texto del anuncio para procesarlo en el navegador.
- Para tasas de ahorro y de aumento de precios se usan tasas efectivas anuales convertidas a mensuales. Los aportes se suman a fin de mes. El crédito se estima con el precio del mes de compra, descontando la inicial. Los gastos se suman al ahorro necesario y se pagan por separado.
- El simulador usa cuotas mensuales vencidas, TEA fija y doce períodos iguales al año. Parte de un ejemplo editable del 8% a 20 años. Los seguros y cargos se modelan como importes mensuales constantes. La última cuota puede variar por redondeo. El cronograma se puede descargar en CSV. Consulta las [fórmulas de Banco Pichincha](https://www.pichincha.pe/sites/default/files/2026-03/Formulas-y-ejemplos-hipotecario-mi-vivienda%20v18.03.26.pdf#page=2) y la [guía de la SBS](https://www.sbs.gob.pe/usuarios/aprende-con-la-sbs/aprende-sobre-creditos). El resultado es una estimación y no representa una oferta bancaria.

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
