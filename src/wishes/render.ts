type WishImage = { name:string, group:string, price:string, photo?:string, icon:string }
type Pen = CanvasRenderingContext2D

const width=1080, margin=44, gap=24, full=width-2*margin, half=(full-gap)/2
const blue='#305ff0', ink='#142441'
const display='"Plus Jakarta Sans Variable", "DM Sans Variable", sans-serif'
const body='"DM Sans Variable", sans-serif'
const tints=['#e4efff','#fff0dc','#e7f7f1','#f1eaff','#ffe6ef','#e1f7fd']

function box(c:Pen,x:number,y:number,w:number,h:number,r:number,color:string) {
  c.beginPath()
  c.roundRect(x,y,w,h,r)
  c.fillStyle=color
  c.fill()
}

function sparkle(c:Pen,x:number,y:number,r:number,color:string) {
  c.save()
  c.translate(x,y)
  c.scale(r,r)
  c.fillStyle=color
  c.fill(new Path2D('M0 -1 Q.1 -.1 .8 0 Q.1 .1 0 1 Q-.1 .1 -.8 0 Q-.1 -.1 0 -1'))
  c.restore()
}

function gift(c:Pen,x:number,y:number) {
  c.save()
  c.translate(x,y)
  sparkle(c,-119,-8,19,'#ffaf4b')
  sparkle(c,86,-67,14,blue)
  sparkle(c,112,18,25,'#ffaf4b')
  c.rotate(.14)
  c.strokeStyle=blue
  c.lineWidth=14
  c.stroke(new Path2D('M0 -26 C-100 -23 -42 -115 0 -26 C81 -42 43 -107 0 -26'))
  box(c,-69,-13,138,91,14,'#ffbb64')
  box(c,-69,-12,138,22,0,'#ffa346')
  box(c,-15,-10,30,88,0,blue)
  box(c,-79,-32,158,34,10,'#ffcf86')
  box(c,-18,-32,36,34,0,'#507afa')
  sparkle(c,-42,31,13,'#fff7df')
  c.restore()
}

function brand(c:Pen,count:number,index:number,pages:number) {
  c.save()
  c.translate(margin,42)
  c.fillStyle=blue
  c.fill(new Path2D('M18 4a6.5 6.5 0 0 1 8 0l14.1 11.2A5 5 0 0 1 42 19v16a6 6 0 0 1-6 6H8a6 6 0 0 1-6-6V19a5 5 0 0 1 1.9-3.8Z'))
  c.fillStyle='white'
  c.fill(new Path2D('M22 34.2c-.75 0-9.9-6.2-9.9-11.6a5.6 5.6 0 0 1 9.9-3.4 5.6 5.6 0 0 1 9.9 3.4c0 5.4-9.15 11.6-9.9 11.6Z'))
  c.fillStyle=ink
  c.font='800 38px '+display
  c.fillText('Nido',54,35)
  c.fillStyle='#536685'
  c.font='600 25px '+body
  c.fillText('·   '+count+(count===1?' deseo':' deseos')+(pages>1?'   ·   '+index+' / '+pages:''),166,32)
  c.restore()
}

// Calcula la altura antes de dibujar. Conserva también las palabras muy largas.
function lines(c:Pen,value:string,max:number,font:string) {
  c.font=font
  const out:string[]=[]
  let row=''
  for(const word of value.trim().split(/\s+/)){
    const next=row?row+' '+word:word
    if(c.measureText(next).width<=max){row=next;continue}
    if(row)out.push(row)
    row=''
    for(const char of word){
      if(row&&c.measureText(row+char).width>max){out.push(row);row=''}
      row+=char
    }
  }
  if(row)out.push(row)
  return out
}

async function picture(c:Pen,item:WishImage,x:number,y:number,w:number,h:number,color:string) {
  box(c,x,y,w,h,21,color)
  const mid=x+w/2, center=y+h/2
  if(item.photo&&/^data:image\/(?:jpeg|webp|png);base64,/i.test(item.photo)){
    const image=new Image()
    image.src=item.photo
    try{
      await image.decode()
      const scale=Math.min(w/image.naturalWidth,h/image.naturalHeight)
      const iw=image.naturalWidth*scale, ih=image.naturalHeight*scale
      c.save()
      c.beginPath()
      c.roundRect(mid-iw/2,center-ih/2,iw,ih,Math.min(iw/2,ih/2,20))
      c.clip()
      c.drawImage(image,mid-iw/2,center-ih/2,iw,ih)
      c.restore()
      return
    }catch{
      if(!item.name)throw new Error('No se pudo leer una de las fotos.')
    }
  }
  c.save()
  const size=Math.min(w,h)
  c.font=Math.round(size*.58)+'px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif'
  c.textAlign='center'
  c.textBaseline='middle'
  c.fillStyle=ink
  c.fillText(item.icon,mid,center+size*.035,w*.68)
  sparkle(c,mid-size*.4,center-size*.22,size*.09,'#ffffff')
  sparkle(c,mid+size*.43,center+size*.18,size*.07,'#ffae43')
  c.restore()
}

