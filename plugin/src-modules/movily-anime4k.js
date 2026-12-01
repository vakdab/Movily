/* Movily: optional Anime4K WebGPU enhancement. */
(function () {
  'use strict';
  if (window.__movily_anime4k_loaded) return;
  window.__movily_anime4k_loaded = true;
  var overlays = [], lib = window['anime4k-webgpu'];
  function appleMobile() { var u = navigator.userAgent || ''; return /iPhone|iPad|iPod/i.test(u) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  function safari() { var u = navigator.userAgent || ''; return /AppleWebKit/i.test(u) && !/(CriOS|Chrome|Chromium|EdgiOS|FxiOS|OPiOS)/i.test(u); }
  function ios() { return appleMobile(); }
  var capability = null;
  function checkCapability() {
    if (capability) return capability;
    capability = (async function () {
      // Anime4K-WebGPU's large CNN pipeline can lose the WebGPU device on iPhone
      // Safari and throw outside the caller's promise. Keep iPhone playback and
      // player controls stable by using the safe CSS fallback there.
      if (ios()) throw new Error('На iPhone використовується безпечний режим');
      if (!navigator.gpu || !window.GPUTextureUsage) throw new Error('WebGPU недоступний');
      var adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
      if (!adapter) throw new Error('GPU-адаптер недоступний');
      return adapter;
    })().catch(function (e) { capability = null; throw e; });
    return capability;
  }
  function video() { try { if (window.Lampa && Lampa.PlayerVideo) return Lampa.PlayerVideo.video(); } catch (e) {} return document.querySelector('.player video'); }
  function makeButton() { var b = document.createElement('button'); b.type = 'button'; b.className = 'mv-webvsr-button selector'; b.textContent = '4K'; b.title = 'Увімкнути Anime4K'; b.setAttribute('aria-label', b.title); return b; }
  function Overlay(v) {
    this.video = v; this.active = false; this.running = false; this.canvas = document.createElement('canvas'); this.canvas.className = 'mv-webvsr-canvas'; this.canvas.style.display = 'none'; this.button = makeButton(); this.parent = v.parentElement;
    document.body.appendChild(this.canvas); (document.querySelector('.mv-quality-capsule') || document.querySelector('.player') || this.parent).appendChild(this.button);
    if (document.querySelector('.mv-quality-capsule')) this.button.classList.add('mv-webvsr-inline');
    this.button.onclick = function (e) { e.preventDefault(); e.stopPropagation(); this.active ? this.stop() : this.start(); }.bind(this);
    v.addEventListener('emptied', this.stop.bind(this)); v.addEventListener('loadstart', this.stop.bind(this));
  }
  Overlay.prototype.sync = function () { var r = this.video.getBoundingClientRect(); this.canvas.style.left = r.left + 'px'; this.canvas.style.top = r.top + 'px'; this.canvas.style.width = r.width + 'px'; this.canvas.style.height = r.height + 'px'; };
  Overlay.prototype.set = function (on, disabled, msg) { this.button.classList.toggle('is-on', !!on); this.button.disabled = !!disabled; this.button.textContent = on ? (this.fallback ? 'HD✓' : '4K✓') : '4K'; this.button.title = msg || (on ? (this.fallback ? 'Вимкнути покращення відео' : 'Вимкнути Anime4K') : 'Увімкнути Anime4K'); };
  Overlay.prototype.startFallback = function () { this.fallback = true; this.active = true; this.running = false; this.video.style.webkitFilter = 'contrast(1.08) saturate(1.14) brightness(1.02)'; this.video.style.filter = 'contrast(1.08) saturate(1.14) brightness(1.02)'; this.set(true, false, 'Легке покращення відео для старої iOS'); };
  Overlay.prototype.stop = function () { this.active = false; this.fallback = false; this.canvas.style.display = 'none'; this.video.style.removeProperty('filter'); this.video.style.removeProperty('-webkit-filter'); this.set(false, false); };
  Overlay.prototype.start = async function () {
    if (this.active || this.running) return;
    if (!lib || !lib.render || !lib.CNNx2UL) { this.startFallback(); return; }
    try { await checkCapability(); } catch (e) { this.startFallback(); return; }
    this.active = true; this.running = true; this.set(true, false);
    try {
      if (this.video.readyState < 2) await new Promise(function (ok) { this.video.addEventListener('loadeddata', ok, { once: true }); }.bind(this));
      if (!this.active) return;
      this.sync(); var dpr = Math.min(window.devicePixelRatio || 1, 2), r = this.video.getBoundingClientRect();
      var maxWidth = ios() ? 960 : 1920;
      var w = Math.max(2, Math.round(Math.min(r.width * dpr, this.video.videoWidth * 2, maxWidth)) & ~1); var h = Math.max(2, Math.round(w * this.video.videoHeight / this.video.videoWidth) & ~1);
      this.canvas.width = w; this.canvas.height = h;
      await lib.render({ video: this.video, canvas: this.canvas, pipelineBuilder: function (device, input) { return [new lib.CNNx2UL({ device: device, inputTexture: input })]; } });
      if (this.active) { this.canvas.style.display = 'block'; this.sync(); }
    } catch (e) { this.stop(); this.startFallback(); }
    finally { this.running = false; }
  };
  Overlay.prototype.mount = function () { if (!this.button.isConnected) (document.querySelector('.mv-quality-capsule') || document.querySelector('.player') || this.parent).appendChild(this.button); };
  Overlay.prototype.destroy = function () { this.stop(); this.canvas.remove(); this.button.remove(); };
  function add() { var v = video(); if (!v || !v.parentElement) return; var o = overlays.find(function (x) { return x.video === v; }); if (o) { o.mount(); return; } o = new Overlay(v); overlays.push(o); if (!lib || !navigator.gpu) o.set(false, false, 'Увімкнути легке покращення відео'); else { o.set(false, true, ios() ? 'Перевірка WebGPU на iPhone...' : 'Перевірка WebGPU...'); checkCapability().then(function () { if (o.video.isConnected && !o.active) o.set(false, false); }).catch(function () { if (o.video.isConnected && !o.active) o.set(false, false, 'Увімкнути легке покращення відео'); }); } }
  function prune() { overlays = overlays.filter(function (o) { if (!o.video.isConnected || !document.querySelector('.player')) { o.destroy(); return false; } return true; }); }
  function start() { var css = document.createElement('style'); css.id = 'movily-anime4k-style'; css.textContent = '.mv-webvsr-button{pointer-events:auto;position:absolute;left:12px;top:50%;transform:translateY(-50%);z-index:30;width:38px;height:38px;border-radius:50%;border:1px solid rgba(255,255,255,.7);background:rgba(255,255,255,.16);color:#fff;font:800 10px -apple-system,Segoe UI,sans-serif;cursor:pointer;opacity:0;transition:opacity .2s}.player--panel-visible .mv-webvsr-button,.mv-webvsr-button:focus{opacity:1}.mv-webvsr-button.is-on{background:linear-gradient(180deg,#3a4150,#252a34)}.mv-webvsr-button:disabled{opacity:.28!important;cursor:not-allowed}.mv-webvsr-button.mv-webvsr-inline{position:static;transform:none;z-index:auto;width:4.15em;height:3.2em;min-width:4.15em;flex:0 0 auto;border:0;border-radius:2em;background:transparent;opacity:1}.mv-webvsr-canvas{position:fixed;left:0;top:0;width:0;height:0;z-index:2;pointer-events:none;background:transparent}'; document.head.appendChild(css); add(); setInterval(function () { prune(); add(); }, 1500); }
  if (window.Lampa && Lampa.Player) start(); else { var t = setInterval(function () { if (window.Lampa && Lampa.Player) { clearInterval(t); start(); } }, 300); setTimeout(function () { clearInterval(t); }, 30000); }
})();
