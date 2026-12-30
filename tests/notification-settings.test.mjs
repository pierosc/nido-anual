import test from 'node:test'
import assert from 'node:assert/strict'
import { initialReminder, leadLabel, upcomingRoutine, alertId } from '../src/calendar/notifications.ts'

const weekly={days:[1,3,5],start:'2027-01-01'}

test('la preferencia de avisos permite las opciones ofrecidas y respeta cero minutos',()=>{
  for(const invalid of [null,'','no','-1','3','6','default','true','0.0','60s']){
    assert.equal(initialReminder(invalid),'default')
  }
  assert.equal(initialReminder('none'),'none')
  assert.equal(initialReminder('0'),0)
  assert.equal(initialReminder('1440'),1440)
  assert.equal(leadLabel(0),'Al comenzar')
  assert.equal(leadLabel(5),'5 minutos antes')
  assert.equal(leadLabel(60),'1 hora antes')
  assert.equal(leadLabel(1440),'1 día antes')
})

test('una rutina comienza en la próxima fecha que todavía admite el aviso',()=>{
  const now=new Date('2027-01-04T09:15:00')
  assert.equal(upcomingRoutine(weekly,'09:30',10,now),'2027-01-04T09:30')
  assert.equal(upcomingRoutine(weekly,'09:30',15,now),'2027-01-06T09:30')
  assert.equal(upcomingRoutine(weekly,'09:10',0,now),'2027-01-06T09:10')
  assert.equal(upcomingRoutine(weekly,'10:00',1440,now),'2027-01-06T10:00')
  assert.equal(upcomingRoutine({...weekly,start:'2027-01-12'},'18:00',0,now),'2027-01-13T18:00')
  for(const badTime of ['','25:90','24:00','9:30'])assert.equal(upcomingRoutine(weekly,badTime,0,now),undefined)
  assert.equal(upcomingRoutine(weekly,'09:30',-5,now),undefined)
})

test('los reintentos del mismo aviso comparten ID sin confundir fechas ni rutinas',async()=>{
  const first=await alertId('ejemplo','2028-02-29')
  assert.match(first,/^[a-v0-9]{5,1024}$/)
  assert.equal(await alertId('ejemplo','2028-02-29'),first)
  assert.notEqual(await alertId('ejemplo','2028-03-29'),first)
  assert.notEqual(await alertId('otra','2028-02-29'),first)
  assert.notEqual(await alertId('ejemplo'),first)
})
