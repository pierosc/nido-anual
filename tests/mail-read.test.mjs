import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readMail,MailReadError} from '../src/mail/read.ts'

const gmail='https://gmail.googleapis.com/gmail/v1/users/me/messages'
const graph='https://graph.microsoft.com/v1.0/me'
const inbox=graph+'/mailFolders/inbox/messages'
const start=Date.parse('2026-11-01T05:00:00Z')
const end=Date.parse('2026-12-01T05:00:00Z')
const receivedDateTime='2026-11-20T03:45:00Z'
const signal=new AbortController().signal
const bytes=(text,encoding='utf8')=>Buffer.from(text,encoding).toString('base64url')
const options={name:'Yape',address:'alerta@yape.example'}
const headers=[{name:'from',value:'Yape <alerta@yape.example>'},{name:'Subject',value:'¡Te yapearon!'}]
const part=text=>({mimeType:'text/plain',body:{data:bytes(text)}})
const payment=(data,time=start)=>({internalDate:String(time),payload:{headers,...data}})
const read=(provider,send,seen)=>readMail(provider,'oauth-temporal','2026-11-01','2026-11-30',signal,send,seen)

test('Gmail acota el mes en Lima, pagina, salta conocidos y prefiere texto sin adjuntos',async()=>{
  const calls=[]
  const result=await read('gmail',async(url,init)=>{
    calls.push(url.href)
    assert.equal(init.headers.Authorization,'Bearer oauth-temporal')
    assert.ok(!url.href.includes('oauth-temporal'))
    assert.equal(init.credentials,'omit')
    assert.equal(init.redirect,'error')
    assert.equal(init.referrerPolicy,'no-referrer')
    assert.equal(init.cache,'no-store')
    if(url.pathname.endsWith('/messages')){
      const q=url.searchParams.get('q')
      assert.ok(q.includes('after:'+(start/1000-1)))
      assert.ok(q.includes('before:'+end/1000))
      assert.ok(q.includes('subject:pago'))
      assert.ok(q.includes('from:yape'))
      if(url.searchParams.has('pageToken')){
        assert.equal(url.searchParams.get('pageToken'),'cursor+123/=')
        return Response.json({messages:[{id:'a'},{id:'b'},{id:'c'}]})
      }
      return Response.json({messages:[{id:'a'},{id:'previo'}],nextPageToken:'cursor+123/='})
    }
    assert.equal(url.searchParams.get('format'),'full')
    if(url.pathname.endsWith('/a'))return Response.json(payment({mimeType:'multipart/mixed',parts:[
      {...part('adjunto privado'),filename:'documento.txt'},
      {...part('oculto'),headers:[{name:'Content-Disposition',value:'attachment'}]},
      {mimeType:'text/plain',body:{attachmentId:'no abrir'}},
      {mimeType:'multipart/alternative',parts:[
        {mimeType:'text/html',body:{data:bytes('<strong>Alternativa</strong>')}},
        {...part(''),headers:[{name:'Content-Type',value:'text/plain; charset="iso-8859-1"'}],
          body:{data:bytes('Recibí S/ 40.00','latin1')}},
      ]},
    ]}))
    if(url.pathname.endsWith('/b'))return Response.json(payment(part('Cierre de mes'),end-1))
    return Response.json(payment(part('Ya es diciembre'),end))
  },new Set(['previo']))
  assert.equal(calls.length,5)
  assert.ok(calls.every(url=>url.startsWith(gmail)))
  assert.equal(result.truncated,false)
  assert.deepEqual(result.messages.map(m=>m.id),['a','b'])
  assert.deepEqual(result.messages[0],{id:'a',receivedAt:new Date(start).toISOString(),subject:'¡Te yapearon!',
    from:'Yape <alerta@yape.example>',text:'Recibí S/ 40.00'})
})

test('Gmail transforma HTML en texto sin ejecutar scripts ni cargar rastreadores',async()=>{
  const html='<html><head><style>texto oculto</style></head><body><script>alert(1)</script>'+
    '<img src="https://tracker.example"><table><tr><td>Compra</td><td>S/&nbsp;57.80</td></tr></table>'+
    '<p>Comercio &amp; Cía</p><blockquote>Correo anterior</blockquote></body></html>'
  let calls=0
  const result=await read('gmail',async url=>{
    calls++
    assert.ok(url.href.startsWith(gmail))
    if(url.pathname.endsWith('/messages'))return Response.json({messages:[{id:'recibo'},{id:'borrado'}]})
    if(url.pathname.endsWith('/borrado'))return new Response(null,{status:404})
    return Response.json(payment({mimeType:'text/html',body:{data:bytes(html)}}))
  })
  assert.equal(calls,3)
  assert.equal(result.messages.length,1)
  assert.equal(result.messages[0].text,'Compra S/ 57.80\nComercio & Cía')
})

