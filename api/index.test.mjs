import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import { generateKeyPair, SignJWT, exportJWK, createLocalJWKSet } from 'jose'
import { makeApi, clerkVerifier } from './index.mjs'
import { exampleBudget } from '../src/budget.ts'
import { example } from '../src/model.ts'
import { toggleStep } from '../src/routines/model.ts'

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

const webp='data:image/webp;base64,UklGRkQAAABXRUJQVlA4WAoAAAAQAAAAAQAAAQAAQUxQSAUAAAAAAAAAAABWUDggGAAAADABAJ0BKgIAAgABQCYlpAADcAD+/TZoAA=='
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAADUlEQVR4AWJigAI4AwAAAP//Y0HangAAAAZJREFUAwAASAAFuIFDmQAAAABJRU5ErkJggg=='
function photoApi(){
  const files=new Map()
  const photos={
    async check(){},
    async put(user,file){files.set(user+'/'+file.key,file)},
    async get(user,key){return files.get(user+'/'+key)},
    async remove(user,key){files.delete(user+'/'+key)},
  }
  const handler=makeApi({db,origin,identify:verify,photos})
  return {
    files,photos,
    get:(token,key)=>send('GET','/photos/'+key,token,undefined,handler),
    save:(token,revision,items)=>send('PUT','/state?photos=1',token,{
      revision,data:{...data,book:{...data.book,wishes:{groups:[],items}}},
    },handler),
  }
}

test('guarda solo la clave en PostgreSQL y entrega la imagen únicamente a su propietario',async()=>{
  const {files,save,get}=photoApi()
  const user='user_photos_owner', owner=await signed(user), other=await signed('user_photos_other')
  const saved=await save(owner,0,[{id:'a',name:'Cámara',photo:webp}])
  assert.equal(saved.status,200)
  const result=await saved.json()
  const key=result.photoKeys[0].key
  assert.deepEqual(result,{revision:1,photoKeys:[{id:'a',key}]})
  assert.deepEqual([...files.keys()],[user+'/'+key])
  const {rows}=await db.query('SELECT data FROM public.nido_accounts WHERE clerk_id=$1',[user])
  assert.deepEqual(rows[0].data.book.wishes.items,[{id:'a',name:'Cámara',photoKey:key}])
  assert.equal((await get(null,key)).status,401)
  assert.equal((await get(other,key+'?clerk_id='+user)).status,404)
  assert.equal((await get(owner,'invalid')).status,404)
  assert.equal((await save(other,0,[{id:'b',photoKey:key}])).status,400)
  const image=await get(owner,key)
  assert.equal(image.status,200)
  assert.equal(image.headers.get('Content-Type'),'image/webp')
  assert.equal(image.headers.get('Cache-Control'),'private, no-store')
  assert.equal(image.headers.get('X-Content-Type-Options'),'nosniff')
  assert.match(image.headers.get('Content-Security-Policy'),/sandbox/)
  assert.deepEqual(Buffer.from(await image.arrayBuffer()),Buffer.from(webp.split(',')[1],'base64'))
})

test('retira las fotos reemplazadas o eliminadas solo al desaparecer su última referencia',async()=>{
  const {files,save,get}=photoApi()
  const owner=await signed('user_photos_remove')
  const initial=await (await save(owner,0,[{id:'a',photo:webp},{id:'b',photo:webp}])).json()
  const first=initial.photoKeys[0].key
  assert.equal(initial.photoKeys[1].key,first)
  assert.equal(files.size,1)
  const updated=await (await save(owner,1,[{id:'a',photoKey:first,photo:png},{id:'b',photoKey:first}])).json()
  const second=updated.photoKeys[0].key
  assert.notEqual(first,second)
  assert.equal(files.size,2)
  assert.equal((await get(owner,second)).headers.get('Content-Type'),'image/png')
  assert.equal((await save(owner,2,[{id:'a',photoKey:second}])).status,200)
  assert.equal((await get(owner,first)).status,404)
  assert.equal((await get(owner,second)).status,200)
  const replaced=await save(owner,3,[{id:'a',photoKey:second,photo:webp}])
  assert.equal(replaced.status,200)
  assert.equal((await get(owner,second)).status,404)
  assert.equal(files.size,1)
  assert.deepEqual(await (await save(owner,4,[])).json(),{revision:5})
  assert.equal(files.size,0)
})

