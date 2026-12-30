import { useId, type ReactNode } from 'react'
import type { Recipe } from './types'

// La luz cae desde arriba a la izquierda, tanto en la vajilla como en los alimentos.
function Plate({rim,light,shade,children}:{rim:string,light:string,shade:string,children:ReactNode}){
  const glaze=useId(),food=useId()
  return <>
    <defs>
      <linearGradient id={glaze} x2=".65" y2="1">
        <stop stopColor="#fff"/><stop offset=".55" stopColor="#fffdf4"/><stop offset="1" stopColor="#dbe6f0"/>
      </linearGradient>
      <radialGradient id={food} cx=".37" cy=".4" r=".64">
        <stop stopColor={light}/><stop offset=".69" stopColor={light}/><stop offset="1" stopColor={shade}/>
      </radialGradient>
    </defs>
    <ellipse cx="84" cy="86" rx="66" ry="65" fill="#303472" opacity=".12"/>
    <circle cx="81" cy="81" r="67" fill={rim}/>
    <circle cx="80" cy="77" r="67" fill={`url(#${glaze})`}/>
    <circle cx="80" cy="77" r="62" fill="none" stroke={rim} strokeWidth="2.4"/>
    <circle cx="80" cy="77" r="57" fill={rim} opacity=".28"/>
    <circle cx="80" cy="78" r="56" fill={`url(#${food})`}/>
    <path d="M33 41Q44 25 66 20" fill="none" stroke="white" strokeWidth="3" opacity=".85"/>
    {children}
  </>
}

function Leaves({x,y,angle=0}:{x:number,y:number,angle?:number}){
  return <g transform={`translate(${x} ${y}) rotate(${angle})`}>
    <path fill="#20764a" d="M0 2Q-14 5-17-7Q-4-12 0 2M0 1Q-3-15 9-19Q16-6 0 1"/>
    <path fill="#77bb40" d="M-1 0Q-15-1-17-7Q-4-12-1 0M1-2Q-2-15 9-19Q8-7 1-2"/>
    <path fill="none" stroke="#b4d85a" strokeWidth="1.4" d="M-11-5L1 1 7-13"/>
  </g>
}

function Palta(){
  return <g transform="rotate(20)">
    {[-2,-1,0,1,2].map(n=><g key={n} transform={`translate(${n*9} 0) rotate(${n*7})`}>
      <path fill="#29754a" d="M2-32Q-32-11-13 23Q-7 34 7 31Q-4 11 5-7L7-25Q7-32 2-32"/>
      <path fill="#8fca43" d="M2-32Q-24-10-9 20Q-4 30 7 29Q-3 10 7-4L8-25Q8-31 2-32"/>
      <path fill="#d6ea68" d="M3-30Q-13-10-4 12Q1-2 7-5L8-25Q8-31 3-30"/>
      <path fill="#f5f99d" d="M3-27Q-5-16-3-6Q-2-12 4-21Z"/>
    </g>)}
  </g>
}

function Toast(){
  const yolk=useId()
  const bread='M-38-22C-57-50-13-52 0-48C16-53 56-48 39-22L36 33Q36 43 24 43H-26Q-37 43-37 31Z'
  return <Plate rim="#db6d42" light="#fffbf3" shade="#f0e6d5">
    <defs>
      <radialGradient id={yolk} cx=".33" cy=".27" r=".72">
        <stop stopColor="#ffef72"/><stop offset=".5" stopColor="#ffbf1c"/><stop offset="1" stopColor="#ff820b"/>
      </radialGradient>
    </defs>
    <g transform="translate(78 78) rotate(-17)">
      <path d={bread} fill="#744222" opacity=".28" transform="translate(3 8)"/>
      <path d={bread} fill="#9a4926" transform="translate(0 5)"/>
      <path d={bread} fill="#d87531" stroke="#b55725" strokeWidth="1.8"/>
      <path d={bread} fill="#ffcb73" stroke="#ef9748" strokeWidth="3" transform="scale(.88)"/>
      <path d="M-28 25L14-34M-10 29L27-24M10 31L27 8" stroke="#e79042" strokeWidth="5" strokeLinecap="round"/>
      <g transform="translate(-5 -1) scale(1.05 1.13)"><Palta/></g>
      <g transform="translate(13 1)">
        <path fill="#c79758" opacity=".6" d="M-26-18Q-14-33 10-29Q31-27 29-7Q39 15 24 23Q12 36-3 28Q-33 26-29 6Q-38-5-26-18"/>
        <path fill="#fffcf1" d="M-25-21Q-14-35 8-32Q27-31 28-12Q39 10 23 20Q12 34-4 26Q-34 23-28 3Q-38-9-25-21"/>
        <path fill="#ffe8c9" d="M-29 12Q-16 30 4 22Q30 22 30-5Q39 10 23 20Q12 34-4 26Q-24 23-29 12"/>
        <circle cy="-3" r="18.5" fill="#ef9d2c" opacity=".36"/>
        <circle cy="-6" r="17.5" fill={`url(#${yolk})`}/>
        <path d="M-11-10Q-9-16-3-17" fill="none" stroke="#fffbd9" strokeWidth="3.6"/>
        <path d="M-19-12l2 1m27 24 2 1m-6 5 1-1m15-16 1-1m-39 11 1 1" stroke="#905633" strokeWidth="2.2"/>
      </g>
    </g>
  </Plate>
}

