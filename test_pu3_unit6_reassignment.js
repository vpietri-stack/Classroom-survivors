'use strict';
const fs = require('node:fs'), a = require('node:assert/strict'), vm = require('node:vm');
const c = { TEACHING_CONTENT: {}, AVAILABLE_CONTENT: {}, selectedClassContent: {book:'PU3', unit:'6'}, location: {hostname:'127.0.0.1'} };
c.addEventListener = () => {}; c.document = {}; c.PreviewNotesState = {}; c.window = c; vm.createContext(c);
for (const f of ['content_pu3.js','translations.js','non_spelling_content.js','preview_notes.js','asset_cache.js'])
    vm.runInContext(fs.readFileSync(f,'utf8'),c,{filename:f});
const game = fs.readFileSync('game.js','utf8');
vm.runInContext(game.slice(0,game.indexOf('function showVocabImage(')),c);
const expected = {69:[18,18,7,6,6],71:[15,5,6,4,7],72:[17,11,11,16,21]};
const unit = c.TEACHING_CONTENT.PU3['6'];
a.deepEqual(Array.from(c.AVAILABLE_CONTENT.PU3['6']),[69,71,72]);
a.deepEqual(Object.keys(unit),Object.keys(expected));
for (const [page,p] of Object.entries(unit)) {
    c.selectedClassContent.page = page;
    a.deepEqual([p.vocab.length,p.sentences.length,p.sentencePairs.length,
        p.nonSpellingExercises.filter(e=>e.type==='missing-word').length,
        p.nonSpellingExercises.filter(e=>e.type==='find-fix').length],expected[page]);
    for (const s of [...p.vocab,...p.sentences,...p.sentencePairs.flatMap(p=>[p.a,p.b])])
        a.match(c.getLocalTranslation(s),/\p{Script=Han}/u,'P'+page+': '+s);
}
a.equal(c.getLocalTranslation('study'),"学习");
a.notEqual(c.getLocalTranslation('study','PU2'),c.getLocalTranslation('study'));
a.notEqual(c.getLocalTranslation('it'),c.getLocalTranslation('IT'));
a.equal(c.PreviewNotes.remapPlacement({book:'PU3',unit:6,page:73}).page,'72');
a.equal(c.PreviewNotes.remapPlacement({book:'PU2',unit:6,page:73}).page,73);
const reader = require('./friendly_farm_assets/pu3-u6-p70/data');
a.deepEqual(reader.glossary.map(r=>r[0]),["Turkey","market","stone","sea","fishing","sailing","windsurfing"]);
a.ok(require('./api/src/functions/shared/previewNotesCore').catalog.find(n=>n.id==='pu3-u6-p70').libraryOnly);
for (const term of ['IT',"We've got IT at two o'clock."]){
    const file = c.AssetCache.audioPath(term);
    a.match(file,/letter-names-i-t/); a.ok(fs.statSync(file).size > 2500,file);
}
a.equal(c.AssetCache.audioPath('it'),'audio_mp3/it.mp3');
const breakImage = c.AssetCache.contextualVocabImagePath('break','PU3','6');
a.ok(fs.existsSync(breakImage));
a.equal(c.AssetCache.contextualVocabImagePath('break','PU2','6'),'');
console.log('PU3 Unit 6: 168 Study entries; translations, legacy placement, P70 glossary and I–T audio paths verified.');
