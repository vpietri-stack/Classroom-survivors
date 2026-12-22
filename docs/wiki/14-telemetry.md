## Student startup stages

When existing opt-in client diagnostics are enabled, the boot event can include elapsed times for the visible student shell, sign-in request start, successful response, and lesson greeting readiness. The timings contain no credentials.

# Telemetry & Data Delivery

## Automatic compatibility diagnostics

The 14-day expansion uses a new trial and requires version 2. The browser
keeps confirmed WebGL support for that trial. Desktop and embedded-browser
signals are estimates. A launch mode is observed independently of install
prompts. Browsers that have no launch evidence remain ordinary browser visits.

Separate opening the login screen, waiting there, sign-in response and greeting.
Visible sign-in time subtracts hidden intervals. A resumed page and a new visit
after an earlier device report are flagged separately. API failure counters
group the same failures by operation and by HTTP class. Never add those groups.
Sample up to 120 visible animation-frame intervals for up to five seconds
during practice, excluding background intervals. These measure responsiveness
of the running page and cannot establish game frame rates.

The regular signed-in student configuration read asks for compatibility eligibility.
The separate survey defaults to off. Only an eligible account imports
`compatibility_probe.js`. The first snapshot waits for the greeting and an idle
opportunity. A small detached WebGL context is attempted only on a visible
greeting and released where supported. A busy page can report deferred.
The second snapshot follows an exercise/session checkpoint, normal microphone use
or a speech assessment, after 90 seconds or on hiding the page. Uploads are
best effort. The observer stops after 15 minutes, logout, expiry, rejection or
the two accepted summaries. A page closed early can miss the follow-up.

Browser families are estimates. Only the pilot's specific Android 11 T1 was
confirmed as iFlytek. WeChat is a separate browser profile from an external browser on the
same hardware. Profiles have random per-account rollout IDs in local storage.
Unknown permission, missing performance marks and deferred graphics are gaps
in evidence. A startup time covers sign-in start to lesson greeting when marked.
Reported storage is the browser's estimated remaining quota. Request and save
counts cover calls observed through the normal API wrapper. Snapshots can
overlap or come from different page visits, so never sum their counters.
No diagnostic recording, mic permission request, forced cache download,
install prompt, 3D game benchmark, raw user agent, lesson content or error
text is sent by this survey. Reports are linked to student accounts.

Before enabling, confirm family coverage and exclusions. Verify the candidate
API with isolated synthetic accounts including a nonparticipant, switched
accounts, repeated and offline submissions, stop, expiry and denied expansion.
During the pilot review five practice follow-ups, browser coverage, check time,
save confirmations and errors alongside existing practice histories. Investigate
any regressions before expanding. Missing reports can also mean no visit,
incompatible scripts or blocked communication. Home-screen installation and
representative game performance require separate validation.

BanBan requests location permission once per browser profile and origin. Later
student logins request a rounded fix only when the browser reports a current
grant. If the grant expires or permission is unknown after the first request,
login proceeds without another automatic prompt. A denial is recorded as a
`device` analytics event with `diagnostic: 'locationPermission'` and
`locationPermission: 'denied'`. The denial event carries no coordinates.
Previously saved location status counts as a prior request.

Optional speech practice (production 2026-10-28d) emits one final `speech_practice` summary on Continue, with practice/unassessed completion and targetHintCount; it earns no speech mastery or pronunciation grade. Attempt telemetry uses the fixed first-try threshold with actual retries in practiceAttempt. Late/account-switched results are discarded. Existing consent/quota/date gates remain solely responsible for temporary raw capture; this release does not reopen collection.


> **Last verified:** 2026-09-25 · **Part of:** [Classroom-survivors Repo Wiki](README.md)

**Owner files:** `frontend_auth.js` (queue/flush/beacon), `teaching_content.js` (persisted queue, scoped keys), `sr_engine.js` (`extractSRDelta`/`mergeSRDelta`), `api/src/functions/saveAnalytics.js` (acks/archive/diagnostics/delta-merge), `test_session_flush_deadline.js`, `test_auto_archive_analytics.js`

