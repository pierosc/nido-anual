import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { ClipboardPaste, ImagePlus, ImageOff, LoaderCircle, Trash2 } from 'lucide-react'
import '../../app/wish-photo.css'

type Props = {
  value?: string
  initial?: Blob
  remote?: 'loading'|'error'
  signedIn: boolean
  onChange: (photo?: string) => void
  onBusy: (busy: boolean) => void
}

const oneAtATime='Pega una sola foto para cada producto.'
const imageTypes=['image/png','image/jpeg','image/webp']

// No se lee texto del portapapeles ni se siguen enlaces recibidos como HTML.
export function pastedPhoto(event:ClipboardEvent,fail:(message:string)=>void){
  const images=Array.from(event.clipboardData?.files??[]).filter(file=>file.type.startsWith('image/'))
  if(!images.length)return
  event.preventDefault()
  if(images.length!==1){fail(oneAtATime);return}
  return images[0]
}

export async function clipboardPhoto():Promise<Blob>{
  if(!navigator.clipboard?.read)throw new Error('Este navegador no permite el botón de pegado. Pega la imagen con el teclado o selecciona «Subir foto».')
  let entries:ClipboardItem[]
  try{entries=await navigator.clipboard.read()}
  catch{throw new Error('No se pudo leer el portapapeles. Permite pegar en el navegador o elige la foto desde tu dispositivo.')}
  const images=entries.filter(entry=>entry.types.some(type=>imageTypes.includes(type)))
  if(!images.length)throw new Error('Copia una imagen JPG, PNG o WebP y vuelve a pulsar «Pegar foto».')
  if(images.length>1)throw new Error(oneAtATime)
  const entry=images[0]
  try{return await entry.getType(entry.types.find(type=>imageTypes.includes(type))!)}
  catch{throw new Error('No se pudo pegar la foto. Copia la imagen de nuevo o elígela desde tu dispositivo.')}
}

// Comprueba el contenido antes de decodificar, también al pegar o soltar
// un archivo con extensión o tipo MIME incorrectos.
async function supported(file: Blob) {
  const bytes = new Uint8Array(await file.slice(0,12).arrayBuffer())
  const header = String.fromCharCode(...bytes)
  return header.startsWith('\xff\xd8\xff') || header.startsWith('\x89PNG\r\n\x1a\n') ||
    (header.startsWith('RIFF') && header.slice(8)==='WEBP')
}

async function thumbnail(file: Blob,signedIn:boolean) {
  const bitmap = await createImageBitmap(file)
  try {
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error()
    const format = canvas.toDataURL('image/webp').startsWith('data:image/webp;') ? 'image/webp' : 'image/jpeg'
    const size = Math.max(bitmap.width, bitmap.height)
    // Se almacena solo la miniatura, sin nombre de archivo, GPS ni otros metadatos.
    const ideal=signedIn?Math.floor(80*1024*4/3):16000
    const ceiling=signedIn?Math.floor(140*1024*4/3):24000
    for (let edge = Math.min(size,signedIn?900:420); edge>0; edge = Math.floor(edge*.75)) {
      canvas.width = Math.max(1, Math.round(bitmap.width * edge / size))
      canvas.height = Math.max(1, Math.round(bitmap.height * edge / size))
      ctx.imageSmoothingQuality = 'high'
      if (format === 'image/jpeg') {
        ctx.fillStyle = '#fff'
        ctx.fillRect(0,0,canvas.width,canvas.height)
      }
      ctx.drawImage(bitmap,0,0,canvas.width,canvas.height)
      for (const quality of [.84, .67, .51]) {
        const image = canvas.toDataURL(format, quality)
        if (!image.startsWith('data:'+format+';')) throw new Error()
        if (image.length<=ideal || (edge<=(signedIn?600:220) && image.length<=ceiling)) return image
      }
      if (edge<=100) break
    }
    throw new Error()
  } finally {
    bitmap.close()
  }
}

