import { monthNames, type Entry } from './budget'
import type { ExtraPay } from './multiPayroll'
import type { Payroll } from './payroll'
import { money } from './model'
import '../app/extra-income.css'

type Props = {
  item:Entry, config?:Payroll, currency:string, pay?:ExtraPay,
  update:(patch:Partial<Entry>)=>void
}

export function ExtraMode({item,config,update}: Pick<Props,'item'|'config'|'update'>) {
  const gross=!!item.grossExtra
  return <div className="extra-mode" role="group" aria-label="Importe del pago adicional">
    <button type="button" aria-pressed={!gross} onClick={()=>{
      if(gross)update({grossExtra:undefined})
    }}>Neto</button>
    <button type="button" aria-pressed={gross} disabled={!config&&!gross} onClick={()=>{
      if(!gross)update({grossExtra:{pension:item.name==='Sueldo extra'||item.category==='Comisión'}})
    }}>Bruto</button>
  </div>
}

export function ExtraResult({item,config,currency,pay,update}:Props){
  if(!item.grossExtra)return null
  if(!config)return <small className="extra-notice" role="alert">
    Para calcular este pago, selecciona «Sueldo bruto» en el trabajo o registra el extra como neto.
  </small>
  const pension=config.pension==='onp'?'ONP':'AFP'
  const month=monthNames[item.month-1]?.toLowerCase()
  return <div className="extra-result">
    <label className="pension-choice">
      <input type="checkbox" checked={item.grossExtra.pension}
        onChange={e=>update({grossExtra:{pension:e.target.checked}})}/>
      Descontar {pension} de este pago
    </label>
    <small>{item.category==='Utilidades'?'Las utilidades normalmente no llevan aporte de pensión.':
      'Marca esta opción si el pago es remunerativo según tu boleta.'}</small>
    {pay&&<dl aria-live="polite">
      {currency!=='PEN'&&<div><dt>Bruto en soles</dt><dd>{money(pay.grossPEN,'PEN')}</dd></div>}
      <div><dt>Quinta adicional</dt><dd>{pay.taxPEN>0?'− ':''}{money(pay.taxPEN,'PEN')}</dd></div>
      {item.grossExtra.pension&&<div><dt>{pension==='AFP'?'Descuento AFP':'ONP'}</dt><dd>− {money(pay.pensionPEN,'PEN')}</dd></div>}
      <div className="extra-deposit"><dt>Extra neto de {month}</dt><dd>{money(pay.net,currency)}</dd></div>
    </dl>}
    {pay&&<small>La quinta adicional es la diferencia entre el impuesto anual proyectado con y sin los extras brutos de {month}. Se retiene una sola vez.</small>}
  </div>
}
