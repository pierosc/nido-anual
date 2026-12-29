import test from 'node:test'
import assert from 'node:assert/strict'
import { calendarEvent } from '../src/calendar.ts'

const payment = {
  year:2028, month:2, day:29, time:'09:05',
  title:'Cumpleaños de María & José + 1 #🎂', includeTitle:false,
}

test('Prepara una sola fecha de Google Calendar sin enviar el concepto ni importes por defecto', () => {
  const event = calendarEvent({ ...payment, amount:3210 })
  const url = new URL(event.url)
  assert.equal(url.origin + url.pathname, 'https://calendar.google.com/calendar/r/eventedit')
  assert.equal(url.searchParams.get('action'), 'TEMPLATE')
  assert.equal(url.searchParams.get('text'), 'Pago programado · Nido')
  assert.deepEqual([...url.searchParams.keys()].sort(), ['action','dates','etz','stz','text'])
  assert.equal(url.searchParams.get('stz'), Intl.DateTimeFormat().resolvedOptions().timeZone)
  assert.equal(url.searchParams.get('etz'), url.searchParams.get('stz'))
  assert.equal(event.start.getTime(), new Date(2028,1,29,9,5).getTime())
})

test('Mantiene el horario local al pasar de año y codifica el nombre solo si se elige', () => {
  const event = calendarEvent({ ...payment, year:2027, month:12, day:31, time:'23:55', includeTitle:true })
  const params = new URL(event.url).searchParams
  const stamp = date => date.toISOString().slice(0,19).replaceAll(':','').replaceAll('-','') + 'Z'
  assert.equal(params.get('text'), payment.title)
  assert.equal(params.get('dates'), [new Date(2027,11,31,23,55),new Date(2028,0,1,0,10)].map(stamp).join('/'))
})

test('No prepara otro día ante una fecha u hora inválida', () => {
  for (const time of ['', '24:30', '11:70', 'x']) assert.equal(calendarEvent({ ...payment, time }), null)
  assert.equal(calendarEvent({ ...payment, year:2027 }), null)
})
