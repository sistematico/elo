import http from 'node:http'
import https from 'node:https'
import { DatabaseSync } from 'node:sqlite'
import { randomBytes, createHash } from 'node:crypto'
import { mkdirSync, readFileSync } from 'node:fs'

const { PORT=3000, CERT, KEY, DATA='data' } = process.env
mkdirSync(DATA,{recursive:true,mode:0o700})
const db=new DatabaseSync(DATA+'/elo.db')
db.exec(`PRAGMA busy_timeout=3000;
CREATE TABLE IF NOT EXISTS people(id INTEGER PRIMARY KEY, name TEXT, invite TEXT, expires INTEGER, session TEXT, seen INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY AUTOINCREMENT, sender INTEGER, recipient INTEGER, kind TEXT, body TEXT, time INTEGER);`)
const sql=q=>db.prepare(q)
const token=()=>randomBytes(24).toString('hex')
const hash=s=>createHash('sha256').update(s).digest('hex')
const [, ,command,arg]=process.argv
export function cli(command,arg){
 if(command==='convidar' && arg?.trim()){
  const code=token()
  sql('INSERT INTO people(name,invite,expires) VALUES(?,?,?)').run(arg.trim().slice(0,40),hash(code),Date.now()+900000)
  return code
 }else if(command==='remover') sql('UPDATE people SET session=NULL,invite=NULL WHERE id=?').run(Number(arg))
 else console.table(sql('SELECT id,name,session IS NOT NULL AS ativo FROM people').all())
}
if(command){
 const result=cli(command,arg)
 if(result)console.log('/#'+result)
 process.exit()
}
const files={'/small.png':['small.png','image/png'],'/':['index.html','text/html'],'/app.js':['client.js','text/javascript'],'/style.css':['style.css','text/css'],'/manifest.webmanifest':['manifest.webmanifest','application/manifest+json'],'/icon.png':['icon.png','image/png']}
const calls=['offer','answer','ice','end']
const limits=new Map()
setInterval(()=>{
 limits.clear()
 sql("DELETE FROM events WHERE kind NOT IN ('text','audio') AND time<?").run(Date.now()-60000)
},60000).unref()
export async function handle(req,res){
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Content-Security-Policy',"default-src 'self'; media-src 'self' data: blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
 res.setHeader('X-Content-Type-Options','nosniff')
 const reply=(v,status=200)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(v))}
 try{
  if(req.method==='GET' && Object.hasOwn(files,req.url)){
   const [file,mime]=files[req.url]
   res.setHeader('Content-Type',mime)
   return res.end(readFileSync('public/'+file))
  }
  if(req.method!=='POST'||req.headers['content-type']!=='application/json'||req.headers.origin!==(CERT?'https':'http')+'://'+req.headers.host) return reply(null,403)
  const key=req.url==='/login'?req.socket.remoteAddress:'user:'+hash(req.headers.cookie||'')
  limits.set(key,(limits.get(key)||0)+1)
  if(limits.get(key)>(req.url==='/login'?30:300))return reply(null,429)
  const session=req.headers.cookie?.match(/(?:^|; )elo=([a-f0-9]{48})/)?.[1]
  const user=sql('SELECT id,name FROM people WHERE session=?').get(hash(session||''))
  if(!user && req.url!=='/login')return reply(null,401)
  const parts=[]
  let size=0
  for await(const chunk of req){
   if((size+=chunk.length)>4200000)return reply(null,413)
   parts.push(chunk)
  }
  const {code,to,kind,body,after=0}=JSON.parse(Buffer.concat(parts))
  const now=Date.now()
  if(req.url==='/login'){
   const secret=token()
   if(!sql('UPDATE people SET session=?,invite=NULL WHERE invite=? AND expires>?').run(hash(secret),hash(code),now).changes)return reply(null,401)
   res.setHeader('Set-Cookie','elo='+secret+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000'+(CERT?'; Secure':''))
   return reply(true)
  }
  const id=user.id
  if(!sql('UPDATE people SET seen=? WHERE id=? AND session=?').run(now,id,hash(session)).changes)return reply(null,401)
  if(req.url==='/sync' && Number.isSafeInteger(after)){
   const people=sql('SELECT id,name,seen>? AS online FROM people WHERE session IS NOT NULL AND id!=? ORDER BY name').all(now-6000,id)
   const events=sql(`SELECT * FROM events WHERE id>? AND
   ((kind IN ('text','audio') AND (recipient=? OR sender=?)) OR
   (recipient=? AND time>?)) ORDER BY id LIMIT 10`).all(after,id,id,id,now-40000)
   return reply({user,people,events})
  }
  if(req.url==='/send' && Number.isSafeInteger(to)&&to!==id&&sql('SELECT id FROM people WHERE id=? AND session IS NOT NULL').get(to)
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
