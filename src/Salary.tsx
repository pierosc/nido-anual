import { useState } from 'react'
import { salaryCurrencies } from './salaryMoney'
import type { Salaries } from './useSalaries'
import { Calculator, ChevronDown, Wallet } from 'lucide-react'
import { Amount, Choice } from './controls'
import { monthNames } from './budget'
import { rates, type Payroll, type Pension } from './payroll'
import { money, num, symbol } from './model'
import '../app/salary.css'

const options: [string,string][] = [
  ['saldo','AFP · Saldo'], ['onp','ONP · 13 %'], ['habitat','Habitat · Flujo'], ['integra','Integra · Flujo'],
  ['prima','Prima · Flujo'], ['profuturo','Profuturo · Flujo'],
]
const pen = (value:number) => 'S/ ' + value.toLocaleString('en-US', {minimumFractionDigits:2, maximumFractionDigits:2})
type State = Salaries['jobs'][number]
export function SalaryMode({s}:{s:State}) {
  return <div className="salary-mode">
    <div role="group" aria-label="Importe del sueldo">
      <button type="button" aria-pressed={s.grossMode} onClick={() => s.mode(true)}>
        <Calculator size={16}/>Sueldo bruto
      </button>
      <button type="button" aria-pressed={!s.grossMode} onClick={() => s.mode(false)}>Ya es neto</button>
    </div>
    {!s.grossMode && <small>¿Quieres calcular los descuentos de quinta categoría y pensión en Perú? Elige «Sueldo bruto».</small>}
  </div>
}

export function SalaryAmount({s,id,label,attempted,required=false}:{
  s:State, id:string, label:string, attempted:boolean, required?:boolean
}){
  const codes=salaryCurrencies.includes(s.unit)?salaryCurrencies:[...salaryCurrencies,s.unit]
  const error=attempted&&required&&!s.amount?(s.grossMode?'Indica tu sueldo antes de descuentos.':'Indica un monto mayor que cero.'):
    s.error==='small'?'El importe convertido es menor que un centavo.':undefined
  return <div className="pay-gross">
    <label htmlFor={id}>{label}</label>
    <div className="pay-amount">
      <Amount id={id} label={label} required={required} value={s.amount} limit={999999999}
        onValue={v=>s.grossMode?s.update({gross:v}):s.setNet(v)} prefix={symbol(s.unit)} error={error}/>
      <Choice label="Moneda del sueldo" className="control pay-unit" value={s.unit}
        options={codes.map(c=>[c,c])} onSelect={s.setUnit}/>
    </div>
    {s.missing?(s.failed?<small role="alert" className="error">No se pudo convertir el sueldo.{' '}
      <button type="button" className="text-button" onClick={s.retry}>Reintentar</button></small>:
      <small role="status">Convirtiendo el sueldo…</small>):
      !!s.amount&&(s.grossMode?s.unit!=='PEN':s.unit!==s.currency)&&<small aria-live="polite">
        {s.grossMode?pen(s.config.gross)+' brutos en soles':money(s.converted,s.currency)+' '+s.currency+' en tu presupuesto'}
      </small>}
  </div>
}

