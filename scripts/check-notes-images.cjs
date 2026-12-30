const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const PAGE_LIMIT = 450_000;
const LESSON_LIMIT = 1_500_000;

// Read dimensions from the WebP bitstream without decoding or a browser.
function webpDimensions(bytes) {
    assert.ok(bytes.length >= 30 && bytes.toString('ascii', 0, 4) === 'RIFF'
        && bytes.toString('ascii', 8, 12) === 'WEBP', 'Expected a WebP image');
    const chunk = bytes.toString('ascii', 12, 16);
    if (chunk === 'VP8X') return [bytes.readUIntLE(24, 3) + 1, bytes.readUIntLE(27, 3) + 1];
    if (chunk === 'VP8L') {
        assert.equal(bytes[20], 0x2f, 'Invalid lossless WebP header');
        const size = bytes.readUInt32LE(21);
        return [(size & 0x3fff) + 1, ((size >>> 14) & 0x3fff) + 1];
    }
    assert.ok(chunk === 'VP8 ' && bytes.readUIntBE(23, 3) === 0x9d012a, 'Invalid WebP frame header');
    return [bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff];
}

function checkNotesImages() {
    const { catalog } = require('../api/src/functions/shared/previewNotesCore');
    for (const note of catalog) {

        if (note.reader.startsWith('phonics1_letter_notes.html?') || note.id === 'phonics1-u1-picture-book-p4') {
            continue;
        }
        if (note.id === 'pu3-u4-p48') {
            // Two independently lazy-loaded sections, each with its own image budget.
            const lesson = require('../pu3_u4_p48_notes_data');
            assert.equal(lesson.pages.length, 10);
            for (let i = 0; i < 2; i++) {
                let total = 0;
                for (const { file, width, height } of lesson.pages.slice(i*5,(i+1)*5)) {
                    const bytes = fs.readFileSync(path.resolve(root, lesson.assetBase, file));
                    assert.ok(bytes.length <= PAGE_LIMIT, file);
                    assert.deepEqual(webpDimensions(bytes), [width, height], file);
                    total += bytes.length;
                }
                assert.ok(total <= LESSON_LIMIT, 'PU3 P48–49 section '+(i+1)+' image budget');
                console.log(note.id + ': section '+ (i+1) + ', 5 WebP images, ' + total + ' bytes');
            }
            continue;
        }
        if (note.id === 'pu1-u7-p90') {
            const context = { window: {} };
            vm.runInNewContext(fs.readFileSync(path.join(root, 'pu1_u7_p90_lesson.js'), 'utf8'), context, { timeout: 1000 });
            checkArticleWebPs(note, context.window.GoodFriendLesson, path.join(root, 'pu1_u7_p90_assets'));
            continue;
        }
        if (note.id === 'pu3-u8-p100') {
            const context = { window: {} };
            vm.runInNewContext(fs.readFileSync(path.join(root, 'pu3_u8_p100_lesson.js'), 'utf8'), context, { timeout: 1000 });
            checkArticleWebPs(note, context.window.HomeSweetHomeLesson, path.join(root, 'pu3_u8_p100_assets'));
            continue;
        }
        if (note.id === 'pu2-u5-p64-story') {
            const context = { window: {} };
            vm.runInNewContext(fs.readFileSync(path.join(root, 'pu2_u5_p64_lesson.js'), 'utf8'), context, { timeout: 1000 });
            checkArticleWebPs(note, context.window.KangarooStoryLesson, path.join(root, 'pu2_u5_p64_assets'));
            continue;
        }
        if (note.id === 'pu3-u4-p52-story') {
            const context={window:{}};
            vm.runInNewContext(fs.readFileSync(path.join(root,'pu3_u4_p52_lesson.js'),'utf8'),context,{timeout:1000});
            const lesson=context.window.RamaSitaLesson,assets=lesson.assets;
            assert.equal(lesson.words.length,note.wordCount);assert.equal(lesson.characters.length,5);
            let cards=0,reader=0,study=0;
            for(const word of [...lesson.words,...lesson.characters]) {
                const b=fs.readFileSync(path.join(root,word[3]));assert.deepEqual(webpDimensions(b),[320,320],word[0]);assert.ok(b.length<50000,word[0]);cards+=b.length;
            }
            const bounds=([x,y,rw,rh],[w,h])=>x>=0&&y>=0&&rw>0&&rh>0&&x+rw<=w&&y+rh<=h;
            for(const [i,section] of lesson.sections.entries()) {
                const b=fs.readFileSync(path.join(root,assets,`story-${i+1}.webp`));assert.ok(b.length<PAGE_LIMIT);assert.deepEqual(webpDimensions(b),Array.from(section.dimensions));reader+=b.length;
                assert.ok(section.sentences.every(t=>t.hotspots.length&&t.hotspots.every(h=>bounds(h,section.dimensions))));
            }
            for(let i=1;i<=5;i++){const b=fs.readFileSync(path.join(root,assets,`illustration-${i}.webp`));assert.ok(b.length<PAGE_LIMIT);webpDimensions(b);reader+=b.length;}
            assert.equal(lesson.studySections.length,note.exerciseCount);
            for(const section of lesson.studySections){
              for(const image of [section.image,section.maskedImage]){const b=fs.readFileSync(path.join(root,assets,image));assert.deepEqual(webpDimensions(b),Array.from(section.dimensions));assert.ok(b.length<PAGE_LIMIT);study+=b.length;}
              assert.equal(section.gaps.length,section.answers.length);assert.ok(section.gaps.every(g=>g.every(h=>bounds(h,section.dimensions))));
            }
            for(const t of note.thumbs){const b=fs.readFileSync(path.join(root,t.src));assert.ok(b.length<PAGE_LIMIT);webpDimensions(b);}
            // Cards, lazily loaded reader sections, and independent Study boards each have their own budget.
            assert.ok(cards<LESSON_LIMIT&&reader<1_800_000&&study<LESSON_LIMIT);
            console.log(`${note.id}: ${cards} bytes cards, ${reader} bytes lazy reader, ${study} bytes Study; each under phase budget`);
            continue;
        }
        if (note.id === 'pu3-u4-p50-plants') {
            const context = {}; context.window = context;
            vm.runInNewContext(fs.readFileSync(path.join(root, 'pu3_u4_p50_plants_lesson.js'), 'utf8'), context, { timeout: 1000 });
            const lesson = context.PU3PlantLesson, assets = lesson.assets;
            assert.equal(lesson.words.length, 37); assert.equal(lesson.core.sentences.length, 7);
            const images = new Set(lesson.words.map(word => word.image));
            images.add(assets + 'forest-photo.webp');
            for (const section of [lesson.core, ...lesson.sections]) {
                const file = assets + section.image; images.add(file);
                const [w,h] = webpDimensions(fs.readFileSync(path.join(root,file)));
                const [dw,dh] = section.dimensions;
                assert.ok(w>=dw && h>=dh && Math.abs((w/h)/(dw/dh)-1)<0.015, file);
                for (const cue of section.sentences) {
                    assert.ok(cue.hotspots.length && cue.hotspots.every(([x,y,rw,rh]) => x>=0&&y>=0&&rw>0&&rh>0&&x+rw<=dw&&y+rh<=dh), cue.id);
                }
            }
            assert.equal(lesson.studySections.length, 6);
            for(const section of lesson.studySections) {
                const file=assets+section.image; images.add(file);
                const [w,h]=webpDimensions(fs.readFileSync(path.join(root,file)));
                const [dw,dh]=section.dimensions;
                assert.ok(Math.abs((w/h)/(dw/dh)-1)<0.015,file);
                assert.equal(section.gaps.length,section.answers.length);
                for(const group of section.gaps) assert.ok(group.length&&group.every(([x,y,rw,rh])=>x>=0&&y>=0&&rw>0&&rh>0&&x+rw<=dw&&y+rh<=dh),section.key);
            }
            let total = 0;
            for (const file of images) {
                const bytes = fs.readFileSync(path.join(root,file));webpDimensions(bytes);
                assert.ok(bytes.length <= (file.includes('/vocab-') ? 100_000 : PAGE_LIMIT), file);
                total += bytes.length;
            }
            assert.ok(total<=LESSON_LIMIT, note.id + ': lesson image budget');
            for(const thumb of note.thumbs || []) {
                const bytes=fs.readFileSync(path.join(root,thumb.src));webpDimensions(bytes);assert.ok(bytes.length<=PAGE_LIMIT,thumb.src);
            }
            console.log(note.id + ': ' + images.size + ' WebP images, ' + total + ' bytes');
            continue;
        }
        if (note.id === 'pu3-u2-p24-food') {
            const entries = JSON.parse(fs.readFileSync(path.join(root, 'pu3_u2_food.images.json'), 'utf8'));
            let total = 0;
            assert.equal(entries.length, 38);
            for (const { file, width, height } of entries) {
                const bytes = fs.readFileSync(path.join(root, file));
                assert.ok(bytes.length <= PAGE_LIMIT, file);
                assert.deepEqual(webpDimensions(bytes), [width, height], file);
                total += bytes.length;
            }
            assert.ok(total <= LESSON_LIMIT, 'PU3 food lesson image budget');
            console.log(note.id + ': ' + entries.length + ' WebP images, ' + total + ' bytes');
            continue;
        }
        if (note.id === 'pu3-u8-p102-story') {
            const context = { window: {} };
            vm.runInNewContext(fs.readFileSync(path.join(root, 'pu3_u8_p102_lesson.js'), 'utf8'), context, { timeout: 1000 });
            checkArticleWebPs(note, context.window.RoadToHopeLesson, path.join(root, 'pu3_u8_p102_assets'));
            continue;
        }
        if (note.id === 'pu1-u5-p64-story') {
            const context = { window: {} };
            vm.runInNewContext(fs.readFileSync(path.join(root, 'pu1_u5_p64_lesson.js'), 'utf8'), context, { timeout: 1000 });
            checkArticleWebPs(note, context.window.TwinsRobotsLesson, path.join(root, 'pu1_u5_p64_assets'));
            continue;
        }

        if (note.id === 'pu3-u9-p112') {
            const context = { window: {} };
            vm.runInNewContext(fs.readFileSync(path.join(root, 'jasmins_diary_lesson.js'), 'utf8'), context);
            const lesson = context.window.JasminsDiary;
            const images = new Set([...lesson.words.map(word => word[3]),
                ...lesson.columns.map(column => lesson.clip('illustrations/' + column.image + '.webp'))]);
            let total = 0;
            for (const image of images) {
                const bytes = fs.readFileSync(path.join(root, image));
                assert.ok(image.endsWith('.webp') && bytes.length <= PAGE_LIMIT, image);
                webpDimensions(bytes);
                total += bytes.length;
            }
            assert.ok(total <= LESSON_LIMIT, 'Diary images exceed lesson limit');
            console.log(note.id + ': ' + images.size + ' WebP images, ' + total + ' bytes');
            continue;
        }

        if (note.id === 'pu3-u1-p14') {
            const folder = path.join(root, 'pu3_circus_assets');
            const index = JSON.parse(fs.readFileSync(path.join(folder, 'image-index.json')));
            assert.equal(Object.keys(index).length, 27);
            const groups = new Map(); let total = 0;
            for (let i=1;i<=4;i++) { const bytes=fs.readFileSync(path.join(folder, `story-${i}.webp`)); webpDimensions(bytes); assert.ok(bytes.length<=PAGE_LIMIT); total+=bytes.length; }
            for (const [name,[g,o,n]] of Object.entries(index)) {
                if (!groups.has(g)) { const b=fs.readFileSync(path.join(folder, `images-${g}.bin`)); assert.ok(b.length<=PAGE_LIMIT); groups.set(g,b); total+=b.length; }
                const b=fs.readFileSync(path.join(folder,name+'.webp')); webpDimensions(b); assert.ok(groups.get(g).subarray(o,o+n).equals(b));
            }
            assert.ok(total<=LESSON_LIMIT, 'Circus Child image budget');
            console.log(note.id+': four story images, 27 vocabulary images, '+total+' bytes'); continue;
        }
        if (note.id === 'pu2-u1-p14') {
            const folder = path.join(root, 'pu2_race_assets');
            const imageIndex = JSON.parse(fs.readFileSync(path.join(folder, 'image-index.json'), 'utf8'));
            const groups = new Map(); let total = 0;
            for (let i = 1; i <= 5; i++) {
                const bytes = fs.readFileSync(path.join(folder, `story-${i}.webp`));
                assert.ok(bytes.length <= PAGE_LIMIT, `Story image ${i} exceeds page limit`);
                const [w, h] = webpDimensions(bytes); assert.ok(w > 0 && h > 0);
                total += bytes.length;
            }
            assert.equal(Object.keys(imageIndex).length, 14, 'Race must have 14 vocabulary images');
            for (const [name, [group, offset, length]] of Object.entries(imageIndex)) {
                if (!groups.has(group)) { const bytes = fs.readFileSync(path.join(folder, `images-${group}.bin`)); assert.ok(bytes.length <= PAGE_LIMIT); groups.set(group, bytes); total += bytes.length; }
                const source = fs.readFileSync(path.join(folder, `${name}.webp`));
                assert.ok(groups.get(group).subarray(offset, offset + length).equals(source), `${name} differs from packed image`);
            }
            assert.equal(groups.size, 4); assert.ok(total <= LESSON_LIMIT, 'Race images exceed lesson limit');
            console.log(`${note.id}: five story images, four vocabulary groups, ${total} bytes`); continue;

        }
        if (note.id === 'think0-u4-p44') {
            const scan = fs.readFileSync(path.join(root, 'think_parks_assets/page.webp'));
            assert.ok(scan.length <= PAGE_LIMIT, 'Parks scan exceeds page limit');
            assert.deepEqual(webpDimensions(scan), [817, 1108], 'Parks scan dimensions must match hotspots');
            const context = { window: {} };
            vm.runInNewContext(fs.readFileSync(path.join(root, 'think_parks_lesson.js'), 'utf8'), context);
            vm.runInNewContext(fs.readFileSync(path.join(root, 'think_parks_image_index.js'), 'utf8'), context);
            const groups = new Map();
            let total = scan.length;
            for (const word of context.window.ThinkParks.words) {
                const image = word[3];
                const [group, offset, length] = context.window.ThinkParksImageIndex[image];
                if (!groups.has(group)) {
                    const data = fs.readFileSync(path.join(root, 'think_parks_assets', 'images-' + group + '.bin'));
                    assert.ok(data.length <= PAGE_LIMIT, 'Parks image group exceeds page limit');
                    total += data.length;
                    groups.set(group, data);
                }
                const packed = groups.get(group).subarray(offset, offset + length);
                const source = fs.readFileSync(path.join(root, image));
                // Git can check out the SVG with CRLF while the packed copy
                // retains LF, or the reverse. Compare its text canonically.
                const same = image.endsWith('.svg')
                    ? packed.toString('utf8').replace(/\r\n/g, '\n') === source.toString('utf8').replace(/\r\n/g, '\n')
                    : packed.equals(source);
                assert.ok(same, image + ' does not match its grouped image');
            }
            assert.equal(groups.size, 5, 'Parks vocabulary images must have five groups');
            assert.ok(total <= LESSON_LIMIT, 'Parks images exceed lesson limit');
            console.log(note.id + ': scan and five image groups, ' + total + ' bytes');
            continue;
        }
        function checkArticleWebPs(note, lesson, folder, storySections = lesson.sections) {
            assert.equal(lesson.words.length, note.wordCount);
            assert.equal(lesson.sections.length, note.exerciseCount);
            let total = 0;
            for (const [, , , file] of lesson.words) {
                const image = fs.readFileSync(path.join(root, file));
                webpDimensions(image);
                assert.ok(image.length <= PAGE_LIMIT, file);
                total += image.length;
            }
            for (const [i, section] of storySections.entries()) {
                const image = fs.readFileSync(path.join(folder, 'story-' + (i + 1) + '.webp'));
                assert.ok(image.length <= PAGE_LIMIT, note.id);
                assert.deepEqual(webpDimensions(image), Array.from(section.dimensions), note.id);
                total += image.length;
            }
            assert.ok(total <= LESSON_LIMIT, `${note.id}: ${total} bytes exceeds ${LESSON_LIMIT}`);
            console.log(`${note.id}: ${lesson.words.length + storySections.length} WebP images, ${total} bytes`);
        }
        if (note.id === 'pu3-u3-p36') {
            const prefix = 'pu3_u3_p36_story';
            const context = { window: {} };
            vm.runInNewContext(fs.readFileSync(path.join(root, prefix + '_lesson.js'), 'utf8'), context, { timeout: 1000 });
            checkArticleWebPs(note, context.window.WorkYourBody, path.join(root, prefix + '_assets'));
            continue;
        }
        if (note.id === 'pu1-u7-p88') {
            const context = { window: {} };
            vm.runInNewContext(fs.readFileSync(path.join(root, 'pu1_u7_p88_lesson.js'), 'utf8'), context, { timeout: 1000 });
            checkArticleWebPs(note, context.window.BodyPower, path.join(root, 'pu1_u7_p88_assets'), context.window.BodyPower.readingSections);
            continue;
        }
        if (note.id === 'think0-u4-wb41') {
            const context = { window: {} };
            vm.runInNewContext(fs.readFileSync(path.join(root, 'think0_wb41_lesson.js'), 'utf8'), context, { timeout: 1000 });
            const lesson = context.window.ThinkWorkbook41;
            const folder = path.join(root, 'think0_wb41_assets');
            assert.equal(lesson.words.length, note.wordCount);
            assert.equal(lesson.sections.length, note.exerciseCount);
            let total = 0;
            for (const [, , file] of lesson.words) {
                const image = fs.readFileSync(path.join(folder, file));
                webpDimensions(image);
                assert.ok(image.length <= PAGE_LIMIT, file);
                total += image.length;
            }
            for (const section of lesson.sections) {
                const image = fs.readFileSync(path.join(folder, section.image));
                assert.ok(image.length <= PAGE_LIMIT, section.image);
                assert.deepEqual(webpDimensions(image), Array.from(section.size), section.image);
                total += image.length;
            }
            assert.ok(total <= LESSON_LIMIT, `${note.id}: ${total} bytes exceeds ${LESSON_LIMIT}`);
            console.log(`${note.id}: ${lesson.words.length + lesson.sections.length} WebP images, ${total} bytes`);
            continue;
        }
        const scannedUnit5OrUnit2 = {
            'pu2-u2-p26-story': ['pu2_u2_p26', 'MondayMorningStoryLesson'],
            'pu2-u8-p102-story': ['pu2_u8_p102', 'SchoolBusStoryLesson'],
            'pu3-u2-p26-story': ['pu3_u2_p26', 'OldManSmallFishLesson'],
            'think0-u5-p48-robotics': ['think0_u5_p48', 'RoboticsClubLesson']
        }[note.id];
        if (scannedUnit5OrUnit2) {
            const [prefix, globalName] = scannedUnit5OrUnit2;
            let registration;
            const context = { window: { registerScannedArticleStudy(lesson, options) { registration = { lesson, options }; } } };
            vm.runInNewContext(fs.readFileSync(path.join(root, prefix + '_lesson.js'), 'utf8'), context, { timeout: 1000 });
            const lesson = context.window[globalName];
            assert.equal(registration.options.id, note.id);
            assert.equal(registration.lesson.words.length, note.wordCount);
            assert.equal(lesson.sections.length, note.exerciseCount);

            let total = 0;
            const images = new Set();
            const check = (file, dimensions) => {
                const bytes = fs.readFileSync(path.join(root, file));
                assert.ok(bytes.length <= PAGE_LIMIT, file);
                const size = webpDimensions(bytes);
                if (dimensions) { const [w, h] = dimensions; assert.ok([1, 2].some(scale => size[0] === scale * w && size[1] === scale * h), file + ": image density must match the hotspot coordinate space"); }
                if (!images.has(file)) { total += bytes.length; images.add(file); }
            };
            for (const [, , , file] of lesson.words) check(file);
            for (const [i, section] of lesson.sections.entries()) check(lesson.assets + 'story-' + (i + 1) + '.webp', section.dimensions);
            for (const [i] of (lesson.posters || []).entries()) check(lesson.assets + 'poster-' + (i + 1) + '.webp');
            assert.ok(total <= LESSON_LIMIT, note.id + ': ' + total + ' bytes exceeds image budget');
            for (const thumb of note.thumbs || []) {
                const bytes = fs.readFileSync(path.join(root, thumb.src));
                assert.ok(bytes.length <= PAGE_LIMIT, thumb.src);
                webpDimensions(bytes);
            }
            console.log(note.id + ': ' + images.size + ' WebP images, ' + total + ' bytes');
            continue;
        }
        if (note.reader.endsWith('_story.html')) {
            const prefix = note.reader.slice(0, -5);
            const folder = path.join(root, prefix + '_assets');
            const context = { window: {} };
            vm.runInNewContext(fs.readFileSync(path.join(root, prefix + '_lesson.js'), 'utf8'), context, { timeout: 1000 });
            const lesson = context.window['Story_' + prefix];
            const indexPath = path.join(folder, 'image-index.json');
            if (!fs.existsSync(indexPath)) {
                checkArticleWebPs(note, lesson, folder);
                continue;
            }
            const index = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
            assert.equal(lesson.words.length, note.wordCount);
            assert.equal(lesson.sections.length, note.exerciseCount);
            assert.equal(Object.keys(index).length, note.wordCount);
            const packs = new Map();
            let total = 0;
            for (const [, , key, file] of lesson.words) {
                const image = fs.readFileSync(path.join(root, file));
                webpDimensions(image);
                assert.ok(image.length <= PAGE_LIMIT, file);
                const [group, offset, length] = index[key];
                if (!packs.has(group)) {
                    const pack = fs.readFileSync(path.join(folder, 'images-' + group + '.bin'));
                    assert.ok(pack.length <= PAGE_LIMIT, file);
                    packs.set(group, pack);
                }
                assert.ok(packs.get(group).subarray(offset, offset + length).equals(image), file);
                total += image.length;
            }
            for (const [i, section] of lesson.sections.entries()) {
                const image = fs.readFileSync(path.join(folder, 'story-' + (i + 1) + '.webp'));
                assert.ok(image.length <= PAGE_LIMIT, note.id);
                assert.deepEqual(webpDimensions(image), Array.from(section.dimensions), note.id);
                total += image.length;
            }
            assert.ok(total <= LESSON_LIMIT, note.id);
            console.log(note.id + ': ' + (lesson.words.length + lesson.sections.length) + ' WebP images, ' + total + ' bytes');
            continue;
        }

        if (note.reader.startsWith('friendly_farm_notes.html?')) {
            const id = new URLSearchParams(note.reader.split('?')[1]).get('id');
            const { ALLOWED_IDS } = require('../friendly_farm_loader.js');
            assert.ok(ALLOWED_IDS.has(id), `${note.id}: id ${id} missing from ALLOWED_IDS`);
            const dataPath = path.join(root, 'friendly_farm_assets', id, 'data.js');
            const context = { window: {} };
            vm.runInNewContext(fs.readFileSync(dataPath, 'utf8'), context, { timeout: 1000 });
            const lesson = context.window.InteractiveNotesData;
            assert.ok(lesson?.pages?.length === 1, `${note.id}: expected 1 page`);
            const page = lesson.pages[0];
            assert.ok(page.file.endsWith('.webp'), `${note.id}: ${page.file} must be WebP`);
            const assetDir = path.resolve(root, lesson.assetBase);
            const imgBytes = fs.readFileSync(path.join(assetDir, page.file));
            assert.ok(imgBytes.length <= PAGE_LIMIT, `${note.id}/${page.file}: ${imgBytes.length} bytes exceeds ${PAGE_LIMIT}`);
            assert.deepEqual(webpDimensions(imgBytes), [page.width, page.height], `${note.id}: dimensions mismatch`);
            assert.ok(Array.isArray(page.hotspots) && page.hotspots.length > 0, `${note.id}: missing hotspots`);
            for (const h of page.hotspots) {
                const [x, y, w, hgt] = h.rect || [];
                assert.ok(w > 0 && hgt > 0 && x >= 0 && y >= 0 && x + w <= page.width && y + hgt <= page.height, `${note.id}: hotspot out of bounds for ${h.clip}`);
                assert.ok(lesson.clips && lesson.clips[h.clip], `${note.id}: missing clip ${h.clip}`);
            }
            const binPath = path.join(assetDir, 'audio-1.bin');
            const binBytes = fs.readFileSync(binPath);
            for (const clip of Object.values(lesson.clips || {})) {
                assert.ok(Array.isArray(clip.audioPack) && clip.audioPack[0] === '1', `${note.id}/${clip.id}: invalid audioPack`);
                const [, offset, length] = clip.audioPack;
                assert.ok(length >= 1500 && offset >= 0 && offset + length <= binBytes.length, `${note.id}/${clip.id}: audioPack slice out of bounds`);
            }
            const thumbPath = path.join(root, 'images', 'notes_thumbs', `${id}-pb-p${note.page}.webp`);
            assert.ok(fs.existsSync(thumbPath), `${note.id}: missing thumbnail ${thumbPath}`);
            assert.deepEqual(webpDimensions(fs.readFileSync(thumbPath)), [150, 189], `${note.id}: thumbnail dimensions mismatch`);
            const total = imgBytes.length + binBytes.length;
            assert.ok(total <= LESSON_LIMIT, `${note.id}: ${total} bytes exceeds ${LESSON_LIMIT}`);
            console.log(`${note.id}: 1 WebP + audio-1.bin, ${total} bytes`);
            continue;
        }
        const thinkUnitMatch = /^think1_u(9|10)_reader\.html\?/.exec(note.reader);
        const upgradedTownForum = note.id === 'think1-u10-town-forum';
        if (thinkUnitMatch || upgradedTownForum) {
            const unit = upgradedTownForum ? '10' : thinkUnitMatch[1];
            const slug = upgradedTownForum ? 'town-forum' : new URLSearchParams(note.reader.split('?')[1]).get('page');
            const assetDir = path.join(root, `think1_u${unit}_reader_assets`);
            const manifest = JSON.parse(fs.readFileSync(path.join(assetDir, `${slug}.json`), 'utf8'));
            assert.ok(manifest.scan && manifest.scan.endsWith('.webp'), `${note.id}: scan must be WebP`);
            const imgBytes = fs.readFileSync(path.join(assetDir, manifest.scan));
            assert.ok(imgBytes.length <= PAGE_LIMIT, `${note.id}/${manifest.scan}: ${imgBytes.length} bytes exceeds ${PAGE_LIMIT}`);
            const [imgW, imgH] = webpDimensions(imgBytes);
            assert.ok(imgW >= manifest.width && imgH >= manifest.height, `${note.id}: WebP (${imgW}x${imgH}) smaller than manifest (${manifest.width}x${manifest.height})`);
            const packSizes = new Map();
            const checkAudio = (ref, label) => {
                assert.ok(Array.isArray(ref) && ref.length === 3, `${note.id}/${label}: invalid audio ref`);
                const [pack, offset, length] = ref;
                if (!packSizes.has(pack)) packSizes.set(pack, fs.statSync(path.join(assetDir, pack)).size);
                assert.ok(length > 0 && offset >= 0 && offset + length <= packSizes.get(pack), `${note.id}/${label}: audio slice out of bounds`);
            };
            assert.ok(Array.isArray(manifest.cues) && manifest.cues.length > 0, `${note.id}: missing cues`);
            for (const cue of manifest.cues) {
                for (const [x, y, w, h] of cue.rects || []) {
                    assert.ok(w > 0 && h > 0 && x >= 0 && y >= 0 && x + w <= 1.001 && y + h <= 1.001, `${note.id}: normalized rect out of bounds for ${cue.id}`);
                }
                checkAudio(cue.audio, cue.id);
                for (const p of cue.parts || []) checkAudio(p[2], `${cue.id}/part`);
                for (const t of cue.terms || []) {
                    if (t.audio) checkAudio(t.audio, `${cue.id}/term`);
                    for (const w of t.words || []) if (w.audio) checkAudio(w.audio, `${cue.id}/word`);
                }
            }
            const thumbPath = path.join(root, 'images', 'notes_thumbs', `think1-u${unit}-${slug}.webp`);
            assert.ok(fs.existsSync(thumbPath), `${note.id}: missing thumbnail ${thumbPath}`);
            assert.ok(webpDimensions(fs.readFileSync(thumbPath))[0] > 0, `${note.id}: invalid thumbnail`);
            let total = imgBytes.length;
            if (upgradedTownForum) {
                const context={window:{}};
                vm.runInNewContext(fs.readFileSync(path.join(root,'think1_u10_p96_lesson.js'),'utf8'),context,{timeout:1000});
                const lesson=context.window.Think1TownForumLesson;
                assert.equal(lesson.words.length,28);assert.equal(lesson.studySections.length,7);
                const images=new Set(lesson.words.map(word=>word.image));
                for (const word of lesson.words) {
                    assert.ok(fs.statSync(path.join(root,word.audio)).size>500,word.text);
                }
                for(const section of lesson.studySections) {
                    const file=lesson.assets+section.image;images.add(file);
                    const masked=lesson.assets+section.maskedImage; images.add(masked);
                    assert.deepEqual(webpDimensions(fs.readFileSync(path.join(root,masked))),Array.from(section.dimensions),masked);
                    const bytes=fs.readFileSync(path.join(root,file));
                    const [w,h]=webpDimensions(bytes),[dw,dh]=section.dimensions;
                    assert.ok(Math.abs((w/h)/(dw/dh)-1)<.015,file);
                    assert.equal(section.answers.length,section.gaps.length,section.key);
                    for(const group of section.gaps) assert.ok(group.length&&group.every(([x,y,rw,rh])=>x>=0&&y>=0&&rw>0&&rh>0&&x+rw<=dw&&y+rh<=dh),section.key);
                    assert.ok(fs.statSync(path.join(root,section.studyAudio)).size>500,section.key);
                }
                let imageTotal=imgBytes.length;
                for(const file of images) {
                    const bytes=fs.readFileSync(path.join(root,file));webpDimensions(bytes);
                    assert.ok(bytes.length<= (file.includes('/vocab-')?100_000:PAGE_LIMIT),file);
                    imageTotal+=bytes.length;
                }
                assert.ok(imageTotal<=LESSON_LIMIT,note.id+' image budget: '+imageTotal);
                console.log(note.id+': '+(images.size+1)+' WebPs, '+imageTotal+' image bytes (official reader packs independently checked)');
            }
            for (const sz of packSizes.values()) total += sz;
            console.log(`${note.id}: 1 WebP + ${packSizes.size} audio packs, ${total} bytes`);
            continue;
        }
        const reader = path.join(root, note.reader);
        const html = fs.readFileSync(reader, 'utf8');
        const script = html.match(/<script\b[^>]*\bsrc=["']([^"'?]*notes_data\.js)(?:\?[^"']*)?["']/i)?.[1];
        assert.ok(script, `${note.id} must load a notes_data.js manifest`);
        const context = { window: {} };
        vm.runInNewContext(fs.readFileSync(path.resolve(path.dirname(reader), script), 'utf8'), context, { timeout: 1000 });
        const lesson = context.window.InteractiveNotesData;
        assert.ok(lesson?.pages?.length, `${note.id} has no image pages`);
        const counted = new Set();
        let total = 0;
        for (const page of lesson.pages) {
            assert.ok(page.file.endsWith('.webp'), `${note.id}: ${page.file} must be WebP`);
            const imagePath = path.resolve(path.dirname(reader), lesson.assetBase || 'interactive_notes_assets/', page.file);
            const bytes = fs.readFileSync(imagePath);
            assert.ok(bytes.length <= PAGE_LIMIT, `${page.file}: ${bytes.length} bytes exceeds ${PAGE_LIMIT}`);
            assert.deepEqual(webpDimensions(bytes), [page.width, page.height], `${page.file}: dimensions must match hotspot coordinates`);
            if (!counted.has(imagePath)) total += bytes.length;
            counted.add(imagePath);
        }
        assert.ok(total <= LESSON_LIMIT, `${note.id}: ${total} bytes exceeds ${LESSON_LIMIT}`);
        console.log(`${note.id}: ${counted.size} WebP images, ${total} bytes`);
    }
}

module.exports = { webpDimensions };
if (require.main === module) checkNotesImages();
