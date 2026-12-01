import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Login Guías en campo:
 * 1) Valida DNI + contraseña contra Code.gs (ACCESO-SUPERVISORES, SHA-256)
 * 2) Primera vez: pin === DNI → mustChange true
 * 3) setPassword guarda solo el hash en Google
 * Env: APPS_SCRIPT_URL, API_TOKEN
 * Fallback opcional: LOGIN_PIN / SUPERVISOR_PINS si Code.gs no responde
 */
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

function json(statusCode, payload) {
  return {
    statusCode,
    headers: cors,
    body: JSON.stringify(payload),
  };
}

function digits(v) {
  return String(v || "").replace(/\D/g, "");
}

function signToken(dni, secret) {
  const payload = Buffer.from(
    JSON.stringify({ dni, issuedAt: Date.now(), version: 2 })
  ).toString("base64url");
  const signature = createHmac("sha256", secret)
    .update(payload)
    .digest("base64url");
  return `${payload}.${signature}`;
}

function verifySessionToken(token, expectedDni, secret) {
  try {
    const [payload, suppliedSignature] = String(token || "").split(".");
    if (!payload || !suppliedSignature || !secret) return false;
    const expectedSignature = createHmac("sha256", secret)
      .update(payload)
      .digest("base64url");
    const supplied = Buffer.from(suppliedSignature);
    const expected = Buffer.from(expectedSignature);
    if (
      supplied.length !== expected.length ||
      !timingSafeEqual(supplied, expected)
    ) {
      return false;
    }
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    const dni = digits(data?.dni);
    if (!dni || (expectedDni && dni !== expectedDni)) return false;
    const age = Date.now() - Number(data?.issuedAt || 0);
    if (!Number.isFinite(age) || age < 0 || age > 1000 * 60 * 60 * 24 * 14) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function callAppsScript(action, payload) {
  const url = String(process.env.APPS_SCRIPT_URL || "").trim();
  const token = String(process.env.API_TOKEN || "").trim();
  if (!url || !token) {
    return {
      ok: false,
      configError: true,
      error:
        "Falta APPS_SCRIPT_URL o API_TOKEN en Netlify (Site settings → Environment variables)",
    };
  }
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action,
      token,
      ...payload,
      data: payload,
    }),
  });
  const text = await res.text();
  let data = {};
  try {
    data = JSON.parse(text);
  } catch {
    return {
      ok: false,
      unreachable: true,
      error: "Apps Script no respondió JSON. Publique de nuevo Code.gs (Nueva versión).",
    };
  }
  return data;
}

function fallbackEnvPin(dni, pin) {
  const masterPin = String(process.env.LOGIN_PIN || "").trim();
  let supervisorPins = {};
  try {
    supervisorPins = JSON.parse(process.env.SUPERVISOR_PINS || "{}");
  } catch {
    return { ok: false, error: "SUPERVISOR_PINS no es JSON válido" };
  }
  const hasPersonal = Object.keys(supervisorPins).length > 0;
  if (hasPersonal) {
    const personal = String(supervisorPins[dni] || "").trim();
    if (!personal) {
      return { ok: false, error: "Supervisor sin acceso configurado" };
    }
    if (pin !== personal) {
      return { ok: false, error: "Contraseña incorrecta" };
    }
    return { ok: true, mustChange: false, via: "env" };
  }
  if (!masterPin) {
    return {
      ok: false,
      error:
        "No hay respaldo LOGIN_PIN. Configure APPS_SCRIPT_URL + API_TOKEN y pegue Code.gs actualizado",
    };
  }
  if (pin !== masterPin && pin !== dni) {
    return { ok: false, error: "Contraseña incorrecta" };
  }
  return { ok: true, mustChange: pin === dni, via: "env" };
}

export async function handler(event) {
  if (event.httpMethod === "OPTIONS") {
    return { statusCode: 204, headers: cors, body: "" };
  }
  if (event.httpMethod !== "POST") {
    return json(405, { ok: false, error: "Method not allowed" });
  }

  const signingSecret = String(process.env.API_TOKEN || "").trim();
  if (!signingSecret) {
    return json(500, { ok: false, error: "Falta API_TOKEN en Netlify" });
  }

  let body = {};
  try {
    body = JSON.parse(event.body || "{}");
  } catch {
    return json(400, { ok: false, error: "JSON inválido" });
  }

  const action = String(body.action || "login").trim();
  const dni = digits(body.dni);
  const pin = String(body.pin || body.password || body.clave || "").trim();

  if (!/^\d{8,12}$/.test(dni)) {
    return json(400, { ok: false, error: "DNI inválido" });
  }

  if (action === "setPassword" || action === "cambiarPassword") {
    const currentPin = String(
      body.currentPin || body.pinActual || body.oldPin || ""
    ).trim();
    const sessionToken = String(body.token || body.authToken || "").trim();
    // Exige sesión emitida tras verificarAcceso (primer ingreso o reingreso).
    if (!sessionToken || !verifySessionToken(sessionToken, dni, signingSecret)) {
      return json(401, { ok: false, error: "Sesión inválida. Inicie sesión de nuevo." });
    }
    if (!pin) {
      return json(400, { ok: false, error: "Ingrese la nueva contraseña" });
    }
    if (pin.length < 6) {
      return json(400, {
        ok: false,
        error: "La contraseña debe tener al menos 6 caracteres",
      });
    }
    if (pin === dni) {
      return json(400, {
        ok: false,
        error: "Elija una contraseña distinta a su DNI",
      });
    }

    try {
      const result = await callAppsScript("setPassword", {
        dni,
        pin,
        currentPin,
      });
      if (!result?.ok) {
        return json(400, {
          ok: false,
          error: result?.error || result?.message || "No se pudo guardar",
        });
      }
      return json(200, {
        ok: true,
        dni,
        mustChange: false,
        token: signToken(dni, signingSecret),
      });
    } catch {
      return json(502, {
        ok: false,
        error: "No se pudo guardar la contraseña. Revise la conexión.",
      });
    }
  }

  if (!pin) {
    return json(400, { ok: false, error: "Ingrese la contraseña" });
  }

  let verified = null;
  try {
    verified = await callAppsScript("verificarAcceso", { dni, pin });
  } catch {
    verified = { ok: false, unreachable: true, error: "No se pudo contactar Apps Script" };
  }

  if (verified && verified.ok === true) {
    return json(200, {
      ok: true,
      dni,
      mustChange: !!verified.mustChange,
      firstLogin: !!verified.firstLogin,
      token: signToken(dni, signingSecret),
    });
  }

  // Error de configuración Netlify / deploy Code.gs (no es contraseña incorrecta).
  if (verified && (verified.configError || verified.unreachable)) {
    return json(503, {
      ok: false,
      error:
        verified.error ||
        "Servidor de acceso no disponible. Revise APPS_SCRIPT_URL, API_TOKEN y Code.gs",
    });
  }

  // Code.gs respondió rechazo real: no usar PIN de entorno (auditoría).
  if (verified && verified.ok === false) {
    return json(401, {
      ok: false,
      error: verified.error || verified.message || "Contraseña incorrecta",
    });
  }

  // Solo si Code.gs no respondió: fallback de emergencia Netlify.
  const fallback = fallbackEnvPin(dni, pin);
  if (!fallback.ok) {
    return json(503, {
      ok: false,
      error:
        fallback.error ||
        "No se pudo validar. Revise Code.gs (verificarAcceso) y variables Netlify",
    });
  }
  return json(200, {
    ok: true,
    dni,
    mustChange: !!fallback.mustChange,
    token: signToken(dni, signingSecret),
    via: "env-fallback",
  });
}
