/* Movily: optional WebGPU video super-resolution.
   The enhancement is deliberately opt-in and never replaces the source video. */
(function () {
  'use strict';
  if (window.__movily_webvsr_loaded) return;
  window.__movily_webvsr_loaded = true;

  var MODEL = new URL('plugin/webvsr/models/span_lite_2x_c16.bin', document.baseURI).href;
  var overlays = [];
  var engine = null;
  var enginePromise = null;

  function isSafari() {
    var ua = navigator.userAgent || '';
    return /AppleWebKit/i.test(ua) && !/(CriOS|Chrome|Chromium|EdgiOS|FxiOS|OPiOS)/i.test(ua);
  }

  var probeCanvas = null, probeCtx = null;
  // Returns true when the video frame itself has visible content. Used to tell
  // "SR output is black because the source is black/unreadable" from "SR works".
  // Returns null when the frame cannot be sampled (tainted/cross-origin): unknown.
  function sourceLooksBlack(v) {
    try {
      if (!probeCanvas) {
        probeCanvas = document.createElement('canvas');
        probeCanvas.width = 16; probeCanvas.height = 9;
        probeCtx = probeCanvas.getContext('2d', { willReadFrequently: true });
      }
      probeCtx.drawImage(v, 0, 0, 16, 9);
      var d = probeCtx.getImageData(0, 0, 16, 9).data, sum = 0;
      for (var i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2];
      return sum < 16 * 9 * 3 * 2; // average channel < 2/255
    } catch (e) { return null; }
  }

  function currentVideo() {
    try { if (window.Lampa && Lampa.PlayerVideo) return Lampa.PlayerVideo.video(); } catch (e) {}
    return document.querySelector('.player video');
  }

  function getEngine() {
    if (engine) return Promise.resolve(engine);
    if (enginePromise) return enginePromise;
    enginePromise = (async function () {
      if (!navigator.gpu || typeof WebGPUSR !== 'function') throw new Error('WebGPU недоступний');
      var e = new WebGPUSR();
      if (!await e.init()) throw new Error('GPU не підтримується');
      await e.loadWeights(MODEL);
      engine = e;
      return e;
    })().catch(function (err) {
      enginePromise = null;
      throw err;
    });
    return enginePromise;
  }

  function makeButton() {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'mv-webvsr-button selector';
    b.textContent = 'SR';
    b.setAttribute('aria-label', 'Увімкнути покращення відео');
    b.title = 'Увімкнути покращення відео';
    return b;
  }

  function Overlay(video) {
    this.video = video;
    this.active = false;
    this.processing = false;
    this.raf = 0;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'mv-webvsr-canvas';
    this.canvas.style.display = 'none';
    this.blank = 0;
    this.button = makeButton();
    this.parent = video.parentElement;
    this.lastW = 0; this.lastH = 0;
    if (!this.parent) return;
    if (getComputedStyle(this.parent).position === 'static') this.parent.style.position = 'relative';
    document.body.appendChild(this.canvas);
    var player = document.querySelector('.player');
    this.mountButton(player || this.parent);
    this.button.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      this.toggle();
    }.bind(this));
    this.video.addEventListener('emptied', this.reset.bind(this));
    this.video.addEventListener('loadstart', this.reset.bind(this));
    this.schedule = this.schedule.bind(this);
  }

  Overlay.prototype.mountButton = function (fallback) {
    var qualityCapsule = document.querySelector('.mv-quality-capsule');
    if (qualityCapsule) {
      qualityCapsule.appendChild(this.button);
      this.button.classList.add('mv-webvsr-inline');
    } else if (!this.button.parentNode) {
      fallback.appendChild(this.button);
    }
  };

  Overlay.prototype.toggle = function () {
    if (this.active) this.stop();
    else this.start();
  };

  Overlay.prototype.setButton = function (on, disabled, message) {
    this.button.classList.toggle('is-on', !!on);
    this.button.disabled = !!disabled;
    this.button.textContent = on ? 'SR✓' : 'SR';
    this.button.setAttribute('aria-label', on ? 'Вимкнути покращення відео' : 'Увімкнути покращення відео');
    this.button.title = message || (on ? 'Вимкнути покращення відео' : 'Увімкнути покращення відео');
  };

  Overlay.prototype.start = async function () {
    if (this.active || this.button.disabled) return;
    this.active = true;
    this.setButton(true, false, 'Вимкнути покращення відео');
    try {
      if (typeof this.video.requestVideoFrameCallback !== 'function') throw new Error('Браузер не підтримує обробку кадрів');
      var e = await Promise.race([getEngine(), new Promise(function (_, reject) {
        setTimeout(function () { reject(new Error('Ініціалізація GPU перевищила час очікування')); }, 10000);
      })]);
      if (!this.active) return;
      this.engine = e;
      this.lastW = this.lastH = 0;
      this.schedule();
    } catch (err) {
      this.fail(err && err.message ? err.message : 'WebVSR недоступний');
    }
  };

  Overlay.prototype.stop = function () {
    this.active = false;
    if (this.raf && this.video.cancelVideoFrameCallback) this.video.cancelVideoFrameCallback(this.raf);
    this.raf = 0;
    this.processing = false;
    this.canvas.style.display = 'none';
    this.setButton(false, false, 'Увімкнути покращення відео');
  };

  Overlay.prototype.fail = function (message) {
    this.stop();
    this.setButton(false, true, 'WebVSR вимкнено: ' + message);
    this.button.classList.add('is-unavailable');
  };

  Overlay.prototype.reset = function () {
    this.lastW = this.lastH = 0;
    this.canvas.style.display = this.active ? 'none' : 'none';
  };

  Overlay.prototype.schedule = function () {
    if (!this.active || this.raf || typeof this.video.requestVideoFrameCallback !== 'function') return;
    this.raf = this.video.requestVideoFrameCallback(function (now) {
      this.raf = 0;
      if (!this.active) return;
      this.render();
      this.schedule();
    }.bind(this));
  };

  // Keep the canvas exactly on top of the <video> box (the player can move or
  // resize the video, e.g. 21:9 mode), instead of assuming it fills the parent.
  Overlay.prototype.syncGeometry = function () {
    var v = this.video, c = this.canvas, r = v.getBoundingClientRect();
    c.style.left = r.left + 'px';
    c.style.top = r.top + 'px';
    c.style.width = r.width + 'px';
    c.style.height = r.height + 'px';
    try { c.style.objectFit = getComputedStyle(v).objectFit || 'contain'; } catch (e) {}
  };

  Overlay.prototype.render = function () {
    var v = this.video, e = this.engine;
    if (!e || this.processing || v.readyState < 2 || !v.videoWidth || !v.videoHeight) return;
    var rect = v.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    this.syncGeometry();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var inH = Math.min(v.videoHeight, 720);
    var inW = Math.max(2, Math.round(v.videoWidth * inH / v.videoHeight / 2) * 2);
    var outH = Math.max(v.videoHeight, Math.round(Math.min(rect.height * dpr, v.videoHeight * 2) / 2) * 2);
    var outW = Math.max(2, Math.round(outH * v.videoWidth / v.videoHeight / 2) * 2);
    try {
      this.processing = true;
      if (inW !== this.lastW || inH !== this.lastH || outW !== this.outW || outH !== this.outH) {
        e.configure(this.canvas, inW, inH, outW, outH, { neural: true });
        this.lastW = inW; this.lastH = inH; this.outW = outW; this.outH = outH;
      }
      e.render(v);
      e.device.queue.onSubmittedWorkDone().then(function () {
        this.processing = false;
        if (!this.active || !e.ready || e.error) {
          if (e.error) this.fail('помилка GPU');
          return;
        }
        // Never cover a visible video with a black canvas: if the source has
        // picture but SR stays hidden/black, fall back to the plain video.
        var black = sourceLooksBlack(v);
        if (black === true) { this.canvas.style.display = 'none'; return; }
        this.canvas.style.display = 'block';
        this.blank = 0;
      }.bind(this)).catch(function () {
        this.processing = false;
        this.fail('помилка черги GPU');
      }.bind(this));
    } catch (err) {
      this.processing = false;
      this.fail(err && err.message ? err.message : 'помилка обробки кадру');
    }
  };

  Overlay.prototype.destroy = function () {
    this.stop();
    this.canvas.remove();
    this.button.remove();
  };

  function addForCurrentPlayer() {
    var v = currentVideo();
    if (!v || !v.parentElement) return;
    if (v.getAttribute('data-mv-webvsr') === '1') {
      overlays.forEach(function (o) { if (o.video === v) o.mountButton(document.querySelector('.player') || o.parent); });
      return;
    }
    v.setAttribute('data-mv-webvsr', '1');
    var o = new Overlay(v);
    overlays.push(o);
    if (isSafari()) o.fail('WebVSR наразі вимкнено для Safari');
    else if (!navigator.gpu || typeof WebGPUSR !== 'function') o.fail('цей браузер не підтримує WebGPU');
  }

  function prune() {
    overlays = overlays.filter(function (o) {
      if (!o.video.isConnected || !document.querySelector('.player')) { o.destroy(); return false; }
      return true;
    });
  }

  function start() {
    var css = document.createElement('style');
    css.id = 'movily-webvsr-style';
    css.textContent = '.mv-webvsr-button{pointer-events:auto;position:absolute;left:12px;top:50%;transform:translateY(-50%);z-index:30;width:38px;height:38px;border-radius:50%;border:1px solid rgba(255,255,255,.7);background:rgba(255,255,255,.16);backdrop-filter:blur(18px) saturate(1.5);-webkit-backdrop-filter:blur(18px) saturate(1.5);box-shadow:inset 0 1px 0 rgba(255,255,255,.3),0 6px 20px rgba(0,0,0,.28);color:#fff;font:800 10px -apple-system,Segoe UI,sans-serif;letter-spacing:.04em;cursor:pointer;opacity:0;transition:opacity .2s,background .2s}.player--panel-visible .mv-webvsr-button,.mv-webvsr-button:focus{opacity:1}.mv-webvsr-button.is-on{background:linear-gradient(180deg,#3a4150,#252a34)}.mv-webvsr-button:disabled{opacity:.28!important;cursor:not-allowed}.mv-webvsr-button.mv-webvsr-inline{position:static;transform:none;z-index:auto;width:4.15em;height:3.2em;min-width:4.15em;flex:0 0 auto;border:0;border-radius:2em;background:transparent;box-shadow:none;backdrop-filter:none;-webkit-backdrop-filter:none;opacity:1}.mv-webvsr-button.mv-webvsr-inline.is-on{background:rgba(255,255,255,.2)}.mv-webvsr-canvas{position:fixed;left:0;top:0;width:0;height:0;z-index:2;pointer-events:none;background:transparent}';
    document.head.appendChild(css);
    try { if (Lampa.Player && Lampa.Player.listener) Lampa.Player.listener.follow('start', function () { setTimeout(addForCurrentPlayer, 200); setTimeout(addForCurrentPlayer, 800); }); } catch (e) {}
    addForCurrentPlayer();
    setInterval(function () { prune(); addForCurrentPlayer(); }, 1500);
  }

  if (window.Lampa && Lampa.Player) start();
  else { var t = setInterval(function () { if (window.Lampa && Lampa.Player) { clearInterval(t); start(); } }, 300); setTimeout(function () { clearInterval(t); }, 30000); }
})();
