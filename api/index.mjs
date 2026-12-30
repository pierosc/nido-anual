import { Pool } from 'pg'
import { attachDatabasePool } from '@neon/functions'
import { createRemoteJWKSet, jwtVerify } from 'jose'
import { importListing, publicUrl } from './import.mjs'
import { validUpdate } from './validation.mjs'
import { HttpError, readJson } from './http.mjs'
import { makeSocial } from './social.mjs'
import { makeCalendar } from './calendar.mjs'
import { objectStorage } from './storage.mjs'
import { preparePhotos, validKey } from './photos.mjs'

const defaultOrigin='https://pierosc.github.io'
const allowedOrigin=process.env.ALLOWED_ORIGIN||defaultOrigin
const issuer=process.env.CLERK_ISSUER?.replace(/\/$/,'')
const pool = new Pool({
  connectionString:process.env.DATABASE_URL, max:4,
  connectionTimeoutMillis:8000, idleTimeoutMillis:9000, query_timeout:10000,
})
attachDatabasePool(pool)

// La URL de las claves procede de la configuración del servidor. Nunca del token.
export function clerkVerifier(trustedIssuer,origin,keys){
  const enabled=trustedIssuer && /^https:\/\/[A-Za-z0-9.-]+$/.test(trustedIssuer)
  if(enabled&&!keys) keys=createRemoteJWKSet(new URL('/.well-known/jwks.json',trustedIssuer),{timeoutDuration:5000})
  return async request=>{
    const token=/^Bearer ([\w.-]{1,8192})$/i.exec(request.headers.get('authorization')||'')?.[1]
    const unauthorized=new HttpError(401,'Inicia sesión para acceder a tus datos.')
    if(!token)throw unauthorized
    if(!enabled)throw new HttpError(503,'El inicio de sesión no está configurado.')
    try{
      const {payload}=await jwtVerify(token,keys,{
        algorithms:['RS256'],issuer:trustedIssuer,
        requiredClaims:['sub','exp','azp','sid','iat'],clockTolerance:5,
      })
      if(payload.azp!==origin||typeof payload.sub!=='string'||!/^user_[A-Za-z0-9_-]{1,128}$/.test(payload.sub)||
        typeof payload.sid!=='string'||!payload.sid||payload.sts==='pending')throw unauthorized
      return payload.sub
    }catch{throw unauthorized}
  }
}

// Por instancia, sin confiar en direcciones enviadas por el cliente.
function importQuota(){
  let tokens=24, last=Date.now(), inFlight=0
  return async task=>{
    const now=Date.now()
    tokens=Math.min(24,tokens+(now-last)/2500)
    last=now
    if(tokens<1||inFlight>=4)throw new HttpError(429,'Hay muchas consultas. Intenta de nuevo en unos segundos.')
    tokens--
    inFlight++
    try{return await task()}finally{inFlight--}
  }
}

async function loadState(db,user){
  const {rows}=await db.query('SELECT revision, data FROM public.nido_accounts WHERE clerk_id = $1',[user])
  return rows[0]||{revision:0,data:null}
}

async function writeState(db,user,data,revision){
  // Primera escritura y actualizaciones usan comparaciones atómicas.
  const result=revision===0
    ?await db.query('INSERT INTO public.nido_accounts(clerk_id,data) VALUES ($1,$2::jsonb) ON CONFLICT (clerk_id) DO NOTHING RETURNING revision',[user,JSON.stringify(data)])
    :await db.query('UPDATE public.nido_accounts SET data=$2::jsonb, revision=revision+1, updated_at=now() WHERE clerk_id=$1 AND revision=$3 RETURNING revision',[user,JSON.stringify(data),revision])
  if(!result.rows.length)throw new HttpError(409,'Hay cambios en otra sesión. Recarga antes de guardar.')
  return result.rows[0]
}

// No se retiran fotos antiguas hasta que PostgreSQL confirme el reemplazo.
// Las claves recién generadas no se comparten con otras escrituras en vuelo.
async function batches(values,run){
  for(let i=0;i<values.length;i+=4){
    const batch=await Promise.allSettled(values.slice(i,i+4).map(run))
    const failed=batch.find(r=>r.status==='rejected')
    if(failed)throw failed.reason
  }
}

