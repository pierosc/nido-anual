// Solo se usan los datos verificados de la sesión actual para identificar el
// calendario principal. El libro de Nido no contiene esta identidad ni el token.
export type CalendarIdentity={email:string,subject?:string}
type Email={emailAddress:string,verification:{status:string|null}|null}
export type CalendarUser={
  primaryEmailAddress?:Email|null
  externalAccounts?:readonly (Email&{provider:string,providerUserId?:string})[]
}

export const validCalendarEmail=(email:string)=>email.length<=254&&/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)
const normalize=(email:string)=>email.trim().toLowerCase()

export function calendarIdentity(user:CalendarUser):CalendarIdentity|undefined{
  const primary=user.primaryEmailAddress
  const google=user.externalAccounts?.filter(a=>
    a.provider==='google'&&a.verification?.status==='verified'&&a.emailAddress.trim()
  )??[]
  const email=primary?.verification?.status==='verified'?normalize(primary.emailAddress):
    !primary&&google.length===1?normalize(google[0].emailAddress):''
  if(!email)return
  const subject=google.find(a=>normalize(a.emailAddress)===email)?.providerUserId
  return subject?{email,subject}:{email}
}

export class DifferentCalendarAccount extends Error {}

// login_hint agiliza la selección, pero no garantiza qué cuenta autorizó el token.
// Comprobamos la identidad antes de permitir la primera lectura o escritura.
export async function verifyCalendarIdentity(token:string,expected:CalendarIdentity|undefined,signal:AbortSignal){
  const response=await fetch('https://openidconnect.googleapis.com/v1/userinfo',{
    headers:{Authorization:'Bearer '+token,Accept:'application/json'},
    cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
    signal:AbortSignal.any([signal,AbortSignal.timeout(15000)]),
  })
  if(!response.ok)throw new Error('No se pudo verificar la cuenta de Google.')
  const profile=await response.json()
  signal.throwIfAborted()
  if(typeof profile?.sub!=='string'||!profile.sub||profile.email_verified!==true||
    typeof profile.email!=='string'||!validCalendarEmail(profile.email))throw new DifferentCalendarAccount()
  const email=normalize(profile.email)
  if(expected&&(email!==normalize(expected.email)||(expected.subject&&expected.subject!==profile.sub)))
    throw new DifferentCalendarAccount()
  return {email,subject:profile.sub as string}
}
