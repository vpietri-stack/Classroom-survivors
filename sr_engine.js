// ============================================================
// SR ENGINE — Spaced Repetition Logic
// Pure utility module: no DOM or Phaser dependencies.
// Loaded before teaching_content.js and all game scripts.
// ============================================================

/**
 * Returns a normalised string key for any content item.
 *  - Strings (vocab, sentences): lowercased + trimmed
 *  - Sentence pairs {a, b}:      lowercased + trimmed question side (a)
 */
function itemKey(item) {
    if (!item) return '';
    if (typeof item === 'string') return item.trim().toLowerCase();
    if (item.a && item.b) return (item.a.trim() + " | " + item.b.trim()).toLowerCase();
    if (item.a) return item.a.trim().toLowerCase();
    return JSON.stringify(item).toLowerCase();
}

/**
 * Normalised comparison for sentence-match CHECK handlers (2026-09-08,
 * "Doris stuck CHECK"). Tile text is interpolated into HTML templates with
 * surrounding whitespace/newlines, so a visually-correct placement can carry
 * invisible characters (indentation, double spaces, &nbsp;) and fail strict
 * equality FOREVER with no error shown. Collapse ALL whitespace runs
 * (incl. non-breaking spaces) to single spaces + trim + lowercase — display
 * text only, never used as a storage key (itemKey stays the canonical key).
 */
function normMatchText(s) {
    if (s === null || s === undefined) return '';
    return String(s).replace(/[\s\u00a0]+/g, ' ').trim().toLowerCase();
}

// Match by the visible prompt and answer, not an invisible row number.
// Among identical prompts, reserve exact placements first and swap only
// unmatched targets. Each authored pair still earns at most one SR result.
function sentenceMatchTargets(pairs, answers) {
    const targets = pairs.map((_, i) => i);
    const prompts = pairs.map(p => p.a.trim().replace(/\s+/g, ' '));
    const expected = pairs.map(p => normMatchText(p.b));
    for (let row = 0; row < pairs.length; row++) {
        const answer = answers[row];
        if (!answer || answer === expected[targets[row]]) continue;
        const other = targets.findIndex((target, i) =>
            prompts[i] === prompts[row] && answer === expected[target] && answers[i] !== answer);
        if (other >= 0) [targets[row], targets[other]] = [targets[other], targets[row]];
    }
    return targets;
}

// 1 in 5 selected items should introduce NEW (never-seen) material, so review
// backlogs can never fully starve forward progress through the book.
const SR_NEW_CONTENT_RATIO = 0.2;
// After this many lifetime lapses an item is treated as a "leech": pure
// repetition isn't working, so it comes back every 2 sessions instead of every
// session (burnout guard). The lapse count is kept in the item state so the
// teacher dashboard can surface these items later.
const SR_LEECH_LAPSES = 4;

