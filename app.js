(() => {
  "use strict";

  const STORAGE_KEY = "qb-supervisores-guia-v5";
  const PERSONAS_KEY = "qb-trabajadores-v1";
  const SUPERVISORES_KEY = "qb-supervisores-cosecha-v2";
  const PERSONAS_META_KEY = "qb-trabajadores-meta-v1";
  const VINCULO_QUEUE_KEY = "qb-supervisores-vinculo-queue-v1";
  const CLOUD_DATA_QUEUE_KEY = "qb-supervisores-data-queue-v1";
  const DRIVE_QUEUE_KEY = "qb-supervisores-drive-queue-v1";
  const GUIAS_SENT_KEY = "qb-supervisores-guias-sent-v1";
  const GUIAS_FEED_DAY_CACHE_KEY = "qb-guias-feed-day-v1";
  const GUIAS_FEED_CACHE_TTL_MS = 15 * 60 * 1000;
  const GUIAS_SENT_TTL_MS = 30 * 24 * 60 * 60 * 1000;
  const MAX_CLOUD_QUEUE_ATTEMPTS = 12;
  const HARVEST_FINISHED_LOTES_KEY = "qb-supervisores-harvest-finished-v1";
  const HARVEST_DRIVE_URL_KEY = "qb-supervisores-harvest-drive-url-v1";
  const VINCULO_DONE_KEY = "qb-supervisores-vinculo-done-v1";
  const CUSTOM_CATALOG_KEY = "qb-supervisores-catalog-extra-v1";
  const CATALOG_CACHE_KEY = "qb-supervisores-catalog-base-v1";
  const PIN_KEY = "qb-supervisores-pin-v2";
  const SESSION_KEY = "qb-supervisores-unlocked";
  const SESSION_PIN_KEY = "qb-supervisores-session-pin";
  const IDENTITY_KEY = "qb-supervisores-identity";
  const IDENTITY_LS_KEY = "qb-supervisores-identity-ls";
  const AUTH_SESSION_KEY = "qb-supervisores-auth-v1";
  const HARVEST_KEY = "qb-supervisores-harvest-v1";
  const HARVEST_HISTORY_KEY = "qb-supervisores-excel-history-v1";
  const HARVEST_SENT_KEY = "qb-supervisores-harvest-sent-v1";
  const GUIAS_HISTORY_KEY = "qb-supervisores-guias-history-v1";
  const SESSION_MANUAL_PERSONAS_KEY = "qb-supervisores-manual-personas-v1";
  const SESSION_WORKERS_KEY = "qb-supervisores-session-workers-v1";
  const SESSION_BOOT_KEY = "qb-session-boot-v1";
  const SAVED_WORKERS_KEY = "qb-supervisores-saved-workers-v2";
  const LOGOUT_FLAG_KEY = "qb-supervisores-logout-v1";
  const CACHE_DAY_KEY = "qb-supervisores-cache-day-v1";
  const HISTORY_TTL_MS = 48 * 60 * 60 * 1000;
  const HISTORY_PAGE_SIZE = 8;
  const JARRAS_POR_JABA = 12;
  const FUNDO_DEFAULT = "Licapa I";
  const FUNDO_OPTIONS = ["Licapa I", "Licapa II", "Licapa III"];
/** Ficha de vínculo en pausa: en Vincular se muestra historial de guías. */
  const VINCULO_FORM_PAUSED = true;
  const APP_VERSION = "v567";

  function normalizeFundo(value) {
    const raw = String(value || "").trim();
    if (!raw) return "";
    const up = raw.toUpperCase().replace(/\s+/g, " ");
    if (up === "LICAPA III" || up === "LICAPA 3" || up === "LICAPAIII") {
      return "Licapa III";
    }
    if (up === "LICAPA II" || up === "LICAPA 2" || up === "LICAPAII") {
      return "Licapa II";
    }
    if (
      up === "LICAPA I" ||
      up === "LICAPA 1" ||
      up === "LICAPAI" ||
      up === "LICAPA"
    ) {
      return "Licapa I";
    }
    const hit = FUNDO_OPTIONS.find(
      (f) => f.toLowerCase() === raw.toLowerCase()
    );
    return hit || "";
  }

  /** Compacto en la tarjeta: I / II / III */
  function displayFundoCompact(value) {
    const n = normalizeFundo(value);
    if (n === "Licapa III") return "III";
    if (n === "Licapa II") return "II";
    if (n === "Licapa I") return "I";
    return "";
  }

  /** Fundos únicos en orden I → II → III */
  function guidesFundosList(list) {
    const order = FUNDO_OPTIONS;
    const out = [];
    (list || []).forEach((g) => {
      const f = normalizeFundo(g?.fundo);
      if (f && !out.includes(f)) out.push(f);
    });
    out.sort((a, b) => order.indexOf(a) - order.indexOf(b));
    return out;
  }

  /** Para Sheet / payload: "Licapa I, Licapa II" */
  function guidesFundosSummary(list) {
    return guidesFundosList(list).join(", ");
  }

  /** Para UI resumen: "Licapa I" | "Licapa I - II" | "Licapa I - II - III" */
  function displayFundosSummary(list) {
    const fundos = guidesFundosList(list);
    if (!fundos.length) return "";
    if (fundos.length === 1) return fundos[0];
    return (
      fundos[0] +
      fundos
        .slice(1)
        .map((f) => ` - ${displayFundoCompact(f)}`)
        .join("")
    );
  }

  /** Para Sheet: "Licapa I" | "Licapa I - Licapa II" | … */
  function displayFundosSheet(list) {
    const fundos = guidesFundosList(list);
    return fundos.length ? fundos.join(" - ") : "";
  }

  /** Cuenta N° de guía únicos (igual que CANTIDAD GUIAS en el Sheet). */
  function countGuiasNumeros(list) {
    const out = [];
    (list || []).forEach((g) => {
      const n = normalizeNumeroGuia(g?.numeroGuia);
      if (n && !out.includes(n)) out.push(n);
    });
    return out.length;
  }
  const HARVEST_TYPES = [
    { key: "suma-jarras", label: "Suma de jarras", short: "Suma", observacion: "SUMAR JARRAS" },
    { key: "descuento-jarras", label: "Descuento jarras", short: "Resta", observacion: "DESCUENTO JARRAS" },
    { key: "descarte-deshidratado", label: "Descarte - deshidratado", short: "Descarte", observacion: "DESCARTE - DESHIDRATADO" },
  ];
  const DEFAULT_PIN = "";
  /** Guías en campo: QR + contraseña (primera vez = DNI, luego cambio obligatorio). */
  const PASSWORD_REQUIRED = true;
  const VERSION_CHECK_KEY = "qb-supervisores-version-seen";
  const VERSION_RELOAD_LOCK_KEY = "qb-version-reload-lock";
  const VERSION_EXPECT_KEY = "qb-expect-version";
  /** Por ahora: tras vincular NO pasar a Datos de campo */
  const SESSION_FORM_ENABLED = false;
  function getPage() {
    return document.body?.dataset?.page || "scan";
  }
  const TAB_SHELL_LS_KEY = "qb-tab-shells-v2";
  const tabShellCache = new Map();

  /** Unifica /registro/ y /registro/index.html para la caché de pestañas. */
  function normalizeTabShellKey(pathname) {
    try {
      let p = String(pathname || "/");
      if (!p.startsWith("/")) p = `/${p}`;
      p = p.replace(/\/index\.html$/i, "/");
      if (p.length > 1 && !p.endsWith("/")) p += "/";
      return p;
    } catch {
      return String(pathname || "/");
    }
  }

  function getTabShell(path) {
    const key = normalizeTabShellKey(path);
    return tabShellCache.get(key) || tabShellCache.get(path) || null;
  }

  function setTabShell(path, data) {
    const key = normalizeTabShellKey(path);
    if (!data?.html) return;
    tabShellCache.set(key, data);
    persistTabShellToStorage(key, data);
  }

  function clearTabShellStorage() {
    tabShellCache.clear();
    try {
      localStorage.removeItem(TAB_SHELL_LS_KEY);
      localStorage.removeItem("qb-tab-shells-v1");
    } catch {
      /* ignore */
    }
  }

  function loadTabShellsFromStorage() {
    try {
      const raw =
        localStorage.getItem(TAB_SHELL_LS_KEY) ||
        localStorage.getItem("qb-tab-shells-v1") ||
        "{}";
      const parsed = JSON.parse(raw);
      Object.entries(parsed).forEach(([path, data]) => {
        if (data && typeof data.html === "string" && data.html) {
          const key = normalizeTabShellKey(path);
          tabShellCache.set(key, {
            html: data.html,
            page: data.page || "",
            title: data.title || "QBerries",
          });
        }
      });
    } catch {
      /* ignore */
    }
  }

  function persistTabShellToStorage(path, data) {
    if (!path || !data?.html) return;
    try {
      const key = normalizeTabShellKey(path);
      const stored = JSON.parse(localStorage.getItem(TAB_SHELL_LS_KEY) || "{}");
      stored[key] = {
        html: data.html,
        page: data.page || "",
        title: data.title || "QBerries",
        savedAt: new Date().toISOString(),
      };
      localStorage.setItem(TAB_SHELL_LS_KEY, JSON.stringify(stored));
    } catch {
      /* ignore */
    }
  }
  const ROUTES = {
    scan: "/index.html",
    registro: "/registro/index.html",
    vinculo: "/vinculo/index.html",
  };
  /** En APK la UI vive en localhost; las funciones van al sitio Netlify. */
  const CLOUD_ORIGIN = "https://qberries-cosecha.netlify.app";

  /** Guías: fetch directo a Apps Script (no pasa por Netlify Functions). */
  function scriptGuiasUrl() {
    const fromCfg = String(window.QB_SCRIPT?.GUIAS || "").trim();
    return (
      fromCfg ||
      "https://script.google.com/macros/s/AKfycbxVryHDgOjOdiYRhFjBN1dxy6ozSzCwRMFKRW-6QM9h97Fraclys4ftTCM6Z9-vL5BX/exec"
    );
  }

  /** Supervisores: Code.gs directo (login + sync · sin Netlify Functions). */
  function scriptSupervisoresUrl() {
    return String(window.QB_SCRIPT?.SUPERVISORES || "").trim();
  }

  /** Excel → Drive: URL …/exec de Code-excel-drive.gs */
  function scriptExcelDriveUrl() {
    return String(window.QB_SCRIPT?.EXCEL_DRIVE || "").trim();
  }

  /**
   * Misma lógica que tus otros proyectos QBerries:
   * POST directo a Apps Script /exec (text/plain · sin preflight).
   * Probar en Netlify / celular — no en Live Server.
   */
  function appsScriptRequestUrl_(directUrl) {
    return String(directUrl || "").trim();
  }

  /**
   * POST directo a Code.gs (text/plain evita preflight CORS).
   */
  async function postSupervisoresToAppsScript(action, payload) {
    const url = appsScriptRequestUrl_(scriptSupervisoresUrl());
    if (!url) {
      return {
        ok: false,
        error:
          "Falta QB_SCRIPT.SUPERVISORES en api-config.js (URL /exec de Code.gs)",
      };
    }
    const body = {
      action: String(action || "").trim(),
      ...(payload && typeof payload === "object" ? payload : {}),
      data: payload && typeof payload === "object" ? payload : {},
    };
    try {
      const res = await fetch(url, {
        method: "POST",
        redirect: "follow",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(body),
      });
      const text = await res.text();
      const parsed = parseAppsScriptJson(text);
      if (!parsed) {
        return {
          ok: false,
          error: "Code.gs no respondió bien. Publique Nueva versión e intente.",
        };
      }
      return parsed;
    } catch {
      return {
        ok: false,
        error: "No se pudo contactar Code.gs. Revise internet y la URL /exec.",
      };
    }
  }

  function makeDirectAuthToken(dni) {
    const clean = String(dni || "").replace(/\D/g, "");
    return `direct:${clean}:${Date.now()}`;
  }

  function isGuiasCloudAction(action) {
    return (
      action === "registrarGuias" || action === "sync_guias_cosecha"
    );
  }

  /**
   * POST directo al /exec de guías (como conteo en otras apps).
   * text/plain evita preflight CORS con Apps Script.
   */
  async function postGuiasToAppsScript(data) {
    const url = appsScriptRequestUrl_(scriptGuiasUrl());
    if (!url) throw new Error("Falta URL de guías en api-config.js");
    if (!data || typeof data !== "object") {
      return { ok: false, message: "Payload de guías vacío" };
    }
    const res = await fetch(url, {
      method: "POST",
      redirect: "follow",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        action: "registrarGuias",
        data,
      }),
    });
    const text = await res.text();
    const parsed = parseAppsScriptJson(text);
    if (!parsed) {
      console.warn(
        "postGuiasToAppsScript empty/invalid",
        res.status,
        text?.slice?.(0, 200)
      );
      return {
        ok: false,
        parsed: null,
        status: res.status,
        message: "El servidor no respondió bien. Reintente.",
      };
    }
    // ok:true aunque sea duplicate (reintento seguro del mismo sendId)
    if (parsed.ok !== true) {
      return {
        ok: false,
        parsed,
        status: res.status,
        message: parsed.message || "No se pudo guardar en Guías",
      };
    }
    const sendId =
      guiasSendIdFromPayload(data) ||
      String(parsed.data?.sendId || parsed.sendId || "").trim();
    if (sendId) markGuiasSendAcknowledged(sendId);
    const detalleRows = Number(parsed.data?.detalleRows || 0);
    const detalleError = String(parsed.data?.detalleError || "").trim();
    const guiasCount = Array.isArray(data?.guias) ? data.guias.length : 0;
    // No spamear toast aquí: el flush/notifyUser avisa al terminar la cola.
    if (detalleError) {
      console.warn("guias detalleError", detalleError);
    } else if (guiasCount > 0 && detalleRows === 0) {
      console.warn("guias sin detalleRows", parsed.data);
    }
    return {
      ok: true,
      parsed,
      status: res.status,
      duplicate: !!(parsed.duplicate || parsed.data?.duplicate),
      detalleRows,
      detalleError,
    };
  }

  /** GET rápido al Sheet de guías (por fecha y DNI opcional). */
  async function fetchGuiasDayFromServer(fecha, dni) {
    const base = appsScriptRequestUrl_(scriptGuiasUrl());
    if (!base || !navigator.onLine) return null;
    const qs = new URLSearchParams({
      action: "listarGuias",
      fecha: fecha || todayISO(),
      limit: "250",
    });
    const dniQ = String(dni || "").replace(/\D/g, "");
    if (dniQ) qs.set("dni", dniQ);
    const url = `${base}?${qs.toString()}`;
    try {
      const res = await fetch(url, {
        method: "GET",
        redirect: "follow",
      });
      const parsed = parseAppsScriptJson(await res.text());
      if (!parsed?.ok || !parsed.data) return null;
      return parsed.data;
    } catch {
      return null;
    }
  }

  function guiasSendIdFromPayload(data) {
    return String(data?.sendId || data?.id || "").trim();
  }

  function loadGuiasSentMap() {
    try {
      const map = JSON.parse(localStorage.getItem(GUIAS_SENT_KEY) || "{}");
      return map && typeof map === "object" ? map : {};
    } catch {
      return {};
    }
  }

  function pruneGuiasSentMap(map) {
    const now = Date.now();
    const out = {};
    for (const [key, value] of Object.entries(map || {})) {
      const at =
        typeof value === "number"
          ? value
          : Date.parse(value?.at || value || 0) || 0;
      if (key && at && now - at < GUIAS_SENT_TTL_MS) out[key] = at;
    }
    return out;
  }

  function isGuiasSendAcknowledged(sendId) {
    const id = String(sendId || "").trim();
    if (!id) return false;
    return !!pruneGuiasSentMap(loadGuiasSentMap())[id];
  }

  function markGuiasSendAcknowledged(sendId) {
    const id = String(sendId || "").trim();
    if (!id) return;
    const map = pruneGuiasSentMap(loadGuiasSentMap());
    map[id] = Date.now();
    try {
      localStorage.setItem(GUIAS_SENT_KEY, JSON.stringify(map));
    } catch {
      /* ignore */
    }
  }

  function cloudQueueItemReady(item) {
    const retryAt = Number(item?.nextRetryAt || 0);
    return !retryAt || Date.now() >= retryAt;
  }

  function bumpCloudQueueRetry(item, lastError) {
    const attempts = (item.attempts || 0) + 1;
    const delay = Math.min(120000, 3000 * Math.pow(1.8, attempts - 1));
    return {
      ...item,
      attempts,
      nextRetryAt: Date.now() + delay,
      lastError: String(lastError || item.lastError || "").slice(0, 180),
    };
  }

  function parseAppsScriptJson(text) {
    const raw = String(text || "").trim();
    if (!raw) return null;
    try {
      const direct = JSON.parse(raw);
      if (direct && typeof direct === "object") return direct;
    } catch {
      /* try fallbacks */
    }
    const pre = raw.match(/<pre[^>]*>([\s\S]*?)<\/pre>/i);
    if (pre) {
      try {
        const fromPre = JSON.parse(pre[1].trim());
        if (fromPre && typeof fromPre === "object") return fromPre;
      } catch {
        /* ignore */
      }
    }
    const m = raw.match(/\{[\s\S]*\}/);
    if (m) {
      try {
        const embedded = JSON.parse(m[0]);
        if (embedded && typeof embedded === "object") return embedded;
      } catch {
        /* ignore */
      }
    }
    if (/"ok"\s*:\s*true/i.test(raw)) {
      return {
        ok: true,
        duplicate: /"duplicate"\s*:\s*true/i.test(raw),
      };
    }
    return null;
  }

  function bytesToBase64(bytes) {
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
    let binary = "";
    const chunk = 0x8000;
    for (let i = 0; i < u8.length; i += chunk) {
      binary += String.fromCharCode.apply(null, u8.subarray(i, i + chunk));
    }
    return btoa(binary);
  }

  /**
   * Sube el Excel del snapshot a la carpeta Drive configurada en Apps Script.
   * Devuelve { ok, url, name, message }.
   */
  function refreshTipoExportBundle(snapshot) {
    const tipo = normalizeHarvestType(
      snapshot?.tipo || state.activeExportSnapshot?.tipo || state.harvest.tipo
    );
    const list = collectTipoExportSnapshots(tipo);
    if (!list.length) return null;
    const anchor =
      list.length > 1 ? buildCombinedExportAnchor(tipo, list) : list[0];
    state.activeExportSnapshots = list;
    state.activeExportSnapshot = anchor;
    return { anchor, list };
  }

  async function uploadHarvestExcelToDrive(snapshot, opts = {}) {
    const url = appsScriptRequestUrl_(scriptExcelDriveUrl());
    if (!url) {
      return {
        ok: false,
        message:
          "Falta configurar Drive: pegue la URL …/exec en api-config.js (EXCEL_DRIVE)",
      };
    }
    if (!snapshot) {
      return { ok: false, message: "No hay registro para subir" };
    }
    if (!(await ensureXlsxLoaded())) {
      return { ok: false, message: "Excel no disponible · recargue la app" };
    }

    let bundle = null;
    if (Array.isArray(opts.snapshots) && opts.snapshots.length) {
      bundle = buildHarvestExportBundle(snapshot, opts.snapshots);
    } else if (opts.single) {
      bundle = buildHarvestExportBundle(snapshot, [snapshot]);
    } else {
      const previewList = isExportPreviewOpen()
        ? state.activeExportSnapshots
        : null;
      bundle =
        buildHarvestExportBundle(snapshot, previewList) ||
        refreshTipoExportBundle(snapshot);
    }
    if (!bundle?.list?.length && snapshotHasExportData(snapshot)) {
      bundle = { anchor: snapshot, list: [snapshot] };
    }
    if (!bundle?.list?.length) {
      return { ok: false, message: "No hay filas para el Excel" };
    }
    snapshot = bundle.anchor;
    const snapshots = bundle.list;
    let fileName = "cosecha.xlsx";
    let base64 = "";
    try {
      const wb = buildHarvestWorkbook(snapshot, snapshots);
      const bytes = XLSX.write(wb, { bookType: "xlsx", type: "array" });
      fileName = safeXlsxShareName(harvestFileName(snapshot));
      base64 = bytesToBase64(bytes);
    } catch (err) {
      console.warn("uploadHarvestExcelToDrive build", err);
      return { ok: false, message: "No se pudo crear el Excel" };
    }

    try {
      const res = await fetch(url, {
        method: "POST",
        redirect: "follow",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          action: "uploadExcel",
          data: {
            fileName,
            mimeType:
              "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            base64,
            replaceExisting: true,
            tipo: normalizeHarvestType(snapshot.tipo),
            observacion: harvestTypeObservacion(snapshot.tipo),
          },
        }),
      });
      const text = await res.text();
      const parsed = parseAppsScriptJson(text);
      if (parsed?.ok && parsed.url) {
        return {
          ok: true,
          url: String(parsed.url),
          name: String(parsed.name || fileName),
          fileId: parsed.fileId || "",
        };
      }
      return {
        ok: false,
        message:
          parsed?.message ||
          "No se pudo subir a Drive. Revise el script y el enlace de carpeta.",
      };
    } catch (err) {
      console.warn("uploadHarvestExcelToDrive", err);
      return { ok: false, message: "Error de red al subir a Drive" };
    }
  }

  function loadDriveQueue() {
    try {
      const q = JSON.parse(localStorage.getItem(DRIVE_QUEUE_KEY) || "[]");
      return Array.isArray(q) ? q : [];
    } catch {
      return [];
    }
  }

  function saveDriveQueue(queue) {
    localStorage.setItem(DRIVE_QUEUE_KEY, JSON.stringify(queue || []));
  }

  function isDriveUploadPending(snapshotId) {
    return loadDriveQueue().some((item) => item.id === String(snapshotId || ""));
  }

  function enqueueDriveUpload(snapshot) {
    if (!snapshot?.id) return false;
    const queue = loadDriveQueue().filter((item) => item.id !== snapshot.id);
    queue.push({
      id: snapshot.id,
      tipo: normalizeHarvestType(snapshot.tipo),
      fecha: snapshot.fecha || todayISO(),
      queuedAt: new Date().toISOString(),
    });
    saveDriveQueue(queue);
    updateNetworkUI();
    return true;
  }

  function loadHarvestDriveUrlMap() {
    try {
      const parsed = JSON.parse(
        localStorage.getItem(HARVEST_DRIVE_URL_KEY) || "{}"
      );
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }

  function getHarvestDriveUrl(snapshot) {
    if (!snapshot?.id) return "";
    const map = loadHarvestDriveUrlMap();
    return String(map[snapshot.id]?.url || map[snapshot.id] || "");
  }

  function saveHarvestDriveUrl(snapshot, url, name) {
    if (!snapshot?.id || !url) return;
    const map = loadHarvestDriveUrlMap();
    map[snapshot.id] = {
      url: String(url),
      name: String(name || ""),
      at: new Date().toISOString(),
    };
    try {
      localStorage.setItem(HARVEST_DRIVE_URL_KEY, JSON.stringify(map));
    } catch {
      /* ignore */
    }
  }

  async function flushDriveQueue() {
    if (!navigator.onLine) {
      return { sent: 0, remain: loadDriveQueue().length };
    }
    if (!scriptExcelDriveUrl()) {
      return { sent: 0, remain: loadDriveQueue().length };
    }
    if (state.driveUploadBusy) {
      return { sent: 0, remain: loadDriveQueue().length, busy: true };
    }
    const queue = loadDriveQueue();
    if (!queue.length) return { sent: 0, remain: 0 };

    state.driveUploadBusy = true;
    const remain = [];
    let sent = 0;
    try {
      for (const item of queue) {
        const snapshot = historySnapshotById(item.id);
        if (!snapshot) continue; // registro fuera de TTL: descartar
        if (
          getHarvestDriveUrl(snapshot) ||
          isHarvestTypeExportedToday(snapshot.tipo)
        ) {
          continue; // ya subido: no reenviar
        }
        try {
          const result = await uploadHarvestExcelToDrive(snapshot);
          if (result.ok && result.url) {
            saveHarvestDriveUrl(snapshot, result.url, result.name);
            markHarvestSnapshotSent(snapshot);
            sent += 1;
          } else {
            remain.push(item);
          }
        } catch {
          remain.push(item);
        }
      }
      saveDriveQueue(remain);
      updateNetworkUI(); // si total → 0, avisa "Sin pendientes · todo subió bien"
      if (sent > 0 && remain.length) {
        notifyUser(
          "Q Berries · Drive",
          `Drive: ${sent} subido(s) · ${remain.length} pendiente(s)`,
          { tag: "qb-drive-partial" }
        );
        renderHarvestHistory();
        renderHarvestDayChecklist();
      } else if (sent > 0) {
        renderHarvestHistory();
        renderHarvestDayChecklist();
      }
      return { sent, remain: remain.length };
    } finally {
      state.driveUploadBusy = false;
    }
  }

  async function shareDriveLink(link, fileName) {
    const text = `${fileName || "Excel"}\n${link}`;
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title: fileName || "Excel QBerries", text });
        return true;
      }
    } catch (err) {
      if (err?.name === "AbortError") return true;
    }
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(link);
        toast("Enlace de Drive copiado");
        return true;
      }
    } catch {
      /* ignore */
    }
    return false;
  }

  /**
   * Sube a Drive o deja pendiente si no hay internet.
   * Si ya hay link, ofrece compartir el enlace.
   */
  async function uploadOrQueueHarvestToDrive(snapshot, button, opts = {}) {
    if (!snapshot) {
      toast("No hay registro para subir");
      return { ok: false };
    }
    if (state.driveUploadBusy) {
      toast("Subida en curso · espere");
      return { ok: false, busy: true };
    }
    if (isHarvestTypeExportedToday(snapshot.tipo)) {
      toast(
        `${harvestTypeShort(snapshot.tipo)} ya enviado hoy · un solo envío a Drive`
      );
      return { ok: false, blocked: true };
    }
    if (!scriptExcelDriveUrl()) {
      toast("Drive no configurado en la app");
      return { ok: false };
    }

    const existing = getHarvestDriveUrl(snapshot);
    if (existing) {
      markHarvestExportSent(snapshot);
      await shareDriveLink(existing, harvestFileName(snapshot));
      return { ok: true };
    }

    if (!navigator.onLine) {
      enqueueDriveUpload(snapshot);
      toast("Sin internet · Drive en pendiente. Se sube al reconectar.");
      renderHarvestHistory();
      return { ok: false, queued: true };
    }

    // Lock sincrónico ANTES de cualquier await (bloquea doble toque)
    state.driveUploadBusy = true;
    if (button) setBtnLoading(button, true, "Subiendo…");
    try {
      const result = await uploadHarvestExcelToDrive(snapshot, opts);
      if (!result.ok) {
        enqueueDriveUpload(snapshot);
        toast(
          result.message
            ? `${result.message} · quedó pendiente`
            : "No se pudo subir · quedó pendiente"
        );
        renderHarvestHistory();
        return { ok: false, queued: true };
      }
      saveDriveQueue(loadDriveQueue().filter((item) => item.id !== snapshot.id));
      saveHarvestDriveUrl(snapshot, result.url, result.name);
      state.lastDriveExcelUrl = result.url;
      markHarvestExportSent(snapshot);
      toast("Excel subido a Drive");
      toast(harvestDayProgressMessage());
      renderHarvestHistory();
      await shareDriveLink(result.url, result.name);
      return { ok: true };
    } finally {
      state.driveUploadBusy = false;
      if (button) setBtnLoading(button, false);
    }
  }

  async function uploadActiveHarvestToDrive(button) {
    await uploadOrQueueHarvestToDrive(state.activeExportSnapshot, button);
  }
  function isNativeApp() {
    try {
      const cap = window.Capacitor?.getPlatform?.() || "";
      return cap === "android" || cap === "ios";
    } catch {
      return false;
    }
  }
  let deferredInstallPrompt = null;
  function isPwaInstalled() {
    try {
      if (isNativeApp()) return true;
      if (window.matchMedia("(display-mode: standalone)").matches) return true;
      if (window.matchMedia("(display-mode: fullscreen)").matches) return true;
      if (navigator.standalone === true) return true;
    } catch {
      /* ignore */
    }
    return false;
  }
  function syncProfileAppTools() {
    const ver = $("#profileAppVersion");
    if (ver) ver.textContent = `Versión ${APP_VERSION}`;
    const install = $("#btnProfileInstall");
    const done = $("#profileAppInstalled");
    const installed = isPwaInstalled();
    if (install) {
      install.hidden = installed;
      if (installed) install.setAttribute("hidden", "");
      else install.removeAttribute("hidden");
    }
    if (done) done.hidden = !installed;
  }
  async function installApp(button) {
    if (isPwaInstalled()) {
      toast("La app ya está instalada en este celular");
      syncProfileAppTools();
      return;
    }
    if (deferredInstallPrompt) {
      try {
        if (button) setBtnLoading(button, true, "Instalando…");
        deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice;
        if (choice?.outcome === "accepted") {
          deferredInstallPrompt = null;
          toast("App instalada");
          syncProfileAppTools();
          if (button) setBtnLoading(button, false);
          return;
        }
      } catch {
        /* el sistema no mostró el diálogo */
      }
      if (button) setBtnLoading(button, false);
    }
    location.href = "/instalar/";
  }
  function isLocalDev() {
    const host = String(location.hostname || "");
    return host === "localhost" || host === "127.0.0.1";
  }
  function apiUrl(path) {
    const rel = path.startsWith("/") ? path : `/${path}`;
    return isNativeApp() || isLocalDev() ? `${CLOUD_ORIGIN}${rel}` : rel;
  }
  /** Catálogos desde el mismo origen (PWA Netlify + service worker). */
  function assetUrl(path) {
    const rel = path.startsWith("/") ? path : `/${path}`;
    return rel;
  }

  const vendorScriptPromises = new Map();

  function vendorScriptUrl(file) {
    return `${assetUrl(`/vendor/${file}`)}?v=${encodeURIComponent(APP_VERSION)}`;
  }

  function loadScriptOnce(src) {
    if (vendorScriptPromises.has(src)) return vendorScriptPromises.get(src);
    const p = new Promise((resolve) => {
      const sel = `script[data-vendor-src="${src}"]`;
      const existing = document.querySelector(sel);
      if (existing) {
        if (existing.dataset.loaded === "1") {
          resolve(true);
          return;
        }
        existing.addEventListener("load", () => resolve(true), { once: true });
        existing.addEventListener("error", () => resolve(false), { once: true });
        return;
      }
      const s = document.createElement("script");
      s.src = src;
      s.defer = true;
      s.dataset.vendorSrc = src;
      s.onload = () => {
        s.dataset.loaded = "1";
        resolve(true);
      };
      s.onerror = () => resolve(false);
      document.head.appendChild(s);
    });
    vendorScriptPromises.set(src, p);
    return p;
  }

  async function ensureXlsxLoaded() {
    if (typeof XLSX !== "undefined") return true;
    return loadScriptOnce(vendorScriptUrl("xlsx.full.min.js"));
  }

  async function ensureJsPdfLoaded() {
    if (window.jspdf?.jsPDF) return true;
    return loadScriptOnce(vendorScriptUrl("jspdf.umd.min.js"));
  }

  /** Carga Excel en segundo plano (al abrir resumen), sin bloquear la pantalla. */
  function preloadExcelVendor() {
    if (typeof XLSX !== "undefined") return;
    loadScriptOnce(vendorScriptUrl("xlsx.full.min.js")).catch(() => {});
  }
  function reloadWithBust() {
    const url = new URL(location.href);
    url.searchParams.set("_cb", String(Date.now()));
    setTimeout(() => location.replace(url.href), 350);
  }
  async function fetchTabShellHtml(route, forceCloud = false) {
    const urls = [];
    if ((forceCloud || isNativeApp()) && navigator.onLine) {
      urls.push(`${CLOUD_ORIGIN}${route}?v=${APP_VERSION}&_=${Date.now()}`);
    }
    urls.push(route);
    for (const url of urls) {
      try {
        const res = await fetch(url, {
          cache: forceCloud || isNativeApp() ? "no-store" : "force-cache",
        });
        if (res.ok) return await res.text();
      } catch {
        /* siguiente origen */
      }
    }
    throw new Error("tab shell fetch failed");
  }
  const API = {
    login: apiUrl("/.netlify/functions/login"),
    sync: apiUrl("/.netlify/functions/sync"),
    trabajadores: apiUrl("/.netlify/functions/trabajadores"),
  };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  let navigationLocked = false;
  let loaderDepth = 0;
  let loaderShownAt = 0;
  let loaderMinTimer = 0;
  let loaderFailsafe = 0;
  const LOADER_MIN_MS = 520;
  const LOADER_MAX_MS = 2800;
  const TAB_PAGES = ["registro", "vinculo"];

  function isTabPage(page) {
    return TAB_PAGES.includes(page);
  }

  function doHideAppLoader() {
    loaderMinTimer = 0;
    if (loaderFailsafe) {
      clearTimeout(loaderFailsafe);
      loaderFailsafe = 0;
    }
    $("#appLoader")?.setAttribute("hidden", "");
    document.body.classList.remove("app-busy");
  }

  function ensureAppLoader() {
    if ($("#appLoader")) return;
    const el = document.createElement("div");
    el.id = "appLoader";
    el.className = "app-loader";
    el.hidden = true;
    el.innerHTML =
      '<div class="app-loader-card" role="status" aria-live="polite">' +
      '<span class="qb-loader qb-loader--ring" aria-hidden="true"></span>' +
      '<p class="app-loader-msg" id="appLoaderMsg">Cargando…</p></div>';
    document.body.appendChild(el);
  }

  function ensureSessionBootLoader() {
    if ($("#sessionBoot")) return;
    const el = document.createElement("div");
    el.id = "sessionBoot";
    el.className = "session-boot";
    el.hidden = true;
    el.innerHTML =
      '<div class="session-boot-card" role="status" aria-live="polite">' +
      '<span class="session-boot-brand">Q BERRIES</span>' +
      '<h2 class="session-boot-title">Iniciando sesión</h2>' +
      '<p class="session-boot-welcome" id="sessionBootWelcome">Bienvenido</p>' +
      '<div class="session-boot-bar" aria-hidden="true"><span id="sessionBootBarFill"></span></div>' +
      '<p class="session-boot-pct" id="sessionBootPct">0%</p></div>';
    document.body.appendChild(el);
  }

  function tick(ms) {
    return new Promise((resolve) => window.setTimeout(resolve, ms));
  }

  function persistSessionBoot(name, pct) {
    try {
      sessionStorage.setItem(
        SESSION_BOOT_KEY,
        JSON.stringify({
          name: String(name || "").trim(),
          pct: Math.max(0, Math.min(100, Math.round(Number(pct) || 0))),
          at: Date.now(),
        })
      );
    } catch {
      /* ignore */
    }
  }

  function readSessionBoot() {
    try {
      const raw = sessionStorage.getItem(SESSION_BOOT_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || Date.now() - Number(parsed.at || 0) > 20000) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  function clearSessionBootStorage() {
    try {
      sessionStorage.removeItem(SESSION_BOOT_KEY);
    } catch {
      /* ignore */
    }
  }

  function showSessionBootLoader(identity) {
    ensureSessionBootLoader();
    state.sessionBooting = true;
    state.scanProcessing = true;
    const name = String(identity?.nombre || "SUPERVISOR")
      .trim()
      .replace(/\s+/g, " ")
      .toUpperCase();
    const welcome = $("#sessionBootWelcome");
    if (welcome) welcome.textContent = `Bienvenido, ${name}`;
    updateSessionBootProgress(8);
    const el = $("#sessionBoot");
    if (el) {
      el.hidden = false;
      el.removeAttribute("hidden");
    }
    document.body.classList.add("session-booting", "app-busy");
  }

  function updateSessionBootProgress(pct) {
    const n = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
    const bar = $("#sessionBootBarFill");
    const pctEl = $("#sessionBootPct");
    if (bar) bar.style.width = `${n}%`;
    if (pctEl) pctEl.textContent = `${n}%`;
  }

  function hideSessionBootLoader(force) {
    state.sessionBooting = false;
    if (force) state.scanProcessing = false;
    const el = $("#sessionBoot");
    if (el) el.hidden = true;
    document.body.classList.remove("session-booting");
    if (!loaderDepth) document.body.classList.remove("app-busy");
  }

  async function finishSessionBootOnArrival() {
    const boot = readSessionBoot();
    if (!boot) return false;
    showSessionBootLoader({ nombre: boot.name });
    let pct = Math.max(70, Number(boot.pct) || 88);
    updateSessionBootProgress(pct);
    while (pct < 100) {
      pct = Math.min(100, pct + 4);
      updateSessionBootProgress(pct);
      await tick(36);
    }
    await tick(260);
    hideSessionBootLoader(true);
    clearSessionBootStorage();
    return true;
  }

  function showAppLoader(msg) {
    ensureAppLoader();
    loaderDepth += 1;
    if (loaderDepth === 1) loaderShownAt = Date.now();
    const m = $("#appLoaderMsg");
    if (m) m.textContent = msg || "Cargando…";
    const el = $("#appLoader");
    if (el) el.hidden = false;
    document.body.classList.add("app-busy");
    if (loaderFailsafe) clearTimeout(loaderFailsafe);
    loaderFailsafe = window.setTimeout(() => hideAppLoader(true), LOADER_MAX_MS);
  }

  function hideAppLoader(force) {
    if (force) {
      loaderDepth = 0;
      if (loaderMinTimer) {
        clearTimeout(loaderMinTimer);
        loaderMinTimer = 0;
      }
      doHideAppLoader();
      return;
    }
    loaderDepth = Math.max(0, loaderDepth - 1);
    if (loaderDepth > 0) return;
    const elapsed = Date.now() - loaderShownAt;
    const wait = Math.max(0, LOADER_MIN_MS - elapsed);
    if (wait > 0) {
      if (loaderMinTimer) clearTimeout(loaderMinTimer);
      loaderMinTimer = window.setTimeout(doHideAppLoader, wait);
    } else {
      doHideAppLoader();
    }
  }

  function setQrLoading(on, msg) {
    const overlay = $("#qrOverlay");
    const overlayTxt = $("#qrOverlayText");
    if (!overlay) return;
    overlay.classList.toggle("is-loading", !!on);
    if (on) {
      overlay.hidden = false;
      if (overlayTxt) overlayTxt.textContent = msg || "Procesando…";
    } else if (overlayTxt && !state.camStream) {
      overlayTxt.textContent = "Toque para activar la cámara";
    }
  }

  function setBtnLoading(btn, on, label) {
    if (!btn) return;
    if (on) {
      if (!btn.dataset.loaderOrig) btn.dataset.loaderOrig = btn.innerHTML;
      btn.disabled = true;
      btn.classList.add("is-loading");
      btn.innerHTML =
        '<span class="qb-loader qb-loader--ring-sm" aria-hidden="true"></span>' +
        `<span>${escapeHtml(label || "Espere…")}</span>`;
      return;
    }
    btn.disabled = false;
    btn.classList.remove("is-loading");
    if (btn.dataset.loaderOrig) {
      btn.innerHTML = btn.dataset.loaderOrig;
      delete btn.dataset.loaderOrig;
      hydrateIcons(btn);
    }
  }

  function setInlineLoading(el, on, msg) {
    if (!el) return;
    if (on) {
      if (el.dataset.loaderOrig === undefined) {
        el.dataset.loaderOrig = el.textContent || "";
      }
      el.innerHTML =
        '<span class="inline-load">' +
        '<span class="qb-loader qb-loader--dots" aria-hidden="true"></span>' +
        `<span>${escapeHtml(msg || "Cargando…")}</span></span>`;
      return;
    }
    if (el.dataset.loaderOrig !== undefined) {
      el.textContent = el.dataset.loaderOrig;
      delete el.dataset.loaderOrig;
    }
  }
  /** Evita que dos flush simultáneos sobrescriban ítems encolados durante el envío. */
  let vinculoFlushTail = Promise.resolve();
  let cloudFlushTail = Promise.resolve();

  function isComputerScreen() {
    try {
      // También en localhost/Live Server: PC no debe ver login ni app
      const cap = window.Capacitor?.getPlatform?.() || "";
      if (cap === "ios" || cap === "android") return false;
      const ua = String(navigator.userAgent || "");
      const touchPoints = Number(navigator.maxTouchPoints || 0);
      // Celular / tablet reales (UA) → permitir
      if (/iPhone|iPod/i.test(ua)) return false;
      if (/Android.+Mobile/i.test(ua)) return false;
      if (/iPad|Tablet/i.test(ua)) return false;
      // Android tablet (sin "Mobile") y sin señales de escritorio
      if (/Android/i.test(ua) && !/Windows|Macintosh|X11|CrOS/i.test(ua)) {
        return false;
      }
      // iPadOS reciente se reporta como MacIntel con multi-touch
      if (navigator.platform === "MacIntel" && touchPoints > 1) return false;

      // Escritorio: bloquear SIEMPRE (antes w<=1024 o touch laptop dejaban pasar)
      if (/Windows NT|Win64|WOW64|Windows\s?10|Windows\s?11/i.test(ua)) {
        return true;
      }
      if (/Macintosh|Mac OS X/i.test(ua)) return true;
      if (/(X11|Linux)/i.test(ua) && !/Android/i.test(ua)) return true;
      if (/CrOS/i.test(ua)) return true;

      // Mouse fino sin touch grueso → PC
      const fine = window.matchMedia("(pointer: fine)").matches;
      const coarse = window.matchMedia("(pointer: coarse)").matches;
      if (fine && !coarse) return true;

      // Pantalla grande sin UA móvil
      const longSide = Math.max(
        Number(window.innerWidth || 0),
        Number(window.innerHeight || 0)
      );
      if (longSide > 1200 && touchPoints === 0) return true;

      return false;
    } catch {
      return true;
    }
  }

  function ensureComputerBlock() {
    if ($("#computerBlock")) return;
    const el = document.createElement("div");
    el.id = "computerBlock";
    el.className = "computer-block";
    el.setAttribute("role", "alertdialog");
    el.setAttribute("aria-live", "polite");
    el.innerHTML =
      '<div class="computer-block-card">' +
      '<img src="/assets/logo-qberries.png" alt="QBerries" />' +
      "<p>Esta aplicación solo se usa en celular o tablet.</p>" +
      "<p>No se puede usar en computadora.</p>" +
      "</div>";
    document.body.appendChild(el);
  }

  function syncComputerBlock() {
    const blocked = isComputerScreen();
    if (!blocked) {
      document.documentElement.classList.remove("is-computer");
      return false;
    }
    document.documentElement.classList.add("is-computer");
    ensureComputerBlock();
    // Login / app no deben vivir detrás del aviso en PC
    try {
      const login = $("#securityScreen");
      if (login) {
        login.hidden = true;
        login.setAttribute("hidden", "");
      }
      const change = $("#changePassScreen");
      if (change) {
        change.hidden = true;
        change.setAttribute("hidden", "");
      }
      const modal = $("#versionModal");
      if (modal) {
        modal.hidden = true;
        modal.setAttribute("hidden", "");
      }
    } catch {
      /* ignore */
    }
    return true;
  }

  function applyPlatformClass() {
    try {
      const ua = String(navigator.userAgent || "");
      const cap = window.Capacitor?.getPlatform?.() || "";
      const isIOS = cap === "ios" || /iPhone|iPad|iPod/i.test(ua);
      const isAndroid = cap === "android" || (/Android/i.test(ua) && !isIOS);
      document.documentElement.classList.toggle("is-ios", !!isIOS);
      document.documentElement.classList.toggle("is-android", !!isAndroid);
    } catch {
      /* ignore */
    }
  }
  applyPlatformClass();
  syncComputerBlock();
  window.addEventListener("resize", syncComputerBlock);
  // paintGreeting se llama tras init (state ya existe); no aquí.

  try {
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  } catch {
    /* ignore */
  }

  function runVinculoFlushExclusive(task) {
    const next = vinculoFlushTail.then(task, task);
    vinculoFlushTail = next.catch(() => {});
    return next;
  }

  function runCloudFlushExclusive(task) {
    const next = cloudFlushTail.then(task, task);
    cloudFlushTail = next.catch(() => {});
    return next;
  }

  function mergeVinculoQueueAfterFlush(snapshot, remain) {
    const snapDnis = new Set(snapshot.map((x) => String(x.dni || "")));
    const latest = loadVinculoQueue();
    const addedWhileFlushing = latest.filter(
      (x) => !snapDnis.has(String(x.dni || ""))
    );
    const merged = new Map();
    for (const item of [...remain, ...addedWhileFlushing]) {
      const dni = String(item.dni || "");
      if (!dni) continue;
      const prev = merged.get(dni);
      const tNew = Date.parse(item.queuedAt || 0) || 0;
      const tOld = prev ? Date.parse(prev.queuedAt || 0) || 0 : 0;
      if (!prev || tNew >= tOld) merged.set(dni, item);
    }
    return [...merged.values()];
  }

  function mergeCloudQueueAfterFlush(snapshot, remain) {
    const snapIds = new Set(snapshot.map((x) => String(x.id || "")));
    const latest = loadCloudDataQueue();
    const addedWhileFlushing = latest.filter(
      (x) => !snapIds.has(String(x.id || ""))
    );
    const merged = new Map();
    for (const item of [...remain, ...addedWhileFlushing]) {
      const id = String(item.id || "");
      if (!id) continue;
      merged.set(id, item);
    }
    return [...merged.values()];
  }

  function isInternalTabUrl(target) {
    try {
      const path = new URL(target, location.origin).pathname.replace(/index\.html$/i, "");
      return /^\/(registro|vinculo)\/?$/i.test(path);
    } catch {
      return false;
    }
  }

  function parseTabShell(html) {
    const doc = new DOMParser().parseFromString(html, "text/html");
    const phone = doc.querySelector("#phone");
    return {
      html: phone ? phone.innerHTML : "",
      page: doc.body?.dataset?.page || "",
      title: doc.title || "QBerries",
    };
  }

  function cacheCurrentTabShell() {
    const page = getPage();
    if (!isTabPage(page)) return;
    const phone = $("#phone");
    if (!phone) return;
    try {
      const cacheKey = normalizeTabShellKey(
        new URL(ROUTES[page], location.origin).pathname
      );
      // Guardar siempre con Conteo visible (no persistir Guías abierta)
      const wasGuias =
        page === "registro" &&
        ($("#harvestScreen")?.dataset?.panel === "guias" ||
          $("#guidesSheet")?.classList?.contains("is-active"));
      if (wasGuias) applyGuidesPanel(false);
      const entry = {
        html: phone.innerHTML,
        page,
        title: document.title,
      };
      if (wasGuias) applyGuidesPanel(true);
      setTabShell(cacheKey, entry);
    } catch {
      /* ignore */
    }
  }

  async function switchTabClient(target, replace = false) {
    closePicker();
    closeModal();
    closeSheets();
    const url = new URL(target, location.origin + "/");
    const cacheKey = normalizeTabShellKey(url.pathname);
    let cached = getTabShell(cacheKey);
    if (!cached) {
      loadTabShellsFromStorage();
      cached = getTabShell(cacheKey);
    }
    if (!cached) {
      try {
        const html = await fetchTabShellHtml(
          url.pathname + url.search,
          false
        );
        cached = parseTabShell(html);
        setTabShell(cacheKey, cached);
      } catch {
        loadTabShellsFromStorage();
        cached = getTabShell(cacheKey);
      }
    }
    const phone = $("#phone");
    if (!phone || !cached?.html) throw new Error("tab shell missing phone");
    cacheCurrentTabShell();

    // Resaltar pestaña al toque (antes del swap) — se siente instantáneo
    const page = String(cached.page || "").trim();
    if (page === "vinculo") markTabPressed("vincular");
    else if (page === "registro") {
      const tabQ = url.searchParams.get("tab");
      markTabPressed(tabQ === "guias" ? "guias" : "registro");
    }

    // Swap en un solo frame (sin blanco intermedio)
    const tpl = document.createElement("template");
    tpl.innerHTML = cached.html;
    phone.replaceChildren(...tpl.content.childNodes);
    document.body.dataset.page = page;
    document.title = cached.title || document.title;
    // Shell nuevo: soltar escáner/cámara viejos (si no, la trasera no abre)
    try {
      state.workerQrScanner?.stop?.(true)?.catch?.(() => {});
    } catch {
      /* ignore */
    }
    state.workerQrScanner = null;
    state.workerQrStream = null;
    state.camStream = null;
    state._guidesWarmed = false;
    const href = url.pathname + url.search;
    if (replace) history.replaceState({ qbTab: page }, "", href);
    else history.pushState({ qbTab: page }, "", href);
    bindPhoneHandlers();
    activateTabPage(page, { fromTabSwitch: true });
    window.scrollTo(0, 0);
  }

  /** Activa pantalla de vínculo sin hideAllScreens (evita pestañeo). */
  function softShowVinculoScreen(identity) {
    stopCamera();
    closeGuidesSheet();
    [
      "#lockScreen",
      "#changePassScreen",
      "#securityScreen",
      "#harvestScreen",
      "#sessionScreen",
      "#appRoot",
    ].forEach((sel) => {
      const el = $(sel);
      if (el) el.hidden = true;
    });
    const screen = $("#vinculoScreen");
    if (screen) {
      screen.hidden = false;
      screen.classList.remove("is-thanks");
    }
    const thanks = $("#vinculoThanks");
    if (thanks) thanks.hidden = true;
    const form = $("#vinculoForm");
    if (form) form.hidden = false;
    const dni = String(identity?.dni || "").replace(/\D/g, "");
    const nombre = String(
      identityFullName(identity) || identity?.nombre || ""
    )
      .trim()
      .toUpperCase();
    if ($("#vinDni")) $("#vinDni").value = dni;
    if ($("#vinNombre")) $("#vinNombre").value = nombre;
    const hero = $("#vinHeroDni");
    if (hero) hero.textContent = dni ? `DNI ${dni}` : "Complete su ficha";
    const h1 = screen?.querySelector(".vinculo-user h1");
    if (h1) {
      h1.textContent = VINCULO_FORM_PAUSED ? "Control de guías" : "Vincular datos";
    }
    refreshTopnav();
    updateNetworkUI();
    // Feed en segundo plano (no bloquea ni parpadea la UI)
    if (VINCULO_FORM_PAUSED) {
      refreshVinGuiasFeed({ force: false }).catch(() => {});
    }
  }

  /** Activa Registro sin reconstruir toda la lista (cambio de pestaña rápido). */
  function softShowHarvestHome(identity, wantGuias) {
    stopCamera();
    [
      "#lockScreen",
      "#changePassScreen",
      "#securityScreen",
      "#vinculoScreen",
      "#sessionScreen",
      "#appRoot",
    ].forEach((sel) => {
      const el = $(sel);
      if (el) el.hidden = true;
    });
    if (identity?.dni) {
      state.identity = identity;
      bindSessionToIdentity(identity.dni);
    }
    paintGreeting("#harvestSupervisor", identity);
    const screen = $("#harvestScreen");
    if (screen) screen.hidden = false;
    applyGuidesPanel(!!wantGuias);
    const domCount = $$("#harvestWorkers [data-worker-id]").length;
    const stateCount = state.harvest?.workers?.length || 0;
    // Solo re-pinta si el shell no trae la lista al día
    if (domCount !== stateCount || !domCount && stateCount) {
      renderHarvest();
    } else {
      try {
        renderHarvestDayChecklist();
      } catch {
        /* ignore */
      }
    }
    requestAnimationFrame(() => {
      try {
        warmGuidesPanel();
      } catch {
        /* ignore */
      }
    });
    // Importante: el login soft no cargaba lotes → "Sin resultados"
    loadCatalogs()
      .then(() => {
        if (state.picker) renderPickerList();
      })
      .catch(() => {});
    refreshTopnav();
  }

  function activateTabPage(page, opts = {}) {
    const soft = !!opts.fromTabSwitch;
    closePicker();
    closeModal();
    closeSheets();
    closeWorkerIdModal();
    hydrateIcons($("#phone") || document);
    updateNetworkUI();
    syncTopnavVisibility();
    refreshTopnav();
    if (!hasQrLogin()) return;
    const id = state.identity || getIdentity();
    let wantGuias = false;
    try {
      wantGuias = new URLSearchParams(location.search).get("tab") === "guias";
    } catch {
      wantGuias = false;
    }
    if (page === "registro") {
      if (soft) {
        softShowHarvestHome(id, wantGuias);
      } else {
        paintGreeting("#harvestSupervisor", id);
        showHarvestHome(id);
        if (!wantGuias) applyGuidesPanel(false);
        loadCatalogs().catch(() => {});
      }
    } else if (page === "vinculo") {
      if (soft) softShowVinculoScreen(id);
      else {
        closeGuidesSheet();
        showVinculoScreen(id);
      }
    }
    // En soft ya aplicamos guias/conteo; openRequestedTab solo para excel/agregar
    if (soft) {
      let tab = "";
      try {
        tab = new URLSearchParams(location.search).get("tab") || "";
      } catch {
        tab = "";
      }
      if (tab === "excel" || tab === "agregar") openRequestedTab();
      else if (tab === "guias") {
        try {
          history.replaceState(null, "", "/registro/index.html");
        } catch {
          /* ignore */
        }
      }
      return;
    }
    openRequestedTab();
  }

  async function warmTabShells(forceCloud = false) {
    const routes = [ROUTES.registro, ROUTES.vinculo];
    await Promise.all(
      routes.map(async (route) => {
        try {
          const path = normalizeTabShellKey(
            new URL(route, location.origin).pathname
          );
          if (!forceCloud && getTabShell(path)) return;
          const html = await fetchTabShellHtml(route, forceCloud);
          const shell = parseTabShell(html);
          setTabShell(path, shell);
        } catch {
          /* offline: la pestaña actual ya está en pantalla */
        }
      })
    );
    cacheCurrentTabShell();
  }

  function beginNavigation(target, replace = false, opts = {}) {
    if (navigationLocked) return;
    navigationLocked = true;
    const tabSwitch =
      opts.tabSwitch ??
      (isInternalTabUrl(target) &&
        document.documentElement.classList.contains("has-session"));
    if (tabSwitch) {
      try {
        sessionStorage.removeItem("qb-action-loader");
        sessionStorage.removeItem("qb-tab-nav");
      } catch {
        /* ignore */
      }
      document.body.classList.add("app-tab-switch");
      switchTabClient(target, replace)
        .catch(() => {
          let href = target;
          try {
            href = new URL(target, location.origin + "/").href;
          } catch {
            href = target;
          }
          if (replace) location.replace(href);
          else location.href = href;
        })
        .finally(() => {
          window.setTimeout(() => {
            navigationLocked = false;
            document.body.classList.remove("app-tab-switch");
          }, 32);
        });
      return;
    }
    const msg = opts.loaderMsg || "Cargando…";
    if (!readSessionBoot()) {
      showAppLoader(msg);
      try {
        sessionStorage.setItem("qb-action-loader", msg);
      } catch {
        /* ignore */
      }
    }
    try {
      sessionStorage.removeItem("qb-tab-nav");
    } catch {
      /* ignore */
    }
    document.body.classList.add("app-navigating");
    let href = target;
    try {
      href = new URL(target, location.origin + "/").href;
    } catch {
      href = target;
    }
    window.setTimeout(() => {
      navigationLocked = false;
    }, 650);
    if (replace) location.replace(href);
    else location.href = href;
  }

  function goTo(page, replace = false, opts = {}) {
    const target = ROUTES[page] || ROUTES.scan;
    if (navigationLocked) return;
    const currentPath = location.pathname.replace(/index\.html$/, "");
    const targetPath = new URL(target, location.origin).pathname.replace(/index\.html$/, "");
    if (currentPath === targetPath && !location.search) return;
    /* Sin loader solo al saltar entre pestañas ya abiertas (Registro ↔ Vincular). */
    const tabSwitch =
      opts.tabSwitch ??
      (isTabPage(page) &&
        isTabPage(getPage()) &&
        document.documentElement.classList.contains("has-session"));
    beginNavigation(target, replace, { tabSwitch, loaderMsg: opts.loaderMsg });
  }

  /**
   * El teclado del celular tapa parte de la pantalla sin cambiar la altura
   * del documento (iPhone) o la cambia tarde (Android). Se mide la ventana
   * visible real para que la app ocupe justo ese alto y no quede un hueco.
   */
  let applyViewportMetrics = () => {};

  /** Lee env(safe-area-inset-*) y, en Android, refuerza con visualViewport. */
  function readEnvInset(edge) {
    const probe = document.createElement("div");
    probe.style.cssText =
      "position:fixed;visibility:hidden;pointer-events:none;padding-" +
      edge +
      ":env(safe-area-inset-" +
      edge +
      ", 0px);";
    document.body.appendChild(probe);
    const val =
      parseFloat(
        getComputedStyle(probe).getPropertyValue("padding-" + edge)
      ) || 0;
    probe.remove();
    return val;
  }

  function syncSystemInsets() {
    const root = document.documentElement;
    if (!root.classList.contains("is-android")) return;
    let bottom = readEnvInset("bottom");
    const top = readEnvInset("top");
    const vv = window.visualViewport;
    if (vv && !document.body?.classList.contains("kb-open")) {
      const layoutH = window.innerHeight;
      const visibleH = Math.round(vv.height);
      const topOff = Math.max(0, Math.round(vv.offsetTop));
      const chrome = Math.max(0, layoutH - visibleH - topOff);
      if (chrome > 0 && chrome < 140) bottom = Math.max(bottom, chrome);
    }
    root.style.setProperty("--nav-safe-bottom", `${bottom}px`);
    root.style.setProperty("--nav-bar-total", `calc(var(--nav-inner-h) + ${bottom}px)`);
    root.style.setProperty("--android-safe-top", `${top}px`);
  }

  function resetViewportLayout() {
    document.body?.classList.remove("kb-open");
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    if (document.body) document.body.scrollTop = 0;
    applyViewportMetrics();
    if (document.documentElement.classList.contains("is-android")) {
      syncSystemInsets();
      window.setTimeout(() => {
        applyViewportMetrics();
        syncSystemInsets();
      }, 100);
      window.setTimeout(() => {
        applyViewportMetrics();
        syncSystemInsets();
      }, 320);
    }
  }

  function setupViewportMetrics() {
    const root = document.documentElement;
    const vv = window.visualViewport;
    let pendingFrame = 0;

    const activeField = () =>
      document.activeElement?.closest?.("input, textarea, select") || null;

    const isOverlayField = (field) =>
      !!field?.closest?.(
        ".manual-worker-backdrop, .modal-backdrop, .picker-backdrop, .export-preview-backdrop, .check-pick-backdrop, .profile-modal-backdrop, #picker, .picker"
      );

    const scrollFieldIntoView = (field) => {
      if (
        document.documentElement.classList.contains("is-android") &&
        isOverlayField(field)
      ) {
        return;
      }
      const scroller = field.closest(
        ".harvest-scroll, .guides-scroll, .guides-sheet, .vinculo-scroll, .home-scroll, .security-screen, .lock-screen, .export-preview, .picker, .manual-worker, .check-pick"
      );
      if (scroller) {
        const rect = field.getBoundingClientRect();
        const box = scroller.getBoundingClientRect();
        const pad = 12;
        if (rect.top < box.top + pad || rect.bottom > box.bottom - pad) {
          scroller.scrollTop += rect.top - box.top - (box.height - rect.height) / 2;
        }
        return;
      }
      field.scrollIntoView({ block: "center", behavior: "auto" });
    };

    const apply = () => {
      pendingFrame = 0;
      const height = Math.round(vv ? vv.height : window.innerHeight);
      const offsetTop = vv ? Math.round(vv.offsetTop) : 0;
      const keyboard = vv
        ? Math.max(0, Math.round(window.innerHeight - vv.height - offsetTop))
        : 0;
      const open = keyboard > 120;
      root.style.setProperty("--app-h", `${height}px`);
      root.style.setProperty("--kb-h", `${keyboard}px`);
      root.style.setProperty("--vv-top", `${offsetTop}px`);
      const vw = Math.max(320, Number(window.innerWidth || 390));
      const u = Math.max(0.82, Math.min(vw / 390, 1.14));
      root.style.setProperty("--u", `${u}px`);
      document.body?.classList.toggle("kb-open", open);
      if (root.classList.contains("is-android") && !open) syncSystemInsets();
      // iPhone empuja toda la ventana hacia arriba para destapar el campo y
      // debajo asoma el fondo del sistema (franja negra). No resetear mientras
      // hay un campo enfocado: se veía rebote y el input quedaba tapado otra vez.
      if (open && !activeField() && (window.scrollY || offsetTop)) {
        window.scrollTo(0, 0);
        if (root.scrollTop) root.scrollTop = 0;
        if (document.body?.scrollTop) document.body.scrollTop = 0;
      }
    };

    /** Un ajuste por frame: los eventos de teclado llegan en ráfaga. */
    const schedule = () => {
      if (pendingFrame) return;
      pendingFrame = requestAnimationFrame(apply);
    };

    const isFieldCovered = (el) => {
      const rect = el.getBoundingClientRect();
      const visible = vv ? vv.height : window.innerHeight;
      return rect.top < 8 || rect.bottom > visible - 8;
    };

    apply();
    applyViewportMetrics = apply;
    syncSystemInsets();
    if (vv) {
      vv.addEventListener("resize", schedule);
      vv.addEventListener("scroll", schedule);
    }
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("orientationchange", () => {
      setTimeout(() => {
        apply();
        syncSystemInsets();
      }, 250);
    });
    document.addEventListener("focusin", (e) => {
      const field = e.target?.closest?.("input, textarea, select");
      if (!field) return;
        setTimeout(() => {
          apply();
        if (isOverlayField(field)) return;
        if (
          document.documentElement.classList.contains("is-android") &&
          isOverlayField(field)
        ) {
          return;
        }
        if (isFieldCovered(field)) scrollFieldIntoView(field);
      }, 280);
    });
    document.addEventListener("focusout", () => {
      setTimeout(() => {
        if (activeField()) return;
        apply();
        if (document.documentElement.classList.contains("is-android")) {
          resetViewportLayout();
        }
      }, document.documentElement.classList.contains("is-android") ? 180 : 80);
    });
  }

  const PERU_TZ = "America/Lima";

  function todayISO() {
    try {
      return new Intl.DateTimeFormat("en-CA", {
        timeZone: PERU_TZ,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date());
    } catch {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    }
  }

  function peruDateFromISO(iso) {
    const raw = String(iso || todayISO()).trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return new Date();
    return new Date(`${raw}T12:00:00-05:00`);
  }

  /** Etiqueta larga: martes, 01 de setiembre (hora Perú). */
  function formatDateLabelPE(iso) {
    try {
      return peruDateFromISO(iso).toLocaleDateString("es-PE", {
        timeZone: PERU_TZ,
        weekday: "long",
        day: "2-digit",
        month: "long",
      });
    } catch {
      return String(iso || todayISO()).split("-").reverse().join("/");
    }
  }

  function resetHarvestForNewDay(today) {
    state.harvest = emptyHarvest();
    state.harvest.fecha = today || todayISO();
    state.previewDraftByType = {};
    state.previewDraftSnapshot = null;
    state.activeExportSnapshot = null;
    state.activeExportSnapshots = null;
    saveHarvest();
  }

  /** Si en Perú ya es otro día, limpia conteos viejos y actualiza la fecha en pantalla. */
  function syncAppDayRollover(opts = {}) {
    const silent = !!opts.silent;
    const today = todayISO();
    let changed = false;
    const harvestDate = String(state.harvest?.fecha || "").slice(0, 10);

    if (harvestDate && harvestDate !== today) {
      resetHarvestForNewDay(today);
      changed = true;
      if (!silent) toast(`Nuevo día · ${formatDateLabelPE(today)}`);
    } else if (state.harvest && harvestDate !== today) {
      state.harvest.fecha = today;
      saveHarvest();
      changed = true;
    }

    const sessionDate = String(state.session?.fecha || "").slice(0, 10);
    if (sessionDate && sessionDate !== today) {
      state.session.fecha = today;
      saveStore();
      changed = true;
      state.vinGuiasFeedCache = null;
      try {
        localStorage.removeItem(GUIAS_FEED_DAY_CACHE_KEY);
      } catch {
        /* ignore */
      }
    }

    if (changed) {
      rememberCacheDay();
      if (isNewCacheDay()) requestCacheRefresh();
      if (getPage() === "registro" && $("#harvestScreen") && !$("#harvestScreen").hidden) {
        renderHarvest();
        if (typeof renderCards === "function") renderCards();
        if (typeof updateKpis === "function") updateKpis();
        if (typeof renderGuidesMeta === "function") renderGuidesMeta();
      }
    }

    const harvestDateEl = $("#harvestDate");
    if (
      harvestDateEl &&
      $("#harvestScreen")?.dataset?.panel !== "guias"
    ) {
      const label = formatDateLabelPE(state.harvest?.fecha || today);
      if (harvestDateEl.textContent !== label) {
        harvestDateEl.textContent = label;
      }
    }

    return changed;
  }

  function cacheDayStamp() {
    try {
      return localStorage.getItem(CACHE_DAY_KEY) || "";
    } catch {
      return "";
    }
  }

  function rememberCacheDay() {
    try {
      localStorage.setItem(CACHE_DAY_KEY, todayISO());
    } catch {
      /* ignore */
    }
  }

  function isNewCacheDay() {
    return cacheDayStamp() !== todayISO();
  }

  function catalogFetchCache() {
    return isNewCacheDay() ? "reload" : "force-cache";
  }

  function requestCacheRefresh() {
    try {
      const send = (sw) => sw && sw.postMessage({ type: "REFRESH_CACHE" });
      if (navigator.serviceWorker?.controller) {
        send(navigator.serviceWorker.controller);
        return;
      }
      navigator.serviceWorker?.ready?.then((reg) => send(reg.active)).catch(() => {});
    } catch {
      /* ignore */
    }
  }

  function prefetchAppShell() {
    [
      "/",
      "/index.html",
      "/registro/index.html",
      "/vinculo/index.html",
      "/styles.css",
      "/app.js",
      "/icons.js",
      "/data/supervisores-cosecha.json",
      "/data/lotes-licapa.json",
      "/data/grupos-licapa.json",
      "/data/trabajadores.json",
      "/vendor/jsQR.min.js",
      "/vendor/scanner.js",
      "/vendor/voice.js",
      "/vendor/sweetalert2.all.min.js",
    ].forEach((url) => {
      fetch(url).catch(() => {});
    });
  }

  function uid() {
    return (
      crypto.randomUUID?.() ||
      `id-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
    );
  }

  const num = (v) => {
    const n = Number(String(v).replace(/,/g, "").trim());
    return Number.isFinite(n) ? n : 0;
  };

  const fmt = (n) =>
    Number(n || 0).toLocaleString("es-PE", { maximumFractionDigits: 0 });

  const escapeHtml = (s) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const ico = (name, cls = "ico") => window.QBIcons?.svg?.(name, cls) || "";

  /** @typedef {{
   *  id: string,
   *  numeroGuia: string,
   *  lote: string,
   *  codLote: string,
   *  modulo: string,
   *  turno: string,
   *  variedad: string,
   *  jarras: number|string,
   *  jabas: number|string,
   *  horaRecojo: string,
   * }} Guia */

  const GUIA_NUM_LEN = 7;

  function normalizeNumeroGuia(raw) {
    return String(raw || "").replace(/\D/g, "").slice(0, GUIA_NUM_LEN);
  }

  function formatNumeroGuiaDisplay(raw) {
    const digits = normalizeNumeroGuia(raw);
    return digits ? `N° ${digits.padStart(GUIA_NUM_LEN, "0")}` : "";
  }

  function formatNumeroGuiaInput(raw) {
    const digits = normalizeNumeroGuia(raw);
    return digits ? digits.padStart(GUIA_NUM_LEN, "0") : "";
  }

  const emptyGuia = () => ({
    id: uid(),
    numeroGuia: "",
    fundo: "",
    lote: "",
    codLote: "",
    modulo: "",
    turno: "",
    variedad: "",
    jarras: "",
    jabas: "",
    horaRecojo: "",
  });

  function migrateGuiaList(raw) {
    const g = raw && typeof raw === "object" ? raw : {};
    const fromLinea = (ln, id) => ({
      ...emptyGuia(),
      id: id || ln?.id || uid(),
      numeroGuia: normalizeNumeroGuia(ln?.numeroGuia || g.numeroGuia || ""),
      fundo: normalizeFundo(ln?.fundo || g.fundo || ""),
      lote: ln?.lote || "",
      codLote: ln?.codLote || "",
      modulo: ln?.modulo || "",
      turno: ln?.turno || "",
      variedad: ln?.variedad || "",
      jarras: ln?.jarras ?? "",
      jabas: ln?.jabas ?? "",
      horaRecojo: ln?.horaRecojo || "",
    });
    if (Array.isArray(g.lineas) && g.lineas.length) {
      return g.lineas.map((ln, i) => fromLinea(ln, i === 0 ? g.id : undefined));
    }
    if (
      g.numeroGuia ||
      g.lote ||
      g.jarras ||
      g.jabas ||
      g.modulo ||
      g.variedad ||
      g.fundo ||
      g.horaRecojo
    ) {
      return [fromLinea(g, g.id)];
    }
    return [emptyGuia()];
  }
  const emptySession = () => ({
    ready: false,
    ownerDni: "",
    fundo: FUNDO_DEFAULT,
    /** LIC 01–70 o NO_TENGO_POR_AHORA */
    grupoLic: "",
    /** Ajuste manual (aumento o descuento). 0 = no aplica */
    ajusteJarras: 0,
    /** Total descarte / deshidratado del día. 0 = no aplica */
    descarteJarras: 0,
    descarteJabas: 0,
    descarteLote: "",
    descarteCodLote: "",
    /** Filas: { id, lote, codLote, jabas } */
    descarteItems: [],
    supervisorDni: "",
    supervisorNombre: "",
    javeroDni: "",
    javeroNombre: "",
    fecha: todayISO(),
  });

  const emptyHarvestTypeDraft = () => ({
    lote: "",
    codLote: "",
    modulo: "",
    turno: "",
    variedad: "",
    workers: [],
    loteDrafts: {},
  });

  const emptyHarvestByType = () =>
    HARVEST_TYPES.reduce((acc, item) => {
      acc[item.key] = emptyHarvestTypeDraft();
      return acc;
    }, {});

  const emptyHarvest = () => {
    const harvest = {
    fecha: todayISO(),
    tipo: "suma-jarras",
    lote: "",
    codLote: "",
    modulo: "",
    turno: "",
    variedad: "",
      byType: emptyHarvestByType(),
    workers: [],
    };
    const bucket = harvest.byType[harvest.tipo];
    harvest.lote = bucket.lote;
    harvest.codLote = bucket.codLote;
    harvest.modulo = bucket.modulo;
    harvest.turno = bucket.turno;
    harvest.variedad = bucket.variedad;
    harvest.workers = bucket.workers;
    return harvest;
  };

  const state = {
    session: emptySession(),
    guias: /** @type {Guia[]} */ ([]),
    harvest: emptyHarvest(),
    personas: /** @type {Record<string,{nombre:string,cargo?:string,celular?:string}>} */ ({}),
    supervisores: /** @type {Record<string,{nombre:string,cargo?:string,celular?:string}>} */ ({}),
    lotes: /** @type {{lote:string,codLote?:string,modulo:string,turno:string,variedad?:string}[]} */ ([]),
    grupos: /** @type {string[]} */ ([]),
    identity: /** @type {null|{dni:string,nombre:string,cargo:string}} */ (null),
    pendingConfirm: /** @type {null | (() => void)} */ (null),
    picker: /** @type {null | { kind: "grupo"|"lote", guiaId: string }} */ (null),
    timePicker: /** @type {null | { guiaId: string }} */ (null),
    timePickerDraft: /** @type {null | { hh: number, mm: number }} */ (null),
    /** Guía expandida en el acordeón (solo una abierta). */
    expandedGuiaId: /** @type {string|null} */ (null),
    netlifyReady: false,
    /** true = /.netlify/functions disponibles */
    cloudApi: false,
    unlocking: false,
    scanProcessing: false,
    sessionBooting: false,
    pendingIdentity: null,
    pendingLoginToken: "",
    pendingLoginPin: "",
    online: typeof navigator !== "undefined" ? navigator.onLine : true,
    /** Último total de pendientes (para avisar al pasar a 0). */
    lastPendingTotal: null,
    /** Boot UI listo (splash oculto). Resume desde 2.º plano no reinicia. */
    bootDone: false,
    /** Ya se detectó versión nueva en la nube (evita spam). */
    versionUpdatePending: false,
    versionReloadTimer: 0,
    pendingRemoteVersion: "",
    /** Admin desactivó la cuenta → cerrando sesión. */
    accountDisabledPending: false,
    camStream: /** @type {MediaStream|null} */ (null),
    camTimer: 0,
    workerQrStream: /** @type {MediaStream|null} */ (null),
    workerQrTimer: 0,
    workerQrBusy: false,
    /** @type {InstanceType<typeof window.FieldScanner>|null} */
    workerQrScanner: null,
    /** "add" = alta de personal · "count" = sumar jarras por QR */
    workerQrMode: "add",
    /** Escaneos / jarras sumadas en esta sesión de cámara. */
    workerQrSessionCount: 0,
    /** Último DNI hablado en conteo (nombre solo al cambiar fotocheck). */
    workerQrLastCountDni: "",
    /** Trabajador activo para sumar cantidad manual. */
    workerQrActiveDni: "",
    lastScanDni: "",
    lastScanAt: 0,
    lastWorkerQrDni: "",
    lastWorkerQrAt: 0,
    lastProcessedQR: "",
    lastRepeatQR: "",
    jarSlotHintTimer: 0,
    thanksRedirect: false,
    thanksRedirectTimer: 0,
    activeExportSnapshot: null,
    /** Todos los lotes del tipo en el resumen combinado (un solo Excel). */
    activeExportSnapshots: /** @type {object[]|null} */ (null),
    activeExportSaved: false,
    /** Clics a “Subir a Drive” en el modal abierto (2.º clic pide confirmación). */
    driveUploadBusy: false,
    driveUploadPresses: 0,
    previewDraftSnapshot: null,
    /** Borradores del modal por tipo (Suma/Resta/Descarte) sin perder datos. */
    previewDraftByType: /** @type {Record<string, object>} */ ({}),
    readyFilesAction: "share",
    readyFilesItems: [],
    historyPage: 0,
    guiasHistoryPage: 0,
    /** DNIs marcados en “Elegir trabajadores” (se conservan al buscar). */
    workerPickSelected: /** @type {Set<string>} */ (new Set()),
    vinGuiasDniFilter: "",
    vinGuiasFeedLoading: false,
    vinGuiasFeedCache: /** @type {{fecha:string,items:object[]}|null} */ (null),
    vinGuiasSearchTimer: 0,
    sessionManualPersonas: /** @type {Record<string,{nombre:string,manual?:boolean}>} */ ({}),
    /** Trabajadores agregados en esta sesión: viven hasta Cerrar sesión. */
    sessionWorkers: /** @type {Record<string,{nombre:string,manual?:boolean}>} */ ({}),
    audioCtx: /** @type {AudioContext|null} */ (null),
  };

  function hydrateIcons(root = document) {
    $$("[data-icon]", root).forEach((node) => {
      const name = node.getAttribute("data-icon");
      if (!name || !window.QBIcons) return;
      // Si el icono ya viene escrito en el HTML, no se vuelve a pintar:
      // reemplazarlo se veía como un parpadeo al abrir cada pestaña.
      if (node.firstElementChild?.tagName?.toLowerCase() === "svg") return;
      node.innerHTML = ico(
        name,
        node.classList.contains("field-ico") ? "ico ico-sm" : "ico"
      );
    });
  }

  function on(sel, event, handler) {
    const el = typeof sel === "string" ? $(sel) : sel;
    if (!el) return;
    el.addEventListener(event, handler);
  }
  function loadStore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        state.session = emptySession();
        state.guias = [];
        return;
      }
      const parsed = JSON.parse(raw);
      state.session = { ...emptySession(), ...(parsed.session || {}) };
      state.session.fundo =
        normalizeFundo(state.session.fundo) || FUNDO_DEFAULT;
      // Migrar descuento/aumento → ajusteJarras
      if (!(num(state.session.ajusteJarras) > 0)) {
        const prev =
          num(state.session.aumentoJarras) ||
          num(state.session.descuentoJarras) ||
          0;
        if (prev > 0) state.session.ajusteJarras = prev;
      }
      state.session.ajusteJarras = num(state.session.ajusteJarras) || 0;
      state.session.descarteJarras = num(state.session.descarteJarras) || 0;
      state.session.descarteJabas = num(state.session.descarteJabas) || 0;
      state.session.descarteLote = String(state.session.descarteLote || "").trim();
      state.session.descarteCodLote = String(state.session.descarteCodLote || "").trim();
      state.session.descarteItems = normalizeGuidesDescarteItems(
        state.session.descarteItems,
        state.session
      );
      recomputeGuidesDescarteTotals({ skipSave: true });
      state.guias = Array.isArray(parsed.guias) ? parsed.guias : [];
    } catch {
      state.session = emptySession();
      state.guias = [];
    }
  }

  /** Libera espacio en localStorage cuando se llena la cuota del celular. */
  function freeLocalStorageSpace_(level = 1) {
    const drop = (key) => {
      try {
        localStorage.removeItem(key);
      } catch {
        /* ignore */
      }
    };
    // 1) Cachés grandes / regenerables
    drop(TAB_SHELL_LS_KEY);
    drop("qb-tab-shells-v1");
    drop(GUIAS_FEED_DAY_CACHE_KEY);
    drop(CATALOG_CACHE_KEY);
    drop(PERSONAS_META_KEY);
    try {
      tabShellCache.clear();
    } catch {
      /* ignore */
    }
    if (level < 2) return;
    // 2) Historiales (no bloquean el trabajo del día)
    drop(HARVEST_HISTORY_KEY);
    drop(GUIAS_HISTORY_KEY);
    drop(HARVEST_FINISHED_LOTES_KEY);
    drop(HARVEST_DRIVE_URL_KEY);
    drop(GUIAS_SENT_KEY);
    if (level < 3) return;
    // 3) Último recurso: recortar guías en memoria (dejar las 12 más recientes)
    try {
      if (Array.isArray(state.guias) && state.guias.length > 12) {
        state.guias = state.guias.slice(-12);
      }
    } catch {
      /* ignore */
    }
  }

  function safeLocalSet_(key, value, opts = {}) {
    const raw = typeof value === "string" ? value : JSON.stringify(value);
    try {
      localStorage.setItem(key, raw);
      return true;
    } catch (err) {
      const name = String(err?.name || err?.message || "");
      if (
        !/QuotaExceeded|QUOTA_EXCEEDED|NS_ERROR_DOM_QUOTA/i.test(name) &&
        err?.code !== 22
      ) {
        return false;
      }
      for (let level = 1; level <= 3; level += 1) {
        freeLocalStorageSpace_(level);
        try {
          localStorage.setItem(key, raw);
          if (opts.warn !== false) {
            toast("Espacio lleno · se limpió caché del celular");
          }
          return true;
        } catch {
          /* try next level */
        }
      }
      if (opts.warn !== false) {
        toast("No hay espacio para guardar · libere memoria del celular");
      }
      return false;
    }
  }

  function saveStore() {
    const payload = {
      v: 4,
      savedAt: new Date().toISOString(),
      session: state.session,
      guias: state.guias,
    };
    if (!safeLocalSet_(STORAGE_KEY, payload)) return;
    try {
      updateMeta();
    } catch {
      /* ignore */
    }
  }

  function loadHarvest() {
    try {
      const parsed = JSON.parse(localStorage.getItem(HARVEST_KEY) || "null");
      if (!parsed || typeof parsed !== "object") {
        state.harvest = emptyHarvest();
        attachCurrentHarvestDraft();
        syncAppDayRollover({ silent: true });
        return;
      }
      const storedDate = String(parsed.fecha || "").slice(0, 10);
      const today = todayISO();
      if (storedDate && storedDate !== today) {
        resetHarvestForNewDay(today);
        return;
      }
      state.harvest = {
        ...emptyHarvest(),
        ...parsed,
      };
      hydrateHarvestByType(parsed);
      syncAppDayRollover({ silent: true });
    } catch {
      state.harvest = emptyHarvest();
      attachCurrentHarvestDraft();
      syncAppDayRollover({ silent: true });
    }
  }

  function saveHarvest() {
    try {
      syncCurrentHarvestDraft();
      safeLocalSet_(HARVEST_KEY, {
        ...state.harvest,
        savedAt: new Date().toISOString(),
      });
    } catch {
      toast("No hay espacio para guardar · libere memoria del celular");
    }
  }

  function savePersonas() {
    localStorage.setItem(PERSONAS_KEY, JSON.stringify(state.personas));
  }

  function rememberPersona(dni, nombre, cargo = "") {
    const key = String(dni || "").replace(/\D/g, "");
    const name = String(nombre || "").trim();
    if (!key || !name) return;
    state.personas[key] = {
      nombre: name.toUpperCase(),
      cargo: String(cargo || state.personas[key]?.cargo || "").toUpperCase(),
    };
    savePersonas();
  }

  /** Altas manuales: solo en el celular hasta cerrar sesión */
  function loadSessionManualPersonas() {
    try {
      const parsed = JSON.parse(
        sessionStorage.getItem(SESSION_MANUAL_PERSONAS_KEY) || "{}"
      );
      state.sessionManualPersonas =
        parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      state.sessionManualPersonas = {};
    }
  }

  function saveSessionManualPersonas() {
    sessionStorage.setItem(
      SESSION_MANUAL_PERSONAS_KEY,
      JSON.stringify(state.sessionManualPersonas || {})
    );
  }

  function rememberSessionPersona(dni, nombre) {
    const key = String(dni || "").replace(/\D/g, "");
    const name = String(nombre || "")
      .trim()
      .replace(/\s+/g, " ")
      .toUpperCase();
    if (key.length !== 8 || name.length < 3) return;
    state.sessionManualPersonas[key] = { nombre: name, manual: true };
    saveSessionManualPersonas();
  }

  function clearSessionManualPersonas() {
    state.sessionManualPersonas = {};
    sessionStorage.removeItem(SESSION_MANUAL_PERSONAS_KEY);
  }

  function sessionOwnerDni() {
    const id = state.identity || getIdentity() || {};
    return String(id.dni || "").replace(/\D/g, "");
  }

  /** Personal confirmado en registros: queda en el celular por supervisor. */
  function loadAllSavedWorkersByOwner() {
    try {
      const v2 = JSON.parse(localStorage.getItem(SAVED_WORKERS_KEY) || "null");
      if (v2?.byOwner && typeof v2.byOwner === "object") return { ...v2.byOwner };
    } catch {
      /* ignore */
    }
    try {
      const v1 = JSON.parse(localStorage.getItem(SESSION_WORKERS_KEY) || "null");
      if (v1?.workers && typeof v1.workers === "object") {
        const owner = String(v1.ownerDni || "").replace(/\D/g, "");
        if (owner) return { [owner]: v1.workers };
      }
    } catch {
      /* ignore */
    }
    return {};
  }

  function loadSessionWorkers() {
    const owner = sessionOwnerDni();
    const byOwner = loadAllSavedWorkersByOwner();
    const workers =
      owner && byOwner[owner] && typeof byOwner[owner] === "object"
        ? byOwner[owner]
        : {};
    const clean = {};
    Object.keys(workers).forEach((dni) => {
      const key = String(dni || "").replace(/\D/g, "");
      const nombre = String(workers[dni]?.nombre || "")
        .trim()
        .toUpperCase();
      if (key.length === 8 && nombre.length >= 3) {
        clean[key] = {
          nombre,
          manual: !!workers[dni]?.manual,
        };
      }
    });
    state.sessionWorkers = clean;
  }

  function saveSessionWorkers() {
    const owner = sessionOwnerDni();
    if (!owner) return;
    try {
      const byOwner = loadAllSavedWorkersByOwner();
      byOwner[owner] = state.sessionWorkers || {};
      localStorage.setItem(
        SAVED_WORKERS_KEY,
        JSON.stringify({
          byOwner,
          savedAt: new Date().toISOString(),
        })
      );
    } catch {
      /* sin espacio: el modal seguirá con lo que haya en memoria */
    }
  }

  function clearSessionWorkers() {
    state.sessionWorkers = {};
  }

  function rememberSessionWorker(dni, nombre, { manual = false, skipSave = false } = {}) {
    const key = String(dni || "").replace(/\D/g, "");
    const name = String(nombre || "")
      .trim()
      .replace(/\s+/g, " ")
      .toUpperCase();
    if (key.length !== 8 || name.length < 3) return false;
    if (!state.sessionWorkers || typeof state.sessionWorkers !== "object") {
      state.sessionWorkers = {};
    }
    const prev = state.sessionWorkers[key];
    state.sessionWorkers[key] = {
      nombre: name,
      manual: !!(manual || prev?.manual),
    };
    if (!skipSave) saveSessionWorkers();
    return true;
  }

  function captureSavedWorkers(workers) {
    let added = false;
    (workers || []).forEach((worker) => {
      if (
        rememberSessionWorker(worker?.dni, worker?.nombre, {
          manual: !!worker?.manual,
          skipSave: true,
        })
      ) {
        added = true;
      }
    });
    if (added) saveSessionWorkers();
  }

  function seedSavedWorkersFromHistory() {
    try {
      loadHarvestHistory().forEach((item) => captureSavedWorkers(item.workers));
    } catch {
      /* ignore */
    }
  }

  function seedSessionWorkersFromHarvest() {
    HARVEST_TYPES.forEach((item) => {
      harvestTypeBucket(item.key).workers.forEach((worker) => {
        rememberSessionWorker(worker.dni, worker.nombre, {
          manual: !!worker.manual,
        });
      });
    });
    seedSavedWorkersFromHistory();
  }

  function lookupPersona(dni) {
    const key = String(dni || "").replace(/\D/g, "");
    return (
      state.sessionManualPersonas[key] ||
      state.personas[key] ||
      null
    );
  }

  /** Solo supervisores de cosecha (Reporte Horas) pueden iniciar sesión */
  function lookupSupervisor(dni) {
    const key = String(dni || "").replace(/\D/g, "");
    return state.supervisores[key] || null;
  }

  function saveSupervisores() {
    localStorage.setItem(SUPERVISORES_KEY, JSON.stringify(state.supervisores));
  }

  function lookupNombre(dni) {
    return lookupPersona(dni)?.nombre || lookupSupervisor(dni)?.nombre || "";
  }

  function extractDni(text) {
    const raw = String(text || "");
    const m = raw.match(/\b(\d{8,12})\b/);
    if (m) return m[1];
    return raw.replace(/\D/g, "").slice(0, 12);
  }

  function loadCustomCatalog() {
    try {
      const raw = localStorage.getItem(CUSTOM_CATALOG_KEY);
      if (!raw) return { grupos: [], lotes: [] };
      const parsed = JSON.parse(raw);
      return {
        grupos: Array.isArray(parsed.grupos) ? parsed.grupos.map(String) : [],
        lotes: Array.isArray(parsed.lotes) ? parsed.lotes : [],
      };
    } catch {
      return { grupos: [], lotes: [] };
    }
  }

  function saveCustomCatalog(extra) {
    localStorage.setItem(CUSTOM_CATALOG_KEY, JSON.stringify(extra));
  }

  function mergeCatalogs(baseGrupos, baseLotes, extra) {
    const gSet = new Set();
    const grupos = [];
    [...baseGrupos, ...(extra.grupos || [])].forEach((g) => {
      const v = String(g || "").trim();
      if (!v) return;
      const key = v.toUpperCase();
      if (gSet.has(key)) return;
      gSet.add(key);
      grupos.push(v);
    });

    const lMap = new Map();
    [...baseLotes, ...(extra.lotes || [])].forEach((row) => {
      if (!row) return;
      const lote = String(row.lote || "").trim();
      if (!lote) return;
      const etapa = normalizeFundo(row.etapa);
      const key = `${etapa.toUpperCase()}|${lote.toUpperCase()}`;
      if (lMap.has(key)) return;
      lMap.set(key, {
        lote,
        codLote: String(row.codLote || "").trim(),
        modulo: String(row.modulo || "").trim(),
        turno: String(row.turno || "").trim(),
        variedad: String(row.variedad || "").trim(),
        etapa,
      });
    });

    const lotes = [...lMap.values()].sort((a, b) => compareLoteLabels_(a.lote, b.lote));

    return { grupos, lotes };
  }

  /** Orden natural: 207 → 208 A → 208 B → 209 (A antes que B). */
  function compareLoteLabels_(a, b) {
    const pa = parseLoteSortParts_(a);
    const pb = parseLoteSortParts_(b);
    if (pa.num !== pb.num) return pa.num - pb.num;
    if (pa.suffix !== pb.suffix) {
      return pa.suffix.localeCompare(pb.suffix, "es", { sensitivity: "base" });
    }
    return String(a || "").localeCompare(String(b || ""), "es", {
      numeric: true,
      sensitivity: "base",
    });
  }

  function parseLoteSortParts_(value) {
    const raw = String(value || "")
      .trim()
      .toUpperCase()
      .replace(/\s+/g, " ");
    const m = raw.match(/^(\d+)\s*([A-Z]*)(.*)$/);
    if (!m) {
      return { num: Number.POSITIVE_INFINITY, suffix: raw };
    }
    return {
      num: Number(m[1]) || 0,
      suffix: `${m[2] || ""}${String(m[3] || "").trim()}`.trim(),
    };
  }

  async function fetchCatalogFile(path) {
    const rel = path.startsWith("/") ? path : `/${path}`;
    try {
      const res = await fetch(rel, { cache: catalogFetchCache() });
      if (res.ok) return await res.json();
    } catch {
      /* offline */
    }
    return [];
  }

  function loadCachedCatalogBase_() {
    try {
      const raw = JSON.parse(localStorage.getItem(CATALOG_CACHE_KEY) || "null");
      if (!raw || typeof raw !== "object") return { grupos: [], lotes: [] };
      return {
        grupos: Array.isArray(raw.grupos) ? raw.grupos : [],
        lotes: Array.isArray(raw.lotes) ? raw.lotes : [],
      };
    } catch {
      return { grupos: [], lotes: [] };
    }
  }

  function saveCachedCatalogBase_(grupos, lotes) {
    if (!Array.isArray(grupos) || !Array.isArray(lotes) || !lotes.length) return;
    try {
      localStorage.setItem(
        CATALOG_CACHE_KEY,
        JSON.stringify({
          grupos,
          lotes,
          at: Date.now(),
        })
      );
    } catch {
      /* ignore */
    }
  }

  async function loadCatalogs() {
    let baseGrupos = [];
    let baseLotes = [];
    try {
      const [grupos, lotes] = await Promise.all([
        fetchCatalogFile("/data/grupos-licapa.json"),
        fetchCatalogFile("/data/lotes-licapa.json"),
      ]);
      baseGrupos = Array.isArray(grupos) ? grupos : [];
      // lotes-licapa.json es un array; también aceptar { lotes: [...] }
      if (Array.isArray(lotes)) baseLotes = lotes;
      else if (Array.isArray(lotes?.lotes)) baseLotes = lotes.lotes;
      else baseLotes = [];
    } catch {
      /* offline / file:// */
    }
    // Offline / tras update: usar último catálogo guardado en el celular
    if (!baseLotes.length || !baseGrupos.length) {
      const cached = loadCachedCatalogBase_();
      if (!baseLotes.length && cached.lotes.length) baseLotes = cached.lotes;
      if (!baseGrupos.length && cached.grupos.length) baseGrupos = cached.grupos;
    } else {
      saveCachedCatalogBase_(baseGrupos, baseLotes);
    }
    const merged = mergeCatalogs(baseGrupos, baseLotes, loadCustomCatalog());
    state.grupos = merged.grupos;
    state.lotes = merged.lotes;
    return merged;
  }

  function findLoteByCod(codLote) {
    const code = String(codLote || "").trim().toUpperCase();
    if (!code) return null;
    return (
      state.lotes.find(
        (l) => String(l.codLote || "").trim().toUpperCase() === code
      ) || null
    );
  }

  /** Resuelve lote por codLote (preciso) o por número + etapa. */
  function resolveLoteRef(value, etapa) {
    const raw = String(value || "").trim();
    if (!raw) return null;
    const byCode = findLoteByCod(raw);
    if (byCode) return byCode;
    return findLote(raw, etapa);
  }

  function findLote(lote, etapa) {
    const key = String(lote || "").trim().toUpperCase();
    if (!key) return null;
    const byCode = findLoteByCod(key);
    if (byCode) return byCode;
    const fund = normalizeFundo(etapa);
    const matches = state.lotes.filter(
      (l) => String(l.lote).toUpperCase() === key
    );
    if (fund && fund !== "Licapa III") {
      const hit = matches.find((l) => normalizeFundo(l.etapa) === fund);
      if (hit) return hit;
      const custom = matches.find((l) => !normalizeFundo(l.etapa));
      if (custom) return custom;
      return null;
    }
    // Si hay varios con el mismo número, no adivinar Sekoya: preferir cod exacto ya cubierto.
    if (matches.length > 1) {
      const withCode = matches.filter((l) => String(l.codLote || "").trim());
      if (withCode.length === 1) return withCode[0];
    }
    return matches[0] || null;
  }

  /**
   * Lotes por fundo/etapa:
   * - Licapa I / II → solo su etapa (o sin etapa)
   * - Licapa III → lotes etapa III + también I/II (regla de campo)
   * Antes: III no incluía etapa "Licapa III" → faltaba p.ej. lote 206
   */
  function loteMatchesFundo(row, fundo) {
    const fund = normalizeFundo(fundo);
    const etapa = normalizeFundo(row?.etapa);
    if (!fund) return true;
    if (fund === "Licapa III") {
      return (
        !etapa ||
        etapa === "Licapa III" ||
        etapa === "Licapa I" ||
        etapa === "Licapa II"
      );
    }
    // I o II: no mezclar lotes de III
    if (!etapa) return true;
    return etapa === fund;
  }

  /** Lotes del catálogo para el fundo elegido (etapa Licapa I / II). */
  function lotesForEtapa(etapa) {
    const fund = normalizeFundo(etapa);
    if (!fund) return state.lotes.slice();
    return state.lotes.filter((l) => loteMatchesFundo(l, fund));
  }

  function rowForGuiaLote(guia, fundo) {
    const fund = normalizeFundo(fundo);
    const code = String(guia?.codLote || "").trim();
    if (code) {
      const byCode = state.lotes.find((l) => String(l.codLote || "") === code);
      if (byCode) return loteMatchesFundo(byCode, fund) ? byCode : null;
    }
    const row =
      fund === "Licapa III" ? findLote(guia?.lote) : findLote(guia?.lote, fund);
    return row && loteMatchesFundo(row, fund) ? row : null;
  }

  function fillGuiaFromLote(guia, row, loteLabel) {
    guia.lote = String(loteLabel || row?.lote || "").trim();
    guia.modulo = String(row?.modulo || "").trim();
    guia.turno = String(row?.turno || "").trim();
    guia.variedad = String(row?.variedad || "").trim();
    guia.codLote = String(row?.codLote || "").trim();
  }

  function clearGuiaLote(guia) {
    guia.lote = "";
    guia.codLote = "";
    guia.modulo = "";
    guia.turno = "";
    guia.variedad = "";
  }

  function addCustomGrupo(nombre) {
    const v = String(nombre || "").trim();
    if (!v) return null;
    const extra = loadCustomCatalog();
    const exists = [...state.grupos, ...extra.grupos].some(
      (g) => String(g).toUpperCase() === v.toUpperCase()
    );
    if (!exists) {
      extra.grupos.push(v);
      saveCustomCatalog(extra);
    }
    const merged = mergeCatalogs(state.grupos, state.lotes, extra);
    state.grupos = merged.grupos;
    state.lotes = merged.lotes;
    return v;
  }

  function addCustomLote(lote, modulo = "", turno = "", variedad = "", etapa = "") {
    const v = String(lote || "").trim();
    if (!v) return null;
    const extra = loadCustomCatalog();
    const fund = normalizeFundo(etapa);
    const exists = extra.lotes.some(
      (l) =>
        String(l.lote).toUpperCase() === v.toUpperCase() &&
        normalizeFundo(l.etapa) === fund
    );
    if (!exists && !findLote(v, fund)) {
      extra.lotes.push({
        lote: v,
        codLote: "",
        modulo: String(modulo || "").trim(),
        turno: String(turno || "").trim(),
        variedad: String(variedad || "").trim(),
        etapa: fund,
      });
      saveCustomCatalog(extra);
    }
    // re-merge: use current catalogs as base + extras
    const baseGrupos = state.grupos.filter(
      (g) =>
        !extra.grupos.some((x) => String(x).toUpperCase() === String(g).toUpperCase())
    );
    const baseLotes = state.lotes.filter(
      (l) =>
        !extra.lotes.some(
          (x) =>
            String(x.lote).toUpperCase() === String(l.lote).toUpperCase() &&
            normalizeFundo(x.etapa) === normalizeFundo(l.etapa)
        )
    );
    const merged = mergeCatalogs(baseGrupos, baseLotes, extra);
    state.grupos = merged.grupos;
    state.lotes = merged.lotes;
    return findLote(v, fund);
  }

  function selectTrigger(icon, label, field, value, placeholder) {
    const shown = String(value || "").trim();
    return `
      <label class="guia-field">
        <span class="gf-label">${ico(icon, "ico ico-sm")} ${label}</span>
        <button type="button" class="select-trigger" data-pick="${field}" aria-label="${escapeHtml(label)}">
          ${
            shown
              ? `<span>${escapeHtml(shown)}</span>`
              : `<span class="ph">${escapeHtml(placeholder)}</span>`
          }
          <span class="chev">${ico("search", "ico")}</span>
        </button>
      </label>`;
  }

  function snapshotScrollers() {
    return ["guides-scroll", "harvest-scroll", "vinculo-scroll"].map((cls) => {
      const el = document.querySelector(`.${cls}`);
      return el ? { el, top: el.scrollTop } : null;
    }).filter(Boolean);
  }

  function restoreScrollers(saved) {
    (saved || []).forEach((item) => {
      if (item?.el) item.el.scrollTop = item.top;
    });
  }

  function closePicker() {
    const saved = snapshotScrollers();
    state.picker = null;
    $("#pickerQuery")?.blur();
    if (document.activeElement?.closest?.("#picker")) {
      try {
        document.activeElement.blur();
      } catch {
        /* ignore */
      }
    }
    const el = $("#picker");
    if (el) el.hidden = true;
    const q = $("#pickerQuery");
    if (q) q.value = "";
    const addBtn = $("#pickerAdd");
    if (addBtn) addBtn.hidden = false;
    hidePickerCreate();
    document.body?.classList.remove("kb-open");
    window.scrollTo(0, 0);
    applyViewportMetrics();
    restoreScrollers(saved);
    requestAnimationFrame(() => restoreScrollers(saved));
    window.setTimeout(() => restoreScrollers(saved), 80);
    window.setTimeout(() => restoreScrollers(saved), 280);
  }

  function grupoLicList_() {
    const out = [
      { key: "NO_TENGO", primary: "No tengo", secondary: "LIC" },
    ];
    for (let n = 1; n <= 60; n++) {
      const num = String(n).padStart(2, "0");
      out.push({
        key: `GRUPO LIC ${num}`,
        primary: `Grupo LIC ${num}`,
        secondary: "LIC",
      });
    }
    return out;
  }

  /** Guías: LIC 1–70 + No tengo por ahora (después de Fundo). */
  function guidesLicList_() {
    const out = [
      {
        key: "NO_TENGO_POR_AHORA",
        primary: "No tengo por ahora",
        secondary: "LIC",
      },
    ];
    for (let n = 1; n <= 70; n++) {
      const num = String(n).padStart(2, "0");
      out.push({
        key: `LIC ${num}`,
        primary: `LIC ${num}`,
        secondary: "",
      });
    }
    return out;
  }

  function isGuidesLicNoTengo_(raw) {
    const s = String(raw || "")
      .trim()
      .toUpperCase()
      .replace(/_/g, " ");
    return /NO\s*TENGO/.test(s);
  }

  function normGuidesLic_(raw) {
    if (isGuidesLicNoTengo_(raw)) return "NO_TENGO_POR_AHORA";
    const gNum = String(raw || "").replace(/\D/g, "");
    if (gNum && Number(gNum) >= 1 && Number(gNum) <= 70) {
      return `LIC ${String(Number(gNum)).padStart(2, "0")}`;
    }
    return "";
  }

  function displayGuidesLic_(raw) {
    const v = normGuidesLic_(raw);
    if (!v) return "";
    if (v === "NO_TENGO_POR_AHORA") return "NO TENGO";
    return v;
  }

  function isValidGuidesLic_(v) {
    return !!normGuidesLic_(v);
  }

  function grupoNumList_() {
    const out = [
      { key: "NO_TENGO", primary: "No tengo", secondary: "" },
    ];
    for (let n = 1; n <= 60; n++) {
      const num = String(n).padStart(2, "0");
      out.push({
        key: `GRUPO ${num}`,
        primary: `Grupo ${num}`,
        secondary: "",
      });
    }
    return out;
  }

  function isNoTengo_(raw) {
    const s = String(raw || "")
      .trim()
      .toUpperCase()
      .replace(/_/g, " ");
    return /NO\s*TENGO/.test(s);
  }

  function isValidGrupoLic_(v) {
    return isNoTengo_(v) || /^GRUPO LIC ([0-5][0-9]|60)$/.test(v);
  }

  function isValidGrupoNum_(v) {
    return isNoTengo_(v) || /^GRUPO ([0-5][0-9]|60)$/.test(v);
  }

  function displayGrupo_(v) {
    if (isNoTengo_(v)) return "No tengo";
    return String(v || "").replace(/^GRUPO\s+/i, "Grupo ");
  }

  function normGrupoLic_(raw) {
    if (isNoTengo_(raw)) return "NO_TENGO";
    const gNum = String(raw || "").replace(/\D/g, "");
    if (gNum && Number(gNum) >= 1 && Number(gNum) <= 60) {
      return `GRUPO LIC ${String(Number(gNum)).padStart(2, "0")}`;
    }
    return "";
  }

  function normGrupoNum_(raw) {
    if (isNoTengo_(raw)) return "NO_TENGO";
    const gNum = String(raw || "").replace(/\D/g, "");
    if (gNum && Number(gNum) >= 1 && Number(gNum) <= 60) {
      return `GRUPO ${String(Number(gNum)).padStart(2, "0")}`;
    }
    return "";
  }

  function setVinGrupoLicUI(value) {
    const v = normGrupoLic_(value);
    const hidden = $("#vinGrupoLic");
    const label = $("#vinGrupoLicLabel");
    if (hidden) hidden.value = v;
    if (!label) return;
    if (v) {
      label.textContent = displayGrupo_(v);
      label.classList.remove("ph");
    } else {
      label.textContent = "Elegir";
      label.classList.add("ph");
    }
  }

  function setVinGrupoUI(value) {
    const v = normGrupoNum_(value);
    const hidden = $("#vinGrupo");
    const label = $("#vinGrupoLabel");
    if (hidden) hidden.value = v;
    if (!label) return;
    if (v) {
      label.textContent = displayGrupo_(v);
      label.classList.remove("ph");
    } else {
      label.textContent = "Elegir";
      label.classList.add("ph");
    }
  }

  function openPicker(kind, guiaId) {
    if (
      kind === "grupoLic" ||
      kind === "grupoNum" ||
      kind === "guidesLic" ||
      kind === "harvestLote" ||
      kind === "guidesDescarteLote" ||
      kind === "harvestType"
    ) {
      state.picker = { kind, guiaId: guiaId || "" };
      const title = $("#pickerTitle");
      const query = $("#pickerQuery");
      const search = query?.closest(".picker-search");
      const addBtn = $("#pickerAdd");
      if (title) {
        title.textContent =
          kind === "grupoLic"
            ? "Buscar Grupo LIC"
            : kind === "guidesLic"
              ? "Seleccionar LIC"
              : kind === "grupoNum"
                ? "Buscar Grupo"
                : kind === "harvestType"
                  ? "Tipo de registro"
                  : "Buscar lote";
      }
      if (query) {
        query.placeholder =
          kind === "grupoLic"
            ? "Buscar Grupo LIC 01, 02…"
            : kind === "guidesLic"
              ? "Buscar LIC 01…70 o No tengo"
              : kind === "grupoNum"
                ? "Buscar Grupo 01, 02…"
                : "Buscar lote...";
        query.value = "";
      }
      if (search) {
        search.hidden = kind === "harvestType";
      }
      if (addBtn) {
        addBtn.hidden = kind !== "harvestLote";
      }
      hidePickerCreate();
      renderPickerList();
      const backdrop = $("#picker");
      if (backdrop) {
        backdrop.hidden = false;
        hydrateIcons(backdrop);
      }
      if (kind === "harvestLote" || kind === "lote") {
        loadCatalogs()
          .then(() => {
            if (state.picker?.kind === kind) renderPickerList();
          })
          .catch(() => {});
      }
      if (kind !== "harvestType") {
        setTimeout(() => query?.focus({ preventScroll: true }), 60);
      }
      return;
    }

    const guia = findGuia(guiaId);
    if (!guia) return;
    if (kind === "lote" && !normalizeFundo(guia.fundo)) {
      toast("Seleccione primero el fundo");
      openPicker("fundo", guiaId);
      return;
    }
    state.picker = { kind, guiaId };
    const title = $("#pickerTitle");
    const query = $("#pickerQuery");
    const search = query?.closest(".picker-search");
    const addBtn = $("#pickerAdd");
    if (title) {
      title.textContent =
        kind === "fundo"
          ? "Seleccionar fundo"
          : kind === "lote"
            ? `Buscar lote · ${normalizeFundo(guia.fundo)}`
            : "Buscar por grupo";
    }
    if (query) {
      query.placeholder =
        kind === "lote"
          ? "Buscar lote..."
          : "Buscar grupo...";
      query.value = "";
    }
    if (search) search.hidden = kind === "fundo";
    if (addBtn) {
      addBtn.hidden = kind === "fundo";
      addBtn.textContent = "Agregar uno";
    }
    hidePickerCreate();
    renderPickerList();
    const backdrop = $("#picker");
    if (backdrop) {
      backdrop.hidden = false;
      hydrateIcons(backdrop);
    }
    // Siempre refrescar catálogo al abrir lote (evita "Sin lotes para Licapa I"
    // cuando el celular tenía caché vacía / SW viejo).
    if (kind === "lote" || kind === "harvestLote") {
      loadCatalogs()
        .then(() => {
          if (state.picker?.kind === kind) renderPickerList();
        })
        .catch(() => {});
    }
    if (kind !== "fundo") {
      setTimeout(() => query?.focus({ preventScroll: true }), 60);
    }
  }

  function pickerItems() {
    const ctx = state.picker;
    if (!ctx) return [];
    const q = String($("#pickerQuery")?.value || "")
      .trim()
      .toLowerCase();

    if (ctx.kind === "grupoLic") {
      return grupoLicList_().filter((g) => {
        if (!q) return true;
        if (isNoTengo_(g.key)) return "no tengo".includes(q) || q.includes("no");
        const n = String(parseInt(g.key.replace(/\D/g, ""), 10));
        return (
          g.primary.toLowerCase().includes(q) ||
          g.key.toLowerCase().includes(q) ||
          n.includes(q) ||
          q.includes("lic")
        );
      });
    }
    if (ctx.kind === "guidesLic") {
      return guidesLicList_().filter((g) => {
        if (!q) return true;
        if (isGuidesLicNoTengo_(g.key)) {
          return (
            "no tengo por ahora".includes(q) ||
            q.includes("no") ||
            q.includes("ahora")
          );
        }
        const n = String(parseInt(g.key.replace(/\D/g, ""), 10));
        return (
          g.primary.toLowerCase().includes(q) ||
          g.key.toLowerCase().includes(q) ||
          n.includes(q) ||
          q.includes("lic")
        );
      });
    }
    if (ctx.kind === "grupoNum") {
      return grupoNumList_().filter((g) => {
        if (!q) return true;
        if (isNoTengo_(g.key)) return "no tengo".includes(q) || q.includes("no");
        const n = String(parseInt(g.key.replace(/\D/g, ""), 10));
        return (
          g.primary.toLowerCase().includes(q) ||
          g.key.toLowerCase().includes(q) ||
          n.includes(q)
        );
      });
    }
    if (ctx.kind === "harvestType") {
      return HARVEST_TYPES.map((item) => {
        const exported = isHarvestTypeExportedToday(item.key);
        return {
          key: item.key,
          primary: item.label,
          secondary: exported ? "Ya enviado · bloqueado" : "",
          disabled: exported,
          raw: item,
        };
      });
    }
    if (ctx.kind === "fundo") {
      return FUNDO_OPTIONS.map((f) => ({
        key: f,
        primary: f,
        secondary: "",
        raw: f,
      }));
    }

    if (ctx.kind === "grupo") {
      return state.grupos
        .filter((g) => !q || String(g).toLowerCase().includes(q))
        .map((g) => ({
          key: g,
          primary: g,
          secondary: "",
          raw: g,
        }));
    }
    if (ctx.kind === "harvestLote") {
      return state.lotes
        .filter((l) => {
          if (!q) return true;
          const loteQuery = q.replace(/^lote\s*/i, "").trim();
          const hay = `${l.lote} ${l.codLote || ""} ${l.modulo || ""} ${l.turno || ""} ${l.variedad || ""} ${l.etapa || ""}`.toLowerCase();
          return hay.includes(loteQuery);
        })
        .map((l) => {
          const pickKey = String(l.codLote || l.lote || "").trim();
          const blocked = isHarvestLoteBlocked(pickKey, state.harvest.tipo);
          return {
            key: pickKey,
            primary: `Lote ${l.lote}`,
            secondary: blocked
              ? "Finalizado o subido · no editable aquí"
              : `${l.etapa ? `${l.etapa} · ` : ""}${l.modulo || "—"} · T${l.turno || "—"} · ${l.variedad || "—"}`.replace(
                  /\s·\s$/,
                  ""
                ),
            disabled: blocked,
            raw: l,
          };
        });
    }
    if (ctx.kind === "guidesDescarteLote") {
      return collectGuidesSelectedLotes()
        .filter((l) => {
          if (!q) return true;
          const loteQuery = q.replace(/^lote\s*/i, "").trim();
          const hay = `${l.lote} ${l.codLote || ""}`.toLowerCase();
          return hay.includes(loteQuery);
        })
        .map((l) => ({
          key: l.lote,
          primary: `Lote ${l.lote}`,
          secondary: `${l.modulo || "—"} · T${l.turno || "—"} · ${l.variedad || l.codLote || ""}`.replace(
            /\s·\s$/,
            ""
          ),
          raw: l,
        }));
    }
    const guiaFundo = normalizeFundo(findGuia(ctx.guiaId)?.fundo);
    const anyEtapa = guiaFundo === "Licapa III";
    return lotesForEtapa(guiaFundo)
      .filter((l) => {
        if (!q) return true;
        const loteQuery = q.replace(/^lote\s*/i, "").trim();
        const hay = `${l.lote} ${l.codLote || ""} ${l.modulo || ""} ${l.turno || ""} ${l.variedad || ""} ${l.etapa || ""}`.toLowerCase();
        return hay.includes(loteQuery);
      })
      .map((l) => ({
        key: anyEtapa && l.codLote ? l.codLote : l.lote,
        primary: `Lote ${l.lote}`,
        secondary: (anyEtapa && l.etapa ? `${l.etapa} · ` : "") + `${l.modulo || "—"} · T${l.turno || "—"} · ${l.variedad || l.codLote || ""}`.replace(/\s·\s$/, ""),
        raw: l,
      }));
  }

  function renderPickerList() {
    const list = $("#pickerList");
    if (!list) return;
    const items = pickerItems();
    let selected = "";
    if (state.picker?.kind === "grupoLic") {
      selected = $("#vinGrupoLic")?.value || "";
    } else if (state.picker?.kind === "guidesLic") {
      selected = currentGuidesLic() || "";
    } else if (state.picker?.kind === "grupoNum") {
      selected = $("#vinGrupo")?.value || "";
    } else if (state.picker?.kind === "harvestLote") {
      selected =
        String(state.harvest.codLote || state.harvest.lote || "").trim();
    } else if (state.picker?.kind === "guidesDescarteLote") {
      selected = findGuidesDescarteItem(state.picker.guiaId)?.lote || "";
    } else if (state.picker?.kind === "harvestType") {
      selected = state.harvest.tipo || "suma-jarras";
    } else if (state.picker && findGuia(state.picker.guiaId)) {
      const guia = findGuia(state.picker.guiaId);
      if (state.picker.kind === "lote") {
        const pickedFundo = normalizeFundo(guia?.fundo);
        selected =
          pickedFundo === "Licapa III" && guia?.codLote
            ? guia.codLote
            : guia?.lote || "";
      } else if (state.picker.kind === "fundo") {
        selected = normalizeFundo(guia?.fundo || "");
      } else {
        selected = guia?.grupo || "";
      }
    }

    if (!items.length) {
      const emptyFundo = normalizeFundo(findGuia(state.picker?.guiaId)?.fundo);
      const emptyMsg =
        state.picker?.kind === "guidesDescarteLote"
          ? "Primero elija lotes en las guías de arriba."
          : state.picker?.kind === "lote" && emptyFundo
            ? state.lotes.length
              ? `Sin lotes para ${emptyFundo}. Pruebe otro fundo o Agregar uno.`
              : `Cargando lotes de ${emptyFundo}…`
            : state.lotes.length
              ? "Sin resultados."
              : "Cargando lotes…";
      list.innerHTML = `<div class="picker-empty">${emptyMsg}</div>`;
      // Si el catálogo está vacío, forzar otra carga
      if (
        !state.lotes.length &&
        (state.picker?.kind === "lote" || state.picker?.kind === "harvestLote")
      ) {
        loadCatalogs()
          .then(() => {
            if (state.picker) renderPickerList();
          })
          .catch(() => {});
      }
      return;
    }

    list.innerHTML = items
      .map((it) => {
        const active =
          String(selected || "").toUpperCase() === String(it.key).toUpperCase()
            ? " is-active"
            : "";
        const disabledCls = it.disabled ? " is-disabled" : "";
        const disabledAttr = it.disabled ? " disabled aria-disabled=\"true\"" : "";
        const sec = it.secondary
          ? ` – <span>${escapeHtml(it.secondary)}</span>`
          : "";
        return `<button type="button" class="picker-item${active}${disabledCls}" data-pick-value="${escapeHtml(it.key)}" role="option"${disabledAttr}>
          <strong>${escapeHtml(it.primary)}</strong>${sec}
        </button>`;
      })
      .join("");
  }

  function applyPickerValue(value) {
    const ctx = state.picker;
    if (!ctx) return;
    const v = String(value || "").trim();
    if (!v) return;

    if (ctx.kind === "grupoLic") {
      setVinGrupoLicUI(v);
      closePicker();
      toast(displayGrupo_(normGrupoLic_(v)));
      return;
    }
    if (ctx.kind === "guidesLic") {
      setGuidesLic(v);
      closePicker();
      if ($("#guidesSummaryModal") && !$("#guidesSummaryModal").hidden) {
        renderGuidesSummaryCard();
      }
      toast(displayGuidesLic_(v) || "LIC");
      return;
    }
    if (ctx.kind === "grupoNum") {
      setVinGrupoUI(v);
      closePicker();
      toast(displayGrupo_(normGrupoNum_(v)));
      return;
    }
    if (ctx.kind === "harvestLote") {
      if (isHarvestLoteBlocked(v, state.harvest.tipo)) {
        toast(
          `Lote finalizado o ya subido · ábralo en “Lotes finalizados” o elija otro`
        );
        return;
      }
      const nextRow = resolveLoteRef(v);
      if (!nextRow) {
        toast("No se encontró ese lote en el catálogo");
        return;
      }
      const curKey = harvestLoteDraftKey(
        state.harvest.lote,
        state.harvest.codLote
      );
      const nextKey = harvestLoteDraftKey(nextRow.lote, nextRow.codLote);
      const changing =
        curKey && nextKey && curKey !== nextKey;
      const workerCount = (state.harvest.workers || []).length;

      const applyChange = () => {
        const result = selectHarvestLote(v);
        closePicker();
        if (result?.ok) {
          const row = result.lote;
          toast(
            row
              ? `Lote ${row.lote} · ${row.variedad || "—"}`
              : `Lote ${v}`
          );
        } else if (result?.reason === "blocked") {
          toast("Ese lote no se puede elegir ahora");
        } else if (result?.reason === "missing") {
          toast("No se encontró ese lote en el catálogo");
        }
      };

      // Equivocación de lote: permitir cambiar con cuidado si ya hay personal.
      if (changing && workerCount > 0) {
        closePicker();
        confirmModal(
          "Cambiar de lote",
          `Ahora está en lote ${state.harvest.lote || "—"} (${state.harvest.variedad || "—"}). ¿Pasar a lote ${nextRow.lote} (${nextRow.variedad || "—"})?\n\nLos ${workerCount} trabajador(es) se mantienen en el nuevo lote.`,
          applyChange,
          "Sí, cambiar lote"
        );
        return;
      }
      applyChange();
      return;
    }
    if (ctx.kind === "guidesDescarteLote") {
      setGuidesDescarteLote(v);
      closePicker();
      toast(`Lote ${v}`);
      return;
    }
    if (ctx.kind === "harvestType") {
      if (isHarvestTypeExportedToday(v)) {
        toast(`${harvestTypeShort(v)} ya enviado hoy · elija otro tipo`);
        return;
      }
      if (!HARVEST_TYPES.some((item) => item.key === v)) return;
      switchHarvestType(v);
      closePicker();
      toast(harvestTypeLabel(v));
      return;
    }

    const guia = findGuia(ctx.guiaId);
    if (!guia) return;

    if (ctx.kind === "fundo") {
      const fundo = normalizeFundo(v);
      if (!FUNDO_OPTIONS.includes(fundo)) return;
      guia.fundo = fundo;
      if (guia.lote) {
        const row = rowForGuiaLote(guia, fundo);
        if (!row) clearGuiaLote(guia);
        else fillGuiaFromLote(guia, row, guia.lote);
      }
      saveStore();
      pruneGuidesDescarteAgainstGuias();
      closePicker();
      renderCards();
      if ($("#guidesSummaryModal") && !$("#guidesSummaryModal").hidden) {
        renderGuidesSummaryCard();
      }
      toast(guia.lote ? `Fundo ${fundo}` : `Fundo ${fundo} · elija el lote`);
      return;
    }

    if (ctx.kind === "grupo") {
      guia.grupo = v;
    } else if (normalizeFundo(guia.fundo) === "Licapa III") {
      const row =
        state.lotes.find((l) => String(l.codLote || "") === v) || findLote(v);
      if (row) fillGuiaFromLote(guia, row, row.lote || v);
      else guia.lote = v;
    } else {
      const row = findLote(v, guia.fundo);
      if (row) fillGuiaFromLote(guia, row, v);
      else {
        guia.lote = v;
      }
    }
    saveStore();
    closePicker();
    renderCards();
    if (ctx.kind === "lote") pruneGuidesDescarteAgainstGuias();
    toast(ctx.kind === "grupo" ? `Grupo ${v}` : `Lote ${v}`);
  }

  function hidePickerCreate() {
    const form = $("#pickerCreate");
    if (form) form.hidden = true;
    const kind = state.picker?.kind;
    const search = $("#pickerQuery")?.closest(".picker-search");
    const list = $("#pickerList");
    if (search) search.hidden = kind === "fundo" || kind === "harvestType";
    if (list) list.hidden = false;
    if ($("#pickerNewLote")) $("#pickerNewLote").value = "";
    if ($("#pickerNewModulo")) $("#pickerNewModulo").value = "";
    if ($("#pickerNewTurno")) $("#pickerNewTurno").value = "";
    resetPickerVariedad();
    closePickerVariedadMenu();
  }

  function showPickerCreate() {
    const form = $("#pickerCreate");
    if (!form) return;
    const search = $("#pickerQuery")?.closest(".picker-search");
    const list = $("#pickerList");
    const addBtn = $("#pickerAdd");
    const title = $("#pickerTitle");
    const typed = String($("#pickerQuery")?.value || "").trim();
    if (search) search.hidden = true;
    if (list) list.hidden = true;
    if (addBtn) addBtn.hidden = true;
    if (title) title.textContent = "Nuevo lote";
    form.hidden = false;
    if ($("#pickerNewLote")) $("#pickerNewLote").value = typed.replace(/^lote\s*/i, "");
    if ($("#pickerNewModulo")) $("#pickerNewModulo").value = "";
    if ($("#pickerNewTurno")) $("#pickerNewTurno").value = "";
    resetPickerVariedad();
    closePickerVariedadMenu();
    hydrateIcons(form);
    setTimeout(() => $("#pickerNewLote")?.focus({ preventScroll: true }), 40);
  }

  function resetPickerVariedad() {
    const input = $("#pickerNewVariedad");
    const label = $("#pickerVariedadLabel");
    if (input) input.value = "";
    if (label) {
      label.textContent = "Elegir variedad";
      label.classList.add("ph");
    }
    $$("#pickerVariedadMenu [data-variedad]").forEach((btn) =>
      btn.classList.remove("is-selected")
    );
  }

  function closePickerVariedadMenu() {
    const menu = $("#pickerVariedadMenu");
    const trigger = $("#btnPickerVariedad");
    if (menu) menu.hidden = true;
    if (trigger) {
      trigger.classList.remove("is-open");
      trigger.setAttribute("aria-expanded", "false");
    }
  }

  function togglePickerVariedadMenu() {
    const menu = $("#pickerVariedadMenu");
    const trigger = $("#btnPickerVariedad");
    if (!menu || !trigger) return;
    const open = menu.hidden;
    menu.hidden = !open;
    trigger.classList.toggle("is-open", open);
    trigger.setAttribute("aria-expanded", open ? "true" : "false");
  }

  function setPickerVariedad(value) {
    const v = String(value || "").trim();
    const input = $("#pickerNewVariedad");
    const label = $("#pickerVariedadLabel");
    if (input) input.value = v;
    if (label) {
      label.textContent = v || "Elegir variedad";
      label.classList.toggle("ph", !v);
    }
    $$("#pickerVariedadMenu [data-variedad]").forEach((btn) => {
      btn.classList.toggle("is-selected", btn.dataset.variedad === v);
    });
    closePickerVariedadMenu();
  }

  function onPickerCreateSave(e) {
    e?.preventDefault?.();
    const ctx = state.picker;
    if (!ctx || (ctx.kind !== "lote" && ctx.kind !== "harvestLote")) return;
    const lote = String($("#pickerNewLote")?.value || "").trim();
    const modulo = String($("#pickerNewModulo")?.value || "").trim();
    const turno = String($("#pickerNewTurno")?.value || "").trim();
    const variedad = String($("#pickerNewVariedad")?.value || "").trim();
    if (!lote) {
      toast("Escriba el lote");
      $("#pickerNewLote")?.focus({ preventScroll: true });
      return;
    }
    if (!modulo) {
      toast("Escriba el módulo");
      $("#pickerNewModulo")?.focus({ preventScroll: true });
      return;
    }
    if (!turno) {
      toast("Escriba el turno");
      $("#pickerNewTurno")?.focus({ preventScroll: true });
      return;
    }
    if (!variedad) {
      toast("Elija la variedad");
      $("#btnPickerVariedad")?.focus({ preventScroll: true });
      return;
    }
    const etapa =
      ctx.kind === "lote" ? normalizeFundo(findGuia(ctx.guiaId)?.fundo) : "";
    const row = addCustomLote(lote, modulo, turno, variedad, etapa);
    if (row) applyPickerValue(row.lote);
  }

  function onPickerAdd() {
    const ctx = state.picker;
    if (!ctx || ctx.kind === "grupoLic" || ctx.kind === "grupoNum" || ctx.kind === "guidesLic") return;
    if (ctx.kind === "lote" || ctx.kind === "harvestLote") {
      showPickerCreate();
      return;
    }
    const typed = String($("#pickerQuery")?.value || "").trim();
    if (!typed) {
      toast("Escriba arriba lo que desea agregar");
      $("#pickerQuery")?.focus({ preventScroll: true });
      return;
    }
    if (ctx.kind === "grupo") {
      const g = addCustomGrupo(typed);
      if (g) applyPickerValue(g);
    }
  }

  function getPin() {
    return localStorage.getItem(PIN_KEY) || DEFAULT_PIN;
  }
  function setPin(pin) {
    localStorage.setItem(PIN_KEY, pin);
  }
  function isUnlocked() {
    return sessionStorage.getItem(SESSION_KEY) === "1";
  }
  function sessionPin() {
    return sessionStorage.getItem(SESSION_PIN_KEY) || "";
  }

  /** Saludo: primer apellido (LEON ANTUNEZ CRISTOPHER → LEON). */
  function greetingName(full, fallback) {
    const parts = String(full || "")
      .trim()
      .toUpperCase()
      .split(/\s+/)
      .filter(Boolean);
    return parts[0] || fallback || "";
  }

  function identityFullName(identity) {
    let id = identity || null;
    if (!id) {
      try {
        id = state?.identity || null;
      } catch {
        id = null;
      }
    }
    if (!id) id = getIdentity() || {};
    const dni = String(id.dni || "").replace(/\D/g, "");
    const fromId = String(id.nombre || "").trim();
    if (fromId) return fromId;
    const fromCatalog = dni ? String(lookupSupervisor(dni)?.nombre || "").trim() : "";
    if (fromCatalog) return fromCatalog;
    try {
      const ls = JSON.parse(localStorage.getItem(IDENTITY_LS_KEY) || "null");
      if (ls?.nombre && (!dni || String(ls.dni || "").replace(/\D/g, "") === dni)) {
        return String(ls.nombre).trim();
      }
    } catch {
      /* ignore */
    }
    return "";
  }

  function paintGreeting(sel, identity) {
    const el = $(sel);
    if (!el) return;
    const name = greetingName(identityFullName(identity));
    if (name) {
      el.textContent = name;
      return;
    }
    const current = String(el.textContent || "").trim();
    if (current && current.toUpperCase() !== "SUPERVISOR") return;
    el.textContent = "Supervisor";
  }

  function getIdentity() {
    let fromSession = null;
    let fromLs = null;
    try {
      fromSession = JSON.parse(sessionStorage.getItem(IDENTITY_KEY) || "null");
    } catch {
      fromSession = null;
    }
    try {
      fromLs = JSON.parse(localStorage.getItem(IDENTITY_LS_KEY) || "null");
    } catch {
      fromLs = null;
    }
    const session = fromSession?.dni ? fromSession : null;
    const ls = fromLs?.dni ? fromLs : null;
    if (session && ls && String(session.dni).replace(/\D/g, "") === String(ls.dni).replace(/\D/g, "")) {
      if (!String(session.nombre || "").trim() && ls.nombre) {
        return { ...ls, ...session, nombre: ls.nombre };
      }
      return { ...ls, ...session, nombre: session.nombre || ls.nombre };
    }
    return session || ls;
  }

  function authenticatedDni() {
    try {
      const auth = JSON.parse(localStorage.getItem(AUTH_SESSION_KEY) || "null");
      return String(auth?.dni || "").replace(/\D/g, "");
    } catch {
      return "";
    }
  }

  function authenticatedToken() {
    try {
      const auth = JSON.parse(localStorage.getItem(AUTH_SESSION_KEY) || "null");
      return String(auth?.token || "");
    } catch {
      return "";
    }
  }

  function saveAuthenticatedSession(identity, token) {
    const dni = String(identity?.dni || "").replace(/\D/g, "");
    if (!dni) return;
    if (PASSWORD_REQUIRED && !token) return;
    localStorage.setItem(
      AUTH_SESSION_KEY,
      JSON.stringify({
        dni,
        token: token || `qr:${dni}`,
        authenticatedAt: new Date().toISOString(),
      })
    );
  }

  function clearAuthenticatedSession() {
    localStorage.removeItem(AUTH_SESSION_KEY);
    sessionStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(SESSION_PIN_KEY);
  }

  function isVinculoComplete_(info) {
    if (!info) return false;
    const cel = String(info.celular || "").replace(/\D/g, "");
    const sup = String(info.supervisorGlobal || "").trim();
    return (
      cel.length >= 9 &&
      sup.length >= 3 &&
      isValidGrupoNum_(info.grupo) &&
      isValidGrupoLic_(info.grupoLic)
    );
  }

  /** Login de registro = sesión autenticada (no expulsar por catálogo lento). */
  function hasQrLogin() {
    if (wasLoggedOut()) return false;
    const id = state.identity || getIdentity();
    if (!id?.dni) return false;
    const dni = String(id.dni).replace(/\D/g, "");
    if (PASSWORD_REQUIRED) {
      if (authenticatedDni() !== dni || !authenticatedToken()) return false;
    }
    const persona = lookupSupervisor(dni);
    if (!persona) {
      // JSON aún no cargado → no borrar (evita salto a seguridad en refresh)
      if (!Object.keys(state.supervisores || {}).length) {
        state.identity = id;
        return true;
      }
      // Sesión con contraseña válida → mantener aunque el JSON no liste el DNI
      if (PASSWORD_REQUIRED && authenticatedDni() === dni && authenticatedToken()) {
        state.identity = id;
        setIdentity(id);
        return true;
      }
      // Ya vinculado en este celular → mantener sesión aunque falle el catálogo
      const done = vinculoDoneMap()[dni];
      if (isVinculoComplete_(done) || isVinculoComplete_(id)) {
        state.identity = {
          dni,
          nombre: id.nombre || "",
          cargo: id.cargo || "SUPERVISOR DE COSECHA",
          celular: done?.celular || id.celular || "",
          supervisorGlobal: done?.supervisorGlobal || id.supervisorGlobal || "",
          grupo: done?.grupo || id.grupo || "",
          grupoLic: done?.grupoLic || id.grupoLic || "",
          linked: true,
        };
        setIdentity(state.identity);
        return true;
      }
      return false;
    }
    const done = vinculoDoneMap()[dni] || {};
    state.identity = {
      dni,
      nombre: persona.nombre || id.nombre || "",
      cargo: persona.cargo || id.cargo || "SUPERVISOR DE COSECHA",
      celular: done.celular || persona.celular || id.celular || "",
      supervisorGlobal: done.supervisorGlobal || id.supervisorGlobal || "",
      grupo: done.grupo || id.grupo || "",
      grupoLic: done.grupoLic || id.grupoLic || "",
      linked: isVinculoComplete_(done) || isVinculoComplete_(id) || !!id.linked,
    };
    setIdentity(state.identity);
    return true;
  }

  /** Tras refresh / salir del navegador: recupera el último vínculo de este celular */
  /**
   * Tras cerrar sesión no se debe reconstruir al supervisor anterior:
   * la app tiene que exigir un nuevo escaneo de carnet.
   */
  function wasLoggedOut() {
    try {
      return localStorage.getItem(LOGOUT_FLAG_KEY) === "1";
    } catch {
      return false;
    }
  }

  function markLoggedOut() {
    try {
      localStorage.setItem(LOGOUT_FLAG_KEY, "1");
    } catch {
      /* ignore */
    }
  }

  function clearLoggedOutFlag() {
    try {
      localStorage.removeItem(LOGOUT_FLAG_KEY);
    } catch {
      /* ignore */
    }
  }

  function restoreIdentityFromVinculo_() {
    if (wasLoggedOut()) return null;
    const existing = getIdentity();
    if (existing?.dni) {
      const dni = String(existing.dni).replace(/\D/g, "");
      const done = vinculoDoneMap()[dni] || {};
      const merged = {
        ...existing,
        dni,
        celular: done.celular || existing.celular || "",
        supervisorGlobal: done.supervisorGlobal || existing.supervisorGlobal || "",
        grupo: done.grupo || existing.grupo || "",
        grupoLic: done.grupoLic || existing.grupoLic || "",
        linked:
          !!existing.linked ||
          isVinculoComplete_(done) ||
          isVinculoComplete_(existing),
      };
      state.identity = merged;
      setIdentity(merged);
      return merged;
    }
    const map = vinculoDoneMap();
    let best = null;
    let bestAt = 0;
    Object.keys(map).forEach((dni) => {
      const info = map[dni] || {};
      if (!isVinculoComplete_(info)) return;
      const t = Date.parse(info.at || 0) || 0;
      if (t >= bestAt) {
        bestAt = t;
        const persona = lookupSupervisor(dni) || {};
        best = {
          dni: String(dni).replace(/\D/g, ""),
          nombre: persona.nombre || info.nombre || "",
          cargo: persona.cargo || "SUPERVISOR DE COSECHA",
          celular: info.celular || "",
          supervisorGlobal: info.supervisorGlobal || "",
          grupo: info.grupo || "",
          grupoLic: info.grupoLic || "",
          linked: true,
        };
      }
    });
    if (best?.dni) {
      setIdentity(best);
      return best;
    }
    return null;
  }

  /** Evita mezclar datos de otro DNI al refrescar el mismo dispositivo */
  function bindSessionToIdentity(dni) {
    const owner = String(dni || "").replace(/\D/g, "");
    if (!owner) return;
    const prev = String(state.session?.ownerDni || "").replace(/\D/g, "");
    if (prev && prev !== owner) {
      state.session = emptySession();
      state.guias = [];
    }
    state.session.ownerDni = owner;
    saveStore();
  }

  function setIdentity(identity) {
    state.identity = identity || null;
    try {
      if (identity) {
        sessionStorage.setItem(IDENTITY_KEY, JSON.stringify(identity));
        localStorage.setItem(IDENTITY_LS_KEY, JSON.stringify(identity));
      } else {
        sessionStorage.removeItem(IDENTITY_KEY);
        localStorage.removeItem(IDENTITY_LS_KEY);
      }
    } catch {
      /* ignore */
    }
  }

  function hideAllScreens() {
    [
      "#lockScreen",
      "#changePassScreen",
      "#securityScreen",
      "#vinculoScreen",
      "#harvestScreen",
      "#sessionScreen",
      "#appRoot",
    ].forEach((sel) => {
      const el = $(sel);
      if (el) el.hidden = true;
    });
  }

  function setAuthMsg(el, text, kind) {
    if (!el) return;
    el.textContent = text || "";
    el.classList.remove("is-error", "is-info", "is-ok");
    if (!text) return;
    el.classList.add(
      kind === "info" ? "is-info" : kind === "ok" ? "is-ok" : "is-error"
    );
  }

  /** Quita splash blanco+logo cuando la UI real ya está lista. */
  function markAppEntered_() {
    try {
      state.bootDone = true;
      if (state._bootWatchdog) {
        clearTimeout(state._bootWatchdog);
        state._bootWatchdog = 0;
      }
      document.documentElement.classList.add("app-entered");
      document.documentElement.style.background = "#ffffff";
      if (document.body) document.body.style.background = "#ffffff";
      const splash = document.getElementById("appEntrySplash");
      if (splash) {
        splash.hidden = true;
        splash.setAttribute("aria-hidden", "true");
      }
      bootLog_("entered");
    } catch {
      /* ignore */
    }
  }

  /** Nunca dejar fondo negro (iOS dark / error JS / resume). */
  function ensureLightCanvas_() {
    try {
      document.documentElement.style.background = "#ffffff";
      document.documentElement.style.colorScheme = "light only";
      if (document.body) {
        document.body.style.background = "#ffffff";
        document.body.style.colorScheme = "light only";
      }
    } catch {
      /* ignore */
    }
  }

  /** Soft resume: 2.º plano → primer plano SIN reiniciar la app. */
  function softResumeFromBackground_() {
    ensureLightCanvas_();
    // Si ya entró, no volver a mostrar splash ni re-correr init
    if (state.bootDone || document.documentElement.classList.contains("app-entered")) {
      markAppEntered_();
    }
    try {
      updateNetworkUI();
    } catch {
      /* ignore */
    }
    if (navigator.onLine) {
      flushPendingUploadsOnReconnect();
    } else {
      registerBackgroundSync_();
    }
  }

  function bootLog_(step) {
    try {
      if (!state._bootT0) state._bootT0 = Date.now();
      const t = Date.now() - state._bootT0;
      const prev = JSON.parse(sessionStorage.getItem("qb-boot-log") || "[]");
      const next = Array.isArray(prev) ? prev : [];
      next.push({ t, step: String(step || ""), v: APP_VERSION });
      while (next.length > 50) next.shift();
      sessionStorage.setItem("qb-boot-log", JSON.stringify(next));
    } catch {
      /* ignore */
    }
  }

  /** Si el cold start se cuelga: forzar UI visible (nunca negra permanente). */
  function forceRevealAppUi_() {
    try {
      bootLog_("force-reveal");
      ensureLightCanvas_();
      document.body.classList.remove(
        "app-booting",
        "session-booting",
        "app-busy",
        "app-navigating"
      );
      document.body.classList.add("app-ready");
      hideSessionBootLoader(true);
      hideAppLoader(true);
      unlockVersionUi_();
      // Restaurar sesión local sin red
      if (authenticatedDni() && authenticatedToken()) {
        clearLoggedOutFlag();
        document.documentElement.classList.add("has-session");
        if (!getIdentity()?.dni) {
          const dni = authenticatedDni();
          const persona = lookupSupervisor(dni) || {};
          setIdentity({
            dni,
            nombre: persona.nombre || "",
            cargo: persona.cargo || "SUPERVISOR DE COSECHA",
          });
        }
        try {
          showMainFlow();
        } catch {
          /* ignore */
        }
      } else {
        try {
          const harvest = $("#harvestScreen");
          const vin = $("#vinculoScreen");
          const sec = $("#securityScreen");
          if (harvest && !harvest.hidden) {
            /* ok */
          } else if (vin && !vin.hidden) {
            /* ok */
          } else if (sec) {
            sec.hidden = false;
          }
        } catch {
          /* ignore */
        }
      }
      markAppEntered_();
    } catch {
      try {
        markAppEntered_();
      } catch {
        /* ignore */
      }
    }
  }

  function startColdBootWatchdog_() {
    if (state._bootWatchdog) return;
    state._bootWatchdog = window.setTimeout(() => {
      state._bootWatchdog = 0;
      if (state.bootDone && document.documentElement.classList.contains("app-entered")) {
        return;
      }
      forceRevealAppUi_();
    }, 2800);
  }

  function showSecurityLogin(msg, opts = {}) {
    if (syncComputerBlock()) return;
    state.scanProcessing = false;
    hideAppLoader(true);
    setQrLoading(false);
    stopCamera();
    closeSheets();
    closePicker();
    const force = !!opts.force;
    if (!force) {
      const saved = restoreIdentityFromVinculo_() || getIdentity();
      const savedDni = String(saved?.dni || "").replace(/\D/g, "");
      if (
        savedDni &&
        (!PASSWORD_REQUIRED ||
          (authenticatedDni() === savedDni && authenticatedToken()))
      ) {
        state.identity = saved;
        setIdentity(saved);
        showMainFlow();
        return;
      }
    } else {
      setIdentity(null);
      state.pendingIdentity = null;
      state.pendingLoginToken = "";
      state.pendingLoginPin = "";
    }
    if (getPage() !== "scan") {
      goTo("scan", true);
      return;
    }
    hideAllScreens();
    // Nunca mostrar "Crear contraseña" al abrir: solo tras primer login válido.
    const change = $("#changePassScreen");
    if (change) {
      change.hidden = true;
      change.classList.remove("is-busy");
    }
    const screen = $("#securityScreen");
    if (screen) screen.hidden = false;
    const title = $("#loginTitle");
    if (title) title.textContent = "Iniciar sesión";
    const stepLabel = $("#loginStepLabel");
    if (stepLabel) stepLabel.textContent = "Ingrese su usuario y contraseña";
    if ($("#loginForm")) $("#loginForm").hidden = false;
    if ($("#authCard")) $("#authCard").classList.remove("is-busy");
    if ($("#loginDni")) $("#loginDni").value = "";
    if ($("#loginPass")) $("#loginPass").value = "";
    setAuthMsg($("#pinMsg"), msg || "", msg ? "error" : "");
    setAuthMsg($("#secMsg"), "", "");
    hydrateIcons(screen);
    updateNetworkUI();
    if ($("#btnSecBack")) {
      const hasSession = PASSWORD_REQUIRED
        ? !!(authenticatedDni() && authenticatedToken())
        : !!(getIdentity()?.dni || authenticatedDni());
      $("#btnSecBack").hidden = !hasSession;
    }
    setTimeout(() => $("#loginDni")?.focus(), 80);
    // Login real visible: ya no hace falta el splash de entrada
    requestAnimationFrame(() => markAppEntered_());
  }

  /** Compat: deja listo el login con DNI ya validado (p. ej. flujos internos). */
  function showPasswordGate(identity) {
    stopCamera();
    state.pendingIdentity = identity;
    hideAllScreens();
    const screen = $("#securityScreen");
    if (screen) screen.hidden = false;
    if ($("#loginForm")) $("#loginForm").hidden = false;
    if ($("#loginDni")) $("#loginDni").value = String(identity?.dni || "");
    setAuthMsg($("#pinMsg"), "", "");
    if ($("#loginPass")) {
      $("#loginPass").value = "";
      setTimeout(() => $("#loginPass")?.focus(), 80);
    }
    hydrateIcons(screen);
    updateNetworkUI();
  }

  function submitLoginForm() {
    const raw = String($("#loginDni")?.value || "").replace(/\D/g, "");
    if ($("#loginDni")) $("#loginDni").value = raw;
    const ok = validateSecurityDni(raw);
    if (!ok) {
      const msg = $("#pinMsg");
      if (msg && !msg.textContent) {
        setAuthMsg(msg, "DNI no autorizado · solo Supervisores de Cosecha", "error");
      }
      return;
    }
    state.pendingIdentity = ok;
    attemptLogin($("#loginPass")?.value);
  }

  function continueAuthWithDni() {
    submitLoginForm();
  }

  function ensureSessionGate() {
    sessionStorage.setItem(SESSION_KEY, "1");
    if (!sessionPin()) {
      sessionStorage.setItem(SESSION_PIN_KEY, getPin());
    }
  }

  function unlock(pin) {
    sessionStorage.setItem(SESSION_KEY, "1");
    if (pin) sessionStorage.setItem(SESSION_PIN_KEY, pin);
    else if (!sessionPin()) sessionStorage.setItem(SESSION_PIN_KEY, getPin());
    showSecurityLogin("");
    ensureNotifyPermission().catch(() => {});
  }

  function wipeLocalAppData() {
    const keys = [
      STORAGE_KEY,
      HARVEST_KEY,
      HARVEST_HISTORY_KEY,
      HARVEST_FINISHED_LOTES_KEY,
      HARVEST_SENT_KEY,
      HARVEST_DRIVE_URL_KEY,
      GUIAS_HISTORY_KEY,
      CUSTOM_CATALOG_KEY,
      VINCULO_QUEUE_KEY,
      CLOUD_DATA_QUEUE_KEY,
      DRIVE_QUEUE_KEY,
      VINCULO_DONE_KEY,
      SESSION_MANUAL_PERSONAS_KEY,
      SESSION_WORKERS_KEY,
      SAVED_WORKERS_KEY,
      IDENTITY_KEY,
      IDENTITY_LS_KEY,
      AUTH_SESSION_KEY,
      SESSION_KEY,
      SESSION_PIN_KEY,
    ];
    keys.forEach((key) => {
      try {
        localStorage.removeItem(key);
      } catch {
        /* ignore */
      }
      try {
        sessionStorage.removeItem(key);
      } catch {
        /* ignore */
      }
    });
    state.session = emptySession();
    state.guias = [];
    state.expandedGuiaId = null;
    state.harvest = emptyHarvest();
    state.previewDraftByType = {};
    state.previewDraftSnapshot = null;
    state.activeExportSnapshot = null;
    state.activeExportSaved = false;
    state.sessionManualPersonas = {};
    if (state.sessionWorkers) state.sessionWorkers = {};
    state.pendingIdentity = null;
    state.identity = null;
  }

  function lock() {
    stopCamera();
    hideSessionBootLoader(true);
    clearSessionBootStorage();
    state.pendingIdentity = null;
    markLoggedOut();
    wipeLocalAppData();
    clearAuthenticatedSession();
    clearSessionManualPersonas();
    clearSessionWorkers();
    setIdentity(null);
    requestCacheRefresh();
    if (getPage() === "scan") {
      showSecurityLogin("", { force: true });
    } else {
      goTo("scan", true);
    }
  }

  /**
   * Admin desactivó la cuenta → notificación + cierre de sesión en la PWA.
   */
  function forceAccountDisabledLogout_() {
    if (state.accountDisabledPending) return;
    state.accountDisabledPending = true;
    const title = "Cuenta desactivada";
    const body =
      "Ya no trabaja en Q Berries. Su cuenta fue desactivada. Se cierra la sesión.";
    try {
      notifyUser(title, body, {
        tag: "qb-account-disabled",
        url: "/index.html",
      });
    } catch {
      /* ignore */
    }
    toast(body);
    try {
      window.QBVoice?.speak?.(
        "Cuenta desactivada. Ya no trabaja en Q Berries.",
        { force: true }
      );
    } catch {
      /* ignore */
    }
    try {
      stopWorkerQrCamera?.();
    } catch {
      /* ignore */
    }
    try {
      stopCamera?.();
    } catch {
      /* ignore */
    }
    // Breve para que vea el aviso; luego logout total
    setTimeout(() => {
      try {
        lock();
      } catch {
        /* ignore */
      }
      try {
        showSecurityLogin(
          "Cuenta desactivada · ya no trabaja en Q Berries",
          { force: true }
        );
      } catch {
        goTo("scan", true);
      }
      state.accountDisabledPending = false;
    }, 900);
  }

  /** Consulta Code.gs: si ACTIVO=false, echa de la PWA. */
  async function checkAccountActive_() {
    if (!navigator.onLine) return;
    if (state.accountDisabledPending) return;
    if (state.versionUpdatePending) return;
    const dni =
      authenticatedDni() ||
      String(state.identity?.dni || getIdentity()?.dni || "").replace(/\D/g, "");
    if (!dni || dni.length < 8) return;
    // Solo con sesión abierta
    if (!(hasQrLogin() || (authenticatedDni() && authenticatedToken()))) return;
    if (!scriptSupervisoresUrl()) return;
    try {
      const data = await postSupervisoresToAppsScript("estadoCuenta", { dni });
      if (!data || data.ok === false) return; // error de red/servidor → no expulsar
      if (data.inactive === true || data.activo === false || data.missing === true) {
        forceAccountDisabledLogout_();
      }
    } catch {
      /* ignore */
    }
  }

  const LOGOUT_WARN =
    "Se borrará TODO en este celular: historial, guías, conteos (Suma/Resta/Descarte), DNIs agregados, lotes extras y datos pendientes. Tendrá que iniciar sesión otra vez.";

  function requireQrLogin() {
    ensureSessionGate();
    if (!hasQrLogin()) {
      showSecurityLogin("Inicie sesión para continuar");
      return false;
    }
    return true;
  }

  function showMainFlow() {
    stopCamera();
    ensureSessionGate();
    if (!hasQrLogin()) {
      showSecurityLogin("Inicie sesión para continuar");
      return;
    }
    // Tras pintar Conteo/Guías, quitar splash blanco+logo
    requestAnimationFrame(() =>
      requestAnimationFrame(() => markAppEntered_())
    );
    const id = state.identity || getIdentity();
    bindSessionToIdentity(id.dni);
    // El DNI habilita toda la app. Vincular es una ficha opcional de Sistemas.
    if (getPage() === "vinculo") {
      showVinculoScreen(id);
      return;
    }
    if (getPage() === "registro") {
      showHarvestHome(id);
      return;
    }
    // Desde el escáner: abrir Registro (vincular es opcional desde la pestaña).
    if (!SESSION_FORM_ENABLED) {
      goTo("registro", true);
      return;
    }
    if (needsVinculo(id)) {
      goTo("vinculo", true);
      return;
    }
    if (!state.session.ready) {
      hideAllScreens();
      $("#sessionScreen").hidden = false;
      fillSessionForm();
      if (id && !$("#sesSupDni").value) {
        $("#sesSupDni").value = id.dni;
        $("#sesSupNombre").value = id.nombre;
      }
      if ($("#sesHeroDni")) {
        $("#sesHeroDni").textContent = id?.dni ? `DNI ${id.dni}` : "";
      }
      hydrateIcons($("#sessionScreen"));
      updateNetworkUI();
      return;
    }
    hideAllScreens();
    $("#appRoot").hidden = false;
    hydrateIcons($("#appRoot"));
    renderSessionBanner();
    renderCards();
    updateKpis();
    updateNetworkUI();
  }

  function previewSecurityDni() {
    /* manual DNI removed — solo QR */
  }

  function validateSecurityDni(raw) {
    const dni = extractDni(raw);
    const p = lookupSupervisor(dni);
    const msgEl = $("#pinMsg") || $("#secMsg");
    if (!dni || dni.length < 8) {
      setAuthMsg(msgEl, "Ingrese un DNI válido de 8 dígitos", "error");
      return null;
    }
    if (!p) {
      setAuthMsg(
        msgEl,
        `DNI ${dni} · No autorizado · solo Supervisores de Cosecha`,
        "error"
      );
      return null;
    }
    return {
      dni,
      nombre: p.nombre,
      cargo: p.cargo || "SUPERVISOR DE COSECHA",
      celular: p.celular || "",
    };
  }

  /** Beep corto tipo escáner de código de barras */
  function playScanBeep(ok = true) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!state.audioCtx) state.audioCtx = new AC();
      const ctx = state.audioCtx;
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(ok ? 1800 : 420, now);
      if (ok) {
        osc.frequency.exponentialRampToValueAtTime(2400, now + 0.06);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.18, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + (ok ? 0.12 : 0.18));
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + (ok ? 0.14 : 0.2));
    } catch {
      /* sin audio */
    }
  }

  function vinculoDoneMap() {
    try {
      return JSON.parse(localStorage.getItem(VINCULO_DONE_KEY) || "{}") || {};
    } catch {
      return {};
    }
  }

  function markVinculoDone(dni, celular, supervisorGlobal, grupo, grupoLic) {
    const key = String(dni || "").replace(/\D/g, "");
    if (!key) return;
    const map = vinculoDoneMap();
    const entry = {
      celular: String(celular || "").replace(/\D/g, ""),
      supervisorGlobal: String(supervisorGlobal || "")
        .trim()
        .toUpperCase(),
      grupo: normGrupoNum_(grupo),
      grupoLic: normGrupoLic_(grupoLic),
      at: new Date().toISOString(),
    };
    map[key] = entry;
    localStorage.setItem(VINCULO_DONE_KEY, JSON.stringify(map));
    const cur = state.identity || getIdentity() || {};
    if (String(cur.dni || "").replace(/\D/g, "") === key) {
      setIdentity({
        ...cur,
        dni: key,
        celular: entry.celular,
        supervisorGlobal: entry.supervisorGlobal,
        grupo: entry.grupo,
        grupoLic: entry.grupoLic,
        linked: true,
      });
    }
  }

  function needsVinculo(identity) {
    if (!identity?.dni) return true;
    const dni = String(identity.dni).replace(/\D/g, "");
    const done = vinculoDoneMap()[dni];
    if (isVinculoComplete_(done)) return false;
    if (isVinculoComplete_(identity)) {
      markVinculoDone(
        dni,
        identity.celular,
        identity.supervisorGlobal,
        identity.grupo,
        identity.grupoLic
      );
      return false;
    }
    return true;
  }

  function loadVinculoQueue() {
    try {
      const q = JSON.parse(localStorage.getItem(VINCULO_QUEUE_KEY) || "[]");
      return Array.isArray(q) ? q : [];
    } catch {
      return [];
    }
  }

  function saveVinculoQueue(q) {
    localStorage.setItem(VINCULO_QUEUE_KEY, JSON.stringify(q || []));
  }

  function buildVinculoPayload(raw) {
    const dni = String(raw?.dni || "").replace(/\D/g, "");
    const dniSesion = String(raw?.dniSesion || dni).replace(/\D/g, "") || dni;
    const celular = String(raw?.celular || "").replace(/\D/g, "");
    const nombre = String(raw?.nombre || "")
      .trim()
      .replace(/\s+/g, " ")
      .toUpperCase();
    const supervisorGlobal = String(raw?.supervisorGlobal || "")
      .trim()
      .replace(/\s+/g, " ")
      .toUpperCase();
    const grupoLic = normGrupoLic_(raw?.grupoLic);
    const grupo = normGrupoNum_(raw?.grupo);
    const hora =
      String(raw?.horaRegistro || raw?.hora || "").trim() ||
      new Date().toLocaleString("es-PE", { hour12: true });
    return {
      dni,
      nombre,
      celular,
      grupoLic,
      grupo,
      supervisorGlobal,
      dniSesion,
      horaRegistro: hora,
      hora,
      authToken: String(raw?.authToken || authenticatedToken()),
    };
  }

  function enqueueVinculo(payload) {
    const clean = buildVinculoPayload(payload);
    if (!clean.dni || clean.dni.length < 8) return;
    if (!/^9\d{8}$/.test(clean.celular)) return;
    if (!isValidGrupoLic_(clean.grupoLic)) return;
    if (!isValidGrupoNum_(clean.grupo)) return;
    if (!clean.supervisorGlobal || clean.supervisorGlobal.length < 3) return;
    const q = loadVinculoQueue();
    const next = q.filter((x) => String(x.dni) !== clean.dni);
    next.push({ ...clean, queuedAt: new Date().toISOString() });
    saveVinculoQueue(next);
    updateNetworkUI();
  }

  function loadCloudDataQueue() {
    try {
      const q = JSON.parse(localStorage.getItem(CLOUD_DATA_QUEUE_KEY) || "[]");
      return Array.isArray(q) ? q : [];
    } catch {
      return [];
    }
  }

  function saveCloudDataQueue(queue) {
    localStorage.setItem(CLOUD_DATA_QUEUE_KEY, JSON.stringify(queue || []));
  }

  function enqueueCloudData(action, data, id) {
    if (!action || !data) return;
    const key = String(id || data.id || uid());
    const queue = loadCloudDataQueue().filter((item) => item.id !== key);
    queue.push({
      id: key,
      action,
      data,
      queuedAt: new Date().toISOString(),
    });
    saveCloudDataQueue(queue);
    updateNetworkUI();
  }

  async function flushCloudDataQueue() {
    return runCloudFlushExclusive(async () => {
      if (!navigator.onLine) {
        updateNetworkUI();
        const pendingOff = loadCloudDataQueue().length;
        if (pendingOff > 0) {
          toast(`Sin internet · ${pendingOff} pendiente(s)`);
        }
        return { sent: 0, remain: pendingOff };
      }

      const queue = loadCloudDataQueue();
      if (!queue.length) {
        updateNetworkUI();
        return { sent: 0, remain: 0 };
      }

      toast(`Espere, subiendo ${queue.length}…`);

      const guiasItems = queue.filter((item) => isGuiasCloudAction(item.action));
      const otherItems = queue.filter((item) => !isGuiasCloudAction(item.action));

      // Guías: directo a Apps Script (no necesita Netlify Functions)
      // Resto (cosecha/manuales): sí usa proxy Netlify
      if (otherItems.length && !canUseCloudApi() && !scriptSupervisoresUrl()) {
        const ready = await ensureCloudReady_(3000);
        if (!ready && !guiasItems.length) {
          updateNetworkUI();
          toast("Sin respuesta · queda en pendientes");
          return { sent: 0, remain: loadCloudDataQueue().length };
        }
      }

      const remain = [];
      let sent = 0;
      let hadNetworkError = false;

      for (const item of queue) {
        try {
          if (!cloudQueueItemReady(item)) {
            remain.push(item);
            continue;
          }

          if (isGuiasCloudAction(item.action)) {
            const sendId = guiasSendIdFromPayload(item.data);
            if (sendId && isGuiasSendAcknowledged(sendId)) {
              sent += 1;
              continue;
            }
            const result = await postGuiasToAppsScript(item.data);
            if (result.ok) {
              sent += 1;
            } else if ((item.attempts || 0) + 1 >= MAX_CLOUD_QUEUE_ATTEMPTS) {
              console.warn(
                "guias flush max attempts",
                sendId,
                result.message || result.parsed
              );
              remain.push({
                ...item,
                attempts: MAX_CLOUD_QUEUE_ATTEMPTS,
                lastError: result.message || "No se pudo subir",
              });
            } else {
              console.warn("guias flush fail", result.message || result.parsed);
              remain.push(bumpCloudQueueRetry(item, result.message));
            }
            continue;
          }

          // Directo a Code.gs (sin token · sin Netlify) — más rápido.
          if (scriptSupervisoresUrl()) {
            const result = await postSupervisoresToAppsScript(
              item.action,
              item.data
            );
            if (result.ok === true) sent += 1;
            else if ((item.attempts || 0) + 1 >= MAX_CLOUD_QUEUE_ATTEMPTS) {
              remain.push({
                ...item,
                attempts: MAX_CLOUD_QUEUE_ATTEMPTS,
                lastError: result?.message || result?.error || "Error al subir",
              });
            } else {
              remain.push(
                bumpCloudQueueRetry(item, result?.message || result?.error)
              );
            }
            continue;
          }

          if (!canUseCloudApi()) {
            remain.push(item);
            continue;
          }

          const response = await fetch(API.sync, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: item.action,
              authToken: authenticatedToken(),
              data: item.data,
            }),
          });
          const result = await response.json().catch(() => ({}));
          if (response.ok && result.ok === true) sent += 1;
          else if ((item.attempts || 0) + 1 >= MAX_CLOUD_QUEUE_ATTEMPTS) {
            remain.push({
              ...item,
              attempts: MAX_CLOUD_QUEUE_ATTEMPTS,
              lastError: result?.message || result?.error || "Error al subir",
            });
          } else remain.push(bumpCloudQueueRetry(item, result?.message));
        } catch (err) {
          hadNetworkError = true;
          if ((item.attempts || 0) + 1 >= MAX_CLOUD_QUEUE_ATTEMPTS) {
            remain.push({
              ...item,
              attempts: MAX_CLOUD_QUEUE_ATTEMPTS,
              lastError: String(err?.message || err || "Error de red"),
            });
          } else remain.push(bumpCloudQueueRetry(item, err?.message));
        }
      }

      saveCloudDataQueue(mergeCloudQueueAfterFlush(queue, remain));
      updateNetworkUI(); // si total pendientes → 0, notifyPendingClearedIfNeeded avisa
      const pending = loadCloudDataQueue().length;
      if (sent > 0 && pending > 0) {
        notifyUser(
          "Q Berries · Parcial",
          `Subido · ${pending} pendiente(s)`,
          { tag: "qb-cloud-partial" }
        );
      } else if (hadNetworkError || (sent === 0 && pending > 0)) {
        notifyUser(
          "Q Berries · Pendiente",
          "Sin respuesta · queda en pendientes",
          { tag: "qb-cloud-pending" }
        );
      }
      if (sent > 0 && getPage() === "vinculo") {
        refreshVinGuiasFeed({ force: true }).catch(() => {});
      }
      return { sent, remain: pending };
    });
  }

  /** Solo proxy Netlify (/.netlify/functions/…) */
  function canUseCloudApi() {
    return !!navigator.onLine && !!state.cloudApi;
  }

  function setThanksSyncStatus(text, mode) {
    const el = $("#thanksSyncStatus");
    if (!el) return;
    el.hidden = false;
    el.textContent = text;
    el.classList.remove("is-ok", "is-pending", "is-err");
    if (mode) el.classList.add(mode);
    // Confirmado por el servidor: no retener al supervisor en "gracias"
    if (mode === "is-ok" && state.thanksRedirect) scheduleRegistroRedirect(900);
  }

  /** Tras vincular, Registro se abre solo (el envío sigue en segundo plano). */
  function scheduleRegistroRedirect(ms = 2000) {
    state.thanksRedirect = true;
    clearTimeout(state.thanksRedirectTimer);
    state.thanksRedirectTimer = setTimeout(() => goTo("registro", true), ms);
  }

  function cancelRegistroRedirect() {
    state.thanksRedirect = false;
    clearTimeout(state.thanksRedirectTimer);
    state.thanksRedirectTimer = 0;
  }

  /** Detecta Netlify rápido (timeout corto) y deja lista la API */
  async function ensureCloudReady_(ms) {
    if (!navigator.onLine) {
      state.online = false;
      state.cloudApi = false;
      state.netlifyReady = false;
      return false;
    }
    state.online = true;
    if (state.cloudApi) return true;
    await detectNetlify(ms || 3500);
    return canUseCloudApi();
  }

  /**
   * Reintenta colas al volver internet / al abrir la app.
   * Guías + Drive no dependen de Netlify; vínculo sí.
   */
  /** Pide al SW reintentar subidas cuando vuelva la red (aunque la app esté en 2.º plano). */
  function registerBackgroundSync_() {
    try {
      if (!("serviceWorker" in navigator)) return;
      // Registrar SIEMPRE con pendientes, también offline: así el SW dispara al volver internet
      // sin depender de reabrir la app.
      const hasPending =
        loadCloudDataQueue().length > 0 ||
        loadVinculoQueue().length > 0 ||
        loadDriveQueue().length > 0;
      if (!hasPending) return;
      navigator.serviceWorker.ready
        .then((reg) => {
          if (!reg?.sync?.register) return null;
          return reg.sync.register("qb-flush-pending");
        })
        .catch(() => {});
    } catch {
      /* ignore · no todos los navegadores lo soportan */
    }
  }

  /** Al volver a la app / flush: no esperar backoff ni dejar intentos “quemados”. */
  function clearCloudQueueRetryDelays_() {
    try {
      const queue = loadCloudDataQueue();
      if (!queue.length) return;
      let changed = false;
      const next = queue.map((item) => {
        if (!item) return item;
        const stuck = (item.attempts || 0) >= MAX_CLOUD_QUEUE_ATTEMPTS;
        if (!item.nextRetryAt && !stuck) return item;
        changed = true;
        const copy = { ...item };
        delete copy.nextRetryAt;
        if (stuck) {
          copy.attempts = Math.max(0, MAX_CLOUD_QUEUE_ATTEMPTS - 3);
          delete copy.lastError;
        }
        return copy;
      });
      if (changed) saveCloudDataQueue(next);
    } catch {
      /* ignore */
    }
  }

  function flushPendingUploadsOnReconnect() {
    // Sin red: dejar Background Sync armado para subir solos al reconectar
    if (!navigator.onLine) {
      registerBackgroundSync_();
      updateNetworkUI();
      return;
    }
    ensureNotifyPermission().catch(() => {});
    clearCloudQueueRetryDelays_();
    flushDriveQueue().catch(() => {});
    // Guías van directo a Apps Script: NUNCA esperar Netlify
    flushCloudDataQueue().catch(() => {});
    ensureCloudReady_(2000)
      .then((ok) => {
        if (ok) flushVinculoQueue().catch(() => {});
      })
      .catch(() => {});
    registerBackgroundSync_();
  }

  async function flushVinculoQueue() {
    return runVinculoFlushExclusive(async () => {
      state.online = navigator.onLine;
      if (!state.online) {
        updateNetworkUI();
        return {
          sent: 0,
          remain: loadVinculoQueue().length,
          reason: "offline",
          alreadyRegistered: false,
        };
      }
      // Directo a Code.gs (sin Netlify / sin token). Fallback proxy solo si no hay URL.
      const useDirect = !!scriptSupervisoresUrl();
      if (!useDirect && !canUseCloudApi()) {
        const ready = await ensureCloudReady_(3000);
        if (!ready) {
          updateNetworkUI();
          return {
            sent: 0,
            remain: loadVinculoQueue().length,
            reason: "no-api",
            alreadyRegistered: false,
          };
        }
      }
      ensureSessionGate();
      const q = loadVinculoQueue();
      if (!q.length) {
        updateNetworkUI();
        return { sent: 0, remain: 0, reason: "empty", alreadyRegistered: false };
      }
      updateNetworkUI();
      const remain = [];
      let sent = 0;
      let lastError = "";
      let alreadyRegistered = false;
      let lastMessage = "";
      for (let i = 0; i < q.length; i++) {
        const item = q[i];
        const data = buildVinculoPayload(item);
        if (
          !data.dni ||
          !/^9\d{8}$/.test(data.celular) ||
          !isValidGrupoNum_(data.grupo) ||
          !isValidGrupoLic_(data.grupoLic) ||
          !data.supervisorGlobal
        ) {
          continue;
        }
        try {
          let json = {};
          let nested = null;
          let nestedData = null;
          let ok = false;

          if (useDirect) {
            json = await postSupervisoresToAppsScript("registrarVinculo", data);
            nested = json && typeof json.data === "object" ? json.data : null;
            nestedData =
              nested && typeof nested.data === "object" ? nested.data : nested;
            ok = json.ok === true;
          } else {
            const body = {
              action: "registrarVinculo",
              authToken: data.authToken || authenticatedToken(),
              data,
            };
            const res = await fetch(API.sync, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(body),
            });
            if (res.status === 405) {
              state.cloudApi = false;
              state.netlifyReady = false;
              for (let j = i; j < q.length; j++) {
                remain.push(buildVinculoPayload(q[j]));
              }
              lastError = "API no disponible (405)";
              break;
            }
            json = await res.json().catch(() => ({}));
            nested = json && typeof json.data === "object" ? json.data : null;
            nestedData =
              nested && typeof nested.data === "object" ? nested.data : nested;
            ok = res.ok && (json.ok === true || nested?.ok === true);
          }

          if (ok) {
            const msg = String(
              json.message || nested?.message || nestedData?.message || ""
            );
            const wasRegistered = !!(
              json.alreadyRegistered === true ||
              nested?.alreadyRegistered === true ||
              nestedData?.alreadyRegistered === true ||
              /ya se tiene (este )?dni registrado/i.test(msg)
            );
            if (wasRegistered) alreadyRegistered = true;
            lastMessage = wasRegistered
              ? "Ya se tiene este DNI registrado"
              : "Fue guardado correctamente";
            markVinculoDone(
              data.dni,
              data.celular,
              data.supervisorGlobal,
              data.grupo,
              data.grupoLic
            );
            sent += 1;
          } else {
            lastError =
              json?.error ||
              nested?.message ||
              nested?.error ||
              json?.message ||
              "Error al guardar";
            remain.push({
              ...data,
              queuedAt: item.queuedAt || new Date().toISOString(),
            });
          }
        } catch (err) {
          lastError = String(err && err.message ? err.message : err);
          remain.push({
            ...data,
            queuedAt: item.queuedAt || new Date().toISOString(),
          });
        }
      }
      const mergedRemain = mergeVinculoQueueAfterFlush(q, remain);
      saveVinculoQueue(mergedRemain);
      updateNetworkUI(); // si total → 0, avisa "Sin pendientes · todo subió bien"
      if (sent > 0 && mergedRemain.length === 0 && alreadyRegistered) {
        // Caso especial: DNI ya existía (sigue siendo útil avisarlo)
        notifyUser(
          "Q Berries · Vínculo",
          "Ya se tiene este DNI registrado",
          { tag: "qb-vinculo-ok" }
        );
      } else if (sent > 0 && mergedRemain.length) {
        notifyUser(
          "Q Berries · Parcial",
          `Enviado parcial · ${mergedRemain.length} pendiente(s)`,
          { tag: "qb-vinculo-partial" }
        );
      }
      return {
        sent,
        remain: mergedRemain.length,
        reason: lastError || "ok",
        alreadyRegistered,
        message: lastMessage,
      };
    });
  }

  function showVinculoThanks(identity, opts = {}) {
    // Cierra teclado: evita que la card quede “subida” con hueco abajo (iOS)
    try {
      const ae = document.activeElement;
      if (ae && typeof ae.blur === "function") ae.blur();
    } catch {
      /* ignore */
    }
    window.scrollTo(0, 0);

    stopCamera();
    hideAllScreens();
    const screen = $("#vinculoScreen");
    if (screen) {
      screen.hidden = false;
      screen.classList.add("is-thanks");
    }
    const form = $("#vinculoForm");
    const thanks = $("#vinculoThanks");
    if (form) form.hidden = false;
    if (thanks) {
      thanks.hidden = false;
      thanks.style.bottom = "0";
      thanks.style.transform = "translate3d(0,0,0)";
    }
    const dni = identity?.dni || state.identity?.dni || "";
    const nombre = identity?.nombre || state.identity?.nombre || "";
    if ($("#thanksDni")) $("#thanksDni").textContent = dni ? `DNI ${dni}` : "—";
    if ($("#thanksNombre")) $("#thanksNombre").textContent = nombre || "—";
    if ($("#vinHeroDni")) $("#vinHeroDni").textContent = dni ? `DNI ${dni}` : "";
    // Solo mostrar "ya registrado" si el servidor / reapertura lo indica (NO por solo guardar local)
    const status = $("#thanksSyncStatus");
    if (opts.alreadyRegistered) {
      setThanksSyncStatus("Ya se tiene este DNI registrado", "is-ok");
    } else if (status && !opts.keepStatus) {
      status.hidden = true;
      status.textContent = "";
      status.classList.remove("is-ok", "is-pending", "is-err");
    }
    hydrateIcons(screen);
    updateNetworkUI();

    const pinThanks_ = () => {
      window.scrollTo(0, 0);
      const card = $("#vinculoThanks");
      if (!card || card.hidden) return;
      card.style.bottom = "0";
      card.style.top = "auto";
      card.style.transform = "translate3d(0,0,0)";
    };
    requestAnimationFrame(pinThanks_);
    setTimeout(pinThanks_, 120);
    setTimeout(pinThanks_, 400);
  }

  function showVinculoScreen(identity) {
    if (getPage() !== "vinculo") {
      goTo("vinculo");
      return;
    }
    stopCamera();
    closeGuidesSheet();
    hideAllScreens();
    const screen = $("#vinculoScreen");
    if (screen) {
      screen.hidden = false;
      screen.classList.remove("is-thanks");
    }
    const form = $("#vinculoForm");
    const thanks = $("#vinculoThanks");
    if (thanks) thanks.hidden = true;
    const copy = screen?.querySelector(".vinculo-user div");
    if (copy) {
      const h1 = copy.querySelector("h1");
      if (h1) {
        h1.textContent = VINCULO_FORM_PAUSED ? "Control de guías" : "Vincular datos";
      }
      copy.querySelectorAll(":scope > p:not(#vinHeroDni)").forEach((p) => p.remove());
    }
    const pausedNote = $("#vinculoPausedNote");
    const formStash = $("#vinculoFormStash");
    if (form) form.hidden = false;
    if (formStash) {
      formStash.hidden = !!VINCULO_FORM_PAUSED;
      formStash.setAttribute("aria-hidden", VINCULO_FORM_PAUSED ? "true" : "false");
    }
    if (pausedNote) pausedNote.hidden = !VINCULO_FORM_PAUSED;
    hydrateIcons(screen);
    const dni = identity.dni || "";
    const nombre = identity.nombre || "";
    $("#vinDni").value = dni;
    $("#vinNombre").value = nombre;
    if ($("#vinDniShow")) $("#vinDniShow").textContent = dni || "—";
    if ($("#vinNombreShow")) $("#vinNombreShow").textContent = nombre || "—";
    const prev = vinculoDoneMap()[dni] || {};
    $("#vinEncargado").value = prev.supervisorGlobal || "";
    setVinGrupoLicUI(prev.grupoLic || "");
    setVinGrupoUI(prev.grupo || "");
    if ($("#vinHeroDni")) $("#vinHeroDni").textContent = dni ? `DNI ${dni}` : "";
    $("#vinCelular").value =
      identity.celular || prev.celular || "";
    const searchEl = $("#vinGuiasDniSearch");
    if (searchEl) searchEl.value = "";
    state.vinGuiasDniFilter = "";
    updateNetworkUI();
    setTimeout(() => {
      if (!VINCULO_FORM_PAUSED) $("#vinCelular")?.focus();
    }, 80);
    refreshVinGuiasFeed({ dni: "", force: false }).catch(() => {});
  }

  function vinGuiasFeedDateLabel(fecha) {
    const iso = fecha || todayISO();
    try {
      const d = new Date(`${iso}T12:00:00`);
      const nice = d.toLocaleDateString("es-PE", {
        weekday: "long",
        day: "numeric",
        month: "long",
      });
      return nice.charAt(0).toUpperCase() + nice.slice(1);
    } catch {
      return iso;
    }
  }

  function collectVinGuiasPendingItems(fecha, dniFilter) {
    const dniQ = String(dniFilter || "").replace(/\D/g, "");
    const out = [];
    const seen = new Set();
    for (const item of loadCloudDataQueue()) {
      if (!isGuiasCloudAction(item.action)) continue;
      const data = item.data || {};
      const itemFecha = String(data.fecha || data.session?.fecha || "").slice(0, 10);
      if (itemFecha && itemFecha !== fecha) continue;
      const itemDni = String(
        data.supervisorDni || data.session?.supervisorDni || ""
      ).replace(/\D/g, "");
      if (dniQ && !itemDni.includes(dniQ)) continue;
      const sendId = guiasSendIdFromPayload(data);
      if (sendId && isGuiasSendAcknowledged(sendId)) continue;
      const key = sendId || item.id || uid();
      if (seen.has(key)) continue;
      seen.add(key);
      const totals = data.totals || {};
      const stuck = (item.attempts || 0) >= MAX_CLOUD_QUEUE_ATTEMPTS;
      out.push({
        key,
        sendId,
        supervisorNombre: data.supervisorNombre || data.session?.supervisorNombre || "",
        supervisorDni: itemDni,
        fecha: itemFecha || fecha,
        grupoLic: data.grupoLic || data.session?.grupoLic || "",
        totalJarras: num(totals.jarras),
        totalJabas: num(totals.jabas),
        descarteJarras: num(data.descarteJarras ?? totals.descarteJarras),
        descarteJabas: num(data.descarteJabas ?? totals.descarteJabas),
        fundo: data.fundo || data.session?.fundo || "",
        cantidadGuias: num(totals.guias || totals.cantidadGuias),
        horaSubida: "",
        savedAt: data.savedAt || data.horaGuardado || item.queuedAt || "",
        syncStatus: stuck ? "error" : "pendiente",
        source: "queue",
      });
    }
    return out;
  }

  function mergeVinGuiasFeedItems(serverData, fecha, dniFilter) {
    const dniQ = String(dniFilter || "").replace(/\D/g, "");
    const merged = new Map();

    for (const row of serverData?.items || []) {
      const dni = String(row.supervisorDni || "").replace(/\D/g, "");
      if (dniQ && !dni.includes(dniQ)) continue;
      const key = `srv-${row.rowNum || dni}-${row.horaSubida || ""}-${row.totalJarras}`;
      merged.set(key, {
        key,
        supervisorNombre: row.supervisorNombre || "",
        supervisorDni: dni,
        fecha: row.fecha || fecha,
        grupoLic: row.grupoLic || "",
        totalJarras: num(row.totalJarras),
        totalJabas: num(row.totalJabas),
        descarteJarras: num(row.descarteJarras),
        descarteJabas: num(row.descarteJabas),
        fundo: row.fundo || "",
        cantidadGuias: num(row.cantidadGuias),
        horaSubida: row.horaSubida || "",
        savedAt: "",
        syncStatus: "subido",
        source: "server",
      });
    }

    for (const row of collectVinGuiasPendingItems(fecha, dniQ)) {
      if (!merged.has(row.key)) merged.set(row.key, row);
    }

    return [...merged.values()].sort((a, b) => {
      const ta = Date.parse(a.savedAt || 0) || parseHoraSubidaSort_(a.horaSubida);
      const tb = Date.parse(b.savedAt || 0) || parseHoraSubidaSort_(b.horaSubida);
      return tb - ta;
    });
  }

  function parseHoraSubidaSort_(hora) {
    const raw = String(hora || "").trim();
    if (!raw) return 0;
    const m = raw.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)/i);
    if (!m) return 0;
    let h = Number(m[1]);
    const min = Number(m[2]);
    const sec = Number(m[3] || 0);
    const pm = /p/i.test(m[4]);
    if (pm && h < 12) h += 12;
    if (!pm && h === 12) h = 0;
    return h * 3600000 + min * 60000 + sec * 1000;
  }

  function vinGuiasSyncBadge(status) {
    if (status === "subido") {
      return '<span class="vin-guias-badge is-ok">Subido</span>';
    }
    if (status === "error") {
      return '<span class="vin-guias-badge is-err">Error al subir</span>';
    }
    return '<span class="vin-guias-badge is-pending">Pendiente</span>';
  }

  function renderVinGuiasFeed(items, meta = {}) {
    const list = $("#vinGuiasFeedList");
    const stats = $("#vinGuiasFeedStats");
    const dateEl = $("#vinGuiasFeedDate");
    const refreshBtn = $("#btnVinGuiasRefresh");
    if (!list) return;

    const fecha = meta.fecha || todayISO();
    if (dateEl) dateEl.textContent = vinGuiasFeedDateLabel(fecha);

    const subidos = items.filter((x) => x.syncStatus === "subido").length;
    const pendientes = items.filter((x) => x.syncStatus === "pendiente").length;
    const errores = items.filter((x) => x.syncStatus === "error").length;

    if (stats) {
      stats.innerHTML = `
        <span class="vin-guias-stat"><strong>${items.length}</strong> registro(s)</span>
        <span class="vin-guias-stat is-ok"><strong>${subidos}</strong> subido(s)</span>
        <span class="vin-guias-stat is-pending"><strong>${pendientes}</strong> pendiente(s)</span>
        ${errores ? `<span class="vin-guias-stat is-err"><strong>${errores}</strong> con error</span>` : ""}
      `;
    }

    if (refreshBtn) {
      refreshBtn.disabled = !!meta.loading;
      refreshBtn.classList.toggle("is-loading", !!meta.loading);
    }

    if (!items.length) {
      let emptyMsg = "No hay guías registradas hoy con ese criterio.";
      if (meta.offline) {
        emptyMsg = "Sin internet · mostrando caché si hay datos guardados.";
      } else if (meta.loading) {
        emptyMsg = "Consultando historial…";
      } else if (meta.refreshing) {
        emptyMsg = "No aparece en caché · actualizando desde el servidor…";
      } else if (meta.dniFilter) {
        emptyMsg = "No hay registro de su guía hoy con ese DNI. Pulse ↻ para actualizar.";
      }
      list.innerHTML = `<div class="vin-guias-empty">${emptyMsg}</div>`;
      return;
    }

    list.innerHTML = items
      .map((item) => {
        const hora =
          item.horaSubida ||
          (item.savedAt
            ? new Date(item.savedAt).toLocaleTimeString("es-PE", {
                hour: "2-digit",
                minute: "2-digit",
              })
            : "—");
        const nombre = escapeHtml(item.supervisorNombre || "Supervisor");
        const dni = escapeHtml(item.supervisorDni || "—");
        const fundo = escapeHtml(item.fundo || "Licapa");
        const grupo = escapeHtml(item.grupoLic || "");
        const desc =
          item.descarteJabas > 0
            ? `<span class="vin-guias-meta">Descarte: ${fmt(item.descarteJabas)} jabas</span>`
            : "";
        return `<article class="vin-guias-card">
          <div class="vin-guias-card-top">
            <div class="vin-guias-card-title">
              <strong>${nombre}</strong>
              <small>DNI ${dni}${grupo ? ` · ${grupo}` : ""}</small>
            </div>
            <div class="vin-guias-card-status">
              ${vinGuiasSyncBadge(item.syncStatus)}
              <time>${escapeHtml(hora)}</time>
            </div>
          </div>
          <div class="vin-guias-card-body">
            <span>${fundo}</span>
            <span>${fmt(item.cantidadGuias)} guía(s) · ${fmt(item.totalJarras)} jarras · ${fmt(item.totalJabas)} jabas</span>
            ${desc}
          </div>
        </article>`;
      })
      .join("");
  }

  function loadVinGuiasDayCache(fecha) {
    const day = fecha || todayISO();
    try {
      const raw = JSON.parse(localStorage.getItem(GUIAS_FEED_DAY_CACHE_KEY) || "null");
      if (!raw || raw.fecha !== day || !raw.serverData) return null;
      return raw;
    } catch {
      return null;
    }
  }

  function saveVinGuiasDayCache(fecha, serverData) {
    if (!fecha || !serverData) return;
    const at = Date.now();
    const payload = { fecha, at, serverData };
    state.vinGuiasFeedCache = {
      fecha,
      at,
      serverData,
      items: mergeVinGuiasFeedItems(serverData, fecha, ""),
    };
    try {
      localStorage.setItem(GUIAS_FEED_DAY_CACHE_KEY, JSON.stringify(payload));
    } catch {
      /* ignore */
    }
  }

  function resolveVinGuiasServerCache(fecha) {
    const mem = state.vinGuiasFeedCache;
    if (mem?.fecha === fecha && mem.serverData) {
      return { serverData: mem.serverData, at: mem.at || 0, from: "mem" };
    }
    const disk = loadVinGuiasDayCache(fecha);
    if (disk?.serverData) {
      state.vinGuiasFeedCache = {
        fecha,
        at: disk.at || 0,
        serverData: disk.serverData,
        items: mergeVinGuiasFeedItems(disk.serverData, fecha, ""),
      };
      return { serverData: disk.serverData, at: disk.at || 0, from: "disk" };
    }
    return null;
  }

  function vinGuiasCacheAgeLabel(at) {
    if (!at) return "";
    const mins = Math.max(0, Math.round((Date.now() - at) / 60000));
    if (mins <= 0) return "Actualizado ahora";
    if (mins === 1) return "Actualizado hace 1 min";
    return `Actualizado hace ${mins} min`;
  }

  function applyVinGuiasDniFilter(dniRaw) {
    const fecha = todayISO();
    const dniFilter = String(dniRaw || "").replace(/\D/g, "");
    state.vinGuiasDniFilter = dniFilter;
    const cached = resolveVinGuiasServerCache(fecha);
    if (!cached?.serverData) {
      refreshVinGuiasFeed({ dni: dniRaw, force: false }).catch(() => {});
      return;
    }
    const items = mergeVinGuiasFeedItems(cached.serverData, fecha, dniFilter);
    const cacheFresh = Date.now() - (cached.at || 0) < GUIAS_FEED_CACHE_TTL_MS;
    renderVinGuiasFeed(items, {
      fecha,
      dniFilter,
      cacheAge: vinGuiasCacheAgeLabel(cached.at),
      cached: true,
    });
    if (dniFilter.length >= 6 && !items.length && navigator.onLine) {
      refreshVinGuiasFeed({ dni: dniRaw, force: true }).catch(() => {});
    } else if (!cacheFresh && navigator.onLine && !dniFilter) {
      refreshVinGuiasFeed({ force: false }).catch(() => {});
    }
  }

  async function refreshVinGuiasFeed(opts = {}) {
    const root = $("#vinGuiasFeed");
    if (!root || getPage() !== "vinculo") return;

    const fecha = todayISO();
    const dniFilter = String(
      opts.dni != null ? opts.dni : $("#vinGuiasDniSearch")?.value || state.vinGuiasDniFilter || ""
    ).replace(/\D/g, "");
    state.vinGuiasDniFilter = dniFilter;

    const forceNetwork = !!opts.force;
    const localOnly = !!opts.localOnly;
    const cached = resolveVinGuiasServerCache(fecha);
    const cacheFresh =
      !!cached?.serverData &&
      Date.now() - (cached.at || 0) < GUIAS_FEED_CACHE_TTL_MS;

    if (cached?.serverData) {
      const items = mergeVinGuiasFeedItems(cached.serverData, fecha, dniFilter);
      renderVinGuiasFeed(items, {
        fecha,
        dniFilter,
        cacheAge: vinGuiasCacheAgeLabel(cached.at),
        cached: true,
        loading: false,
      });
      if (localOnly) return;
      if (!forceNetwork && cacheFresh && (!dniFilter || items.length)) return;
    }

    if (localOnly) return;

    if (!navigator.onLine) {
      if (!cached?.serverData) {
        renderVinGuiasFeed([], { fecha, dniFilter, offline: true });
      }
      return;
    }

    if (!cached?.serverData || forceNetwork) {
      state.vinGuiasFeedLoading = true;
      renderVinGuiasFeed(
        cached?.serverData
          ? mergeVinGuiasFeedItems(cached.serverData, fecha, dniFilter)
          : [],
        {
          fecha,
          dniFilter,
          loading: !cached?.serverData,
          refreshing: !!cached?.serverData && forceNetwork && !!dniFilter,
          cacheAge: cached ? vinGuiasCacheAgeLabel(cached.at) : "",
        }
      );
    }

    const fresh = await fetchGuiasDayFromServer(fecha, "");
    let serverData = cached?.serverData || null;
    let cacheAt = cached?.at || 0;
    if (fresh) {
      saveVinGuiasDayCache(fecha, fresh);
      serverData = fresh;
      cacheAt = Date.now();
    }

    const items = mergeVinGuiasFeedItems(serverData, fecha, dniFilter);
    state.vinGuiasFeedLoading = false;
    renderVinGuiasFeed(items, {
      fecha,
      dniFilter,
      loading: false,
      offline: !fresh && !serverData,
      cacheAge: serverData ? vinGuiasCacheAgeLabel(cacheAt) : "",
    });
    updateNetworkUI();
  }

  async function afterQrLogin(identity, authToken) {
    // Entrada rápida: sin barra de % ni recarga completa (evita pestañeo).
    try {
      clearLoggedOutFlag();
      setIdentity(identity);
      saveAuthenticatedSession(identity, authToken || authenticatedToken());
      state.pendingIdentity = null;
      sessionStorage.setItem(SESSION_KEY, "1");
      document.documentElement.classList.add("has-session");
      document.body.classList.remove("app-booting");
      document.body.classList.add("app-ready");
      markAppEntered_();
      bindSessionToIdentity(identity.dni);
      loadSessionWorkers();
      seedSessionWorkersFromHarvest();
      clearSessionBootStorage();
      hideSessionBootLoader(true);
      stopCamera();

      if (navigator.onLine) {
        detectNetlify(1500).catch(() => {});
      }

      const page =
        SESSION_FORM_ENABLED && needsVinculo(identity) ? "vinculo" : "registro";

      // Prefetch shell y cambiar en el mismo documento (sin location.href)
      // Catálogo de lotes en paralelo (antes faltaba → "Sin resultados")
      loadCatalogs().catch(() => {});
      await warmTabShells(false).catch(() => {});
      goTo(page, false, { tabSwitch: true });
    } catch (err) {
      hideSessionBootLoader(true);
      clearSessionBootStorage();
      state.scanProcessing = false;
      toast("No se pudo entrar. Intente de nuevo");
      throw err;
    }
  }

  async function openRearCameraStream_() {
    const md = navigator.mediaDevices;
    if (!md?.getUserMedia) throw new Error("sin_camara");
    if (
      !window.isSecureContext &&
      location.hostname !== "localhost" &&
      location.hostname !== "127.0.0.1"
    ) {
      throw new Error("https_requerido");
    }

    // Sin deviceId (en iPhone abre IR/depth = negro). Sin awaits previos al 1er getUserMedia.
    const attempts = [
      { audio: false, video: { facingMode: { ideal: "environment" } } },
      { audio: false, video: { facingMode: "environment" } },
      { audio: false, video: true },
      {
        audio: false,
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      },
    ];

    let lastErr = null;
    for (const constr of attempts) {
      try {
        const stream = await md.getUserMedia(constr);
        stream.getVideoTracks().forEach((t) => {
          try {
            t.enabled = true;
          } catch {
            /* ignore */
          }
        });
        return stream;
      } catch (err) {
        lastErr = err;
        const name = err?.name || "";
        if (
          name === "NotAllowedError" ||
          name === "SecurityError" ||
          name === "PermissionDeniedError"
        ) {
          throw err;
        }
      }
    }
    throw lastErr || new Error("sin_camara");
  }

  function prepCameraVideoEl_(video) {
    if (!video) return;
    video.setAttribute("playsinline", "true");
    video.setAttribute("webkit-playsinline", "true");
    video.setAttribute("autoplay", "");
    video.setAttribute("muted", "");
    video.playsInline = true;
    video.muted = true;
    video.defaultMuted = true;
    video.autoplay = true;
    try {
      video.controls = false;
    } catch {
      /* ignore */
    }
  }

  function waitVideoFrames_(video, ms = 2000) {
    if (!video) return Promise.resolve(false);
    if (video.videoWidth > 1 && video.readyState >= 2) return Promise.resolve(true);
    return new Promise((resolve) => {
      let done = false;
      const finish = (ok) => {
        if (done) return;
        done = true;
        video.removeEventListener("loadedmetadata", onReady);
        video.removeEventListener("playing", onReady);
        video.removeEventListener("loadeddata", onReady);
        clearTimeout(timer);
        resolve(!!ok);
      };
      const onReady = () => {
        if (video.videoWidth > 1 || video.readyState >= 2) finish(true);
      };
      video.addEventListener("loadedmetadata", onReady);
      video.addEventListener("playing", onReady);
      video.addEventListener("loadeddata", onReady);
      const timer = setTimeout(
        () => finish(video.videoWidth > 1 || video.readyState >= 2),
        ms
      );
      onReady();
    });
  }

  async function startCamera() {
    // Detener stream previo sin restaurar overlay/botones de “idle”
    if (state.camTimer) {
      clearInterval(state.camTimer);
      state.camTimer = 0;
    }
    if (state.camStream) {
      state.camStream.getTracks().forEach((t) => t.stop());
      state.camStream = null;
    }
    const video = $("#qrVideo");
    const overlay = $("#qrOverlay");
    const frame = $("#qrFrame");
    if (!video) {
      toast("Cámara no disponible en esta pantalla");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      $("#secMsg").textContent = "Cámara no disponible en este dispositivo";
      toast("Se necesita cámara para escanear el carnet");
      if (overlay) overlay.hidden = false;
      if ($("#btnStartCam")) $("#btnStartCam").hidden = false;
      if ($("#btnStopCam")) $("#btnStopCam").hidden = true;
      return;
    }
    setQrLoading(true, "Activando cámara…");
    const startBtn = $("#btnStartCam");
    setBtnLoading(startBtn, true, "Activando cámara…");
    try {
      if (startBtn) startBtn.hidden = true;
      if ($("#btnStopCam")) $("#btnStopCam").hidden = false;
      $("#secMsg").textContent = "";
      prepCameraVideoEl_(video);
      state.camStream = await openRearCameraStream_();
      video.srcObject = state.camStream;
      await video.play();
      setQrLoading(false);
      if (overlay) overlay.hidden = true;
      if (frame) frame.classList.add("is-scanning");
      if ($("#btnStartCam")) $("#btnStartCam").hidden = true;
      if ($("#btnStopCam")) $("#btnStopCam").hidden = false;
      $("#secMsg").textContent = "Apunte al carnet QR";
      state.camTimer = window.setInterval(scanQrFrame, 280);
    } catch (err) {
      const code = String(err?.message || err?.name || "");
      $("#secMsg").textContent =
        code === "https_requerido"
          ? "La cámara requiere HTTPS"
          : "No se pudo abrir la cámara · revise permisos";
      toast(
        code === "https_requerido"
          ? "Abra la app por HTTPS (Netlify)"
          : "Active el permiso de cámara trasera"
      );
      setQrLoading(true, "Toque para activar la cámara");
      if ($("#btnStartCam")) $("#btnStartCam").hidden = false;
      if ($("#btnStopCam")) $("#btnStopCam").hidden = true;
      if (frame) frame.classList.remove("is-scanning");
    } finally {
      setBtnLoading(startBtn, false);
    }
  }

  function stopCamera() {
    if (state.camTimer) {
      clearInterval(state.camTimer);
      state.camTimer = 0;
    }
    if (state.camStream) {
      state.camStream.getTracks().forEach((t) => t.stop());
      state.camStream = null;
    }
    const video = $("#qrVideo");
    if (video) {
      video.pause();
      video.srcObject = null;
    }
    $("#qrFrame")?.classList.remove("is-scanning");
    const overlay = $("#qrOverlay");
    if (overlay) {
      overlay.classList.remove("is-loading");
      overlay.hidden = true;
    }
    // Login formal: nunca mostrar botones de cámara (eran restos del QR).
    if ($("#btnStartCam")) $("#btnStartCam").hidden = true;
    if ($("#btnStopCam")) $("#btnStopCam").hidden = true;
  }

  function finishQrScan(ok) {
    if (state.scanProcessing || state.sessionBooting) return;
    state.scanProcessing = true;
    if (state.camTimer) {
      clearInterval(state.camTimer);
      state.camTimer = 0;
    }
    playScanBeep(true);
    $("#secMsg").textContent = `DNI ${ok.dni} · ${ok.nombre}`;
    const box = $("#secFound");
    if (box) {
      box.hidden = false;
      box.classList.add("is-found");
      $("#secNombre").textContent = ok.nombre;
      $("#secCargo").textContent = ok.cargo || "SUPERVISOR DE COSECHA";
    }
    stopCamera();
    setQrLoading(true, "Carnet leído · verificando…");
    $("#qrFrame")?.classList.remove("is-scanning");
    window.setTimeout(() => {
      if (PASSWORD_REQUIRED) {
        state.scanProcessing = false;
        setQrLoading(false);
        showPasswordGate(ok);
        return;
      }
      afterQrLogin(ok, `qr:${ok.dni}`).catch(() => {
        setQrLoading(false);
      });
    }, 420);
  }

  function scanQrFrame() {
    if (state.scanProcessing || state.sessionBooting) return;
    const video = $("#qrVideo");
    const canvas = $("#qrCanvas");
    if (!video || !canvas || video.readyState < 2) return;
    const w = video.videoWidth;
    const h = video.videoHeight;
    if (!w || !h) return;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(video, 0, 0, w, h);
    const img = ctx.getImageData(0, 0, w, h);
    if (typeof jsQR !== "function") return;
    const code = jsQR(img.data, img.width, img.height, {
      inversionAttempts: "attemptBoth",
    });
    if (!code?.data) return;
    const dni = extractDni(code.data);
    const now = Date.now();
    // Evita beep/mensaje en loop mientras el QR sigue en cámara
    if (
      dni &&
      dni === state.lastScanDni &&
      now - state.lastScanAt < 2500
    ) {
      return;
    }
    state.lastScanDni = dni || state.lastScanDni;
    state.lastScanAt = now;

    if (!dni) {
      playScanBeep(false);
      $("#secMsg").textContent = "QR leído · sin DNI válido";
      return;
    }
    const ok = validateSecurityDni(dni);
    if (!ok) {
      playScanBeep(false);
      return;
    }
    finishQrScan(ok);
  }

  function hydrateSupervisoresFromStorage() {
    try {
      const cached = localStorage.getItem(SUPERVISORES_KEY);
      if (!cached) return;
        const parsed = JSON.parse(cached);
        const next = {};
        Object.entries(parsed || {}).forEach(([k, v]) => {
          if (v && v.nombre) {
            next[String(k).replace(/\D/g, "")] = {
              nombre: String(v.nombre).toUpperCase(),
              cargo: String(v.cargo || "SUPERVISOR DE COSECHA").toUpperCase(),
              celular: String(v.celular || "").replace(/\D/g, ""),
              supervisorGlobal: String(
                v.supervisorGlobal || v.encargado || ""
              ).toUpperCase(),
            };
          }
        });
      if (Object.keys(next).length) state.supervisores = next;
    } catch {
      /* keep current */
    }
  }

  function applySupervisoresBundle(data) {
    const byDni = data?.byDni || data || {};
      const next = {};
      Object.entries(byDni).forEach(([dni, info]) => {
        const key = String(dni).replace(/\D/g, "");
        if (!key || !info) return;
        const nombre = String(info.nombre || info || "").toUpperCase();
        if (!nombre) return;
        next[key] = {
          nombre,
          cargo: String(info.cargo || "SUPERVISOR DE COSECHA").toUpperCase(),
          celular: String(info.celular || "").replace(/\D/g, ""),
          supervisorGlobal: String(
            info.supervisorGlobal || info.encargado || ""
          ).toUpperCase(),
        };
      });
      if (Object.keys(next).length) {
        state.supervisores = next;
        saveSupervisores();
      }
  }

  function hydratePersonasFromStorage() {
    try {
      const cached = localStorage.getItem(PERSONAS_KEY);
      if (!cached) return;
        const parsed = JSON.parse(cached);
        const next = {};
        Object.entries(parsed || {}).forEach(([k, v]) => {
          if (typeof v === "string") next[k] = { nombre: v, cargo: "", celular: "" };
          else if (v && v.nombre) {
            next[k] = {
              nombre: v.nombre,
              cargo: v.cargo || "",
              celular: v.celular || "",
            };
          }
        });
      if (Object.keys(next).length) state.personas = next;
    } catch {
      /* keep current */
    }
  }

  function catalogJsonUrl(path) {
    const rel = path.startsWith("/") ? path : `/${path}`;
    if (!/\/data\/[^/]+\.json$/i.test(rel)) return rel;
    return `${rel}?v=${encodeURIComponent(APP_VERSION)}`;
  }

  async function fetchLocalJson(url) {
    const path = url.startsWith("/") ? url : `/${url}`;
    const busted = catalogJsonUrl(path);
    const tries = [];
    if (isNativeApp() && navigator.onLine) {
      tries.push(`${CLOUD_ORIGIN}${busted}&_=${Date.now()}`);
    }
    tries.push(assetUrl(busted));
    tries.push(busted);
    for (const target of tries) {
      try {
        const res = await fetch(target, {
          cache:
            isNativeApp() && target.startsWith(CLOUD_ORIGIN)
              ? "no-store"
              : catalogFetchCache(),
        });
        if (res.ok) return await res.json();
    } catch {
        /* offline: SW cache o localStorage ya cargados */
      }
    }
    return null;
  }

  async function loadSupervisores() {
    hydrateSupervisoresFromStorage();
    const data = await fetchLocalJson("/data/supervisores-cosecha.json");
    if (data) applySupervisoresBundle(data);

    const el = $("#trabCount");
    if (el) {
      const n = Object.keys(state.supervisores).length;
      el.textContent = n
        ? navigator.onLine
          ? "Solo supervisores enrolados"
          : "Sin internet · listado local"
        : "Sin listado de supervisores";
    }
  }

  async function loadPersonas() {
    hydratePersonasFromStorage();

    const setCount = (extra = "") => {
      const el = $("#trabCount");
      if (!el) return;
      const nSup = Object.keys(state.supervisores || {}).length;
      if (nSup) {
        el.textContent = navigator.onLine
          ? "Solo supervisores enrolados"
          : "Sin internet · listado local";
        return;
      }
      const n = Object.keys(state.personas).length;
      el.textContent = n
        ? `Listado listo${extra}`
        : `Preparando…${extra}`;
    };
    setCount("");

    const mergePersonaBundle = (data) => {
      const list = Array.isArray(data)
        ? data
        : Object.entries(data?.byDni || data || {});
      let added = 0;
      list.forEach((entry) => {
        const dni = Array.isArray(entry) ? entry[0] : entry.dni;
        const info = Array.isArray(entry) ? entry[1] : entry;
        const key = String(dni || "").replace(/\D/g, "");
        if (!key) return;
        const nombre = (info.nombre || info || "").toString().toUpperCase();
        const cargo = (info.cargo || "").toString().toUpperCase();
        const celular = String(info.celular || info.telefono || "").replace(
          /\D/g,
          ""
        );
        if (!nombre) return;
        state.personas[key] = {
          nombre,
          cargo,
          celular: celular || state.personas[key]?.celular || "",
        };
        added += 1;
      });
      return added;
    };

    const data = await fetchLocalJson("/data/trabajadores.json");
    if (data && mergePersonaBundle(data) > 0) {
          savePersonas();
          setCount(" · local");
    } else {
      setCount(Object.keys(state.personas).length ? " · local" : "");
    }
    if (String($("#harvestWorkerDni")?.value || "").replace(/\D/g, "").length === 8) {
      previewHarvestWorker();
    }
  }

  function parseISODate(iso) {
    const raw = String(iso || todayISO());
    const [y, m, d] = raw.split("-").map(Number);
    if (!y || !m || !d) {
      const now = new Date();
      return { y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate(), iso: todayISO() };
    }
    return { y, m, d, iso: raw };
  }

  const MESES_CORTO = [
    "ENE",
    "FEB",
    "MAR",
    "ABR",
    "MAY",
    "JUN",
    "JUL",
    "AGO",
    "SEP",
    "OCT",
    "NOV",
    "DIC",
  ];

  function daysInMonth(y, m) {
    return new Date(y, m, 0).getDate();
  }

  function setRingProgress(el, day, monthDays) {
    if (!el) return;
    const circ = 2 * Math.PI * 30; // r=30
    const pct = Math.max(0.08, Math.min(1, day / monthDays));
    el.style.strokeDasharray = String(circ);
    el.style.strokeDashoffset = String(circ * (1 - pct));
  }

  function renderDateWidgets(iso) {
    const { y, m, d } = parseISODate(iso || state.session.fecha || todayISO());
    const mon = `${MESES_CORTO[m - 1] || ""} ${y}`;
    const dayStr = String(d);
    const dim = daysInMonth(y, m);

    const railDay = $("#railDay");
    const railMon = $("#railMon");
    if (railDay) railDay.textContent = dayStr;
    if (railMon) railMon.textContent = mon;
    setRingProgress($("#railRingProg"), d, dim);

    const sesDay = $("#sesDay");
    const sesMon = $("#sesMon");
    if (sesDay) sesDay.textContent = dayStr;
    if (sesMon) sesMon.textContent = mon;
    setRingProgress($("#sesRingProg"), d, dim);

    const ses = $("#sesFecha");
    if (ses && ses.value !== `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`) {
      ses.value = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    }
    const rail = $("#railFechaInput");
    if (rail) rail.value = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  }

  function openDatePicker(inputId) {
    const el = $(inputId);
    if (!el) return;
    el.value = state.session.fecha || todayISO();
    try {
      if (typeof el.showPicker === "function") {
        el.showPicker();
        return;
      }
    } catch {
      /* fall through */
    }
    el.focus();
    el.click();
  }

  function applySessionFecha(iso) {
    const next = String(iso || "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(next)) return;
    state.session.fecha = next;
    const ses = $("#sesFecha");
    if (ses) ses.value = next;
    saveStore();
    renderDateWidgets(next);
    renderSessionBanner();
    toast(`Fecha ${next.split("-").reverse().join("/")}`);
  }

  function fillSessionForm() {
    const s = state.session;
    $("#sesFundo").value = s.fundo || "";
    $("#sesSupDni").value = s.supervisorDni || "";
    $("#sesSupNombre").value = s.supervisorNombre || "";
    $("#sesJavDni").value = s.javeroDni || "";
    $("#sesJavNombre").value = s.javeroNombre || "";
    $("#sesFecha").value = s.fecha || todayISO();
    renderDateWidgets(s.fecha || todayISO());
  }

  function readSessionForm() {
    return {
      ready: true,
      fundo: $("#sesFundo").value.trim(),
      supervisorDni: $("#sesSupDni").value.replace(/\D/g, ""),
      supervisorNombre: $("#sesSupNombre").value.trim().toUpperCase(),
      javeroDni: $("#sesJavDni").value.replace(/\D/g, ""),
      javeroNombre: $("#sesJavNombre").value.trim().toUpperCase(),
      fecha: $("#sesFecha").value || state.session.fecha || todayISO(),
    };
  }

  function renderSessionBanner() {
    const s = state.session;
    const fundo = $("#sbFundo");
    const sup = $("#sbSup");
    if (fundo) fundo.textContent = s.fundo || "—";
    if (sup) {
      const name = s.supervisorNombre || "Supervisor";
      sup.textContent = name.length > 18 ? name.slice(0, 16) + "…" : name;
      sup.title = `${s.supervisorNombre || ""} · ${s.supervisorDni || ""}`;
    }
    renderDateWidgets(s.fecha || todayISO());
  }

  function harvestTotal() {
    return (state.harvest.workers || []).reduce(
      (sum, w) => sum + num(w.manana) + num(w.tarde),
      0
    );
  }

  function harvestTypeShort(value) {
    return (
      HARVEST_TYPES.find((item) => item.key === value)?.short ||
      harvestTypeLabel(value)
    );
  }

  function normalizeHarvestType(value) {
    return HARVEST_TYPES.some((item) => item.key === value)
      ? value
      : HARVEST_TYPES[0].key;
  }

  function normalizeHarvestWorker(worker) {
    return {
      id: worker?.id || uid(),
      dni: String(worker?.dni || "").replace(/\D/g, ""),
      nombre: String(worker?.nombre || "")
        .trim()
        .toUpperCase(),
      manana: Math.max(0, num(worker?.manana)),
      tarde: Math.max(0, num(worker?.tarde)),
      manual: !!worker?.manual,
    };
  }

  function harvestLoteDraftKey(lote, codLote) {
    const code = String(codLote || "")
      .trim()
      .toUpperCase();
    if (code) return code;
    const key = String(lote || "")
      .trim()
      .toUpperCase();
    return key || "";
  }

  function cloneHarvestLoteSlice(draft) {
    const src = draft && typeof draft === "object" ? draft : {};
    return {
      lote: String(src.lote || ""),
      codLote: String(src.codLote || ""),
      modulo: String(src.modulo || ""),
      turno: String(src.turno || ""),
      variedad: String(src.variedad || ""),
      workers: Array.isArray(src.workers)
        ? src.workers.map(normalizeHarvestWorker)
        : [],
    };
  }

  function cloneLoteDraftsMap(drafts) {
    const out = {};
    const src = drafts && typeof drafts === "object" ? drafts : {};
    Object.entries(src).forEach(([key, value]) => {
      const draftKey = String(key || "").trim().toUpperCase();
      if (!draftKey) return;
      out[draftKey] = cloneHarvestLoteSlice(value);
    });
    return out;
  }

  function cloneHarvestTypeDraft(draft) {
    const src = draft && typeof draft === "object" ? draft : {};
    const out = cloneHarvestLoteSlice(src);
    out.loteDrafts = cloneLoteDraftsMap(src.loteDrafts);
    return out;
  }

  function stashActiveHarvestLoteDraft(bucket) {
    if (!bucket || typeof bucket !== "object") return;
    const key = harvestLoteDraftKey(bucket.lote, bucket.codLote);
    if (!key) return;
    const slice = cloneHarvestLoteSlice(bucket);
    if (!(slice.workers || []).length) return;
    if (!bucket.loteDrafts || typeof bucket.loteDrafts !== "object") {
      bucket.loteDrafts = {};
    }
    bucket.loteDrafts[key] = slice;
  }

  function applyHarvestLoteDraft(bucket, lote, savedDraft) {
    const slice = savedDraft ? cloneHarvestLoteSlice(savedDraft) : null;
    // Identidad del lote: siempre del catálogo (evita variedad/módulo viejos).
    bucket.lote = String(lote?.lote || slice?.lote || "").trim();
    bucket.codLote = String(lote?.codLote || slice?.codLote || "").trim();
    bucket.modulo = String(lote?.modulo || slice?.modulo || "").trim();
    bucket.turno = String(lote?.turno || slice?.turno || "")
      .trim()
      .replace(/^T/i, "");
    bucket.variedad = String(lote?.variedad || slice?.variedad || "").trim();
    bucket.workers = Array.isArray(slice?.workers) ? slice.workers : [];
  }

  /** Busca borrador por codLote (nuevo) o número de lote (legado). */
  function findHarvestLoteSavedDraft(bucket, loteRow, value) {
    const drafts =
      bucket?.loteDrafts && typeof bucket.loteDrafts === "object"
        ? bucket.loteDrafts
        : {};
    const keys = [
      harvestLoteDraftKey(loteRow?.lote, loteRow?.codLote),
      String(loteRow?.codLote || "").trim().toUpperCase(),
      String(value || "").trim().toUpperCase(),
      String(loteRow?.lote || "").trim().toUpperCase(),
    ].filter(Boolean);
    const seen = new Set();
    for (const key of keys) {
      if (seen.has(key)) continue;
      seen.add(key);
      if (drafts[key]) return { draft: drafts[key], key };
    }
    return { draft: null, key: keys[0] || "" };
  }

  function harvestTypeBucket(tipo) {
    const key = normalizeHarvestType(tipo);
    if (!state.harvest.byType || typeof state.harvest.byType !== "object") {
      state.harvest.byType = emptyHarvestByType();
    }
    if (!state.harvest.byType[key]) {
      state.harvest.byType[key] = emptyHarvestTypeDraft();
    }
    const bucket = state.harvest.byType[key];
    ["lote", "codLote", "modulo", "turno", "variedad"].forEach((field) => {
      if (typeof bucket[field] !== "string") bucket[field] = "";
    });
    if (!Array.isArray(bucket.workers)) bucket.workers = [];
    if (!bucket.loteDrafts || typeof bucket.loteDrafts !== "object") {
      bucket.loteDrafts = {};
    }
    return bucket;
  }

  function syncCurrentHarvestDraft() {
    const key = normalizeHarvestType(state.harvest.tipo);
    if (!state.harvest.byType || typeof state.harvest.byType !== "object") {
      state.harvest.byType = emptyHarvestByType();
    }
    const prev = state.harvest.byType[key] || emptyHarvestTypeDraft();
    const slice = cloneHarvestLoteSlice({
      lote: state.harvest.lote,
      codLote: state.harvest.codLote,
      modulo: state.harvest.modulo,
      turno: state.harvest.turno,
      variedad: state.harvest.variedad,
      workers: state.harvest.workers,
    });
    const loteDrafts = cloneLoteDraftsMap(prev.loteDrafts);
    const activeKey = harvestLoteDraftKey(slice.lote, slice.codLote);
    if (activeKey) {
      loteDrafts[activeKey] = cloneHarvestLoteSlice(slice);
    }
    state.harvest.byType[key] = {
      ...slice,
      loteDrafts,
    };
    state.harvest.workers = slice.workers;
  }

  function attachCurrentHarvestDraft() {
    state.harvest.tipo = normalizeHarvestType(state.harvest.tipo);
    const bucket = harvestTypeBucket(state.harvest.tipo);
    state.harvest.lote = bucket.lote;
    state.harvest.codLote = bucket.codLote;
    state.harvest.modulo = bucket.modulo;
    state.harvest.turno = bucket.turno;
    state.harvest.variedad = bucket.variedad;
    state.harvest.workers = bucket.workers;
  }

  function hydrateHarvestByType(parsed) {
    const byType = emptyHarvestByType();
    const source =
      parsed?.byType && typeof parsed.byType === "object" ? parsed.byType : {};
    const hasTypedShape = HARVEST_TYPES.some(
      (item) => source[item.key] && typeof source[item.key] === "object"
    );
    HARVEST_TYPES.forEach((item) => {
      byType[item.key] = cloneHarvestTypeDraft(source[item.key]);
    });
    const activeTipo = normalizeHarvestType(parsed?.tipo);
    const legacy = Array.isArray(parsed?.workers) ? parsed.workers : [];
    const hasTypedWorkers = HARVEST_TYPES.some(
      (item) => byType[item.key].workers.length
    );
    if (legacy.length && !hasTypedWorkers) {
      byType[activeTipo].workers = legacy.map(normalizeHarvestWorker);
    }
    // Solo migrar lote del formato viejo al tipo activo. Nunca copiarlo a los otros.
    if (!hasTypedShape && parsed?.lote) {
      byType[activeTipo].lote = String(parsed.lote || "");
      byType[activeTipo].codLote = String(parsed.codLote || "");
      byType[activeTipo].modulo = String(parsed.modulo || "");
      byType[activeTipo].turno = String(parsed.turno || "");
      byType[activeTipo].variedad = String(parsed.variedad || "");
    }
    state.harvest.tipo = activeTipo;
    state.harvest.byType = byType;
    attachCurrentHarvestDraft();
  }

  function clearHarvestWorkerForm() {
    if ($("#harvestWorkerDni")) $("#harvestWorkerDni").value = "";
    if ($("#harvestWorkerName")) {
      $("#harvestWorkerName").value = "";
      $("#harvestWorkerName").disabled = true;
      $("#harvestWorkerName").placeholder = "ACTUALIZADO";
    }
    if ($("#harvestWorkerMsg")) $("#harvestWorkerMsg").textContent = "";
  }

  function switchHarvestType(tipo) {
    const next = normalizeHarvestType(tipo);
    if (state.harvest.tipo === next) {
      attachCurrentHarvestDraft();
      renderHarvest();
      return;
    }
    syncCurrentHarvestDraft();
    state.harvest.tipo = next;
    attachCurrentHarvestDraft();
    clearHarvestWorkerForm();
    saveHarvest();
    renderHarvest();
  }

  function resetHarvestTypeAfterSave(tipo, savedSnapshot) {
    const key = normalizeHarvestType(tipo);
    syncCurrentHarvestDraft();
    const bucket = harvestTypeBucket(key);
    const savedKey = savedSnapshot
      ? harvestLoteDraftKey(savedSnapshot.lote, savedSnapshot.codLote)
      : harvestLoteDraftKey(bucket.lote, bucket.codLote);
    const loteDrafts = cloneLoteDraftsMap(bucket.loteDrafts);
    if (savedKey) delete loteDrafts[savedKey];
    state.harvest.byType[key] = {
      ...emptyHarvestTypeDraft(),
      loteDrafts,
    };
    if (state.previewDraftByType && typeof state.previewDraftByType === "object") {
      const cached = state.previewDraftByType[key];
      if (
        cached &&
        (!savedKey ||
          harvestLoteDraftKey(cached.lote, cached.codLote) === savedKey)
      ) {
        delete state.previewDraftByType[key];
      }
    }
    if (normalizeHarvestType(state.harvest.tipo) === key) {
      attachCurrentHarvestDraft();
    }
    clearHarvestWorkerForm();
    document.querySelectorAll("[data-harvest-field]").forEach((input) => {
      input.value = "";
    });
    if (normalizeHarvestType(state.harvest.tipo) === key) {
      state.harvest.lote = "";
      state.harvest.codLote = "";
      state.harvest.modulo = "";
      state.harvest.turno = "";
      state.harvest.variedad = "";
      state.harvest.workers = [];
    }
    saveHarvest();
    renderHarvest();
  }

  function harvestOwnerMatches(item) {
    const identity = state.identity || getIdentity() || {};
    const supervisorDni = String(identity.dni || "").replace(/\D/g, "");
    const owner = String(item?.supervisorDni || "").replace(/\D/g, "");
    return !owner || !supervisorDni || owner === supervisorDni;
  }

  /** Clave única: 1 tabla por día + supervisor + tipo + lote. */
  function harvestDayTypeKey(snapshot) {
    if (!snapshot) return "";
    const fecha = String(snapshot.fecha || todayISO());
    const dni = String(
      snapshot.supervisorDni || state.identity?.dni || ""
    ).replace(/\D/g, "");
    const tipo = normalizeHarvestType(snapshot.tipo);
    const lote = String(snapshot.lote || snapshot.codLote || "")
      .trim()
      .toUpperCase();
    return `${fecha}|${dni}|${tipo}|${lote}`;
  }

  /** Snapshots de hoy del supervisor (opcionalmente filtrados por tipo). */
  function todayHarvestSnapshots(tipo) {
    const key = tipo ? normalizeHarvestType(tipo) : "";
    return loadHarvestHistory().filter((item) => {
      if (item.fecha !== todayISO()) return false;
      if (!harvestOwnerMatches(item)) return false;
      if (key && normalizeHarvestType(item.tipo) !== key) return false;
      return true;
    });
  }

  /** Último snapshot por tipo (para checklist / vista rápida). */
  function todayReadySnapshots() {
    const history = todayHarvestSnapshots();
    const latest = new Map();
    history.forEach((item) => {
      const tipo = normalizeHarvestType(item.tipo);
      const prev = latest.get(tipo);
      if (
        !prev ||
        Date.parse(item.savedAt || 0) >= Date.parse(prev.savedAt || 0)
      ) {
        latest.set(tipo, item);
      }
    });
    return HARVEST_TYPES.map((item) => latest.get(item.key)).filter(Boolean);
  }

  /**
   * Tras subir a Drive: bloquea el tipo entero (Suma/Resta/Descarte) el resto del día.
   * Varios lotes van en un solo envío combinado.
   */
  function isHarvestTypeLocked(tipo) {
    return isHarvestTypeExportedToday(tipo);
  }

  function harvestTypeExportKey(tipo) {
    const fecha = todayISO();
    const dni = String(state.identity?.dni || getIdentity()?.dni || "").replace(
      /\D/g,
      ""
    );
    return `${fecha}|${dni}|${normalizeHarvestType(tipo)}|EXPORT`;
  }

  function isHarvestTypeExportedToday(tipo) {
    const key = normalizeHarvestType(tipo);
    if (!key) return false;
    return !!loadHarvestSentMap()[harvestTypeExportKey(key)];
  }

  function markHarvestTypeExported(tipo) {
    const key = normalizeHarvestType(tipo);
    if (!key) return;
    const map = loadHarvestSentMap();
    map[harvestTypeExportKey(key)] = new Date().toISOString();
    try {
      localStorage.setItem(HARVEST_SENT_KEY, JSON.stringify(map));
    } catch {
      /* ignore */
    }
  }

  /**
   * Lote bloqueado en el picker:
   * - Finalizado local hoy → usar “Lotes finalizados” para reeditar
   * - Tipo ya subido a Drive hoy → no reabrir lotes de ese envío
   * Mientras trabaja (sin finalizar / sin exportar) SÍ puede cambiar de lote si se equivocó.
   */
  function isHarvestLoteBlocked(lote, tipo) {
    const loteKey = String(lote || "")
      .trim()
      .toUpperCase();
    if (!loteKey) return false;
    const tipoKey = normalizeHarvestType(tipo || state.harvest?.tipo);
    if (isHarvestLoteFinishedLocally(loteKey, tipoKey)) return true;
    if (!isHarvestTypeExportedToday(tipoKey)) return false;
    return todayHarvestSnapshots(tipoKey).some((snap) => {
      const a = String(snap.lote || "")
        .trim()
        .toUpperCase();
      const b = String(snap.codLote || "")
        .trim()
        .toUpperCase();
      return a === loteKey || b === loteKey;
    });
  }

  function loadFinishedHarvestLotes() {
    try {
      const parsed = JSON.parse(
        localStorage.getItem(HARVEST_FINISHED_LOTES_KEY) || "[]"
      );
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveFinishedHarvestLotes(list) {
    try {
      localStorage.setItem(
        HARVEST_FINISHED_LOTES_KEY,
        JSON.stringify((list || []).slice(0, 80))
      );
    } catch {
      /* ignore */
    }
  }

  function harvestLoteMatchesKey(snap, loteKey) {
    const key = String(loteKey || "")
      .trim()
      .toUpperCase();
    if (!key) return false;
    const a = String(snap?.lote || "")
      .trim()
      .toUpperCase();
    const b = String(snap?.codLote || "")
      .trim()
      .toUpperCase();
    return a === key || b === key;
  }

  function todayTipoHarvestSnapshots(tipo) {
    const tipoKey = tipo ? normalizeHarvestType(tipo) : "";
    const map = new Map();
    todayHarvestSnapshots(tipoKey).forEach((snap) => {
      map.set(harvestDayTypeKey(snap), snap);
    });
    todayFinishedHarvestLotes(tipoKey).forEach((snap) => {
      const key = harvestDayTypeKey(snap);
      if (!map.has(key)) map.set(key, snap);
    });
    return Array.from(map.values()).sort(
      (a, b) =>
        Date.parse(b.finishedAt || b.savedAt || 0) -
        Date.parse(a.finishedAt || a.savedAt || 0)
    );
  }

  function todayFinishedHarvestLotes(tipo) {
    const tipoKey = tipo ? normalizeHarvestType(tipo) : "";
    return loadFinishedHarvestLotes().filter((item) => {
      if (item.fecha !== todayISO()) return false;
      if (!harvestOwnerMatches(item)) return false;
      if (tipoKey && normalizeHarvestType(item.tipo) !== tipoKey) return false;
      return true;
    });
  }

  function isHarvestLoteFinishedLocally(lote, tipo) {
    const tipoKey = normalizeHarvestType(tipo || state.harvest?.tipo);
    return todayFinishedHarvestLotes(tipoKey).some((snap) =>
      harvestLoteMatchesKey(snap, lote)
    );
  }

  function countFinishedHarvestLotesToday(tipo) {
    return todayFinishedHarvestLotes(tipo).length;
  }

  function removeFinishedHarvestLote(snapshot) {
    if (!snapshot) return;
    const tipoKey = normalizeHarvestType(snapshot.tipo);
    const next = loadFinishedHarvestLotes().filter((item) => {
      if (item.id === snapshot.id) return false;
      if (
        item.fecha === snapshot.fecha &&
        normalizeHarvestType(item.tipo) === tipoKey &&
        harvestLoteMatchesKey(item, snapshot.lote || snapshot.codLote)
      ) {
        return false;
      }
      return true;
    });
    saveFinishedHarvestLotes(next);
    renderHarvestFinishedCount();
  }

  function renderHarvestFinishedCount() {
    const el = $("#harvestFinishedLoteCount");
    if (!el) return;
    const n = countFinishedHarvestLotesToday(state.harvest.tipo);
    el.textContent = String(n);
    el.hidden = false;
    el.classList.toggle("is-empty", n <= 0);
  }

  function clearCurrentHarvestLoteDraft() {
    const key = normalizeHarvestType(state.harvest.tipo);
    syncCurrentHarvestDraft();
    const bucket = harvestTypeBucket(key);
    const currentKey = harvestLoteDraftKey(bucket.lote, bucket.codLote);
    const loteDrafts = cloneLoteDraftsMap(bucket.loteDrafts);
    if (currentKey) delete loteDrafts[currentKey];
    bucket.lote = "";
    bucket.codLote = "";
    bucket.modulo = "";
    bucket.turno = "";
    bucket.variedad = "";
    bucket.workers = [];
    bucket.loteDrafts = loteDrafts;
    attachCurrentHarvestDraft();
    clearHarvestWorkerForm();
    document.querySelectorAll("[data-harvest-field]").forEach((input) => {
      input.value = "";
    });
    saveHarvest();
  }

  function validateHarvestLoteBeforeFinish(snapshot) {
    if (!snapshot) return false;
    const lote = String(snapshot.lote || snapshot.codLote || "").trim();
    if (!lote) {
      toast("Seleccione el lote antes de finalizar");
      openPicker("harvestLote");
      return false;
    }
    if (isHarvestLoteBlocked(lote, snapshot.tipo)) {
      toast(`Lote ${lote} ya está finalizado hoy · elija otro`);
      openPicker("harvestLote");
      return false;
    }
    if (!snapshot.workers?.length) {
      toast("Agregue al menos un trabajador");
      $("#harvestWorkerDni")?.focus();
      return false;
    }
    if (snapshotTotal(snapshot) <= 0) {
      toast("Ingrese las jarras de mañana o tarde");
      return false;
    }
    return true;
  }

  function lookupSavedSessionWorker(dni) {
    const key = String(dni || "").replace(/\D/g, "");
    const info = state.sessionWorkers?.[key];
    const nombre = String(info?.nombre || "")
      .trim()
      .toUpperCase();
    if (key.length !== 8 || nombre.length < 3) return null;
    return { nombre, manual: !!info?.manual };
  }

  function finishHarvestLote() {
    syncCurrentHarvestDraft();
    const snapshot = makeHarvestSnapshot();
    if (!validateHarvestLoteBeforeFinish(snapshot)) return;

    confirmModal(
      "Finalizar lote",
      `¿Marcar lote ${snapshot.lote || snapshot.codLote || "—"} como terminado? Se guarda solo en este celular, se bloquea ese lote y podrá elegir otro. Los DNI quedan en la lista guardada.`,
      () => {
        const finishedAt = new Date().toISOString();
        const entry = {
          ...snapshot,
          workers: (snapshot.workers || []).map(normalizeHarvestWorker),
          finishedAt,
        };
        const next = [
          entry,
          ...loadFinishedHarvestLotes().filter((item) => item.id !== entry.id),
        ];
        saveFinishedHarvestLotes(next);
        captureSavedWorkers(entry.workers);
        clearCurrentHarvestLoteDraft();
        renderHarvest();
        renderHarvestDayChecklist();
        toast(
          `Lote ${entry.lote || "—"} finalizado · puede cambiar de tipo o verlo en ${harvestTypeShort(
            entry.tipo
          )}`
        );
      },
      "Sí, finalizar"
    );
  }

  let activeFinishedLotePickId = null;

  function resetFinishedLotePickView() {
    activeFinishedLotePickId = null;
    const listView = $("#finishedLotePickListView");
    const detailView = $("#finishedLotePickDetailView");
    if (listView) listView.hidden = false;
    if (detailView) {
      detailView.hidden = true;
      detailView.setAttribute("hidden", "");
    }
  }

  function renderFinishedLotePickList(items) {
    const list = $("#finishedLotePickList");
    const totalEl = $("#finishedLotePickGrandTotal");
    if (!list) return;
    const grandTotal = items.reduce((sum, snap) => sum + snapshotTotal(snap), 0);
    const grandRows = items.reduce(
      (sum, snap) => sum + (snap.workers?.length || 0),
      0
    );
    list.innerHTML = items
      .map((snap) => {
        const meta = harvestLoteMeta(snap);
        const filas = snap.workers?.length || 0;
        const total = fmt(snapshotTotal(snap));
        return `<button type="button" class="finished-lote-row" data-finished-lote-id="${escapeHtml(
          snap.id
        )}">
          <span class="finished-lote-row-lote">${escapeHtml(meta.full)}</span>
          <span class="finished-lote-row-filas">${filas}</span>
          <span class="finished-lote-row-total">${total}</span>
        </button>`;
      })
      .join("");
    if (totalEl) {
      const lotesTxt = `${items.length} lote${items.length === 1 ? "" : "s"}`;
      const filasTxt = `${grandRows} persona${grandRows === 1 ? "" : "s"}`;
      totalEl.innerHTML = `<strong>${fmt(grandTotal)}</strong> jarras · ${lotesTxt} · ${filasTxt}`;
    }
  }

  function findFinishedHarvestLote(id) {
    const key = String(id || "").trim();
    if (!key) return null;
    return loadFinishedHarvestLotes().find((item) => item.id === key) || null;
  }

  function showFinishedLoteDetail(id) {
    const snap = findFinishedHarvestLote(id);
    if (!snap) {
      toast("No se encontró ese lote finalizado");
      return;
    }
    activeFinishedLotePickId = snap.id;
    const listView = $("#finishedLotePickListView");
    const detailView = $("#finishedLotePickDetailView");
    const head = $("#finishedLotePickDetailHead");
    const when = new Date(snap.finishedAt || snap.savedAt);
    const timeTxt = Number.isNaN(when.getTime())
      ? ""
      : when.toLocaleTimeString("es-PE", {
          hour: "2-digit",
          minute: "2-digit",
        });
    const meta = harvestLoteMeta(snap);
    const filas = snap.workers?.length || 0;
    const total = fmt(snapshotTotal(snap));
    if (head) {
      head.innerHTML = `<h3>${escapeHtml(meta.full)}</h3>
        <p>${escapeHtml(harvestTypeShort(snap.tipo))} · ${filas} persona${
        filas === 1 ? "" : "s"
      } · ${total} jarras${timeTxt ? ` · ${timeTxt}` : ""}</p>`;
    }
    if (listView) listView.hidden = true;
    if (detailView) {
      detailView.hidden = false;
      detailView.removeAttribute("hidden");
      hydrateIcons(detailView);
    }
  }

  function openFinishedLotePick(tipo) {
    const sheet = $("#finishedLotePick");
    if (!sheet) return;
    resetFinishedLotePickView();
    const tipoKey = normalizeHarvestType(tipo || state.harvest.tipo);
    const items = todayFinishedHarvestLotes(tipoKey);
    if (!items.length) {
      toast("Aún no hay lotes finalizados hoy");
      return;
    }
    renderFinishedLotePickList(items);
    sheet.hidden = false;
    sheet.removeAttribute("hidden");
    hydrateIcons(sheet);
  }

  function closeFinishedLotePick() {
    const sheet = $("#finishedLotePick");
    if (!sheet) return;
    resetFinishedLotePickView();
    sheet.hidden = true;
    sheet.setAttribute("hidden", "");
    resetViewportLayout();
  }

  function restoreFinishedHarvestLoteToEditor(snapshot) {
    if (!snapshot) return;
    const tipo = normalizeHarvestType(snapshot.tipo);
    syncCurrentHarvestDraft();
    removeFinishedHarvestLote(snapshot);
    const bucket = harvestTypeBucket(tipo);
    const loteDrafts = cloneLoteDraftsMap(bucket.loteDrafts);
    const restored = cloneHarvestLoteSlice({
      lote: snapshot.lote,
      codLote: snapshot.codLote,
      modulo: snapshot.modulo,
      turno: snapshot.turno,
      variedad: snapshot.variedad,
      workers: snapshot.workers,
    });
    const loteKey = harvestLoteDraftKey(restored.lote, restored.codLote);
    if (loteKey) loteDrafts[loteKey] = cloneHarvestLoteSlice(restored);
    bucket.lote = restored.lote;
    bucket.codLote = restored.codLote;
    bucket.modulo = restored.modulo;
    bucket.turno = restored.turno;
    bucket.variedad = restored.variedad;
    bucket.workers = restored.workers;
    bucket.loteDrafts = loteDrafts;
    state.harvest.tipo = tipo;
    attachCurrentHarvestDraft();
    if (
      state.previewDraftByType &&
      typeof state.previewDraftByType === "object"
    ) {
      const cached = state.previewDraftByType[tipo];
      if (
        cached &&
        harvestLoteDraftKey(cached.lote, cached.codLote) === loteKey
      ) {
        delete state.previewDraftByType[tipo];
      }
    }
    clearHarvestWorkerForm();
    saveHarvest();
    closeFinishedLotePick();
    applyGuidesPanel(false);
    renderHarvest();
    renderHarvestDayChecklist();
    renderHarvestFinishedCount();
    $("#conteoPanel")?.scrollTo?.({ top: 0, behavior: "smooth" });
    toast(`Editando lote ${snapshot.lote || snapshot.codLote || "—"}`);
  }

  function editFinishedHarvestLote(id) {
    const snap = findFinishedHarvestLote(id);
    if (!snap) {
      toast("No se encontró ese lote finalizado");
      return;
    }
    confirmModal(
      "Editar lote",
      `¿Volver a editar lote ${snap.lote || snap.codLote || "—"} en la pantalla principal?`,
      () => restoreFinishedHarvestLoteToEditor(snap),
      "Sí, editar"
    );
  }

  function deleteFinishedHarvestLote(id) {
    const snap = findFinishedHarvestLote(id);
    if (!snap) {
      toast("No se encontró ese lote finalizado");
      return;
    }
    const meta = harvestLoteMeta(snap);
    confirmModal(
      "Quitar lote finalizado",
      `¿Quitar ${meta.full} de la lista? El lote quedará libre para volver a usar.`,
      () => {
        removeFinishedHarvestLote(snap);
        resetFinishedLotePickView();
        const remaining = todayFinishedHarvestLotes(snap.tipo);
        if (remaining.length) {
          renderFinishedLotePickList(remaining);
        } else {
          closeFinishedLotePick();
        }
        renderHarvest();
        renderHarvestDayChecklist();
        toast("Lote quitado de finalizados");
      },
      "Sí, quitar"
    );
  }

  function openFinishedHarvestLotePreview(id) {
    const snap = findFinishedHarvestLote(id);
    if (!snap) {
      toast("No se encontró ese lote finalizado");
      return;
    }
    closeFinishedLotePick();
    const tipo = normalizeHarvestType(snap.tipo);
    const snapshots = collectTipoExportSnapshots(tipo);
    const list = snapshots.length ? snapshots : [snap];
    const anchor = buildCombinedExportAnchor(tipo, list);
    openExportPreview(anchor, {
      snapshots: list,
      saved: list.every(isSnapshotSaved),
    });
  }

  function setHarvestEditorLocked(locked, note) {
    // Solo bloquea Conteo. Guías nunca deben quedar inhabilitadas por un tipo cerrado.
    const conteo = $("#conteoPanel");
    if (conteo) conteo.classList.toggle("is-type-locked", !!locked);
    const screen = $("#harvestScreen");
    if (screen) screen.classList.remove("is-type-locked");
    const saveBtn = $("#btnHarvestSave");
    if (saveBtn) {
      saveBtn.disabled = !!locked;
      saveBtn.setAttribute("aria-disabled", locked ? "true" : "false");
    }
    const loteBtn = $("#btnHarvestLote");
    if (loteBtn) loteBtn.disabled = !!locked;
    $$("#harvestWorkerForm input, #harvestWorkerForm button").forEach((el) => {
      el.disabled = !!locked;
    });
    $$("#harvestWorkers [data-harvest-field]").forEach((el) => {
      el.disabled = !!locked;
    });
    const lockNote = $("#harvestTypeLockNote");
    if (lockNote) {
      if (locked && note) {
        lockNote.hidden = false;
        lockNote.textContent = note;
      } else {
        lockNote.hidden = true;
        lockNote.textContent = "";
      }
    }
  }

  function loadHarvestSentMap() {
    try {
      const parsed = JSON.parse(localStorage.getItem(HARVEST_SENT_KEY) || "{}");
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }

  function harvestSentKey(snapshot) {
    if (!snapshot) return "";
    const dni = String(snapshot.supervisorDni || state.identity?.dni || "").replace(
      /\D/g,
      ""
    );
    const tipo = normalizeHarvestType(snapshot.tipo);
    const fecha = String(snapshot.fecha || todayISO());
    const lote = String(snapshot.lote || snapshot.codLote || "")
      .trim()
      .toUpperCase();
    return `${fecha}|${dni}|${tipo}|${lote}`;
  }

  function isHarvestSnapshotSent(snapshot) {
    if (!snapshot) return false;
    const map = loadHarvestSentMap();
    const key = harvestSentKey(snapshot);
    return !!(map[snapshot.id] || (key && map[key]));
  }

  function markHarvestExportSent(snapshot) {
    if (!snapshot) return;
    const list = state.activeExportSnapshots?.length
      ? state.activeExportSnapshots.slice()
      : [snapshot];
    const map = loadHarvestSentMap();
    const now = new Date().toISOString();
    list.forEach((item) => {
      if (!item?.id) return;
      map[item.id] = now;
      const key = harvestSentKey(item);
      if (key) map[key] = now;
    });
    const tipoKey = normalizeHarvestType(snapshot.tipo || list[0]?.tipo);
    if (tipoKey) map[harvestTypeExportKey(tipoKey)] = now;
    try {
      localStorage.setItem(HARVEST_SENT_KEY, JSON.stringify(map));
    } catch {
      /* ignore */
    }
    finalizeHarvestTypeExport(tipoKey, list);
    renderHarvestDayChecklist();
    renderExportPreviewDayStatus();
    renderExportPreviewTypes(state.activeExportSnapshot);
    updateExportPreviewSavedUI();
    renderHarvest();
  }

  function markHarvestSnapshotSent(snapshot) {
    if (!snapshot?.id) return;
    markHarvestExportSent(snapshot);
  }

  /** Tras enviar a Drive: quita borradores/finalizados del tipo (historial 48h se mantiene). */
  function finalizeHarvestTypeExport(tipo, snapshots) {
    const key = normalizeHarvestType(tipo);
    const list = (snapshots || []).filter(Boolean);
    if (!list.length) return;

    list.forEach((snap) => removeFinishedHarvestLote(snap));

    syncCurrentHarvestDraft();
    const bucket = harvestTypeBucket(key);
    const exportedKeys = new Set(
      list
        .map((snap) => harvestLoteDraftKey(snap.lote, snap.codLote))
        .filter(Boolean)
    );

    const loteDrafts = cloneLoteDraftsMap(bucket.loteDrafts);
    exportedKeys.forEach((draftKey) => {
      delete loteDrafts[draftKey];
    });
    bucket.loteDrafts = loteDrafts;

    if (state.previewDraftByType?.[key]) {
      const cached = state.previewDraftByType[key];
      const cachedKey = harvestLoteDraftKey(cached.lote, cached.codLote);
      if (
        !cachedKey ||
        exportedKeys.has(cachedKey) ||
        list.some((snap) => snap.id === cached.id)
      ) {
        delete state.previewDraftByType[key];
      }
    }

    const pendingLeft = collectTipoExportSnapshots(key);
    if (!pendingLeft.length) {
      bucket.lote = "";
      bucket.codLote = "";
      bucket.modulo = "";
      bucket.turno = "";
      bucket.variedad = "";
      bucket.workers = [];
      if (state.previewDraftSnapshot) {
        const previewKey = normalizeHarvestType(state.previewDraftSnapshot.tipo);
        if (previewKey === key) state.previewDraftSnapshot = null;
      }
    }

    if (normalizeHarvestType(state.harvest.tipo) === key) {
      attachCurrentHarvestDraft();
      clearHarvestWorkerForm();
      document.querySelectorAll("[data-harvest-field]").forEach((input) => {
        input.value = "";
      });
    }

    saveHarvest();
    renderHarvest();
  }

  function isSnapshotFinished(snapshot) {
    if (!snapshot) return false;
    if (snapshot.finishedAt) return true;
    return todayFinishedHarvestLotes(snapshot.tipo).some(
      (item) => harvestDayTypeKey(item) === harvestDayTypeKey(snapshot)
    );
  }

  /** Estado del día: Suma / Resta / Descarte — finalizados, guardados y en curso. */
  function harvestDayTypeStatus() {
    return HARVEST_TYPES.map((item) => {
      const pending = collectTipoExportSnapshots(item.key);
      const todayAll = todayTipoHarvestSnapshots(item.key);
      const sentToday = todayAll.filter(isHarvestSnapshotSent);
      const exported = isHarvestTypeExportedToday(item.key);
      const pendingCount = pending.length;
      const sentCount = sentToday.length;
      const saved = pendingCount > 0;
      const sent = exported || (pendingCount === 0 && sentCount > 0);
      const count = pendingCount || sentCount;
      const snapshot = pending[0] || sentToday[0] || null;
      return {
        key: item.key,
        short: item.short,
        label: item.label,
        saved,
        sent,
        locked: exported,
        exported,
        count,
        sentCount,
        pendingCount,
        snapshot,
      };
    });
  }

  function harvestMissingTypesToday() {
    return harvestDayTypeStatus().filter((item) => !item.saved && !item.sent);
  }

  function harvestUnsentTypesToday() {
    return harvestDayTypeStatus().filter((item) => item.saved);
  }

  function harvestDayProgressMessage() {
    const status = harvestDayTypeStatus();
    const missing = status.filter((s) => !s.saved && !s.sent).map((s) => s.short);
    const unsent = status.filter((s) => s.saved).map((s) => s.short);
    if (!missing.length && !unsent.length) {
      return "Listo: hay Suma, Resta y Descarte. Puede seguir con más lotes.";
    }
    const parts = [];
    if (missing.length) parts.push(`Pendiente: ${missing.join(", ")}`);
    if (unsent.length) parts.push(`Falta subir a Drive: ${unsent.join(", ")}`);
    return parts.join(" · ");
  }

  function renderHarvestDayChecklist() {
    const root = $("#harvestDayChecklist");
    if (!root) return;
    try {
      syncCurrentHarvestDraft();
    } catch {
      /* ignore */
    }
    const status = harvestDayTypeStatus();
    root.innerHTML = status
      .map((item) => {
        const hasDraft =
          harvestDraftHasData(harvestTypeBucket(item.key)) ||
          harvestDraftHasData(state.previewDraftByType?.[item.key]);
        const canOpen =
          !item.exported && ((!item.sent && !!item.snapshot) || hasDraft);
        const cls = [
          hasDraft
            ? "is-has-data"
            : item.sent
              ? "is-sent"
              : item.saved
                ? "is-saved"
                : "is-missing",
          canOpen ? "is-clickable" : "",
        ]
          .filter(Boolean)
          .join(" ");
        let label = "Sin registro";
        if (hasDraft) label = "En curso · ver";
        else if (item.sent) {
          label =
            item.sentCount > 1
              ? `${item.sentCount} lotes enviados`
              : "Enviado";
        } else if (item.pendingCount === 1) {
          const finishedOnly =
            todayFinishedHarvestLotes(item.key).length === 1 &&
            todayHarvestSnapshots(item.key).length === 0;
          label = finishedOnly ? "1 lote finalizado · ver" : "1 lote · ver";
        } else if (item.pendingCount > 1) {
          label = `${item.pendingCount} lotes · ver`;
        }
        return `<button type="button" class="hdc-item ${cls}" data-harvest-check="${escapeHtml(
          item.key
        )}" aria-label="Ver ${escapeHtml(item.short)}">
          <strong>${escapeHtml(item.short)}</strong>
          <small>${label}</small>
        </button>`;
      })
      .join("");
  }

  /**
   * Abre el modal de Suma/Resta/Descarte SIN cambiar el formulario activo.
   * Así no se pierde ni se mezcla la data del tipo que se está llenando.
   */
  function openHarvestChecklistPreview(tipo) {
    const key = normalizeHarvestType(tipo);
    if (isHarvestTypeExportedToday(key)) {
      toast(`${harvestTypeShort(key)} ya enviado hoy · un solo envío a Drive`);
      return;
    }
    try {
      syncCurrentHarvestDraft();
      saveHarvest();
    } catch {
      /* ignore */
    }

    const snapshots = collectTipoExportSnapshots(key);
    if (!snapshots.length) {
      toast(
        `Sin registro de ${harvestTypeShort(key)} · elija lote y agregue trabajadores`
      );
      return;
    }

    const draft = snapshotFromTypeDraft(key);
    if (
      draft &&
      harvestDraftHasData(harvestTypeBucket(key)) &&
      !isSnapshotSaved(draft)
    ) {
      if (
        !validateHarvestSelectsBeforeSave(draft, {
          requireWorkers: true,
          focus: true,
        })
      ) {
        return;
      }
      rememberPreviewDraft(draft);
    }

    const anchor = buildCombinedExportAnchor(key, snapshots);
    openExportPreview(anchor, {
      snapshots,
      saved: snapshots.every(isSnapshotSaved),
    });
  }

  function renderExportPreviewDayStatus() {
    const el = $("#exportPreviewDayStatus");
    if (!el) return;
    const snap = state.activeExportSnapshot;
    if (snap?.tipo) {
      const list = state.activeExportSnapshots?.length
        ? state.activeExportSnapshots
        : collectTipoExportSnapshots(snap.tipo);
      const statusTxt = exportPreviewStatusText(list);
      el.textContent = statusTxt
        ? `Excel de ${harvestTypeShort(snap.tipo)} · ${statusTxt}`
        : `Excel de ${harvestTypeShort(snap.tipo)}`;
      return;
    }
    el.textContent = harvestDayProgressMessage();
  }

  function focusNextMissingHarvestType() {
    const missing = harvestMissingTypesToday();
    if (!missing.length) return;
    const next = missing[0].key;
    if (normalizeHarvestType(state.harvest.tipo) !== next) {
      switchHarvestType(next);
    }
  }

  /** Registros de hoy listos para compartir o descargar (guardados + borrador activo). */
  function availableExportSnapshots() {
    const map = previewSnapshotsMap(state.activeExportSnapshot);
    const seen = new Set();
    const out = [];
    HARVEST_TYPES.forEach((item) => {
      const snap = map[item.key];
      if (!snap?.id || seen.has(snap.id)) return;
      seen.add(snap.id);
      out.push(snap);
    });
    return out;
  }

  function harvestTypeLabel(value) {
    return (
      HARVEST_TYPES.find((item) => item.key === value)?.label ||
      HARVEST_TYPES[0].label
    );
  }

  function harvestTypeObservacion(value) {
    return (
      HARVEST_TYPES.find((item) => item.key === value)?.observacion ||
      HARVEST_TYPES[0].observacion
    );
  }

  function renderHarvestType() {
    const value = state.harvest.tipo || HARVEST_TYPES[0].key;
    const input = $("#harvestType");
    const label = $("#harvestTypeLabel");
    if (input) input.value = value;
    if (label) {
      label.textContent = harvestTypeLabel(value);
      label.classList.remove("ph");
    }
  }

  function harvestLoteMeta(target) {
    const loteNum = String(target?.lote || "").trim();
    const codLote = String(target?.codLote || "").trim();
    const fromCatalog =
      (codLote && findLoteByCod(codLote)) ||
      (loteNum ? resolveLoteRef(loteNum) : null);
    const modulo = String(target?.modulo || fromCatalog?.modulo || "").trim();
    const turno = String(target?.turno || fromCatalog?.turno || "")
      .trim()
      .replace(/^T/i, "");
    const variedad = String(
      target?.variedad || fromCatalog?.variedad || ""
    ).trim();
    const lote = loteNum || codLote || "—";
    const moduloTxt = modulo || "—";
    const turnoTxt = turno || "—";
    const variedadTxt = variedad || "—";
    return {
      lote,
      modulo: moduloTxt,
      turno: turnoTxt,
      variedad: variedadTxt,
      title: `Lote ${lote}`,
      subtitle: `${moduloTxt} · T${turnoTxt} · ${variedadTxt}`,
      full: `Lote ${lote} · ${moduloTxt} · T${turnoTxt} · ${variedadTxt}`,
    };
  }

  function populateHarvestLotes() {
    const input = $("#harvestLote");
    const label = $("#harvestLoteLabel");
    const selected = String(state.harvest.lote || "");
    const selectedCode = String(state.harvest.codLote || "").trim();
    if (input) input.value = selectedCode || selected;
    if (!label) return;
    if (selected || selectedCode) {
      const catalog =
        (selectedCode && findLoteByCod(selectedCode)) ||
        resolveLoteRef(selectedCode || selected);
      const meta = harvestLoteMeta({
        lote: catalog?.lote || selected,
        codLote: catalog?.codLote || selectedCode,
        modulo: catalog?.modulo || state.harvest.modulo,
        turno: catalog?.turno || state.harvest.turno,
        variedad: catalog?.variedad || state.harvest.variedad,
      });
      label.textContent = meta.full;
      label.classList.remove("ph");
      // Repara estado si el catálogo tiene la variedad correcta y el draft estaba viejo.
      if (catalog) {
        if (catalog.variedad && state.harvest.variedad !== catalog.variedad) {
          state.harvest.variedad = catalog.variedad;
        }
        if (catalog.modulo && state.harvest.modulo !== catalog.modulo) {
          state.harvest.modulo = catalog.modulo;
        }
        if (catalog.turno && String(state.harvest.turno) !== String(catalog.turno)) {
          state.harvest.turno = String(catalog.turno).replace(/^T/i, "");
        }
        if (catalog.codLote && state.harvest.codLote !== catalog.codLote) {
          state.harvest.codLote = catalog.codLote;
        }
      }
    } else {
      label.textContent = "Seleccionar lote";
      label.classList.add("ph");
    }
  }

  function renderHarvestWorkers() {
    const root = $("#harvestWorkers");
    if (!root) return;
    const workers = state.harvest.workers || [];
    const query = harvestTableSearchQuery();
    if (!workers.length) {
      root.innerHTML = `<div class="harvest-empty">${ico("users")}Agregue trabajadores para ${harvestTypeShort(state.harvest.tipo)}.</div>`;
    } else {
      const visible = workers.filter((worker) =>
        workerMatchesTableSearch(worker, query)
      );
      if (query && !visible.length) {
        root.innerHTML =
          '<div class="harvest-empty">No hay coincidencias en esta lista.</div>';
      } else {
        root.innerHTML = workers
          .map((w, index) => {
            if (query && !workerMatchesTableSearch(w, query)) return "";
            const manana = num(w.manana);
            const tarde = num(w.tarde);
            const total = manana + tarde;
            return `
            <article class="harvest-worker-row" data-worker-id="${w.id}" data-worker-dni="${escapeHtml(w.dni)}">
              <button type="button" class="harvest-worker-person" data-worker-id-open aria-label="Ver nombre completo">
                <strong>${index + 1}. ${escapeHtml(w.nombre || "SIN NOMBRE")}</strong>
                <span>DNI ${escapeHtml(w.dni)}</span>
              </button>
              <input data-harvest-field="manana" type="number" inputmode="numeric" min="0" step="1" placeholder="00"${manana > 0 ? ` value="${manana}"` : ""} aria-label="Jarras mañana de ${escapeHtml(w.nombre)}" />
              <input data-harvest-field="tarde" type="number" inputmode="numeric" min="0" step="1" placeholder="00"${tarde > 0 ? ` value="${tarde}"` : ""} aria-label="Jarras tarde de ${escapeHtml(w.nombre)}" />
              <strong class="harvest-worker-total">${fmt(total)}</strong>
              <button type="button" class="harvest-worker-remove" data-harvest-remove aria-label="Quitar trabajador">${ico("x")}</button>
            </article>`;
          })
          .filter(Boolean)
          .join("");
      }
    }
    paintHarvestJarSlotHint();
    updateHarvestTableSearchMeta(workers, query);
    if ($("#harvestGrandTotal")) {
      $("#harvestGrandTotal").textContent = fmt(harvestTotal());
    }
  }

  function renderHarvest() {
    syncAppDayRollover({ silent: true });
    ensureHarvestJarSlotHintTimer();
    const identity = state.identity || getIdentity() || {};
    paintGreeting("#harvestSupervisor", identity);
    if ($("#harvestDate")) {
      $("#harvestDate").textContent = formatDateLabelPE(
        state.harvest.fecha || todayISO()
      );
    }
    populateHarvestLotes();
    renderHarvestType();
    if ($("#harvestModulo")) $("#harvestModulo").textContent = state.harvest.modulo || "—";
    if ($("#harvestTurno")) $("#harvestTurno").textContent = state.harvest.turno || "—";
    if ($("#harvestVariedad")) $("#harvestVariedad").textContent = state.harvest.variedad || "—";
    renderHarvestWorkers();
    renderHarvestDayChecklist();
    renderHarvestFinishedCount();
    const exported = isHarvestTypeExportedToday(state.harvest.tipo);
    setHarvestEditorLocked(
      exported,
      exported
        ? `${harvestTypeShort(state.harvest.tipo)} ya enviado hoy · un solo envío a Drive`
        : ""
    );
    const typeBtn = $("#btnHarvestType");
    if (typeBtn) typeBtn.classList.toggle("is-type-sent", exported);
    hydrateIcons($("#harvestScreen"));
    hydrateIcons($("#harvestTableSearchWrap"));
    updateNetworkUI();
    if (isExportPreviewOpen()) {
      refreshExportPreviewContent();
    }
  }

  function openProfileModal() {
    const identity = state.identity || getIdentity() || {};
    const sheet = $("#profileModal");
    if (!sheet) return;
    const nombre = String(identityFullName(identity) || "Supervisor").trim().toUpperCase();
    const cargo =
      String(identity.cargo || "").trim() ||
      lookupSupervisor(identity.dni)?.cargo ||
      "SUPERVISOR DE COSECHA";
    if ($("#profileModalTitle")) {
      $("#profileModalTitle").textContent = greetingName(nombre, "Supervisor");
    }
    if ($("#profileDni")) {
      $("#profileDni").textContent = identity.dni
        ? String(identity.dni).replace(/\D/g, "")
        : "—";
    }
    if ($("#profileCargo")) {
      $("#profileCargo").textContent = String(cargo).toUpperCase();
    }
    if ($("#profileNombre")) {
      $("#profileNombre").textContent = nombre || "—";
    }
    sheet.hidden = false;
    sheet.removeAttribute("hidden");
    sheet.style.display = "flex";
    hydrateIcons(sheet);
    syncProfileAppTools();
    refreshTopnav();
  }

  function closeProfileModal() {
    const sheet = $("#profileModal");
    if (!sheet) return;
    sheet.hidden = true;
    sheet.setAttribute("hidden", "");
    sheet.style.display = "none";
    refreshTopnav();
    resetViewportLayout();
  }

  /** La navegación superior solo existe con sesión iniciada: nunca en el escaneo. */
  function syncTopnavVisibility() {
    const bar = $("#appTopnav");
    if (!bar) return;
    if (getPage() === "scan") {
      bar.hidden = true;
      bar.setAttribute("hidden", "");
      return;
    }
    const signedIn =
      !!(state.identity?.dni || getIdentity()?.dni) ||
      document.documentElement.classList.contains("has-session");
    bar.hidden = !signedIn;
    if (signedIn) bar.removeAttribute("hidden");
    else bar.setAttribute("hidden", "");
  }

  function markTabPressed(tab) {
    const bar = $("#appTopnav");
    if (!bar || !tab) return;
    $$("[data-tab]", bar).forEach((btn) => {
      const on = btn.dataset.tab === tab;
      btn.classList.toggle("is-active", on);
      btn.classList.toggle("active", on);
    });
  }

  function persistDraftBeforeNav() {
    persistAllLocalDrafts();
  }

  /** Lee inputs visibles de guías por si el SO cerró sin blur. */
  function syncGuidesFromDom() {
    if (state.guias?.length) {
      $$("#cards .guides-card").forEach((article) => {
        const guia = findGuia(article.dataset.id);
        if (!guia) return;
        const ng = article.querySelector('[data-field="numeroGuia"]');
        if (ng) guia.numeroGuia = normalizeNumeroGuia(ng.value);
        const hr = article.querySelector('[data-field="horaRecojo"]');
        if (hr) guia.horaRecojo = String(hr.value || "").trim();
        const ja = article.querySelector('[data-field="jarras"]');
        const jb = article.querySelector('[data-field="jabas"]');
        if (ja) guia.jarras = num(ja.value);
        if (jb) guia.jabas = num(jb.value);
      });
    }
    syncGuidesExtrasFromDom();
  }

  /** R. manual y descarte: lee DOM antes de guardar. */
  function syncGuidesExtrasFromDom() {
    const ajusteInput = $("#guidesAjusteInput");
    if (ajusteInput) {
      setGuidesAjuste(String(ajusteInput.value || "").replace(/\D/g, ""), {
        skipSave: true,
      });
    }
    syncGuidesDescarteItemsFromDom({ skipSave: true });
  }

  /** Tras guardar/enviar guías: limpia R. manual y descarte. */
  function clearGuidesExtrasAfterSave() {
    state.session.ajusteJarras = 0;
    state.session.aumentoJarras = 0;
    state.session.descuentoJarras = 0;
    state.session.descarteJarras = 0;
    state.session.descarteJabas = 0;
    state.session.descarteLote = "";
    state.session.descarteCodLote = "";
    state.session.descarteItems = [emptyGuidesDescarteItem()];
    const ajusteInput = $("#guidesAjusteInput");
    if (ajusteInput) ajusteInput.value = "";
    renderGuidesDescarteList();
  }

  /** Lee jarras mañana/tarde visibles del registro de cosecha. */
  function syncHarvestWorkersFromDom() {
    if (!state.harvest?.workers?.length) return;
    $$("#harvestWorkers [data-worker-id]").forEach((row) => {
      const worker = state.harvest.workers.find(
        (w) => w.id === row.dataset.workerId
      );
      if (!worker) return;
      row.querySelectorAll("[data-harvest-field]").forEach((input) => {
        const field = input.dataset.harvestField;
        if (!field) return;
        const raw = String(input.value || "").trim();
        worker[field] = raw === "" ? 0 : Math.max(0, num(raw));
      });
    });
  }

  /**
   * Guarda todo en el celular (síncrono).
   * Se usa al cerrar/minimizar la app y antes de cambiar de pantalla.
   */
  function persistAllLocalDrafts() {
    try {
      syncGuidesFromDom();
      if (getPage() === "registro") {
        syncHarvestWorkersFromDom();
        if (state.harvest) saveHarvest();
      }
      saveStore();
      if (typeof saveSessionManualPersonas === "function") {
        saveSessionManualPersonas();
      }
    } catch {
      /* no bloquear cierre de la app */
    }
  }

  function setupLifecyclePersist() {
    const flush = () => persistAllLocalDrafts();
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") flush();
      else syncAppDayRollover({ silent: true });
    });
    window.addEventListener("pagehide", flush);
    window.addEventListener("beforeunload", flush);

    const App = window.Capacitor?.Plugins?.App;
    if (App?.addListener) {
      App.addListener("pause", flush).catch(() => {});
      App.addListener("appStateChange", ({ isActive }) => {
        if (!isActive) flush();
      }).catch(() => {});
    }

    setInterval(() => {
      if (document.visibilityState === "hidden") return;
      flush();
    }, 30000);
  }

  function currentTab() {
    const profile = $("#profileModal");
    if (profile && !profile.hidden) return "perfil";
    const help = $("#helpSheet");
    if (help && !help.hidden) return "ayuda";
    const history = $("#historySheet");
    if (history && !history.hidden) return "excel";
    const screen = $("#harvestScreen");
    if (screen?.dataset?.panel === "guias") return "guias";
    const guides = $("#guidesSheet");
    if (guides?.classList?.contains("is-active")) return "guias";
    if (getPage() === "registro") return "registro";
    if (getPage() === "vinculo") return "vincular";
    return "";
  }

  function refreshTopnav() {
    syncTopnavVisibility();
    const bar = $("#appTopnav");
    if (!bar) return;
    const active = currentTab();
    $$("[data-tab]", bar).forEach((btn) => {
      const isActive = btn.dataset.tab === active;
      btn.classList.toggle("is-active", isActive);
      btn.classList.toggle("active", isActive);
      if (isActive) btn.setAttribute("aria-current", "page");
      else btn.removeAttribute("aria-current");
    });
  }

  /** Cambia Conteo ↔ Guías sin reconstruir DOM (caché local, sin pestañeo). */
  function applyGuidesPanel(open) {
    const screen = $("#harvestScreen");
    const sheet = $("#guidesSheet");
    const onRegistro = getPage() === "registro" && !!screen;

    if (sheet && !onRegistro) {
      sheet.classList.remove("is-active");
      sheet.setAttribute("aria-hidden", "true");
      sheet.hidden = true;
      return;
    }

    const conteo = $("#conteoPanel") || $(".harvest-scroll");
    const harvestDate = $("#harvestDate");
    const harvestHeadSmall = $(".harvest-head .harvest-user small");

    if (screen) screen.dataset.panel = open ? "guias" : "conteo";
    if (sheet) {
      sheet.classList.toggle("is-active", !!open);
      sheet.setAttribute("aria-hidden", open ? "false" : "true");
      sheet.hidden = false;
    }
    if (conteo) {
      conteo.classList.toggle("is-active", !open);
      conteo.hidden = false;
    }
    if (harvestDate) {
      harvestDate.textContent = open ? "Guía interna de cosecha" : "Registro del día";
    }
    if (harvestHeadSmall) {
      harvestHeadSmall.textContent = open
        ? "QBERRIES · GUÍAS"
        : "QBERRIES · SUPERVISORES";
    }
  }

  function closeGuidesSheet() {
    applyGuidesPanel(false);
    closeGuidesSummary();
    refreshTopnav();
  }

  function ensureGuidesSession() {
    if (!hasQrLogin()) return;
    const id = state.identity || getIdentity();
    if (!id?.dni) return;
    bindSessionToIdentity(id.dni);
    state.session.fundo = normalizeFundo(state.session.fundo || FUNDO_DEFAULT);
    state.session.fecha = todayISO();
    // Siempre el supervisor del QR (no dejar nombre vacío ni viejo)
    const dni = String(id.dni || "").replace(/\D/g, "");
    const nombre = String(identityFullName(id) || id.nombre || "")
      .trim()
      .toUpperCase();
    if (dni) state.session.supervisorDni = dni;
    if (nombre) state.session.supervisorNombre = nombre;
    state.session.ready = true;
    saveStore();
  }

  function currentFundo() {
    // Compat: si alguna guía ya tiene fundo, o el default
    const fromGuias = guidesFundosSummary(state.guias);
    if (fromGuias && !fromGuias.includes(",")) return fromGuias;
    return normalizeFundo(state.session.fundo) || FUNDO_DEFAULT;
  }

  function setGuidesFundo(value) {
    state.session.fundo = normalizeFundo(value) || FUNDO_DEFAULT;
    saveStore();
  }

  function currentGuidesLic() {
    return normGuidesLic_(state.session.grupoLic || "");
  }

  function setGuidesLic(value) {
    state.session.grupoLic = normGuidesLic_(value);
    saveStore();
    renderGuidesLicLabel();
  }

  function renderGuidesLicLabel() {
    const label = $("#guidesLicLabel");
    if (!label) return;
    const txt = displayGuidesLic_(state.session.grupoLic);
    if (txt) {
      label.textContent = txt;
      label.classList.remove("ph");
    } else {
      label.textContent = "Elegir";
      label.classList.add("ph");
    }
  }

  function currentGuidesAjuste() {
    const n = num(
      state.session.ajusteJarras ??
        state.session.aumentoJarras ??
        state.session.descuentoJarras
    );
    return n > 0 ? n : 0;
  }

  function setGuidesAjuste(raw, opts = {}) {
    const digits = String(raw ?? "")
      .replace(/\D/g, "")
      .replace(/^0+(?=\d)/, "");
    const n = digits === "" ? 0 : num(digits);
    state.session.ajusteJarras = n > 0 ? n : 0;
    state.session.aumentoJarras = 0;
    state.session.descuentoJarras = 0;
    if (!opts.skipSave) saveStore();
    syncGuidesAjusteInput();
  }

  function syncGuidesAjusteInput() {
    const input = $("#guidesAjusteInput");
    if (!input) return;
    const n = currentGuidesAjuste();
    const focused = document.activeElement === input;
    if (focused) return;
    input.value = n > 0 ? String(n) : "";
  }

  /** Lotes ya elegidos en las guías (únicos). Descarte solo puede usar estos. */
  function collectGuidesSelectedLotes() {
    const map = new Map();
    (state.guias || []).forEach((g) => {
      const lote = String(g?.lote || "").trim();
      if (!lote) return;
      const key = lote.toUpperCase();
      if (map.has(key)) return;
      const row = findLote(lote, g.fundo);
      map.set(key, {
        lote,
        codLote: String(g.codLote || row?.codLote || "").trim(),
        modulo: String(g.modulo || row?.modulo || "").trim(),
        turno: String(g.turno || row?.turno || "").trim(),
        variedad: String(g.variedad || row?.variedad || "").trim(),
      });
    });
    return Array.from(map.values());
  }

  /**
   * Si un lote ya no está en las guías, se limpia del descarte
   * (no se autoelige nada; solo se quita lo inválido).
   */
  function pruneGuidesDescarteAgainstGuias(opts = {}) {
    const allowed = new Set(
      collectGuidesSelectedLotes().map((l) => String(l.lote).trim().toUpperCase())
    );
    const items = ensureGuidesDescarteItems();
    let changed = false;
    items.forEach((it) => {
      const lote = String(it.lote || "").trim();
      if (!lote) return;
      if (allowed.has(lote.toUpperCase())) return;
      it.lote = "";
      it.codLote = "";
      it.modulo = "";
      it.turno = "";
      it.jabas = 0;
      changed = true;
    });
    if (!changed) return false;
    const useful = items.filter((it) => it.lote || num(it.jabas) > 0);
    state.session.descarteItems = useful.length
      ? useful
      : [emptyGuidesDescarteItem()];
    recomputeGuidesDescarteTotals({ skipSave: true });
    if (!opts.skipSave) saveStore();
    if (!opts.skipDom) renderGuidesDescarteList();
    return true;
  }

  function emptyGuidesDescarteItem() {
    return {
      id: uid(),
      lote: "",
      codLote: "",
      modulo: "",
      turno: "",
      jabas: 0,
    };
  }

  /** Migra el formato viejo (1 lote) a lista de filas. */
  function normalizeGuidesDescarteItems(rawItems, session = state.session) {
    if (Array.isArray(rawItems) && rawItems.length) {
      return rawItems.map((it) => {
        const lote = String(it?.lote || "").trim();
        const row = lote ? findLote(lote) : null;
        return {
          id: String(it?.id || uid()),
          lote,
          codLote: String(it?.codLote || row?.codLote || "").trim(),
          modulo: String(it?.modulo || row?.modulo || "").trim(),
          turno: String(it?.turno || row?.turno || "").trim(),
          jabas: Math.max(0, num(it?.jabas)),
        };
      });
    }
    const lote = String(session?.descarteLote || "").trim();
    const jabas = Math.max(0, num(session?.descarteJabas));
    if (lote || jabas > 0) {
      const row = lote ? findLote(lote) : null;
      return [
        {
          id: uid(),
          lote,
          codLote: String(session?.descarteCodLote || row?.codLote || "").trim(),
          modulo: String(row?.modulo || "").trim(),
          turno: String(row?.turno || "").trim(),
          jabas,
        },
      ];
    }
    return [emptyGuidesDescarteItem()];
  }

  function ensureGuidesDescarteItems() {
    if (!Array.isArray(state.session.descarteItems) || !state.session.descarteItems.length) {
      state.session.descarteItems = normalizeGuidesDescarteItems(
        state.session.descarteItems,
        state.session
      );
    }
    return state.session.descarteItems;
  }

  function findGuidesDescarteItem(id) {
    return ensureGuidesDescarteItems().find((it) => it.id === id) || null;
  }

  function recomputeGuidesDescarteTotals(opts = {}) {
    const items = ensureGuidesDescarteItems();
    const jabas = items.reduce((sum, it) => sum + Math.max(0, num(it.jabas)), 0);
    const first = items.find((it) => String(it.lote || "").trim());
    state.session.descarteJabas = jabas > 0 ? jabas : 0;
    state.session.descarteJarras = 0;
    state.session.descarteLote = first ? String(first.lote).trim() : "";
    state.session.descarteCodLote = first ? String(first.codLote || "").trim() : "";
    if (!opts.skipSave) saveStore();
    updateGuidesDescarteTotalEl();
  }

  function currentGuidesDescarteItems() {
    return ensureGuidesDescarteItems()
      .map((it) => {
        const lote = String(it.lote || "").trim();
        const row = lote ? findLote(lote) : null;
        return {
          id: it.id,
          lote,
          codLote: String(it.codLote || row?.codLote || "").trim(),
          modulo: String(it.modulo || row?.modulo || "").trim(),
          turno: String(it.turno || row?.turno || "").trim(),
          jabas: Math.max(0, num(it.jabas)),
        };
      })
      .filter((it) => it.lote || it.jabas > 0);
  }

  function formatDescarteLoteCompact(item) {
    return formatGuiaLoteSummary({
      lote: item?.lote,
      modulo: item?.modulo,
      turno: item?.turno,
    }).replace(/^—$/, "");
  }

  function padDescarteJabasDistrib(n) {
    return String(Math.max(0, Math.floor(num(n)))).padStart(6, "0");
  }

  /** Textos para Sheet: LOTES DESCARTE + JABAS DESCARTE DISTRIBUCION. */
  function buildGuidesDescarteSheetPack() {
    const items = currentGuidesDescarteItems();
    const lotes = [];
    const jabas = [];
    items.forEach((it) => {
      const loteTxt = formatDescarteLoteCompact(it) || (it.lote ? `LT${it.lote}` : "—");
      lotes.push(loteTxt);
      jabas.push(padDescarteJabasDistrib(it.jabas));
    });
    return {
      descarteLotes: lotes.join(", "),
      descarteJabasDistribucion: jabas.join(", "),
      descarteItems: items,
    };
  }

  function currentGuidesDescarteLote() {
    recomputeGuidesDescarteTotals({ skipSave: true });
    return String(state.session.descarteLote || "").trim();
  }

  function currentGuidesDescarteJabas() {
    recomputeGuidesDescarteTotals({ skipSave: true });
    const n = num(state.session.descarteJabas);
    return n > 0 ? n : 0;
  }

  /** Ya no se calculan jarras de descarte: solo jabas. */
  function currentGuidesDescarteJarras() {
    return 0;
  }

  function updateGuidesDescarteTotalEl() {
    const el = $("#guidesDescarteTotal");
    if (!el) return;
    const jabas = num(state.session.descarteJabas);
    el.textContent = `${fmt(jabas)} jabas`;
  }

  function setGuidesDescarteLote(lote, opts = {}) {
    const itemId = opts.itemId || state.picker?.guiaId || "";
    const item = findGuidesDescarteItem(itemId) || ensureGuidesDescarteItems()[0];
    if (!item) return;
    const v = String(lote || "").trim();
    const row = findLote(v);
    item.lote = v;
    item.codLote = row?.codLote || "";
    item.modulo = row?.modulo || "";
    item.turno = row?.turno || "";
    recomputeGuidesDescarteTotals({ skipSave: true });
    if (!opts.skipSave) saveStore();
    renderGuidesDescarteList();
  }

  function setGuidesDescarteItemJabas(itemId, raw, opts = {}) {
    const item = findGuidesDescarteItem(itemId);
    if (!item) return;
    const digits = String(raw ?? "")
      .replace(/\D/g, "")
      .replace(/^0+(?=\d)/, "");
    const n = digits === "" ? 0 : num(digits);
    item.jabas = n > 0 ? n : 0;
    recomputeGuidesDescarteTotals({ skipSave: true });
    if (!opts.skipSave) saveStore();
    if (!opts.skipDom) updateGuidesDescarteTotalEl();
  }

  function syncGuidesDescarteItemsFromDom(opts = {}) {
    $$("#guidesDescarteList [data-descarte-id]").forEach((row) => {
      const id = row.dataset.descarteId;
      const item = findGuidesDescarteItem(id);
      if (!item) return;
      const input = row.querySelector("[data-descarte-jabas]");
      if (!input) return;
      const digits = String(input.value || "")
        .replace(/\D/g, "")
        .replace(/^0+(?=\d)/, "");
      item.jabas = digits === "" ? 0 : Math.max(0, num(digits));
    });
    recomputeGuidesDescarteTotals({ skipSave: !!opts.skipSave });
  }

  function addGuidesDescarteItem() {
    syncGuidesDescarteItemsFromDom({ skipSave: true });
    ensureGuidesDescarteItems().push(emptyGuidesDescarteItem());
    saveStore();
    renderGuidesDescarteList();
  }

  function removeGuidesDescarteItem(itemId) {
    syncGuidesDescarteItemsFromDom({ skipSave: true });
    const items = ensureGuidesDescarteItems();
    if (items.length <= 1) {
      items[0].lote = "";
      items[0].codLote = "";
      items[0].modulo = "";
      items[0].turno = "";
      items[0].jabas = 0;
    } else {
      state.session.descarteItems = items.filter((it) => it.id !== itemId);
      if (!state.session.descarteItems.length) {
        state.session.descarteItems = [emptyGuidesDescarteItem()];
      }
    }
    recomputeGuidesDescarteTotals({ skipSave: true });
    saveStore();
    renderGuidesDescarteList();
  }

  function renderGuidesDescarteList() {
    const list = $("#guidesDescarteList");
    if (!list) return;
    pruneGuidesDescarteAgainstGuias({ skipSave: false, skipDom: true });
    const focused =
      document.activeElement?.closest?.("[data-descarte-id]")?.dataset
        ?.descarteId || "";
    const focusJabas = document.activeElement?.matches?.("[data-descarte-jabas]");
    const items = ensureGuidesDescarteItems();
    list.innerHTML = items
      .map((it) => {
        const lote = String(it.lote || "").trim();
        const jabas = num(it.jabas) > 0 ? String(num(it.jabas)) : "";
        return `
        <div class="guides-descarte-row" data-descarte-id="${escapeHtml(it.id)}">
          <label>
            <small>LOTE</small>
            <button
              type="button"
              class="select-trigger guides-descarte-lote-btn"
              data-descarte-lote
              aria-label="Seleccionar lote de descarte"
            >
              <span class="${lote ? "" : "ph"}">${lote ? `Lote ${escapeHtml(lote)}` : "Elegir lote"}</span>
              <span class="chev" data-icon="search"></span>
            </button>
          </label>
          <label>
            <small>JABAS</small>
            <input
              data-descarte-jabas
              type="text"
              inputmode="numeric"
              maxlength="5"
              placeholder="00"
              value="${escapeHtml(jabas)}"
              autocomplete="off"
              aria-label="Cantidad de jabas de descarte"
            />
          </label>
          <div class="guides-descarte-actions">
            <button
              type="button"
              class="guides-descarte-del"
              data-descarte-del
              aria-label="Quitar fila"
            >
              <span data-icon="trash"></span>
            </button>
            <button
              type="button"
              class="guides-descarte-add"
              data-descarte-add
              aria-label="Agregar lote de descarte"
            >
              <span data-icon="plus"></span>
            </button>
          </div>
        </div>`;
      })
      .join("");
    hydrateIcons(list);
    updateGuidesDescarteTotalEl();
    if (focused && focusJabas) {
      const input = list.querySelector(
        `[data-descarte-id="${CSS.escape(focused)}"] [data-descarte-jabas]`
      );
      input?.focus({ preventScroll: true });
    }
  }

  /** @deprecated alias */
  function syncGuidesDescarteUi() {
    renderGuidesDescarteList();
  }

  /** @deprecated alias */
  function syncGuidesDescarteInputs() {
    renderGuidesDescarteList();
  }

  /** @deprecated alias */
  function currentGuidesDescarte() {
    return currentGuidesDescarteJarras();
  }

  function explainGuidesAjuste() {
    const html = `
      <div class="qb-swal-info">
        <p>Cuando haces un registro <strong>manual</strong> y la <strong>app</strong> no cuadra con las guías, anota aquí <strong>solo la cantidad</strong> (el total de la diferencia).</p>
        <ul class="qb-swal-info-list">
          <li><strong>Aumento</strong> — app 1350 · guías 1400 → <strong>50</strong></li>
          <li><strong>Descuento</strong> — guías 1500 · app 1550 → <strong>50</strong></li>
        </ul>
        <p>También va para quienes <strong>no tienen celular corporativo</strong>, o cuando <strong>no puedes usar el escáner</strong> y trabajas manual: usa este campo.</p>
        <p>Ese número sirve para mapear el listado o archivo de personas.</p>
        <p>Debes <strong>enviar el Excel</strong> para comparar lo registrado con la app.</p>
        <p class="qb-swal-info-note">Si no hiciste nada manual, no escribas nada. Déjalo en 00.</p>
      </div>`;
    if (swalReady()) {
      window.Swal.fire({
        icon: "info",
        title: "Registro manual",
        html,
        showConfirmButton: true,
        confirmButtonText: "Entendido",
        buttonsStyling: false,
        customClass: {
          popup: "qb-swal qb-swal--info",
          title: "qb-swal-title",
          htmlContainer: "qb-swal-info-wrap",
          actions: "qb-swal-actions",
          confirmButton: "qb-swal-btn qb-swal-btn--ok",
          icon: "qb-swal-icon",
        },
      });
      return;
    }
    toast("R. Manual: cantidad si la app y las guías no cuadran. Si no hay, deja 00.");
  }

  function renderGuidesMeta() {
    const s = state.session;
    const fechaTxt = (s.fecha || todayISO()).split("-").reverse().join("/");
    renderGuidesLicLabel();
    syncGuidesAjusteInput();
    syncGuidesDescarteInputs();
    if ($("#guidesFecha")) $("#guidesFecha").textContent = fechaTxt;
    if ($("#guidesSupervisor")) {
      const nom = s.supervisorNombre || "Supervisor";
      const dni = s.supervisorDni ? ` · ${s.supervisorDni}` : "";
      $("#guidesSupervisor").textContent = `${nom}${dni}`;
    }
  }

  /** Prepara Guías en segundo plano (queda en caché del DOM). */
  function warmGuidesPanel() {
    if (getPage() !== "registro" || !hasQrLogin()) return;
    if (!$("#guidesSheet")) return;
    ensureGuidesSession();
    renderGuidesMeta();
    if (!state.guias.length) {
      const first = emptyGuia();
      state.guias.push(first);
      state.expandedGuiaId = first.id;
    }
    const cards = $("#cards");
    const needsPaint =
      !cards ||
      !cards.children.length ||
      !state._guidesWarmed;
    if (needsPaint) {
      renderCards();
      updateKpis();
      updateMeta();
      hydrateIcons($("#guidesSheet"));
      state._guidesWarmed = true;
    } else {
      updateKpis();
      renderGuidesMeta();
    }
  }

  function openGuidesSheet() {
    if (getPage() !== "registro") {
      persistDraftBeforeNav();
      beginNavigation("/registro/index.html?tab=guias", false, { tabSwitch: true });
      return;
    }
    closeHarvestHistory();
    const help = $("#helpSheet");
    if (help) help.hidden = true;
    closeProfileModal();
    const sheet = $("#guidesSheet");
    if (!sheet) return;

    markTabPressed("guias");
    applyGuidesPanel(true);
    refreshTopnav();

    // Contenido ya en caché: solo refresca meta/kpis; no re-hidrata todo
    warmGuidesPanel();
  }

  function guiaHasData(guia) {
    return !!(
      normalizeNumeroGuia(guia?.numeroGuia) ||
      String(guia?.lote || "").trim() ||
      num(guia?.jarras) > 0 ||
      num(guia?.jabas) > 0
    );
  }

  function unlockGuiasSaveUi_() {
    state.savingGuias = false;
    clearTimeout(state.guiasSaveUnlockTimer);
    state.guiasSaveUnlockTimer = 0;
    ["#btnSaveGuidesSummary", "#btnCancelGuidesSummary", "#btnCloseGuidesSummary"].forEach(
      (sel) => {
        const el = $(sel);
        if (!el) return;
        el.disabled = false;
        el.removeAttribute("disabled");
      }
    );
  }

  function openGuidesSummary() {
    // Si un guardado anterior dejó el candado/botón trabado, soltar al abrir
    unlockGuiasSaveUi_();
    syncGuidesFromDom();
    saveStore();
    if (!validateGuidesSelectsBeforeSave()) return;
    const modal = $("#guidesSummaryModal");
    const card = $("#guidesSummaryCard");
    if (!modal || !card) {
      toast("No se pudo abrir el resumen · recargue la app");
      return;
    }
    renderGuidesSummaryCard();
    modal.hidden = false;
    modal.removeAttribute("hidden");
    preloadExcelVendor();
    hydrateIcons(modal);
  }

  /**
   * Obliga a elegir los SELECT antes de resumen/guardar guías:
   * LIC global + fundo y lote en cada guía con datos.
   */
  function validateGuidesSelectsBeforeSave() {
    if (!isValidGuidesLic_(state.session.grupoLic)) {
      toast("Seleccione el LIC (01–70) o No tengo por ahora");
      openPicker("guidesLic");
      return false;
    }

    const guias = state.guias || [];
    let withData = 0;
    for (const g of guias) {
      const numG = normalizeNumeroGuia(g.numeroGuia);
      const lote = String(g.lote || "").trim();
      const fundo = normalizeFundo(g.fundo);
      const hasQty = num(g.jarras) > 0 || num(g.jabas) > 0;
      const hasAny = !!(numG || lote || hasQty || fundo);
      if (!hasAny) continue;
      withData += 1;
      if (!fundo || !FUNDO_OPTIONS.includes(fundo)) {
        toast("Seleccione el fundo de cada guía (I, II o III)");
        state.expandedGuiaId = g.id;
        renderCards();
        openPicker("fundo", g.id);
        return false;
      }
      if (!lote) {
        toast("Seleccione el lote de cada guía");
        state.expandedGuiaId = g.id;
        renderCards();
        openPicker("lote", g.id);
        return false;
      }
    }
    if (!withData) {
      toast("Complete al menos una guía con lote");
      return false;
    }
    return true;
  }

  function closeGuidesSummary() {
    const modal = $("#guidesSummaryModal");
    if (modal) modal.hidden = true;
  }

  /** Id de cola: único por envío (no reemplaza un guardado anterior pendiente). */
  function guiasCloudQueueId(fecha, dni, fundo) {
    const day = String(fecha || todayISO()).trim();
    const dig = String(dni || "").replace(/\D/g, "") || "x";
    const f = normalizeFundo(fundo)
      .toLowerCase()
      .replace(/\s+/g, "-");
    return `guias-${day}-${dig}-${f}-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 8)}`;
  }

  function buildGuiasSyncPayload() {
    ensureGuidesSession();
    const identity = state.identity || getIdentity() || {};
    const fecha = state.session.fecha || todayISO();
    // Nombre/DNI siempre desde el carnet QR (como en Grupo de Cosecha)
    const supervisorDni = String(
      identity.dni || state.session.supervisorDni || ""
    ).replace(/\D/g, "");
    const supervisorNombre = String(
      identityFullName(identity) ||
        identity.nombre ||
        state.session.supervisorNombre ||
        ""
    )
      .trim()
      .toUpperCase();
    if (supervisorDni) state.session.supervisorDni = supervisorDni;
    if (supervisorNombre) state.session.supervisorNombre = supervisorNombre;
    const grupoLic = currentGuidesLic();
    // Solo guías con dato real (no tarjetas vacías)
    const guias = (state.guias || [])
      .map((g) => {
        const fundoG = normalizeFundo(g.fundo);
        const cat = rowForGuiaLote(g, fundoG);
        return {
          id: g.id,
          numeroGuia: formatNumeroGuiaInput(g.numeroGuia),
          fundo: fundoG,
          lote: g.lote,
          modulo: g.modulo || cat?.modulo || "",
          turno: g.turno || cat?.turno || "",
          variedad: String(g.variedad || cat?.variedad || "").trim(),
          jarras: num(g.jarras),
          jabas: num(g.jabas),
        };
      })
      .filter(
        (g) =>
          normalizeNumeroGuia(g.numeroGuia) ||
          String(g.lote || "").trim() ||
          g.jarras > 0 ||
          g.jabas > 0
      );
    const fundo =
      displayFundosSheet(guias) ||
      normalizeFundo(state.session.fundo) ||
      FUNDO_DEFAULT;
    state.session.fundo =
      guidesFundosList(guias).length === 1
        ? normalizeFundo(fundo) || FUNDO_DEFAULT
        : FUNDO_DEFAULT;
    const cantidadGuias = countGuiasNumeros(guias);
    const t0 = guias.reduce(
      (acc, g) => {
        acc.jarras += num(g.jarras);
        acc.jabas += num(g.jabas);
        return acc;
      },
      { jarras: 0, jabas: 0 }
    );
    t0.guias = cantidadGuias > 0 ? cantidadGuias : guias.length;
    t0.cantidadGuias = t0.guias;
    const ajusteJarras = currentGuidesAjuste();
    const descarteJarras = currentGuidesDescarteJarras();
    const descarteJabas = currentGuidesDescarteJabas();
    const descarteLote = currentGuidesDescarteLote();
    const descartePack = buildGuidesDescarteSheetPack();
    const descarteItems = descartePack.descarteItems;
    const descarteLotes = descartePack.descarteLotes;
    const descarteJabasDistribucion = descartePack.descarteJabasDistribucion;
    const id = guiasCloudQueueId(fecha, supervisorDni, fundo);
    const savedAt = new Date().toISOString();
    return {
      id,
      /** Identifica este envío (anti doble-POST); distinto si vuelve a guardar */
      sendId: `${id}|${savedAt}|${t0.jarras}|${t0.jabas}|${t0.guias}|${ajusteJarras}|${descarteJarras}|${descarteJabas}|${descarteItems.length}|${descarteLotes}`,
      savedAt,
      horaGuardado: savedAt,
      fecha,
      fundo,
      grupoLic,
      ajusteJarras,
      descarteJarras,
      descarteJabas,
      descarteLote,
      descarteLotes,
      descarteJabasDistribucion,
      descarteItems,
      securityCode: supervisorDni,
      supervisorDni,
      supervisorNombre,
      operator: {
        dni: supervisorDni,
        nombre: supervisorNombre,
      },
      session: {
        fecha,
        fundo,
        grupoLic,
        ajusteJarras,
        descarteJarras,
        descarteJabas,
        descarteLote,
        descarteLotes,
        descarteJabasDistribucion,
        descarteItems,
        supervisorDni,
        supervisorNombre,
      },
      guias,
      totals: {
        guias: t0.guias,
        cantidadGuias: t0.cantidadGuias,
        jarras: t0.jarras,
        jabas: t0.jabas,
        ajusteJarras,
        descarteJarras,
        descarteJabas,
        descarteLote,
        descarteLotes,
        descarteJabasDistribucion,
      },
    };
  }

  /** Huella del contenido (sin timestamps) para no encolar el mismo lote dos veces. */
  function guiasContentFingerprint_(payload) {
    try {
      const guias = (payload?.guias || []).map((g) => [
        normalizeNumeroGuia(g.numeroGuia),
        normalizeFundo(g.fundo),
        String(g.lote || "").trim(),
        num(g.jarras),
        num(g.jabas),
      ]);
      return JSON.stringify({
        dni: String(payload?.supervisorDni || "").replace(/\D/g, ""),
        fecha: String(payload?.fecha || "").slice(0, 10),
        lic: String(payload?.grupoLic || ""),
        ajuste: num(payload?.ajusteJarras),
        descarte: num(payload?.descarteJabas),
        descarteItems: payload?.descarteItems || [],
        guias,
      });
    } catch {
      return "";
    }
  }

  /** Encola cada guardado por separado (no pisa otro pendiente). */
  function queueGuiasForCloud(payload) {
    if (!payload?.id) return false;
    const sendId = guiasSendIdFromPayload(payload);
    if (sendId && isGuiasSendAcknowledged(sendId)) return "ack";
    const fp = guiasContentFingerprint_(payload);
    if (fp) {
      const pending = loadCloudDataQueue().some((item) => {
        if (!isGuiasCloudAction(item.action)) return false;
        return guiasContentFingerprint_(item.data) === fp;
      });
      if (pending) return "dup";
    }
    enqueueCloudData(
      "registrarGuias",
      payload,
      payload.sendId || payload.id
    );
    registerBackgroundSync_();
    return "queued";
  }

  /**
   * Guarda guías en el celular y las encola para la nube.
   * Nunca depende de internet: sin red queda pendiente y se sube al reconectar.
   * @returns {null | {payload:object, queueStatus:string}}
   */
  function persistAndQueueGuias() {
    saveStore();
    const payload = buildGuiasSyncPayload();
    if (!payload.supervisorDni || !payload.supervisorNombre) {
      return { payload: null, error: "supervisor" };
    }
    if (!payload.guias?.length) {
      return { payload: null, error: "empty" };
    }
    const queueStatus = queueGuiasForCloud(payload);
    updateNetworkUI();
    return { payload, queueStatus };
  }

  function flushGuiasInBackground() {
    ensureNotifyPermission().catch(() => {});
    flushCloudDataQueue()
      .then((result) => {
        const guiasPending = loadCloudDataQueue().filter((item) =>
          isGuiasCloudAction(item.action)
        ).length;
        // flushCloudDataQueue ya notifica si quedaron 0 pendientes.
        if ((result?.sent || 0) > 0 && getPage() === "vinculo") {
          refreshVinGuiasFeed({ force: true }).catch(() => {});
        } else if (guiasPending > 0 && navigator.onLine) {
          const stuck = loadCloudDataQueue().some(
            (item) =>
              isGuiasCloudAction(item.action) &&
              (item.attempts || 0) >= MAX_CLOUD_QUEUE_ATTEMPTS
          );
          notifyUser(
            "Q Berries · Pendiente",
            stuck
              ? "Guías con error · revise internet y guarde de nuevo"
              : "Guías pendientes · se reintentará solo",
            { tag: "qb-guias-pending" }
          );
        } else if (!navigator.onLine) {
          notifyUser(
            "Q Berries · Offline",
            "Sin internet · guías pendientes de subir",
            { tag: "qb-guias-offline" }
          );
        }
      })
      .catch(() => {
        notifyUser(
          "Q Berries · Pendiente",
          "No se pudo subir guías · quedan pendientes",
          { tag: "qb-guias-pending" }
        );
      });
  }

  function saveGuidesSummary(e) {
    e?.preventDefault?.();
    e?.stopPropagation?.();
    if (!requireQrLogin()) return;
    if (state.savingGuias) {
      toast("Espere · ya se está guardando");
      return;
    }
    syncGuidesFromDom();
    if (!state.guias.length) {
      toast("No hay guías para guardar");
      return;
    }
    if (!validateGuidesSelectsBeforeSave()) return;

    // Solo guardar (celular + nube). NO descarga Excel.
    state.savingGuias = true;
    ["#btnSaveGuidesSummary", "#btnCancelGuidesSummary", "#btnCloseGuidesSummary"].forEach(
      (sel) => {
        const el = $(sel);
        if (el) el.disabled = true;
      }
    );
    clearTimeout(state.guiasSaveUnlockTimer);
    // Failsafe: nunca dejar Guardar muerto (cambio de pestaña / error raro)
    state.guiasSaveUnlockTimer = setTimeout(unlockGuiasSaveUi_, 10000);

    try {
      const result = persistAndQueueGuias();
      const payload = result?.payload;
      if (!payload) {
        unlockGuiasSaveUi_();
        toast(
          result?.error === "empty"
            ? "Complete al menos una guía con datos"
            : "Falta supervisor para guardar"
        );
        return;
      }

      if (result.queueStatus === "dup") {
        // Ya estaba en cola: limpiar pantalla igual, sin segundo POST
        toast("Ya estaba pendiente de subir · no se duplicó");
      } else if (result.queueStatus === "ack") {
        toast("Este registro ya se subió antes");
      }

      pushGuiasHistory(payload);
      saveStore();

      // Tras guardar: limpiar inputs / guías de pantalla (sesión del supervisor se mantiene)
      state.guias = [emptyGuia()];
      state.expandedGuiaId = state.guias[0].id;
      // Pedir LIC de nuevo en el próximo registro
      state.session.grupoLic = "";
      clearGuidesExtrasAfterSave();
      renderGuidesLicLabel();
      saveStore();

      closeGuidesSummary();
      renderCards();
      updateKpis();
      updateMeta();
      updateNetworkUI();

      if (result.queueStatus === "queued") {
        if (!navigator.onLine) {
          toast("Guardado · pantalla limpia · pendiente de subir");
        } else {
          toast("Guardado · pantalla limpia · subiendo…");
        }
        flushGuiasInBackground();
      }
    } catch {
      toast("No se pudo guardar · intente de nuevo");
    } finally {
      // Evita doble toque; libera candado (consulta DOM actual, no nodos viejos)
      clearTimeout(state.guiasSaveUnlockTimer);
      state.guiasSaveUnlockTimer = setTimeout(unlockGuiasSaveUi_, 700);
    }
  }

  function formatGuiaLoteSummary(guia) {
    const loteNum = String(guia?.lote || "")
      .replace(/^Q/i, "")
      .trim();
    if (!loteNum) return "—";
    const modRaw = String(guia?.modulo || "").trim().toUpperCase();
    const modulo = modRaw ? (modRaw.startsWith("M") ? modRaw : `M${modRaw}`) : "";
    const turno = String(guia?.turno || "").replace(/^T/i, "").trim();
    const parts = [`LT${loteNum}`];
    if (modulo) parts.push(modulo);
    if (turno) parts.push(`T${turno}`);
    return parts.join("-");
  }

  function renderGuidesSummaryCard() {
    const card = $("#guidesSummaryCard");
    if (!card) return;
    const s = state.session;
    const t = totals();
    const fechaTxt = (s.fecha || todayISO()).split("-").reverse().join("/");
    const sup = s.supervisorNombre || "Supervisor";
    const rows = state.guias.filter(
      (g) =>
        normalizeNumeroGuia(g.numeroGuia) ||
        g.lote ||
        num(g.jarras) ||
        num(g.jabas)
    );
    const fundosTxt = displayFundosSummary(rows) || "—";
    const descarteJarras = currentGuidesDescarteJarras();
    const descarteJabas = currentGuidesDescarteJabas();
    const descarteItems = currentGuidesDescarteItems();
    const descarteLote =
      descarteItems.length > 1
        ? `${descarteItems.length} lotes`
        : descarteItems[0]?.lote || currentGuidesDescarteLote();
    const tableRows = rows.length
      ? rows
          .map((g, idx) => {
            const numTxt = formatNumeroGuiaInput(g.numeroGuia) || "—";
            const loteTxt = formatGuiaLoteSummary(g);
            const fundoTxt = displayFundoCompact(g.fundo) || "—";
            return `
            <tr>
              <td class="gs-td-idx">${idx + 1}</td>
              <td class="gs-td-num">${escapeHtml(numTxt)}</td>
              <td class="gs-td-fundo">${escapeHtml(fundoTxt)}</td>
              <td class="gs-td-lote"><strong>${escapeHtml(loteTxt)}</strong></td>
              <td class="gs-td-qty">${fmt(num(g.jarras))}</td>
              <td class="gs-td-qty">${fmt(num(g.jabas))}</td>
            </tr>`;
          })
          .join("")
      : `<tr><td class="gs-empty" colspan="6">Sin guías registradas</td></tr>`;
    card.innerHTML = `
      <div class="gs-paper">
        <div class="gs-paper-head">
          <img src="/assets/logo-qberries.png" alt="" />
          <div>
            <small>REGISTRO DE GUÍA INTERNA DE COSECHA</small>
            <h3>Q Berries · ${escapeHtml(fundosTxt)}</h3>
          </div>
        </div>
        <div class="gs-paper-meta">
          <div class="gs-meta-fecha"><small>FECHA</small><strong>${fechaTxt}</strong></div>
          <div class="gs-meta-fundo"><small>FUNDO</small><strong>${escapeHtml(fundosTxt)}</strong></div>
          <div class="gs-meta-lic"><small>LIC</small><strong>${escapeHtml(
            displayGuidesLic_(state.session.grupoLic) || "—"
          )}</strong></div>
          <div class="gs-meta-sup"><small>SUPERVISOR</small><strong title="${escapeHtml(sup)}">${escapeHtml(sup)}</strong></div>
        </div>
        <div class="gs-table-wrap">
          <table class="gs-table">
            <thead>
              <tr>
                <th>#</th>
                <th>N° Guía</th>
                <th>Fundo</th>
                <th>Lote</th>
                <th>Jarras</th>
                <th>Jabas</th>
              </tr>
            </thead>
            <tbody>${tableRows}</tbody>
          </table>
        </div>
        <footer class="gs-paper-total">
          <span>TOTAL · ${rows.length} guía${rows.length === 1 ? "" : "s"}</span>
          <strong>${fmt(t.jarras)} jarras · ${fmt(t.jabas)} jabas</strong>
        </footer>
        ${
          descarteJabas > 0 || descarteItems.length
            ? `<div class="gs-paper-descarte">
          <span>DESCARTE / DESHIDRATADO${descarteLote ? ` · ${escapeHtml(descarteLote)}` : ""}</span>
          <strong>${fmt(descarteJabas)} jabas</strong>
          ${
            descarteItems.length > 1
              ? `<small>${descarteItems
                  .map((it) => `Lote ${escapeHtml(it.lote || "—")}: ${fmt(it.jabas)} jb`)
                  .join(" · ")}</small>`
              : ""
          }
        </div>`
            : ""
        }
      </div>`;
  }

  function onTabbarClick(tab) {
    if (navigationLocked) return;
    cancelRegistroRedirect();

    if (tab === "guias") {
      openGuidesSheet();
      return;
    }
    closeGuidesSheet();

    // Misma pestaña: no redirigir (salvo scroll suave / sheets).
    if (tab === "perfil") {
      openProfileModal();
      refreshTopnav();
      return;
    }
    if (tab === "ayuda") {
      openAyuda();
      return;
    }
    if (tab === "excel") {
      if ($("#historySheet")) {
        openHarvestHistory();
        return;
      }
      persistDraftBeforeNav();
      beginNavigation("/registro/index.html?tab=excel", false, { tabSwitch: true });
      return;
    }
    if (tab === "registro" && getPage() === "registro") {
      applyGuidesPanel(false);
      $("#conteoPanel")?.scrollTo?.({ top: 0, behavior: "smooth" });
      $(".harvest-scroll")?.scrollTo?.({ top: 0, behavior: "smooth" });
      refreshTopnav();
      return;
    }
    if (tab === "vincular" && getPage() === "vinculo") {
      refreshTopnav();
      return;
    }

    const id = state.identity || getIdentity();
    if (!id?.dni || !hasQrLogin()) {
      toast("Inicie sesión para continuar");
      if (getPage() !== "scan") goTo("scan");
      return;
    }

    // El borrador se guarda en localStorage (síncrono): al terminar esta línea
    // ya está en disco, así que se navega en el mismo instante del toque.
    persistDraftBeforeNav();

    if (tab === "vincular") {
      goTo("vinculo");
      return;
    }
    if (tab === "registro") {
      goTo("registro");
      return;
    }
    if (tab === "agregar") {
      if (getPage() !== "registro") {
        beginNavigation("/registro/index.html?tab=agregar", false, { tabSwitch: true });
        return;
      }
      const input = $("#harvestWorkerDni");
      // Enfocar y dejar que el ajuste de teclado centre el campo una sola vez.
      input?.focus();
    }
  }

  function openRequestedTab() {
    let tab = "";
    try {
      tab = new URLSearchParams(location.search).get("tab") || "";
    } catch {
      return;
    }
    if (tab !== "agregar" && tab !== "excel" && tab !== "guias") return;
    try {
      const clean =
        getPage() === "registro"
          ? "/registro/index.html"
            : location.pathname;
      history.replaceState(null, "", clean);
    } catch {
      /* ignore */
    }
    if (tab === "guias") {
      openGuidesSheet();
      return;
    }
    if (tab === "excel" && $("#historySheet")) {
      openHarvestHistory();
      return;
    }
    if (getPage() === "registro") onTabbarClick(tab);
  }

  function loadHarvestHistory() {
    let list = [];
    try {
      const parsed = JSON.parse(
        localStorage.getItem(HARVEST_HISTORY_KEY) || "[]"
      );
      list = Array.isArray(parsed) ? parsed : [];
    } catch {
      list = [];
    }
    const minTime = Date.now() - HISTORY_TTL_MS;
    const fresh = list
      .filter((item) => Date.parse(item?.savedAt || 0) >= minTime)
      .sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt))
      .slice(0, 50);
    try {
      localStorage.setItem(HARVEST_HISTORY_KEY, JSON.stringify(fresh));
    } catch {
      /* almacenamiento lleno: conservar lo que ya existe */
    }
    return fresh;
  }

  function makeHarvestSnapshot() {
    syncCurrentHarvestDraft();
    const id = state.identity || getIdentity() || {};
    const h = state.harvest;
    const tipo = normalizeHarvestType(h.tipo);
    const loteKey = harvestDayTypeKey({
      fecha: h.fecha || todayISO(),
      tipo,
      lote: h.lote,
      codLote: h.codLote,
      supervisorDni: id.dni || "",
    });
    const existing = todayTipoHarvestSnapshots(tipo).find(
      (snap) => harvestDayTypeKey(snap) === loteKey
    );
    const prev = state.previewDraftByType?.[tipo];
    const prevMatchesLote =
      prev &&
      harvestLoteDraftKey(prev.lote, prev.codLote) ===
        harvestLoteDraftKey(h.lote, h.codLote);
    return {
      id: existing?.id || (prevMatchesLote ? prev.id : null) || uid(),
      savedAt: new Date().toISOString(),
      fecha: h.fecha || todayISO(),
      tipo,
      lote: h.lote || "",
      codLote: h.codLote || "",
      modulo: h.modulo || "",
      turno: h.turno || "",
      variedad: h.variedad || "",
      supervisor: id.nombre || "SUPERVISOR",
      supervisorDni: id.dni || "",
      workers: (h.workers || []).map((w) => ({
        dni: w.dni,
        nombre: w.nombre,
        manana: num(w.manana),
        tarde: num(w.tarde),
      })),
    };
  }

  function harvestLoteSliceWorkerTotal(slice) {
    return (slice?.workers || []).reduce(
      (sum, w) => sum + num(w.manana) + num(w.tarde),
      0
    );
  }

  /** Lote con trabajadores y jarras > 0 — listo para Excel aunque no esté finalizado. */
  function harvestLoteSliceHasExportData(slice) {
    if (!slice || typeof slice !== "object") return false;
    const lote = String(slice.lote || slice.codLote || "").trim();
    if (!lote) return false;
    const workers = (slice.workers || []).filter((w) => {
      if (!w || typeof w !== "object") return false;
      const hasDni = String(w.dni || "").replace(/\D/g, "").length > 0;
      const hasName = String(w.nombre || "").trim().length > 0;
      return hasDni || hasName;
    });
    if (!workers.length) return false;
    return harvestLoteSliceWorkerTotal(slice) > 0;
  }

  /** ¿El borrador de un tipo tiene datos exportables? Incluye lotes en caché local. */
  function harvestDraftHasData(draft) {
    if (!draft || typeof draft !== "object") return false;
    const slices = [cloneHarvestLoteSlice(draft)];
    const loteDrafts =
      draft.loteDrafts && typeof draft.loteDrafts === "object"
        ? draft.loteDrafts
        : {};
    Object.values(loteDrafts).forEach((slice) => {
      slices.push(cloneHarvestLoteSlice(slice));
    });
    return slices.some(harvestLoteSliceHasExportData);
  }

  function harvestTypeDraftSlices(tipo) {
    syncCurrentHarvestDraft();
    const bucket = harvestTypeBucket(tipo);
    const map = new Map();
    const current = cloneHarvestLoteSlice(bucket);
    const currentKey = harvestLoteDraftKey(current.lote, current.codLote);
    if (currentKey) map.set(currentKey, current);
    const loteDrafts =
      bucket.loteDrafts && typeof bucket.loteDrafts === "object"
        ? bucket.loteDrafts
        : {};
    Object.entries(loteDrafts).forEach(([key, slice]) => {
      const draftKey = String(key || "").trim().toUpperCase();
      if (!draftKey) return;
      map.set(draftKey, cloneHarvestLoteSlice(slice));
    });
    return Array.from(map.values());
  }

  function snapshotFromHarvestSlice(tipo, slice) {
    if (!harvestLoteSliceHasExportData(slice)) return null;
    const key = normalizeHarvestType(tipo);
    const id = state.identity || getIdentity() || {};
    const fecha = state.harvest.fecha || todayISO();
    const loteKey = harvestDayTypeKey({
      fecha,
      tipo: key,
      lote: slice.lote,
      codLote: slice.codLote,
      supervisorDni: id.dni || "",
    });
    const existing = todayTipoHarvestSnapshots(key).find(
      (snap) => harvestDayTypeKey(snap) === loteKey
    );
    return {
      id: existing?.id || uid(),
      savedAt: existing?.savedAt || new Date().toISOString(),
      fecha,
      tipo: key,
      lote: slice.lote || "",
      codLote: slice.codLote || "",
      modulo: slice.modulo || "",
      turno: slice.turno || "",
      variedad: slice.variedad || "",
      supervisor: id.nombre || "SUPERVISOR",
      supervisorDni: id.dni || "",
      workers: (slice.workers || []).map((w) => ({
        dni: w.dni,
        nombre: w.nombre,
        manana: num(w.manana),
        tarde: num(w.tarde),
      })),
    };
  }

  function collectTipoDraftSnapshots(tipo) {
    return harvestTypeDraftSlices(tipo)
      .map((slice) => snapshotFromHarvestSlice(tipo, slice))
      .filter(Boolean);
  }

  /**
   * Snapshot desde la caché local de un tipo (Suma/Resta/Descarte)
   * sin perder lo ingresado al cambiar de pestaña o abrir el modal.
   */
  function snapshotFromTypeDraft(tipo) {
    const drafts = collectTipoDraftSnapshots(tipo);
    if (!drafts.length) return null;
    syncCurrentHarvestDraft();
    const bucket = harvestTypeBucket(normalizeHarvestType(tipo));
    const activeKey = harvestLoteDraftKey(bucket.lote, bucket.codLote);
    const snapshot =
      drafts.find(
        (item) => harvestLoteDraftKey(item.lote, item.codLote) === activeKey
      ) || drafts[drafts.length - 1];
    if (!state.previewDraftByType || typeof state.previewDraftByType !== "object") {
      state.previewDraftByType = {};
    }
    state.previewDraftByType[normalizeHarvestType(tipo)] = snapshot;
    return snapshot;
  }

  function rememberPreviewDraft(snapshot) {
    if (!snapshot) return;
    const key = normalizeHarvestType(snapshot.tipo);
    if (!state.previewDraftByType || typeof state.previewDraftByType !== "object") {
      state.previewDraftByType = {};
    }
    state.previewDraftByType[key] = snapshot;
    state.previewDraftSnapshot = snapshot;
  }

  function snapshotTotal(snapshot) {
    return (snapshot?.workers || []).reduce(
      (sum, w) => sum + num(w.manana) + num(w.tarde),
      0
    );
  }

  function buildHarvestSyncPayload(snapshot) {
    const loteCode = harvestLoteCode(snapshot);
    return {
      localId: snapshot.id,
      id: snapshot.id,
      fecha: snapshot.fecha || todayISO(),
      horaGuardado: snapshot.savedAt || new Date().toISOString(),
      tipo: harvestTypeLabel(snapshot.tipo).toUpperCase(),
      observacion: harvestTypeObservacion(snapshot.tipo),
      totalGeneral: snapshotTotal(snapshot),
      lote: loteCode,
      codLote: snapshot.codLote || "",
      variedad: snapshot.variedad || "",
      supervisorDni: String(snapshot.supervisorDni || "").replace(/\D/g, ""),
      supervisorNombre: String(snapshot.supervisor || "").trim().toUpperCase(),
      workers: (snapshot.workers || []).map((worker) => ({
        dni: String(worker.dni || "").replace(/\D/g, ""),
        nombre: String(worker.nombre || "").trim().toUpperCase(),
        manana: num(worker.manana),
        tarde: num(worker.tarde),
        total: num(worker.manana) + num(worker.tarde),
        lote: loteCode,
        codLote: snapshot.codLote || "",
      })),
    };
  }

  /** Varios lotes del mismo tipo → un solo envío a DATA-MANUAL + detalle por lote. */
  function buildCombinedHarvestSyncPayload(snapshots) {
    const list = (snapshots || []).filter(Boolean);
    if (!list.length) return null;
    if (list.length === 1) return buildHarvestSyncPayload(list[0]);

    const tipo = normalizeHarvestType(list[0].tipo);
    const anchor = buildCombinedExportAnchor(tipo, list);
    const lotes = [];
    const workers = [];

    list.forEach((snap) => {
      const loteCode = harvestLoteCode(snap);
      if (loteCode && !lotes.includes(loteCode)) lotes.push(loteCode);
      (snap.workers || []).forEach((worker) => {
        workers.push({
          dni: String(worker.dni || "").replace(/\D/g, ""),
          nombre: String(worker.nombre || "").trim().toUpperCase(),
          manana: num(worker.manana),
          tarde: num(worker.tarde),
          total: num(worker.manana) + num(worker.tarde),
          lote: loteCode,
          codLote: snap.codLote || "",
        });
      });
    });

    const first = list[0];
    return {
      localId: anchor.id,
      id: anchor.id,
      fecha: first.fecha || todayISO(),
      horaGuardado: new Date().toISOString(),
      tipo: harvestTypeLabel(tipo).toUpperCase(),
      observacion: harvestTypeObservacion(tipo),
      totalGeneral: list.reduce((sum, snap) => sum + snapshotTotal(snap), 0),
      lote: lotes.join(", "),
      codLote: "",
      lotes,
      variedad: first.variedad || "",
      supervisorDni: String(first.supervisorDni || "").replace(/\D/g, ""),
      supervisorNombre: String(first.supervisor || "").trim().toUpperCase(),
      combined: true,
      workers,
    };
  }

  function removeHarvestCloudQueueItems(ids) {
    const idSet = new Set((ids || []).map((id) => String(id)));
    if (!idSet.size) return;
    const next = loadCloudDataQueue().filter((item) => {
      if (item.action !== "registrarCosecha") return true;
      const itemId = String(item.id || item.data?.id || item.data?.localId || "");
      return !idSet.has(itemId);
    });
    saveCloudDataQueue(next);
  }

  function enqueueHarvestCloudSync(snapshots) {
    const list = (snapshots || []).filter(Boolean);
    if (!list.length) return;
    removeHarvestCloudQueueItems(list.map((snap) => snap.id));
    if (list.length > 1) {
      const payload = buildCombinedHarvestSyncPayload(list);
      if (payload) enqueueCloudData("registrarCosecha", payload, payload.id);
      return;
    }
    enqueueCloudData(
      "registrarCosecha",
      buildHarvestSyncPayload(list[0]),
      list[0].id
    );
  }

  function harvestLoteCode(snapshot) {
    const loteNum = String(snapshot?.lote || "")
      .replace(/^Q/i, "")
      .trim();
    const turno = String(snapshot?.turno || "").replace(/^T/i, "").trim();
    const modulo = String(snapshot?.modulo || "").trim().toUpperCase();
    if (!loteNum) return snapshot?.codLote || "";
    const parts = [`LT${loteNum}`];
    if (turno) parts.push(`T${turno}`);
    if (modulo) parts.push(modulo.startsWith("M") ? modulo : `M${modulo}`);
    return parts.join("-");
  }

  function snapshotHasExportData(snapshot) {
    if (!snapshot || typeof snapshot !== "object") return false;
    const workers = (snapshot.workers || []).filter((w) => {
      const dni = String(w?.dni || "").replace(/\D/g, "");
      const nombre = String(w?.nombre || "").trim();
      return dni.length > 0 || nombre.length > 0;
    });
    if (!workers.length) return false;
    return snapshotTotal(snapshot) > 0;
  }

  function snapshotWorkerDnis(snapshot) {
    return new Set(
      (snapshot?.workers || [])
        .map((w) => String(w?.dni || "").replace(/\D/g, ""))
        .filter((dni) => dni.length === 8)
    );
  }

  /**
   * Quita un lote erróneo de finalizados, historial y borradores.
   * skipSave: no llamar saveHarvest aquí (evita pisar un cambio de lote en curso).
   */
  function purgeHarvestLoteRecord(tipo, loteKey, opts = {}) {
    if (!loteKey) return false;
    const tipoKey = normalizeHarvestType(tipo);
    const skipSave = !!opts.skipSave;
    let changed = false;

    const nextFinished = loadFinishedHarvestLotes().filter((item) => {
      if (normalizeHarvestType(item.tipo) !== tipoKey) return true;
      if (item.fecha !== todayISO()) return true;
      if (!harvestLoteMatchesKey(item, loteKey)) return true;
      changed = true;
      return false;
    });
    if (changed) saveFinishedHarvestLotes(nextFinished);

    const history = loadHarvestHistory();
    const nextHistory = history.filter((item) => {
      if (normalizeHarvestType(item.tipo) !== tipoKey) return true;
      if (item.fecha !== todayISO()) return true;
      if (!harvestLoteMatchesKey(item, loteKey)) return true;
      changed = true;
      return false;
    });
    if (nextHistory.length !== history.length) {
      try {
        localStorage.setItem(HARVEST_HISTORY_KEY, JSON.stringify(nextHistory));
      } catch {
        /* ignore */
      }
    }

    const bucket = harvestTypeBucket(tipoKey);
    const draftKey = String(loteKey || "").trim().toUpperCase();
    if (draftKey && bucket.loteDrafts?.[draftKey]) {
      delete bucket.loteDrafts[draftKey];
      changed = true;
    }
    // También limpia clave legada solo-número (ej. "75") si venía de borradores viejos.
    const loteOnly = String(opts.loteOnly || "").trim().toUpperCase();
    if (loteOnly && loteOnly !== draftKey && bucket.loteDrafts?.[loteOnly]) {
      delete bucket.loteDrafts[loteOnly];
      changed = true;
    }
    if (changed && !skipSave) saveHarvest();
    return changed;
  }

  /** Lote de prueba/corrección: mismo personal ya está en otro lote activo. */
  function isMistakeHarvestSnapshot(snapshot, others) {
    if (!snapshot || isSnapshotFinished(snapshot)) return false;
    const loteKey = harvestLoteDraftKey(snapshot.lote, snapshot.codLote);
    const dnis = snapshotWorkerDnis(snapshot);
    if (!dnis.size) return true;
    return (others || []).some((other) => {
      const otherKey = harvestLoteDraftKey(other.lote, other.codLote);
      if (!otherKey || otherKey === loteKey) return false;
      if (!snapshotHasExportData(other)) return false;
      const otherDnis = snapshotWorkerDnis(other);
      if (!otherDnis.size) return false;
      for (const dni of dnis) {
        if (!otherDnis.has(dni)) return false;
      }
      return otherDnis.size >= dnis.size;
    });
  }

  function pruneHarvestDraftDuplicates(tipo) {
    const key = normalizeHarvestType(tipo);
    const bucket = harvestTypeBucket(key);
    const finishedKeys = new Set(
      todayFinishedHarvestLotes(key).map((snap) =>
        harvestLoteDraftKey(snap.lote, snap.codLote)
      )
    );
    const loteDrafts = cloneLoteDraftsMap(bucket.loteDrafts);
    let changed = false;
    Object.keys(loteDrafts).forEach((draftKey) => {
      if (finishedKeys.has(draftKey)) {
        delete loteDrafts[draftKey];
        changed = true;
      }
    });
    if (changed) {
      bucket.loteDrafts = loteDrafts;
      saveHarvest();
    }
  }

  function harvestLoteSortKey(snapshot) {
    const n = parseInt(String(snapshot?.lote || "").replace(/\D/g, ""), 10);
    return Number.isFinite(n) ? n : 9999;
  }

  /** Todos los lotes del tipo del día (finalizados + en curso + historial válido). */
  function collectTipoHarvestDaySnapshots(tipo, { includeSent = true } = {}) {
    const key = normalizeHarvestType(tipo);
    syncCurrentHarvestDraft();
    pruneHarvestDraftDuplicates(key);
    const map = new Map();

    todayFinishedHarvestLotes(key).forEach((snap) => {
      if (!snapshotHasExportData(snap)) return;
      map.set(harvestDayTypeKey(snap), snap);
    });

    collectTipoDraftSnapshots(key).forEach((draft) => {
      const draftKey = harvestDayTypeKey(draft);
      const existing = map.get(draftKey);
      if (!existing) {
        map.set(draftKey, draft);
        return;
      }
      if (isSnapshotFinished(existing)) return;
      map.set(draftKey, draft);
    });

    const active = Array.from(map.values());
    todayHarvestSnapshots(key).forEach((snap) => {
      if (!snapshotHasExportData(snap)) return;
      const snapKey = harvestDayTypeKey(snap);
      if (map.has(snapKey)) return;
      if (isMistakeHarvestSnapshot(snap, active)) {
        purgeHarvestLoteRecord(
          key,
          harvestLoteDraftKey(snap.lote, snap.codLote)
        );
        return;
      }
      map.set(snapKey, snap);
      active.push(snap);
    });

    return Array.from(map.values())
      .filter(snapshotHasExportData)
      .filter((snap) => includeSent || !isHarvestSnapshotSent(snap))
      .sort((a, b) => harvestLoteSortKey(a) - harvestLoteSortKey(b));
  }

  /** Lotes del tipo para un solo Excel (sin los ya enviados a Drive). */
  function collectTipoExportSnapshots(tipo) {
    return collectTipoHarvestDaySnapshots(tipo, { includeSent: false });
  }

  /** Suma de jarras del tipo (todos los lotes), igual que “Total general” del preview. */
  function harvestTipoTotalJarras(tipo) {
    return collectTipoHarvestDaySnapshots(tipo).reduce(
      (sum, snap) => sum + snapshotTotal(snap),
      0
    );
  }

  function buildCombinedExportAnchor(tipo, snapshots) {
    const id = state.identity || getIdentity() || {};
    const fecha = snapshots[0]?.fecha || todayISO();
    const lotes = snapshots
      .map((snap) => String(snap.lote || snap.codLote || "").trim())
      .filter(Boolean);
    const workers = snapshots.reduce(
      (sum, snap) => sum + (snap.workers?.length || 0),
      0
    );
    return {
      id: `combined-${normalizeHarvestType(tipo)}-${fecha}-${lotes.join("-")}`,
      tipo: normalizeHarvestType(tipo),
      fecha,
      lote: lotes.length === 1 ? lotes[0] : `${lotes.length} lotes`,
      codLote: lotes.length === 1 ? snapshots[0]?.codLote || "" : "",
      modulo: "",
      turno: "",
      variedad: snapshots[0]?.variedad || "",
      supervisor:
        id.nombre || snapshots[0]?.supervisor || identityFullName() || "SUPERVISOR",
      supervisorDni: id.dni || snapshots[0]?.supervisorDni || "",
      workers: new Array(workers).fill(null),
      savedAt: snapshots[0]?.savedAt || new Date().toISOString(),
      combined: true,
      lotes,
    };
  }

  function harvestExcelDate(fecha) {
    const [y, m, d] = String(fecha || todayISO()).split("-");
    if (!y || !m || !d) return "";
    return `${Number(d)}/${m}/${y}`;
  }

  function harvestExcelRows(snapshot) {
    const lote = harvestLoteCode(snapshot);
    const observacion = harvestTypeObservacion(snapshot.tipo);
    const fecha = harvestExcelDate(snapshot.fecha);
    return (snapshot.workers || []).map((w, index) => ({
      DNI: w.dni,
      "NOMBRES Y APELLIDOS": w.nombre,
      "MAÑANA": num(w.manana),
      TARDE: num(w.tarde),
      "TOTAL-UNIDADES": num(w.manana) + num(w.tarde),
      LOTE: lote,
      VARIEDAD: snapshot.variedad || "",
      OBSERVACION: observacion,
      SUPERVISOR: index === 0 ? snapshot.supervisor || "" : "",
      FECHA: fecha,
    }));
  }

  function harvestExcelRowsForSnapshots(snapshots) {
    const list = (Array.isArray(snapshots) ? snapshots : [])
      .filter(snapshotHasExportData)
      .slice()
      .sort((a, b) => {
        const la = harvestLoteSortKey(a);
        const lb = harvestLoteSortKey(b);
        if (la !== lb) return la - lb;
        return harvestLoteCode(a).localeCompare(harvestLoteCode(b), "es");
      });
    return list.flatMap((snap) => harvestExcelRows(snap));
  }

  /** Misma lista que la vista previa del modal (incluye lotes ya enviados para descargar). */
  function resolveHarvestExportSnapshotList(snapshot, snapshots) {
    if (Array.isArray(snapshots) && snapshots.length) {
      return snapshots.filter(snapshotHasExportData);
    }
    if (state.activeExportSnapshots?.length && isExportPreviewOpen()) {
      return state.activeExportSnapshots.filter(snapshotHasExportData);
    }
    const tipo = normalizeHarvestType(
      snapshot?.tipo || state.activeExportSnapshot?.tipo || state.harvest.tipo
    );
    const pending = collectTipoExportSnapshots(tipo);
    if (pending.length) return pending;
    const map = new Map();
    todayTipoHarvestSnapshots(tipo).forEach((snap) => {
      if (!snapshotHasExportData(snap)) return;
      map.set(harvestDayTypeKey(snap), snap);
    });
    todayFinishedHarvestLotes(tipo).forEach((snap) => {
      if (!snapshotHasExportData(snap)) return;
      const key = harvestDayTypeKey(snap);
      if (!map.has(key)) map.set(key, snap);
    });
    return Array.from(map.values()).sort(
      (a, b) => harvestLoteSortKey(a) - harvestLoteSortKey(b)
    );
  }

  function buildHarvestExportBundle(snapshot, snapshots) {
    const list = resolveHarvestExportSnapshotList(snapshot, snapshots);
    if (!list.length) return null;
    const tipo = normalizeHarvestType(list[0].tipo);
    const anchor =
      list.length > 1 ? buildCombinedExportAnchor(tipo, list) : list[0];
    return { anchor, list };
  }

  function renderHarvestExcelRowHtml(row) {
    return `<tr>
            <td>${escapeHtml(row.DNI)}</td>
            <td>${escapeHtml(row["NOMBRES Y APELLIDOS"])}</td>
            <td>${fmt(row["MAÑANA"])}</td>
            <td>${fmt(row.TARDE)}</td>
            <td>${fmt(row["TOTAL-UNIDADES"])}</td>
            <td>${escapeHtml(row.LOTE)}</td>
            <td>${escapeHtml(row.VARIEDAD)}</td>
            <td>${escapeHtml(row.OBSERVACION)}</td>
            <td>${escapeHtml(row.SUPERVISOR)}</td>
            <td>${escapeHtml(row.FECHA)}</td>
          </tr>`;
  }

  /** Primer nombre + apellido paterno (catálogo: APELLIDOS NOMBRES). */
  function filePersonName(full) {
    const parts = String(full || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^A-Za-z0-9 ]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .toUpperCase()
      .split(" ")
      .filter(Boolean);
    if (!parts.length) return "SUPERVISOR";
    if (parts.length === 1) return parts[0];
    if (parts.length === 2) return `${parts[1]} ${parts[0]}`;
    return `${parts[2]} ${parts[0]}`;
  }

  /** Nombre: primer nombre y apellido · tipo · día-mes */
  function harvestFileName(snapshot) {
    const supervisor = filePersonName(
      snapshot.supervisor || identityFullName() || "SUPERVISOR"
    );
    const [y, m, d] = String(snapshot.fecha || todayISO()).split("-");
    const diaMes = m && d ? `${d}-${m}` : todayISO().slice(5).split("-").reverse().join("-");
    const tipo = harvestTypeShort(snapshot.tipo)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^A-Za-z0-9]+/g, "")
      .trim();
    return `${supervisor} ${tipo || "Suma"} ${diaMes}.xlsx`;
  }

  function buildHarvestWorkbook(snapshot, snapshots) {
    if (typeof XLSX === "undefined") throw new Error("xlsx-unavailable");
    const bundle = buildHarvestExportBundle(snapshot, snapshots);
    if (!bundle) throw new Error("no-rows");
    const rows = harvestExcelRowsForSnapshots(bundle.list);
    const ws = XLSX.utils.json_to_sheet(rows);
    ws["!cols"] = [
      { wch: 13 },
      { wch: 32 },
      { wch: 11 },
      { wch: 11 },
      { wch: 19 },
      { wch: 18 },
      { wch: 18 },
      { wch: 22 },
      { wch: 26 },
      { wch: 12 },
    ];
    if (rows.length) ws["!autofilter"] = { ref: `A1:J${rows.length + 1}` };
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Registro");
    return wb;
  }

  const XLSX_SHARE_MIME =
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

  /** Nombre seguro para Web Share / WhatsApp (ASCII, .xlsx). */
  function safeXlsxShareName(raw) {
    let name = String(raw || "cosecha.xlsx")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^A-Za-z0-9._ -]+/g, "_")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 80);
    if (!name.toLowerCase().endsWith(".xlsx")) name = `${name || "cosecha"}.xlsx`;
    return name;
  }

  /**
   * Crea un File real .xlsx (Uint8Array + MIME Office).
   * Crítico en Android Chrome: File([Uint8Array]) suele pasar canShare
   * mejor que File([Blob]).
   */
  function createXlsxFile(bytes, fileName) {
    const name = safeXlsxShareName(fileName);
    const data =
      bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
    if (!data.byteLength) return null;
    try {
      return new File([data], name, {
        type: XLSX_SHARE_MIME,
        lastModified: Date.now(),
      });
    } catch {
      try {
        const blob = new Blob([data], { type: XLSX_SHARE_MIME });
        return new File([blob], name, {
          type: XLSX_SHARE_MIME,
          lastModified: Date.now(),
        });
      } catch {
        return null;
      }
    }
  }

  function buildHarvestFile(snapshot) {
    const bundle =
      buildHarvestExportBundle(snapshot, state.activeExportSnapshots) ||
      refreshTipoExportBundle(snapshot);
    if (!bundle?.list?.length) return null;
    const wb = buildHarvestWorkbook(bundle.anchor, bundle.list);
    const bytes = XLSX.write(wb, { bookType: "xlsx", type: "array" });
    return createXlsxFile(bytes, harvestFileName(bundle.anchor));
  }

  /** Solo muestra el resumen: guardar ocurre dentro del modal */
  function previewHarvestSummary() {
    saveHarvest();
    syncCurrentHarvestDraft();
    const tipo = normalizeHarvestType(state.harvest.tipo);
    const snapshots = collectTipoExportSnapshots(tipo);
    if (!snapshots.length) {
      toast(
        `Sin registro de ${harvestTypeShort(tipo)} · elija lote o finalice uno`
      );
      return null;
    }
    const draft = snapshotFromTypeDraft(tipo);
    if (
      draft &&
      harvestDraftHasData(harvestTypeBucket(tipo)) &&
      !isSnapshotSaved(draft)
    ) {
      if (!validateHarvestSelectsBeforeSave(draft, { requireWorkers: true })) {
        return null;
      }
      rememberPreviewDraft(draft);
    }
    const anchor = buildCombinedExportAnchor(tipo, snapshots);
    openExportPreview(anchor, {
      snapshots,
      saved: snapshots.every(isSnapshotSaved),
    });
    return anchor;
  }

  /**
   * Obliga selects de conteo (tipo + lote) antes de resumen/guardar.
   * No deja pasar Excel sin lote aunque el modal ya esté abierto.
   */
  function validateHarvestSelectsBeforeSave(snapshot, opts = {}) {
    const requireWorkers = opts.requireWorkers !== false;
    const focus = opts.focus !== false;
    const tipo = normalizeHarvestType(
      snapshot?.tipo || state.harvest?.tipo || ""
    );
    if (!HARVEST_TYPES.some((item) => item.key === tipo)) {
      toast("Seleccione el tipo (Suma, Resta o Descarte)");
      if (focus) openPicker("harvestType");
      return false;
    }
    const lote = String(
      snapshot?.lote || state.harvest?.lote || ""
    ).trim();
    if (!lote) {
      toast("Seleccione el lote antes de continuar");
      if (focus) {
        $("#btnHarvestLote")?.focus();
        openPicker("harvestLote");
      }
      return false;
    }
    if (
      !opts.allowBlockedLote &&
      isHarvestLoteBlocked(lote, tipo)
    ) {
      toast(
        `Lote ${lote} ya enviado en ${harvestTypeShort(tipo)} hoy · elija otro`
      );
      if (focus) openPicker("harvestLote");
      return false;
    }
    if (requireWorkers) {
      const workers = snapshot?.workers || state.harvest?.workers || [];
      if (!workers.length) {
        toast("Agregue al menos un trabajador");
        if (focus) $("#harvestWorkerDni")?.focus();
        return false;
      }
      const total = snapshot ? snapshotTotal(snapshot) : harvestTotal();
      if (total <= 0) {
        toast("Ingrese las jarras de mañana o tarde");
        return false;
      }
    }
    return true;
  }

  /** Guarda 1 tabla por tipo+lote/día (reemplaza si es el mismo lote). */
  function upsertHarvestHistory(snapshot) {
    if (!snapshot) return null;
    const history = loadHarvestHistory();
    const key = harvestDayTypeKey(snapshot);
    const existing = history.find((item) => harvestDayTypeKey(item) === key);
    const nextSnap = {
      ...snapshot,
      id: existing?.id || snapshot.id,
      savedAt: new Date().toISOString(),
    };
    const next = [
      nextSnap,
      ...history.filter((item) => harvestDayTypeKey(item) !== key),
    ].slice(0, 80);
    try {
      localStorage.setItem(HARVEST_HISTORY_KEY, JSON.stringify(next));
    } catch {
      return null;
    }
    return nextSnap;
  }

  function persistHarvestSnapshot(snapshot, opts = {}) {
    if (!snapshot) return null;
    const silent = !!opts.silent;
    const skipReset = !!opts.skipReset;
    const tipo = normalizeHarvestType(snapshot.tipo);
    const lote = String(snapshot.lote || snapshot.codLote || "").trim();

    // Mismo tipo+lote ya guardado con otro id → no duplicar ese lote
    const key = harvestDayTypeKey(snapshot);
    const existing = loadHarvestHistory().find(
      (item) => harvestDayTypeKey(item) === key
    );
    if (existing && existing.id !== snapshot.id) {
      if (!silent) {
        toast(
          `Lote ${lote || "—"} ya enviado en ${harvestTypeShort(tipo)} hoy`
        );
      }
      return null;
    }

    if (
      state.activeExportSaved &&
      state.activeExportSnapshot?.id === snapshot.id
    ) {
      return snapshot;
    }

    const savedSnap = upsertHarvestHistory(snapshot);
    if (!savedSnap) {
      if (!silent) toast("No hay espacio para guardar el historial");
      return null;
    }

    state.activeExportSnapshot = savedSnap;
    state.activeExportSaved = true;
    updateExportPreviewSavedUI();
    if (!opts.skipCloudEnqueue) {
      enqueueCloudData(
        "registrarCosecha",
        buildHarvestSyncPayload(savedSnap),
        savedSnap.id
      );
    }
    // Limpia solo ESTE tipo; deja Resta/Descarte (u otras) intactas
    if (!skipReset) resetHarvestTypeAfterSave(savedSnap.tipo, savedSnap);
    if (state.previewDraftSnapshot?.id === savedSnap.id) {
      state.previewDraftSnapshot = savedSnap;
    }
    if (!silent) {
      toast(
        `${harvestTypeShort(savedSnap.tipo)} · lote ${
          savedSnap.lote || "—"
        } guardado · formulario limpio`
      );
    }
    captureSavedWorkers(savedSnap.workers);
    removeFinishedHarvestLote(savedSnap);
    flushCloudDataQueue().catch(() => {});
    renderExportPreviewTypes(savedSnap);
    return savedSnap;
  }

  /**
   * Un solo paso: guardar (si falta) + subir a Drive + cerrar modal.
   * Así nadie olvida pulsar Guardar; el formulario queda limpio.
   */
  async function saveAndUploadHarvestFromPreview(button) {
    if (state.driveUploadBusy) {
      toast("Subida en curso · espere");
      return;
    }
    let anchor = state.activeExportSnapshot;
    if (!anchor) {
      toast("No hay registro para subir");
      return;
    }
    const tipoKey = normalizeHarvestType(anchor.tipo);
    if (isHarvestTypeExportedToday(tipoKey)) {
      toast(`${harvestTypeShort(tipoKey)} ya enviado hoy · un solo envío a Drive`);
      updateExportPreviewSavedUI();
      return;
    }
    const initial = refreshTipoExportBundle(anchor);
    if (!initial) {
      toast("No hay registro para subir");
      return;
    }
    let snapshots = initial.list;
    anchor = initial.anchor;
    if (!scriptExcelDriveUrl()) {
      toast("Drive no configurado en la app");
      return;
    }

    const needsSave = snapshots.some((snap) => !isSnapshotSaved(snap));
    if (needsSave) {
      for (const snap of snapshots) {
        if (isSnapshotSaved(snap)) continue;
        if (
          !validateHarvestSelectsBeforeSave(snap, {
            requireWorkers: true,
            focus: true,
            allowBlockedLote: true,
          })
        ) {
          return;
        }
      }
    }

    const existing = getHarvestDriveUrl(anchor);

    // Bloqueo inmediato: evita doble toque / envíos paralelos a Drive
    state.driveUploadBusy = true;
    if (button) {
      button.disabled = true;
      button.setAttribute("aria-disabled", "true");
      setBtnLoading(
        button,
        true,
        needsSave ? "Guardando…" : existing ? "Abriendo…" : "Subiendo…"
      );
    }

    const run = async () => {
      if (needsSave) showAppLoader("Guardando y subiendo…");
      else if (!existing) showAppLoader("Subiendo a Drive…");
      try {
        if (needsSave) {
          await new Promise((r) => window.setTimeout(r, 280));
          const newlySaved = [];
          const savedList = [];
          for (const snap of snapshots) {
            if (isSnapshotSaved(snap)) {
              savedList.push(snap);
              continue;
            }
            const saved = persistHarvestSnapshot(snap, {
              skipReset: true,
              silent: true,
              skipCloudEnqueue: true,
            });
            if (!saved) return;
            newlySaved.push(saved);
            savedList.push(saved);
          }
          if (newlySaved.length) {
            enqueueHarvestCloudSync(
              newlySaved.length === savedList.length ? savedList : newlySaved
            );
            flushCloudDataQueue().catch(() => {});
          }
          savedList.forEach((snap) =>
            resetHarvestTypeAfterSave(snap.tipo, snap)
          );
          state.activeExportSnapshots = savedList;
          anchor = buildCombinedExportAnchor(
            normalizeHarvestType(anchor.tipo),
            savedList
          );
          state.activeExportSnapshot = anchor;
          state.activeExportSaved = true;
          state.previewDraftSnapshot = null;
          renderHarvestDayChecklist();
          renderExportPreviewDayStatus();
        }

        const fresh = refreshTipoExportBundle(anchor);
        if (fresh) {
          anchor = fresh.anchor;
          snapshots = fresh.list;
        }

        // Subida directa (ya hay lock en state.driveUploadBusy)
        await uploadHarvestExcelToDriveUnlocked_(anchor);
        focusNextMissingHarvestType();
        closeExportPreview();
      } finally {
        hideAppLoader();
      }
    };

    try {
      // Ya en Drive → solo compartir enlace (sin re-subir)
      if (existing) {
        markHarvestExportSent(anchor);
        await shareDriveLink(existing, harvestFileName(anchor));
        return;
      }
      await run();
    } finally {
      state.driveUploadBusy = false;
      if (button) setBtnLoading(button, false);
      updateExportPreviewSavedUI();
    }
  }

  /** Subida a Drive sin re-entrar al lock (ya lo tiene el caller). */
  async function uploadHarvestExcelToDriveUnlocked_(snapshot) {
    if (!snapshot) {
      toast("No hay registro para subir");
      return { ok: false };
    }
    if (isHarvestTypeExportedToday(snapshot.tipo)) {
      toast(
        `${harvestTypeShort(snapshot.tipo)} ya enviado hoy · un solo envío a Drive`
      );
      return { ok: false, blocked: true };
    }
    if (!scriptExcelDriveUrl()) {
      toast("Drive no configurado en la app");
      return { ok: false };
    }
    const existing = getHarvestDriveUrl(snapshot);
    if (existing) {
      markHarvestExportSent(snapshot);
      await shareDriveLink(existing, harvestFileName(snapshot));
      return { ok: true };
    }
    if (!navigator.onLine) {
      enqueueDriveUpload(snapshot);
      toast("Sin internet · Drive en pendiente. Se sube al reconectar.");
      renderHarvestHistory();
      return { ok: false, queued: true };
    }
    const result = await uploadHarvestExcelToDrive(snapshot);
    if (!result.ok) {
      enqueueDriveUpload(snapshot);
      toast(
        result.message
          ? `${result.message} · quedó pendiente`
          : "No se pudo subir · quedó pendiente"
      );
      renderHarvestHistory();
      return { ok: false, queued: true };
    }
    saveDriveQueue(loadDriveQueue().filter((item) => item.id !== snapshot.id));
    saveHarvestDriveUrl(snapshot, result.url, result.name);
    state.lastDriveExcelUrl = result.url;
    markHarvestExportSent(snapshot);
    toast("Excel subido a Drive");
    toast(harvestDayProgressMessage());
    renderHarvestHistory();
    await shareDriveLink(result.url, result.name);
    return { ok: true };
  }

  function updateExportPreviewSavedUI() {
    const saved = !!state.activeExportSaved;
    const kicker = $("#exportPreviewKicker");
    if (kicker) {
      kicker.textContent = saved ? "REGISTRO GUARDADO" : "RESUMEN DEL DÍA";
    }
    const driveBtn = $("#btnUploadDriveHarvest");
    if (driveBtn && !driveBtn.classList.contains("is-loading")) {
      const snap = state.activeExportSnapshot;
      const tipoKey = normalizeHarvestType(snap?.tipo);
      const typeExported = isHarvestTypeExportedToday(tipoKey);
      const hasUrl = !!(snap && getHarvestDriveUrl(snap));
      const blocked = typeExported || hasUrl;
      driveBtn.disabled = blocked;
      driveBtn.setAttribute("aria-disabled", blocked ? "true" : "false");
      driveBtn.classList.toggle("is-uploaded", blocked);
      const label = blocked
        ? "Subido a Drive"
        : saved
          ? "Subir a Drive"
          : "Guardar y subir a Drive";
      driveBtn.innerHTML = `<span data-icon="upload"></span> ${label}`;
      hydrateIcons(driveBtn);
    }
  }

  function previewSnapshotsMap(current) {
    const map = {};
    // 1) Ya guardados hoy (historial)
    todayReadySnapshots().forEach((item) => {
      map[normalizeHarvestType(item.tipo)] = item;
    });
    // 2) Borradores en caché local por tipo (no se pierden al cambiar Suma/Resta/Descarte)
    HARVEST_TYPES.forEach((item) => {
      const key = item.key;
      if (map[key] && isSnapshotSaved(map[key])) return;
      const cached = state.previewDraftByType?.[key];
      const fromDraft = snapshotFromTypeDraft(key);
      if (fromDraft) map[key] = fromDraft;
      else if (cached) map[key] = cached;
    });
    // 3) El que está abierto ahora
    const draft = state.previewDraftSnapshot;
    if (draft) map[normalizeHarvestType(draft.tipo)] = draft;
    if (current) map[normalizeHarvestType(current.tipo)] = current;
    return map;
  }

  function isSnapshotSaved(snapshot) {
    if (!snapshot?.id) return false;
    if (loadHarvestHistory().some((item) => item.id === snapshot.id)) {
      return true;
    }
    if (state.previewDraftSnapshot?.id === snapshot.id && !state.activeExportSaved) {
      return false;
    }
    return false;
  }

  function renderExportPreviewTypes(current) {
    const root = $("#exportPreviewTypes");
    if (!root) return;
    // Ya no se muestran Suma/Resta/Descarte aquí: se elige en el checklist.
    root.hidden = true;
    root.innerHTML = "";
    renderExportPreviewDayStatus();
  }

  function isExportPreviewOpen() {
    const modal = $("#exportPreview");
    return !!(modal && !modal.hidden);
  }

  function exportPreviewStatusText(snapshots) {
    const list = Array.isArray(snapshots) ? snapshots : [];
    const finished = list.filter(isSnapshotFinished).length;
    const pending = list.length - finished;
    if (!list.length) return "";
    if (finished && pending) return `${finished} finalizado(s) · ${pending} en curso`;
    if (pending) return `${pending} en curso`;
    return `${finished} finalizado(s)`;
  }

  /** Refresca filas/meta del modal con lotes finalizados + borradores en vivo. */
  function refreshExportPreviewContent(tipo) {
    const key = normalizeHarvestType(
      tipo || state.activeExportSnapshot?.tipo || state.harvest.tipo
    );
    syncCurrentHarvestDraft();
    const list = collectTipoExportSnapshots(key);
    if (!list.length) return false;

    const anchor =
      list.length > 1 ? buildCombinedExportAnchor(key, list) : list[0];
    state.activeExportSnapshot = anchor;
    state.activeExportSnapshots = list;
    state.activeExportSaved = list.every(isSnapshotSaved);
    if (!state.activeExportSaved && list.length === 1) {
      state.previewDraftSnapshot = list[0];
    }

    const rows = $("#exportPreviewRows");
    if (rows) {
      const excelRows = harvestExcelRowsForSnapshots(list);
      rows.innerHTML = excelRows.map(renderHarvestExcelRowHtml).join("");
    }
    const meta = $("#exportPreviewMeta");
    if (meta) {
      const personas = list.reduce(
        (sum, snap) => sum + (snap.workers?.length || 0),
        0
      );
      const total = list.reduce((sum, snap) => sum + snapshotTotal(snap), 0);
      const lotesTxt =
        list.length > 1
          ? `${list.length} lotes`
          : `Lote ${list[0].codLote || list[0].lote || "—"}`;
      const statusTxt = exportPreviewStatusText(list);
      meta.textContent = `${harvestTypeShort(key)} · ${anchor.fecha} · ${lotesTxt} · ${statusTxt} · ${personas} persona(s) · ${fmt(total)} jarras · ${anchor.supervisor}`;
    }
    if ($("#exportPreviewTotal")) {
      const total = list.reduce((sum, snap) => sum + snapshotTotal(snap), 0);
      $("#exportPreviewTotal").textContent = `${fmt(total)} jarras`;
    }
    renderExportPreviewDayStatus();
    updateExportPreviewSavedUI();
    return true;
  }

  function openExportPreview(snapshot, opts = {}) {
    const tipo = normalizeHarvestType(
      opts.tipo || snapshot?.tipo || state.harvest.tipo
    );
    if (isHarvestTypeExportedToday(tipo)) {
      if (!opts.silent) {
        toast(`${harvestTypeShort(tipo)} ya enviado hoy · un solo envío a Drive`);
      }
      return;
    }
    try {
      saveHarvest();
    } catch {
      /* ignore */
    }
    if (!refreshExportPreviewContent(tipo)) {
      if (!opts.silent) {
        toast(
          `Sin registro de ${harvestTypeShort(tipo)} · elija lote y agregue trabajadores`
        );
      }
      return;
    }
    state.driveUploadPresses = 0;
    renderExportPreviewTypes(state.activeExportSnapshot);
    const modal = $("#exportPreview");
    if (modal) modal.hidden = false;
    preloadExcelVendor();
    hydrateIcons(modal);
  }

  function closeExportPreview() {
    // Al cerrar el modal NO se borra lo ingresado: queda en caché por tipo
    saveHarvest();
    state.driveUploadPresses = 0;
    state.activeExportSnapshots = null;
    const modal = $("#exportPreview");
    if (modal) modal.hidden = true;
    resetViewportLayout();
    renderHarvestDayChecklist();
    renderHarvest();
  }

  function requestUploadDriveFromPreview(button) {
    if (state.driveUploadBusy) {
      toast("Subida en curso · espere");
      return;
    }
    if (button?.disabled || button?.getAttribute("aria-disabled") === "true") {
      return;
    }
    saveAndUploadHarvestFromPreview(button);
  }

  /** Cierra la vista previa sin bloquear: es solo para revisar datos. */
  function requestCloseExportPreview() {
    closeExportPreview();
  }

  async function downloadHarvestSnapshot(snapshot, opts = {}) {
    if (!snapshot) return false;
    const forceSingle = !!opts.single;
    if (!forceSingle) {
      const ready = availableExportSnapshots();
      if (ready.length > 1) {
        openReadyFilesModal("download", ready);
        return false;
      }
    }
    try {
      if (typeof XLSX === "undefined") {
        if (!(await ensureXlsxLoaded())) {
          if (!opts.silent) toast("Cargando Excel… intente de nuevo");
          return false;
        }
      }
      let snapshots = opts.snapshots;
      if (!snapshots && forceSingle) snapshots = [snapshot];
      if (!snapshots && isExportPreviewOpen()) {
        snapshots = state.activeExportSnapshots;
      }
      let bundle = buildHarvestExportBundle(snapshot, snapshots);
      if (!bundle?.list?.length && forceSingle && snapshotHasExportData(snapshot)) {
        bundle = { anchor: snapshot, list: [snapshot] };
      }
      if (!bundle?.list?.length && !forceSingle) {
        bundle = refreshTipoExportBundle(snapshot);
      }
      if (!bundle?.list?.length && snapshotHasExportData(snapshot)) {
        bundle = { anchor: snapshot, list: [snapshot] };
      }
      if (!bundle?.list?.length) {
        if (!opts.silent) toast("No hay filas para descargar");
        return false;
      }
      const wb = buildHarvestWorkbook(bundle.anchor, bundle.list);
      const ok = downloadXlsxWorkbook(wb, harvestFileName(bundle.anchor));
      if (ok && !opts.silent) toast("Excel descargado");
      return ok;
    } catch {
      if (!opts.silent) toast("No se pudo crear el Excel");
      return false;
    }
  }

  function harvestShareFile(snapshot) {
    try {
      return buildHarvestFile(snapshot);
    } catch (err) {
      console.warn("harvestShareFile", err);
      return null;
    }
  }

  function harvestShareFileCandidates(snapshot) {
    const file = harvestShareFile(snapshot);
    return file ? [file] : [];
  }

  function canShareFiles(files) {
    if (!files?.length || typeof navigator.share !== "function") return false;
    if (typeof navigator.canShare !== "function") {
      // Safari antiguo: canShare puede no existir; share con files sí.
      return true;
    }
    try {
      return !!navigator.canShare({ files });
    } catch {
      return false;
    }
  }

  function isShareAbort(err) {
    if (!err) return false;
    if (err.name === "AbortError") return true;
    const msg = String(err.message || err || "").toLowerCase();
    return (
      msg.includes("abort") ||
      msg.includes("cancel") ||
      msg.includes("dismiss") ||
      msg.includes("share canceled") ||
      msg.includes("share cancelled")
    );
  }

  /** Último recurso: solo cuando el dispositivo no puede Web Share de archivos. */
  function fallbackDownloadExcelShare(snapshot) {
    toast(
      "Este dispositivo no permite compartir archivos directamente. El Excel se descargará para que puedas adjuntarlo manualmente."
    );
    downloadHarvestSnapshot(snapshot, { single: true, silent: true });
  }

  /**
   * Compartir Excel → menú nativo del sistema (WhatsApp, Telegram, etc.).
   * 1) Genera .xlsx  2) File real  3) canShare({files})  4) navigator.share
   * AbortError = usuario canceló → NO descargar.
   * Debe llamarse en el mismo gesto de click (sin await previo).
   */
  function shareOneExcelNative(snapshot) {
    if (!snapshot) {
      toast("No hay registro para enviar");
      return;
    }
    if (typeof XLSX === "undefined") {
      toast("Cargando Excel…");
      ensureXlsxLoaded().then((ok) => {
        if (ok) shareOneExcelNative(snapshot);
        else toast("Excel no disponible · recargue la app");
      });
      return;
    }

    let file = null;
    try {
      file = harvestShareFile(snapshot);
    } catch (err) {
      console.warn("shareOneExcelNative build", err);
    }
    if (!(file instanceof File)) {
      toast("No se pudo crear el Excel");
      return;
    }

    const files = [file];
    const title = file.name;
    const native = window.QBNative;

    // APK Capacitor: Share plugin nativo (mismo menú del sistema)
    if (native?.isNative?.() && typeof native.shareExcelFiles === "function") {
      native
        .shareExcelFiles(files, { title })
        .then((res) => {
          if (res?.ok) {
            markHarvestSnapshotSent(snapshot);
            toast(harvestDayProgressMessage());
            return;
          }
          // Si el plugin falla, intentar Web Share del WebView
          tryWebShareExcel(files, title, snapshot);
        })
        .catch((err) => {
          if (native.isShareCancelled?.(err) || isShareAbort(err)) return;
          tryWebShareExcel(files, title, snapshot);
        });
      return;
    }

    tryWebShareExcel(files, title, snapshot);
  }

  function tryWebShareExcel(files, title, snapshot) {
    if (typeof navigator.share !== "function") {
      fallbackDownloadExcelShare(snapshot);
      return;
    }

    let shareFile = files[0];
    if (!(shareFile instanceof File)) {
      fallbackDownloadExcelShare(snapshot);
      return;
    }

    // Android Chrome: canShare debe pasar con el File .xlsx
    if (!canShareFiles([shareFile])) {
      // Reintento: mismos bytes, MIME octet-stream (algunos WebView lo aceptan)
      try {
        const alt = new File([shareFile], shareFile.name, {
          type: "application/octet-stream",
          lastModified: Date.now(),
        });
        if (canShareFiles([alt])) shareFile = alt;
        else {
          fallbackDownloadExcelShare(snapshot);
          return;
        }
      } catch {
        fallbackDownloadExcelShare(snapshot);
        return;
      }
    }

    // Solo files + title. NO enviar `text` vacío: en Android WhatsApp
    // a veces comparte solo texto y pierde el adjunto.
    const payload = { files: [shareFile], title };

    // Llamada inmediata (mismo turno del click → conserva user gesture)
    navigator
      .share(payload)
      .then(() => {
        markHarvestSnapshotSent(snapshot);
        toast(harvestDayProgressMessage());
      })
      .catch((err) => {
        if (isShareAbort(err)) return;
        console.warn("navigator.share", err);
        fallbackDownloadExcelShare(snapshot);
      });
  }

  // Alias por compatibilidad con llamadas anteriores
  function shareOneExcelWhatsApp(snapshot) {
    shareOneExcelNative(snapshot);
  }

  function pickShareablePayload(files) {
    if (!files?.length || typeof navigator.share !== "function") return null;
    const one = files[0];
    if (!(one instanceof File)) return null;
    if (!canShareFiles([one])) return null;
    return { files: [one], title: one.name };
  }

  /** Menú nativo · siempre 1 archivo */
  function shareFilesNow(payload, { onOk, onFail } = {}) {
    const one = payload?.files?.[0];
    if (!(one instanceof File)) {
      onFail?.();
      return false;
    }
    const files = [one];
    const title = payload.title || one.name || "Excel QBerries";
    const native = window.QBNative;
    if (native?.isNative?.() && typeof native.shareExcelFiles === "function") {
      native
        .shareExcelFiles(files, { title })
        .then((res) => {
          if (res?.ok) onOk?.();
          else onFail?.();
        })
        .catch((err) => {
          if (native.isShareCancelled?.(err) || isShareAbort(err)) return;
          onFail?.(err);
        });
      return true;
    }
    if (!canShareFiles(files)) {
      onFail?.({ reason: "cannot-share-files" });
      return false;
    }
    navigator
      .share({ files, title })
      .then(() => onOk?.())
      .catch((err) => {
        if (isShareAbort(err)) return;
        onFail?.(err);
      });
    return true;
  }

  function shareExcelDocuments(snapshots) {
    const list = (snapshots || []).filter(Boolean);
    if (!list.length) {
      toast("No hay registro para enviar");
      return;
    }
    if (list.length > 1) {
      toast("Se comparte 1 Excel (el seleccionado)");
    }
    // Nunca varios archivos en el mismo menú Compartir
    shareOneExcelNative(list[0]);
  }

  function shareHarvestFromPreview() {
    const current = state.activeExportSnapshot;
    if (!current) {
      toast("No hay registro para enviar");
      return;
    }
    shareOneExcelNative(current);
  }

  function shareHarvestSnapshot(snapshot) {
    if (!snapshot) {
      toast("No hay registro para compartir");
      return;
    }
    shareOneExcelNative(snapshot);
  }

  function openReadyFilesModal(action, files) {
    const sheet = $("#readyFiles");
    const list = $("#readyFilesList");
    const items = files?.length ? files : availableExportSnapshots();
    if (!items.length) {
      toast("Aún no hay archivos listos");
      return;
    }
    state.readyFilesAction = action === "download" ? "download" : "share";
    state.readyFilesItems = items.slice();
    if (!sheet || !list) {
      confirmReadyFilesAction(items);
      return;
    }
    const title = $("#readyFilesTitle");
    if (title) {
      title.textContent =
        state.readyFilesAction === "download"
          ? "¿Qué Excel desea guardar?"
          : "Compartir archivo";
    }
    if ($("#readyFilesAll")) $("#readyFilesAll").checked = true;
    const copy = $("#readyFilesCopy");
    if (copy) {
      copy.textContent =
        state.readyFilesAction === "share" && items.length > 1
          ? "Marque el Excel y pulse Compartir. Se abre el menú del celular (WhatsApp, Drive, Gmail, etc.)."
          : state.readyFilesAction === "download"
            ? "Elija qué Excel guardar en el celular."
            : "Se abre el menú Compartir del celular para enviar el archivo.";
    }
    const allSend = $("#btnReadyFilesAllSend");
    if (allSend) {
      const showMass = state.readyFilesAction === "share" && items.length > 1;
      allSend.hidden = !showMass;
      allSend.textContent = `Compartir (${items.length})`;
    }
    list.innerHTML = HARVEST_TYPES.map((type) => {
      const item = items.find(
        (snap) => normalizeHarvestType(snap.tipo) === type.key
      );
      if (!item) {
        return `<label class="check-pick-item is-disabled">
          <input type="checkbox" disabled />
          <span>
            <strong>${escapeHtml(type.short)}</strong>
            <small>Sin registro hoy</small>
          </span>
        </label>`;
      }
      return `<label class="check-pick-item">
          <input type="checkbox" data-ready-id="${escapeHtml(item.id)}" checked />
          <span>
            <strong>${escapeHtml(type.short)}</strong>
            <small>${item.workers?.length || 0} trabajador(es) · ${fmt(
        snapshotTotal(item)
      )} jarras · Lote ${escapeHtml(item.codLote || item.lote || "—")}</small>
          </span>
        </label>`;
    }).join("");
    const go = $("#btnReadyFilesGo");
    if (go) {
      go.textContent =
        state.readyFilesAction === "download"
          ? "Guardar Excel"
          : items.length > 1
            ? "Compartir los que marqué"
            : "Compartir archivo";
    }
    sheet.hidden = false;
    sheet.removeAttribute("hidden");
    hydrateIcons(sheet);
    list.scrollTop = 0;
  }

  function closeReadyFiles() {
    const sheet = $("#readyFiles");
    if (!sheet) return;
    sheet.hidden = true;
    sheet.setAttribute("hidden", "");
    resetViewportLayout();
  }

  function selectedReadySnapshots() {
    const checked = $$("#readyFilesList [data-ready-id]:checked").map(
      (input) => input.dataset.readyId
    );
    if (!checked.length) return [];
    const all = state.readyFilesItems?.length
      ? state.readyFilesItems
      : availableExportSnapshots();
    return all.filter((item) => checked.includes(item.id));
  }

  function confirmReadyFiles() {
    const selected = selectedReadySnapshots();
    if (!selected.length) {
      toast("Seleccione al menos un archivo");
      return;
    }
    closeReadyFiles();
    confirmReadyFilesAction(selected);
  }

  function confirmReadyFilesAction(selected) {
    const picks = selected || [];
    if (state.readyFilesAction === "download") {
      picks.forEach((item) => downloadHarvestSnapshot(item, { single: true }));
      return;
    }
    // Compartir: un solo Excel en el menú nativo (el primero marcado)
    if (picks.length > 1) {
      toast("Se abre Compartir con 1 Excel. Marque solo uno si desea otro.");
    }
    shareOneExcelNative(picks[0]);
  }

  function shareHarvestSnapshots(snapshots) {
    const list = (snapshots || []).filter(Boolean);
    if (!list.length) return;
    shareOneExcelNative(list[0]);
  }

  function renderHarvestHistory() {
    const root = $("#historyList");
    const pager = $("#historyPager");
    if (!root) return;
    const history = loadHarvestHistory();
    if (!history.length) {
      state.historyPage = 0;
      root.innerHTML =
        '<div class="history-empty">Aún no hay archivos guardados en las últimas 48 horas.</div>';
      if (pager) pager.hidden = true;
      return;
    }

    const totalPages = Math.max(1, Math.ceil(history.length / HISTORY_PAGE_SIZE));
    if (state.historyPage >= totalPages) state.historyPage = totalPages - 1;
    if (state.historyPage < 0) state.historyPage = 0;
    const page = state.historyPage;
    const start = page * HISTORY_PAGE_SIZE;
    const slice = history.slice(start, start + HISTORY_PAGE_SIZE);

    root.innerHTML = slice
      .map((item) => {
        const saved = new Date(item.savedAt);
        const when = Number.isNaN(saved.getTime())
          ? ""
          : saved.toLocaleString("es-PE", {
              day: "2-digit",
              month: "2-digit",
              hour: "2-digit",
              minute: "2-digit",
            });
        const driveUrl = getHarvestDriveUrl(item);
        const driveUploaded = !!driveUrl;
        const typeExported = isHarvestTypeExportedToday(item.tipo);
        const driveBlocked = driveUploaded || typeExported;
        const drivePending = !driveBlocked && isDriveUploadPending(item.id);
        return `<article class="history-item" data-history-id="${escapeHtml(
          item.id
        )}">
          <div class="history-item-top">
            <h3>${escapeHtml(harvestLoteCode(item) || "Sin lote")} · ${escapeHtml(
              harvestTypeShort(item.tipo)
            )}</h3>
            <time>${escapeHtml(when)}</time>
          </div>
          <p>${item.workers?.length || 0} trabajador(es) · ${fmt(
            snapshotTotal(item)
          )} jarras · ${escapeHtml(item.variedad || "Sin variedad")}<br>${escapeHtml(
            item.supervisor || ""
          )}${
            drivePending
              ? `<br><em class="history-drive-note">Drive pendiente de subir</em>`
              : driveUploaded
                ? `<br><em class="history-drive-note is-ok">Subido a Drive</em>`
                : ""
          }</p>
          <div class="history-item-actions">
            <button type="button" data-history-action="download">Descargar</button>
            <button type="button" class="history-drive-btn${
              drivePending ? " is-pending" : driveBlocked ? " is-uploaded" : ""
            }" data-history-action="drive"${
              driveBlocked ? " disabled aria-disabled=\"true\"" : ""
            }>${
              driveBlocked
                ? "Subido a Drive"
                : drivePending
                  ? "Subir al Drive"
                  : "Subir al Drive"
            }</button>
          </div>
        </article>`;
      })
      .join("");

    if (pager) {
      const from = start + 1;
      const to = Math.min(start + HISTORY_PAGE_SIZE, history.length);
      pager.hidden = false;
      const label = $("#historyPageLabel");
      const prev = $("#btnHistoryPrev");
      const next = $("#btnHistoryNext");
      if (label) {
        label.textContent = `${from}–${to} de ${history.length} · pág. ${
          page + 1
        }/${totalPages}`;
      }
      if (prev) prev.disabled = page <= 0;
      if (next) next.disabled = page >= totalPages - 1;
    }
  }

  function historySnapshotById(id) {
    return loadHarvestHistory().find((item) => item.id === id) || null;
  }

  async function onHistoryListActionClick(e) {
    const button = e.target?.closest?.("#historyList [data-history-action]");
    if (!button) return;
    const item = button.closest("[data-history-id]");
    if (!item) return;
    e.preventDefault();
    e.stopPropagation();
    const snapshot = historySnapshotById(item.dataset.historyId);
    if (!snapshot) {
      toast("Registro no encontrado en el historial");
      return;
    }
    const action = button.dataset.historyAction;
    if (action === "download") {
      if (button.disabled || button.classList.contains("is-loading")) return;
      setBtnLoading(button, true, "Descargando…");
      try {
        await downloadHarvestSnapshot(snapshot, {
          single: true,
          snapshots: [snapshot],
        });
      } finally {
        setBtnLoading(button, false);
      }
      return;
    }
    if (action === "drive") {
      if (button.disabled || button.classList.contains("is-loading")) {
        const existing = getHarvestDriveUrl(snapshot);
        if (existing) {
          await shareDriveLink(existing, harvestFileName(snapshot));
        } else if (isHarvestTypeExportedToday(snapshot.tipo)) {
          toast(
            `${harvestTypeShort(snapshot.tipo)} ya enviado hoy · un solo envío a Drive`
          );
        }
        return;
      }
      // Un Excel por tipo (todos los lotes pendientes); si no hay, este registro.
      const pending = collectTipoExportSnapshots(
        normalizeHarvestType(snapshot.tipo)
      );
      const list =
        pending.length > 0
          ? pending
          : snapshotHasExportData(snapshot)
            ? [snapshot]
            : [snapshot];
      await uploadOrQueueHarvestToDrive(snapshot, button, {
        snapshots: list,
      });
    }
  }

  /* ---------- Guías history ---------- */
  function loadGuiasHistory() {
    try {
      const parsed = JSON.parse(localStorage.getItem(GUIAS_HISTORY_KEY) || "[]");
      const list = Array.isArray(parsed) ? parsed : [];
      const minTime = Date.now() - HISTORY_TTL_MS;
      return list
        .filter((item) => Date.parse(item?.savedAt || 0) >= minTime)
        .sort((a, b) => Date.parse(b.savedAt) - Date.parse(a.savedAt))
        .slice(0, 50);
    } catch {
      return [];
    }
  }

  function saveGuiasHistory(list) {
    try {
      localStorage.setItem(GUIAS_HISTORY_KEY, JSON.stringify(list));
    } catch { /* full */ }
  }

  function pushGuiasHistory(payload) {
    if (!payload) return;
    const entry = {
      id: uid(),
      sendId: payload.sendId || "",
      savedAt: payload.savedAt || new Date().toISOString(),
      fecha: payload.fecha || todayISO(),
      fundo: payload.fundo || "",
      supervisor: payload.supervisorNombre || "",
      supervisorDni: payload.supervisorDni || "",
      totalGuias: payload.totals?.guias || 0,
      totalJarras: payload.totals?.jarras || 0,
      totalJabas: payload.totals?.jabas || 0,
      descarteJarras: payload.descarteJarras ?? payload.totals?.descarteJarras ?? 0,
      descarteJabas: payload.descarteJabas ?? payload.totals?.descarteJabas ?? 0,
      guias: (payload.guias || []).map((g) => ({
        numeroGuia: g.numeroGuia || "",
        lote: g.lote || "",
        jarras: g.jarras || 0,
        jabas: g.jabas || 0,
      })),
    };
    const history = loadGuiasHistory();
    history.unshift(entry);
    saveGuiasHistory(history.slice(0, 50));
  }

  function renderGuiasHistory() {
    const root = $("#guiasHistoryList");
    const pager = $("#guiasHistoryPager");
    if (!root) return;
    const history = loadGuiasHistory();
    if (!history.length) {
      state.guiasHistoryPage = 0;
      root.innerHTML = '<div class="history-empty">Aún no hay guías guardadas en las últimas 48 horas.</div>';
      if (pager) pager.hidden = true;
      return;
    }
    const totalPages = Math.max(1, Math.ceil(history.length / HISTORY_PAGE_SIZE));
    const page = Math.min(Math.max(state.guiasHistoryPage || 0, 0), totalPages - 1);
    state.guiasHistoryPage = page;
    const start = page * HISTORY_PAGE_SIZE;
    const slice = history.slice(start, start + HISTORY_PAGE_SIZE);

    root.innerHTML = slice
      .map((item) => {
        const saved = new Date(item.savedAt);
        const when = Number.isNaN(saved.getTime())
          ? ""
          : saved.toLocaleString("es-PE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
        const descarteJabas = num(item.descarteJabas);
        const descarteTxt =
          descarteJabas > 0
            ? ` · Descarte: ${fmt(descarteJabas)} jabas`
            : "";
        return `<article class="history-item">
          <div class="history-item-top">
            <h3>${escapeHtml(item.fundo || "Licapa")} · ${item.totalGuias || 0} guía(s)</h3>
            <time>${escapeHtml(when)}</time>
          </div>
          <p>${fmt(item.totalJarras)} jarras · ${fmt(item.totalJabas)} jabas${descarteTxt}<br>${escapeHtml(item.supervisor || "")}</p>
        </article>`;
      })
      .join("");

    if (pager) {
      pager.hidden = false;
      const label = $("#guiasHistoryPageLabel");
      const prev = $("#btnGuiasHistoryPrev");
      const next = $("#btnGuiasHistoryNext");
      if (label) label.textContent = `${start + 1}–${Math.min(start + HISTORY_PAGE_SIZE, history.length)} de ${history.length} · pág. ${page + 1}/${totalPages}`;
      if (prev) prev.disabled = page <= 0;
      if (next) next.disabled = page >= totalPages - 1;
    }
  }

  function switchHistoryTab(tab) {
    const conteoPanel = $("#historyPanelConteo");
    const guiasPanel = $("#historyPanelGuias");
    $$("#historyTabs .history-tab").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.historyTab === tab);
    });
    if (conteoPanel) conteoPanel.hidden = tab !== "conteo";
    if (guiasPanel) guiasPanel.hidden = tab !== "guias";
    if (tab === "guias") renderGuiasHistory();
    else renderHarvestHistory();
  }

  function openHarvestHistory() {
    state.historyPage = 0;
    state.guiasHistoryPage = 0;
    closeGuidesSheet();
    const sheet = $("#historySheet");
    if (!sheet) return;
    preloadExcelVendor();
    renderHarvestHistory();
    renderGuiasHistory();
    switchHistoryTab("conteo");
    hydrateIcons(sheet);
    sheet.hidden = false;
    refreshTopnav();
  }

  function closeHarvestHistory() {
    const sheet = $("#historySheet");
    if (sheet) sheet.hidden = true;
    refreshTopnav();
    resetViewportLayout();
  }

  /**
   * Solo limpia lo que está en pantalla (inputs / borradores).
   * No toca sesión, historial guardado, colas ni caché del navegador.
   */
  function clearFormInputsOnly(button) {
    confirmModal(
      "Limpiar formularios",
      "Se borrarán solo los datos en pantalla (guías y conteo en curso). La sesión y el historial se mantienen.",
      () => {
        setBtnLoading(button, true, "Limpiando…");
        try {
          // Guías: una tarjeta vacía
          state.guias = [emptyGuia()];
          state.expandedGuiaId = state.guias[0]?.id || null;
          saveStore();
          if (typeof renderCards === "function") renderCards();

          // Conteo: limpia borradores en pantalla (los lotes ya guardados quedan en historial)
          if (!state.harvest.byType || typeof state.harvest.byType !== "object") {
            state.harvest.byType = emptyHarvestByType();
          }
          HARVEST_TYPES.forEach((item) => {
            state.harvest.byType[item.key] = emptyHarvestTypeDraft();
            if (
              state.previewDraftByType &&
              typeof state.previewDraftByType === "object"
            ) {
              delete state.previewDraftByType[item.key];
            }
          });

          state.previewDraftSnapshot = null;
          if (
            state.activeExportSnapshot &&
            !isSnapshotSaved(state.activeExportSnapshot)
          ) {
            state.activeExportSnapshot = null;
            state.activeExportSaved = false;
          }

          attachCurrentHarvestDraft();
          clearHarvestWorkerForm();
          document.querySelectorAll("[data-harvest-field]").forEach((input) => {
            input.value = "";
          });
          state.harvest.lote = "";
          state.harvest.codLote = "";
          state.harvest.modulo = "";
          state.harvest.turno = "";
          state.harvest.variedad = "";
          state.harvest.workers = [];
          saveHarvest();
          renderHarvest();
          renderHarvestDayChecklist();

          toast("Inputs limpios · sesión e historial intactos");
        } catch {
          toast("No se pudo limpiar · intente de nuevo");
        } finally {
          setBtnLoading(button, false);
        }
      },
      "Limpiar"
    );
  }

  async function clearAppCache(button) {
    // Compat: el botón del perfil solo limpia inputs (no borra sesión/caché).
    clearFormInputsOnly(button);
  }

  async function updateApp(button) {
    setBtnLoading(button, true, "Actualizando…");
    try {
      clearTabShellStorage();
      try {
        localStorage.removeItem(CACHE_DAY_KEY);
      } catch {
        /* ignore */
      }

      if (!isNativeApp()) {
        // Mantener SW activo: refrescar assets y recargar (no unregister + refresh)
        if ("caches" in window) {
          const keys = await caches.keys();
          await Promise.all(keys.map((key) => caches.delete(key)));
        }
        requestCacheRefresh();
        try {
          const reg = await navigator.serviceWorker?.getRegistration?.();
          reg?.waiting?.postMessage?.({ type: "SKIP_WAITING" });
          reg?.active?.postMessage?.({ type: "SKIP_WAITING" });
        } catch {
          /* ignore */
        }
      }

      if (navigator.onLine) {
        await warmTabShells(true);
        await detectNetlify(5000);
        await Promise.all([
          loadSupervisores(),
          loadPersonas(),
          loadCatalogs(),
        ]);
        if (canUseCloudApi()) {
          await flushVinculoQueue().catch(() => {});
          await flushCloudDataQueue().catch(() => {});
        }
        updateNetworkUI();
        toast(
          canUseCloudApi()
            ? "Actualizado · Netlify conectado"
            : navigator.onLine
              ? "Actualizado · revise internet o Netlify"
              : "Actualizado · sin internet"
        );
      } else {
        toast("Sin internet · se recarga con datos del celular");
      }

      reloadWithBust();
    } catch {
      toast("No se pudo actualizar");
      setBtnLoading(button, false);
    }
  }

  function openAyuda() {
    let sheet = $("#helpSheet");
    if (!sheet) {
      sheet = document.createElement("aside");
      sheet.id = "helpSheet";
      sheet.className = "help-sheet";
      sheet.innerHTML = `
        <div class="help-head">
          <button type="button" class="app-back app-back--on-light help-back" aria-label="Volver">Atrás</button>
          <h2>Ayuda</h2>
          <button type="button" class="help-settings" aria-label="Configuración de la app">
            ${ico("settings")}
          </button>
        </div>
        <p class="help-lead">Guía rápida para el registro en campo.</p>
        <ul>
          <li><strong>Vincular:</strong> registre una sola vez su celular, grupo y supervisor global.</li>
          <li><strong>Registro:</strong> elija el lote; el módulo, turno y variedad se completan solos.</li>
          <li><strong>Agregar:</strong> escriba el DNI (8 dígitos) y el nombre aparece del listado.</li>
          <li><strong>Sin base:</strong> toque usuarios, complete DNI y nombre; se guarda en Data Manuales cuando haya internet.</li>
          <li><strong>Jarras:</strong> anote mañana y tarde por separado; el total se suma solo.</li>
          <li><strong>Guardar:</strong> revise el resumen antes de compartirlo o descargarlo.</li>
          <li><strong>Excel:</strong> consulte las últimas 48 horas; use Subir a Drive o Descargar.</li>
          <li><strong>Sin internet:</strong> puede navegar, registrar guías y cosecha; todo queda en el celular y sube al reconectar.</li>
        </ul>
        <button type="button" class="help-close">Entendido</button>
        <div class="app-tools-backdrop" hidden>
          <section class="app-tools-modal" role="dialog" aria-modal="true" aria-labelledby="appToolsTitle">
            <div class="app-tools-head">
              <div>
                <small>MANTENIMIENTO</small>
                <h3 id="appToolsTitle">Configuración de la app</h3>
              </div>
              <button type="button" class="app-tools-close" aria-label="Cerrar">${ico("x")}</button>
            </div>
            <p>${
              "Borre la caché de la app (service worker) y luego toque Actualizar app. Sus registros de cosecha, historial y sesión no se eliminan."
            }</p>
            <a class="app-tools-install" href="/instalar/">${ico("download")} Instalar en el celular</a>
            <button type="button" class="app-tools-cache">${ico("trash")} Limpiar formularios</button>
            <button type="button" class="app-tools-update">${ico("refresh")} Actualizar app</button>
          </section>
        </div>`;
      ($(".stage") || document.body).appendChild(sheet);
      const closeHelp = () => {
        sheet.hidden = true;
        refreshTopnav();
      };
      sheet.querySelector(".help-close")?.addEventListener("click", closeHelp);
      sheet.querySelector(".help-back")?.addEventListener("click", closeHelp);
      const tools = sheet.querySelector(".app-tools-backdrop");
      sheet.querySelector(".help-settings")?.addEventListener("click", () => {
        if (tools) tools.hidden = false;
      });
      sheet.querySelector(".app-tools-close")?.addEventListener("click", () => {
        if (tools) tools.hidden = true;
      });
      tools?.addEventListener("click", (event) => {
        if (event.target === tools) tools.hidden = true;
      });
    }
    sheet.hidden = false;
    refreshTopnav();
  }

  function showHarvestHome(identity) {
    if (getPage() !== "registro") {
      goTo("registro");
      return;
    }
    stopCamera();
    if (identity?.dni) {
      state.identity = identity;
      setIdentity(identity);
      bindSessionToIdentity(identity.dni);
    }
    const screen = $("#harvestScreen");
    if (screen) {
      screen.hidden = false;
    }
    // Siempre Conteo al entrar; Guías solo si ?tab=guias (openRequestedTab)
    applyGuidesPanel(false);
    renderHarvest();
    // Guías queda montada en caché para el cambio de pestaña sin pestañeo
    requestAnimationFrame(() => {
      try {
        warmGuidesPanel();
      } catch {
        /* ignore */
      }
    });
    Promise.all([loadCatalogs(), loadPersonas()])
      .then(renderHarvest)
      .catch(() => renderHarvest());
  }

  function selectHarvestLote(value) {
    if (isHarvestLoteBlocked(value, state.harvest.tipo)) {
      toast(
        `Lote ${value} ya enviado en ${harvestTypeShort(
          state.harvest.tipo
        )} hoy · elija otro`
      );
      return { ok: false, reason: "blocked" };
    }
    const lote = resolveLoteRef(value);
    if (!lote) {
      return { ok: false, reason: "missing" };
    }
    const tipoKey = normalizeHarvestType(state.harvest.tipo);
    syncHarvestWorkersFromDom();
    syncCurrentHarvestDraft();
    const bucket = harvestTypeBucket(tipoKey);
    const prevKey = harvestLoteDraftKey(bucket.lote, bucket.codLote);
    const found = findHarvestLoteSavedDraft(bucket, lote, value);
    const nextKey =
      found.key || harvestLoteDraftKey(lote.lote, lote.codLote);
    const sameLote =
      prevKey &&
      nextKey &&
      prevKey === nextKey &&
      String(bucket.codLote || "").toUpperCase() ===
        String(lote.codLote || "").toUpperCase();

    // Mismo lote: igual refresca módulo / turno / variedad desde catálogo.
    if (sameLote) {
      applyHarvestLoteDraft(bucket, lote, {
        ...cloneHarvestLoteSlice(bucket),
        workers: bucket.workers || [],
      });
      attachCurrentHarvestDraft();
      saveHarvest();
      renderHarvest();
      return { ok: true, same: true, lote };
    }

    const currentWorkers = (bucket.workers || []).map(normalizeHarvestWorker);
    const saved = found.draft;
    const savedHasWorkers = (saved?.workers || []).length > 0;
    const carryWorkers = currentWorkers.length > 0 && !savedHasWorkers;

    if (prevKey && prevKey !== nextKey && !carryWorkers) {
      stashActiveHarvestLoteDraft(bucket);
    }

    const prevLoteNum = String(bucket.lote || "").trim();

    if (carryWorkers) {
      applyHarvestLoteDraft(bucket, lote, {
        lote: lote.lote || "",
        codLote: lote.codLote || "",
        modulo: lote.modulo || "",
        turno: lote.turno || "",
        variedad: lote.variedad || "",
        workers: currentWorkers,
      });
    } else {
      applyHarvestLoteDraft(bucket, lote, saved);
    }

    // Primero fija el lote nuevo en state; si purge guarda antes, no debe volver al viejo.
    attachCurrentHarvestDraft();

    if (carryWorkers && prevKey && prevKey !== nextKey) {
      purgeHarvestLoteRecord(tipoKey, prevKey, {
        skipSave: true,
        loteOnly: prevLoteNum,
      });
      if (bucket.loteDrafts?.[prevKey]) delete bucket.loteDrafts[prevKey];
      if (
        prevLoteNum &&
        prevLoteNum.toUpperCase() !== prevKey &&
        bucket.loteDrafts?.[prevLoteNum.toUpperCase()]
      ) {
        delete bucket.loteDrafts[prevLoteNum.toUpperCase()];
      }
    }
    if (nextKey) {
      bucket.loteDrafts[nextKey] = cloneHarvestLoteSlice({
        lote: state.harvest.lote,
        codLote: state.harvest.codLote,
        modulo: state.harvest.modulo,
        turno: state.harvest.turno,
        variedad: state.harvest.variedad,
        workers: state.harvest.workers,
      });
    }

    clearHarvestWorkerForm();
    saveHarvest();
    renderHarvest();
    return { ok: true, same: false, lote };
  }

  function forceNameUppercase(el) {
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const next = String(el.value || "")
      .toUpperCase()
      .replace(/\s+/g, " ");
    if (el.value !== next) {
      el.value = next;
      if (typeof start === "number" && typeof end === "number") {
        try {
          el.setSelectionRange(start, end);
        } catch {
          /* ignore */
        }
      }
    }
  }

  /** Activa el campo de nombre en MAYÚSCULAS cuando el DNI no está en la base. */
  function unlockHarvestWorkerNameForTyping(dni, { focus = true } = {}) {
    const key = String(dni || "").replace(/\D/g, "").slice(0, 8);
    if ($("#harvestWorkerDni")) $("#harvestWorkerDni").value = key;
    const name = $("#harvestWorkerName");
    const msg = $("#harvestWorkerMsg");
    if (name) {
      name.disabled = false;
      name.readOnly = false;
      name.value = "";
      name.placeholder = "NOMBRE COMPLETO";
      name.setAttribute("autocapitalize", "characters");
    }
    if (msg) {
      msg.textContent =
        key.length === 8
          ? `DNI ${key} · escriba el nombre completo`
          : "Escriba el nombre completo";
    }
    if (focus && name) {
      setTimeout(() => {
        name.focus();
        name.scrollIntoView?.({ block: "center", behavior: "smooth" });
      }, 120);
    }
  }

  function previewHarvestWorker() {
    const dni = String($("#harvestWorkerDni")?.value || "").replace(/\D/g, "");
    if ($("#harvestWorkerDni") && $("#harvestWorkerDni").value !== dni) {
      $("#harvestWorkerDni").value = dni.slice(0, 8);
    }
    const persona =
      lookupPersona(dni) ||
      lookupSupervisor(dni) ||
      lookupSavedSessionWorker(dni);
    const name = $("#harvestWorkerName");
    const msg = $("#harvestWorkerMsg");
    if (name) {
      const canType = dni.length === 8 && !persona;
      if (canType) {
        if (name.disabled) name.value = "";
        name.disabled = false;
        name.placeholder = "NOMBRE COMPLETO";
        forceNameUppercase(name);
      } else {
        name.value = String(persona?.nombre || "").trim().toUpperCase();
        name.disabled = true;
        name.placeholder = "ACTUALIZADO";
      }
    }
    if (msg) {
      if (dni.length && dni.length < 8) {
        msg.textContent = "El DNI debe tener 8 dígitos";
      } else if (dni.length === 8 && lookupSavedSessionWorker(dni) && !lookupPersona(dni) && !lookupSupervisor(dni)) {
        msg.textContent = "DNI guardado · puede agregarlo a este lote";
      } else if (dni.length === 8 && !persona) {
        msg.textContent = "Escriba el nombre completo en mayúsculas";
      } else {
        msg.textContent = "";
      }
    }
  }

  function openManualWorker() {
    const sheet = $("#manualWorker");
    if (!sheet) {
      toast("No se pudo abrir el registro");
      return;
    }
    const typed = String($("#harvestWorkerDni")?.value || "")
      .replace(/\D/g, "")
      .slice(0, 8);
    if ($("#manualWorkerDni")) $("#manualWorkerDni").value = typed;
    if ($("#manualWorkerName")) {
      $("#manualWorkerName").value = String(
        $("#harvestWorkerName")?.value || ""
      ).trim();
    }
    sheet.hidden = false;
    sheet.removeAttribute("hidden");
    sheet.style.display = "flex";
    hydrateIcons(sheet);
    setTimeout(() => {
      const focusEl =
        typed.length === 8 ? $("#manualWorkerName") : $("#manualWorkerDni");
      focusEl?.focus();
    }, 80);
  }

  function closeManualWorker() {
    $("#manualWorkerDni")?.blur();
    $("#manualWorkerNombre")?.blur();
    const sheet = $("#manualWorker");
    if (!sheet) return;
    sheet.hidden = true;
    sheet.setAttribute("hidden", "");
    sheet.style.display = "none";
    resetViewportLayout();
  }

  function isHarvestWorkerInCurrentLote(dni) {
    const key = String(dni || "").replace(/\D/g, "");
    if (key.length !== 8) return false;
    return (state.harvest.workers || []).some((w) => w.dni === key);
  }

  function normalizeWorkerSearchQuery(query) {
    return String(query || "")
      .trim()
      .toUpperCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  }

  function harvestTableSearchQuery() {
    return String($("#harvestTableSearch")?.value || "").trim();
  }

  function workerMatchesTableSearch(worker, query) {
    const raw = String(query || "").trim();
    if (!raw) return true;
    const digits = raw.replace(/\D/g, "");
    const letters = normalizeWorkerSearchQuery(raw.replace(/\d/g, ""));
    const dni = String(worker?.dni || "");
    const nombre = normalizeWorkerSearchQuery(worker?.nombre);
    if (digits.length >= 1 && dni.includes(digits)) return true;
    if (letters.length >= 1 && nombre.includes(letters)) return true;
    if (letters.length >= 1) {
      return nombre
        .split(/\s+/)
        .some((part) => part.startsWith(letters) || part.includes(letters));
    }
    return false;
  }

  function updateHarvestTableSearchMeta(workers, query) {
    const meta = $("#harvestTableSearchMeta");
    if (!meta) return;
    const total = (workers || []).length;
    if (!query || !total) {
      meta.hidden = true;
      meta.textContent = "";
      return;
    }
    const shown = workers.filter((worker) =>
      workerMatchesTableSearch(worker, query)
    ).length;
    meta.hidden = false;
    meta.textContent =
      shown === 1
        ? "1 persona en esta lista"
        : `${shown} de ${total} en esta lista`;
  }

  function clearHarvestTableSearch() {
    const input = $("#harvestTableSearch");
    if (input) input.value = "";
    renderHarvestWorkers();
  }

  function focusHarvestTableSearchMatch() {
    const query = harvestTableSearchQuery();
    if (!query) return;
    const row = $("#harvestWorkers .harvest-worker-row");
    if (!row) {
      toast("No hay coincidencias en esta lista");
      return;
    }
    row.scrollIntoView({ block: "nearest", behavior: "smooth" });
    row.classList.add("is-search-hit");
    window.setTimeout(() => row.classList.remove("is-search-hit"), 1200);
    row.querySelector('[data-harvest-field="manana"]')?.focus();
  }

  function onHarvestTableSearchInput() {
    renderHarvestWorkers();
  }

  function onHarvestTableSearchKeydown(e) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    focusHarvestTableSearchMatch();
  }

  function pushHarvestWorker(dni, nombre, { fromManual = false } = {}) {
    const key = String(dni || "").replace(/\D/g, "");
    const name = String(nombre || "")
      .trim()
      .replace(/\s+/g, " ")
      .toUpperCase();
    if (key.length !== 8) {
      toast("El DNI debe tener exactamente 8 dígitos");
      return false;
    }
    if (name.length < 3) {
      toast("Ingrese el nombre completo");
      return false;
    }
    if (isHarvestWorkerInCurrentLote(key)) {
      toast("Este DNI ya está en este lote · puede usarlo en otro lote");
      return false;
    }
    if (fromManual) {
      rememberSessionPersona(key, name);
    } else {
      rememberPersona(key, name);
    }
    // Queda en el listado de la sesión para Suma / Resta / Descarte.
    rememberSessionWorker(key, name, { manual: !!fromManual });
    state.harvest.workers.push({
      id: uid(),
      dni: key,
      nombre: name,
      manana: 0,
      tarde: 0,
      manual: !!fromManual,
    });
    saveHarvest();
    renderHarvestWorkers();
    return true;
  }

  /**
   * Franja de jarras según reloj local del celular (preciso al minuto).
   * 00:00–12:59 → manana · 13:00–23:59 → tarde
   */
  function harvestJarSlotNow(at = new Date()) {
    const d = at instanceof Date && !Number.isNaN(at.getTime()) ? at : new Date();
    const hour = d.getHours();
    return hour < 13 ? "manana" : "tarde";
  }

  function harvestJarSlotLabel(slot = harvestJarSlotNow()) {
    return slot === "tarde" ? "TARDE" : "MAÑANA";
  }

  function paintHarvestJarSlotHint() {
    /* Franja solo interna: el botón no muestra MAÑANA/TARDE. */
  }

  function ensureHarvestJarSlotHintTimer() {
    /* sin UI de franja */
  }

  /** Suma N jarras al trabajador del lote actual según franja horaria local. */
  function bumpHarvestWorkerJarByQr(dni, amount = 1) {
    const key = String(dni || "").replace(/\D/g, "").slice(0, 8);
    const add = Math.max(0, Math.floor(num(amount)));
    if (key.length !== 8) return { ok: false, reason: "dni" };
    if (add < 1) return { ok: false, reason: "qty" };
    syncHarvestWorkersFromDom();
    const worker = (state.harvest.workers || []).find((w) => w.dni === key);
    if (!worker) return { ok: false, reason: "missing", dni: key };
    const slot = harvestJarSlotNow();
    const cur = Math.max(0, Math.floor(num(worker[slot])));
    worker[slot] = cur + add;
    saveHarvest();
    renderHarvestWorkers();
    return {
      ok: true,
      worker,
      slot,
      label: harvestJarSlotLabel(slot),
      value: worker[slot],
      added: add,
      total: num(worker.manana) + num(worker.tarde),
    };
  }

  function paintWorkerQrSessionMsg() {
    const msg = $("#workerQrMsg");
    if (!msg) return;
    const n = Math.max(0, Math.floor(num(state.workerQrSessionCount)));
    if (n <= 0) {
      msg.textContent = "Escanee el fotocheck · luego escriba la cantidad";
      return;
    }
    msg.textContent =
      n === 1 ? "Se escaneó 1 jarra" : `Se escanearon ${n} jarras`;
  }

  function setWorkerQrQtyVisible(on) {
    const box = $("#workerQrQtyBox");
    if (!box) return;
    box.hidden = !on;
    if (!on) return;
    const hint = $("#workerQrQtyHint");
    const dni = state.workerQrActiveDni;
    const worker = (state.harvest.workers || []).find((w) => w.dni === dni);
    if (hint) {
      hint.textContent = worker
        ? `${String(worker.nombre || "").trim()} · escriba cuántas jarras`
        : "Escanee el fotocheck y escriba el total";
    }
  }

  /** Solo identifica persona (sin +1). La cantidad va en el input. */
  function handleWorkerJarCountQr(raw, key) {
    const msg = $("#workerQrMsg");
    const scanner = state.workerQrScanner;
    const dni = extractDni(raw) || String(key || "").replace(/\D/g, "").slice(0, 8);
    state.lastWorkerQrDni = dni || state.lastWorkerQrDni;
    state.lastWorkerQrAt = Date.now();

    if (!dni || dni.length !== 8) {
      if (msg) msg.textContent = "QR leído · sin DNI válido";
      return;
    }

    const worker = (state.harvest.workers || []).find((w) => w.dni === dni);
    if (!worker) {
      if (msg) msg.textContent = `DNI ${dni} · no está en este lote`;
      toast(`DNI ${dni} · agréguelo arriba primero`);
      playScanBeep(false);
      scanner?.lock?.(1200);
      return;
    }

    const nombre = String(worker.nombre || "").trim();
    const changedPerson =
      !state.workerQrLastCountDni || state.workerQrLastCountDni !== dni;
    state.workerQrActiveDni = dni;
    state.workerQrLastCountDni = dni;
    state.lastProcessedQR = dni;
    setWorkerQrQtyVisible(true);
    paintWorkerQrSessionMsg();
    const hint = $("#workerQrQtyHint");
    if (hint) hint.textContent = `${nombre} · escriba cuántas jarras`;
    if (msg && state.workerQrSessionCount <= 0) {
      msg.textContent = `${nombre} · listo para sumar`;
    }
    if (changedPerson) speakJarCountBot(nombre, state.workerQrSessionCount, true);
    playScanBeep(true);
    scanner?.lock?.(900);
    const input = $("#workerQrQtyInput");
    if (input) {
      input.value = "";
      setTimeout(() => input.focus(), 80);
    }
  }

  function addJarCountFromInput() {
    if (state.workerQrMode !== "count") return;
    const input = $("#workerQrQtyInput");
    const qty = Math.max(0, Math.floor(num(input?.value)));
    const dni = String(state.workerQrActiveDni || "").replace(/\D/g, "");
    if (dni.length !== 8) {
      toast("Primero escanee el fotocheck");
      return;
    }
    if (qty < 1) {
      toast("Escriba cuántas jarras");
      input?.focus();
      return;
    }
    const result = bumpHarvestWorkerJarByQr(dni, qty);
    if (!result.ok) {
      toast(
        result.reason === "missing"
          ? "Esa persona no está en este lote"
          : "No se pudo sumar"
      );
      return;
    }
    const nombre = String(result.worker.nombre || "").trim();
    const changedPerson = false;
    state.workerQrSessionCount =
      Math.max(0, Math.floor(num(state.workerQrSessionCount))) + qty;
    const n = state.workerQrSessionCount;
    paintWorkerQrSessionMsg();
    const hint = $("#workerQrQtyHint");
    if (hint) {
      hint.textContent = `${nombre} · lleva ${result.value} · escriba otra cantidad o escanee otro`;
    }
    toast(
      qty === 1
        ? `+1 jarra · Van ${n}`
        : `+${qty} jarras · Van ${n}`
    );
    speakJarCountBot(nombre, n, changedPerson);
    playScanBeep(true);
    if (input) {
      input.value = "";
      input.focus();
    }
  }

  /**
   * Voz del conteo: 1.ª jarra o cambio de fotocheck → nombre completo;
   * misma persona → solo la cantidad escaneada en esta cámara.
   */
  function speakJarCountBot(nombre, sessionCount, sayName) {
    try {
      const voice = window.QBVoice;
      voice?.unlockVoice?.();
      if (sayName) {
        if (voice?.speakPersonName) {
          voice.speakPersonName(nombre, { force: true });
          return;
        }
        if (!window.speechSynthesis) return;
        const cleaned =
          voice?.prepareSpeakName?.(nombre) || String(nombre || "").trim();
        if (!cleaned) return;
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(cleaned);
        utter.lang = "es-PE";
        window.speechSynthesis.speak(utter);
        return;
      }
      const qty = Math.max(1, Math.floor(num(sessionCount)));
      const phrase = String(qty);
      if (voice?.speak) {
        voice.speak(phrase, { force: true });
        return;
      }
      if (!window.speechSynthesis) return;
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(phrase);
      utter.lang = "es-PE";
      window.speechSynthesis.speak(utter);
    } catch {
      /* sin TTS */
    }
  }

  /** Voz del celular (vendor/voice.js · offline). */
  function speakWorkerRegistered(nombre) {
    try {
      const voice = window.QBVoice;
      if (voice?.speakPersonName) {
        voice.unlockVoice?.();
        voice.speakPersonName(nombre, { prefix: "Registrado" });
        return;
      }
      if (!window.speechSynthesis) return;
      const cleaned =
        voice?.prepareSpeakName?.(nombre) || String(nombre || "").trim();
      const text = cleaned ? `Registrado ${cleaned}` : "";
      if (!text) return;
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = "es-PE";
      utter.rate = 1.02;
      utter.pitch = 1.05;
      window.speechSynthesis.speak(utter);
    } catch {
      /* sin TTS */
    }
  }

  function speakPersonaRepetida() {
    try {
      const voice = window.QBVoice;
      if (voice?.speakRepeated) {
        voice.unlockVoice?.();
        voice.speakRepeated();
        return;
      }
      if (!window.speechSynthesis) return;
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance("Persona repetida");
      utter.lang = "es-PE";
      window.speechSynthesis.speak(utter);
    } catch {
      /* sin TTS */
    }
  }

  function getWorkerQrScanner() {
    const Ctor = window.FieldScanner || window.QBFieldScanner;
    if (!Ctor) return null;
    if (!state.workerQrScanner) {
      state.workerQrScanner = new Ctor();
    }
    return state.workerQrScanner;
  }

  function stopWorkerQrCamera() {
    if (state.workerQrTimer) {
      clearInterval(state.workerQrTimer);
      state.workerQrTimer = 0;
    }
    const scanner = state.workerQrScanner;
    if (scanner) {
      scanner.stop().catch(() => {});
    }
    if (state.workerQrStream) {
      state.workerQrStream.getTracks().forEach((t) => t.stop());
      state.workerQrStream = null;
    }
    const video = $("#workerQrVideo");
    if (video) {
      try {
        video.pause();
        video.srcObject = null;
      } catch {
        /* ignore */
      }
    }
    setWorkerQrActivateVisible_(false);
    const overlay = $("#workerQrOverlay");
    if (overlay) overlay.hidden = true;
    setWorkerQrQtyVisible(false);
    state.workerQrBusy = false;
    state.workerQrActiveDni = "";
    const qtyInput = $("#workerQrQtyInput");
    if (qtyInput) qtyInput.value = "";
  }

  function handleWorkerQrCode(raw, key) {
    if (state.workerQrMode === "count") {
      handleWorkerJarCountQr(raw, key);
      return;
    }

    const msg = $("#workerQrMsg");
    const scanner = state.workerQrScanner;
    const dni = extractDni(raw) || String(key || "").replace(/\D/g, "").slice(0, 8);
    const now = Date.now();
    state.lastWorkerQrDni = dni || state.lastWorkerQrDni;
    state.lastWorkerQrAt = now;

    if (!dni || dni.length !== 8) {
      if (msg) msg.textContent = "QR leído · sin DNI válido";
      return;
    }

    if (isHarvestWorkerInCurrentLote(dni)) {
      state.lastRepeatQR = dni;
      if (msg) msg.textContent = "Persona repetida";
      speakPersonaRepetida();
      playScanBeep(false);
      scanner?.lock?.(1600);
      return;
    }

    const saved = lookupSavedSessionWorker(dni);
    const persona = lookupPersona(dni) || lookupSupervisor(dni) || saved;
    const nombre = String(persona?.nombre || "").trim();
    if (nombre.length < 3) {
      if (msg) msg.textContent = `DNI ${dni} · escriba el nombre completo`;
      toast(`DNI ${dni} · escriba el nombre completo`);
      playScanBeep(true);
      stopWorkerQrCamera();
      unlockHarvestWorkerNameForTyping(dni, { focus: true });
      return;
    }

    const fromManual = !lookupPersona(dni) && !lookupSupervisor(dni);
    scanner?.setBusy?.(true);
    state.workerQrBusy = true;
    try {
      if (!pushHarvestWorker(dni, nombre, { fromManual })) {
        if (isHarvestWorkerInCurrentLote(dni)) {
          state.lastRepeatQR = dni;
          if (msg) msg.textContent = "Persona repetida";
          speakPersonaRepetida();
          playScanBeep(false);
          scanner?.lock?.(1600);
        } else if (msg) {
          msg.textContent = "No se pudo agregar";
        }
        return;
      }
      state.lastProcessedQR = dni;
      state.lastRepeatQR = "";
      if (msg) msg.textContent = `Agregado · ${nombre}`;
      toast(`Agregado · ${nombre}`);
      speakWorkerRegistered(nombre);
      playScanBeep(true);
      scanner?.lock?.(900);
    } finally {
      state.workerQrBusy = false;
      scanner?.setBusy?.(false);
    }
  }

  function isCamDenied_(err) {
    const name = String(err?.name || err?.message || "");
    return /NotAllowed|Permission|Security/i.test(name);
  }

  /** getUserMedia YA (mismo gesto del toque). facingMode environment → fallback video:true */
  function openWorkerCameraPromise_() {
    const md = navigator.mediaDevices;
    if (!md?.getUserMedia) {
      return Promise.reject(new Error("sin_camara"));
    }
    return md
      .getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" } },
      })
      .catch((err) => {
        if (isCamDenied_(err)) throw err;
        return md.getUserMedia({
          audio: false,
          video: { facingMode: "environment" },
        });
      })
      .catch((err) => {
        if (isCamDenied_(err)) throw err;
        return md.getUserMedia({ audio: false, video: true });
      });
  }

  function remountWorkerQrVideo_() {
    const old = $("#workerQrVideo");
    if (!old?.parentElement) return old;
    const neu = document.createElement("video");
    neu.id = "workerQrVideo";
    neu.setAttribute("playsinline", "true");
    neu.setAttribute("webkit-playsinline", "true");
    neu.setAttribute("muted", "");
    neu.setAttribute("autoplay", "");
    neu.muted = true;
    neu.defaultMuted = true;
    neu.playsInline = true;
    neu.autoplay = true;
    old.replaceWith(neu);
    return neu;
  }

  function setWorkerQrActivateVisible_(show) {
    const btn = $("#btnWorkerQrActivate");
    if (!btn) return;
    if (show) {
      btn.hidden = false;
      btn.removeAttribute("hidden");
    } else {
      btn.hidden = true;
    }
  }

  async function startWorkerQrCamera(mode = "add") {
    const overlay = $("#workerQrOverlay");
    let video = $("#workerQrVideo");
    const msg = $("#workerQrMsg");
    const title = $("#workerQrTitle");
    const kicker = $("#workerQrKicker");
    if (!overlay || !video) {
      toast("Cámara no disponible en esta pantalla");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      toast("Este celular no permite cámara");
      return;
    }
    if (
      !window.isSecureContext &&
      location.hostname !== "localhost" &&
      location.hostname !== "127.0.0.1"
    ) {
      toast("La cámara requiere HTTPS · abra desde Netlify");
      return;
    }

    state.workerQrMode = mode === "count" ? "count" : "add";
    const counting = state.workerQrMode === "count";
    if (counting && !(state.harvest.workers || []).length) {
      toast("Primero agregue trabajadores a este lote");
      setWorkerQrQtyVisible(false);
      return;
    }

    // 1) ABRIR CÁMARA YA — sin await previos (Chrome/Safari/PWA)
    const camPromise = openWorkerCameraPromise_();

    unlockVersionUi_();
    if (counting) {
      state.workerQrSessionCount = 0;
      state.workerQrLastCountDni = "";
      state.workerQrActiveDni = "";
    }
    paintHarvestJarSlotHint();
    setWorkerQrQtyVisible(counting);
    window.QBVoice?.unlockVoice?.();

    // Cortar anterior SIN await
    try {
      state.workerQrScanner?._cutStream?.();
    } catch {
      /* ignore */
    }
    try {
      state.workerQrScanner?.stop?.(true);
    } catch {
      /* ignore */
    }
    if (state.workerQrStream && state.workerQrStream !== state.workerQrScanner?.stream) {
      try {
        state.workerQrStream.getTracks().forEach((t) => t.stop());
      } catch {
        /* ignore */
      }
    }
    state.workerQrScanner = null;
    state.workerQrStream = null;

    // iPhone: remount del <video> evita preview negro “pegado”
    video = remountWorkerQrVideo_() || video;
    prepCameraVideoEl_(video);

    overlay.hidden = false;
    overlay.removeAttribute("hidden");
    hydrateIcons(overlay);
    setWorkerQrActivateVisible_(false);
    if (kicker) kicker.textContent = counting ? "SUMA DE JARRAS" : "CARNET QR";
    if (title) {
      title.textContent = counting ? "Contar jarras" : "Escanear trabajador";
    }
    if (msg) msg.textContent = "Activando cámara…";

    const scanner = getWorkerQrScanner();
    if (!scanner) {
      toast("Escáner QR no cargó · recargue la app");
      try {
        (await camPromise).getTracks().forEach((t) => t.stop());
      } catch {
        /* ignore */
      }
      return;
    }
    // jsQR en paralelo (BarcodeDetector si existe; si no, jsQR)
    scanner.ensureJsQr?.().catch(() => {});

    const onCode = (text, key) => handleWorkerQrCode(text, key);
    const onBusy = () => {
      if (msg && !state.workerQrBusy) {
        msg.textContent = "Espere… procesando";
      }
    };

    try {
      const stream = await camPromise;
      stream.getVideoTracks().forEach((t) => {
        try {
          t.enabled = true;
        } catch {
          /* ignore */
        }
      });

      video.srcObject = stream;
      state.workerQrStream = stream;
      try {
        await video.play();
      } catch {
        await new Promise((r) => requestAnimationFrame(r));
        try {
          await video.play();
        } catch {
          /* iOS a veces play()-reject con frames igual */
        }
      }

      await waitVideoFrames_(video, 2500);

      // Si negro: reintento video:true (permiso ya otorgado)
      if (!(video.videoWidth > 1)) {
        if (msg) msg.textContent = "Reactivando cámara…";
        try {
          stream.getTracks().forEach((t) => t.stop());
        } catch {
          /* ignore */
        }
        const stream2 = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: true,
        });
        stream2.getVideoTracks().forEach((t) => {
          try {
            t.enabled = true;
          } catch {
            /* ignore */
          }
        });
        video = remountWorkerQrVideo_() || video;
        prepCameraVideoEl_(video);
        video.srcObject = stream2;
        state.workerQrStream = stream2;
        try {
          await video.play();
        } catch {
          /* ignore */
        }
        await waitVideoFrames_(video, 2500);
      }

      if (!(video.videoWidth > 1)) {
        setWorkerQrActivateVisible_(true);
        if (msg) {
          msg.textContent = "Toque «Activar cámara» en el recuadro";
        }
        toast("Toque Activar cámara");
        return;
      }

      // 2) Escanear QR: BarcodeDetector nativo o jsQR de respaldo
      await scanner.startWithStream(video, state.workerQrStream, onCode, onBusy);
      setWorkerQrActivateVisible_(false);
      window.QBVoice?.unlockVoice?.();
      if (counting) {
        window.QBVoice?.speak?.("Listo para contar", { force: true });
      }

      if (msg) {
        msg.textContent = counting
          ? "Escanee el fotocheck · luego escriba la cantidad"
          : "Apunte al carnet · se agrega solo";
      }
      if (counting) {
        const hint = $("#workerQrQtyHint");
        if (hint) hint.textContent = "Escanee el fotocheck y escriba el total";
        const qtyInput = $("#workerQrQtyInput");
        if (qtyInput) qtyInput.value = "";
      }
    } catch (err) {
      if (msg) {
        msg.textContent = isCamDenied_(err)
          ? "Permiso de cámara denegado · actívelo en Ajustes"
          : "Toque «Activar cámara» en el recuadro";
      }
      toast(
        isCamDenied_(err)
          ? "Active el permiso de cámara en el celular"
          : "Toque Activar cámara"
      );
      setWorkerQrActivateVisible_(true);
      try {
        video.srcObject = null;
      } catch {
        /* ignore */
      }
    }
  }

  function copyYesterdayWorkers() {
    openWorkerPick();
  }

  function hideHarvestCopyEmptyTip() {
    const tip = $("#harvestCopyEmptyTip");
    if (tip) tip.hidden = true;
    clearTimeout(hideHarvestCopyEmptyTip._t);
  }

  function showHarvestCopyEmptyTip() {
    const tip = $("#harvestCopyEmptyTip");
    if (!tip) {
      toast("Aún no tenemos registros");
      return;
    }
    tip.hidden = false;
    tip.removeAttribute("hidden");
    hydrateIcons(tip);
    clearTimeout(hideHarvestCopyEmptyTip._t);
    hideHarvestCopyEmptyTip._t = setTimeout(hideHarvestCopyEmptyTip, 3500);
  }

  function localSavedWorkersPool() {
    const current = new Set(
      (state.harvest.workers || []).map((worker) =>
        String(worker.dni || "").replace(/\D/g, "")
      )
    );
    return Object.entries(state.sessionWorkers || {})
      .map(([dni, info]) => {
        const key = String(dni || "").replace(/\D/g, "");
        const nombre = String(info?.nombre || "").trim().toUpperCase();
        if (key.length !== 8 || !nombre || current.has(key)) return null;
        return {
          dni: key,
          nombre,
          source: info?.manual ? "Manual" : "Guardado",
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  }

  function openWorkerPick() {
    const sheet = $("#workerPick");
    const list = $("#workerPickList");
    if (!sheet || !list) {
      toast("No se pudo abrir la lista");
      return;
    }
    const pool = localSavedWorkersPool();
    if (!pool.length) {
      showHarvestCopyEmptyTip();
      return;
    }
    hideHarvestCopyEmptyTip();
    state.workerPickSelected = new Set();
    if ($("#workerPickAll")) $("#workerPickAll").checked = false;
    if ($("#workerPickQuery")) $("#workerPickQuery").value = "";
    renderWorkerPickList(pool);
    sheet.hidden = false;
    sheet.removeAttribute("hidden");
    hydrateIcons(sheet);
    setTimeout(() => $("#workerPickQuery")?.focus(), 80);
  }

  function syncWorkerPickAllCheckbox(visibleDnis) {
    const allBox = $("#workerPickAll");
    if (!allBox) return;
    const selected = state.workerPickSelected || new Set();
    allBox.checked =
      visibleDnis.length > 0 && visibleDnis.every((dni) => selected.has(dni));
  }

  function renderWorkerPickList(pool, query = "") {
    const list = $("#workerPickList");
    if (!list) return;
    if (!(state.workerPickSelected instanceof Set)) {
      state.workerPickSelected = new Set();
    }
    const selected = state.workerPickSelected;
    const q = String(query || "")
      .trim()
      .toUpperCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
    const filtered = !q
      ? pool
      : pool.filter((worker) => {
          const nombre = String(worker.nombre || "")
            .toUpperCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "");
          const dni = String(worker.dni || "");
          return nombre.includes(q) || dni.includes(q.replace(/\D/g, "") || q);
        });
    if (!filtered.length) {
      list.innerHTML =
        '<div class="check-pick-empty">No hay coincidencias con esa búsqueda.</div>';
      syncWorkerPickAllCheckbox([]);
      return;
    }
    list.innerHTML = filtered
      .map((worker) => {
        const checked = selected.has(worker.dni) ? " checked" : "";
        return `<label class="check-pick-item">
          <input type="checkbox" data-pick-dni="${escapeHtml(worker.dni)}"${checked} />
          <span>
            <strong>${escapeHtml(worker.nombre)}</strong>
            <small>DNI ${escapeHtml(worker.dni)}${
          worker.source ? ` · ${escapeHtml(worker.source)}` : ""
        }</small>
          </span>
        </label>`;
      })
      .join("");
    syncWorkerPickAllCheckbox(filtered.map((w) => w.dni));
  }

  function filterWorkerPickList() {
    renderWorkerPickList(
      localSavedWorkersPool(),
      $("#workerPickQuery")?.value || ""
    );
  }

  function closeWorkerPick() {
    hideHarvestCopyEmptyTip();
    state.workerPickSelected = new Set();
    const sheet = $("#workerPick");
    if (!sheet) return;
    sheet.hidden = true;
    sheet.setAttribute("hidden", "");
    resetViewportLayout();
  }

  function applyWorkerPick() {
    const selected = state.workerPickSelected;
    const dnis =
      selected instanceof Set && selected.size
        ? [...selected]
        : $$("#workerPickList [data-pick-dni]:checked").map(
            (input) => input.dataset.pickDni
          );
    if (!dnis.length) {
      toast("Seleccione al menos un trabajador");
      return;
    }
    const pool = new Map(
      localSavedWorkersPool().map((worker) => [worker.dni, worker])
    );
    let added = 0;
    dnis.forEach((dni) => {
      const worker = pool.get(String(dni || "").replace(/\D/g, ""));
      if (!worker) return;
      if (pushHarvestWorker(worker.dni, worker.nombre)) added += 1;
    });
    closeWorkerPick();
    if (!added) {
      toast("Esos trabajadores ya están en este lote");
      return;
    }
    toast(
      `${added} trabajador${added === 1 ? "" : "es"} agregado${added === 1 ? "" : "s"} a ${harvestTypeShort(state.harvest.tipo)}`
    );
  }

  function addHarvestWorker() {
    const dni = String($("#harvestWorkerDni")?.value || "").replace(/\D/g, "");
    const saved = lookupSavedSessionWorker(dni);
    const persona = lookupPersona(dni) || lookupSupervisor(dni) || saved;
    const typedName = String($("#harvestWorkerName")?.value || "")
      .trim()
      .replace(/\s+/g, " ")
      .toUpperCase();
    const msg = $("#harvestWorkerMsg");
    if (dni.length !== 8) {
      if (msg) msg.textContent = "El DNI debe tener exactamente 8 dígitos";
      return;
    }
    const nombre = String(persona?.nombre || typedName || "").trim();
    if (nombre.length < 3) {
      const name = $("#harvestWorkerName");
      if (name) {
        name.disabled = false;
        name.focus();
      }
      if (msg) {
        msg.textContent = "Escriba el nombre o toque el ícono de usuarios";
      }
      return;
    }
    const fromManual =
      !lookupPersona(dni) && !lookupSupervisor(dni) && (!saved || !!typedName);
    if (!pushHarvestWorker(dni, nombre, { fromManual })) {
      if (msg && isHarvestWorkerInCurrentLote(dni)) {
        msg.textContent = "Este DNI ya está en este lote · puede usarlo en otro lote";
      }
      return;
    }
    if ($("#harvestWorkerDni")) $("#harvestWorkerDni").value = "";
    if ($("#harvestWorkerName")) {
      $("#harvestWorkerName").value = "";
      $("#harvestWorkerName").disabled = true;
      $("#harvestWorkerName").placeholder = "ACTUALIZADO";
    }
    if (msg) msg.textContent = "";
    $("#harvestWorkerDni")?.focus();
    toast(`Agregado · ${nombre}`);
    speakWorkerRegistered(nombre);
  }

  function saveManualWorker(e) {
    e?.preventDefault?.();
    const dni = String($("#manualWorkerDni")?.value || "")
      .replace(/\D/g, "")
      .slice(0, 8);
    const nombre = String($("#manualWorkerName")?.value || "").trim();
    if ($("#manualWorkerDni")) $("#manualWorkerDni").value = dni;
    if (dni.length !== 8) {
      toast("El DNI debe tener exactamente 8 dígitos");
      $("#manualWorkerDni")?.focus();
      return;
    }
    if (nombre.length < 3) {
      toast("Ingrese el nombre completo");
      $("#manualWorkerName")?.focus();
      return;
    }
    if (!pushHarvestWorker(dni, nombre, { fromManual: true })) return;
    if ($("#harvestWorkerDni")) $("#harvestWorkerDni").value = "";
    if ($("#harvestWorkerName")) $("#harvestWorkerName").value = "";
    if ($("#harvestWorkerMsg")) $("#harvestWorkerMsg").textContent = "";
    closeManualWorker();
    toast(`Agregado · ${nombre}`);
    speakWorkerRegistered(nombre);
    const identity = state.identity || getIdentity() || {};
    enqueueCloudData(
      "registrarManual",
      {
        fecha: todayISO(),
        horaGuardado: new Date().toISOString(),
        dni,
        nombre: nombre.toUpperCase(),
        supervisorDni: String(identity.dni || "").replace(/\D/g, ""),
        supervisorNombre: String(identity.nombre || "").trim().toUpperCase(),
      },
      `manual:${dni}`
    );
    flushCloudDataQueue().catch(() => {});
    toast(
      navigator.onLine
        ? "Trabajador guardado · enviando a Data Manuales"
        : "Trabajador guardado · pendiente de sincronizar"
    );
  }

  function onHarvestWorkersInput(e) {
    const input = e.target.closest("[data-harvest-field]");
    if (!input) return;
    const row = input.closest("[data-worker-id]");
    const worker = state.harvest.workers.find((w) => w.id === row?.dataset.workerId);
    if (!worker) return;
    const field = input.dataset.harvestField;
    const raw = String(input.value || "").trim();
    worker[field] = raw === "" ? 0 : Math.max(0, num(raw));
    // Si quedó vacío o en cero, deja solo el placeholder "00".
    if (!worker[field]) input.value = "";
    const totalEl = row.querySelector(".harvest-worker-total");
    if (totalEl) totalEl.textContent = fmt(num(worker.manana) + num(worker.tarde));
    if ($("#harvestGrandTotal")) $("#harvestGrandTotal").textContent = fmt(harvestTotal());
    saveHarvest();
  }

  function onHarvestWorkersClick(e) {
    const personBtn = e.target.closest("[data-worker-id-open]");
    if (personBtn) {
      const row = personBtn.closest("[data-worker-id]");
      const worker = state.harvest.workers.find((w) => w.id === row?.dataset.workerId);
      if (worker) openWorkerIdModal(worker);
      return;
    }
    const btn = e.target.closest("[data-harvest-remove]");
    if (!btn) return;
    const row = btn.closest("[data-worker-id]");
    const worker = state.harvest.workers.find((w) => w.id === row?.dataset.workerId);
    if (!worker) return;
    confirmModal(
      "Quitar trabajador",
      `¿Quitar a ${worker.nombre} del registro de hoy?`,
      () => {
        state.harvest.workers = state.harvest.workers.filter(
          (w) => w.id !== worker.id
        );
        saveHarvest();
        renderHarvestWorkers();
        alertOk("Trabajador quitado", worker.nombre || "");
      }
    );
  }

  function openWorkerIdModal(worker) {
    const sheet = $("#workerIdModal");
    if (!sheet || !worker) return;
    const nombre = String(worker.nombre || "SIN NOMBRE").trim().toUpperCase();
    const dni = String(worker.dni || "").replace(/\D/g, "") || "—";
    if ($("#workerIdModalName")) $("#workerIdModalName").textContent = nombre;
    if ($("#workerIdModalDni")) $("#workerIdModalDni").textContent = dni;
    sheet.hidden = false;
    sheet.removeAttribute("hidden");
    sheet.style.display = "flex";
    hydrateIcons(sheet);
  }

  function closeWorkerIdModal() {
    const sheet = $("#workerIdModal");
    if (!sheet) return;
    sheet.hidden = true;
    sheet.setAttribute("hidden", "");
    sheet.style.display = "none";
    resetViewportLayout();
  }

  function toast(msg) {
    const el = $("#toast");
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => {
      el.hidden = true;
    }, 2800);
  }

  /** Pide permiso de notificaciones del sistema (una vez, tras login / primer uso). */
  async function ensureNotifyPermission() {
    if (typeof Notification === "undefined") return false;
    if (Notification.permission === "granted") return true;
    if (Notification.permission === "denied") return false;
    try {
      const result = await Notification.requestPermission();
      return result === "granted";
    } catch {
      return false;
    }
  }

  /**
   * Aviso al supervisor: toast en pantalla + notificación del celular
   * (si dio permiso). Sirve cuando suben pendientes en segundo plano.
   */
  function notifyUser(title, body, opts = {}) {
    const msg = String(body || title || "").trim();
    if (msg) toast(msg);
    if (typeof Notification === "undefined") return;
    if (Notification.permission !== "granted") return;
    const payload = {
      type: "SHOW_NOTIFICATION",
      title: String(title || "Q Berries"),
      body: msg,
      tag: String(opts.tag || "qb-upload"),
      url: String(opts.url || "/registro/"),
    };
    try {
      if (navigator.serviceWorker?.controller) {
        navigator.serviceWorker.controller.postMessage(payload);
        return;
      }
    } catch {
      /* fall through */
    }
    try {
      const n = new Notification(payload.title, {
        body: payload.body,
        tag: payload.tag,
        icon: "/assets/icon-192.png",
      });
      setTimeout(() => {
        try {
          n.close();
        } catch {
          /* ignore */
        }
      }, 8000);
    } catch {
      /* ignore */
    }
  }

  function swalReady() {
    return typeof window.Swal !== "undefined" && typeof window.Swal.fire === "function";
  }

  /** Confirmaciones bonitas (SweetAlert2). Si no carga, usa el modal clásico. */
  function confirmModal(title, body, onOk, okLabel = "Eliminar") {
    const label = String(okLabel || "Eliminar");
    const danger = /eliminar|quitar|vaciar|borrar|cerrar/i.test(
      `${title} ${label}`
    );

    if (swalReady()) {
      window.Swal.fire({
        title: String(title || "Confirmar"),
        text: String(body || ""),
        icon: danger ? "warning" : "question",
        showCancelButton: true,
        focusCancel: true,
        reverseButtons: true,
        confirmButtonText: label,
        cancelButtonText: "Cancelar",
        buttonsStyling: false,
        customClass: {
          popup: "qb-swal",
          title: "qb-swal-title",
          htmlContainer: "qb-swal-text",
          actions: "qb-swal-actions",
          confirmButton: danger
            ? "qb-swal-btn qb-swal-btn--danger"
            : "qb-swal-btn qb-swal-btn--ok",
          cancelButton: "qb-swal-btn qb-swal-btn--cancel",
          icon: "qb-swal-icon",
        },
      }).then((result) => {
        if (result.isConfirmed && typeof onOk === "function") onOk();
      });
      return;
    }

    const modal = $("#modal");
    const modalTitle = $("#modalTitle");
    const modalBody = $("#modalBody");
    const modalOk = $("#modalOk");
    if (!modal || !modalTitle || !modalBody) {
      if (typeof onOk === "function" && window.confirm(`${title}\n\n${body}`)) {
        onOk();
      }
      return;
    }
    modalTitle.textContent = title;
    modalBody.textContent = body;
    if (modalOk) modalOk.textContent = label;
    state.pendingConfirm = onOk;
    modal.hidden = false;
  }

  /** Aviso rápido OK (éxito / info) con SweetAlert si está disponible. */
  function alertOk(title, text = "") {
    if (!swalReady()) {
      toast(text || title);
      return;
    }
    window.Swal.fire({
      icon: "success",
      title: String(title || "Listo"),
      text: String(text || ""),
      timer: 1800,
      showConfirmButton: false,
      buttonsStyling: false,
      customClass: {
        popup: "qb-swal qb-swal--toastish",
        title: "qb-swal-title",
        htmlContainer: "qb-swal-text",
        icon: "qb-swal-icon",
      },
    });
  }
  function closeModal() {
    const modal = $("#modal");
    if (modal) modal.hidden = true;
    state.pendingConfirm = null;
    resetViewportLayout();
  }
  function closeSheets() {
    $$(".sheet").forEach((s) => (s.hidden = true));
  }
  function openSheet(id) {
    closeSheets();
    const el = document.getElementById(id);
    if (el) el.hidden = false;
  }

  function totals() {
    return state.guias.reduce(
      (acc, g) => {
        acc.jarras += num(g.jarras);
        acc.jabas += num(g.jabas);
        acc.guias += 1;
        return acc;
      },
      { guias: 0, jarras: 0, jabas: 0, cantidad: 0 }
    );
  }

  function updateKpis() {
    const t = totals();
    t.cantidad = t.jarras;
    const g = $("#kpiGuias");
    const gh = $("#kpiGuiasHero");
    const j = $("#kpiJarras");
    const b = $("#kpiJabas");
    const fj = $("#guidesFooterJarras");
    const fjb = $("#guidesFooterJabas");
    if (g) g.textContent = fmt(t.guias);
    if (gh) gh.textContent = `GUÍAS: ${String(t.guias).padStart(2, "0")}`;
    if (j) j.textContent = fmt(t.jarras);
    if (b) b.textContent = fmt(t.jabas);
    if (fj) fj.textContent = fmt(t.jarras);
    if (fjb) fjb.textContent = fmt(t.jabas);
  }

  function updateMeta() {
    /* Totales solo en el panel inferior (KPI). */
  }

  function updateClock() {
    syncAppDayRollover({ silent: true });
    renderDateWidgets(state.session.fecha || todayISO());
  }

  function totalPendingUploads() {
    return (
      loadVinculoQueue().length +
      loadCloudDataQueue().length +
      loadDriveQueue().length
    );
  }

  /** Avisa al pasar de N>0 a 0 pendientes (todo subió bien). */
  function notifyPendingClearedIfNeeded(pending) {
    const prev = state.lastPendingTotal;
    state.lastPendingTotal = pending;
    if (typeof prev !== "number") return;
    if (!(prev > 0 && pending === 0)) return;
    if (!navigator.onLine) return;
    ensureNotifyPermission().catch(() => {});
    notifyUser("Q Berries · Listo", "Sin pendientes · todo subió bien", {
      tag: "qb-pending-cleared",
    });
  }

  function updateNetworkUI() {
    state.online = navigator.onLine;
    const vinculoPending = loadVinculoQueue().length;
    const cloudPending = loadCloudDataQueue().length;
    const drivePending = loadDriveQueue().length;
    const pending = vinculoPending + cloudPending + drivePending;
    notifyPendingClearedIfNeeded(pending);
    const onlineLabel = state.online ? "Con internet" : "Sin internet";
    const pendingLabel = `${pending} pendiente${pending === 1 ? "" : "s"}`;
    let label = onlineLabel;
    let mode = "is-online";
    if (!state.online) {
      label = pending ? "Sin internet · pendiente" : "Sin internet";
      mode = "is-offline";
    } else if (pending) {
      label = `Pendiente · ${pending}`;
      mode = "is-pending";
    } else if (isNativeApp() && state.cloudApi) {
      label = "Con internet · nube OK";
      mode = "is-online";
    } else if (isNativeApp() && !state.cloudApi) {
      label = "Con internet · sin nube";
      mode = "is-pending";
    }

    document.querySelectorAll("#netPill, [data-net-status]").forEach((pill) => {
      pill.classList.remove("is-online", "is-offline", "is-pending");
      pill.classList.add(mode);
      pill.title = label;
      const txt = pill.querySelector(".status-text");
      if (txt) txt.textContent = label;
    });

    document.querySelectorAll("[data-net-online]").forEach((el) => {
      el.classList.toggle("is-online", !!state.online);
      el.classList.toggle("is-offline", !state.online);
      const t = el.querySelector(".net-online-text");
      if (t) t.textContent = onlineLabel;
      el.title = onlineLabel;
    });
    document.querySelectorAll("[data-net-pending]").forEach((el) => {
      el.classList.toggle("has-pending", pending > 0);
      const t = el.querySelector(".net-pending-text");
      if (t) t.textContent = pendingLabel;
      el.title = pendingLabel;
    });

    const chip = $("#netChip");
    const text = $("#netChipText");
    const lock = $("#netBadgeLock");
    if (chip) {
      chip.classList.toggle("is-offline", !state.online);
      chip.classList.toggle("is-pending", !!state.online && pending > 0);
    }
    if (text) text.textContent = label;
    const chipIco = $("#netChipIco");
    if (chipIco) {
      chipIco.innerHTML = ico(
        !state.online ? "wifiOff" : pending ? "cloud" : "wifi",
        "ico"
      );
    }
    if (lock) {
      lock.innerHTML = `${ico(state.online ? "wifi" : "wifiOff", "ico")} ${label}`;
    }
    const hint = $("#offlineHint");
    if (hint) {
      const parts = [];
      if (cloudPending) parts.push(`${cloudPending} guía(s)/dato(s)`);
      if (vinculoPending) parts.push(`${vinculoPending} vínculo(s)`);
      if (drivePending) parts.push(`${drivePending} Excel`);
      const detail = parts.length ? parts.join(" · ") : "";
      hint.textContent = !state.online
        ? "Sin internet · se guarda local y sube solo"
        : pending
          ? detail
            ? `${pending} pendiente(s): ${detail}`
            : `${pending} pendiente(s) de subir`
          : "Conectado · puede subir a la nube";
    }
    updateClock();
  }

  function fieldRow(icon, label, field, value, opts = {}) {
    const type = opts.type || "text";
    const extra = opts.extra || "";
    const emptyQty =
      type === "number" &&
      (value === "" || value == null || String(value).trim() === "" || num(value) === 0);
    const ph = opts.placeholder || (type === "number" ? "00" : "");
    const valueAttr = emptyQty
      ? ""
      : value !== "" && value != null
        ? ` value="${escapeHtml(value)}"`
        : "";
    return `
      <label class="guia-field">
        <span class="gf-label">${ico(icon, "ico ico-sm")} ${label}</span>
        <input data-field="${field}" type="${type}"${valueAttr} placeholder="${escapeHtml(ph)}" autocomplete="off" ${extra} />
      </label>`;
  }

  function renderCards() {
    const root = $("#cards");
    if (!root) return;
    const saved = snapshotScrollers();
    if (!state.guias.length) {
      root.innerHTML = `<div class="empty">${ico("clipboard", "ico")}<br/>Sin guías aún.<br/>Toque abajo para agregar una.</div>`;
      state.expandedGuiaId = null;
      state._guidesWarmed = true;
      updateKpis();
      updateMeta();
      restoreScrollers(saved);
      return;
    }

    root.innerHTML = state.guias
      .map((g, idx) => {
        const loteTriggerLabel = g.lote
          ? `Lote ${g.lote} · ${g.modulo || "—"} · T${g.turno || "—"}`
          : "Buscar lote";
        const numVal = formatNumeroGuiaInput(g.numeroGuia);
        const isOpen = g.id === state.expandedGuiaId;
        const collapsed = isOpen ? "" : " is-collapsed";
        return `
        <section class="guides-card harvest-field-card${collapsed}" data-id="${g.id}">
          <header class="guides-card-head">
            <div class="guides-card-index" aria-hidden="true">${String(idx + 1).padStart(2, "0")}</div>
            <div class="guides-num-wrap">
              <span class="guides-num-label">GUÍA</span>
              <div class="guides-num-field${numVal ? " is-filled" : ""}">
                <span class="guides-num-prefix">N°</span>
                <input
                  data-field="numeroGuia"
                  type="text"
                  inputmode="numeric"
                  maxlength="${GUIA_NUM_LEN}"
                  placeholder="0000000"
                  value="${escapeHtml(numVal)}"
                  aria-label="Número de guía"
                  autocomplete="off"
                />
              </div>
            </div>
            <div class="guides-fundo-field">
              <span class="guides-num-label">FUNDO</span>
              <button type="button" class="guides-fundo-card-btn${normalizeFundo(g.fundo) ? " is-filled" : ""}" data-pick="fundo" aria-label="Seleccionar fundo">
                <span>${escapeHtml(displayFundoCompact(g.fundo) || "—")}</span>
              </button>
            </div>
            <button
              type="button"
              class="guides-card-toggle"
              data-act="toggle-guia"
              aria-label="Expandir o colapsar guía"
              aria-expanded="${isOpen ? "true" : "false"}"
            >
              <span data-icon="chevronDown"></span>
            </button>
            <button type="button" class="guides-card-del" data-act="del-guia" aria-label="Quitar guía">
              <span data-icon="trash"></span>
            </button>
          </header>

          <div class="guides-card-body">
            <div class="harvest-section-title">
              <div>
                <small>UBICACIÓN DE COSECHA</small>
                <h2>Seleccione el lote</h2>
          </div>
              </div>
            <label class="harvest-lote-control">
              <span class="sr-only">Lote</span>
              <button type="button" class="select-trigger harvest-lote-trigger" data-pick="lote" aria-label="Seleccionar lote">
                <span class="${g.lote ? "" : "ph"}">${escapeHtml(loteTriggerLabel)}</span>
                <span class="chev" data-icon="search"></span>
              </button>
            </label>
            <div class="harvest-location-grid">
              <div><small>MODULO</small><strong>${escapeHtml(g.modulo || "—")}</strong></div>
              <div><small>TURNO</small><strong>${escapeHtml(g.turno || "—")}</strong></div>
              <div><small>VARIEDAD</small><strong>${escapeHtml(g.variedad || "—")}</strong></div>
            </div>

            <div class="harvest-section-title guides-section-gap">
              <div>
                <small>CANTIDADES</small>
                <h2>1 jaba = 12 jarras</h2>
          </div>
          </div>
            <div class="harvest-add-box guides-qty-box">
              <div class="guides-qty-grid">
              <label class="guides-qty-field">
                <span>Jarras</span>
                <input data-field="jarras" type="number" inputmode="numeric" min="0" step="1" placeholder="00" value="${num(g.jarras) > 0 ? num(g.jarras) : ""}" autocomplete="off" />
              </label>
              <label class="guides-qty-field">
                <span>Jabas</span>
                <input data-field="jabas" type="number" inputmode="numeric" min="0" step="1" placeholder="00" value="${num(g.jabas) > 0 ? num(g.jabas) : ""}" autocomplete="off" />
              </label>
              </div>
            </div>
          </div>
        </section>`;
      })
      .join("");

    hydrateIcons(root);
    state._guidesWarmed = true;
    updateKpis();
    updateMeta();
    renderGuidesMeta();
    restoreScrollers(saved);
  }

  function addGuiaAndOpen() {
    const nueva = emptyGuia();
    state.guias.push(nueva);
    state.expandedGuiaId = nueva.id;
    saveStore();
    renderCards();
    renderGuidesMeta();
    $("#cards")?.lastElementChild?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function findGuia(id) {
    return state.guias.find((g) => g.id === id);
  }

  function parseHHMM(value) {
    const m = String(value || "")
      .trim()
      .match(/^(\d{1,2})\s*:\s*(\d{1,2})/);
    if (!m) return null;
    const hh = Math.max(0, Math.min(23, num(m[1])));
    const mm = Math.max(0, Math.min(59, num(m[2])));
    return { hh, mm };
  }

  function formatHHMM(hh, mm) {
    const H = String(Math.max(0, Math.min(23, num(hh)))).padStart(2, "0");
    const M = String(Math.max(0, Math.min(59, num(mm)))).padStart(2, "0");
    return `${H}:${M}`;
  }

  function roundMinutesTo5(hh, mm) {
    const total = Math.max(0, Math.min(23, num(hh))) * 60 + Math.max(0, Math.min(59, num(mm)));
    const rounded = Math.round(total / 5) * 5;
    const hh2 = Math.floor(rounded / 60) % 24;
    const mm2 = rounded % 60;
    return { hh: hh2, mm: mm2 };
  }

  function syncHoraPickerUI() {
    const modal = $("#horaPickerModal");
    if (!modal || modal.hidden) return;
    const draft = state.timePickerDraft;
    if (!draft) return;
    const hh = String(draft.hh).padStart(2, "0");
    const mm = String(draft.mm).padStart(2, "0");
    $("#horaPickerHour") && ($("#horaPickerHour").textContent = hh);
    $("#horaPickerMin") && ($("#horaPickerMin").textContent = mm);
    $("#horaPickerNow") && ($("#horaPickerNow").textContent = `${hh}:${mm}`);
  }

  function openHoraRecojoPicker(guiaId) {
    const modal = $("#horaPickerModal");
    if (!modal) return;
    const guia = findGuia(guiaId);
    if (!guia) return;
    const parsed = parseHHMM(guia.horaRecojo);
    const d = new Date();
    const hh = parsed ? parsed.hh : d.getHours();
    const mm = parsed ? parsed.mm : d.getMinutes();

    state.timePicker = { guiaId };
    state.timePickerDraft = { hh, mm };

    modal.hidden = false;
    modal.removeAttribute("hidden");
    modal.style.display = "grid";
    syncHoraPickerUI();
    resetViewportLayout();
  }

  function closeHoraRecojoPicker() {
    const modal = $("#horaPickerModal");
    if (!modal) return;
    modal.hidden = true;
    modal.setAttribute("hidden", "");
    modal.style.display = "none";
    state.timePicker = null;
    state.timePickerDraft = null;
    resetViewportLayout();
  }

  function applyHoraRecojoFromPicker({ roundTo5 = false } = {}) {
    const ctx = state.timePicker;
    const guia = ctx ? findGuia(ctx.guiaId) : null;
    const draft = state.timePickerDraft;
    if (!guia || !draft) return;

    let hh = draft.hh;
    let mm = draft.mm;
    if (roundTo5) {
      const r = roundMinutesTo5(hh, mm);
      hh = r.hh;
      mm = r.mm;
    }

    guia.horaRecojo = formatHHMM(hh, mm);

    const article = $(`#cards [data-id="${guia.id}"]`);
    const input = article?.querySelector('input[data-field="horaRecojo"]');
    if (input) input.value = guia.horaRecojo;

    saveStore();
    updateKpis();
    updateMeta();
    if ($("#guidesSummaryModal") && !$("#guidesSummaryModal").hidden) {
      renderGuidesSummaryCard();
    }

    closeHoraRecojoPicker();
  }

  function applyJabaJarra(el, guia) {
    const field = el.dataset.field;
    if (field === "jabas") {
      const raw = String(el.value || "").replace(/[^\d.]/g, "");
      const n = raw === "" ? 0 : num(raw);
      guia.jabas = n > 0 ? n : "";
      if (!n) el.value = "";
      const article = el.closest(".guides-card");
      const jarrasInput = article?.querySelector('[data-field="jarras"]');
      if (n > 0) {
        guia.jarras = n * JARRAS_POR_JABA;
        if (jarrasInput) jarrasInput.value = String(guia.jarras);
      } else {
        guia.jarras = "";
        if (jarrasInput) jarrasInput.value = "";
      }
    } else if (field === "jarras") {
      const raw = String(el.value || "").replace(/[^\d.]/g, "");
      const n = raw === "" ? 0 : num(raw);
      guia.jarras = n > 0 ? n : "";
      if (!n) el.value = "";
    }
  }

  function onCardsClick(e) {
    const pickBtn = e.target.closest("[data-pick]");
    if (pickBtn) {
      const article = pickBtn.closest(".guides-card");
      const guia = findGuia(article?.dataset.id);
      const kind = pickBtn.dataset.pick;
      if (guia && (kind === "lote" || kind === "fundo")) {
        openPicker(kind, guia.id);
      }
      return;
    }

    const btn = e.target.closest("[data-act]");
    if (!btn) return;
    const act = btn.dataset.act;

    if (act === "add-guia") {
      if (!requireQrLogin()) return;
      addGuiaAndOpen();
      return;
    }

    const article = btn.closest(".guides-card");
    if (act === "toggle-guia") {
      if (!article || !btn.classList.contains("guides-card-toggle")) return;
      e.preventDefault();
      e.stopPropagation();
      const id = article.dataset.id || "";
      const wasCollapsed = article.classList.contains("is-collapsed");
      if (wasCollapsed) {
        state.expandedGuiaId = id;
        $$("#cards .guides-card").forEach((card) => {
          const open = card.dataset.id === id;
          card.classList.toggle("is-collapsed", !open);
          const t = card.querySelector(".guides-card-toggle");
          if (t) t.setAttribute("aria-expanded", open ? "true" : "false");
        });
      } else {
        article.classList.add("is-collapsed");
        btn.setAttribute("aria-expanded", "false");
        if (state.expandedGuiaId === id) state.expandedGuiaId = null;
      }
      return;
    }

    const guia = findGuia(article?.dataset.id);
    if (!guia) return;

    if (act === "del-guia") {
      const doDel = () => {
        state.guias = state.guias.filter((g) => g.id !== guia.id);
        if (state.expandedGuiaId === guia.id) {
          state.expandedGuiaId = null;
        }
        saveStore();
        renderCards();
        pruneGuidesDescarteAgainstGuias();
        alertOk("Guía eliminada");
      };
      if (guiaHasData(guia)) {
        confirmModal("Quitar guía", "Esta guía tiene datos. ¿Eliminarla?", doDel);
      } else doDel();
    }
  }

  function onCardsInput(e) {
    const el = e.target;
    if (!el.dataset.field) return;
    const article = el.closest(".guides-card");
    const guia = findGuia(article?.dataset.id);
    if (!guia) return;
    const field = el.dataset.field;

    if (field === "numeroGuia") {
      guia.numeroGuia = normalizeNumeroGuia(el.value);
      el.value = guia.numeroGuia;
      const wrap = el.closest(".guides-num-field");
      wrap?.classList.toggle("is-filled", !!guia.numeroGuia);
    } else if (field === "jabas" || field === "jarras") {
      applyJabaJarra(el, guia);
    } else if (field === "horaRecojo") {
      guia.horaRecojo = el.value.trim();
    }

    saveStore();
    updateKpis();
    updateMeta();
    if ($("#guidesSummaryModal") && !$("#guidesSummaryModal").hidden) {
      renderGuidesSummaryCard();
    }
  }

  function onCardsBlur(e) {
    const el = e.target;
    if (el?.dataset?.field !== "numeroGuia") return;
    const article = el.closest(".guides-card");
    const guia = findGuia(article?.dataset.id);
    if (!guia) return;
    guia.numeroGuia = normalizeNumeroGuia(el.value);
    el.value = formatNumeroGuiaInput(guia.numeroGuia);
    saveStore();
  }

  function bindDniLookup(dniId, nombreId) {
    const dniEl = $(dniId);
    const nomEl = $(nombreId);
    if (!dniEl || !nomEl) return;
    const apply = () => {
      const dni = dniEl.value.replace(/\D/g, "");
      dniEl.value = dni;
      const found = lookupNombre(dni);
      nomEl.value = found || "";
    };
    dniEl.addEventListener("input", apply);
    dniEl.addEventListener("blur", apply);
  }

  function rowsFromGuias() {
    const s = state.session;
    const rows = [];
    state.guias.forEach((g, gi) => {
      rows.push({
        Nro: String(gi + 1),
        NumeroGuia: formatNumeroGuiaDisplay(g.numeroGuia),
        Fundo: currentFundo(),
      SupervisorDNI: s.supervisorDni,
      Supervisor: s.supervisorNombre,
        JaveroDNI: "",
        Javero: "",
        Fecha: s.fecha || todayISO(),
      Modulo: g.modulo,
      Turno: g.turno,
      Lote: g.lote,
      Variedad: g.variedad,
      Jarras: num(g.jarras),
      Jabas: num(g.jabas),
        HoraRecojo: g.horaRecojo || "",
      });
    });
    return rows;
  }

  function dateStamp() {
    const d = new Date();
    return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  }

  /**
   * Descarga un .xlsx de forma fiable en PWA / celular / tablet.
   * No limpia datos de la app. Devuelve true si el archivo se disparó.
   */
  function downloadXlsxWorkbook(wb, filename) {
    const name = String(filename || `qberries-${dateStamp()}.xlsx`).replace(
      /[^\w.\- ()]+/g,
      "_"
    );
    if (typeof XLSX === "undefined") {
      toast("Excel no disponible · recargue la app");
      return false;
    }
    try {
      const bytes = XLSX.write(wb, { bookType: "xlsx", type: "array" });
      const blob = new Blob([new Uint8Array(bytes)], {
        type: XLSX_SHARE_MIME,
      });
      // Descargar = descarga. Compartir nativo solo vía botón Compartir Excel.
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.rel = "noopener";
      a.style.display = "none";
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        try {
          URL.revokeObjectURL(url);
          a.remove();
        } catch {
          /* ignore */
        }
      }, 2500);
      return true;
    } catch (err) {
      try {
        XLSX.writeFile(wb, name);
        return true;
      } catch {
        console.warn("downloadXlsxWorkbook", err);
        toast("No se pudo descargar el Excel");
        return false;
      }
    }
  }

  async function exportExcel(opts = {}) {
    if (!requireQrLogin()) return false;
    if (!(await ensureXlsxLoaded())) {
      if (!opts.silent) toast("Excel no disponible · recargue la app");
      return false;
    }
    const rows = rowsFromGuias();
    if (!rows.length) {
      if (!opts.silent) toast("No hay guías para exportar");
      return false;
    }
    const t = totals();
    rows.push({
      Nro: "",
      NumeroGuia: "",
      Fundo: "",
      SupervisorDNI: "",
      Supervisor: "",
      JaveroDNI: "",
      Javero: "",
      Fecha: "",
      Modulo: "",
      Turno: "",
      Lote: "TOTAL",
      Variedad: "",
      Jarras: t.jarras,
      Jabas: t.jabas,
      HoraRecojo: "",
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Guias");
    const ok = downloadXlsxWorkbook(wb, `guias-cosecha-${dateStamp()}.xlsx`);
    if (ok && !opts.silent) toast("Excel descargado");
    return ok;
  }

  async function exportPdf() {
    if (!requireQrLogin()) return;
    if (!(await ensureJsPdfLoaded())) {
      toast("PDF no disponible");
      return;
    }
    const jspdf = window.jspdf?.jsPDF;
    if (!jspdf) {
      toast("PDF no disponible");
      return;
    }
    const s = state.session;
    const t = totals();
    const doc = new jspdf({ unit: "pt", format: "a4" });
    let y = 40;
    doc.setFontSize(13);
    doc.text("QBerries · Guías de cosecha", 40, y);
    y += 18;
    doc.setFontSize(10);
    doc.text(`Fundo ${s.fundo} · ${s.fecha}`, 40, y);
    y += 14;
    doc.text(
      `Supervisor: ${s.supervisorNombre} (${s.supervisorDni}) · Javero: ${s.javeroNombre} (${s.javeroDni})`,
      40,
      y
    );
    y += 14;
    doc.text(
      `TOTALES: ${t.guias} guías · ${fmt(t.jarras)} jarras · ${fmt(t.jabas)} jabas`,
      40,
      y
    );
    y += 20;
    state.guias.forEach((g, i) => {
      if (y > 760) {
        doc.addPage();
        y = 40;
      }
      doc.text(
        `Guía ${i + 1}: ${g.grupo || "—"} · ${g.lote || "—"} · ${g.modulo || "—"} / T${g.turno || "—"} · ${g.variedad || "—"} · ${fmt(num(g.jarras))} j / ${fmt(num(g.jabas))} b`,
        40,
        y
      );
      y += 16;
    });
    doc.save(`guias-cosecha-${dateStamp()}.pdf`);
    toast("PDF guardado");
  }

  async function syncToCloud() {
    if (!requireQrLogin()) return;
    if (state.savingGuias) {
      toast("Espere · ya se está guardando");
      return;
    }
    if (!state.guias.length) {
      toast("No hay guías para subir");
      return;
    }

    state.savingGuias = true;
    const result = persistAndQueueGuias();
    const payload = result?.payload;
    if (!payload) {
      unlockGuiasSaveUi_();
      toast(
        result?.error === "empty"
          ? "Complete al menos una guía con datos"
          : "Falta supervisor para subir"
      );
      return;
    }

    if (!navigator.onLine) {
      unlockGuiasSaveUi_();
      toast("Guardado en el celular · pendiente hasta tener internet");
      return;
    }

    toast("Subiendo…");
    try {
      await ensureNotifyPermission();
      const flushResult = await flushCloudDataQueue();
      // Si quedan 0 pendientes totales, updateNetworkUI ya notificó "todo subió bien".
      if ((flushResult?.remain || 0) > 0) {
        notifyUser(
          "Q Berries · Pendiente",
          "Pendiente de subir · se reintentará solo",
          { tag: "qb-guias-pending" }
        );
      }
    } catch {
      notifyUser(
        "Q Berries · Offline",
        "Guardado en el celular · pendiente hasta tener internet",
        { tag: "qb-guias-offline" }
      );
    } finally {
      unlockGuiasSaveUi_();
    }
  }

  function vaciarRegistro() {
    confirmModal(
      "Vaciar guías",
      "Se borrarán todas las guías. La sesión del supervisor se mantiene.",
      () => {
        state.guias = [];
        saveStore();
        renderCards();
        alertOk("Guías vaciadas", "Puede volver a registrar");
      }
    );
  }

  async function verifyPinRemote(pin, dni) {
    // Directo a Code.gs (sin Netlify / sin API_TOKEN).
    if (scriptSupervisoresUrl()) {
      const data = await postSupervisoresToAppsScript("verificarAcceso", {
        dni,
        pin,
      });
      return {
        ok: data.ok === true,
        error: data.error || data.message,
        token: data.ok === true ? makeDirectAuthToken(dni) : "",
        mustChange: !!data.mustChange,
        firstLogin: !!data.firstLogin,
      };
    }
    const res = await fetch(API.login, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "login", pin, dni }),
    });
    const data = await res.json().catch(() => ({}));
    return {
      ok: res.ok && data.ok === true,
      error:
        data.error ||
        data.message ||
        "Falta QB_SCRIPT.SUPERVISORES en api-config.js",
      token: String(data.token || ""),
      mustChange: !!data.mustChange,
      firstLogin: !!data.firstLogin,
    };
  }

  async function setPasswordRemote(dni, pin, currentPin, token) {
    if (scriptSupervisoresUrl()) {
      const data = await postSupervisoresToAppsScript("setPassword", {
        dni,
        pin,
        currentPin: currentPin || "",
      });
      return {
        ok: data.ok === true,
        error: data.error || data.message,
        token: data.ok === true ? makeDirectAuthToken(dni) : "",
      };
    }
    const res = await fetch(API.login, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "setPassword",
        dni,
        pin,
        currentPin: currentPin || "",
        token: token || authenticatedToken(),
      }),
    });
    const data = await res.json().catch(() => ({}));
    return {
      ok: res.ok && data.ok === true,
      error: data.error || data.message,
      token: String(data.token || ""),
    };
  }

  function showChangePassScreen(identity, opts = {}) {
    // Solo tras login válido con mustChange (nunca en arranque).
    if (!identity?.dni || !opts.token) {
      showSecurityLogin("Inicie sesión primero", { force: true });
      return;
    }
    stopCamera();
    state.pendingIdentity = identity;
    state.pendingLoginToken = String(opts.token || "");
    state.pendingLoginPin = String(opts.currentPin || "");
    hideAllScreens();
    const login = $("#securityScreen");
    if (login) login.hidden = true;
    const screen = $("#changePassScreen");
    if (screen) {
      screen.hidden = false;
      screen.classList.remove("is-busy");
    }
    const title = $("#changePassTitle");
    if (title) title.textContent = "Crear contraseña";
    const copy = $("#changePassCopy");
    if (copy) {
      copy.textContent = identity?.nombre
        ? `${identity.nombre} · DNI ${identity.dni}`
        : "Por seguridad cree una contraseña personal";
    }
    setAuthMsg(
      $("#changePassMsg"),
      "Elija una contraseña distinta a su DNI (mín. 6)",
      "info"
    );
    if ($("#changePassNew")) $("#changePassNew").value = "";
    if ($("#changePassConfirm")) $("#changePassConfirm").value = "";
    hydrateIcons(screen);
    updateNetworkUI();
    setTimeout(() => $("#changePassNew")?.focus(), 80);
  }

  async function submitChangePassword() {
    if (state.unlocking) return;
    const identity = state.pendingIdentity || getIdentity();
    const dni = String(identity?.dni || "").replace(/\D/g, "");
    const nuevo = String($("#changePassNew")?.value || "").trim();
    const confirm = String($("#changePassConfirm")?.value || "").trim();
    const msg = $("#changePassMsg");
    if (!dni) {
      lock();
      return;
    }
    if (nuevo.length < 6) {
      setAuthMsg(msg, "La contraseña debe tener al menos 6 caracteres", "error");
      return;
    }
    if (nuevo === dni) {
      setAuthMsg(msg, "No use su DNI como contraseña", "error");
      return;
    }
    if (nuevo !== confirm) {
      setAuthMsg(msg, "Las contraseñas no coinciden", "error");
      return;
    }
    if (!navigator.onLine) {
      setAuthMsg(msg, "Se requiere internet para guardar la contraseña", "error");
      return;
    }
    state.unlocking = true;
    setAuthMsg(msg, "Espere, guardando contraseña…", "info");
    const btn = $("#btnChangePass");
    const screen = $("#changePassScreen");
    if (screen) screen.classList.add("is-busy");
    setBtnLoading(btn, true, "Espere…");
    try {
      const result = await setPasswordRemote(
        dni,
        nuevo,
        state.pendingLoginPin || dni,
        state.pendingLoginToken || authenticatedToken()
      );
      if (!result.ok || !result.token) {
        setAuthMsg(msg, result.error || "No se pudo guardar la contraseña", "error");
        return;
      }
      state.pendingLoginPin = "";
      state.pendingLoginToken = "";
      setAuthMsg(msg, "Espere, abriendo sesión…", "info");
      await afterQrLogin(identity, result.token);
      toast("Contraseña guardada · sesión iniciada");
    } catch {
      setAuthMsg(msg, "No se pudo guardar. Revise su conexión", "error");
    } finally {
      state.unlocking = false;
      if (screen) screen.classList.remove("is-busy");
      setBtnLoading(btn, false);
    }
  }

  /** Quita overlay/clases que bloquean teclado y toques. */
  function unlockVersionUi_() {
    try {
      clearTimeout(state.versionReloadTimer);
      clearTimeout(state.versionFailsafeTimer);
    } catch {
      /* ignore */
    }
    try {
      const modal = $("#versionModal");
      if (modal) {
        modal.hidden = true;
        modal.setAttribute("hidden", "");
      }
    } catch {
      /* ignore */
    }
    try {
      const btn = $("#btnVersionReload");
      if (btn) {
        btn.disabled = false;
        btn.removeAttribute("disabled");
        if (/actualizando/i.test(String(btn.textContent || ""))) {
          btn.textContent = "Actualizar ahora";
        }
      }
    } catch {
      /* ignore */
    }
    document.body.classList.remove(
      "version-modal-open",
      "app-busy",
      "session-booting",
      "app-navigating",
      "app-tab-switch",
      "app-booting"
    );
    document.body.classList.add("app-ready");
    hideAppLoader(true);
    hideSessionBootLoader(true);
    navigationLocked = false;
  }

  function kickVersionReload_(ver) {
    const target = String(ver || state.pendingRemoteVersion || "").trim();
    forceVersionReload(target).catch(() => {
      unlockVersionUi_();
      try {
        location.replace(
          `${versionReloadDest_()}?updated=1&_v=${Date.now()}`
        );
      } catch {
        location.reload();
      }
    });
  }

  function versionReloadCooldownActive_() {
    try {
      const lockAt = Number(sessionStorage.getItem(VERSION_RELOAD_LOCK_KEY) || 0);
      if (!lockAt) return false;
      // Tras update fallido en Android el lock de 90s dejaba celulares SIN aviso.
      // Solo bloquear ~25s (anti-loop); si sigue en versión vieja, debe avisar otra vez.
      return Date.now() - lockAt < 25000;
    } catch {
      return false;
    }
  }

  /** Destino tras update: mantiene sesión si ya inició. */
  function versionReloadDest_() {
    try {
      const page = getPage();
      const hasAuth = !!(authenticatedDni() && authenticatedToken());
      const hasId = !!(getIdentity()?.dni || state.identity?.dni);
      if (hasAuth || hasId || hasQrLogin()) {
        if (page === "vinculo") return "/vinculo/index.html";
        return "/registro/index.html";
      }
    } catch {
      /* ignore */
    }
    return "/index.html";
  }

  /** Actualización: recarga limpia SIN cerrar sesión (login se mantiene). */
  async function forceVersionReload(remoteVersion) {
    if (state.versionReloadRunning) return;
    state.versionReloadRunning = true;
    clearTimeout(state.versionReloadTimer);
    clearTimeout(state.versionFailsafeTimer);
    state.versionUpdatePending = true;
    const ver = String(
      remoteVersion || state.pendingRemoteVersion || ""
    ).trim();

    // Soltar overlay YA: en Android el await puede tardar y dejaba botones muertos
    unlockVersionUi_();
    state.versionUpdatePending = true;

    try {
      if (ver) sessionStorage.setItem(VERSION_EXPECT_KEY, ver);
      sessionStorage.setItem(VERSION_CHECK_KEY, ver || APP_VERSION);
      sessionStorage.setItem(VERSION_RELOAD_LOCK_KEY, String(Date.now()));
      // Mantener desbloqueo de pestaña tras reload
      sessionStorage.setItem(SESSION_KEY, "1");
    } catch {
      /* ignore */
    }

    // NO markLoggedOut / NO clearAuthenticatedSession / NO borrar identidad
    try {
      stopCamera?.();
    } catch {
      /* ignore */
    }
    try {
      stopWorkerQrCamera?.();
    } catch {
      /* ignore */
    }
    try {
      clearSessionBootStorage?.();
    } catch {
      /* ignore */
    }

    const dest = versionReloadDest_();

    const hardReset = (async () => {
      try {
        const regs = await navigator.serviceWorker?.getRegistrations?.();
        if (regs?.length) {
          await Promise.all(regs.map((r) => r.unregister()));
        }
      } catch {
        /* ignore */
      }
      try {
        if ("caches" in window) {
          const keys = await caches.keys();
          await Promise.all(keys.map((key) => caches.delete(key)));
        }
      } catch {
        /* ignore */
      }
    })();

    try {
      await Promise.race([hardReset, tick(450)]);
    } catch {
      /* ignore */
    }

    try {
      location.replace(`${dest}?updated=1&_v=${Date.now()}`);
    } catch {
      location.href = `${dest}?updated=1&_v=${Date.now()}`;
    } finally {
      // Si el navigate no corre (WebView raro), no dejar UI trabada
      state.versionReloadRunning = false;
      window.setTimeout(() => {
        if (document.body.classList.contains("version-modal-open")) {
          unlockVersionUi_();
        }
      }, 1200);
    }
  }

  function ensureVersionModal() {
    let modal = $("#versionModal");
    if (modal) return modal;
    modal = document.createElement("div");
    modal.id = "versionModal";
    modal.className = "version-modal";
    modal.setAttribute("role", "alertdialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-labelledby", "versionModalTitle");
    modal.hidden = true;
    modal.innerHTML =
      '<div class="version-modal-card">' +
      '<img src="/assets/logo-qberries.png" alt="QBerries" />' +
      '<h2 id="versionModalTitle">Nueva versión disponible</h2>' +
      '<p id="versionModalCopy">Hay una actualización. Se actualizará ahora mismo sin cerrar su sesión.</p>' +
      '<button type="button" class="btn btn-primary btn-block" id="btnVersionReload">Actualizar ahora</button>' +
      "</div>";
    document.body.appendChild(modal);
    const btn = modal.querySelector("#btnVersionReload");
    if (btn) {
      btn.addEventListener("click", () => {
        kickVersionReload_(state.pendingRemoteVersion);
      });
    }
    return modal;
  }

  function showVersionModal(remoteVersion) {
    if (state.versionUpdatePending || state.versionReloadRunning) return;
    if (versionReloadCooldownActive_()) return;
    const ver = String(remoteVersion || "").trim();
    if (!ver || ver === APP_VERSION) return;

    state.versionUpdatePending = true;
    state.pendingRemoteVersion = ver;

    toast(`Nueva versión ${ver} · actualizando ahora…`);
    // No pedir permiso aquí (en móvil congela el teclado). Solo si ya está granted.
    try {
      if (
        typeof Notification !== "undefined" &&
        Notification.permission === "granted"
      ) {
        notifyUser(
          "Q Berries · Actualización",
          `Nueva versión ${ver}. Actualizando ahora (sesión activa).`,
          { tag: "qb-version-update", url: "/registro/index.html" }
        );
      }
    } catch {
      /* ignore */
    }

    const modal = ensureVersionModal();
    const copy = $("#versionModalCopy");
    if (copy) {
      copy.textContent =
        `Nueva versión ${ver}. Actualizando ahora mismo. ` +
        "Su sesión se mantiene.";
    }
    const btn = $("#btnVersionReload");
    if (btn) {
      // Nunca deshabilitar: si el timer falla en Android, el toque aún actualiza
      btn.textContent = "Actualizar ahora";
      btn.disabled = false;
      btn.removeAttribute("disabled");
    }
    modal.hidden = false;
    modal.removeAttribute("hidden");
    document.body.classList.add("version-modal-open");

    clearTimeout(state.versionReloadTimer);
    clearTimeout(state.versionFailsafeTimer);
    // Aviso breve + reload (sesión se mantiene)
    state.versionReloadTimer = setTimeout(() => kickVersionReload_(ver), 280);
    // Failsafe: si el WebView congela timers, al volver a foco / a los 3s insiste
    state.versionFailsafeTimer = setTimeout(() => {
      if (!state.versionReloadRunning) kickVersionReload_(ver);
    }, 3000);
  }

  async function fetchRemoteVersion_(url) {
    const res = await fetch(url, {
      cache: "no-store",
      redirect: "follow",
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return "";
    const data = await res.json().catch(() => ({}));
    return String(data.version || data.appVersion || "").trim();
  }

  function remoteVersionUrls_() {
    const stamp = Date.now();
    const urls = [
      `/version.json?_=${stamp}`,
      `${location.origin}/version.json?_=${stamp}`,
      `${CLOUD_ORIGIN}/version.json?_=${stamp}`,
    ];
    // únicos
    return [...new Set(urls.filter(Boolean))];
  }

  async function checkCloudVersion() {
    if (!navigator.onLine) return;
    if (state.versionUpdatePending) return;
    try {
      navigator.serviceWorker
        ?.getRegistration?.()
        .then((reg) => reg?.update?.())
        .catch(() => {});
    } catch {
      /* ignore */
    }

    let remoteFound = "";
    for (const url of remoteVersionUrls_()) {
      try {
        const remote = await fetchRemoteVersion_(url);
        if (!remote || remote === "offline") continue;
        remoteFound = remote;
        break;
      } catch {
        /* try next */
      }
    }
    if (!remoteFound) return;

    // Ya está en la versión de la nube
    if (remoteFound === APP_VERSION) {
      try {
        sessionStorage.removeItem(VERSION_EXPECT_KEY);
        sessionStorage.removeItem(VERSION_RELOAD_LOCK_KEY);
      } catch {
        /* ignore */
      }
      return;
    }

    // Sigue en versión vieja (caso Android: SW viejo / expect trabado)
    // → SIEMPRE mostrar aviso; no silenciar por EXPECT/LOCK si aún no actualizó
    try {
      const expect = sessionStorage.getItem(VERSION_EXPECT_KEY) || "";
      if (expect === remoteFound && versionReloadCooldownActive_()) {
        // Anti-loop corto: si acabamos de intentar, espera 25s y reintenta
        return;
      }
    } catch {
      /* ignore */
    }

    showVersionModal(remoteFound);
  }

  async function detectNetlify(timeoutMs) {
    if (!navigator.onLine) {
      state.netlifyReady = false;
      state.cloudApi = false;
      return false;
    }

    // Preferir ping directo a Code.gs (sin Netlify Functions / sin API_TOKEN)
    if (scriptSupervisoresUrl()) {
      try {
        const data = await postSupervisoresToAppsScript("ping", {});
        const ok = data?.ok === true;
        state.netlifyReady = ok;
        state.cloudApi = ok;
        return ok;
      } catch {
        state.netlifyReady = false;
        state.cloudApi = false;
        return false;
      }
    }

    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl
      ? setTimeout(() => ctrl.abort(), Math.max(1200, timeoutMs || 3500))
      : 0;
    try {
      const res = await fetch(API.sync, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "ping" }),
        signal: ctrl ? ctrl.signal : undefined,
      });
      if (res.status === 405 || res.status === 404) {
        state.netlifyReady = false;
        state.cloudApi = false;
        return false;
      }
      state.netlifyReady = res.status === 200;
      state.cloudApi = res.status === 200;
      if (res.status === 200) {
        await res.json().catch(() => ({}));
      }
      return !!state.cloudApi;
    } catch {
      state.netlifyReady = false;
      state.cloudApi = false;
      return false;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function attemptLogin(pin) {
    if (state.unlocking) return;
    const password = String(pin || "").trim();
    const identity = state.pendingIdentity;
    if (!identity?.dni) {
      lock();
      return;
    }
    if (!password) {
      setAuthMsg($("#pinMsg"), "Ingrese la contraseña", "error");
      return;
    }
    state.unlocking = true;
    const msg = $("#pinMsg");
    setAuthMsg(msg, "", "");
    const btn = $("#btnLogin");
    const card = $("#authCard") || $("#securityScreen");
    if (card) card.classList.add("is-busy");
    setBtnLoading(btn, true, "Espere…");
    try {
      if (!navigator.onLine) {
        setAuthMsg(msg, "Se requiere internet para iniciar sesión", "error");
        return;
      }
      const result = await verifyPinRemote(password, identity.dni);
      if (result.ok && result.token) {
        if (result.mustChange) {
          showChangePassScreen(identity, {
            token: result.token,
            currentPin: password,
          });
          toast("Por seguridad, cree su contraseña");
          return;
        }
        setBtnLoading(btn, true, "Espere…");
        await afterQrLogin(identity, result.token);
        toast("Sesión iniciada");
        ensureNotifyPermission().catch(() => {});
      } else {
        setAuthMsg(msg, result.error || "Contraseña incorrecta", "error");
        if ($("#loginPass")) {
          $("#loginPass").value = "";
          $("#loginPass").focus();
        }
      }
    } catch {
      setAuthMsg(msg, "No se pudo validar. Revise su conexión", "error");
    } finally {
      state.unlocking = false;
      if (card) card.classList.remove("is-busy");
      setBtnLoading(btn, false);
    }
  }

  function cambiarPin() {
    const actual = prompt("Contraseña actual:");
    if (actual === null) return;
    if (actual !== getPin()) {
      toast("Contraseña actual incorrecta");
      return;
    }
    const nuevo = prompt("Nueva contraseña (mín. 6):");
    if (nuevo === null) return;
    if (String(nuevo).trim().length < 6) {
      toast("Demasiado corta");
      return;
    }
    const otro = prompt("Confirme la nueva contraseña:");
    if (otro !== nuevo) {
      toast("No coinciden");
      return;
    }
    setPin(String(nuevo).trim());
    toast("Contraseña actualizada");
  }

  async function importPersonas(file) {
    if (!(await ensureXlsxLoaded())) {
      toast("Lector Excel no cargado");
      return;
    }
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf);
    const sheet = wb.Sheets[wb.SheetNames[0]];
    const data = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "" });
    let n = 0;
    data.forEach((r, i) => {
      if (i === 0 && String(r[0]).toLowerCase().includes("dni")) return;
      const dni = String(r[0] ?? "").replace(/\D/g, "");
      const nombre = String(r[1] ?? "").trim();
      if (dni && nombre) {
        state.personas[dni] = {
          nombre: nombre.toUpperCase(),
          cargo: String(r[2] ?? "").trim().toUpperCase(),
        };
        n += 1;
      }
    });
    savePersonas();
    toast(`${n} personas cargadas`);
  }

  function bindPhoneHandlers() {
    // Resumen de guías: delegación 1 sola vez (soft-nav no pierde ni duplica handlers)
    if (!bindPhoneHandlers._guidesSummaryDelegated) {
      bindPhoneHandlers._guidesSummaryDelegated = true;
      document.addEventListener(
        "click",
        (e) => {
          const saveBtn = e.target?.closest?.("#btnSaveGuidesSummary");
          if (saveBtn) {
            saveGuidesSummary(e);
            return;
          }
          const closeBtn = e.target?.closest?.(
            "#btnCloseGuidesSummary, #btnCancelGuidesSummary"
          );
          if (closeBtn) {
            e.preventDefault();
            e.stopPropagation();
            if (state.savingGuias) {
              toast("Espere · ya se está guardando");
              return;
            }
            closeGuidesSummary();
          }
        },
        true
      );
    }

    on("#cards", "click", onCardsClick);
    on("#cards", "input", onCardsInput);
    on("#cards", "change", onCardsInput);
    on("#cards", "focusout", onCardsBlur);

    on("#pickerClose", "click", closePicker);
    on("#pickerAdd", "click", onPickerAdd);
    on("#pickerCreate", "submit", onPickerCreateSave);
    on("#btnPickerVariedad", "click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      togglePickerVariedadMenu();
    });
    on("#pickerVariedadMenu", "click", (e) => {
      const opt = e.target?.closest?.("[data-variedad]");
      if (!opt) return;
      e.preventDefault();
      e.stopPropagation();
      setPickerVariedad(opt.dataset.variedad);
    });
    on("#pickerCreate", "click", (e) => {
      if (
        e.target?.closest?.("#btnPickerVariedad") ||
        e.target?.closest?.("#pickerVariedadMenu")
      ) {
        return;
      }
      closePickerVariedadMenu();
    });
    on("#pickerQuery", "input", renderPickerList);
    on("#pickerList", "click", (e) => {
      const item = e.target.closest("[data-pick-value]");
      if (!item || item.disabled || item.classList.contains("is-disabled")) {
        return;
      }
      applyPickerValue(item.dataset.pickValue);
    });
    on("#picker", "click", (e) => {
      if (e.target?.id === "picker") closePicker();
    });

    bindDniLookup("#sesSupDni", "#sesSupNombre");
    bindDniLookup("#sesJavDni", "#sesJavNombre");

    on("#btnGuidesResumen", "click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!requireQrLogin()) return;
      openGuidesSummary();
    });
    on("#btnGuidesLic", "click", () => openPicker("guidesLic"));
    on("#btnGuidesAjusteInfo", "click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      explainGuidesAjuste();
    });
    on("#guidesAjusteInput", "input", (e) => {
      const el = e.target;
      const digits = String(el.value || "").replace(/\D/g, "");
      el.value = digits;
      setGuidesAjuste(digits);
    });
    on("#guidesAjusteInput", "blur", () => {
      syncGuidesAjusteInput();
      saveStore();
    });
    on("#guidesDescarteList", "click", (e) => {
      const row = e.target?.closest?.("[data-descarte-id]");
      if (!row) return;
      const itemId = row.dataset.descarteId;
      if (e.target?.closest?.("[data-descarte-lote]")) {
        if (!collectGuidesSelectedLotes().length) {
          toast("Primero elija lote en las guías de arriba");
          return;
        }
        openPicker("guidesDescarteLote", itemId);
        return;
      }
      if (e.target?.closest?.("[data-descarte-add]")) {
        addGuidesDescarteItem();
        return;
      }
      if (e.target?.closest?.("[data-descarte-del]")) {
        const item = findGuidesDescarteItem(itemId);
        const lote = String(item?.lote || "").trim();
        const jabas = num(item?.jabas);
        const detail = lote
          ? `Lote ${lote}${jabas > 0 ? ` · ${fmt(jabas)} jabas` : ""}`
          : jabas > 0
            ? `${fmt(jabas)} jabas`
            : "esta fila";
        confirmModal(
          "Eliminar descarte",
          `Se borrará ${detail}. ¿Continuar?`,
          () => removeGuidesDescarteItem(itemId),
          "Eliminar"
        );
      }
    });
    on("#guidesDescarteList", "input", (e) => {
      const input = e.target?.closest?.("[data-descarte-jabas]");
      if (!input) return;
      const row = input.closest("[data-descarte-id]");
      if (!row) return;
      const digits = String(input.value || "").replace(/\D/g, "");
      input.value = digits;
      // Guarda en el celular en cada tecla (si cierra la app no se pierde).
      setGuidesDescarteItemJabas(row.dataset.descarteId, digits, {
        skipDom: true,
      });
      updateGuidesDescarteTotalEl();
    });
    on("#guidesDescarteList", "focusout", (e) => {
      if (!e.target?.closest?.("[data-descarte-jabas]")) return;
      syncGuidesDescarteItemsFromDom();
    });
    on("#guidesSummaryModal", "click", (e) => {
      if (state.savingGuias) return;
      if (e.target?.id === "guidesSummaryModal") closeGuidesSummary();
    });
    // Clicks dentro del diálogo no cierran el modal
    on(".guides-summary-dialog", "click", (e) => {
      e.stopPropagation();
    });

    on("#horaPickerModal", "click", (e) => {
      const step = e.target?.closest?.("[data-hora-act]");
      if (!step || !state.timePickerDraft) return;
      const act = step.dataset.horaAct;

      if (act === "hour-inc") state.timePickerDraft.hh = (state.timePickerDraft.hh + 1) % 24;
      if (act === "hour-dec") state.timePickerDraft.hh = (state.timePickerDraft.hh + 23) % 24;
      if (act === "min-inc") state.timePickerDraft.mm = (state.timePickerDraft.mm + 1) % 60;
      if (act === "min-dec") state.timePickerDraft.mm = (state.timePickerDraft.mm + 59) % 60;

      syncHoraPickerUI();
    });

    on("#horaPickerModal", "click", (e) => {
      // Cerrado si se toca el backdrop, no el contenido.
      if (e.target?.id === "horaPickerModal") closeHoraRecojoPicker();
    });

    on("#btnHoraExacta", "click", () => applyHoraRecojoFromPicker({ roundTo5: false }));
    on("#btnHoraCancelar", "click", closeHoraRecojoPicker);
    on("#btnHoraConfirmar", "click", () => applyHoraRecojoFromPicker({ roundTo5: true }));

    on("#btnSecBack", "click", () => {
      stopCamera();
      lock();
    });
    on("#btnThanksRescan", "click", () => {
      cancelRegistroRedirect();
      stopCamera();
      const screen = $("#vinculoScreen");
      if (screen) screen.classList.remove("is-thanks");
      const thanks = $("#vinculoThanks");
      if (thanks) thanks.hidden = true;
      lock();
    });
    on("#btnThanksContinue", "click", () => {
      cancelRegistroRedirect();
      goTo("registro");
    });
    on("#btnVinculoBack", "click", () => {
      cancelRegistroRedirect();
      goTo("registro");
    });
    on("#appTopnav", "click", (e) => {
      const btn = e.target?.closest?.("[data-tab]");
      if (!btn) return;
      // Se marca al instante: la pestaña responde aunque la página tarde en abrir.
      markTabPressed(btn.dataset.tab);
      onTabbarClick(btn.dataset.tab);
    });
    on("#btnHomeProfile", "click", openProfileModal);
    on("#btnCloseProfile", "click", closeProfileModal);
    on("#profileModal", "click", (e) => {
      if (e.target?.id === "profileModal") closeProfileModal();
    });
    on("#btnProfileLogout", "click", () => {
      closeProfileModal();
      confirmModal(
        "Cerrar sesión",
        LOGOUT_WARN,
        () => lock(),
        "Cerrar y borrar todo"
      );
    });
    on("#btnHarvestSave", "click", previewHarvestSummary);
    on("#harvestDayChecklist", "click", (e) => {
      const item = e.target?.closest?.("[data-harvest-check]");
      if (!item) return;
      e.preventDefault();
      openHarvestChecklistPreview(item.dataset.harvestCheck);
    });
    on("#btnCloseExportPreview", "click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      requestCloseExportPreview();
    });
    on("#exportPreview", "click", (e) => {
      if (e.target?.id === "exportPreview") requestCloseExportPreview();
    });
    on(".export-preview", "click", (e) => {
      e.stopPropagation();
    });
    on("#btnDownloadHarvest", "click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      downloadHarvestSnapshot(state.activeExportSnapshot, {
        single: true,
        snapshots: state.activeExportSnapshots,
      });
    });
    on("#btnUploadDriveHarvest", "click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (state.driveUploadBusy) return;
      requestUploadDriveFromPreview(e.currentTarget);
    });
    on("#exportPreviewTypes", "click", (e) => {
      const btn = e.target?.closest?.("[data-preview-type]");
      if (!btn || btn.disabled) return;
      const tipo = btn.dataset.previewType;
      // Refresca desde caché local (byType) para no perder jarras/trabajadores
      saveHarvest();
      const snapshot =
        previewSnapshotsMap(state.activeExportSnapshot)[tipo] ||
        snapshotFromTypeDraft(tipo);
      if (!snapshot) return;
      if (!isSnapshotSaved(snapshot)) rememberPreviewDraft(snapshot);
      openExportPreview(snapshot, { saved: isSnapshotSaved(snapshot) });
    });
    on("#btnCopyYesterdayWorkers", "click", copyYesterdayWorkers);
    on("#btnScanWorkerQr", "click", (e) => {
      e.preventDefault();
      window.QBVoice?.unlockVoice?.();
      startWorkerQrCamera("add");
    });
    on("#btnScanJarCountQr", "click", (e) => {
      e.preventDefault();
      window.QBVoice?.unlockVoice?.();
      startWorkerQrCamera("count");
    });
    on("#btnWorkerQrActivate", "click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      window.QBVoice?.unlockVoice?.();
      startWorkerQrCamera(state.workerQrMode === "count" ? "count" : "add");
    });
    on("#btnCloseWorkerQr", "click", () => stopWorkerQrCamera());
    on("#btnStopWorkerQr", "click", () => stopWorkerQrCamera());
    on("#btnWorkerQrQtyAdd", "click", () => addJarCountFromInput());
    on("#workerQrQtyInput", "keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        addJarCountFromInput();
      }
    });
    ensureHarvestJarSlotHintTimer();
    on("#workerQrOverlay", "click", (e) => {
      if (e.target?.id === "workerQrOverlay") stopWorkerQrCamera();
    });
    try {
      if (window.speechSynthesis) {
        window.speechSynthesis.getVoices?.();
        window.speechSynthesis.addEventListener?.("voiceschanged", () => {
          window.speechSynthesis.getVoices?.();
        });
      }
    } catch {
      /* ignore */
    }
    on("#harvestScreen", "click", (e) => {
      if (!e.target?.closest?.(".harvest-copy-wrap")) hideHarvestCopyEmptyTip();
    });
    on("#btnCloseWorkerPick", "click", closeWorkerPick);
    on("#workerPick", "click", (e) => {
      if (e.target?.id === "workerPick") closeWorkerPick();
    });
    on("#workerPickAll", "change", (e) => {
      if (!(state.workerPickSelected instanceof Set)) {
        state.workerPickSelected = new Set();
      }
      const checked = !!e.target.checked;
      $$("#workerPickList [data-pick-dni]").forEach((input) => {
        input.checked = checked;
        const dni = String(input.dataset.pickDni || "").replace(/\D/g, "");
        if (!dni) return;
        if (checked) state.workerPickSelected.add(dni);
        else state.workerPickSelected.delete(dni);
      });
    });
    on("#workerPickList", "change", (e) => {
      const input = e.target?.closest?.("[data-pick-dni]");
      if (!input) return;
      if (!(state.workerPickSelected instanceof Set)) {
        state.workerPickSelected = new Set();
      }
      const dni = String(input.dataset.pickDni || "").replace(/\D/g, "");
      if (!dni) return;
      if (input.checked) state.workerPickSelected.add(dni);
      else state.workerPickSelected.delete(dni);
      const visible = $$("#workerPickList [data-pick-dni]").map((el) =>
        String(el.dataset.pickDni || "").replace(/\D/g, "")
      );
      syncWorkerPickAllCheckbox(visible.filter(Boolean));
    });
    on("#workerPickQuery", "input", filterWorkerPickList);
    on("#btnWorkerPickAdd", "click", applyWorkerPick);
    on("#btnCloseReadyFiles", "click", closeReadyFiles);
    on("#readyFiles", "click", (e) => {
      if (e.target?.id === "readyFiles") closeReadyFiles();
    });
    on("#readyFilesAll", "change", (e) => {
      $$("#readyFilesList [data-ready-id]").forEach((input) => {
        input.checked = !!e.target.checked;
      });
    });
    on("#readyFilesList", "change", (e) => {
      if (!e.target?.matches?.("[data-ready-id]")) return;
      const boxes = $$("#readyFilesList [data-ready-id]");
      const allBox = $("#readyFilesAll");
      if (!allBox || !boxes.length) return;
      allBox.checked = boxes.every((input) => input.checked);
    });
    on("#btnReadyFilesGo", "click", confirmReadyFiles);
    on("#btnReadyFilesAllSend", "click", () => {
      const all = state.readyFilesItems?.length
        ? state.readyFilesItems
        : availableExportSnapshots();
      if (!all.length) {
        toast("Aún no hay archivos listos");
        return;
      }
      closeReadyFiles();
      shareOneExcelNative(all[0]);
      if (all.length > 1) {
        toast("Compartiendo 1 Excel. Repita para los demás.");
      }
    });
    on("#btnCloseHistory", "click", closeHarvestHistory);
    on("#historyTabs", "click", (e) => {
      const btn = e.target?.closest?.("[data-history-tab]");
      if (btn) switchHistoryTab(btn.dataset.historyTab);
    });
    on("#btnHistoryPrev", "click", () => {
      if (state.historyPage <= 0) return;
      state.historyPage -= 1;
      renderHarvestHistory();
      $("#historyList")?.scrollIntoView?.({ behavior: "smooth", block: "start" });
    });
    on("#btnHistoryNext", "click", () => {
      state.historyPage += 1;
      renderHarvestHistory();
      $("#historyList")?.scrollIntoView?.({ behavior: "smooth", block: "start" });
    });
    on("#btnGuiasHistoryPrev", "click", () => {
      if ((state.guiasHistoryPage || 0) <= 0) return;
      state.guiasHistoryPage -= 1;
      renderGuiasHistory();
    });
    on("#btnGuiasHistoryNext", "click", () => {
      state.guiasHistoryPage = (state.guiasHistoryPage || 0) + 1;
      renderGuiasHistory();
    });
    // Delegación global: tras cambiar de pestaña el #historyList se recrea.
    if (!bindPhoneHandlers._historyDelegated) {
      bindPhoneHandlers._historyDelegated = true;
      document.addEventListener("click", onHistoryListActionClick);
    }
    on("#btnHarvestLogout", "click", () => {
      confirmModal(
        "Cerrar sesión",
        LOGOUT_WARN,
        () => lock(),
        "Cerrar y borrar todo"
      );
    });
    on("#btnHarvestLote", "click", () => openPicker("harvestLote"));
    on("#btnHarvestLoteFinish", "click", (e) => {
      e.preventDefault();
      finishHarvestLote();
    });
    on("#harvestFinishedLoteCount", "click", (e) => {
      e.preventDefault();
      openFinishedLotePick();
    });
    on("#btnCloseFinishedLotePick", "click", closeFinishedLotePick);
    on("#finishedLotePick", "click", (e) => {
      if (e.target?.id === "finishedLotePick") closeFinishedLotePick();
    });
    on("#finishedLotePickList", "click", (e) => {
      const btn = e.target.closest("[data-finished-lote-id]");
      if (!btn) return;
      showFinishedLoteDetail(btn.dataset.finishedLoteId);
    });
    on("#btnFinishedLotePickBack", "click", resetFinishedLotePickView);
    on("#btnFinishedLotePreview", "click", () => {
      if (!activeFinishedLotePickId) return;
      openFinishedHarvestLotePreview(activeFinishedLotePickId);
    });
    on("#btnFinishedLoteEdit", "click", () => {
      if (!activeFinishedLotePickId) return;
      editFinishedHarvestLote(activeFinishedLotePickId);
    });
    on("#btnFinishedLoteDelete", "click", () => {
      if (!activeFinishedLotePickId) return;
      deleteFinishedHarvestLote(activeFinishedLotePickId);
    });
    on("#btnHarvestType", "click", () => openPicker("harvestType"));
    on("#btnManualWorker", "click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      openManualWorker();
    });
    // Respaldo: cualquier clic en el ícono de usuarios abre el modal
    on("#harvestScreen", "click", (e) => {
      const btn = e.target?.closest?.("#btnManualWorker, .harvest-users-btn");
      if (!btn) return;
      e.preventDefault();
      openManualWorker();
    });
    on("#btnCloseManualWorker", "click", closeManualWorker);
    on("#manualWorker", "click", (e) => {
      if (e.target?.id === "manualWorker") closeManualWorker();
    });
    on("#manualWorkerForm", "submit", saveManualWorker);
    on("#manualWorkerDni", "input", (e) => {
      e.target.value = String(e.target.value || "")
        .replace(/\D/g, "")
        .slice(0, 8);
    });
    on("#harvestWorkerDni", "input", previewHarvestWorker);
    on("#harvestWorkerName", "input", () => {
      forceNameUppercase($("#harvestWorkerName"));
    });
    on("#manualWorkerName", "input", () => {
      forceNameUppercase($("#manualWorkerName"));
    });
    on("#harvestTableSearch", "input", onHarvestTableSearchInput);
    on("#harvestTableSearch", "keydown", onHarvestTableSearchKeydown);
    on("#harvestWorkerForm", "submit", (e) => {
      e.preventDefault();
      addHarvestWorker();
    });
    on("#harvestWorkers", "input", onHarvestWorkersInput);
    on("#harvestWorkers", "click", onHarvestWorkersClick);
    on("#btnCloseWorkerId", "click", closeWorkerIdModal);
    on("#workerIdModal", "click", (e) => {
      if (e.target?.id === "workerIdModal") closeWorkerIdModal();
    });
    on("#btnStartCam", "click", () => startCamera());
    on("#btnStopCam", "click", stopCamera);
    on("#btnVinGrupoLic", "click", () => openPicker("grupoLic"));
    on("#btnVinGrupo", "click", () => openPicker("grupoNum"));
    on("#btnVinGuiasRefresh", "click", () => {
      refreshVinGuiasFeed({ force: true }).catch(() => {});
    });
    on("#vinGuiasDniSearch", "input", () => {
      clearTimeout(state.vinGuiasSearchTimer);
      state.vinGuiasSearchTimer = setTimeout(() => {
        const val = String($("#vinGuiasDniSearch")?.value || "");
        applyVinGuiasDniFilter(val);
      }, 180);
    });

    on("#vinculoForm", "submit", async (e) => {
      e.preventDefault();
      if (!requireQrLogin()) return;
      const id = state.identity || getIdentity();
      const rawCel = String($("#vinCelular")?.value || "").trim();
      if (rawCel && /[^\d\s\-()+]/.test(rawCel)) {
        toast("El celular debe ser solo números");
        return;
      }
      const celular = rawCel.replace(/\D/g, "");
      if (!/^9\d{8}$/.test(celular)) {
        toast("Celular inválido: 9 dígitos y debe empezar con 9");
        return;
      }
      const grupoLic = String($("#vinGrupoLic")?.value || "").trim().toUpperCase();
      const grupo = String($("#vinGrupo")?.value || "").trim().toUpperCase();
      if (!isValidGrupoLic_(grupoLic)) {
        toast("Elija Grupo LIC o No tengo");
        openPicker("grupoLic");
        return;
      }
      if (!isValidGrupoNum_(grupo)) {
        toast("Elija Grupo o No tengo");
        openPicker("grupoNum");
        return;
      }
      const supervisorGlobal = String($("#vinEncargado")?.value || "")
        .trim()
        .replace(/\s+/g, " ")
        .toUpperCase();
      if (!supervisorGlobal || supervisorGlobal.length < 3) {
        toast("Escriba el nombre del supervisor global");
        return;
      }
      const hora = new Date().toLocaleString("es-PE", { hour12: true });
      const payload = buildVinculoPayload({
        dni: id.dni,
        nombre: id.nombre || "",
        celular,
        grupoLic,
        grupo,
        supervisorGlobal,
        dniSesion: id.dni,
        horaRegistro: hora,
        hora,
      });
      markVinculoDone(id.dni, celular, supervisorGlobal, grupo, grupoLic);
      if (state.personas[id.dni]) {
        state.personas[id.dni].celular = celular;
        savePersonas();
      }
      enqueueVinculo(payload);
      const vinBtn = $("#vinculoForm")?.querySelector('[type="submit"]');
      setBtnLoading(vinBtn, true, "Guardando…");
      showAppLoader("Guardando datos…");
      showVinculoThanks({
        dni: id.dni,
        nombre: id.nombre || "",
      });
      scheduleRegistroRedirect();

      // Sin internet: guarda local y sube al reconectar
      if (!navigator.onLine) {
        setBtnLoading(vinBtn, false);
        hideAppLoader();
        toast("Guardado · se enviará con internet");
        setThanksSyncStatus(
          "Sin internet · guardado en el celular · se subirá al reconectar",
          "is-pending"
        );
        return;
      }

      setThanksSyncStatus("Detectando internet · enviando…", "is-pending");
      (async () => {
        const ready = await ensureCloudReady_(2500);
        if (!ready) {
          toast("Guardado · pendiente de subir");
          setThanksSyncStatus(
            "Guardado en el celular · pendiente de subir",
            "is-pending"
          );
          return;
        }
        setThanksSyncStatus("Enviando…", "is-pending");
        try {
          const result = await flushVinculoQueue();
          if (result.sent > 0 && result.remain === 0) {
            const already =
              result.alreadyRegistered ||
              /ya se tiene (este )?dni registrado/i.test(String(result.message || ""));
            setThanksSyncStatus(
              already
                ? "Ya se tiene este DNI registrado"
                : "Fue guardado correctamente",
              "is-ok"
            );
          } else if (!navigator.onLine) {
            setThanksSyncStatus(
              "Sin internet · se subirá al reconectar",
              "is-pending"
            );
          } else {
            setThanksSyncStatus(
              result.reason && result.reason !== "ok"
                ? `No subió: ${result.reason}`
                : "Pendiente de subir",
              "is-err"
            );
            toast("No se pudo subir · reintente");
          }
        } catch {
          setThanksSyncStatus(
            "Guardado local · se reintentará",
            "is-pending"
          );
        } finally {
          setBtnLoading(vinBtn, false);
          hideAppLoader();
        }
      })();
      return;
    });

    on("#sessionForm", "submit", (e) => {
      e.preventDefault();
      if (!requireQrLogin()) return;
      const next = readSessionForm();
      if (!next.fundo || !next.supervisorDni || !next.javeroDni) {
        toast("Complete fundo y DNIs");
        return;
      }
      if (!next.supervisorNombre || !next.javeroNombre) {
        toast("Complete los nombres");
        return;
      }
      if (!next.fecha) next.fecha = todayISO();
      rememberPersona(next.supervisorDni, next.supervisorNombre);
      rememberPersona(next.javeroDni, next.javeroNombre);
      state.session = next;
      if (!state.guias.length) {
        const first = emptyGuia();
        state.guias.push(first);
        state.expandedGuiaId = first.id;
      }
      saveStore();
      toast("Datos de campo listos");
      showMainFlow();
    });

    on("#btnAgregarGuia", "click", () => {
      if (!requireQrLogin()) return;
      addGuiaAndOpen();
    });

    const openSessionEdit = () => {
      if (!requireQrLogin()) return;
      closeSheets();
      state.session.ready = false;
      saveStore();
      showMainFlow();
    };
    on("#btnEditSession", "click", openSessionEdit);
    on("#btnEditSession2", "click", openSessionEdit);

    $$(".nav-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        $$(".nav-item").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        const panel = btn.dataset.panel;
        if (panel === "export") openSheet("sheetExport");
        else if (panel === "ajustes") openSheet("sheetAjustes");
        else if (panel === "menu") openSheet("sheetMenu");
        else closeSheets();
      });
    });

    $$("[data-close-sheet]").forEach((b) =>
      b.addEventListener("click", () => {
        closeSheets();
        $$(".nav-item").forEach((n) =>
          n.classList.toggle("active", n.dataset.panel === "registro")
        );
      })
    );

    on("#btnMenu", "click", () => {
      $$(".nav-item").forEach((b) =>
        b.classList.toggle("active", b.dataset.panel === "menu")
      );
      openSheet("sheetMenu");
    });
    on("#btnRailPdf", "click", () => {
      if (!requireQrLogin()) return;
      closeSheets();
      exportPdf();
    });
    on("#btnRailMore", "click", () => {
      if (!requireQrLogin()) return;
      $$(".nav-item").forEach((b) =>
        b.classList.toggle("active", b.dataset.panel === "menu")
      );
      openSheet("sheetMenu");
    });
    on("#btnRailDate", "click", () => {
      if (!requireQrLogin()) return;
      openDatePicker("#railFechaInput");
    });
    on("#btnSesDate", "click", () => openDatePicker("#sesFecha"));
    on("#railFechaInput", "change", (e) => applySessionFecha(e.target.value));
    on("#sesFecha", "change", (e) => {
      const v = e.target.value;
      if (!v) return;
      state.session.fecha = v;
      renderDateWidgets(v);
    });

    on("#btnExportExcel", "click", exportExcel);
    on("#btnExportPdf", "click", exportPdf);
    on("#btnSyncCloud", "click", () => {
      closeSheets();
      syncToCloud();
    });
    on("#btnVaciar", "click", vaciarRegistro);
    on("#btnMenuExcel", "click", () => {
      closeSheets();
      exportExcel();
    });
    on("#btnMenuPdf", "click", () => {
      closeSheets();
      exportPdf();
    });
    on("#btnMenuVaciar", "click", () => {
      closeSheets();
      vaciarRegistro();
    });

    on("#btnUpdPersonas", "click", () => $("#filePersonas")?.click());
    on("#filePersonas", "change", async (e) => {
      const f = e.target.files?.[0];
      if (f) await importPersonas(f);
      e.target.value = "";
    });

    on("#btnCambiarPin", "click", cambiarPin);
    on("#btnBloquear", "click", () => {
      closeSheets();
      lock();
    });
    on("#modalCancel", "click", closeModal);
    on("#modalOk", "click", () => {
      const fn = state.pendingConfirm;
      closeModal();
      fn?.();
    });
    on("#loginDni", "input", (e) => {
      const el = e.target;
      const clean = String(el.value || "").replace(/\D/g, "").slice(0, 8);
      if (el.value !== clean) el.value = clean;
      setAuthMsg($("#pinMsg"), "", "");
    });
    on("#loginForm", "submit", (e) => {
      e.preventDefault();
      submitLoginForm();
    });
    on("#btnCancelLogin", "click", () => {
      state.pendingIdentity = null;
      state.pendingLoginToken = "";
      state.pendingLoginPin = "";
      setIdentity(null);
      showSecurityLogin("", { force: true });
    });
    on("#changePassForm", "submit", (e) => {
      e.preventDefault();
      submitChangePassword();
    });
    on("#btnVersionReload", "click", () => {
      kickVersionReload_(state.pendingRemoteVersion);
    });
  }

  function bind() {
    const scrollParent_ = (el) =>
      el?.closest?.(
        ".picker-list, .check-pick-list, .guides-summary-card, #vinculoScreen:not(.is-thanks) .vinculo-scroll, #vinculoScreen:not(.is-thanks), .session-screen, .security-screen, .app-scroll, .harvest-scroll, .guides-scroll, .guides-sheet, .home-scroll, .export-preview, .history-sheet, .help-sheet"
      );

    if (!bind._global) {
      bind._global = true;
      window.addEventListener("beforeinstallprompt", (e) => {
        e.preventDefault();
        deferredInstallPrompt = e;
        syncProfileAppTools();
      });
      window.addEventListener("appinstalled", () => {
        deferredInstallPrompt = null;
        syncProfileAppTools();
        toast("App instalada en este celular");
      });

      document.addEventListener(
        "touchstart",
        (e) => {
          const s = scrollParent_(e.target);
          const tableWrap = e.target?.closest?.(".export-preview-table-wrap");
          if (tableWrap && e.touches[0]) tableWrap._touchY = e.touches[0].clientY;
          if (s && e.touches[0]) s._touchY = e.touches[0].clientY;
        },
        { passive: true }
      );

      const lockOverscroll = (e) => {
        const tableWrap = e.target?.closest?.(".export-preview-table-wrap");
        if (tableWrap) {
          const canScrollY = tableWrap.scrollHeight > tableWrap.clientHeight + 1;
          const canScrollX = tableWrap.scrollWidth > tableWrap.clientWidth + 1;
          if (!canScrollY && !canScrollX) return;
          if (canScrollY) {
            const atTop = tableWrap.scrollTop <= 0;
            const atBottom =
              tableWrap.scrollTop + tableWrap.clientHeight >=
              tableWrap.scrollHeight - 1;
            let dy = 0;
            if (e.type === "wheel") dy = e.deltaY;
            else if (e.touches && e.touches[0]) {
              dy =
                (tableWrap._touchY || e.touches[0].clientY) -
                e.touches[0].clientY;
            }
            if ((atTop && dy < 0) || (atBottom && dy > 0)) e.preventDefault();
          }
          return;
        }
        const pickList = e.target?.closest?.(
          ".picker-list, .check-pick-list, .guides-summary-card"
        );
        if (pickList) {
          const canScroll = pickList.scrollHeight > pickList.clientHeight + 1;
          if (!canScroll) return;
          const atTop = pickList.scrollTop <= 0;
          const atBottom =
            pickList.scrollTop + pickList.clientHeight >=
            pickList.scrollHeight - 1;
          let dy = 0;
          if (e.type === "wheel") dy = e.deltaY;
          else if (e.touches && e.touches[0]) {
            dy =
              (pickList._touchY || e.touches[0].clientY) -
              e.touches[0].clientY;
          }
          if ((atTop && dy < 0) || (atBottom && dy > 0)) e.preventDefault();
          return;
        }

        if ($("#vinculoScreen")?.classList.contains("is-thanks")) {
          e.preventDefault();
          return;
        }
        const s = scrollParent_(e.target);
        if (!s) {
          e.preventDefault();
          return;
        }
        const canScroll = s.scrollHeight > s.clientHeight + 1;
        if (!canScroll) {
          e.preventDefault();
          return;
        }
        const atTop = s.scrollTop <= 0;
        const atBottom = s.scrollTop + s.clientHeight >= s.scrollHeight - 1;
        let dy = 0;
        if (e.type === "wheel") dy = e.deltaY;
        else if (e.touches && e.touches[0])
          dy = (s._touchY || e.touches[0].clientY) - e.touches[0].clientY;
        if ((atTop && dy < 0) || (atBottom && dy > 0)) e.preventDefault();
      };
      document.addEventListener("wheel", lockOverscroll, { passive: false });
      document.addEventListener("touchmove", lockOverscroll, { passive: false });

      window.addEventListener("popstate", () => {
        if (!document.documentElement.classList.contains("has-session")) return;
        if (!isInternalTabUrl(location.pathname)) return;
        if (navigationLocked) return;
        navigationLocked = true;
        document.body.classList.add("app-tab-switch");
        switchTabClient(location.pathname + location.search, true)
          .catch(() => {
            location.reload();
          })
          .finally(() => {
            navigationLocked = false;
            document.body.classList.remove("app-tab-switch");
          });
      });

      document.addEventListener("click", (e) => {
        const cacheBtn = e.target?.closest?.(".app-tools-cache");
        if (cacheBtn && !cacheBtn.disabled) {
          e.preventDefault();
          clearAppCache(cacheBtn);
          return;
        }
        const updateBtn = e.target?.closest?.(".app-tools-update");
        if (updateBtn && !updateBtn.disabled) {
          e.preventDefault();
          updateApp(updateBtn);
          return;
        }
        const installBtn = e.target?.closest?.(".app-tools-install, #btnProfileInstall");
        if (installBtn && installBtn.tagName !== "A") {
          e.preventDefault();
          installApp(installBtn);
        }
      });

      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState !== "visible") {
          ensureLightCanvas_();
          return;
        }
        softResumeFromBackground_();
        if (navigator.onLine) checkCloudVersion().catch(() => {});
      });
      window.addEventListener("online", () => {
        softResumeFromBackground_();
        checkCloudVersion().catch(() => {});
      });
    }

    bindPhoneHandlers();
  }

  async function init() {
    try {
      state._bootT0 = Date.now();
      bootLog_("init-start");
      ensureLightCanvas_();
      startColdBootWatchdog_();
      // PC / pantalla de escritorio: solo aviso, sin login ni app
      if (syncComputerBlock()) {
        document.body.classList.remove("app-booting");
        document.body.classList.add("app-ready");
        markAppEntered_();
        bootLog_("computer-block");
        return;
      }
      let actionLoaderMsg = null;
      try {
        actionLoaderMsg = sessionStorage.getItem("qb-action-loader");
        if (actionLoaderMsg) sessionStorage.removeItem("qb-action-loader");
      } catch {
        /* ignore */
      }
      const hasSession = document.documentElement.classList.contains("has-session");
      if (hasSession) {
        document.body.classList.remove("app-booting");
        document.body.classList.add("app-ready");
        try {
          sessionStorage.removeItem("qb-tab-nav");
        } catch {
          /* ignore */
        }
      }
      ensureAppLoader();
      ensureSessionBootLoader();
      // Cold start: NO await aquí (antes bloqueaba el primer paint)
      const sessionBootPromise = finishSessionBootOnArrival().catch(() => false);
      if (
        !hasSession &&
        document.body.classList.contains("app-booting") &&
        !document.querySelector(".app-boot-msg")
      ) {
        const bootMsg = document.createElement("p");
        bootMsg.className = "app-boot-msg";
        bootMsg.textContent = "Iniciando QBerries…";
        document.body.appendChild(bootMsg);
      }
      setupViewportMetrics();
      hydrateIcons();
      closePicker();
      closeModal();
      closeSheets();
      // Restaurar SOLO local (sin red) → UI inmediata
      bootLog_("local-restore");
      try {
        loadStore();
      } catch (e) {
        bootLog_("loadStore-err");
      }
      // Lotes/grupos desde caché local (offline / tras update)
      try {
        const cached = loadCachedCatalogBase_();
        if (cached.lotes.length || cached.grupos.length) {
          const merged = mergeCatalogs(
            cached.grupos,
            cached.lotes,
            loadCustomCatalog()
          );
          state.grupos = merged.grupos;
          state.lotes = merged.lotes;
        }
      } catch {
        /* ignore */
      }
      try {
        loadTabShellsFromStorage();
        loadHarvest();
        loadSessionManualPersonas();
        loadSessionWorkers();
        seedSessionWorkersFromHarvest();
      } catch (e) {
        bootLog_("harvest-restore-err");
      }
      // Si había altas manuales en el registro del día, rehidratarlas en sesión
      try {
        (state.harvest.workers || []).forEach((w) => {
          if (w?.manual && w.dni && w.nombre) {
            rememberSessionPersona(w.dni, w.nombre);
          }
        });
        Object.entries(state.sessionWorkers || {}).forEach(([dni, info]) => {
          if (info?.manual) rememberSessionPersona(dni, info.nombre);
        });
        state.guias = (state.guias || []).flatMap((g) => migrateGuiaList(g));
        const sessionFundo = normalizeFundo(state.session.fundo) || "";
        state.guias.forEach((g) => {
          if (!normalizeFundo(g.fundo) && sessionFundo) g.fundo = sessionFundo;
        });
      } catch {
        /* ignore */
      }

      // Data local al instante: DNI/QR validan sin esperar internet
      try {
        hydrateSupervisoresFromStorage();
        hydratePersonasFromStorage();
      } catch {
        /* ignore */
      }

      // Pantalla YA — no esperar API / Netlify / sync
      bootLog_("first-paint");
      if (authenticatedDni() && authenticatedToken()) {
        clearLoggedOutFlag();
      }
      restoreIdentityFromVinculo_();
      if (!getIdentity()?.dni) {
        const authDni = authenticatedDni();
        const authTok = authenticatedToken();
        if (authDni && authTok) {
          const persona = lookupSupervisor(authDni) || {};
          setIdentity({
            dni: authDni,
            nombre: persona.nombre || "",
            cargo: persona.cargo || "SUPERVISOR DE COSECHA",
          });
        }
      }
      updateNetworkUI();
      {
        const changeBoot = $("#changePassScreen");
        if (changeBoot) {
          changeBoot.hidden = true;
          changeBoot.classList.remove("is-busy");
        }
      }
      if (wasLoggedOut()) {
        clearAuthenticatedSession();
        setIdentity(null);
        document.documentElement.classList.remove("has-session");
        showSecurityLogin("", { force: true });
      } else if (hasQrLogin()) {
        sessionStorage.setItem(SESSION_KEY, "1");
        document.documentElement.classList.add("has-session");
        showMainFlow();
      } else if (authenticatedDni() && authenticatedToken()) {
        if (!getIdentity()?.dni) {
          const authDni = authenticatedDni();
          const persona = lookupSupervisor(authDni) || {};
          setIdentity({
            dni: authDni,
            nombre: persona.nombre || "",
            cargo: persona.cargo || "SUPERVISOR DE COSECHA",
          });
        }
        sessionStorage.setItem(SESSION_KEY, "1");
        document.documentElement.classList.add("has-session");
        showMainFlow();
      } else {
        document.documentElement.classList.remove("has-session");
        showSecurityLogin("", { force: true });
      }

      bind();
      setupLifecyclePersist();
      refreshTopnav();
      openRequestedTab();
      cacheCurrentTabShell();
      warmTabShells().catch(() => {});
      document.body.classList.remove("app-booting");
      document.body.classList.add("app-ready");
      markAppEntered_();
      bootLog_("ui-ready");
      // Animación de “iniciando sesión” (si había) DESPUÉS del primer paint
      sessionBootPromise
        .then((bootHandled) => {
          if (!bootHandled && actionLoaderMsg) showAppLoader(actionLoaderMsg);
          if (actionLoaderMsg) hideAppLoader();
          else hideAppLoader(true);
        })
        .catch(() => hideAppLoader(true));
      if (!actionLoaderMsg) hideAppLoader(true);
      setInterval(updateClock, 30000);

      // Tras update: desbloquear teclado/UI y no re-disparar el modal
      let justUpdated = false;
      try {
        const u = new URL(location.href);
        justUpdated = u.searchParams.get("updated") === "1";
        if (justUpdated || versionReloadCooldownActive_()) {
          unlockVersionUi_();
          state.versionUpdatePending = false;
          state.versionReloadRunning = false;
        }
        if (justUpdated) {
          const kept =
            hasQrLogin() ||
            (authenticatedDni() && authenticatedToken());
          toast(kept ? "App actualizada" : "App actualizada · inicie sesión");
          try {
            if (
              typeof Notification !== "undefined" &&
              Notification.permission === "granted"
            ) {
              notifyUser(
                "Q Berries · Listo",
                kept
                  ? "App actualizada. Puede seguir trabajando."
                  : "App actualizada. Inicie sesión con DNI y contraseña.",
                {
                  tag: "qb-version-ready",
                  url: kept ? "/registro/index.html" : "/index.html",
                }
              );
            }
          } catch {
            /* ignore */
          }
          u.searchParams.delete("updated");
          u.searchParams.delete("_v");
          history.replaceState(
            null,
            "",
            `${u.pathname}${u.search || ""}${u.hash || ""}`
          );
          if (!kept) {
            setTimeout(() => $("#loginDni")?.focus(), 120);
          }
        }
      } catch {
        /* ignore */
      }

      // No chequear versión enseguida tras update (evita loop/congelado)
      if (!justUpdated) {
        // En Android el cooldown largo dejaba celulares sin modal: chequear igual
        setTimeout(() => checkCloudVersion().catch(() => {}), 800);
        checkAccountActive_().catch(() => {});
      }
      setInterval(() => {
        if (!navigator.onLine || document.hidden) return;
        if (state.versionUpdatePending) return;
        checkCloudVersion().catch(() => {});
        checkAccountActive_().catch(() => {});
      }, 8000);

      // Datos en segundo plano (no bloquean UI)
      // Guías/cola: subir YA si hay internet (no depender de ping Netlify)
      if (navigator.onLine) {
        flushPendingUploadsOnReconnect();
        detectNetlify(2500)
          .then((ok) => {
            state.netlifyReady = !!ok;
            state.cloudApi = !!ok;
            if (ok) flushVinculoQueue().catch(() => {});
          })
          .catch(() => {
            state.netlifyReady = false;
            state.cloudApi = false;
          });
      } else {
        state.netlifyReady = false;
        state.cloudApi = false;
        registerBackgroundSync_();
      }

      // SW pide flush (Background Sync / mensaje)
      try {
        navigator.serviceWorker?.addEventListener?.("message", (ev) => {
          if (ev?.data?.type === "FLUSH_QUEUES") {
            flushPendingUploadsOnReconnect();
          }
        });
      } catch {
        /* ignore */
      }

      const trabEl = $("#trabCount");
      if (trabEl && getPage() === "scan") {
        setInlineLoading(trabEl, true, "Cargando supervisores…");
      }
        loadSupervisores()
          .then(() => {
            const el = $("#trabCount");
          if (el && getPage() === "scan" && !SESSION_FORM_ENABLED) {
            setInlineLoading(el, false);
            el.textContent = navigator.onLine
              ? "Solo supervisores enrolados"
              : "Sin internet · listado local";
            }
            updateNetworkUI();
          })
        .catch(() => {
          const el = $("#trabCount");
          if (el && getPage() === "scan") {
            setInlineLoading(el, false);
            el.textContent = "Solo supervisores enrolados";
          }
        });
        loadPersonas()
          .then(() => {
          if (getPage() === "registro" && $("#harvestScreen") && !$("#harvestScreen").hidden) {
              renderHarvest();
            }
          })
          .catch(() => {});
      if (getPage() === "registro") {
        loadCatalogs().catch(() => {});
      }

      window.addEventListener("online", () => {
        state.online = true;
        updateNetworkUI();
        toast("Internet recuperado · subiendo…");
        loadSupervisores().catch(() => {});
        loadPersonas().catch(() => {});
        flushPendingUploadsOnReconnect();
        ensureCloudReady_(2000)
          .then(async (ok) => {
            if (!ok) return null;
            const result = await flushVinculoQueue();
            if (getPage() === "vinculo") {
              refreshVinGuiasFeed({ force: true }).catch(() => {});
            }
            return result;
          })
          .then((result) => {
            if (!result || result.sent <= 0) return;
            if (result.alreadyRegistered) {
              setThanksSyncStatus(
                "Ya se tiene este DNI registrado",
                "is-ok"
              );
            } else if (result.remain === 0) {
              setThanksSyncStatus("Fue guardado correctamente", "is-ok");
            }
          })
          .catch(() => {});
      });
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) {
          // Mantener canvas claro en el snapshot de iOS (evita negra al volver)
          ensureLightCanvas_();
          registerBackgroundSync_();
          return;
        }
        // Soft resume: NO reinicializar ni mostrar splash otra vez
        softResumeFromBackground_();
        if (state.versionUpdatePending && !state.versionReloadRunning) {
          kickVersionReload_(state.pendingRemoteVersion);
          return;
        }
        if (
          document.body.classList.contains("version-modal-open") ||
          document.body.classList.contains("app-busy")
        ) {
          const modal = $("#versionModal");
          if (!modal || modal.hidden) unlockVersionUi_();
        }
        checkAccountActive_().catch(() => {});
        if (navigator.onLine) checkCloudVersion().catch(() => {});
      });
      window.addEventListener("focus", () => {
        if (document.hidden) return;
        softResumeFromBackground_();
        if (state.versionUpdatePending && !state.versionReloadRunning) {
          kickVersionReload_(state.pendingRemoteVersion);
          return;
        }
        if (navigator.onLine) checkCloudVersion().catch(() => {});
      });
      window.addEventListener("pagehide", () => {
        ensureLightCanvas_();
      });
      window.addEventListener("freeze", () => {
        ensureLightCanvas_();
      });
      window.addEventListener("offline", () => {
        state.online = false;
        updateNetworkUI();
        toast("Sin internet · se guarda en el celular");
        // Armar Background Sync: al volver internet sube solo (sin reabrir)
        registerBackgroundSync_();
      });

      setInterval(() => {
        if (!navigator.onLine) return;
        if (
          !loadDriveQueue().length &&
          !loadVinculoQueue().length &&
          !loadCloudDataQueue().length
        ) {
          return;
        }
        flushPendingUploadsOnReconnect();
      }, 8000);

      // Failsafe por ruta: nunca mezclar pantallas de apartados distintos.
      setTimeout(() => {
        const page = getPage();
        const expected = {
          scan: "#securityScreen",
          vinculo: "#vinculoScreen",
          registro: "#harvestScreen",
        }[page];
        if (!expected) return;
        const screen = $(expected);
        if (!screen || screen.hidden) {
          if (page === "scan") {
            // Con sesión activa no volver al login (evita pestañeo)
            if (hasQrLogin()) showMainFlow();
            else showSecurityLogin("");
          } else if (page === "registro" && hasQrLogin()) {
            showHarvestHome(getIdentity());
          } else if (page === "vinculo" && hasQrLogin()) {
            showVinculoScreen(getIdentity());
          } else if (hasQrLogin()) {
            goTo("registro", true);
          } else {
            goTo("scan", true);
          }
        }
      }, 1200);

      if ("serviceWorker" in navigator && location.protocol.startsWith("http") && !isNativeApp()) {
        try {
          const reg = await navigator.serviceWorker.register(`/sw.js?v=${APP_VERSION}`, {
            scope: "/",
          });
          reg.update?.().catch(() => {});
          prefetchAppShell();
          if (isNewCacheDay()) {
            requestCacheRefresh();
          }
          rememberCacheDay();
        } catch {
          /* ignore */
        }
      }
    } catch (err) {
      // Si init falla, NUNCA dejar app-busy / modal tapando botones
      try {
        state.versionUpdatePending = false;
        state.versionReloadRunning = false;
        unlockVersionUi_();
        markAppEntered_();
      } catch {
        /* ignore */
      }
      if (getPage() === "scan") showSecurityLogin("");
      else goTo("scan", true);
      const msg = $("#secMsg") || $("#pinMsg");
      if (msg) msg.textContent = "Error al iniciar. Ctrl+F5 para recargar.";
    }
  }

  function startWhenVisible() {
    // Páginas pre-renderizadas: no arrancar hasta que el usuario entre, para no
    // duplicar envíos ni abrir la cámara antes de tiempo.
    if (document.prerendering) {
      document.addEventListener("prerenderingchange", startWhenVisible, {
        once: true,
      });
      return;
    }
    // Evitar doble init (pageshow + DOMContentLoaded en algunos WebViews)
    if (state._initStarted) return;
    state._initStarted = true;
    ensureLightCanvas_();
    init();
  }

  window.addEventListener("pageshow", (e) => {
    navigationLocked = false;
    unlockVersionUi_();
    state.versionReloadRunning = false;
    ensureLightCanvas_();
    // bfcache / volver atrás: no dejar pending eterno sin poder tocar
    if (state.versionUpdatePending) {
      state.versionUpdatePending = false;
    }
    // Recuperación desde bfcache: soft resume, SIN reiniciar
    if (e.persisted) {
      softResumeFromBackground_();
      try {
        refreshTopnav();
      } catch {
        /* ignore */
      }
      return;
    }
    // Apertura normal: si ya bootó (p.ej. pageshow extra), solo soft resume
    if (state.bootDone) {
      softResumeFromBackground_();
    }
  });

  // Failsafe: error JS no debe dejar pantalla negra
  window.addEventListener("error", (ev) => {
    bootLog_("js-error");
    try {
      console.warn("[qb-boot]", ev?.message || "error");
    } catch {
      /* ignore */
    }
    ensureLightCanvas_();
    if (state._initStarted) forceRevealAppUi_();
  });
  window.addEventListener("unhandledrejection", (ev) => {
    bootLog_("promise-reject");
    try {
      console.warn("[qb-boot]", ev?.reason || "reject");
    } catch {
      /* ignore */
    }
    ensureLightCanvas_();
    if (state._initStarted) forceRevealAppUi_();
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startWhenVisible);
  } else {
    startWhenVisible();
  }
})();
