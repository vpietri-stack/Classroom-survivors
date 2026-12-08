const assert=require('node:assert/strict'),fs=require('node:fs');
const {atPage}=require('./api/src/functions/shared/previewNotesCore');
const lesson=require('./pu3_u4_p48_notes_data');
const imageTest=require('./scripts/check-notes-images.cjs');
const get=p=>atPage({book:'PU3',unit:'4',page:String(p)})?.id;
assert.equal(get(48),'pu3-u4-p48'); assert.equal(get(47),'pu3-u4-p47'); assert.notEqual(get(49),lesson.id);
assert.equal(lesson.pages.length,10);
global.window={};require('./pu3_u2_p23_notes_data');const original=window.InteractiveNotesData;
const reachable=new Set(), sectionSizes=[0,0];
for(const [i,p] of lesson.pages.entries()){
 const img=fs.readFileSync(lesson.assetBase+p.file);
 assert.deepEqual(imageTest.webpDimensions(img),[p.width,p.height]);
 assert.ok(img.length<=450000);sectionSizes[Math.floor(i/5)]+=img.length;
 if(i>=5)assert.equal(p.file,'../'+original.assetBase+original.pages[i-5].file);
 for(const [j,s] of p.hotspots.entries()){
  const [x,y,w,h]=s.rect; reachable.add(s.clip); assert.ok(lesson.clips[s.clip]?.translation,s.clip);
  assert.ok(x>=0&&y>=0&&w>0&&h>0&&x+w<=p.width&&y+h<=p.height,s.clip);
  for(const t of p.hotspots.slice(0,j)){
   const [a,b,c,d]=t.rect;
   assert.ok(Math.min(x+w,a+c)<=Math.max(x,a)||Math.min(y+h,b+d)<=Math.max(y,b),s.clip+' overlaps '+t.clip);
  }
 }
}
assert.equal(reachable.size,Object.keys(lesson.clips).length);
assert.ok(sectionSizes.every(n=>n<=1500000));
if(!process.argv.includes('--layout-only'))for(const c of Object.values(lesson.clips))assert.ok(fs.statSync(c.audio).size>500,c.audio);
console.log('P48–49:',lesson.pages.length,'posters,',lesson.pages.reduce((n,p)=>n+p.hotspots.length,0),'hitboxes,',reachable.size,'contextual selections; section bytes:',sectionSizes);
