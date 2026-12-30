import test from 'node:test'
import assert from 'node:assert/strict'
import {findNotes,noteLimits,readNotes} from '../src/notes/model.ts'

const list={id:'a',title:'Mercado',text:'Café\n  Té verde\nPiña',color:'mint',pinned:true,updated:123}
const idea={id:'b',title:'Ideas para el sábado',text:'',color:'rose',pinned:false,updated:456}
const plain={id:'c',title:'',text:'Leer un capítulo',color:'white',pinned:false,updated:789}

test('una nota puede contener solo título o texto y conserva los saltos de línea al cargarla',()=>{
  const saved=[list,idea,plain]
  assert.deepEqual(readNotes(JSON.parse(JSON.stringify(saved))),saved)
})

test('la lectura descarta identificadores duplicados, notas vacías y valores inválidos',()=>{
  assert.deepEqual(readNotes(null),[])
  assert.deepEqual(readNotes([null,{}, {...list,id:' '},{...list,title:' ',text:'\n'},list,list,
    {...idea,title:'  '+idea.title+' ',text:5,color:'__proto__',updated:1e40,pinned:'false',extra:'dato'}
  ]),[list,{...idea,color:'white',updated:0}])
  const [long]=readNotes([{...list,title:'a'.repeat(200),text:'b'.repeat(25000)}])
  assert.equal(long.title.length,noteLimits.title)
  assert.equal(long.text.length,noteLimits.text)
})

test('las notas fijadas preceden a las demás y cada grupo se ordena por última edición',()=>{
  const pinned={...idea,pinned:true}
  const notes=[plain,list,pinned]
  assert.deepEqual(findNotes(notes,''),[pinned,list,plain])
  assert.deepEqual(notes,[plain,list,pinned])
  assert.deepEqual(findNotes([idea,plain,list],' '),[list,plain,idea])
})

test('se busca en el título y en el texto sin distinguir tildes, mayúsculas ni saltos de línea',()=>{
  const notes=[idea,list,plain]
  assert.deepEqual(findNotes(notes,' SABADO '),[idea])
  assert.deepEqual(findNotes(notes,'cafe te verde'),[list])
  assert.deepEqual(findNotes(notes,'capitulo'),[plain])
  assert.deepEqual(findNotes(notes,'pina'),[])
  assert.deepEqual(findNotes(notes,'piña'),[list])
})
