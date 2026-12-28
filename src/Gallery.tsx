import { useEffect, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import '../app/gallery.css'

const rotationMs = 2800
const scenes = [
  ['ahorro-casa', 'Ahorrar en pareja para la primera vivienda'],
  ['ahorro-estudios', 'Ahorrar para la universidad entre amigas'],
  ['plan-mensual', 'Organizar juntos el presupuesto del mes'],
  ['plan-viaje', 'Planificar el presupuesto de un viaje entre amigas'],
] as const

export function Gallery({ start = 0 }: { start?: number }) {
  const [index, setIndex] = useState(start)
  const [playing, setPlaying] = useState(() => !matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [visible, setVisible] = useState(!document.hidden)
  useEffect(() => {
    const change = () => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', change)
    return () => document.removeEventListener('visibilitychange', change)
  }, [])
  useEffect(() => {
    if (!playing || !visible) return
    const timer = window.setTimeout(() => setIndex((index + 1) % scenes.length), rotationMs)
    return () => window.clearTimeout(timer)
  }, [index, playing, visible])
  return <>
    <div className="gallery-frame" aria-hidden="true">
      {scenes.map(([file], i) => <img key={file} className={index === i ? 'show' : ''}
        fetchPriority={start === i ? 'high' : 'low'} src={'./' + file + '.webp'} alt="" />)}
    </div>
    <div className="gallery-controls" role="group" aria-label="Galería de ilustraciones">
      {scenes.map(([file, title], i) => <button key={file} type="button" title={title}
        aria-label={title} aria-pressed={index === i} onClick={() => setIndex(i)}><span/></button>)}
      <button type="button" aria-label={playing ? 'Pausar galería' : 'Reanudar galería'}
        title={playing ? 'Pausar galería' : 'Reanudar galería'} onClick={() => setPlaying(!playing)}>
        {playing ? <Pause size={13} fill="currentColor"/> : <Play size={13} fill="currentColor"/>}
      </button>
    </div>
  </>
}