Why this page exists: in this deployment **the client cannot trust the network, and the server cannot see the network**. Students play on old iPads (Safari/WeChat webviews) that kill background pages within seconds, and the Azure Static Web Apps host has **no App Insights** — a silent 200 (or a request that never arrives) leaves no server-side trace. Every mechanism below exists to make data delivery survive page death and to make failure *detectable* after the fact.

## Delivery pipeline

```mermaid
sequenceDiagram
    participant G as Game/Study widget
    participant Q as analyticsQueue (memory + localStorage csAnalyticsQueue_<id>)
    participant F as flushAnalytics (frontend_auth.js)
    participant A as saveAnalytics (Azure Function)
    participant C as Cosmos (Students container)

    G->>Q: queueExerciseEvent / queueSessionEvent (stable eventId)
    Q->>Q: persistAnalyticsQueue() — mirror to localStorage
    Note over Q: 2s debounce (scheduleAnalyticsFlush)
    F->>A: POST events (fetch + X-App-Key + X-Auth-Token)<br/>OR sendBeacon with ?appKey= & authToken in body
    A->>C: read doc (query) → apply w/ eventId dedup → IfMatch replace (≤4 attempts)
    A-->>F: 200 {addedEventIds, duplicateEventIds}
    alt response accounts for EVERY shipped eventId
        F->>Q: drain queue, clearPersistedSR
    else silent / partial / network-failed
        F->>Q: KEEP queue (beacon re-ships next launch; server dedups)
    end
```

Key rules (each pinned by tests — see [Testing](12-testing.md)):

- **Every event has a stable `eventId`** (`ex_`/`se_`/`dv_` + ts + random). Server dedup makes re-shipping idempotent; the client never clears its queue on faith.
- **Ack discipline (2026-09-03a):** the queue drains ONLY when the 200's `addedEventIds + duplicateEventIds` cover every shipped event. A "silent 200" (ok-looking response, nothing persisted) or partial ack keeps the queue. This shipped after 6 days of a student's data vanishing on exactly such silent 200s.
- **Two transports:** normal `fetch` (headers carry app key + token) and `navigator.sendBeacon` / `fetch(keepalive)` for unload-time flushes (cannot set headers → key as `?appKey=`, token in body `authToken`; server reads both and never trusts body identity). `flushAnalyticsViaBeacon` (frontend_auth.js ~387) is the beacon path; `flushAnalytics` (~459) the fetch path.
- **Completion-time flushes are awaited with a deadline:** `flushAnalyticsWithDeadline(maxMs=4000)` (~581) — end screens await it before rendering, so an iPad being recycled can't hang the UI; `flushAnalyticsOnLogin()` (~612) drains whatever the last session couldn't (crash-reload beacon). `flushAnalyticsOnGameOver()` (~557) covers game-over.
- **SR state double-bookkeeping:** `srPendingState` is persisted (`csPendingSRState`) at mutation time and cleared only on ack — an app-kill between finalize and flush can't drop spaced-repetition progress.
- **Events are owner-tagged (2026-09-16a):** every queued event carries `ownerId: authActiveUser.id`, and `flushAnalytics` filters out any event whose `ownerId` differs from the active login before shipping. Without this a leftover from account A flushes under account B's name (reproduced: test accounts received another student's vocab). See [Auth & Versioning](04-auth-versioning.md) for the per-account key scoping that complements it.
- **Session records jump the queue (2026-09-16b):** session events are re-sorted to the FRONT of `analyticsQueue` before batching. The session is queued last by the game but matters most, and a failed completion flush re-queues its whole batch to the front — so an unsorted session kept rejoining a pile it could never escape (~60 exercises delivered, 0 sessions confirmed in one student log). With sessions first, the session ack depends on the first small packet instead of a 60-event batch.
- **Completion retries back off fast (2026-09-16b):** `flushAnalyticsOnGameOver` waits `400 * attempt` ms (was `800 *`), capping added delay at ~1.2s. The completion screen *awaits* this function, so the old waits were exactly the "slightly longer" hang a child stares at. The 4s deadline plus next-login drain cover the rest.