function Banana({x,y,angle}:{x:number,y:number,angle:number}){
  return <g transform={`translate(${x} ${y}) rotate(${angle})`}>
    <ellipse cy="3.5" rx="15" ry="14.5" fill="#cd8139"/>
    <ellipse rx="15" ry="14.5" fill="#ffed9b" stroke="#e5ac50" strokeWidth="1.4"/>
    <path fill="#fffbcd" d="M0-1C-7-19 9-16 6-4C17-7 16 9 3 8C1 17-15 10-8 2C-17-5-6-12 0-1"/>
    <path d="M0-1L-1-8 2-2 9 1 2 2-4 9-3 1-10-3Z" fill="#eebb65"/>
    <circle r="1.8" fill="#b77644"/>
  </g>
}

function Crumbs(){
  return <g fill="none" strokeWidth="4">
    <path stroke="#b66c3a" d="M39 80l3-1m-6 9 2 2m9-22 5 1m-3-7 3-3m14 11 3 2m-12-20 2-2m19 4 3 1m6-16 4 1m10 8 1-2m7 9 5 3m-4 8-4-1m11 7 4-2m-3 10 4 1m-55 22-1 2m11 5 2 4m-22-16-3-1m38 14 2-1m-3-30-1-3"/>
    <path stroke="#f6c25e" d="M52 84l-2 4M38 72l-1 2M58 75l1-4M62 60l4-2M72 62l2-3M86 47l4 1M90 64l3-1M101 55l-2 3M115 59l2 4M123 77l-1 4M104 79l3 1M88 99l3 3M81 118l-2 1M66 112l-1 3M55 101l-4-1"/>
  </g>
}

function Oats(){
  return <Plate rim="#378c9d" light="#f9d692" shade="#cf884b">
    <path fill="none" stroke="#ffebbe" strokeWidth="4.5" d="M32 86Q32 108 64 120M35 65Q49 30 82 31M93 39Q122 47 127 73M39 87Q46 110 72 112M49 84Q54 95 63 97M97 52Q111 55 114 65"/>
    <Crumbs/>
    <g fill="none" stroke="#945129" strokeWidth="3.2" strokeDasharray=".4 5 1 7 .3 9">
      <path d="M39 85L105 52M46 93L110 60M53 96L115 65M67 98L113 73M69 102L113 78"/>
    </g>
    {[[107,54,25],[50,85,-10],[69,107,17],[89,41,-23]].map(([x,y,a])=>
      <g key={x} transform={`translate(${x} ${y}) rotate(${a})`}>
        <path fill="#9b4f28" d="M-10-4Q-12-12-4-10Q0-14 6-9Q13-9 10-2Q15 3 8 7Q6 13-2 8Q-9 12-9 5Q-15 1-10-4"/>
        <path d="M-7 3L-9 0-5-4-7-7M-1 5Q-5 1-1-8M4 5L8 2 4-2 6-5" stroke="#eea75a" strokeWidth="3.6" fill="none"/>
      </g>
    )}
    <Banana x={40} y={62} angle={70}/><Banana x={52} y={48} angle={12}/><Banana x={69} y={42} angle={-25}/>
    <Banana x={115} y={86} angle={36}/><Banana x={105} y={102} angle={-10}/><Banana x={89} y={113} angle={-28}/>
  </Plate>
}