// Exact legacy vocabulary labels, retained so renamed items keep their SR history.
const VOCAB_SR_LEGACY_KEYS = Object.freeze({
    "every day": ["everyday"],

    "watch television": ["watch tv"],
    "you - your": ["your"],
    "i - my": ["my"],
    "get - got": ["get got","got"],
    "he - his": ["his"],
    "she - her": ["her"],
    "they - their": ["their"],
    "ride - riding": ["riding"],
    "swim - swimming": ["swimming"],
    "watch - watching": ["watching"],
    "clean - cleaning": ["clean cleaning","cleaning"],
    "play - playing": ["play playing","playing"],
    "paint - painting": ["painting"],
    "do - doing": ["do doing","doing"],
    "eat - eating": ["eat eating","eating"],
    "ride a bike - riding a bike": ["riding a bike"],
    "watch tv - watching tv": ["watching tv"],
    "skateboard - skateboarding": ["skateboarding"],
    "run - running": ["running"],
    "jump - jumping": ["jumping"],
    "smile - smiling": ["smiling"],
    "listen to music - listening to music": ["listening to music"],
    "fish - fishing": ["fishing"],
    "fly - flying": ["flying"],
    "take - taking": ["take taking","taking"],
    "collect - collecting": ["collecting"],
    "i - me": ["me"],
    "dig - digging": ["digging"],
    "wash - washing": ["wash washing"],
    "look - looking": ["look looking"],
    "drink - drinking": ["drink drinking"],
    "sleep - sleeping": ["sleep sleeping"],
    "walk - walking": ["walk walking"],
    "put on - putting on": ["put on putting on"],
    "take off - taking off": ["take off taking off"],
    "drive - driving": ["drive driving"],
    "read - reading": ["read reading"],
    "talk - talking": ["talk talking"],
    "sing - singing": ["sing singing"],
    "go - going": ["going"],
    "get - getting": ["getting"],
    "have - having": ["having"],
    "kick - kicking": ["kicking"],
    "big - bigger than": ["bigger"],
    "clean - cleaner than": ["cleaner"],
    "fat - fatter than": ["fatter"],
    "funny - funnier than": ["funnier"],
    "long - longer than": ["longer"],
    "nice - nicer than": ["nicer"],
    "old - older than": ["older"],
    "pretty - prettier than": ["prettier"],
    "short - shorter than": ["shorter"],
    "small - smaller than": ["smaller"],
    "tall - taller than": ["taller"],
    "thin - thinner than": ["thinner"],
    "young - younger than": ["younger"],
    "good - better than": ["better"],
    "bad - worse than": ["worse"],
    "i - my - mine": ["mine"],
    "you - your - yours": ["yours"],
    "he - his - his": ["his"],
    "she - her - hers": ["hers"],
    "we - our - ours": ["ours"],
    "they - their - theirs": ["theirs"],
    "am - was": ["was"],
    "is - was": ["was"],
    "are - were": ["were"],
    "am not - wasn't": ["wasn't"],
    "isn't - wasn't": ["wasn't"],
    "aren't - weren't": ["weren't"],
    "good - the best": ["the best"],
    "bad - the worst": ["the worst"],
    "big - the biggest": ["biggest"],
    "small - the smallest": ["smallest"],
    "tall - the tallest": ["tallest"],
    "short - the shortest": ["shortest"],
    "fast - the fastest": ["fastest"],
    "slow - the slowest": ["slowest"],
    "bring - brought": ["bring brought"],
    "do - did": ["do did"],
    "drink - drank": ["drink drank"],
    "eat - ate": ["eat ate"],
    "go - went": ["go went"],
    "have - had": ["have had"],
    "make - made": ["make made"],
    "put - put": ["put","put put"],
    "see - saw": ["see saw"],
    "boil - boiled": ["boil boiled"],
    "cook - cooked": ["cook cooked"],
    "cut - cut": ["cut","cut cut"],
    "fry - fried": ["fry fried"],
    "carry - carried": ["carry carried"],
    "drop - dropped": ["drop dropped"],
    "wash - washed": ["wash washed"],
    "cry - cried": ["cry cried"],
    "dance - danced": ["dance danced"],
    "help - helped": ["help helped"],
    "like - liked": ["like liked"],
    "look - looked": ["look looked"],
    "play - played": ["play played"],
    "start - started": ["start started"],
    "stop - stopped": ["stop stopped"],
    "smile - smiled": ["smile smiled"],
    "clap - clapped": ["clap clapped"],
    "invite - invited": ["invite invited"],
    "laugh - laughed": ["laugh laughed"],
    "buy - bought": ["buy bought"],
    "choose - chose": ["choose chose"],
    "drive - drove": ["drive drove"],
    "find - found": ["find found"],
    "give - gave": ["give gave"],
    "hide - hid": ["hide hid"],
    "lose - lost": ["lose lost"],
    "ride - rode": ["ride rode"],
    "sit - sat": ["sit sat"],
    "sleep - slept": ["sleep slept"],
    "stand - stood": ["stand stood"],
    "tell - told": ["tell told"],
    "take - took": ["take took"],
    "wear - wore": ["wear wore"],
    "draw - drew": ["draw drew"],
    "feed - fed": ["feed fed"],
    "catch - caught": ["catch caught"],
    "come - came": ["come came"],
    "afraid - more afraid than": ["afraid - more afraid"],
    "boring - more boring than": ["boring - more boring"],
    "dangerous - more dangerous than": ["dangerous - more dangerous","more dangerous"],
    "difficult - more difficult than": ["difficult - more difficult"],
    "exciting - more exciting than": ["exciting - more exciting"],
    "frightened - more frightened than": ["frightened - more frightened"],
    "interesting - more interesting than": ["interesting - more interesting"],
    "surprised - more surprised than": ["surprised - more surprised"],
    "tired - more tired than": ["tired - more tired"],
    "beautiful - more beautiful than": ["beautiful - more beautiful","more beautiful"],
    "famous - more famous than": ["famous - more famous"],
    "can - could": ["could"],
    "can't - couldn't": ["couldn't"],
    "build - built": ["build built"],
    "grow up - grew up": ["grow up grew up"],
    "teach - taught": ["teach taught"],
    "write - wrote": ["write wrote"],
    "strong - stronger than": ["stronger"],
    "strong - the strongest": ["strongest"],
    "fast - faster than": ["faster"],
    "dangerous - the most dangerous": ["most dangerous"],
    "beautiful - the most beautiful": ["most beautiful"],
    "well - better than": ["better"],
    "badly - worse than": ["worse"],
    "quickly - more quickly than": ["more quickly"],
    "slowly - more slowly than": ["more slowly"],
    "carefully - more carefully than": ["more carefully"],
    "paint - painted": ["painted"],
    "sail - sailing": ["sailing"],
    "windsurf - windsurfing": ["windsurfing"],
    "arrive - arrived": ["arrive arrived"],
    "ask - asked": ["ask asked"],
    "decide - decided": ["decide decided"],
    "hate - hated": ["hate hated"],
    "live - lived": ["live lived"],
    "love - loved": ["love loved"],
    "move - moved": ["move moved"],
    "phone - phoned": ["phone phoned"],
    "stay - stayed": ["stay stayed"],
    "study - studied": ["study studied"],
    "tidy - tidied": ["tidy tidied"],
    "visit - visited": ["visit visited"],
    "want - wanted": ["want wanted"],
    "watch - watched": ["watch watched"],
    "work - worked": ["work worked"],
    "become - became": ["become became"],
    "feel - felt": ["feel felt"],
    "fly - flew": ["fly flew"],
    "know - knew": ["know knew"],
    "leave - left": ["leave left"],
    "meet - met": ["meet met"],
    "read - read": ["read"],
    "run - ran": ["run ran"],
    "say - said": ["say said"],
    "send - sent": ["send sent"],
    "speak - spoke": ["speak spoke"],
    "think - thought": ["think thought"],
    "win - won": ["win won"],
});

