import { useId } from 'react'
import type { Goal } from './model'

function Trees({x, y, size = 1}: {x: number, y: number, size?: number}) {
  return <g transform={`translate(${x} ${y}) scale(${size})`}>
    <path fill="#24695e" d="M-2 0v-7q-11-3-3-33Q0-64 5-40Q13-10 2-7v7z"/>
    <path fill="#529565" d="M-4-9q-8-9 2-39l3-5-3 24-3 6 3-1z"/>
    <path fill="#3c8663" d="M8 0v-5q-7-4-1-24 3-15 6 0 6 20-2 24v5z"/>
    <path fill="#86b952" d="M8-7q-6-4 2-30z"/>
  </g>
}

function Hills() {
  return <>
    <path fill="#92c7bc" d="M0 46q21 7 39 23 22-2 45 8L185 64l18-13 19-5 18-10v60H0Z"/>
    <path fill="#67af91" d="M0 69q36-12 89 18 85 5 151-26v38H0Z"/>
    <path fill="#bedc79" d="M0 78q90 16 240-1v35H0Z"/>
    <path fill="#96c566" d="M0 100q120-16 240-9v21H0Z"/>
    <path fill="#70ae63" d="M0 112v-9q49-7 92 6 112-17 148-6v9Z"/>
  </>
}

function Garden() {
  return <>
    <Trees x={54} y={91} size={1.2}/><Trees x={187} y={86} size={1.3}/>
    <ellipse cx="127" cy="94" rx="75" ry="2" fill="#4d9257"/>
    <path fill="#377d60" d="M27 94q1-13 14-10 5-15 15-3 15-6 20 12ZM165 94q4-18 15-12 9-14 19 0 14-3 17 12Z"/>
    <path fill="#7ab64b" d="M20 95q4-11 14-7 5-12 17-3 13-3 15 10ZM171 95q2-8 10-7 6-10 16-3 13-5 16 4 9-5 12 6Z"/>
    <path stroke="#ffdb61" strokeWidth="3.5" strokeLinecap="round" d="M38 89h.1m5-3h.1m3 6h.1M195 90h.1m8-3h.1m3 4h.1"/>
  </>
}

function House() {
  return <>
    <Hills/>
    <path fill="#ffe1a6" d="M97 92h20l-14 20H59Z"/>
    <path fill="#ca6538" d="M139 19h11v25h-11z"/>
    <path fill="#f8924a" d="M137 17h15v5h-15Z"/>
    <path fill="#f6d89e" d="M70 48h100v44H70Z"/>
    <path fill="#cc9a72" d="M70 48h100v9H70Z"/>
    <path fill="#e4783c" d="M61 50 80 28h80l19 22z"/>
    <path fill="none" stroke="#ffc171" strokeWidth="2" d="M78 31h84M73 37h94M68 43h104"/>
    <path fill="#b44c32" d="M61 48h118v4H61Z"/>
    <path fill="#fff3d2" d="M77 91V46l28-24 28 24v45Z"/>
    <path fill="#a5412a" d="m66 49 39-34 39 34h-10l-29-25-29 25Z"/>
    <path fill="none" stroke="#f68b42" strokeWidth="4" strokeLinejoin="round" d="m65 48 40-34 40 34"/>
    <path fill="#236078" d="M95 91V70a10 10 0 0 1 20 0v21Z"/>
    <path fill="#46939a" d="M99 91V70a6 6 0 0 1 12 0v21Z"/>
    <circle cx="109" cy="77" r="1.6" fill="#ffe19b"/>
    {[[97,36],[139,61]].map(([x,y])=><g key={x} transform={`translate(${x} ${y})`}>
      <path fill="#34778e" d="M-5 0h5v16h-5Zm22 0h5v16h-5Z"/>
      <path fill="#7ebfd1" d="M1 0h15v16H1Z"/>
      <path fill="#427a93" d="M1 0h15L1 16Z"/>
      <path stroke="#fff8e6" strokeWidth="1.6" fill="none" d="M1 0h15v16H1ZM8 0v16M1 7h15"/>
      <path fill="#c16846" d="M-1 16h19v3H-1Z"/>
    </g>)}
    <Garden/>
    <path fill="#fff2d3" d="M89 90h32v3H89ZM85 94h40v3H85Z"/>
  </>
}

