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

The Gateway uses fictional cards and local provisional limits. The loopback rate limiter uses shared and per-operation buckets without storing IPs. Its buckets are in memory. Real browser, network, account quota and provider log retention checks are outside the local suite.
