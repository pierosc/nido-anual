import { BookOpen, Dumbbell, Droplets, House, Moon, ListChecks } from 'lucide-react'
import { weekday, type Routine } from './model'

export const icons = {
  exercise: [Dumbbell, 'Ejercicio'],
  care: [Droplets, 'Cuidado personal'],
  study: [BookOpen, 'Lectura y estudio'],
  home: [House, 'Hogar'],
  rest: [Moon, 'Descanso'],
  custom: [ListChecks, 'Otra actividad'],
} as const

export const week = [1,2,3,4,5,6,0]
export const dayNames = ['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado']
export const templates = [
  {kind:'exercise',name:'Ejercicio',days:[1,3,5],time:'07:00',
    steps:['Calentamiento · 5 min','Circuito de fuerza · 3 rondas','Estiramientos · 5 min']},
  {kind:'care',name:'Cuidado facial',days:week,time:'21:00',
    steps:['Limpiar el rostro','Aplicar sérum','Aplicar crema hidratante']},
  {kind:'study',name:'Lectura',days:[1,2,3,4,5],time:'20:00',
    steps:['Elegir un capítulo','Leer durante 20 min','Anotar una idea']},
] as const
export type Template = typeof templates[number]

export function frequency(days:readonly number[]) {
  if(days.length===7)return 'Todos los días'
  if(days.length===5&&!days.includes(0)&&!days.includes(6))return 'Lunes a viernes'
  if(days.length===2&&days.includes(0)&&days.includes(6))return 'Fin de semana'
  if(days.length===1)return dayNames[days[0]]
  return week.filter(d=>days.includes(d)).map(d=>dayNames[d].slice(0,3)).join(', ')
}

export const newStep = (name='')=>({id:crypto.randomUUID(),name})
export function newRoutine(start:string,template?:Template):Routine {
  return {
    id:crypto.randomUUID(),name:template?.name??'',kind:template?.kind??'custom',start,
    days:template?[...template.days]:[weekday(start)],time:template?.time??'',
    steps:template?template.steps.map(newStep):[newStep()],done:{}
  }
}