// Exact corrected sentence and match keys from the content audit.
const EXERCISE_SR_LEGACY_KEYS = Object.freeze({
    // Content audit: corrected exact exercise text and punctuation; retain historical SR.
    "are elephants' noses long? | yes, they are.": ["are elephants noses long? | yes, they are."],
    "are they playing tennis or football? | they're playing tennis.": ["what are they doing? | they're playing tennis."],
    "can i borrow your bike? | no, sorry, i need my bike.": ["can i borrow your bike? | no, sorry, i need it."],
    "can i borrow your phone? | no way. i need my phone.": ["can i borrow your phone? | no way."],
    "can you give me some advice? | yes, of course. what do you need advice about?": ["can you give me some advice? | yes, of course."],
    "can you lend me a hand? | sure, i can lend you a hand.": ["can you lend me a hand? | sure, what is it?"],
    "do you have to make your bed every day? | yes, i do. my parents are very strict.": ["do you have to make your bed everyday? | yes, i do. my parents are very strict."],
    "do you have to vacuum the floor every day?": ["do you have to vacuum the floor everyday?"],
    "do you like scary films? | no, i don't. i'm frightened of scary films!": ["do you like scary films? | no, i don't, i'm frightened of them!"],
    "i listen to music every day.": ["i listen to music everyday."],
    "if you want to be a cook, you should practise cooking every day.": ["if you want to be a cook, you should practise cooking everyday."],
    "if you want to be a cook, | you should practise cooking every day.": ["if you want to be a cook, | you should practise cooking everyday."],
    "is jenny taller than you? | yes, she's taller than me.": ["is jenny taller than you? | yes, she is."],
    "is she as fast as her sister? | no, she isn't as fast as her sister.": ["is she as fast as her sister? | no, she isn't."],
    "is she cleaning her feet? | no, she isn't cleaning her feet.": ["is she cleaning her feet? | no, she isn't."],
    "is she swimming? | yes, she's swimming.": ["is she swimming? | yes, she is."],
    "is the bag on the desk? | yes, the bag is on the desk.": ["where's the bag? | the bag is on the desk."],
    "is the spider small? | yes, it is.": ["is the spider small? | yes, it is.."],
    "my brother is my grandma and grandpa's | grandson.": ["my brother is | my grandma and grandpa's grandson."],
    "my brother is my mum and dad's | son.": ["my brother is | my mum and dad's son."],
    "my dad writes emails every day.": ["my dad writes emails everyday."],
    "my sister is my grandma and grandpa's | granddaughter.": ["my sister is | my grandma and grandpa's granddaughter."],
    "my sister is my mum and dad's | daughter.": ["my sister is | my mum and dad's daughter."],
    "she does | her homework every day.": ["she does | her homework everyday."],
    "she is one of the most famous film stars.": ["she is one of the most famous film star."],
    "they go shopping every day.": ["they go shopping everyday."],
    "what are they doing in the water? | they're swimming.": ["what are they doing? | they're swimming."],
    "where's the clock? | the clock is behind the sofa.": ["where's the clock? | it's behind the sofa."],
    "where's the rug? | the rug is on the floor, next to the door.": ["where's the rug? | it's on the floor, next to the door."],
    "where's the sofa? | the sofa is between the armchairs.": ["where's the sofa? | it's between the armchairs."],
    "will you let me use your mobile? | yeah, sure. here's my mobile.": ["will you let me use your mobile? | yeah, sure."],
});