function Apartment() {
  return <>
    <path fill="#a4cddd" d="M0 91V61h22v16h10V47h24v15h18v18h92V48h17V35h19v40h12V51h26v40Z"/>
    <path fill="#78b8be" d="M0 96V81h10V70h13v10h20V62h19v16h120V64h29v15h11V66h18v30Z"/>
    <path fill="#c3dc91" d="M0 87q124-6 240 2v23H0Z"/>
    <path fill="#eee4cd" d="M90 92h35l32 20H64Z"/>
    <path fill="#d98053" d="M75 93V27h28V10h28v9h25v74Z"/>
    <path fill="#f4af69" d="M103 11h17v78h-17Z"/>
    <path fill="#fff3d6" d="M75 33h34v60H75ZM125 18h40v75h-40Z"/>
    <path fill="#375d79" d="M73 30h38v4H73ZM122 15h46v4h-46ZM112 78h10v15h-10Z"/>
    {[0,1,2,3,4].map(i=><g key={i} transform={`translate(0 ${i*15})`}>
      {i>0&&<path fill="#4c92a6" d="M79 23h8v10h-8Zm11 0h13v10H90Z"/>}
      <path fill="#3b728f" d="M129 21h13v10h-13Zm16 0h13v10h-13Z"/>
      <path fill="#89c7d0" d="M129 31l10-10h3v10ZM145 31l10-10h3v10Z"/>
      <path fill="#216370" d="M113 21h4v9h-4Z"/>
      {i<4&&<>
        <path fill="#c39e83" d="M76 34h32v2H76Zm50-2h39v3h-39Z"/>
        <path fill="#fffaf0" d="M71 31h40v3H71Zm51-2h47v4h-47Z"/>
        <path stroke="#386079" strokeWidth="1.4" fill="none" d="M73 31v-4h35v4m16-2v-4h42v4"/>
        <path transform={i%2?'translate(-15 0)':''} fill="#4c9864" d="M153 29q-4-9 3-5 6-8 7 0 6-2 1 5Z"/>
      </>}
    </g>)}
    <Garden/>
    <path fill="#fff4d9" d="M107 93h20v2h-20ZM104 96h26v2h-26Z"/>
  </>
}

function Land() {
  return <>
    <Hills/>
    <path fill="#f2d091" d="M0 91q33-8 66-9l41 25 133-21v10l-128 16H94L59 87 0 95Z"/>
    <path fill="#74b753" d="m65 75 87-13 33 20-78 16Z"/>
    <path fill="#c3dd52" d="m65 72 87-13 33 20-78 16Z"/>
    <path fill="none" stroke="#fff" strokeDasharray="5 3" strokeWidth="2.5" d="m65 72 87-13 33 20-78 16Z"/>
    <path stroke="#945b3d" strokeWidth="3" strokeLinecap="round" d="M65 72v-9m87-4v-9m33 29v-9m-78 25v-9"/>
    <Trees x={35} y={81} size={.82}/><Trees x={205} y={73}/>
    <ellipse cx="123" cy="76" rx="17" ry="3.5" fill="#70ae53"/>
    <path fill="#d84632" d="M122 76c-4-5-25-25-25-40a25 25 0 0 1 50 0c0 15-21 35-25 40Z"/>
    <path fill="#ff6950" d="M122 76c-4-5-25-25-25-40a24 24 0 0 1 48 0c0 12-17 30-23 40Z"/>
    <circle cx="121" cy="35" r="12" fill="#fffaf1"/>
    <path fill="none" stroke="#ffad88" strokeWidth="3" strokeLinecap="round" d="M102 33a19 19 0 0 1 15-16"/>
  </>
}

