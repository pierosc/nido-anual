import { Download, Landmark, Pencil, CalendarDays, ChevronDown } from 'lucide-react'
import { Amount } from './controls'
import { dateAt, money, num, span, symbol, type Draft } from './model'
import { purchase, type Savings } from './planning'

type Props={plan:Draft,r:Savings,patch:(value:Partial<Draft>)=>void,edit?:()=>void}

function exportLoan(loan:ReturnType<typeof purchase>['loan'],currency:string,start:number){
  const now=new Date()
  const rows=[['Mes','Vencimiento','Capital','Interés','Seguros y cargos','Cuota total','Saldo'],
    ...loan.schedule.map(s=>[s.month,dateAt(start+s.month,now),s.principal.toFixed(2),s.interest.toFixed(2),
      (s.payment-s.interest-s.principal).toFixed(2),s.payment.toFixed(2),s.balance.toFixed(2)])]
  const file=new Blob(['\uFEFF'+rows.map(row=>row.join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'})
  const a=document.createElement('a')
  a.href=URL.createObjectURL(file)
  a.download='nido-credito-'+currency+'.csv'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1200)
}

export function LoanPanel({plan:p,r,patch,edit}:Props){
  const config=p.loan!
  const {loan,price,down,costs,principal,overall}=purchase(p,r.months)
  const cash=(n:number)=>money(n,p.currency)
  const now=new Date()
  const set=(changes:Partial<typeof config>)=>patch({loan:{...config,...changes}})
  const period=r.months===null?null:r.months+loan.months
  return <section className="panel loan-panel" aria-label="Simulación de crédito">
    <div className="heading">
      <h2><span className="tile"><Landmark size={21}/></span>Crédito hipotecario</h2>
      {edit&&<button className="text-button" aria-label="Editar crédito" onClick={edit}><Pencil size={15}/>Editar</button>}
    </div>
    <div className="purchase-values">
      <span>Precio {r.months?'al comprar':'actual'}<b>{cash(price)}</b></span>
      <span>Inicial · {num(p.downPercent)}%<b>{cash(down)}</b></span>
      <span>Préstamo<b>{cash(principal)}</b></span>
    </div>
    <p className="loan-caption">{r.months===null?'Sin fecha de compra. Se usa el precio actual.':r.months?'Compra estimada en '+dateAt(r.months,now).toLowerCase()+'.':'Inicial disponible hoy.'} {costs>0&&<>Gastos de compra adicionales de {cash(costs)} al inicio.</>}</p>
    {principal>0?<>
      {!edit?<div className="credit-inputs">
        <p>Ingresa la TEA de tu banco. Puedes probar con el ejemplo de 8% a 20 años o cambiar ambas cifras.</p>
        <div className="field-grid">
          <div><label htmlFor="tea">Tasa efectiva anual (TEA)</label>
            <Amount label="TEA" id="tea" value={config.tea} limit={100} suffix="%" onValue={tea=>set({tea})}/></div>
          <div><label htmlFor="loan-years">Plazo del crédito</label>
            <Amount label="Años del crédito" id="loan-years" value={config.years} limit={50} minimum={1} integer suffix="años" onValue={years=>set({years})}/></div>
          <div><label htmlFor="insurance">Seguros al mes <span className="optional">(opcional)</span></label>
            <Amount label="Seguros al mes" id="insurance" value={config.insurance} prefix={symbol(p.currency)} onValue={insurance=>set({insurance})}/></div>
          <div><label htmlFor="fees">Otros cargos al mes <span className="optional">(opcional)</span></label>
            <Amount label="Otros cargos al mes" id="fees" value={config.fees} prefix={symbol(p.currency)} onValue={fees=>set({fees})}/></div>
        </div>
      </div>:null}
      <div className="payment-estimate" aria-live="polite">
        <div><span>Cuota mensual estimada</span><strong>{cash(loan.monthly)}</strong></div>
        <p>TEA de {num(config.tea)}% · {loan.months} cuotas<br/>{cash(loan.payment)} de capital e intereses<br/>{cash(config.insurance+config.fees)} de seguros y cargos al mes</p>
      </div>
      <div className="loan-totals">
        <div>Intereses totales<b>{cash(loan.interest)}</b></div>
        <div>Seguros y cargos totales<b>{cash(loan.extras)}</b></div>
        <div>Total pagado por el crédito<b>{cash(loan.total)}</b></div>
        <div>Compra completa con inicial y gastos<b>{cash(overall)} {p.currency}</b></div>
      </div>
      {period!==null&&<div className="last-payment"><CalendarDays size={18}/><span>Última cuota en <b>{dateAt(period,now).toLowerCase()}</b>. En total, {span(period)} desde hoy.</span></div>}
      <details className="schedule">
        <summary>Ver cronograma de pagos <ChevronDown size={17}/></summary>
        {r.months!==null&&<button className="text-button" onClick={()=>exportLoan(loan,p.currency,r.months!)}><Download size={16}/>Descargar cronograma CSV</button>}
        <div className="schedule-scroll" role="region" tabIndex={0} aria-label="Pagos mensuales">
          <table>
            <thead><tr><th>Mes</th><th>Capital</th><th>Interés</th><th>Extras</th><th>Cuota</th><th>Saldo</th></tr></thead>
            <tbody>{loan.schedule.map(s=><tr key={s.month}>
              <td>{s.month}</td><td>{cash(s.principal)}</td><td>{cash(s.interest)}</td>
              <td>{cash(config.insurance+config.fees)}</td><td>{cash(s.payment)}</td><td>{cash(s.balance)}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </details>
      <p className="loan-caption">Estimación con tasa fija, pagos al final de cada mes y seguros y cargos constantes. Las cuotas pueden variar por redondeo. Confirma la TCEA y el cronograma con tu banco.</p>
    </>:<p className="plan-note">La inicial cubre el precio completo. No necesitas financiar un saldo.</p>}
  </section>
}
