import dns from 'node:dns'
import http from 'node:http'
import https from 'node:https'
import { Transform, Writable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { createGunzip, createInflate, createBrotliDecompress } from 'node:zlib'
import { parseListing, publicUrl, publicAddress } from '../server/parser.mjs'
export { parseListing, publicUrl, publicAddress }

const MAX_BYTES = 6 * 1024 * 1024
const MAX_REDIRECTS = 4
const TIMEOUT_MS = 12000
const invalidUrl = 'Pega el enlace público de un anuncio en una página web.'
const blocked = 'El portal no permite leer este anuncio. Puedes ingresar el precio manualmente.'

function error(message, statusCode = 422) {
  return Object.assign(new Error(message), { statusCode })
}

// Node conecta directamente a las IP verificadas, sin una segunda resolución DNS.
function lookupPublic(host, options, callback) {
  dns.lookup(host, { all: true, verbatim: true }, (err, records) => {
    if (err || !records.length) return callback(error('No se encontró el portal. Revisa el enlace.', 400))
    if (!records.every(r => publicAddress(r.address))) return callback(error(invalidUrl, 400))
    if (options.all) callback(null, records)
    else callback(null, records[0].address, records[0].family)
  })
}

function requestPage(url, signal) {
  const client = url.protocol === 'https:' ? https : http
  return new Promise((resolve, reject) => {
    client.get(url, {
      agent: false, lookup: lookupPublic, signal, maxHeaderSize: 32768,
      headers: {
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'es-419,es;q=0.9',
        'Accept-Encoding': 'gzip, deflate, br',
        'User-Agent': 'Mozilla/5.0 (compatible; CalculadoraInmobiliaria/1.0)',
      },
    }, resolve).once('error', reject)
  })
}

async function readHtml(response, signal) {
  const type = response.headers['content-type'] || ''
  const encoding = (response.headers['content-encoding'] || 'identity').toLowerCase()
  const decompress = new Map([['gzip', createGunzip], ['br', createBrotliDecompress], ['deflate', createInflate]])
  if ((type && !/^(text\/html|application\/xhtml\+xml)\b/i.test(type)) ||
      (encoding !== 'identity' && !decompress.has(encoding))) throw error(blocked)

  const tooLarge = error('El anuncio es demasiado grande para leerlo. Ingresa el precio manualmente.')
  if (Number(response.headers['content-length']) > MAX_BYTES) throw tooLarge
  const streams = [response]
  if (encoding !== 'identity') {
    let received = 0
    streams.push(new Transform({
      transform(chunk, _, next) {
        received += chunk.length
        next(received > MAX_BYTES ? tooLarge : null, chunk)
      },
    }), decompress.get(encoding)())
  }
  let length = 0
  const chunks = []
  streams.push(new Writable({
    write(chunk, _, next) {
      length += chunk.length
      if (length > MAX_BYTES) return next(tooLarge)
      chunks.push(chunk)
      next()
    },
  }))
  await pipeline(streams, { signal })
  const charset = /charset=["']?([\w-]+)/i.exec(type)?.[1]
  const decoder = new TextDecoder(/^(iso-8859-1|windows-1252)$/i.test(charset) ? 'windows-1252' : 'utf-8')
  return decoder.decode(Buffer.concat(chunks))
}

/** Solo devuelve los campos interpretados del anuncio, nunca el HTML original. */
export async function importListing(input) {
  let url = publicUrl(input)
  const signal = AbortSignal.timeout(TIMEOUT_MS)
  try {
    for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects++) {
      const response = await requestPage(url, signal)
      try {
        if ([301, 302, 303, 307, 308].includes(response.statusCode) && response.headers.location) {
          url = publicUrl(response.headers.location, url)
          continue
        }
        if ([404, 410].includes(response.statusCode)) throw error('Este anuncio ya no está disponible. Prueba con otro enlace.', 404)
        if (response.statusCode !== 200) throw error(blocked)
        const html = await readHtml(response, signal)
        return parseListing(html, url.href)
      } finally {
        response.destroy()
      }
    }
    throw error('El enlace redirige demasiadas veces. Pega la dirección final del anuncio.')
  } catch (err) {
    if (signal.aborted) throw error('El portal tardó demasiado. Intenta de nuevo o ingresa el precio.', 504)
    if (err.statusCode) throw err
    throw error('No se pudo abrir el anuncio. Revisa el enlace o ingresa el precio manualmente.', 502)
  }
}


