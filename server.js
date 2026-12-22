import http from 'node:http'
import https from 'node:https'
import { DatabaseSync } from 'node:sqlite'
import { randomBytes, createHash, randomInt, scryptSync, timingSafeEqual, publicEncrypt, constants } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'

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
db.exec(`CREATE TABLE IF NOT EXISTS administration(id INTEGER PRIMARY KEY, otp TEXT, expires INTEGER, attempts INTEGER, session TEXT);
CREATE TABLE IF NOT EXISTS admin_credentials(id INTEGER PRIMARY KEY CHECK(id=1), salt TEXT NOT NULL, verifier TEXT NOT NULL, sealed TEXT, expires INTEGER);
CREATE TABLE IF NOT EXISTS reviews(person INTEGER PRIMARY KEY, credential TEXT UNIQUE);
CREATE TABLE IF NOT EXISTS blocks(owner INTEGER, target INTEGER, PRIMARY KEY(owner,target));`)
function erase(id){
 db.exec('BEGIN IMMEDIATE')
 try{
  sql('DELETE FROM events WHERE sender=? OR recipient=?').run(id,id)
  sql('DELETE FROM blocks WHERE owner=? OR target=?').run(id,id)
  sql('UPDATE people SET name=?,invite=NULL,session=NULL,seen=0,expires=NULL WHERE id=?').run('Excluído',id)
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
function provisionAdmin(){
 if(origin!=='https://elo.paxa.dev'||!/^[a-f0-9]{40}$/.test(process.env.RELEASE||'')||!existsSync('deploy/admin-bootstrap.pem')||sql('SELECT 1 FROM admin_credentials').get())return
 const password=randomBytes(18).toString('base64url')
 const sealed=publicEncrypt({key:readFileSync('deploy/admin-bootstrap.pem'),padding:constants.RSA_PKCS1_OAEP_PADDING,oaepHash:'sha256'},Buffer.from(password)).toString('base64')
 savePassword(password,sealed,Date.now()+86400000,true)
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
 }else if(command==='remover') sql('UPDATE people SET session=NULL,invite=NULL WHERE id=?').run(Number(arg))
 else console.table(sql('SELECT id,name,session IS NOT NULL AS ativo FROM people').all())
}
if(command){
 const result=cli(command,arg,process.argv[4])
 if(result)console.log(command==='admin'?'Código de administração (5 minutos): '+result:command==='admin-inicializar'?'Senha inicial do admin: '+result:'/#'+result)
 process.exit()
}
provisionAdmin()
const files={'/sw.js':['sw.js','text/javascript'],'/install.js':['install.js','text/javascript'],'/privacidade':['privacy.html','text/html'],'/admin':['admin.html','text/html'],'/admin.js':['admin.js','text/javascript'],'/small.png':['small.png','image/png'],'/':['index.html','text/html'],'/app.js':['client.js','text/javascript'],'/style.css':['style.css','text/css'],'/manifest.webmanifest':['manifest.webmanifest','application/manifest+json'],'/icon.png':['icon.png','image/png']}
const calls=['offer','answer','ice','end']
const limits=new Map(),passwordAttempts=new Map()
let totalPasswordAttempts=0
setInterval(()=>{
 limits.clear()
 passwordAttempts.clear()
 totalPasswordAttempts=0
 sql("DELETE FROM events WHERE kind NOT IN ('text','audio') AND time<?").run(Date.now()-60000)
},60000).unref()
export async function handle(req,res){
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Content-Security-Policy',"default-src 'self'; media-src 'self' data: blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
 res.setHeader('X-Content-Type-Options','nosniff')
 const reply=(v,status=200)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(v))}
 try{
  if(req.method==='GET' && req.url==='/health'){sql('SELECT 1 FROM people LIMIT 1').get();const bootstrap=sql('SELECT sealed FROM admin_credentials WHERE expires>?').get(Date.now())?.sealed;return reply({ok:true,version:process.env.RELEASE||'local',...(bootstrap?{adminBootstrap:bootstrap}:{})})}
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
  const user=sql('SELECT id,name,family FROM people WHERE session=?').get(hash(session||''))
  if(!admin && !user && req.url!=='/login')return reply(null,401)
  const parts=[]
  let size=0
  for await(const chunk of req){
   if((size+=chunk.length)>(admin?1024:4200000))return reply(null,413)
   parts.push(chunk)
  }
  const {code,to,kind,body,after=0,adminSession,name,action,family,username,password,newPassword}=JSON.parse(Buffer.concat(parts))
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
   else if(action==='erase'&&Number.isSafeInteger(to))erase(to)
   else if(action==='remove'&&Number.isSafeInteger(to))cli('remover',to)
   else if(action!=='list')return reply(null,400)
   const people=sql(`SELECT id,name,family,session IS NOT NULL AS active,invite IS NOT NULL AS pending,expires FROM people WHERE family!='@review' AND expires IS NOT NULL ORDER BY id DESC`).all()
   return reply({invite,people})
  }
  if(req.url==='/login'){
   const secret=token()
   const demo=sql('SELECT person FROM reviews WHERE credential=?').get(hash(code))
   if(demo)sql("UPDATE people SET session=? WHERE id=? AND family='@review'").run(hash(secret),demo.person)
   else if(!sql('UPDATE people SET session=?,invite=NULL WHERE invite=? AND expires>?').run(hash(secret),hash(code),now).changes)return reply(null,401)
   res.setHeader('Set-Cookie','elo='+secret+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000'+(CERT||origin?'; Secure':''))
   return reply(true)
  }
  const id=user.id
  if(!sql('UPDATE people SET seen=? WHERE id=? AND session=?').run(now,id,hash(session)).changes)return reply(null,401)
  if(req.url==='/delete'){
   if(user.family==='@review')return reply(null,403)
   erase(id)
   return reply(true)
  }
  const allowed=`family=? AND id!=? AND session IS NOT NULL AND NOT EXISTS
   (SELECT 1 FROM blocks WHERE (owner=? AND target=people.id) OR (target=? AND owner=people.id))`
  const params=[user.family,id,id,id]
  const valid=Number.isSafeInteger(to)&&sql('SELECT id FROM people WHERE id=? AND '+allowed).get(to,...params)
  if(req.url==='/block'&&valid&&user.family!=='@review'){
   sql('INSERT OR IGNORE INTO blocks VALUES(?,?)').run(id,to)
   return reply(true)
  }
  if(req.url==='/sync' && Number.isSafeInteger(after)){
   const people=sql('SELECT id,name,seen>? AS online FROM people WHERE '+allowed+' ORDER BY name').all(now-6000,...params)
   const events=sql(`SELECT * FROM events WHERE id>? AND (CASE WHEN sender=? THEN recipient ELSE sender END) IN (SELECT id FROM people WHERE ${allowed}) AND
   ((kind IN ('text','audio') AND (recipient=? OR sender=?)) OR
   (recipient=? AND time>?)) ORDER BY id LIMIT 10`).all(after,id,...params,id,id,id,now-40000)
   return reply({user,people,events})
  }
  if(req.url==='/send' && valid
   && typeof body==='string' && body.trim() && (
    kind==='text'&&body.length<=2000 ||
    kind==='audio'&&/^data:audio\/(webm|mp4|ogg)(;codecs=[\w.,"-]+)?;base64,[a-zA-Z0-9+/=]+$/.test(body) ||
    calls.includes(kind)&&body.length<64000)){
   sql('INSERT INTO events(sender,recipient,kind,body,time) VALUES(?,?,?,?,?)').run(id,to,kind,body,now)
   return reply(true)
  }
  reply(null,400)
 }catch{reply(null,400)}
}
const server=CERT?https.createServer({cert:readFileSync(CERT),key:readFileSync(KEY)},handle):http.createServer(handle)
if(process.env.ELO_TEST!=="1")server.listen(Number(PORT),CERT?'0.0.0.0':'127.0.0.1',()=>console.log('Elo • porta '+PORT))
