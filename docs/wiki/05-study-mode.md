## PU1 Unit 6 p.71 grammar preview

Five tap-to-listen bilingual posters cover there is/are, some/any, singular and plural questions with short answers, and there/they're/their. The existing page 71 curriculum is unchanged. Start Study selects only page 71's assigned items and records completion against this preview, not the student's regular placement. Use the local synthetic student fixture on port 7623 for review.

## Act3 Unit 3 page 20 counting preview

Page 20 introduces five illustrated vocabulary items and twelve translated
counting sentence scrambles with the existing teacher recording path. The four
posters use the ordinary tap-to-listen reader and distinct dialogue voices.
The catalog entry explicitly selects five words and five sentences from page 20
for both current-page and detached assigned preview Study; normal Study retains
its existing spaced-review selection. Run node scripts/serve-act3-u3-p20-local.cjs
for a loopback-only fixture with synthetic data.

## Act3 vocabulary and sentence audio

Act3 Units 1–2 use book-specific Chinese glosses and illustrations where defined.
Other vocabulary uses the shared lookup. In Round E, Act3 plays the bundled
teacher-voice clone of the exact sentence before falling back to standard TTS.
Current-page prefetch uses the same Act3 asset paths as playback.

## PU3 Unit 4: adverbs and past simple

Page 47 is the illustrated adverbs-of-manner preview. It opens the standard listening reader with four approved posters, and then starts normal Study with five eligible words and five non-spelling exercises. The posters do not add drills to the curriculum.

The paired pages 48–49 use assignment key 48 for past-simple verb pairs and comparative adverbs. Page 54 retains the Movers review vocabulary and sentences, and the nature vocabulary already introduced on page 45 is not repeated there. The migrated Missing Words and Find and Fix boards retain page 54 in their spaced-review keys, including unchanged F10 and F15.

Run the local-only fixture with `node scripts/serve-pu3-p47-local.cjs`; the fixture uses a synthetic page-47 student and makes no live classroom API requests.

## Act3 Unit 1 page 3 vocabulary and grammar preview

The page 3 assignment opens the five illustrated vocabulary and dialogue
sheets in the shared tap-to-listen reader. Tapping words, examples, and speakers
plays cached British English clips with Chinese captions. Vocabulary uses Youdao.
Sentences and dialogue use Fish Audio Free, with a pinned voice for each
speaking character. Starting Study from the
preview uses the existing five Act3 rounds and spaced-repetition selection.
The preview completion marker is issued after five vocabulary items and five
sentence scrambles in that session. Publishing must verify assignment and
completion persistence against the candidate API.

## Act3 Unit 1 page 4 vocabulary and grammar preview

The page 4 assignment opens three sheets for town places and “next to”.
The reader uses British Youdao word audio and the same Fish Audio character
voices as page 3. The existing Act3 Study flow records preview completion.

## Act3 Unit 1 page 5 vocabulary and grammar preview

The page 5 assignment opens four illustrated jobs vocabulary sheets and one
dialogue sheet. Tapping a speech bubble plays its turn, and tapping the scene
plays the full exchange. The reader uses the page 3 voice cast, British Youdao
for isolated vocabulary, and the existing Act3 Study completion flow.

## Act3 Unit 1 page 6 vocabulary and grammar preview

The page 6 assignment opens three vocabulary sheets and two illustrated
dialogue sheets contrasting where someone is going with who they will see.
The reader uses British Youdao word audio, the established Fish Audio
character voices, and the existing Act3 Study completion flow.

## Act3 Unit 2 page 11 vocabulary and grammar preview

This assignment opens three illustrated sheets on school vocabulary and
my / our. The tap-to-listen reader uses British Youdao for vocabulary and Fish
Audio Free for sentences, with a distinct British teacher voice for the last
library conversation. Start Study follows the existing Act3 flow.

## Phonics 1 local candidate (19 November 2026)

`Phonics1` Unit 1 pages 1–4 assign A a, B b, C c, and D d through the normal teacher selector. Their registered readers use the teacher’s recordings and open before the corresponding Study. `phonics_study.js` renders the approved four-word A–D flow inside the full app’s Study overlay, using its speech gate, handwriting round, sounds, theme control, analytics queue, session credit, and recovery. Letters follow the selected words and have no SR entries. Only first-presentation word outcomes in phonics Round C update `phonics1:word:<word>` keys. The remaining word pool advances when fewer than four words are eligible, with the next preview required before Study or games. At the final authored page, cooldown entries fill a short pool.

The recovery snapshot stores phonics state inside the existing bounded `state` object. Internal round IDs use the existing A/C/E/D identifiers to preserve the API contract. New four-word/four-exercise completion markers are registered in the shared note catalog. Local review uses the hosted preview/test API. Publishing must verify these catalog markers, SR, credit, recovery, and assignment updates against the candidate API. This section documents a local candidate.

## PU1 Unit 5 page 59 grammar preview (5 November 2026)

`pu1-u5-p59` opens `pu1_u5_p59_notes.html` for assigned page-59 students. The
three approved ownership infographics use original Leo/Mia characters, with 37
bundled British English word/sentence clips, tap-to-listen, replay, slow playback,
zoom and the shared optional pronunciation controls. Original illustrations must
not reuse Friendly Farm character names. Words use Youdao type 1 and sentences
use Sound of Text en-GB; provenance is recorded beside the assets.

The existing grammar Study selects five of the seven page-59 vocabulary entries
and five existing page-59 non-spelling boards. Completion earns one normal Study
credit and normal SR outcomes, persists the version-1 completion marker and
unlocks review. Curriculum, exercise content, SR keys and recovery are unchanged.
The browser and isolated preview API register the same catalog entry.

## Three-lesson production release (5 November 2026)

Production includes PU1 U5 p59, PU3 U3 p35 and PU3 U8 p97 with the same approved
artwork, audio, page-scoped five-word/five-exercise Study and saved review access.
PU1 U5 p59 includes its existing preview bank of eight missing-word and ten
find-and-fix boards; other preview-only PU1 curriculum is not part of this release.
PU3 Unit 3 uses assignment pages 31/33/35/36, with old page-40 placements and
typed SR identities preserved. Its p35 reader uses the optimized WebP/MP3 assets,
lazy audio packs and persistent mirror-aware AssetCache. The browser/server note
catalogs ship together; existing production API, speech and recovery gates remain
enabled. No student-record migration is needed.

## PU3 Unit 3 page 35 preview (5 November 2026)

`pu3-u3-p35` assigns the six approved pp.34–35 vocabulary/grammar infographics to
app page 35. Its shared reader includes 53 bundled British English audio clips,
tap-to-listen, replay, slow playback, zoom and optional existing pronunciation
practice. The vocabulary clips use Youdao type 1 and sentences use Sound of Text
en-GB; source metadata stays with the assets. All six images preserve their
original dimensions and fit the existing WebP lesson budget.

The media loading follow-up reduces six WebP images from 1,452,186 to 1,053,602
bytes at unchanged dimensions and the 53 mono MP3s from 873,455 to 377,133 bytes.
The initial media is one image and one audio pack (184,351 bytes), replacing the
1,371,012-byte first-image/base64-bundle download. AssetCache provides persistent
mirror/origin-backed media; later pages warm on approach. Study and completion
versions remain unchanged, so students do not repeat an already completed intro.

The existing intro/Study/library flow selects five words and five non-spelling
boards strictly from the already approved page-35 bank. Normal completion grants
one Study credit, preserves the old page-40 typed SR keys and unlocks the lesson
in the review library. The same version-1 note ID is registered in the isolated
preview API catalog. Production is a separate release.

## PU2 Unit 2 pages 24–25 vocabulary preview

Assign the three-panel preview through page 24. The former page 25 practice is available on page 24, with its existing typed exercise progress keys intact. At login, a stored PU2 Unit 2 page 25 assignment opens page 24 without rewriting the stored assignment. The teacher picker offers page 24 for new assignments.

## PU2 Unit 2 pages 22–23 vocabulary and grammar preview

The catalog entry `pu2-u2-p22` assigns six illustrated vocabulary and
grammar pages to app page 22. The reader uses the existing on-demand WebP
and audio pack loader, with British Youdao terms (Sound of Text fallback)
and Fish Audio examples, titles, and dialogue. The shared preview flow uses the existing page-22
vocabulary and non-spelling bank for Study. The must and mustn’t rule
items move from p.25 to p.22. M19–M21 and F21–F24 retain their p.25 SR
identities. The protective-gear bank stays on p.25.

## PU3 Unit 8 pages 98–99 vocabulary and grammar preview

App page 99 opens the five supplied infographics on town vocabulary and movement
prepositions. The reader uses full-size WebP and five British English audio packs,
loaded by page through the mirror-aware asset cache. Preview Study draws five
words and five exercises from the combined page 99 bank and uses the existing
completion, credit and review flow.

Page 99 combines the former page 98 vocabulary, sentences, pairs and typed boards
with its existing content. Existing page 98 placements open page 99 on login,
and the moved typed boards retain their page 98 SR keys.

## PU3 Unit 8 page 97 grammar preview

The preview catalog registers `pu3-u8-p97` at PU3 Unit 8 page 97 and opens
`pu3_u8_p97_notes.html` for an assigned student. The approved bilingual infographic
has bundled British English tap audio and the shared optional pronunciation controls.
Its normal grammar Study uses five of the seven existing page-97 phrases and five
existing page-97 non-spelling boards. Completion earns the normal Study credit and
normal SR outcomes, unlocks review, and uses the existing recovery/completion flow.
No curriculum placement or SR keys change. Frontend and API share the catalog.

## Speech preparation

Study entry and restoration start the optional speech model in the background. Study exercises can run while the model prepares.

## Think Starter Unit 4 page 44 production

Think0 Unit 4 page 44 uses the normal preview catalog and opens automatically for an assigned student until its 25-item recognition and six-paragraph Study session is complete. Completion unlocks the standard notes library. It uses the shared adaptive speech controls on each vocabulary item and article sentence. Study completion earns a normal Study credit and does not update SR. The reader loads images in small grouped packs and audio in two packs. Regular Think0 Unit 4 content is assigned to pages 40, 41, 43 and 44. Page 45 is no longer offered for new assignments. Existing page-45 assignments and resumable sessions retain an internal review boundary and are not automatically rewritten.

## PU1 page 85 production release (3 November 2026)

PU1 Unit 7 page 85 opens the approved three-page present continuous reader with tap audio and optional pronunciation. Study selects five vocabulary items and five non-spelling boards from the moved page content, including the twenty authored boards. Former page 84 placements resolve to page 85 and the typed board SR keys retain their page 84 identity.

# Study Mode (UI Rounds A–D + Match; internal functions A/C/D/E/F)

Production 2 November: approved Study/Gomoku/UNO recovery and adaptive speech are enabled. See [Speech](08-speech.md) and [Deployment](13-deployment.md) for scope and storage isolation.

Production 2026-10-28d promotes the teacher-tested optional speech flow. Round E passes its completed sentence tiles to SpeechUI: each microphone attempt resets them purple, then clearly heard words become green. No repeated sentence prompt or word-feedback row; learners may retry or Continue, including uncertain/technical outcomes. Unscramble SR is earned before speech and never duplicated. See Speech Recognition for the shared flow.


