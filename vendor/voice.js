/**
 * Voz del bot (campo) · Web Speech API local (sin internet)
 * - speechSynthesis + SpeechSynthesisUtterance
 * - Cola de frases (no se pisan)
 * - Android: resume() keepAlive cada 5s (Chrome pausa al bloquear)
 * - iPhone: unlock al toque + NO resume/cancel agresivo (rompe Safari)
 * - Preferencia voz es localService
 * - Watchdog / reintento si no arranca
 * - Pausa entre frases
 */
(function (global) {
  "use strict";

  const PREF_KEY = "qb_voice_pref_v1";
  const SPEAK_GAP_ANDROID_MS = 280;
  const SPEAK_GAP_IOS_MS = 160;
  const REPEAT_COOLDOWN_MS = 6500;
  const KEEPALIVE_MS = 5000;
  const WATCHDOG_MIN_MS = 4000;
  const WATCHDOG_PER_CHAR_MS = 90;
  const WATCHDOG_MAX_MS = 16000;

  let lastSpoken = "";
  let lastSpokenAt = 0;
  let unlocked = false;
  let preferredVoiceURI = "";
  let preferredVoiceName = "";
  let preferredLang = "es-PE";
  let voiceReady = null;
  let speakSeq = 0;
  let keepAliveTimer = 0;
  let touchBound = false;
  /** Mantener ref viva (Safari a veces no dispara onend si se GC). */
  let currentUtterance = null;
  let unlockUtterance = null;

  /** @type {{ text: string, opts: object, resolve: function }[]} */
  const queue = [];
  let pumping = false;

  try {
    const raw = localStorage.getItem(PREF_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      preferredVoiceURI = String(p.uri || "");
      preferredVoiceName = String(p.name || "");
      preferredLang = String(p.lang || "es-PE") || "es-PE";
    }
  } catch {
    /* ignore */
  }

  function isAndroid_() {
    try {
      return /Android/i.test(String(navigator.userAgent || ""));
    } catch {
      return false;
    }
  }

  function isIOS_() {
    try {
      const ua = String(navigator.userAgent || "");
      if (/iPad|iPhone|iPod/i.test(ua)) return true;
      return (
        navigator.platform === "MacIntel" &&
        Number(navigator.maxTouchPoints || 0) > 1
      );
    } catch {
      return false;
    }
  }

  function savePref() {
    try {
      localStorage.setItem(
        PREF_KEY,
        JSON.stringify({
          uri: preferredVoiceURI,
          name: preferredVoiceName,
          lang: preferredLang,
        })
      );
    } catch {
      /* ignore */
    }
  }

  function waitVoices(ms = 2800) {
    const synth = global.speechSynthesis;
    if (!synth) return Promise.resolve([]);
    const have = synth.getVoices();
    if (have && have.length) return Promise.resolve(have);
    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        try {
          synth.removeEventListener("voiceschanged", onChange);
        } catch {
          /* ignore */
        }
        resolve(synth.getVoices() || []);
      };
      const onChange = () => finish();
      try {
        synth.addEventListener("voiceschanged", onChange);
      } catch {
        /* ignore */
      }
      // iOS carga voces tarde
      setTimeout(finish, isIOS_() ? ms : 1800);
    });
  }

  function ensureVoices() {
    if (!voiceReady) voiceReady = waitVoices();
    return voiceReady;
  }

  function scoreVoice(v) {
    const name = String(v.name || "").toLowerCase();
    const lang = String(v.lang || "").toLowerCase();
    let s = 0;
    if (lang.startsWith("es")) s += 40;
    if (
      lang.includes("pe") ||
      lang.includes("mx") ||
      lang.includes("us") ||
      lang.includes("es-es") ||
      lang.includes("419")
    ) {
      s += 14;
    }
    try {
      if (v.localService === true) s += 40;
      if (v.localService === false) s -= 30;
    } catch {
      /* ignore */
    }
    // Voces típicas iPhone / Google
    if (
      /paulina|monica|mónica|sabina|lucia|lucía|carmen|elena|soledad|maria|maría|isabela|dalia|salma|esperanza|español|spanish|mexico|méxico|femenin|female|mujer|woman/.test(
        name
      )
    ) {
      s += 55;
    }
    if (/male|hombre|man|jorge|carlos|diego|pablo|juan|miguel|juan/.test(name)) {
      s -= 30;
    }
    if (preferredVoiceURI && v.voiceURI === preferredVoiceURI) s += 100;
    if (preferredVoiceName && name === preferredVoiceName.toLowerCase()) s += 80;
    return s;
  }

  function pickVoice(voices) {
    if (!voices || !voices.length) return null;
    let best = null;
    let bestScore = -1e9;
    for (const v of voices) {
      const s = scoreVoice(v);
      if (s > bestScore) {
        bestScore = s;
        best = v;
      }
    }
    return best;
  }

  function iosLang_() {
    // iOS suele tener es-MX / es-ES; es-PE a veces no
    return preferredLang && /^es/i.test(preferredLang)
      ? preferredLang
      : "es-MX";
  }

  function resumeSynth_() {
    // En iPhone resume()/pause() puede dejar la voz muerta → no usar
    if (isIOS_()) return;
    const synth = global.speechSynthesis;
    if (!synth) return;
    try {
      if (synth.paused) synth.resume();
    } catch {
      /* ignore */
    }
  }

  function startKeepAlive_() {
    if (keepAliveTimer) return;
    // Solo Android/Chrome: iOS no necesita (y resume lo rompe)
    if (isIOS_()) return;
    keepAliveTimer = global.setInterval(() => {
      const synth = global.speechSynthesis;
      if (!synth) return;
      if (synth.speaking || synth.pending || pumping || queue.length) {
        resumeSynth_();
      }
    }, KEEPALIVE_MS);
  }

  function bindTouchUnlock_() {
    if (touchBound || typeof document === "undefined") return;
    touchBound = true;
    const wake = () => unlockVoice();
    ["pointerdown", "touchstart", "click", "keydown"].forEach((ev) => {
      document.addEventListener(ev, wake, { passive: true, capture: true });
    });
    document.addEventListener(
      "visibilitychange",
      () => {
        if (document.hidden) return;
        if (!isIOS_()) resumeSynth_();
        // iOS: al volver, re-desbloquear si hace falta (siguiente toque)
        if (isIOS_() && unlocked) {
          /* sesión de voz suele seguir; no cancelar */
        }
      },
      { passive: true }
    );
  }

  /**
   * iPhone: el primer speak DEBE ir en el toque del usuario.
   * No cancelar esa utterance (si se cancela, Safari bloquea lo demás).
   */
  function unlockVoice() {
    const synth = global.speechSynthesis;
    if (!synth) return;
    bindTouchUnlock_();
    startKeepAlive_();
    if (!isIOS_()) resumeSynth_();
    ensureVoices();

    if (unlocked) return;
    unlocked = true;
    try {
      const u = new SpeechSynthesisUtterance(isIOS_() ? " " : ".");
      unlockUtterance = u;
      u.volume = 0;
      u.rate = isIOS_() ? 1 : 2;
      u.pitch = 1;
      u.lang = isIOS_() ? iosLang_() : preferredLang || "es-PE";
      // No asignar voice en unlock iOS (más fiable)
      synth.speak(u);
    } catch {
      unlocked = false;
    }
  }

  function cleanSpeakText(text) {
    return String(text || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 220);
  }

  function prepareSpeakName(raw) {
    let s = String(raw || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
    s = s.replace(/\b\d{7,12}\b/g, " ");
    s = s.replace(/\b(dni|doc|documento|codigo|código|id|qr)\b/gi, " ");
    s = s.replace(/[^a-zA-ZñÑáéíóúÁÉÍÓÚüÜ\s.'-]/g, " ");
    s = s.replace(/\s+/g, " ").trim();
    if (!s) return "";
    const parts = s.split(" ").filter(Boolean);
    if (parts.length > 4) s = parts.slice(0, 4).join(" ");
    return s;
  }

  function watchdogMs_(text) {
    const n = String(text || "").length;
    return Math.min(
      WATCHDOG_MAX_MS,
      Math.max(WATCHDOG_MIN_MS, 1400 + n * WATCHDOG_PER_CHAR_MS)
    );
  }

  function gapMs_() {
    if (isAndroid_()) return SPEAK_GAP_ANDROID_MS;
    if (isIOS_()) return SPEAK_GAP_IOS_MS;
    return 160;
  }

  function wait_(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  /** Esperar a que termine el unlock silencioso (iOS). */
  async function waitUnlockClear_() {
    if (!isIOS_()) return;
    const synth = global.speechSynthesis;
    if (!synth) return;
    for (let i = 0; i < 12; i++) {
      if (!synth.speaking && !synth.pending) return;
      await wait_(40);
    }
  }

  function applyVoice_(u, voices) {
    const voice = pickVoice(voices);
    if (isIOS_()) {
      // iOS: lang primero; voice solo si es española (a veces voice rara = silencio)
      u.lang = (voice && /^es/i.test(voice.lang || "")) ? voice.lang : iosLang_();
      if (voice && /^es/i.test(String(voice.lang || "")) && voice.localService !== false) {
        try {
          u.voice = voice;
        } catch {
          /* solo lang */
        }
      }
      return;
    }
    if (voice) {
      u.voice = voice;
      u.lang = voice.lang || preferredLang || "es-PE";
    } else {
      u.lang = preferredLang || "es-PE";
    }
  }

  function speakOnce_(synth, msg, opts, voices) {
    return new Promise((resolve) => {
      const u = new SpeechSynthesisUtterance(msg);
      currentUtterance = u;
      applyVoice_(u, voices);
      u.rate = typeof opts.rate === "number" ? opts.rate : isIOS_() ? 1 : 1.02;
      u.pitch = typeof opts.pitch === "number" ? opts.pitch : 1.05;
      u.volume = 1;

      let settled = false;
      let started = false;
      const done = (ok) => {
        if (settled) return;
        settled = true;
        clearTimeout(watch);
        clearTimeout(startWatch);
        if (currentUtterance === u) currentUtterance = null;
        resolve(!!ok);
      };

      u.onstart = () => {
        started = true;
      };
      u.onend = () => done(true);
      u.onerror = () => done(started); // interrupted tras start ≈ ok parcial
      if (!isIOS_()) {
        u.onboundary = () => resumeSynth_();
      }

      const watch = setTimeout(() => {
        try {
          if (synth.speaking || synth.pending) synth.cancel();
        } catch {
          /* ignore */
        }
        done(false);
      }, watchdogMs_(msg));

      // iOS a veces no dispara onstart/onend: si nunca “speaking”, reintentar
      const startWatch = setTimeout(() => {
        if (settled || started) return;
        try {
          if (!synth.speaking) {
            try {
              synth.cancel();
            } catch {
              /* ignore */
            }
            done(false);
          }
        } catch {
          done(false);
        }
      }, isIOS_() ? 900 : 1600);

      try {
        if (!isIOS_()) resumeSynth_();
        synth.speak(u);
        if (!isIOS_()) {
          setTimeout(resumeSynth_, 40);
          setTimeout(resumeSynth_, 140);
        }
      } catch {
        done(false);
      }
    });
  }

  async function speakUtterance_(text, opts) {
    const synth = global.speechSynthesis;
    const msg = cleanSpeakText(text);
    if (!synth || !msg) return false;

    unlockVoice();
    if (!isIOS_()) resumeSynth_();
    const mySeq = speakSeq;

    // iOS: no pisar el unlock del toque
    await waitUnlockClear_();
    if (mySeq !== speakSeq) return false;

    // iOS Safari: pequeño delay mejora onend
    if (isIOS_()) await wait_(SPEAK_GAP_IOS_MS);

    const voices = await ensureVoices();
    if (mySeq !== speakSeq) return false;

    let ok = await speakOnce_(synth, msg, opts, voices);
    // Un reintento si iOS falló en silencio
    if (!ok && isIOS_() && mySeq === speakSeq) {
      await wait_(180);
      try {
        synth.cancel();
      } catch {
        /* ignore */
      }
      await wait_(120);
      ok = await speakOnce_(synth, msg, opts, voices);
    }
    return ok;
  }

  async function pumpQueue_() {
    if (pumping) return;
    pumping = true;
    startKeepAlive_();
    try {
      while (queue.length) {
        const item = queue.shift();
        if (!item) continue;
        const { text, opts, resolve } = item;
        const force = !!opts.force;
        const now = Date.now();
        if (
          !force &&
          text === lastSpoken &&
          now - lastSpokenAt < REPEAT_COOLDOWN_MS
        ) {
          resolve(false);
          continue;
        }
        lastSpoken = text;
        lastSpokenAt = now;
        let ok = false;
        try {
          ok = await speakUtterance_(text, opts);
        } catch {
          ok = false;
        }
        resolve(ok);
        if (queue.length) {
          await wait_(gapMs_());
          if (!isIOS_()) resumeSynth_();
        }
      }
    } finally {
      pumping = false;
    }
  }

  function speak(text, opts = {}) {
    const msg = cleanSpeakText(text);
    if (!msg) return Promise.resolve(false);
    unlockVoice();
    return new Promise((resolve) => {
      queue.push({ text: msg, opts: opts || {}, resolve });
      pumpQueue_();
    });
  }

  function speakNow(text, opts = {}) {
    return speak(text, opts);
  }

  function speakPersonName(name, opts = {}) {
    const cleaned = prepareSpeakName(name);
    if (!cleaned) return Promise.resolve(false);
    const prefix = opts.prefix != null ? String(opts.prefix) : "";
    const phrase = prefix ? `${prefix} ${cleaned}`.trim() : cleaned;
    return speak(phrase, opts);
  }

  function speakRepeated() {
    return speak("Persona repetida", { force: true });
  }

  function stopSpeaking() {
    speakSeq += 1;
    while (queue.length) {
      const item = queue.shift();
      try {
        item?.resolve?.(false);
      } catch {
        /* ignore */
      }
    }
    try {
      global.speechSynthesis?.cancel();
    } catch {
      /* ignore */
    }
    currentUtterance = null;
  }

  function listVoices() {
    return ensureVoices();
  }

  function setPreferredVoice(voice) {
    if (!voice) return;
    preferredVoiceURI = String(voice.voiceURI || "");
    preferredVoiceName = String(voice.name || "");
    preferredLang = String(voice.lang || "es-PE") || "es-PE";
    savePref();
  }

  bindTouchUnlock_();
  startKeepAlive_();
  ensureVoices();

  global.QBVoice = {
    unlockVoice,
    speak,
    speakNow,
    speakPersonName,
    speakRepeated,
    prepareSpeakName,
    stopSpeaking,
    listVoices,
    setPreferredVoice,
    ensureVoices,
  };
})(typeof window !== "undefined" ? window : globalThis);
