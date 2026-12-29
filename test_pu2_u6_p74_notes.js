'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),d=require('./pu2_u6_p74_notes_data');
const {atPage}=require('./api/src/functions/shared/previewNotesCore');
const entry=atPage({book:'PU2',unit:'6',page:'74'});
a.equal(entry.id,d.id);a.equal(entry.startRegularStudy,true);a.equal(entry.regularStudyAssignedOnly,true);a.equal(entry.listenOnly,true);
a.equal(atPage({book:'PU2',unit:'6',page:'75'}),undefined);
a.equal(atPage({book:'PU2',unit:'6',page:'72'}).id,'pu2-u6-p72');
a.deepEqual(entry.thumbs.map(t=>t.label),['PB p.74','PB p.75','AB p.74','AB p.75']);
for(const t of entry.thumbs)a.ok(fs.statSync(t.src).size>1000);
a.equal(d.pages.length,6);
const used=new Set(), audioFiles=new Set();let total=0;
for(const [i,p] of d.pages.entries()){
 const f=fs.statSync(d.assetBase+p.file);a.ok(f.size>18000&&f.size<=450000);total+=f.size;
 a.equal(p.file,'poster-'+(i+1)+'.webp');
 for(const [idx,h] of p.hotspots.entries()){
  const c=d.clips[h.clip];a.ok(c,h.clip);a.equal(h.kind,c.kind);a.match(c.translation,/\p{Script=Han}/u);
  a.equal(c.audio,d.assetBase+'audio/'+h.clip+'.mp3');a.ok(fs.statSync(c.audio).size>800,c.audio);
  const [x,y,w,ht]=h.rect;a.ok(x>=0&&y>=0&&w>0&&ht>0&&x+w<=p.width&&y+ht<=p.height,h.clip);
  for(const other of p.hotspots.slice(0,idx)){
   const [u,v,ow,oh]=other.rect;a.ok(x+w<=u||u+ow<=x||y+ht<=v||v+oh<=y,h.clip+' overlaps '+other.clip);
  }
  used.add(h.clip);audioFiles.add(c.audio);
 }
}
a.ok(total<=1500000);a.equal(used.size,Object.keys(d.clips).length);a.equal(audioFiles.size,used.size);
const s=require('./pu2_u6_p74_assets/audio-sources.json'),byId=Object.fromEntries(s.map(x=>[x.id,x]));
a.equal(s.length,used.size);a.ok(s.every(x=>d.clips[x.id]?.text===x.text&&x.seconds>.2));
for(const id of ['today-weather-q','yesterday-weather-q','tuesday-q','three-ago-q','two-ago-q'])a.equal(byId[id].voice,'Tom');
for(const id of ['today-weather-a','yesterday-weather-a','tuesday-a','three-ago-a','two-ago-a'])a.equal(byId[id].voice,'Mia');
console.log('PU2 P74: six posters, '+used.size+' contextual clips, accurate geometry, distinct dialogue voices, image budgets and assigned study scope verified.');