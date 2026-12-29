import test from 'node:test'
import assert from 'node:assert/strict'
import {canSaveWishes,defaults,normalize,pendingTotal,productLink,readWishes,removeGroup,selectedWishes,upsertWish} from '../src/wishes/list.ts'
import {validUpdate} from '../api/validation.mjs'
import {photoSync} from '../src/wishes/sync.ts'

const wish=(fields={})=>({
  id:'one',groupId:'tech',name:'Celular',price:899.99,currency:'PEN',included:true,purchased:false,
  note:'Nota privada',url:'https://example.org/producto',...fields
})
const data=()=>upsertWish(upsertWish(defaults,wish()),wish({id:'two',groupId:'clothes',name:'Blusa',included:false}))

test('una cuenta sin presupuesto puede guardar su primera lista sin crear ingresos ni gastos',()=>{
  const book={year:2026,years:{},wishes:data()}
  assert.ok(validUpdate({revision:0,data:{book,plans:[]}}))
  assert.deepEqual(readWishes().items,[])
  assert.deepEqual(readWishes(JSON.parse(JSON.stringify(book)).wishes).items.map(i=>i.name),['Blusa','Celular'])
  assert.equal(defaults.items.length,0)
  assert.equal(normalize('  COLECCIÓN   Anime '),'coleccion anime')
})

test('el PNG solo recibe la selección pendiente, sin notas privadas ni enlaces',()=>{
  const before=data()
  const rows=selectedWishes(before)
  assert.deepEqual(rows,[{name:'Celular',group:'Tecnología',price:'S/ 899.99',icon:'📱',photo:undefined}])
  const bought=upsertWish(before,wish({purchased:true}))
  assert.equal(bought.items.length,2)
  assert.equal(bought.items.find(i=>i.id==='one').included,false)
  assert.deepEqual(selectedWishes(bought),[])
  assert.equal(selectedWishes(before).length,1)
  assert.deepEqual(selectedWishes(readWishes({...before,items:[wish({purchased:true})]})),[])
})

test('renombrar o retirar una agrupación conserva productos, foto, estado y precio',()=>{
  const source=upsertWish(data(),wish({photo:'data:image/webp;base64,AAAA'}))
  const renamed={...source,groups:source.groups.map(g=>g.id==='tech'?{...g,name:'Celulares'}:g)}
  assert.equal(selectedWishes(renamed)[0].group,'Celulares')
  assert.equal(removeGroup(renamed,'tech','inexistente'),renamed)
  const moved=removeGroup(renamed,'tech','collection')
  assert.equal(moved.groups.length,source.groups.length-1)
  assert.equal(moved.items.length,source.items.length)
  assert.deepEqual(moved.items.find(i=>i.id==='one'),{...source.items.find(i=>i.id==='one'),groupId:'collection'})
  assert.equal(selectedWishes(moved)[0].group,'Colección')
  assert.equal(moved.items[0].groupId,'clothes')
})

test('las sumas separan monedas, omiten compras y precios vacíos y redondean centavos',()=>{
  const items=[wish({price:0.1}),wish({price:0.2}),wish({price:35,currency:'USD'}),wish({price:0}),wish({purchased:true})]
  assert.equal(pendingTotal(items),'S/ 0.30 + $35 USD')
  assert.equal(pendingTotal([wish({purchased:true})]),'')
})

test('se admiten enlaces de tienda sin credenciales y solo fotos en miniatura incorporadas',()=>{
  assert.equal(productLink('tienda.example/compra'),'https://tienda.example/compra')
  for(const url of ['javascript:alert(1)','data:text/html,1','https://user:password@example.org','un texto','file:///tmp/a']){
    assert.equal(productLink(url),'')
  }
  const dirty={...defaults,items:[wish({photo:'https://tracker.example/photo',url:'javascript:alert(1)'}),wish()]}
  const clean=readWishes(dirty)
  assert.equal(clean.items.length,1)
  assert.equal(clean.items[0].photo,undefined)
  assert.equal(clean.items[0].url,undefined)
})

test('se protege el tamaño de la cuenta y se puede reducir la lista aunque quede poco espacio',()=>{
  const book={year:2026,years:{}}
  const large={...defaults,items:[wish({photo:'a'.repeat(980000)})]}
  assert.equal(canSaveWishes(data(),undefined,book,[]),true)
  assert.equal(canSaveWishes(large,data(),book,[]),false)
  assert.equal(canSaveWishes(data(),large,book,[]),true)
  assert.equal(canSaveWishes(large,data(),book,[],true),true)
})

test('las fotos se envían una vez por sesión y se vuelven a enviar solo al reemplazarlas',()=>{
  const sync=photoSync()
  const key='ae59654b-e53e-4230-b57a-13eb2c9fd8bf'
  const photo='data:image/webp;base64,AAAA'
  const state=items=>({book:{year:2026,years:{},wishes:{...defaults,items}},plans:[]})
  const first=state([wish({photo})])
  assert.equal(sync.serialize(first),first)
  sync.confirm(first.book.wishes.items,[{id:'one',key}])
  const updated=state([wish({photo,name:'Nuevo'}),wish({id:'two',photo:photo+'BBBB'})])
  const sent=sync.serialize(updated).book.wishes.items
  assert.equal(sent[0].photoKey,key)
  assert.equal(sent[0].photo,undefined)
  assert.equal(sent[0].name,'Nuevo')
  assert.equal(sent[1].photo,photo+'BBBB')
  assert.equal(updated.book.wishes.items[0].photo,photo)
  assert.equal(photoSync().serialize(first),first)
  sync.confirm([])
  assert.equal(sync.serialize(first),first)
})

test('el PNG usa la foto privada sin exponer la clave del producto',()=>{
  const photoKey='ae59654b-e53e-4230-b57a-13eb2c9fd8bf'
  const list=readWishes({...defaults,items:[wish({photoKey}),wish({id:'two',photoKey:'../mal'})]})
  assert.equal(list.items[1].photoKey,undefined)
  const [row]=selectedWishes(list,new Map([[photoKey,'data:image/webp;base64,AAAA']]))
  assert.equal(row.photo,'data:image/webp;base64,AAAA')
  assert.equal(Object.hasOwn(row,'photoKey'),false)
})