// Corrected keys whose old text is no longer authored can also accept results
// from a pre-update resumed Study. Do not redirect the old bag question: the
// exact original pair still occurs deliberately in PU1 starter page 8.
const RETIRED_EXERCISE_SR_KEYS = Object.freeze(Object.fromEntries(
    [['everyday', 'every day'], ...Object.entries(EXERCISE_SR_LEGACY_KEYS)
        .flatMap(([canonical, legacy]) => legacy
            .filter(key => key !== "where's the bag? | the bag is on the desk.")
            .map(key => [key, canonical]))]
));

function canonicalExerciseSRKey(key) {
    return Object.prototype.hasOwnProperty.call(RETIRED_EXERCISE_SR_KEYS, key)
        ? RETIRED_EXERCISE_SR_KEYS[key] : key;
}

// Latest session wins. A canonical record wins ties so a new answer cannot be
// shadowed by an old alias during another practice run on the same SR day.
// If only legacy labels tie, prefer their failure over hiding a missed item.
function getVocabSRRecord(bucket, key) {
    key = canonicalExerciseSRKey(key);
    const aliases = Object.prototype.hasOwnProperty.call(VOCAB_SR_LEGACY_KEYS, key)
        ? VOCAB_SR_LEGACY_KEYS[key]
        : Object.prototype.hasOwnProperty.call(EXERCISE_SR_LEGACY_KEYS, key)
            ? EXERCISE_SR_LEGACY_KEYS[key] : [];
    if (!aliases.length) return bucket && bucket[key];
    const keys = [key, ...aliases];
    const records = keys.map(k => ({ key: k, value: bucket && bucket[k] }))
        .filter(r => r.value && typeof r.value === 'object');
    if (!records.length) return undefined;
    const session = r => Number.isFinite(r.value.lastSession) ? r.value.lastSession : -1;
    records.sort((a, b) => session(b) - session(a)
        || Number(b.key === key) - Number(a.key === key)
        || Number(b.value.lastResult === 'failure') - Number(a.value.lastResult === 'failure')
        || a.key.localeCompare(b.key));
    const result = { ...records[0].value };
    // Never sum lapses: two old labels may describe the same failed attempt.
    result.lapses = Math.max(0, ...records.map(r => Number(r.value.lapses) || 0));
    if (result.lastResult === 'failure') {
        result.priorInterval = Math.max(0, ...records.map(r => Math.max(
            Number(r.value.priorInterval) || 0,
            r.value.lastResult === 'success' ? Number(r.value.interval) || 0 : 0
        )));
    }
    return result;
}

