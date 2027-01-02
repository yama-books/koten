# Local karuta RoomDO

Run from `services/karuta-battle` with Node 24.

```sh
npm ci --workspaces=false --no-audit --no-fund
npm run dev
npm run test:local
```

The development Worker listens on `127.0.0.1:8797`. The integration suite starts an isolated Wrangler local runtime on an ephemeral loopback port and uses disposable SQLite storage. It opens four WebSocket connections, observes a scheduled alarm, and restarts the local runtime against the same SQLite storage.

The fixture WebSocket URL is `ws://127.0.0.1:8797/local/rooms/example/connect?seat=1`. Seats range from 1 to 4. The first connection creates a room with fictional cards. The fixture chooses the seat from this URL for local testing. Keep the fixture Worker, fault hooks, clock controls and metrics endpoints in local development.

After all seats send `READY`, the server sends a countdown snapshot. Each seat sends `ROUND_ACK` with the countdown's `matchId`, `roundId`, and `epoch`, a new `requestId`, and an empty `payload`. `payload.ackBy` is the exclusive server deadline when acknowledgements are pending. Send `TAP` after `ROUND_OPEN`. `SYNC_REQUEST` retrieves the current snapshot after a dropped reply, and a repeated mutating request with the same ID and body retrieves its original reply.

SQLite stores the immutable deck, live progress and receipts separately. A receipt insert and any state change share one synchronous transaction. Clock probes, exact replays, and rejected requests beyond the receipt cap do not rewrite the state. The room clears its deck, progress and receipts on closure and keeps an empty marker to prevent a fixture URL from recreating it.

## Admission Gateway

`npm run dev:gateway` starts the normal local entry point on `127.0.0.1:8798`. It accepts an exact matching Origin or `http://127.0.0.1:8077`. The room fixture on port 8797 and the disposable admission test Worker use separate configurations and SQLite namespaces.

All POST bodies use JSON. Create and join require `protocolVersion: 1`, `datasetVersion: "fiction-v1"`, a fresh random 32-hex-character request ID, and an independent random 64-hex-character `requestProof`. Retry with the same body.

| Route | Additional body fields |
| --- | --- |
| `POST /v1/rooms` | `createRequestId`, `settings: { capacity }` (2 to 4) |
| `POST /v1/join` | `joinRequestId`, either `invitation` or `code` |
| `POST /v1/resume` | `roomId`, `resumeSecret` |
| `POST /v1/pending` | Host's `roomId` and `resumeSecret` |
| `POST /v1/approve` | Host's `roomId`, `resumeSecret`, and a `pendingId` from the pending list |

A code join returns `202 PENDING_APPROVAL` until the host approves. Retry the same join after approval. An unknown or unavailable code also returns the pending response. A new or resumed seat gets a ticket for `GET /v1/ws`. Offer `["karuta-v1", "ticket.<ticket>"]` as WebSocket subprotocols. The server selects `karuta-v1` and spends the ticket before attempting the upgrade. If the upgrade fails or an idempotent reply has a spent ticket, use the resume endpoint.

Admission uses a private `setMode` binding operation. `drain` blocks new leases while keeping admission and recovery open for existing rooms. `emergency` blocks entry and closes existing sockets. The integration harness drives the private operation in its disposable database.

The Gateway uses fictional cards and local provisional limits. The loopback rate limiter uses shared and per-operation buckets without storing IPs. Its buckets are in memory. External networks, account quotas and provider log retention are outside the local suite.

## Local browser and load tests

From the repository root, with the repository's Playwright Chromium headless shell and the service dependencies installed:

```sh
node --test services/karuta-battle/local/m2d-browser.test.mjs
node --test services/karuta-battle/local/m2d-load.test.mjs
npm --prefix services/karuta-battle run test:local
```

The browser test opens four independent Chromium contexts on the normal loopback Gateway, races four taps, reloads one context, and resumes its seat. It reports browser socket round-trip and receipt timing on the same host.

The load test runs two waves of ten fixture rooms. Each wave opens 40 real loopback WebSockets, plays one 20-card game per room using the wide fictional deck, and advances each room to TTL to verify SQLite cleanup. The fixture clock advances round deadlines without wall-clock sleeps. Each wave uses fresh room objects. The admission cap is exercised by the separate Gateway integration tests.

Diagnostics report client application frames and received payload bytes, loopback reply time and receipt spread, tracked SQLite rows, allocated SQLite bytes and Node runner RSS. These are local measurements. The fixture omits account metering, rematch protocol, external network conditions and device rendering.

