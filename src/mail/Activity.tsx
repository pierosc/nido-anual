import { useImperativeHandle, useState, type Ref } from 'react'
import { ArrowDownLeft,ArrowUpRight,Check,ChevronDown,Inbox,Pencil,Trash2,X } from 'lucide-react'
import { Dialog } from '../controls'
import { monthNames,type Budget } from '../budget'
import { money } from '../model'
import { Connections } from './Connections'
import { Comparison } from './Comparison'
import { RealEditor } from './RealEditor'
import { useMail } from './Session'
import { dateRange, dismiss, pendingFor, possibleDuplicate, recordActual, removeActual, todayInLima, type Actual, type Suggestion } from './records'
import '../../app/activity.css'

const sourceNames={manual:'Manual',text:'Texto',gmail:'Gmail',outlook:'Outlook'}
type Props={budget:Budget,selected:string,month:number,change:(month:number)=>void,commit:(b:Budget)=>void,select:(person:string)=>void}
type Edit={row:Suggestion,previous?:Actual}
const shortDate=(date:string)=>Number(date.slice(-2))+' '+monthNames[Number(date.slice(5,7))-1].slice(0,3).toLowerCase()
export function Activity({budget,selected,month,change,commit,select,ref}:Props&{ref:Ref<{manual:()=>void}>}){
  const mail=useMail()
  const {year,currency,people,actuals=[]}=budget
  const [editor,edit]=useState<Edit>()
  const [deleting,ask]=useState<Actual>()
  const [notice,say]=useState('')
  const [undo,allowUndo]=useState<Suggestion>()
  const [count,show]=useState(6)
  const [limit,more]=useState(5)
  const inMonth=(r:{date:string})=>!month||Number(r.date.slice(5,7))===month
  const pending=pendingFor(budget,mail.items)
  const proposals=pending.filter(inMonth)
  const outside=mail.items.filter(m=>!m.date.startsWith(year+'-')).map(m=>m.date.slice(0,4))
  const rows=actuals.filter(a=>(!selected||a.personId===selected)&&inMonth(a)).sort((a,b)=>b.date.localeCompare(a.date))
  const manual=()=>{
    const today=todayInLima()
    const {from,to}=dateRange(year,month)
    edit({row:{id:crypto.randomUUID(),source:'manual',name:'',kind:'expense',category:'Otros',currency,amount:0,date:today<from||today>to?from:today}})
  }
  useImperativeHandle(ref,()=>({manual}))
  function save(row:Suggestion,owner:string,converted:number){
    commit(recordActual(budget,row,owner,converted))
    if(selected&&owner!==selected)select(owner)
    if(month&&!inMonth(row))change(+row.date.slice(5,7))
    mail.forget(row.id)
    edit(undefined)
    say('«'+row.name.trim()+'» se guardó en el total real de '+monthNames[+row.date.slice(5,7)-1].toLowerCase()+'.')
    allowUndo(undefined)
  }
  function preview(row:Suggestion){
    if(actuals.some(a=>a.id===row.id)){
      say('Este aviso ya está confirmado. Puedes editarlo en los movimientos reales.')
      return
    }
    mail.add([row])
    if(month&&!inMonth(row))change(+row.date.slice(5,7))
    if(budget.ignoredMail?.includes(row.id))commit({...budget,ignoredMail:budget.ignoredMail.filter(id=>id!==row.id)})
    edit({row})
  }
  function ignore(row:Suggestion){
    commit(dismiss(budget,row.id))
    mail.forget(row.id)
    allowUndo(row)
    say('Aviso descartado.')
  }
  return <>
    <section className="panel mail-panel">
      <div className="mail-head">
        <h2><span className="tile"><Inbox size={21}/></span>Revisar avisos {proposals.length>0&&<em>{proposals.length}</em>}</h2>
      </div>
      <p className="mail-caption">Detecta ingresos y gastos en tu correo. Revisa cada aviso antes de sumarlo al total real.</p>
      <Connections year={year} month={month} preview={preview}/>
      {notice&&<div className="mail-status" role="status">{notice}
        {undo&&<button className="text-button" onClick={()=>{
          mail.add([undo]);commit({...budget,ignoredMail:budget.ignoredMail?.filter(id=>id!==undo.id)});allowUndo(undefined);say('')
        }}>Deshacer</button>}
        <button className="icon-button" aria-label="Cerrar aviso" onClick={()=>say('')}><X size={16}/></button>
      </div>}
      {pending.length>proposals.length&&<button className="text-button mail-other" onClick={()=>change(0)}>Ver los {pending.length} avisos pendientes de {year}</button>}
      {!!outside.length&&<small className="mail-caption">Hay avisos de otro año. Para revisarlos selecciona {Array.from(new Set(outside)).join(', ')}.</small>}
      {!proposals.length&&Object.values(mail.state).some(s=>s.last&&!s.busy&&!s.error&&!s.truncated&&s.range?.from===dateRange(year,month).from&&s.range?.to===dateRange(year,month).to)&&
        <p className="mail-caption" role="status">No hay avisos pendientes en este período. Algunos formatos pueden no detectarse.</p>}
      {proposals.slice(0,limit).map(row=>{
        const duplicate=possibleDuplicate(row,budget)
        const review=()=>edit({row})
        const quick=!duplicate&&row.currency===currency&&(people.length===1||!!selected)
        return <div className="real-row" key={row.id}>
          <Item row={row} currency={row.currency} note={duplicate?'Posible duplicado':''}/>
          <div className="real-actions">
            <button className="btn subtle" onClick={quick?()=>save(row,selected||people[0].id,row.amount):review}>
              <Check size={16}/>{quick?'Confirmar':'Revisar'}</button>
            <button className="icon-button" aria-label={'Editar aviso de '+row.name} onClick={review}><Pencil size={16}/></button>
            <button className="icon-button" aria-label={'Descartar '+row.name} onClick={()=>ignore(row)}><X size={17}/></button>
          </div>
        </div>
      })}
      {proposals.length>limit&&<button className="text-button mail-other" onClick={()=>more(limit+10)}>Ver más avisos <ChevronDown size={15}/></button>}
    </section>
    <Comparison budget={budget} selected={selected} month={month}/>
    <section className="panel mail-panel">
      <div className="mail-head"><h2>Movimientos reales</h2></div>
      {!rows.length&&<p className="mail-caption">Aquí aparecen los pagos confirmados y los que registres manualmente.</p>}
      {rows.slice(0,count).map(row=><div className="real-row" key={row.id}>
        <Item row={row} currency={currency} note={people.find(p=>p.id===row.personId)?.name??'Sin asignar'}/>
        <div className="real-actions">
          <button className="icon-button" aria-label={'Editar registro de '+row.name}
            onClick={()=>edit({row:{...row,currency},previous:row})}><Pencil size={16}/></button>
          <button className="icon-button" aria-label={'Eliminar registro de '+row.name} onClick={()=>ask(row)}><Trash2 size={16}/></button>
        </div>
      </div>)}
      {rows.length>count&&<button className="text-button mail-other" onClick={()=>show(count+12)}>Ver más movimientos <ChevronDown size={15}/></button>}
    </section>
    {editor&&<RealEditor {...editor} budget={budget} selected={selected} save={save} close={()=>edit(undefined)}/>}
    {deleting&&<Dialog title="Eliminar movimiento real" close={()=>ask(undefined)}>
      <p>Se quitará «{deleting.name}» del total real. Se conservarán el presupuesto y el correo original.</p>
      <div className="actions"><button className="btn ghost" onClick={()=>ask(undefined)}>Cancelar</button>
        <button className="btn danger" onClick={()=>{commit(removeActual(budget,deleting));ask(undefined);say('Movimiento eliminado.');allowUndo(undefined)}}>Eliminar</button></div>
    </Dialog>}
  </>
}

function Item({row,currency,note}:{row:Suggestion|Actual,currency:string,note:string}){
  const income=row.kind==='income'
  return <>
    <span className={'real-icon '+row.kind}>{income?<ArrowDownLeft size={18}/>:<ArrowUpRight size={18}/>}</span>
    <div className="real-caption"><b>{row.name}</b><small>{shortDate(row.date)} · {row.category} · {sourceNames[row.source]}{note&&' · '+note}</small></div>
    <strong className={row.kind}>{income?'+':'−'}{money(row.amount,currency)}</strong>
  </>
}
