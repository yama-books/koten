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