function Car() {
  return <>
    <Hills/>
    <path fill="#7391ab" d="M0 81h240v31H0Z"/>
    <path fill="#4e7392" d="M0 81h240v4H0Z"/>
    <path stroke="#fcf6dc" strokeWidth="3" strokeDasharray="55 24" d="M-12 106h270"/>
    <ellipse cx="121" cy="94" rx="80" ry="5" fill="#344e68"/>
    <path fill="#24415e" d="M50 72h143v16H50Z"/>
    <path stroke="#24415e" strokeWidth="9" d="M68 73q13-12 26 0m51 0q13-12 26 0"/>
    <path fill="#2672d9" d="M48 82V65l6-4 7-19q4-11 23-12h36q15 0 23 9l19 17 23 5q9 2 10 13v9h-21q-3-17-16-17t-16 18H97q-2-18-16-18T65 84Z"/>
    <path fill="#54a9ff" d="M51 62h107l28 3q5 0 7 6h-20q-18-15-32 1H97q-15-16-30-1H49Z"/>
    <path fill="#f8fcff" d="m55 57 7-18q4-9 21-10h37q14 0 21 7l20 20Z"/>
    <path fill="#25465f" d="M62 55l6-14q2-6 13-6h10l-3 20Zm32 0 3-20h21l5 20Zm35 0-5-20q9 0 15 6l14 14Z"/>
    <path fill="#649dbc" d="m67 55 14-20h9L77 55Zm33 0 14-20h4l2 10-7 10Zm29 0-3-18 18 18Z"/>
    <path fill="none" stroke="#164d9f" strokeWidth="2" d="M97 65h9m-14-7v9m39-10 4 23h-32"/>
    <path fill="#164d9f" d="M127 52q-8 0-6 7h12q0-7-6-7Z"/>
    <path fill="#ffe497" d="M175 64h10q5 0 7 8h-10q-5 0-7-8Z"/>
    <path fill="#ff714a" d="M47 62h10v10H47Z"/>
    <path stroke="#e4eef6" strokeWidth="5" strokeLinecap="round" d="M47 82h15m115 0h18"/>
    {[81,158].map(x=><g key={x}>
      <circle cx={x} cy="83" r="14" fill="#172f4b"/>
      <circle cx={x} cy="83" r="8" fill="#dfeaf4"/>
      <circle cx={x} cy="83" r="4" fill="#6d8ea8"/>
    </g>)}
  </>
}

function Trip() {
  return <>
    <path fill="#5fcad0" d="M0 68h240v44H0Z"/>
    <path stroke="#b8f4eb" strokeWidth="2" d="M12 76h43m-27 5h52m81-4h23m10-4h30"/>
    <path fill="#ffe29f" d="M0 88q71-8 140 0t100-8v32H0Z"/>
    <path fill="none" stroke="#fff" strokeWidth="2" strokeDasharray="4 4" d="M166 42q-29 21-21 28c16 10 29-19-16-6"/>
    <g transform="translate(172 34) rotate(-29)">
      <path fill="#3788be" d="m-18-4-12-13h-6l4 17L-9 1l-9-23h8L12-3Z"/>
      <path fill="#fff" d="M-34-5h52Q29-5 32 0 30 6 13 6h-35q-10-1-12-11Z"/>
      <path fill="#beddef" d="M-31 0h63Q28 6 13 6h-35q-6-1-9-6Z"/>
      <path fill="#2876ac" d="M1 1h12L-9 22h-8Z"/>
      <path stroke="#2b5878" strokeWidth="2.5" strokeLinecap="round" strokeDasharray=".6 5" d="M-16-1H18"/>
    </g>
    <ellipse cx="99" cy="98" rx="49" ry="4" fill="#edb16e"/>
    <path stroke="#244763" strokeWidth="5" strokeLinecap="round" fill="none" d="M81 95v3m36-3v3M88 37V16h21v21"/>
    <rect x="65" y="33" width="68" height="62" rx="9" fill="#ca5c2c"/>
    <rect x="65" y="33" width="61" height="58" rx="9" fill="#ffac35"/>
    <path fill="#ffca55" d="M74 33h43q7 0 8 9H66q1-9 8-9Z"/>
    <path stroke="#9a4930" strokeWidth="5" d="M78 33v62m36-62v62"/>
    <path stroke="#ffe692" strokeWidth="3" fill="none" d="M73 55h10v9H73Zm36 0h10v9h-10Z"/>
    <g transform="translate(88 50) rotate(-10)">
      <rect width="17" height="21" rx="2" fill="#fff"/>
      <circle cx="9" cy="8" r="5" fill="#ff8e38"/>
      <path fill="#3bada2" d="M2 10h13v7H2Z"/>
    </g>
  </>
}