function Rice(){
  const chicken=useId()
  return <Plate rim="#e77238" light="#9fb943" shade="#5e822f">
    <defs>
      <radialGradient id={chicken} cx=".33" cy=".22" r=".86">
        <stop stopColor="#ffdf80"/><stop offset=".41" stopColor="#f39c32"/><stop offset=".84" stopColor="#bd501d"/><stop offset="1" stopColor="#813725"/>
      </radialGradient>
    </defs>
    <g strokeWidth="3.8" strokeDasharray="4 6.4" fill="none">
      <path stroke="#54752c" d="M34 77Q35 41 74 32T125 69Q133 113 89 122T34 77M43 68Q60 36 94 40T115 94Q92 129 62 105T43 68"/>
      <path stroke="#e3db68" d="M39 90Q56 125 85 116T119 77Q110 34 79 39T39 90M58 68L53 82Q56 103 80 105T109 79Q110 60 90 52"/>
      <path stroke="#d3d758" d="M33 79l89-7M48 48L102 116M70 35L78 112M105 50L53 104M52 56L111 105"/>
    </g>
    {[[40,91],[54,48],[75,118],[94,45],[114,99],[125,71],[58,105]].map(([x,y])=>
      <g key={x} transform={`translate(${x} ${y})`}>
        <circle r="6" fill="#287641"/><circle cy="-1" r="4" fill="#72c548"/>
        <path fill="#ef6023" stroke="#ffa739" strokeWidth="2" d="M-12-9L-5-11-3-4-10-2Z"/>
      </g>)}
    <path d="M84 30Q119 31 126 69M30 85Q30 110 61 121" fill="none" stroke="#e23a20" strokeWidth="7"/>
    <path d="M84 28Q112 30 121 52M29 85Q32 100 44 108" fill="none" stroke="#ff8f4d" strokeWidth="2.5"/>
    <g transform="translate(71 70) rotate(31)">
      <ellipse cx="8" cy="8" rx="45" ry="28" fill="#523c16" opacity=".34"/>
      <path fill="#fff6d2" stroke="#d69a5b" strokeWidth="2" d="M29-4L48-5Q55-16 60-10Q65-6 60 0Q65 8 57 11Q52 12 48 6H29Z"/>
      <path fill={`url(#${chicken})`} stroke="#a44921" strokeWidth="2.2" d="M27-13C9-19 15-34-12-32C-40-30-48-4-33 16Q-17 35 2 26Q21 14 33 15C47 16 47-11 27-13"/>
      <path fill="#a64217" opacity=".74" d="M-23-11Q-14-23-6-20L-21-5ZM-18 1Q-6-15 4-14L-14 5ZM-8 8Q-4-5 12-7L-5 11Z"/>
      <path stroke="#ffde7e" strokeWidth="3" fill="none" d="M-34-8Q-28-22-18-22M-9-26L-6-26M22-8L30-6"/>
    </g>
    <Leaves x={91} y={88} angle={40}/>
  </Plate>
}

function Salad(){
  return <Plate rim="#258870" light="#f3d293" shade="#cd8d55">
    <g strokeWidth="5" strokeDasharray=".1 7.4" fill="none">
      <path stroke="#a35a31" d="M56 44Q88 47 106 65T94 110Q66 128 45 83T58 37M70 69Q109 60 103 101L68 88Z"/>
      <path stroke="#fff0c1" d="M59 48Q89 51 102 68T90 106Q66 124 49 79T60 42M78 74Q104 68 99 99L74 90Z"/>
    </g>
    {[[53,51,-13],[90,119,28],[120,73,-4],[44,90,77]].map(([x,y,a])=>
      <g key={x} transform={`translate(${x} ${y}) rotate(${a})`}>
        <circle r="15" fill="#cdec8b" stroke="#208553" strokeWidth="4"/>
        <path d="M0-1Q-10-14 0-12Q9-13 0-1M1 1Q15-1 10 6Q5 14 1 1M-2 1Q-5 14-11 6Q-17-2-2 1" fill="#f8f8c7"/>
      </g>
    )}
    {[[47,69,-9],[64,111,36],[112,96,-22],[101,44,41]].map(([x,y,a])=>
      <g key={x} transform={`translate(${x} ${y}) rotate(${a})`}>
        <circle r="15" fill="#ef3829" stroke="#b42729" strokeWidth="1.6"/>
        <path fill="#ff9756" d="M-3-10Q-18 0-3 10L-1 2ZM3-10Q18 0 3 10L1 2Z"/>
        <path stroke="#ffe99d" strokeWidth="2.3" d="M-5 4l-1 1M-6-1l-2-2M4-4l2-1M6 3l2 2"/>
        <path d="M-11-7L-7-11" fill="none" stroke="#ffcab3" strokeWidth="3"/>
      </g>)}
    <g transform="translate(85 64) rotate(13) scale(.83)"><Palta/></g>
    <g stroke="#b15591" fill="none" strokeWidth="4">
      <path d="M61 80Q82 111 108 75M64 101Q90 115 103 94M60 45Q74 19 99 34"/>
    </g>
    <Leaves x={83} y={93} angle={-45}/>
  </Plate>
}

