/* Local data importer; no game data is shipped or uploaded. */
(() => {
 const td=new TextDecoder('windows-1252'),te=new TextEncoder();
 const text=(b,start,n)=>td.decode(b.subarray(start,start+n)).split('\0')[0].trim();
 const view=b=>new DataView(b.buffer,b.byteOffset,b.byteLength);
 const check=(x,msg)=>{if(!x)throw Error(msg);};
 const count=(d,o,max)=>{const n=Math.trunc(d.getFloat64(o,true));check(Number.isFinite(n)&&n>=0&&n<=max,'Uszkodzona geometria');return n;};
 function geometry(b){
  const d=view(b);check(text(b,0,5)==='POT14','Nieobsługiwany format LEV');let o=130;
  const n=count(d,o,10000);o+=8;const polys=[];
  for(let i=0;i<n;i++){const grass=d.getInt32(o,true),v=d.getUint32(o+4,true);o+=8;check(v>=3&&v<=100000&&o+16*v<=b.length,'Uszkodzony wielokąt');const pts=[];for(let j=0;j<v;j++){const x=d.getFloat64(o,true),y=d.getFloat64(o+8,true);check(Number.isFinite(x)&&Number.isFinite(y),'Uszkodzone współrzędne');pts.push([x,y]);o+=16;}polys.push([grass,pts]);}
  const objects=count(d,o,100000);o+=8;check(o+objects*28<=b.length,'Uszkodzone obiekty');const objs=[];for(let j=0;j<objects;j++){const x=d.getFloat64(o,true),y=d.getFloat64(o+8,true);check(Number.isFinite(x)&&Number.isFinite(y),'Uszkodzony obiekt');objs.push([x,y,d.getInt32(o+16,true),d.getInt32(o+20,true),d.getInt32(o+24,true)]);o+=28;}return JSON.stringify([polys,objs]);
 }
 async function fingerprint(b){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1',te.encode(geometry(b))))).map(x=>x.toString(16).padStart(2,'0')).join('');}
 function lebToLev(b,name){
  check(text(b,0,5)==='@@^!@','Nieprawidłowy LEB');const d=view(b);let o=146;const p=count(d,130,10000),objects=count(d,138,100000);
  for(let i=0;i<p;i++){const v=d.getUint32(o+4,true);check(v>=3&&v<=100000,'Uszkodzony LEB');o+=8+16*v;check(o<=b.length,'LEB ucięty');}
  const r=new Uint8Array(b.length);r.set(b.subarray(0,138));r.set(te.encode('POT14'));r.fill(0,43,94);r.set(te.encode(name).slice(0,50),43);r.set(b.subarray(146,o),138);r.set(b.subarray(138,146),o-8);r.set(b.subarray(o),o);geometry(r);check(objects>=1,'Brak obiektów');return r;
 }
 function resEntries(b){
  const d=view(b),n=d.getUint32(0,true);check(n>0&&n<=150&&d.getUint32(3604,true)===1347839,'Nieobsługiwany Elma.res');
  const short=x=>(x<<16)>>16;
  for(const initial of [9982,9882]){let a=23,c=3391,v=initial;const table=b.slice(4,3604);for(let i=0;i<table.length;i++){table[i]^=a&255;a%=c;v=short(v+a*c);a=short(31*v+c);}
   const tv=view(table);for(const swapped of [false,true]){const result=new Map();let good=true;for(let i=0;i<n;i++){const p=i*24,k=text(table,p,16).toLowerCase(),size=tv.getUint32(p+(swapped?20:16),true),offset=tv.getUint32(p+(swapped?16:20),true);if(!/^[a-z0-9_.-]+$/.test(k)||offset<3608||size===0||offset+size>b.length){good=false;break;}result.set(k,b.slice(offset,offset+size));}if(good)return result;}
  }throw Error('Nie można odczytać Elma.res (niepełny lub inny format)');
 }
 const internalNames=['a01','a02','a03','a04','a05','a06','a07','ujtag','a08','a09','ujgrav','a10','a11','a12','a13','a14','a15','a16','a17','ujupdown','a18','a19','a20','a21','a22','a23','a24','a25','a26','ujkomb','a27','ujtolcs','a28','ujzuhan','a29','a30','a31','a32','ujvissza','a33','a34','a35','a36','a37','ujcsab','mate','a38','ujdownhi','ujcsomo','a39','a40','a41','ujhook','a42'];
 function pcx(b,trans){
  const d=view(b);check(b.length>=897&&b[0]===10&&b[3]===8&&b[65]===1&&b[b.length-769]===12,'Nieobsługiwany obraz PCX');
  const w=d.getUint16(8,true)-d.getUint16(4,true)+1,h=d.getUint16(10,true)-d.getUint16(6,true)+1,stride=d.getUint16(66,true);check(w>0&&h>0&&stride>=w&&stride*h<16e6,'Nieprawidłowy rozmiar PCX');
  const pix=new Uint8Array(stride*h);let p=128,j=0;while(j<pix.length&&p<b.length-769){let x=b[p++],n=1;if((x&192)===192){n=x&63;x=b[p++];}check(n>0&&j+n<=pix.length,'Uszkodzony PCX');pix.fill(x,j,j+n);j+=n;}check(j===pix.length,'Niepełny PCX');
  const tr=trans===10?-1:trans===11?0:trans===13?pix[w-1]:trans===14?pix[(h-1)*stride]:trans===15?pix[(h-1)*stride+w-1]:pix[0],pal=b.subarray(b.length-768);
  const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d'),img=ctx.createImageData(w,h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=pix[y*stride+x],o=(y*w+x)*4;img.data[o]=pal[i*3];img.data[o+1]=pal[i*3+1];img.data[o+2]=pal[i*3+2];img.data[o+3]=i===tr?0:255;}ctx.putImageData(img,0,0);return c;
 }
 async function lgr(b){
  const d=view(b);check(text(b,0,5)==='LGR12'&&d.getUint32(9,true)===1002,'Nieobsługiwany LGR');const n=d.getUint32(5,true),m=d.getUint32(13,true);check(n<3500&&m<3500,'Nieprawidłowy LGR');let o=17+m*26;const types=new Map();
  for(let i=0;i<m;i++){const k=text(b,17+i*10,10).toLowerCase();const t=d.getInt32(17+m*10+i*4,true),a=d.getInt32(17+m*22+i*4,true);types.set(k,t===101?10:a);}
  const images=new Map();for(let i=0;i<n;i++){const k=text(b,o,20).toLowerCase().replace(/\.pcx$/,''),size=d.getUint32(o+20,true);o+=24;check(size>0&&o+size<=b.length,'Niepełny LGR');const isNeeded=!/^q2|^qcolors$/.test(k);if(isNeeded){const c=pcx(b.subarray(o,o+size),types.get(k)??(/^ground$|^sky|^stone|^brick$|^qgrass$/.test(k)?10:12));images.set(k,c);}o+=size;}
  check(d.getUint32(o,true)===187565543,'Uszkodzony koniec LGR');const out=new Map();for(const [k,c] of images){const name=({q1bike:'bike',q1head:'head',q1wheel:'wheel',q1susp1:'susp1',q1susp2:'susp2'})[k]||k;const png=await new Promise(ok=>c.toBlob(ok,'image/png'));check(png,'Konwersja PNG nie powiodła się');out.set('art/default/'+name+'.png',png);}
  if(out.has('art/default/sky.png')&&!out.has('art/default/sky4.png'))out.set('art/default/sky4.png',out.get('art/default/sky.png'));return out;
 }
 async function importFolder(files,onProgress=()=>{}){
  const res=files.find(f=>f.name.toLowerCase()==='elma.res'),gr=files.find(f=>f.name.toLowerCase()==='default.lgr');check(res&&gr,'Wybierz wypakowany folder Elma v.1.2 z Elma.res oraz Lgr/Default.lgr');
  onProgress('Odczyt poziomów i dźwięków…');const entries=resEntries(new Uint8Array(await res.arrayBuffer()));const descriptions=entries.get('desclist.txt');check(descriptions,'Brak listy nazw tras');const names=td.decode(descriptions).split(/\r?\n/).map(x=>x.trim()).filter(Boolean);const pack=new Map(),levelNames={};
  for(let i=0;i<internalNames.length;i++){const original=entries.get(internalNames[i]+'.leb'),name=names[i]||'Level '+(i+1),path='lev/QWQUU'+String(i+1).padStart(3,'0')+'.LEV';check(original,'Brak poziomu '+(i+1));const bytes=lebToLev(original,name);pack.set(path.toLowerCase(),new Blob([bytes]));levelNames[path]=name;}
  for(const[k,b]of entries)if(k.endsWith('.wav'))pack.set('snd/'+k,new Blob([b],{type:'audio/wav'}));
  onProgress('Konwersja oryginalnej grafiki…');for(const[k,b]of await lgr(new Uint8Array(await gr.arrayBuffer())))pack.set(k,b);
  for(const f of files){if(/^lost\d{2}\.lev$/i.test(f.name)){const n='lev/li/'+f.name;pack.set(n.toLowerCase(),f);try{levelNames[n]=text(new Uint8Array(await f.arrayBuffer()),43,51);}catch{}}}
  pack.set('lev/names.json',new Blob([JSON.stringify(levelNames)],{type:'application/json'}));return pack;
 }
 async function classicFingerprints(bytes){const entries=resEntries(bytes),result={};for(let i=0;i<internalNames.length;i++){const raw=entries.get(internalNames[i]+'.leb');check(raw,'Missing classic level '+(i+1));const path='lev/QWQUU'+String(i+1).padStart(3,'0')+'.LEV';result[path]=await fingerprint(lebToLev(raw,''));}check(Object.keys(result).length===54,'Expected 54 internal levels');return result;}
 globalThis.ElmaImport={importFolder,geometry,fingerprint,lebToLev,resEntries,classicFingerprints};
})();