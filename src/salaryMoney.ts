import type { Entry } from './budget'
import { fxFactor, type FxRates } from './exchange.ts'
import type { Payroll } from './payroll'

export const salaryCurrencies=['PEN','USD','EUR','MXN','COP']
const round=(value:number)=>Math.round(value*100+1e-7)/100

export function originalSalary(budget:string,entry?:Entry){
  const pay=entry?.payroll
  const unit=pay?.foreignGross?pay.grossCurrency??budget:pay?'PEN':
    entry?.netSalary?.currency??(entry?.amount?budget:'PEN')
  const gross=pay?.foreignGross??pay?.gross??0
  const net=entry?.netSalary?.amount??(pay?0:entry?.amount??0)
  return {unit,gross,net,budget,entry}
}

type SalaryInput={
  original:ReturnType<typeof originalSalary>
  unit:string, budget:string, grossMode:boolean, form:Payroll, net:number
}

/** Mantener el depósito histórico si el importe y las dos monedas siguen iguales.
 * La planilla peruana siempre recibe soles, el presupuesto recibe su propia moneda. */
export function salaryMoney(input:SalaryInput,quotes?:FxRates){
  const {original,unit,budget,grossMode,form,net}=input
  const pay=original.entry?.payroll
  const amount=grossMode?form.gross:net
  const sameUnit=original.unit===unit
  const sameGross=pay&&sameUnit&&original.gross===amount
  const sameNet=!pay&&sameUnit&&original.net===amount&&original.budget===budget
  const samePay=sameGross&&original.budget===budget
  const required=grossMode?[sameGross?'PEN':unit,samePay?'PEN':budget]:sameNet||unit===budget?[]:[unit,budget]
  const missing=amount>0&&required.some(code=>code!=='PEN'&&!quotes?.[code])
  const factor=(from:string,to:string)=>fxFactor(quotes??{},from,to)
  const config:Payroll={...form,gross:0,exchange:1}
  delete config.foreignGross
  delete config.grossCurrency
  let converted=0
  let netSalary:Entry['netSalary']
  if(grossMode&&amount&&!missing){
    config.gross=sameGross?pay.gross:round(amount*factor(unit,'PEN'))
    config.exchange=samePay?pay.exchange:factor(budget,'PEN')
    if(unit!=='PEN'&&amount){
      config.foreignGross=amount
      config.grossCurrency=unit
    }
  }else if(!grossMode&&amount&&!missing){
    converted=sameNet?original.entry?.amount??0:round(net*factor(unit,budget))
    if(net&&unit!==budget)netSalary={currency:unit,amount:net}
  }
  return {config,converted,netSalary,missing,amount}
}
