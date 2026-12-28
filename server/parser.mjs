import { load } from 'cheerio/slim'
import ipaddr from 'ipaddr.js'

const invalidUrl = 'Pega el enlace público de un anuncio en una página web.'

function error(message, statusCode = 422) {
  return Object.assign(new Error(message), { statusCode })
}

/** No se admiten credenciales, direcciones literales ni puertos no estándar. */
export function publicUrl(input, base) {
  if (typeof input !== 'string' || !input.trim() || input.length > 4096 ||
      /[\0-\x1f\\]/.test(input)) throw error(invalidUrl, 400)
  const raw = input.trim()
  let url
  try {
    const absolute = base || /^https?:\/\//i.test(raw)
    url = new URL(absolute ? raw : 'https://' + raw, base)
  } catch {
    throw error(invalidUrl, 400)
  }
  const host = url.hostname.replace(/\.$/, '')
  if (!['http:', 'https:'].includes(url.protocol) || url.port || url.username || url.password ||
      !host.includes('.') || host.length > 253 || ipaddr.isValid(host) ||
      !host.split('.').every(part => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(part)) ||
      /\.(localhost|local|internal|invalid|test|home|arpa|lan|onion)$/i.test(host)) {
    throw error(invalidUrl, 400)
  }
  url.hash = ''
  return url
}

export function publicAddress(address) {
  if (typeof address !== 'string' || !ipaddr.isValid(address)) return false
  const ip = ipaddr.parse(address)
  if (ip.range() !== 'unicast') return false
  if (ip.kind() === 'ipv4') return address !== '168.63.129.16'
  return ip.match(ipaddr.parse('2000::'), 3)
}

const currencies = new Set([...Intl.supportedValuesOf('currency'), 'CLF', 'UYI', 'MXV'])
const byCountry = {
  pe: 'PEN', mx: 'MXN', ar: 'ARS', cl: 'CLP', co: 'COP', es: 'EUR', br: 'BRL',
  uy: 'UYU', py: 'PYG', bo: 'BOB', gt: 'GTQ', hn: 'HNL', cr: 'CRC', ve: 'VES',
  pa: 'USD', ec: 'USD', sv: 'USD', do: 'DOP', ni: 'NIO', ca: 'CAD', uk: 'GBP',
  us: 'USD', de: 'EUR', it: 'EUR', fr: 'EUR', pt: 'EUR', au: 'AUD',
}
const symbols = {
  'S/': 'PEN', SOLES: 'PEN', SOL: 'PEN', 'US$': 'USD', 'U$S': 'USD', 'U$D': 'USD',
  'USD$': 'USD', DÓLARES: 'USD', DOLARES: 'USD', DOLAR: 'USD', DÓLAR: 'USD',
  '€': 'EUR', EURO: 'EUR', EUROS: 'EUR', '£': 'GBP', 'R$': 'BRL', 'RD$': 'DOP',
  'MX$': 'MXN', 'M.N.': 'MXN', 'S/.': 'PEN', '₲': 'PYG', '₡': 'CRC', UF: 'CLF',
  'BS.': 'BOB', BS: 'BOB', 'Q': 'GTQ', 'COL$': 'COP',
}

function clean(value, max = 200) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : ''
}

function currencyOf(symbol) {
  const token = clean(symbol).replace(/\s/g, '').toUpperCase()
  return currencies.has(token) ? token : symbols[token]
}

function inferCurrency(page, locale) {
  const country = page?.hostname.split('.').pop()
  const region = /[-_]([a-z]{2})\b/i.exec(locale)?.[1].toLowerCase()
  const local = byCountry[country] || byCountry[region] || 'USD'
  const dollar = ['PEN', 'EUR', 'BOB', 'PYG', 'BRL', 'GBP', 'CRC'].includes(local) ? 'USD' : local
  return { local, dollar }
}