export function SalaryInputs({s, attempted}:{s:State, attempted:boolean}) {
  const {form, config, update} = s
  const r = rates(config)
  return <>
    <SalaryAmount s={s} id="pay-gross" label="Sueldo bruto mensual" attempted={attempted} required/>
    <div>
      <label>Sistema de pensiones</label>
      <Choice label="Sistema de pensiones" className="control" value={form.pension} options={options}
        onSelect={value=>update({pension:value as Pension})}>
        <span>{options.find(([key])=>key===form.pension)?.[1]}</span>
      </Choice>
    </div>
    <div>
      <label>Gratificaciones</label>
      <Choice label="Gratificaciones" className="control" value={form.benefit}
        options={[[ 'full','2 completas' ],[ 'half','2 medias' ],[ 'none','Sin gratificaciones' ]]}
        onSelect={value=>update({benefit:value as Payroll['benefit']})}/>
    </div>
    {form.benefit !== 'none' && <div>
      <label>Bonificación</label>
      <Choice label="Bonificación" className="control" value={form.health}
        options={[[ 'essalud','EsSalud · 9 %' ],[ 'eps','EPS · 6,75 %' ],[ 'none','Sin bono' ]]}
        onSelect={value=>update({health:value as Payroll['health']})}/>
    </div>}
    <div>
      <label htmlFor="pay-other">Otros descuentos</label>
      <Amount id="pay-other" label="Otros descuentos" prefix="S/" value={form.other}
        onValue={other=>update({other})} error={s.error==='net' ? 'Revisa los montos. El neto debe ser positivo.' : undefined}/>
    </div>
    {(!r.referenceUIT || r.estimatedAFP) && <div className="pay-reference">
      {!r.referenceUIT && <>
        <label htmlFor="pay-uit">UIT de {config.year} en soles</label>
        <Amount id="pay-uit" label="UIT" required prefix="S/" value={config.uit} onValue={uit=>update({uit})}
          error={attempted && !config.uit ? 'Ingresa la UIT del año.' : undefined}/>
        <small>La UIT inicial es la de 2026. Ajusta el valor para tu proyección.</small>
      </>}
      {r.estimatedAFP && <small>Proyección AFP con topes y comisiones de diciembre de 2026. Prima de referencia del {num(r.insurance)} %.</small>}
    </div>}
  </>
}

