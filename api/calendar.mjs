import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { HttpError, readJson } from './http.mjs'

const calendarScope='https://www.googleapis.com/auth/calendar.events.owned'
const scopes=new Set([calendarScope,'openid','email','https://www.googleapis.com/auth/userinfo.email'])
const validSubject=value=>typeof value==='string'&&/^[\x21-\x7e]{1,255}$/.test(value)
const validEmail=value=>typeof value==='string'&&value.length<=254&&/^[^\s@\x00-\x1f]+@[^\s@\x00-\x1f]+\.[^\s@\x00-\x1f]+$/.test(value)
const validSecret=value=>typeof value==='string'&&/^[\x21-\x7e]{1,8192}$/.test(value)
const unavailable=()=>new HttpError(502,'No se pudo comprobar el acceso a Google Calendar. Vuelve a intentarlo.')
const expired=()=>new HttpError(410,'Google necesita que vuelvas a conectar este calendario.')
const mismatch=()=>new HttpError(409,'El correo de Google no coincide con la cuenta elegida.')
const missingRefresh=()=>new HttpError(409,'Google no renovó el permiso. Retira el acceso de Nido en las conexiones de tu cuenta de Google y vuelve a conectarla.')

// El cifrado autenticado vincula cada permiso a las dos identidades verificadas.
// La clave solo se configura en los secretos de la función.
function encrypt(key,user,subject,token){
  const iv=randomBytes(12)
  const cipher=createCipheriv('aes-256-gcm',key,iv)
  cipher.setAAD(Buffer.from(JSON.stringify([user,subject])))
  const body=Buffer.concat([cipher.update(token,'utf8'),cipher.final()])
  return Buffer.concat([iv,cipher.getAuthTag(),body]).toString('base64')
}

function decrypt(key,user,subject,value){
  const bytes=Buffer.from(value,'base64')
  const decipher=createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12),{authTagLength:16})
  decipher.setAAD(Buffer.from(JSON.stringify([user,subject])))
  decipher.setAuthTag(bytes.subarray(12,28))
  return Buffer.concat([decipher.update(bytes.subarray(28)),decipher.final()]).toString('utf8')
}

