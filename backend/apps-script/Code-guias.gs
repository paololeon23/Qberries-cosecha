/**
 * ============================================================
 * API · GUÍAS — Q Berries  (SCRIPT SEPARADO)
 * Solo totales compactos por supervisor · NO mezclar con vínculos/cosecha
 * ============================================================
 *
 * SETUP (otro proyecto Apps Script + otro Sheet)
 * 1) Crea un Google Sheet nuevo, ej. «DATA-GUIAS-QBERIES»
 * 2) Extensiones → Apps Script → pega ESTE archivo completo
 * 3) Guardar → Implementar → Nueva versión → Aplicación web
 *    - Ejecutar como: Yo
 *    - Quién tiene acceso: Cualquier persona
 * 4) Copia la URL …/exec → api-config.js → QB_SCRIPT.GUIAS
 *    (la app hace POST directo; Netlify solo sirve HTML/JS)
 *    Guías NO usa API_TOKEN ni Netlify Functions.
 *
 * ENDPOINTS
 *  POST { action: "registrarGuias", data: {...} }
 *  GET  ?action=listarGuias
 *       ?action=listarGuias&fecha=YYYY-MM-DD
 *       ?action=listarGuias&fechaDesde=YYYY-MM-DD&fechaHasta=YYYY-MM-DD
 *       ?action=listarGuias&fechas=YYYY-MM-DD,YYYY-MM-DD
 *       extra: &dni=70839380&limit=250
 *  POST { action: "listarGuias", fechaDesde, fechaHasta, fechas, dni, limit }
 *  GET/POST action=ping
 *
 *  Sin fecha: trae AYER + HOY (America/Lima).
 *  Con fecha: solo ese día. Con fechaDesde/fechaHasta o fechas: ese rango.
 *  Cada ítem trae TODAS las columnas, listas separadas por coma.
 *  GET/POST listarGuias es SOLO LECTURA: no borra, no migra, no toca celdas.
 *
 * Guías solo guarda DNI+nombre del que registra (payload). Login/clave → Code.gs.
 *
 * HOJAS:
 *  1) DATA-GUIAS      → SUMA TOTAL (1 fila por envío)
 *  2) DETALLES-GUIAS  → 1 fila por cada guía (FUNDO completo + detalle)
 *
 * HOJA DATA-GUIAS (cada guardado = UNA FILA NUEVA, se acumula):
 * NOMBRE SUPERVISOR | DNI SUPERVISOR | FECHA | GRUPO LIC | TOTAL JARRAS | TOTAL JABAS |
 * JARRAS DESCARTE | JABAS DESCARTE | FUNDO | LOTES | LOTES DESCARTE | JABAS DESCARTE DISTRIBUCION |
 * N° GUIAS | CANTIDAD GUIAS | REGISTRO MANUAL | HORA SUBIDA
 * - Cada subida agrega fila (12:00 y 18:00 = 2 filas). No pisa la anterior.
 * - Anti-duplicado interno (caché/properties); NO se guarda SEND ID en el Sheet.
 *
 * HOJA DETALLES-GUIAS (detalle · NO es la suma):
 * FECHA | DNI SUPERVISOR | NOMBRE SUPERVISOR | GRUPO LIC | N° GUIA | MODULO | TURNO |
 * LOTE | FUNDO | VARIEDAD | JARRAS | JABAS | HORA SUBIDA
 * - DATA-GUIAS = 1 fila resumen (totales). DETALLES-GUIAS = 1 fila por cada guía.
 * - FUNDO siempre completo (Licapa I / II / III). N° GUIA texto con ceros (0000002).
 * - GET listarDetallesGuias → columns[] + keys[] + items[] (contrato estable para web).
 */

var SHEET_NAME = 'DATA-GUIAS';
/** Nombre exacto de la hoja de detalle (una fila por guía del resumen). */
var SHEET_DETAIL = 'DETALLES-GUIAS';
/** Alias por si ya existe con otro nombre. */
var SHEET_DETAIL_ALIASES = [
  'detalles de guias',
  'Detalles Guias',
  'Detalles de Guias',
  'DETALLES DE GUIAS'
];

var HEADERS = [
  'NOMBRE SUPERVISOR',
  'DNI SUPERVISOR',
  'FECHA',
  'GRUPO LIC',
  'TOTAL JARRAS',
  'TOTAL JABAS',
  'JARRAS DESCARTE',
  'JABAS DESCARTE',
  'FUNDO',
  'LOTES',
  'LOTES DESCARTE',
  'JABAS DESCARTE DISTRIBUCION',
  'N° GUIAS',
  'CANTIDAD GUIAS',
  'REGISTRO MANUAL',
  'HORA SUBIDA'
];

/** Una fila = un módulo/turno/lote de una guía · precisión, sin mezclar con DATA-GUIAS */
var DETAIL_HEADERS = [
  'FECHA',
  'DNI SUPERVISOR',
  'NOMBRE SUPERVISOR',
  'GRUPO LIC',
  'N° GUIA',
  'MODULO',
  'TURNO',
  'LOTE',
  'FUNDO',
  'VARIEDAD',
  'JARRAS',
  'JABAS',
  'HORA SUBIDA'
];

/** Claves JSON estables del GET listarDetallesGuias (mismo orden que DETAIL_HEADERS). */
var DETAIL_KEYS = [
  'fecha',
  'supervisorDni',
  'supervisorNombre',
  'grupoLic',
  'numeroGuia',
  'modulo',
  'turno',
  'lote',
  'fundo',
  'variedad',
  'jarras',
  'jabas',
  'horaSubida'
];

/** N° guía como texto con ceros a la izquierda (7 dígitos). */
function padGuiaNum_(raw) {
  var d = clean_(raw).replace(/\D/g, '');
  if (!d) return '';
  if (d.length > 7) d = d.slice(0, 7);
  while (d.length < 7) d = '0' + d;
  return d;
}

var FUNDO_ORDER_ = ['Licapa I', 'Licapa II', 'Licapa III'];

var _jsonpCb = '';

