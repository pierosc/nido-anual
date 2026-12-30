import { useId } from 'react'

function Sprig({x,y,scale=1,angle=0}:{x:number,y:number,scale?:number,angle?:number}){
  return <g transform={`translate(${x} ${y}) rotate(${angle}) scale(${scale})`}>
    <path fill="#408879" d="M0 0Q2-25-14-50Q5-30 2 0Z"/>
    <path fill="#63ac8f" d="M-7-35Q-28-40-23-61Q-4-55-7-35M-4-24Q-23-20-31-38Q-9-39-4-24"/>
    <path fill="#399486" d="M-6-31Q-10-49 5-55Q11-39-6-31M0-12Q-1-31 16-34Q16-18 0-12"/>
    <path fill="#78c3a1" d="M1-6Q-17-1-24-20Q-7-20 1-6"/>
    <path fill="none" stroke="#c9efd2" strokeWidth="1.2" strokeLinecap="round" d="M-9-39L-18-54M-7-26L-24-34M2-17L12-29"/>
  </g>
}

function Dumbbell({back=false}:{back?:boolean}){
  const [edge,side,face,top] = back
    ? ['#15777e','#19989a','#2fc1b0','#85e7ce']
    : ['#1a407e','#2e62b5','#4588e8','#92c9ff']
  return <g transform={back?'translate(178 63) rotate(13) scale(.92)':'translate(158 83) rotate(-9)'}>
    {[-27,27].map(x=><g key={x} transform={`translate(${x})`}>
      <path fill={edge} d="M-16-10-6-17H5L16-9V9L6 17H-5L-16 9Z"/>
      <path fill={side} d="M-16-10H-4V9H-16Z"/>
      <path fill={top} d="M-16-10-6-17H5L-5-9Z"/>
      <path fill={face} d="M-6-9 5-17 16-9V9L5 17-6 9Z"/>
      <path fill="none" stroke={top} strokeWidth="1.6" strokeLinecap="round" d="M-4-7 5-14 13-8"/>
      <ellipse cx="5" rx="6.8" ry="9" fill={side}/>
      <ellipse cx="5" rx="4.4" ry="6.3" fill={edge}/>
      {x<0&&<>
        <path fill={edge} d="M5-5H38V5H5Q0 0 5-5"/>
        <path fill={side} d="M5-5H38V2H4Q2-1 5-5"/>
        <path stroke={top} strokeWidth="2" d="M6-3H37"/>
      </>}
    </g>)}
  </g>
}

function Exercise(){
  const bottle=useId()
  return <>
    <defs>
      <linearGradient id={bottle}>
        <stop stopColor="#16b8b6"/><stop offset=".28" stopColor="#53e5d6"/>
        <stop offset=".65" stopColor="#1bc9c2"/><stop offset="1" stopColor="#06949d"/>
      </linearGradient>
    </defs>
    <ellipse cx="112" cy="94" rx="33" ry="4" fill="#379f96" opacity=".35"/>
    <path fill="none" stroke="#245284" strokeWidth="5" d="M117 25C143 19 140 41 122 42"/>
    <path fill={`url(#${bottle})`} d="M93 28H119Q119 33 123 37Q126 40 126 46V86Q126 94 118 94H94Q86 94 86 86V46Q86 40 89 37Q93 33 93 28"/>
    <path fill="#028690" opacity=".52" d="M86 84Q108 90 126 84V87Q126 94 118 94H94Q86 94 86 87Z"/>
    <path stroke="#aaffec" strokeLinecap="round" strokeWidth="3" fill="none" d="M92 61V46Q92 42 95 39M92 68V71"/>
    <path fill="#194877" d="M99 14H112V25H99Z"/>
    <rect x="98" y="12" width="15" height="6" rx="2.5" fill="#3267a4"/>
    <rect x="90" y="21" width="32" height="12" rx="4" fill="#173b68"/>
    <rect x="90" y="21" width="31" height="8" rx="3.5" fill="#2e5c94"/>
    <path stroke="#6794c7" strokeWidth="2" strokeLinecap="round" d="M95 24V27M99 24V27M103 24V27"/>
    <path fill="#f6ffdd" d="M110 46 98 63H105L102 76 116 57H108Z"/>
    <Dumbbell back/>
    <ellipse cx="152" cy="101" rx="46" ry="4" fill="#287596" opacity=".28"/>
    <Dumbbell/>
    <path stroke="#38b8aa" strokeWidth="3.2" strokeLinecap="round" d="M72 61 61 58M72 53 64 45M79 47 75 36"/>
  </>
}

