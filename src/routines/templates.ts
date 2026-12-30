import { week, type Template } from './plans'

const timed=(name:string,minutes:number)=>({name,minutes})
const strength=(name:string,sets:number,reps:number,rest:number)=>({name,sets,reps,rest})

export const workouts:Template[]=[
  {kind:'exercise',focus:'Fuerza',name:'Fuerza en casa',days:[1,3,5],time:'07:00',steps:[
    timed('Calentamiento',5),strength('Sentadillas',3,10,60),strength('Flexiones en pared',3,8,60),
    strength('Puente de glúteos',3,10,60),timed('Vuelta a la calma',5)
  ]},
  {kind:'exercise',focus:'Cardio',name:'Caminata al aire libre',days:[2,4,6],time:'08:00',steps:[
    timed('Caminata suave',5),timed('Caminata a paso ligero',20),timed('Caminata suave de regreso',5)
  ]},
  {kind:'exercise',focus:'Movilidad',name:'Movilidad de mañana',days:[1,2,3,4,5],time:'07:30',steps:[
    timed('Movilidad de hombros',2),timed('Rotaciones de tronco',2),timed('Movilidad de cadera',3),timed('Movilidad de tobillos',2)
  ]},
  {kind:'exercise',focus:'Tren superior',name:'Brazos y espalda',days:[1,4],time:'18:00',steps:[
    timed('Calentamiento',5),strength('Remo con mancuernas',3,10,60),strength('Curl de bíceps',3,10,60),
    strength('Press de hombros',3,8,60),timed('Vuelta a la calma',4)
  ]},
  {kind:'exercise',focus:'Tren inferior',name:'Piernas y glúteos',days:[2,5],time:'18:00',steps:[
    timed('Calentamiento',5),strength('Sentadillas',3,10,60),strength('Zancadas alternas',3,10,60),
    strength('Elevaciones de talones',2,12,45),strength('Puente de glúteos',3,10,60)
  ]},
  {kind:'exercise',focus:'Core',name:'Estabilidad y abdomen',days:[3,6],time:'09:00',steps:[
    timed('Calentamiento',4),strength('Extensión alterna en cuatro apoyos',2,8,45),
    strength('Marcha de glúteos en puente',2,10,45),strength('Abdominales en bicicleta',2,10,45)
  ]}
]

export const treatments:Template[]=[
  {kind:'care',focus:'Rostro',name:'Rostro por la mañana',days:week,time:'08:00',steps:[
    {name:'Limpieza facial'},{name:'Crema hidratante'},{name:'Protector solar'}
  ]},
  {kind:'care',focus:'Rostro',name:'Rostro por la noche',days:week,time:'21:00',steps:[
    {name:'Retirar el maquillaje'},{name:'Limpieza facial'},{name:'Hidratación de noche'}
  ]},
  {kind:'care',focus:'Cabello',name:'Día de lavado',days:[3,6],time:'08:30',steps:[
    {name:'Champú'},{name:'Acondicionador'},{name:'Secado y peinado'}
  ]},
  {kind:'care',focus:'Cuerpo',name:'Después de la ducha',days:week,time:'08:15',steps:[
    {name:'Secado'},{name:'Crema corporal'},{name:'Desodorante'}
  ]},
  {kind:'care',focus:'Manos',name:'Manos y uñas',days:[0],time:'17:00',steps:[
    {name:'Limar las uñas'},{name:'Cuidado de cutículas'},{name:'Crema de manos'}
  ]},
  {kind:'care',focus:'Pies',name:'Cuidado de pies',days:[2,5],time:'20:30',steps:[
    {name:'Lavado'},{name:'Secado'},{name:'Crema de pies'}
  ]},
  {kind:'care',focus:'Boca',name:'Higiene bucal',days:week,time:'21:30',steps:[
    {name:'Hilo dental'},{name:'Cepillado'},{name:'Limpieza de la lengua'}
  ]}
]
