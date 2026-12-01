/**
 * Voz del bot (campo) · speechSynthesis local, sin internet
 * - Preferencia mujer / es-PE
 * - Limpia DNI y códigos antes de hablar nombres
 */
(function (global) {
  "use strict";

  const PREF_KEY = "qb_voice_pref_v1";
  const SPEAK_GAP_MS = 280;
  const REPEAT_COOLDOWN_MS = 6500;

  let lastSpoken = "";
  let lastSpokenAt = 0;
  let unlocked = false;
  let preferredVoiceURI = "";
  let preferredVoiceName = "";
  let preferredLang = "es-PE";
  let voiceReady = null;
  let queueTail = Promise.resolve();
  let speakSeq = 0;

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
    if (lang.includes("pe") || lang.includes("mx") || lang.includes("es-es")) s += 10;
    if (/female|mujer|woman|femenin|paulina|sabina|monica|mónica|lucia|lucía|carmen|elena|soledad|francisca|isabela|maria|maría|dalia|salma|esperanza/.test(name)) {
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

  function unlockVoice() {
    const synth = global.speechSynthesis;
    if (!synth) return;
    // iPhone/Android: hay que “despertar” la voz en un toque del usuario
    try {
      if (synth.paused) synth.resume();
    } catch {
      /* ignore */
    }
    if (unlocked) {
      ensureVoices();
      return;
    }
    unlocked = true;
    try {
      const u = new SpeechSynthesisUtterance(".");
      u.volume = 0.01;
      u.rate = 2;
      u.pitch = 1;
      u.lang = preferredLang || "es-PE";
      synth.speak(u);
    } catch {
      /* ignore */
    }
    ensureVoices();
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

  function speakNow(text, opts = {}) {
    const synth = global.speechSynthesis;
    const msg = cleanSpeakText(text);
    if (!synth || !msg) return Promise.resolve(false);

    const force = !!opts.force;
    const now = Date.now();
    if (!force && msg === lastSpoken && now - lastSpokenAt < REPEAT_COOLDOWN_MS) {
      return Promise.resolve(false);
    }

    unlockVoice();
    try {
      if (synth.paused) synth.resume();
    } catch {
      /* ignore */
    }
    const mySeq = ++speakSeq;
    lastSpoken = msg;
    lastSpokenAt = now;

    return ensureVoices().then((voices) => {
      if (mySeq !== speakSeq) return false;
      try {
        // No cancelar en iOS justo antes del speak si hay cola corta
        if (synth.speaking) synth.cancel();
      } catch {
        /* ignore */
      }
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
          resolve(!!ok);
        };
        u.onend = () => done(true);
        u.onerror = () => done(false);
        try {
          synth.speak(u);
          // Chrome a veces pausa la cola; reanudar
          setTimeout(() => {
            try {
              if (synth.paused) synth.resume();
            } catch {
              /* ignore */
            }
          }, 40);
        } catch {
          done(false);
        }
        setTimeout(() => done(true), 8000);
      });
    });
  }

  function speak(text, opts = {}) {
    const run = () =>
      new Promise((resolve) => {
        setTimeout(() => {
          speakNow(text, opts).then(resolve);
        }, SPEAK_GAP_MS);
      });
    queueTail = queueTail.then(run, run);
    return queueTail;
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