## Same-room rematch

After a match reaches `RESULTS`, each person can send
`{ "v": 1, "type": "REMATCH_READY", "requestId": "...", "matchId": "...", "payload": {} }`
using the finished match ID. The results snapshot exposes `rematchReadySeats`.
A disconnect or live socket replacement clears the current votes. The last
person's consent starts the next match with a new match ID, reshuffled round order
and cleared scores. CPU seats need no vote. The reservation and original expiry still apply. The
server refuses a rematch when the remaining time cannot fit the scheduled
rounds or the room has already played five matches.

The room keeps the winning seats of each finished match, and later snapshots
carry them as `series`. The result screen shows them as ○, ● and △. They are
kept nowhere else and go when the room closes.

Run the single-room integration from the repository root:

```sh
node --test services/karuta-battle/local/rematch.integration.mjs
```

The integration uses the regular Gateway and RoomDO with a separate local
fixture for the 20-card deck, test clock and storage observations.


## Hyakunin invitation UI on loopback

Start a separate local Gateway from this service folder with the installed
Wrangler:

```sh
npm exec -- wrangler dev --config wrangler.hyakunin-local.jsonc --local --persist-to .wrangler/hyakunin-m3
```

From the repository root, start the Hyakunin app on `127.0.0.1:8077`
with these environment values:

- `VITE_HYAKUNIN_KARUTA_RELEASE=1`
- `VITE_HYAKUNIN_MULTIPLAYER_ENABLED=1`
- `VITE_HYAKUNIN_MULTIPLAYER_ENDPOINT=http://127.0.0.1:8798`
- `VITE_BASE_PATH=/`

Run `npm run dev --workspace=@koten/hyakunin -- --host 127.0.0.1 --port 8077 --strictPort`.
The optional invitation entry requires a loopback page and Gateway. This
configuration uses three IDs from the generated Hyakunin readings. The
application checks their reading hash before enabling play. The original
Gateway configuration continues to use the fictional deck.

From the repository root, run
`node --test services/karuta-battle/local/m3-browser.test.mjs` for the
Chromium integration. It uses port 8077 for the UI, an ephemeral Gateway
port and disposable storage.

## Private service (named players, full deck)

`private/entry.mjs` serves the whole Hyakunin app and the battle API from one HTTPS origin behind Cloudflare Access. Only people on the Access policy can open it. Each room draws 20 distinct poems from p001–p100; the server sends poem IDs only, and every client renders them from its own bundled poems after checking the pinned reading hash (`hyakunin-deck.mjs`, `hyakunin-v1-<hash>`). A client with different readings refuses to play.

The entry refuses to serve (503) unless `HYAKUNIN_DECK=full`, the Access issuer, player AUD, operator AUD and operator subject are all set, and no trial or loopback switch is present. Admission uses its own Durable Object name (`admission-private-v1`), so the state of an earlier trial on the same Worker does not carry over. Limits are the shared `ADMISSION_LIMITS`: 10 rooms and 40 seats at once, 40 new rooms per UTC day, 15 minutes per room.

Players join by passphrase. The host's screen shows the room's six-digit number; the friend opens かるた対戦, picks 人間と対戦 and 部屋に入る, types it (full-width digits and spaces are accepted) and is seated at once, without the approval step the other profiles use. Wrong numbers across all rooms share a budget of 30 per 10 minutes (`PASSPHRASE_MISSES` in `hyakunin-deck.mjs`); once it is spent every passphrase join waits for it to refill.

Public play (`KARUTA_PUBLIC=open`) lets anyone open the app and play without an Access login; the player Access application is then set to bypass, while the operator paths keep their own Access application and the Worker's operator check. Without a login the entry names each network client by a digest of its address (an IPv4 address, or the /64 of an IPv6 address; the address itself is never stored). Each client may create 6 rooms an hour and make 10 wrong passphrase guesses per 10 minutes (`PUBLIC_LIMITS`), on top of the shared limits above. Card pictures and fonts may be cached for a week.

The かるた対戦 screen also offers a game against the computer, with four strengths (やさしい, ふつう, つよい, 名人). It runs entirely in the browser and sends nothing to the battle service. The player picks the strength, 10 to 20 cards, the card orientation, the memorize time and the reading speed (`battle-settings.ts`, kept in localStorage); the strength sets how long after the deciding syllables the computer takes a card and how often it lets one pass (`CpuBattle.tsx`).

Operator controls are `POST` requests from the same origin, accepted only with the operator AUD and the pinned subject:

