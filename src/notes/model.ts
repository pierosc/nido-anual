export const noteColors={
  white:'Blanco',yellow:'Amarillo',mint:'Menta',sky:'Celeste',lavender:'Lavanda',rose:'Rosa'
} as const
export type Note={
  id:string
  title:string
  text:string
  color:keyof typeof noteColors
  pinned:boolean
  updated:number
}
export const noteLimits={title:100,text:20000} as const

export function readNotes(raw:unknown):Note[]{
  if(!Array.isArray(raw))return []
  const ids=new Set<string>()
  const notes:Note[]=[]
  for(const item of raw){
    if(typeof item?.id!=='string'||!item.id.trim()||item.id.length>128||ids.has(item.id))continue
    const title=typeof item.title==='string'?item.title.trim().slice(0,noteLimits.title):''
    const text=typeof item.text==='string'?item.text.slice(0,noteLimits.text):''
    if(!title&&!text.trim())continue
    const color=typeof item.color==='string'&&Object.hasOwn(noteColors,item.color)?item.color:'white'
    const updated=Number.isSafeInteger(item.updated)&&item.updated>0&&item.updated<=8640000000000000?item.updated:0
    notes.push({id:item.id,title,text,color,pinned:item.pinned===true,updated})
    ids.add(item.id)
  }
  return notes
}

// Permite buscar sin tildes y conserva la distinción entre n y ñ.
const searchText=(text:string)=>text.toLowerCase().normalize('NFD').replace(/[\u0301\u0308]/g,'').replace(/\s+/g,' ').trim()

export function findNotes(notes:Note[],search:string):Note[]{
  const query=searchText(search)
  return notes.filter(note=>!query||searchText(note.title+' '+note.text).includes(query))
    .sort((a,b)=>Number(b.pinned)-Number(a.pinned)||b.updated-a.updated)
}
