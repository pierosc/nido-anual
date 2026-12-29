export type MailNotice = {subject:string, from:string, text:string, receivedAt:string}
export type Detected = {
  name:string, amount:number, currency:string, kind:'income'|'expense', category:string, date:string
}

const clean = (value:string) => value.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
  .replace(/[\u200b-\u200f\u202a-\u202e\ufeff]/g,'').replace(/\s+/g,' ').trim()
const lima = new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Lima',year:'numeric',month:'2-digit',day:'2-digit'})
const monthNames = ['ene|jan','feb','mar','abr|apr','may','jun','jul','ago|aug','sep|set','oct','nov','dic|dec']

function paymentDate(text:string, receivedAt:string, pasted:boolean) {
  const received = new Date(receivedAt)
  if (!Number.isFinite(received.valueOf())) return
  const fallback = lima.format(received)
  // Distingue la fecha de la operación de las fechas de vencimiento o próximos cobros.
  const labeled = text.match(/\b(?:fecha(?: y hora)?(?: (?:de (?:la )?|del )(?:operacion|movimiento|pago|compra|transferencia))?|(?:transaction|payment|purchase) date)\s*[:-]?\s*(.{1,45})/)
  const source = labeled?.[1] ?? text.slice(0,900)
  const iso = source.match(/\b(20\d\d)-(\d\d)-(\d\d)\b/)
  const local = source.match(/\b(\d{1,2})[./-](\d{1,2})[./-](20\d\d)\b/)
  const named = source.match(/\b(\d{1,2}) (?:de )?([a-z]{3,10})\.? (?:de )?(20\d\d)\b/)
  const english = source.match(/\b([a-z]{3,9})\.? (\d{1,2}),? (20\d\d)\b/)
  const word = named?.[2] ?? english?.[1]
  const month = word ? monthNames.findIndex(m=>m.includes(word.slice(0,3)))+1 : 0
  const y = Number(iso?.[1] ?? local?.[3] ?? named?.[3] ?? english?.[3])
  const m = Number(iso?.[2] ?? local?.[2] ?? month)
  const d = Number(iso?.[3] ?? local?.[1] ?? named?.[1] ?? english?.[2])
  const day = new Date(Date.UTC(y,m-1,d))
  if (day.getUTCMonth()!==m-1 || day.getUTCDate()!==d) return fallback
  const age = (Date.parse(fallback)-day.valueOf())/86400000
  return pasted || (age>=-1 && age<=45) ? day.toISOString().slice(0,10) : fallback
}

// Exige moneda explícita y valida los separadores antes de convertir.
const unit = /(?:s\/\.?|us\$|u\$s|usd\b|pen\b|mxn\b|cop\b|eur\b|gbp\b|soles?\b|dolares?\b|euros?\b|[$€£])/.source
const digits = /(?:\d{1,3}(?:[,. ]\d{3}){1,3}|\d{1,10})(?:[,.]\d{1,2})?/.source
const money = new RegExp('(?<![\\w.,-])(?:('+unit+')\\s*('+digits+')|('+digits+')\\s*(?:moneda\\s*:?\\s*)?('+unit+'))(?!\\d|[.,]\\d)','g')

function readAmount(text:string) {
  let best:Pick<Detected,'amount'|'currency'>|undefined
  let score = -1
  let ambiguous = false
  for (const match of text.matchAll(money)) {
    const before = text.slice(Math.max(0,match.index!-80),match.index).trimEnd().replace(/[:=-]$/,'').trimEnd()
    if (/\b(?:saldo|balance|limite|credito disponible|deuda|ahorras|descuento|comision|impuesto|tax|igv|itf|tarifa|subtotal|propina|fee|pago minimo|hasta)\b[^:;\d]{0,30}$/.test(before)) continue
    const unit = match[1] ?? match[4]
    const raw = match[2] ?? match[3]
    const decimal = raw.match(/[.,](\d{1,2})$/)
    const whole = decimal ? raw.slice(0,decimal.index) : raw
    if (decimal && whole.includes(decimal[0][0])) continue
    const amount = Number(whole.replace(/[., ]/g,'')+'.'+(decimal?.[1] ?? '00'))
    if (!(amount>0 && amount<1e10)) continue
    const currency = unit.startsWith('s') ? 'PEN' : /^(eur|euro|€)/.test(unit) ? 'EUR' :
      unit==='£' ? 'GBP' : unit.includes('$') || unit.startsWith('dolar') ? 'USD' : unit.toUpperCase()
    const rank = /\b(?:total(?: (?:cobrado|pagado|de la compra|charged|paid))?|neto (?:abonado|depositado)|amount paid)$/.test(before) ? 3 :
      /\b(?:monto|importe|amount|valor)(?: (?:de la operacion|de la compra|transferido|abonado|enviado|recibido|pagado|del pago|del consumo))?$/.test(before) ? 2 :
      /\b(?:por|de|for|paid|received|yapeaste|yapeo|plinaste|recibiste|enviaste)$/.test(before) ? 1 : 0
    if (rank>score) {
      best = {amount,currency}
      score = rank
      ambiguous = false
    } else if (rank===score && (amount!==best?.amount || currency!==best.currency)) ambiguous = true
  }
  return ambiguous ? undefined : best
}

