// Opens the app without internet. Data never passes through here; only the app's own files are kept.
const NAME = 'anaiyan'
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()))
// The page is stored last, after every file it needs, so a half-finished update never leaves an app that cannot open.
async function keep() {
  const c = await caches.open(NAME), page = await fetch('/', { cache: 'no-store' }); if (!page.ok) return
  const html = await page.clone().text(), found = s => [...s.matchAll(/\/assets\/[\w.-]+\.(?:js|css|woff2)/g)].map(m => m[0]), need = new Set(found(html))
  const have = async u => { const old = await c.match(u); if (old) return old; const r = await fetch(u); if (!r.ok) throw new Error(u); await c.put(u, r.clone()); return r }
  for (const u of [...need]) if (u.endsWith('.css')) found(await (await have(u)).clone().text()).forEach(x => need.add(x))
  await Promise.all([...need].map(have))
  for (const u of ['/icon.svg', '/manifest.webmanifest']) { const r = await fetch(u); if (r.ok) await c.put(u, r) }
  await c.put('/', page)
  for (const r of await c.keys()) { const p = new URL(r.url).pathname; if (p.startsWith('/assets/') && !need.has(p)) await c.delete(r) }
}
self.addEventListener('message', e => { if (e.data === 'keep') e.waitUntil(keep().catch(() => {})) })
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET' || u.origin !== location.origin) return
  const saved = () => caches.open(NAME).then(c => c.match(e.request.mode === 'navigate' ? '/' : u.pathname))
  if (u.pathname.startsWith('/assets/')) return e.respondWith(saved().then(r => r ?? fetch(e.request)))
  if (e.request.mode !== 'navigate' && !['/icon.svg', '/manifest.webmanifest'].includes(u.pathname)) return
  const slow = new Promise(ok => setTimeout(ok, 4000)).then(saved)   // a very weak signal: open the kept copy
  e.respondWith(Promise.race([fetch(e.request), slow.then(r => r ?? fetch(e.request))]).catch(async () => await saved() ?? Response.error()))
})
