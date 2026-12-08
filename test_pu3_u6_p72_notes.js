'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),d=require('./pu3_u6_p72_notes_data');
const {atPage,catalog}=require('./api/src/functions/shared/previewNotesCore');
const at=page=>atPage({book:'PU3',unit:'6',page});
a.equal(at('72').id,'pu3-u6-p72');a.equal(at('72').reader,'pu3_u6_p72_notes.html');
a.ok(!at('73'));a.equal(at('71').id,'pu3-u6-p71');a.equal(at('69').id,'pu3-u6-p69');
a.ok(catalog.find(n=>n.id==='pu3-u6-p70').libraryOnly);
a.deepEqual(d.pages.map(p=>p.hotspots.length),[13,13,13,10,7,12]);
const hit=new Set();
for(const p of d.pages) for(const [i,h] of p.hotspots.entries()){
 const [x,y,w,z]=h.rect;a.ok(x>=0&&y>=0&&w>0&&z>0&&x+w<=p.width&&y+z<=p.height,h.clip);
 for(const q of p.hotspots.slice(0,i)){
  const [b,c,e,f]=q.rect;a.ok(Math.min(x+w,b+e)<=Math.max(x,b)||Math.min(y+z,c+f)<=Math.max(y,c),h.clip+' overlaps '+q.clip);
 }
 a.match(d.clips[h.clip].translation,/\p{Script=Han}/u);hit.add(h.clip);
}
a.equal(hit.size,67);a.equal(Object.keys(d.clips).length,67);
const src=require('./pu3_u6_p72_assets/audio-sources.json'),map=Object.fromEntries(src.map(x=>[x.id,x]));
a.equal(src.length,67);a.equal(Object.keys(map).length,67);
const words=['laptop','screen','app','e-book','rucksack','bin','wifi','internet','world-wide-web','website','online','dictionary','scissors','glue','cut','copy','paste'];
for(const w of words){
 a.ok(hit.has(w)&&hit.has(w+'-example'),w);
 a.match(map[w].source,/Youdao|Sound of Text/);
}
for(const k of hit){
 const x=map[k];a.equal(x.text,d.clips[k].text);
 a.equal(fs.statSync(d.clips[k].audio).size,x.bytes);
 if(k.startsWith('title-'))a.equal(x.voice,'teacher reference',k);
}
for(const [id,voice] of Object.entries({'music-question':'Tom','music-answer':'Mia','skill-question':'Mia','swim-answer':'Tom','she-question':'Tom','guitar-answer':'Mia'}))a.equal(map[id].voice,voice,id);
a.ok(!Object.values(d.clips).some(x=>/She's good at take photos/i.test(x.text)));
console.log('P72-73: 17 vocabulary entries; six posters; 68 targets; 67 checked voice clips.');