function labels(c:Pen,item:WishImage,max:number,solo:boolean) {
  const nameFont='800 '+(solo?46:32)+'px '+display
  const groupFont='650 '+(solo?30:23)+'px '+body
  const group=lines(c,item.group,max,groupFont)
  const name=lines(c,item.name,max,nameFont)
  const small=solo?40:29, large=solo?58:41
  const height=group.length*small+(name.length?8:0)+name.length*large+(item.price?large+12:0)
  function draw(x:number,y:number) {
    c.textBaseline='top'
    c.fillStyle='#566983'
    c.font=groupFont
    for(const text of group){c.fillText(text,x,y);y+=small}
    c.fillStyle=ink
    c.font=nameFont
    if(name.length)y+=8
    for(const text of name){c.fillText(text,x,y);y+=large}
    c.fillStyle=blue
    c.font='750 '+(solo?44:32)+'px '+body
    if(item.price)c.fillText(item.price,x,y+12,max)
    c.textBaseline='alphabetic'
  }
  return {draw,height}
}

/** Dibuja únicamente los campos seleccionados para compartir, sin cargar enlaces externos. */
export async function renderWishlist(items:WishImage[],title:string):Promise<Blob[]> {
  if(!items.length)return []
  await Promise.allSettled([document.fonts.load('800 64px '+display),document.fonts.load('650 24px '+body)])
  const canvas=document.createElement('canvas')
  const c=canvas.getContext('2d')
  if(!c)throw new Error('No se pudo crear la imagen.')
  const pages=Math.ceil(items.length/6), output:Blob[]=[]
  const colors=new Map(Array.from(new Set(items.map(i=>i.group)),(key,i)=>[key,tints[i%tints.length]]))
  const titleFont='800 68px '+display
  const heading=lines(c,title.trim()||'Mi wishlist',full-263,titleFont)
  const top=132+heading.length*83
  let start=0
  for(let page=0;page<pages;page++){
    // Equilibra las páginas para que la última no tenga un artículo aislado.
    const end=start+Math.ceil((items.length-start)/(pages-page))
    const batch=items.slice(start,end)
    start=end
    const solo=batch.length===1
    const photoHeight=solo?620:batch.length===2?446:batch.length<=4?302:206
    const rows=[]
    for(let i=0;i<batch.length;i+=2){
      const side=!solo&&i===batch.length-1
      const cards=batch.slice(i,i+2).map(item=>({item,text:labels(c,item,(solo?full:half)-60,solo)}))
      const depth=Math.max(...cards.map(card=>card.text.height))
      const height=side?Math.max(photoHeight+32,depth+58):16+photoHeight+26+depth+25
      rows.push({cards,side,height})
    }
    canvas.width=width
    canvas.height=top+rows.reduce((sum,r)=>sum+r.height+gap,0)+margin-gap
    const sky=c.createLinearGradient(0,0,width,canvas.height)
    sky.addColorStop(0,'#e5efff')
    sky.addColorStop(.58,'#f1f4ff')
    sky.addColorStop(1,'#ffefdf')
    c.fillStyle=sky
    c.fillRect(0,0,width,canvas.height)
    brand(c,items.length,page+1,pages)
    gift(c,width-165,top/2)
    c.font=titleFont
    c.fillStyle=ink
    heading.forEach((line,i)=>c.fillText(line,margin,165+i*83))
    let y=top
    for(const {cards,height,side} of rows){
      for(const [col,{item,text}] of cards.entries()){
        const x=margin+col*(half+gap)
        const w=solo||side?full:half
        c.save()
        c.shadowColor='rgba(35,58,105,.07)'
        c.shadowBlur=22
        c.shadowOffsetY=7
        box(c,x,y,w,height,34,'#fff')
        c.restore()
        await picture(c,item,x+16,y+16,(solo?full:half)-32,side?height-32:photoHeight,colors.get(item.group)!)
        if(side)text.draw(x+half+20,y+(height-text.height)/2)
        else text.draw(x+30,y+photoHeight+42)
      }
      y+=height+gap
    }
    output.push(await new Promise<Blob>((ok,fail)=>canvas.toBlob(
      blob=>blob?ok(blob):fail(new Error('No se pudo generar el PNG.')),'image/png')))
  }
  canvas.width=canvas.height=0
  return output
}
