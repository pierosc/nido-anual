import { useEffect, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { ChevronDown, X, type LucideIcon } from 'lucide-react'
import { num, parseAmount } from './model'

export function Heading({icon: Icon, children, tool}:{
  icon: LucideIcon, children:ReactNode, tool?:ReactNode
}){
  return <div className="heading">
    <h2><span className="tile"><Icon size={21} strokeWidth={2}/></span>{children}</h2>
    {tool}
  </div>
}

export function Amount({label,value,onValue,prefix, suffix, limit=99999999999999, minimum=0, id, integer=false}:{
  label:string, value:number, onValue:(n:number)=>void, prefix?:string, suffix?:string, limit?:number,minimum?:number, id?:string, integer?:boolean
}){
  const [raw,setRaw] = useState<string|null>(null)
  const [hint,setHint] = useState('')
  function update(input:string){
    if (input.startsWith('-')) {setHint('Ingresa un valor positivo');return}
    const s = input.replace(/[^0-9.,]/g,'')
    const n = parseAmount(s)
    const next = Math.max(minimum,Math.min(limit,integer?Math.floor(n):Math.round(n*100)/100))
    setRaw(s)
    setHint(n<minimum?'Mínimo '+num(minimum):n>limit?'Máximo '+num(limit):'')
    onValue(next)
  }
  return <div className="number-wrap">
    <div className="control numeric">
      {prefix && <span>{prefix}</span>}
      <input aria-label={label} id={id} inputMode={integer?'numeric':'decimal'} autoComplete="off"
        value={raw ?? num(value)} onFocus={e=>{
          flushSync(()=>setRaw(String(value)))
          e.currentTarget.select()
        }}
        onClick={e=>{if(e.currentTarget.value==='0') e.currentTarget.select()}}
        onBlur={()=>{setRaw(null); setHint('')}}
        onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}
        onChange={e=>update(e.target.value)} />
      {suffix && <span>{suffix}</span>}
    </div>
    {hint && <small className="error">{hint}</small>}
  </div>
}
export function Choice({label,value,onSelect,options,children,className=''}:{
  label:string, value:string, onSelect:(next:string)=>void, options:[string,string][], children?:ReactNode, className?:string
}){
  return <div className={'choice '+className}>
    {children ?? options.find(o=>o[0]===value)?.[1]} <ChevronDown size={16}/>
    <select aria-label={label} value={value} onChange={e=>onSelect(e.target.value)}>
      {options.map(([key,title])=><option key={key} value={key}>{title}</option>)}
    </select>
  </div>
}

export function Dialog({title, children, close}: {title:string,children:ReactNode,close:()=>void}){
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const el=ref.current!
    el.showModal()
    return ()=>el.close()
  },[])
  return <dialog aria-labelledby="dialog-title" ref={ref} onCancel={close}
    onClick={e=>{if(e.target===ref.current)close()}}>
    <div className="modal-inner">
      <div className="modal-head">
        <h2 id="dialog-title">{title}</h2>
        <button className="icon-button" aria-label="Cerrar" onClick={close}><X size={21}/></button>
      </div>
      {children}
    </div>
  </dialog>
}

