import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { preparePhotos } from '../api/photos.mjs'
import { photoSync } from '../src/wishes/sync.ts'

const account=items=>({
  book:{year:2026,years:{},wishes:{groups:[{id:'g',name:'Colección',icon:'🎁'}],items}},
  plans:[{id:'home',title:'Casa'}],
})

// Datos de prueba con el tamaño y las marcas de una miniatura JPEG.
function collection(count){
  return Array.from({length:count},(_,i)=>{
    const bytes=Buffer.alloc(135*1024,i)
    bytes.set([0xff,0xd8,0xff])
    bytes.set([0xff,0xd9],bytes.length-2)
    return {id:String(i),groupId:'g',name:'',photo:'data:image/jpeg;base64,'+bytes.toString('base64')}
  })
}

test('restaura una colección grande por revisiones sin duplicar fotos ni retirar otros deseos',()=>{
  const sync=photoSync()
  const existing={id:'old',groupId:'g',photoKey:randomUUID()}
  const named={id:'named',groupId:'g',name:'Agenda'}
  const restored=collection(29)
  const pending=account([...restored,existing,named])
  let state=account([existing,named])
  sync.load(state.book.wishes.items)
  const uploaded=new Set()
  for(let revision=0;revision<4;revision++){
    const batch=sync.batch(pending)
    const data=sync.serialize(batch)
    assert.ok(Buffer.byteLength(JSON.stringify({revision,data}))<3*1024*1024)
    assert.deepEqual(data.book.wishes.items.slice(-2),[existing,named])
    assert.equal(data.plans,pending.plans)
    const result=preparePhotos(state,data)
    assert.deepEqual(result.removed,[])
    assert.ok(result.uploads.length>0)
    for(const {bytes} of result.uploads){
      assert.ok(!uploaded.has(bytes[3]))
      uploaded.add(bytes[3])
    }
    sync.confirm(batch.book.wishes.items,result.keys)
    state=result.data
    assert.doesNotMatch(JSON.stringify(state),/data:image/)
    if(batch===pending)break
  }
  assert.equal(uploaded.size,restored.length)
  assert.deepEqual(state.book.wishes.items.map(i=>i.id),pending.book.wishes.items.map(i=>i.id))
  assert.equal(sync.batch(pending),pending)
  assert.doesNotMatch(JSON.stringify(sync.serialize(pending)),/data:image/)
})

test('recalcula el siguiente lote con las ediciones recientes y protege la foto pendiente de reemplazo',()=>{
  const sync=photoSync()
  const old={groupId:'g',id:'14',photoKey:randomUUID()}
  const prior=account([old])
  sync.load([old])
  const products=collection(15)
  const batch=sync.batch(account(products))
  const first=preparePhotos(prior,sync.serialize(batch))
  assert.deepEqual(first.data.book.wishes.items.at(-1),old)
  const latest=account(products.slice(1).map(i=>({...i,priority:2})))
  latest.book.year=2027
  sync.confirm(batch.book.wishes.items,first.keys)
  const next=sync.batch(latest)
  assert.equal(next,latest)
  const result=preparePhotos(first.data,sync.serialize(next))
  assert.deepEqual(new Set(result.removed),new Set([old.photoKey,first.keys[0].key]))
  assert.equal(first.uploads.length+result.uploads.length,products.length)
  assert.equal(result.data.book.year,2027)
  assert.ok(result.data.book.wishes.items.every(i=>i.id!=='0'&&i.priority===2&&i.photoKey))
})

test('un lote sin claves de confirmación no se reenvía en bucle',()=>{
  const sync=photoSync()
  const data=account(collection(1))
  assert.equal(sync.batch(data),data)
  assert.throws(()=>sync.confirm(data.book.wishes.items,[]),/confirmó/)
})
