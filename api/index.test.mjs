import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { generateKeyPair, SignJWT, exportJWK, createLocalJWKSet } from 'jose'
import { makeApi, clerkVerifier } from './index.mjs'
import { exampleBudget } from '../src/budget.ts'
import { example } from '../src/model.ts'

const issuer='https://example.clerk.accounts.dev'
const origin='https://pierosc.github.io'
const data={book:{year:2026,years:{'2026':exampleBudget(2026)}},plans:[{id:'plan',title:'Casa',plan:example,updated:Date.now()}]}
const db=new PGlite()
const {publicKey,privateKey}=await generateKeyPair('RS256')
const jwks=createLocalJWKSet({keys:[await exportJWK(publicKey)]})
const verify=clerkVerifier(issuer,origin,jwks)
const api=makeApi({db,origin,identify:verify})

function signed(sub,override={}){
  const now=Math.floor(Date.now()/1000)
  return new SignJWT({iss:issuer,azp:origin,sub,exp:now+60,iat:now,nbf:now-5,sid:'sess_test',...override})
    .setProtectedHeader({alg:'RS256'}).sign(privateKey)
}
const ana=await signed('user_ana')
const alex=await signed('user_alex')
function send(method,path,token,body,handler=api,source=origin){
  const headers={Origin:source,'Content-Type':'application/json'}
  if(token)headers.Authorization='Bearer '+token
  return handler.fetch(new Request('https://api.example.com'+path,{
    method,headers,body:typeof body==='string'?body:JSON.stringify(body),
  }))
}
before(async()=>db.exec(await readFile(new URL('./schema.sql',import.meta.url),'utf8')))
after(async()=>db.close())

test('salud y preflight de Pages sin filtrar datos',async()=>{
  assert.deepEqual(await (await send('GET','/health')).json(),{ok:true})
  const preflight=await send('OPTIONS','/state')
  assert.equal(preflight.status,204)
  assert.equal(preflight.headers.get('access-control-allow-origin'),origin)
  assert.match(preflight.headers.get('access-control-allow-headers'),/Authorization/)
  const denied=await send('GET','/state',ana,undefined,api,'https://unrelated.example')
  assert.equal(denied.status,403)
  assert.ok(!denied.headers.has('access-control-allow-origin'))
})

test('comprueba origen, usuario, sesión, firma y tiempo antes de consultar Postgres',async()=>{
  const cases=[null,'invalid',await signed('user_ana',{azp:'https://different.example'}),await signed('x'),
    await signed('user_ana',{iss:'https://other.example.com'}),await signed('user_ana',{exp:1}),
    await signed('user_ana',{nbf:4102444800}),await signed('user_ana',{sts:'pending'}),
    await signed('user_ana',{sid:''})]
  let queried=false
  const handler=makeApi({db:{query(){queried=true}},identify:verify})
  for(const token of cases){
    const res=await send('PUT','/state',token,{},handler)
    assert.equal(res.status,401)
    assert.equal(res.headers.get('access-control-allow-origin'),origin)
    assert.equal(res.headers.get('cache-control'),'no-store')
  }
  assert.equal(queried,false)
})

test('aislamiento por cuenta, alta y actualizaciones simultáneas sobre PostgreSQL',async()=>{
  assert.deepEqual(await (await send('GET','/state',ana)).json(),{revision:0,data:null})
  const first=await send('PUT','/state',ana,{revision:0,data})
  assert.deepEqual(await first.json(),{revision:1})
  assert.equal((await send('PUT','/state',ana,{revision:0,data})).status,409)
  assert.deepEqual(await (await send('GET','/state?clerk_id=user_ana',alex)).json(),{revision:0,data:null})
  assert.equal((await send('PUT','/state',alex,{revision:1,data})).status,409)
  const empty={book:{year:2026,years:{}},plans:[]}
  const another=await send('PUT','/state',alex,{revision:0,data:empty})
  assert.equal(another.status,200)
  assert.deepEqual(await (await send('GET','/state',ana)).json(),{revision:1,data})
  const attempts=await Promise.all([send('PUT','/state',ana,{revision:1,data}),send('PUT','/state',ana,{revision:1,data})])
  assert.deepEqual(attempts.map(r=>r.status).sort(),[200,409])
  assert.deepEqual(await (await send('GET','/state',alex)).json(),{revision:1,data:empty})
  assert.deepEqual(await (await send('GET','/state',ana)).json(),{revision:2,data})
})

