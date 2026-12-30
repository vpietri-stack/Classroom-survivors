## Resume prompts and automatic notes (6 November 2026)

Login refreshes the eligible 预习笔记 button before recovery lookups. Study is
prompted first, then Game after Study is declined. Declining either prompt keeps
its saved session/button and advances the login continuation. Notes open only
after all offered sessions are declined. Accepting either session releases the
notes continuation but defers display until `goBackFromGameSelection` returns to
the main greeting; the game-selection screen itself does not count. Automatic
notes are consumed once per login, use the current assigned page, and recheck
completion. Recovery continuations are cleared on detach/new login and guarded
against account changes. Existing note eligibility and completion rules remain.

## Student startup stages

The student entry point can authenticate before its lesson runtime finishes loading. The authorized account is held until the runtime is ready. The shell displays course loading and a reload option if startup stalls or a required resource fails. See [startup recovery](03-frontend-core.md#student-startup) for the one-time retry and profile handoff. The dashboard keeps its existing startup path.

# Authentication, Sessions & Version Watchdog

> **Last verified:** 2026-09-25 · **Part of:** [Classroom-survivors Repo Wiki](README.md)

**Owner files:** `frontend_auth.js`, `api/src/functions/login.js`, `api/src/functions/shared/auth.js`, `version.json`, `sw.js`, `DEPLOY_VERSION_STAMP.md`

`frontend_auth.js` (2089 lines) owns login, the session token, every analytics flush path,
restart telemetry, and the version watchdog. The current deploy stamp is **`2026-09-25a`**
(`version.json:2` = `frontend_auth.js:16` = `index.html:731`).

---

## 1. Login flow

Entry: `DOMContentLoaded` → `initAuth()` (frontend_auth.js:733, 909).

```mermaid
sequenceDiagram
    participant P as Page (DOMContentLoaded)
    participant A as initAuth()
    participant S as Profile/Login UI
    participant API as POST /login
    participant F as finishLogin()
    P->>A: DOMContentLoaded
    A->>A: testMode=true? (frontend_auth.js:914) → fake user, jump to greeting
    A->>S: savedUsers.length>0 → showProfileSelection() : showLoginScreen(true)
    S->>API: loginWithProfile(user) asks to resume this ID with its scoped token or verify an old profile
    API-->>S: 200 {token, id, fullName, avatar, role, classTime, book, unit, page, srState, sessionCount, targets, analytics, needsPasswordChange, vsPromoSeen}
    S->>S: 401 opens password sign-in for that student
    S->>S: network error → offline fallback to cached profile (_offlineFallback, 1126–1136)
    S->>F: acceptSession(data) then saveUserToLocalAndStart()
    F->>F: role BM/admin → redirect teacher_dashboard.html (1432)
    F->>F: bindUnloadAnalyticsFlush() + bindLastBreathBeacon() + restart telemetry
    F->>F: queueDeviceInfoEvent() + flushAnalyticsOnLogin() (immediate beacon)
    F->>F: needsPasswordChange? → showChangePasswordScreen / !avatar? → showAvatarSelectionScreen
```

Roles & screens:

| Role | Path |
|---|---|
| `student` | Normal flow; greeting screen (`finishLogin`, frontend_auth.js:1512). |
| `BM` / `admin` | `window.location.href = 'teacher_dashboard.html'` (frontend_auth.js:1432). |
| testMode | `?testMode=true` + name/avatar/book/unit/page params → fake `authActiveUser.id='test-mode'`, no network (frontend_auth.js:914–951). |

The profile picker reads `savedUsers` and `activeUserId`. Successful sign-in writes a profile without a token or password. An old profile may supply its old password for the first verified login. Other profiles, offline copies and unwritable storage can still contain legacy data. UI states live in
`profileSelectionOverlay` / `loginOverlay` / `changePasswordOverlay` / `avatarSelectionOverlay`
(index.html ~70–115).

**Per-account key scoping (2026-09-16a).** The queue/SR keys used to be global, so on a shared
device one login inherited and flushed another student's leftovers (reproduced: test accounts were
served a classmate's vocab). Session-scoped state now lives under a `_<studentId>` suffix:

| Base key | Scoped as | Written by |
|---|---|---|
| `csAnalyticsQueue` | `csAnalyticsQueue_<id>` | `persistAnalyticsQueue` (via `persistedQueueKey()`) |
| `csPendingSRState` | `csPendingSRState_<id>` | `persistPendingSR` |
| `csPendingSRIncrement` | `csPendingSRIncrement_<id>` | `persistPendingSR` |
| `csPendingSRSeq` | `csPendingSRSeq_<id>` | `persistPendingSR` |
| `csConfirmedSrSeq` | `csConfirmedSrSeq_<id>` | `persistConfirmedSrSeq` |

`migrateScopedKey(base)` does a **one-time adoption**: if the scoped key is absent but the legacy
global key exists, copy then delete the global — so pre-09-16 installs keep their pending state.
`queueDrain` diagnostics read scoped-then-legacy. Keys that are *not* per-account: `savedUsers`,
`activeUserId`, `csPageHeartbeat`/`csCleanUnload`
(page-lifecycle breadcrumbs). See [Data Model](11-data-model.md) for the full localStorage inventory.

Both saved-profile and password login reach `finishLogin()` after the runtime is
ready. Before any restart or login event can overwrite a durable queue, clear
the old volatile state and receipt set, then restore the selected student's
queue, pending SR and confirmation watermark. Read the restart breadcrumb
before minting a new page session. Selecting a profile after scripts load and
signing in while scripts are still deferred must produce the same result.

A student tab keeps its own login token in memory even if another tab switches
profiles. An offline cached login holds uploads until that profile reconnects.
The server remains responsible for authenticating every request.

When the saved profile list is unavailable or unreadable, offer password
login. Leave the stored queues alone. Restore the sign-in controls after a
successful login and clear both inputs so a sibling can use Add User in the
same tab. An authenticated student can continue online even when caching
the profile fails. The save watchdog also covers a silent sign-in attempt. A smaller
per-owner copy of pending completions survives a failed full queue write or
a separate tab replacing that queue. Login merges by event ID. Only an
explicit acknowledgement removes a pending completion. An exercise-only
response cannot clear another tab's newer spaced-review state.

Keep the page open to retry when the Study result has neither a receipt nor
a durable copy. The result holds the screenshot reminder and target until
confirmation. On a late receipt, merge any missing session into the local
history once and refresh the result and home target displays. Eligibility
rules remain in the existing counter.

## 2. Session token lifecycle

- **Creation**: server mints an HMAC-SHA256 JWT-shaped token on `/login`
  (`api/src/functions/shared/auth.js`), with account ID, current role, session revision, issue and expiry times and an optional change-only purpose.
  **TTL = 30 days** (`DEFAULT_TTL = 30*24*3600`, auth.js:21). The server derives the acting
  identity from the token — it never trusts a client-sent student id for scoping
  (frontend_auth.js:18–22 comment).
- **Storage**. Requests use this tab’s session. A student can resume using `csStudentSession_v1:<path>:<encoded ID>` in local storage. Returning to the picker releases the active token and keeps remembered access. Treat this as a trusted-device convenience, never as a privacy barrier between people sharing an unlocked tablet. BM/admin dashboard access uses `csStaffSession_v1` in session storage. The former global token is ignored. A verified admin may explicitly choose **Remember this private browser** from the dashboard. A separate scoped record stores only the server-issued expiring session token and minimal profile identity; no password is stored. The shortcut makes an online resume request, validates the live account ID and admin role, and never restores offline staff access or supplies a default token for student requests. The original token expires after the existing 30-day server lifetime. Back to profiles retains the shortcut; Logout or Forget this browser removes it. BM and student access are unchanged. Never enable this on a shared device.
- **Transport**: `apiFetch()` (frontend_auth.js:32) attaches `X-App-Key` (from
  `getAppKey()`) always, and **`X-Auth-Token`** when a token exists (:44). It deliberately does
  NOT use `Authorization`: Azure SWA's managed-functions proxy overwrites that header with its
  own host token, so `X-Auth-Token` is the only header that reaches the function intact
  (frontend_auth.js:40–44; `api/src/functions/shared/auth.js:10–12`).
- **Validation and expiry**. The server checks signature, expiry, live role, purpose and session revision. On 401, the save flow can try the same student once, then shows the sign-in action. An offline profile keeps practice local until the same account reconnects.
- **Renewal**: every fresh login (profile tap, silent relogin, offline-retry) stores the new
  token. There is no client-side refresh timer; the watchdog + banner are the UX recovery.

## 3. Analytics flush pipeline

State: `analyticsQueue` is hydrated from localStorage (`csAnalyticsQueue_<id>`) at student sign-in —
`teaching_content.js` (`loadPersistedAnalyticsQueue` / `persistAnalyticsQueue`). Queueing:
`queueExerciseEvent()` (:164), `queueSessionEvent()` (:211), `queueDeviceInfoEvent()` — each event
carries a stable `eventId` + page-session `ps` stamp + **`ownerId`** (2026-09-16a), then
`persistAnalyticsQueue()` + `scheduleAnalyticsFlush()` (:325, 2s debounce).

`flushAnalytics` (:544) applies, in order, before shipping: drop foreign-`ownerId` events → sort
`type:'session'` events to the front (2026-09-16b) → take at most `MAX_BATCH` = **200** events →
attach the SR payload as a **delta** when one is pending (2026-09-16c). Full details in
[Telemetry & Data Delivery](14-telemetry.md).

```mermaid
flowchart TD
    Q["event queued → persistAnalyticsQueue() (localStorage csAnalyticsQueue_<id>)"] --> D["scheduleAnalyticsFlush(): 2s debounce (frontend_auth.js:325)"]
    D --> F["flushAnalytics() (frontend_auth.js:544) — fetch keepalive:true"]
    F -->|200 + full ack| CLR["drain queue + clearPersistedSR()"]
    F -->|200 + missing acks| KEEP["keep queue + restore srPendingState/delta (ack discipline)"]
    F -->|401 first time| RL["trySilentRelogin() (:882) → retry once"]
    F -->|401 still| BAN["registerUpdateBanner('save-401') (:960)"]
    F -->|network throw| REQ["noteFlushNetworkFailure() (:931) → re-queue + persist"]
    REQ -->|5 straight| SB["registerSaveBlockedBanner() (:941) — orange, ad-blocker wording"]
    subgraph unload paths
      PH["pagehide / visibilitychange hidden"] --> UB["flushAnalyticsViaBeacon() (sendBeacon, queue NOT cleared) (:472)"]
      PH --> LB["csLastBreathBeacon(cause) — diagnostic device event, fires even with empty queue (:818)"]
    end
    subgraph login paths
      FIN["finishLogin()"] --> LF["flushAnalyticsOnLogin() — non-blocking beacon"]
      FIN --> RD["csDetectRestartAndQueueDiagnostic() — one diagnostic:'restart' event after a hard kill"]
      FIN --> DR["request a receipt immediately for a queued session"]
    end
    subgraph completion paths
      GO["study/VS/uno/gomoku game-over"] --> DL["flushAnalyticsWithDeadline(4000) (:756) — AWAIT before end screen"]
    end
```

| Flush path | Trigger | Transport | Queue cleared? |
|---|---|---|---|
| `scheduleAnalyticsFlush` → `flushAnalytics` (:325, :544) | debounced queue | small first request uses keepalive, large or failed foreground uploads use ordinary fetch | only on full ack |
| `flushAnalyticsViaBeacon` (:472) | `pagehide` / `visibilitychange:hidden` | `navigator.sendBeacon` (text/plain Blob), fallback `fetch keepalive`; token+appKey travel in the **body** because SWA drops query params on POST | **never** — server de-dup by `eventId` makes re-send idempotent |
| `flushAnalyticsOnLogin` (:787) | student login, immediately | beacon if queued | never (2026-08-28a startup-kill fix) |
| `flushAnalyticsWithDeadline(4000)` (:756) | game-over / session-complete screens (callers **await**) | retried `flushAnalyticsOnGameOver()` (:732, 3 attempts @ `400 * attempt` ms) raced against the deadline | via inner `flushAnalytics` |
| `csLastBreathBeacon` (:818) | pagehide/beforeunload/hidden | one-shot `device` event with `diagnostic:'lastBreath'` + breadcrumb snapshot | n/a (diagnostic only) |

Only one foreground batch per login can consume pending SR. A foreground
retry uses ordinary fetch after a connection failure, even for a tiny payload.
The end screen waits up to 4 seconds. An unfinished connection gets an abort
signal after 12 seconds. A session still awaiting confirmation has three
additional visible-page retries after 5, 15 and 45 seconds. Coming online,
returning to the page, manual retry and the next login also seek a receipt.
The Study card's retry resends existing event IDs without finalizing again.

**Ack discipline (2026-09-03a, "Doris silent-200")** — `flushAnalytics` drains the
persisted queue only when the response's `addedEventIds` ∪ `duplicateEventIds` accounts for
**every** shipped `eventId`. Modern replies must also echo the sent SR sequence.
An event-only legacy receipt omits both SR fields and cannot advance the
watermark. A silent, mismatched or partial 200 leaves the events and pending SR
delta available for retry. Later practice can add to the delta while a save is in flight.
The contract is encoded in `test_session_flush_deadline.js` and
`test_banban_pending_progress_browser.js`. These cover full-ack drains / silent-200
keeps the queue / partial-ack keeps the queue / restart diagnostics carry the device signature
(`csPageHeartbeat` → `pageState.dev`, e.g. `iPhone|tp5|wx`).

The selector uses the full in-memory SR state. A save carries the unacknowledged
changes as `srState` with `srDelta: true` and a monotonic `srSeq`. When a daily
advance is pending, `srIncrementSeq` identifies the original increment across
retries even if later results raise `srSeq`. Acknowledging one snapshot leaves
newer work pending. On login or reconnect, apply only newer pending changes
over the server profile. See [Telemetry](14-telemetry.md#sr-delta-sync-why-the-completion-packet-is-a-few-kb).

### Save notices during practice

The student shell loads `practice_save_status.js` independently of optional
diagnostics. A failed Study, UNO or Gomoku checkpoint adds a Chinese warning
with Retry inside the activity and on Home. The active retry captures current
work. A paused retry checks for a newer local run first. Success here means
the device accepted a checkpoint, with no promise about server credit or future
browser eviction. Effects can be unavailable and practice must still advance.

Completion uses the existing event ID and the active account. Pending game
results and Home use the same session receipt as Study. A saved session with
a missing or mismatched pending answer delta still gets the keep-open warning.
Retry reuses the event, retries local storage and foreground delivery, and
leaves the warning in place if saving fails. Reset clears the previous
profile's notices. Only acknowledged sessions count toward the target.

## 4. 2026-08 session-refresh saga (root cause → fix history)

Student referenced in repo docs by a database handle (real name withheld here) — iPad, iOS 26,
WeChat WKWebView + Safari.

> **Round numbers follow `HANDOFF_SESSION_REFRESH_FIX.md`** (R6–R9 exist there); the deploy **stamp**
> is the unambiguous identifier, so use that when cross-referencing. R8/R9 were previously missing
> from this table and are filled in below.

| Round / date | What was proven | Fix shipped (stamp) |
|---|---|---|
| R1 2026-08-25 | Completion record shipped fire-and-forget; WebKit killed the page ~1 s after the completion overlay; session lost everywhere. Server data: only she lost sessions; no reload code exists in student paths. | `flushAnalyticsWithDeadline(4000)` awaited by all 4 completion paths; `saveActiveUserToCache()` never throws (quota → trim analytics mirror to last 500); `test_session_flush_deadline.js` added. (`2026-08-25a`) |
| R2 2026-08-26 | Mum's video: mid-session Safari banner 此网页已重新载入 = WebContent process kill; kills also strike at page start (zero events some days). | **Restart telemetry**: page-session id `ps` on every event, kill-surviving breadcrumb `csPageHeartbeat`, `pagehide` clean-unload marker, one `diagnostic:'restart'` event on next login. (`2026-08-26b`) |
| R3 2026-08-27 | Telemetry showed the two "restart" diagnostics were self-read artifacts — detection ran after the new page session was minted. | `finishLogin` order fixed: detection **before** `csNewPageSession()`/`csPageHeartbeat()` + same-`ps` guard. (`2026-08-26c`) |
| R4 2026-08-28 | Startup kills inside the first 2 s left a total blackout (not even the login device event). | `flushAnalyticsOnLogin()` immediate forced beacon on login. (`2026-08-28a`) |
| R5 2026-08-29 | Real data-loss root cause #1: her Cosmos doc had grown to 5,573 events / 1.37 MB → ~26 s upserts → 4 s deadline + SWA timeouts silently dropped saves; #2 memory spike → WebKit crash. | Manual archive+trim; **server auto-archive** in `saveAnalytics.js` (≥700 events → archive, keep 90 days of sessions + 500 recent); `test_auto_archive_analytics.js`. (`e275195`) |
| R6/R7 2026-09-03 | The refreshes were never the data-loss vector: her fetch flushes got ok-looking 200s while **nothing persisted** ("silent-200") for 6 days; queue was being drained on lies. | Server `saveAnalytics` returns per-event acks + `delivery_diag_saveAnalytics` telemetry doc; client ack discipline (§3); tests updated. (`2026-09-03a`) |
| R8 2026-09-04 | Even *acked* events could vanish: two concurrent flushes read the same doc and last-writer-wins erased the other's writes (measured 33% loss under a 15×2 concurrent-POST probe). | IfMatch/`_etag` optimistic concurrency with ≤4 retry-merge rounds; PK-safe point-writes for the 93 legacy null-PK docs; `test_speech_hygiene.js` (AudioContext leaks were the *other* kill vector). |
| R9 2026-09-08 | Long-term student hit an all-cooldown pool → session dead-ended to the menu; the page-advance decision evaporated; CHECK rejected correct placements. | Cooldown floor (least-overdue, never null) + sticky `csPendingPageAdvance` + `normMatchText` + `queueDrain` login report. (`2026-09-08a`) |
| R10 2026-09-10 | A stuck "saving" flag and obsolete SR updates kept re-riding flushes forever. | SR newer-wins gate (`srSeq` / `confirmedSrSeq`; client drops anything ≤ server-confirmed) + stuck-flag fix. (`2026-09-10a`) |
| R11 2026-09-16a | Her PC **froze the page**; separately a classmate's test accounts saw **her** vocab. | Content blocker → `ERR_BLOCKED_BY_CLIENT` on every API call → unbounded queue → `JSON.stringify` threw `Invalid string length` synchronously, escaping the catch. Plus global localStorage keys let one login inherit another's queue. → 500-event backpressure cap, 200-event chunks, stringify guard; per-account scoped keys + `ownerId` tags + in-memory reset on login (§3); save-blocked orange banner (§5); API bypass in speech `patchedFetch` ([Speech](08-speech.md)); self-service `updateStudent` placement ([Backend](10-backend-api.md)). (`2026-09-16a`) |
| R12 2026-09-16b | ~60 exercises delivered, **0 sessions** confirmed; the end screen hung "slightly longer". | Session records queued last but re-queued to the front on every failure → session-first ordering before batching; completion retry backoff 800→400 ms (the screen awaits it, so the waits *were* the hang). (`2026-09-16b`) |
| R13 2026-09-16c | One long-enrolled account failed **every** flush with `Failed to fetch`, no server contact at all. | 65KB full-state SR packet > Chromium's ~64KB keepalive cap, and it rode along on small in-session flushes too → SR **delta sync** (`extractSRDelta` + `srDelta` flag + server merge). (`2026-09-16c`) |

Sources: `SESSION_REFRESH_ROOTCAUSE_2026-08-25.md`, `HANDOFF_SESSION_REFRESH_FIX.md` (§R6
supersedes earlier rounds; **R11–R13 have no root handoff doc yet — this table is their only
write-up**), `HANDOFF_SESSION_FIX_FULL.md` (July beacon-401/WeChat fixes; its
"deployment gap" section is obsolete). Standing verdict: the app has **zero automatic reload
paths** (`sw.js` passive; watchdog banner is user-tap-only; only `showReloginOverlay`'s force
button reloads) — the forced refreshes are external WebKit kills.

## 5. Version watchdog (the self-heal that reaches WeChat)

WeChat's iOS in-app WebView is a WKWebView: **no `navigator.serviceWorker`** (so `sw.js` never
installs there) and aggressive caching that ignores `Cache-Control`. The watchdog is the
SW-independent rescue:

- `startVersionWatchdog()` (frontend_auth.js:1103): first `tick` at 5 s after load, then every
  **60 s**; fetches `version.json?v=Date.now()` with `cache:'no-store'`.
- `_versionGreater()` compares the release stamps; an equal, older, or invalid stamp does not show an update.
- A confirmed newer release shows `班班已更新，点击刷新页面即可继续` on both student and dashboard pages. Clicking it refreshes the same URL with a cache-busting query parameter without clearing sign-in or local progress.
- An analytics save that still returns 401 after silent recovery shows a separate sign-in action. The two cases do not imply each other: sign-in does not suppress later update checks, and a confirmed update takes precedence over sign-in and connection warnings.

### Save-blocked banner (orange) — a different failure, different advice

`registerSaveBlockedBanner()` (:941) exists because a **red "re-enter your password"** banner is
the wrong instruction when nothing is wrong with the login. Detection is `noteFlushNetworkFailure()`
(:931) / `noteFlushNetworkSuccess()`: a flush whose `fetch` **threw** (blocked / offline / timeout)
while the page itself loaded fine points at a content blocker or captive portal eating the API host —
not a server problem. After `NET_FAIL_BANNER_AFTER = 5` consecutive network throws it shows an orange
(`#92400e`) `role="alert"` banner reading
`⚠️ 保存被浏览器拦截 — 请检查广告拦截器 (uBlock/AdGuard) 是否阻止了本页面，然后点击重试`.
It reuses the `appUpdateBanner` element id (so only one banner shows at a time), and tapping it
resets the streak and retries `flushAnalytics()`. Any successful flush zeroes the streak.

| Banner | Color | Trigger | Intended user action |
|---|---|---|---|
| App updated | red | confirmed newer version | refresh the current page |
| Unable to sync progress | red | save still returns 401 after silent recovery | sign in again |
| `registerSaveBlockedBanner` | orange | 5 consecutive **network-throw** flushes | disable/allowlist uBlock–AdGuard, then retry |

**THREE-STAMP RULE** — all three must be byte-identical after every deploy:

| # | Location | Current value (2026-09-25) |
|---|---|---|
| 1 | `version.json` `"version"` | `2026-09-25a` |
| 2 | `frontend_auth.js:16` `const APP_VERSION` | `'2026-09-25a'` |
| 3 | `index.html:731` `frontend_auth.js?v=` | `?v=2026-09-25a` |

Enforced by `test_deploy_stamp_sync.js` (73 lines, **first** in the `npm test` chain): parses all
three, fails the run on drift, and is the reason a stamp drift cannot be committed through the
normal test gate. Full write-up: `DEPLOY_VERSION_STAMP.md`. A mismatch = permanent red banner
for everyone (live version stays "greater" than the running stamp) or stale builds that never
self-heal. Verified 2026-09-25: all three = `2026-09-25a` (bumped for the vocab-filename
regression fix; see [Frontend Core](03-frontend-core.md)).

**Sub-resource `?v=` counters are separate.** Non-`frontend_auth.js` scripts carry their own
integer cache-buster, bumped by hand when that file changes. `speech_engine.js?v=11`
(index.html:750) was specifically bumped in `2026-09-16c` because the API-bypass patch had been
*edited but never re-fetched* by browsers — a fix can sit undelivered behind a stale cache until
its counter moves. See [Speech](08-speech.md).

## 6. API endpoints called by frontend_auth.js

| Endpoint | Method | Where | Purpose |
|---|---|---|---|
| `/login` | POST | :713 (silent relogin), :799 (banner relogin), :1056 (profile refresh), :1169 (offline retry), :1262 (manual login) | Auth + fresh profile/token. |
| `/saveAnalytics` | POST | :479 (fetch flush), :422/:678 (beacon/last-breath URLs) | Event ingest + `srState`; returns per-event acks. |
| `/changePassword` | POST | :1331 | `handleChangePasswordSubmit()` when `needsPasswordChange` (admin reset). |
| `/updateAvatar` | POST | :1360 | `selectAvatar(emoji)` on first login / avatar change. |
| `/updateStudent` | POST | page auto-advance (`checkAndAdvancePageIfAllOnCooldown`) | **Self-service since 2026-09-16a**: a student token may update `book`/`unit`/`page` for its own `studentId` only. Previously every auto-advance 403'd, so a 43→48 page move could never stick server-side. Any other field still needs teacher/BM/admin. See [Backend API](10-backend-api.md). |

Auth attachment summary: header `X-App-Key` = deploy-injected client key (value lives in
CI secret `APP_CLIENT_KEY` → `app-config.json`; never in the repo); header `X-Auth-Token` =
session token; beacon/last-breath variants carry both in the JSON body instead (headers are
impossible on `sendBeacon`, and SWA drops POST query params).

## 7. Password change & avatar flows

- **Forced change**: login response `needsPasswordChange=true` → `showChangePasswordScreen()`
  (:1312) → `handleChangePasswordSubmit()` (:1320) POSTs `{id, newPassword}` →
  `showAvatarSelectionScreen()`.
- **Avatar**: `selectAvatar(emoji)` (:1356) POSTs `{id, avatar}` → sets `authActiveUser.avatar`
  → `saveUserToLocalAndStart()`. On profile-login flow, `!data.avatar` also routes to avatar
  selection (`handleLoginSubmit`, :1300).
- **Interrupted save**. Ordinary password sign-in stays on the current page and fixes the original student ID, even if a teacher renamed the login. On success refresh the cached username; pending work remains owned by that pupil and is retried. A forced change uses a change-only token until the replacement session arrives. The proposed teacher reset-code system is deferred; existing school password support remains unchanged.

## 8. Misc behaviors worth knowing

- `saveActiveUserToCache()` (:1402): rewrites the whole `savedUsers` cache after **every queued
  event**; quota-exceeded → retry once with analytics trimmed to the most recent 500 events.
- Target meter logic shared with dashboards: `selectStudentTarget()` (:1597, active → most
  recent past → nearest upcoming), `countCompletedSessionsForTarget()` (:1670) and
  `isUncountedShortLoss()` (:1694) — game-mode losses < 120 s of *survival* time don't count
  toward targets (anti-cheat; `TWO_MIN_RULE_START` = 2026-07-27, `TARGET_MIN_LOSS_SEC = 120`).
- Service worker: `registerAppUpdateServiceWorker()` (:851) registers `sw.js?v=APP_VERSION`
  (https/localhost only — WKWebView has no SW, which is why the watchdog exists).

## Update discipline

Any agent that changes code covered by this page must update this page in the same commit. The wiki is the single source of truth; skills/memory hold only behavior rules and point here.

## Remote incident diagnostics (2026-10-23)

The optional account-enabled remote recorder attaches after student login, stops on profile change, and observes API result timings plus progress acknowledgements. It does not change auth or progress queue semantics. See [Telemetry](14-telemetry.md).

## Preview-note login gate (27 October 2026)

The preview and production PreviewNotes module receives the server previewNotes map at login. Before applying pending local page advancement and at each automatic SR step, an unfinished registered note blocks advancement. After placement/content loads, finishLogin opens its four-page reader. Completion requires its following regular Study session; an interrupted session opens the reader again at next login. Completion is per student and can also be restored on a fresh device from the server.


## Local candidate: quiet login and contextual recovery (2026-12-22)

This candidate supersedes the historical automatic-prompt behavior above. Existing Study/Game recovery lookups fetch saved checkpoints without opening a dialog on login. Existing Continue buttons remain. The two existing new-session home buttons invoke requestNew and reveal an inline choice only when a matching saved checkpoint is available. Starting a game picker does not discard a checkpoint until a new game actually begins. Cancel leaves the old save. PreviewNotes refreshes the existing badge at login and on return to the home menu; no automatic reader overlay.