function doGet(e) {
  var fromEditor = typeof e === 'undefined' || e === null;
  e = e || { parameter: {} };
  var p = e.parameter || {};
  _jsonpCb = String(p.callback || '').trim();
  var action = String(p.action || 'ping').trim();

  try {
    if (action === 'ping') {
      return jsonOut_({ ok: true, api: 'guias', ts: nowIso_() });
    }
    if (action === 'registrarGuias' || action === 'sync_guias_cosecha') {
      var dataGet = parseDataParam_(p);
      var savedGet = registrarGuias_(dataGet);
      return jsonOut_({
        ok: true,
        api: 'guias',
        action: 'registrarGuias',
        created: !!savedGet.created,
        duplicate: !!savedGet.duplicate,
        data: savedGet
      });
    }
    if (action === 'listarGuias') {
      if (String(p.detalle || p.detalles || '') === '1' || String(p.detail || '') === '1') {
        var listedDet = listarDetallesGuias_(p);
        return jsonOut_({
          ok: true,
          api: 'guias',
          action: 'listarDetallesGuias',
          data: listedDet
        });
      }
      var listed = listarGuias_(p);
      return jsonOut_({
        ok: true,
        api: 'guias',
        action: 'listarGuias',
        data: listed
      });
    }
    if (action === 'listarDetallesGuias' || action === 'listarDetalles' || action === 'detallesGuias') {
      var listedDet2 = listarDetallesGuias_(p);
      return jsonOut_({
        ok: true,
        api: 'guias',
        action: 'listarDetallesGuias',
        data: listedDet2
      });
    }
    if (action === 'setupDetallesGuias') {
      return jsonOut_(setupDetallesGuiasSheet_());
    }
    return jsonOut_({ ok: false, api: 'guias', message: 'Acción GET no válida: ' + action });
  } catch (err) {
    var msgG = String(err && err.message ? err.message : err).replace(/^Error:\s*/i, '');
    var codeG = /no autorizado/i.test(msgG) ? 'UNAUTHORIZED' : 'ERROR';
    return jsonOut_({ ok: false, api: 'guias', code: codeG, message: msgG });
  }
}

function doPost(e) {
  try {
    var body = parseBody_(e);
    var data = body.data;
    if (typeof data === 'string') {
      try {
        data = JSON.parse(data);
      } catch (_) {
        data = {};
      }
    }
    if (!data || typeof data !== 'object') data = body;

    var action = String(body.action || 'registrarGuias').trim();
    if (action === 'ping') {
      return jsonOut_({ ok: true, api: 'guias', ts: nowIso_() });
    }
    if (action === 'listarGuias') {
      var listParams = mergeListarParams_(body, data);
      if (
        String(listParams.detalle || listParams.detalles || body.detalle || '') === '1' ||
        String(listParams.detail || body.detail || '') === '1'
      ) {
        var listedPostDet = listarDetallesGuias_(listParams);
        return jsonOut_({
          ok: true,
          api: 'guias',
          action: 'listarDetallesGuias',
          data: listedPostDet
        });
      }
      var listedPost = listarGuias_(listParams);
      return jsonOut_({
        ok: true,
        api: 'guias',
        action: 'listarGuias',
        data: listedPost
      });
    }
    if (
      action === 'listarDetallesGuias' ||
      action === 'listarDetalles' ||
      action === 'detallesGuias'
    ) {
      var listedPostDet2 = listarDetallesGuias_(mergeListarParams_(body, data));
      return jsonOut_({
        ok: true,
        api: 'guias',
        action: 'listarDetallesGuias',
        data: listedPostDet2
      });
    }
    if (action === 'setupDetallesGuias') {
      return jsonOut_(setupDetallesGuiasSheet_());
    }
    if (action === 'registrarGuias' || action === 'sync_guias_cosecha') {
      var saved = registrarGuias_(data);
      return jsonOut_({
        ok: true,
        api: 'guias',
        action: 'registrarGuias',
        created: !!saved.created,
        duplicate: !!saved.duplicate,
        data: saved
      });
    }
    return jsonOut_({ ok: false, api: 'guias', message: 'Acción POST no válida: ' + action });
  } catch (err) {
    var msg = String(err && err.message ? err.message : err).replace(/^Error:\s*/i, '');
    var code = /no autorizado/i.test(msg) ? 'UNAUTHORIZED' : 'ERROR';
    return jsonOut_({ ok: false, api: 'guias', code: code, message: msg });
  }
}

function sendIdKey_(id) {
  return 'gsend:' + String(id || '').trim();
}

function buildSendId_(d) {
  d = d || {};
  var totals = d.totals && typeof d.totals === 'object' ? d.totals : {};
  return clean_(
    d.sendId ||
      [
        clean_(d.id),
        clean_(d.savedAt || d.horaGuardado),
        String(number_(totals.jarras)),
        String(number_(totals.jabas)),
        String(number_(totals.guias || totals.cantidadGuias)),
      ].join('|')
  );
}

function sendIdCol_() {
  return 0;
}

/** Propiedades del script: recuerda sendId ~14 días (más que la caché de 6 h). */
function propsHasSendId_(sendId) {
  sendId = clean_(sendId);
  if (!sendId || sendId === '||||') return false;
  try {
    var props = PropertiesService.getScriptProperties();
    var raw = props.getProperty(sendIdKey_(sendId));
    if (!raw) return false;
    var at = Number(raw) || 0;
    if (at && Date.now() - at > 14 * 24 * 60 * 60 * 1000) {
      try {
        props.deleteProperty(sendIdKey_(sendId));
      } catch (_) {}
      return false;
    }
    return true;
  } catch (_) {
    return false;
  }
}

/** Ya no se escribe SEND ID en el Sheet; anti-dupe = caché/properties. */
function sheetHasSendId_(sendId) {
  return false;
}

/**
 * Reintento de filas viejas sin SEND ID: mismo DNI + fecha + totales + N° + hora.
 * No bloquea un segundo guardado del día (sendId / hora distintos).
 */
function sheetHasSamePayload_(d, supervisorDni) {
  d = d || {};
  var session = d.session && typeof d.session === 'object' ? d.session : {};
  var totals = d.totals && typeof d.totals === 'object' ? d.totals : {};
  var fecha =
    normalizeFechaRow_(d.fecha || session.fecha) || limaTodayIso_();
  var dni = digits_(supervisorDni);
  if (!dni || !fecha) return false;
  var jarras = number_(totals.jarras);
  var jabas = number_(totals.jabas);
  var cantidad = number_(totals.cantidadGuias || totals.guias);
  var ajuste = number_(
    d.ajusteJarras != null
      ? d.ajusteJarras
      : totals.ajusteJarras != null
        ? totals.ajusteJarras
        : session.ajusteJarras
  );
  var descJabas = number_(
    d.descarteJabas != null
      ? d.descarteJabas
      : totals.descarteJabas != null
        ? totals.descarteJabas
        : session.descarteJabas
  );
  var rawSaved = clean_(d.horaGuardado || d.savedAt || '');
  if (!rawSaved) return false;
  var hora = formatHora_(rawSaved);
  if (!hora) return false;

  var sh = sheetRead_();
  var lastRow = sh.getLastRow();
  if (lastRow < 2) return false;
  var start = Math.max(2, lastRow - 399);
  var n = lastRow - start + 1;
  var values = sh.getRange(start, 1, n, HEADERS.length).getDisplayValues();
  for (var i = values.length - 1; i >= 0; i--) {
    var row = values[i];
    if (digits_(row[1]) !== dni) continue;
    if (normalizeFechaRow_(row[2]) !== fecha) continue;
    if (number_(row[4]) !== jarras) continue;
    if (number_(row[5]) !== jabas) continue;
    if (number_(row[7]) !== descJabas) continue;
    if (number_(row[13]) !== cantidad) continue;
    if (number_(row[14]) !== ajuste) continue;
    if (clean_(row[15]) !== hora) continue;
    return true;
  }
  return false;
}