function Care(){
  const rose=useId(),gold=useId()
  return <>
    <defs>
      <linearGradient id={rose}>
        <stop stopColor="#f88780"/><stop offset=".24" stopColor="#ffbbb0"/>
        <stop offset=".65" stopColor="#ff9991"/><stop offset="1" stopColor="#e46172"/>
      </linearGradient>
      <linearGradient id={gold}>
        <stop stopColor="#d08152"/><stop offset=".32" stopColor="#ffe5a4"/>
        <stop offset=".66" stopColor="#f3b773"/><stop offset="1" stopColor="#ba6350"/>
      </linearGradient>
    </defs>
    <Sprig x={108} y={92} angle={-18} scale={.86}/>
    <Sprig x={188} y={94} angle={38}/>
    <ellipse cx="150" cy="95" rx="64" ry="5" fill="#c46169" opacity=".24"/>
    <path fill={`url(#${rose})`} d="M93 19H139L131 79Q130 84 126 84H106Q102 84 101 79Z"/>
    <path fill="#fff7ed" d="M96 43Q115 51 136 43L133 66Q115 71 99 66Z"/>
    <path fill="#ee7e77" d="M116 62Q105 55 115 49Q119 56 116 62M117 62Q118 54 125 54Q125 61 117 62M115 62Q108 63 106 56Q112 56 115 62"/>
    <rect x="93" y="17" width="46" height="6" rx="1.5" fill="#e36a77"/>
    <path stroke="#ffc1b4" strokeWidth="3" strokeDasharray="1 2" d="M95 20H138"/>
    <path stroke="white" strokeWidth="2.5" opacity=".58" strokeLinecap="round" d="M100 28 101.5 40"/>
    <rect x="103" y="82" width="26" height="12" rx="3" fill={`url(#${gold})`}/>
    <path fill="#86536b" d="M167 19H176V32H167Z"/>
    <path fill="#ac6372" d="M164 21V17Q164 14 168 14H192L198 18 196 21 190 19H181V21Z"/>
    <rect x="160" y="26" width="23" height="13" rx="3" fill={`url(#${gold})`}/>
    <rect x="151" y="36" width="41" height="58" rx="10" fill={`url(#${rose})`}/>
    <path stroke="#ffded2" fill="none" strokeLinecap="round" strokeWidth="3" d="M157 51V46Q157 42 161 42"/>
    <path fill="#fff4d9" d="M151 55H192V79H151Z"/>
    <path fill="#faad70" d="M172 60Q173 65 178 66Q173 67 172 73Q171 67 166 66Q171 65 172 60"/>
    <ellipse cx="142" cy="102" rx="37" ry="3.8" fill="#b45463" opacity=".25"/>
    <rect x="112" y="75" width="57" height="27" rx="8" fill="#efac9f"/>
    <rect x="112" y="75" width="53" height="24" rx="8" fill="#fff8ec"/>
    <rect x="111" y="68" width="59" height="11" rx="3" fill={`url(#${gold})`}/>
    <path stroke="#ffedc8" strokeWidth="1.5" d="M113 70H167"/>
    <path stroke="#e77e73" strokeLinecap="round" strokeWidth="2.5" d="M129 87H151M134 92H146"/>
  </>
}

function Book({x,y,cover,spine}:{x:number,y:number,cover:string,spine:string}){
  return <g transform={`translate(${x} ${y})`}>
    <path fill={cover} d="M8 0H97Q100 0 98 4Q94 10 98 14Q100 18 97 18H8Q0 18 0 9Q0 0 8 0"/>
    <path fill={spine} d="M9 0H23V18H9Q0 18 0 9Q0 0 9 0"/>
    <path fill="#fff9e9" d="M17 3H96Q93 8 96 15H17Q11 9 17 3"/>
    <path fill="#e7c4ac" d="M17 3H96L95 6H15ZM56 10H95V11H56Z"/>
    <path stroke="#fff4bb" strokeWidth="1.8" d="M9 2V16"/>
  </g>
}

