import http from 'node:http'
import https from 'node:https'
import { DatabaseSync } from 'node:sqlite'
import { randomBytes, createHash, randomInt, scryptSync, timingSafeEqual, ECDH } from 'node:crypto'
import webpush from 'web-push'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const { PORT=3000, CERT, KEY, DATA='data' } = process.env
mkdirSync(DATA,{recursive:true,mode:0o700})
const origin=process.env.PUBLIC_ORIGIN
if(origin && (!origin.startsWith('https://')||new URL(origin).origin!==origin))throw Error('PUBLIC_ORIGIN inválida')
const db=new DatabaseSync(DATA+'/elo.db')
db.exec(`PRAGMA busy_timeout=3000;
CREATE TABLE IF NOT EXISTS people(id INTEGER PRIMARY KEY, name TEXT, invite TEXT, expires INTEGER, session TEXT, seen INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY AUTOINCREMENT, sender INTEGER, recipient INTEGER, kind TEXT, body TEXT, time INTEGER);`)
const sql=q=>db.prepare(q)
if(!sql('PRAGMA table_info(people)').all().some(c=>c.name==='family'))
 db.exec("ALTER TABLE people ADD COLUMN family TEXT NOT NULL DEFAULT 'Principal'")
if(!sql('PRAGMA table_info(people)').all().some(c=>c.name==='avatar'))
 db.exec('ALTER TABLE people ADD COLUMN avatar TEXT; ALTER TABLE people ADD COLUMN photoVersion INTEGER DEFAULT 0')
db.exec(`CREATE TABLE IF NOT EXISTS administration(id INTEGER PRIMARY KEY, otp TEXT, expires INTEGER, attempts INTEGER, session TEXT);
CREATE TABLE IF NOT EXISTS admin_credentials(id INTEGER PRIMARY KEY CHECK(id=1), salt TEXT NOT NULL, verifier TEXT NOT NULL, sealed TEXT, expires INTEGER);
CREATE TABLE IF NOT EXISTS reviews(person INTEGER PRIMARY KEY, credential TEXT UNIQUE);
CREATE TABLE IF NOT EXISTS removals(seq INTEGER PRIMARY KEY AUTOINCREMENT,owner INTEGER,message INTEGER,UNIQUE(owner,message));
CREATE TABLE IF NOT EXISTS blocks(owner INTEGER, target INTEGER, PRIMARY KEY(owner,target));`)
// Migração aditiva: o histórico já existente não vira notificação nova.
if(!sql("SELECT 1 FROM sqlite_master WHERE type='table' AND name='message_reads'").get()){
 db.exec(`BEGIN IMMEDIATE;
 CREATE TABLE IF NOT EXISTS message_reads(owner INTEGER,peer INTEGER,through_id INTEGER NOT NULL,PRIMARY KEY(owner,peer));
 INSERT OR IGNORE INTO message_reads SELECT recipient,sender,MAX(id) FROM events WHERE kind IN ('text','audio','image') GROUP BY recipient,sender;
 COMMIT;`)
}
db.exec(`CREATE TABLE IF NOT EXISTS push_config(id INTEGER PRIMARY KEY CHECK(id=1),public_key TEXT NOT NULL,private_key TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS push_subscriptions(endpoint TEXT PRIMARY KEY,owner INTEGER NOT NULL,session TEXT NOT NULL,p256dh TEXT NOT NULL,auth TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS push_owner ON push_subscriptions(owner);
 CREATE INDEX IF NOT EXISTS message_recipient ON events(recipient,sender,id);`)
