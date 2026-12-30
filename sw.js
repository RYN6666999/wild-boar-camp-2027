const CACHE_NAME = "wild-boar-camp-2027-v40";
const PRECACHE_URLS = [
  "./",
  "./index.html",
  "./safety-alarms.ics",
  "./flow.html",
  "./flow-simple.html",
  "./flow-gallery.html",
  "./stage1.html",
  "./boar-runway.html",
  "./host-prompter.html",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png",
  "./base-map.png",
  "./assets/stage1/01-opening.jpg",
  "./assets/stage1/02-sharing.jpg",
  "./assets/stage1/03-gratitude.jpg",
  "./assets/boar-runway/01-hero-runway.jpg",
  "./assets/boar-runway/02-aerial-layout.jpg",
  "./assets/boar-runway/03-conga-drone.jpg",
  "./assets/boar-runway/04-runway-pose.jpg",
  "./assets/boar-runway/05-supermodel-award.jpg",
  "./assets/flow/01-checkin-arch.jpg",
  "./assets/flow/02-opening-ceremony.jpg",
  "./assets/flow/03-camp-setup.jpg",
  "./assets/flow/04-mountain-dj.jpg",
  "./assets/flow/05-bbq-chef.jpg",
  "./assets/flow/06-campfire-sparklers.jpg",
  "./assets/flow/07-morning-breakfast.jpg",
  "./assets/flow/08-tribal-sports.jpg",
  "./assets/flow/09-awards-farewell.jpg"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const reqUrl = new URL(event.request.url);
  if (reqUrl.origin !== self.location.origin) return;

  const isHtmlNav =
    event.request.mode === "navigate" ||
    reqUrl.pathname.endsWith("/") ||
    reqUrl.pathname.endsWith(".html");

  if (isHtmlNav) {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return res;
        })
        .catch(() => caches.match(event.request).then((c) => c || caches.match("./index.html")))
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => {
      const networkFetch = fetch(event.request)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return res;
        })
        .catch(() => cached || caches.match("./index.html"));

      return cached || networkFetch;
    })
  );
});