export function SalarySlip({s, month, preview, onPreview}:{
  s:State, month:number, preview?:number, onPreview?:(month:number)=>void
}) {
  const [local, select] = useState(1)
  const selected=preview??local
  const index = (month || selected) - 1
  const {config:p, result, currency} = s
  const r = rates(p)
  const m = result.months[index]
  const pension = p.pension==='onp' ? 'ONP' : 'Fondo AFP'
  const extras = Array.from(s.slip?.extras.values()??[])
  const current = extras.filter(e=>e.month===index+1)
  const annual = [...s.payments,...extras.map(e=>e.net)].reduce((sum, value)=>sum+Math.round(value*100),0) / 100
  const grossExtra = current.reduce((sum,e)=>sum+e.grossPEN,0)
  const contributions = current.reduce((sum,e)=>sum+e.pensionPEN,0)
  const tax = current.reduce((sum,e)=>sum+e.taxPEN,m.tax)
  const deposit = current.reduce((sum,e)=>sum+e.netPEN,m.net)
  const converted = current.reduce((sum,e)=>sum+e.net,s.payments[index]??0)
  const ready = !s.missing && p.gross > 0 && p.uit > 0
  return <aside className="salary-slip" aria-label="Desglose del sueldo">
    <div className="pay-head"><span><Wallet size={17}/>Perú · {p.year}</span>
      {month ? monthNames[index] : <Choice label="Mes de la boleta" value={String(selected)}
        options={monthNames.map((name,i)=>[String(i+1),name])} onSelect={v=>(onPreview??select)(+v)}/>}
    </div>
    <div className="pay-net" aria-live="polite">
      <span>Neto estimado de planilla · {monthNames[index]}</span>
      <strong>{ready ? pen(deposit) : 'S/ —'}</strong>
      {currency !== 'PEN' && ready && <b>{money(converted, currency)} {currency} en tu presupuesto</b>}
      {!ready && <small>{s.missing ? 'Pendiente de conversión.' : 'Completa los datos para ver tu pago.'}</small>}
    </div>
    <dl>
      <div><dt>Sueldo bruto</dt><dd>{pen(m.gross)}</dd></div>
      {m.extra > 0 && <div><dt>Gratificación</dt><dd>+ {pen(m.extra)}</dd></div>}
      {m.bonus > 0 && <div><dt>Bonificación</dt><dd>+ {pen(m.bonus)}</dd></div>}
      {grossExtra>0&&<div><dt>Pagos extra brutos</dt><dd>+ {pen(grossExtra)}</dd></div>}
      <div><dt>{pension} · {r.contribution} %</dt><dd>− {pen(m.pension)}</dd></div>
      {r.insurance > 0 && <div><dt>Seguro AFP · {num(r.insurance)} %</dt><dd>− {pen(m.insurance)}</dd></div>}
      {r.commission > 0 && <div><dt>Comisión · {num(r.commission)} %</dt><dd>− {pen(m.commission)}</dd></div>}
      {contributions>0&&<div><dt>{p.pension==='onp'?'ONP':'AFP'} de pagos extra</dt><dd>− {pen(contributions)}</dd></div>}
      <div><dt>Renta de 5.ª categoría</dt><dd>{tax > 0 ? '− ' : ''}{pen(tax)}</dd></div>
      {m.other > 0 && <div><dt>Otros descuentos</dt><dd>− {pen(m.other)}</dd></div>}
      {!month && <div className="pay-year"><dt>Neto anual de planilla</dt>
        <dd>{ready ? (currency === 'PEN' ? pen(annual) : money(annual,currency) + ' ' + currency) : '—'}</dd></div>}
    </dl>
      <small>{month ? 'Solo se registrará el neto de este mes.' :
      p.benefit==='none' ? 'Se guardarán los 12 pagos netos.' : 'Los pagos de julio y diciembre ya incluyen las gratificaciones.'}
      {' '}{s.slip?.combined?(s.slip.primary?'Este trabajo retiene la quinta de tus sueldos brutos fijos.':'La quinta de los sueldos fijos se descuenta en el trabajo de mayor sueldo bruto.'):'Proyección de un sueldo fijo todo el año.'}</small>
    {extras.length>0&&<small>La boleta incluye los extras brutos y sus descuentos en el mes de cobro. Los pagos que registraste como netos se suman aparte en el presupuesto.</small>}
    <details>
      <summary>Cómo se calcula<ChevronDown size={15}/></summary>
      <small>Se asume que resides en Perú y que el bruto ingresado es tu remuneración asegurable. La empresa aporta a EsSalud. El porcentaje de bonificación se suma a la gratificación.</small>
      <small>La base anual estimada {s.slip?.combined?'de los trabajos en conjunto ':''}es {pen(s.slip?.annualGrossPEN??result.annualGross)}. Incluye gratificaciones, bonificaciones y extras brutos.
        Tras deducir 7 UIT ({pen((s.slip?.uit??p.uit)*7)}), se aplican tasas por tramo de 8 %, 14 %, 17 %, 20 % y 30 %.
        La quinta anual estimada es {pen(s.slip?.annualTaxPEN??result.annualTax)}. La retención se ajusta en cada periodo.</small>
      {p.pension!=='onp' && <small>El seguro se calcula sobre un máximo de {pen(r.cap[Math.floor(index/3)])} este mes.
        {p.pension==='saldo' && ' La comisión por saldo se cobra del fondo.'}</small>}
      <small>Los pagos brutos puntuales se consideran gravados. Si hay varios en el mismo mes, la quinta adicional se reparte según el monto de cada uno. Otros descuentos se restan cada mes. Si tu sueldo varía, revisa tu boleta y registra el neto real.</small>
      <div className="pay-links">
        <a href="https://personas.sunat.gob.pe/trabajador-dependiente/como-me-deben-hacer-retencion-impuesto" target="_blank" rel="noreferrer">SUNAT</a>
        {s.slip?.combined&&<a href="https://orientacion.sunat.gob.pe/obligaciones-si-cuentas-con-mas-de-un-empleador" target="_blank" rel="noreferrer">Varios empleadores</a>}
        <a href="https://www.sunat.gob.pe/indicestasas/uit.html" target="_blank" rel="noreferrer">UIT</a>
        <a href="https://orientacion.sunat.gob.pe/08-tasa-y-calculo-del-aporte-al-snp-onp" target="_blank" rel="noreferrer">ONP</a>
        <a href="https://www.sbs.gob.pe/app/spp/empleadores/comisiones_spp/paginas/comision_prima.aspx" target="_blank" rel="noreferrer">AFP</a>
        <a href="https://cdn.www.gob.pe/uploads/document/file/3321103/guia_gratificaciones.pdf#page=10" target="_blank" rel="noreferrer">Gratificaciones</a>
      </div>
    </details>
  </aside>
}
