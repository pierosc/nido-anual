import assert from 'node:assert/strict'
import { test } from 'node:test'
import { applyGuide, beginGuide, createFixedRow, guideEntries } from '../src/guide.ts'
import { summarize } from '../src/budget.ts'

const person={id:'1', name:'Tú', saved:0, entries:[]}
const save=(member,draft)=>applyGuide(member,draft,guideEntries(draft))

test('la guía guarda varias suscripciones con importes y periodos distintos sin duplicarlas',()=>{
  const draft=beginGuide(person,2026)
  const apps=draft.rows.filter(row=>row.entry.category==='Suscripciones')
  assert.ok(['Netflix','ChatGPT','Spotify'].every(name=>apps.some(row=>row.label===name)))
  apps.find(row=>row.label==='ChatGPT').value=75
  const custom=createFixedRow('Suscripciones','  Revista  ')
  Object.assign(custom,{value:10,from:3,to:4})
  draft.rows.push(custom,createFixedRow('Suscripciones'))
  const owner=save(person,draft)
  assert.equal(owner.entries.length,2)
  assert.equal(owner.entries[1].name,'Revista')
  assert.equal(owner.entries[1].category,'Suscripciones')
  const result=summarize([owner])
  assert.equal(result.expenses,920)
  assert.equal(result.months[2].expenses,85)
  assert.equal(result.months[4].expenses,75)
  const reopened=beginGuide(owner,2026)
  assert.deepEqual(save(owner,reopened),owner)
  reopened.rows=reopened.rows.filter(row=>row.entry.id!==custom.entry.id)
  assert.equal(summarize([save(owner,reopened)]).expenses,900)
})

test('los gastos personalizados conservan su propia categoría aunque coincidan con un nombre sugerido',()=>{
  const draft=beginGuide(person,2026)
  const work=createFixedRow('Trabajo','Comida')
  work.value=85
  draft.rows.push(work)
  const owner=save(person,draft)
  const reopened=beginGuide(owner,2026)
  const original=reopened.rows.find(row=>row.entry.id===work.entry.id)
  assert.equal(original.section,'fixed')
  assert.equal(original.entry.category,'Trabajo')
  assert.equal(reopened.rows.find(row=>row.key==='food').value,0)
  assert.deepEqual(save(owner,reopened),owner)
})
