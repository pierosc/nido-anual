import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { ClerkFailed, ClerkLoaded, ClerkLoading, ClerkProvider, SignInButton, SignOutButton, UserButton, useSession } from '@clerk/react'
import { esMX } from '@clerk/localizations/es-MX'
import { CircleAlert, CloudCheck, CloudOff, LoaderCircle, LogIn, UserRound } from 'lucide-react'
import type { Book } from './useBook'
import { useTheme } from './Theme'
import { calendarIdentity, type CalendarIdentity, type CalendarUser } from './calendar/identity'
import type { CalendarRequest } from './calendar/session'
import type { Saved } from './model'
import { Dialog } from './controls'
import { NetworkProvider } from './Network'
import { photoSync, type PhotoKey } from './wishes/sync'
import '../app/account.css'

export type AccountData = {
  book: Book
  plans: Saved[]
}

type Account = {
  signedIn: boolean
  userId: string | null
  calendarIdentity?: CalendarIdentity
  calendarRequest?: CalendarRequest
  ready: boolean
  data: AccountData | null
  loadPhoto: (key: string, signal: AbortSignal) => Promise<string>
  save: (data: AccountData) => void
}
type SyncStatus = 'saved' | 'saving' | 'error' | 'conflict'
type SyncActions = { status: SyncStatus, retry: () => void, reload: () => void }
type Child = { children: ReactNode }
type Session = { user: CalendarUser & { id: string }, getToken: () => Promise<string | null> }

const guest: Account = {
  signedIn: false, userId: null, ready: true, data: null, save: () => {},
  loadPhoto: async () => { throw new Error('Inicia sesión para cargar tus fotos.') },
}
const AccountContext = createContext<Account>(guest)
const SyncContext = createContext<SyncActions | null>(null)
const key = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY?.trim()
const api = import.meta.env.VITE_API_URL?.trim().replace(/\/+$/, '')
const base = new URL('./', document.baseURI).href

export function useAccount(): Account {
  return useContext(AccountContext)
}

function Loading({ children }: Child) {
  return <main className="account-loading" role="status">
    <LoaderCircle size={22} className="spin"/>{children}
  </main>
}

const darkAppearance={variables:{
  colorBackground:'#192333',colorForeground:'#f0f4fc',colorNeutral:'#ffffff',
  colorMuted:'#223147',colorMutedForeground:'#b1c1d8',colorBorder:'#3e5069',
  colorInput:'#111c2c',colorInputForeground:'#f0f4fc',colorModalBackdrop:'#030912',
  colorPrimary:'#87adff',colorPrimaryForeground:'#0e1f40',colorDanger:'#ff9c9c',
}}

export function Accounts({ children }: Child) {
  const {dark}=useTheme()
  if (!key) return <AccountContext.Provider value={guest}>{children}</AccountContext.Provider>
  return <ClerkProvider appearance={dark?darkAppearance:{}} publishableKey={key} localization={esMX}
    afterSignOutUrl={base} signInFallbackRedirectUrl={base} signUpFallbackRedirectUrl={base}>
    <ClerkLoading><Loading>Comprobando la sesión…</Loading></ClerkLoading>
    <ClerkFailed>
      <main className="account-loading" role="alert">
        No se pudo comprobar la sesión.
        <button className="btn primary" onClick={() => location.reload()}>Reintentar</button>
      </main>
    </ClerkFailed>
    <ClerkLoaded><SessionBoundary>{children}</SessionBoundary></ClerkLoaded>
  </ClerkProvider>
}

function SessionBoundary({ children }: Child) {
  const { isLoaded, session } = useSession()
  const [version, update] = useState(0)
  if (!isLoaded) return <Loading>Comprobando la sesión…</Loading>
  if (!session) return <AccountContext.Provider value={guest}>{children}</AccountContext.Provider>
  // Un cambio de cuenta desmonta los formularios y la cola de escrituras anterior.
  return <SignedAccount key={session.id + ':' + session.user.id + ':' + version}
    session={session} reload={() => update(v => v + 1)}>{children}</SignedAccount>
}

const conflict = new Error('Conflicto de versiones')

async function stateRequest(session: Session, lifetime: AbortSignal, body?: string) {
  if (!api) throw new Error('Falta configurar la API.')
  const token = await session.getToken()
  if (!token) throw new Error('Sesión caducada.')
  lifetime.throwIfAborted()
  const uploading = body?.includes('"photo":"data:image/')
  const signal = AbortSignal.any([lifetime, AbortSignal.timeout(uploading ? 90000 : 18000)])
  const response = await fetch(api + (uploading ? '/state?photos=1' : '/state'), {
    method: body ? 'PUT' : 'GET', body, signal,
    cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
    headers: {
      Authorization: 'Bearer ' + token,
      ...(body ? {'Content-Type': 'application/json'} : {}),
    },
  })
  if (response.status === 409) throw conflict
  if (!response.ok) throw new Error('No se pudo sincronizar.')
  const result = await response.json()
  if (!Number.isSafeInteger(result?.revision) || result.revision < 0)
    throw new Error('Revisión inválida.')
  if (!body && result.data !== null && (!result.data?.book?.years || !Array.isArray(result.data?.plans)))
    throw new Error('Presupuesto inválido.')
  return result as { revision: number, data: AccountData | null, photoKeys?: PhotoKey[] }
}

