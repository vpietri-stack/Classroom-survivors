'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const lesson = require('./pu2_u5_p66_notes_data');
const notes = require('./api/src/functions/shared/previewNotesCore');
const root = __dirname;
const entry = page => notes.atPage({ book: 'PU2', unit: '5', page: String(page) });
assert.equal(entry(66).id, lesson.id);
assert.equal(entry(66).reader, 'pu2_u5_p66_notes.html');
assert.ok(!entry(65) && !entry(67));
assert.equal(lesson.pages.length, 3);
assert.equal(Object.keys(lesson.clips).length, 26);
const ids = new Set();
for (const page of lesson.pages) {
    const checkFile = file => fs.readFileSync(path.join(root, lesson.assetBase, file));
    const webp = checkFile(page.file);
    assert.equal(webp.toString('ascii', 8, 12), 'WEBP');
    assert.deepEqual([page.width, page.height], [1024, 1536]);
    for (const id of page.picks) {
        assert.ok(lesson.clips[id]);
        ids.add(id);
        assert.ok(page.audioPacks.includes(lesson.clips[id].audioPack[0]));
    }
    for (const [index, hot] of page.hotspots.entries()) {
        const [x, y, w, h] = hot.rect;
        assert.ok(page.picks.includes(hot.clip));
        assert.ok(w > 0 && h > 0 && x >= 0 && y >= 0 && x + w <= page.width && y + h <= page.height);
        for (const prior of page.hotspots.slice(0, index)) {
            const [a, b, c, d] = prior.rect;
            assert.ok(x + w <= a || a + c <= x || y + h <= b || b + d <= y, 'overlapping tap areas');
        }
    }
}
assert.equal(ids.size, 26);
for (const clip of Object.values(lesson.clips)) {
    const [group, offset, length] = clip.audioPack;
    const pack = fs.readFileSync(path.join(root, lesson.assetBase, 'audio-' + group + '.bin'));
    assert.ok(pack.subarray(offset, offset + length).equals(fs.readFileSync(path.join(root, clip.audio))));
    assert.ok(clip.text && clip.translation);
}
const html = fs.readFileSync(path.join(root, 'pu2_u5_p66_notes.html'), 'utf8');
assert.match(html, /interactive_notes_poc\.js/);
assert.match(html, /notes_speech\.js/);
assert.match(html, /pu2_u5_p66_notes_controls\.js/);
console.log('PU2 p.66 catalog placement, exact audio packs, 3 images and 26 clips passed.');
