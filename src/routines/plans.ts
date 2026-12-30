import { BookOpen, Dumbbell, Droplets, House, Moon, ListChecks } from 'lucide-react'
import { zones } from './careData'
import { weekday, type PlanKind, type Routine, type PlanStep } from './model'

export const icons = {
  exercise: [Dumbbell, 'Ejercicios'],
  care: [Droplets, 'Cuidado corporal'],
  study: [BookOpen, 'Lectura y estudio'],
  home: [House, 'Hogar'],
  rest: [Moon, 'Descanso'],
  custom: [ListChecks, 'Otra actividad'],
} as const

export const week = [1,2,3,4,5,6,0]
export const dayNames = ['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado']
export const exerciseFocus=['Fuerza','Cardio','Movilidad','Core','Tren superior','Tren inferior','Otro'] as const
export const careFocus=zones
export type Template={
  kind:PlanKind,name:string,focus:string,time:string,days:number[],
  steps:Omit<PlanStep,'id'>[]
}

export function frequency(days:readonly number[]) {
  if(days.length===7)return 'Todos los días'
  if(days.length===5&&!days.includes(0)&&!days.includes(6))return 'Lunes a viernes'
  if(days.length===2&&days.includes(0)&&days.includes(6))return 'Fin de semana'
  if(days.length===1)return dayNames[days[0]]
  return week.filter(d=>days.includes(d)).map(d=>dayNames[d].slice(0,3)).join(', ')
}

export const newStep = (name='')=>({id:crypto.randomUUID(),name})
export function newRoutine(start:string,kind:PlanKind,template?:Template):Routine {
  return {
    id:crypto.randomUUID(),name:template?.name??'',kind,start,focus:template?.focus??(kind==='exercise'?exerciseFocus[0]:careFocus[0]),
    days:template?[...template.days]:[weekday(start)],time:template?.time??'',
    steps:template?template.steps.map(s=>({...s,id:crypto.randomUUID()})):[newStep()],done:{}
  }
}