/**
 * ¿Este envío ya se guardó?
 * Caché → Properties → columna SEND ID → huella de fila (reintentos viejos).
 */
function isDuplicateSend_(d) {
  var sendId = buildSendId_(d);
  if (!sendId || sendId === '||||') return false;
  var key = sendIdKey_(sendId);
  try {
    if (CacheService.getScriptCache().get(key)) return true;
  } catch (_) {}
  try {
    if (propsHasSendId_(sendId)) {
      markSendIdDone_(d);
      return true;
    }
  } catch (_) {}
  try {
    if (sheetHasSendId_(sendId)) {
      markSendIdDone_(d);
      return true;
    }
  } catch (_) {}
  try {
    var dni = digits_(
      d.supervisorDni ||
        (d.session && d.session.supervisorDni) ||
        (d.operator && d.operator.dni) ||
        d.securityCode ||
        ''
    );
    if (sheetHasSamePayload_(d, dni)) {
      markSendIdDone_(d);
      return true;
    }
  } catch (_) {}
  return false;
}

/** Marcar sendId en caché + Properties cuando el Sheet ya se escribió. */
function markSendIdDone_(d) {
  var sendId = buildSendId_(d);
  if (!sendId || sendId === '||||') return;
  try {
    CacheService.getScriptCache().put(sendIdKey_(sendId), '1', 21600);
  } catch (_) {}
  try {
    PropertiesService.getScriptProperties().setProperty(
      sendIdKey_(sendId),
      String(Date.now())
    );
  } catch (_) {}
}

function registrarGuias_(d) {
  d = d || {};
  var session = d.session && typeof d.session === 'object' ? d.session : {};
  var guias = Array.isArray(d.guias) ? d.guias : [];
  var totals = d.totals && typeof d.totals === 'object' ? d.totals : {};
  var operator = d.operator && typeof d.operator === 'object' ? d.operator : {};
  var supervisorNombre = clean_(
    d.supervisorNombre ||
      session.supervisorNombre ||
      operator.nombre ||
      ''
  ).toUpperCase();
  var supervisorDni = digits_(
    d.supervisorDni ||
      session.supervisorDni ||
      operator.dni ||
      d.securityCode ||
      ''
  );
  if (!supervisorDni) {
    throw new Error('Falta DNI del supervisor');
  }
  if (!supervisorNombre) {
    throw new Error('Falta nombre del supervisor');
  }
  if (!guias.length && !(Number(totals.jarras) > 0 || Number(totals.jabas) > 0)) {
    throw new Error('No hay guías para guardar');
  }

  var lock = LockService.getScriptLock();
  var got = false;
  try {
    got = lock.tryLock(8000);
    if (!got) throw new Error('El servidor está ocupado. Intente de nuevo.');
    var sendIdNow = buildSendId_(d);
    if (isDuplicateSend_(d)) {
      // Total ya guardado antes: si faltan detalles, completarlos.
      var backfillRows = 0;
      var backfillErr = '';
      if (
        guias.length &&
        !sheetDetailHasGuias_(
          clean_(d.fecha || session.fecha) || limaTodayIso_(),
          supervisorDni,
          guias
        )
      ) {
        try {
          backfillRows = saveGuiasDetalles_(
            d,
            session,
            guias,
            supervisorNombre,
            supervisorDni,
            {
              horaSubida: formatHora_(d.horaGuardado || d.savedAt || new Date())
            }
          );
        } catch (bfErr) {
          backfillErr = String(bfErr && bfErr.message ? bfErr.message : bfErr).replace(
            /^Error:\s*/i,
            ''
          );
          try {
            Logger.log('detalles backfill: ' + backfillErr);
          } catch (_) {}
        }
      }
      var dupOut = {
        created: false,
        updated: false,
        duplicate: true,
        rows: 0,
        detalleRows: backfillRows,
        sendId: sendIdNow,
        supervisorNombre: supervisorNombre,
        supervisorDni: supervisorDni
      };
      if (backfillErr) dupOut.detalleError = backfillErr;
      return dupOut;
    }
    var result = saveGuiasSummary_(d, session, guias, totals, supervisorNombre, supervisorDni);
    var detailRows = 0;
    var detailErrMsg = '';
    try {
      detailRows = saveGuiasDetalles_(
        d,
        session,
        guias,
        supervisorNombre,
        supervisorDni,
        result
      );
    } catch (detErr) {
      /* La suma ya quedó; el detalle no debe tumbar el guardado */
      detailRows = 0;
      detailErrMsg = String(detErr && detErr.message ? detErr.message : detErr).replace(
        /^Error:\s*/i,
        ''
      );
      try {
        Logger.log('detalles save: ' + detailErrMsg);
      } catch (_) {}
    }
    // Solo después de escribir en el Sheet
    markSendIdDone_(d);
    var out = {
      created: !!result.created,
      updated: !!result.updated,
      duplicate: !!result.duplicate,
      rows: 1,
      detalleRows: detailRows,
      sendId: clean_(result.sendId) || sendIdNow,
      fundo: result.fundo || formatFundosSheet_([]),
      grupoLic: normalizeGuidesLic_(d.grupoLic || session.grupoLic),
      cantidadGuias: number_(result.cantidadGuias),
      supervisorNombre: supervisorNombre,
      supervisorDni: supervisorDni
    };
    if (detailErrMsg) out.detalleError = detailErrMsg;
    return out;
  } finally {
    if (got) {
      try {
        lock.releaseLock();
      } catch (_) {}
    }
  }
}

function formatGuiaLoteCompact_(g) {
  var loteNum = clean_(g && g.lote).replace(/^Q/i, '');
  if (!loteNum) return '';
  var modRaw = clean_(g && g.modulo).toUpperCase();
  var modulo = modRaw ? (modRaw.indexOf('M') === 0 ? modRaw : 'M' + modRaw) : '';
  var turno = clean_(g && g.turno).replace(/^T/i, '');
  var parts = ['LT' + loteNum];
  if (modulo) parts.push(modulo);
  if (turno) parts.push('T' + turno);
  return parts.join('-');
}

