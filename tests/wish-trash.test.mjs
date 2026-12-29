import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { discardGroup, discardItem, fallbackGroup, restore } from '../src/wishes/trash.ts'
import { readWishes, selectedWishes, upsertWish } from '../src/wishes/list.ts'

const group={id:'a',name:'Colección',icon:'🧸'}
const other={id:'b',name:'Ropa',icon:'👕'}
const key=randomUUID(),photo='data:image/webp;base64,AAAA'
const item={id:'1',name:'',groupId:group.id,price:10,currency:'PEN',photoKey:key,included:true,purchased:false,priority:3}
const second={...item,id:'2',photoKey:undefined,name:'Camisa',groupId:other.id}
const third={...second,id:'3',groupId:group.id,name:'Peluche',purchased:true,included:false}
const list={groups:[group,other],items:[item,second,third],currency:'PEN'}
const photos=new Map([[key,photo]])

test('retira y repone la foto sin nombre aunque la API haya retirado su clave',()=>{
  assert.equal(discardItem(list,item,new Map()),null)
  const {data,entry}=discardItem(list,item,photos)
  assert.deepEqual(data.items,[second,third])
  assert.doesNotMatch(JSON.stringify(data),/photoKey|data:image|trash/)
  const recovered=restore(data,entry)
  assert.deepEqual(recovered.items[0],{...item,photoKey:undefined,photo})
  assert.equal(selectedWishes(recovered)[0].photo,photo)
  assert.equal(recovered.currency,'PEN')
  assert.equal(restore(recovered,entry).items.length,3)
  assert.equal(list.items[0].photoKey,key)
})

test('reponer un grupo trasladado conserva los cambios posteriores de sus productos',()=>{
  const {data,entry}=discardGroup(list,group,new Map(),other)
  assert.deepEqual(data.groups,[other])
  assert.ok(data.items.every(i=>i.groupId===other.id))
  const edited=upsertWish(data,{...data.items[0],priority:1,name:'Figura'})
  const deleted=discardItem(edited,edited.items[2],photos)
  const restored=restore(deleted.data,entry)
  assert.deepEqual(restored.groups,list.groups)
  assert.deepEqual(restored.items,[{...item,priority:1,name:'Figura'},second])
})

test('recuperar la colección completa respeta el orden, las compras y las fotos',()=>{
  assert.equal(discardGroup(list,group,new Map()),null)
  const {data,entry}=discardGroup(list,group,photos)
  assert.deepEqual(data.items,[second])
  assert.deepEqual(data.groups,[other])
  const recovered=restore(data,entry)
  assert.deepEqual(recovered.items,[{...item,photoKey:undefined,photo},second,third])
  assert.equal(selectedWishes(recovered).length,2)
})

test('el último grupo se puede borrar sin que reaparezcan los grupos de ejemplo',()=>{
  const one={groups:[group],items:[item]}
  const {data,entry}=discardGroup(one,group,photos)
  const empty=readWishes(JSON.parse(JSON.stringify(data)))
  assert.equal(empty.groups.length,0)
  assert.equal(empty.items.length,0)
  assert.deepEqual(restore(empty,entry).groups,[group])
  const dest=fallbackGroup(one)
  const moved=discardGroup(one,group,photos,dest)
  assert.deepEqual(restore(moved.data,moved.entry),one)
  const added=upsertWish(moved.data,{...second,groupId:dest.id})
  assert.equal(restore(added,moved.entry).groups.length,2)
})

test('restaurar en distinto orden respeta los nombres nuevos y evita duplicados',()=>{
  const first=discardItem(list,item,photos)
  const next=discardGroup(first.data,group,photos)
  const recreated={...group,id:'new',name:'Coleccion'}
  const edited={...next.data,groups:[other,recreated]}
  const result=restore(restore(edited,first.entry),next.entry)
  assert.deepEqual(result.groups.map(g=>g.name),['Ropa','Coleccion','Colección (2)'])
  assert.equal(new Set(result.items.map(i=>i.id)).size,3)
  assert.equal(result.items.find(i=>i.id===item.id).groupId,group.id)
})
