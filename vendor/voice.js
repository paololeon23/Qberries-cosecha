/**
 * Voz del bot (campo) · Web Speech API local (sin internet)
 * - speechSynthesis + SpeechSynthesisUtterance
 * - Cola de frases (no se pisan)
 * - resume() keepAlive cada 5s (Android/Chrome)
 * - unlockVoice al toque (iPhone)
 * - Preferencia voz es localService
 * - Watchdog si una frase se traba
 * - Pausa ~280 ms entre frases (Android)
 */
(function (global) {
  "use strict";

  const PREF_KEY = "qb_voice_pref_v1";
  const SPEAK_GAP_MS = 280;
  const REPEAT_COOLDOWN_MS = 6500;
  const KEEPALIVE_MS = 5000;
  const WATCHDOG_MIN_MS = 3500;
  const WATCHDOG_PER_CHAR_MS = 85;
  const WATCHDOG_MAX_MS = 14000;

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

  function waitVoices(ms = 2500) {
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
      setTimeout(finish, ms);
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
    if (lang.includes("pe") || lang.includes("mx") || lang.includes("us") || lang.includes("es-es") || lang.includes("419")) {
      s += 12;
    }
    // Preferir voz local del celular (no nube)
    try {
      if (v.localService === true) s += 35;
      if (v.localService === false) s -= 25;
    } catch {
      /* ignore */
    }
    if (
      /female|mujer|woman|femenin|paulina|sabina|monica|mónica|lucia|lucía|carmen|elena|soledad|francisca|isabela|maria|maría|dalia|salma|esperanza|google español|español/.test(
        name
      )
    ) {
      s += 50;
    }
    if (/male|hombre|man|jorge|carlos|diego|pablo|juan|miguel/.test(name)) s -= 30;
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

  function resumeSynth_() {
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
    keepAliveTimer = global.setInterval(() => {
      const synth = global.speechSynthesis;
      if (!synth) return;
      // Chrome/Android: al bloquear pantalla pausa la cola
      if (synth.speaking || synth.pending || pumping || queue.length) {
        resumeSynth_();
      }
    }, KEEPALIVE_MS);
  }

  function stopKeepAlive_() {
    if (!keepAliveTimer) return;
    clearInterval(keepAliveTimer);
    keepAliveTimer = 0;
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
        if (!document.hidden) resumeSynth_();
      },
      { passive: true }
    );
  }

  function unlockVoice() {
    const synth = global.speechSynthesis;
    if (!synth) return;
    bindTouchUnlock_();
    startKeepAlive_();
    resumeSynth_();
    ensureVoices();
    if (unlocked) return;
    unlocked = true;
    try {
      // Despertar motor en el mismo gesto del usuario (iPhone)
      const u = new SpeechSynthesisUtterance(isIOS_() ? " " : ".");
      u.volume = 0.01;
      u.rate = 2;
      u.pitch = 1;
      u.lang = preferredLang || "es-PE";
      synth.speak(u);
    } catch {
      /* ignore */
    }
  }

  function cleanSpeakText(text) {
    return String(text || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 220);
  }

  /** Quita DNI, códigos y basura antes de decir un nombre. */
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
      Math.max(WATCHDOG_MIN_MS, 1200 + n * WATCHDOG_PER_CHAR_MS)
    );
  }

  function gapMs_() {
    // Android: pausa para que no deletree letra por letra
    if (isAndroid_()) return SPEAK_GAP_MS;
    return isIOS_() ? 120 : 160;
  }

  function speakUtterance_(text, opts) {
    const synth = global.speechSynthesis;
    const msg = cleanSpeakText(text);
    if (!synth || !msg) return Promise.resolve(false);

    unlockVoice();
    resumeSynth_();
    const mySeq = speakSeq;

    return ensureVoices().then((voices) => {
      if (mySeq !== speakSeq) return false;
      return new Promise((resolve) => {
        const u = new SpeechSynthesisUtterance(msg);
        const voice = pickVoice(voices);
        if (voice) {
          u.voice = voice;
          u.lang = voice.lang || preferredLang || "es-PE";
        } else {
          u.lang = preferredLang || "es-PE";
        }
        u.rate = typeof opts.rate === "number" ? opts.rate : 1.02;
        u.pitch = typeof opts.pitch === "number" ? opts.pitch : 1.05;
        u.volume = 1;

        let settled = false;
        const done = (ok) => {
          if (settled) return;
          settled = true;
          try {
            clearTimeout(watch);
          } catch {
            /* ignore */
          }
          resolve(!!ok);
        };

        u.onend = () => done(true);
        u.onerror = () => done(false);
        u.onboundary = () => resumeSynth_();

        // Watchdog: si se traba, corta y pasa a la siguiente
        const watch = setTimeout(() => {
          try {
            if (synth.speaking || synth.pending) synth.cancel();
          } catch {
            /* ignore */
          }
          done(false);
        }, watchdogMs_(msg));

        try {
          synth.speak(u);
          setTimeout(resumeSynth_, 30);
          setTimeout(resumeSynth_, 120);
        } catch {
          done(false);
        }
      });
    });
  }

  async function pumpQueue_() {
    if (pumping) return;
    pumping = true;
    startKeepAlive_();
    try {
      while (queue.length) {
        if (speakSeq < 0) break; // stopped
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
        // Pausa entre frases (sobre todo Android)
        if (queue.length) {
          await new Promise((r) => setTimeout(r, gapMs_()));
          resumeSynth_();
        }
      }
    } finally {
      pumping = false;
      if (!queue.length && !global.speechSynthesis?.speaking) {
        // keepAlive sigue por si Chrome pausa más tarde
      }
    }
  }

  /** Encola frase · no se pisan (salen una tras otra). */
  function speak(text, opts = {}) {
    const msg = cleanSpeakText(text);
    if (!msg) return Promise.resolve(false);
    unlockVoice();
    return new Promise((resolve) => {
      queue.push({ text: msg, opts: opts || {}, resolve });
      pumpQueue_();
    });
  }

  /** Habla ya (salta cola solo si force y vacía). Preferir speak(). */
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

  // Arranque: escuchar toques y keepAlive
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
