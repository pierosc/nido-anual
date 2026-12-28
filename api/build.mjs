import { build } from 'esbuild'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { zipSync } from 'fflate'

await mkdir('dist',{recursive:true})
await build({
  entryPoints:['index.mjs'], platform:'node', target:'node24', format:'esm',
  outfile:'dist/index.mjs', bundle:true, minify:true,
  banner:{js:"import {createRequire as nidoRequire} from 'node:module';const require=nidoRequire(import.meta.url);"},
  nodePaths:['./node_modules'], external:['pg-native'],
})
const source = await readFile('dist/index.mjs')
const worker = (await import('./dist/index.mjs')).default
if(typeof worker?.fetch !== 'function')throw new Error('Falta el manejador de Neon')
const response = await worker.fetch(new Request('https://api.example.com/state'))
if(response.status!==401)throw new Error('La cuenta requiere un token')
const zip=zipSync({'index.mjs':source},{level:9})
await writeFile('dist/neon.zip',zip)
console.log('Función de Neon lista en dist/neon.zip ('+zip.length+' bytes)')