/** Jabás con 6 dígitos (mismo estilo que N° GUIAS): 12 → 000012 */
function padJabasDistrib_(n) {
  var v = Math.max(0, Math.floor(number_(n)));
  var s = String(v);
  while (s.length < 6) s = '0' + s;
  return s;
}

/**
 * LOTES DESCARTE + JABAS DESCARTE DISTRIBUCION (mismo orden).
 * Preferir descarteItems de la app; si no, textos ya armados.
 */
function buildDescarteLotesPack_(d, session, totals) {
  d = d || {};
  session = session || {};
  totals = totals || {};
  var items = Array.isArray(d.descarteItems)
    ? d.descarteItems
    : Array.isArray(session.descarteItems)
      ? session.descarteItems
      : [];
  var lotesList = [];
  var jabasList = [];
  var totalJabas = 0;

  for (var i = 0; i < items.length; i++) {
    var it = items[i] || {};
    var loteTxt = formatGuiaLoteCompact_(it);
    var jb = number_(it.jabas);
    if (!loteTxt && !(jb > 0)) continue;
    lotesList.push(loteTxt || '—');
    jabasList.push(padJabasDistrib_(jb));
    totalJabas += jb > 0 ? jb : 0;
  }

  if (!lotesList.length) {
    var lotesTxt =
      clean_(d.descarteLotes) ||
      clean_(totals.descarteLotes) ||
      clean_(session.descarteLotes) ||
      '';
    var jabasTxt =
      clean_(d.descarteJabasDistribucion) ||
      clean_(totals.descarteJabasDistribucion) ||
      clean_(session.descarteJabasDistribucion) ||
      '';
    return {
      lotesTxt: lotesTxt,
      jabasTxt: jabasTxt,
      totalJabas: number_(
        d.descarteJabas != null
          ? d.descarteJabas
          : totals.descarteJabas != null
            ? totals.descarteJabas
            : session.descarteJabas
      )
    };
  }

  return {
    lotesTxt: lotesList.join(', '),
    jabasTxt: jabasList.join(', '),
    totalJabas: totalJabas
  };
}

function addUniqueLote_(list, value) {
  var lote = clean_(value).toUpperCase();
  if (lote && list.indexOf(lote) < 0) list.push(lote);
}

/** Cuenta ítems no vacíos de "003015, 003016, …" (como LARGO - LARGO(SUSTITUIR) + 1). */
function countGuiasFromList_(text) {
  var raw = clean_(text);
  if (!raw) return 0;
  var parts = String(raw).split(',');
  var n = 0;
  for (var i = 0; i < parts.length; i++) {
    if (clean_(parts[i])) n++;
  }
  return n;
}

/** "Licapa I" | "Licapa I - Licapa II" | "Licapa I - Licapa II - Licapa III" */
function formatFundosSheet_(fundos) {
  var list = Array.isArray(fundos) ? fundos.slice() : [];
  var out = [];
  for (var i = 0; i < list.length; i++) {
    var f = normalizeFundo_(list[i]);
    if (f && out.indexOf(f) < 0) out.push(f);
  }
  out.sort(function (a, b) {
    return FUNDO_ORDER_.indexOf(a) - FUNDO_ORDER_.indexOf(b);
  });
  if (!out.length) return 'Licapa I';
  return out.join(' - ');
}

/**
 * Cada guardado agrega UNA fila nueva (se acumula).
 * No pisa filas anteriores del mismo día.
 */
function saveGuiasSummary_(d, session, guias, totals, supervisorNombre, supervisorDni) {
  var jarras = 0;
  var jabas = 0;
  var nGuiasConDato = 0;
  var lotes = [];
  var numerosGuia = [];
  var fundos = [];

  for (var i = 0; i < guias.length; i++) {
    var g = guias[i] || {};
    var numGuia = padGuiaNum_(g.numeroGuia);
    var j = number_(g.jarras);
    var b = number_(g.jabas);
    if (!numGuia && !clean_(g.lote) && !(j > 0) && !(b > 0)) continue;
    nGuiasConDato++;
    jarras += j;
    jabas += b;
    var loteTxt = formatGuiaLoteCompact_(g);
    if (loteTxt) addUniqueLote_(lotes, loteTxt);
    if (numGuia) addUniqueLote_(numerosGuia, numGuia);
    var fundoG = normalizeFundo_(g.fundo);
    if (fundoG && fundos.indexOf(fundoG) < 0) fundos.push(fundoG);
  }

  // Jarras/jabas: preferir KPI del cliente si viene
  if (nGuiasConDato === 0) {
    if (Number(totals.jarras) > 0) jarras = number_(totals.jarras);
    if (Number(totals.jabas) > 0) jabas = number_(totals.jabas);
  } else {
    if (Number(totals.jarras) > 0) jarras = number_(totals.jarras);
    if (Number(totals.jabas) > 0) jabas = number_(totals.jabas);
  }

  // CANTIDAD GUIAS = conteo exacto de N° (frontend o lista construida)
  var cantidadGuias = numerosGuia.length;
  if (Number(totals.cantidadGuias) > 0) {
    cantidadGuias = number_(totals.cantidadGuias);
  } else if (Number(totals.guias) > 0 && cantidadGuias === 0) {
    // fallback solo si no hubo N° en el array
    cantidadGuias = number_(totals.guias);
  }
  if (cantidadGuias === 0 && nGuiasConDato > 0) {
    cantidadGuias = nGuiasConDato;
  }

  if (cantidadGuias === 0 && !(jarras > 0 || jabas > 0)) {
    throw new Error('No hay guías para guardar');
  }

  var fecha =
    clean_(d.fecha || session.fecha) ||
    Utilities.formatDate(new Date(), 'America/Lima', 'yyyy-MM-dd');

  // FUNDO junto a LOTES: preferir fundos de cada guía
  var fundoTxt = fundos.length
    ? formatFundosSheet_(fundos)
    : formatFundosSheet_(String(clean_(d.fundo) || session.fundo || '').split(/,| - /));

  var grupoLic = normalizeGuidesLic_(d.grupoLic || session.grupoLic);
  var numerosTxt = numerosGuia.join(', ');
  if (numerosTxt) cantidadGuias = countGuiasFromList_(numerosTxt);

  var ajuste = number_(
    d.ajusteJarras != null
      ? d.ajusteJarras
      : totals.ajusteJarras != null
        ? totals.ajusteJarras
        : session.ajusteJarras != null
          ? session.ajusteJarras
          : d.aumentoJarras != null
            ? d.aumentoJarras
            : totals.aumentoJarras != null
              ? totals.aumentoJarras
              : d.descuentoJarras != null
                ? d.descuentoJarras
                : totals.descuentoJarras != null
                  ? totals.descuentoJarras
                  : session.descuentoJarras
  );
  if (!(ajuste > 0)) ajuste = 0;

  var descarteJarras = number_(
    d.descarteJarras != null
      ? d.descarteJarras
      : totals.descarteJarras != null
        ? totals.descarteJarras
        : session.descarteJarras
  );
  if (!(descarteJarras > 0)) descarteJarras = 0;

  var descarteJabas = number_(
    d.descarteJabas != null
      ? d.descarteJabas
      : totals.descarteJabas != null
        ? totals.descarteJabas
        : session.descarteJabas
  );
  if (!(descarteJabas > 0)) descarteJabas = 0;

  var descartePack = buildDescarteLotesPack_(d, session, totals);
  if (!(descarteJabas > 0) && descartePack.totalJabas > 0) {
    descarteJabas = descartePack.totalJabas;
  }

  var horaSubida = formatHora_(d.horaGuardado || d.savedAt || new Date());
  var sendId = buildSendId_(d);

  var row = [
    supervisorNombre,
    supervisorDni,
    fecha,
    grupoLic,
    jarras,
    jabas,
    descarteJarras,
    descarteJabas,
    fundoTxt,
    lotes.join(', '),
    descartePack.lotesTxt,
    descartePack.jabasTxt,
    numerosTxt,
    cantidadGuias,
    ajuste, // REGISTRO MANUAL (aumento o descuento)
    horaSubida
  ];

  var sh = sheet_();
  var newRow = sh.getLastRow() + 1;
  sh.getRange(newRow, 1, 1, HEADERS.length).setValues([row]);
  sh.getRange(newRow, 2).setNumberFormat('@').setValue(String(supervisorDni));
  return {
    created: true,
    updated: false,
    duplicate: false,
    fundo: fundoTxt,
    cantidadGuias: cantidadGuias,
    sendId: sendId,
    horaSubida: horaSubida
  };
}

