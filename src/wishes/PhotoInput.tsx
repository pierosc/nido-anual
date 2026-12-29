import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { ImagePlus, LoaderCircle, Trash2 } from 'lucide-react'
import '../../app/wish-photo.css'

type Props = {
  value?: string
  onChange: (photo?: string) => void
  onBusy: (busy: boolean) => void
}

// Comprueba el contenido antes de decodificar, también al pegar o soltar
// un archivo con extensión o tipo MIME incorrectos.
async function supported(file: File) {
  const bytes = new Uint8Array(await file.slice(0,12).arrayBuffer())
  const header = String.fromCharCode(...bytes)
  return header.startsWith('\xff\xd8\xff') || header.startsWith('\x89PNG\r\n\x1a\n') ||
    (header.startsWith('RIFF') && header.slice(8)==='WEBP')
}

async function thumbnail(file: File) {
  const bitmap = await createImageBitmap(file)
  try {
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error()
    const format = canvas.toDataURL('image/webp').startsWith('data:image/webp;') ? 'image/webp' : 'image/jpeg'
    const size = Math.max(bitmap.width, bitmap.height)
    // Se almacena solo la miniatura, sin nombre de archivo, GPS ni otros metadatos.
    for (let edge = Math.min(size,420); edge>0; edge = Math.floor(edge*.75)) {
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
        if (image.length<=16000 || (edge<=220 && image.length<=24000)) return image
      }
      if (edge<=100) break
    }
    throw new Error()
  } finally {
    bitmap.close()
  }
}

export function PhotoInput({value,onChange,onBusy}:Props) {
  const input = useRef<HTMLInputElement>(null)
  const revision = useRef(0)
  const [dragging, drag] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, fail] = useState('')

  async function upload(file?:File) {
    if (!file) return
    const id = ++revision.current
    fail('')
    setBusy(true)
    onBusy(true)
    try {
      if (file.size>20*1024*1024) return fail('Elige una foto de hasta 20 MB.')
      const valid = await supported(file)
      if (id!==revision.current) return
      if (!valid) return fail('Elige una imagen JPG, PNG o WebP.')
      const photo = await thumbnail(file)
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
    const image = Array.from(event.clipboardData?.files??[]).find(file=>file.type.startsWith('image/'))
    if (!image) return
    event.preventDefault()
    void upload(image)
  })
  useEffect(()=>{
    const form = input.current?.form
    form?.addEventListener('paste',receivePaste)
    return ()=>{
      ++revision.current
      form?.removeEventListener('paste',receivePaste)
    }
  },[])

  return <div className="wish-photo">
    <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden aria-label="Foto del producto"
      onChange={event=>{
        const file = event.currentTarget.files?.[0]
        event.currentTarget.value = ''
        void upload(file)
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
        if (file) void upload(file)
        else fail('Arrastra una foto desde tu dispositivo.')
      }}>
      <button type="button" className="wish-photo-open" disabled={busy}
        aria-label={value?'Cambiar foto':'Subir foto'} onClick={()=>input.current?.click()}>
        <span className="wish-photo-preview">
          {busy ? <LoaderCircle className="spin" size={22}/> :
            value ? <img src={value} alt="Vista previa del producto"/> : <ImagePlus size={24}/>}
        </span>
        <span>
          {busy?'Preparando foto…':value?'Cambiar foto':'Subir foto'}
          {!value&&!busy&&<small> (opcional)</small>}
          <small>Arrastra o pega una imagen JPG, PNG o WebP.</small>
        </span>
      </button>
      {value&&<button type="button" className="icon-button" aria-label="Quitar foto" title="Quitar foto" disabled={busy}
        onClick={()=>{fail('');onChange(undefined)}}><Trash2 size={17}/></button>}
    </div>
    {error&&<small className="wish-photo-error" role="alert">{error}</small>}
  </div>
}
