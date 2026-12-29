import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { HttpError } from './http.mjs'
import { photoKeys, preparePhotos, validKey } from './photos.mjs'

// Canvas de 2×2 píxeles codificado en el navegador.
const webp='data:image/webp;base64,UklGRkQAAABXRUJQVlA4WAoAAAAQAAAAAQAAAQAAQUxQSAUAAAAAAAAAAABWUDggGAAAADABAJ0BKgIAAgABQCYlpAADcAD+/TZoAA=='
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAADUlEQVR4AWJigAI4AwAAAP//Y0HangAAAAZJREFUAwAASAAFuIFDmQAAAABJRU5ErkJggg=='
const jpg='data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/2wBDAQMDAwQDBAgEBAgQCwkLEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBD/wAARCAACAAIDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAn/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAAP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AJVAA//Z'
const state=items=>({
  book:{year:2026,years:{2026:{currency:'PEN'}},wishes:{items,groups:[{id:'a',name:'Colección'}]}},
  plans:[{id:'home',title:'Casa'}],
})
const old={book:{year:2026,years:{}},plans:[]}
const invalid=error=>error instanceof HttpError&&error.code===400

test('admite cuentas nuevas y cuentas sin deseos sin modificar su presupuesto',()=>{
  for(const prev of [null,old]){
    assert.deepEqual(preparePhotos(prev,old),{data:old,uploads:[],keys:[],removed:[]})
    assert.deepEqual(photoKeys(prev),new Set())
    assert.equal(preparePhotos(prev,state([{id:'one',photo:png}])).uploads.length,1)
  }
})

test('extrae las tres variantes de imagen y conserva los productos, grupos, años y metas',()=>{
  const photos=[png,jpg,webp]
  const items=photos.map((photo,n)=>({id:String(n),name:'Producto '+n,groupId:'a',included:true,photo}))
  items.push({id:'sin-foto',name:'Producto pendiente'})
  const input=state(items)
  const copy=structuredClone(input)
  const {data,uploads,keys,removed}=preparePhotos(input,input)
  assert.deepEqual(input,copy)
  assert.deepEqual(removed,[])
  assert.equal(uploads.length,3)
  assert.equal(photoKeys(data).size,3)
  assert.deepEqual(keys,uploads.map(({key},n)=>({id:String(n),key})))
  for(const [n,{type,key,bytes}] of uploads.entries()){
    assert.ok(validKey(key))
    assert.ok(Buffer.isBuffer(bytes))
    assert.equal('data:'+type+';base64,'+bytes.toString('base64'),photos[n])
    delete copy.book.wishes.items[n].photo
    copy.book.wishes.items[n].photoKey=key
  }
  assert.deepEqual(data,copy)
  assert.doesNotMatch(JSON.stringify(data),/data:image/)
  assert.deepEqual(preparePhotos(data,data),{data,uploads:[],keys,removed:[]})
})

test('una foto compartida en dos deseos se retira solo al quitar la última referencia',()=>{
  const {data,uploads,keys}=preparePhotos(null,state([{id:'a',photo:webp},{id:'b',photo:webp}]))
  const [{key}]=uploads
  assert.equal(uploads.length,1)
  assert.deepEqual(keys,[{id:'a',key},{id:'b',key}])
  const revised=preparePhotos(data,state([{id:'a',photoKey:key,photo:png},{id:'b',photoKey:key}]))
  assert.notEqual(revised.keys[0].key,key)
  assert.deepEqual(revised.removed,[])
  assert.deepEqual(preparePhotos(data,state([{id:'a'}])).removed,[key])
  assert.deepEqual(preparePhotos(data,old).removed,[key])
  assert.equal(photoKeys(data).size,1)
})

test('una referencia debe tener el formato esperado y estar en el estado anterior de esa cuenta',()=>{
  const id='deseo',key=randomUUID()
  assert.ok(validKey(key))
  const own=state([{id,photoKey:key}])
  for(const photoKey of ['../'+key,key+' ',key+'/otro','00000000-0000-0000-0000-000000000000',42,{}]){
    assert.equal(validKey(photoKey),false)
    assert.throws(()=>preparePhotos(own,state([{id,photoKey}])),invalid)
  }
  assert.throws(()=>preparePhotos(old,own),invalid)
  assert.throws(()=>preparePhotos(own,state([{id,photoKey:randomUUID()}])),invalid)
  assert.throws(()=>preparePhotos(own,state([{id},{id}])),invalid)
  assert.throws(()=>preparePhotos(own,state([null])),invalid)
  assert.throws(()=>preparePhotos(own,state('incorrecto')),invalid)
})

test('rechaza URLs, tipos no permitidos, datos truncados y declaraciones de formato falsas',()=>{
  const samples=['https://example.org/foto.jpg', 'data:image/svg+xml;base64,PHN2Zy8+', 'data:image/png;base64,PHN2Zy8+',
    png.replace('png','webp'),webp.replace('webp','jpeg'),jpg.replace('jpeg','png'),
    webp.slice(0,-4),jpg.slice(0,-4),png.slice(0,-4),webp+'!',png.replace(',i',', i'),{},false]
  for(const photo of samples)assert.throws(()=>preparePhotos(null,state([{id:'a',photo}])),invalid)
})

test('limita el tamaño decodificado de cada imagen a 140 KiB',()=>{
  const photo='data:image/png;base64,'+Buffer.alloc(140*1024+1).toString('base64')
  assert.throws(()=>preparePhotos(null,state([{id:'a',photo}])),e=>e instanceof HttpError&&e.code===413)
})