Temporary remote diagnostics (2026-10-23): optional `ClientDiagnostics` hooks
record word/letter/target/validation/accept/reject/skip transitions, including
neural-worker load failures and prediction timeouts. Hooks are inert for accounts
without a server-enabled trial; no ink or learner interaction is added. See
[Telemetry](14-telemetry.md) for isolation, retention, upload budgets and removal.

## Handwriting local recognition (production 2026-10-23f)

Production promotes the reviewed handwriting flow from preview without changing
curriculum, API routing, capture enablement or research-container configuration.
Existing capture still stores judged successes/failures, including partial words
on skip/exit, stamped engine 2. Collection retains its server window and daily cap.

23 October final adjustment (2026-10-23e): guides start hidden for every letter.
Two nontrivial unsuccessful writing attempts automatically show the outline.
There is no guide button. The internal guide helper respects the effort gate.
An attempt must have at least HW_MIN_INK raw pixels and a stroke extending more
than six normalized units, so taps/dots do not unlock help. This is a simple
input-effort threshold, not an inference of intent or handwriting quality.
All judged attempts remain captured, while the five-attempt reveal safety net
also uses this separate meaningful-attempt counter. Any guide/reveal still marks
the word assisted.

23 October session-skip adjustment (2026-10-23c): skip starts hidden and disabled,
and the handler also blocks it. A meaningful rejected attempt with the guide
actually displayed unlocks skipping for the current word and every later word
in this Study session. Unguided failures, merely displaying a guide, and taps do
not unlock it. New Study/handwriting sessions reset the in-memory flag; no local
storage or cross-student carryover. Each click still skips exactly one word.
The erase controls use self-contained SVG erasers over a single stroke versus a
whole letter, short Chinese captions `一笔`/`全部`, and explicit accessible labels.

Round C/internal D uses a self-hosted worker recognizer warmed during the
preceding scramble round. Its 325KB checked/cached weights and runtime live in
`handwriting_model/`; its README explains development-only results and limits.
Retraining was evaluated, but the earlier checkpoint with revised calibration
performed better. The reserved benchmark remains unscored.

The widget checks after a 160ms pen-lift pause; uncertainty appears after another
540ms while retaining ink. A child can add strokes, freely erase one stroke or
the whole letter, receive guides after two meaningful failures, and use the
exact per-word `跳过这个词的书写` after the session's first guided failure.
Success advances after 140ms and word completion after 450ms. Canvas cap: 230px.
Pointerdown/clear/undo/guide/target/destroy invalidate asynchronous results.
Pointercancel retains ink without grading; pointerup records its final endpoint
even without a move event. Supported coalesced movement samples are retained.
Lowercase i/j require a real upper dot; repeated stems do not count. A plain
capital I is acceptable. é uses a readable e body with optional detached accent
per the reviewed policy; spelling/display keep the accent.

The two-failure automatic guide/five-failure reveal safety net remains, but an unchanged
drawing is not repeatedly judged by timers. Undo silently checks remaining ink
for acceptance without adding failure. Any hint/reveal marks the word assisted
and queues `handwritingAssisted` instead of independent `handwriting`. Skips still
record neither completion nor SR; no handwriting SR success is introduced.
Collection remains separately gated and stamped engine 2; geometry alone cannot
replay neural outcomes or an earlier intermediate fallback pass.

`handwriting_preview.html` exercises the real widget/round with four example
words, in-memory counts, no account/collector/analytics/API scripts, and an offline
worker scoped only to the `handwriting_preview` URL prefix. The main update
worker is unchanged. Physical-device and mainland first-download checks remain.

> **Last verified:** 2026-09-04 · **Part of:** [Classroom-survivors Repo Wiki](README.md)

**Owner files:** `study_mode.js` (1360 lines — the whole subsystem), `index.html` (`#studyModeOverlay`, `#study-game-area`, exit X ~line 327), `style.css` (`.study-*` classes), `sr_engine.js` (content/pair selection helpers called from here), `game.js` (`playTTS`, `goBackFromGameSelection`, the global keydown guard).

Study Mode is the structured practice flow: 5 SR-selected words and 5 SR-selected sentences, drilled through five rounds of increasing production difficulty, plus three sub-rounds of sentence matching. Everything lives in one global `STUDY_STATE` and a set of top-level functions; there is no class.

## New exercise POC (2026-10-13)

`new_exercises_poc.html` is an independent test surface for PU3 Unit 9 page 109.
Every load or New Set action samples two distinct missing-word boards from M1-M6,
then two distinct find/fix boards from F1-F8 in the Study presentation; it then
independently samples the same two-M/two-F pattern for the game presentation.
Eight boards total, one shown at a time. Duplicates are excluded within each
presentation; the same exercise can appear in both presentations.
Its controller/chrome are `new_exercises_poc.js`/`.css`; the curriculum, widget
and styling are shared with the real app through `non_spelling_content.js`,
`non_spelling_widget.js` and `non_spelling_exercises.css`.
It loads the actual production `style.css`, Tailwind, fonts and Font Awesome.
The shells reproduce `index.html`'s `#studyModeOverlay`/`#study-game-area` and
`#grammarGame .minigame-container`; the same widget is mounted into either shell.
Study keys use `.study-letter-btn`, game keys use `.letter-bubble`, and actions
use `.game-btn`. Both themes use the real theme styles and toggle.
The POC defaults to kid-friendly when no theme preference exists, preserving an
explicit saved dark/light choice. New sentence text uses the production exercise
tile weight (700), compact raised answer fields and individual sentence cards.
Static words wrap at word boundaries; short trailing clauses stay grouped to
avoid isolated final words. Find/fix source words use `.study-word-tile` in Study
and `.draggable` in Game. Phone keyboards use two balanced rows when needed;
desktop keyboards remain on one row when space permits. Frozen keys retain their
normal colour, while CLEAR/backspace are secondary controls in the warm theme.
Feedback uses the existing word tiles' green/red gradients, raised edges and
readable white lettering. Correct words have a small check badge; mixed answers
colour individual letters and briefly shake. The compact raised bin has a drawn
lid that opens when a word is selected, a removed-word chip and an undo action.
After CHECK, the bin turns green/red with a check/cross beside its icon, grading
word selection independently from replacement spelling. A correctly selected
mistake stays neutral, is crossed out, then slides into the open bin; the lid
closes with a small bounce. The 850ms animation ends before Study auto-advance,
and reduced-motion mode removes the word immediately. A wrongly selected word
stays visible beside the red bin. Feedback messages include an icon, and game success
leaves clearance for the bouncing power-up button. New feedback motion honours
the reduced-motion preference.
Short phone screens reserve space for the floating theme control, condense
spacing and use one keyboard row for four/five keys. The game reward scrolls
into view when the card needs vertical scrolling.
Player instructions, hints, grading messages, summary
text and accessible control labels use Simplified Chinese in both presentations.
Exercise titles and controls (CHECK, CLEAR, Bin, GET POWER UP) stay English in
Study and Game, matching the main app's exercise UI. Navigation/retry actions
remain Chinese, like the main app menus. The page is `zh-CN`, with English
headings, exercise control labels and practice sentences marked `en`. Chinese UI
text has explicit system font fallbacks; English exercise typography is retained.

- Missing-word boards use the approved paired sentences and one target per blank.
- Find/fix makes every word selectable; tap word then bin, or drag with mouse/touch.
- Reusable keyboards contain only unique target letters, shuffled once per board,
  with no filler letters. A wrong-word selection still shows the target keyboard.
- CHECK grades letter position separately from the find/fix word selection.
  Wrong answers freeze editing, reveal feedback for three seconds, then reset
  the complete board, restoring the original binned word. CLEAR can reset sooner.
- Empty boxes receive a nudge without grading. A later success keeps the first
  failure in the in-memory test summary. Study success advances after 1.2 seconds;
  game success shows the production-style GET POWER UP action, which advances
  the POC rather than awarding a real game reward.
- PC letter keys/Backspace/Enter work, and native phone keyboards never open.
- This POC has no login, analytics, SR persistence, production game/auth script
  loading, or changes to the curriculum packs. The visual assets are shared;
  the real preview integration is described in the mixed-round section below.

Run `node serve_new_exercises_poc.js` from the feature worktree. PC URL:
`http://localhost:8123/new_exercises_poc.html`; a phone on the same router uses
the PC's LAN address and port 8123. Ethernet plus Wi-Fi is supported. VPN LAN
blocking or Windows inbound filtering can prevent access. The server only serves
the POC files and allowlisted production visual assets, not arbitrary workspace files.
Optional positional argument changes the port, e.g. `node serve_new_exercises_poc.js 8124`.
The page also opens directly from disk on a PC.

## 🔴 The naming is off by one — trust code, not names

The **function names are shifted by one round relative to the UI labels**. `startRoundC` implements UI "Round B", `startRoundD` implements UI "Round C", and so on. The internal round keys also skip `'B'` (`STUDY_ROUNDS = ['A','C','D','E','F']`, `study_mode.js ~1265`). All freeze flags and timers follow the *internal* key (`_roundCFrozen` guards UI Round B).

| UI label (what the student sees) | Internal round key | Entry function | What it actually does |
|---|---|---|---|
| "Round A: Word Recognition" | `'A'` | `startRoundA (study_mode.js ~100)` | Listen to TTS, click the matching word |
| "Round B: Word Scramble" | `'C'` | `startRoundC (study_mode.js ~193)` | Letter bank → slots (depleting bank) |
| "Round C: Handwriting" | `'D'` | `startRoundD (study_mode.js ~470)` | Handwrite up to 6 random gaps on a trace canvas; the other letters are given |
| "Round D: Sentence Scramble" | `'E'` | `startRoundE (study_mode.js ~724)` | Word tiles → sentence slots (depleting bank) |
| "Round E1–E3: Sentence Matching" | `'F'` | `startRoundF (study_mode.js ~973)` | Match question tiles to answer slots, 3 sub-rounds |

Progress-bar labels (`STUDY_ROUND_LABELS`, ~1266) are `A:'Listen', C:'Scramble', D:'Write', E:'Sentence', F:'Match'` — also keyed by the internal names.

## Lifecycle

```mermaid
flowchart TD
    INIT[initStudyMode<br/>~29: SR-pick 5 words + 5 sentences] --> A["UI Round A — Listen & click<br/>startRoundA ~100"]
    A -->|"finishRoundA ~185"| B["UI Round B — Word Scramble<br/>startRoundC ~193<br/>(depleting bank)"]
    B -->|"finishRoundC ~464"| C["UI Round C — Handwriting<br/>startRoundD ~470<br/>(trace canvas, mask verification)"]
    C -->|"finishRoundD ~718"| D["UI Round D — Sentence Scramble<br/>startRoundE ~724<br/>(depleting bank + speech gate)"]
    D -->|"finishRoundE ~719 → startRoundF"| E["UI Round E1–E3 — Sentence Matching<br/>startRoundF ~973"]
    E -->|"subRound > 3 (~981)"| FIN[finishStudySession ~1200]
    E -->|"no unseen pairs (~1003)"| FIN
    FIN --> DONE["completion screen + awaited flush"]
    X["✕ exitStudyMode ~1250<br/>(any time)"] --> BACK["goBackFromGameSelection<br/>(game.js ~2336)"]
```

