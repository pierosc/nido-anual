import assert from 'node:assert/strict'
import test from 'node:test'
import { emptyCare, expiryDate, hasCare, productFlags, productStatus, readCare } from '../src/routines/careData.ts'

const cream={id:'a',name:'Crema',brand:'Lima',zone:'Manos',level:50,note:'Sin perfume',
  opened:'2026-10-31',months:3,expiry:'2027-03-15'}
const today='2027-01-01'
const entry={mood:'Bien',tags:['Frescura','Suavidad'],note:'Me gustó la textura.'}

test('se conserva un cuidado completo y se reconoce un diario sin productos',()=>{
  const care={products:[cream],journal:{[today]:entry}}
  assert.deepEqual(readCare(JSON.parse(JSON.stringify(care))),care)
  assert.ok(hasCare(care))
  assert.ok(hasCare({...emptyCare(),journal:care.journal}))
  assert.ok(hasCare({...emptyCare(),products:[cream]}))
  assert.equal(hasCare(emptyCare()),false)
  assert.equal(hasCare(undefined),false)
})

test('la lectura de productos descarta identificadores duplicados y fechas inválidas y corrige campos opcionales',()=>{
  const odd={id:'dos',name:' Gel ',zone:'otra',level:-7,opened:'2026-02-29',expiry:'ayer',months:0,brand:42}
  const products=[null,{},cream,{...cream,name:'Otra'},odd,{...odd,id:'tres',level:Infinity},{...odd,id:'a4',name:'   '}]
  assert.deepEqual(readCare({products}).products,[cream,
    {id:'dos',name:'Gel',zone:'Otro',level:0},{id:'tres',name:'Gel',zone:'Otro',level:100}])
  assert.deepEqual(readCare(null),emptyCare())
  assert.deepEqual(readCare({products:'a',journal:null}),emptyCare())
})

test('el diario admite ánimo, sensaciones y notas por separado, y elimina duplicados y fechas imposibles',()=>{
  const journal={'2027-02-29':entry,[today]:{tags:[null,'Frescura','Frescura','otra'],mood:8},
    '2027-01-02':{mood:'Mal'},'2027-01-03':{note:' Nota '},'2027-01-04':{tags:[],note:'  '},'2027-01-05':null}
  assert.deepEqual(readCare({journal}).journal,{[today]:{tags:['Frescura']},
    '2027-01-02':{mood:'Mal',tags:[]},'2027-01-03':{note:'Nota',tags:[]}})
})

test('el plazo después de abrir respeta el fin de mes y no supera el vencimiento impreso',()=>{
  assert.equal(expiryDate(cream),'2027-01-31')
  assert.equal(expiryDate({...cream,months:4}),'2027-02-28')
  assert.equal(expiryDate({...cream,months:5}),'2027-03-15')
  assert.equal(expiryDate({...cream,opened:'2028-01-31',months:1,expiry:undefined}),'2028-02-29')
  assert.equal(expiryDate({...cream,months:1e60}),cream.expiry)
  assert.equal(expiryDate({...cream,opened:undefined}),cream.expiry)
  assert.equal(expiryDate({...cream,opened:undefined,expiry:undefined}),undefined)
})

test('los avisos distinguen nivel bajo, agotado y vencimientos de hasta 30 días',()=>{
  assert.equal(productStatus(cream,'2026-12-31'),'')
  assert.equal(productStatus(cream,today),'Por vencer')
  assert.equal(productStatus(cream,'2027-01-31'),'Vence hoy')
  assert.equal(productStatus(cream,'2027-02-01'),'Vencido')
  assert.equal(productStatus({...cream,level:20},'2026-12-31'),'Por reponer')
  assert.equal(productStatus({...cream,level:21},'2026-12-31'),'')
  assert.equal(productStatus({...cream,level:0},today),'Agotado')
  assert.deepEqual(productFlags({...cream,level:5},today),{expiry:'2027-01-31',expired:false,soon:true,low:true})
})