test('si falla una subida, descarta el lote nuevo y conserva la revisión y la foto anteriores',async()=>{
  const {files,photos,save}=photoApi()
  const user='user_photos_failure', owner=await signed(user)
  const initial=await (await save(owner,0,[{id:'a',photo:webp}])).json()
  const first=initial.photoKeys[0].key
  const put=photos.put
  photos.put=async(user,file)=>{
    await put(user,file)
    if(file.type==='image/png')throw new Error('detalle interno')
  }
  const failed=await save(owner,1,[{id:'a',photo:png},{id:'b',photo:webp}])
  assert.equal(failed.status,503)
  assert.doesNotMatch(await failed.text(),/detalle interno/)
  assert.deepEqual([...files.keys()],[user+'/'+first])
  const persisted=await (await send('GET','/state',owner)).json()
  assert.equal(persisted.revision,1)
  assert.deepEqual(persisted.data.book.wishes.items,[{id:'a',photoKey:first}])
})

test('dos sesiones reemplazan la misma foto y el conflicto solo retira la subida perdedora',async()=>{
  const {files,photos,save,get}=photoApi()
  const user='user_photos_race', owner=await signed(user)
  assert.equal((await save(owner,0,[{id:'a',photo:webp}])).status,200)
  const uploaded=Promise.withResolvers(), resume=Promise.withResolvers()
  const put=photos.put
  photos.put=async(user,file)=>{
    await put(user,file)
    if(file.type==='image/png'){
      uploaded.resolve()
      await resume.promise
    }
  }
  const delayed=save(owner,1,[{id:'a',photo:png}])
  let winner
  try{
    await Promise.race([uploaded.promise,delayed.then(()=>assert.fail('La sesión debe esperar la subida'))])
    winner=await (await save(owner,1,[{id:'a',photo:webp}])).json()
    assert.equal(winner.revision,2)
  }finally{resume.resolve()}
  assert.equal((await delayed).status,409)
  const key=winner.photoKeys[0].key
  assert.deepEqual([...files.keys()],[user+'/'+key])
  assert.equal((await get(owner,key)).status,200)
  const persisted=await (await send('GET','/state',owner)).json()
  assert.equal(persisted.revision,2)
  assert.deepEqual(persisted.data.book.wishes.items,[{id:'a',photoKey:key}])
})

