import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
const pin='f39308cfc828ee022943000cd6af851482a3bc5a';
const base='https://raw.githubusercontent.com/Spryt/elma-web/'+pin+'/';
const files=['LICENSE','index.html','js/vec.js','js/level.js','js/levfile.js','js/physics.js','js/lgr.js','js/render.js','js/render2.js','js/sound.js','js/win.js','js/recorder.js','js/menu.js','js/elmapack.js','js/main.js'];
const out=resolve('public/game');
for(const file of files){
  const res=await fetch(base+file); if(!res.ok)throw Error(file+': '+res.status);
  const path=resolve(out,file);await mkdir(dirname(path),{recursive:true});await writeFile(path,await res.text());
}
function once(src,from,to){if(src.split(from).length!==2)throw Error('Upstream patch mismatch: '+from);return src.replace(from,to);}
const edit=async(file,fn)=>{const p=resolve(out,file);await writeFile(p,fn(await readFile(p,'utf8')));};
await edit('index.html',s=>{
  s=s.replace(/^.*cdn\.logview\.ru.*\n/gm,'').replace(/^.*<link[^>]+(?:icon|apple-touch-icon)[^>]*>.*\n/gm,'');
  s=once(s,'<script src="js/vec.js?v=29"></script>','<script src="/importer.js"></script>\n<script src="/online.js"></script>\n<script src="js/vec.js?v=29"></script>');
  return once(s,'EM.Main.boot(document.getElementById("game"));','ElmaOnline.boot(() => EM.Main.boot(document.getElementById("game")));');
});
await edit('js/lgr.js',s=>once(s,'img.src = BASE + (name === "sky" ? "sky4.png" : name + ".png");','img.src = ElmaOnline.assetURL(BASE + (name === "sky" ? "sky4.png" : name + ".png"));'));
await edit('js/main.js',s=>{
  s=once(s,'const m = game.motor;\n\n    // ---- replay playback mode ----','const m = game.motor;\n    if (game.status === "riding") ElmaOnline.tick(game);\n\n    // ---- replay playback mode ----');
  s=once(s,'game._winResult = EM.Win.recordTime(game._levelFile, game.level.name, game.finish_time);','ElmaOnline.finish(game);\n      game._winResult = EM.Win.recordTime(game._levelFile, game.level.name, game.finish_time);');
  s=once(s,'function reset(game) {','function reset(game) {\n    ElmaOnline.reset(game);');
  s=once(s,'if (game.motor) {\n      game.cam = { x: game.motor.bike.r.x, y: game.motor.bike.r.y };\n    }\n  }','if (game.motor) {\n      game.cam = { x: game.motor.bike.r.x, y: game.motor.bike.r.y };\n    }\n    ElmaOnline.ghost(game);\n  }');
  s=once(s,'if (gen !== _levelLoadGen) return null; // superseded while rendering','if (gen !== _levelLoadGen) return null; // superseded while rendering\n      ElmaOnline.level(game);');
  s=once(s,'const rd = await EM.Recorder.loadAsync(game._levelFile, false);','const rd = game._onlinePlayback || await EM.Recorder.loadAsync(game._levelFile, false);\n    game._onlinePlayback = null;');
  s=once(s,'window.addEventListener("keydown", (e) => {','window.addEventListener("keydown", (e) => {\n      if (document.querySelector("dialog[open]")) return;');
  return s;
});
console.log('Pinned engine code ready. No lev/art/rec/snd files downloaded.');
// Derive comparison fingerprints only; do not retain copyrighted level bytes.
await import('../public/importer.js');
const canonical={};
for(let start=1;start<=54;start+=8){await Promise.all(Array.from({length:Math.min(8,55-start)},async(_,i)=>{const path='lev/QWQUU'+String(start+i).padStart(3,'0')+'.LEV';const r=await fetch(base+path);if(!r.ok)throw Error('Level fingerprint: '+r.status);canonical[path]=await globalThis.ElmaImport.fingerprint(new Uint8Array(await r.arrayBuffer()));}));}
await writeFile(resolve('generated-classics.mjs'),'export const classics='+JSON.stringify(Object.fromEntries(Object.entries(canonical).sort()))+';\n');