/**
 * Guarda UNA fila por cada guía del resumen (todos los inputs).
 * 3 filas en la app → 3 filas en DETALLES-GUIAS.
 */
function saveGuiasDetalles_(d, session, guias, supervisorNombre, supervisorDni, result) {
  d = d || {};
  session = session || {};
  guias = Array.isArray(guias) ? guias : [];
  result = result || {};

  var fecha =
    clean_(d.fecha || session.fecha) ||
    Utilities.formatDate(new Date(), 'America/Lima', 'yyyy-MM-dd');
  var grupoLic = normalizeGuidesLic_(d.grupoLic || session.grupoLic);
  var horaSubida =
    clean_(result.horaSubida) || formatHora_(d.horaGuardado || d.savedAt || new Date());
  var defaultFundo = normalizeFundo_(d.fundo || session.fundo) || 'Licapa I';

  var rows = [];
  for (var i = 0; i < guias.length; i++) {
    var g = guias[i] || {};
    var numGuia = padGuiaNum_(g.numeroGuia);
    var j = number_(g.jarras);
    var b = number_(g.jabas);
    var loteNum = clean_(g.lote).replace(/^Q/i, '');
    var variedad = clean_(g.variedad);
    // FUNDO siempre completo — nunca vacío ni "I"/"II"
    var fundoG = normalizeFundo_(g.fundo || defaultFundo) || defaultFundo;

    if (!numGuia && !loteNum && !(j > 0) && !(b > 0)) continue;

    var modRaw = clean_(g.modulo).toUpperCase();
    var moduloOut = '';
    if (modRaw) {
      moduloOut = modRaw.indexOf('M') === 0 ? modRaw : 'M' + modRaw.replace(/\D/g, '');
    }
    var turnoDigits = clean_(g.turno).replace(/^T/i, '').replace(/\D/g, '');
    var turnoOut = turnoDigits ? 'T' + turnoDigits : '';
    // LOTE solo el número (ej. 3), no LT3-M1-T1
    var loteSolo = loteNum.replace(/^LT/i, '').replace(/-M.*$/i, '').trim();
    if (!loteSolo) loteSolo = loteNum;

    rows.push([
      fecha,
      String(supervisorDni),
      supervisorNombre,
      grupoLic,
      numGuia,
      moduloOut,
      turnoOut,
      loteSolo,
      fundoG,
      variedad,
      j,
      b,
      horaSubida
    ]);
  }

  if (!rows.length) return 0;

  var sh = sheetDetail_();
  var startRow = Math.max(2, sh.getLastRow() + 1);
  var guiaCol = DETAIL_HEADERS.indexOf('N° GUIA') + 1;
  var fundoCol = DETAIL_HEADERS.indexOf('FUNDO') + 1;
  // Texto ANTES de setValues (ceros N° GUIA + DNI + FUNDO)
  sh.getRange(startRow, 2, rows.length, 1).setNumberFormat('@');
  if (guiaCol > 0) sh.getRange(startRow, guiaCol, rows.length, 1).setNumberFormat('@');
  if (fundoCol > 0) sh.getRange(startRow, fundoCol, rows.length, 1).setNumberFormat('@');
  // getRange(row, col, numRows, numCols) — 3er arg = cantidad de filas
  sh.getRange(startRow, 1, rows.length, DETAIL_HEADERS.length).setValues(rows);
  return rows.length;
}

/** ¿Ya hay en detalles las mismas N° guía (fecha + DNI)? Evita duplicar backfill. */
function sheetDetailHasGuias_(fecha, supervisorDni, guias) {
  fecha = normalizeFechaRow_(fecha) || limaTodayIso_();
  supervisorDni = digits_(supervisorDni);
  guias = Array.isArray(guias) ? guias : [];
  var want = {};
  var wantCount = 0;
  for (var i = 0; i < guias.length; i++) {
    var n = padGuiaNum_(guias[i] && guias[i].numeroGuia);
    if (!n || want[n]) continue;
    want[n] = true;
    wantCount++;
  }
  if (!wantCount || !supervisorDni) return false;
  var sh;
  try {
    sh = sheetDetailRead_();
  } catch (_) {
    return false;
  }
  var lastRow = sh.getLastRow();
  if (lastRow < 2) return false;
  var width = Math.max(DETAIL_HEADERS.length, sh.getLastColumn());
  var dataRows = lastRow - 1;
  var data = sh.getRange(2, 1, dataRows, width).getDisplayValues();
  var found = 0;
  for (var r = 0; r < data.length; r++) {
    if (normalizeFechaRow_(data[r][0]) !== fecha) continue;
    if (digits_(data[r][1]) !== supervisorDni) continue;
    var guiaIdx = DETAIL_HEADERS.indexOf('N° GUIA');
    if (guiaIdx < 0) guiaIdx = 4;
    var num = padGuiaNum_(data[r][guiaIdx]);
    if (want[num]) {
      found++;
      delete want[num];
    }
  }
  return found >= wantCount;
}