test('guarda rutinas sin presupuesto y actualiza sus pasos sin alterar el presupuesto, las metas ni los deseos',async()=>{
  const token=await signed('user_routines')
  const routine={
    id:'piel',name:'Cuidado facial',kind:'care',start:'2026-12-30',days:[1,3,5],time:'21:00',
    steps:[{id:'a',name:'Limpiar'},{id:'b',name:'Hidratar'}],done:{},
  }
  async function roundTrip(revision,payload){
    const response=await send('PUT','/state',token,{revision,data:payload})
    assert.equal(response.status,200)
    assert.deepEqual(await response.json(),{revision:revision+1})
    const state=await (await send('GET','/state',token)).json()
    assert.deepEqual(state,{revision:revision+1,data:payload})
    return state.data
  }
  const first=await roundTrip(0,{book:{year:2026,years:{},routines:[routine]},plans:[]})
  const combined=structuredClone(data)
  combined.book.wishes={groups:[{id:'casa',name:'Casa',icon:'🏠'}],items:[]}
  combined.book.routines=[toggleStep(first.book.routines[0],'2026-12-30','a')]
  const saved=await roundTrip(1,combined)
  saved.book.routines=[toggleStep(saved.book.routines[0],'2027-01-01','b')]
  const updated=await roundTrip(2,saved)
  assert.deepEqual(updated.book.routines[0].done,{'2026-12-30':['a'],'2027-01-01':['b']})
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

test('los cumpleaños deben ser gastos de un día válido del año del presupuesto',async()=>{
  const token=await signed('user_birthday')
  const id='birthday',name='Mar',kind='expense',category='Cumpleaños',amount=100
  const payload=(year,extra={})=>{
    const entries=[{id,name,kind,category,amount,month:2,birthdayDay:29,...extra}]
    const budget={year,currency:'PEN',people:[{id:'me',name:'Yo',entries,saved:0}]}
    return {revision:0,data:{book:{year,years:{[year]:budget}},plans:[]}}
  }
  for(const update of [payload(2026),payload(2028,{month:0}),payload(2028,{kind:'income'}),
    payload(2028,{birthdayDay:0}),payload(2028,{birthdayDay:2.5}),payload(2028,{birthdayDay:31,month:4})]){
    assert.equal((await send('PUT','/state',token,update)).status,400)
  }
  assert.equal((await send('PUT','/state',token,payload(2028))).status,200)
  assert.deepEqual((await (await send('GET','/state',token)).json()).data,payload(2028).data)
})

test('las rutas sociales exigen sesión, validan alias únicos y buscan solo por prefijo literal',async()=>{
  const token=await signed('user_find')
  for(const [method,path] of [['GET','/network'],['GET','/users?q=abc'],['PUT','/username'],
    ['POST','/invite'],['POST','/membership']]){
    assert.equal((await send(method,path,null,method==='GET'?undefined:{})).status,401)
  }
  assert.deepEqual(await (await send('GET','/network',token)).json(),{username:null,outgoing:[],incoming:[]})
  for(const username of ['@ab','abc%','abc-','@a.b','ñ123','x'.repeat(25),null,{}]){
    assert.equal((await send('PUT','/username',token,{username})).status,400)
  }
  assert.equal((await send('GET','/users?q=ab',token)).status,400)
  assert.equal((await send('PUT','/username',token,{username:'pep',clerk_id:'user_ana'})).status,400)
  const created=await send('PUT','/username',token,{username:' @PeP_1 '})
  assert.deepEqual(await created.json(),{username:'pep_1',outgoing:[],incoming:[]})
  assert.equal((await send('PUT','/username',ana,{username:'PEP_1'})).status,409)
  for(const name of ['pep','pepx','pep_2','pep_3','pep_4','pep_5','pep_6','pep_7','pep_8','pep_9']){
    assert.equal((await send('PUT','/username',await signed('user_find_'+name),{username:name})).status,200)
  }
  const result=await (await send('GET','/users?q=%40PEP',token)).json()
  assert.deepEqual(result,{users:['pep','pep_2','pep_3','pep_4','pep_5','pep_6','pep_7','pep_8']})
  assert.deepEqual(await (await send('GET','/users?q=pep_',token)).json(),
    {users:['pep_2','pep_3','pep_4','pep_5','pep_6','pep_7','pep_8','pep_9']})
})

test('invitación por cuenta, aportes aislados y acceso limitado a la meta compartida',async()=>{
  const [owner,guest,other]=await Promise.all(['owner','guest','other'].map(n=>signed('user_social_'+n)))
  const network=async token=>(await send('GET','/network',token)).json()
  const invite=(token,username,goalId='plan')=>send('POST','/invite',token,{goalId,username})
  const change=(token,id,action,values={})=>send('POST','/membership',token,{id,action,...values})
  const plan={...example,note:'privado',listing:{title:'privado',currency:'USD',price:100,url:''},
    loan:{fees:241},people:[{name:'privado',saved:1000,monthly:150},{name:'privado',saved:200,monthly:30}]}
  const record={...data.plans[0],plan}
  const payload={...data,plans:[record,{...record,id:'secret',title:'privado'}]}
  const store=(revision,plans)=>send('PUT','/state',owner,{revision,data:{...payload,plans}})
  assert.equal((await store(0,payload.plans)).status,200)
  assert.equal((await invite(owner,'amiga')).status,400)
  for(const [token,username] of [[owner,'dueno'],[guest,'amiga'],[other,'otro']]){
    assert.equal((await send('PUT','/username',token,{username})).status,200)
  }
  assert.equal((await invite(guest,'otro')).status,404)
  assert.equal((await invite(owner,'amiga','otra')).status,404)
  assert.equal((await invite(owner,'dueno')).status,400)
  assert.equal((await invite(owner,'inexistente')).status,404)
  const results=await Promise.all([invite(owner,'@AMIGA'),invite(owner,'amiga')])
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409])
  const {outgoing:[out]}=await network(owner)
  const {id}=out
  assert.deepEqual(out,{id,goalId:'plan',username:'amiga',status:'pending',currency:'USD',saved:0,monthly:0})
  const pending={id,owner:'dueno',title:'Casa',kind:'Casa',status:'pending',currency:'USD',strategy:'monthly',saved:0,monthly:0}
  assert.deepEqual((await network(guest)).incoming,[pending])
  assert.deepEqual((await network(other)).incoming,[])
  for(const [token,action] of [[owner,'accept'],[guest,'contribute'],[other,'accept'],[guest,'revoke'],[guest,'leave']]){
    assert.equal((await change(token,id,action,action==='contribute'?{saved:10}:{})).status,404)
  }
  assert.equal((await change(guest,id,'accept',{monthly:-1})).status,400)
  assert.equal((await change(guest,id,'accept',{saved:'5'})).status,400)
  const accepted=await change(guest,id,'accept',{saved:500,monthly:75.33})
  assert.equal(accepted.status,200)
  const {incoming:[item]}=await accepted.json()
  assert.equal(item.status,'accepted')
  assert.equal(item.plan.price,example.price)
  assert.deepEqual(item.plan.people,[{name:'@dueno',saved:1000,monthly:150},
    {name:'Participante 2',saved:200,monthly:30},{name:'@amiga',saved:500,monthly:75.33}])
  assert.doesNotMatch(JSON.stringify(item),/privado|secret|book|loan|note|listing|user_social/)
  assert.equal((await change(guest,id,'decline')).status,404)
  assert.equal((await change(owner,id,'contribute',{saved:10})).status,404)
  assert.equal((await change(other,id,'contribute',{saved:10})).status,404)
  assert.equal((await change(guest,id,'contribute',{saved:550})).status,200)
  assert.deepEqual((await network(owner)).outgoing,[{...out,status:'accepted',saved:550,monthly:75.33}])
  assert.deepEqual(await (await send('GET','/state',owner)).json(),{revision:1,data:payload})
  assert.deepEqual(await (await send('GET','/state',guest)).json(),{revision:0,data:null})
  assert.equal((await send('PUT','/username',guest,{username:'nuevo'})).status,200)
  assert.equal((await invite(owner,'otro')).status,200)
  const otherId=(await network(other)).incoming[0].id
  assert.equal((await network(guest)).incoming[0].plan.people.length,3)
  assert.equal((await change(other,otherId,'accept')).status,200)
  assert.deepEqual((await network(guest)).incoming[0].plan.people.slice(2).map(p=>p.name),['@nuevo','@otro'])
  const deadline={...record,plan:{...plan,strategy:'deadline'}}
  assert.equal((await store(1,[deadline])).status,200)
  const fixed=(await network(other)).incoming[0]
  assert.equal(fixed.strategy,'deadline')
  assert.deepEqual(fixed.plan.people.map(p=>p.monthly),[0,0,0,0])
  assert.equal((await change(other,otherId,'leave')).status,200)
  assert.equal((await change(owner,id,'revoke')).status,200)
  assert.deepEqual((await network(guest)).incoming,[])
  assert.equal((await invite(owner,'nuevo')).status,200)
  const retry=(await network(guest)).incoming[0]
  assert.notEqual(retry.id,id)
  assert.equal(retry.strategy,'deadline')
  assert.equal((await change(guest,retry.id,'decline')).status,200)
  assert.deepEqual((await network(owner)).outgoing,[])
})

test('borrar, cambiar moneda o tener la inicial revoca invitados y elimina invitaciones',async()=>{
  const owner=await signed('user_prune')
  const guest=await signed('user_prune_guest')
  await send('PUT','/username',owner,{username:'luis'})
  await send('PUT','/username',guest,{username:'lucia'})
  const record=data.plans[0]
  let revision=0
  const store=plans=>send('PUT','/state',owner,{revision:revision++,data:{...data,plans}})
  const invite=()=>send('POST','/invite',owner,{goalId:'plan',username:'lucia'})
  for(const plans of [[],[{...record,plan:{...example,currency:'PEN'}}],[{...record,plan:{...example,initialReady:true}}]]){
    assert.equal((await store([record])).status,200)
    const {outgoing:[{id}]}=await (await invite()).json()
    if(plans.length)assert.equal((await send('POST','/membership',guest,{id,action:'accept'})).status,200)
    assert.equal((await store(plans)).status,200)
    assert.deepEqual((await (await send('GET','/network',guest)).json()).incoming,[])
    assert.deepEqual((await (await send('GET','/network',owner)).json()).outgoing,[])
  }
  assert.equal((await invite()).status,404)
})