// Cada sesión tiene una sola escritura en vuelo. Mientras esta se resuelve,
// solo hace falta conservar la última instantánea completa del presupuesto.
function createQueue(session: Session, lifetime: AbortSignal, report: (status: SyncStatus) => void) {
  let revision = -1
  let pending: AccountData | null = null
  let running = false
  let blocked = false
  const photos = photoSync()

  async function flush() {
    if (running || blocked || lifetime.aborted || !pending) return
    running = true
    report('saving')
    try {
      while (pending && !lifetime.aborted) {
        // Un lote parcial deja pendiente la instantánea completa o la edición más reciente.
        const batch = photos.batch(pending)
        const result = await stateRequest(session, lifetime, JSON.stringify({revision, data:photos.serialize(batch)}))
        if (lifetime.aborted) return
        if (result.revision <= revision) throw conflict
        revision = result.revision
        photos.confirm(batch.book.wishes?.items,result.photoKeys)
        if (pending === batch) pending = null
      }
      if (!lifetime.aborted) report('saved')
    } catch (reason) {
      if (!lifetime.aborted) {
        blocked = true
        report(reason === conflict ? 'conflict' : 'error')
      }
    } finally {
      running = false
    }
  }

  return {
    async load() {
      const result = await stateRequest(session, lifetime)
      revision = result.revision
      // Migrar las miniaturas antiguas con la misma protección de versiones y reintentos.
      const items = result.data?.book.wishes?.items
      if (Array.isArray(items)) photos.load(items)
      if (Array.isArray(items) && items.some(item=>item?.photo)) {
        pending = result.data
        void flush()
      }
      return result.data
    },
    save(data: AccountData) {
      if (lifetime.aborted || revision < 0) return
      pending = data
      void flush()
    },
    retry() {
      blocked = false
      void flush()
    },
    hasUnsaved() { return pending !== null },
  }
}