test('Una operación en el asunto se puede analizar aunque el resto sea un archivo',async()=>{
  const result=await read('gmail',async url=>{
    if(url.pathname.endsWith('/messages'))return Response.json({messages:[{id:'solo-asunto'}]})
    return Response.json(payment({headers:[{name:'Subject',value:'Yapeaste S/ 15.50'}],
      mimeType:'text/plain',filename:'datos.txt',body:{data:bytes('Texto de un adjunto')}}))
  })
  assert.equal(result.messages[0].text,'')
  assert.equal(result.messages[0].subject,'Yapeaste S/ 15.50')
})

test('un aviso multipart puede tener el importe únicamente en la alternativa HTML',async()=>{
  const result=await read('gmail',async url=>{
    if(url.pathname.endsWith('/messages'))return Response.json({messages:[{id:'multipart'}]})
    return Response.json(payment({mimeType:'multipart/alternative',parts:[
      part('Necesitas un lector de correo HTML para ver tu comprobante.'),
      {mimeType:'text/html; charset=UTF-8',body:{data:bytes('<div>Recibiste S/ 20.00</div>')}},
    ]}))
  })
  assert.equal(result.messages[0].text,'Recibiste S/ 20.00')
})

test('Outlook consulta metadatos de entrada por fecha y solo solicita cuerpos de candidatos',async()=>{
  const requests=[]
  const next=inbox+'?$skiptoken=test%2Bcursor'
  const row=(id,subject,extra={})=>({id,receivedDateTime,subject,...extra})
  const result=await read('outlook',async(url,init)=>{
    requests.push(url.href)
    assert.match(init.headers.Prefer,/IdType="ImmutableId"/)
    assert.match(init.headers.Prefer,/body-content-type="text"/)
    if(url.href===next)return Response.json({value:[
      row('yape','Aviso',{from:{emailAddress:options}}),row('previo','Pago completado'),
    ]})
    if(url.pathname.endsWith('/inbox/messages')){
      assert.equal(url.searchParams.get('$select'),'id,subject,from,receivedDateTime')
      assert.equal(url.searchParams.get('$filter'),'receivedDateTime ge 2026-11-01T05:00:00.000Z and receivedDateTime lt 2026-12-01T05:00:00.000Z')
      assert.equal(url.searchParams.get('$orderby'),'receivedDateTime desc')
      return Response.json({value:[row('personal','¿Salimos hoy?'),row('a+b=','Confirmación de pago'),
        row('futuro','Nueva transferencia',{receivedDateTime:'2026-12-01T05:00:00Z'})],'@odata.nextLink':next})
    }
    assert.equal(url.searchParams.get('$select'),'body')
    if(url.pathname.endsWith('/yape'))return Response.json({body:{contentType:'html',content:'<div>Recibiste S/ 42</div>'}})
    return Response.json({body:{contentType:'text',content:'Pagaste S/ 35.12'}})
  },new Set(['previo']))
  assert.equal(requests.length,4)
  assert.ok(requests[2].startsWith(graph+'/messages/a%2Bb%3D?'))
  assert.equal(result.truncated,false)
  assert.deepEqual(result.messages.map(m=>m.text),['Pagaste S/ 35.12','Recibiste S/ 42'])
  assert.equal(result.messages[1].from,'Yape alerta@yape.example')
})

test('Outlook no envía la autorización a vínculos externos de paginación',async()=>{
  let requests=0
  await assert.rejects(read('outlook',async()=>{
    requests++
    return Response.json({value:[],'@odata.nextLink':'https://example.invalid/v1.0/me/messages'})
  }),MailReadError)
  assert.equal(requests,1)
})

test('Outlook permite asuntos nulos de bancos y conserva la paginación con rutas de carpeta OData',async()=>{
  const next=graph+'/mailFolders(%27Inbox%27)/messages?$skiptoken=2%2B3'
  const result=await read('outlook',async url=>{
    if(url.href===next)return Response.json({value:[{
      id:'bank',subject:null,from:{emailAddress:{address:'alerts@viabcp.example'}},receivedDateTime,
    }]})
    if(url.pathname.endsWith('inbox/messages'))return Response.json({value:[],'@odata.nextLink':next})
    return Response.json({body:{contentType:'Text',content:'Realizaste una compra por S/ 38'}})
  })
  assert.equal(result.messages[0].subject,'')
  assert.equal(result.messages[0].text,'Realizaste una compra por S/ 38')
})

