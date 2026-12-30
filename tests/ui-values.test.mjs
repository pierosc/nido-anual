import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseAmount, example, ceilCent, span, asCurrency, goalFor, dateAt, currencyOptions } from '../src/model.ts'

test('todos los selectores de moneda ofrecen las mismas cuatro opciones en orden',()=>{
  assert.deepEqual(currencyOptions,[
    ['PEN','PEN · sol peruano'],
    ['USD','USD · dólar estadounidense'],
    ['EUR','EUR · euro'],
    ['MXN','MXN · peso mexicano']
  ])
})

test('interpreta separadores locales al pegar montos',()=>{
  for (const s of ['S/ 152.560,45', '$152,560.45', '152 560,45', '152560.45']) assert.equal(parseAmount(s),152560.45)
  assert.equal(parseAmount('120,000'),120000)
  assert.equal(parseAmount('4,5'),4.5)
  assert.equal(parseAmount(''),0)
})
test('los importes de la ficha ya están en la moneda nueva',()=>{
  assert.equal(asCurrency(example,'PEN',3.5).price,420000)
  const converted = asCurrency(example,'PEN',3.5,{price:450000,currency:'PEN'})
  assert.equal(converted.price,450000)
  assert.equal(converted.people[0].monthly,3500)
  assert.equal(converted.people[0].saved,49000)
  assert.equal(converted.years,5)
  assert.equal(example.people[0].monthly,1000)
})
test('muestra fechas mensuales y redondea los aportes hacia arriba',()=>{
  assert.equal(dateAt(2,new Date(2025,11,31)),'Febrero de 2026')
  assert.equal(span(13),'1 año y 1 mes')
  assert.equal(ceilCent(100/3),33.34)
  assert.equal(ceilCent(0.1+0.2),0.3)
  assert.equal(goalFor('Departamento en venta','Casa'),'Departamento')
})
