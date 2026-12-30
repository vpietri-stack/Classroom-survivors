window.registerScannedArticleStudy = function (lesson, options) {
    "use strict";
    const audio = new Audio();
    const { context, id, assets, scanLabel, instructions } = options;
    const words = new Map(lesson.words.map(word => [word[0], word]));
    const $ = id => document.getElementById(id);

    function playWord() {
        const word = words.get(currentTTSWord);
        if (!word) return;
        const source = lesson.wordAudio(word[0]);
        if (audio.getAttribute("src") === source) audio.currentTime = 0;
        else audio.src = source;
        audio.play().catch(() => {});
    }

    function showWord(target) {
        const word = words.get(target);
        const translation = $("roundA-translation");
        const image = $("roundA-image");
        translation.textContent = word ? word[1] : "";
        translation.classList.toggle("hidden", !word);
        image.classList.toggle("hidden", !word);
        if (word) image.src = word[3];
    }

    function recognitionComplete() {
        const parks = STUDY_STATE.parks;
        if (parks.set < Math.ceil(lesson.words.length / 5) - 1) {
            parks.set++;
            STUDY_STATE.words = lesson.words.slice(parks.set * 5, parks.set * 5 + 5).map(word => word[0]);
            startRoundA();
        } else {
            audio.pause();
            STUDY_STATE.round = "E";
            STUDY_STATE.currentSentenceIndex = 0;
            startExerciseTracking();
            renderCloze();
        }
    }

    function renderCloze() {
        if (options.playSectionAudio) audio.pause();
        const parks = STUDY_STATE.parks;
        const index = STUDY_STATE.currentSentenceIndex;
        const section = lesson.sections[index];
        const text = section.clozeText || section.sentences.map(sentence => sentence.text).join(" ");
        const answers = section.answers || Array.from(text.matchAll(new RegExp(lesson.patterns[index], "gi")), match => match[0]);
        if (parks.slots?.length !== answers.length) {
            parks.slots = answers.map(() => null);
            parks.dock = answers.map((_, i) => i);
            for (let i = parks.dock.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [parks.dock[i], parks.dock[j]] = [parks.dock[j], parks.dock[i]];
            }
            parks.selected = 0;
            parks.verdict = null;
        }

        updateStudyUI("课文填空 · " + (index + 1) + " / " + lesson.sections.length, instructions);
        const board = document.createElement("div");
        board.className = "parks-cloze";
        const reader = document.createElement("details");
        reader.open = parks.readerOpen === true;
        reader.addEventListener("toggle", () => {
            if (parks.readerOpen === reader.open) return;
            parks.readerOpen = reader.open;
            if (window.StudyRecovery) StudyRecovery.capture();
        });
        const summary = document.createElement("summary");
        summary.textContent = "查看这一段课文";
        const scan = document.createElement("img");
        scan.src = assets + (section.image || "story-" + (index + 1) + ".webp");
        scan.alt = scanLabel;
        [scan.width, scan.height] = lesson.sections[index].dimensions;
        scan.loading = "lazy";
        reader.append(summary, scan);
        const viewport = document.createElement("div");
        viewport.className = "good-friend-cloze-scroll";
        viewport.tabIndex = 0;
        viewport.setAttribute("aria-label", "课文填空区域");
        const page = document.createElement("div");
        page.className = "good-friend-cloze-page";
        if (options.playSectionAudio) page.style.minWidth = "0";
        const maskedScan = scan.cloneNode();
        if (section.maskedImage) maskedScan.src = assets + section.maskedImage;
        maskedScan.alt = (section.title || "第 " + (index + 1) + " 段") + " · 课文填空";
        page.append(maskedScan);
        viewport.append(page);
        const [width, height] = section.dimensions;
        const dock = document.createElement("div");
        dock.className = "parks-dock";
        dock.setAttribute("aria-label", "词库");
        const check = makeButton("检查", "game-btn bg-green-500 parks-check", () => {
            if (parks.slots.includes(null) || parks.verdict) return;
            parks.verdict = parks.slots.map((tile, slot) => answers[tile].toLowerCase() === answers[slot].toLowerCase());
            const correct = parks.verdict.every(Boolean);
            if (correct) {
                playHappySound();
                queueExerciseEvent("missingWord", "study", { id: id + "-paragraph-" + (index + 1), book: context.book, unit: context.unit, page: context.page,
                    sentences: [text], answers, response: parks.slots.map(tile => answers[tile]) });
            } else {
                synthError();
                incrementExerciseAttempts();
            }
            paint();
            studyLater(correct ? "parks_next" : "parks_reset", correct ? next : reset, correct ? 950 : 1550);
        });
        const feedback = document.createElement("p");
        feedback.setAttribute("role", "status");

        const slots = section.gaps.map((regions, i) => regions.map(([x, y, w, h, fragment], line) => {
            const slot = makeButton("", "parks-gap good-friend-scan-gap", () => {
                if (parks.verdict) return;
                parks.slots[i] = null;
                parks.selected = i;
                paint();
            });
            if (line) slot.tabIndex = -1;
            // Cropped/reflowed article scans can have larger print than full-page scans.
            // Opt in per lesson so existing preview boards preserve their exact styling.
            if (Number.isFinite(options.gapFontScale) && options.gapFontScale > 0)
                slot.style.fontSize = options.gapFontScale + "cqw";

            if (typeof options.gapFontFamily === 'string') slot.style.fontFamily = options.gapFontFamily;
            if (section.maskedImage) Object.assign(slot.style, {display:'flex',alignItems:'center',justifyContent:'center',lineHeight:'1.2',boxSizing:'border-box'});

            Object.assign(slot.style, {
                left: 100 * x / width + "%",
                top: 100 * y / height + "%",
                width: 100 * w / width + "%",
                height: 100 * h / height + "%",
            });
            page.append(slot);
            return { slot, fragment };
        }));

        const tiles = parks.dock.map(tile => makeButton(answers[tile], "study-word-tile", () => {
            if (parks.verdict || parks.selected === null || parks.slots.includes(tile)) return;
            parks.slots[parks.selected] = tile;
            const empty = parks.slots.indexOf(null);
            parks.selected = empty === -1 ? null : empty;
            paint();
        }));
        dock.append(...tiles);

        function paint() {
            slots.forEach((regions, i) => regions.forEach(({ slot, fragment }) => {
                const tile = parks.slots[i];
                const answer = tile === null ? "" : answers[tile];
                slot.textContent = answer.toLowerCase() === answers[i].toLowerCase() ? fragment : answer || "___";
                slot.setAttribute("aria-label", "空格 " + (i + 1) + (answer ? "，" + answer : ""));
                slot.setAttribute("aria-pressed", String(parks.selected === i && !parks.verdict));
                slot.disabled = !!parks.verdict;
                slot.classList.toggle("parks-right", parks.verdict?.[i] === true);
                slot.classList.toggle("parks-wrong", parks.verdict?.[i] === false);
                if (Number.isFinite(options.gapFontScale) && options.gapFontScale > 0) {
                    // Refit each filled fragment independently so narrow masks (e.g.
                    // roots/stem) do not ellipsize the correct answer on phones.
                    slot.style.fontSize = options.gapFontScale + "cqw";
                    slot.style.fontWeight = "500";
                    if (answer && answer.toLowerCase() === answers[i].toLowerCase()) {
                        if (section.maskedImage) {
                            // Use actual rendered glyph width: flex-centred anonymous text can otherwise clip
                            // on a narrow slot without increasing the button's scrollWidth.
                            const ctx = document.createElement('canvas').getContext('2d');
                            const st = getComputedStyle(slot);
                            const px = parseFloat(st.fontSize);
                            ctx.font = st.fontWeight+' '+st.fontSize+' '+st.fontFamily;
                            const measured = ctx.measureText(slot.textContent).width;
                            if (measured > slot.clientWidth - 2) {
                                slot.style.fontSize = Math.max(7, Math.floor(10*px*(slot.clientWidth-3)/measured)/10)+'px';
                            }
                        }

                        for (let tries=0; tries<4 && slot.scrollWidth>slot.clientWidth+1; tries++) {
                            const px=parseFloat(getComputedStyle(slot).fontSize);
                            const fitted=Math.max(7, Math.min(px-0.35,px*(slot.clientWidth-1)/slot.scrollWidth));
                            if(fitted>=px)break;
                            slot.style.fontSize=fitted+"px";
                        }
                    }
                }

            }));
            tiles.forEach((tile, i) => { tile.hidden = parks.slots.includes(parks.dock[i]); });
            check.disabled = !!parks.verdict || parks.slots.includes(null);
            feedback.textContent = parks.verdict ? parks.verdict.every(Boolean) ? "全部答对了！" : "有些答案需要修改。所有词会回到词库，请再试一次。" : "";
        }
        if (options.centerGapColumn) {
            // On narrow displays, show the text column rather than only the illustration.
            if (viewport.scrollWidth > viewport.clientWidth + 3) {
                const hint = document.createElement("small");
                hint.className = "article-scroll-hint";
                hint.style.cssText = "display:block;text-align:center;opacity:.8;margin:.2rem 0 .35rem";
                hint.textContent = "↔ 可左右滑动课文";
                viewport.before(hint);
            }
            const promptArea = viewport.getBoundingClientRect();
            const allGaps = slots.flat().map(({ slot }) => slot.getBoundingClientRect());
            const left = Math.min(...allGaps.map(rect => rect.left));
            const right = Math.max(...allGaps.map(rect => rect.right));
            if (right > promptArea.right && left >= promptArea.left) {
                viewport.scrollLeft = Math.max(0, right - promptArea.right + 22);
            }
        }
        if (section.studyAudio) {
            const listen = makeButton("播放本段录音", "study-word-tile", () => {
                if (audio.getAttribute("src") === section.studyAudio) {
                    if (!audio.paused) { audio.pause(); return; }
                    audio.currentTime = 0;
                } else audio.src = section.studyAudio;
                audio.play().catch(() => {});
            });
            board.append(listen);
        }
        board.append(reader, viewport, dock, check, feedback);
        $("study-game-area").replaceChildren(board);
        if (section.focusColumn) {
            // Keep the full scan, but fit and reveal the printed text column on phones.
            // Placement must happen after insertion, once the scroll viewport has a width.
            const [left, right] = section.focusColumn;
            const available = viewport.clientWidth;
            if (available > 0 && available < width && right > left) {
                const scaled = Math.max(available, Math.floor(width * (available - 12) / (right - left)));
                page.style.minWidth = scaled + "px";
                page.style.width = scaled + "px";
                viewport.scrollLeft = Math.max(0, Math.round(left * scaled / width) - 6);
                if (viewport.scrollWidth > available + 3) {
                    const hint = document.createElement("small");
                    hint.className = "article-scroll-hint";
                    hint.textContent = "可以左右滑动，查看原图的其他部分。";
                    viewport.before(hint);
                }
            }
        }
        paint();
    }

    function makeButton(text, className, action) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = text;
        button.className = className;
        button.onclick = action;
        return button;
    }

    function reset() {
        const parks = STUDY_STATE.parks;
        parks.slots.fill(null);
        parks.selected = 0;
        parks.verdict = null;
        renderCloze();
    }

    function next() {
        const parks = STUDY_STATE.parks;
        if (++STUDY_STATE.currentSentenceIndex === lesson.sections.length) {
            finishStudySession();
            return;
        }
        parks.slots = null;
        startExerciseTracking();
        renderCloze();
    }

    const study = { id, context, setCount: Math.ceil(lesson.words.length / 5), exerciseCount: lesson.sections.length, words: lesson.words, recognitionComplete, playWord, showWord,
        renderCloze, reset, next, pause: () => audio.pause() };
    window.ArticleStudy.register(id, study);
    return study;
};

window.GoodFriendLessonStudy = window.registerScannedArticleStudy(window.GoodFriendLesson, {
    id: "pu1-u7-p90",
    context: { book: "PU1", unit: "7", page: "90" },
    assets: "pu1_u7_p90_assets/",
    scanLabel: "Power Up 1 课本第 90–91 页",
    instructions: "请查看本页的课本第 90–91 页，填完所有空格后，再点击「检查」。",
});
