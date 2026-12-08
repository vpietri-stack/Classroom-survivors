'use strict';
const a=require('node:assert/strict'), fs=require('node:fs'), d=require('./pu2_u6_p71_notes_data');
const {atPage}=require('./api/src/functions/shared/previewNotesCore');
const entry=atPage({book:'PU2',unit:'6',page:'71'});
a.equal(entry.id,d.id); a.ok(!entry.libraryOnly);
a.ok(fs.existsSync(entry.reader)); a.ok(fs.existsSync(entry.thumbs[0].src));
a.equal(atPage({book:'PU2',unit:'6',page:'70'}),undefined);
a.notEqual(atPage({book:'PU3',unit:'6',page:'71'}).id,d.id);
a.equal(d.pages.length,4);
a.equal(Object.keys(d.clips).length,40);
const used=new Set();
d.pages.forEach((p,i)=>{
 a.ok(fs.statSync(d.assetBase+p.file).size>8000);
 a.equal(p.file,'poster-'+(i+1)+'.webp');
 a.equal(p.hotspots.length,[10,9,9,13][i]);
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
a.equal(used.size,40);
a.equal(d.clips['were-question'].text,'Were you at school yesterday?');
a.equal(d.clips['answer-i-yes'].text,'Yes, I was.');
a.equal(d.clips['sunny-question'].text,'Was it sunny yesterday?');
a.ok(Object.values(d.clips).every(x=>!x.text.includes('There was')&&!x.text.includes('There were')),'p.73 grammar stays out of p.71');
const sources=require('./pu2_u6_p71_assets/audio-sources.json');
a.equal(sources.length,40);
a.ok(sources.every(x=>d.clips[x.id]?.text===x.text&&x.seconds>.2));
a.equal(sources.find(x=>x.id==='were-question').voice,'Tom');
a.equal(sources.find(x=>x.id==='answer-i-no').voice,'Mia');
a.equal(sources.find(x=>x.id==='sunny-question').voice,'Mia');
a.equal(sources.find(x=>x.id==='answer-it-yes').voice,'Tom');
a.ok(sources.some(x=>x.voice==='Tom')&&sources.some(x=>x.voice==='Mia')&&sources.some(x=>x.voice==='teacher reference'));
console.log('PU2 P71: all 41 rectangles, 40 audio/translation mappings, and scoped catalog passed.');
