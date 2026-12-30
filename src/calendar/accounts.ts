import type { Grant } from '../mail/oauth'
import { validCalendarEmail, type CalendarIdentity } from './identity'

export type CalendarConnection=CalendarIdentity & {
  key:string
  provider:'google'
  primary:boolean
  visible:boolean
  color:number
  grant?:Grant
  expired?:boolean
  remember?:boolean
}

export const calendarKey=(email:string)=>'google:'+email.trim().toLowerCase()
export const paletteSize=6

export function initialCalendars(primary?:CalendarIdentity,saved?:string|null):CalendarConnection[]{
  const accounts:CalendarConnection[]=primary?[{...primary,key:calendarKey(primary.email),provider:'google',primary:true,visible:true,color:0}]:[]
  if(!saved)return accounts
  try{
    const list:unknown=JSON.parse(saved)
    if(Array.isArray(list))for(const item of list){
      if(typeof item?.email!=='string'||!validCalendarEmail(item.email))continue
      const email=item.email.toLowerCase()
      const key=calendarKey(email)
      if(accounts.some(a=>a.key===key))continue
      accounts.push({key,email,provider:'google',primary:false,remember:true,visible:true,color:availableColor(accounts)})
    }
  }catch{ /* Una preferencia local dañada nunca debe impedir abrir el calendario. */ }
  return accounts
}

function availableColor(accounts:CalendarConnection[]){
  for(let color=0;color<paletteSize;color++)if(!accounts.some(a=>a.color===color))return color
  return accounts.length%paletteSize
}

// Las direcciones se pueden recordar en el navegador. Los datos de autorización
// y los eventos de Google siempre permanecen fuera del almacenamiento de Nido.
export function rememberedCalendars(accounts:CalendarConnection[]){
  return accounts.filter(a=>a.remember&&!a.primary).map(({email})=>({email}))
}

export function attachCalendar(accounts:CalendarConnection[],profile:CalendarIdentity,grant:Grant,remember:boolean){
  const key=calendarKey(profile.email)
  const match=accounts.find(a=>a.key===key)
  if(accounts.some(a=>a.key!==key&&!!a.subject&&a.subject===profile.subject)||
    (match?.subject&&match.subject!==profile.subject))throw new Error('La cuenta no coincide con el calendario.')
  const entry:CalendarConnection={
    key,provider:'google',...profile,primary:!!match?.primary,visible:true,grant,
    color:match?.color??availableColor(accounts),remember:remember&&!match?.primary,
  }
  return match?accounts.map(a=>a.key===key?entry:a):[...accounts,entry]
}

export function expireCalendar(accounts:CalendarConnection[],key:string,grant:Grant){
  if(!accounts.some(a=>a.key===key&&a.grant===grant))return accounts
  return accounts.map(a=>a.key===key?{...a,grant:undefined,expired:true}:a)
}

export function disconnectCalendar(accounts:CalendarConnection[],key:string){
  return accounts.filter(a=>a.primary||a.key!==key).map(a=>
    a.key===key?{...a,grant:undefined,expired:false,visible:true}:a)
}