if(!sql('SELECT 1 FROM push_config WHERE id=1').get()){
 const keys=webpush.generateVAPIDKeys()
 sql('INSERT OR IGNORE INTO push_config VALUES(1,?,?)').run(keys.publicKey,keys.privateKey)
}
const vapid=sql('SELECT public_key AS publicKey,private_key AS privateKey FROM push_config WHERE id=1').get()
function validSubscription(sub){
 try{
  if(!sub||typeof sub.endpoint!=='string'||sub.endpoint.length>2048)return false
  const u=new URL(sub.endpoint)
  if(u.protocol!=='https:'||u.port||u.username||u.password||u.hash)return false
  // Só serviços de push conhecidos; não permitir requisições a endereços arbitrários.
  if(!(u.hostname.endsWith('.push.apple.com')||u.hostname==='web.push.apple.com'||u.hostname==='fcm.googleapis.com'||u.hostname==='updates.push.services.mozilla.com'||u.hostname.endsWith('.notify.windows.com')))return false
  const {p256dh,auth}=sub.keys||{}
  if(typeof p256dh!=='string'||p256dh.length!==87||typeof auth!=='string'||auth.length!==22||!/^[-_a-zA-Z0-9]+$/.test(p256dh)||!/^[-_a-zA-Z0-9]+$/.test(auth))return false
  const point=Buffer.from(p256dh,'base64url')
  return point.length===65&&point[0]===4&&Buffer.from(auth,'base64url').length===16&&ECDH.convertKey(point,'prime256v1',undefined,undefined,'uncompressed').length===65
 }catch{return false}
}
function validImage(body){
 if(body.length>3000000||!/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(body))return false
 const bytes=Buffer.from(body.slice(23),'base64')
 return bytes.length>64&&bytes.readUInt16BE(bytes.length-2)===0xffd9
}
function unreadCount(id){
 return sql(`SELECT COUNT(*) AS n FROM events e JOIN people p ON p.id=e.sender JOIN people owner ON owner.id=e.recipient
 LEFT JOIN message_reads r ON r.owner=e.recipient AND r.peer=e.sender
 WHERE e.recipient=? AND e.kind IN ('text','audio','image') AND NOT EXISTS(SELECT 1 FROM removals WHERE owner=e.recipient AND message=e.id) AND e.id>COALESCE(r.through_id,0)
 AND p.family=owner.family AND p.session IS NOT NULL AND NOT EXISTS
 (SELECT 1 FROM blocks WHERE (owner=e.recipient AND target=e.sender) OR (owner=e.sender AND target=e.recipient))`).get(id).n
}
function notifyRecipient(id){
 const badge=unreadCount(id)
 const rows=sql(`SELECT s.* FROM push_subscriptions s JOIN people p ON p.id=s.owner AND p.session=s.session WHERE s.owner=?`).all(id)
 for(const row of rows){
  webpush.sendNotification({endpoint:row.endpoint,keys:{p256dh:row.p256dh,auth:row.auth}},JSON.stringify({badge}),{
   TTL:300,urgency:'high',timeout:5000,vapidDetails:{subject:origin||'https://elo.paxa.dev',...vapid}
  }).catch(error=>{
   if(error.statusCode===404||error.statusCode===410)sql('DELETE FROM push_subscriptions WHERE endpoint=? AND owner=? AND session=?').run(row.endpoint,id,row.session)
  })
 }
}
function erase(id){
 db.exec('BEGIN IMMEDIATE')
 try{
  sql('DELETE FROM removals WHERE owner=? OR message IN (SELECT id FROM events WHERE sender=? OR recipient=?)').run(id,id,id)
  sql('DELETE FROM events WHERE sender=? OR recipient=?').run(id,id)
  sql('DELETE FROM blocks WHERE owner=? OR target=?').run(id,id)
  sql('DELETE FROM push_subscriptions WHERE owner=?').run(id)
  sql('DELETE FROM message_reads WHERE owner=? OR peer=?').run(id,id)
  sql('UPDATE people SET name=?,avatar=NULL,invite=NULL,session=NULL,seen=0,expires=NULL WHERE id=?').run('Excluído',id)
  db.exec('COMMIT')
 }catch(error){db.exec('ROLLBACK');throw error}
}
const token=()=>randomBytes(24).toString('hex')
const hash=s=>createHash('sha256').update(s).digest('hex')
const passwordOK=p=>typeof p==='string'&&p.length>=12&&p.length<=128
const derive=(password,salt)=>scryptSync(password,salt,64,{N:32768,r:8,p:1,maxmem:64*1024*1024})
function passwordRecord(password){
 if(!passwordOK(password))throw Error('A senha deve ter de 12 a 128 caracteres.')
 const salt=randomBytes(16).toString('hex')
 return [salt,derive(password,salt).toString('hex')]
}
function savePassword(password,sealed=null,expires=null,initial=false){
 const [salt,verifier]=passwordRecord(password)
 return sql(`INSERT ${initial?'OR IGNORE':'OR REPLACE'} INTO admin_credentials VALUES(1,?,?,?,?)`).run(salt,verifier,sealed,expires).changes
}
const [, ,command,arg]=process.argv
export function cli(command,arg,family='Principal'){
 if(command==='admin-inicializar'){
  const password=randomBytes(18).toString('base64url')
  if(!savePassword(password,null,null,true))throw Error('Administrador já configurado. Use o código de recuperação.')
  return password
 }
 if(command==='admin'){
  const pin=String(randomInt(100000000)).padStart(8,'0')
  sql('INSERT OR REPLACE INTO administration VALUES(1,?,?,5,NULL)').run(hash(pin),Date.now()+300000)
  return pin
 }
 if(command==='revisao'){
  if(!['ativar','desativar'].includes(arg))throw Error('Use ativar ou desativar')
  for(const {person} of sql('SELECT person FROM reviews').all())erase(person)
  db.exec('DELETE FROM reviews')
  if(arg==='ativar'){
   const codes=[token(),token()]
   writeFileSync(DATA+'/review.txt',codes.join('\n')+'\n',{mode:0o600})
   for(const [i,code] of codes.entries()){
    const id=sql("INSERT INTO people(name,family) VALUES(?,?)").run(['Demo Ana','Demo João'][i],'@review').lastInsertRowid
    sql('INSERT INTO reviews VALUES(?,?)').run(id,hash(code))
   }
  }else writeFileSync(DATA+'/review.txt','',{mode:0o600})
  return
 }
 if(typeof family!=='string'||!family.trim()||family.length>40||family.trim().startsWith('@'))throw Error('Família inválida')
 if(command==='convidar' && arg?.trim()){
  const code=token()
  sql('INSERT INTO people(name,invite,expires,family) VALUES(?,?,?,?)').run(arg.trim().slice(0,40),hash(code),Date.now()+900000,family.trim())
  return code
 }else if(command==='remover'){sql('UPDATE people SET session=NULL,invite=NULL WHERE id=?').run(Number(arg));sql('DELETE FROM push_subscriptions WHERE owner=?').run(Number(arg))}
 else console.table(sql('SELECT id,name,session IS NOT NULL AS ativo FROM people').all())
}
if(command){
 const result=cli(command,arg,process.argv[4])
 if(result)console.log(command==='admin'?'Código de administração (5 minutos): '+result:command==='admin-inicializar'?'Senha inicial do admin: '+result:'/#'+result)
 process.exit()
}
const files={'/sw.js':['sw.js','text/javascript'],'/install.js':['install.js','text/javascript'],'/privacidade':['privacy.html','text/html'],'/admin':['admin.html','text/html'],'/admin.js':['admin.js','text/javascript'],'/small.png':['small.png','image/png'],'/':['index.html','text/html'],'/app.js':['client.js','text/javascript'],'/style.css':['style.css','text/css'],'/manifest.webmanifest':['manifest.webmanifest','application/manifest+json'],'/icon.png':['icon.png','image/png']}
const calls=['offer','answer','ice','end']
const limits=new Map(),passwordAttempts=new Map()
let totalPasswordAttempts=0
setInterval(()=>{
 limits.clear()
 passwordAttempts.clear()
 totalPasswordAttempts=0
 sql("DELETE FROM events WHERE kind NOT IN ('text','audio','image') AND time<?").run(Date.now()-60000)
},60000).unref()
export async function handle(req,res){
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; media-src 'self' data: blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
 res.setHeader('X-Content-Type-Options','nosniff')
 const reply=(v,status=200)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(v))}
 try{
  if(req.method==='GET' && req.url==='/health'){sql('SELECT 1 FROM people LIMIT 1').get();return reply({ok:true,version:process.env.RELEASE||'local'})}
  if(req.method==='GET' && Object.hasOwn(files,req.url)){
   const [file,mime]=files[req.url]
   res.setHeader('Content-Type',mime)
   return res.end(readFileSync('public/'+file))
  }
  if(req.method!=='POST'||req.headers['content-type']!=='application/json'||req.headers.origin!==(origin||((CERT?'https':'http')+'://'+req.headers.host))) return reply(null,403)
  const admin=req.url==='/admin'
  const key=admin||req.url==='/login'?(origin?req.headers['x-real-ip']:req.socket.remoteAddress):'user:'+hash(req.headers.cookie||'')
  limits.set(key,(limits.get(key)||0)+1)
  if(limits.get(key)>(req.url==='/login'?30:300))return reply(null,429)
  const session=req.headers.cookie?.match(/(?:^|; )elo=([a-f0-9]{48})/)?.[1]
  const user=sql('SELECT id,name,family,photoVersion FROM people WHERE session=?').get(hash(session||''))
  if(!admin && !user && req.url!=='/login')return reply(null,401)
  const parts=[]
  let size=0
  for await(const chunk of req){
   if((size+=chunk.length)>(admin?1024:req.url==='/avatar'?51000:4200000))return reply(null,413)
   parts.push(chunk)
  }
  const {code,to,kind,body,after=0,removedAfter=0,message,adminSession,name,action,family,username,password,newPassword,subscription,endpoint,through}=JSON.parse(Buffer.concat(parts))
  const now=Date.now()
  if(admin){
   if(action==='password-login'){
    if(username!=='admin'||!passwordOK(password))return reply(null,403)
    if((passwordAttempts.get(key)||0)>=5||totalPasswordAttempts>=30)return reply(null,429)
    passwordAttempts.set(key,(passwordAttempts.get(key)||0)+1)
    totalPasswordAttempts++
    const record=sql('SELECT salt,verifier FROM admin_credentials WHERE id=1').get()
    if(!record||!timingSafeEqual(derive(password,record.salt),Buffer.from(record.verifier,'hex')))return reply(null,403)
    const secret=token()
    sql('INSERT OR REPLACE INTO administration VALUES(1,NULL,?,0,?)').run(now+900000,hash(secret))
    return reply({adminSession:secret})
   }
   if(action==='unlock'){
    if(typeof code!=='string'||!/^\d{8}$/.test(code))return reply(null,403)
    const secret=token()
    const granted=sql(`UPDATE administration SET attempts=attempts-1,
     session=CASE WHEN otp=? THEN ? END,
     expires=CASE WHEN otp=? THEN ? ELSE expires END,
     otp=CASE WHEN otp=? THEN NULL ELSE otp END
     WHERE id=1 AND otp IS NOT NULL AND attempts>0 AND expires>?
     RETURNING session IS NOT NULL AS ok`).get(hash(code),hash(secret),hash(code),now+900000,hash(code),now)
    return granted?.ok?reply({adminSession:secret}):reply(null,403)
   }
   if(typeof adminSession!=='string'||!sql('SELECT 1 FROM administration WHERE session=? AND expires>?').get(hash(adminSession),now))return reply(null,403)
   if(action==='change-password'){
    if(!passwordOK(newPassword))return reply(null,400)
    db.exec('BEGIN IMMEDIATE')
    try{
     savePassword(newPassword)
     db.exec('DELETE FROM administration; COMMIT')
    }catch(error){db.exec('ROLLBACK');throw error}
    return reply(true)
   }
   if(action==='logout'){
    sql('DELETE FROM administration WHERE session=?').run(hash(adminSession))
    return reply(true)
   }
   let invite
   if(action==='invite'&&typeof name==='string'&&name.trim()&&name.length<=40)invite=cli('convidar',name,family)
   else if(action==='relink'&&Number.isSafeInteger(to)){
    const code=token()
    if(!sql("UPDATE people SET invite=?,expires=? WHERE id=? AND session IS NOT NULL AND family!='@review'").run(hash(code),now+900000,to).changes)return reply(null,400)
    invite=code
   }
   else if(action==='erase'&&Number.isSafeInteger(to))erase(to)
   else if(action==='remove'&&Number.isSafeInteger(to))cli('remover',to)
   else if(action!=='list')return reply(null,400)
   const people=sql(`SELECT id,name,family,session IS NOT NULL AS active,invite IS NOT NULL AS pending,expires FROM people WHERE family!='@review' AND expires IS NOT NULL ORDER BY id DESC`).all()
   return reply({invite,people})
  }
  if(req.url==='/login'){
   const secret=token()
   const demo=sql('SELECT person FROM reviews WHERE credential=?').get(hash(code))
   const joined=demo?sql("UPDATE people SET session=? WHERE id=? AND family='@review' RETURNING id").get(hash(secret),demo.person):sql('UPDATE people SET session=?,invite=NULL WHERE invite=? AND expires>? RETURNING id').get(hash(secret),hash(code),now)
   if(!joined)return reply(null,401)
   sql('DELETE FROM push_subscriptions WHERE owner=? AND session!=?').run(joined.id,hash(secret))
   res.setHeader('Set-Cookie','elo='+secret+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000'+(CERT||origin?'; Secure':''))
   return reply(true)
  }
  const id=user.id
  if(!sql('UPDATE people SET seen=? WHERE id=? AND session=?').run(now,id,hash(session)).changes)return reply(null,401)
  if(req.url==='/push/subscribe'){
   if(user.family==='@review'||!validSubscription(subscription))return reply(null,400)
   const {endpoint,keys}=subscription
   sql('INSERT OR REPLACE INTO push_subscriptions VALUES(?,?,?,?,?)').run(endpoint,id,hash(session),keys.p256dh,keys.auth)
   sql('DELETE FROM push_subscriptions WHERE owner=? AND endpoint!=?').run(id,endpoint)
   return reply(true)
  }
  if(req.url==='/push/unsubscribe'){
   if(typeof endpoint!=='string'||endpoint.length>2048)return reply(null,400)
   sql('DELETE FROM push_subscriptions WHERE endpoint=? AND owner=? AND session=?').run(endpoint,id,hash(session))
   return reply(true)
  }
  if(req.url==='/delete'){
   if(user.family==='@review')return reply(null,403)
   erase(id)
   return reply(true)
  }
  const allowed=`family=? AND id!=? AND session IS NOT NULL AND NOT EXISTS
   (SELECT 1 FROM blocks WHERE (owner=? AND target=people.id) OR (target=? AND owner=people.id))`
  const params=[user.family,id,id,id]
  const valid=Number.isSafeInteger(to)&&sql('SELECT id FROM people WHERE id=? AND '+allowed).get(to,...params)
  if(req.url==='/invite'){
   if(user.family==='@review')return reply(null,403)
   if(typeof name!=='string'||!name.trim()||name.length>40)return reply(null,400)
   return reply({invite:cli('convidar',name,user.family)})
  }
  if(req.url==='/remove'&&valid&&Number.isSafeInteger(message)){
   const row=sql(`SELECT sender FROM events WHERE id=? AND kind IN ('text','audio','image')
    AND ((sender=? AND recipient=?) OR (sender=? AND recipient=?))`).get(message,id,to,to,id)
   if(!row||!['self','both'].includes(action)||(action==='both'&&row.sender!==id))return reply(null,400)
   db.exec('BEGIN IMMEDIATE')
   try{
    const hide=sql('INSERT OR IGNORE INTO removals(owner,message) VALUES(?,?)')
    hide.run(id,message)
    if(action==='both')hide.run(to,message)
    if(sql('SELECT COUNT(*) AS n FROM removals WHERE message=?').get(message).n===2)
     sql('DELETE FROM events WHERE id=?').run(message)
    db.exec('COMMIT')
   }catch(error){db.exec('ROLLBACK');throw error}
   return reply(true)
  }
  if(req.url==='/avatar'){
   // 96 × 96 pixels RGBA em base64, sem metadados ou formato executável.
   if(user.family==='@review')return reply(null,403)
   if(body!==null&&(typeof body!=='string'||body.length!==49152||!/^[A-Za-z0-9+/]+$/.test(body)))return reply(null,400)
   sql('UPDATE people SET avatar=?,photoVersion=photoVersion+1 WHERE id=?').run(body,id)
   return reply(true)
  }
  if(req.url==='/photo'&&(valid||to===id))
   return reply(sql('SELECT avatar FROM people WHERE id=?').get(to))
  if(req.url==='/block'&&valid&&user.family!=='@review'){
   sql('INSERT OR IGNORE INTO blocks VALUES(?,?)').run(id,to)
   return reply(true)
  }
  if(req.url==='/read'&&valid&&Number.isSafeInteger(through)&&through>=0){
   const last=sql("SELECT MAX(id) AS id FROM events WHERE sender=? AND recipient=? AND kind IN ('text','audio','image') AND id<=?").get(to,id,through).id
   if(last!==null)sql('INSERT INTO message_reads VALUES(?,?,?) ON CONFLICT(owner,peer) DO UPDATE SET through_id=MAX(through_id,excluded.through_id)').run(id,to,last)
   return reply(true)
  }
  if(req.url==='/sync' && Number.isSafeInteger(after)&&Number.isSafeInteger(removedAfter)){
   const removals=sql('SELECT seq,message FROM removals WHERE owner=? AND seq>? ORDER BY seq LIMIT 100').all(id,removedAfter)
   const people=sql('SELECT id,name,photoVersion,seen>? AS online FROM people WHERE '+allowed+' ORDER BY name').all(now-6000,...params)
   const counts=sql(`SELECT e.sender,COUNT(*) AS n FROM events e LEFT JOIN message_reads r ON r.owner=e.recipient AND r.peer=e.sender WHERE e.recipient=? AND e.kind IN ('text','audio','image') AND NOT EXISTS(SELECT 1 FROM removals WHERE owner=e.recipient AND message=e.id) AND e.id>COALESCE(r.through_id,0) GROUP BY e.sender`).all(id)
   const unread=new Map(counts.map(c=>[c.sender,c.n]))
   for(const p of people)p.unread=unread.get(p.id)||0
   const events=sql(`SELECT * FROM events WHERE id>? AND NOT EXISTS(SELECT 1 FROM removals WHERE owner=? AND message=events.id) AND (CASE WHEN sender=? THEN recipient ELSE sender END) IN (SELECT id FROM people WHERE ${allowed}) AND
   ((kind IN ('text','audio','image') AND (recipient=? OR sender=?)) OR
   (recipient=? AND time>?)) ORDER BY id LIMIT 10`).all(after,id,id,...params,id,id,id,now-40000)
   return reply({user,people,events,removals,pushKey:user.family==='@review'?null:vapid.publicKey})
  }
  if(req.url==='/send' && valid
   && typeof body==='string' && body.trim() && (
    kind==='text'&&body.length<=2000 ||
    kind==='image'&&validImage(body) ||
    kind==='audio'&&/^data:audio\/(webm|mp4|ogg)(;codecs=[\w.,"-]+)?;base64,[a-zA-Z0-9+/=]+$/.test(body) ||
    calls.includes(kind)&&body.length<64000)){
   sql('INSERT INTO events(sender,recipient,kind,body,time) VALUES(?,?,?,?,?)').run(id,to,kind,body,now)
   if(['text','audio','image'].includes(kind))try{notifyRecipient(to)}catch{}
   return reply(true)
  }
  reply(null,400)
 }catch{reply(null,400)}
}
const server=CERT?https.createServer({cert:readFileSync(CERT),key:readFileSync(KEY)},handle):http.createServer(handle)
if(process.env.ELO_TEST!=="1")server.listen(Number(PORT),CERT?'0.0.0.0':'127.0.0.1',()=>console.log('Elo • porta '+PORT))
