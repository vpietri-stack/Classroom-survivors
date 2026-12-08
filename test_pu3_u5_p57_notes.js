'use strict';
const a=require('node:assert/strict'),fs=require('node:fs');
const d=require('./pu3_u5_p57_notes_data');
const {atPage}=require('./api/src/functions/shared/previewNotesCore');
const {webpDimensions}=require('./scripts/check-notes-images.cjs');
a.equal(atPage({book:'PU3',unit:'5',page:'57'}).id,d.id);
a.notEqual(atPage({book:'PU3',unit:'5',page:'59'})?.id,d.id);
a.equal(d.pages.length,3);
const refs=new Set();let total=0;
for(const p of d.pages){
 const b=fs.readFileSync(d.assetBase+p.file);a.deepEqual(webpDimensions(b),[1055,1491]);a.ok(b.length<450000);total+=b.length;
 for(const [i,h] of p.hotspots.entries()){
  const [x,y,w,j]=h.rect;a.ok(x>=0&&y>=0&&w>0&&j>0&&x+w<=p.width&&y+j<=p.height);
  a.ok(d.clips[h.clip].translation);refs.add(h.clip);
  for(const q of p.hotspots.slice(0,i)){const [b,c,e,f]=q.rect;a.ok(Math.min(x+w,b+e)<=Math.max(x,b)||Math.min(y+j,c+f)<=Math.max(y,c),h.clip+' overlaps '+q.clip);}
 }
}
a.ok(total<1500000);
a.equal(refs.size,47);a.equal(d.pages.reduce((n,p)=>n+p.hotspots.length,0),66);
for(const w of ['bird','star','sun','present'])a.equal(d.clips[w],undefined);
a.equal(d.clips.light.translation,'浅色的');
if(!process.argv.includes('--layout-only')){
 const m=require('./pu3_u5_p57_assets/audio-sources.json');a.equal(m.length,refs.size);
 for(const x of m){a.equal(d.clips[x.id].text,x.text);a.equal(fs.statSync(d.clips[x.id].audio).size,x.bytes);}
 a.equal(m.find(x=>x.id==='i-d-like-some-socks-with-yellow-stripes').voice,'Tom');
 a.equal(m.find(x=>x.id==='my-mum-wanted-a-scarf-with-light-pink-spots').voice,'Mia');
}
console.log('P57: 3 posters, 66 non-overlapping tap areas, 47 audio selections, original P57 Study binding.');
