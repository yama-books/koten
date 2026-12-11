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

After the first four-seat match reaches `RESULTS`, each seat can send
`{ "v": 1, "type": "REMATCH_READY", "requestId": "...", "matchId": "...", "payload": {} }`
using the finished match ID. The results snapshot exposes `rematchReadySeats`.
A disconnect or live socket replacement clears the current votes. The fourth
consent starts the second match with a new match ID, reshuffled round order
and cleared scores. The reservation and original expiry still apply. The
server refuses a rematch when the remaining time cannot fit the scheduled
rounds or the room has already played two matches.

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
