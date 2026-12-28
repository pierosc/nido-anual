import {calculate} from './finance'
import {ceilCent, type Draft, type Goal} from './model'
import {mortgage, type Loan} from './mortgage'

export const housing=(kind:Goal)=>['Casa','Departamento','Terreno'].includes(kind)
export const loanExample:Loan={tea:8,years:20,fees:0,insurance:0}
export const withLoan=(p:Draft)=>housing(p.kind)&&p.mode==='down'&&!!p.loan
export const ready=(p:Draft)=>withLoan(p)&&!!p.initialReady

function projectedGoal(result:ReturnType<typeof calculate>) {
  const target=result.projectedTarget
  if(!target)return result
  const remaining=Math.max(0,target-result.saved)
  return {...result,target,remaining,progress:remaining?100*result.saved/target:100}
}

/** Conservar los aportes manuales al probar un plazo distinto. */
export function savings(p:Draft) {
  const raw=calculate(p)
  if(ready(p)){
    const result=calculate({...p,people:[{name:'Inicial',saved:raw.target,monthly:0}]})
    return {...result,amounts:[]}
  }
  if(p.strategy==='deadline'){
    const count=p.people.length
    const cents=Math.round(ceilCent(raw.neededMonthly)*100)
    const amounts=p.people.map((_,i)=>(Math.floor(cents/count)+(i<cents%count?1:0))/100)
    const result=calculate({...p,people:p.people.map((m,i)=>({...m,monthly:amounts[i]}))})
    // Con una fecha explícita se compra ese mes aunque se pudiera alcanzar el precio antes.
    return {...projectedGoal(result),months:Math.round(p.years*12),amounts}
  }
  // El gráfico del plan por aporte abarca el tiempo calculado, incluso si no son años enteros.
  const result=raw.months && raw.months!==Math.round(p.years*12)?calculate({...p,years:raw.months/12}):raw
  return {...(raw.months?projectedGoal(result):result),amounts:p.people.map(m=>m.monthly)}
}
export type Savings=ReturnType<typeof savings>

const cents=(n:number)=>Math.round(n*100)/100
export function purchase(p:Draft,months:number|null) {
  // Se usa el precio estimado en el mes de compra. Los gastos se pagan por separado.
  const price=cents(p.price*Math.pow(1+p.annualGrowth/100,(months??0)/12))
  const down=cents(price*p.downPercent/100)
  const costs=cents(price*p.costsPercent/100)
  const principal=cents(price-down)
  const loan=mortgage(principal,p.loan??loanExample)
  return {price,down,costs,principal,loan,overall:cents(down+costs+loan.total)}
}