/**
 * Priority groups (lower = higher priority):
 *   0  failed during THIS game session (in-memory inSessionFailures set)
 *   1  failed last session (lastResult='failure', due this session or overdue)
 *   2  succeeded before, now due/overdue (lastResult='success', dueAfterSession <= currentSession)
 *   3  never seen (no SR state)
 *   4  in cooldown — EXCLUDED from selection (dueAfterSession > currentSession)
 *   5  succeeded THIS session — sorts LAST, served only when nothing else remains
 *      (absolute fallback so game-mode pickers never return an empty result)
 *
 * @param {string} key            normalised item key
 * @param {Object} srTypeState    the per-type sub-object (e.g. srState.vocab)
 * @param {number} currentSession current session index
 * @param {Set}   [inSessionFailures] keys failed earlier in this game session
 * @param {Set}   [inSessionSuccesses] keys succeeded earlier in this game session
 * @returns {{ group: number, dueAfterSession: number|null }}
 */
function getSRPriority(key, srTypeState, currentSession, inSessionFailures, inSessionSuccesses) {
    key = canonicalExerciseSRKey(key);
    const correctedAliases = Object.prototype.hasOwnProperty.call(EXERCISE_SR_LEGACY_KEYS, key)
        ? EXERCISE_SR_LEGACY_KEYS[key] : [];
    const correctedKeys = [key, ...correctedAliases,
        ...(key === 'every day' ? ['everyday'] : [])].filter(candidate =>
        candidate === key || canonicalExerciseSRKey(candidate) === key);
    if (inSessionFailures && correctedKeys.some(key => inSessionFailures.has(key))) {
        return { group: 0, dueAfterSession: null };
    }

    if (inSessionSuccesses && correctedKeys.some(key => inSessionSuccesses.has(key))) {
        return { group: 5, dueAfterSession: null };
    }

    const entry = getVocabSRRecord(srTypeState, key);
    if (!entry) {
        return { group: 3, dueAfterSession: null };
    }

    const { dueAfterSession, lastResult } = entry;

    if (dueAfterSession > currentSession) {
        return { group: 4, dueAfterSession };        // in cooldown
    }

    return {
        group: lastResult === 'failure' ? 1 : 2,
        dueAfterSession
    };
}

