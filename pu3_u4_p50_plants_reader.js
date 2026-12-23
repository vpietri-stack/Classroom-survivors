(() => {
    "use strict";
    if (parent === window || !parent.PreviewNotes?.isReader(window)) {
        location.replace("index.html");
        return;
    }
    const lesson = window.PU3PlantLesson;
    const $ = id => document.getElementById(id);
    const player = $("food-player");
    const caption = $("nowPlaying");
    const chunks = $("foodChunks");
    const terms = $("foodTerms");
    const status = $("playerStatus");
    const audio = new Audio();
    audio.preload = "none";
    let selected, activeControl, sequence = 0, endAt = null, boundaryFrame = 0;
    const hits = new Map();
    const query = new URLSearchParams(location.search);
    const request = query.get("request");
    const review = query.get("mode") === "review";
    const start = $("reader-study-start");

    const button = (label, action) => {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = label;
        b.onclick = action;
        return b;
    };
    function loadImage(img, src) {
        img.onerror = () => {
            img.onerror = null;
            parent.AssetCache?.getBlobUrl(src).then(blob => { if (blob) img.src = blob; }).catch(() => {});
        };
        img.src = src;
    }
    function pause() {
        sequence++;
        cancelAnimationFrame(boundaryFrame);
        endAt = null;
        audio.pause();
        $("stop").disabled = true;
    }
    function notifySpeech(item, text = item.text, suffix = "") {
        window.dispatchEvent(new CustomEvent("notes-select", { detail: { id: item.id + suffix, text } }));
    }
    function play(item, portion, control) {
        pause();
        const ticket = sequence;
        status.textContent = "";
        for (const b of [...chunks.children, ...terms.children]) {
            if (b.tagName === "BUTTON") b.setAttribute("aria-pressed", String(b === control));
        }
        const src = portion?.audio || item.audio;
        if (portion?.start != null) {
            endAt = portion.end;
            if (audio.getAttribute("src") === src) audio.currentTime = portion.start;
        } else if (audio.getAttribute("src") === src) {
            audio.currentTime = 0;
        }
        notifySpeech(item, portion?.text || item.text, portion?.text ? ":" + portion.text : "");
        window.dispatchEvent(new Event("notes-playback"));
        if (audio.getAttribute("src") !== src) {
            audio.src = src;
            if (portion?.start != null) audio.currentTime = portion.start;
        }
        audio.playbackRate = Number($("speed").value);
        $("stop").disabled = false;
        audio.play().catch(async () => {
            if (ticket !== sequence) return;
            const blob = await parent.AssetCache?.getBlobUrl(src).catch(() => null);
            if (ticket !== sequence) return;
            if (blob && src !== blob) {
                audio.src = blob;
                if (portion?.start != null) audio.currentTime = portion.start;
                audio.playbackRate = Number($("speed").value);
                try { await audio.play(); return; } catch (_) { /* offer replay */ }
            }
            if (ticket === sequence) {
                pause();
                status.textContent = "音频未能播放，请点再听。";
            }
        });
    }
    function checkBoundary() {
        if (endAt == null || audio.paused) return;
        if (audio.currentTime >= endAt) { pause(); return; }
        boundaryFrame = requestAnimationFrame(checkBoundary);
    }
    audio.addEventListener("playing", () => {
        cancelAnimationFrame(boundaryFrame);
        checkBoundary();
    });
    audio.addEventListener("ended", pause);
    function highlight(item) {
        for (const [id, regions] of hits) for (const b of regions) {
            b.classList.toggle("active", id === item?.id);
            b.setAttribute("aria-pressed", String(id === item?.id));
        }
    }
    function setControl(control) {
        activeControl?.classList.remove("reading-now");
        activeControl?.setAttribute("aria-pressed", "false");
        activeControl = control;
        control?.classList.add("reading-now");
        control?.setAttribute("aria-pressed", "true");
    }
    function select(item, control) {
        setControl(control);
        selected = item;
        highlight(item);
        player.hidden = false;
        document.body.classList.add("food-listening");
        caption.replaceChildren();
        let end = 0, idx = 0;
        for (const m of item.text.matchAll(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g)) {
            const span = document.createElement("span");
            span.dataset.gradeWord = idx++;
            span.textContent = m[0];
            caption.append(item.text.slice(end, m.index), span);
            end = m.index + m[0].length;
        }
        caption.append(item.text.slice(end));
        $("food-translation").textContent = item.zh;
        terms.replaceChildren();
        const known = lesson.words.filter(w => w.id !== item.id && w.search.test(item.text));
        for (const w of known) {
            const b = button(w.text, () => {
                $("food-translation").textContent = item.zh + "　｜　" + w.zh;
                play(item, w, b);
            });
            b.setAttribute("aria-pressed", "false");
            terms.append(b);
        }
        terms.hidden = !known.length;
        chunks.replaceChildren();
        if (item.chunks?.length > 1) {
            const label = document.createElement("span");
            label.textContent = "分段听";
            chunks.append(label);
            item.chunks.forEach((part, i) => {
                const b = button("▶ " + (i + 1), () => {
                    $("food-translation").textContent = item.zh;
                    play(item, part, b);
                });
                b.title = part.text;
                b.setAttribute("aria-label", part.text);
                b.setAttribute("aria-pressed", "false");
                chunks.append(b);
            });
        }
        chunks.hidden = !chunks.childElementCount;
        play(item);
    }
    $("speed").onchange = () => { audio.playbackRate = Number($("speed").value); };
    $("stop").onclick = pause;
    $("replay").onclick = () => { if (selected) {
        $("food-translation").textContent = selected.zh;
        play(selected);
    } };
    $("closePlayer").onclick = () => {
        pause();
        highlight(null);
        setControl(null);
        player.hidden = true;
        document.body.classList.remove("food-listening");
    };
    window.InteractiveNotesPOC = { pause, renderFeedback(words) {
        caption.querySelectorAll("[data-grade-word]").forEach((node, i) => {
            const word = words?.[i];
            node.classList.toggle("notes-heard", word?.heardClear === true || word?.grade === "green");
            node.classList.toggle("notes-grade-yellow", word?.grade === "yellow");
            node.classList.toggle("notes-grade-red", word?.grade === "red");
        });
        return true;
    } };
    document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });

    start.textContent = review ? "返回预习笔记" : "开始学习";
    start.onclick = () => {
        pause();
        start.disabled = !review;
        parent.postMessage({ action: review ? "close-note" : "start-note-study", request }, location.origin);
    };
    window.addEventListener("message", event => {
        if (event.origin === location.origin && event.source === parent &&
            event.data?.request === request && event.data.action === "note-study-error") start.disabled = false;
    });
    for (const [index,w] of lesson.words.entries()) {
        if(index < 6) continue;
        const card = button("", () => select(w, card));
        card.className = "card";
        card.dataset.wordId = w.id;
        const img = document.createElement("img");
        img.alt = "";
        img.width = 420; img.height = 220;
        img.loading = "lazy";
        loadImage(img, w.image);
        const en = document.createElement("span");
        en.className = "food-en";
        en.lang = "en";
        en.textContent = w.text;
        const zh = document.createElement("span");
        zh.textContent = w.zh;
        card.append(img, en, zh);
        $(index < 21 ? "cards50" : "cards51").append(card);
    }
    function scan(section) {
        const wrap = document.createElement("figure");
        wrap.className = "food-scan";
        wrap.lang = "en";
        wrap.dataset.section = section.key;
        const img = document.createElement("img");
        img.alt = section.title;
        [img.width, img.height] = section.dimensions;
        img.loading = "lazy";
        img.decoding = "async";
        loadImage(img, lesson.assets + section.image);
        wrap.append(img);
        const [width,height] = section.dimensions;
        for (const item of section.sentences) {
            const buttons = item.hotspots.map(([x,y,w,h], line) => {
                const b = button("", () => select(item));
                b.className = "food-hotspot";
                b.dataset.sentence = item.id;
                b.tabIndex = line ? -1 : 0;
                b.setAttribute("aria-label", item.text);
                b.setAttribute("aria-pressed", "false");
                Object.assign(b.style, {left:100*x/width+"%",top:100*y/height+"%",width:100*w/width+"%",height:100*h/height+"%"});
                wrap.append(b);
                return b;
            });
            hits.set(item.id, buttons);
        }
        return wrap;
    }


    const core = scan(lesson.core);
    core.classList.add("plant-core");
    core.querySelector("img").loading="eager";
    $("corePoster").append(core);
    const parts=$("parts");
    for (const section of lesson.sections) {
        if (section.key==="roots-title" || section.key==="carnivorous-intro") {
            const h=document.createElement("h3");h.className="plant-page-heading";h.textContent="Pupil’s Book · p. "+section.page;parts.append(h);
        }
        const figure=scan(section);
        if(section.key==="carnivorous-intro"){
            // The original intro spans both textbook columns. On narrow screens
            // reflow its exact text rather than making pupils read 9px lettering.
            const mobile=document.createElement("div");mobile.className="plant-intro-mobile";
            for(const item of section.sentences){
                const b=button(item.text,()=>select(item,b));
                b.className="plant-intro-line"+(item.id==="p51-title"?" plant-intro-title":"");
                b.dataset.sentence=item.id;b.setAttribute("aria-pressed","false");b.lang="en";
                hits.get(item.id).push(b);mobile.append(b);
            }
            figure.append(mobile);
        }
        parts.append(figure);
        if(section.key==="roots-title"){
            const photo=document.createElement("img");photo.className="plant-source-photo";photo.alt="Plants growing in a forest";photo.loading="lazy";loadImage(photo,lesson.assets+"forest-photo.webp");parts.append(photo);
        }
    }
})();
