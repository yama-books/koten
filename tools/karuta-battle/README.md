# Offline karuta table

From the repository root, run `python -m http.server 8077 --bind 127.0.0.1 --directory tools/karuta-battle` and open http://127.0.0.1:8077/ in a modern browser. Select two to four seats and mark each ready. Pick the word matching the prompt from any seat. A wrong pick locks that seat until the next prompt. Restart creates a fresh table.

This is a single-tab simulation with five fictional labels. The same page hosts the authoritative reducer and separate seat subscriptions. It cannot protect the private order from someone inspecting the browser. It has no production entry point, remote service, persistence or learning-record integration.

Run with Node 24 from the repository root:

```sh
node --test tools/karuta-battle/*.test.mjs
node tools/karuta-battle/browser-check.mjs
```

The browser check needs the repository dependencies and Playwright Chromium. It intercepts all page requests locally. The capacity test uses two fresh games per simulated reservation. It exercises neither a rematch handshake nor real sockets. Admission is an independent in-memory model. Its synthetic room identifiers remain reserved for the lifetime of the simulation.
