// Service worker: makes the app work offline.
// App files: always fetched fresh when online (so edits show up at once), cached copy when offline.
// SRD lookups: network first, cached copy when offline.
const SHELL_CACHE = 'tk-shell-v15';
const API_CACHE = 'tk-api-v1';
const SHELL = [
  './',
  'index.html',
  'styles.css',
  'manifest.webmanifest',
  'js/main.js',
  'js/store.js',
  'js/ui.js',
  'js/dice.js',
  'js/character.js',
  'js/combat.js',
  'js/rules.js',
  'js/srd.js',
  'js/games.js',
  'js/scene.js',
  'js/presets.js',
  'js/traits.js',
  'js/net.js',
  'js/session.js',
  'js/party.js',
  'js/intervene.js',
  'js/items.js',
  'js/itempicker.js',
  'js/adventure.js',
  'js/advworkshop.js',
  'js/bestiary.js',
  'data/items.json',
  'data/adventures.json',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/items/amulet.png',
  'icons/items/armor-heavy.png',
  'icons/items/armor-light.png',
  'icons/items/arrows.png',
  'icons/items/axe.png',
  'icons/items/backpack.png',
  'icons/items/bomb.png',
  'icons/items/book.png',
  'icons/items/boots.png',
  'icons/items/bow.png',
  'icons/items/bread.png',
  'icons/items/chain.png',
  'icons/items/chest.png',
  'icons/items/cloak.png',
  'icons/items/coins.png',
  'icons/items/crossbow.png',
  'icons/items/dagger.png',
  'icons/items/dart.png',
  'icons/items/fire.png',
  'icons/items/gem.png',
  'icons/items/gloves.png',
  'icons/items/guitar.png',
  'icons/items/helmet.png',
  'icons/items/hood.png',
  'icons/items/key.png',
  'icons/items/lantern.png',
  'icons/items/mace.png',
  'icons/items/map.png',
  'icons/items/mirror.png',
  'icons/items/morningstar.png',
  'icons/items/orb.png',
  'icons/items/pickaxe.png',
  'icons/items/poison.png',
  'icons/items/potion-big.png',
  'icons/items/potion-heal.png',
  'icons/items/potion-speed.png',
  'icons/items/potion-star.png',
  'icons/items/potion.png',
  'icons/items/pouch.png',
  'icons/items/quill.png',
  'icons/items/ring.png',
  'icons/items/rope.png',
  'icons/items/scroll.png',
  'icons/items/shield.png',
  'icons/items/shortsword.png',
  'icons/items/sling.png',
  'icons/items/soup.png',
  'icons/items/sparkles.png',
  'icons/items/spear.png',
  'icons/items/spellbook.png',
  'icons/items/staff.png',
  'icons/items/sword.png',
  'icons/items/torch.png',
  'icons/items/trap.png',
  'icons/items/wand.png',
  'icons/items/water.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL_CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL_CACHE && k !== API_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.hostname === 'www.dnd5eapi.co') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) { const copy = res.clone(); caches.open(API_CACHE).then((c) => c.put(req, copy)); }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || Promise.reject(new Error('offline'))))
    );
    return;
  }

  if (url.origin === location.origin) {
    e.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then((res) => {
          if (res.ok) { const copy = res.clone(); caches.open(SHELL_CACHE).then((c) => c.put(req, copy)); }
          return res;
        })
        .catch(async () => {
          const cache = await caches.open(SHELL_CACHE);
          return (await cache.match(req, { ignoreSearch: true })) ||
            (req.mode === 'navigate' ? cache.match('index.html') : Response.error());
        })
    );
  }
});
