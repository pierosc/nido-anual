import { useState } from 'react'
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
const round = (value:number) => Math.round(value * 100 + 1e-7) / 100

export function useSalary(budget: Budget, entry?: Entry) {
  const [grossMode, setMode] = useState(entry ? !!entry.payroll : budget.currency === 'PEN')
  const [form, setForm] = useState(() => {
    const { foreignGross, ...saved } = entry?.payroll ?? defaultPayroll(budget.year)
    return {...saved, gross:foreignGross ?? saved.gross}
  })
  const [local, setLocal] = useState(false)
  const [foreign, setForeign] = useState(!!entry?.payroll?.foreignGross)
  const [fx, setFx] = useState(entry?.payroll ? String(entry.payroll.exchange) : '')
  const currency = local ? 'PEN' : budget.currency
  const exchange = currency === 'PEN' ? 1 : /^\d*([.,]\d+)?$/.test(fx.trim()) ? Number(fx.trim().replace(',','.')) : 0
  const validRate = Number.isFinite(exchange) && exchange > 0 && exchange <= 1000000
  const needRate = foreign && !validRate
  const config = { ...form, exchange, ...(foreign ? {foreignGross:form.gross, gross:needRate ? 0 : round(form.gross * exchange)} : {}) }
  const update = (part: Partial<Payroll>) => setForm(prev => ({...prev, ...part}))
  const result = payroll(config)
  const payments = validRate ? netPayments(config) : []
  const error = !form.gross ? 'gross' : !validRate ? 'fx' : !config.uit ? 'uit' :
    result.months.some(m => m.net <= 0) || payments.some(n => n <= 0 || !Number.isSafeInteger(Math.round(n * 100))) ? 'net' : ''
  function activate(amount: number) {
    if (!form.gross && amount) {
      setForeign(currency !== 'PEN')
      update({ gross:amount })
    }
    setMode(true)
  }
  function setCurrency(useLocal: boolean) {
    setLocal(useLocal)
    if (useLocal) setForeign(false)
  }
  return {grossMode, setMode, activate, form, config, update, payments, result, error, currency, foreign,
    setForeign, local, setCurrency, fx, setFx, needRate, validRate, budget}
}

type State = ReturnType<typeof useSalary>
export function SalaryMode({s, amount}:{s:State, amount:number}) {
  return <div className="salary-mode">
    <div role="group" aria-label="Importe del sueldo">
      <button type="button" aria-pressed={s.grossMode} onClick={() => s.activate(amount)}>
        <Calculator size={16}/>Sueldo bruto
      </button>
      <button type="button" aria-pressed={!s.grossMode} onClick={() => s.setMode(false)}>Ya es neto</button>
    </div>
    {!s.grossMode && <small>¿Quieres calcular los descuentos de quinta categoría y pensión en Perú? Elige «Sueldo bruto».</small>}
  </div>
}

export function SalaryInputs({s, attempted, allowCurrencySwitch=true}:{s:State, attempted:boolean, allowCurrencySwitch?:boolean}) {
  const {form, config, update, budget, currency} = s
  const canSwitch = allowCurrencySwitch && budget.currency !== 'PEN' && budget.people.every(p => !p.saved && !p.entries.length)
  const r = rates(config)
  return <>
    <div className="pay-gross">
      <label htmlFor="pay-gross">Sueldo bruto mensual</label>
      <div className="pay-amount">
        <Amount id="pay-gross" label="Sueldo bruto mensual" required value={form.gross} limit={999999999}
          onValue={gross=>update({gross})} prefix={symbol(s.foreign ? currency : 'PEN')}
          error={attempted && !form.gross ? 'Indica tu sueldo antes de descuentos.' : undefined}/>
        {currency !== 'PEN' && <Choice label="Moneda del sueldo" className="control"
          options={[['PEN','PEN'],[currency,currency]]} value={s.foreign ? currency : 'PEN'}
          onSelect={value=>s.setForeign(value !== 'PEN')}/>}
      </div>
    </div>
    {budget.currency !== 'PEN' && <div className="pay-fx">
      {currency !== 'PEN' && <>
        <label htmlFor="pay-fx">Tipo de cambio para tu presupuesto</label>
        <div className="control">
          <span>1 {currency} = S/</span>
          <input id="pay-fx" aria-label="Tipo de cambio" inputMode="decimal" autoComplete="off"
            aria-invalid={attempted && !s.validRate} placeholder="Soles por unidad"
            value={s.fx} onChange={e=>s.setFx(e.target.value)}/>
        </div>
        {attempted && !s.validRate && <small className="error" role="alert">Indica el cambio de 1 {currency} en soles.</small>}
      </>}
      {canSwitch && <label className="pay-check"><input type="checkbox" checked={s.local}
        onChange={e=>s.setCurrency(e.target.checked)}/>Usar soles en este presupuesto vacío</label>}
    </div>}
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

export function SalarySlip({s, month}:{s:State, month:number}) {
  const [selected, select] = useState(1)
  const index = (month || selected) - 1
  const {config:p, result, currency} = s
  const r = rates(p)
  const m = result.months[index]
  const pension = p.pension==='onp' ? 'ONP' : 'Fondo AFP'
  const annual = s.payments.reduce((sum, value)=>sum+Math.round(value*100),0) / 100
  const ready = !s.needRate && p.gross > 0 && p.uit > 0
  return <aside className="salary-slip" aria-label="Desglose del sueldo">
    <div className="pay-head"><span><Wallet size={17}/>Perú · {p.year}</span>
      {month ? monthNames[index] : <Choice label="Mes de la boleta" value={String(selected)}
        options={monthNames.map((name,i)=>[String(i+1),name])} onSelect={v=>select(+v)}/>}
    </div>
    <div className="pay-net" aria-live="polite">
      <span>Neto estimado de {monthNames[index].toLowerCase()}</span>
      <strong>{ready ? pen(m.net) : 'S/ —'}</strong>
      {currency !== 'PEN' && ready && s.validRate && <b>{money(s.payments[index], currency)} {currency} en tu presupuesto</b>}
      {!ready && <small>{s.needRate ? 'Ingresa el tipo de cambio.' : 'Completa los datos para ver tu pago.'}</small>}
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
      {!month && <div className="pay-year"><dt>Neto anual</dt>
        <dd>{ready && s.validRate ? (currency === 'PEN' ? pen(annual) : money(annual,currency) + ' ' + currency) : '—'}</dd></div>}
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
