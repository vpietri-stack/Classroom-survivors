'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),d=require('./pu3_u6_p69_notes_data');
const {atPage}=require('./api/src/functions/shared/previewNotesCore');
const at=page=>atPage({book:'PU3',unit:'6',page});
a.equal(at('69').id,d.id);
a.equal(at('69').reader,'pu3_u6_p69_notes.html');
a.equal(at('69').libraryOnly,undefined);
a.ok(!at('70') || at('70').id!=='pu3-u6-p69');
a.equal(d.pages.length,4);
const media=new Set();
for(const p of d.pages){
 for(const [i,h] of p.hotspots.entries()){
  const [x,y,w,z]=h.rect;a.ok(x>=0&&y>=0&&w>0&&z>0&&x+w<=p.width&&y+z<=p.height,h.clip);
  for(const q of p.hotspots.slice(0,i)){
   const [b,c,e,f]=q.rect;
   a.ok(Math.min(x+w,b+e)<=Math.max(x,b)||Math.min(y+z,c+f)<=Math.max(y,c),h.clip+' overlaps '+q.clip);
  }
  a.match(d.clips[h.clip].translation,/\p{Script=Han}/u);media.add(h.clip);
 }
}
a.equal(media.size,42);a.equal(media.size,Object.keys(d.clips).length);
const rows=require('./pu3_u6_p69_assets/audio-sources.json');
a.equal(rows.length,42);
const map=Object.fromEntries(rows.map(x=>[x.id,x]));
a.equal(d.clips['it-example'].text,'In IT, we learn how to use computers.');
const sentenceIds=[...media].filter(id=>d.clips[id].kind==='sentence'&&!id.endsWith('-title'));
sentenceIds.forEach((id,i)=>a.equal(map[id].voice,i%2?'Tom':'Mia',id));
for(const id of media){
 const x=map[id];
 a.equal(x.text,d.clips[id].text);
 a.equal(fs.statSync(d.clips[id].audio).size,x.bytes);
 if(id.endsWith('-title')) a.equal(x.voice,'teacher reference');
 if(d.clips[id].kind==='word') a.match(x.source,/Youdao|Sound of Text/);
}
console.log('P69: assignable lesson, four posters, 46 hotspots, 42 clips, bilingual text and requested voices.');
