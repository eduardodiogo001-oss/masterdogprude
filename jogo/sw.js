// Guarda o jogo no aparelho, para abrir sem internet. Com internet, busca sempre a versão mais nova.
const COFRE = 'master-dog-1', ESPERA = 4000; // ms até usar a cópia guardada, se a rede estiver lenta
const ARQUIVOS = ['./', 'manifest.webmanifest', 'icone-192.png', 'icone-512.png'];
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(COFRE).then((c) => c.addAll(ARQUIVOS))); });
self.addEventListener('activate', (e) => e.waitUntil(caches.keys()
  .then((nomes) => Promise.all(nomes.filter((n) => n.startsWith('master-dog-') && n !== COFRE).map((n) => caches.delete(n))))
  .then(() => self.clients.claim())));

async function abrirJogo(e) {
  const cofre = await caches.open(COFRE), guardado = await cofre.match('./');
  const rede = fetch('./', { cache: 'no-cache' }).then(async (r) => { if (!r.ok) throw new Error(r.status); await cofre.put('./', r.clone()); return r; });
  if (!guardado) return rede;
  // Se a cópia abrir antes, a nova fica guardada e a página é avisada: na tela inicial, ela se recarrega sozinha.
  let abriuCopia = false; const marca = (r) => r.headers.get('etag') || r.headers.get('last-modified');
  e.waitUntil(rede.then(async (r) => { if (abriuCopia && marca(r) && marca(r) !== marca(guardado)) for (const c of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) c.postMessage('versao-nova'); }).catch(() => {}));
  return Promise.race([rede.catch(() => guardado), new Promise((ok) => setTimeout(() => { abriuCopia = true; ok(guardado.clone()); }, ESPERA))]);
}
self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  if (request.mode === 'navigate') e.respondWith(abrirJogo(e));
  else e.respondWith(caches.match(request).then((r) => r || fetch(request)));
});