function Study(){
  return <>
    <Sprig x={200} y={67} angle={43} scale={.9}/>
    <Sprig x={200} y={66} angle={-18} scale={.73}/>
    <path fill="#b97579" d="M179 59H221L217 85Q216 90 211 90H189Q184 90 183 85Z"/>
    <path fill="#ee9982" d="M179 59H213L210 83Q209 87 205 87H188Q183 87 183 83Z"/>
    <rect x="177" y="56" width="46" height="9" rx="3" fill="#ffb891"/>
    <ellipse cx="145" cy="96" rx="77" ry="5" fill="#684985" opacity=".25"/>
    <Book x={78} y={77} cover="#6755b4" spine="#494189"/>
    <Book x={87} y={59} cover="#fc8f76" spine="#de6176"/>
    <Book x={73} y={41} cover="#618cec" spine="#4366bc"/>
    <path fill="#ffc657" d="M110 48H122V71L116 66 110 71Z"/>
    <path stroke="#fff" strokeWidth="2.6" strokeLinecap="round" fill="none" opacity=".9" d="M168 54C160 45 177 43 169 31M180 51C176 46 186 42 182 35"/>
    <ellipse cx="179" cy="101" rx="37" ry="4" fill="#64417d" opacity=".31"/>
    <path fill="none" stroke="#d57439" strokeWidth="6" d="M197 69C222 65 220 90 195 89"/>
    <path fill="none" stroke="#ffbb54" strokeWidth="4" d="M197 68C221 64 220 88 195 87"/>
    <path fill="#e78733" d="M151 62H201V81Q201 102 176 102Q151 102 151 81Z"/>
    <path fill="#ffbf54" d="M151 62H195V81Q195 99 174 99Q151 99 151 81Z"/>
    <ellipse cx="176" cy="62" rx="25" ry="5.5" fill="#ffedba"/>
    <ellipse cx="176" cy="63" rx="21" ry="3.5" fill="#99553d"/>
    <path fill="#fff9e3" d="M175 89Q163 81 168 76Q171 73 175 77Q179 73 182 76Q187 81 175 89"/>
    <path fill="none" stroke="#ffdf87" strokeWidth="3" strokeLinecap="round" d="M156 71V81Q156 85 158 87"/>
  </>
}

const scenes={
  exercise:[Exercise,'#a5e9e0','#e5fff2','#58beb3'],
  care:[Care,'#ffc5c5','#fff1df','#e98f84'],
  study:[Study,'#cbc1fb','#fceeff','#9283d0'],
} as const

export function RoutineArt({kind}:{kind:'exercise'|'care'|'study'}){
  const light=useId()
  const [Scene,top,bottom,tint]=scenes[kind]
  return <svg viewBox="0 0 300 118" width="100%" preserveAspectRatio="xMidYMid slice"
    aria-hidden="true" focusable="false" style={{display:'block'}}>
    <defs>
      <linearGradient id={light} x2="0" y2="1">
        <stop stopColor={top}/><stop offset=".82" stopColor={bottom}/>
      </linearGradient>
    </defs>
    <path fill={`url(#${light})`} d="M0 0H300V118H0Z"/>
    <path fill="white" opacity=".24" d="M37 0H79L12 84H0V47ZM91 0H108L41 84H24Z"/>
    <path fill={tint} opacity=".23" d="M0 79Q150 68 300 79V118H0Z"/>
    <ellipse cx="152" cy="96" rx="99" ry="9" fill={tint} opacity=".35"/>
    <path fill="white" d="M58 21Q59 30 66 31Q59 32 58 41Q57 32 50 31Q57 30 58 21M244 42Q245 51 252 52Q245 53 244 62Q243 53 236 52Q243 51 244 42M229 18Q230 23 234 24Q230 25 229 30Q228 25 224 24Q228 23 229 18"/>
    <Scene/>
  </svg>
}
