import {createHash,randomBytes,scryptSync,timingSafeEqual} from 'node:crypto';
export const ENGINE='elma-web-f39308cfc828ee022943000cd6af851482a3bc5a-ticks-v1';
export const MAX_STEPS=120000;
export const points=r=>[10,6,4,3,2][r-1]??1;
export const timeCs=n=>Math.round(n*0.0055/0.4368*100);
export const token=()=>randomBytes(32).toString('hex');
export const hash=s=>createHash('sha256').update(s).digest('hex');
export function secretMatch(a,b){return typeof a==='string'&&typeof b==='string'&&timingSafeEqual(Buffer.from(hash(a)),Buffer.from(hash(b)));}
export function passwordHash(p){const salt=randomBytes(16).toString('hex');return salt+':'+scryptSync(p,salt,64).toString('hex');}
export function passwordOK(p,stored){if(typeof p!=='string'||p.length>128||!stored)return false;const [salt,digest]=stored.split(':');return secretMatch(scryptSync(p,salt,64).toString('hex'),digest);}
export function validNick(s){return typeof s==='string'&&/^[\p{L}\p{N}_ -]{3,24}$/u.test(s)&&s.trim()===s;}
export function validLevel(s){return typeof s==='string'&&/^lev\/[A-Za-z0-9_./ -]+\.lev$/i.test(s)&&!s.includes('..')&&s.length<150;}
export function classicNo(s){const m=/^lev\/QWQUU(\d{3})\.LEV$/i.exec(s);return m&&+m[1]>=1&&+m[1]<=54?+m[1]:null;}
export function validHash(s){return typeof s==='string'&&/^[a-f0-9]{40}$/.test(s);}
export function validateRun(b){
 if(!b||!validLevel(b.level)||!validHash(b.levelHash)||typeof b.id!=='string'||!/^[a-f0-9-]{36}$/.test(b.id)||b.engine!==ENGINE||b.rewinds!==0||b.assisted!==false)throw Error('Niepoprawny lub wspomagany przejazd');
 if(!Array.isArray(b.inputs)||b.inputs.length<1||b.inputs.length>MAX_STEPS||b.inputs.some(x=>!Number.isInteger(x)||x<0||x>31))throw Error('Nieprawidłowy zapis sterowania');
 const time=timeCs(b.inputs.length); if(time<10||!Number.isFinite(b.wallTime)||b.wallTime<0||Math.abs(b.wallTime-time/100)>Math.max(.35,time/100*.025))throw Error('Niezgodny czas');
 const r=b.replay;
 if(!r||r.file!==b.level||r.fps!==30||!Array.isArray(r.frames)||!r.frames.length||r.frames.length>8981||!Array.isArray(r.events)||r.events.length>3900)throw Error('Niepoprawna powtórka');
 let prev=-1; const fields=['t','bx','by','lx','ly','rx','ry','hx','hy','bodyX','bodyY','rot','wL','wR','flags','gas','apples'];
 for(const f of r.frames){if(!f||fields.some(k=>!Number.isFinite(f[k])||Math.abs(f[k])>1e8)||f.t<=prev)throw Error('Niepoprawna klatka');prev=f.t;}
 if(!r.events.some(e=>e&&e.type==='finish'&&Number.isFinite(e.time)&&Math.abs(e.time-b.inputs.length*.0055)<.012))throw Error('Brak ukończenia');
 return time;
}
export function general(rows,classicMap){
 const result=new Map();const get=r=>{if(!result.has(r.nick))result.set(r.nick,{nick:r.nick,completed:0,wins:0,podiums:0,points:0,totalTime:null,_sum:0});return result.get(r.nick);};
 for(const r of rows){const n=classicNo(r.level);if(!n||classicMap[r.level]!==r.level_hash)continue;const p=get(r);p.completed++;p._sum+=+r.time_cs;p.points+=points(+r.rank);if(+r.rank===1)p.wins++;if(+r.rank<=3)p.podiums++;}
 return [...result.values()].map(({_sum,...r})=>({...r,totalTime:r.completed===54?_sum:null})).sort((a,b)=>b.points-a.points||b.completed-a.completed||a.nick.localeCompare(b.nick));
}