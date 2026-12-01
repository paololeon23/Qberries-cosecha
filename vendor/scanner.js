/**
 * Escáner QR rápido (campo) · BarcodeDetector + jsQR
 * - getUserMedia (cámara trasera)
 * - tick ~55 ms, centro 320×320
 * - offline: /vendor/jsQR.min.js (caché SW)
 *
 * IMPORTANTE móvil: el primer getUserMedia debe ir en el mismo tick
 * del toque (sin await previos). Si no, iOS/Android no abren la cámara.
 */
(function (global) {
  "use strict";

  class FieldScanner {
    constructor() {
      this.stream = null;
      this.timer = null;
      this.active = false;
      this.paused = false;
      this.busy = false;
      this.detector = null;
      this.gen = 0;
      this.lastCode = "";
      this.lastAt = 0;
      this.lockUntil = 0;
      this.lastBusyNotify = 0;
      this.seen = new Map();
      this.canvas = null;
      this.ctx = null;
      this.videoEl = null;
      this.onCode = null;
      this.onBusy = null;
      this.onEnded = null;
      this.pending = null;
      this._jsqrPromise = null;
      this._tickRunning = false;
      this._opening = null;
      this._detectFails = 0;
    }

    async ensureJsQr() {
      if (global.jsQR) return;
      if (this._jsqrPromise) return this._jsqrPromise;
      this._jsqrPromise = this._loadJsQr().finally(() => {
        if (!global.jsQR) this._jsqrPromise = null;
      });
      return this._jsqrPromise;
    }

    _injectScript(src) {
      return new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = src;
        s.async = true;
        s.dataset.qbJsqr = "1";
        s.onload = () => resolve();
        s.onerror = () => reject(new Error("jsqr"));
        document.head.appendChild(s);
      });
    }

    async _loadJsQr() {
      if (global.jsQR) return;
      const candidates = ["/vendor/jsQR.min.js", "./vendor/jsQR.min.js"];
      for (const src of candidates) {
        try {
          await this._injectScript(src);
          if (global.jsQR) return;
        } catch {
          /* try next / cache */
        }
      }
      if (global.jsQR) return;
      if (!("caches" in global)) throw new Error("jsqr");
      const hit =
        (await caches.match("/vendor/jsQR.min.js", { ignoreSearch: true })) ||
        (await caches.match("./vendor/jsQR.min.js", { ignoreSearch: true }));
      if (!hit) throw new Error("jsqr");
      const blob = new Blob([await hit.text()], { type: "text/javascript" });
      const url = URL.createObjectURL(blob);
      try {
        await this._injectScript(url);
      } finally {
        URL.revokeObjectURL(url);
      }
      if (!global.jsQR) throw new Error("jsqr");
    }

    _isDenied(err) {
      const name = String(err?.name || "");
      return (
        name === "NotAllowedError" ||
        name === "SecurityError" ||
        name === "PermissionDeniedError"
      );
    }

    _isIOS() {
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

    _armTracks(stream) {
      if (!stream) return;
      stream.getVideoTracks().forEach((track) => {
        try {
          track.enabled = true;
        } catch {
          /* ignore */
        }
      });
    }

    async _openCamera(opts = {}) {
      const md = navigator.mediaDevices;
      if (!md?.getUserMedia) throw new Error("sin_camara");

      // NO usar deviceId en iPhone: a veces abre cámara IR/depth = pantalla negra.
      // Primer getUserMedia sin awaits previos (gesto del toque).
      const simple = !!opts.simple;
      const attempts = simple
        ? [
            { audio: false, video: true },
            { audio: false, video: { facingMode: { ideal: "environment" } } },
            { audio: false, video: { facingMode: "environment" } },
          ]
        : [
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
      for (let i = 0; i < attempts.length; i++) {
        try {
          const stream = await md.getUserMedia(attempts[i]);
          this._armTracks(stream);
          return stream;
        } catch (err) {
          lastErr = err;
          if (this._isDenied(err)) throw err;
        }
      }
      throw lastErr || new Error("sin_camara");
    }

    async _waitForFrames(videoEl, ms = 2200) {
      if (!videoEl) return false;
      if (videoEl.videoWidth > 1 && videoEl.readyState >= 2) return true;
      return new Promise((resolve) => {
        let done = false;
        const finish = (ok) => {
          if (done) return;
          done = true;
          try {
            videoEl.removeEventListener("loadedmetadata", onReady);
            videoEl.removeEventListener("loadeddata", onReady);
            videoEl.removeEventListener("playing", onReady);
            videoEl.removeEventListener("canplay", onReady);
          } catch {
            /* ignore */
          }
          clearTimeout(timer);
          resolve(!!ok);
        };
        const onReady = () => {
          if (videoEl.videoWidth > 1 || videoEl.readyState >= 2) finish(true);
        };
        videoEl.addEventListener("loadedmetadata", onReady);
        videoEl.addEventListener("loadeddata", onReady);
        videoEl.addEventListener("playing", onReady);
        videoEl.addEventListener("canplay", onReady);
        const timer = setTimeout(() => {
          finish(videoEl.videoWidth > 1 || videoEl.readyState >= 2);
        }, ms);
        onReady();
      });
    }

    _armDetector() {
      this.detector = null;
      this._detectFails = 0;
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      if (!("BarcodeDetector" in global)) return;
      try {
        this.detector = new global.BarcodeDetector({ formats: ["qr_code"] });
      } catch {
        try {
          this.detector = new global.BarcodeDetector();
        } catch {
          this.detector = null;
        }
      }
    }

    async _play(videoEl) {
      if (!videoEl) throw new Error("sin_camara");
      videoEl.muted = true;
      videoEl.defaultMuted = true;
      videoEl.playsInline = true;
      videoEl.setAttribute("muted", "");
      videoEl.setAttribute("playsinline", "true");
      videoEl.setAttribute("webkit-playsinline", "true");
      videoEl.setAttribute("autoplay", "");
      videoEl.autoplay = true;
      try {
        videoEl.controls = false;
      } catch {
        /* ignore */
      }

      for (let i = 0; i < 5; i++) {
        try {
          const p = videoEl.play();
          if (p && typeof p.then === "function") await p;
          return;
        } catch {
          await new Promise((resolve) => {
            if (i === 0) global.requestAnimationFrame(resolve);
            else setTimeout(resolve, 60 * (i + 1));
          });
        }
      }
      if (videoEl.readyState >= 2 || videoEl.videoWidth > 0) return;
      throw new Error("sin_camara");
    }

    pause() {
      this.paused = true;
    }

    resume() {
      this.paused = false;
      this._flushPending();
    }

    setBusy(on) {
      this.busy = !!on;
      if (!this.busy) this._flushPending();
    }

    lock(ms = 0) {
      this.lockUntil = Date.now() + Math.max(0, Number(ms) || 0);
    }

    emitKey(text) {
      const digits = String(text || "").replace(/\D/g, "");
      if (digits.length >= 8) return digits.slice(0, 8);
      return String(text || "").trim();
    }

    isLiveOn(videoEl) {
      return !!(
        this.active &&
        this.stream &&
        this.videoEl === videoEl &&
        videoEl?.srcObject &&
        this.stream.active !== false
      );
    }

    bindHandlers(onCode, onBusy) {
      this.onCode = onCode;
      this.onBusy = onBusy || null;
    }

    _cutStream() {
      this.active = false;
      if (this.timer) {
        clearTimeout(this.timer);
        this.timer = null;
      }
      if (this.stream) {
        this.stream.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {
            /* ignore */
          }
        });
        this.stream = null;
      }
      const video = this.videoEl;
      if (video) {
        try {
          video.pause();
          video.srcObject = null;
        } catch {
          /* ignore */
        }
      }
    }

    /**
     * Usa un MediaStream ya abierto con getUserMedia (recomendado en móvil).
     * Solo enciende BarcodeDetector + jsQR sobre el <video>.
     */
    async startWithStream(videoEl, stream, onCode, onBusy) {
      if (!videoEl || !stream) throw new Error("sin_camara");
      const gen = ++this.gen;

      // Parar tick/anterior SIN tocar el stream nuevo
      this.active = false;
      this.paused = false;
      this.busy = false;
      this.pending = null;
      this._tickRunning = false;
      if (this.timer) {
        clearTimeout(this.timer);
        this.timer = null;
      }
      if (this.stream && this.stream !== stream) {
        this.stream.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {
            /* ignore */
          }
        });
      }

      this.active = true;
      this.videoEl = videoEl;
      this.stream = stream;
      this.bindHandlers(onCode, onBusy);
      this._armDetector();
      this._armTracks(stream);
      stream.getVideoTracks().forEach((track) => {
        track.onended = () => {
          if (this.stream !== stream || !this.active) return;
          this.active = false;
          if (typeof this.onEnded === "function") this.onEnded();
        };
      });

      if (videoEl.srcObject !== stream) {
        videoEl.srcObject = stream;
      }
      try {
        await this._play(videoEl);
      } catch {
        /* si ya hay frames, seguir */
      }
      if (gen !== this.gen || !this.active) return false;

      if (!global.jsQR) this.ensureJsQr().catch(() => {});
      if (!this.canvas) {
        this.canvas = document.createElement("canvas");
        this.ctx = this.canvas.getContext("2d", { willReadFrequently: true });
      }
      this._scheduleTick(gen);
      return true;
    }

    async start(videoEl, onCode, onBusy, opts = {}) {
      const gesture = !!opts.gesture;
      const showing = this.isLiveOn(videoEl) && videoEl.videoWidth > 0;
      if (!gesture && showing) {
        this.bindHandlers(onCode, onBusy);
        this.paused = false;
        this._flushPending();
        if (!this.timer && !this._tickRunning) this._scheduleTick(this.gen);
        return true;
      }
      if (!gesture && this._opening) {
        this.bindHandlers(onCode, onBusy);
        return this._opening;
      }
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("sin_camara");

      // Cortar previo sin await; luego getUserMedia YA (mismo gesto del toque)
      if (gesture) this._cutStream();
      const simple = !!opts.simple;
      const camPromise = this._openCamera({ simple });
      const gen = ++this.gen;
      const run = this._begin(gen, videoEl, onCode, onBusy, camPromise, {
        simple,
      });
      this._opening = run.finally(() => {
        if (this._opening === run) this._opening = null;
      });
      return this._opening;
    }

    async _attachStream(videoEl, stream) {
      this._armTracks(stream);
      stream.getVideoTracks().forEach((track) => {
        track.onended = () => {
          if (this.stream !== stream || !this.active) return;
          this.active = false;
          if (typeof this.onEnded === "function") this.onEnded();
        };
      });
      try {
        videoEl.pause();
      } catch {
        /* ignore */
      }
      videoEl.srcObject = stream;
      // iOS a veces necesita reasignar en el siguiente frame
      if (this._isIOS()) {
        await new Promise((r) => global.requestAnimationFrame(r));
        if (videoEl.srcObject !== stream) videoEl.srcObject = stream;
      }
      await this._play(videoEl);
      const ok = await this._waitForFrames(videoEl, this._isIOS() ? 2500 : 1600);
      return ok;
    }

    async _begin(gen, videoEl, onCode, onBusy, camPromise, opts = {}) {
      try {
        await this.stop(true);
        if (gen !== this.gen) {
          this._releaseLater(camPromise);
          return false;
        }
        this.active = true;
        this.paused = false;
        this.busy = false;
        this.pending = null;
        this.videoEl = videoEl;
        this.bindHandlers(onCode, onBusy);
        this._armDetector();

        let stream = await camPromise;
        if (gen !== this.gen || !this.active) {
          stream.getTracks().forEach((t) => t.stop());
          return false;
        }
        this.videoEl = videoEl;
        this.stream = stream;

        let painted = false;
        try {
          painted = await this._attachStream(videoEl, stream);
        } catch {
          painted = false;
        }

        // Pantalla negra (iPhone): reabrir con video:true ya con permiso
        if (!painted && gen === this.gen && this.active && !opts.simple) {
          try {
            stream.getTracks().forEach((t) => t.stop());
          } catch {
            /* ignore */
          }
          this.stream = null;
          videoEl.srcObject = null;
          stream = await this._openCamera({ simple: true });
          if (gen !== this.gen || !this.active) {
            stream.getTracks().forEach((t) => t.stop());
            return false;
          }
          this.stream = stream;
          painted = await this._attachStream(videoEl, stream);
        }

        if (!painted) {
          try {
            stream.getTracks().forEach((t) => t.stop());
          } catch {
            /* ignore */
          }
          if (this.stream === stream) this.stream = null;
          throw new Error("sin_camara");
        }
        if (gen !== this.gen || !this.active) return false;

        if (!global.jsQR) this.ensureJsQr().catch(() => {});
        if (!this.canvas) {
          this.canvas = document.createElement("canvas");
          this.ctx = this.canvas.getContext("2d", { willReadFrequently: true });
        }
        this._scheduleTick(gen);
        return true;
      } catch (err) {
        if (gen === this.gen) {
          this.active = false;
          if (this.stream) {
            this.stream.getTracks().forEach((t) => t.stop());
            this.stream = null;
          }
        }
        this._releaseLater(camPromise);
        throw err;
      }
    }

    _releaseLater(camPromise) {
      camPromise
        .then((stream) => {
          if (this.stream !== stream) stream.getTracks().forEach((t) => t.stop());
        })
        .catch(() => {});
    }

    _scheduleTick(gen) {
      if (this.timer) {
        clearTimeout(this.timer);
        this.timer = null;
      }
      this.timer = setTimeout(() => this._tick(gen), 0);
    }

    async _tick(gen) {
      if (!this.active || gen !== this.gen) return;
      if (this._tickRunning) {
        this.timer = setTimeout(() => this._tick(gen), 100);
        return;
      }
      this._tickRunning = true;
      const videoEl = this.videoEl;
      let nextDelay = 100;
      try {
        if (!videoEl) return;
        const hold = this.paused;

        if (!hold && videoEl.readyState >= 2 && videoEl.videoWidth) {
          const vw = videoEl.videoWidth;
          const vh = videoEl.videoHeight;
          const side = Math.min(vw, vh);
          const sx = (vw - side) / 2;
          const sy = (vh - side) / 2;
          const size = 320;
          if (this.canvas.width !== size) {
            this.canvas.width = size;
            this.canvas.height = size;
          }
          this.ctx.drawImage(videoEl, sx, sy, side, side, 0, 0, size, size);

          let value = "";
          const offline =
            typeof navigator !== "undefined" && navigator.onLine === false;
          if (offline) this.detector = null;
          if (this.detector) {
            try {
              const codes = await Promise.race([
                this.detector.detect(this.canvas),
                new Promise((_, reject) =>
                  setTimeout(() => reject(new Error("detect_timeout")), 400)
                ),
              ]);
              if (gen !== this.gen || !this.active) return;
              value = String(codes?.[0]?.rawValue || "").trim();
              this._detectFails = 0;
            } catch {
              this._detectFails = (this._detectFails || 0) + 1;
              if (this._detectFails >= 2) this.detector = null;
            }
          }
          if (!value && !global.jsQR) this.ensureJsQr().catch(() => {});
          if (!value && global.jsQR) {
            try {
              const img = this.ctx.getImageData(0, 0, size, size);
              const code = global.jsQR(img.data, img.width, img.height, {
                inversionAttempts: "dontInvert",
              });
              value = String(code?.data || "").trim();
            } catch {
              /* frame skip */
            }
          }
          if (value) this._emit(value, gen);
          nextDelay = this.busy ? 80 : 55;
        } else {
          nextDelay = hold ? 110 : this.busy ? 90 : 70;
        }
      } finally {
        this._tickRunning = false;
        if (this.active && gen === this.gen) {
          this.timer = setTimeout(() => this._tick(gen), nextDelay);
        }
      }
    }

    _flushPending() {
      const p = this.pending;
      if (!p || this.busy || this.paused || !this.active) return;
      this.pending = null;
      queueMicrotask(() => {
        if (this.busy || this.paused || !this.active) {
          if (!this.pending) this.pending = p;
          return;
        }
        this._emit(p.text, this.gen);
      });
    }

    _emit(value, gen) {
      if (!this.active || this.paused || gen !== this.gen) return;
      const now = Date.now();
      if (now < this.lockUntil) return;
      const text = String(value || "").trim();
      if (!text) return;
      const key = this.emitKey(text);
      if (!key) return;

      if (this.busy) {
        const current = this.emitKey(this.lastCode);
        if (key !== current) this.pending = { text, key };
        if (key !== current && now - this.lastBusyNotify >= 1200) {
          this.lastBusyNotify = now;
          try {
            this.onBusy?.(text, key);
          } catch {
            /* ignore */
          }
        }
        return;
      }

      const prev = this.seen.get(key) || 0;
      if (now - prev < 700) return;
      if (this.seen.size > 80) {
        for (const [k, t] of this.seen) {
          if (now - t > 8000) this.seen.delete(k);
        }
      }
      this.seen.set(key, now);
      this.lastCode = text;
      this.lastAt = now;
      try {
        const ret = this.onCode?.(text, key);
        if (ret && typeof ret.then === "function") ret.catch(() => {});
      } catch {
        /* no tumbar el loop */
      }
    }

    forget(text) {
      const key = this.emitKey(text);
      if (key) this.seen.delete(key);
      if (key && this.emitKey(this.lastCode) === key) {
        this.lastCode = "";
        this.lastAt = 0;
      }
      if (key && this.pending && this.pending.key === key) this.pending = null;
      this.lockUntil = 0;
    }

    async stop(keepGen = false) {
      this.active = false;
      this.paused = false;
      this.busy = false;
      this.pending = null;
      this.onCode = null;
      this.onBusy = null;
      this._tickRunning = false;
      if (!keepGen) this.gen += 1;
      if (this.timer) {
        clearTimeout(this.timer);
        this.timer = null;
      }
      if (this.stream) {
        this.stream.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {
            /* ignore */
          }
        });
        this.stream = null;
      }
      if (this.videoEl) {
        try {
          this.videoEl.pause();
          this.videoEl.srcObject = null;
        } catch {
          /* ignore */
        }
        this.videoEl = null;
      }
      this.detector = null;
    }
  }

  global.FieldScanner = FieldScanner;
  global.QBFieldScanner = FieldScanner;
})(typeof window !== "undefined" ? window : globalThis);
