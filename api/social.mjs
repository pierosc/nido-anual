import { HttpError, readJson } from './http.mjs'

const methods = new Map([
  ['/network','GET'], ['/users','GET'], ['/username','PUT'],
  ['/invite','POST'], ['/membership','POST'],
])

function fields(data, permitted){
  if(!data || typeof data!=='object' || Array.isArray(data) ||
     Object.keys(data).some(k=>!permitted.includes(k)))
    throw new HttpError(400,'Revisa los campos de la solicitud.')
}

function alias(value){
  const name=typeof value==='string'?value.trim().replace(/^@/,''):''
  if(!/^[a-zA-Z0-9_]{3,24}$/.test(name))
    throw new HttpError(400,'Usa de 3 a 24 letras sin tildes, números o guiones bajos.')
  return name.toLowerCase()
}

// Por cuenta y por instancia. Se acota también la memoria de cuentas inactivas.
function makeQuota(){
  const buckets=new Map()
  return (user,path)=>{
    const now=Date.now()
    const bucket=buckets.get(user)??{tokens:60,last:now}
    const cost=path==='/network'?1:path==='/users'?2:path==='/invite'?5:3
    const tokens=Math.min(60,bucket.tokens+(now-bucket.last)/500)
    if(tokens<cost)throw new HttpError(429,'Espera unos segundos antes de volver a intentarlo.')
    buckets.delete(user)
    if(buckets.size>=2048)buckets.delete(buckets.keys().next().value)
    buckets.set(user,{tokens:tokens-cost,last:now})
  }
}

async function setUsername(db,user,body){
  fields(body,['username'])
  const name=alias(body.username)
  try{
    await db.query(`
      INSERT INTO public.nido_profiles(clerk_id,username) VALUES ($1,$2)
      ON CONFLICT(clerk_id) DO UPDATE SET username=excluded.username`,[user,name])
  }catch(error){
    if(error.code==='23505')throw new HttpError(409,'Ese nombre de usuario ya está en uso.')
    throw error
  }
}

async function search(db,user,url){
  const prefix=alias(new URL(url).searchParams.get('q'))
  // starts_with conserva el guion bajo como carácter literal.
  const {rows}=await db.query(`
    SELECT username FROM public.nido_profiles
    WHERE clerk_id <> $1 AND starts_with(username,$2)
    ORDER BY (username=$2) DESC,username LIMIT 8`,[user,prefix])
  return {users:rows.map(row=>row.username)}
}

async function invite(db,user,body){
  fields(body,['goalId','username'])
  const username=alias(body.username)
  const goalId=body.goalId
  if(typeof goalId!=='string'||!goalId.trim()||goalId.length>128||goalId.includes('\x00'))
    throw new HttpError(400,'Elige una meta guardada.')

  // El bloqueo sobre la cuenta se toma antes de buscar la meta. Así una edición
  // simultánea o bien revoca el acceso en el trigger, o bien se ve al invitar.
  const {rows:[result]}=await db.query(`
    WITH account AS (
      SELECT data FROM public.nido_accounts WHERE clerk_id=$1 FOR UPDATE
    ), goal AS (
      SELECT item->'plan'->>'currency' AS currency
      FROM account CROSS JOIN LATERAL jsonb_array_elements(data->'plans') AS item
      WHERE item->>'id'=$2 AND item->'plan'->>'initialReady' IS DISTINCT FROM 'true'
    ), sender AS (
      SELECT clerk_id FROM public.nido_profiles WHERE clerk_id=$1
    ), recipient AS (
      SELECT clerk_id FROM public.nido_profiles WHERE username=$3 FOR SHARE
    ), room AS (
      SELECT
        (SELECT count(*) FROM public.nido_goal_memberships WHERE owner_id=$1 AND goal_id=$2)<50 AND
        (SELECT count(*) FROM public.nido_goal_memberships WHERE owner_id=$1)<500 AND
        (SELECT count(*) FROM public.nido_goal_memberships WHERE guest_id=(SELECT clerk_id FROM recipient))<250 AS available
    ), inserted AS (
      INSERT INTO public.nido_goal_memberships(owner_id,goal_id,guest_id,currency)
      SELECT sender.clerk_id,$2,recipient.clerk_id,goal.currency FROM sender,recipient,goal,room
      WHERE recipient.clerk_id<>sender.clerk_id AND room.available
      ON CONFLICT(owner_id,goal_id,guest_id) DO NOTHING RETURNING id
    )
    SELECT EXISTS(SELECT 1 FROM sender) AS named,
      EXISTS(SELECT 1 FROM recipient) AS found,
      EXISTS(SELECT 1 FROM recipient WHERE clerk_id=$1) AS self,
      EXISTS(SELECT 1 FROM goal) AS shareable,
      (SELECT available FROM room) AS available,
      EXISTS(SELECT 1 FROM inserted) AS sent
    `,[user,goalId,username])
  if(!result.named)throw new HttpError(400,'Elige tu nombre de usuario antes de invitar.')
  if(!result.shareable)throw new HttpError(404,'Guarda una meta de ahorro activa antes de invitar.')
  if(!result.found)throw new HttpError(404,'Ese usuario ya no está disponible.')
  if(result.self)throw new HttpError(400,'No puedes invitarte a tu propia meta.')
  if(!result.available)throw new HttpError(409,'Se alcanzó el límite de invitaciones.')
  if(!result.sent)throw new HttpError(409,'Esta persona ya tiene acceso o una invitación pendiente.')
}

function amount(value){
  if(typeof value!=='number'||!Number.isFinite(value)||value<0||value>99999999999999||
    Number(value.toFixed(2))!==value)
    throw new HttpError(400,'Ingresa un importe positivo o cero con hasta dos decimales.')
  return value
}