function findDetailSheet_(ss, canRename) {
  var sh = ss.getSheetByName(SHEET_DETAIL);
  if (sh) return sh;
  for (var i = 0; i < SHEET_DETAIL_ALIASES.length; i++) {
    sh = ss.getSheetByName(SHEET_DETAIL_ALIASES[i]);
    if (!sh) continue;
    if (canRename) {
      try {
        sh.setName(SHEET_DETAIL);
      } catch (_) {}
    }
    return sh;
  }
  return null;
}

function sheetDetail_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('No hay spreadsheet activo. Abre el Sheet de Guías.');
  var sh = findDetailSheet_(ss, true);
  if (!sh) sh = ss.insertSheet(SHEET_DETAIL);
  ensureDetailHeaders_(sh);
  return sh;
}

function sheetDetailRead_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('No hay spreadsheet activo. Abre el Sheet de Guías.');
  var sh = findDetailSheet_(ss, false);
  if (!sh) throw new Error('No existe la hoja ' + SHEET_DETAIL);
  return sh;
}

function ensureDetailHeaders_(sh) {
  var lastRow = sh.getLastRow();
  var first = lastRow ? clean_(sh.getRange(1, 1).getValue()).toUpperCase() : '';
  if (!lastRow || !first) {
    writeDetailHeaders_(sh);
    return;
  }
  if (first !== DETAIL_HEADERS[0].toUpperCase()) {
    throw new Error('La hoja "' + sh.getName() + '" tiene encabezados incompatibles');
  }
  // Sincroniza encabezados (quita columnas viejas / duplicadas)
  var lastCol = Math.max(sh.getLastColumn(), 1);
  var headers = sh.getRange(1, 1, 1, lastCol).getDisplayValues()[0];
  var needRewrite = lastCol > DETAIL_HEADERS.length || headers.length < DETAIL_HEADERS.length;
  for (var i = 0; i < DETAIL_HEADERS.length; i++) {
    if (clean_(headers[i]).toUpperCase() !== DETAIL_HEADERS[i].toUpperCase()) {
      needRewrite = true;
      break;
    }
  }
  var seen = {};
  for (var j = 0; j < headers.length; j++) {
    var h = clean_(headers[j]).toUpperCase();
    if (!h) continue;
    if (h === 'HORA RECOJO' || h === 'SEND ID' || h === 'COD LOTE') needRewrite = true;
    if (seen[h]) needRewrite = true; // p.ej. HORA SUBIDA duplicada
    seen[h] = true;
  }
  if (needRewrite) writeDetailHeaders_(sh);
  else stripObsoleteHeaders_(sh);
}

function writeDetailHeaders_(sh) {
  sh.getRange(1, 1, 1, DETAIL_HEADERS.length).setValues([DETAIL_HEADERS]);
  sh.setFrozenRows(1);
  sh.getRange(1, 1, 1, DETAIL_HEADERS.length)
    .setFontWeight('bold')
    .setBackground('#e00b29')
    .setFontColor('#ffffff');
  // Borra encabezados huérfanos a la derecha (ej. 2.ª HORA SUBIDA)
  var lastCol = Math.max(sh.getLastColumn(), DETAIL_HEADERS.length);
  if (lastCol > DETAIL_HEADERS.length) {
    sh.getRange(1, DETAIL_HEADERS.length + 1, 1, lastCol).clearContent().clearFormat();
  }
  stripObsoleteHeaders_(sh);
}

function setupDetallesGuiasSheet_() {
  var sh = sheetDetail_();
  return {
    ok: true,
    api: 'guias',
    action: 'setupDetallesGuias',
    sheet: sh.getName(),
    headers: DETAIL_HEADERS.slice(),
    rows: Math.max(0, sh.getLastRow() - 1)
  };
}

/**
 * Lista filas de DETALLES-GUIAS (misma lógica de fechas que listarGuias).
 */
function listarDetallesGuias_(params) {
  params = params || {};
  var filter = collectFechas_(params);
  var dniFilter = digits_(params.dni);
  var limit = Math.min(5000, Math.max(1, number_(params.limit) || 1000));

  var sh;
  try {
    sh = sheetDetailRead_();
  } catch (_) {
    return {
      fecha: filter.fechaHasta || limaTodayIso_(),
      fechas: filter.fechas,
      fechaDesde: filter.fechaDesde,
      fechaHasta: filter.fechaHasta,
      count: 0,
      matched: 0,
      scanned: 0,
      limit: limit,
      sheet: SHEET_DETAIL,
      columns: DETAIL_HEADERS.slice(),
      keys: DETAIL_KEYS.slice(),
      items: []
    };
  }

  var lastRow = sh.getLastRow();
  if (lastRow < 2) {
    return {
      fecha: filter.fechaHasta || limaTodayIso_(),
      fechas: filter.fechas,
      fechaDesde: filter.fechaDesde,
      fechaHasta: filter.fechaHasta,
      count: 0,
      matched: 0,
      scanned: 0,
      limit: limit,
      sheet: sh.getName(),
      columns: DETAIL_HEADERS.slice(),
      keys: DETAIL_KEYS.slice(),
      items: []
    };
  }

  var width = Math.max(DETAIL_HEADERS.length, sh.getLastColumn());
  var dataRows = lastRow - 1;
  var data = sh.getRange(2, 1, dataRows, width).getDisplayValues();
  var items = [];
  var matched = 0;
  for (var i = data.length - 1; i >= 0; i--) {
    var row = data[i];
    var rowFecha = normalizeFechaRow_(row[0]);
    if (!filter.set[rowFecha]) continue;
    var rowDni = digits_(row[1]);
    if (dniFilter && rowDni.indexOf(dniFilter) < 0) continue;
    matched++;
    if (items.length >= limit) continue;
    items.push({
      fecha: rowFecha,
      supervisorDni: rowDni,
      supervisorNombre: clean_(row[2]).toUpperCase(),
      grupoLic: clean_(row[3]),
      numeroGuia: padGuiaNum_(row[4]) || clean_(row[4]),
      modulo: clean_(row[5]),
      turno: clean_(row[6]),
      lote: clean_(row[7]),
      fundo: normalizeFundo_(row[8]) || clean_(row[8]) || 'Licapa I',
      variedad: clean_(row[9]),
      jarras: number_(row[10]),
      jabas: number_(row[11]),
      horaSubida: clean_(row[12]),
      rowNum: i + 2,
      subido: true
    });
  }

  return {
    fecha: filter.fechaHasta || limaTodayIso_(),
    fechas: filter.fechas,
    fechaDesde: filter.fechaDesde,
    fechaHasta: filter.fechaHasta,
    count: items.length,
    matched: matched,
    scanned: data.length,
    limit: limit,
    truncated: matched > items.length,
    sheet: sh.getName(),
    columns: DETAIL_HEADERS.slice(),
    keys: DETAIL_KEYS.slice(),
    items: items
  };
}

