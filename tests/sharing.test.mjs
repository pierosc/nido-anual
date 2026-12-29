import assert from 'node:assert/strict'
import { test } from 'node:test'
import { membersFor, normalizeUsername, validUsername } from '../src/Network.tsx'
import { empty } from '../src/model.ts'
import { savings, loanExample } from '../src/planning.ts'

const member = {goalId:'a',username:'ana_1',status:'accepted',currency:'PEN',saved:1200,monthly:200}
const plan = {...empty('PEN'),price:12000,years:5}

test('un usuario se busca con o sin arroba y se validan caracteres y longitud',()=>{
  assert.equal(normalizeUsername(' @Ana_1 '),'ana_1')
  assert.equal(validUsername('ana_1'),true)
  for(const value of ['ab','a'.repeat(25),'a@correo.com','ñandú','@ana'])assert.equal(validUsername(value),false)
})

test('solo suman las personas aceptadas de esa meta y en esa moneda',()=>{
  const invitations=[member,{...member,goalId:'otra'},{...member,status:'pending'},{...member,currency:'USD'}]
  const team=membersFor(invitations,'a',plan)
  assert.deepEqual(team,[{name:'@ana_1',saved:1200,monthly:200}])
  assert.deepEqual(membersFor(invitations,'',plan),[])
  assert.deepEqual(membersFor(invitations,'a',{...plan,mode:'down',initialReady:true,loan:loanExample}),[])
  const together={...plan,people:[...plan.people,...team]}
  assert.deepEqual(savings(together).amounts,[90,90])
  assert.equal(savings({...together,strategy:'monthly'}).months,54)
  assert.equal(plan.people.length,1)
  assert.equal(savings(plan).monthly,200)
})