export function PhotoInput({value,initial,remote,signedIn,onChange,onBusy}:Props) {
  const input = useRef<HTMLInputElement>(null)
  const revision = useRef(0)
  const [dragging, drag] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, fail] = useState('')

  const hasPhoto=!!(value||remote)
  async function upload(source:Blob|Promise<Blob>) {
    const id = ++revision.current
    fail('')
    setBusy(true)
    onBusy(true)
    try {
      let file:Blob
      try{file=await source}
      catch(e){
        if(id===revision.current)fail(e instanceof Error?e.message:'No se pudo pegar la foto.')
        return
      }
      if (id!==revision.current) return
      if (file.size>20*1024*1024) return fail('Elige una foto de hasta 20 MB.')
      const valid = await supported(file)
      if (id!==revision.current) return
      if (!valid) return fail('Elige una imagen JPG, PNG o WebP.')
      const photo = await thumbnail(file,signedIn)
      if (id===revision.current) onChange(photo)
    } catch {
      if (id===revision.current) fail('No pudimos leer esa foto. Prueba con otra imagen.')
    } finally {
      if (id===revision.current) {
        setBusy(false)
        onBusy(false)
      }
    }
  }

  const receivePaste = useEffectEvent((event:ClipboardEvent)=>{
    const image=pastedPhoto(event,fail)
    if(image)void upload(image)
  })
  const start = useEffectEvent(()=>{if(initial)void upload(initial)})
  useEffect(()=>{
    start()
    document.addEventListener('paste',receivePaste)
    return ()=>{
      ++revision.current
      document.removeEventListener('paste',receivePaste)
    }
  },[])

  return <div className="wish-photo">
    <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden aria-label="Foto del producto"
      onChange={event=>{
        const file = event.currentTarget.files?.[0]
        event.currentTarget.value = ''
        if(file)void upload(file)
      }}/>
    <div className={'wish-photo-zone'+(dragging?' over':'')} aria-busy={busy}
      onDragOver={event=>{event.preventDefault();drag(true)}}
      onDragLeave={event=>{
        if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) drag(false)
      }}
      onDrop={event=>{
        event.preventDefault()
        drag(false)
        const file = event.dataTransfer.files[0]
        if(event.dataTransfer.files.length>1)fail(oneAtATime)
        else if (file) void upload(file)
        else fail('Arrastra una foto desde tu dispositivo.')
      }}>
      <button type="button" className="wish-photo-open" disabled={busy}
        aria-label={hasPhoto?'Cambiar foto':'Subir foto'} onClick={()=>input.current?.click()}>
        <span className="wish-photo-preview">
          {busy||remote==='loading' ? <LoaderCircle className="spin" size={22}/> :
            remote==='error'?<ImageOff size={21}/>:
            value ? <img src={value} alt="Vista previa del producto"/> : <ImagePlus size={24}/>}
        </span>
        <span>
          {busy?'Preparando foto…':hasPhoto?'Cambiar foto':'Subir foto'}
          {!hasPhoto&&!busy&&<small> (opcional)</small>}
          <small>{remote==='error'?'No se pudo cargar la foto guardada.':remote==='loading'?'Cargando la foto guardada…':'Arrastra o pega una imagen JPG, PNG o WebP.'}</small>
        </span>
      </button>
      {hasPhoto&&<button type="button" className="icon-button" aria-label="Quitar foto" title="Quitar foto" disabled={busy}
        onClick={()=>{fail('');onChange(undefined)}}><Trash2 size={17}/></button>}
    </div>
    <div className="wish-photo-tools">
      <button type="button" className="text-button" disabled={busy} onClick={()=>void upload(clipboardPhoto())}>
        <ClipboardPaste size={15}/>Pegar foto
      </button>
      <small>{signedIn?'La foto se sube a tu cuenta al guardar.':'La foto se guarda solo en este navegador.'}</small>
    </div>
    {error&&<small className="wish-photo-error" role="alert">{error}</small>}
  </div>
}
