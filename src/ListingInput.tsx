import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { CheckCircle2, ClipboardPaste, ExternalLink, Link2, LoaderCircle, Sparkles, X } from 'lucide-react'
import { Dialog } from './controls'
import { money, type Listing } from './model'

function normalize(text:string) {
  return text.trim().replace(/^(www\.)/i,'https://$1')
}
export function ListingInput({listing, onResult, detach, other}:{
  listing?:Listing, onResult:(info:Listing)=>void, detach:()=>void, other:boolean
}){
  const [url,setUrl]=useState(listing?.url || '')
  const [busy,setBusy]=useState(false)
  const [problem,setProblem]=useState('')
  const [textMode,setTextMode]=useState(false)
  const [description,setDescription]=useState('')
  const current=useRef<AbortController|null>(null)
  const input=useRef<HTMLInputElement>(null)
  const linkId=useId()
  useEffect(()=>()=>current.current?.abort(),[])
  useEffect(()=>setUrl(listing?.url || ''),[listing])
  function edit(s:string){
    current.current?.abort()
    setBusy(false)
    setUrl(s)
    setProblem('')
  }
  async function read(s:string,text?:string) {
    const address=normalize(s)
    setProblem('')
    if(!text && !address){
      input.current?.focus()
      setProblem('Pega el enlace completo del anuncio.')
      return
    }
    current.current?.abort()
    const request = new AbortController()
    current.current=request
    const timeout = window.setTimeout(()=>request.abort('timeout'),18000)
    setBusy(true)
    try{
      const {importListing}=await import('./importListing')
      const data=await importListing(address,{text,signal:request.signal})
      request.signal.throwIfAborted()
      setTextMode(false)
      setDescription('')
      setUrl(data.url || '')
      onResult(data)
    } catch(error) {
      if(request.signal.aborted && request.signal.reason!=='timeout')return
      setProblem(request.signal.aborted?'El anuncio tardó demasiado.':
        error instanceof Error && /^(Pega |Este |El |No se |Parece )/.test(error.message)
          ?error.message.split('. ')[0].replace(/\.$/,'')+'.'
          :'No se pudo leer el precio del anuncio.')
    } finally {
      window.clearTimeout(timeout)
      if(current.current===request)setBusy(false)
    }
  }
  function submit(event:FormEvent){
    event.preventDefault()
    if(!busy) void read(url)
  }
  const found = listing && listing.url===url && !problem && !busy
  return <>
    <label className="listing-label" htmlFor={linkId}>Enlace del anuncio <span>(opcional)</span></label>
    <form className="link-row" onSubmit={submit}>
      <div className="control link-input">
        <Link2 size={20}/>
        <input id={linkId} type="text" ref={input} inputMode="url" value={url} aria-label="Enlace del anuncio"
          placeholder={other?'Pega el enlace de un producto':'Pega el enlace del anuncio'}
          onChange={e=>edit(e.target.value)}
          onPaste={e=>{
            const s=e.clipboardData.getData('text').trim()
            if(/^(https?:\/\/|www\.)\S+$/i.test(s)){
              e.preventDefault()
              edit(normalize(s))
              void read(s)
            }
          }}/>
        {url && <button type="button" className="clear" aria-label="Quitar enlace"
          onClick={()=>{edit('');detach();input.current?.focus()}}><X size={16}/></button>}
      </div>
      <button className="btn primary import" disabled={busy}>
        {busy?<LoaderCircle className="spin" size={18}/>:<Sparkles size={17}/>}
        {busy?'Leyendo…':'Importar'}
      </button>
    </form>
    {problem && !textMode && <div className="notice" role="alert">
      {problem} Conservamos el precio anterior. Puedes pegar el texto o{' '}
      <button className="text-button" onClick={()=>document.getElementById('price')?.focus()}>ingresar el precio</button>.
    </div>}
    <button type="button" className="text-button" style={{marginTop:12}}
      onClick={()=>{current.current?.abort();setTextMode(true);setProblem('')}}>
      <ClipboardPaste size={15}/> Pegar texto del anuncio
    </button>
    {found && <div className="import-result" role="status">
      <CheckCircle2 size={18}/><div><strong>{listing.title || 'Anuncio importado'}</strong>
      {listing.url && <a href={listing.url} target="_blank" rel="noopener noreferrer" aria-label="Ver anuncio"><ExternalLink size={15}/></a>}
      <p>{[listing.location,listing.area?listing.area+' m²':null,listing.bedrooms?listing.bedrooms+' hab.':null,listing.bathrooms?listing.bathrooms+' baños':null].filter(Boolean).join(' · ')}</p>
      Verifica el precio detectado de {money(listing.price,listing.currency)} {listing.currency}.</div>
      <button className="clear" aria-label="Desvincular anuncio" onClick={()=>{edit('');detach()}}><X size={17}/></button>
    </div>}
    {textMode && <Dialog title="Texto del anuncio" close={()=>{current.current?.abort();setTextMode(false);setProblem('')}}>
      <p>Pega la parte de la descripción que incluye el precio de venta y su moneda.</p>
      <textarea maxLength={30000} value={description} aria-label="Descripción" rows={5} onChange={e=>setDescription(e.target.value)} placeholder="Departamento en venta por US$ 120,000…"/>
      {problem && <p role="alert" className="error">{problem}</p>}
      <div className="actions"><button className="btn primary" disabled={busy||!description.trim()} onClick={()=>read(url,description)}>{busy?'Leyendo…':'Detectar precio'}</button></div>
    </Dialog>}
  </>
}



