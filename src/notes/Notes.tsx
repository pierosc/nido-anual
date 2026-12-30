import { useEffect, useState, type FormEvent } from 'react'
import { Check, Pencil, Pin, Plus, Search, SearchX, Sparkles, Trash2, X } from 'lucide-react'
import { Dialog } from '../controls'
import { findNotes, noteColors, noteLimits, type Note } from './model'
import '../../app/notes.css'

type Props={notes:Note[],save:(notes:Note[])=>boolean,warning:boolean}
const timestamp=new Intl.DateTimeFormat('es-PE',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})
const spaceError='No hay espacio suficiente para guardar los cambios. Acorta el texto o elimina una nota que ya no necesites.'
const labelFor=(note:Note)=>note.title||note.text.trim().split('\n')[0].slice(0,60)

function NoteEditor({initial,close,save}:{initial:Note,close:()=>void,save:(note:Note)=>boolean}){
  const [draft,setDraft]=useState(initial)
  const [discard,ask]=useState(false)
  const [error,fail]=useState('')
  const dirty=draft.title!==initial.title||draft.text!==initial.text||draft.color!==initial.color||draft.pinned!==initial.pinned
  useEffect(()=>{
    if(!dirty)return
    const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=true}
    window.addEventListener('beforeunload',warn)
    return ()=>window.removeEventListener('beforeunload',warn)
  },[dirty])
  function patch(changes:Partial<Note>){
    setDraft({...draft,...changes})
    fail('')
  }
  function submit(event:FormEvent){
    event.preventDefault()
    const title=draft.title.trim()
    if(!title&&!draft.text.trim())return fail('Escribe un título o el texto de la nota.')
    if(!save({...draft,title,id:initial.id||crypto.randomUUID(),updated:Date.now()}))fail(spaceError)
  }
  const cancel=()=>dirty?ask(true):close()
  if(discard)return <Dialog key="discard" title="¿Descartar los cambios?" close={()=>ask(false)}>
    <p>Si sales ahora, perderás lo que acabas de escribir.</p>
    <div className="actions">
      <button className="btn ghost" onClick={()=>ask(false)}>Seguir editando</button>
      <button className="btn danger" onClick={close}>Descartar</button>
    </div>
  </Dialog>
  return <Dialog title={initial.id?'Editar nota':'Nueva nota'} close={cancel}>
    <form className="note-editor" onSubmit={submit} data-note={draft.color}>
      <label>Título
        <input className="control" placeholder="Ponle un título si quieres" maxLength={noteLimits.title}
          value={draft.title} onChange={e=>patch({title:e.target.value})}/>
      </label>
      <div>
        <label htmlFor="note-text">Texto de la nota</label>
        <textarea id="note-text" className="control" placeholder="Escribe aquí…" rows={7} maxLength={noteLimits.text}
          value={draft.text} onChange={e=>patch({text:e.target.value})}/>
      </div>
      {draft.text.length>=noteLimits.text*.9&&<small className="note-length" role="status">
        {noteLimits.text-draft.text.length} caracteres disponibles
      </small>}
      <div className="note-options">
        <div className="note-colors" role="group" aria-label="Color de la nota">
          {(Object.keys(noteColors) as Note['color'][]).map(color=><button key={color} type="button" data-note={color}
            title={noteColors[color]} aria-label={noteColors[color]} aria-pressed={draft.color===color} onClick={()=>patch({color})}>
            {draft.color===color&&<Check size={16} strokeWidth={2.5}/>}
          </button>)}
        </div>
        <button type="button" className="note-pin" aria-pressed={draft.pinned} onClick={()=>patch({pinned:!draft.pinned})}>
          <Pin size={16} fill={draft.pinned?'currentColor':'none'}/>Fijar nota
        </button>
      </div>
      {error&&<p role="alert" className="error">{error}</p>}
      <div className="actions">
        <button type="button" className="btn ghost" onClick={cancel}>Cancelar</button>
        <button className="btn primary" type="submit"><Check size={17}/>{initial.id?'Guardar cambios':'Guardar nota'}</button>
      </div>
    </form>
  </Dialog>
}

function EmptyNotes({create}:{create:()=>void}){
  return <section className="panel notes-empty">
    <div className="notes-art" aria-hidden="true">
      <span><Pin size={21} fill="currentColor"/></span><Pencil size={38}/><Sparkles size={23}/>
    </div>
    <h2>Crea tu primera nota</h2>
    <p>Empieza con una lista de compras, una idea para el fin de semana o algo que quieras recordar.</p>
    <button className="btn subtle" onClick={create}><Pencil size={17}/>Escribir una nota</button>
  </section>
}