function normalizeGuidesLic_(value) {
  var raw = clean_(value);
  if (!raw) return '';
  var up = raw.toUpperCase().replace(/_/g, ' ').replace(/\s+/g, ' ');
  if (/NO\s*TENGO/.test(up)) return 'NO TENGO POR AHORA';
  var digits = up.replace(/\D/g, '');
  var n = Number(digits);
  if (n >= 1 && n <= 70) {
    var num = n < 10 ? '0' + n : String(n);
    return 'LIC ' + num;
  }
  return raw;
}

function normalizeFundo_(value) {
  var raw = clean_(value);
  if (!raw) return 'Licapa I';
  var up = raw.toUpperCase().replace(/\s+/g, ' ');
  if (up === 'LICAPA III' || up === 'LICAPA 3' || up === 'LICAPAIII') return 'Licapa III';
  if (up === 'LICAPA II' || up === 'LICAPA 2' || up === 'LICAPAII') return 'Licapa II';
  if (
    up === 'LICAPA I' ||
    up === 'LICAPA 1' ||
    up === 'LICAPAI' ||
    up === 'LICAPA'
  ) {
    return 'Licapa I';
  }
  return 'Licapa I';
}

function limaTodayIso_() {
  return Utilities.formatDate(new Date(), 'America/Lima', 'yyyy-MM-dd');
}

function addDaysIso_(iso, days) {
  var m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '';
  var dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  dt.setUTCDate(dt.getUTCDate() + Number(days || 0));
  var y = dt.getUTCFullYear();
  var mo = dt.getUTCMonth() + 1;
  var da = dt.getUTCDate();
  return (
    y +
    '-' +
    (mo < 10 ? '0' + mo : String(mo)) +
    '-' +
    (da < 10 ? '0' + da : String(da))
  );
}

function isIsoDay_(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));
}

function mergeListarParams_(body, data) {
  body = body && typeof body === 'object' ? body : {};
  data = data && typeof data === 'object' && !Array.isArray(data) ? data : {};
  return {
    fecha: body.fecha || data.fecha,
    fechas: body.fechas || data.fechas,
    fechaDesde: body.fechaDesde || body.desde || data.fechaDesde || data.desde,
    fechaHasta: body.fechaHasta || body.hasta || data.fechaHasta || data.hasta,
    dni: body.dni || data.dni || body.supervisorDni || data.supervisorDni,
    limit: body.limit || data.limit
  };
}

/**
 * Fechas a devolver.
 * - fecha=YYYY-MM-DD → solo ese día
 * - fechaDesde + fechaHasta → rango inclusive
 * - fechas=YYYY-MM-DD,YYYY-MM-DD → lista
 * - sin fecha → AYER + HOY (Lima)
 */
function collectFechas_(params) {
  params = params || {};
  var set = {};
  function add(value) {
    var f = normalizeFechaRow_(value);
    if (isIsoDay_(f)) set[f] = true;
  }
  var fechasRaw = params.fechas;
  if (Array.isArray(fechasRaw)) {
    for (var i = 0; i < fechasRaw.length; i++) add(fechasRaw[i]);
  } else if (fechasRaw) {
    var parts = String(fechasRaw).split(/[,;|\s]+/);
    for (var p = 0; p < parts.length; p++) add(parts[p]);
  }
  var desde = normalizeFechaRow_(params.fechaDesde || params.desde);
  var hasta = normalizeFechaRow_(params.fechaHasta || params.hasta);
  if (isIsoDay_(desde) || isIsoDay_(hasta)) {
    if (!isIsoDay_(desde)) desde = hasta;
    if (!isIsoDay_(hasta)) hasta = desde;
    if (desde > hasta) {
      var tmp = desde;
      desde = hasta;
      hasta = tmp;
    }
    var cursor = desde;
    var guard = 0;
    while (cursor && cursor <= hasta && guard < 400) {
      add(cursor);
      cursor = addDaysIso_(cursor, 1);
      guard++;
    }
  }
  add(params.fecha);
  var keys = [];
  for (var k in set) {
    if (set.hasOwnProperty(k)) keys.push(k);
  }
  if (!keys.length) {
    var today = limaTodayIso_();
    add(today);
    add(addDaysIso_(today, -1));
    keys = [];
    for (var k2 in set) {
      if (set.hasOwnProperty(k2)) keys.push(k2);
    }
  }
  keys.sort();
  return {
    fechas: keys,
    fechaDesde: keys[0] || '',
    fechaHasta: keys[keys.length - 1] || '',
    set: set
  };
}

function splitCsv_(text) {
  var raw = clean_(text);
  if (!raw) return [];
  var parts = String(raw).split(',');
  var out = [];
  for (var i = 0; i < parts.length; i++) {
    var v = clean_(parts[i]);
    if (v) out.push(v);
  }
  return out;
}

/**
 * GET/POST listarGuias — todas las columnas, por fecha o rango.
 * Sin fecha: ayer + hoy. Orden: más reciente primero.
 */
function listarGuias_(params) {
  params = params || {};
  var filter = collectFechas_(params);
  var dniFilter = digits_(params.dni);
  var limit = Math.min(2000, Math.max(1, number_(params.limit) || 500));

  var sh = sheetRead_();
  var lastRow = sh.getLastRow();
  if (lastRow < 2) {
    return {
      fecha: filter.fechaHasta || limaTodayIso_(),
      fechas: filter.fechas,
      fechaDesde: filter.fechaDesde,
      fechaHasta: filter.fechaHasta,
      count: 0,
      matched: 0,
      scanned: 0,
      limit: limit,
      items: []
    };
  }

  // Lee TODAS las filas de datos (2 → lastRow). No filtra por fundo.
  // getDisplayValues: la fecha se compara como se ve en el Sheet (evita desfase UTC).
  var width = Math.max(HEADERS.length, sh.getLastColumn());
  var dataRows = lastRow - 1;
  var data = sh.getRange(2, 1, dataRows, width).getDisplayValues();
  var items = [];
  var matched = 0;
  for (var i = data.length - 1; i >= 0; i--) {
    var row = data[i];
    var rowFecha = normalizeFechaRow_(row[2]);
    if (!filter.set[rowFecha]) continue;
    var rowDni = digits_(row[1]);
    if (dniFilter && rowDni.indexOf(dniFilter) < 0) continue;
    matched++;

    var lotesTxt = clean_(row[9]);
    var lotesDescarteTxt = clean_(row[10]);
    var jabasDescTxt = clean_(row[11]);
    var numerosTxt = clean_(row[12]);

    if (items.length < limit) {
      items.push({
        supervisorNombre: clean_(row[0]).toUpperCase(),
        supervisorDni: rowDni,
        fecha: rowFecha,
        grupoLic: clean_(row[3]),
        totalJarras: number_(row[4]),
        totalJabas: number_(row[5]),
        descarteJarras: number_(row[6]),
        descarteJabas: number_(row[7]),
        fundo: clean_(row[8]),
        lotes: lotesTxt,
        lotesLista: splitCsv_(lotesTxt),
        lotesDescarte: lotesDescarteTxt,
        lotesDescarteLista: splitCsv_(lotesDescarteTxt),
        jabasDescarteDistribucion: jabasDescTxt,
        jabasDescarteLista: splitCsv_(jabasDescTxt).map(function (n) {
          return number_(n);
        }),
        numerosGuias: numerosTxt,
        numerosGuiasLista: splitCsv_(numerosTxt),
        cantidadGuias: number_(row[13]),
        registroManual: number_(row[14]),
        horaSubida: clean_(row[15]),
        rowNum: i + 2,
        subido: true
      });
    }
  }

  return {
    fecha: filter.fechaHasta || limaTodayIso_(),
    fechas: filter.fechas,
    fechaDesde: filter.fechaDesde,
    fechaHasta: filter.fechaHasta,
    count: items.length,
    matched: matched,
    scanned: data.length,
    limit: limit,
    truncated: matched > items.length,
    items: items
  };
}