`initStudyMode (~29)`: reads `selectedClassContent` (book/unit/page), pulls content via `getStudyContentSR(book, unit, page, 'vocab'|'sentences', 5)` (sr_engine.js). Fewer than 5 of a kind shows a non-blocking notice (`showStudyNotice ~20`, replaces `alert()`) and runs a shorter session; zero of either aborts. It then sets `active=true`, resets SR tracking (`srStudyResults=[]`, `srUsedPairKeys=new Set()`), hides the start screen and every other overlay, **stops the Phaser scenes** (`MainScene`, `UnoScene`), hides the canvas, clears `minigameCountdownInterval`, hides the VS HUD buttons, sets `activeGameMode = null`, and shows `#studyModeOverlay`.

## STUDY_STATE shape

Declared at `study_mode.js ~2`; behavior fields are added dynamically by the rounds:

| Field | Meaning |
|---|---|
| `active` | Study Mode running. **Must be reset to `false` on exit** (see [exit pitfall](#exit-path--the-study_stateactive-trap)) |
| `words`, `sentences` | The 5 SR-picked words / sentences for this session |
| `remainingWordsRoundA` | Round A: words not yet recognized |
| `currentWordIndex` | Shared cursor for UI Rounds B and C |
| `currentSentenceIndex` | Cursor for UI Round D |
| `round` | Internal key `'A'…'F'` (drives the keydown router, ~1311) |
| `startTime`, `timerInterval` | Session timing |
| `isTransitioning` | Blocks ALL input during the 1–1.5s success advance (and the Round F 2s reset) |
| `srFinalized` | Set in `finishStudySession`/exit so results aren't double-finalized |
| `_roundCFrozen` / `_roundEFrozen` | Per-round freeze during wrong-answer reveal (UI Rounds B / D) |
| `roundDSlots`, `roundDGapOrder`, `roundDCursor`, `roundDAttempts`, `roundDGuided`, `roundDTrace` | UI Round C handwriting state: 1:1 slot model, the gap indices, the gap being written, failures on it, whether the outline has faded in, and the trace-box widget |
| `subRound`, `sentencePairs`, `pairAttempts[]`, `pairQueued[]` | UI Round E matching state |

Module-level globals: `srStudyResults` (per-item `{type, key, firstAttempt}` records, ~16) and `srUsedPairKeys` (pairs already shown in UI Round E this session, ~17).

## Round reference

### UI Round A — Word Recognition (`'A'`)
`renderRoundAWords (~122)` renders the 5 words as buttons (shuffled, removed on success — no re-layout). `playRoundAPrompt (~147)` picks a random *remaining* word, sets the global `currentTTSWord`, and plays TTS after 500ms (translation hint + vocab image via `showTranslation`/`showVocabImage`, game.js; PU3 Unit 5 uses contextual hints for material words such as glass and rubber, without changing other units). `checkRoundA (~160)`: correct → scale-out animation, remove from list, next prompt; wrong → `synthError()`, red shake, replay TTS after 600ms. Guards on `isTransitioning`.

### UI Round B — Word Scramble (`'C'`) — **depleting bank**
Containers: `#scramble-slots` (answer) + `#scramble-bank` (source), built by `nextRoundCWord (~201)`.

- **Slots**: one `.study-slot` per character. Letter slots are wrapped in `.word-group` divs; separators (` `, `-`, `.`, `?`, `!`) are direct flex items with `dataset.fixed="true"` (space is invisible; the other four render their glyph).
- **Bank**: the word's letters minus separators, shuffled, as `.study-letter-btn` buttons. **The bank DEPLETES**: `addLetterToSlot (~304)` places into the earliest empty non-fixed slot and **removes the clicked button** (~321). Clicking a placed letter (`removeLetterFromSlot ~324`) clears the slot and appends a **fresh** bank button — the gap stays (no reflow).
- `roundCSlots (~300)` is the ONLY way to enumerate slots: `querySelectorAll('#scramble-slots .study-slot')`. `#scramble-slots.children` are the `.word-group` wrappers — indexing them silently corrupts state (see [.word-group convention](#the-word-group-dom-convention)).
- `checkRoundC (~354)`: incomplete → soft `synthError()` nudge, no reset. Grades every non-fixed slot against `targetWord[i]` (full-string index; fixed slots occupy their own positions). Correct → freeze + `isTransitioning`, SR success push, `queueExerciseEvent('wordScramble','study',word)`, advance after 1s. Wrong → freeze, SR failure recorded **at the first wrong check** (`exerciseAttempts === 1`), `incrementExerciseAttempts()`, and a 5s reset that returns EVERY letter to the bank before unfreezing. Quirk: this widget stores the reset timer **per slot** (`slot._resetTimer`), not on `STUDY_STATE`.
- `clearRoundC (~438)`: blocked only during the 1s success transition. Clears every slot's `_resetTimer`, returns letters to the bank, unfreezes — **CLEAR must stay live during the reveal**.

### UI Round C — Handwriting (`'D'`) — write the missing letters
`nextRoundDWord (~478)`: one slot per character; `hwPickGaps(word, ROUND_D_MAX_GAPS=6)` (handwriting.js) picks up to **6 random letter positions** as gaps the student must handwrite, left-to-right. The remaining letters render as given context (`.hw-slot-given`, dashed border), so a 20-letter item costs the same as a 6-letter one. Separators (`[' ',"'",'-','.','?','!',',']`) render as `.hw-slot-fixed` — no box at all; the kid theme forces a background onto every `.study-slot` with `!important`, so `.hw-slot-fixed` needs its own kid-mode `!important` override or a ghost box appears where the space is.

- **Verification, not classification.** The target letter is always known, so the student's ink is compared against a mask rendered from that one glyph in Fredoka (`hwGlyphMask`, 128×128; `hwEnsureFont()` is awaited in `startRoundD` so the mask is never a fallback font's shape). `hwVerify` returns *precision* (ink inside the dilated guide), *recall* (guide covered by dilated ink), *missingPart* and extent ratios; `hwAccept` applies the active profile's bars. All maths runs in a fixed 128×128 mask space, so thresholds are independent of canvas size and devicePixelRatio.
- **Four bars, because coverage alone is blind to missing strokes.** A crossbar is ~2% of a t's ink and a dot ~15% of an i's, so precision/recall happily accept a bare stem for t, i or j. Backing them up: (1) `missingPart` — the largest *stroke-thick* connected piece of the guide left unwritten (`hwMissingPart`, erosion drops wobble slivers); (2) `HW_MIN_EXTENT` — after normalisation the ink must be ≥70% as wide and tall as the glyph; (3) `minStrokes` — a glyph the font draws in separate pieces (`hwGuideComponents`: i, j) cannot be written in one unbroken stroke, counted against the target's own case so a bare stem cannot hide behind capital I; (4) `overfilled` — a solid fill of an over-large box is not a letter. `hwNormalise` anchors the ink's baseline to the guide's and recentres it horizontally, so WHERE the child writes never matters; only the scale clamp [0.75, 1.35] bounds size. The pen (`HW_PEN` 9) is deliberately NARROWER than a glyph stem (~11) — a fat pen blankets neighbouring letters' ink, which is what let c-for-a and a-for-g through.
- **Placement cues were tried and removed.** Authored start/end dots (`HW_STROKE_CUES`, UK infant print order) shipped for one round; the teacher rejected them because several dots sat slightly off the glyph, and asked for shape-only judging instead: "an a written like an a passes, no matter if slightly left, right, too high, too low". Position is therefore forgiven completely (ink recentred onto the guide) and size within `HW_SCALE_MIN/MAX`; the scale range stays bounded because beyond it a half-drawn stem stretches enough to impersonate a complete letter mid-stroke, and extremes fall to the outline scaffold. `hwScoreLetter` compensates the tolerance band for the pen thickness the rescaling adds or removes.
- **Pen lifts are legal.** A lift that does not complete the letter is not judged: the widget waits `HW_STROKE_GAP_MS` (1.5s) for the next stroke before the attempt counts (`pendingReject` in `hwCreateTraceBox`). A lift that DOES complete it accepts immediately, so multi-stroke letters need no "done" button. Either case is accepted; capitalisation is not this round's battle.
- **Scaffold ladder** (`roundDRejectLetter`): attempts 1–2 are a blank box at the `free` profile; from attempt 3 the outline fades in (`roundDTrace.setGuided(true)`) at the `guided` profile — looser on fill and on missing parts (a trace over the outline that stops short must still pass) but STRICTER on cover, because with the outline visible, stray ink off the letter is a worse signal; at attempt 5 (`ROUND_D_GIVE_UP_AFTER`) the letter is revealed as `.hw-slot-revealed` so a child can never dead-end. Erase (`clearRoundD`, or Backspace via `handleRoundDKeyDown`) is free — it does not count as an attempt.
- Accept → `synthGem`, slot turns `.bg-green-500`, 420ms, next gap. Word complete → `queueExerciseEvent('handwriting','study',word)` and the 1s advance. **Like the old spelling round, this round pushes no `srStudyResults` record** — it affects analytics only, never spaced repetition.
- **Skip per word:** `跳过这个词的书写` (`skipRoundDWord`) skips all remaining handwriting for the current word, before or after writing. A 300ms input lock prevents double taps from skipping a second word; the next word offers a fresh skip. Skipping the final word continues to the sentence round. A skip queues no completed-handwriting event, adds no SR result, and plays no success sound. Already judged traces still go through the existing gated capture path. Destroying the canvas cancels pending pen-lift judgements; the shared `roundDTimer` cancels letter/reveal advances on skip and all pending handwriting advances on exit.
- `hwCreateTraceBox` owns the canvas and the Pointer Events (`touch-action: none` stops the page scrolling mid-trace) and registers window resize/orientation listeners — `exitStudyMode` destroys the widget or the listeners accumulate across sessions. It also writes `window.__hwLast` (target, verdict, precision, recall, missingPart, stroke counts, extent ratios, the bars in force) after every judgement.
- **Known limitation, do not "fix" blindly:** in Fredoka the t crossbar is ~2% of the glyph and a single-story a's stem sits where a c's tips flare, so "l for t" and "c for a" cannot be refused by any geometric bar that still accepts good letters. Tune the bars **offline against the downloaded traces** (below) — real ink, and a candidate bar can be scored against every stored letter at once instead of one child at a time. The widget still writes `window.__hwLast` (target, verdict, precision, recall, missingPart, stroke counts, extent ratios, the bars in force) for console diagnosis. A live `?prec=/?recall=/?miss=` harness (`hw_dev_entry.js`) existed on the handwriting test repo during development and was **deleted before shipping**: it bypassed the start screen and could loosen the bars from a URL, so it was fenced to that site and localhost, and then removed rather than left inert in production. Reinstate it there, never here, if live tuning is ever needed. Synthetic pen paths are NOT a substitute for real traces: they proved unable to represent either good or bad letters faithfully (see `test_handwriting_browser.js`'s header).
- `test_handwriting.js` covers the pure mask maths; `test_handwriting_browser.js` draws pen paths derived from the glyph masks themselves and pins acceptance, the grace window, the stroke-count rule, the scaffold, the dead-end reveal and the `startRoundD()` entry point production actually calls.

#### ⏳ Trace collection (temporary, until 2027-01-31)

The bars above were tuned against synthetic pen paths, and nothing was ever kept — so a wrongly refused letter could only be reported anecdotally, exactly the blind spot the speech pipeline had before [§11.1 of the speech page](08-speech.md). `handwriting_sample_capture.js` now keeps the ink behind every judged letter so the geometry can be tuned against real classroom handwriting, and so a future classifier can be trained on it. Traces are a few KB per word, so this can run for months over the whole class and still cost nothing beyond request units the free tier already allows (~2500 RU/day for a full class).

- **What is stored:** one document per completed word — `word`, `book`/`unit`/`mode`, the engine constants it was judged under (`engine` = `HW_ENGINE_VERSION`, `size`, `pen`, `tol`), the canvas geometry (`boxPx`, `dpr`), `ua` (finger vs mouse changes everything about the ink), the display name, and `letters[]` where each entry is `{ch, ok, att, gui, rev, ms, p, r, mi, wr, hr, gc, st, mn, ov, s}` — the target, the verdict, which try it was, whether the outline was showing, whether it ended in a reveal, how long it took, every scoring number behind the decision (three decimals), `gc` = the guide's own pixel count, and `s` = the strokes as flat integer coordinate pairs in the engine's own 128-unit grid.
- **Coordinates are replayable within one rendering context.** `hwCompactStroke` rounds to integers and stride-samples to ≤`HW_MAX_TRACE_POINTS` (160) points per stroke. Measured on a realistic sweep (~1-unit spacing, what `pointermove` delivers) a compacted stroke rasterises to **99.5% identical ink**, and rounding the coordinates themselves changes no score at all (measured: 0.0000 across 26 letters). `test_handwriting_capture_browser.js` re-runs `hwVerify`/`hwAccept` on the stored coordinates and asserts both the verdict and the 3dp scores reproduce.
- **…but not bit-reproducible ACROSS devices, and that is the guide, not the ink.** `hwGlyphMask` thresholds antialiased text at alpha>90, so two browser contexts (headed vs headless, different GPU/text settings) can build guides that differ by a few percent — measured on real classroom traces as recall drift up to 0.03 and 1 verdict in 44 flipping. This is why `gc` is stored: it makes the difference measurable and lets a candidate bar be scored against guide-count-normalised recall instead of mistaking a heavier-rendering device for a worse-written letter. Do not claim cross-machine replay parity; replay in the same browser flavour the students use.
- **Deliberately NOT routed through `saveAnalytics`.** `queueExerciseEvent`'s `itemDetails` is stored verbatim in the student's own document, so traces would churn the 700-event archive, eat into the 2 MB item limit and be unexportable without dragging every child's progress record with them. Traces get their own container (`handwriting_samples`, partition key `/studentId`, same database so it shares the 1000 RU/s pool) and their own endpoint.
- **Gating (all three must hold or nothing is sent):** the server said this student is enabled (`GET /api/handwritingCaptureConfig`, once per session, fail-closed — `HANDWRITING_SAMPLE_IDS` unset/empty records nobody, `*` records every signed-in student); the window is open (checked client-side too, so no payload is even built after the deadline); the per-student daily word cap (`MAX_WORDS_PER_STUDENT_PER_DAY` 40, counted in **China-time** days on both sides, mirrored in `csHwWordsSent_<id>` as `{d,n}` so a shared tablet does not accumulate one key per day). Uploads are paced 2500 ms apart and dropped on any failure — a trace is never worth retrying, and never worth slowing the round for.
- **Buffered in memory, never persisted locally.** Letters accumulate in a closure while the word is in progress and only leave the device if all three gates pass at flush time, so a student who is not being recorded sends nothing at all. `test_handwriting_browser.js` runs a whole round of accepted and refused letters with capture disabled and asserts zero uploads.
- **Hooks** (`study_mode.js`): `hwCaptureBeginWord(word)` in `nextRoundDWord`, `hwCaptureLetter(ok, scores, attempt, revealed)` in `roundDAcceptLetter`/`roundDRejectLetter`, `hwCaptureEndWord()` in `roundDWordComplete` and in `exitStudyMode`. Two orderings matter and are pinned by tests: the rejection is recorded **before** `roundDTrace.clearInk()` wipes the strokes it refers to, and the accept is recorded **before** `roundDCursor++` moves off the letter. All three go through `hwCapture()`, which tolerates the module being absent, so deleting the collection cannot break the round.
- **Server-side bounds** (`saveHandwritingSample.js`): every number clamped, coordinates rounded into the grid, ≤20 letters per word, ≤40 strokes and ≤800 points per letter, non-finite pairs **dropped rather than repaired** (invented ink is worse than missing ink), and a 200 KB document cap that a legal payload cannot reach — so a real word is never refused for size, only a hand-built one. Identity comes from `token.sub`, never the body; a student who is not enabled gets a quiet `200 {skipped:'not_enabled'}` so a child never sees an error.
- **Export:** `cd api && node download_handwriting_samples.js [--out dir] [--limit N] [--student id]` → `handwriting_samples/manifest.csv` (one row per judged letter: `ch` is the ground truth, `ok` is what the shipped geometry decided, `p`/`r`/`mi` are the numbers behind it, `strokes` as `x,y x,y|…`) plus `words.jsonl` with the raw documents, and a console table of per-letter refuse rates — the first thing to read when a child says "it wouldn't take my letter". Output is gitignored: these are children's handwriting samples tied to a student id, and the repo is public.
- **Removal:** delete `handwriting_sample_capture.js` and its `<script>` tag, `test_handwriting_samples.js`, `test_handwriting_capture_browser.js`, both API functions, `shared/handwritingSamples.js`, `getHandwritingContainer()` in `shared/db.js`, both routes in `corsOptions.js`, the three `hwCapture*` helpers and their four call sites in `study_mode.js`, `takeTrace()`/`hwCompactStroke`/`HW_ENGINE_VERSION`/`HW_MAX_TRACE_POINTS` in `handwriting.js`, the download script, this subsection, and the downloaded directory. The server-side window check makes the whole thing inert on the deadline even if it is forgotten.

### UI Round D — Sentence Scramble (`'E'`) — **depleting bank + speech gate**
`nextRoundESentence (~732)`: one `.sentence-slot` per token in `#sentence-drop-zone` (`dataset.expected`), shuffled `.study-word-tile` buttons in `#sentence-word-bank`. Array-wrapped sentence entries are unwrapped (`sentence[0]`).

- **Delegated listeners only** (~784, ~790): `bank.onclick` → `placeWordTile` for `e.target.closest('.study-word-tile')`; `dropZone.onclick` → `deleteWordTile` for `.study-word-tile.placed`. **Never add per-tile `onclick`** — the same click then fires twice (double-place / double-return).
- `placeWordTile (~812)` moves a **copy** into the earliest empty slot and removes the bank tile (depletes). `deleteWordTile (~829)` re-creates a bank button.
- `checkRoundE (~866)`: per-slot compare vs `dataset.expected`; tiles get `!bg-green-500`/`!bg-red-500`. Correct → SR success (`type:'sentences'`), `queueExerciseEvent('sentenceScramble','study',…)`, then the **speech gate**: if `window.SpeechStatus.isReady() && window.SpeechUI.makeSentenceGate`, the CHECK/CLEAR row is hidden and the gate is rendered *into the bank's space*; `onDone` advances. If speech isn't ready the skip reason is logged via `window.__speechLog` (~930 — "without this the skip is invisible in the field") and a 1s timer advances. The gate never affects SR state.
- Wrong → `_roundEFrozen = true` (not `isTransitioning`, so **CLEAR still works**), border flashes red, SR failure at first wrong check, `_roundEResetTimer` 5s: all tiles returned to the bank, unfreeze. `clearRoundE (~841)` does the same immediately and cancels the timer.

### UI Round E1–E3 — Sentence Matching (`'F'`) — **not depleting**
`nextRoundFSubRound (~980)`: 3 sub-rounds; pairs come from `getStudySentencePairsSubRoundSR(book, unit, page, srUsedPairKeys, preferPrevious = subRound > 1)` (sr_engine.js) — due pairs always win; E1 favors the current page, E2/E3 review earlier pages. If no unseen pairs exist anywhere up to the current page, Round F ends cleanly. Shown pairs are recorded in `srUsedPairKeys` so later sub-rounds pull fresh ones.

- `renderRoundF (~1017)`: question rows (`.sentence-a` + `.sentence-b-slot`), shuffled answer dock `#sentence-b-dock`. Tiles MOVE between dock and slots (same DOM node) — the dock never depletes.
- `selectBTile (~1061)` selects (yellow ring); `handleSlotClick (~1071)` places into a slot or returns a placed tile via `returnTileToDock (~1092)`.
- `checkRoundF (~1099)`: text-match per slot; each pair's SR result is queued once (`pairQueued`) with `firstAttempt = pairAttempts === 1`; failures recorded at the first wrong check per pair. All correct → 1.5s advance to the next sub-round; else 2s `resetRoundF (~1183)`.
- `sentenceMatchTargets` keeps correct placements first. An answer can move to another row only if the visible prompts match after collapsing whitespace. Case and punctuation still distinguish prompts. On a partial check, each answer earns credit once under its own authored pair, with that pair’s original key and attempt count. Study and Game use the same rule within the selected board. Page boundaries, cooldowns and the number of pairs stay unchanged.
- Live and restored boards share the same completion handler. A saved mixed matching board follows the current exercise in the saved plan. If a legacy board has lost its round number, it resumes as E3 with its existing tiles and attempt history and finishes after the board is solved.

## CHECK → reveal → reset (shared anti-cheese pattern)

Every drill round uses the same loop: **CHECK** → grade → color green/red → (wrong) **freeze editing for ~5s** → auto-reset to a clean board → (or CLEAR to skip the wait). Rules that were all ship-breaking bugs once:

1. Editing handlers (`addLetterToSlot`, `typeRoundD`, `placeWordTile`, …) early-return while frozen/transitioning.
2. **CLEAR stays live during the wrong-answer reveal** (only the 1s success transition blocks it). It cancels the pending reset, restores the source, and unfreezes.
3. The 5s reset must **restore depleting sources** (fresh bank buttons appended), never a bare `.remove()` — the 2026-07 "words vanish after 5 seconds" regression.

## Static palette vs depleting source

| Widget | Source | Behavior |
|---|---|---|
| UI Round B bank (`#scramble-bank`) | **DEPLETES** | Click bank letter → moves into earliest empty slot, bank tile removed; click placed letter → fresh tile back in bank |
| UI Round C trace box (`.hw-trace-canvas`) | n/a (ink, not tiles) | Pen strokes accumulate; acceptance is per-letter and immediate, so there is no CHECK button and no whole-word reveal |
| UI Round D bank (`#sentence-word-bank`) | **DEPLETES** | Tile moves to slot; placed tile returns as a fresh button |
| UI Round E dock (`#sentence-b-dock`) | STATIC (moves) | Same tile node shuttles dock ↔ slot |

Because three sources deplete, any reset/CLEAR path must rebuild the source from the placed tiles. Never "fix" a depleting source back to static (user-locked UX).

## Fixed-character (pinned) slots

In UI Round B, characters in `[' ', '-', '.', '?', '!']` render as **pinned** slots (`dataset.fixed="true"`, `nextRoundCWord ~237–257`): pre-filled, not clickable, never moved into the bank by reset/CLEAR, skipped by grading.

**Deliberately NOT pinned (draggable tiles the student must place):** apostrophe `'`, comma `,`, curly apostrophe `'`. This is a user decision — students must manually place apostrophes in contractions (`doesn't`, `I'm`); comma stays a tile in `yes, it is`. UI Round B and the game-mode word scramble must behave identically for separators (game.js mirrors this with its own `punct` array — change BOTH together, see [Game Modes](06-game-modes.md)).

**Policy: when the user points at a word whose separator is outside the pinned set, tell them — don't auto-extend the list.**

## The `.word-group` DOM convention

Letter slots in the answer rows are wrapped in `.word-group` divs so a word (e.g. `danced`) never breaks across lines; separators sit between groups so wrapping only happens at word boundaries. Consequence: **never index slots via `container.children[i]`** — the direct children are groups. Always use a `.study-slot` descendant query (`roundCSlots()` in production). UI Round C's row is rendered as HTML strings with `<span class="word-group">` (`renderRoundDSlots ~560`). `fitAnswerArea` (game.js ~1371) shrinks `--answer-font`/`--slot-size` when a long word would overflow narrow phones.

## Keyboard support

`study_mode.js` registers one global `keydown` listener (~1311): `if (!STUDY_STATE.active) return;` then routes by `STUDY_STATE.round`:

- Internal `'C'` (UI Round B) → `handleRoundCKeyDown (~1321)`: Backspace removes the last filled letter-slot; letter keys click the first matching bank button; Enter = CHECK.
- Internal `'D'` (UI Round C) → `handleRoundDKeyDown (~1330)`: Backspace = `clearRoundD` (wipe the current letter's strokes). No letter typing — input is the trace canvas.

## SR recording rules

- Success: `{type:'vocab'|'sentences'|'sentencePairs', key: itemKey(item), firstAttempt: exerciseAttempts === 1}` pushed at the successful check; `queueExerciseEvent(...)` fires the analytics event.
- Failure: pushed **at the first wrong check** per item (UI Rounds B, D, E), so quitting after a mistake still marks the item due next session. `finalizeSession` collapses first-failure + later-success.
- Partial sessions: `exitStudyMode` finalizes non-committed results with `finalizeSession(srStudyResults, false)` (~1254); completed sessions are finalized in `finishStudySession`.

## Session end, exit, and the two big pitfalls

`finishStudySession (~1200)`: sets `srFinalized`, calls `finalizeSession(srStudyResults)`, queues the `study` session event, then **awaits `flushAnalyticsWithDeadline(4000)`** before showing the completion screen — the 2026-08-25 "Doris refresh" fix (iOS WebKit can restart the page within ~1s; a fire-and-forget flush lost the session).

### Cooldown floor — a null pool must never dead-end a session (2026-09-08)

Success doubles SR intervals, so a long-term successful student eventually has EVERYTHING on cooldown (proven on live data: 148/148 pairs, E1 returned null → session fell back to menu). The floor, in `sr_engine.js` + `teaching_content.js`:

- `sortPoolBySR` drops group-4 from pick order but keeps it on `sorted._cooldown`.
- `pickWithNewQuota` serves least-overdue cooldown items when pickable runs short.
- The study pair selector reports group 4 (not 6-"empty") for all-cooldown pages and tops up to 3 pairs — a null now means TRULY no pairs exist.
- Rule: practice beats a dead session. Pinned by Rule5 in `test_round_e_dedup.js`.

### Sticky page-advance (2026-09-08)

`checkAndAdvancePageIfAllOnCooldown` (frontend_auth.js ~1722) moves a fully-cooled student up one page — but the decision used to evaporate when `updateStudent` failed, then re-decide "stay" at an incremented sessionCount. The pending page now persists in `csPendingPageAdvance`, re-applies at login BEFORE the normal check (`reapplyPendingPageAdvance`), and clears only on server confirm.

### Combined sentence cooldown for page advancement

A nonempty cumulative sentence category is exhausted only when every eligible sentence scramble, Missing Word board, Find & Fix board and individual Sentence Match pair is in SR cooldown. Typed boards use their existing canonical SR keys, including legacy srPage mappings; pair records keep their own SR bucket and matching boards keep their same-page rule. Vocabulary exhaustion remains an independent advancement trigger. Future-page items are excluded until placement reaches them; standalone article-only material is not in these ordinary pools.

### CHECK comparison: `normMatchText` (2026-09-08)

Tile text is interpolated into HTML with surrounding whitespace, so strict equality could fail a visually-correct placement forever. Both `checkRoundF` (study) and `checkSentenceMatch` (game) compare via `normMatchText()` (`sr_engine.js`: collapse whitespace runs incl. NBSP → trim → lowercase). Display-text only — `itemKey` stays the storage key. Pinned by Rule6.

### Exit path & the `STUDY_STATE.active` trap

`exitStudyMode (~1250)` must do exactly three things, all load-bearing:

1. Finalize any observed-but-unfinalized results (partial credit).
2. **`STUDY_STATE.active = false`** — the game-mode global keydown listener (`game.js ~2253`) early-returns while this flag is true. If it is left `true`, physical-keyboard typing dies in the game-mode spelling minigame after any study session (shipped bug).
3. Hide `#studyModeOverlay` and call **`goBackFromGameSelection()`** (`game.js ~2336`) — the same function the 返回 (Back) button uses — which reveals `#startScreen` (the **main dashboard**) and hides `#gameSelectionOverlay`.

Wrong directions that shipped: routing the X through an undefined `triggerStartGame()` (froze the game on the VS HUD) and returning to `gameSelectionOverlay` (a submenu, not the main menu).

```mermaid
flowchart TD
    SS["startScreen — MAIN DASHBOARD<br/>(hello/avatar, practice + play buttons)"] -->|"initStudyMode"| SMO["studyModeOverlay — Study Mode"]
    SS -->|"'我想边学边玩' → showGameSelection (game.js ~803)"| GSO["gameSelectionOverlay — SUBMENU<br/>(VS / 五子棋 / UNO / Tower Defense)"]
    GSO -->|"返回 → goBackFromGameSelection"| SS
    SMO -->|"✕ → exitStudyMode ~1250"| BACK["goBackFromGameSelection (game.js ~2336)"]
    BACK --> SS
```

`startScreen` is the main dashboard; `gameSelectionOverlay` is a submenu; `studyModeOverlay` is the study surface. The exit X is wired at `index.html ~327`.

## Which tests cover this

- `test_widgets_regression.js` — jsdom harness loading the REAL scripts in index.html order; asserts the depleting bank, delete-preserves-gap, and freeze behaviors across the scramble widgets, plus the handwriting answer row (given/gap/active/revealed slots, invisible separators, ERASE safety).
- `test_handwriting.js` — pure Node tests of the mask maths in `handwriting.js` (rasterise, dilate, bbox, normalise, score, accept, gap picking) with synthetic rings; no canvas, no browser.
- `test_handwriting_browser.js` — Playwright + real Chrome: glyph masks read from actual Fredoka pixels, the pointer-driven trace flow, reject → scaffold → accept → reveal, and the 6-gap cap.
- `test_round_e_dedup.js` — VM test of the UI-Round-E sub-round pair-selection rules (due-first, page preference, no repeats) by loading `sr_engine.js` + `teaching_content.js`.

Both are in the `npm test` chain — see [Testing](12-testing.md). Related live behavior (speech gate) is covered in [Speech Recognition](08-speech.md); historic bug lore in [Gotchas & History](15-gotchas-and-history.md).

## Update discipline

Any agent that changes code covered by this page must update this page in the same commit. The wiki is the single source of truth; skills/memory hold only behavior rules and point here.

## Mixed Round D

NON_SPELLING_ENABLED enables the released flow on production, preview and local/file development.
The nonspelling=0 diagnostic override retains the legacy flow. A/B/C keep existing
recognition, word scramble and handwriting. Round D presents five boards chosen
by NonSpellingContent.select: sentence scramble, sentence match, missing words
and find/fix. At least three eligible types appear when available. Cooldown fills
shortages, never just the variety quota. Future pages are excluded; nearer pages
carry higher sampling weight. Matching boards use three unique pairs from one
page and count once, while pairs retain their independent legacy SR outcomes.

non_spelling_content.js adds nonSpellingExercises arrays from each page's legacy
sentences/sentencePairs, retaining those arrays and all vocabulary for compatible
readers. PU3 U9 p109 also receives the approved six M/eight F boards.
non_spelling_flow.js dispatches the existing scramble/match renderers and the
shared non_spelling_widget.js for typed boards; non_spelling_exercises.css scopes
the approved styling. Internal E/F handlers remain compatible; F is one matching
board inside the four-marker mixed round rather than a separate final round.

Typed SR uses stable non-spelling:<type>:<book>:<unit>:<page>:<id> keys in the
existing sentences bucket, preserving old history and the delta/merge API format.
The first submitted outcome is recorded once; retry success cannot promote a
failure. Five completed boards use the normal finalizer/flush. Exit retains
observed results without incrementing the session count. Widgets remove their
listeners/timers on advance/exit; old transition callbacks reject an abandoned
or replaced mixed session.

Due matching pairs remain reviewable even when cooldown partners are needed to
fill the three-pair board. Those partially cooled boards may win on SR priority,
but cannot be pulled solely to meet the type-variety quota.

PU3 Unit 1 assigns telling time to page 7, question words and number review to
page 9, and action verbs and past ability to page 11. Page 14 has the two
Anastasia boards in regular Study alongside the separate story preview.
The 20 missing-word and 22 find/fix boards retain their page-16 SR keys.
Page 16 remains available for cumulative review with no directly assigned items.
The typed keyboard accepts straight or curly apostrophes in contractions.

PU3 Unit 2 page 28 contains the 16 missing-word and 20 find/fix boards approved
on 2026-10-14. M2 pairs the café where breakfast happens with the pancakes which
were eaten. F9/F11 retain the approved teacher/tree-house relative clauses.
Three-blank boards M4/M5 grade all three targets before advancing. Earlier Unit 1
material remains available for weighted SR review, without making Unit 2 eligible
during Unit 1.

PU3 Unit 3 page 40 adds the approved 22 M/27 F boards. M22 has four blanks across
three rows, including two blanks in one row. F27 duplicates F8 and is excluded.
F28 uses two sentences without the rejected conjunction. When the wrong token
also occurs correctly elsewhere, optional wrongIndex pins the intended token;
the widget checks both its position and spelling rather than accepting any
occurrence of the same word. Earlier authored boards keep their existing SR IDs.

PU3 Unit 4 page 54 adds 16 M/20 F boards. Optional per-blank prefixes lock the first letter on M1-M8, M10-M13 and M15. The keyboard derives from remaining suffixes (so catch retains its second c); grading compares full words. CLEAR, backspace and retry resets preserve prefixes, and prefixes alone cannot submit. Other boards retain full blanks.

PU3 Unit 5 has 16 M/20 F boards: page 57 has 3 M/4 F clothing boards, page 59 has 4 M/6 F made-of boards, pp.60–61 have 7 M/7 F materials and suggestion boards, and pp.62–63 have 2 M/3 F properties boards. Thirteen M boards retain locked initials. Earlier pages cannot sample later-page content.

PU3 Unit 6 has 26 M/34 F boards: P69 school subjects and timetable (6 M/6 F), P71 should/shouldn't (4 M/7 F), and P72-73 technology and be good at (16 M/21 F). Existing P73 placements open P72-73. Its boards and F20 (now at P71) keep their original P73 review keys. P70 Diversicus stays library-only with an optional seven-word glossary. P69 has classroom-context translations and a school-break illustration scoped to PU3 Unit 6. The exact uppercase initialism IT uses a bundled British-English recording (Sound of Text rendered as eye, tea); the sentence with IT also has a bundled clip. Local speech fallback says the letter names, and lowercase it still uses the usual audio chain.

PU3 Unit 7 adds 26 M/32 F boards across pages 83 (5 M/10 F), 85 (10 M/12 F) and 87 (11 M/10 F). Jobs, conditional verb forms, personality and appearance use the approved text. M23-M26 and F29-F32 practise the intended if/when distinction with embedded context. M5 demonstrates a board with only its first blank hinted; the article blank stays empty. No legacy vocabulary or arrays change.

PU3 Unit 8 adds 23 M/32 F boards across pages 95 (4 M/4 F), 97 (8 M/10 F), 98 (6 M/10 F) and 99 (5 M/8 F). M10 is excluded. M5/M6 accept apostrophe endings attached to their pronouns in a nonwrapping compact group. M15 uses the approved bank/money wording and M16 is one three-blank stamps/post/office sentence. M20 splits out of into two boxes. Legacy vocabulary and arrays are unchanged.

PU3 Unit 9 pages 107/110/111 add 24 M/36 F boards (8/10, 8/12 and 8/14 respectively). Pages 110/111 also supply holiday vocabulary and -ed/-ing feelings, scrambles and matching pairs to native Study/game selection. All new M blanks have locked initials. The teacher-approved poopoo wording, sent tense and varied matching pronouns are retained. Page 109 is unchanged.

Study startup fix (2026-10-14): AVAILABLE_CONTENT can list pages that have no TEACHING_CONTENT entry (currently PU1 Unit 2 pages 24/25). The mixed non-spelling pool now skips missing books/units/pages just as the legacy SR picker does. Original absolute page indexes remain intact, so proximity weighting, earlier-page review, cooldown and future-page exclusion retain their behavior. Missing current pages may still review earlier loaded material; a wholly unloaded book returns an empty pool. This guard applies to Study and game challenges.

Production promotion 2026-10-15a enables the complete approved PU3 Units 1-9 catalog (432 additional M/F boards plus the original 14 page-109 boards) with the preview-tested prefix/contraction widget and 48 flashcards. The already-live production mixed-flow gate and existing SR identities are preserved. The page-availability correction from 2026-10-14m is included.


PU2 Unit 1 adds 22 M/24 F boards across the existing pages 7 (5 M/5 F), 9 (6 M/7 F), 10 (7 M/8 F), and 16 (4 M/4 F). Countryside vocabulary, present continuous, daily routines and present simple/continuous contrasts use the approved restricted keyboards and initial hints. M13 includes the school-clothes wording; F3 uses rocks. The rejected planet boards M23/M24 and F25-F28 are excluded. Legacy vocabulary, scrambles, pairs and PU3 content are unchanged.

PU2 Unit 2 adds 24 M/28 F boards on pages 19 (6 M/7 F), 21 (6 M/7 F), 22 (6 M/6 F), and 25 (6 M/8 F). M1/M3/M4 use the approved comes-before/after wording. M10/M11 prefill t/o and d/w; M19/M20 prefill m in must/must-not. The page 19 legacy matching pair now correctly states Tuesday comes after Monday. All other legacy content and earlier typed boards remain unchanged.

PU2 Unit 3 adds 24 M/27 F boards on pages 31 (6 M/5 F), 33 (8 M/10 F), and 40 (10 M/12 F). Jobs, present simple/continuous, why/because, appearance and workplaces use restricted keyboards and approved initial hints. M16 uses the helmet question/answer; F5 is omitted, retaining the remaining stable IDs; F22 uses has-not-got-any-curls wording. Legacy content, page 43 review and earlier typed boards remain unchanged.

PU2 Unit 4 adds 30 M/40 F boards on pages 45 (4 M/6 F), 46 (4 M/4 F), 47 (7 M/12 F), and 54 (15 M/18 F). M25/M26 have three blanks; M27 has four blanks including is/shorter/than on its second row. M28-M30 and F37-F40 explicitly distinguish floor/roof without initial hints. F19-F23 pin wrongIndex 5 to the final possessive token, rejecting an already-correct earlier occurrence. Existing family/comparative/home arrays and all earlier units are unchanged.

The shared typed widget retains its twelve-character minimum input allowance, expanding it to the target length for longer words such as granddaughter (13 letters). Both physical and on-screen keyboards can complete these targets in Study and game challenges.

PU2 Unit 5 adds 28 M/34 F boards on pages 57 (6/8), 59 (10/14), 60 (8/8) and 62 (4/4). Teacher edits use long hair/speak, meat/fish/plants diet blanks, named animal groups, brown/polar bears, and the approved poopoo repair. F11 targets the final bigger token (wrongIndex 10). The preposition lesson (above/below/near/opposite vocab, four sentences, four pairs, M23/M24 and F27-F30) sits on page 60 alongside the -ing verbs; page 62 retains the diet sentences/pairs and M25-M28/F31-F34 with an empty vocab list (its vocab rounds review earlier pages). Prefixes remain locked; earlier units remain unchanged.

PU2 Unit 6 spreads 23 Missing Words and 29 Find & Fix boards across p. 69 weather (6/6), p. 71 was/were (7/10), pp. 72-73 clothes and there was/were (6/7, assign under p. 72), and p. 81 cumulative review (4/6, unchanged). P. 72 reuses the T-shirt and shorts cards. P. 78 is no longer offered for new assignments; existing placements and resumes retain their original material and all moved boards keep their original p. 78 SR keys. P. 70 Friendly Farm stays library-only. M5/F5 remain excluded; the full contractions in M13/M14 and possessive target indexes in F25/F26 are unchanged.

PU2 Unit 7 adds 28 M/36 F boards on existing pages 83 (6/8), 85 (10/12) and 87 (12/16). M1 uses the approved bread/cheese/sandwich wording, three blanks and locked ch/ch/s hints. Other boards practise food/containers, present-versus-past verbs, regular spelling patterns and did/did-not with the base verb. Legacy arrays and earlier units remain unchanged.

PU2 Unit 8 adds 29 M/39 F boards on existing pages 95 (4/6), 96 (7/10), 97 (5/6), 98 (6/8) and 104 (7/9). All twelve teacher notes are incorporated: map wording; lunch brought onto the train; lost/found and birthday/gave/hid pairs; sat/was/slept; pedestrian already written; station/park/ticket repairs; M30/F40 omitted. M8 uses grammatical subject wording She and Grandpa. Legacy arrays and earlier units remain unchanged.

PU2 Unit 9 adds 28 M/34 F boards on pages 107 (6/8), 109 (8/10), 116 (8/8), 119 (6/8). All sixteen teacher notes are applied: angry dogs, extra grammar blanks, single-row M13, boring contrast, one-of-the-most chunks, revised F6-F8 and excluded F22/F23. Requested boards now have up to seven blanks with mixed locked prefixes. M8 retains film (correcting firm); M17 retains the necessary is after This. Legacy arrays and earlier units remain unchanged.

### Preview notes and page-scoped Study (production approved 2026-10-28)

Registered notes and their production cache namespace are enabled at both the
legacy GitHub Pages project path and the `banban.quest` site root. The browser
still stores each origin's cache separately. Server-saved completion follows
the student account.

`PreviewNotes.onLogin()` opens the registered PU3 U9 p111 four-page reader for
an unfinished student, whether assigned manually or reached through SR advance.
The advance loop stops at an unfinished note before evaluating its cooldowns;
fresh note placement is not overridden by a stale pending local advance.
The Chinese `开始学习` action (no listening gate) calls
`initStudyMode({previewNoteId:'pu3-u9-p111'})`: five uniformly shuffled distinct
items from this page's original 14-word vocab array, plus five random distinct
boards from `NonSpellingContent.selectPage`. `pageOnly` filters before pooling,
so older-page due items cannot leak into this introductory session. All four
types are eligible: 12 scrambles, page-local pair boards, the existing 8 M and
14 F items. A random five-board draw need not contain every type.

The standard A/C/D/E internals, mixed widgets, first-attempt SR tracking and
acknowledged flush are reused. No content arrays, approved M/F wording or locked
prefixes change. Only a fully finished five-word/five-board session carries
`data.previewNote` on its **single ordinary `sessionType:'study'` event**, so SR
and weekly targets count it normally and only once. Partial exits retain normal
observed SR outcomes but do not complete the note. The main-menu `预习笔记`
button is shown for all logged-in students and opens a Book (`Think0` labeled as `Think S`) -> Unit -> Note library derived automatically from `PreviewNotesState.catalog` (jumping straight to the student's assigned unit when that unit has notes, with a shortcut back to it from the all-books menu). Completed and browsed notes open in listening-only review mode, while an uncompleted note at the student's assigned page keeps `开始预习`. Entries marked `libraryOnly: true` (including the 30 PU1–PU3 Units 0–9 comic-story notes) appear in the library only, open strictly in `review` mode (`点读查看` / `返回主界面`), and never auto-open, gate placement (`atPage`), launch Study, or record completion markers. A student-scoped
local mirror covers pending offline delivery; the durable server map is returned
with the normal login. See [data model](11-data-model.md).


Book- and unit-level catalog navigation lives in the fixed overlay header, outside
the scrolling note list. On narrow screens the catalog buttons wrap below the
title and main-menu exit. The exit remains a separate control; the note reader's
own return-to-catalog action is unchanged.

Think 1 Unit 9 registers six library-only scan readers for SB pp.85, 88, 90
and 91 and WB pp.86 and 87. Each catalog card uses its own textbook thumbnail.
The shared `think1_u9_reader.html` opens one scan with position-based sentence
hotspots. The two full pages keep the surrounding exercises visible while
restricting hotspots to the assigned passages and writing tips. The player
opens from a hotspot and offers variable-speed sentence playback, segmented
clips, Chinese highlighting and BaiduFanyi word and expression audio. The scan
starts at reading size with horizontal scrolling on narrow screens and a fit
control. Scan data and audio packs load on demand through `AssetCache` and the
reader uses the existing library-only route without Study or completion.

Think 1 Unit 10 follows the same library-only format for Student's Book pp.93, 96, 98–99 and Workbook pp.94–95. The reader uses the matching official tracks for the main readings, with separate narration for material not recorded in the books. The five unchanged library-only entries do not gate placement, launch Study, or update spaced repetition. The p.96 town forum is now assignable; see the Unit 10 section.

Think 1 Unit 9 p.84 is the assignable practice placement for the whole unit.
It has 55 vocabulary entries, 27 scrambles, 16 sentence matches, 16 find-and-fix
items and 14 two-sentence missing-word boards in the ordinary practice pool.

PU3 Unit 3 p31 registers the four-page A healthy body listening reader,
including the Indonesia panel. Its introductory Study reuses the nine existing
body words and the five existing page-31 boards (one scramble, one match,
one missing-word board, and two find/fix boards).

## Permanent session lifecycle (2026-10-30)

After content checks, a real Study start allocates a practice run ID. Exercises and the existing completed-study event link to it. Completion, menu exit, account change and same-tab unfinished-page recovery produce distinct lifecycle records; inferred recovery is only a clue. These records do not grant target/SR credit. Stage breadcrumbs contain no ink, audio or submitted answers.


## PU2 Unit 1 The Race

Page 14 opens the literature reader for pages 14–15, with 14 illustrated vocabulary items and five story sections. Recognition uses groups of 5, 5 and 4, followed by five paragraph gap-fills with full reset on error. Completion records 14 words and five exercises, earns Study credit, supports existing checkpoint recovery and leaves SR untouched. The story recording is split into 26 clips bundled for lazy, mirror-aware loading; images use lazy grouped packs. Youdao supplies vocabulary audio except for two Sound of Text fallbacks. Page 14 also has ordinary Study/game material.

## PU3 Unit 1 page 7 preview

The Telling the time reader opens for PU3 Unit 1 p.7. Its three illustrated pages have British English audio for vocabulary, clock faces and examples. Preview Study uses the page 7 vocabulary and exercise pool. Reused missing-word and find/fix boards share their page 16 SR keys, and the cumulative page 16 material remains available.

## PU3 Unit 1 page 9 question words

Page 9 opens eight interactive grammar infographics with British-English
audio for the question words and illustrated question-and-answer examples.
The introductory Study draws five words and five page-9 boards from existing
Unit 1 question-word practice. Page 16 keeps its cumulative review, and the
shared missing-word and find-and-fix boards keep their page-16 SR keys.

## PU3 Unit 1 pages 10–11 vocabulary and grammar preview

Page 11 opens the six infographic pages in `pu3_u1_p11_notes.html`, covering
circus action verbs and the contrast between present and past ability.
Follow-up Study draws five words from the nine action verbs and five boards
from the existing Unit 1 action and ability exercises assigned to page 11.
Page 16 remains cumulative, and the reused typed boards retain page-16 SR keys.

## PU3 Unit 1 The Circus Child preview

The page-14 article lesson registers `pu3-u1-p14`: all 27 approved words in six recognition sets, followed by four story gap-fill boards. The final recognition set has two words. It reuses article Study credit, completion and recovery without adding SR entries. Four cropped textbook sections and 30 original narration clips support the reader. Page 16 remains available.

## PU1 Unit 7 page 87 (11 November 2026)

Page 87 opens the five approved sports vocabulary and permission grammar infographics with 58 British-English clips. Follow-up Study uses five vocabulary items and five exercises from page 87. Unit 7 exercises formerly assigned to page 92 now sit on pages 83, 85, 87 and 91. Page 92 remains a cumulative review boundary for existing assignments. Moved typed exercises retain their original review keys.


## PU1 Unit 7 Body Power

Page 88 registers 21 approved illustrated vocabulary items and three section gap-fills. The reader uses one cropped pupil-book page 89 scan, with titles, wrapped sentences and the question bubble directly tappable. ArticleStudy owns recognition, recovery and Study credit. Its items stay in the lesson manifest and never enter regular Study/game content or SR. Narration uses Fish Audio S2.1 Pro Free through OpenRouter with the teacher’s reference voice. Vocabulary uses Youdao with Sound of Text fallback. Assets use the persistent mirror-aware cache and lazy loading.

PU1 Unit 7 page 88 also has an empty curriculum placement entry so it appears in teacher and student page selectors. The article manifest supplies its preview Study material.

The teacher assignment cascade reads AVAILABLE_CONTENT, maintained separately from TEACHING_CONTENT. PU1 Unit 7 includes 88 in both so the Body Power placement is selectable.

Body Power cloze matching uses a regular-expression literal to preserve word boundaries. It blanks repeated occurrences in headings and paragraphs, uses whole taught phrases where possible, and leaves the intervening words of make … strong visible while blanking make, bones, muscles and strong individually.

Body Power library thumbnails cover PB 88–89 and AB 88–89. Sentence 6 reuses the UK-pronounced Vitamin D phrase from sentence 7. Narration bundle and persistent cache revision refresh together.

PU3 Unit 8 page 102 registers The Road to Hope as a scanned article lesson. Its 37 illustrated recognition items and four scan-based gap-fills are scoped to ArticleStudy. Its curriculum entry is empty, and the reader uses the Pupil’s Book 3.27 audio in tappable sentence and speech-turn clips.


## PU3 Unit 2 p.24: food and breakfast preview

Page 24 opens the original illustrated macronutrient article, one interactive Venn diagram with 14 food profiles,
and the cropped Pupil’s Book p.25 breakfast reading (no added title). Reader hit areas
are registered by printed line; the bottom panel supplies Chinese and source-recorded
audio. ArticleStudy uses its own 18 vocabulary items and five scanned, positioned
cloze boards. The two positions for dip … into … are one answer; the intervening word
stays visible. No entries are added to the regular Study/game/SR pools. Selecting a food updates the single label and caption in place, and also opens
its pronunciation and Chinese meaning in the Reader. Highlighting the food is
independent of the Reader's active clip. The label cells and explanations have
Reader audio and Chinese meanings only; they do not create vocabulary cards or
Study items. Nutrition values illustrate generic foods, not specific products.
The seven added profiles use rounded [USDA FoodData Central](https://fdc.nal.usda.gov/)
values in the same teaching-label format as the first seven.

### PU3 Unit 4 pages 48–49 preview

Assignment page 48 opens five comparative-adverb posters followed by the five Unit 2 irregular-past-verb posters. The reused artwork is shown with a P122 reference badge; the Unit 2 preview remains unchanged. This listening-only preview opens ordinary Study for assignment 48; the reader’s example sentences are not added to the Study pool.

### PU3 Unit 5 page organization

Pages 57 and 59 retain costumes and *made of*; assignment keys 60 and 62 cover pp.60–61 (materials and suggestions) and pp.62–63 (properties). Page 58 remains library-only. The retired p.66 choice is not assignable; saved p.66 students can open p.62 locally without a bulk roster change. Relocated typed practice keeps its original p.66 SR key. The weight sense of *light* has its own review key, illustration and Chinese clue; recognition, spelling and audio still teach the plain word.

### PU3 Unit 5 page 57 vocabulary preview

P57 opens three listening-only posters for colours and patterns, clothes and costume pieces, and the circus show. Taps use contextual Chinese and optimized local audio; starting Study uses the existing P57 study pool without adding or removing cards. The P58 Diversicus note remains library-only.

### PU3 Unit 5 page 59 grammar preview

Page 59 opens three tappable posters for singular and plural *be made of*, and material versus colour (*made of* vs. *painted*). Questions and explanations use the teacher reference voice; Tom and Mia alternate answers by question, with one child voicing the full three-line reply about the silver wings. Standalone vocabulary uses Youdao or Sound of Text. Starting Study uses the existing p.59 Study pool; poster clips do not add practice items or review keys.

### PU3 Unit 5 pages 60–61 vocabulary and grammar preview

Assign page 60 to open the paired note: three vocabulary posters and three suggestion posters. Each vocabulary card and its example has its own tappable area. Teacher-reference narration covers headings, explanations, and neutral examples; Tom and Mia read suggestions, with Tom reading all four comic bubbles. Dictionary words and phrases use Youdao or Sound of Text. Starting Study keeps the established 60–61 curriculum and review keys; preview-only examples do not add Study items.

### PU3 Unit 6 page 69: School subjects and the school day

Page 69 opens four bilingual vocabulary posters with tappable titles, words and examples, including a Friday timetable and a short classroom exchange. The teacher reads the headings; Tom and Mia alternate the examples. IT is pronounced as two letter names. The preview opens the existing page 69 Study session; the poster examples do not enter the regular Study or game pools.

### PU3 Unit 6 page 71: Giving advice

Page 71 opens three bilingual grammar posters covering should and shouldn't, advice versus mustn't as a rule, yes-or-no questions, and asking for specific advice. Teacher narration covers grammar and classroom guidance; Tom and Mia read the illustrated dialogue. Incorrect written examples play spoken corrections, not uncued incorrect English. The preview uses the existing page 71 Study session without adding any regular items.

### PU3 Unit 6 pages 72–73: Technology and skills

The paired page 72 assignment opens three technology vocabulary posters and three be good at grammar posters. Page 73 remains the second half, not a separate key. The reader uses dictionary audio for isolated vocabulary, teacher narration for headings/rules, and Tom and Mia for examples and dialogue. Preview-only material does not add Study or game items. Existing page 73 placements continue to resolve to 72.

### PU2 Unit 6 page 69: Our weather

Page 69 opens four weather posters before regular Study. The reader contrasts nouns, ongoing actions and adjectives; dictionary clips cover individual words, the teacher voice explains contrasts, and Tom and Mia voice matching child examples. The common-error panel voices correct models only. Preview-only vocabulary and examples do not enter Study or the game pool.

### PU2 Unit 6 page 71: First past tense

Page 71 opens four illustrated grammar posters before regular Study: now versus yesterday, present and past forms of be, negatives, and questions with short answers. The teacher voice reads the rules and comparison examples; Tom and Mia voice the illustrated dialogue; dictionary audio covers isolated time expressions. Page 73 remains the lesson for there was and there were. Preview content does not add Study items.

### PU2 Unit 6 pages 72-73: Clothes and what was in the room

The paired p. 72 assignment opens three clothing vocabulary posters and three grammar posters comparing the bedroom now with yesterday. The reader uses dictionary pronunciation for isolated terms, teacher narration for headings and rules, and Tom and Mia for the illustrated examples and dialogue. P. 73 is the second half of the preview, not a separate dashboard key. The reader hands off to the existing p. 72 Study pool; no preview-only words or example sentences are added to Study or games.

### Think 1 Unit 10: Out and About

The dashboard selects the paired assignments 94-95 and 96-97 under keys 94 and 96. Regular Study and Game draw the assigned vocabulary, scrambles, matches, Missing Words and Find and Fix using normal spaced repetition; the remaining five Unit 10 article readers stay library-only; the town forum is an assignable article preview. Unit 10 has scoped Simplified Chinese hints and illustrations for vocabulary and sentence scrambles. Adjective-adverb pairs are single review items using the standard spaced hyphen.

Think 1 pp. 94–95 also has a listen-only vocabulary/grammar preview with original Student’s Book thumbnails. Its Start Study button hands off to regular p. 94 Study for matching placements; students in other placements can browse it without changing their assignment. This does not put poster-only examples into Study or Game.

## Vocabulary and grammar preview artwork

The teacher-approved Power Up 3 Unit 9 pp. 109 and 111 posters are the
visual benchmark for new vocabulary and grammar previews in every course.
Use full-page illustrations with expressive scenes, clear rounded type,
English above contextual Simplified Chinese, and colour to show the rule.
Do not substitute a grid of small generic pictures for a coherent illustration.
Check the art and both languages at phone width before integrating the artwork. Maintain one recognizable BanBan identity across course levels and article/grammar previews: consistent character designs, rounded navy English typography, smaller contextual Chinese, teal/orange rule and emphasis colors, coherent rich illustrations, predictable audio and Study actions. Use distinct character identities and age-appropriate roles; article vocabulary cards may be smaller but retain the same visual language.

PU3 Unit 9 p. 109 adds an illustrated before/after/when preview with the
original Pupil's Book and Activity Book page thumbnails. Start Study opens
ordinary Study for a learner assigned to p. 109; library review from other
assignments does not launch p. 109 Study or change spaced repetition.

## PU2 Unit 8 school-bus story preview

Pupil's Book pp. 102-103 are assignable at p. 102. The reader and the gap
fills share four original textbook crops, and reader taps use the official
Track 3.32 sentence clips. Ten Pupil's Book items enter the story's own
Listen and Match round; seven Activity Book items are preview only. The
ordinary Study and Game content registry has no story items for this page.
The optional scan focus column lets the phone-sized gap boards show the
complete text column first without removing the rest of the original crop.

### PU1 Unit 8 pages 98 and 100: household objects and places

Page 98 holds the former page 99 household-object and position exercises. Page 100 holds the houseboat/treehouse vocabulary and grammar bank. Its illustrated pp. 100-101 preview is cataloged only at assignment page 100; Start Study opens a scoped run using five of ten illustrated house vocabulary cards, 14 eligible typed boards (M28-M33, F37-F44), ten sentence scrambles and seven recognition sentence-match pairs. This scope does not alter the ordinary Study/Game content selection or add unapproved spelling targets. Ordinary Study/Game still use the standard review pool. Page 99 is not a new assignment choice; existing page 99 placements can still run regular Study and Game with earlier content. The moved typed boards retain page 99 in their spaced-review keys; vocabulary, scrambles, and matches retain their unchanged text keys. The separate pp. 98–99 preview is cataloged only at assignment page 98. Five bilingual posters use the shared listening reader; Start Study opens ordinary page 98 Study only for the matching assignment. The poster examples do not enter the exercise pool.

### PU1 Unit 6 page 69: A Day Out

Page 69 is an assignable listen-only vocabulary preview, with three illustrated posters, hotspots and original PB and AB thumbnails. Start Study uses the normal Study flow for the assigned learner; library browsing from another assignment does not change placement. Poster examples do not enter Study or Game.

Unit 6 regular Study is assigned under p. 69 vehicles and places, p. 71 there-forms and homophones, p. 72 zoo animals and Let’s (pp. 72–73), and p. 74 habitats (pp. 74–75). P. 70 remains a library-only story preview. P. 78 retains the poem-related bank, and p. 81 keeps cumulative review. Two p. 81 exercises are also available earlier: the tiger colour match on p. 72 and the jungle scramble on p. 74. All moved typed boards keep their original review keys.

For illustrated previews in every course, use the approved PU3 Unit 9 pp. 109 and 111 references for the recurring Tom and Mia designs, not just the visual style. Carry the same stable face shapes, features and hairstyles across lessons, and keep the recurring parents consistent. Vary eyes, eyebrows, mouth and gaze to fit what each character is doing; avoid copying a fixed grin across scenes.


## Local candidate: independent preview assignments (2026-12-22)

The existing preview library adds a current assignment section and a pending-count badge on the unchanged home button. Manual stable IDs are independent of regular placement. An assigned preview launches its own existing reader and page-specific Study; the selected runtime content is temporary and restored from the student placement on completion/exit. Finishing a detached preview records its own completion marker and SR outcomes, not the other preview or a forced regular placement advance. Article sessions keep their established isolated study data. Current Act3 retains its existing selector; detached Act3 uses page-only entries and its actual counts. Phonics special progression remains current-page-only in this candidate. Listen-only readers with no direct practice may be explicitly marked read without session credit; those with direct scoped practice complete after that practice.

Review fixture: serve-quiet-review.cjs serves the genuine app with fictional in-memory profiles, loopback-only, with network connections restricted to the local origin. The available PU3 U9 p107 and p111 real previews demonstrate the feature; p110 now has its own authored preview (see below). The existing real UI, not a simulated screen, is used. Candidate is not deployed. Legacy browser tests expecting automatic dialogs need migration before release.

### PU3 Unit 9 p.110: On Holiday

The vocabulary preview reuses the three approved October v3 posters. The catalog entry is assignable separately from placement; Start Study draws five words and five sentence-based exercises from the existing p.110 bank only. The three additional existing study words (beach, sunglasses, over) remain in the assigned bank. No study records or content IDs were changed.

### PU2 Unit 9 p.107: Feelings and opinions

Approved four bilingual posters are a further visual quality benchmark alongside PU3 U9 pp.109 and 111. In paired adjective illustrations, teal cause and orange feeling cards share a scene, with an arrow, expressive consistent character identities, and separate audio for each form and example. Preview is assignable; its Start Study selects the existing p.107 bank only. The five adjective pairs and circus/acrobat/net/day trip extras are preview-only for now; the existing 11 vocabulary, 8 scrambles, 11 pairs, 6 missing-word boards and 8 find/fix items are unchanged.

## PU3 Unit 4 pp. 50–51 Plants
A separately authored large bilingual tomato-plant diagram introduces six core plant parts; 31 contextual article vocabulary cards follow, arranged by Pupil’s Book page. Design quality benchmark: approved botanical artwork Dec 23, 2026, featuring clear botanical forms, warm textured gouache, and accurate labels. Reader uses cropped Pupil’s Book text with per-sentence original audio (tracks 2.13/2.14), phrase playback and contextual Chinese. The first article title is not narrated on its track and uses the verified teacher-voice heading. The page-50 preview is assignable; the Start Study button opens isolated ArticleStudy with 37 recognition items and six scan-based gap-fill sections (25 answers) with original section audio. A student assigned this preview while on an earlier regular Study page completes only this preview; the placement and existing normal SR records remain unchanged. Page 50 has an empty regular item bank, and page 51 is the second half of the preview.

## Study-content audit corrections (30 December 2026 candidate)

Corrected confirmed ambiguous exercises, impossible Missing Word hints and missing Chinese glosses. All three-pair Sentence Match boards continue drawing from a single page; the three undersized pools now have additional vetted pairs. Identical displayed answers that are valid remain interchangeable. Corrected ordinary vocabulary/scramble and match strings have explicit SR aliases: existing historical keys are read using either identity, and fresh outcomes use the corrected canonical key without double-counting a resumed run. The scoped starter `bag` item remains distinct where the original wording is still active. Typed boards retain their authored IDs. Study and Game resolve the Chinese meaning and vocabulary media from the most recent eligible supplying lesson, not the student's current assignment; retained earlier review items therefore keep their proper meaning when a word is reused across units. Existing saved sessions and progress record formats are unchanged. The teacher history popup uses the same alias resolver. Generated lesson groups must be rebuilt after content or translation edits.

### PU3 Unit 7 p.83: Jobs
Three illustrated bilingual jobs posters use individual English dictionary pronunciation and teacher-voice example sentences. The UK/US lorry and truck labels are separately clickable. The new assignable note links the existing p.83 Study bank without changing practice items, review IDs, or regular placement.

### PU3 Unit 7 checkpoints
Page 83 remains jobs. Page 85 reviews if/when with new contextual story and grammar vocabulary (Spain, Spanish, tour, address, boat ride, perfect, follow, remember, grow up, competition, prize), not repeated jobs. The combined pp.86–87 assignment uses p86; existing p87 learners are remapped locally and the original typed review IDs retain srPage 87. All existing scrambles, matches and typed items stay unchanged; the duplicate adjective is deduplicated.

### PU3 Unit 7 p.85: If and When
Six approved bilingual illustrated posters introduce the eleven contextual words and explain time vs condition, clause order and third-person present simple verbs. Individual dictionary pronunciations, child-voice examples, and teacher rule narration are clickable. The assignable reader starts existing p85 Study, including the reassigned vocabulary, without modifying practice boards.

### PU3 Unit 7 pp.86-87: Personality and Appearance
Eight bilingual posters explain all 20 adjectives, personality versus appearance questions, singular/plural forms, and is/are, have/has got and look like. Dictionary audio, child-voice examples and teacher narration have separate clickable targets. Both textbook pages share the p86 assignment and Start Study checkpoint; the historical p87 typed review IDs remain preserved.
### Think 1 Unit 10 pp.96–97 previews
The original town forum reader is upgraded with illustrated bilingual article vocabulary, its official recorded sentence/phrase/word audio, and seven section-based gap-fill activities. Think 1 article/story Study starts directly with gap-fill (no word recognition), with zero recognition words recorded in the completion marker. Younger levels keep their existing recognition stage. One interactive original reader is shown without a duplicate. The separately assignable p97 preview uses ten illustrated compound-noun/adverb posters (including WB p93 recap), with individual dictionary, teacher rule, and child-example audio. The p97 note identity is independent of the existing paired p96–97 Study bank via regularStudyPage 96. No vocabulary/typed board keys, placement, or previous SRS records are moved or duplicated.

### PU2 Unit 9 p.109: Comparing things

The six-poster interactive notes review more/less + adjective + than, short adjective comparatives, and irregular comparative forms. The reader opens the existing assigned-page Study session through the catalog. All existing p.109 vocabulary, sentence scramble, sentence match, missing-word, and find-and-fix items are unchanged.

### PU1 Unit 6 pp.72–73: zoo animals and Let's
The two assignable notes are independent Study checkpoints. P72 zoo vocabulary, animal sentence scrambles, and animal matching use the p72 bank. P73 moves the existing Let's sentence and typed exercises unchanged, retaining the old typed srPage 78 identities, and introduces six illustrated contextual suggestion vocabulary entries. No placement or student data migration. The p73 grammar posters cover base verbs, suggestions, agreement, and polite alternatives/refusal. Both use the same bilingual illustrated reader, with dictionary pronunciation, child examples/dialogues and teacher narration.

### PU3 Unit 4 pp.52–53: Rama and Sita
The story preview introduces 23 bilingual illustrated vocabulary cards and five visual character/location guide cards before the original reader. Use distinct character illustrations, names and short descriptions as the benchmark for future story previews. Standalone British dictionary vocabulary audio is preferred over extracting individual words from the original story. The 33 sentence and eight paragraph cues preserve the official narration. ArticleStudy has eight baseline-aligned gap-fill sections, 24 answers, separate fully masked study images, and normal PU3 recognition first; no ordinary SR or student placement data is rewritten. For Think 1 articles and stories, omit recognition and use only gap-fill in Study.
