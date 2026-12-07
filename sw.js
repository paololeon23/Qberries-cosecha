const CACHE = "qb-supervisores-v567";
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
  "/assets/splash-1206x2622.png",
  "/assets/splash-1320x2868.png",
  "/assets/splash-1284x2778.png",
  "/assets/splash-1242x2688.png",
  "/assets/splash-828x1792.png",
  "/assets/splash-750x1334.png",
  "/assets/splash-1242x2208.png",
  "/assets/splash-640x1136.png",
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

const SHELL_EXT = /\.(?:css|js|png|jpg|jpeg|webp|svg|json|woff2?)$/i;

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
        "/registro/",
        "/registro/index.html",
        "/vinculo/index.html",
        "/styles.css",
        "/api-config.js",
        "/app.js",
        "/icons.js",
        "/assets/logo-qberries.png",
        "/assets/splash-startup.png",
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
  for (const client of clients) {
    try {
      client.postMessage({ type: "FLUSH_QUEUES" });
    } catch {
      /* ignore */
    }
  }
  return clients.length;
}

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

function isShellAsset(url) {
  if (url.origin !== self.location.origin) return false;
  const p = url.pathname || "";
  if (CORE_ASSETS.includes(p)) return true;
  if (LAZY_ASSETS.includes(p)) return true;
  if (p.startsWith("/assets/") || p.startsWith("/vendor/") || p.startsWith("/data/")) {
    return true;
  }
  return SHELL_EXT.test(p);
}

async function matchNavPage_(url) {
  const path = url.pathname || "/";
  const candidates = [];
  if (path === "/" || path === "/index.html") {
    candidates.push("/index.html", "/");
  } else if (path.startsWith("/registro")) {
    candidates.push("/registro/index.html", "/registro/", path);
  } else if (path.startsWith("/vinculo")) {
    candidates.push("/vinculo/index.html", "/vinculo/", path);
  } else if (path.startsWith("/instalar")) {
    candidates.push("/instalar/index.html", "/instalar/", path);
  } else {
    candidates.push(path, path.endsWith("/") ? path + "index.html" : path + "/index.html");
  }
  // Preferir Registro (start_url) ante fallos offline genéricos
  candidates.push("/registro/index.html", "/registro/", "/index.html");
  for (const c of candidates) {
    try {
      const hit = await caches.match(c, { ignoreSearch: true });
      if (hit) return hit;
    } catch (_) {}
  }
  return null;
}

function offlineHtml_() {
  return new Response(
    `<!doctype html><html lang="es"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><meta name="color-scheme" content="light only"/><title>QBerries</title><style>html,body{margin:0;min-height:100%;background:#fff;display:flex;align-items:center;justify-content:center;font-family:system-ui,sans-serif;color:#1a3d1f}img{width:120px;height:auto}</style></head><body><div style="text-align:center"><img src="/assets/logo-qberries.png" alt="QBerries"/><p>Sin conexión · reabra la app</p></div></body></html>`,
    {
      status: 503,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    }
  );
}

async function offlineResponse_(req) {
  const accept = String(req.headers.get("accept") || "");
  if (req.mode === "navigate" || accept.includes("text/html")) {
    const page = await matchNavPage_(new URL(req.url));
    return page || offlineHtml_();
  }
  return new Response("Sin conexión", {
    status: 503,
    statusText: "Offline",
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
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

  function fetchWithTimeout_(request, ms) {
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl
      ? setTimeout(() => {
          try {
            ctrl.abort();
          } catch (_) {}
        }, ms)
      : 0;
    return fetch(request, ctrl ? { signal: ctrl.signal } : undefined)
      .then((res) => {
        if (timer) clearTimeout(timer);
        return res;
      })
      .catch((err) => {
        if (timer) clearTimeout(timer);
        throw err;
      });
  }

  // Navegación: cache-first YA (cold start iPhone). Sin caché: red con timeout corto.
  if (req.mode === "navigate") {
    event.respondWith(
      (async () => {
        const cached = await matchNavPage_(url);
        if (cached) {
          // Revalidate en segundo plano; no bloquear paint
          fetchWithTimeout_(req, 4000)
            .then((res) => {
              if (res) putInCache(req, res);
            })
            .catch(() => {});
          return cached;
        }
        try {
          const res = await fetchWithTimeout_(req, 3500);
          if (res) {
            putInCache(req, res);
            return res;
          }
        } catch (_) {}
        return offlineHtml_();
      })()
    );
    return;
  }

  // Shell/estáticos: preferir match EXACTO (?v=) para no mezclar versiones
  if (isShellAsset(url)) {
    event.respondWith(
      (async () => {
        let cached = null;
        try {
          cached = await caches.match(req);
          if (!cached) cached = await caches.match(req, { ignoreSearch: true });
        } catch (_) {
          cached = null;
        }
        if (cached) {
          fetchWithTimeout_(req, 5000)
            .then((res) => {
              if (res) putInCache(req, res);
            })
            .catch(() => {});
          return cached;
        }
        try {
          const res = await fetchWithTimeout_(req, 4000);
          if (res) {
            putInCache(req, res);
            return res;
          }
        } catch (_) {}
        return offlineResponse_(req);
      })()
    );
    return;
  }

  // Resto: red con fallback a caché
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
