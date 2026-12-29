import assert from 'node:assert/strict'
import {test} from 'node:test'
import {fxFactor} from '../src/exchange.ts'

const day = 86_400_000
let id = 0
const reload = () => import('../src/exchange.ts?test=' + (++id))
const quote = (quote, rate) => ({base:'PEN',quote,rate})

async function setup(t, handler) {
  const storage = new Map()
  const original = Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key => storage.get(key) ?? null,
    setItem:(key,value) => storage.set(key,value)
  }})
  t.after(() => {
    if (original) Object.defineProperty(globalThis,'localStorage',original)
    else delete globalThis.localStorage
  })
  const calls = []
  t.mock.method(globalThis,'fetch', async (url, options) => {
    calls.push({url,options})
    return Response.json(handler(url))
  })
  return {calls,storage,...await reload()}
}

test('los factores cruzados usan una sola base y rechazan factores inválidos', () => {
  const rates = {PEN:1,USD:0.25,EUR:0.2}
  assert.equal(fxFactor(rates,'USD','USD'),1)
  assert.equal(fxFactor(rates,'USD','PEN'),4)
  assert.equal(fxFactor(rates,'USD','EUR'),0.8)
  assert.equal(fxFactor(rates,'EUR','USD'),1.25)
  for (const n of [undefined,0,-1,Infinity,NaN,'1']) {
    assert.throws(() => fxFactor({USD:n},'USD','PEN'))
    assert.throws(() => fxFactor({USD:n},'PEN','USD'))
  }
})

test('soles sin red, solicitudes simultáneas compartidas y sin datos personales', async t => {
  const {loadRates,calls} = await setup(t,()=>[quote('USD',0.25),quote('EUR',0.2),quote('COP',0)])
  assert.deepEqual(await loadRates('PEN','PEN'),{PEN:1})
  assert.equal(calls.length,0)
  const [a,b] = await Promise.all([loadRates('USD'),loadRates('EUR')])
  assert.deepEqual(a,{PEN:1,USD:0.25,EUR:0.2})
  assert.deepEqual(a,b)
  assert.equal(calls.length,1)
  assert.equal(calls[0].url,'https://api.frankfurter.dev/v2/rates?base=PEN')
  assert.equal(calls[0].options.credentials,'omit')
  assert.equal(calls[0].options.referrerPolicy,'no-referrer')
  assert.equal(calls[0].options.body,undefined)
  assert.ok(calls[0].options.signal instanceof AbortSignal)
})

test('si la primera fuente no cubre el par, usa una tabla alternativa completa', async t => {
  const {loadRates,calls} = await setup(t,url=>url.includes('frankfurter')
    ? [quote('USD',0.2),quote('MXN',-3)] : {pen:{usd:0.25,mxn:5.4,cop:913}})
  const rates = await loadRates('MXN','USD')
  assert.equal(fxFactor(rates,'USD','MXN'),21.6)
  await loadRates('COP')
  assert.equal(calls.length,2)
})

test('solo la UF solicita el índice chileno y lo divide contra el peso', async t => {
  const {loadRates,calls} = await setup(t,url=>url.includes('mindicador')
    ? {serie:[{valor:40000}]} : [quote('CLP',250)])
  await loadRates('CLP')
  assert.equal(calls.length,1)
  const rates = await loadRates('CLF')
  assert.equal(fxFactor(rates,'CLF','PEN'),160)
  assert.equal(fxFactor(rates,'CLF','CLP'),40000)
  assert.equal(calls.length,2)
})

test('la caché sobrevive a una recarga y caduca tras siete días sin conexión', async t => {
  let now = Date.UTC(2026,11,28)
  t.mock.method(Date,'now',()=>now)
  let online = true
  const {loadRates,calls} = await setup(t,()=>{
    if (!online) throw new Error('Sin conexión')
    return [quote('USD',0.25)]
  })
  await loadRates('USD')
  online = false
  const app = await reload()
  assert.equal((await app.loadRates('USD')).USD,0.25)
  assert.equal(calls.length,1)
  now += day
  assert.equal((await app.loadRates('USD')).USD,0.25)
  assert.equal(calls.length,3)
  now += 7*day
  await assert.rejects(app.loadRates('USD'),/cotización/)
  online = true
  assert.equal((await app.loadRates('USD')).USD,0.25)
})
