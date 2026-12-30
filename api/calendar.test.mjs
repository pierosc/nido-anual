import { test, before, beforeEach, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { randomBytes } from 'node:crypto'
import { PGlite } from '@electric-sql/pglite'
import { generateKeyPair, SignJWT, exportJWK, createLocalJWKSet } from 'jose'
import { makeApi, clerkVerifier } from './index.mjs'

const db=new PGlite()
const origin='https://nido.example',issuer='https://nido.clerk.accounts.dev'
const {publicKey,privateKey}=await generateKeyPair('RS256')
const verify=clerkVerifier(issuer,origin,createLocalJWKSet({keys:[await exportJWK(publicKey)]}))
const session=sub=>new SignJWT({iss:issuer,azp:origin,sub,sid:'session'})
  .setIssuedAt().setExpirationTime('1h').setProtectedHeader({alg:'RS256'}).sign(privateKey)
const ana=await session('user_a'),bea=await session('user_b')
const scope='https://www.googleapis.com/auth/calendar.events.owned'
const sample={access_token:'ephemeral-example',expires_in:3600,token_type:'Bearer',
  scope:scope+' openid https://www.googleapis.com/auth/userinfo.email',refresh_token:'persistent-example'}
const profile={sub:'123',email:'ana@example.com',email_verified:true}
const other={...profile,sub:'234',email:'trabajo@example.com'}
const pending=[],calls=[]
const settings={
  clientId:'test.apps.googleusercontent.com',clientSecret:'secret-example',encryptionKey:randomBytes(32).toString('base64'),
  async fetchGoogle(url,options){
    calls.push({url,...options})
    return await pending.shift()
  },
}
const fixture=(config={})=>makeApi({db,origin,identify:verify,calendarConfig:{...settings,...config}})
const app=fixture()
async function send(action,body,user=ana,options={}){
  const headers={'Content-Type':'application/json','X-Requested-With':'XMLHttpRequest',Origin:origin,...options.headers}
  if(user)headers.Authorization='Bearer '+user
  const request=new Request('https://api.example/calendar/'+action,{
    method:options.method??(body?'POST':'GET'),headers,body:JSON.stringify(body),
  })
  const response=await (options.handler??app).fetch(request)
  assert.equal(response.headers.get('Cache-Control'),'no-store')
  if(response.status===204)return response
  const text=await response.text()
  assert.doesNotMatch(text,/persistent-example|secret-example|code-example|refresh_ciphertext|refresh_token|clerk_id/)
  if(!response.ok)assert.doesNotMatch(text,/ephemeral-example/)
  return {status:response.status,data:JSON.parse(text)}
}
const code={code:'code-example'},id={subject:profile.sub}
function queue(token=sample,identity=profile){
  pending.push(Response.json(token),Response.json(identity))
}
const list=user=>send('connections',undefined,user)
async function connect(user=ana,identity=profile,token=sample){
  queue(token,identity)
  const response=await send('connect',{...code,email:identity.email,subject:identity.sub},user)
  assert.equal(response.status,200)
  return response.data
}
const rows=async()=>(await db.query('SELECT * FROM public.nido_calendar_connections ORDER BY clerk_id,subject')).rows
before(async()=>{
  const sql=async name=>(await readFile(new URL('./'+name,import.meta.url),'utf8')).replace(/\r\n/g,'\n')
  const schema=await sql('schema.sql'),migration=await sql('calendar.sql')
  assert.ok(schema.includes(migration.trim()))
  await db.exec(migration)
  await db.exec(schema)
  await db.exec(migration)
})
after(async()=>db.close())
beforeEach(async()=>{
  calls.length=pending.length=0
  await db.exec('TRUNCATE public.nido_calendar_connections')
})

test('el preflight autoriza el encabezado de Google y cada ruta exige origen, encabezado y JWT de Clerk',async()=>{
  const preflight=await send('connect',undefined,null,{method:'OPTIONS'})
  assert.equal(preflight.status,204)
  assert.match(preflight.headers.get('Access-Control-Allow-Headers'),/X-Requested-With/)
  for(const action of ['connect','disconnect','connections','refresh']){
    const body=action==='connect'?code:action==='connections'?undefined:id
    for(const user of [null,'invalid'])assert.equal((await send(action,body,user)).status,401)
    for(const headers of [{Origin:''},{Origin:'https://other.example'},{'X-Requested-With':'unknown'}]){
      assert.equal((await send(action,body,ana,{headers})).status,403)
    }
  }
  assert.equal((await send('refresh')).status,405)
  assert.equal((await send('connections',{})).status,405)
  assert.equal((await send('other')).status,404)
  assert.equal(calls.length,0)
})

test('un despliegue sin secretos válidos no inicia conexiones y aún permite desconectarlas',async()=>{
  for(const config of [{clientId:''},{clientSecret:''},{encryptionKey:'short'}]){
    const handler=fixture(config)
    assert.deepEqual((await send('connections',undefined,ana,{handler})).data,{enabled:false,accounts:[]})
    assert.equal((await send('connect',code,ana,{handler})).status,503)
    assert.equal((await send('refresh',id,ana,{handler})).status,503)
    assert.equal((await send('disconnect',id,ana,{handler})).status,200)
  }
  assert.equal(calls.length,0)
})

test('no admite credenciales, rutas de retorno o propietarios elegidos por el cliente',async()=>{
  for(const body of [{},[],{code:''},{code:5},{...code,subject:7},{...code,email:'a@b'},
    {...code,redirect_uri:'https://example.org'},{...code,refresh_token:'bad'},{...code,clerk_id:'user_b'}]){
    assert.equal((await send('connect',body)).status,400)
  }
  for(const action of ['disconnect','refresh']){
    for(const body of [{},{subject:'a\nb'},{...id,user:'user_b'},{subject:'x'.repeat(256)}]){
      assert.equal((await send(action,body)).status,400)
    }
  }
  assert.equal((await send('connect',{code:'x'.repeat(10001)})).status,413)
  assert.equal(calls.length,0)
})

test('el intercambio popup usa el origen exacto, comprueba la cuenta y entrega solo acceso temporal',async()=>{
  const start=Date.now()
  const data=await connect(ana,{...profile,email:profile.email.toUpperCase()})
  assert.deepEqual(Object.keys(data).sort(),['email','grant','subject'])
  assert.equal(data.email,profile.email)
  assert.equal(data.subject,profile.sub)
  assert.equal(data.grant.token,sample.access_token)
  assert.ok(data.grant.expires>=start+3600000&&data.grant.expires<=Date.now()+3600000)
  const [exchange,verify]=calls
  assert.equal(exchange.url,'https://oauth2.googleapis.com/token')
  assert.equal(exchange.method,'POST')
  assert.deepEqual(Object.fromEntries(exchange.body),{client_id:settings.clientId,client_secret:settings.clientSecret,
    grant_type:'authorization_code',code:code.code,redirect_uri:origin})
  assert.equal(verify.url,'https://openidconnect.googleapis.com/v1/userinfo')
  assert.equal(verify.headers.Authorization,'Bearer '+sample.access_token)
  for(const call of calls){
    assert.equal(call.redirect,'error')
    assert.equal(call.cache,'no-store')
    assert.ok(call.signal instanceof AbortSignal)
  }
  const saved=await rows()
  assert.equal(saved.length,1)
  assert.ok(saved[0].refresh_ciphertext)
  assert.doesNotMatch(JSON.stringify(saved),/ephemeral-example|persistent-example|secret-example|code-example/)
  assert.deepEqual(await list(),{status:200,data:{enabled:true,accounts:[{...id,email:profile.email,expired:false}]}})
  assert.equal((await db.query('SELECT count(*)::int AS n FROM public.nido_accounts')).rows[0].n,0)
})

test('cada conexión es privada para su usuario, aunque ambos autoricen el mismo calendario',async()=>{
  await connect()
  await connect(ana,other,{...sample,refresh_token:'persistent-example-work'})
  assert.deepEqual((await list(bea)).data.accounts,[])
  assert.equal((await send('refresh',id,bea)).status,404)
  assert.equal((await send('disconnect',id,bea)).status,200)
  assert.equal((await list()).data.accounts.length,2)
  await connect(bea)
  assert.equal((await list(bea)).data.accounts.length,1)
  const records=await rows()
  assert.equal(new Set(records.map(r=>r.refresh_ciphertext)).size,3)
  for(let i=0;i<2;i++)assert.deepEqual((await send('disconnect',id)).data,{ok:true})
  assert.equal((await send('refresh',id)).status,404)
  assert.equal((await list()).data.accounts[0].subject,other.sub)
  assert.equal((await list(bea)).data.accounts[0].subject,profile.sub)
  assert.equal(calls.length,6)
})

test('no enlaza permisos incompletos, otras cuentas, correos sin verificar ni códigos vencidos',async()=>{
  for(const scope of ['', 'openid email',sample.scope+' https://www.googleapis.com/auth/gmail.readonly']){
    pending.push(Response.json({...sample,scope}))
    assert.equal((await send('connect',code)).status,403)
  }
  for(const account of [{...profile,email_verified:false},{...profile,email:other.email},{...profile,sub:other.sub}]){
    queue(sample,account)
    assert.equal((await send('connect',{...code,...id,email:profile.email})).status,409)
  }
  pending.push(Response.json({error:'invalid_grant',error_description:'secret-example'},{status:400}))
  assert.equal((await send('connect',code)).status,400)
  queue({...sample,refresh_token:undefined})
  const first=await send('connect',code)
  assert.equal(first.status,409)
  assert.match(first.data.error,/Retira el acceso/)
  assert.deepEqual(await rows(),[])
  await connect()
  queue(sample,{...profile,sub:other.sub})
  assert.equal((await send('connect',code)).status,409)
  assert.equal((await rows())[0].subject,profile.sub)
})

test('conserva la autorización previa si Google omite el permiso y admite rotación en la renovación',async()=>{
  await connect()
  const temporary={...sample,access_token:'ephemeral-example-new',refresh_token:undefined}
  await connect(ana,profile,temporary)
  queue({...temporary,refresh_token:'persistent-example-rotated'})
  const renewed=await send('refresh',id)
  assert.equal(renewed.status,200)
  assert.equal(renewed.data.grant.token,temporary.access_token)
  assert.deepEqual(Object.fromEntries(calls.at(-2).body),{client_id:settings.clientId,client_secret:settings.clientSecret,
    grant_type:'refresh_token',refresh_token:sample.refresh_token})
  const encrypted=(await rows())[0].refresh_ciphertext
  queue(temporary)
  assert.equal((await send('refresh',id)).status,200)
  assert.equal(calls.at(-2).body.get('refresh_token'),'persistent-example-rotated')
  assert.equal((await rows())[0].refresh_ciphertext,encrypted)
})

test('los errores transitorios o una identidad inesperada no eliminan permisos y se detecta la revocación',async()=>{
  await connect()
  const original=await rows()
  for(const status of [500,429,503]){
    pending.push(Response.json({error:'invalid_grant',error_description:'secret-example'},{status}))
    assert.equal((await send('refresh',id)).status,502)
  }
  queue(sample,other)
  assert.equal((await send('refresh',id)).status,409)
  assert.deepEqual(await rows(),original)
  pending.push(Response.json({error:'invalid_grant'},{status:400}))
  assert.equal((await send('refresh',id)).status,410)
  const count=calls.length
  assert.equal((await send('refresh',id)).status,410)
  assert.equal(calls.length,count)
  assert.equal((await rows())[0].refresh_ciphertext,null)
  assert.equal((await list()).data.accounts[0].expired,true)
  await connect()
  assert.equal((await list()).data.accounts[0].expired,false)
})

test('el cifrado vincula cada permiso tanto a Clerk como a la identidad Google y falla antes de usarlo',async()=>{
  await connect()
  await connect(ana,other)
  await connect(bea)
  const encrypted=(await rows())[0].refresh_ciphertext
  await db.query('UPDATE public.nido_calendar_connections SET refresh_ciphertext=$1',[encrypted])
  assert.equal((await send('refresh',{subject:other.sub})).status,503)
  assert.equal((await send('refresh',id,bea)).status,503)
  const corrupted=Buffer.from(encrypted,'base64')
  corrupted[20]^=1
  await db.query('UPDATE public.nido_calendar_connections SET refresh_ciphertext=$1',[corrupted.toString('base64')])
  assert.equal((await send('refresh',id)).status,503)
  assert.equal(calls.length,6)
})

test('una renovación tardía no restaura una desconexión ni sobrescribe o invalida una conexión nueva',async()=>{
  for(const outcome of ['disconnect','revoke','rotate']){
    await connect()
    const request=Promise.withResolvers(),started=Promise.withResolvers()
    pending.push({then(resolve){started.resolve();request.promise.then(resolve)}})
    const renewal=send('refresh',id)
    await started.promise
    if(outcome==='disconnect')await send('disconnect',id)
    else await connect(ana,profile,{...sample,refresh_token:'persistent-example-reconnected'})
    const latest=await rows()
    if(outcome==='revoke')request.resolve(Response.json({error:'invalid_grant'},{status:400}))
    else{
      pending.push(Response.json(profile))
      request.resolve(Response.json({...sample,refresh_token:'persistent-example-obsolete'}))
    }
    assert.equal((await renewal).status,outcome==='disconnect'?404:503)
    assert.deepEqual(await rows(),latest)
  }
})
