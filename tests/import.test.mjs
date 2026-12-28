import test from 'node:test'
import assert from 'node:assert/strict'
import { importListing } from '../src/importListing.ts'

const page = 'https://inmuebles.pe/ficha/441020'
const blocked = async () => {throw new TypeError('Failed to fetch')}
const offline = { send: async()=>{throw new Error('No debe acceder a la red')} }

test('lee el texto directamente aunque el enlace no sea válido', async()=>{
  const result=await importListing('javascript:void(0)',{
    ...offline, endpoint:'https://api.ejemplo.com', text:'Departamento en venta · 70 m² · S/ 495,000 · 2 dormitorios',
  })
  assert.deepEqual([result.price, result.currency, result.area, result.bedrooms, result.url],[495000,'PEN',70,2,''])
})

test('detecta precio explícito de URL con parámetros y formatos locales', async()=>{
  for(const [suffix,currency,price] of [
    ['?precio=145000&moneda=USD','USD',145000],
    ['?price=325000&currency=pen','PEN',325000],
    ['?price=320500.00','PEN',320500],
    ['?price=145.000%2C50%20EUR','EUR',145000.5],
    ['/departamento-en-venta-usd-140000','USD',140000],
    ['/casa-en-venta-325000-soles','PEN',325000],
    ['/casa-precio-240000','PEN',240000],
  ]){
    const result = await importListing(page+suffix,offline)
    assert.deepEqual([result.currency,result.price],[currency,price],suffix)
  }
})

test('descarta números de ficha, áreas, límites de búsqueda y alquileres', async()=>{
  for(const suffix of ['','?id=345000&currency=USD','?precio_min=590000','/casa-venta-12345678-180-m2','/alquiler-usd-300','?price=200&price=300']){
    await assert.rejects(importListing(page+suffix,{send:blocked}),/portal/,suffix)
  }
})

test('rechaza direcciones privadas antes de consultar la red',async()=>{
  for(const address of ['https://127.0.0.1/?price=120','https://local.internal/','ftp://inmuebles.pe/','https://un:dos@inmuebles.pe']){
    await assert.rejects(importListing(address,offline),/enlace público/)
  }
})

test('extrae precio de un portal con CORS sin enviar cookies',async()=>{
  const calls=[]
  const result=await importListing(page,{send:async(url,opts)=>{
    calls.push([url,opts.mode,opts.credentials,opts.referrerPolicy])
    return new Response('<script type="application/ld+json">{"@type":"Offer","price":150000,"priceCurrency":"USD"}</script>',
      {headers:{'Content-Type':'text/html; charset=utf-8'}})
  }})
  assert.deepEqual(calls,[[page,'cors','omit','no-referrer']])
  assert.deepEqual([result.price,result.currency],[150000,'USD'])
})

test('el servicio opcional solo recibe el enlace validado, sin fragmento',async()=>{
  const endpoint='https://api.inmuebles.pe/import'
  const calls=[]
  const result=await importListing(page+'#foto',{endpoint,send:async(url,opts)=>{
    calls.push([url,opts.method,JSON.parse(opts.body),opts.credentials])
    return Response.json({url:page,title:'Casa',price:325000,currency:'PEN'})
  }})
  assert.deepEqual(calls,[[endpoint,'POST',{url:page},'omit']])
  assert.equal(result.price,325000)
})

test('conserva errores claros ante bloqueos, páginas enormes y precios engañosos',async()=>{
  for(const body of ['Cuota mensual: S/ 350','Datos pendientes','<div class="price">US$ 100</div><div class="price">US$ 300</div>','S/ 4000'+' '.repeat(4194304)]){
    await assert.rejects(importListing(page,{send:async()=>new Response(body)}),/precio de venta|demasiado grande/)
  }
})
