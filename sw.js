// Molecule Lab's offline copy. Network first: online, every file comes fresh from the site (and the copy is refreshed);
// offline, the copy kept here answers. Only this site's own GET requests are handled: PubChem's answers are never
// touched here (the page keeps lookups in IndexedDB itself). The cache is named after the version, so a new version
// starts a new copy and the old one is deleted. tools/check_docs.py checks VERSION against package.json and that every
// file in SHELL exists.
const VERSION = '0.7.0';
const CACHE = `molecule-lab-${VERSION}`;
const SHELL = [
  './', 'index.html', 'credits.html', 'privacy.html', 'accessibility.html', 'styles.css',
  'src/boot.js', 'src/app.js', 'src/chem.js', 'src/viewer.js', 'src/store.js', 'src/share.js', 'src/glyph-field.js', 'src/floor.js', 'src/page.js',
  'src/smiles.js', 'src/geometry.js', 'src/formats.js', 'src/generate.js', 'src/generate-worker.js', 'src/editor.js', 'src/draw.js', 'src/symmetry.js', 'vendor/openchemlib/openchemlib.js', 'vendor/openchemlib/resources.json',
  'vendor/three.module.js', 'vendor/three.core.js', 'vendor/OrbitControls.js',
  'data/elements.json', 'data/library.json', 'data/lattices.json', 'data/version.json',
  'fonts/molecule-lab-text.woff2', 'fonts/molecule-lab-display.woff2', 'fonts/atkinson.woff2', 'fonts/atkinson-bold.woff2', 'fonts/opendyslexic.woff2', 'fonts/opendyslexic-bold.woff2',
  'assets/mascot.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('molecule-lab-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith((async () => {
    try {
      const res = await fetch(req);
      if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {}); }
      return res;
    } catch (err) {
      // a page opened with ?pubchem=off (Built-in only carried in the address) is the same page: offline, its kept copy
      // answers, not the lab's index.html
      const hit = await caches.match(req, { ignoreSearch: false }) || (req.mode === 'navigate' ? await caches.match(req, { ignoreSearch: true }) || await caches.match('index.html') : null);
      if (hit) return hit;
      throw err;
    }
  })());
});
