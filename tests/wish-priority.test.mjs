import test from 'node:test'
import assert from 'node:assert/strict'
import { compareWishes, defaults, newWish, readWishes, selectedWishes, upsertWish } from '../src/wishes/list.ts'

const wish=(id,priority,purchased=false)=>({
  id,name:id,groupId:'collection',currency:'PEN',price:0,included:false,purchased,priority
})

test('un deseo nuevo usa el grupo abierto y en Todos sugiere el del último producto añadido',()=>{
  assert.equal(newWish(defaults,'','PEN').groupId,'collection')
  const first=upsertWish(defaults,wish('Figura',3))
  const data=upsertWish(first,{...wish('Polo',1),groupId:'clothes'})
  assert.equal(newWish(data,'tech','PEN').groupId,'tech')
  assert.equal(newWish(data,'','PEN').groupId,'clothes')
  assert.equal(newWish(data,'eliminado','PEN').groupId,'clothes')
  assert.equal(newWish(data,'clothes','PEN').priority,undefined)
})

test('solo las prioridades 1, 2 y 3 se conservan al leer o escribir deseos',()=>{
  for(const priority of [undefined,0,-1,4,2.5,NaN,null,'3',true,1,2,3]){
    const entry=wish('Figura',priority)
    const expected=[1,2,3].includes(priority)?priority:undefined
    assert.equal(readWishes({...defaults,items:[entry]}).items[0].priority,expected)
    assert.equal(upsertWish(defaults,entry).items[0].priority,expected)
  }
})

test('ordena pendientes por prioridad y respeta los empates y el orden de compra',()=>{
  const entries=[
    wish('Comprado A',1,true),wish('Sin prioridad'),wish('Media',2),
    wish('Alta A',3),wish('Anterior',0),wish('Baja',1),
    wish('Comprado B',3,true),wish('Alta B',3)
  ]
  assert.deepEqual(entries.sort(compareWishes).map(item=>item.id),[
    'Alta A','Alta B','Media','Baja','Sin prioridad','Anterior','Comprado A','Comprado B'
  ])
})

test('una foto sin nombre conserva su prioridad tras recargar, comprar y volver a pendientes',()=>{
  const item={...wish('Figura',3),name:'',photo:'data:image/png;base64,AAAA',included:true}
  const data=readWishes(JSON.parse(JSON.stringify(upsertWish(defaults,item))))
  assert.equal(data.items[0].priority,3)
  assert.equal(Object.hasOwn(selectedWishes(data)[0],'priority'),false)
  const purchased=upsertWish(data,{...data.items[0],purchased:true})
  assert.equal(purchased.items[0].priority,3)
  const pending=upsertWish(purchased,{...purchased.items[0],purchased:false})
  assert.equal(pending.items[0].priority,3)
  const cleared=upsertWish(pending,{...pending.items[0],priority:0})
  assert.equal(Object.hasOwn(JSON.parse(JSON.stringify(cleared)).items[0],'priority'),false)
})