- `/_trial/status`: mode, active rooms and seats, rooms created today (counts only)
  Opened in a browser (`GET`) by the same operator, this path shows the operator page: people on the ranking, matches a day, rooms, and the app's anonymous statistics. The last part reads Firestore with the Worker secret `KOTEN_STATS_KEY` (the JSON key of a service account that has only Cloud Datastore Viewer) and stays empty without it.
- `/_trial/stop`: emergency stop; every room ends and no new room opens
- `/_trial/arm`: reopen admission (refused while stopped rooms are still closing)

The paths match the operator Access application created for the trial. Access signing keys are pinned at deploy time; a token signed by a newer key makes the Worker re-read the team's public certificate list at most once per five minutes (`private/access-keys.mjs`).

Build the client with `VITE_HYAKUNIN_KARUTA_RELEASE=1 VITE_HYAKUNIN_KARUTA_IMAGES=1 VITE_BASE_PATH=/ VITE_HYAKUNIN_MULTIPLAYER_ENABLED=private VITE_HYAKUNIN_MULTIPLAYER_CAPACITY=2` into `packages/hyakunin/dist-private` (in Git Bash also set `MSYS_NO_PATHCONV=1`, or `/` becomes a Windows path). `wrangler.private.jsonc` is the local template; `local/private.test.mjs` plays a full-deck room in two browsers through a local Access stand-in, then stops and reopens admission. The deploy configuration with the real AUDs stays out of Git.

`/v1/match` pairs strangers one to one without a passphrase: it seats the caller in a random room whose player is connected and waiting, or opens a new one (20 cards from all hundred poems, upright). Friend rooms are never matched. Opening a waiting room spends the network client's `PUBLIC_LIMITS.match` budget, and random rooms stop once `ROOMS_KEPT_FOR_FRIENDS` of the day's rooms remain. A friend room may carry `settings.pool`, 25 hex digits marking the poems it draws from (at least `MIN_POOL`).

## Weekly banzuke

`BanzukeDO` (binding `BANZUKE`, migration `v2`) counts random matches between two people and matches against the CPU from Monday 0:00 in Japan. Every device starts on it and can leave by a switch. A room reports a result only when someone in it takes part; the match does not wait for the answer. The device itself reports a CPU match to `/v1/banzuke/cpu`, and the service cannot check that result: it only checks the fields, counts a match id once, and limits how often one network client may report. It stores, for this week and the last one, a digest of the device token, the name code, the cat number, up to fifteen results, and digests of the opponents met or the random ids of the CPU matches with the CPU step. For the operator page it also keeps, for 90 days, how many devices and matches there were a day, and for the current day the digests of those devices. When a device on it looks at the banzuke it may send its learning titles as pairs of an approved title id and a step from 1 to 4 (`validTitles` in `banzuke.mjs`); the latest list replaces the earlier one and is shown on that person's row, beside the week's results. No count, mastery or point is sent, and the titles never order the table (CONSTITUTION §2, 2026-12-26). It stores no address, room or poem. Withdrawing erases the entry; the digest alone stays for up to two weeks so that a match still under way is not recorded, and the opponents keep their result against nobody in particular.

`/v1/visit` adds visits to the sister apps 変体仮名メーカー (`vintage-kana/visits.js`) and 古典文法活用ノート (`conj/visits.js`) to the same daily counts for the operator page: devices on their first visit of the day, by their own word, times opened, and questions answered; 変体仮名メーカー also counts conversions and exported images (`VISIT_EVENTS`). The body holds no token or number, and nothing about the caller is stored. Its rate limits are apart from those of the banzuke.

The offices follow a strength worked out afresh each week from all its matches together (`ratings` in `banzuke.mjs`, a Bradley–Terry estimate with a prior): beating a strong opponent counts for more, and beating a weak one again hardly counts. The ten CPU steps are fixed points on that scale, taken from simulated games by `tools/karuta-battle/rating-anchors.ts`; a CPU match weighs a quarter of a match between people, and only someone who beat a person that week can hold one of the four minister offices, since a device could report made-up wins. The strength itself never leaves the service. The table opens with the first person, and everyone who played that week is on it, a win or not; names stop at the upper half of the people (ten when there are fewer than twenty).

`node --test services/karuta-battle/local/banzuke.integration.mjs` plays two random matches on a local Worker (about a minute).

Cloudflare cannot roll a Worker back past a Durable Object migration. To undo a deployment that contains `v2`, revert the client first, then deploy the previous source with the `v2` migration and the exported `BanzukeDO` class kept.
