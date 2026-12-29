import { createHash } from 'node:crypto'
import { AwsClient } from 'aws4fetch'
import { validKey } from './photos.mjs'
import { HttpError } from './http.mjs'

const unavailable=()=>new HttpError(503,'No se pudo acceder al alojamiento de fotos. Vuelve a intentarlo.')
const digest=value=>createHash('sha256').update(value).digest('hex')
const bucket='nido-wishes'

// La función de Neon recibe las credenciales de su rama. Ningún dato de la
// solicitud puede cambiar el servidor de destino, el bucket ni la cuenta.
export function objectStorage(env=process.env,send=fetch){
  let client
  async function request(method,path,bytes,type){
    const {AWS_REGION:region,AWS_ACCESS_KEY_ID:accessKeyId,AWS_SECRET_ACCESS_KEY:secretAccessKey,AWS_ENDPOINT_URL_S3:endpoint}=env
    if(!endpoint||!region||!accessKeyId||!secretAccessKey)throw unavailable()
    client??=new AwsClient({accessKeyId,secretAccessKey,region,service:'s3'})
    const url=endpoint.replace(/\/+$/,'')+'/'+bucket+path
    const res=await send(await client.sign(url,{
      method,body:bytes,redirect:'error',signal:AbortSignal.timeout(10000),
      headers:{'X-Amz-Content-Sha256':digest(bytes??''),...(type&&{'Content-Type':type})},
    }))
    if(!res.ok&&!(method==='GET'&&res.status===404)){
      await res.body?.cancel()
      throw unavailable()
    }
    return res
  }
  function path(user,key){
    if(!user||!validKey(key))throw new HttpError(404,'Foto desconocida.')
    return '/'+digest(user)+'/'+key
  }
  return {
    check:async()=>{await request('HEAD','')},
    put:async(user,{key,bytes,type})=>{await request('PUT',path(user,key),bytes,type)},
    remove:async(user,key)=>{await request('DELETE',path(user,key))},
    async get(user,key){
      const res=await request('GET',path(user,key))
      if(res.status===404){await res.body?.cancel();return null}
      const type=res.headers.get('Content-Type')?.split(';')[0]
      if(!['image/jpeg','image/webp','image/png'].includes(type)||Number(res.headers.get('Content-Length'))>140*1024){
        await res.body?.cancel()
        throw unavailable()
      }
      const bytes=new Uint8Array(await res.arrayBuffer())
      if(!bytes.length||bytes.length>140*1024)throw unavailable()
      return {type,bytes}
    },
  }
}
