'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),d=require('./pu2_u6_p72_notes_data');
const {atPage}=require('./api/src/functions/shared/previewNotesCore');
const entry=atPage({book:'PU2',unit:'6',page:'72'});
a.equal(entry.id,d.id);
a.equal(atPage({book:'PU2',unit:'6',page:'73'}),undefined);
a.equal(atPage({book:'PU2',unit:'6',page:'71'}).id,'pu2-u6-p71');
a.notEqual(atPage({book:'PU3',unit:'6',page:'72'}).id,d.id);
a.deepEqual(entry.thumbs.map(t=>t.label),['PB p.72','PB p.73','AB p.72','AB p.73']);
for(const t of entry.thumbs)a.ok(fs.statSync(t.src).size>3000);
a.ok(fs.existsSync(entry.reader));
a.equal(d.pages.length,6);
a.equal(Object.keys(d.clips).length,60);
const used=new Set(), audioFiles=new Set();
for(const [i,p] of d.pages.entries()){
 a.ok(fs.statSync(d.assetBase+p.file).size>18000);
 a.equal(p.file,'poster-'+(i+1)+'.webp');
 a.equal(p.hotspots.length,[9,11,17,9,9,13][i]);
 for(const [idx,h] of p.hotspots.entries()){
  const c=d.clips[h.clip];
  a.ok(c,h.clip);a.equal(h.kind,c.kind);
  a.match(c.translation,/\p{Script=Han}/u);
  a.equal(c.audio,d.assetBase+'audio/'+h.clip+'.mp3');a.ok(fs.statSync(c.audio).size>800,c.audio);
  const [x,y,w,ht]=h.rect;
  a.ok(x>=0&&y>=0&&w>0&&ht>0&&x+w<=p.width&&y+ht<=p.height,h.clip);
  for(const other of p.hotspots.slice(0,idx)){
   const [u,v,ow,oh]=other.rect;
   a.ok(x+w<=u||u+ow<=x||y+ht<=v||v+oh<=y,h.clip+' overlaps '+other.clip);
  }
  used.add(h.clip);audioFiles.add(c.audio);
 }
}
a.equal(used.size,60);a.equal(audioFiles.size,60);
const checks={
 'now-scarf':'There is a scarf on the bed.', 'yesterday-coat':'There was a coat on the bed.',
 'now-hats':'There are two hats by the door.', 'yesterday-boots':'There were two boots by the door.',
 'no-there-wasnt':'No, there wasn’t.','yes-there-were':'Yes, there were.',
 'now-no-boots':'There aren’t any boots by the door now.','yesterday-no-hats':'There weren’t any hats by the door yesterday.',
 'take-off-example':'Take off your coat.','put-on-example':'Put on your coat.'
};
for(const [id,value] of Object.entries(checks))a.equal(d.clips[id].text,value);
const s=require('./pu2_u6_p72_assets/audio-sources.json'),byId=Object.fromEntries(s.map(x=>[x.id,x]));
a.equal(s.length,60);a.ok(s.every(x=>d.clips[x.id]?.text===x.text&&x.seconds>.2));
for(const x of s){
 if(d.clips[x.id].kind==='word')a.match(x.source,/Youdao|Sound of Text/);
 else a.match(x.source,/Fish Audio Free/);
}
for(const id of ['is-there-scarf','was-there-scarf','are-there-boots','were-there-boots','now-scarf','yesterday-coat'])a.equal(byId[id].voice,'Tom');
for(const id of ['yes-there-is','no-there-wasnt','no-there-arent','yes-there-were','now-hats','yesterday-boots'])a.equal(byId[id].voice,'Mia');
for(const id of ['title-1','title-6','was-question','were-question','now-no-coat'])a.equal(byId[id].voice,'teacher reference');
console.log('PU2 P72: six images, 68 hitboxes, 60 contextual clips, speaker roles and exclusive page assignment passed.');
