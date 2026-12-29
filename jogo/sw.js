// Guarda o jogo no aparelho, para abrir sem internet. Com internet, busca sempre a versão mais nova.
// As imagens têm ?v= no endereço, que muda quando a imagem muda. Por isso, as guardadas valem para sempre e só as novas são baixadas.
const COFRE = 'master-dog-2', ESPERA = 4000; // ms até usar a cópia guardada, se a rede estiver lenta
const ARQUIVOS = ['manifest.webmanifest', 'icone-192.png', 'icone-512.png'];
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

// Guarda a página e todas as imagens dela. A página entra por último: se a internet cair no meio, a cópia de antes continua inteira.
async function guardarJogo(pagina) {
  const cofre = await caches.open(COFRE), texto = await pagina.clone().text();
  const lista = [...new Set(texto.match(/imagens\/[\w-]+\.webp\?v=\w+/g) || []), ...ARQUIVOS], fila = [...lista];
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let a; (a = fila.shift());) if (!(await cofre.match(a))) await cofre.add(a);
  }));
  await cofre.put('./', pagina);
  const musicas = texto.match(/musicas\/[\w-]+\.mp3\?v=\w+/g) || []; // não baixa todas: só guarda as que já tocaram
  const valem = new Set(['./', ...lista, ...musicas].map((a) => new URL(a, self.registration.scope).href));
  for (const p of await cofre.keys()) if (!valem.has(p.url)) await cofre.delete(p);
  for (const n of await caches.keys()) if (n.startsWith('master-dog-') && n !== COFRE) await caches.delete(n); // a cópia antiga, com tudo em um arquivo só
}
const consultar = async chave => (await caches.open(COFRE)).match(chave);
const buscarPagina = async () => { const r = await fetch('./', { cache: 'no-cache', redirect: 'error' }); if (r.status !== 200 || !/^text\/html\b/i.test(r.headers.get('content-type') || '')) throw new Error(r.status); return r; };
// A página avisa quando já baixou todas as imagens. Antes disso, guardar disputaria a internet com o jogo.
self.addEventListener('message', (e) => { if (e.data === 'guardar') e.waitUntil(buscarPagina().then(guardarJogo).catch(() => {})); });

async function abrirJogo(e) {
  const guardado = await consultar('./'), rede = buscarPagina();
  if (!guardado) return rede;
  // Se a cópia abrir antes, a nova é guardada e a página é avisada: na tela inicial, ela se recarrega sozinha.
  let abriuCopia = false; const marca = (r) => r.headers.get('etag') || r.headers.get('last-modified');
  e.waitUntil(rede.then(async (r) => {
    if (!abriuCopia || !marca(r) || marca(r) === marca(guardado)) return;
    await guardarJogo(r.clone());
    for (const c of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) c.postMessage('versao-nova');
  }).catch(() => {}));
  return Promise.race([rede.catch(() => guardado.clone()), new Promise((ok) => setTimeout(() => { abriuCopia = true; ok(guardado.clone()); }, ESPERA))]);
}
// A música do dia é guardada na primeira vez que toca
async function tocarMusica(request) {
  const guardada = await consultar(request); if (guardada) return guardada;
  const r = await fetch(request);
  if (r.status === 200 && !r.redirected && /^audio\//i.test(r.headers.get('content-type') || '')) { const copia = r.clone(); caches.open(COFRE).then((c) => c.put(request, copia)).catch(() => {}); }
  return r;
}
self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  if (request.mode === 'navigate') e.respondWith(abrirJogo(e));
  else if (request.url.startsWith(self.registration.scope + 'musicas/')) e.respondWith(tocarMusica(request));
  else e.respondWith(consultar(request).then((r) => r || fetch(request)));
});
