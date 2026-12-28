import { parseListing, publicUrl } from '../server/parser.mjs'
import type { Listing } from './model'

const limit = 4 * 1024 * 1024
const unavailable = 'Este portal no permite leer el precio desde el navegador.'
const header = { credentials: 'omit', referrerPolicy: 'no-referrer', mode: 'cors', cache: 'no-store' } as const
type Options = {
  text?: string
  signal?: AbortSignal
  endpoint?: string
  send?: typeof fetch
}

/** Acepta solo precios explícitos y nunca el número de ficha o el área. */
function advertisedPrice(url: URL): Listing | undefined {
  const query = url.searchParams
  let path = ''
  try {
    path = decodeURIComponent(url.pathname).replace(/[-_+]/g, ' ').replace(/\/+/g, ' ').trim()
  } catch { /* Un segmento mal codificado no contiene un precio legible. */ }
  if (/[<>]/.test(path) || /\b(?:alquiler|renta|arriendo|rent)\b/i.test(path)) return
  const values = [...query].filter(([k])=>/^(precio|price|saleprice|sale_price|precio_venta)$/i.test(k))
  if (values.length > 1) return
  const cur = query.get('currency') || query.get('moneda') || ''
  const raw = values[0]?.[1].trim()
  const title = path.slice(0, 140) || url.hostname
  if (raw && /^[\d\s.,'$€£₲₡áéíóúñA-Za-z/]+$/i.test(raw) && (!cur || /^[A-Z]{3}$/i.test(cur))) {
    try {
      const numeric = /^[\d.,' ]+$/.test(raw)
      const value = numeric && cur ? cur + ' ' + raw : raw
      return { ...parseListing('Precio: ' + value, url.href), title }
    } catch { return }
  }
  // "venta-12345" puede ser el identificador del anuncio, no su precio.
  const unit = /(?:[$€£₲₡]|\b(?:USD|MXN|PEN|EUR|CLP|COP|ARS|BRL|UF|soles|dólares|dolares|euros|precio|price)\b)/i
  if (!unit.test(path)) return
  try {
    const onlyPrice = path.replace(/\bventa\b/gi,'').replace(/\bprice\b/gi,'precio')
    const result = parseListing(onlyPrice, url.href)
    return {...result, title}
  } catch { return }
}

async function readHtml(response: Response) {
  const type = response.headers.get('content-type') || ''
  if(!response.ok || !response.body || !/^(?:text\/(?:html|plain)|application\/xhtml\+xml)\b/i.test(type)){
    await response.body?.cancel()
    throw new Error(unavailable)
  }
  const reader = response.body.getReader()
  const decoder = new TextDecoder(/charset\s*=\s*["']?(?:windows-1252|iso-8859-1)/i.test(type)?'windows-1252':'utf-8')
  let size = 0
  let html = ''
  try {
    while(true) {
      const {done,value} = await reader.read()
      if(done) return html + decoder.decode()
      size += value.byteLength
      if(size > limit) {
        await reader.cancel()
        throw new Error('El anuncio es demasiado grande.')
      }
      html += decoder.decode(value,{stream:true})
    }
  } finally {
    reader.releaseLock()
  }
}

function checked(data: unknown): Listing {
  if (!data || typeof data !== 'object') throw new Error(unavailable)
  const item = data as Listing
  if (!Number.isFinite(item.price) || item.price<=0 || item.price>=1e15 || !/^[A-Z]{3}$/.test(item.currency))
    throw new Error(unavailable)
  return {
    url: item.url ? publicUrl(item.url).href : '',
    title: typeof item.title === 'string' ? item.title.slice(0,160) : 'Anuncio',
    price:item.price,
    currency:item.currency,
    location: typeof item.location==='string' ? item.location.slice(0,160) : undefined,
    area: Number.isFinite(item.area) ? item.area : undefined,
    bedrooms: Number.isFinite(item.bedrooms) ? item.bedrooms : undefined,
    bathrooms: Number.isFinite(item.bathrooms) ? item.bathrooms : undefined,
  }
}

export async function importListing(input: string, options: Options = {}): Promise<Listing> {
  const {text, signal, send = fetch, endpoint = import.meta.env?.VITE_IMPORT_URL} = options
  signal?.throwIfAborted()
  if (text !== undefined) {
    let source = ''
    try { source = publicUrl(input).href } catch { /* El texto es suficiente. */ }
    return checked(parseListing(text, source))
  }
  const page = publicUrl(input)
  const price = advertisedPrice(page)
  if (price) return checked(price)

  if (endpoint) {
    try {
      const response = await send(endpoint, {
        ...header, method: 'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({url:page.href}), signal, redirect:'error',
      })
      if (response.ok) return checked(await response.json())
      await response.body?.cancel()
    } catch {
      signal?.throwIfAborted()
    }
  }

  let response: Response
  try {
    response = await send(page.href, {...header, signal, redirect:'error'})
  } catch {
    signal?.throwIfAborted()
    throw new Error(unavailable)
  }
  const html = await readHtml(response)
  signal?.throwIfAborted()
  return checked(parseListing(html, page.href))
}