## Boundedness: the queue must never be able to wedge the page

Every rule here exists because an *unbounded* queue turns a save failure into a frozen game — which is worse than losing data. Three layers, all added 2026-09-16a:

| Layer | Limit | Why |
|---|---|---|
| Enqueue backpressure | `analyticsQueue` capped at **500** events; over that, shed the oldest non-session first, then the oldest session if all 500 are sessions | When saves never succeed (content blocker, offline) the queue grows until serialization throws. Newest work + the session record matter more than a 300-event-old exercise. |
| Flush batch cap | **200** events per flush (`MAX_BATCH`), rest drains progressively via the 2s debounce | Keeps a single request body small enough to stringify and to fit keepalive limits. |
| Stringify guard | `JSON.stringify` is wrapped in its own try/catch; on `Invalid string length` it shrinks to the **oldest 50** events and `events.splice(50)`s so ack/drain accounting stays consistent with what actually shipped | The throw happens *synchronously, before* the enclosing `try`'s first `await` — so it would escape the existing catch and wedge the caller. This is the layer that makes "the page froze" impossible rather than unlikely. |

**Root cause (Val's PC log, 2026-09-16a):** a content blocker produced `ERR_BLOCKED_BY_CLIENT` on every API call → queue grew without bound → the next flush built a body so large `JSON.stringify` threw → page freeze. Detection aid added alongside: `noteFlushNetworkFailure()` counts consecutive *network* throws (fetch threw while the page itself loads fine = blocker/captive portal, not a server problem), and after 5 shows the save-blocked banner.

## SR delta sync (why the completion packet is a few KB)

`updateSRStateForSession` returns a FULL state (every entry copied), so a long-enrolled student's SR payload grows with their history. That collided with a hard transport limit:

> **The ~64KB keepalive cap (2026-09-16c).** Chromium caps `fetch(keepalive)` bodies at roughly 64KB. Over the cap the request fails with `Failed to fetch` **without ever contacting the server** — so not just the oversized flush fails, *every* flush does, because the pending SR rides along on small in-session batches too. A poisoned account hit this at 65KB of full SR state.

The fix ships a delta, not the state:

- `extractSRDelta(fullState, currentSession)` (sr_engine.js) keeps only entries with `lastSession === currentSession` — exactly the items touched this session.
- `finalizeSession` sets `srPendingDelta` + `srPendingIsDelta = true`. The **in-memory and persisted full state stay complete** (the next session in this page-load and the SR selector both need it); only the **wire payload** shrinks.
- `flushAnalytics` sends `body.srState = srWire` plus `body.srDelta = true`. **Absent flag = legacy full replace**, so an old client against a new server still works — the change is additive on both ends.
- Server-side, `saveAnalytics` merges the delta onto the stored doc by key-overwrite across `vocab`/`sentences`/`sentencePairs` (inlining the same semantics as client `mergeSRDelta`, since that helper lives client-side).
- On a failed/restore path the delta is restored alongside `srPendingState` (`srPendingDelta = srWire; srPendingIsDelta = srIsDelta`) so a retry ships the same delta rather than falling back to the oversized full state.
- Quota guard: when localStorage is near-full, the persisted pending-SR entry is stored as a **delta envelope** (`{__srDelta: true, delta}`); `loadPersistedSR` merges it onto the cached full profile state if available, else holds the delta alone.

## Crash/kill forensics (client side)

`csPageHeartbeat` writes `{ps, state, ts}` breadcrumbs on every exercise/session; `pagehide` sets `csCleanUnload='1'`. On next launch, if there was no clean unload and the heartbeat is stale, the client synthesizes breadcrumb events describing the dead page's last activity (frontend_auth.js ~317-344, with a self-breadcrumb guard added 2026-08-26c because localStorage is shared across tabs). `ps` (page-session id) ties every event to its page load, so a hard-kill restart can be correlated with the last delivered tail.

## Server-side accounting

`saveAnalytics` (full walkthrough in [Backend API](10-backend-api.md)) provides the other half of the contract:

- **Lost-update guard:** IfMatch(`_etag`) optimistic concurrency, ≤4 read-apply-retry rounds; on losing a race it re-reads and re-applies (dedup drops what the race winner already wrote). Root cause context: two concurrent flushes (crash-reload login beacon racing a dying page's in-flight debounced flush) both read the same doc and last-writer-wins — proven live 2026-09-04 at 33% event loss (50/150) under a controlled 15×2 concurrent-POST probe; the fix dropped post-fix loss to zero.
- **PK-safe writes:** 93 legacy docs have no `studentId` field (null-PK partition); point-writes branch on the field's presence (see [Data Model](11-data-model.md)).
- **Auto-archive:** at 700 events, trim to (90-day sessions ∪ 500 most recent), archiving the rest to `student_analytics_archive` docs — fail-safe (no trim unless archive create succeeded). Dashboards merge archives back via `getStudentArchive`.
- **Delivery diagnostics:** every accepted request upserts the single-slot doc `delivery_diag_saveAnalytics` `{ts, studentId, added, total, ua≤120, transport:'header'|'body'}` — best-effort, never fails the save. Forensic use: if a device's fetch flushes vanish again, its UA's *absence* here (while beacon-path events keep arriving) proves requests never reached the function (edge/network loss) rather than a persistence bug.

## Incident history (the case files this architecture was built from)

Full write-ups indexed in [Gotchas & History](15-gotchas-and-history.md). Summary:

| Date | Incident | Root cause | Fix |
|---|---|---|---|
| 2026-08-21→ | A student (name withheld) loses every completed session | completion flush was fire-and-forget; page process died ~1s after the completion overlay | awaited deadline flush + hardened cache writer (test_session_flush_deadline.js) |
| 2026-08-25 | "Forced-refresh" oddities after crashes | page-restart lifecycle | deadline flush primitives + self-breadcrumb guard |
| 2026-08-28→09-03 | 6-day "silent-200" blackout: client got ok-looking 200s, nothing persisted server-side, queue drained on the lie | server had no per-event acks; client trusted 200s | per-event acks + ack discipline + delivery diagnostics (2026-09-03a) |
| 2026-09-04 | Even acked events could vanish | lost-update race on whole-doc writes (no optimistic concurrency) | IfMatch/_etag retry-merge in saveAnalytics; PK-safe point-writes for legacy docs |
| 2026-09-08 | Long-term successful student hits all-cooldown pool → session dead-ends to menu; page-advance decision evaporates; stuck CHECK on correct answers | interval-doubling outruns sessionCount; fire-and-forget `updateStudent`; strict-equality on HTML-interpolated tile text | cooldown floor (least-overdue pairs, never null) + sticky `csPendingPageAdvance` + `normMatchText` in both CHECK handlers + `queueDrain` login report (2026-09-08a) |
| 2026-09-16a | Student's PC froze the page; another student's test accounts saw a classmate's vocab | content blocker → `ERR_BLOCKED_BY_CLIENT` on every API call → unbounded queue → `JSON.stringify` threw; localStorage keys were global, so one login inherited another's leftovers | 500-event cap + 200-event chunks + stringify guard; per-account key scoping with legacy migration + `ownerId` tags + full in-memory reset on login; save-blocked orange banner; API bypass in speech `patchedFetch`; self-service `updateStudent` placement |
| 2026-09-16b | ~60 exercises confirmed, 0 sessions confirmed for one student | session queued last, but every failed flush re-queued its batch to the front — the session could never escape the pile; the awaited 800ms-backoff retries were a visible hang | session-first ordering before batching + retry backoff 800→400ms (cap ~1.2s added delay) |
| 2026-09-16c | One long-enrolled account failed EVERY flush with `Failed to fetch`, no server contact | its 65KB full-state SR packet exceeded Chromium's ~64KB keepalive cap — and rode along on small in-session flushes too | SR delta sync (`extractSRDelta`, `srDelta` flag, server-side merge); in-memory/persisted full state untouched, only the wire payload shrinks; localStorage quota guard |

## Field-probing recipes (operator knowledge, sanitized)

- **Did a request arrive?** Query the `delivery_diag_saveAnalytics` doc (single slot = last accepted request only). Cross-reference the `type:'device'` events for that student's UA.
- **Concurrent-loss probe pattern:** N rounds × 2 parallel POSTs of unique eventIds → read back → count missing-after-ack. This is how the 33% loss was measured pre-fix.
- **Cross-partition reads:** never `container.item(id, id)` for legacy docs; enumerate ids then per-doc queries. See [Data Model](11-data-model.md).
- Forensics scripts under `api/` (`analyze_speech.js`, `analyze_devices.js`, `deep_dive_speech.js`) implement variants of these probes against live data — treat as production-touching.


## Speech collection observation (prepared 2026-10-15)

The existing delivery diagnostic's last accepted progress request additionally
records `serverSaveMs` (before the diagnostic upsert, excluding network time)
and `progressWriteRu`. No extra diagnostic write is added. Research control
statistics record the latest audio write charge/duration, outcome and accepted
counts/bytes. Read-only `api/speech_collection_ops.js status` reports these
without downloading audio or printing student identity. Last values are not
historical latency percentiles; retain private before/during/after snapshots
for the staged pilot. See [runbook](../speech-collection-rollout.md).

## Temporary remote incident recorder (2026-10-23)

`client_diagnostics.js` is nonblocking and inert until the signed-in student's
`clientDiagnostics` configuration enables it. The parent uses the usual game URL
and only reports the approximate incident time/device. No developer tools or
screen recording are needed. `Diagnostics` in the BM/admin student detail view
shows last upload, browser profiles, page starts, exercise checkpoints, errors,
and console messages; Enable for 7 days / Stop recording are authenticated controls.

The recorder captures bounded sanitized primitive console log/info/warn/error
messages (objects are omitted; Error messages/stacks retained), runtime/promise
and resource errors, app API timings, lifecycle/BFCache events, sparse long tasks,
15-second visible-page heartbeats, canvas sizes/counts, optional heap readings,
handwriting validation/target/accept/reject/skip checkpoints and speech-engine
messages. It does not record ink, audio, screenshots, form values, request bodies,
headers, or console object dumps. Browser heap readings are optional, not total
device memory. A missing exit callback is a clue, never proof of an OS memory kill.

Local keys start `csDiag_<deployment path>_<student id>_`: config, browser profile
id, per-tab queue and heartbeat, and sessionStorage tab id. Deployment paths and
account ownership isolate preview/production and different students. At most 200
queued events / roughly 60K characters survive locally; saves debounce 750ms,
errors persist immediately. Each ten-second window admits at most 80 ordinary
events and eight error/resource events, preventing an error storm from causing
unbounded synchronous storage writes. Console formatting is also rate limited.
Uploads start after 2s, then normally every 30s (or
3s while draining); max 32 events / 16KB UTF-8, four-second deadline,
backoff to five minutes. Only explicit per-event acknowledgements drain queues.
Returning later replays surviving queues and previous-page breadcrumbs without
the legacy one-hour restart cutoff. Storage/transport can still be unavailable.
No dialogs or extra learner controls are introduced.

The dedicated `client_diagnostics` Cosmos container (`/studentId`, shared DB
throughput, 14-day TTL) never reads/writes Students or progress analytics.
Configuration documents have `id:'config'`, type `client_diagnostics_config`,
`enabled`, `endsAt` (hard client/server expiry), and `ttl:-1`. Legacy daily
profile documents have type `client_diagnostics_day`, at most 1000 events / 480KB,
and IfMatch retry/dedup. Teacher reads return only twelve latest daily records,
last 200 events each. The UI displays at most 400 newest events.

Setup: `api/setup_client_diagnostics.js --database <shared-throughput-db>
--student-id <id>` creates only the diagnostics container and enables a seven-day
trial. It refuses to provision new throughput. Local backend tests can use
`COSMOS_DIAGNOSTICS_DB_NAME` plus `COSMOS_DIAGNOSTICS_CONTAINER=client_diagnostics_test`
to isolate temporary trace data from all student records. Normal defaults follow
`COSMOS_DB_NAME` and `COSMOS_DIAGNOSTICS_CONTAINER` (default `client_diagnostics`).
Tests: `test_client_diagnostics.js`, `test_client_diagnostics_browser.js`.

Removal: stop/expire enabled accounts, remove script tags/hooks/dashboard tab and
endpoint/preflight/setup/tests, and remove the dedicated container after the
retention window if no longer needed. Do not change student analytics or SR data.

## Update discipline

Any agent that changes code covered by this page must update this page in the same commit. The wiki is the single source of truth; skills/memory hold only behavior rules and point here.

## Preview typed exercise events (2026-10-13)

missingWord/findAndFix events use the normal bounded analytics queue and store
curriculum location, stable ID/key, target sentences/answers and submitted response
in itemDetails. First-check SR outcomes use namespaced keys in the existing
sentences bucket, so extractSRDelta and the existing server merge work unchanged.
Matching remains one presentation board with three independently queued pairs.

## Preview-note Study metadata

A completed page-scoped Study session adds data.previewNote (catalog id, location, version, wordCount and exerciseCount) to the existing session/study event. Exercise events and SR use their normal paths; the same single Study session counts toward the weekly target. Reader taps and repeat visits emit no practice credit. The backend retains a bounded completion map independently of archived analytics.

## Permanent run lifecycle and seven-day verbose trials (2026-10-30)

`practice_telemetry.js` records `type: practice` events with `phase` start, complete, interrupted or error and a stable `runId`. Study, UNO, Gomoku and Vampire Survivors start hooks allocate one ID per actual run; exercise and normal completed-session events carry `practiceRunId`. These lifecycle events are not session/target credit. Explicit menu exit, logout/account change and starting another run have explicit reasons. A same-tab return with an unfinished persisted run is an inferred interruption, never a confirmed crash. BFCache pagehide/pageshow does not end a live run. A new independent tab does not declare another tab dead. A hard process kill may leave only a start without a completion.

The module uses deployment/account/tab-scoped `csPractice_` state and a sessionStorage tab key. Only small stage metadata is checkpointed, at most once per three seconds; start/end/error transitions persist immediately. Runtime/promise/graphics errors are redacted and limited to five per run. It rides the existing acknowledged analytics queue and archives; no new permanent endpoint or container is provisioned. No ink/audio/answers/form values are captured.

Detailed diagnostics v2 uses immutable `client_diagnostics_chunk` documents in the existing container. IDs hash the browser ID and ordered event IDs, making identical retries point-read/ack only. Each <=24KB request contains <=40 events (the browser sends <=16KB/32). Earlier chunks are not rewritten or evicted by a 1,000-event daily tail cap. Existing `client_diagnostics_day` records remain readable. Teacher history pages twenty chunks at a time with a continuation cursor, plus legacy records on the initial page.

A shared `_global/config` document with `scope: all_students` enables a bounded all-student trial. Individual enabled:false overrides it; global paused:true stops even individual captures. Only admin tokens can configure the global policy. Configuration is cached server-side for up to 30 seconds; client refreshes every five minutes and enforces hard expiry. A global expiry stops the school trial without disabling permanent lifecycle tracking.

`client_diagnostics_usage` documents atomically reserve up to 600 upload batches per student per UTC day across browser profiles. They count reservations (including failed attempts), not necessarily successful stored batches. The client also stops detailed capture at 15,000 events per UTC day and emits a budget marker. Retries/backoff and bounded local queues remain; quota exhaustion or errors never block gameplay/progress saves. Daily budget is independent of the permanent lifecycle queue.

Upload responses report measured successful-operation `readRU`, `writeRU` and server elapsed time. Heartbeats include cumulative per-boot uploads/failures/429 responses, sent bytes, queue drops, synchronous diagnostic storage-write count/time/max and sampled main-thread timer delay. These are partial diagnostic samples, not an invoice, a causal slowdown measurement or total native/WASM memory. Missing final uploads can omit the last samples.

`api/client_diagnostics_ops.js --database <explicit-db> --action enable-all --days 7` starts the trial; `stop-all` pauses it; `status` reports policy, daily reservation volume and latest heartbeat measurements. Optional `--out` writes a private report. It touches only diagnostics, never Students/progress. Database and diagnostics container must be explicit for each environment: hosted preview uses Val-EslApp/client_diagnostics_preview; production uses Val-EslApp/client_diagnostics. Pass --container client_diagnostics_preview when using the operator helper on preview. Val-EslApp-Test is only the local test database.

The teacher Diagnostics tab labels/filters practice, error, speech and performance records and shows run lifecycle from loaded analytics. Normal session/exercise dashboards and target counters retain their type guards. Speech recorder checkpoints now distinguish microphone request, context creation, recording start/stop, close request, encoding and Continue.

Lifecycle checkpoints are immutable event snapshots. Teacher outcomes give a recorded completion priority over a later inferred interruption from a surviving stale breadcrumb.


## Bug inbox: actionable evidence without background report uploads

- Tapping 反馈问题 in Study captures the current exercise before loading the
  form. Typing in it leaves practice inputs alone. The optional technical
  attachment can include the visible round, exercise type and position, and a
  short authored ID with its actual source page for mixed exercises. The
  assignment may differ from the item being reviewed. No sentence or word is
  used as a fallback ID. The last completed exercise and the last interrupted
  screen are separate, in-memory observations cleared across accounts.
- The report distinguishes a fresh run, Continue requested, cancelled,
  unavailable, failed or successfully restored. A speech skip is unrelated.
  Visibility changes, microphone, recorder and the two model stages describe
  this tab only. A device-reported completion confirmation follows an explicit
  event acknowledgement. It is separate from a verified server receipt and
  does not establish target eligibility. The optional attachment adds no
  background requests or new persistent history.
- Study completion and save confirmation are different. The completion card shows a
  pending note and an immediate feedback button unless that session's event ID is
  explicitly acknowledged. A failed POST leaves the original queue intact; retries do
  not copy events back into it. Legacy duplicate IDs are collapsed per owner. Large
  foreground batches and small foreground retries after a connection failure avoid
  browser keepalive. A beacon is best-effort only. The saved-profile path must
  hydrate before enqueuing login work even if all scripts have already run.
  See [Auth and recovery](04-auth-versioning.md#3-analytics-flush-pipeline).
- The bounded, opt-in report includes save attempt IDs, queue size, counts by event
  type, byte size/transport, ack counts and whether local storage accepted the queue.
  A server receipt can bind the exact batch to a verified persistence/auth outcome.
  The existing single-slot delivery marker records the latest acknowledged batch;
  it is not historical proof that a no-response request never arrived. No learner IDs,
  exercise content, request bodies, credentials, raw error strings, or full URLs are
  sent to the report inbox as structured evidence.
- For sign-in, the browser gets the same generic HTTP response and opaque receipt.
  Only trusted report ingestion can verify the private reason code. Account-not-found
  and password-rejected never appear in public response headers or bodies as text.
- Startup preserves the first failed local JS/CSS asset and its version beyond the
  rolling trail. One timed, no-store probe after failure records HTTP, MIME, timeout,
  or no observable response; a success does not identify the original failure's
  cause. No extra probe is sent on a healthy page.
- Don't clear a learner's site data when a saves report shows a pending durable queue.
  Inbox retention and intake budgets are unchanged. The temporary client diagnostics
  feature is separate.
