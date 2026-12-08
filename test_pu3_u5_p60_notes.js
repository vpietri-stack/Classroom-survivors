'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),d=require('./pu3_u5_p60_notes_data');
const {atPage}=require('./api/src/functions/shared/previewNotesCore');
const {webpDimensions}=require('./scripts/check-notes-images.cjs');
const at=page=>atPage({book:'PU3',unit:'5',page});
a.equal(at('60').id,d.id);a.equal(at('60').reader,'pu3_u5_p60_notes.html');
a.ok(!at('61'));a.ok(!at('58'));a.equal(at('59').id,'pu3-u5-p59');
a.deepEqual(d.pages.map(p=>p.hotspots.length),[12,10,21,13,8,14]);
const keys=new Set();let total=0;
for(const p of d.pages){
 const b=fs.readFileSync(d.assetBase+p.file);a.deepEqual(webpDimensions(b),[1055,1491]);a.ok(b.length<=450000);total+=b.length;
 for(const [i,h] of p.hotspots.entries()){
  const [x,y,w,z]=h.rect;a.ok(x>=0&&y>=0&&w>0&&z>0&&x+w<=1055&&y+z<=1491,h.clip);
  for(const q of p.hotspots.slice(0,i)){
   const [b,c,e,f]=q.rect;a.ok(Math.min(x+w,b+e)<=Math.max(x,b)||Math.min(y+z,c+f)<=Math.max(y,c),h.clip+' overlaps '+q.clip);
  }
  a.ok(d.clips[h.clip].translation);keys.add(h.clip);
 }
}
a.ok(total<=1500000,total);a.equal(keys.size,76);a.equal(keys.size,Object.keys(d.clips).length);
const vocab=['paper','card','plastic','wood','wool','glass','metal','gold','silver','scissors','props','scene','set','design','cut-up','cut-out','colour-in','glue'];
for(const id of vocab) a.ok(keys.has(id)&&keys.has(id+'-example'));
if(!process.argv.includes('--layout-only')){
 const rows=require('./pu3_u5_p60_assets/audio-sources.json');a.equal(rows.length,keys.size);
 const map=Object.fromEntries(rows.map(x=>[x.id,x]));
 for(const x of rows){a.equal(x.text,d.clips[x.id].text);a.equal(fs.statSync(d.clips[x.id].audio).size,x.bytes);}
 for(const id of vocab) a.match(map[id].source,/Youdao|Sound of Text/);
 for(const id of ['comic-forest','comic-tree','comic-card','comic-leaves']) a.equal(map[id].voice,'Tom');
 for(const id of ['lets-tree','why-river','what-boat','should-paint','design-example']) a.equal(map[id].voice,'Mia');
 for(const id of ['shall-we-tree','could-tree','how-bridge','maybe-fish','why-bridge']) a.equal(map[id].voice,'Tom');
 for(const id of keys) if(id.endsWith('-title')||id.endsWith('-pattern')||id.endsWith('-rule')) a.equal(map[id].voice,'teacher reference');
}
console.log('P60–61: paired assignment, six posters, 78 tap targets, 76 audio clips.');
