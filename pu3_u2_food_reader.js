(() => {
    "use strict";
    if (parent === window || !parent.PreviewNotes?.isReader(window)) {
        location.replace("index.html");
        return;
    }
    const lesson = window.PU3FoodLesson;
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
        const known = lesson.words.filter(w => w.search.test(item.text));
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
    for (const w of lesson.words) {
        const card = button("", () => select(w, card));
        card.className = "card";
        const img = document.createElement("img");
        img.alt = "";
        img.width = img.height = 305;
        img.loading = "lazy";
        loadImage(img, w.image);
        const en = document.createElement("span");
        en.className = "food-en";
        en.lang = "en";
        en.textContent = w.text;
        const zh = document.createElement("span");
        zh.textContent = w.zh;
        card.append(img, en, zh);
        $("cards").append(card);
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

    const svgNS = "http://www.w3.org/2000/svg";
    function svg(name, attrs, titleText) {
        const node = document.createElementNS(svgNS, name);
        Object.entries(attrs).forEach(([k,v]) => node.setAttribute(k,v));
        if (titleText) node.textContent = titleText;
        return node;
    }
    const meanings = new Map(Object.entries({
        "Chicken breast":"鸡胸肉", "Lean white fish":"脂肪较少的白肉鱼", "Cooked rice":"米饭", "Banana":"香蕉",
        "Olive oil":"橄榄油", "Sunflower oil":"葵花籽油", "Cooked beans":"煮熟的豆子", "Lentils":"小扁豆",
        "Salmon":"三文鱼", "Pork belly":"五花肉", "Potato chips":"薯片", "Doughnut":"甜甜圈",
        "Whole milk":"全脂牛奶", "Plain full-fat yogurt":"原味全脂酸奶",
        "Protein":"蛋白质", "Carbs":"碳水化合物", "Fats":"脂肪", "Fat":"脂肪", "Carbohydrate":"碳水化合物",
        "Nutrition Information":"营养成分表", "Per 100 g":"每 100 克", "NRV %":"营养素参考值百分比",
        "Energy":"能量", "Sodium":"钠",
        "What does this food give us?":"这种食物能为我们提供什么营养？",
        "The colors show what stands out.":"颜色标出了这种食物主要提供的营养素。",
        "Some foods also have small amounts of other nutrients.":"有些食物还含有少量其他营养素。",
        "The labels are practice examples.":"这些营养成分表是学习用的示例。",
        "Chicken breast gives us a lot of protein and only a little fat.":"鸡胸肉能提供很多蛋白质，但脂肪很少。",
        "Cooked rice gives us mostly carbs, with a little protein.":"米饭主要提供碳水化合物，也含有一点蛋白质。",
        "Olive oil gives us fat.":"橄榄油能提供脂肪。", "It has no protein or carbs.":"它不含蛋白质或碳水化合物。",
        "Cooked beans give us carbs and protein, with very little fat.":"煮熟的豆子能提供碳水化合物和蛋白质，脂肪很少。",
        "This canned salmon gives us both protein and fat.":"这种三文鱼罐头既能提供蛋白质，也能提供脂肪。",
        "In chips, the potato gives us carbs and the oil gives us fat.":"薯片中的土豆提供碳水化合物，油则提供脂肪。",
        "Whole milk gives us all three: protein, carbs, and fat.":"全脂牛奶能提供这三种营养素：蛋白质、碳水化合物和脂肪。"
,
        "Lean white fish gives us protein for our muscles, with very little fat.":"脂肪较少的白肉鱼能提供肌肉需要的蛋白质，而且脂肪很少。",
        "A banana gives us mostly carbs, which give us energy.":"香蕉主要提供碳水化合物，给我们能量。",
        "Sunflower oil gives us fat.":"葵花籽油提供脂肪。",
        "Fat gives us energy, too.":"脂肪也能给我们能量。",
        "Lentils give us carbs for energy and protein for our muscles.":"小扁豆提供碳水化合物，给我们能量，也提供肌肉需要的蛋白质。",
        "Pork belly gives us protein and a lot of fat.":"五花肉提供蛋白质，也含有很多脂肪。",
        "A doughnut gives us carbs from flour and sugar, and fat from oil.":"甜甜圈里的面粉和糖提供碳水化合物，油提供脂肪。",
        "Plain full-fat yogurt gives us protein, carbs, and fat.":"原味全脂酸奶提供蛋白质、碳水化合物和脂肪。"
    }));
    function meaning(text) {
        if (meanings.has(text)) return meanings.get(text);
        if (text.endsWith("%")) return "百分之" + text.slice(0,-1);
        const m=/^([0-9.,]+) (kJ|g|mg)$/.exec(text);
        return m ? m[1] + {kJ:" 千焦",g:" 克",mg:" 毫克"}[m[2]] : "";
    }
    function openTap(text, node, translation = meaning(text)) {
        const clip = lesson.tapAudio[text];
        if (!clip) return;
        select({id:"extra:"+text,text,zh:translation,audio:lesson.assets+clip}, node);
    }
    function textTap(text, css="", translation) {
        const b=button(text,()=>openTap(text,b,translation));
        b.className="food-text-tap "+css;
        b.dataset.readerText=text;
        b.setAttribute("aria-pressed","false");
        return b;
    }
    function svgTap(group,text,activate=()=>openTap(text,group)) {
        group.setAttribute("role","button");
        group.setAttribute("tabindex","0");
        group.setAttribute("aria-label",text);
        group.setAttribute("aria-pressed","false");
        group.dataset.readerText=text;
        group.addEventListener("click",activate);
        group.addEventListener("keydown",e=>{
            if(e.key==="Enter"||e.key===" "){e.preventDefault();if(!e.repeat)activate();}
        });
    }
    function diagram(onFood) {
        const v=svg("svg",{viewBox:"0 0 1000 863",class:"food-venn",role:"group",
            "aria-label":"Protein, carbs and fats: 14 food examples"});
        [[370,340,"#42a7db"],[630,340,"#f5c238"],[500,565,"#e97b57"]].forEach(([cx,cy,color])=>
            v.append(svg("circle",{cx,cy,r:270,fill:color,"fill-opacity":0.28,stroke:color,"stroke-width":3})));
        [[125,130,"Protein"],[878,130,"Carbs"],[500,824,"Fats"]].forEach(([x,y,label])=>{
            const tag=svg("g",{class:"food-category"});
            tag.append(svg("rect",{x:x-76,y:y-36,width:152,height:48,rx:8,class:"food-target"}));
            tag.append(svg("text",{x,y,"text-anchor":"middle","font-size":36},label));
            svgTap(tag,label);v.append(tag);
        });
        lesson.foods.forEach(({name,lines,x,y},i)=>{
            const group=svg("g",{class:"food-venn-item"});
            group.append(svg("rect",{x:x-47,y:y-40,width:94,height:lines.length===2?116:94,rx:12,class:"food-target"}));
            {
                group.append(svg("ellipse",{cx:x,cy:y,rx:44,ry:35,fill:"#fff5bd",stroke:"#ffffff","stroke-width":11,class:"food-selection-ring"}));
                group.append(svg("ellipse",{cx:x,cy:y,rx:44,ry:35,fill:"none",stroke:"#b75415","stroke-width":6,class:"food-selection-ring"}));
            }
            group.append(svg("image",{href:lesson.assets+"art-diagram-"+String(i+1).padStart(2,"0")+".webp",x:x-36,y:y-31,width:72,height:65}));
            lines.forEach((line,j)=>group.append(svg("text",{x,y:y+52+21*j,"text-anchor":"middle","font-size":22},line)));
            {
                group.append(svg("circle",{cx:x+36,cy:y-26,r:14,fill:"#b75415",stroke:"#fff","stroke-width":2,class:"food-selection-ring"}));
                group.append(svg("path",{d:"M"+(x+30)+" "+(y-26)+"l4 4 8-9",fill:"none",stroke:"#fff","stroke-width":3,"stroke-linecap":"round","stroke-linejoin":"round",class:"food-selection-ring"}));
            }
            group.dataset.food = name;
            group.setAttribute("aria-controls", "food-details");
            svgTap(group,name,()=>{
                onFood(name);
                openTap(name,group);
            });
            v.append(group);
        });
        return v;
    }
    function nutritionLabel(example) {
        const table=document.createElement("table");table.className="food-label";
        const title=table.createCaption();
        title.append(textTap("Nutrition Information")," · ",textTap(example.name));
        const head=table.createTHead().insertRow();
        ["","Per 100 g","NRV %"].forEach(value=>{
            const th=document.createElement("th");th.scope="col";
            if(value)th.append(textTap(value));head.append(th);
        });
        const tbody=table.createTBody();
        ["Energy","Protein","Fat","Carbohydrate","Sodium"].forEach((key,i)=>{
            const row=tbody.insertRow();
            if(example.highlighted.includes(key))row.className="macro-"+key;
            const th=document.createElement("th");th.scope="row";th.append(textTap(key));row.append(th);
            for(const value of example.values[i])row.insertCell().append(textTap(value,"",meaning(key)+"："+meaning(value)));
        });
        return table;
    }
    const boxes = $("parts");
    lesson.original.forEach(section => boxes.append(scan(section)));
    const examples = document.createElement("section");
    examples.className = "food-examples";
    examples.lang = "en";
    const heading = document.createElement("h2");
    heading.lang = "zh-CN";
    heading.textContent = "点一点图中的食物，看看它含有哪些宏量营养素。";
    const figure = document.createElement("figure");
    figure.className = "food-example";
    const details = document.createElement("div");
    details.id = "food-details";
    const announcement = document.createElement("span");
    announcement.className = "food-sr-only";
    announcement.setAttribute("role", "status");
    const profiles = new Map(lesson.examples.map(example => [example.name,example]));
    let current;
    function showFood(name) {
        const example = profiles.get(name);
        if (!example || current === name) return;
        current = name;
        for (const food of chart.querySelectorAll("[data-food]")) {
            const featured = food.dataset.food === name;
            food.classList.toggle("food-featured", featured);
            // Selection persists independently of whichever item is playing in the Reader.
            if (featured) food.setAttribute("aria-current", "true");
            else food.removeAttribute("aria-current");
        }
        const captionEl = document.createElement("p");
        captionEl.className = "food-caption";
        [...example.explanation.matchAll(/[^.!?]+[.!?]+/g)].forEach(([sentence],i)=>{
            if(i) captionEl.append(" ");
            captionEl.append(textTap(sentence.trim()));
        });
        details.replaceChildren(nutritionLabel(example),captionEl);
        announcement.textContent = "Nutrition information: " + name;
    }
    const chart = diagram(showFood);
    const note = document.createElement("figcaption");
    note.className = "food-nutrition-note";
    note.lang = "zh-CN";
    note.textContent = "营养成分表为学习示例，实际数值会因食材和做法而不同。";
    figure.append(chart,announcement,details,note);
    showFood(lesson.foods[0].name);
    examples.append(heading,figure);
    boxes.append(examples, scan(lesson.breakfast));
})();
