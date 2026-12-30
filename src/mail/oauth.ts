import type { Provider } from './read'

export const labels={gmail:'Gmail',outlook:'Outlook'}
export const callback=new URL('outlook.html',document.baseURI).href
const ids={
  gmail:import.meta.env.VITE_GMAIL_CLIENT_ID?.trim(),
  outlook:import.meta.env.VITE_OUTLOOK_CLIENT_ID?.trim(),
}
export function validClient(provider:Provider,id:string){
  return provider==='gmail'?/^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/i.test(id):
    /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)
}
export function clientId(provider:Provider){
  return ids[provider]||''
}

export type Grant={token:string,expires:number}
export type MailClient={authorize:(email?:string)=>Promise<Grant>,close:()=>void}

type GoogleResult={access_token?:string,expires_in:number,scope:string,error?:string}
type GoogleAccounts={
  initCodeClient:(options:{
    client_id:string,scope:string,include_granted_scopes:boolean,ux_mode:'popup',login_hint?:string,select_account?:boolean,
    callback:(response:{code?:string,error?:string})=>void,error_callback:()=>void
  })=>{requestCode:()=>void}
  initTokenClient:(options:{
    client_id:string,scope:string,include_granted_scopes:boolean,prompt:string,login_hint?:string,
    callback:(response:GoogleResult)=>void,error_callback:()=>void
  })=>{requestAccessToken:()=>void}
}
function googleAccounts(){
  return (window as Window&{google?:{accounts?:{oauth2?:GoogleAccounts}}}).google?.accounts?.oauth2
}

export type GoogleClient=MailClient & {requestCode:(email?:string)=>Promise<string>}
export async function googleClient(id:string,service:'gmail'|'calendar',accountEmail?:string):Promise<GoogleClient>{
  if(!validClient('gmail',id))throw Error('Identificador de aplicación no válido.')
  const scope='https://www.googleapis.com/auth/'+(service==='calendar'?'calendar.events.owned':'gmail.readonly')
  if(!googleAccounts())await new Promise<void>((ok,fail)=>{
    const script=document.createElement('script')
    const timer=window.setTimeout(()=>{script.remove();fail()},15000)
    script.src='https://accounts.google.com/gsi/client'
    script.async=true
    script.onload=()=>{clearTimeout(timer);ok()}
    script.onerror=()=>{clearTimeout(timer);script.remove();fail()}
    document.head.appendChild(script)
  })
  const google=googleAccounts()
  if(!google)throw Error('No se cargó el acceso a Google.')
  const permissions=service==='calendar'?scope+' openid email':scope
  return {
    requestCode:email=>new Promise<string>((resolve,reject)=>{
      if(service!=='calendar')throw Error('Este permiso solo se usa para el calendario.')
      const failed=()=>reject(new Error('No se completó la autorización de Google.'))
      google.initCodeClient({
        client_id:id,scope:permissions,include_granted_scopes:false,ux_mode:'popup',
        ...(email?{login_hint:email}:{select_account:true}),
        callback:result=>!result.error&&result.code?resolve(result.code):failed(),
        error_callback:failed,
      }).requestCode()
    }),
    authorize:(email=accountEmail)=>new Promise<Grant>((resolve,reject)=>{
      const hint=service==='calendar'?email:undefined
      const client=google.initTokenClient({
        client_id:id,scope:permissions,include_granted_scopes:false,
        ...(hint?{login_hint:hint,prompt:''}:{prompt:'select_account'}),
        callback:result=>{
          if(result.error||!result.access_token||!result.scope?.split(' ').includes(scope)||!(result.expires_in>0)){
            reject(new Error('Google no concedió el permiso solicitado.'))
            return
          }
          resolve({token:result.access_token,expires:Date.now()+result.expires_in*1000})
        },
        error_callback:()=>reject(new Error('No se completó la conexión.'))
      })
      client.requestAccessToken()
    }),
    close:()=>{}
  }
}

export async function prepare(provider:Provider,id:string):Promise<MailClient>{
  if(!validClient(provider,id))throw Error('Identificador de aplicación no válido.')
  if(provider==='gmail')return googleClient(id,'gmail')
  const {PublicClientApplication}=await import('@azure/msal-browser')
  const app=new PublicClientApplication({
    auth:{clientId:id,authority:'https://login.microsoftonline.com/common',redirectUri:callback},
    cache:{cacheLocation:'memoryStorage'}
  })
  await app.initialize()
  return {
    authorize:async()=>{
      const res=await app.acquireTokenPopup({scopes:['https://graph.microsoft.com/Mail.Read'],prompt:'select_account'})
      if(!res.accessToken||!res.expiresOn)throw Error('No se concedió lectura de Outlook.')
      return {token:res.accessToken,expires:res.expiresOn.getTime()}
    },
    close:()=>{void app.clearCache().catch(()=>{})}
  }
}
