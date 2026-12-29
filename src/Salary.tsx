import { useEffect, useState } from 'react'
import { loadRates, type FxRates } from './exchange'
import { originalSalary, salaryCurrencies, salaryMoney } from './salaryMoney'
import { Calculator, ChevronDown, Wallet } from 'lucide-react'
import { Amount, Choice } from './controls'
import { type Budget, type Entry, monthNames } from './budget'
import { defaultPayroll, netPayments, payroll, rates, type Payroll, type Pension } from './payroll'
import { money, num, symbol } from './model'
import '../app/salary.css'

const options: [string,string][] = [
  ['saldo','AFP · Saldo'], ['onp','ONP · 13 %'], ['habitat','Habitat · Flujo'], ['integra','Integra · Flujo'],
  ['prima','Prima · Flujo'], ['profuturo','Profuturo · Flujo'],
]
const pen = (value:number) => 'S/ ' + value.toLocaleString('en-US', {minimumFractionDigits:2, maximumFractionDigits:2})
export function useSalary(budget: Budget, entry?: Entry) {
  const [original] = useState(()=>originalSalary(budget.currency,entry))
  const [grossMode, setMode] = useState(entry ? !!entry.payroll : budget.currency === 'PEN')
  const [form, setForm] = useState<Payroll>(()=>({
    ...(entry?.payroll??defaultPayroll(budget.year)),gross:original.gross
  }))
  const [net,setNet]=useState(original.net)
  const [unit,setUnit]=useState(original.unit)
  const [quotes,setQuotes]=useState<FxRates>()
  const [failed,setFailed]=useState(false)
  const [attempt,retry]=useState(0)
  const {currency}=budget
  const {config,converted,netSalary,missing,amount}=salaryMoney({original,unit,budget:currency,grossMode,form,net},quotes)
  useEffect(()=>{
    if(!missing)return
    let current=true
    setFailed(false)
    loadRates(unit,currency).then(table=>{if(current)setQuotes(table)})
      .catch(()=>{if(current)setFailed(true)})
    return ()=>{current=false}
  },[missing,unit,currency,attempt])
  const update = (part: Partial<Payroll>) => setForm(prev => ({...prev, ...part}))
  const result = payroll(config)
  const payments = missing ? [] : netPayments(config)
  const error = missing ? 'fx' : !grossMode ? net>0&&converted<=0?'small':'' :
    !form.gross ? 'gross' : !config.uit ? 'uit' :
    result.months.some(m => m.net <= 0) || payments.some(n => n <= 0 || !Number.isSafeInteger(Math.round(n * 100))) ? 'net' : ''
  function mode(gross:boolean) {
    if(gross&&!form.gross)update({gross:net})
    if(!gross&&!net&&form.gross)setNet(form.gross)
    setMode(gross)
  }
  return {grossMode, mode, form, config, update, payments, result, error, currency, unit, setUnit,
    net, setNet, amount, converted, netSalary, missing, failed, setQuotes, retry:()=>retry(n=>n+1)}
}

type State = ReturnType<typeof useSalary>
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
  const annual = s.payments.reduce((sum, value)=>sum+Math.round(value*100),0) / 100
  const ready = !s.missing && p.gross > 0 && p.uit > 0
  return <aside className="salary-slip" aria-label="Desglose del sueldo">
    <div className="pay-head"><span><Wallet size={17}/>Perú · {p.year}</span>
      {month ? monthNames[index] : <Choice label="Mes de la boleta" value={String(selected)}
        options={monthNames.map((name,i)=>[String(i+1),name])} onSelect={v=>(onPreview??select)(+v)}/>}
    </div>
    <div className="pay-net" aria-live="polite">
      <span>Neto estimado de {monthNames[index].toLowerCase()}</span>
      <strong>{ready ? pen(m.net) : 'S/ —'}</strong>
      {currency !== 'PEN' && ready && <b>{money(s.payments[index], currency)} {currency} en tu presupuesto</b>}
      {!ready && <small>{s.missing ? 'Pendiente de conversión.' : 'Completa los datos para ver tu pago.'}</small>}
    </div>
    <dl>
      <div><dt>Sueldo bruto</dt><dd>{pen(m.gross)}</dd></div>
      {m.extra > 0 && <div><dt>Gratificación</dt><dd>+ {pen(m.extra)}</dd></div>}
      {m.bonus > 0 && <div><dt>Bonificación</dt><dd>+ {pen(m.bonus)}</dd></div>}
      <div><dt>{pension} · {r.contribution} %</dt><dd>− {pen(m.pension)}</dd></div>
      {r.insurance > 0 && <div><dt>Seguro AFP · {num(r.insurance)} %</dt><dd>− {pen(m.insurance)}</dd></div>}
      {r.commission > 0 && <div><dt>Comisión · {num(r.commission)} %</dt><dd>− {pen(m.commission)}</dd></div>}
      <div><dt>Renta de 5.ª categoría</dt><dd>{m.tax > 0 ? '− ' : ''}{pen(m.tax)}</dd></div>
      {m.other > 0 && <div><dt>Otros descuentos</dt><dd>− {pen(m.other)}</dd></div>}
      {!month && <div className="pay-year"><dt>Neto anual de planilla</dt>
        <dd>{ready ? (currency === 'PEN' ? pen(annual) : money(annual,currency) + ' ' + currency) : '—'}</dd></div>}
    </dl>
      <small>{month ? 'Solo se registrará el neto de este mes.' :
      p.benefit==='none' ? 'Se guardarán los 12 pagos netos.' : 'Los pagos de julio y diciembre ya incluyen las gratificaciones.'}
      {' '}Se estima un sueldo fijo todo el año con un solo empleador.</small>
    <details>
      <summary>Cómo se calcula<ChevronDown size={15}/></summary>
      <small>Se asume que resides en Perú y que el bruto ingresado es tu remuneración asegurable. La empresa aporta a EsSalud. El porcentaje de bonificación se suma a la gratificación.</small>
      <small>La proyección anual de {pen(result.annualGross)} incluye las gratificaciones y los bonos elegidos.
        Tras deducir 7 UIT ({pen(p.uit*7)}), se aplican tasas por tramo de 8 %, 14 %, 17 %, 20 % y 30 %.
        La quinta anual estimada es {pen(result.annualTax)}. La retención se ajusta en cada periodo.</small>
      {p.pension!=='onp' && <small>El seguro se calcula sobre un máximo de {pen(r.cap[Math.floor(index/3)])} este mes.
        {p.pension==='saldo' && ' La comisión por saldo se cobra del fondo.'}</small>}
      <small>Otros descuentos se restan cada mes después de impuestos. Si cambiaste de empleo o recibes pagos variables, revisa tu boleta y registra el neto real.</small>
      <div className="pay-links">
        <a href="https://personas.sunat.gob.pe/trabajador-dependiente/como-me-deben-hacer-retencion-impuesto" target="_blank" rel="noreferrer">SUNAT</a>
        <a href="https://www.sunat.gob.pe/indicestasas/uit.html" target="_blank" rel="noreferrer">UIT</a>
        <a href="https://orientacion.sunat.gob.pe/08-tasa-y-calculo-del-aporte-al-snp-onp" target="_blank" rel="noreferrer">ONP</a>
        <a href="https://www.sbs.gob.pe/app/spp/empleadores/comisiones_spp/paginas/comision_prima.aspx" target="_blank" rel="noreferrer">AFP</a>
        <a href="https://cdn.www.gob.pe/uploads/document/file/3321103/guia_gratificaciones.pdf#page=10" target="_blank" rel="noreferrer">Gratificaciones</a>
      </div>
    </details>
  </aside>
}
