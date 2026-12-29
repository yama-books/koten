/*
 * 2 回目からの起動を速くする常駐処理。vite.config.ts が VERSION と FILES を埋めて dist/sw.js にする。
 *
 * - 画面一式（HTML・JS・CSS・歌のデータ）を版ごとにまとめて残し、次からは通信を待たずに開く。
 * - 新しい版は裏で取り、**次に開いたとき**に切り替わる。全部そろわなければ前の版のまま動く。
 * - 開いたままの古い画面が後から部品を読めるよう、1 つ前の版も残す。
 * - 学習の記録（IndexedDB・localStorage）には触れない。同期・統計・対戦の通信も扱わない。
 * - やめるときは、自分の caches を消して registration.unregister() する sw.js を公開する。
 */
const PREFIX = 'hyakunin-app-';
const CURRENT = PREFIX + '__VERSION__';
const FONTS = 'hyakunin-fonts-1';
const FILES = __FILES__;
const ENTRY = '__ENTRY__';
const HOME = self.registration.scope;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    // 配信の切り替わり途中に、新旧の HTML と部品を混ぜて残さない。
    const page = await fetch(HOME, { cache: 'reload' });
    if (!page.ok || !(await page.clone().text()).includes(ENTRY)) throw new Error('version mismatch');
    const cache = await caches.open(CURRENT);
    await cache.addAll(FILES.map((file) => new URL(file, HOME).href));
    await cache.put(HOME, page);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const mine = (await caches.keys()).filter((key) => key.startsWith(PREFIX) && key !== CURRENT);
    await Promise.all(mine.slice(0, -1).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

async function keptPart(request) {
  const keys = (await caches.keys()).filter((key) => key.startsWith(PREFIX)).reverse();
  for (const key of keys) {
    const hit = await (await caches.open(key)).match(request);
    if (hit) return hit;
  }
  return fetch(request);
}

async function keptFont(request) {
  const cache = await caches.open(FONTS);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone()).catch(() => {});
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(HOME)) return;
  const url = new URL(request.url);
  const path = url.pathname.slice(new URL(HOME).pathname.length);
  if (request.mode === 'navigate') {
    if (path !== '' && path !== 'index.html') return;
    event.respondWith(caches.open(CURRENT).then((cache) => cache.match(HOME)).then((hit) => hit ?? fetch(request)));
  } else if (path.startsWith('assets/')) event.respondWith(keptPart(request));
  else if (path.startsWith('fonts/')) event.respondWith(keptFont(request));
});
