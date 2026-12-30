import type { Wishes } from './wishes/list'
import type { Book } from './useBook'
import type { Care } from './routines/careData'
import type { Routine } from './routines/model'

// En una cuenta solo queda la referencia a cada foto.
export function storedWishes(list:Wishes){
  return {...list,items:list.items.map(i=>i.photo?{...i,photo:undefined,photoKey:'0'.repeat(36)}:i)}
}

export function canSaveCare(book:Book,plans:unknown[],care:Care,routines:Routine[]) {
  const wishes=book.wishes&&storedWishes(book.wishes)
  return fitsBook({...book,wishes,care,routines},plans,{care,routines},{care:book.care,routines:book.routines})
}

export function canSaveRoutines(book:Book,plans:unknown[],routines:Routine[]) {
  return canSaveSection(book,plans,'routines',routines)
}

export function canSaveSection<K extends 'routines'|'events'|'notes'|'food'>(book:Book,plans:unknown[],key:K,items:NonNullable<Book[K]>) {
  const wishes=book.wishes&&storedWishes(book.wishes)
  return fitsBook({...book,wishes,[key]:items},plans,items,book[key])
}

// La API permite 1 MiB. Dejamos margen para otros cambios del presupuesto
// y siempre permitimos operaciones que liberen espacio.
const size=(value:unknown)=>new TextEncoder().encode(JSON.stringify(value)).length

export function fitsBook(book:object, plans:unknown[], next:unknown, previous:unknown) {
  if(previous && size(next)<=size(previous))return true
  return size({revision:2147483647,data:{book,plans}})<=900*1024
}