test('Gmail reanuda después de diez páginas, con cursores aislados por sesión y por período',async()=>{
  const pages=[]
  const send=async url=>{
    if(!url.pathname.endsWith('/messages'))return Response.json(payment(part('Pagaste S/ 90')))
    const page=Number(url.searchParams.get('pageToken')??1)
    pages.push(page)
    return Response.json(page<=10?{messages:[{id:'conocido'+page}],nextPageToken:String(page+1)}:{messages:[{id:'nuevo'}]})
  }
  const seen=new Set(Array.from({length:10},(_,i)=>'conocido'+(i+1)))
  const first=await read('gmail',send,seen)
  assert.deepEqual(first,{messages:[],truncated:true})
  await read('gmail',send,new Set(seen))
  await readMail('gmail','otro','2026-01-01','2026-01-31',signal,send,seen)
  const next=await read('gmail',send,seen)
  assert.equal(next.truncated,false)
  assert.equal(next.messages[0].id,'nuevo')
  assert.equal(pages.length,31)
  assert.deepEqual([pages[0],pages[10],pages[20],pages[30]],[1,1,1,11])
  await read('gmail',send,seen)
  assert.equal(pages[31],1)
})

test('Outlook reanuda una página interrumpida sin saltar candidatos ni volver a descargar cuerpos',async()=>{
  const calls=new Set()
  const next=inbox+'?$skiptoken=segunda'
  const send=async url=>{
    if(url.pathname.endsWith('inbox/messages')){
      const first=url.href!==next
      const value=Array.from({length:60},(_,index)=>({
        id:String((first?0:60)+index),subject:'Transferencia recibida',receivedDateTime,
      }))
      return Response.json({value,...first&&{'@odata.nextLink':next}})
    }
    calls.add(url.pathname)
    return Response.json({body:{contentType:'text',content:'Recibiste S/ 25'}})
  }
  const seen=new Set()
  const first=await read('outlook',send,seen)
  assert.equal(first.messages.length,100)
  assert.equal(first.truncated,true)
  for(const m of first.messages)seen.add(m.id)
  const rest=await read('outlook',send,seen)
  assert.equal(rest.truncated,false)
  assert.equal(rest.messages.length,20)
  assert.equal(rest.messages[0].id,'100')
  assert.equal(calls.size,120)
})

test('El lector limita consultas simultáneas y avisa si el período quedó incompleto',async()=>{
  let active=0,max=0,calls=0
  const result=await read('gmail',async url=>{
    calls++
    if(url.pathname.endsWith('/messages')){
      const page=Number(url.searchParams.get('pageToken')??0)
      return Response.json({messages:Array.from({length:50},(_,i)=>({id:String(page*50+i)})),nextPageToken:String(page+1)})
    }
    max=Math.max(++active,max)
    await Promise.resolve()
    active--
    return Response.json(payment(part('Pago')))
  })
  assert.ok(max<=4)
  assert.equal(calls,102)
  assert.equal(result.messages.length,100)
  assert.equal(result.truncated,true)
})

test('Las respuestas de error no incluyen texto del proveedor, tokens ni datos del buzón',async()=>{
  for(const status of [401,403,429,503]){
    await assert.rejects(read('gmail',async()=>new Response('correo privado oauth-temporal',{status})),error=>{
      assert.ok(error instanceof MailReadError)
      assert.equal(error.status,status)
      assert.doesNotMatch(error.message,/correo privado|oauth-temporal/)
      if(status===401)assert.match(error.message,/Vuelve a conectarte/)
      return true
    })
  }
})

test('La cancelación y los períodos inválidos detienen la lectura antes de consultar',async()=>{
  let requests=0
  const send=async()=>{requests++;return Response.json({})}
  await assert.rejects(readMail('gmail','token','2026-02-30','2026-03-31',signal,send),MailReadError)
  await assert.rejects(readMail('gmail','token','2026-09-15','2026-09-01',signal,send),MailReadError)
  await assert.rejects(readMail('outlook','token','2026-01-01','2026-01-01',AbortSignal.abort(),send),{name:'AbortError'})
  assert.equal(requests,0)
})