function SignedAccount({session, reload, children}: Child & {session: Session, reload: () => void}) {
  const [identity] = useState(session)
  const [loaded, setLoaded] = useState<AccountData | null>()
  const [failed, setFailed] = useState(false)
  const [status, report] = useState<SyncStatus>('saved')
  const queue = useRef<ReturnType<typeof createQueue> | null>(null)
  const save = useCallback((data: AccountData) => queue.current?.save(data), [])
  const [cache] = useState(()=>new Map<string,string>())
  const loadPhoto = useCallback(async (key:string, signal:AbortSignal) => {
    if (!api || !/^[a-f0-9-]{36}$/.test(key)) throw new Error('Foto desconocida.')
    const cached = cache.get(key)
    if (cached) return cached
    const token = await identity.getToken()
    if (!token) throw new Error('Vuelve a iniciar sesión.')
    const response = await fetch(api + '/photos/' + key, {
      headers:{Authorization:'Bearer '+token},
      cache:'no-store', credentials:'omit', redirect:'error', referrerPolicy:'no-referrer',
      signal:AbortSignal.any([signal,AbortSignal.timeout(20000)]),
    })
    if (!response.ok) throw new Error('No se pudo cargar la foto.')
    const blob = await response.blob()
    if (!['image/webp','image/jpeg','image/png'].includes(blob.type) || !blob.size || blob.size>140*1024)
      throw new Error('Foto inválida.')
    const image = await new Promise<string>((resolve,reject)=>{
      const reader = new FileReader()
      reader.onload = ()=>resolve(String(reader.result))
      reader.onerror = ()=>reject(reader.error)
      reader.readAsDataURL(blob)
    })
    signal.throwIfAborted()
    if (cache.size>=100) cache.delete(cache.keys().next().value!)
    cache.set(key,image)
    return image
  }, [identity,cache])
  const network = useCallback(async (path:string, body?:object, signal?:AbortSignal) => {
    if (!api) throw new Error('Falta configurar la API.')
    const token = await identity.getToken()
    if (!token) throw new Error('Vuelve a iniciar sesión.')
    const timeout = AbortSignal.timeout(18000)
    const response = await fetch(api + path, {
      method: !body ? 'GET' : path === '/username' ? 'PUT' : 'POST',
      headers: {Authorization: 'Bearer ' + token, ...(body ? {'Content-Type':'application/json'} : {}),
        ...(path.startsWith('/calendar/') ? {'X-Requested-With':'XMLHttpRequest'} : {})},
      cache:'no-store', credentials:'omit', redirect:'error', referrerPolicy:'no-referrer',
      body:body && JSON.stringify(body), signal:signal ? AbortSignal.any([signal,timeout]) : timeout,
    })
    const result = await response.json()
    if (!response.ok) throw Object.assign(new Error(result.error || 'No se pudo completar la solicitud.'),{status:response.status})
    return result
  }, [identity])
  useEffect(() => {
    const lifetime = new AbortController()
    const current = createQueue(identity, lifetime.signal, report)
    queue.current = current
    current.load().then(
      data => { if (!lifetime.signal.aborted) setLoaded(data) },
      () => { if (!lifetime.signal.aborted) setFailed(true) },
    )
    function warn(event: BeforeUnloadEvent) {
      if (!current.hasUnsaved()) return
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => {
      queue.current = null
      lifetime.abort()
      window.removeEventListener('beforeunload', warn)
    }
  }, [identity])

  if (failed) return <main className="account-loading" role="alert">
    <CloudOff size={26}/>
    <h2>No se pudo cargar tu presupuesto</h2>
    <p>{api ? 'Revisa tu conexión y vuelve a intentarlo.' : 'La sincronización de cuentas aún no está configurada.'}</p>
    <div className="actions">
      <SignOutButton redirectUrl={base}><button className="btn ghost">Cerrar sesión</button></SignOutButton>
      <button className="btn primary" onClick={reload}>Reintentar</button>
    </div>
  </main>
  if (loaded === undefined) return <Loading>Cargando tu presupuesto…</Loading>
  return <AccountContext.Provider value={{signedIn:true, ready:true, userId:identity.user.id, calendarIdentity:calendarIdentity(session.user),
    calendarRequest:network, data:loaded, save, loadPhoto}}>
    <SyncContext.Provider value={{status,reload,retry:()=>queue.current?.retry()}}>
      <NetworkProvider request={network} synced={status==='saved'}>{children}</NetworkProvider>
    </SyncContext.Provider>
  </AccountContext.Provider>
}

export function AccountMenu() {
  const sync = useContext(SyncContext)
  const [details, show] = useState(false)
  if (!key) return <>
    <button className="account-guest" type="button" onClick={()=>show(true)} aria-label="Modo invitado">
      <UserRound size={18}/><span>Invitado</span>
    </button>
    {details && <Dialog title="Modo invitado" close={()=>show(false)}>
      <p>Las cuentas aún no están configuradas. Tus presupuestos y planes se guardan solo en este navegador y no se sincronizan entre dispositivos.</p>
      <div className="actions"><button className="btn primary" onClick={()=>show(false)}>Entendido</button></div>
    </Dialog>}
  </>
  if (!sync) return <SignInButton mode="modal" withSignUp>
    <button type="button" className="account-login" aria-label="Iniciar sesión">
      <LogIn size={17}/><span>Iniciar sesión</span>
    </button>
  </SignInButton>
  const {status} = sync
  const issue = status === 'conflict' || status === 'error'
  const label = {saved:'Guardado',saving:'Guardando…',error:'Reintentar',conflict:'Revisar cambios'}[status]
  return <div className="account-menu">
    <div role="status" aria-live="polite">
      {issue ? <button type="button" className="account-warning" onClick={()=>show(true)}
          aria-label={status==='conflict'?'Hay cambios en otra sesión':'No se guardaron los cambios. Reintentar'} title={label}>
        <CircleAlert size={17}/><span>{label}</span>
      </button> : <span className="account-state" title={label} aria-label={label}>
        {status==='saving'?<LoaderCircle className="spin" size={16}/>:<CloudCheck size={17}/>}
        <span>{label}</span>
      </span>}
    </div>
    <UserButton/>
    {details && issue && <Dialog title={status==='conflict'?'Hay otra versión de tu presupuesto':'Cambios sin guardar'} close={()=>show(false)}>
      {status==='conflict' ? <>
        <p>Tu presupuesto cambió en otra sesión. Nido detuvo el guardado para evitar sobrescribir esa versión.</p>
        <p>Puedes volver a revisar tus cambios. Si cargas la versión de tu cuenta, se descartarán las ediciones sin guardar de esta pestaña.</p>
        <div className="actions">
          <button className="btn ghost" onClick={()=>show(false)}>Volver</button>
          <button className="btn primary" onClick={sync.reload}>Cargar versión de mi cuenta</button>
        </div>
      </> : <>
        <p>El último cambio no llegó a tu cuenta. No cierres esta pestaña. Revisa tu conexión e intenta guardar otra vez.</p>
        <div className="actions">
          <button className="btn ghost" onClick={()=>show(false)}>Volver</button>
          <button className="btn primary" onClick={()=>{show(false);sync.retry()}}>Reintentar</button>
        </div>
      </>}
    </Dialog>}
  </div>
}