/** Fisher-Yates shuffle (in-place, returns array). */
function shuffleArray(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

/**
 * Annotates a pool of { item, key, pageAbsIndex } entries with priority,
 * filters out cooldown items (group 4), and returns a sorted copy.
 *
 * Within group 2: sorted by dueAfterSession DESC ("closeness" = most recently due
 *                 first), with random tie-breaking so equally-due items rotate
 *                 between sessions instead of the same subset always winning.
 * Within group 3: sorted by ascending page distance from activePageIndex.
 * Groups 0 and 1: randomly shuffled within the group.
 *
 * Items already succeeded THIS session (inSessionSuccesses, group 5) sort LAST:
 * a first-attempt success is never re-prompted while any other material exists,
 * but remains available as an absolute fallback (empty pools crash minigames).
 */
function sortPoolBySR(pool, srTypeState, currentSession, activePageIndex, inSessionFailures, inSessionSuccesses) {
    const annotated = pool.map(entry => ({
        ...entry,
        priority: getSRPriority(entry.key, srTypeState, currentSession, inSessionFailures, inSessionSuccesses)
    }));
    // Cooldown items (group 4) are dropped from the pickable order BUT kept on
    // sorted._cooldown so pickWithNewQuota can serve the least-overdue ones as
    // a floor when everything else is exhausted (2026-09-08 "Doris
    // all-cooldown": without this, a long-term successful student gets NULL
    // pools and dead sessions). Never mutate the caller's array.
    const cooldown = annotated.filter(e => e.priority.group === 4);
    const pickable = annotated.filter(e => e.priority.group !== 4);

    const g0 = pickable.filter(e => e.priority.group === 0);
    const g1 = pickable.filter(e => e.priority.group === 1);
    const g2 = pickable.filter(e => e.priority.group === 2);
    const g3 = pickable.filter(e => e.priority.group === 3);
    const g5 = pickable.filter(e => e.priority.group === 5);

    shuffleArray(g0);
    shuffleArray(g1);
    shuffleArray(g5);
    g2.forEach(e => { e._tieBreak = Math.random(); });
    g2.sort((a, b) =>
        ((b.priority.dueAfterSession || 0) - (a.priority.dueAfterSession || 0)) ||
        (b._tieBreak - a._tieBreak)
    );
    
    // Group 3: Weighted random based on page distance
    g3.forEach(e => {
        const distance = Math.abs(e.pageAbsIndex - activePageIndex);
        // w = 0.2^distance -> ~90% chance for distance 0 to beat distance 1
        const weight = Math.pow(0.2, distance);
        e._randomScore = Math.random() * weight;
    });
    g3.sort((a, b) => b._randomScore - a._randomScore);

    const ordered = [...g0, ...g1, ...g2, ...g3, ...g5];
    ordered._cooldown = cooldown; // floor for pickWithNewQuota (see above)
    return ordered;
}

/**
 * Picks `count` entries from a sortPoolBySR() result while reserving ~1 in 5
 * slots (SR_NEW_CONTENT_RATIO) for NEW items (group 3), so heavy review
 * backlogs can't fully starve new content.
 *
 *   - Group 0 (failed this session) always claims its slots first.
 *   - Remaining slots split review (groups 1-2) vs new (group 3); a fractional
 *     new-slot becomes a probability (a single game-mode pick is new 20% of
 *     the time when both pools are non-empty).
 *   - Either side backfills the other when short; group 5 is the last resort.
 *
 * @param {Array}  sorted  annotated entries from sortPoolBySR()
 * @param {number} count
 * @returns {Array} picked entries (still annotated)
 */
function pickWithNewQuota(sorted, count) {
    if (sorted.length <= count) return sorted.slice(0, count);

    const g0 = [], review = [], fresh = [], fallback = [];
    sorted.forEach(e => {
        const g = e.priority.group;
        if (g === 0) g0.push(e);
        else if (g === 1 || g === 2) review.push(e);
        else if (g === 3) fresh.push(e);
        else fallback.push(e);   // group 5
    });
    const picked = g0.slice(0, count);
    const remaining = count - picked.length;
    if (remaining <= 0) return picked;

    const exactNew = remaining * SR_NEW_CONTENT_RATIO;
    let newSlots = Math.floor(exactNew);
    if (Math.random() < exactNew - newSlots) newSlots++;
    newSlots = Math.min(newSlots, fresh.length);

    const reviewSlots = remaining - newSlots;
    picked.push(...review.slice(0, reviewSlots));
    picked.push(...fresh.slice(0, newSlots));

    // Backfill when either pool ran short (then group-5 absolute fallback).
    const backfill = [...review.slice(reviewSlots), ...fresh.slice(newSlots), ...fallback];
    for (const e of backfill) {
        if (picked.length >= count) break;
        picked.push(e);
    }
    // COOLDOWN FLOOR (2026-09-08, "Doris all-cooldown"): a long-term successful
    // student can have EVERYTHING on cooldown (group 4, dropped by sortPoolBySR
    // before pickWithNewQuota ever sees it — see below). Practice beats a dead
    // session: serve the least-overdue cooldown items rather than starving the
    // round. Callers pass the dropped entries via sorted._cooldown.
    if (picked.length < count && sorted._cooldown && sorted._cooldown.length > 0) {
        const rest = sorted._cooldown.slice().sort((a, b) =>
            (a.priority.dueAfterSession || 0) - (b.priority.dueAfterSession || 0));
        for (const e of rest) {
            if (picked.length >= count) break;
            picked.push(e);
        }
    }
    return picked.slice(0, count);
}

/**
 * Selects `count` items from a flat candidate pool using SR priority.
 *
 * @param {Array}  pool            [{ item, key, pageAbsIndex }, ...]
 * @param {number} count           how many items to return
 * @param {Object} srTypeState     e.g. authActiveUser.srState.vocab
 * @param {number} currentSession
 * @param {number} activePageIndex for page-proximity tie-breaking among unseen items
 * @param {Set}   [inSessionFailures]
 * @param {Set}   [inSessionSuccesses]
 * @param {string} [avoidKey]       last-served key — skipped for this pick when an
 *                                  alternative exists (1-selection repeat delay)
 * @returns {Array} raw item values (strings or pair objects)
 */
function selectItemsSR(pool, count, srTypeState, currentSession, activePageIndex, inSessionFailures, inSessionSuccesses, avoidKey) {
    if (!pool || pool.length === 0) return [];
    let sorted = sortPoolBySR(pool, srTypeState, currentSession, activePageIndex, inSessionFailures, inSessionSuccesses);
    if (avoidKey && sorted.length > 1) {
        const filtered = sorted.filter(e => e.key !== avoidKey);
        if (filtered.length > 0) sorted = filtered;
    }
    return pickWithNewQuota(sorted, count).map(e => e.item);
}

/**
 * Selects `count` sentence pairs from the highest-priority page.
 * Used for Round E sub-rounds and the game-mode sentence match minigame.
 *
 * Page priority = lowest priority group among that page's available items.
 * Tie-break: most items in the winning group → page proximity.
 *
 * @param {Array}  pagesWithItems  [{ pageAbsIndex, items: [{ item, key, pageAbsIndex }] }, ...]
 * @param {number} count           pairs to select (typically 3)
 * @param {Object} srTypeState     e.g. authActiveUser.srState.sentencePairs
 * @param {number} currentSession
 * @param {number} activePageIndex
 * @param {Set}   [excludePageIndices]  pages already used (E1/E2/E3 uniqueness)
 * @param {Set}   [inSessionFailures]
 * @param {Set}   [inSessionSuccesses]
 * @returns {{ pageAbsIndex: number, items: Array }|null}
 */
function selectSamePageSR(pagesWithItems, count, srTypeState, currentSession, activePageIndex, excludePageIndices, inSessionFailures, inSessionSuccesses) {
    const eligible = pagesWithItems.filter(
        p => !excludePageIndices || !excludePageIndices.has(p.pageAbsIndex)
    );
    if (eligible.length === 0) return null;

    const scored = eligible.map(p => {
        const sorted = sortPoolBySR(p.items, srTypeState, currentSession, activePageIndex, inSessionFailures, inSessionSuccesses);
        const bestGroup = sorted.length > 0 ? sorted[0].priority.group : 6;
        const bestGroupCount = sorted.filter(e => e.priority.group === bestGroup).length;
        const proximity = 1 / (Math.abs(p.pageAbsIndex - activePageIndex) + 1);
        
        let randomScore = 0;
        if (bestGroup === 3) {
            const distance = Math.abs(p.pageAbsIndex - activePageIndex);
            const weight = Math.pow(0.2, distance);
            randomScore = Math.random() * weight;
        }
        
        return { page: p, sorted, bestGroup, bestGroupCount, proximity, randomScore };
    });

    scored.sort((a, b) => {
        if (a.bestGroup !== b.bestGroup) return a.bestGroup - b.bestGroup;
        if (a.bestGroup === 3) return b.randomScore - a.randomScore;
        if (a.bestGroupCount !== b.bestGroupCount) return b.bestGroupCount - a.bestGroupCount;
        return b.proximity - a.proximity;
    });

    const winner = scored[0];
    return {
        pageAbsIndex: winner.page.pageAbsIndex,
        items: pickWithNewQuota(winner.sorted, count).map(e => e.item)
    };
}

/**
 * Computes the updated srState after a session ends.
 *
 * Rules:
 *   first attempt success → consecutive success doubles the interval; recovering
 *                           from a failure resumes at max(2, priorInterval / 2)
 *                           (soft reset — one lapse doesn't erase months of
 *                           history); otherwise interval = 2.
 *   failure               → interval = 1 (due next session); the pre-failure
 *                           interval is preserved as priorInterval and the
 *                           lifetime lapse counter increments. Items with
 *                           SR_LEECH_LAPSES+ lapses get interval 2 instead
 *                           (leech guard — see constant above).
 *
 * @param {Object} srState        full SR state { vocab:{}, sentences:{}, sentencePairs:{} }
 * @param {Array}  sessionResults [{ type:'vocab'|'sentences'|'sentencePairs', key, firstAttempt:bool }, ...]
 * @param {number} currentSession session index that just completed
 * @returns {Object} new srState (does not mutate input)
 */
/**
 * Extracts the per-session delta from a full post-update SR state.
 * Several runs can share a counter. updateSRStateForSession copies the
 * buckets and creates a fresh record for each changed outcome, leaving
 * unrelated records and previously scored attempts at the same identity.
 * Shipping just those keeps the completion packet at a few KB no matter how
 * large the student's history grows (2026-09-16, "poisoned account": a 65KB
 * full-state packet exceeds Chromium's ~64KB keepalive cap and EVERY flush
 * fails with Failed to fetch — including small in-session ones once the
 * pending SR rides along).
 *
 * @param {Object} fullState full SR state after updateSRStateForSession
 * @param {number} currentSession session index just completed
 * @param {Object} [prior] input to updateSRStateForSession for the current run
 * @returns {Object} { vocab:{}, sentences:{}, sentencePairs:{} } with only touched entries
 */
function extractSRDelta(fullState, currentSession, prior) {
    const delta = { vocab: {}, sentences: {}, sentencePairs: {} };
    for (const type of ['vocab', 'sentences', 'sentencePairs']) {
        const bucket = (fullState || {})[type] || {};
        for (const key of Object.keys(bucket)) {
            if (bucket[key] && bucket[key].lastSession === currentSession && bucket[key] !== prior?.[type]?.[key]) {
                delta[type][key] = bucket[key];
            }
        }
    }
    return delta;
}

/**
 * Merges an SR delta onto a stored full state (server side). Entries in the
 * delta overwrite by key; everything else is preserved. Returns a NEW object.
 *
 * @param {Object} stored full SR state on the doc (may be missing buckets)
 * @param {Object} delta sparse update { vocab:{}, sentences:{}, sentencePairs:{} }
 * @returns {Object} merged full state
 */
function mergeSRDelta(stored, delta) {
    const out = {
        vocab: Object.assign({}, (stored || {}).vocab || {}),
        sentences: Object.assign({}, (stored || {}).sentences || {}),
        sentencePairs: Object.assign({}, (stored || {}).sentencePairs || {})
    };
    for (const type of ['vocab', 'sentences', 'sentencePairs']) {
        const bucket = (delta || {})[type] || {};
        for (const key of Object.keys(bucket)) {
            out[type][key] = bucket[key];
        }
    }
    return out;
}

/**
 * Full per-session SR update (see docstring above updateSRStateForSession
 * in git history).
 */
function updateSRStateForSession(srState, sessionResults, currentSession, studyRunId = null) {
    const newState = {
        vocab: Object.assign({}, (srState || {}).vocab || {}),
        sentences: Object.assign({}, (srState || {}).sentences || {}),
        sentencePairs: Object.assign({}, (srState || {}).sentencePairs || {})
    };

    (sessionResults || []).forEach(({ type, key, firstAttempt }) => {
        if (!type || !key || !newState[type]) return;
        key = canonicalExerciseSRKey(key);

        const existing = getVocabSRRecord(newState[type], key);

        // A resumed Study keeps its first-check outcome, including an earlier partial exit.
        if (studyRunId && existing && existing.lastStudyRunId === studyRunId) return;
        const studyMarker = studyRunId || existing && existing.lastStudyRunId;
        if (firstAttempt) {
            const prevResult = existing && existing.lastResult;
            const prevInterval = existing && existing.interval || 0;
            let newInterval;
            if (prevResult === 'success' && prevInterval >= 2) {
                // Consecutive successes double the interval
                newInterval = prevInterval * 2;
            } else if (prevResult === 'failure' && existing && existing.priorInterval) {
                // Soft reset: recovering from a lapse resumes at half the
                // pre-failure interval instead of restarting from scratch.
                newInterval = Math.max(2, Math.floor(existing.priorInterval / 2));
            } else {
                newInterval = 2;
            }
            newState[type][key] = {
                ...(studyMarker ? { lastStudyRunId: studyMarker } : {}),
                interval: newInterval,
                dueAfterSession: currentSession + newInterval,
                lastSession: currentSession,
                lastResult: 'success',
                lapses: (existing && existing.lapses) || 0
            };
        } else {
            const lapses = ((existing && existing.lapses) || 0) + 1;
            // Remember the best interval held before this failure chain so a
            // later success can resume at half of it (soft reset).
            const priorInterval = Math.max(
                (existing && existing.lastResult === 'success' && existing.interval) || 0,
                (existing && existing.priorInterval) || 0
            );
            // Failure: due next session — except leeches (see SR_LEECH_LAPSES),
            // which come back every 2 sessions to avoid burnout.
            const interval = lapses >= SR_LEECH_LAPSES ? 2 : 1;
            newState[type][key] = {
                ...(studyMarker ? { lastStudyRunId: studyMarker } : {}),
                interval: interval,
                dueAfterSession: currentSession + interval,
                lastSession: currentSession,
                lastResult: 'failure',
                lapses: lapses,
                priorInterval: priorInterval
            };
        }
    });

    return newState;
}