function Piggy() {
  return <>
    <ellipse cx="119" cy="98" rx="58" ry="5" fill="#d3b7e8"/>
    <path fill="none" stroke="#f0768d" strokeWidth="4" strokeLinecap="round" d="M84 62q-20 3-17-6c3-9 16 2 2 6q-11 2-13-7"/>
    <path stroke="#ec7695" strokeWidth="12" strokeLinecap="round" d="M97 85v8m43-8v8"/>
    <ellipse cx="120" cy="64" rx="43" ry="31" fill="#ef7597"/>
    <ellipse cx="120" cy="61" rx="42" ry="28" fill="#ff9fb1"/>
    <path fill="#ff9fb1" d="M132 40q2-11 16-12 7-1 5 7l-4 17Z"/>
    <path fill="#e36487" d="M138 40q4-7 11-7l-2 14Z"/>
    <path fill="none" stroke="#ffc6cd" strokeWidth="4" strokeLinecap="round" d="M85 60q3-10 13-15"/>
    <path stroke="#8a4465" strokeWidth="4" strokeLinecap="round" d="M106 40h19"/>
    <circle cx="145" cy="56" r="3.4" fill="#473853"/>
    <ellipse cx="140" cy="66" rx="6" ry="3" fill="#fa788c"/>
    <rect x="154" y="58" width="16" height="18" rx="7" fill="#ef7392"/>
    <rect x="159" y="58" width="13" height="17" rx="6" fill="#ffb8be"/>
    <path stroke="#b74569" strokeWidth="2.5" strokeLinecap="round" d="M164 65v3m4-3v3"/>
    <circle cx="115" cy="20" r="13" fill="#e78428"/>
    <circle cx="115" cy="18" r="12" fill="#ffcc45"/>
    <circle cx="115" cy="18" r="9" fill="#ffb322" stroke="#ffe798" strokeWidth="2"/>
    <path fill="#fff2bf" d="m115 12 2 4 4 2-4 2-2 4-2-4-4-2 4-2Z"/>
    <path fill="#ffad37" d="M68 19q1 11 10 12-9 1-10 12-2-11-10-12 8-1 10-12Zm113 14q2 9 9 10-7 1-9 10-1-9-9-10 8-1 9-10Z"/>
  </>
}

const scenes = {
  Casa: [House, '#a8ddff', '#fff6d9'],
  Departamento: [Apartment, '#bdcef9', '#fff4ed'],
  Terreno: [Land, '#a7e8de', '#fffacd'],
  Auto: [Car, '#ffcfb1', '#fff6d5'],
  Viaje: [Trip, '#8dd9ff', '#fffdf2'],
  'Otra meta': [Piggy, '#d9ceff', '#ffe9f0'],
} as const

export function GoalArt({kind}: {kind: Goal}) {
  const sky = useId()
  const [Scene, top, bottom] = scenes[kind]
  return <svg viewBox="0 0 240 112" width="100%" preserveAspectRatio="xMidYMid slice"
    aria-hidden="true" focusable="false" style={{display:'block'}}>
    <defs>
      <linearGradient id={sky} x2="0" y2="1">
        <stop stopColor={top}/>
        <stop offset=".77" stopColor={bottom}/>
      </linearGradient>
    </defs>
    <path fill={`url(#${sky})`} d="M0 0h240v112H0Z"/>
    {kind!=='Otra meta'&&<>
      {kind!=='Viaje'&&<circle cx="185" cy="26" r="15" fill="#fff7ce"/>}
      <path fill="#fff" opacity=".8" d="M9 32q3-6 12-5 6-18 20-5 11-4 14 6 9 0 10 4ZM175 40q4-5 10-4 5-11 14-6 9-9 17 5 10-1 13 5Z"/>
    </>}
    <Scene/>
  </svg>
}
