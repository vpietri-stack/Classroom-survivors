(function () {
    'use strict';

    const embedded = parent !== window;
    const local = /^(?:localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+)$/.test(location.hostname);
    if (embedded ? !parent.PreviewNotes?.isReader(window) : !local) {
        location.replace('index.html');
        return;
    }

    const $ = id => document.getElementById(id);
    const slug = 'town-forum';
    const lessonData = window.Think1TownForumLesson;
    const query = new URLSearchParams(location.search);
    const requestId = query.get('request');
    const isReview = query.get('mode') === 'review';
    const pages = new Set(['travel-emails', 'town-forum', 'mythical-places', 'cape-town-email', 'unusual-towns', 'informal-email']);
    const root = 'think1_u10_reader_assets/';
    const cache = (embedded ? parent.AssetCache : null) || window.AssetCache;
    const viewport = $('viewport');
    const scan = $('scan');
    const player = $('player');
    const caption = $('nowPlaying');
    const translation = $('translation');
    const wordButtons = $('wordButtons');
    const partButtons = $('partButtons');
    const audio = new Audio();
    audio.preservesPitch = true;
    const clips = new Map();
    const loading = new Map();
    const regions = new Map();
    const wordPattern = /[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu;
    const gradeClasses = ['notes-heard', 'notes-grade-yellow', 'notes-grade-red'];
    let selected, activeTerm, activeCue, activePart, clipUrl;
    let ticket = 0, authorizedPlayback = false, wordPlayback = false;

    async function asset(name) {
        const path = root + name;
        return await cache?.getBlobUrl(path, { race: true }) || path;
    }

    async function read(name) {
        const response = await fetch(await asset(name));
        if (!response.ok) throw new Error('Reader asset unavailable');
        return response;
    }

    function loadPack(name) {
        if (loading.has(name)) return loading.get(name);
        const result = read(name).then(response => response.arrayBuffer()).then(bytes => {
            clips.set(name, bytes);
            return bytes;
        }).finally(() => loading.delete(name));
        loading.set(name, result);
        return result;
    }

    function stopAudio() {
        ticket++;
        audio.pause();
        if (clipUrl) {
            audio.removeAttribute('src');
            URL.revokeObjectURL(clipUrl);
            clipUrl = undefined;
        }
    }

    function primeAudio() {
        if (authorizedPlayback) return;
        // Preserve a user-initiated playback session while the first pack is fetched.
        const sampleCount = 400;
        const wav = new ArrayBuffer(44 + sampleCount * 2);
        const data = new DataView(wav);
        for (const [offset, text] of [[0, 'RIFF'], [8, 'WAVEfmt '], [36, 'data']]) {
            [...text].forEach((letter, i) => data.setUint8(offset + i, letter.charCodeAt(0)));
        }
        data.setUint32(4, wav.byteLength - 8, true);
        data.setUint32(16, 16, true);
        data.setUint16(20, 1, true);
        data.setUint16(22, 1, true);
        data.setUint32(24, 8000, true);
        data.setUint32(28, 16000, true);
        data.setUint16(32, 2, true);
        data.setUint16(34, 16, true);
        data.setUint32(40, sampleCount * 2, true);
        clipUrl = URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }));
        audio.src = clipUrl;
        audio.play().then(() => { authorizedPlayback = true; }).catch(() => {});
    }

    async function play(source, word = false) {
        if (typeof source === 'string') {
            stopAudio();
            const request = ticket;
            const status = $('audioStatus');
            status.textContent = '';
            try {
                audio.src = source;
                audio.playbackRate = word ? 1 : Number($('speed').value);
                wordPlayback = word;
                await audio.play();
                if (request === ticket) authorizedPlayback=true;
            } catch (_) {
                try {
                    const cached = await cache?.getBlobUrl(source, {race:true});
                    if (request !== ticket) return;
                    if (!cached) throw Error('No cached audio');
                    audio.src = cached;
                    audio.playbackRate=word?1:Number($('speed').value);
                    await audio.play();
                } catch (_) {
                    if (request === ticket) status.textContent='音频暂时无法播放，请再试一次。';
                }
            }
            return;
        }
        const [pack, offset, length] = source;
        stopAudio();
        const request = ticket;
        const status = $('audioStatus');
        status.textContent = '';
        try {
            let bytes = clips.get(pack);
            if (!bytes) {
                primeAudio();
                status.textContent = '正在加载音频…';
                bytes = await loadPack(pack);
                if (request !== ticket) return;
                if (clipUrl) URL.revokeObjectURL(clipUrl);
            }
            clipUrl = URL.createObjectURL(new Blob([bytes.slice(offset, offset + length)], { type: 'audio/mpeg' }));
            audio.src = clipUrl;
            wordPlayback = word;
            audio.playbackRate = word ? 1 : Number($('speed').value);
            await audio.play();
            if (request === ticket) {
                authorizedPlayback = true;
                status.textContent = '';
            }
        } catch (_) {
            if (request === ticket) status.textContent = '音频暂时无法播放，请再次点击。';
        }
    }

    function renderMeaning(ranges = []) {
        let startAt = 0;
        const fragment = document.createDocumentFragment();
        for (const [from, to] of ranges) {
            const highlight = document.createElement('mark');
            highlight.textContent = selected.zh.slice(from, to);
            fragment.append(selected.zh.slice(startAt, from), highlight);
            startAt = to;
        }
        fragment.append(selected.zh.slice(startAt));
        translation.replaceChildren(fragment);
    }

    function selectPart(part) {
        if (part !== activePart) renderFeedback();
        activePart = part;
        for (const span of caption.children) {
            const start = Number(span.dataset.start);
            span.classList.toggle('in-part', !!part && start >= part[0] && start < part[1]);
        }
        for (const button of partButtons.children) {
            button.setAttribute('aria-pressed', String(selected.parts[Number(button.dataset.index)] === part));
        }
        const text = part ? selected.en.slice(part[0], part[1]).trim() : selected.en;
        const id = part ? selected.id + ':' + part[0] : selected.id;
        window.dispatchEvent(new CustomEvent('notes-select', { detail: { id, text } }));
    }

    function sayTerm(term, control) {
        activeTerm?.setAttribute('aria-pressed', 'false');
        activeTerm = control;
        control.setAttribute('aria-pressed', 'true');
        window.dispatchEvent(new Event('notes-playback'));
        renderMeaning(term.ranges);
        if (term.audio) play(term.audio, true);
        else stopAudio();
    }

    function openTerm(term, control) {
        wordButtons.replaceChildren();
        wordButtons.hidden = term.words.length < 2;
        if (!wordButtons.hidden) {
            for (const word of term.words) {
                const button = document.createElement('button');
                button.type = 'button';
                button.textContent = word.text;
                button.setAttribute('aria-pressed', 'false');
                button.onclick = () => sayTerm(word, button);
                wordButtons.append(button);
            }
        }
        sayTerm(term, control);
    }

    function appendCaptionWords(container, from, to) {
        const text = selected.en.slice(from, to);
        let offset = 0;
        for (const match of text.matchAll(wordPattern)) {
            const span = document.createElement('span');
            span.dataset.wordStart = from + match.index;
            span.textContent = match[0];
            container.append(text.slice(offset, match.index), span);
            offset = match.index + match[0].length;
        }
        container.append(text.slice(offset));
    }

    function renderFeedback(words) {
        let index = 0;
        for (const span of caption.querySelectorAll('[data-word-start]')) {
            span.classList.remove(...gradeClasses);
            span.removeAttribute('title');
            const start = Number(span.dataset.wordStart);
            if (activePart && (start < activePart[0] || start >= activePart[1])) continue;
            const word = words?.[index++];
            if (word?.grade === 'yellow' || word?.grade === 'red') {
                span.classList.add('notes-grade-' + word.grade);
                if (word.tip) span.title = word.tip;
            } else if (word?.heardClear || word?.grade === 'green') {
                span.classList.add('notes-heard');
            }
        }
        return true;
    }

    window.InteractiveNotesPOC = { pause: stopAudio, renderFeedback };

    function renderCaption() {
        const fragment = document.createDocumentFragment();
        let at = 0;
        for (const term of selected.terms) {
            const span = document.createElement('span');
            span.className = 'term';
            span.role = 'button';
            span.tabIndex = 0;
            span.dataset.start = term.start;
            span.setAttribute('aria-pressed', 'false');
            appendCaptionWords(span, term.start, term.end);
            span.onclick = () => openTerm(term, span);
            span.onkeydown = event => {
                if (event.key !== 'Enter' && event.key !== ' ') return;
                event.preventDefault();
                openTerm(term, span);
            };
            appendCaptionWords(fragment, at, term.start);
            fragment.append(span);
            at = term.end;
        }
        appendCaptionWords(fragment, at, selected.en.length);
        caption.replaceChildren(fragment);
    }

    function renderParts() {
        partButtons.replaceChildren();
        $('parts').hidden = selected.parts.length < 2;
        selected.parts.forEach((part, index) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = '▶ ' + (index + 1);
            button.dataset.index = index;
            const text = selected.en.slice(part[0], part[1]).trim();
            button.title = text;
            button.setAttribute('aria-label', '播放第 ' + (index + 1) + ' 段 ' + text);
            button.setAttribute('aria-pressed', 'false');
            button.onclick = () => {
                selectPart(part);
                play(part[2]);
            };
            partButtons.append(button);
        });
    }

    function setCueActive(cue, active) {
        for (const button of regions.get(cue) || []) {
            button.classList.toggle('selected', active);
            button.setAttribute('aria-pressed', String(active));
        }
    }

    function selectCue(cue, trigger) {
        setCueActive(selected, false);
        selected = cue;
        activeCue = trigger;
        activeTerm = undefined;
        setCueActive(cue, true);
        wordButtons.hidden = true;
        wordButtons.replaceChildren();
        renderCaption();
        renderMeaning();
        renderParts();
        selectPart();
        player.hidden = false;
        player.scrollTop = 0;
        const top = trigger.getBoundingClientRect();
        const bounds = viewport.getBoundingClientRect();
        if (top.bottom > bounds.bottom) viewport.scrollTop += top.bottom - bounds.bottom + 10;
        play(cue.audio, cue.isCard === true);
    }

    function addHotspots(lesson) {
        const fragment = document.createDocumentFragment();
        for (const cue of lesson.cues) {
            const buttons = cue.rects.map(([x, y, width, height], index) => {
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'hotspot';
                Object.assign(button.style, { left: x * 100 + '%', top: y * 100 + '%',
                    width: width * 100 + '%', height: height * 100 + '%' });
                button.setAttribute('aria-label', cue.en);
                button.setAttribute('aria-pressed', 'false');
                if (index) {
                    button.tabIndex = -1;
                    button.setAttribute('aria-hidden', 'true');
                }
                button.onclick = () => selectCue(cue, button);
                fragment.append(button);
                return button;
            });
            regions.set(cue, (regions.get(cue) || []).concat(buttons));
        }
        $('hotspots').append(fragment);
    }

    function zoom(fit) {
        const oldWidth = scan.clientWidth;
        const wrap = $('scanWrap');
        const oldCentre = wrap.scrollLeft + wrap.clientWidth / 2;
        scan.classList.toggle('fit', fit);
        $('fit').setAttribute('aria-pressed', String(fit));
        $('fit').textContent = fit ? '恢复阅读大小' : '适合屏幕';
        if (oldWidth) wrap.scrollLeft = oldCentre / oldWidth * scan.clientWidth - wrap.clientWidth / 2;
    }

    $('fit').onclick = () => zoom(!scan.classList.contains('fit'));
    $('stop').onclick = () => {
        stopAudio();
        $('audioStatus').textContent = '';
    };
    $('replay').onclick = () => {
        if (!selected) return;
        selectPart();
        play(selected.audio, selected.isCard === true);
    };
    $('speed').onchange = () => { if (!wordPlayback) audio.playbackRate = Number($('speed').value); };
    $('closePlayer').onclick = () => {
        stopAudio();
        window.NotesSpeech?.dispose();
        setCueActive(selected, false);
        player.hidden = true;
        activeCue?.focus({ preventScroll: true });
    };
    window.addEventListener('pagehide', stopAudio);

    function makeButton(label, cls, action) {
        const b=document.createElement('button'); b.type='button'; b.className=cls; b.textContent=label; b.onclick=action; return b;
    }
    function appendImage(container, source, alt, dimensions) {
        const img=document.createElement('img'); img.alt=alt; img.loading='lazy'; img.decoding='async';
        if(dimensions) [img.width,img.height]=dimensions;
        img.onerror=async()=>{img.onerror=null;const cached=await cache?.getBlobUrl(source,{race:true});if(cached)img.src=cached;};
        img.src=source;container.append(img);return img;
    }
    function renderCards() {
        const labels=[['The town council','镇议会与论坛'],['Daisy','青少年活动中心'],['Liz','安全出行'],['Luke','公园与运动设施'],['Alex','艺术中心'],['Sadie','告示牌'],['Jack','清洁小镇']];
        for(const [i,[en,zh]] of labels.entries()) {
            const group=document.createElement('section');group.className='forum-word-group';
            const title=document.createElement('h3');title.textContent=en+' · ';
            const small=document.createElement('span');small.textContent=zh;title.append(small);
            const cards=document.createElement('div');cards.className='forum-cards';
            group.append(title,cards);
            for(const word of lessonData.words.filter(w=>w.section===i)) {
                const cue={id:word.id,en:word.text,zh:word.zh,terms:[],parts:[],isCard:true,audio:word.audio};
                const card=makeButton('', 'forum-card', ()=>selectCue(cue,card));
                card.dataset.wordId=word.id;card.setAttribute('aria-label','听单词：'+word.text);
                card.setAttribute('aria-pressed','false');appendImage(card,word.image,'',[320,320]);
                const e=document.createElement('span');e.lang='en';e.className='forum-en';e.textContent=word.text;
                const z=document.createElement('span');z.className='forum-zh';z.textContent=word.zh;
                card.append(e,z);cards.append(card);regions.set(cue,[card]);
            }
            $('wordGroups').append(group);
        }
    }
    function renderSections(lesson) {
        const lookup=new Map(lesson.cues.map(c=>[c.id,c]));
        for(const section of lessonData.sections) {
            const box=document.createElement('article');box.className='forum-section';box.dataset.section=section.key;
            const heading=document.createElement('h3');heading.textContent=section.title+' · ';
            const zh=document.createElement('small');zh.textContent=section.zh;heading.append(zh);
            const figure=document.createElement('figure');figure.className='forum-scan';
            appendImage(figure,lessonData.assets+section.image,section.title,section.dimensions);
            const overlay=document.createElement('div');overlay.className='forum-hotspots';figure.append(overlay);
            const lines=document.createElement('div');lines.className='forum-lines';lines.lang='en';
            const [cropX,cropY]=section.crop;const [width,height]=section.dimensions;
            for(const id of section.cueIds) {
                const cue=lookup.get(id); const buttons=[];
                for(const [index,[x,y,w,h]] of cue.rects.entries()) {
                    const left=Math.max(0,x*lesson.width-cropX), top=Math.max(0,y*lesson.height-cropY);
                    const right=Math.min(width,(x+w)*lesson.width-cropX), bottom=Math.min(height,(y+h)*lesson.height-cropY);
                    const b=makeButton('', 'hotspot',()=>selectCue(cue,b));
                    b.dataset.sentence=cue.id;b.setAttribute('aria-label',cue.en);b.setAttribute('aria-pressed','false');
                    Object.assign(b.style,{left:left/width*100+'%',top:top/height*100+'%',width:(right-left)/width*100+'%',height:(bottom-top)/height*100+'%'});
                    if(index){b.tabIndex=-1;b.setAttribute('aria-hidden','true');}
                    overlay.append(b);buttons.push(b);
                }
                const line=makeButton(cue.en, 'forum-line'+(/^[A-Z][a-z]+, \d+$/.test(cue.en)?' forum-name':''),()=>selectCue(cue,line));
                line.dataset.sentence=cue.id;line.setAttribute('aria-pressed','false');
                lines.append(line);buttons.push(line);
                regions.set(cue,(regions.get(cue)||[]).concat(buttons));
            }
            box.append(heading,figure,lines);$('sectionRows').append(box);
        }
    }
    const start=$('reader-study-start');
    if(!embedded) {start.textContent='在半伴中开始练习';start.disabled=true;}
    else {
        start.textContent=isReview?'返回预习目录':'开始学习';
        start.onclick=()=>{stopAudio();start.disabled=!isReview;parent.postMessage({action:isReview?'close-note':'start-note-study',request:requestId},location.origin);};
        window.addEventListener('message',event=>{if(event.origin===location.origin && event.source===parent && event.data?.request===requestId && event.data.action==='note-study-error')start.disabled=false;});
    }
    document.addEventListener('visibilitychange',()=>{if(document.hidden)stopAudio();});

    async function open() {
        if (!pages.has(slug)) throw new Error('Unknown reader page');
        const lesson = await (await read(slug + '.json')).json();
        renderCards();
        renderSections(lesson);
        document.title = 'Think 1 · ' + lesson.title;
        const image = $('pageImage');
        image.alt = lesson.book + ' · ' + lesson.title;
        image.width = lesson.width;
        image.height = lesson.height;
        scan.style.setProperty('--reading-width', (slug === 'email' || slug === 'community' ? 920 : 880) + 'px');
        image.src = await asset(lesson.scan);
        await image.decode();
        addHotspots(lesson);
        $('scanStatus').hidden = true;
        scan.hidden = false;
        $('fit').hidden = false;
        if (lesson.startX && scan.clientWidth > $('scanWrap').clientWidth) {
            $('scanWrap').scrollLeft = lesson.startX / lesson.width * scan.clientWidth - 16;
        }
    }

    open().catch(() => {
        $('scanStatus').textContent = '暂时无法打开课本。请重新打开这篇预习笔记。';
    });
})();