function numberOf(value) {
  if (typeof value === 'number') return Number.isFinite(value) && value > 0 && value < 1e15 ? value : undefined
  if (typeof value !== 'string' || value.length > 40) return
  const groups = value.trim().split(/[.,'’\s]/)
  if (groups.some(n => !/^\d+$/.test(n))) return
  const fraction = groups.length > 1 && groups.at(-1).length <= 2 ? groups.pop() : ''
  if (groups.slice(1).some(n => n.length !== 3)) return
  return numberOf(Number(groups.join('') + '.' + fraction))
}

// Formatos locales como «US$ 120,500.00», «120.500,00 €» y «S/ 440 000».
const amountRE = String.raw`\d{1,15}(?:[., '’]\d{3}){0,4}(?:[.,]\d{1,2})?(?!\d|[.,]\d)`
const unitRE = String.raw`(?:\b(?:USD?\s*\$|U\$[SD]|R[D]?\$|MX\$|COL\$|S\/\.?|M\.N\.|Bs\.?|Q|UF|PEN|USD|MXN|EUR|CLP|CLF|COP|ARS|BRL|UYU|BOB|PYG|CAD|GBP|DOP|CRC|GTQ|HNL|NIO|VES|soles?|d[oó]lares?|euros?)(?![a-z])|[$€£₲₡])`
const scaleRE = String.raw`(?:\s*(millones?|millón|millon|mil)\b)?`
const prefixRE = new RegExp('(' + unitRE + ')\\s*:?\\s*(' + amountRE + ')' + scaleRE, 'gi')
const suffixRE = new RegExp('(' + amountRE + ')' + scaleRE + '\\s*(' + unitRE + ')', 'gi')
const labelRE = new RegExp('\\b(?:precio(?: de venta)?|valor de venta|venta)\\s*[:=]?\\s*(' + amountRE + ')' + scaleRE, 'gi')

function moneyIn(value, defaults, currency, direct = false) {
  const text = clean(value, 16000)
    .replace(/[´’]/g, "'")
    .replace(/(\d[.,]) (?=\d{3}(?!\d))/g, '$1')
    .replace(/(\d) (?=\d{3}\s*m[²2])/gi, '$1 | ')
  const code = currencyOf(currency)
  const exact = direct && numberOf(typeof value === 'number' ? value : text)
  if (exact) return { price: exact, currency: code || defaults.local }
  for (const pattern of [prefixRE, suffixRE, labelRE]) {
    for (const match of text.matchAll(pattern)) {
      const [, a, b, c] = match
      const [unit, amount, scale] = pattern === prefixRE ? [a, b, c] : [c, a, b]
      const before = text.slice(Math.max(0, match.index - 60), match.index)
      const after = text.slice(match.index + match[0].length, match.index + match[0].length + 40)
      if (/(?:cuota|mantenimiento|expensas|gastos comunes|alquiler|renta|arriendo|mensual|comisi[oó]n|reserva|separa|inicial|ahorra|descuento|por m[2²])(?:\s+(?:de|desde|mensual|con|por|al mes|aprox\.?))*\s*[:=-]?\s*$/i.test(before) ||
          /^\s*(?:(?:\/|por|al|cada)\s*(?:mes|m[2²]|año|día|noche)|mensual|%|m[²2]|dorm|habitaci|baños?)/i.test(after)) continue
      const factor = !scale ? 1 : scale.toLowerCase() === 'mil' ? 1000 : 1000000
      const price = numberOf((numberOf(amount) || 0) * factor)
      if (!price || (!unit && price < 1000 && !/precio|valor|[:=]/i.test(match[0]))) continue
      const trailingCode = unit === '$' && currencyOf(/^\s*(USD|MXN|ARS|CLP|COP|UYU|CAD|DOP|M\.N\.)/i.exec(after)?.[1])
      return { price, currency: currencyOf(unit) || trailingCode || code || (unit === '$' ? defaults.dollar : defaults.local) }
    }
  }
}

// Solo se siguen campos de la ficha principal. No se ejecuta código de la página.
function structuredData($) {
  const records = []
  let list = false
  function visit(entry, depth = 0, parentCurrency = '') {
    if (!entry || typeof entry !== 'object' || depth > 14 || records.length > 750) return
    if (Array.isArray(entry)) {
      for (const item of entry.slice(0, 80)) visit(item, depth + 1, parentCurrency)
      return
    }
    const type = [entry['@type']].flat().filter(v => typeof v === 'string').join(' ')
    if (/ItemList|CollectionPage|SearchResultsPage/i.test(type)) {
      list = true
      return
    }
    if (/Breadcrumb|Organization|WebSite|Person|Agent|Review/i.test(type)) return
    const currency = entry.priceCurrency || entry.currencyCode || entry.currency_id || entry.currency?.id ||
      entry.currency?.code || entry.currency || parentCurrency
    const price = entry.salePrice ?? entry.price ?? entry.precio ??
      (entry.highPrice == null || entry.highPrice === entry.lowPrice ? entry.lowPrice : undefined)
    records.push({ entry, price, currency })
    for (const key of ['@graph', 'mainEntity', 'itemOffered', 'offers', 'priceSpecification',
      'props', 'pageProps', 'data', 'initialState', 'listing', 'property', 'posting',
      'realEstate', 'ad', 'item', 'operations', 'prices']) {
      visit(entry[key], depth + 1, currency)
    }
  }
  $('script[type="application/ld+json"], script#__NEXT_DATA__, script[type="application/json"]').slice(0, 24).each((_, node) => {
    try {
      visit(JSON.parse($(node).text()))
    } catch {
      // Un bloque JSON opcional mal formado no invalida el resto del anuncio.
    }
  })
  return { records, list }
}

function addressOf(value) {
  if (typeof value === 'string') return clean(value)
  const parts = [value?.addressLocality, value?.addressRegion].map(v => clean(v?.name || v)).filter(Boolean)
  return [...new Set(parts)].join(', ') || clean(value?.streetAddress)
}

function visibleText(root) {
  const stack = [root]
  let result = ''
  while (stack.length > 0 && result.length < 16000) {
    const current = stack.pop()
    if (current.type === 'text') result += ' ' + current.data.slice(0, 16000)
    if (current.children && !['script', 'style', 'template', 'noscript', 'nav', 'footer', 'del', 's'].includes(current.name)) {
      for (let i = current.children.length - 1; i >= 0; i--) stack.push(current.children[i])
    }
  }
  return clean(result, 16000)
}

/** Acepta tanto HTML de una página como texto pegado por el usuario. */
export function parseListing(htmlOrText, url = '') {
  if (typeof htmlOrText !== 'string' || !htmlOrText.trim()) throw error('Pega el texto del anuncio con el precio de venta.')
  const page = url ? publicUrl(url) : undefined
  const $ = load(htmlOrText)
  const meta = new Map()
  $('meta, [itemprop][content]').each((_, node) => {
    const { property, name, itemprop, content } = node.attribs
    const key = (property || name || itemprop)?.toLowerCase()
    if (key && content && !meta.has(key)) meta.set(key, content)
  })
  const first = (...keys) => keys.map(k => meta.get(k)).find(Boolean)
  const { records, list } = structuredData($)
  const get = key => records.find(r => r.entry[key] != null)?.entry[key]
  const description = clean(first('og:description', 'description', 'twitter:description') || get('description'), 3000)
  const body = visibleText($('main')[0] || $('body')[0] || $.root()[0])
  const firstLine = !htmlOrText.includes('<') && htmlOrText.trim().split(/\r?\n/, 1)[0]
  const title = clean(first('og:title', 'twitter:title') || $('h1').first().text() || get('name') ||
    $('title').first().text() || firstLine, 160)
  const text = [title, body, description].join(' ')
  if (/\b(?:alquiler|arriendo|en renta|for rent)\b/i.test(title) && !/\b(?:venta|sale)\b/i.test(title)) {
    throw error('Parece un anuncio de alquiler. Pega uno de venta o ingresa el precio manualmente.')
  }
  const defaults = inferCurrency(page, first('og:locale') || $('html').attr('lang'))
  const currency = first('product:price:currency', 'og:price:currency', 'pricecurrency', 'currency', 'price:currency') ||
    clean($('[itemprop="priceCurrency"]').first().text()) || get('priceCurrency')
  const money = (value, code = currency) => moneyIn(value, defaults, code, true)
  let result = money(first('product:price:amount', 'og:price:amount', 'og:price', 'product:price', 'price', 'price:amount'))
  for (const record of records) {
    if (result) break
    const price = record.price
    result = money(price?.value ?? price?.amount ?? price, price?.currencyCode || price?.currency || record.currency || currency)
  }
  let ambiguous = list
  if (!result && !list) {
    for (const selector of [
      '[itemprop="price"]', '[data-price]',
      '.property-title-price-wrap, .property-price, .property-price-container, .listing-price, .detail-price',
      '[data-testid*="price" i], [data-qa*="price" i], [class*="price" i], [class*="precio" i], #price, #precio',
    ]) {
      const candidates = $(selector).slice(0, 12).toArray().map(node => {
        if (/old|original|previous|maintenance|expense|monthly|installment|discount|per-meter|m2/i.test(node.attribs.class)) return
        const content = node.attribs['data-price'] || node.attribs.content || clean($(node).text(), 240)
        return money(content, node.attribs['data-currency'] || currency)
      }).filter(Boolean)
      const prices = new Set(candidates.map(p => p.currency + p.price))
      if (prices.size === 1) result = candidates[0]
      if (prices.size > 1 && new Set(candidates.map(p => p.currency)).size === 1) ambiguous = true
      if (prices.size) break
    }
  }
  result ||= moneyIn(title, defaults, currency) || moneyIn(description, defaults, currency)
  if (!ambiguous) result ||= moneyIn(body, defaults, currency)
  if (!result) throw error('No se encontró un precio de venta claro. Copia el texto del anuncio o ingresa el precio manualmente.')

  const location = addressOf(get('address')) || clean(first('og:locality', 'addresslocality', 'geo.placename'))
  const area = numberOf(get('floorSize')?.value ?? get('floorSize') ?? get('area')) ||
    numberOf(/(?:[áa]rea total|superficie total|total construido|[áa]rea construida)\s*:?\s*(\d{1,5}(?:[.,]\d{1,2})?)\s*m[²2]/i.exec(text)?.[1]) ||
    numberOf(/(\d{1,5}(?:[.,]\d{1,2})?)\s*(?:m[²2]|metros cuadrados)/i.exec(text)?.[1])
  const bedrooms = numberOf(get('numberOfBedrooms')?.value ?? get('numberOfBedrooms') ?? get('bedrooms')) ||
    numberOf(/\b(?:dormitorios?|habitaciones?|rec[áa]maras?|cuartos?|alcobas?)\s*:\s*(\d{1,2})/i.exec(text)?.[1]) ||
    numberOf(/\b(\d{1,2})\s*(?:dorm|hab|rec[áa]m|cuarto|alcoba)/i.exec(text)?.[1])
  const bathrooms = numberOf(get('numberOfBathroomsTotal') ?? get('bathrooms')) ||
    numberOf(/\bba[ñn]os?\s*:\s*(\d{1,2}(?:[.,]5)?)/i.exec(text)?.[1]) ||
    numberOf(/\b(\d{1,2}(?:[.,]5)?)\s*ba[ñn]o/i.exec(text)?.[1])
  const listing = { url: page?.href || '', title: title || page?.hostname || 'Anuncio', ...result }
  if (location) listing.location = location
  if (area) listing.area = area
  if (bedrooms) listing.bedrooms = bedrooms
  if (bathrooms) listing.bathrooms = bathrooms
  const image = first('og:image:secure_url', 'og:image', 'twitter:image') || get('image')
  const cover = Array.isArray(image) ? image[0] : image
  if (cover) {
    try {
      const address = publicUrl(cover.url || cover, page)
      if (address.protocol === 'https:') listing.image = address.href
    } catch {
      // La imagen es opcional.
    }
  }
  return listing
}