function Soup(){
  return <Plate rim="#336593" light="#ffb328" shade="#e35a13">
    <path d="M41 52Q57 28 89 35T124 77Q121 114 86 119T39 95Q26 59 66 49T107 74Q108 92 91 98T61 89Q53 72 73 65"
      fill="none" stroke="#d75817" strokeWidth="8" opacity=".42"/>
    <path d="M42 52C75 12 140 50 118 94C99 131 34 123 37 79C40 46 93 29 106 68C115 100 71 108 62 84Q56 66 80 63C49 76 79 106 97 84C115 57 72 35 48 66C21 107 99 133 115 91C133 46 77 19 42 52" fill="#fff1bf"/>
    <path fill="none" stroke="#ffdc63" strokeWidth="3" d="M30 77Q32 53 49 41M50 110Q62 122 78 122"/>
    <g fill="#ffebad"><circle cx="118" cy="53" r="4"/><circle cx="111" cy="46" r="2"/><circle cx="46" cy="92" r="3"/></g>
    {[[74,75,32],[91,76,54],[76,59,-34],[64,93,17],[90,100,57],[55,53,64],[110,94,-12],[76,105,10]].map(([x,y,a])=>
      <g key={y} transform={`translate(${x} ${y}) rotate(${a})`}>
        <path d="M0-7Q-7 4 0 7Q7 4 0-7" fill="#698324" stroke="#526522" strokeWidth="1.2"/>
        <path d="M-1 3V-1" stroke="#b4cb52" strokeWidth="1.5"/>
      </g>
    )}
  </Plate>
}

function Yogurt(){
  return <Plate rim="#a05283" light="#fffaf1" shade="#e7d7ea">
    <path fill="none" stroke="#eaddeb" strokeWidth="4" d="M57 36Q88 22 106 43M42 91Q46 120 86 115T126 70M59 69Q49 101 77 103M89 113Q110 104 108 91"/>
    <Crumbs/>
    <Banana x={85} y={41} angle={37}/><Banana x={105} y={51} angle={5}/><Banana x={117} y={68} angle={-19}/>
    {[[48,61,23],[69,71,-14],[61,99,-63]].map(([x,y,a])=>
      <g key={x} transform={`translate(${x} ${y}) rotate(${a})`}>
        <path fill="#e52347" stroke="#b32149" strokeWidth="1.5" d="M-14-7C-14-21 13-23 15-8Q16 6 3 18Q0 21-4 17Q-13 9-14-7"/>
        <path fill="#ff7167" d="M-10-6C-8-15 10-15 11-7Q12 1 0 15Q-12 0-10-6"/>
        <path fill="#ffd9ad" d="M-5-7Q2-13 6-7L0 9Z"/>
        <path d="M-9-10l1-1m15 1 1 1m-7-4h1M-10-2v1M10-3v1M5 6v1M-5 5v1" fill="none" stroke="#fff1b2" strokeWidth="2.3"/>
      </g>)}
    {[[66,38],[39,83],[108,102],[93,111],[95,90],[72,118],[119,87]].map(([x,y])=>
      <g key={x} transform={`translate(${x} ${y})`}>
        <circle r="9.8" fill="#303268"/><circle cx="-1.2" cy="-2" r="7.3" fill="#5459a2"/>
        <path fill="#28265b" d="M3-6L4-3 8-2 5 0 5 3 2 1-1 2 0-1-2-4 1-4Z"/>
        <path d="M-6-3l2-2" stroke="#afb4ee" strokeWidth="2.5"/>
      </g>)}
  </Plate>
}

function Homemade({slot}:{slot:Recipe['slot']}){
  const rim={Desayuno:'#df7740',Almuerzo:'#289771',Cena:'#3969c0',Merienda:'#ae578e'}[slot]
  return <Plate rim={rim} light="#fffbef" shade="#d8e4f1">
    <g transform="translate(80 78) rotate(32)">
      <path fill={rim} d="M-24-43L-21-23H-18L-17-45H-13L-12-23H-9L-6-43H-2L-3-21Q-4-14-11-13L-8 38Q-8 45-15 45Q-22 45-22 38L-19-13Q-26-14-27-22L-28-43ZM14-11C-3-21 3-46 17-46S37-21 20-11L23 38Q23 45 17 45Q10 45 10 38Z"/>
      <path d="M-17 12v26M15 12v26M11-26Q8-34 15-40" fill="none" stroke="#fff" strokeWidth="2.5" opacity=".68"/>
    </g>
    <Leaves x={52} y={65} angle={-27}/>
  </Plate>
}

const artwork:Record<string,()=>ReactNode>={
  'idea-tostada':Toast,'idea-avena':Oats,'idea-arroz':Rice,
  'idea-quinua':Salad,'idea-zapallo':Soup,'idea-yogur':Yogurt
}

export function DishArt({dish}:{dish:Recipe}){
  const Illustration=Object.hasOwn(artwork,dish.id)?artwork[dish.id]:undefined
  return <svg aria-hidden="true" width="100%" height="100%" viewBox="0 0 160 160" strokeLinecap="round" strokeLinejoin="round">
    {Illustration?<Illustration/>:<Homemade slot={dish.slot}/>}
  </svg>
}
