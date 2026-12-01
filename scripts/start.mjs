import http from 'node:http';
import {access} from 'node:fs/promises';
if(process.env.DATABASE_URL&&process.env.GATE_PASSWORD){await import('../server.mjs');}
else{
 await access(new URL('../public/game/index.html',import.meta.url));
 http.createServer((req,res)=>{
  res.setHeader('Cache-Control','no-store');
  if(req.url==='/health'){res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({ok:true,stage:'waiting-for-database',gameplay:false}));return;}
  res.writeHead(503,{'Content-Type':'text/html; charset=utf-8'});res.end('<!doctype html><meta charset="utf-8"><title>Elasto Mania Online – staging</title><style>body{background:#20261b;color:#e3ddbd;font:16px Tahoma,sans-serif;text-align:center;padding:15vh}h1{color:#e7c56e}</style><h1>ELASTO MANIA ONLINE</h1><p>GRAHUBABUBA • ŚRODOWISKO TESTOWE</p><p>Oczekiwanie na trwałą bazę rekordów. Gra nie jest jeszcze dostępna.</p>');
 }).listen(process.env.PORT||10000,'0.0.0.0',()=>console.log('Staging only: database not configured'));
}
