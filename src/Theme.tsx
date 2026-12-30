import { createContext, useContext, useEffect, useLayoutEffect, useState, type ReactNode } from 'react'
import { Monitor, Moon, Sun } from 'lucide-react'
import { Choice } from './controls'

const key='nido.theme'
const system=matchMedia('(prefers-color-scheme: dark)')
type Mode='light'|'dark'|'system'
const options:[Mode,string][]=[['system','Sistema'],['light','Claro'],['dark','Oscuro']]
function mode(value:string|null):Mode{
  return value==='light'||value==='dark'?value:'system'
}
function preference(){
  try{return mode(localStorage.getItem(key))}catch{return 'system'}
}
const Theme=createContext<{choice:Mode,dark:boolean,save:(next:string)=>void}>({
  choice:'system',dark:false,save:()=>{},
})
export function useTheme(){return useContext(Theme)}

export function ThemeProvider({children}:{children:ReactNode}){
  const [choice,set]=useState<Mode>(preference)
  const [automatic,update]=useState(system.matches)
  const dark=choice==='dark'||(choice==='system'&&automatic)
  useLayoutEffect(()=>{
    document.documentElement.dataset.theme=dark?'dark':'light'
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content',dark?'#101722':'#f5f7fb')
  },[dark])
  useEffect(()=>{
    const sync=(event:StorageEvent)=>{if(event.key===key||event.key===null)set(mode(event.newValue))}
    const scheme=()=>update(system.matches)
    system.addEventListener('change',scheme)
    window.addEventListener('storage',sync)
    return ()=>{
      system.removeEventListener('change',scheme)
      window.removeEventListener('storage',sync)
    }
  },[])
  function save(value:string){
    const next=mode(value)
    set(next)
    try{localStorage.setItem(key,next)}catch{ /* La elección sigue activa en esta pestaña. */ }
  }
  return <Theme.Provider value={{choice,dark,save}}>{children}</Theme.Provider>
}

export function ThemeChoice(){
  const {choice,save}=useTheme()
  const Icon=choice==='system'?Monitor:choice==='dark'?Moon:Sun
  return <Choice label="Apariencia" className="theme-choice" options={options} value={choice} onSelect={save}>
    <Icon size={19} aria-hidden="true"/><span>{choice==='system'?'Apariencia':choice==='dark'?'Modo oscuro':'Modo claro'}</span>
  </Choice>
}