export function makeCalendar(db,identify,origin,{
  clientId=process.env.CALENDAR_CLIENT_ID,
  clientSecret=process.env.CALENDAR_CLIENT_SECRET,
  encryptionKey=process.env.CALENDAR_ENCRYPTION_KEY,
  fetchGoogle=fetch,
}={}){
  const key=Buffer.from(encryptionKey||'','base64')
  const enabled=!!clientId&&!!clientSecret&&key.length===32&&key.toString('base64')===encryptionKey

  async function google(url,options){
    try{
      const response=await fetchGoogle(url,{
        ...options,redirect:'error',cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(7500),
      })
      const data=await response.json()
      if(response.ok&&data&&typeof data==='object')return data
      if(response.status===400&&data?.error==='invalid_grant')return null
    }catch{ /* Nunca reenviar detalles de Google o de una solicitud con secretos. */ }
    throw unavailable()
  }

  // Un código solo es válido para el cliente web y el origen que abrió la ventana de Google.
  async function exchange(params,expected){
    const started=Date.now()
    const result=await google('https://oauth2.googleapis.com/token',{
      method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},
      body:new URLSearchParams({client_id:clientId,client_secret:clientSecret,...params}),
    })
    if(!result)return null
    const {access_token:token,expires_in:seconds,refresh_token:refresh,scope}=result
    if(!validSecret(token)||!Number.isSafeInteger(seconds)||seconds<=0||
        (refresh!==undefined&&!validSecret(refresh)))throw unavailable()
    const granted=typeof scope==='string'?scope.trim().split(/\s+/):[]
    if(!granted.includes(calendarScope)||granted.some(item=>!scopes.has(item)))
      throw new HttpError(403,'Autoriza el acceso a los eventos de tus calendarios de Google.')
    const profile=await google('https://openidconnect.googleapis.com/v1/userinfo',{
      headers:{Authorization:'Bearer '+token,Accept:'application/json'},
    })
    if(!validSubject(profile?.sub)||!validEmail(profile.email)||profile.email_verified!==true)throw mismatch()
    const email=profile.email.toLowerCase(), subject=profile.sub
    if((expected.subject&&subject!==expected.subject)||(expected.email&&email!==expected.email.toLowerCase()))throw mismatch()
    const expires=started+seconds*1000
    if(!Number.isSafeInteger(expires)||expires<=Date.now())throw unavailable()
    return {connection:{email,subject,grant:{token,expires}},refresh}
  }

  async function load(user,subject){
    const {rows}=await db.query(`SELECT email,refresh_ciphertext FROM public.nido_calendar_connections
      WHERE clerk_id=$1 AND subject=$2`,[user,subject])
    return rows[0]
  }

  // Una respuesta tardía no debe restaurar una conexión eliminada, sustituir un permiso
  // más reciente ni invalidar una reconexión que terminó mientras respondía Google.
  async function replace(user,subject,previous,next){
    const {rows}=next===undefined
      ?await db.query(`SELECT 1 FROM public.nido_calendar_connections
        WHERE clerk_id=$1 AND subject=$2 AND refresh_ciphertext=$3`,[user,subject,previous])
      :await db.query(`UPDATE public.nido_calendar_connections SET refresh_ciphertext=$4
        WHERE clerk_id=$1 AND subject=$2 AND refresh_ciphertext=$3 RETURNING 1`,[user,subject,previous,next])
    if(rows.length)return
    const current=await load(user,subject)
    if(!current)throw new HttpError(404,'Este calendario ya no está conectado.')
    if(!current.refresh_ciphertext)throw expired()
    throw new HttpError(503,'La conexión cambió en otra sesión. Vuelve a intentarlo.')
  }

  async function connect(user,data){
    const result=await exchange({grant_type:'authorization_code',code:data.code,redirect_uri:origin},data)
    if(!result)throw new HttpError(400,'El código de Google venció. Vuelve a conectar el calendario.')
    const {connection,refresh}=result
    const {subject,email}=connection
    if(!refresh){
      // Google puede entregar el permiso renovable solo en el primer consentimiento.
      const previous=await load(user,subject)
      if(!previous?.refresh_ciphertext||previous.email!==email)throw missingRefresh()
      const token=decrypt(key,user,subject,previous.refresh_ciphertext)
      await replace(user,subject,previous.refresh_ciphertext,encrypt(key,user,subject,token))
    }else{
      try{
        await db.query(`INSERT INTO public.nido_calendar_connections(clerk_id,subject,email,refresh_ciphertext)
          VALUES ($1,$2,$3,$4) ON CONFLICT (clerk_id,subject) DO UPDATE
          SET email=EXCLUDED.email,refresh_ciphertext=EXCLUDED.refresh_ciphertext`,
          [user,subject,email,encrypt(key,user,subject,refresh)])
      }catch(error){
        if(error.code==='23505')throw mismatch()
        throw error
      }
    }
    return connection
  }

  async function renew(user,subject){
    const account=await load(user,subject)
    if(!account)throw new HttpError(404,'Este calendario ya no está conectado.')
    const previous=account.refresh_ciphertext
    if(!previous)throw expired()
    const result=await exchange({grant_type:'refresh_token',refresh_token:decrypt(key,user,subject,previous)},
      {email:account.email,subject})
    if(!result){
      await replace(user,subject,previous,null)
      throw expired()
    }
    await replace(user,subject,previous,result.refresh?encrypt(key,user,subject,result.refresh):undefined)
    return result.connection
  }

  return async function handle(path,request){
    if(request.headers.get('origin')!==origin||request.headers.get('x-requested-with')!=='XMLHttpRequest')
      throw new HttpError(403,'Origen no permitido.')
    if(!['/calendar/connections','/calendar/connect','/calendar/refresh','/calendar/disconnect'].includes(path))
      throw new HttpError(404,'Ruta desconocida.')
    if(request.method!==(path==='/calendar/connections'?'GET':'POST'))
      throw new HttpError(405,'Método no permitido.')
    const user=await identify(request)
    if(path==='/calendar/connections'){
      if(!enabled)return {enabled:false,accounts:[]}
      const {rows:accounts}=await db.query(`SELECT email,subject,refresh_ciphertext IS NULL AS expired
        FROM public.nido_calendar_connections WHERE clerk_id=$1 ORDER BY created_at,subject`,[user])
      return {enabled,accounts}
    }
    const data=await readJson(request,10000)
    const connecting=path==='/calendar/connect'
    const fields=connecting?['subject','code','email']:['subject']
    if(!data||Array.isArray(data)||typeof data!=='object'||Object.keys(data).some(field=>!fields.includes(field))||
        ((!connecting||data.subject!==undefined)&&!validSubject(data.subject))||
        (connecting&&(!validSecret(data.code)||(data.email!==undefined&&!validEmail(data.email)))))
      throw new HttpError(400,'Revisa los datos de la conexión.')
    if(path==='/calendar/disconnect'){
      await db.query('DELETE FROM public.nido_calendar_connections WHERE clerk_id=$1 AND subject=$2',[user,data.subject])
      return {ok:true}
    }
    if(!enabled)throw new HttpError(503,'La conexión automática de Google Calendar no está configurada.')
    return connecting?connect(user,data):renew(user,data.subject)
  }
}
