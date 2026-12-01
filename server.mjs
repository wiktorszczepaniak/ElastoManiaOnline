import http from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import pg from 'pg';
import {packStatus,importArchive,getAsset} from './asset-server.mjs';
import {ENGINE,token,hash,secretMatch,passwordHash,passwordOK,validNick,validLevel,validHash,validateRun,general} from './core.mjs';
let {classics}=await import('./generated-classics.mjs');
const {Pool}=pg;
const {DATABASE_URL,GATE_PASSWORD,PORT=10000,NODE_ENV}=process.env;
if(!DATABASE_URL||!GATE_PASSWORD)throw Error('DATABASE_URL and GATE_PASSWORD required');
const pool=new Pool({connectionString:DATABASE_URL,max:5});
await pool.query(await readFile(new URL('./schema.sql',import.meta.url),'utf8'));
const installed=await pool.query("SELECT data FROM game_assets WHERE name='elma.res'");
if(installed.rowCount){classics=await globalThis.ElmaImport.classicFingerprints(new Uint8Array(installed.rows[0].data));console.log('Verified '+Object.keys(classics).length+' installed level fingerprints');}
const root=resolve('public');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.txt':'text/plain; charset=utf-8','.json':'application/json'};
const fail=(status,message)=>Object.assign(new Error(message),{status});
const cookie=(key,value,age)=>key+'='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+age+(NODE_ENV==='production'?'; Secure':'');
const cookies=req=>Object.fromEntries((req.headers.cookie||'').split(';').map(s=>s.trim().split('=')).filter(a=>a.length===2));
const send=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(data));};
const json=async(req,limit=6_000_000)=>{if(!String(req.headers['content-type']).startsWith('application/json'))throw fail(415,'JSON required');let size=0;const chunks=[];for await(const c of req){size+=c.length;if(size>limit)throw fail(413,'Za duży zapis');chunks.push(c);}try{return JSON.parse(Buffer.concat(chunks).toString());}catch{throw fail(400,'Błędny JSON');}};
const limiter=new Map();function rate(req,key,n,ms){const ip=req.socket.remoteAddress;const id=ip+':'+key;const now=Date.now();if(limiter.size>10000)for(const[k,v]of limiter)if(v.until<now)limiter.delete(k);let r=limiter.get(id);if(!r||r.until<now)r={until:now+ms,n:0};r.n++;limiter.set(id,r);if(r.n>n)throw fail(429,'Spróbuj później');}
async function user(c){if(!/^[a-f0-9]{64}$/.test(c.elma_session||''))return null;const q=await pool.query('SELECT p.id,p.nick,p.created_at,p.settings FROM sessions s JOIN players p ON p.id=s.player_id WHERE s.token_hash=$1 AND s.expires_at>now()',[hash(c.elma_session)]);return q.rows[0]||null;}
async function gate(c){if(!/^[a-f0-9]{64}$/.test(c.elma_gate||''))return false;return (await pool.query('SELECT 1 FROM gates WHERE token_hash=$1 AND expires_at>now()',[hash(c.elma_gate)])).rowCount>0;}
const ranked='SELECT b.*,p.nick,row_number() OVER(PARTITION BY level,level_hash,engine,verified ORDER BY time_cs,created_at,player_id) rank FROM bests b JOIN players p ON p.id=b.player_id WHERE engine=$1 AND verified=$2';
async function staticFile(res,path){const file=resolve(root,'.'+path);if(!file.startsWith(root+sep))throw fail(404,'Nie ma pliku');if(!mime[extname(file)]&&!file.endsWith('/LICENSE'))throw fail(404,'Nie ma pliku');let s;try{s=await stat(file);}catch{throw fail(404,'Nie ma pliku');}if(!s.isFile())throw fail(404,'Nie ma pliku');const bytes=await readFile(file);res.writeHead(200,{'Content-Type':mime[extname(file)]||'text/plain'});res.end(bytes);}
pool.on('error',e=>console.error('Database pool error:',e.code||e.name));
const server=http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','DENY');res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'");
 try{
 const url=new URL(req.url,'http://localhost'),path=decodeURIComponent(url.pathname),method=req.method,c=cookies(req);
 if(method==='POST'&&(req.headers['sec-fetch-site']==='cross-site'||(req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host)))throw fail(403,'Nieprawidłowe źródło');
 if(path==='/health'&&method==='GET'){await pool.query('SELECT 1');return send(res,200,{ok:true,engine:ENGINE});}
 if(path==='/gate'&&method==='POST'){rate(req,'gate',30,60000);const b=await json(req,4096);if(!secretMatch(b.password,GATE_PASSWORD))throw fail(403,'Nieprawidłowe hasło');const t=token();await pool.query("INSERT INTO gates VALUES($1,now()+interval '30 days')",[hash(t)]);res.setHeader('Set-Cookie',cookie('elma_gate',t,2592000));return send(res,200,{ok:true});}
 if(!(await gate(c))){if(method==='GET'&&(path==='/'||path==='/gate.html'))return await staticFile(res,'/gate.html');throw fail(403,'Podaj hasło do gry');}
 if(path==='/favicon.ico'&&method==='GET'){res.writeHead(204);return res.end();}
 if(path==='/setup'&&method==='GET')return await staticFile(res,'/setup.html');
 if(path==='/api/assets/status'&&method==='GET')return send(res,200,await packStatus(pool));
 if(path==='/api/assets/import'&&method==='POST'){rate(req,'asset-import',5,60000);const result=await importArchive(req,pool);classics=await globalThis.ElmaImport.classicFingerprints(new Uint8Array(await getAsset(pool,'elma.res')));return send(res,200,result);}
 if(path.startsWith('/api/assets/file/')&&method==='GET'){const b=await getAsset(pool,path.slice('/api/assets/file/'.length));res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Length':b.length});return res.end(b);}
 if(path==='/'){res.writeHead(302,{Location:'/game/index.html'});return res.end();}
 if(method==='GET'&&!path.startsWith('/api/'))return await staticFile(res,path);
 if(path==='/api/auth'&&method==='POST'){rate(req,'auth',40,60000);const b=await json(req,4096);if(!validNick(b.nick)||typeof b.password!=='string'||b.password.length<8||b.password.length>128)throw fail(400,'Nick 3–24 znaki, hasło minimum 8 znaków');let p;
 if(b.register===true){try{p=(await pool.query('INSERT INTO players(nick,password_hash) VALUES($1,$2) RETURNING id,nick',[b.nick,passwordHash(b.password)])).rows[0];}catch(e){if(e.code==='23505')throw fail(409,'Nick zajęty');throw e;}}
 else{p=(await pool.query('SELECT * FROM players WHERE lower(nick)=lower($1)',[b.nick])).rows[0];if(!p||!passwordOK(b.password,p.password_hash))throw fail(401,'Błędne dane');}
 const t=token();await pool.query("INSERT INTO sessions VALUES($1,$2,now()+interval '30 days')",[hash(t),p.id]);res.setHeader('Set-Cookie',cookie('elma_session',t,2592000));return send(res,200,{nick:p.nick,id:p.id});}
 const p=await user(c);
 if(path==='/api/me'&&method==='GET')return send(res,200,{player:p,engine:ENGINE,classics,verifiedAvailable:false});
 if(!p)throw fail(401,'Zaloguj się');
 if(path==='/api/logout'&&method==='POST'){await pool.query('DELETE FROM sessions WHERE token_hash=$1',[hash(c.elma_session)]);res.setHeader('Set-Cookie',cookie('elma_session','',0));return send(res,200,{ok:true});}
 if(path==='/api/ticket'&&method==='POST'){rate(req,'ticket',240,60000);const b=await json(req,4096);if(!/^[0-9a-f-]{36}$/.test(b.id||''))throw fail(400,'Nieprawidłowy identyfikator');await pool.query('INSERT INTO tickets(id,player_id) VALUES($1,$2) ON CONFLICT DO NOTHING',[b.id,p.id]);return send(res,200,{ok:true});}
 if(path==='/api/run'&&method==='POST'){
 rate(req,'run',90,60000);const b=await json(req);let time;try{time=validateRun(b);if(classics[b.level]!==b.levelHash)throw Error('Niezgodna wersja trasy');}catch(e){throw fail(400,e.message);}
 const verified=false;const db=await pool.connect();try{await db.query('BEGIN');const ticket=(await db.query('SELECT player_id,extract(epoch from now()-started_at) elapsed FROM tickets WHERE id=$1 FOR UPDATE',[b.id])).rows[0];
 if(!ticket||String(ticket.player_id)!==String(p.id)||+ticket.elapsed+2<time/100||+ticket.elapsed>7200)throw fail(400,'Nieprawidłowa sesja przejazdu');
 const created=await db.query('INSERT INTO attempts(id,player_id,level,level_hash,engine,time_cs,verified,replay) VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING RETURNING id',[b.id,p.id,b.level,b.levelHash,ENGINE,time,verified,JSON.stringify(b.replay)]);
 if(!created.rowCount){await db.query('ROLLBACK');return send(res,200,{duplicate:true});}
 const best=await db.query('INSERT INTO bests(player_id,level,level_hash,engine,verified,time_cs,attempt_id) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(player_id,level,level_hash,engine,verified) DO UPDATE SET time_cs=EXCLUDED.time_cs,attempt_id=EXCLUDED.attempt_id,created_at=now() WHERE bests.time_cs>EXCLUDED.time_cs RETURNING *',[p.id,b.level,b.levelHash,ENGINE,verified,time,b.id]);
 await db.query('UPDATE attempts SET improved=$2 WHERE id=$1',[b.id,best.rowCount>0]);await db.query('COMMIT');return send(res,200,{timeCs:time,improved:best.rowCount>0,verified});
 }catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}}
 if(path==='/api/board'&&method==='GET'){const level=url.searchParams.get('level'),h=url.searchParams.get('hash')||classics[level];if(!validLevel(level)||!validHash(h))throw fail(400,'Wybierz trasę');const rows=(await pool.query('SELECT nick,rank,time_cs,created_at,attempt_id FROM ('+ranked+') q WHERE level=$3 AND level_hash=$4 ORDER BY rank',[ENGINE,false,level,h])).rows;return send(res,200,{rows,verified:false});}
 if(path==='/api/general'&&method==='GET'){const rows=(await pool.query(ranked,[ENGINE,false])).rows;const data=general(rows,classics);const stats=(await pool.query('SELECT p.nick,p.created_at,count(a.id) attempts,count(a.id) FILTER(WHERE a.improved) improvements FROM players p LEFT JOIN attempts a ON a.player_id=p.id AND a.engine=$1 GROUP BY p.id',[ENGINE])).rows;const map=new Map(data.map(r=>[r.nick,r]));return send(res,200,{rows:stats.map(s=>({...{completed:0,wins:0,podiums:0,points:0,totalTime:null},...map.get(s.nick),...s})).sort((a,b)=>b.points-a.points||b.completed-a.completed),verified:false});}
 if(path==='/api/history'&&method==='GET'){const rows=(await pool.query('SELECT level,time_cs,created_at,improved FROM attempts WHERE player_id=$1 AND engine=$2 ORDER BY created_at DESC LIMIT 100',[p.id,ENGINE])).rows;return send(res,200,{rows});}
 if(path==='/api/replay'&&method==='GET'){const id=url.searchParams.get('id');if(!/^[0-9a-f-]{36}$/.test(id||''))throw fail(400,'Błędny identyfikator');const r=(await pool.query('SELECT replay FROM attempts WHERE id=$1 AND engine=$2',[id,ENGINE])).rows[0];if(!r)throw fail(404,'Brak powtórki');return send(res,200,r.replay);}
 if(path==='/api/settings'&&method==='POST'){const b=await json(req,4096);const settings={sound:b.sound!==false,ghostPersonal:b.ghostPersonal!==false,ghostWorldRecord:b.ghostWorldRecord===true};await pool.query('UPDATE players SET settings=$2 WHERE id=$1',[p.id,JSON.stringify(settings)]);return send(res,200,settings);}
 throw fail(404,'Nie znaleziono');
 }catch(e){if(!e.status)console.error(e.message);if(!res.headersSent)send(res,e.status||500,{error:e.status?e.message:'Błąd serwera'});else res.end();}
});
server.listen(PORT,'0.0.0.0',()=>console.log('Elma Online ready on '+PORT));