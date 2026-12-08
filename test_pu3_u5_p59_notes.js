'use strict';
const a=require('node:assert/strict'),fs=require('node:fs');
const d=require('./pu3_u5_p59_notes_data');
const {atPage}=require('./api/src/functions/shared/previewNotesCore');
const {webpDimensions}=require('./scripts/check-notes-images.cjs');
for(const [page,id] of [['57','pu3-u5-p57'],['59',d.id]]) a.equal(atPage({book:'PU3',unit:'5',page}).id,id);
a.equal(atPage({book:'PU3',unit:'5',page:'59'}).reader,'pu3_u5_p59_notes.html');
a.ok(!atPage({book:'PU3',unit:'5',page:'58'}));
a.equal(d.pages.length,3);
const refs=new Set(); let imageBytes=0;
for(const p of d.pages){
 const b=fs.readFileSync(d.assetBase+p.file);a.deepEqual(webpDimensions(b),[1055,1491]);imageBytes+=b.length;
 for(const [i,h] of p.hotspots.entries()){
  const [x,y,w,j]=h.rect;a.ok(w>0&&j>0&&x>=0&&y>=0&&x+w<=1055&&y+j<=1491);
  a.ok(d.clips[h.clip].translation);refs.add(h.clip);
  for(const q of p.hotspots.slice(0,i)){const [b,c,e,f]=q.rect;a.ok(Math.min(x+w,b+e)<=Math.max(x,b)||Math.min(y+j,c+f)<=Math.max(y,c),h.clip+' overlaps '+q.clip);}
 }
}
a.ok(imageBytes<1500000);a.equal(refs.size,37);a.equal(refs.size,Object.keys(d.clips).length);
if(!process.argv.includes('--layout-only')){
 const m=require('./pu3_u5_p59_assets/audio-sources.json');
 const voice=Object.fromEntries(m.map(x=>[x.id,x.voice]));a.equal(m.length,refs.size);
 for(const x of m){a.equal(d.clips[x.id].text,x.text);a.equal(fs.statSync(d.clips[x.id].audio).size,x.bytes);}
 const answerIds=['eraser','diary','wings','boots','colour','crown','silver','material','painted'];
 a.deepEqual(answerIds.map(id=>voice[id+'-answer']),['Tom','Mia','Tom','Mia','Tom','Mia','Tom','Tom','Tom']);
 for(const id of refs) if(id.endsWith('-question')||id.startsWith('title-')||id.endsWith('-rule')) a.equal(voice[id],'teacher reference');
}
console.log('P59 preview: correct page, three posters, 37 distinct hotspots and alternating answer voices.');