async function putState(db,user,update,photos){
  if(!validUpdate(update))throw new HttpError(400,'Revisa los datos del presupuesto y de tus planes.')
  const previous=update.revision?(await db.query(
    "SELECT revision, data#>'{book,wishes}' AS wishes FROM public.nido_accounts WHERE clerk_id = $1",[user]
  )).rows[0]:{revision:0}
  if(previous?.revision!==update.revision)throw new HttpError(409,'Hay cambios en otra sesión. Recarga antes de guardar.')
  // Una versión anterior de la app puede enviar solo el presupuesto y las metas.
  if(previous.wishes&&!Object.hasOwn(update.data.book,'wishes'))update.data.book.wishes=previous.wishes
  const {data,uploads,removed,keys}=preparePhotos({book:{wishes:previous.wishes}},update.data)
  if(Buffer.byteLength(JSON.stringify(data))>1024*1024)throw new HttpError(413,'La información supera el tamaño permitido.')
  const created=[]
  async function cleanup(obsolete){
    await batches(obsolete,async key=>{
      try{await photos.remove(user,key)}
      catch{console.warn('No se pudo retirar un archivo de la lista de deseos.')}
    })
  }
  try{
    await batches(uploads,async file=>{
      created.push(file.key)
      await photos.put(user,file)
    })
  }catch{
    await cleanup(created)
    throw new HttpError(503,'No se pudieron guardar las fotos. Vuelve a intentarlo.')
  }
  let result
  try{result=await writeState(db,user,data,update.revision)}
  catch(error){
    // Un fallo de conexión puede ocurrir después de confirmar la escritura.
    // Solo limpiar si sabemos que la operación no se confirmó.
    if(error instanceof HttpError&&error.code===409)await cleanup(created)
    throw error
  }
  await cleanup(removed)
  return keys.length?{...result,photoKeys:keys}:result
}

export function makeApi({
  db=pool,origin=allowedOrigin,identify=clerkVerifier(issuer,origin),readListing=importListing,photos=objectStorage(),calendarConfig,
}={}){
  const runImport=importQuota()
  const social=makeSocial(db,identify)
  const calendar=makeCalendar(db,identify,origin,calendarConfig)
  let lastCheck=0,checking,lastStorageCheck=0,checkingStorage
  return {async fetch(request){
    const from=request.headers.get('origin')
    const headers=new Headers({
      'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Vary':'Origin',
    })
    function json(data,status=200){return Response.json(data,{headers,status})}
    try{
      if(from&&from!==origin)return json({error:'Origen no permitido.'},403)
      if(from===origin)headers.set('Access-Control-Allow-Origin',origin)
      if(request.method==='OPTIONS'){
        headers.set('Access-Control-Allow-Headers','Authorization, Content-Type, X-Requested-With')
        headers.set('Access-Control-Allow-Methods','GET, PUT, POST, OPTIONS')
        headers.set('Access-Control-Max-Age','600')
        return new Response(null,{status:204,headers})
      }
      const {pathname:path,searchParams}=new URL(request.url)
      if(path==='/health'&&request.method==='GET'){
        if(Date.now()-lastCheck>30000){
          checking??=db.query('SELECT revision FROM public.nido_accounts LIMIT 0')
            .then(()=>{lastCheck=Date.now()}).finally(()=>{checking=undefined})
          await checking
        }
        if(searchParams.has('storage')){
          if(Date.now()-lastStorageCheck>60000){
            checkingStorage??=photos.check().then(()=>{lastStorageCheck=Date.now()}).finally(()=>{checkingStorage=undefined})
            await checkingStorage
          }
          return json({ok:true,storage:true})
        }
        return json({ok:true})
      }
      if(path==='/import'&&request.method==='POST'){
        const data=await readJson(request,8192)
        if(!data||typeof data.url!=='string'||Object.keys(data).length!==1)
          return json({error:'Pega el enlace de un anuncio.'},400)
        let url
        try{url=publicUrl(data.url).href}catch{return json({error:'Ingresa un enlace público válido.'},400)}
        try{
          const result=await runImport(()=>readListing(url))
          return json(result)
        }catch(error){
          if(error instanceof HttpError)throw error
          const status=[400,404,422,502,504].includes(error?.statusCode)?error.statusCode:502
          return json({error:'No se pudo leer el anuncio. Pega su texto o escribe el precio.'},status)
        }
      }
      if(path.startsWith('/photos/')&&request.method==='GET'){
        const user=await identify(request)
        const key=path.slice('/photos/'.length)
        if(!validKey(key))return json({error:'Foto desconocida.'},404)
        const file=await photos.get(user,key)
        if(!file)return json({error:'Foto desconocida.'},404)
        headers.set('Content-Type',file.type)
        headers.set('Cache-Control','private, no-store')
        headers.set('Content-Security-Policy',"default-src 'none'; sandbox")
        return new Response(file.bytes,{headers})
      }
      if(path==='/state'&&['GET','PUT'].includes(request.method)){
        const user=await identify(request)
        if(request.method==='GET')return json(await loadState(db,user))
        // Margen en tránsito para las imágenes. El JSON persistido conserva su límite de 1 MiB.
        const limit=searchParams.get('photos')==='1'?3:1
        return json(await putState(db,user,await readJson(request,limit*1024*1024),photos))
      }
      if(path.startsWith('/calendar/'))return json(await calendar(path,request))
      if(social.has(path))return json(await social.handle(path,request))
      if(['/health','/import','/state'].includes(path))return json({error:'Método no permitido.'},405)
      return json({error:'Ruta desconocida.'},404)
    }catch(error){
      if(error instanceof HttpError){
        if(error.code===429)headers.set('Retry-After','5')
        return json({error:error.message},error.code)
      }
      return json({error:'El servicio no está disponible. Intenta de nuevo.'},503)
    }
  }}
}

export default makeApi()