function normalizeFechaRow_(value) {
  if (value instanceof Date && !isNaN(value.getTime())) {
    return Utilities.formatDate(value, 'America/Lima', 'yyyy-MM-dd');
  }
  var s = clean_(value);
  if (!s) return '';
  // 2026-10-21 o 2026-10-21 12:00:00
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  // 21/10/2026 o 21-10-2026 (día/mes/año Perú)
  var m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/);
  if (m) {
    var dd = Number(m[1]);
    var mm = Number(m[2]);
    var yy = Number(m[3]);
    if (dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12) {
      return (
        yy +
        '-' +
        (mm < 10 ? '0' + mm : String(mm)) +
        '-' +
        (dd < 10 ? '0' + dd : String(dd))
      );
    }
  }
  return s;
}

/** Solo lectura. GET / listar NUNCA escribe, migra ni borra celdas. */
function sheetRead_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('No hay spreadsheet activo. Abre el Sheet de Guías.');
  var sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) throw new Error('No existe la hoja ' + SHEET_NAME);
  return sh;
}

/** Escritura (registrarGuias). No borra filas de datos. */
function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('No hay spreadsheet activo. Abre el Sheet de Guías.');
  var sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) sh = ss.insertSheet(SHEET_NAME);
  ensureHeaders_(sh);
  return sh;
}

function headersMatchWanted_(headers) {
  if (!headers || headers.length < HEADERS.length) return false;
  for (var i = 0; i < HEADERS.length; i++) {
    if (clean_(headers[i]).toUpperCase() !== HEADERS[i].toUpperCase()) return false;
  }
  return true;
}

/** Quita encabezados viejos que ya no usamos (no borra filas de datos). */
function stripObsoleteHeaders_(sh) {
  var drop = { 'SEND ID': true, 'HORA RECOJO': true, 'COD LOTE': true };
  var lastCol = Math.max(sh.getLastColumn(), 1);
  var headers = sh.getRange(1, 1, 1, lastCol).getDisplayValues()[0];
  for (var i = 0; i < headers.length; i++) {
    if (drop[clean_(headers[i]).toUpperCase()]) {
      sh.getRange(1, i + 1).clearContent().clearFormat();
    }
  }
}

function stripSendIdHeader_(sh) {
  stripObsoleteHeaders_(sh);
}

function styleHeaders_(sh) {
  sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
  sh.setFrozenRows(1);
  sh.getRange(1, 1, 1, HEADERS.length)
    .setFontWeight('bold')
    .setBackground('#e00b29')
    .setFontColor('#ffffff');
  if (sh.getLastRow() >= 2) {
    var dniRows = Math.max(0, sh.getLastRow() - 1);
    sh.getRange(2, 2, dniRows, 1).setNumberFormat('@');
  }
  stripSendIdHeader_(sh);
}

function ensureHeaders_(sh) {
  var lastRow = sh.getLastRow();
  var first = lastRow ? clean_(sh.getRange(1, 1).getValue()).toUpperCase() : '';
  if (!lastRow || !first) {
    writeHeaders_(sh);
    return;
  }
  if (first !== HEADERS[0].toUpperCase()) {
    throw new Error('La hoja "' + sh.getName() + '" tiene encabezados incompatibles');
  }
  stripSendIdHeader_(sh);
}

function writeHeaders_(sh) {
  styleHeaders_(sh);
}

function parseDataParam_(params) {
  params = params || {};
  if (params.data && typeof params.data === 'object') return params.data;
  if (params.data) {
    try {
      return JSON.parse(String(params.data));
    } catch (_) {}
  }
  return params;
}

function number_(value) {
  var n = Number(value);
  return isFinite(n) ? n : 0;
}

function formatHora_(value) {
  var date = value ? new Date(value) : new Date();
  if (isNaN(date.getTime())) date = new Date();
  return Utilities.formatDate(date, 'America/Lima', 'hh:mm:ss a');
}

function parseBody_(e) {
  var raw = '';
  if (e && e.postData && e.postData.contents != null) {
    raw = String(e.postData.contents);
  } else if (e && e.parameter && e.parameter.data) {
    return {
      action: String(e.parameter.action || 'registrarGuias').trim(),
      data: e.parameter.data
    };
  }
  raw = String(raw || '').trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch (err) {
    var m = raw.match(/\{[\s\S]*\}/);
    if (m) {
      try {
        return JSON.parse(m[0]);
      } catch (ignore) {}
    }
    var out = {};
    var parts = raw.split('&');
    for (var i = 0; i < parts.length; i++) {
      var kv = parts[i].split('=');
      if (kv.length >= 2) {
        out[decodeURIComponent(kv[0])] = decodeURIComponent(
          kv.slice(1).join('=').replace(/\+/g, ' ')
        );
      }
    }
    return out;
  }
}

function jsonOut_(obj) {
  var out = JSON.stringify(obj);
  if (_jsonpCb) {
    return ContentService.createTextOutput(_jsonpCb + '(' + out + ')').setMimeType(
      ContentService.MimeType.JAVASCRIPT
    );
  }
  return ContentService.createTextOutput(out).setMimeType(ContentService.MimeType.JSON);
}

function nowIso_() {
  return new Date().toISOString();
}

function clean_(v) {
  if (v == null) return '';
  return String(v).trim();
}

function digits_(v) {
  return String(clean_(v) || '').replace(/\D/g, '');
}
