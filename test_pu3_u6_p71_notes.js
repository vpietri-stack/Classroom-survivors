'use strict';
const a=require('node:assert/strict'), fs=require('node:fs'), d=require('./pu3_u6_p71_notes_data');
const {atPage,catalog}=require('./api/src/functions/shared/previewNotesCore');
const at=page=>atPage({book:'PU3',unit:'6',page});
a.equal(at('71').id,d.id);a.equal(at('71').reader,'pu3_u6_p71_notes.html');
a.ok(!at('71').libraryOnly);
a.equal(at('69').id,'pu3-u6-p69');
a.ok(catalog.find(n=>n.id==='pu3-u6-p70').libraryOnly);
a.deepEqual(d.pages.map(p=>p.hotspots.length),[16,9,9]);
const ids=new Set();
for(const p of d.pages) for(const [i,h] of p.hotspots.entries()){
 const [x,y,w,z]=h.rect;
 a.ok(x>=0&&y>=0&&w>0&&z>0&&x+w<=p.width&&y+z<=p.height,h.clip);
 for(const q of p.hotspots.slice(0,i)){
  const [b,c,e,f]=q.rect;
  a.ok(Math.min(x+w,b+e)<=Math.max(x,b)||Math.min(y+z,c+f)<=Math.max(y,c),h.clip+' overlaps '+q.clip);
 }
 a.match(d.clips[h.clip].translation,/\p{Script=Han}/u);ids.add(h.clip);
}
a.equal(ids.size,34);a.equal(Object.keys(d.clips).length,34);
const rows=require('./pu3_u6_p71_assets/audio-sources.json'), map=Object.fromEntries(rows.map(x=>[x.id,x]));
a.equal(rows.length,34);a.equal(Object.keys(map).length,34);
const tom=['help-question','copy-answer','earlier-answer','games-answer'];
const mia=['friend-reading','help-answer','copy-question','what-question','what-not-question'];
for(const id of ids){
 const x=map[id];a.equal(x.text,d.clips[id].text);a.equal(fs.statSync(d.clips[id].audio).size,x.bytes);
 a.equal(x.voice,tom.includes(id)?'Tom':mia.includes(id)?'Mia':'teacher reference',id);
 a.ok(x.seconds>.20&&x.seconds<16,id);
}
a.match(d.clips['exam-rule'].text,/mustn/);
a.match(d.clips['friend-reading'].text,/shouldn/);
a.ok(!Object.values(d.clips).some(c=>/^He should (finishes|to finish)/.test(c.text)));
console.log('P71: assigned grammar preview, three posters, all 34 translations, audio files and voice roles.');
