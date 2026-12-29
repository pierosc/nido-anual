import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { objectStorage } from './storage.mjs'
import { HttpError } from './http.mjs'

const env={
  AWS_ACCESS_KEY_ID:'FAKE',
  AWS_SECRET_ACCESS_KEY:'test-only',
  AWS_REGION:'us-east-2',
  AWS_ENDPOINT_URL_S3:'https://files.example.org/',
}
const digest=value=>createHash('sha256').update(value).digest('hex')
const key=randomUUID(), bytes=Buffer.from([0,1,2,254,255]), type='image/webp'
const httpError=code=>error=>error instanceof HttpError&&error.code===code

test('firma las operaciones S3 y separa la misma clave en rutas distintas por cuenta',async()=>{
  const requests=[]
  const bucket='https://files.example.org/nido-wishes'
  const path=user=>bucket+'/'+digest(user)+'/'+key
  const storage=objectStorage(env,async request=>{
    requests.push(request)
    if(request.method==='GET'){
      if(request.url===path('user_alex'))return new Response(null,{status:404})
      return new Response(bytes,{headers:{'Content-Type':type+'; charset=binary'}})
    }
    return new Response(null,{status:204})
  })
  await storage.check()
  await storage.put('user_ana',{key,bytes,type})
  assert.deepEqual(await storage.get('user_ana',key),{type,bytes:new Uint8Array(bytes)})
  assert.equal(await storage.get('user_alex',key),null)
  await storage.remove('user_ana',key)

  assert.deepEqual(requests.map(r=>[r.method,r.url]),[
    ['HEAD',bucket],['PUT',path('user_ana')],['GET',path('user_ana')],
    ['GET',path('user_alex')],['DELETE',path('user_ana')],
  ])
  for(const request of requests){
    const headers=request.headers
    assert.equal(request.redirect,'error')
    assert.equal(headers.get('x-amz-content-sha256'),digest(request.method==='PUT'?bytes:''))
    assert.match(headers.get('x-amz-date'),/^\d{8}T\d{6}Z$/)
    assert.match(headers.get('authorization'),/^AWS4-HMAC-SHA256 Credential=FAKE\/\d{8}\/us-east-2\/s3\/aws4_request, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=[a-f0-9]{64}$/)
    assert.ok(!JSON.stringify([...headers]).includes(env.AWS_SECRET_ACCESS_KEY))
  }
  assert.equal(requests[1].headers.get('Content-Type'),type)
  assert.deepEqual(Buffer.from(await requests[1].arrayBuffer()),bytes)
})

test('sin credenciales o con rutas inválidas rechaza la operación antes de enviar la solicitud',async()=>{
  const never=()=>assert.fail('No debe consultar el almacenamiento')
  for(const field of Object.keys(env)){
    await assert.rejects(objectStorage({...env,[field]:''},never).check(),httpError(503))
  }
  const storage=objectStorage(env,never)
  await assert.rejects(storage.get('',key),httpError(404))
  await assert.rejects(storage.put('user_ana',{key:'../otro',bytes,type}),httpError(404))
  await assert.rejects(storage.remove('user_ana',key+'/otro'),httpError(404))
})

test('distingue los errores del servicio de una foto inexistente y rechaza respuestas no válidas',async()=>{
  const failed=objectStorage(env,async()=>new Response('error interno',{status:403}))
  await assert.rejects(failed.check(),httpError(503))
  await assert.rejects(failed.put('user_ana',{key,type,bytes}),httpError(503))
  await assert.rejects(failed.get('user_ana',key),httpError(503))
  await assert.rejects(failed.remove('user_ana',key),httpError(503))
  for(const headers of [{},{'Content-Type':'image/svg+xml'},{'Content-Type':type,'Content-Length':String(140*1024+1)}]){
    const storage=objectStorage(env,async()=>new Response(bytes,{headers}))
    await assert.rejects(storage.get('user_ana',key),httpError(503))
  }
  for(const size of [0,140*1024+1]){
    const storage=objectStorage(env,async()=>new Response(Buffer.alloc(size),{headers:{'Content-Type':type}}))
    await assert.rejects(storage.get('user_ana',key),httpError(503))
  }
})