// Solo se guardan nombres del catálogo o conceptos genéricos. Nunca se copia
// directamente el remitente, el nombre de una persona o un número de cuenta.
const merchants:[RegExp,string,string][] = [
  [/\b(?:chatgpt|openai)\b/, 'ChatGPT', 'Suscripciones'],
  [/\bnetflix\b/, 'Netflix', 'Suscripciones'],
  [/\bspotify\b/, 'Spotify', 'Suscripciones'],
  [/\b(?:amazon prime|prime video)\b/, 'Amazon Prime', 'Suscripciones'],
  [/\byoutube premium\b/, 'YouTube Premium', 'Suscripciones'],
  [/\bdisney(?: plus|\+|\b)/, 'Disney+', 'Suscripciones'],
  [/\bicloud\b/, 'iCloud', 'Suscripciones'],
  [/\bplaza ?vea\b/, 'Plaza Vea', 'Alimentación'],
  [/\bwong\b/, 'Wong', 'Alimentación'],
  [/\btottus\b/, 'Tottus', 'Alimentación'],
  [/\bmetro\b/, 'Metro', 'Alimentación'],
  [/\brappi\b/, 'Rappi', 'Alimentación'],
  [/\bpedidos ?ya\b/, 'PedidosYa', 'Alimentación'],
  [/\buber eats\b/, 'Uber Eats', 'Alimentación'],
  [/\buber\b/, 'Uber', 'Transporte'],
  [/\bcabify\b/, 'Cabify', 'Transporte'],
  [/\bdidi\b/, 'DiDi', 'Transporte'],
  [/\bindrive\b/, 'inDrive', 'Transporte'],
  [/\b(?:farmacia|botica|inkafarma|mifarma)\b/, 'Farmacia', 'Salud'],
  [/\b(?:cineplanet|cinemark)\b/, 'Cine', 'Ocio'],
  [/\b(?:sedapal|luz del sur|movistar|entel|internet residencial)\b/, 'Pago de servicios', 'Servicios'],
  [/\b(?:universidad|colegio|matricula)\b/, 'Educación', 'Educación'],
  [/\b(?:alquiler|arriendo)\b/, 'Alquiler', 'Vivienda'],
  [/\b(?:restaurante|cafeteria|supermercado)\b/, 'Alimentación', 'Alimentación'],
  [/\b(?:suscripcion|subscription|membresia)\b/, 'Suscripción', 'Suscripciones'],
  [/\b(?:pago de tarjeta|pago de credito|cuota de prestamo)\b/, 'Pago de deuda', 'Deudas'],
]
const skip = [
  /\b(?:otp|token digital|codigo (?:de |para )?(?:verificacion|seguridad|confirmacion|autorizacion|validacion|compra|pago)|clave (?:dinamica|digital|sms)|verification code|one.time (?:password|code))\b/,
  /\b(?:rechazad[oa]|denegad[oa]|fallid[oa]|anulad[oa]|cancelad[oa]|declined|failed|cancelled|unsuccessful|sin exito|no (?:se )?(?:pudo|procesad[oa]|autorizad[oa]|aprobad[oa])|fondos insuficientes)\b/,
  /\b(?:pendiente|payment (?:due|pending|reminder)|amount due|vence|vencimiento de pago|recordatorio|por pagar|paga ahora|se (?:realizara|cobrara)|will be charged|programad[oa]|(?:confirma|autoriza|aprueba|valida) (?:tu|la|el) (?:pago|compra|operacion))\b/,
  /\b(?:promocion|oferta exclusiva|gana hasta|aprovecha|preaprobado|cashback de hasta|estado de cuenta|account statement|entre (?:tus|mis|sus) cuentas|cuentas propias|solicitud de (?:dinero|pago))\b/,
]
const incoming = [
  /\b(?:recibiste|has recibido|te llego) (?:(?:un |una )?(?:pago|transferencia|yape|plin|abono|deposito|remesa|devolucion)|dinero|s\/|pen |usd |us\$|\$|\d)/,
  /\b(?:te enviaron|te transfirieron|te (?:yapeo|yapearon|plineo|plinearon|depositaron|abonaron)|se (?:te |ha )?(?:abono|abonaron|depositado|deposito|depositaron))\b/,
  /\b(?:(?:transferencia|remesa) recibida|(?:dinero|pago|deposito|abono) recibido|abono (?:en|a|de)|deposito (?:en tu cuenta|de sueldo|de haberes)|(?:aviso|notificacion) de abono|reembolso (?:procesado|recibido|realizado))\b/,
  /\b(?:payment received from|money received|direct deposit|was credited|refund issued)\b/,
  /\byou(?:'ve| have)? received (?:a payment|money|a refund|a transfer|usd |us\$|pen |[$£€]|\d)/,
]
const outgoing = [
  /\b(?:yapeaste|plineaste|plinaste|pagaste|compraste|enviaste|transferiste|gastaste|consumiste)\b/,
  /\b(?:hiciste|realizaste|realizado|realizo) (?:una? |el |la )?(?:compra|consumo|pago|transferencia|retiro|envio)\b/,
  /\b(?:compra|transferencia|retiro|transaccion) (?:fue |ha sido |se realizo )?(?:exitosa|con exito|exitoso|confirmada|realizad[oa]|aprobad[ao]|enviada|a terceros)\b/,
  /\b(?:compra|consumo) (?:con (?:tu )?tarjeta|por (?:s\/|usd |pen |us\$|\$))/,
  /\b(?:pago|consumo|cargo|debito) (?:fue |ha sido |se realizo )?(?:realizado|aprobado|procesado|exitoso|con exito|confirmado|con tu tarjeta|de servicios)\b/,
  /\b(?:confirmacion|constancia|notificacion|alerta|comprobante|recibo) de (?:tu |la |una? )?(?:pago|consumo|compra|transferencia a terceros)\b/,
  /\b(?:(?:recibimos|hemos recibido|gracias por) tu (?:pago|compra)|se (?:ha )?(?:cargado|debito|debitaron|cobro)|tarjeta (?:fue utilizada|se utilizo))\b/,
  /\b(?:you (?:paid|sent|spent|were charged)|your (?:receipt|payment was successful)|payment (?:successful|succeeded|confirmed)|receipt from|thanks? (?:you )?for (?:your purchase|your payment|paying)|purchase (?:confirmed|approved))\b/,
]

export function detectPayment(mail:MailNotice, pasted=false):Detected|null {
  const subject = clean(mail.subject.slice(0,350))
  const body = clean(mail.text.slice(0,12000)).split(/\b(?:si (?:tu )?no (?:reconoces|realizaste)|if you (?:did not|don't)|nunca compartas|recuerda que nunca|mensaje reenviado|forwarded message)\b/,1)[0]
  const text = subject+' '+body
  if (skip.some(re=>re.test(text))) return null
  const credit = incoming.some(re=>re.test(text))
  const debit = outgoing.some(re=>re.test(text))
  if (debit===credit) return null
  const value = readAmount(text)
  const date = paymentDate(text,mail.receivedAt,pasted)
  if (!value || !date) return null
  const channel = /\byape/.test(text) ? 'Yape' : /\bplin/.test(text) ? 'Plin' : ''
  if (credit) {
    const salary = /\b(?:sueldo|salario|nomina|haberes|remuneracion|planilla|salary|payroll)\b/.test(text)
    const refund = /\b(?:reembolso|devolucion|refund)\b/.test(text)
    const name = salary ? 'Sueldo' : refund ? 'Reembolso' : channel ? channel+' recibido' : 'Transferencia recibida'
    return {...value,date,kind:'income',category:salary?'Sueldo':'Otros',name}
  }
  const context = text+' '+clean(mail.from.slice(0,200))
  const merchant = merchants.find(([pattern])=>pattern.test(context))
  const name = channel ? channel+' enviado' : /\b(?:transferencia|enviaste|transferiste|you sent)\b/.test(text) ? 'Transferencia enviada' :
    /\bretiro\b/.test(text) ? 'Retiro' : /\bcompra\b/.test(text) ? 'Compra' : 'Pago'
  return {...value,date,kind:'expense',category:merchant?.[2]??'Otros',name:merchant?.[1]??name}
}