export function Notes({notes,save,warning}:Props){
  const [search,filter]=useState('')
  const [editor,open]=useState<Note|null>(null)
  const [deleting,remove]=useState<Note|null>(null)
  const [error,fail]=useState(false)
  const matches=findNotes(notes,search)
  const pinned=matches.filter(n=>n.pinned)
  const recent=matches.filter(n=>!n.pinned)
  function create(){
    open({id:'',title:'',text:'',color:'white',pinned:false,updated:0})
  }
  function commit(note:Note){
    const next=notes.some(n=>n.id===note.id)?notes.map(n=>n.id===note.id?note:n):[note,...notes]
    if(!save(next))return false
    if(editor&&!findNotes([note],search).length)filter('')
    open(null)
    fail(false)
    return true
  }
  function section(title:string,list:Note[]){
    if(!list.length)return null
    return <section className="notes-section">
      <h2>{title} <span>{list.length}</span></h2>
      <div className="notes-grid">
        {list.map(note=>{
          const name=labelFor(note)
          const action=note.pinned?'Desfijar':'Fijar'
          return <article className="note-card" data-note={note.color} key={note.id}>
            <button className="note-open" aria-label={'Editar '+name} onClick={()=>open(note)}>
              {note.title&&<strong>{note.title}</strong>}
              {note.text&&<span>{note.text}</span>}
            </button>
            <button className="icon-button note-pin" aria-label={action+' '+name} title={action+' nota'} aria-pressed={note.pinned}
              onClick={()=>{if(!commit({...note,pinned:!note.pinned}))fail(true)}}>
              <Pin size={17} fill={note.pinned?'currentColor':'none'}/>
            </button>
            <div className="note-foot">
              {note.updated>0&&<time dateTime={new Date(note.updated).toISOString()}>{timestamp.format(note.updated)}</time>}
              <button className="icon-button" aria-label={'Eliminar '+name} title="Eliminar nota" onClick={()=>{fail(false);remove(note)}}>
                <Trash2 size={16}/>
              </button>
            </div>
          </article>
        })}
      </div>
    </section>
  }
  return <div className="notes">
    <div className="intro">
      <div><h1>Notas</h1><p>Guarda tus ideas y fija las más importantes para tenerlas a mano.</p></div>
      <button className="btn primary" onClick={create}><Plus size={19}/>Nueva nota</button>
    </div>
    {warning&&<p className="notice" role="alert">El navegador no pudo guardar los cambios. Si cierras la pestaña, se perderán.</p>}
    {error&&!deleting&&<p className="notice" role="alert">{spaceError}</p>}
    {!notes.length?<EmptyNotes create={create}/>:<>
      <div className="control notes-search">
        <Search size={19}/>
        <input aria-label="Buscar notas" placeholder="Buscar por título o texto" value={search} onChange={e=>filter(e.target.value)}/>
        {search&&<button className="icon-button" aria-label="Limpiar búsqueda" onClick={()=>filter('')}><X size={17}/></button>}
      </div>
      {section('Fijadas',pinned)}
      {section(pinned.length?'Otras notas':'Mis notas',recent)}
      {!matches.length&&<section className="panel notes-empty" role="status">
        <SearchX size={32}/>
        <h2>No se encontraron notas</h2>
        <button className="text-button" onClick={()=>filter('')}>Ver todas las notas</button>
      </section>}
    </>}
    {editor&&<NoteEditor initial={editor} close={()=>open(null)} save={commit}/>}
    {deleting&&<Dialog title="¿Eliminar esta nota?" close={()=>{remove(null);fail(false)}}>
      <p>Se eliminará «{labelFor(deleting)}». No se puede deshacer.</p>
      {error&&<p className="error" role="alert">{spaceError}</p>}
      <div className="actions">
        <button className="btn ghost" onClick={()=>{remove(null);fail(false)}}>Cancelar</button>
        <button className="btn danger" onClick={()=>{
          if(!save(notes.filter(n=>n.id!==deleting.id)))return fail(true)
          if(notes.length===1)filter('')
          remove(null)
          fail(false)
        }}>Eliminar</button>
      </div>
    </Dialog>}
  </div>
}
