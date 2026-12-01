import {createExtractorFromData} from 'node-unrar-js';
import {createHash,timingSafeEqual} from 'node:crypto';
import './public/importer.js';
const expected='7cb09a0486fb285ee4872a02a1c2ee743c755f5bc99e94066607f4fee944a51c';
const setupHash='c2f00571afa06d0104cb34e75458df0930a685e2235a94f1cb4488e58d593f0a';
const digest=b=>createHash('sha256').update(b).digest('hex');
const problem=(status,msg)=>Object.assign(new Error(msg),{status});
const max=10*1024*1024;
const names={'elma.res':'elma.res','default.lgr':'default.lgr'};
const basename=s=>String(s).replace(/\\/g,'/').split('/').pop().toLowerCase();
let importing=false;
export async function packStatus(pool){const r=await pool.query("SELECT name,octet_length(data) AS bytes FROM game_assets ORDER BY name");return {ready:r.rows.length===2,files:r.rows,version:expected};}
export async function importArchive(req,pool){
 const token=String(req.headers['x-setup-token']||'');if(!timingSafeEqual(Buffer.from(digest(token)),Buffer.from(setupHash)))throw problem(403,'Nieprawidłowy klucz jednorazowy');
 if(importing||(await packStatus(pool)).ready)throw problem(409,'Paczka została już wgrana lub trwa import');
 importing=true;
 try{
  const parts=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>max)throw problem(413,'Archiwum przekracza 10 MB');parts.push(chunk);}const buffer=Buffer.concat(parts);
  if(digest(buffer)!==expected)throw problem(400,'Wybierz dokładnie przesłane archiwum Elastomania_v.1.2.rar');
  let files;
  try{
   const extractor=await createExtractorFromData({data:Uint8Array.from(buffer).buffer});
   const selected=[...extractor.getFileList().fileHeaders].filter(f=>!f.flags.directory&&Object.hasOwn(names,basename(f.name)));
   if(selected.length!==2||selected.some(f=>f.unpSize<100||f.unpSize>4*1024*1024))throw Error('Niekompletne dane gry');
   files=[...extractor.extract({files:selected.map(f=>f.name)}).files];
  }catch(e){throw problem(422,'Nie można wypakować RAR: '+e.message);}
  const data=new Map(files.map(f=>[basename(f.fileHeader.name),Buffer.from(f.extraction||[])]));
  const res=data.get('elma.res'),lgr=data.get('default.lgr');
  if(!res||!lgr||lgr.subarray(0,5).toString()!=='LGR12')throw problem(422,'Brak poprawnego Default.lgr lub Elma.res');
  try{const entries=globalThis.ElmaImport.resEntries(new Uint8Array(res));if(!entries.has('a01.leb')||!entries.has('a42.leb'))throw Error('Brak poziomów');}catch(e){throw problem(422,'Niepoprawny format Elma.res: '+e.message);}
  const db=await pool.connect();try{await db.query('BEGIN');await db.query('LOCK TABLE game_assets IN EXCLUSIVE MODE');const existing=await db.query('SELECT count(*) n FROM game_assets');if(+existing.rows[0].n!==0)throw problem(409,'Paczka została już wgrana');for(const [name,bytes] of data)await db.query('INSERT INTO game_assets(name,data) VALUES($1,$2)',[name,bytes]);await db.query('COMMIT');}catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
  return await packStatus(pool);
 }finally{importing=false;}
}
export async function getAsset(pool,name){if(!Object.hasOwn(names,name))throw problem(404,'Brak pliku');const q=await pool.query('SELECT data FROM game_assets WHERE name=$1',[name]);if(!q.rowCount)throw problem(404,'Brak danych gry na serwerze');return q.rows[0].data;}