async function membership(db,user,body){
  const update=body?.action==='accept'||body?.action==='contribute'
  fields(body,update?['id','action','saved','monthly']:['id','action'])
  const {id,action}=body
  if(typeof id!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id))
    throw new HttpError(400,'Invitación no válida.')
  let result
  if(update){
    if(action==='contribute'&&body.saved===undefined&&body.monthly===undefined)
      throw new HttpError(400,'Indica cuánto llevas ahorrado o cuánto aportarás.')
    const saved=body.saved===undefined?null:amount(body.saved)
    const monthly=body.monthly===undefined?null:amount(body.monthly)
    // Datos ausentes conservan el valor previo. En una invitación nueva son cero.
    result=await db.query(`
      UPDATE public.nido_goal_memberships
      SET status='accepted',saved=coalesce($4,saved),monthly=coalesce($5,monthly)
      WHERE id=$1 AND guest_id=$2 AND status=$3 RETURNING id`,
      [id,user,action==='accept'?'pending':'accepted',saved,monthly])
  }else if(action==='revoke'){
    result=await db.query('DELETE FROM public.nido_goal_memberships WHERE id=$1 AND owner_id=$2 RETURNING id',[id,user])
  }else if(action==='decline'||action==='leave'){
    result=await db.query('DELETE FROM public.nido_goal_memberships WHERE id=$1 AND guest_id=$2 AND status=$3 RETURNING id',
      [id,user,action==='decline'?'pending':'accepted'])
  }else throw new HttpError(400,'Acción no válida.')
  if(!result.rows.length)throw new HttpError(404,'La invitación ya no está disponible para esta acción.')
}

function invitation(row){
  const {id,owner,title,kind,currency,status,saved,monthly,strategy}=row
  const type=['Casa','Departamento','Terreno','Auto','Viaje','Otra meta'].includes(kind)?kind:'Otra meta'
  const item={id,owner,title,kind:type,currency,status,saved,monthly,strategy}
  if(status==='accepted'){
    // Proyección pública explícita. Los nombres del presupuesto, las notas, los
    // anuncios, la financiación y los identificadores de Clerk se quedan fuera.
    const {price,mode,downPercent,costsPercent,years,annualYield,annualGrowth,people}=row.plan
    const participants=people.map(({saved,monthly},i)=>({name:i?'Participante '+(i+1):'@'+owner,saved,monthly}))
      .concat(row.guests)
    // Con plazo fijo el cliente calcula el reparto. Los importes manuales anteriores son privados.
    item.plan={currency,kind:type,price,mode,downPercent,costsPercent,years,annualYield,annualGrowth,strategy,
      people:strategy==='deadline'?participants.map(p=>({...p,monthly:0})):participants}
  }
  return item
}

async function network(db,user){
  const {rows:[profile]}=await db.query('SELECT username FROM public.nido_profiles WHERE clerk_id=$1',[user])
  if(!profile)return {username:null,outgoing:[],incoming:[]}
  const {rows:outgoing}=await db.query(`
    SELECT m.id,m.goal_id AS "goalId",p.username,m.status,m.currency,
           m.saved::float8 AS saved,m.monthly::float8 AS monthly
    FROM public.nido_goal_memberships m JOIN public.nido_profiles p ON p.clerk_id=m.guest_id
    WHERE m.owner_id=$1 ORDER BY m.created_at,m.id`,[user])
  // El estado de la invitación y la vista de la meta se consultan en la misma
  // sentencia, sin aceptar el identificador del dueño desde el navegador.
  const {rows}=await db.query(`
    SELECT m.id,p.username AS owner,g->>'title' AS title,g->'plan'->>'kind' AS kind,m.currency,
      m.status,m.saved::float8 AS saved,m.monthly::float8 AS monthly,
      CASE WHEN g->'plan'->>'strategy'='deadline' THEN 'deadline' ELSE 'monthly' END AS strategy,
      CASE WHEN m.status='accepted' THEN g->'plan' END AS plan,
      CASE WHEN m.status='accepted' THEN (
        SELECT jsonb_agg(jsonb_build_object('name','@'||pr.username,'saved',other.saved,
                    'monthly',other.monthly) ORDER BY other.created_at,other.id)
        FROM public.nido_goal_memberships other
        JOIN public.nido_profiles pr ON pr.clerk_id=other.guest_id
        WHERE other.owner_id=m.owner_id AND other.goal_id=m.goal_id AND other.status='accepted'
      ) END AS guests
    FROM public.nido_goal_memberships m
    JOIN public.nido_profiles p ON p.clerk_id=m.owner_id
    JOIN public.nido_accounts a ON a.clerk_id=m.owner_id
    CROSS JOIN LATERAL jsonb_array_elements(a.data->'plans') AS g
    WHERE m.guest_id=$1 AND g->>'id'=m.goal_id AND g->'plan'->>'currency'=m.currency
      AND g->'plan'->>'initialReady' IS DISTINCT FROM 'true'
    ORDER BY m.created_at DESC,m.id`,[user])
  return {username:profile.username,outgoing,incoming:rows.map(invitation)}
}

export function makeSocial(db,identify){
  const quota=makeQuota()
  return {
    has:path=>methods.has(path),
    async handle(path,request){
      if(request.method!==methods.get(path))throw new HttpError(405,'Método no permitido.')
      const user=await identify(request)
      quota(user,path)
      if(path==='/users')return search(db,user,request.url)
      if(path==='/username')await setUsername(db,user,await readJson(request,2048))
      if(path==='/invite')await invite(db,user,await readJson(request,2048))
      if(path==='/membership')await membership(db,user,await readJson(request,2048))
      return network(db,user)
    },
  }
}
