export class HttpError extends Error {
  constructor(code,message){super(message);this.code=code}
}

export async function readJson(request,limit){
  if(!/^application\/json\s*(?:;|$)/i.test(request.headers.get('content-type')||''))
    throw new HttpError(415,'Se necesita una solicitud JSON.')
  const tooLarge=new HttpError(413,'La información supera el tamaño permitido.')
  if(Number(request.headers.get('content-length'))>limit)throw tooLarge
  if(!request.body)throw new HttpError(400,'Faltan datos.')
  const chunks=[]
  let length=0
  for await(const chunk of request.body){
    length+=chunk.byteLength
    if(length>limit)throw tooLarge
    chunks.push(chunk)
  }
  try{return JSON.parse(Buffer.concat(chunks).toString('utf8'))}
  catch{throw new HttpError(400,'No se pudo leer el JSON.')}
}
