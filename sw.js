const CACHE = "qb-supervisores-v562";
const CORE_ASSETS = [
  "/",
  "/index.html",
  "/vinculo/",
  "/vinculo/index.html",
  "/registro/",
  "/registro/index.html",
  "/instalar/",
  "/instalar/index.html",
  "/styles.css",
  "/api-config.js",
  "/app.js",
  "/icons.js",
  "/manifest.json",
  "/version.json",
  "/assets/logo-qberries.png",
  "/assets/icon-192.png",
  "/assets/icon-512.png",
  "/assets/apple-touch-icon.png",
  "/assets/splash-startup.png",
  "/assets/splash-1170x2532.png",
  "/assets/splash-1179x2556.png",
  "/assets/splash-1290x2796.png",
  "/assets/splash-1125x2436.png",
  "/data/supervisores-cosecha.json",
  "/data/lotes-licapa.json",
  "/data/grupos-licapa.json",
  "/data/trabajadores.json",
  "/vendor/jsQR.min.js",
  "/vendor/scanner.js",
  "/vendor/voice.js",
  "/vendor/sweetalert2.all.min.js",
];
/** Excel/PDF/QR: solo bajo demanda (más liviano al abrir). El fetch las guarda en caché. */
const LAZY_ASSETS = [
  "/vendor/xlsx.full.min.js",
  "/vendor/jspdf.umd.min.js",
  "/vendor/qrcode.min.js",
];

function putInCache(req, res) {
  if (!res || !res.ok) return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const copy = res.clone();
  caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
}

async function refreshCachedAssets() {
  const cache = await caches.open(CACHE);
  await Promise.all(
    [...CORE_ASSETS, ...LAZY_ASSETS].map((url) =>
      fetch(url, { cache: "reload" })
        .then((res) => {
          if (res && res.ok) return cache.put(url, res);
        })
        .catch(() => null)
    )
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const required = [
        "/",
        "/index.html",
        "/registro/index.html",
        "/vinculo/index.html",
        "/styles.css",
        "/api-config.js",
        "/app.js",
        "/icons.js",
        "/vendor/sweetalert2.all.min.js",
        "/data/trabajadores.json",
        "/data/supervisores-cosecha.json",
      ];
      const optional = CORE_ASSETS.filter((u) => !required.includes(u));
      const requiredResults = await Promise.all(
        required.map((url) =>
          cache.add(url).then(() => true).catch(() => false)
        )
      );
      const okRequired = requiredResults.every(Boolean);
      await Promise.all(optional.map((url) => cache.add(url).catch(() => null)));
      if (!okRequired) {
        throw new Error("SW precache incomplete");
      }
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

async function askClientsToFlush_() {
  const clients = await self.clients.matchAll({
    type: "window",
    includeUncontrolled: true,
  });
  // App minimizada / 2.º plano: pedir flush a todas las ventanas abiertas
  for (const client of clients) {
    try {
      client.postMessage({ type: "FLUSH_QUEUES" });
    } catch {
      /* ignore */
    }
  }
  // Si no hay ventana (app cerrada del todo), no se puede leer localStorage aquí.
  // Al reabrir, init/pageshow hace flush de inmediato.
  return clients.length;
}

// Red recuperada a nivel SW: insistir en flush (Android a veces no dispara "online" a la página)
self.addEventListener("online", () => {
  askClientsToFlush_().catch(() => {});
});

self.addEventListener("message", (event) => {
  const type = event.data?.type || event.data;
  if (type === "SKIP_WAITING") {
    self.skipWaiting();
    return;
  }
  if (type === "REFRESH_CACHE") {
    event.waitUntil(refreshCachedAssets());
    return;
  }
  if (type === "SHOW_NOTIFICATION") {
    const title = String(event.data?.title || "Q Berries");
    const body = String(event.data?.body || "");
    const tag = String(event.data?.tag || "qb-upload");
    event.waitUntil(
      self.registration
        .showNotification(title, {
          body,
          tag,
          renotify: true,
          icon: "/assets/icon-192.png",
          badge: "/assets/icon-192.png",
          data: { url: event.data?.url || "/registro/" },
        })
        .catch(() => null)
    );
  }
});

// Cuando vuelve internet (app en 2.º plano): pedir a las pestañas que suban pendientes
self.addEventListener("sync", (event) => {
  if (event.tag !== "qb-flush-pending") return;
  event.waitUntil(askClientsToFlush_());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = event.notification?.data?.url || "/registro/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const c of clients) {
        if ("focus" in c) {
          c.navigate?.(target);
          return c.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(target);
    })
  );
});

function isApi(url) {
  return (
    url.pathname.includes("/.netlify/functions/") ||
    url.pathname.includes("/api/") ||
    url.hostname.includes("script.google.com") ||
    url.hostname.includes("googleusercontent.com")
  );
}

function offlineResponse_(req) {
  const accept = String(req.headers.get("accept") || "");
  if (req.mode === "navigate" || accept.includes("text/html")) {
    return caches.match("/index.html", { ignoreSearch: true }).then((page) => {
      return (
        page ||
        new Response("<!doctype html><title>Sin conexión</title><h1>Sin conexión</h1>", {
          status: 503,
          headers: { "Content-Type": "text/html; charset=utf-8" },
        })
      );
    });
  }
  return Promise.resolve(
    new Response("Sin conexión", {
      status: 503,
      statusText: "Offline",
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    })
  );
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // version.json siempre de red (detección rápida de update Netlify)
  if (url.pathname === "/version.json") {
    event.respondWith(
      fetch(req, { cache: "no-store" }).catch(() =>
        caches.match("/version.json", { ignoreSearch: true }).then(
          (c) =>
            c ||
            new Response(JSON.stringify({ version: "offline" }), {
              status: 503,
              headers: { "Content-Type": "application/json" },
            })
        )
      )
    );
    return;
  }

  if (isApi(url)) {
    event.respondWith(
      fetch(req).catch(
        () =>
          new Response(JSON.stringify({ ok: false, error: "Sin conexión" }), {
            status: 503,
            headers: { "Content-Type": "application/json" },
          })
      )
    );
    return;
  }

  event.respondWith(
    (async () => {
      let cached = null;
      try {
        cached = await caches.match(req, { ignoreSearch: true });
      } catch (_) {
        cached = null;
      }
      try {
        const res = await fetch(req);
        if (res) putInCache(req, res);
        if (res) return res;
      } catch (_) {}
      if (cached) return cached;
      return offlineResponse_(req);
    })()
  );
});
