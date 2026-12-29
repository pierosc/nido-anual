import { randomUUID } from 'node:crypto'
import { HttpError } from './http.mjs'

const maxBytes=140*1024
const png=Buffer.from('89504e470d0a1a0a0000000d49484452','hex')
const jpeg=Buffer.from('ffd8ff','hex')
const invalid=()=>new HttpError(400,'Revisa la foto de tu producto. Usa una imagen JPG, PNG o WebP.')

export function validKey(key){
  return typeof key==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(key)
}

export function photoKeys(data){
  const keys=new Set()
  const items=data?.book?.wishes?.items
  if(Array.isArray(items))for(const item of items)if(validKey(item?.photoKey))keys.add(item.photoKey)
  return keys
}

function matchesHeader(bytes,type){
  if(type==='image/png'){
    return bytes.length>=45&&bytes.subarray(0,png.length).equals(png)&&
      bytes.subarray(-8,-4).toString('latin1')==='IEND'
  }
  if(type==='image/jpeg'){
    return bytes.length>=12&&bytes.subarray(0,jpeg.length).equals(jpeg)&&bytes.readUInt16BE(bytes.length-2)===0xffd9
  }
  return bytes.length>=20&&bytes.subarray(0,4).toString('latin1')==='RIFF'&&
    bytes.readUInt32LE(4)===bytes.length-8&&bytes.subarray(8,12).toString('latin1')==='WEBP'&&
    ['VP8 ','VP8L','VP8X'].includes(bytes.subarray(12,16).toString('latin1'))&&bytes.readUInt32LE(16)<=bytes.length-20
}

function decode(photo){
  if(typeof photo!=='string')throw invalid()
  const prefix=/^data:(image\/(?:webp|jpeg|png));base64,/i.exec(photo)
  if(!prefix)throw invalid()
  const type=prefix[1].toLowerCase()
  const encoded=photo.slice(prefix[0].length)
  const tooLarge=new HttpError(413,'La foto supera el máximo de 140 KiB.')
  if(encoded.length>4*Math.ceil(maxBytes/3))throw tooLarge
  // Buffer.from acepta datos truncados o con caracteres ajenos al alfabeto.
  const bytes=Buffer.from(encoded,'base64')
  if(bytes.length>maxBytes)throw tooLarge
  if(bytes.toString('base64')!==encoded||!matchesHeader(bytes,type))throw invalid()
  return {type,bytes}
}

// El llamador sube los archivos antes de guardar data. Solo después de confirmar
// la revisión puede retirar las claves que dejaron de tener referencias.
export function preparePhotos(previousData,nextData){
  const prior=photoKeys(previousData)
  const wishes=nextData.book.wishes
  const uploads=[], keys=[]
  if(wishes==null)return {data:nextData,uploads,removed:[...prior],keys}
  if(!Array.isArray(wishes.items))throw new HttpError(400,'Revisa la lista de deseos.')

  const ids=new Set(), referenced=new Set(), byPhoto=new Map()
  const items=wishes.items.map(item=>{
    if(!item||typeof item.id!=='string'||!item.id.trim()||item.id.length>128||item.id.includes('\0')||ids.has(item.id))
      throw new HttpError(400,'Cada deseo necesita un identificador único.')
    ids.add(item.id)
    const {photo,photoKey,...rest}=item
    let key=photoKey
    if(photo!=null){
      key=byPhoto.get(photo)
      if(!key){
        const {bytes,type}=decode(photo)
        key=randomUUID()
        uploads.push({key,bytes,type})
        byPhoto.set(photo,key)
      }
    }else if(key!=null&&!prior.has(key)){
      throw new HttpError(400,'La foto seleccionada no está disponible en tu cuenta.')
    }
    if(key==null)return rest
    referenced.add(key)
    keys.push({id:item.id,key})
    return {...rest,photoKey:key}
  })
  const data={...nextData,book:{...nextData.book,wishes:{...wishes,items}}}
  return {data,uploads,removed:[...prior].filter(key=>!referenced.has(key)),keys}
}
