import test from 'node:test'
import assert from 'node:assert/strict'
import {detectPayment} from '../src/mail/parse.ts'

const base = {from:'Banco <avisos@banco.example>',receivedAt:'2026-12-01T02:30:00.000Z'}
const detect = (subject,text='',other={})=>detectPayment({...base,subject,text,...other})

test('el texto pegado conserva la fecha escrita aunque el período empiece en otro día',()=>{
  const text='Realizaste una compra en Plaza Vea por S/ 160.00\nFecha de operación: 29/11/2026'
  const pasted=detectPayment({...base,subject:'',text,receivedAt:'2026-01-01T12:00:00-05:00'},true)
  assert.equal(pasted.date,'2026-11-29')
  assert.equal(pasted.amount,160)
  assert.equal(pasted.name,'Plaza Vea')
})

test('compra con tarjeta usa la fecha de operación y el total, no la comisión ni el saldo',()=>{
  assert.deepEqual(detect('Notificación de consumo con tarjeta',
    'Realizaste una compra en PLAZA VEA.\nFecha de operación: 29/11/2026\nMonto: S/. 1,243.50\nComisión: S/ 3.00\nSaldo disponible: S/ 17,500.45'),{
    name:'Plaza Vea',kind:'expense',amount:1243.5,currency:'PEN',category:'Alimentación',date:'2026-11-29'
  })
})

test('abonos de haberes se registran como ingreso, con soles, coma decimal y fecha de Lima',()=>{
  assert.deepEqual(detect('Depósito de haberes','Se abonaron 4.500,75 soles a tu cuenta ****4598.'),{
    name:'Sueldo',kind:'income',amount:4500.75,currency:'PEN',category:'Sueldo',date:'2026-11-30'
  })
})

test('distingue cobros y envíos locales sin guardar personas ni datos bancarios',()=>{
  for(const [subject,body,name,kind] of [
    ['Yape','Alguien te yapeó S/ 15.50','Yape recibido','income'],
    ['Yapeaste S/ 15.50 a Carolina','Celular 912345678','Yape enviado','expense'],
    ['Plin','Recibiste un Plin por PEN 15.50 de César, DNI 12345678','Plin recibido','income'],
    ['PLIN','Enviaste S/ 15.50 a un contacto','Plin enviado','expense'],
    ['Transferencia recibida','Importe: PEN 15,50 a cuenta 192-123-456','Transferencia recibida','income'],
    ['Transferencia a terceros','Importe: S/ 15.50 a otra persona','Transferencia enviada','expense'],
  ]) {
    assert.deepEqual(detect(subject,body),{name,kind,amount:15.5,currency:'PEN',category:'Otros',date:'2026-11-30'})
  }
})

test('lee avisos de suscripciones y recibos en inglés sin confundir impuestos ni subtotales',()=>{
  assert.deepEqual(detect('Your receipt from OpenAI','Subtotal $20.00 Tax $3.60 Amount paid US$23.60 November 28, 2026'),{
    name:'ChatGPT',kind:'expense',amount:23.6,currency:'USD',category:'Suscripciones',date:'2026-11-28'
  })
  assert.deepEqual(detect('Recibimos tu pago','Total pagado 15,99 EUR. Fecha del pago: 25 de noviembre de 2026',
    {from:'Netflix <recibos@netflix.example>'}),{
    name:'Netflix',kind:'expense',amount:15.99,currency:'EUR',category:'Suscripciones',date:'2026-11-25'
  })
  assert.equal(detect('Payment successful','Your payment was successful. Total charged: $42.00').kind,'expense')
  assert.equal(detect('Payment received from a client','You received USD 2,000.00 in your account').kind,'income')
})

test('montos con divisa antes o después y separadores locales',()=>{
  for(const [value,currency,amount] of [
    ['S/22','PEN',22],['MXN 5,200.33','MXN',5200.33],['US$45.67','USD',45.67],
    ['COP 100.000','COP',100000],['£1,340.50','GBP',1340.50],['1 234,10 euros','EUR',1234.1]
  ]){
    const notice=detect('Tu compra fue aprobada','Compraste en Uber por '+value)
    assert.equal(notice?.category,'Transporte',value)
    assert.equal(notice.currency,currency)
    assert.equal(notice.amount,amount)
  }
})

test('no registra OTP, promociones, pagos fallidos, pendientes, saldos ni transferencias propias',()=>{
  for(const message of [
    'Tu código de seguridad para confirmar la compra por S/ 250.00 es 123456',
    'Tu compra fue rechazada. Monto S/ 999. Vuelve a intentarlo.',
    'Compra no autorizada por S/ 55.00', 'Payment declined. Your receipt: $225.00',
    'Realizaste una compra por S/ 89.00. Pago pendiente de confirmación.',
    'Tu recibo de pago vence mañana. Total de S/ 400', 'Promoción. Ahorra hasta S/ 25 en tu compra',
    'Has recibido una oferta exclusiva de S/ 300', 'Tu saldo disponible es S/ 500.00',
    'Estado de cuenta. Realizaste una compra por S/ 100',
    'Transferencia exitosa entre tus cuentas por S/ 120.00',
    'Transferencia recibida. Saldo disponible S/ 290', 'Recibiste un correo con una factura de S/ 200',
    'Tu suscripción a Spotify se cobrará el viernes por S/ 20.00',
    'Se realizó un pago pendiente de aprobación por USD 20',
  ]) assert.equal(detect(message),null,message)
})

test('ignora importes ausentes, mal formados, ambiguos o no positivos',()=>{
  for(const value of ['0.00 soles','PEN 0','S/ -15.00','120.00','S/ 1.1.00','S/ 4.5000','S/ 2.00 y S/ 8.00']){
    assert.equal(detect('Compra aprobada',value),null,value)
  }
  assert.equal(detect('Pagaste S/ 22','',{receivedAt:'inválida'}),null)
})

test('descarta fechas imposibles y limita los nombres a conceptos, sin copiar remitentes ni enlaces',()=>{
  assert.deepEqual(detect('Compra aprobada','Monto S/ 47. Fecha: 31/11/2026. Lugar: https://example.com/156',
    {from:'Finanzas <persona@banco.example>'}),{
    name:'Compra',kind:'expense',category:'Otros',amount:47,currency:'PEN',date:'2026-11-30'
  })
  assert.equal(detect('Pago realizado','2026-11-26 compra en restaurante por 55 soles. Si no reconoces el pago, llama a tu banco.').date,'2026-11-26')
})

test('reconoce alertas cortas y separa la advertencia de seguridad al pie del recibo',()=>{
  const alert=detect('BBVA · Compra por S/ 25.90','Usaste tu tarjeta en Rappi. Si no reconoces el pago, bloquea tu tarjeta. Nunca compartas tu clave SMS.')
  assert.equal(alert.name,'Rappi')
  assert.equal(alert.amount,25.9)
  assert.equal(detect('Tu compra fue aprobada','Importe S/ 49').kind,'expense')
  assert.equal(detect('Gracias por tu compra', 'Importe de la compra: 22,50 EUR').amount,22.5)
  assert.equal(detect('Te llegó una transferencia','Abono en cuenta por S/ 152.50').kind,'income')
  for(const message of [
    'Notificación de compra por S/ 500 pendiente', 'Confirma tu compra por S/ 88',
    'Pago no autorizado. Tu tarjeta fue utilizada por USD 250', 'Has recibido un cupón por S/ 400',
    'Transferencia recibida. Monto S/ 10. Monto S/ 12',
  ]) assert.equal(detect(message),null,message)
})