test('guarda y recupera periodos de gastos mensuales junto con los movimientos anteriores',async()=>{
  const token=await signed('user_monthly')
  const payload=structuredClone(data)
  payload.book.years[2026].people[0].entries.push({
    id:'u',name:'Universidad',kind:'expense',category:'Educación',amount:350.50,month:0,firstMonth:3,lastMonth:7,
  })
  const response=await send('PUT','/state',token,{revision:0,data:payload})
  assert.equal(response.status,200)
  assert.deepEqual(await (await send('GET','/state',token)).json(),{revision:1,data:payload})
})

test('conserva el sueldo bruto con el neto de referencia y los parámetros de la boleta', async()=>{
  const token=await signed('user_payroll')
  const payload=structuredClone(data)
  const budget=payload.book.years[2026]
  budget.currency='PEN'
  budget.people[0].entries.push({
    id:'pay',name:'Sueldo',kind:'income',category:'Sueldo',month:0,amount:3751.67,
    payroll:{gross:4500,year:2026,pension:'onp',health:'essalud',benefit:'full',other:0,exchange:1,uit:5500},
  })
  const response=await send('PUT','/state',token,{revision:0,data:payload})
  assert.equal(response.status,200)
  assert.deepEqual(await (await send('GET','/state',token)).json(),{revision:1,data:payload})
})

test('conserva la estrategia, la inicial y el crédito junto a las metas anteriores',async()=>{
  const token=await signed('user_planning')
  const plan={
    ...example,mode:'down',strategy:'deadline',initialReady:true,
    loan:{tea:8.35,years:20,insurance:11.75,fees:2.50},
  }
  const saved={id:'mortgage',title:'Mi departamento',plan,updated:Date.now()}
  const payload={...data,plans:[...data.plans,saved]}
  const response=await send('PUT','/state',token,{revision:0,data:payload})
  assert.equal(response.status,200)
  assert.deepEqual(await (await send('GET','/state',token)).json(),{revision:1,data:payload})
})

test('rechaza una identidad en el cuerpo, objetos inválidos y cuerpos excesivos',async()=>{
  const bad=structuredClone(data)
  bad.book.years[2026].people[0].entries[0].amount=-10
  for(const update of [{revision:0,data,clerk_id:'user_test'},{revision:-1,data},{revision:0,data:bad},'invalid']){
    assert.equal((await send('PUT','/state',ana,update)).status,400)
  }
  assert.equal((await send('PUT','/state',ana,'x'.repeat(1024*1024+1))).status,413)
})

test('el importador recibe solo la URL, bloquea destinos inválidos y limita consultas',async()=>{
  const calls=[]
  const handler=makeApi({readListing:async(...args)=>{calls.push(args);return {price:100000,currency:'USD'}}})
  const url='https://example.com/propiedad'
  for(const body of [{url,people:[]},{url:'https://localhost.local'},{url:'http://127.0.0.1/'},{}])
    assert.equal((await send('POST','/import',null,body,handler)).status,400)
  assert.equal(calls.length,0)
  for(let i=0;i<24;i++)assert.equal((await send('POST','/import',null,{url},handler)).status,200)
  assert.deepEqual(calls[0],[url])
  const limited=await send('POST','/import',null,{url},handler)
  assert.equal(limited.status,429)
  assert.ok(limited.headers.has('retry-after'))
})
test('no expone detalles internos ante fallos del motor',async()=>{
  const handler=makeApi({identify:verify,db:{async query(){throw new Error('datos internos')}}})
  const res=await send('GET','/state',ana,undefined,handler)
  assert.equal(res.status,503)
  assert.doesNotMatch(await res.text(),/datos internos/)
})

