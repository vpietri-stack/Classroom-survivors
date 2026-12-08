'use strict';
const a=require('node:assert/strict'), fs=require('node:fs'), d=require('./pu2_u6_p69_notes_data');
const {atPage}=require('./api/src/functions/shared/previewNotesCore');
const entry=atPage({book:'PU2',unit:'6',page:'69'});
a.equal(entry.id,d.id); a.ok(!entry.libraryOnly);
a.ok(fs.existsSync(entry.reader)); a.ok(fs.existsSync(entry.thumbs[0].src));
a.equal(atPage({book:'PU2',unit:'6',page:'70'}),undefined);
a.notEqual(atPage({book:'PU3',unit:'6',page:'69'}).id,d.id);
a.equal(d.pages.length,4);
a.equal(Object.keys(d.clips).length,46);
const used=new Set();
d.pages.forEach((p,i)=>{
 a.ok(fs.statSync(d.assetBase+p.file).size>8000);
 a.equal(p.file,'poster-'+(i+1)+'.webp');
 a.equal(p.hotspots.length,[15,12,18,9][i]);
 p.hotspots.forEach((h,idx)=>{
   const c=d.clips[h.clip];
   a.ok(c,h.clip);a.equal(h.kind,c.kind);
   a.match(c.translation,/\p{Script=Han}/u);
   a.ok(fs.statSync(c.audio).size>750,c.audio);
   const [x,y,w,ht]=h.rect;
   a.ok(x>=0&&y>=0&&w>0&&ht>0&&x+w<=p.width&&y+ht<=p.height,h.clip);
   for(const other of p.hotspots.slice(0,idx)){
     const [u,v,ow,oh]=other.rect;
     a.ok(x+w<=u||u+ow<=x||y+ht<=v||v+oh<=y,h.clip+' overlaps '+other.clip);
   }
   used.add(h.clip);
 });
});
a.equal(used.size,46);
a.deepEqual(['rain','raining','rainy','cloud','clouds','cloudy'].map(id=>d.clips[id]?.text),['rain','raining','rainy','cloud','clouds','cloudy']);
a.ok(!Object.values(d.clips).some(c=>/It.s (rain|clouds)\.|There are cloudy/.test(c.text)),'incorrect comparison captions are never voiced');
const sources=require('./pu2_u6_p69_assets/audio-sources.json');
a.equal(sources.length,46);
a.ok(sources.every(x=>d.clips[x.id]?.text===x.text&&x.seconds>.2));
a.ok(sources.some(x=>x.voice==='Tom')&&sources.some(x=>x.voice==='Mia')&&sources.some(x=>x.voice==='teacher reference'));
console.log('PU2 P69: all 54 rectangles, 46 audio/translation mappings, and scoped catalog passed.');
