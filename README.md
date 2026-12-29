# Nido

[Presupuesto anual y metas de ahorro](https://pierosc.github.io/nido-anual/)

Nido organiza los ingresos y gastos de una o varias personas por año. Permite distinguir movimientos recurrentes y puntuales, revisar meses, filtrar por persona y descargar un CSV anual. El módulo de metas incluye vivienda al contado o con cuota inicial y objetivos personalizados.

## Uso

- La portada permite iniciar sesión con Google o probar la web guardando los datos en este navegador. La barra de navegación aparece al iniciar sesión. Los gráficos del presupuesto aparecen al registrar el primer ingreso o gasto.
- **Crear presupuesto** abre un formulario con cinco pasos. Indica los ingresos y el ahorro previo, estima tus gastos del día a día, revisa los pagos fijos y anota los pagos con fecha. El resumen muestra el saldo medio y los doce meses. Al pulsar **Guardar presupuesto** se guardan todos los datos de la persona seleccionada en una sola operación. Si ya tienes datos, abre **Presupuesto guiado** para retomarlos. Puedes seguir usando el registro manual.
- Para movilidad, comida, mercado, salidas y otros traslados puedes elegir importes por día, semana o mes. El cálculo diario multiplica por los días a la semana que elijas. El cálculo mensual usa 52 semanas entre 12 meses y redondea a centavos. Los movimientos muestran el equivalente mensual. La guía conserva la frecuencia y el importe originales para editarlos.
- Los presupuestos nuevos empiezan en soles (PEN). Cambia la moneda en la barra superior. Si hay importes, se convierten automáticamente. El cambio abarca a todas las personas de ese año. En el formulario se aplica al guardar. Las metas ya guardadas mantienen su moneda.
- En **Pagos fijos** pulsa **+** en la categoría que corresponda para agregar otro gasto. En **Suscripciones** encontrarás Netflix, ChatGPT y Spotify. También puedes usar **Agregar categoría** y elegir los meses de cobro con **Todo el año**.
- En **Con fecha** escribe un concepto, el primer vencimiento, la frecuencia y el monto de cada pago. Puedes elegir un gasto puntual o repetirlo cada 1 a 12 meses. Nido muestra las fechas y descuenta cada importe solo en el mes correspondiente. Si el día no existe, se usa el último de ese mes. La **Reserva mensual sin fecha** cubre imprevistos. Ajústala al programarlos para evitar duplicados.
- **Gastos mensuales** permite añadir pagos periódicos por persona, con meses de inicio y fin dentro del año. Por ejemplo, Netflix de enero a diciembre y la universidad de marzo a junio. Cada pago figura una vez en Movimientos. El selector de mes muestra los cobros recurrentes y el saldo tras todos los gastos. Los pagos anteriores sin fechas cubren el año entero.
- En **Presupuesto → Pagos programados** puedes revisar el calendario, añadir pagos y editar una serie. Los cumpleaños anteriores se conservan como pagos anuales. Para empezar otro año, elige **Solo pagos programados** si quieres llevar solo los que tienen fecha y se repiten. **Copiar** incluye también los demás movimientos, los puntuales y el ahorro previo.
- La galería de Inicio y Presupuesto alterna cada 2,8 segundos entre cuatro escenas de ahorro y planificación para la vivienda, la universidad, el mes y los viajes. Puedes elegir una ilustración, pausar y reanudar la rotación. Si el dispositivo pide reducir el movimiento, empieza en pausa.
- **Nueva meta** adapta los pasos a cada cálculo. Elige una tarjeta de casa, departamento, terreno, auto, viaje u otra meta. Solo el monto es obligatorio en el paso del precio. Puedes completar los datos a mano o usar un anuncio.
- **Calcular mi aporte** reparte el ahorro mensual necesario entre los participantes para el plazo en años y meses que elijas. **Calcular mi plazo** usa los aportes de cada persona para determinar el primer mes en que se alcanza el objetivo. Revisa el resumen y guarda la meta.
- Para vivienda puedes planificar el pago al contado, solo la inicial o la inicial seguida de un crédito. Indica la inicial como porcentaje o importe sobre el precio de hoy. El porcentaje se mantiene si cambia el precio. **Ya tengo la inicial** supone que dispones del pago inicial y los gastos de compra hoy. Permite pasar directamente a la simulación del préstamo.
- **Metas de ahorro** reúne todas las metas guardadas. Al abrir una tarjeta puedes revisar el resumen, editar cada paso o crear una copia para comparar escenarios. Usa las flechas para pasar de una meta a otra. Al salir, la aplicación avisa si quedan cambios sin guardar. Cada cálculo es independiente.
- Para compartir, cada persona inicia sesión y elige su **@usuario** en **Metas de ahorro → Crear usuario**. Usa de 3 a 24 letras de la a a la z, números o guiones bajos. En **Buscar usuarios**, escribe los primeros tres caracteres o más y elige la meta a compartir. También puedes pulsar **Compartir** en la tarjeta de esa meta. Al terminar el asistente puedes **Guardar e invitar**.
- Las invitaciones se aceptan o rechazan dentro de Nido. Los participantes ven el objetivo, el plazo, los ahorros y los aportes de la meta. El presupuesto personal, los cumpleaños y las demás metas siguen privados. Cada cuenta invitada puede actualizar su parte o salir. Si ya registraste a esa persona manualmente, elimina la fila manual cuando acepte.
- El creador puede retirar el acceso desde **Compartir**. Cambiar el nombre de usuario conserva las invitaciones. Eliminar la meta, cambiar la moneda o marcar que ya tienes la inicial retira los accesos. Las copias se guardan sin invitados.
- El acceso con Google en Clerk abre un espacio propio, separado de los datos de invitado del navegador. La API de Neon asocia los registros a la identidad verificada. Cada cuenta administra sus personas y sus metas. Una persona en el presupuesto es una partida que puedes editar, sin acceso automático a la cuenta.
- **Usar en meta de ahorro** lleva a la proyección el ahorro previo y el saldo mensual medio del año o persona seleccionada. Si el grupo tiene déficits, se descuentan antes de distribuir los aportes positivos. El presupuesto puede actualizarse sin cambiar las simulaciones guardadas.
- La aplicación interpreta los enlaces de venta públicos y, cuando corresponde, envía la URL al importador. Verifica siempre el precio y su moneda. Si el portal bloquea la lectura, puedes pegar el texto del anuncio para procesarlo en el navegador.
- Para tasas de ahorro y de aumento de precios se usan tasas efectivas anuales convertidas a mensuales. Los aportes se suman a fin de mes. El crédito se estima con el precio del mes de compra, descontando la inicial. Los gastos se suman al ahorro necesario y se pagan por separado.
- El simulador usa cuotas mensuales vencidas, TEA fija y doce períodos iguales al año. Parte de un ejemplo editable del 8% a 20 años. Los seguros y cargos se modelan como importes mensuales constantes. La última cuota puede variar por redondeo. El cronograma se puede descargar en CSV. Consulta las [fórmulas de Banco Pichincha](https://www.pichincha.pe/sites/default/files/2026-03/Formulas-y-ejemplos-hipotecario-mi-vivienda%20v18.03.26.pdf#page=2) y la [guía de la SBS](https://www.sbs.gob.pe/usuarios/aprende-con-la-sbs/aprende-sobre-creditos). El resultado es una estimación y no representa una oferta bancaria.

## Sueldo en planilla de Perú

En **Presupuesto → Ingreso → Sueldo** puedes registrar un neto conocido o seleccionar **Sueldo bruto** para estimar los depósitos de cada mes. La opción bruta se abre por defecto en presupuestos nuevos en soles. Los sueldos guardados antes de esta función conservan su importe. La boleta supone residencia en Perú, remuneración asegurable constante durante todo el año y un empleador. Si seleccionas un solo mes, se registra únicamente ese pago de la proyección anual.

El cálculo de [quinta categoría](https://personas.sunat.gob.pe/trabajador-dependiente/como-me-deben-hacer-retencion-impuesto) deduce siete [UIT](https://www.sunat.gob.pe/indicestasas/uit.html), aplica la escala progresiva y descuenta las retenciones previas según el mes. Incluye las [gratificaciones y la bonificación extraordinaria](https://cdn.www.gob.pe/uploads/document/file/3321103/guia_gratificaciones.pdf#page=10) seleccionadas. Los otros descuentos se restan del neto. Los ajustes personales de la declaración anual, ingresos variables, varios empleadores y períodos laborales incompletos quedan fuera de esta estimación.

Elige [ONP](https://orientacion.sunat.gob.pe/08-tasa-y-calculo-del-aporte-al-snp-onp) o [AFP por saldo o por flujo](https://www.sbs.gob.pe/app/spp/empleadores/comisiones_spp/paginas/comision_prima.aspx). La prima AFP usa los [topes trimestrales de la SBS](https://www.sbs.gob.pe/app/stats/EstadisticaSistemaFinancieroResultados.asp?c=S-397) de 2025 y 2026. Para [2027 y 2028](https://www.sbs.gob.pe/noticia/detallenoticia/idnoticia/4032) se aplica una prima del 1,12 %. Las comisiones de flujo son las de diciembre de 2026. Si faltan datos para otro año se muestran los supuestos de referencia de 2026 y se permite ajustar la UIT pendiente.

El selector junto al importe indica la moneda en que recibes el sueldo. Puedes elegir PEN, USD, EUR, MXN o COP. Nido conserva el importe original, calcula la planilla en soles y convierte cada depósito neto a la moneda del presupuesto. Reabrir un sueldo guardado mantiene la conversión de ese registro. Los totales, el CSV y los aportes a metas usan únicamente los netos. Las gratificaciones incluidas en el cálculo no deben registrarse por segunda vez.

Las conversiones usan cotizaciones de referencia de [Frankfurter](https://frankfurter.dev/) y, como respaldo, [Exchange API](https://github.com/fawazahmed0/exchange-api). Para la UF chilena se consulta [mindicador.cl](https://mindicador.cl/). Solo se solicitan cotizaciones públicas. Los importes se convierten en el navegador. La caché dura 12 horas y puede servir de respaldo hasta siete días si falla la conexión. Si no hay cotización disponible, vuelve a intentar la operación.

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
