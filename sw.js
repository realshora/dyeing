/* Release 2. Offline shell storage stays separate from shared Cache Storage. */
const SHELL = new URL('./', self.registration.scope).href;
const DB = 'tawheed.dyeing.offline/v1:' + new URL(SHELL).pathname;
const STORE = 'shell';
const KEY = 'index';
function openShellDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function shellStorage(item) {
  const db = await openShellDB();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE, item ? 'readwrite' : 'readonly');
      const store = transaction.objectStore(STORE);
      const req = item ? store.put(item, KEY) : store.get(KEY);
      transaction.oncomplete = () => resolve(req.result);
      transaction.onabort = () => reject(transaction.error);
      transaction.onerror = () => reject(transaction.error);
    });
  } finally { db.close(); }
}
async function storeShell(response) {
  if (!response.ok || !/(^|\s)text\/html\b/i.test(response.headers.get('content-type') || '')) return false;
  const text = await response.text();
  if (!text.includes('name="dyeing-app" content="tawheed-dyeing"')) return false;
  await shellStorage({text});
  return true;
}
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const res = await fetch(new Request(SHELL, {cache:'reload'}));
    if (!(await storeShell(res))) throw new Error('Dyeing shell unavailable');
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.mode !== 'navigate' || event.request.method !== 'GET') return;
  if (url.origin + url.pathname !== SHELL && url.origin + url.pathname !== SHELL + 'index.html') return;
  event.respondWith((async () => {
    try {
      const res = await fetch(event.request, {cache:'no-store'});
      if (res.ok) { try { await storeShell(res.clone()); } catch (_) {} return res; }
      if (res.status < 500) return res;
    } catch (_) {}
    try {
      const entry = await shellStorage();
      if (entry) return new Response(entry.text, {headers:{'Content-Type':'text/html; charset=utf-8'}});
    } catch (_) {}
    return Response.error();
  })());
});
