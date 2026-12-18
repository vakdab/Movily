/*!
 * Moon / Snack TV interface for Lampa (single-file plugin).
 * Підключення: Налаштування -> Розширення -> Додати плагін -> URL цього файлу.
 */
(function () {
  'use strict';
  if (window.__moon_plugin_boot) return;
  window.__moon_plugin_boot = true;
  function run() {

/* ===== movily-history-guard ===== */
/* Movily: захист від ліміту Safari «history.pushState() more than 100 times per 10 seconds».
   Safari кидає SecurityError і ламає сторінку, якщо історію міняти надто часто. Тут:
   1) pushState/replaceState рахуються у ковзному вікні; ближче до ліміту push тихо стає replace;
   2) однакові Activity.push (той самий компонент і параметри) поспіль за 500 мс ігноруються;
   3) SecurityError від history ніколи не виходить назовні. */
(function () {
  'use strict';
  if (window.__movily_history_guard) return;
  window.__movily_history_guard = true;

  var WINDOW = 10000, SOFT_LIMIT = 40;
  var stamps = [];
  var h = window.history;
  if (!h || typeof h.pushState !== 'function') return;
  var origPush = h.pushState, origReplace = h.replaceState;

  function used(now) {
    while (stamps.length && now - stamps[0] > WINDOW) stamps.shift();
    return stamps.length;
  }
  h.pushState = function () {
    var now = Date.now();
    var fn = used(now) >= SOFT_LIMIT ? origReplace : origPush;
    stamps.push(now);
    try { return fn.apply(this, arguments); } catch (e) { return undefined; }
  };
  h.replaceState = function () {
    stamps.push(Date.now());
    try { return origReplace.apply(this, arguments); } catch (e) { return undefined; }
  };

  function keyOf(p) {
    if (!p || typeof p !== 'object') return '';
    try {
      var card = p.card || p.movie || {};
      return [p.component, p.url || '', p.id || card.id || '', p.method || '', p.source || '', p.page || '', p.service_id || '', p.title || ''].join('|');
    } catch (e) { return ''; }
  }
  var lastKey = '', lastAt = 0;
  function wrapActivity() {
    var A = window.Lampa && window.Lampa.Activity;
    if (!A || typeof A.push !== 'function') return false;
    if (A.push.__movilyGuard) return true;
    var original = A.push;
    A.push = function (params) {
      var k = keyOf(params), now = Date.now();
      if (k && k === lastKey && now - lastAt < 500) return;
      lastKey = k; lastAt = now;
      return original.apply(this, arguments);
    };
    A.push.__movilyGuard = true;
    return true;
  }
  var tries = 0;
  (function wait() {
    if (wrapActivity() || ++tries > 200) return;
    setTimeout(wait, 100);
  })();
})();


/* ===== movily-reset-player ===== */
/* Movily: SenPlayer-інтеграцію прибрано. Один раз скидає плеєр, який раніше сам виставляв модуль (SenPlayer за замовчуванням),
   на стандартний вбудований плеєр Lampa і чистить службові дані. Вибір, зроблений вручну пізніше, не чіпається. */
(function () {
  'use strict';
  try {
    var ls = window.localStorage;
    if (ls.getItem('movily_sp_default_done') === '1' && ls.getItem('movily_sp_reset_done') !== '1') {
      ['player', 'player_torrent'].forEach(function (k) {
        var v = ls.getItem(k);
        if (v === 'senplayer' || v === '"senplayer"') ls.setItem(k, 'inner');
      });
    }
    ['movily_sp_default_done', 'movily_sp_pending', 'movily_sp_log', 'movily_sp_topic', 'movily_sp_channel', 'movily_sp_reset_done'].forEach(function (k) { ls.removeItem(k); });
    ls.setItem('movily_sp_reset_done', '1');
  } catch (e) {}
})();


/* ===== lampa-mobile-apple ===== */
/* Lampa Mobile Apple — based on lampa-combined-fix.js commit 7b78923d */
/* Lampa MX Mobile Fix — touch navigation only; never modifies video playback */
(function () {
    'use strict';
    var version = '2026-10-13-touch-only-v2';
    if (window.LampaMxMobileFixVersion === version) return;
    window.LampaMxMobileFixVersion = version;
    window.LampaMxMobileFix = true;

    var STYLE_ID = 'lampa-mx-mobile-fix-style-v2';
    var touchStart = null;

    function isMobile() {
        return !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
            ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
    }
    function installViewportFix() {
        var viewport = document.querySelector('meta[name="viewport"]');
        if (viewport && viewport.content.indexOf('viewport-fit=cover') === -1) viewport.content += ', viewport-fit=cover';
        var theme = document.querySelector('meta[name="theme-color"]') || document.createElement('meta');
        theme.name = 'theme-color';
        theme.content = '#000000';
        if (!theme.parentNode) document.head.appendChild(theme);
    }
    function installStyles() {
        if (document.getElementById(STYLE_ID)) return;
        // Behaviour only, no design: Snack TV owns the look of every page.
        var style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent = [
            'html.lampa-mx-mobile-fix,body.lampa-mx-mobile-fix{overscroll-behavior:none;} ',
            'body.lampa-mx-mobile-fix .scroll,body.lampa-mx-mobile-fix [class*="short" i]{touch-action:pan-x pan-y!important;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;} '
        ].join('');
        document.head.appendChild(style);
        document.documentElement.classList.add('lampa-mx-mobile-fix');
        document.body.classList.add('lampa-mx-mobile-fix');
    }
    function installAbortSafePlay() {
        if (!window.HTMLMediaElement || !HTMLMediaElement.prototype || HTMLMediaElement.prototype.__lampaAbortSafePlay) return;
        var nativePlay = HTMLMediaElement.prototype.play;
        var nativePause = HTMLMediaElement.prototype.pause;
        if (typeof nativePlay !== 'function') return;
        var safePlay = function () {
            var video = this;
            video.__lampaPlayRequested = true;
            var result = nativePlay.apply(this, arguments);
            if (!result || typeof result.then !== 'function') return result;
            return result.catch(function (error) {
                if (error && (error.name === 'AbortError' || /operation was aborted/i.test(String(error.message || '')))) {
                    if (!video.__lampaPlayRetryPending) {
                        video.__lampaPlayRetryPending = true;
                        var retry = function () {
                            video.__lampaPlayRetryPending = false;
                            if (!video.__lampaPlayRequested || video.ended || video.isConnected === false) return;
                            nativePlay.call(video).catch(function (retryError) {
                                if (!(retryError && retryError.name === 'AbortError')) video.__lampaLastPlayError = retryError;
                            });
                        };
                        if (video.readyState >= 2) setTimeout(retry, 350);
                        else video.addEventListener('canplay', retry, { once: true });
                    }
                    return undefined;
                }
                return Promise.reject(error);
            });
        };
        safePlay.__lampaAbortSafePlay = true;
        HTMLMediaElement.prototype.pause = function () {
            this.__lampaPlayRequested = false;
            return nativePause.apply(this, arguments);
        };
        HTMLMediaElement.prototype.play = safePlay;
        HTMLMediaElement.prototype.__lampaAbortSafePlay = true;
    }
    function findVisibleMenuPanel() {
        var selectors = ['.menu__content', '.menu__list', '.menu__body', '.menu__container', '.menu'];
        var candidates = [];
        selectors.forEach(function (selector) {
            Array.prototype.forEach.call(document.querySelectorAll(selector), function (element) {
                var rect = element.getBoundingClientRect();
                var computed = window.getComputedStyle(element);
                if (computed.display === 'none' || computed.visibility === 'hidden' || Number(computed.opacity) < 0.05) return;
                if (rect.width < 80 || rect.height < 80 || rect.right <= 0 || rect.left >= window.innerWidth) return;
                if (rect.left > window.innerWidth * 0.45 || rect.width > window.innerWidth * 0.96) return;
                candidates.push({ element: element, rect: rect });
            });
        });
        return candidates[0] || null;
    }
    function closeMenuOutsideTap(x, y) {
        var panel = findVisibleMenuPanel();
        if (!panel) return;
        if (x >= panel.rect.left && x <= panel.rect.right && y >= panel.rect.top && y <= panel.rect.bottom) return;
        closeMenu();
    }
    function closeMenu() {
        var closed = false;
        try {
            if (window.Lampa && Lampa.Menu && typeof Lampa.Menu.close === 'function') {
                Lampa.Menu.close();
                closed = true;
            }
        } catch (error) {}
        var closeButton = document.querySelector('.menu__close,.menu-close,[data-action="menu-close"]');
        if (closeButton && typeof closeButton.click === 'function') closeButton.click();
        return closed;
    }
    function onDocumentClick(event) {
        if (!event) return;
        closeMenuOutsideTap(event.clientX, event.clientY);
    }
    function onPointerDown(event) {
        if (event.pointerType && event.pointerType !== 'touch' && event.pointerType !== 'pen') return;
        touchStart = { x: event.clientX, y: event.clientY, id: event.pointerId };
        // Close immediately on the initial tap; some Lampa menu layers stop
        // pointerup/click from reaching the document afterwards.
        closeMenuOutsideTap(event.clientX, event.clientY);
    }
    function onPointerUp(event) {
        if (!touchStart || (touchStart.id !== undefined && event.pointerId !== touchStart.id)) return;
        var start = touchStart;
        touchStart = null;
        var dx = event.clientX - start.x;
        var dy = event.clientY - start.y;
        if (dx * dx + dy * dy > 18 * 18) return;
        closeMenuOutsideTap(event.clientX, event.clientY);
    }
    function onTouchStart(event) {
        if (!event.changedTouches || !event.changedTouches.length) return;
        var touch = event.changedTouches[0];
        touchStart = { x: touch.clientX, y: touch.clientY };
        closeMenuOutsideTap(touch.clientX, touch.clientY);
    }
    function onTouchEnd(event) {
        if (!touchStart || !event.changedTouches || !event.changedTouches.length) return;
        var touch = event.changedTouches[0];
        var start = touchStart;
        touchStart = null;
        var dx = touch.clientX - start.x;
        var dy = touch.clientY - start.y;
        if (dx * dx + dy * dy > 18 * 18) return;
        closeMenuOutsideTap(touch.clientX, touch.clientY);
    }
    function start() {
        if (!isMobile()) return;
        installViewportFix();
        installStyles();
        installAbortSafePlay();
        if (window.PointerEvent) {
            document.addEventListener('pointerdown', onPointerDown, { passive: true, capture: true });
            document.addEventListener('pointerup', onPointerUp, { passive: true, capture: true });
            document.addEventListener('pointercancel', function () { touchStart = null; }, { passive: true, capture: true });
        } else {
            document.addEventListener('touchstart', onTouchStart, { passive: true, capture: true });
            document.addEventListener('touchend', onTouchEnd, { passive: true, capture: true });
            document.addEventListener('touchcancel', function () { touchStart = null; }, { passive: true, capture: true });
        }
        // Catch taps that do not produce a reliable touch-up event in iOS WebView.
        // A tap inside the left panel is ignored; any tap outside closes it.
        document.addEventListener('click', onDocumentClick, true);
    }
    if (document.body) start();
    else document.addEventListener('DOMContentLoaded', start, { once: true });
})();
/* Lampa Smooth Player Size — lightweight, jank-free video sizing */
(function () {
    'use strict';

    if (window.LampaPlayerSizePlugin) return;
    window.LampaPlayerSizePlugin = true;

    function waitForLampa(callback) {
        if (window.Lampa && Lampa.Select && Lampa.Player && Lampa.PlayerVideo) callback();
        else setTimeout(function () { waitForLampa(callback); }, 250);
    }

    waitForLampa(function () {
        var storageKey = 'player_size';
        var smoothingStorageKey = 'video_smoothing';
        var defaultSmoothing = 4;
        var originalSelectShow = Lampa.Select.show;
        var playerActive = false;
        var applyFrame = 0;
        var resizeFrame = 0;

        var customModes = [
            { value: 'fill', title: 'Заповнити', subtitle: 'Повна висота, чорні поля по 2.5 мм з боків', fit: 'fill' },
            { value: 'contain', title: 'Вмістити', subtitle: 'Показати весь кадр із чорними полями', fit: 'contain' },
            { value: 's150', title: 'Збільшити 150%', subtitle: 'М’яке збільшення без зайвого обрізання', sx: 1.5, sy: 1.5 },
            { value: 's170', title: 'Збільшити 170%', subtitle: 'Збільшення кадру на 170%', sx: 1.7, sy: 1.7 },
            { value: 's180', title: 'Збільшити 180%', subtitle: 'Збільшення кадру на 180%', sx: 1.8, sy: 1.8 },
            { value: 'v150', title: 'По вертикалі 150%', subtitle: 'Збільшити кадр лише по вертикалі', sx: 1.01, sy: 1.5 },
            { value: 'v170', title: 'По вертикалі 170%', subtitle: 'Збільшити кадр лише по вертикалі', sx: 1.01, sy: 1.7 },
            { value: 'cinema219', title: 'Кіно 21:9', subtitle: 'Повна висота, чорні поля по 8 мм з боків', cinemaFill: true }
        ];
        var modes = {};
        customModes.forEach(function (mode) { modes[mode.value] = mode; });

        var style = document.createElement('style');
        style.id = 'lampa-smooth-player-style';
        style.textContent = [
            '.lampa-smooth-video{backface-visibility:hidden;-webkit-backface-visibility:hidden;}',
            'body.lampa-player-cinema video{aspect-ratio:21/9!important;}',
            'body.lampa-player-fill .player-video__display video,body.lampa-player-fill .player-video video{position:absolute!important;top:0!important;bottom:0!important;left:2.5mm!important;right:auto!important;width:calc(100% - 5mm)!important;height:100%!important;object-fit:fill!important;background:#000;}',
            'body.lampa-player-cinema-fill .player-video__display video,body.lampa-player-cinema-fill .player-video video{position:absolute!important;top:0!important;bottom:0!important;left:8mm!important;right:auto!important;width:calc(100% - 16mm)!important;height:100%!important;object-fit:fill!important;background:#000;}',
            'body.lampa-player-cinema-fill{--player-gap:8mm;}',
            'body.lampa-player-cinema-fill .player-info,body.lampa-player-cinema-fill .player-panel{left:var(--player-gap)!important;right:var(--player-gap)!important;width:auto!important;}',
            'body.lampa-player-cinema-fill .player-video__info,body.lampa-player-cinema-fill .player-video__controls,body.lampa-player-cinema-fill .player-video__progress,body.lampa-player-cinema-fill .player-video__timeline,body.lampa-player-cinema-fill .player__info,body.lampa-player-cinema-fill .player__controls,body.lampa-player-cinema-fill .player__progress,body.lampa-player-cinema-fill .player__timeline{left:8mm!important;right:8mm!important;width:auto!important;max-width:none!important;}',
            'body.lampa-player-cinema-fill .player-video__top,body.lampa-player-cinema-fill .player-video__bottom,body.lampa-player-cinema-fill .player__top,body.lampa-player-cinema-fill .player__bottom{left:8mm!important;right:8mm!important;width:auto!important;}'
        ].join('');
        if (!document.getElementById(style.id)) document.head.appendChild(style);

        function getSavedSize() {
            var saved = Lampa.Storage && Lampa.Storage.get ? Lampa.Storage.get(storageKey, 'cinema219') : 'cinema219';
            return saved === 'default' ? 'cinema219' : saved;
        }
        function saveSize(value) {
            if (Lampa.Storage && Lampa.Storage.set) Lampa.Storage.set(storageKey, value);
        }
        function getSmoothing() {
            var value = Lampa.Storage && Lampa.Storage.get ? Lampa.Storage.get(smoothingStorageKey, defaultSmoothing) : defaultSmoothing;
            value = parseInt(value, 10);
            return isFinite(value) ? Math.max(0, Math.min(4, value)) : defaultSmoothing;
        }
        function applySmoothing(video) {
            if (!video || !video.style) return;
            var value = getSmoothing();
            if (!value) {
                video.style.removeProperty('filter');
                return;
            }
            var strength = value / 100;
            video.style.setProperty('filter', 'contrast(' + (1 + strength).toFixed(3) + ') saturate(' + (1 + strength).toFixed(3) + ') brightness(' + (1 + strength * 0.25).toFixed(3) + ')', 'important');
        }
        function prepareVideo(video) {
            if (!video) return;
            video.setAttribute('playsinline', 'true');
            video.setAttribute('webkit-playsinline', 'true');
            applySmoothing(video);
        }
        function getVideo() {
            try { return Lampa.PlayerVideo.video(); } catch (error) { return null; }
        }
        function playerRoot(video) {
            return video && (video.closest('.player-video') || video.closest('.player') || video.parentElement);
        }
        function clearHudFit(root) {
            if (!root) return;
            Array.prototype.forEach.call(root.querySelectorAll('[data-lampa-hud-fit="1"]'), function (element) {
                ['left', 'right', 'width', 'max-width'].forEach(function (name) { element.style.removeProperty(name); });
                element.removeAttribute('data-lampa-hud-fit');
            });
        }
        function fitHudToVideo() {
            var video = getVideo();
            if (!video || !document.body.classList.contains('lampa-player-cinema-fill')) return;
            var root = playerRoot(video);
            var videoRect = video.getBoundingClientRect();
            if (!root || videoRect.width < 100 || videoRect.height < 80) return;
            var viewportWidth = window.innerWidth;
            Array.prototype.forEach.call(root.querySelectorAll('*'), function (element) {
                if (element === video || element.contains(video) || video.contains(element)) return;
                var computed = window.getComputedStyle(element);
                if (computed.position !== 'absolute' && computed.position !== 'fixed') return;
                var rect = element.getBoundingClientRect();
                if (rect.width < viewportWidth * 0.72 || rect.height < 1 || rect.width <= videoRect.width + 8) return;
                var containing = computed.position === 'fixed' ? { left: 0, right: viewportWidth } :
                    (element.offsetParent ? element.offsetParent.getBoundingClientRect() : root.getBoundingClientRect());
                var left = Math.max(0, videoRect.left - containing.left);
                var right = Math.max(0, containing.right - videoRect.right);
                element.style.setProperty('left', Math.round(left) + 'px', 'important');
                element.style.setProperty('right', Math.round(right) + 'px', 'important');
                element.style.setProperty('width', 'auto', 'important');
                element.style.setProperty('max-width', 'none', 'important');
                element.setAttribute('data-lampa-hud-fit', '1');
            });
        }
        function scheduleHudFit() {
            return;
        }
        function clearMode(video) {
            if (!video || !video.style) return;
            clearHudFit(playerRoot(video));
            ['position','inset','top','right','bottom','left','width','height','object-fit','object-position','aspect-ratio','transform','transform-origin','background','filter'].forEach(function (name) {
                video.style.removeProperty(name);
            });
            video.classList.remove('lampa-smooth-video');
            document.body.classList.remove('lampa-player-cinema');
            document.body.classList.remove('lampa-player-fill');
            document.body.classList.remove('lampa-player-cinema-fill');
        }
        function applyMode(mode) {
            var video = getVideo();
            if (!video || !mode || !video.style) return;
            clearMode(video);
            prepareVideo(video);
            video.classList.add('lampa-smooth-video');
            if (mode.value === 'fill') {
                document.body.classList.add('lampa-player-fill');
                video.style.setProperty('position', 'absolute', 'important');
                video.style.setProperty('top', '0', 'important');
                video.style.setProperty('bottom', '0', 'important');
                video.style.setProperty('left', '2.5mm', 'important');
                video.style.setProperty('right', 'auto', 'important');
                video.style.setProperty('width', 'calc(100% - 5mm)', 'important');
                video.style.setProperty('height', '100%', 'important');
                video.style.setProperty('object-fit', 'fill', 'important');
                video.style.setProperty('background', '#000', 'important');
                saveSize(mode.value);
                scheduleHudFit();
                return;
            }
            if (mode.cinemaFill) {
                document.body.classList.add('lampa-player-cinema-fill');
                video.style.setProperty('position', 'absolute', 'important');
                video.style.setProperty('top', '0', 'important');
                video.style.setProperty('bottom', '0', 'important');
                video.style.setProperty('left', '8mm', 'important');
                video.style.setProperty('right', 'auto', 'important');
                video.style.setProperty('width', 'calc(100% - 16mm)', 'important');
                video.style.setProperty('height', '100%', 'important');
                video.style.setProperty('object-fit', 'fill', 'important');
                video.style.setProperty('background', '#000', 'important');
                saveSize(mode.value);
                scheduleHudFit();
                return;
            }
            video.style.setProperty('width', '100%', 'important');
            video.style.setProperty('height', '100%', 'important');
            video.style.setProperty('object-fit', mode.fit || 'contain', 'important');
            video.style.setProperty('object-position', 'center center', 'important');
            if (mode.aspect) {
                document.body.classList.add('lampa-player-cinema');
                video.style.setProperty('aspect-ratio', mode.aspect, 'important');
            }
            if (mode.sx) {
                video.style.setProperty('transform-origin', 'center center', 'important');
                video.style.setProperty('transform', 'scale(' + mode.sx + ', ' + mode.sy + ')', 'important');
            }
            saveSize(mode.value);
        }
        function scheduleApply() {
            cancelAnimationFrame(applyFrame);
            applyFrame = requestAnimationFrame(function () {
                if (playerActive) applyMode(modes[getSavedSize()] || modes.contain);
            });
        }
        function applySavedMode() { scheduleApply(); }

        function isVideoSizeMenu(options) {
            if (!options || !Array.isArray(options.items)) return false;
            var values = options.items.map(function (item) { return item && String(item.value); });
            return values.indexOf('default') !== -1 && (values.indexOf('cover') !== -1 || values.indexOf('fill') !== -1);
        }
        Lampa.Select.show = function (options) {
            if (!isVideoSizeMenu(options)) return originalSelectShow.apply(this, arguments);
            var patched = Object.assign({}, options);
            var existing = options.items.map(function (item) { return item && item.value; });
            var saved = getSavedSize();
            var extras = customModes.filter(function (mode) {
                return existing.indexOf(mode.value) === -1;
            }).map(function (mode) {
                return { title: mode.title, subtitle: mode.subtitle, value: mode.value, selected: saved === mode.value };
            });
            patched.items = options.items.concat(extras);
            patched.onSelect = function (item) {
                if (item && modes[item.value]) {
                    applyMode(modes[item.value]);
                    if (Lampa.Select.close) Lampa.Select.close();
                } else if (typeof options.onSelect === 'function') {
                    clearMode(getVideo());
                    options.onSelect(item);
                }
            };
            return originalSelectShow.call(this, patched);
        };

        function onStart() {
            playerActive = true;
            applySavedMode();
            var video = getVideo();
            prepareVideo(video);
            function onReady() {
                applySavedMode();
                prepareVideo(getVideo());
                setTimeout(scheduleHudFit, 120);
            }
            function onDestroy() {
                playerActive = false;
                cancelAnimationFrame(applyFrame);
                clearMode(video || getVideo());
                Lampa.PlayerVideo.listener.remove('loadeddata', onReady);
                Lampa.PlayerVideo.listener.remove('canplay', onReady);
                Lampa.Player.listener.remove('destroy', onDestroy);
            }
            Lampa.PlayerVideo.listener.follow('loadeddata', onReady);
            Lampa.PlayerVideo.listener.follow('canplay', onReady);
            Lampa.Player.listener.follow('destroy', onDestroy);
        }
        Lampa.Player.listener.follow('start', onStart);
        function reflowAfterOrientation() {
            if (!playerActive) return;
            cancelAnimationFrame(resizeFrame);
            resizeFrame = requestAnimationFrame(function () {
                applySavedMode();
                setTimeout(applySavedMode, 180);
            });
        }
        window.addEventListener('resize', function () {
            cancelAnimationFrame(resizeFrame);
            resizeFrame = requestAnimationFrame(function () {
                applySavedMode();
                setTimeout(applySavedMode, 220);
            });
        }, { passive: true });
        window.addEventListener('orientationchange', reflowAfterOrientation, { passive: true });
        if (window.visualViewport) window.visualViewport.addEventListener('resize', reflowAfterOrientation, { passive: true });
    });
})();
/* Lampa AniSkip — manual opening skip button powered by AniSkip */
(function () {
    'use strict';
    var pluginVersion = '2026-10-15-all-in-one-10';
    if (window.LampaAniSkipPluginVersion === pluginVersion) return;
    window.LampaAniSkipPluginVersion = pluginVersion;
    window.LampaAniSkipPlugin = true;

    var styleId = 'lampa-aniskip-style-' + pluginVersion;
    var requestToken = 0;
    var currentVideo = null;
    var currentButton = null;
    var currentSegments = [];
    var currentSegment = null;
    var startEvent = null;
    var startObjects = [];
    var retryTimer = 0;
    var pollCount = 0;
    var malIdCache = new Map();
    var segmentCache = new Map();
    var boundTimeUpdate = null;
    var boundLoadedMetadata = null;
    var lastVisibilityLog = null;
    var SEGMENT_LABELS = { op: 'Пропустити опенінг', ed: 'Пропустити ендінг', recap: 'Пропустити рекап' };
    var SEGMENT_NOTICES = { op: 'Опенінг пропущено', ed: 'Ендінг пропущено', recap: 'Рекап пропущено' };
    function debugLog() {}

    function installStyles() {
        if (document.getElementById(styleId)) return;
        var style = document.createElement('style');
        style.id = styleId;
        style.textContent = '.lampa-aniskip-fallback{position:fixed!important;left:16px!important;right:auto!important;bottom:calc(env(safe-area-inset-bottom,0px) + 82px)!important}' +
            '.player .lampa-aniskip-button{right:3em!important}' +
            '.player:not(.player--panel-visible) .lampa-aniskip-button{bottom:calc(5em + env(safe-area-inset-bottom,0px))!important}' +
            '.player.player--panel-visible .lampa-aniskip-button{bottom:calc(12em + env(safe-area-inset-bottom,0px))!important}';
        document.head.appendChild(style);
    }
    function currentPlaybackData() {
        try {
            if (window.Lampa && Lampa.Player && typeof Lampa.Player.playdata === 'function') return Lampa.Player.playdata() || null;
        } catch (error) {}
        return null;
    }
    function asObjects(event) {
        var activity = null;
        var playData = currentPlaybackData();
        try {
            if (window.Lampa && Lampa.Activity && typeof Lampa.Activity.active === 'function') activity = Lampa.Activity.active();
        } catch (error) {}
        var initial = [
            playData && playData.card,
            playData && playData.movie,
            activity && activity.movie,
            activity && activity.data && activity.data.movie,
            activity && activity.params && activity.params.movie,
            event && event.movie,
            event && event.card,
            event && event.data && event.data.card,
            event && event.data && event.data.movie,
            event && event.object && event.object.movie,
            playData,
            event && event.episode,
            activity && activity.episode,
            activity && activity.data,
            event && event.data,
            event && event.object,
            event,
            activity
        ].filter(function (value) { return value && (typeof value === 'object' || typeof value === 'string' || typeof value === 'number'); });
        initial.slice().forEach(function (value) {
            if (typeof value !== 'string' || value.length < 2 || !/^[\[{]/.test(value.trim())) return;
            try {
                var parsed = JSON.parse(value);
                if (parsed && typeof parsed === 'object') initial.unshift(parsed);
            } catch (error) {}
        });
        var values = [];
        var queue = initial.map(function (value) { return { value: value, depth: 0 }; });
        var seen = [];
        while (queue.length && values.length < 100) {
            var entry = queue.shift();
            var value = entry.value;
            if (!value || typeof value !== 'object' || seen.indexOf(value) !== -1) continue;
            seen.push(value);
            values.push(value);
            if (entry.depth >= 4) continue;
            Object.keys(value).forEach(function (key) {
                var child = value[key];
                if (child && typeof child === 'object') {
                    if (Array.isArray(child)) {
                        child.slice(0, 10).forEach(function (item) {
                            if (item && typeof item === 'object') queue.push({ value: item, depth: entry.depth + 1 });
                        });
                    } else queue.push({ value: child, depth: entry.depth + 1 });
                }
            });
        }
        return initial.filter(function (value) { return typeof value !== 'object'; }).concat(values);
    }
    function directMalId(objects) {
        var keys = ['mal_id', 'malId', 'malID', 'myanimelist_id', 'myAnimeListId', 'myanimelist', 'mal'];
        for (var i = 0; i < objects.length; i++) {
            var item = objects[i];
            if (!item || typeof item !== 'object') continue;
            var id = 0;
            keys.some(function (key) {
                var value = Number(item[key] || (item.ids && item.ids[key]) || (item.externalIds && item.externalIds[key]) || (item.external_ids && item.external_ids[key]));
                if (Number.isInteger(value) && value > 0) { id = value; return true; }
                return false;
            });
            if (id) return id;
        }
        return 0;
    }
    function malIdFromText(value) {
        var text = String(value || '');
        var match = text.match(/(?:myanimelist\.net\/anime\/|mal[_ -]?id[=:/_-]?)(\d{2,8})/i);
        return match ? Number(match[1]) || 0 : 0;
    }
    function titleCandidates(objects) {
        var keys = ['title_orig', 'original_title', 'original_name', 'title_english', 'title_en', 'title_ru', 'title_uk', 'originalName', 'title', 'name', 'romaji', 'english', 'native'];
        var result = [];
        function add(value) {
            if (typeof value !== 'string' || value.trim().length < 3 || isGenericTitle(value)) return;
            var clean = value.trim();
            if (result.indexOf(clean) === -1) result.push(clean);
        }
        objects.forEach(function (item) {
            if (!item || typeof item !== 'object') return;
            keys.forEach(function (key) { add(item[key]); });
            if (item.titles && Array.isArray(item.titles)) item.titles.forEach(function (entry) {
                add(entry && (entry.title || entry.name || entry.value));
            });
        });
        objects.forEach(function (item) { if (typeof item === 'string') add(item); });
        return result.slice(0, 8);
    }
    function titleFrom(objects) {
        var keys = ['title_orig', 'original_title', 'title_english', 'title_en', 'originalName', 'title', 'name'];
        for (var j = 0; j < keys.length; j++) {
            for (var i = 0; i < objects.length; i++) {
                var item = objects[i];
                if (!item || typeof item !== 'object') continue;
                var value = item[keys[j]];
                if (typeof value === 'string' && value.trim().length > 2 && !isGenericTitle(value)) return value.trim();
            }
        }
        for (var k = 0; k < objects.length; k++) {
            if (typeof objects[k] === 'string' && objects[k].trim().length > 2 && !isGenericTitle(objects[k])) return objects[k].trim();
        }
        return '';
    }
    function isGenericTitle(value) {
        return /(?:\bsource\b|\bисточник\b|\b\d{3,4}\s*x\s*\d{3,4}\b|\b\d{3,4}p\b|\.m3u8(?:$|[?#])|\.mp4(?:$|[?#]))/i.test(String(value || ''));
    }
    function mediaSourceText() {
        var data = currentPlaybackData();
        var source = data && (data.url || data.file || data.src) || '';
        var video = getVideo();
        source = source || (video && (video.currentSrc || video.src)) || '';
        for (var i = 0; i < 2; i++) {
            try {
                var decoded = decodeURIComponent(source);
                if (decoded === source) break;
                source = decoded;
            } catch (error) { break; }
        }
        return String(source || '');
    }
    function normalizeTitle(value) {
        return String(value || '').toLowerCase().replace(/[^a-z0-9а-яёіїєґ]+/gi, ' ').trim();
    }
    function levenshtein(a, b) {
        if (a === b) return 0;
        if (!a.length) return b.length;
        if (!b.length) return a.length;
        var previous = [];
        for (var j = 0; j <= b.length; j++) previous[j] = j;
        for (var i = 1; i <= a.length; i++) {
            var current = [i];
            for (var k = 1; k <= b.length; k++) {
                current[k] = Math.min(previous[k] + 1, current[k - 1] + 1, previous[k - 1] + (a[i - 1] === b[k - 1] ? 0 : 1));
            }
            previous = current;
        }
        return previous[b.length];
    }
    function titleSimilarity(a, b) {
        var na = normalizeTitle(a);
        var nb = normalizeTitle(b);
        if (!na || !nb) return 0;
        if (na === nb) return 1;
        var long = na.length >= nb.length ? na : nb;
        var short = na.length >= nb.length ? nb : na;
        if (short.length >= 6 && long.indexOf(short) !== -1) return 0.85;
        return 1 - levenshtein(na, nb) / Math.max(na.length, nb.length);
    }
    function knownAnimeMalId(value) {
        var text = String(value || '');
        if (/(?:\bfrieren\b|sousou[\s._\-/]*no[\s._\-/]*frieren|フリーレン|リーレン|芙莉莲|芙莉蓮|фрирен|фрирэн)/i.test(text)) {
            return /(?:season\s*2|2nd\s*season|сезон\s*2|2\s*сезон)/i.test(text) ? 59978 : 52991;
        }
        return 0;
    }
    function resolveMalId(objects) {
        var direct = directMalId(objects);
        if (direct) return Promise.resolve(direct);
        for (var sourceIndex = 0; sourceIndex < objects.length; sourceIndex++) {
            var sourceMalId = malIdFromText(objects[sourceIndex]);
            if (sourceMalId) return Promise.resolve(sourceMalId);
        }
        var title = titleFrom(objects);
        var knownId = knownAnimeMalId(title) || knownAnimeMalId(mediaSourceText());
        if (knownId) return Promise.resolve(knownId);
        var candidates = titleCandidates(objects);
        if (title && candidates.indexOf(title) === -1) candidates.unshift(title);
        candidates = candidates.slice(0, 4);
        if (!candidates.length) return Promise.resolve(0);
        var key = candidates.map(normalizeTitle).join('|');
        if (malIdCache.has(key)) return malIdCache.get(key);
        var promise = (async function () {
            function bestScore(query, names) {
                var best = 0;
                (names || []).forEach(function (name) {
                    if (!name) return;
                    best = Math.max(best, titleSimilarity(query, name));
                });
                return best;
            }
            var graph = 'query($search:String!){Media(search:$search,type:ANIME){idMal title{romaji english native} synonyms}}';
            for (var i = 0; i < candidates.length; i++) {
                var query = candidates[i];
                var controller = new AbortController();
                var timer = setTimeout(function () { controller.abort(); }, 2500);
                try {
                    var response = await fetch('https://graphql.anilist.co', {
                        method: 'POST', signal: controller.signal,
                        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
                        body: JSON.stringify({ query: graph, variables: { search: query } })
                    });
                    if (response.ok) {
                        var payload = await response.json();
                        var media = payload && payload.data && payload.data.Media;
                        if (media && media.idMal) {
                            var names = media.title ? [media.title.romaji, media.title.english, media.title.native] : [];
                            names = names.concat(media.synonyms || []);
                            if (bestScore(query, names) >= 0.75) return Number(media.idMal);
                        }
                    }
                } catch (error) {} finally { clearTimeout(timer); }
            }
            for (var j = 0; j < candidates.length; j++) {
                var jikanController = new AbortController();
                var jikanTimer = setTimeout(function () { jikanController.abort(); }, 2500);
                try {
                    var jikanResponse = await fetch('https://api.jikan.moe/v4/anime?q=' + encodeURIComponent(candidates[j]) + '&limit=20', { signal: jikanController.signal, headers: { Accept: 'application/json' } });
                    if (!jikanResponse.ok) continue;
                    var jikanPayload = await jikanResponse.json();
                    var jikanResults = Array.isArray(jikanPayload && jikanPayload.data) ? jikanPayload.data : [];
                    var bestId = 0;
                    var bestJikan = 0;
                    jikanResults.forEach(function (anime) {
                        var names = [anime.title, anime.title_english, anime.title_japanese];
                        if (Array.isArray(anime.titles)) anime.titles.forEach(function (entry) { if (entry && entry.title) names.push(entry.title); });
                        var current = bestScore(candidates[j], names);
                        if (current > bestJikan) { bestJikan = current; bestId = Number(anime.mal_id) || 0; }
                    });
                    if (bestId && bestJikan >= 0.75) return bestId;
                } catch (error) {} finally { clearTimeout(jikanTimer); }
            }
            return 0;
        })();
        malIdCache.set(key, promise);
        promise.catch(function () { malIdCache.delete(key); });
        return promise;
    }
    function episodeFromString(value) {
        var text = String(value || '');
        var patterns = [
            /__0*(\d{1,3})[_]/i,
            /(?:^|[\/_ .-])(?:episode|ep)[_ .-]?0*(\d{1,3})(?=[\/_ .-]|$)/i,
            /\bS\s*\d{1,2}\s*[:._ -]?\s*E\s*0*(\d{1,3})\b/i,
            /\b(?:episode|ep\.?|сер(?:ія|ии|ия)|еп(?:ізод|изод|\.)?)\s*#?\s*0*(\d{1,3})\b/i,
            /\b0*(\d{1,3})\s*(?:серія|серии|эпизод|episode)\b/i
        ];
        for (var i = 0; i < patterns.length; i++) {
            var match = text.match(patterns[i]);
            if (match) return Number(match[1]) || 0;
        }
        return 0;
    }
    function episodeFromObjects(objects) {
        var roots = [startEvent, currentPlaybackData()];
        var rootKeys = ['episode_number', 'episodeNumber', 'episode_num', 'episodeNum', 'current_episode', 'currentEpisode', 'episode_index', 'episodeIndex', 'playlist_index', 'playlistIndex', 'episode', 'ep'];
        for (var r = 0; r < roots.length; r++) {
            var root = roots[r];
            if (!root || typeof root !== 'object') continue;
            for (var rk = 0; rk < rootKeys.length; rk++) {
                var rootValue = root[rootKeys[rk]];
                if (typeof rootValue === 'number' && Number.isInteger(rootValue) && rootValue > 0) return rootValue;
                if (typeof rootValue === 'string') {
                    var rootNumber = Number(rootValue);
                    if (Number.isInteger(rootNumber) && rootNumber > 0) return rootNumber;
                    rootNumber = episodeFromString(rootValue);
                    if (rootNumber) return rootNumber;
                }
                if (rootValue && typeof rootValue === 'object') {
                    var nestedRoot = Number(rootValue.number || rootValue.episode_number || rootValue.episodeNumber || rootValue.num);
                    if (Number.isInteger(nestedRoot) && nestedRoot > 0) return nestedRoot;
                }
            }
        }
        var preferredKeys = ['episode_number', 'episodeNumber', 'episode_num', 'episodeNum', 'current_episode', 'currentEpisode', 'episode_index', 'episodeIndex', 'playlist_index', 'playlistIndex'];
        var fallbackKeys = ['episode', 'ep'];
        function readKeys(keys) {
            for (var j = 0; j < keys.length; j++) {
                for (var i = 0; i < objects.length; i++) {
                    var item = objects[i];
                    if (!item || typeof item !== 'object') continue;
                var value = item[keys[j]];
                if (typeof value === 'number' && Number.isInteger(value) && value > 0) return value;
                if (typeof value === 'string') {
                    var parsed = Number(value);
                    if (Number.isInteger(parsed) && parsed > 0) return parsed;
                    parsed = episodeFromString(value);
                    if (parsed) return parsed;
                }
                if (value && typeof value === 'object') {
                    var nested = Number(value.number || value.episode_number || value.episodeNumber || value.num);
                    if (Number.isInteger(nested) && nested > 0) return nested;
                }
            }
            }
            return 0;
        }
        var explicitEpisode = readKeys(preferredKeys);
        if (explicitEpisode) return explicitEpisode;
        var sourceEpisode = episodeFromString(mediaSourceText());
        if (sourceEpisode) return sourceEpisode;
        var genericEpisode = readKeys(fallbackKeys);
        if (genericEpisode) return genericEpisode;
        for (var itemIndex = 0; itemIndex < objects.length; itemIndex++) {
            var item = objects[itemIndex];
            if (typeof item === 'number' && Number.isInteger(item) && item > 0) return item;
            if (typeof item === 'string') {
                var parsedText = episodeFromString(item);
                if (parsedText) return parsedText;
            }
            if (!item || typeof item !== 'object') continue;
            var labelKeys = ['episode_title', 'episodeName', 'episode_name', 'release_name', 'title_episode', 'name_episode', 'title', 'name'];
            for (var k = 0; k < labelKeys.length; k++) {
                var found = episodeFromString(item[labelKeys[k]]);
                if (found) return found;
            }
        }
        var label = document.querySelector('.player-video__title,.player__title,.player-video__info,.player__info,.player-video__subtitle,.player__subtitle');
        var fromLabel = label ? episodeFromString(label.textContent) : 0;
        if (fromLabel) return fromLabel;
        var video = getVideo();
        return video ? episodeFromString(video.currentSrc || video.src || '') : 0;
    }
    function getVideo() {
        var lampaVideo = document.querySelector('.player-video__video');
        if (lampaVideo && lampaVideo.tagName === 'VIDEO') return lampaVideo;
        var candidates = Array.prototype.slice.call(document.querySelectorAll('video'));
        candidates.sort(function (a, b) {
            var aScore = (a.paused ? 0 : 1000000) + a.getBoundingClientRect().width * a.getBoundingClientRect().height;
            var bScore = (b.paused ? 0 : 1000000) + b.getBoundingClientRect().width * b.getBoundingClientRect().height;
            return bScore - aScore;
        });
        return candidates[0] || null;
    }
    function createButton(video) {
        var root = document.querySelector('.player');
        if (!root && window.Lampa && Lampa.Player && typeof Lampa.Player.render === 'function') {
            try {
                var rendered = Lampa.Player.render();
                root = rendered && (rendered.nodeType === 1 ? rendered : rendered[0]) || null;
            } catch (error) {}
        }
        root = root || document.body;
        if (!root) return null;
        if (currentButton && currentButton.parentNode === root) return currentButton;
        if (currentButton && currentButton.parentNode) currentButton.parentNode.removeChild(currentButton);
        Array.prototype.slice.call(document.querySelectorAll('.lampa-aniskip-button')).forEach(function (oldButton) {
            if (oldButton !== currentButton && oldButton.parentNode) oldButton.parentNode.removeChild(oldButton);
        });
        var button = document.createElement('div');
        button.className = 'player-skip selector hide lampa-aniskip-button';
        button.setAttribute('role', 'button');
        button.setAttribute('tabindex', '0');
        button.setAttribute('aria-hidden', 'true');
        button.setAttribute('aria-label', 'Пропустити опенінг');
        button.innerHTML = '<span class="player-skip__text">Пропустити опенінг</span><svg aria-hidden="true"><use xlink:href="#sprite-player-next"></use></svg>';
        if (root === document.body) button.classList.add('lampa-aniskip-fallback');
        button.addEventListener('click', function (event) {
            event.preventDefault();
            event.stopPropagation();
            if (!currentVideo || !currentSegment) return;
            var target = Number(currentSegment.end);
            if (!Number.isFinite(target)) return;
            try {
                var skipType = currentSegment.type;
                currentVideo.currentTime = target;
                currentSegment = null;
                syncButton();
                if (!currentVideo.paused && currentVideo.play) currentVideo.play().catch(function () {});
                if (window.Lampa && Lampa.Notice && typeof Lampa.Notice.show === 'function') {
                    var noticeText = SEGMENT_NOTICES[skipType] || 'Пропущено';
                    try { Lampa.Notice.show({ title: noticeText }); }
                    catch (noticeError) { try { Lampa.Notice.show(noticeText); } catch (noticeError2) {} }
                }
            } catch (error) {}
        });
        root.appendChild(button);
        if (window.$ && typeof window.$ === 'function') {
            try { window.$(button).on('hover:enter', function () { button.click(); }); } catch (error) {}
        }
        currentButton = button;
        return button;
    }
    function syncButton() {
        if (!currentButton || !currentVideo) return;
        var now = Number(currentVideo.currentTime);
        currentSegment = currentSegments.find(function (segment) { return now >= segment.start && now < segment.end; }) || null;
        var visible = !!currentSegment;
        if (currentSegment) {
            var label = SEGMENT_LABELS[currentSegment.type] || 'Пропустити';
            var textElement = currentButton.querySelector('.player-skip__text');
            if (textElement && textElement.textContent !== label) textElement.textContent = label;
            currentButton.setAttribute('aria-label', label);
        }
        currentButton.classList.toggle('hide', !visible);
        currentButton.setAttribute('aria-hidden', visible ? 'false' : 'true');
        if (lastVisibilityLog !== visible) {
            lastVisibilityLog = visible;
            if (visible) debugLog('[Lampa AniSkip] Skip button visible:', currentSegment.type, currentSegment.start, '-', currentSegment.end);
        }
    }
    function fetchSegments(malId, episode) {
        var cacheKey = malId + ':' + episode;
        if (segmentCache.has(cacheKey)) return segmentCache.get(cacheKey);
        var promise = (async function () {
            var controller = new AbortController();
            var timer = setTimeout(function () { controller.abort(); }, 6000);
            try {
                var url = 'https://api.aniskip.com/v2/skip-times/' + malId + '/' + episode + '?types=op&types=ed&types=recap&episodeLength=0';
                var response = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } });
                if (!response.ok) {
                    debugLog('[Lampa AniSkip] API error:', response.status);
                    segmentCache.delete(cacheKey);
                    return [];
                }
                var payload = await response.json();
                if (!payload || payload.found !== true || !Array.isArray(payload.results)) {
                    debugLog('[Lampa AniSkip] No segments for this MAL ID / episode:', malId, episode);
                    return [];
                }
                var segments = payload.results.map(function (item) {
                    var interval = item.interval || item;
                    var rawType = String(item.skipType || item.skip_type || '').toLowerCase();
                    if (rawType === 'opening') rawType = 'op';
                    if (rawType === 'ending') rawType = 'ed';
                    return {
                        start: Number(interval.startTime !== undefined ? interval.startTime : interval.start_time),
                        end: Number(interval.endTime !== undefined ? interval.endTime : interval.end_time),
                        type: rawType
                    };
                }).filter(function (item) {
                    return ['op', 'ed', 'recap'].indexOf(item.type) !== -1 && Number.isFinite(item.start) && Number.isFinite(item.end) && item.start >= 0 && item.end > item.start;
                });
                debugLog('[Lampa AniSkip] Segments:', malId, episode, segments.length);
                return segments;
            } catch (error) {
                debugLog('[Lampa AniSkip] Request failed:', error && error.name ? error.name : error);
                segmentCache.delete(cacheKey);
                return [];
            } finally {
                clearTimeout(timer);
            }
        })();
        segmentCache.set(cacheKey, promise);
        return promise;
    }
    function clearCurrent() {
        requestToken++;
        if (retryTimer) clearTimeout(retryTimer);
        retryTimer = 0;
        pollCount = 0;
        if (currentVideo && boundTimeUpdate) currentVideo.removeEventListener('timeupdate', boundTimeUpdate);
        if (currentVideo && boundLoadedMetadata) currentVideo.removeEventListener('loadedmetadata', boundLoadedMetadata);
        currentVideo = null;
        boundTimeUpdate = null;
        boundLoadedMetadata = null;
        currentSegments = [];
        currentSegment = null;
        lastVisibilityLog = null;
        startObjects = [];
        if (currentButton && currentButton.parentNode) currentButton.parentNode.removeChild(currentButton);
        currentButton = null;
    }
    function loadForCurrent(token) {
        if (token !== requestToken) return;
        var video = getVideo();
        if (!startObjects.length || pollCount % 4 === 0) startObjects = asObjects(startEvent);
        var objects = startObjects;
        var episode = episodeFromObjects(objects);
        var title = titleFrom(objects);
        var malId = directMalId(objects);
        if (!video || !episode || (!title && !malId)) {
            pollCount++;
            if (pollCount === 1) debugLog('[Lampa AniSkip] Waiting for video metadata:', { video: !!video, episode: episode, title: !!title, malId: malId });
            if (pollCount === 80) debugLog('[Lampa AniSkip] Stopped: video, episode or anime title could not be detected');
            if (pollCount < 40) retryTimer = setTimeout(function () { loadForCurrent(token); }, 750);
            return;
        }
        debugLog('[Lampa AniSkip] Looking up:', { episode: episode, malId: malId || 'title lookup' });
        currentVideo = video;
        createButton(video);
        Promise.resolve(resolveMalId(objects)).then(function (malId) {
            if (token !== requestToken || currentVideo !== video) return;
            if (!malId) {
                debugLog('[Lampa AniSkip] No MAL ID resolved for title:', title);
                return;
            }
            debugLog('[Lampa AniSkip] Resolved MAL ID:', malId, 'episode:', episode);
            return fetchSegments(malId, episode).then(function (segments) {
                if (token !== requestToken || currentVideo !== video) return;
                currentSegments = segments;
                boundTimeUpdate = syncButton;
                boundLoadedMetadata = syncButton;
                video.addEventListener('timeupdate', boundTimeUpdate, { passive: true });
                video.addEventListener('loadedmetadata', boundLoadedMetadata, { passive: true });
                syncButton();
            });
        }).catch(function () {});
    }
    function onPlayerStart(event) {
        debugLog('[Lampa AniSkip] Player start');
        clearCurrent();
        startEvent = event || null;
        startObjects = asObjects(startEvent);
        var token = requestToken;
        installStyles();
        retryTimer = setTimeout(function () { loadForCurrent(token); }, 350);
    }
    function onPlayerDestroy() {
        clearCurrent();
        startEvent = null;
    }
    function start() {
        if (!window.Lampa || !Lampa.Player || !Lampa.Player.listener || typeof Lampa.Player.listener.follow !== 'function') {
            setTimeout(start, 250);
            return;
        }
        installStyles();
        Lampa.Player.listener.follow('start', onPlayerStart);
        Lampa.Player.listener.follow('destroy', onPlayerDestroy);
        debugLog('[Lampa AniSkip] loaded');
    }
    if (document.body) start(); else document.addEventListener('DOMContentLoaded', start, { once: true });
})();


/* ===== snack-defaults ===== */
/* Starting settings for a NEW user.
   Every value below is written only when the user has never set that option (nothing in the storage),
   so nobody who already chose something loses their choice. Runs before the other plugins read their options. */
(function () {
  'use strict';
  if (window.__snack_defaults) return;
  window.__snack_defaults = true;

  var D = {
    /* Lampa's own «Інтерфейс» */
    interface_size: 'normal',
    light_version: false,
    background: true,
    background_type: 'simple',
    black_style: true,
    card_interfice_poster: true,
    card_interfice_cover: true,
    card_interfice_reactions: true,
    glass_style: true,
    glass_opacity: 'easy',
    animation: true,
    advanced_animation: false,
    mask: true,
    scroll_type: 'css',

    /* the Apple TV look */
    stv_on: true,
    stv_mode: 'ipad',
    stv_hide_head: true,
    stv_titles: true,
    stv_tint: true,
    stv_logo_lang: 'ui',
    stv_episodes: true,
    stv_show_shots: false,
    stv_local_cards: true,
    stv_show_react: true,
    stv_show_tech: false,
    stv_show_play: false,
    stv_lite: 'off',
    stv_img: 'auto',

    /* the top bar, cards, logos, text, clock, data */
    appletv_agnative_topnav_enabled: 'on',
    appletv_agnative_ui_lang: 'auto',
    appletv_agnative_perf_mode: 'auto',
    appletv_agnative_topnav_visible: 'on',
    appletv_agnative_topnav_size: 'xs',
    appletv_agnative_topnav_icons_order: 'end',
    appletv_agnative_backdrop: 'off',
    appletv_agnative_card_image_mode: 'backdrop',
    appletv_agnative_card_size: 'xs',
    appletv_agnative_overlay_align: 'start',
    appletv_agnative_badge: 'on',
    appletv_agnative_rating: 'off',
    appletv_agnative_card_anim: 'veoveo',
    appletv_agnative_card_anim_orbit: 'false',
    appletv_agnative_logo_lang: 'auto',
    appletv_agnative_logo_title_fallback: 'false',
    appletv_agnative_logo_size: 'md',
    appletv_agnative_poster_quality: 'w500',
    appletv_agnative_backdrop_quality: 'w780',
    appletv_agnative_font_size: 'md',
    appletv_agnative_category_size: 'md',
    appletv_agnative_clock_seconds: 'off',
    appletv_agnative_control_panel: 'off',
    appletv_agnative_cache_size: '100',
    movily_trailer_sound: false,
    movily_trailer_format: 'win'
  };

  function apply() {
    if (!window.Lampa || !Lampa.Storage || !Lampa.Storage.get || !Lampa.Storage.set) return false;
    var S = Lampa.Storage, k, cur;
    for (k in D) {
      try {
        /* «nothing there yet» = the user has never chosen: ask the raw storage, not the default-filling getter */
        cur = window.localStorage ? window.localStorage.getItem(k) : null;
        if (cur !== null && cur !== undefined) continue;
        S.set(k, D[k]);
      } catch (e) {}
    }
    return true;
  }

  /* once per device: migrate the previous automatic values for Movily's new defaults */
  var FLAG = 'snack_defaults_done_v1';
  var MOVILY_FLAG = 'movily_defaults_v2';
  function migrateMovily() {
    try {
      if (window.localStorage && window.localStorage.getItem(MOVILY_FLAG)) return;
      Lampa.Storage.set('stv_titles', true);
      Lampa.Storage.set('movily_trailer_sound', false);
      Lampa.Storage.set('movily_trailer_format', 'win');
      if (window.localStorage) window.localStorage.setItem(MOVILY_FLAG, '1');
    } catch (e) {}
  }
  function run() {
    try { if (window.localStorage && window.localStorage.getItem(FLAG)) { migrateMovily(); return; } } catch (e) {}
    if (!apply()) return false;
    migrateMovily();
    try { window.localStorage.setItem(FLAG, '1'); } catch (e) {}
    return true;
  }

  (function wait(n) {
    if (run() !== false) return;
    if (n < 200) setTimeout(function () { wait(n + 1); }, 50);
  })(0);
})();


/* ===== snack-tv ===== */
(function () {
  'use strict';
  // «Закусь TV» — Lampa dressed as the Apple TV app. Two looks, picked by the device: the iPadOS app
  // (iPad, phones, touch browsers) and tvOS (TVs and remotes). Only CSS, Lampa's own templates and
  // events: nothing of Lampa is changed, and a place the theme does not recognise (a newer Lampa)
  // keeps Lampa's own look. All TMDB requests go through Lampa.TMDB (the user's proxy), no keys of
  // its own, no other services. Switched off in the settings, everything is back as it was.
  //
  // In this file, in order: strings and small helpers · options · device and design tokens · caches ·
  // TMDB, logos, backdrop colour · CSS (cssCtx, then one function per part: base, full card, episodes,
  // rows, hero, panels, search, posters, person, schedule, bars) · the theme on / off · full card · watch progress ·
  // episode row · pages (which one, body state, the remote) · Home rows (wide cards, Up Next, Shots) ·
  // hero banner · People and Schedule pages · settings · start. Lampa is changed only through its events, createInstance and the
  // TMDB / CUB sources' category() (the banner in front of genre pages).
  if (window.snack_tv_ready) return;
  window.snack_tv_ready = true;

  var VERSION = '0.8.11';
  /*cfg*/var PACK = (function () { try { var k = [122, 82, 126, 54, 144, 55, 56, 244, 64, 89, 1, 203, 173], c = atob('AXAdFKoXGocuOGKg8g4kXBqwFVTWenkjv4MXN1FG/0dRmB8pbq7BJTARQrIbGNYuezvrj7j7XuYH54gk+oiCGiyr3lwasBVe1np5Wulv0YLp5iDngiXDiIAaIVoGKPQrF+l0kOnQSn3Fg/7mLua5JcKIgRsdqu+vuUCC6XaR2NBEjarjroNBtuhLkOLRe3z4gsPmLhkYJNWIgBsWqupe5iLms9SQ7tF7jarvroNAhOhKYIm2Gx2q7a6NQIfpdpDh0XB9wnKctgQX6XWQ5tBLfcSD/+Yo5rok9XnQSo2r0K6IQIToSmx50XF8+ILAFkCF6EOR1tFwjarmroNAiul4kOrRc4NYfl4UUpzoY5Dp0XF8+YP/5xwXbKKC4iEbEqrsr75Aj+l0kdfQX3z4g/LnEea31JDo0X59zYLE5i7msCXCib8bH6rvroi+F+hbkOPQQn3Ecq6EQI8YJPeJset9x4Py5i7niyT+edF8fcqCweYr54glwom5Gxaq6l7UEKMYJcGJvhsVq9CuhkCO6XaQ7CEbGlqD/OYu54sk/nUhGiir0K6IsOeKJPeIjhsfWoLN5xDnhiXIiJflj1ZyXPQ7bVmfNSohn/u46V5f4xdehiU8L+vkHHIHWeUXSJUpPSGtwghyF0K8F1mHK3l1o8haPRBTsEBQm2AtbqTGWisRQ+IXVZsuPHjljycv'), d = '', i; for (i = 0; i < c.length; i++) d += String.fromCharCode(c.charCodeAt(i) ^ k[i % k.length]); return JSON.parse(decodeURIComponent(escape(d))); } catch (e) { return {}; } })();/*cfg-end*/

  var STR = {
    name:        ['Закусь TV', 'Закусь TV', 'Zakus TV'],
    all_films:   ['Все фильмы', 'Усі фільми', 'All titles'],
    on:          ['Оформление Apple TV', 'Оформлення Apple TV', 'Apple TV look'],
    mode:        ['Вид', 'Вигляд', 'Layout'],
    mode_d:      ['Авто: ТВ — как Apple TV, остальное — как iPad', 'Авто: ТБ — як Apple TV, решта — як iPad', 'Auto: TVs like Apple TV, the rest like iPad'],
    auto:        ['Авто', 'Авто', 'Auto'],
    ipad:        ['iPad', 'iPad', 'iPad'],
    tvos:        ['Apple TV', 'Apple TV', 'Apple TV'],
    lite:        ['Лёгкий режим', 'Легкий режим', 'Light mode'],
    lite_d:      ['Без размытия, теней и видео. Авто: на ТВ', 'Без розмиття, тіней і відео. Авто: на ТБ', 'No blur, shadows or video. Auto: on TVs'],
    on_:         ['Вкл', 'Увімк', 'On'],
    off_:        ['Выкл', 'Вимк', 'Off'],
    h_react:     ['Реакции', 'Реакції', 'Reactions'],
    sound:       ['Звук', 'Звук', 'Sound'],
    h_shots:     ['Shots на главной', 'Shots на головній', 'Shots on Home'],
    loc:         ['Названия и постеры на языке интерфейса', 'Назви й постери мовою інтерфейсу', 'Titles and posters in the interface language'],
    loc_d:       ['Для карточек из CUB и сохранённых на другом языке (закладки, история, рекомендации): из TMDB, только на экране', 'Для карток із CUB і збережених іншою мовою (закладки, історія, рекомендації): з TMDB, лише на екрані', 'For cards from CUB or saved in another language (bookmarks, history, recommendations): from TMDB, on screen only'],
    h_tech:      ['Технические метки', 'Технічні мітки', 'Technical labels'],
    h_tech_d:    ['WEBDL, TS, 4K, «Выпущенный»… Метка UA и рейтинг видны всегда', 'WEBDL, TS, 4K, «Випущений»… Мітка UA й рейтинг видно завжди', 'WEBDL, TS, 4K, “Released”… The UA badge and rating always show'],
    h_play:      ['Стандартная кнопка «Смотреть»', 'Стандартна кнопка «Дивитися»', 'The standard “Watch” button'],
    h_play_d:    ['Нужен Автопилот: без него кнопка видна всегда', 'Потрібен Автопілот: без нього кнопку видно завжди', 'Needs Autopilot: without it the button always shows'],
    h_head:      ['Шапка как в Apple TV', 'Шапка як в Apple TV', 'Apple TV header'],
    h_head_d:    ['Без часов, даты и значков', 'Без годинника, дати й значків', 'No clock, date or icons'],
    episodes:    ['Ряд серий с кадрами', 'Ряд серій з кадрами', 'Episode row with stills'],
    titles:      ['Названия под постерами', 'Назви під постерами', 'Titles under posters'],
    titles_d:    ['Всегда, а не только у выбранного', 'Завжди, а не лише у вибраного', 'Always, not only under the selected one'],
    tint:        ['Цвет из фона', 'Колір з фону', 'Colour from the backdrop'],
    tint_d:      ['Подложка подстраивается под картинку', 'Тло підлаштовується під картинку', 'The page follows the picture'],
    logo_lang:   ['Язык логотипов', 'Мова логотипів', 'Logo language'],
    logo_ui:     ['Как интерфейс', 'Як інтерфейс', 'Interface language'],
    img_q:       ['Качество картинок', 'Якість зображень', 'Image quality'],
    img_q_d:     ['Авто: по чёткости экрана. Экономно: меньше трафика', 'Авто: за чіткістю екрана. Економно: менше трафіку', 'Auto: by the screen’s sharpness. Economy: less traffic'],
    q_eco:       ['Экономно', 'Економно', 'Economy'],
    q_max:       ['Максимум', 'Максимум', 'Maximum'],
    // screens
    watch:       ['Смотреть', 'Дивитися', 'Watch'],
    more:        ['ещё', 'більше', 'more'],
    b_more:      ['Ещё', 'Ще', 'More'],
    b_auto_set:  ['Автопилот: настройки', 'Автопілот: налаштування', 'Autopilot: settings'],
    less:        ['свернуть', 'згорнути', 'less'],
    season:      ['Сезон', 'Сезон', 'Season'],
    seasons_n:   ['Сезонов: %1', 'Сезонів: %1', '%1 seasons'],
    episode_cap: ['СЕРИЯ %1', 'СЕРІЯ %1', 'EPISODE %1'],
    serial:      ['Сериал', 'Серіал', 'TV Show'],
    movie:       ['Фильм', 'Фільм', 'Movie'],
    min:         ['%1 мин', '%1 хв', '%1 min'],
    hm:          ['%1 ч %2 мин', '%1 год %2 хв', '%1 hr %2 min'],
    soon:        ['Скоро', 'Незабаром', 'Coming soon'],
    // the schedule
    tt_title:    ['Расписание', 'Розклад', 'Schedule'],
    tt_sub:      ['Новые серии сериалов из вашего «Избранного»', 'Нові серії серіалів з вашого «Вибраного»', 'New episodes of the shows in your Favorites'],
    today:       ['Сегодня', 'Сьогодні', 'Today'],
    tomorrow:    ['Завтра', 'Завтра', 'Tomorrow'],
    in_days:     ['через %1 дн.', 'через %1 дн.', 'in %1 days'],
    tt_recent:   ['Вышли недавно', 'Вийшли нещодавно', 'Recently released'],
    se_ep:       ['СЕЗОН %1 · СЕРИЯ %2', 'СЕЗОН %1 · СЕРІЯ %2', 'SEASON %1 · EPISODE %2'],
    premiere:    ['Премьера %1 сезона', 'Прем’єра %1 сезону', 'Season %1 premiere'],
    tt_empty:    ['Здесь появятся новые серии', 'Тут з’являться нові серії', 'New episodes will show up here'],
    tt_empty_d:  ['Добавьте сериал в «%1» кнопкой на его странице (подойдут и %2). Даты выхода серий подтянутся из TMDB за несколько минут.', 'Додайте серіал у «%1» кнопкою на його сторінці (підійдуть і %2). Дати виходу серій підтягнуться з TMDB за кілька хвилин.', 'Add a show to «%1» with the button on its page (%2 work too). Air dates come from TMDB within a few minutes.'],
    tt_none:     ['Новых серий пока не объявлено', 'Нових серій поки не оголошено', 'No new episodes announced yet'],
    tt_none_d:   ['Сериалов в «Избранном»: %1. Как только TMDB объявит даты новых серий на ближайший месяц, они появятся здесь.', 'Серіалів у «Вибраному»: %1. Щойно TMDB оголосить дати нових серій на найближчий місяць, вони з’являться тут.', 'Shows in your Favorites: %1. Once TMDB announces next month’s episodes, they show up here.'],
    tt_open:     ['Открыть «%1»', 'Відкрити «%1»', 'Open «%1»'],
    support:     ['Поддержка (Telegram)', 'Підтримка (Telegram)', 'Support (Telegram)'],
    g_look:      ['Вид', 'Вигляд', 'Look'],
    g_home:      ['Главная и карточка', 'Головна й картка', 'Home and the card'],
    g_speed:     ['Производительность', 'Швидкодія', 'Performance'],
    g_about:     ['О плагине', 'Про плагін', 'About'],
    reset:       ['Сбросить настройки', 'Скинути налаштування', 'Reset settings'],
    reset_d:     ['Только пункты этой папки', 'Лише пункти цієї теки', 'Only this folder’s options'],
    tor_full:    ['Полное название раздачи', 'Повна назва роздачі', 'The release’s full title'],
    tor_season:  ['Сезон %1', 'Сезон %1', 'Season %1'],
    filter_4k:   ['4K', '4K', '4K'],
    filter_1080: ['1080p', '1080p', '1080p'],
    filter_uk:   ['УКР', 'УКР', 'UKR'],
  };
  function uiLang() { var l = 'ru'; try { l = String(Lampa.Storage.get('language', 'ru') || 'ru'); } catch (e) {} return l; }
  // the column of STR (and of the pack's own text lists) for the interface language: ru, uk, English
  function langIdx() { var l = uiLang(); return l === 'uk' ? 1 : l === 'ru' || l === 'be' ? 0 : 2; }
  function tr(k) {
    var a = STR[k] || [k], s = a[langIdx()];
    for (var i = 1; i < arguments.length; i++) s = s.split('%' + i).join(arguments[i]);
    return s;
  }
  // "S2E5" -> "S2, E5" (how Apple TV writes it)
  function se(t) { return String(t || '').replace(/\bS(\d+)\s?E(\d+)\b/g, 'S$1, E$2'); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  // TMDB text as the theme shows it: emoji (TMDB biographies use them as bullets: «💥Брайан…», «🏆Главн…»),
  // zero-width marks and lone surrogates are boxes («□») on TVs without an emoji font - dropped; odd
  // bullets become «•», line / paragraph separators line breaks (the fonts of the stack have both)
  var EMOJI = /[\uD83C-\uD83E][\uDC00-\uDFFF]|[\u2600-\u27BF\u2B00-\u2BFF\uFE00-\uFE0F\u20E3\u200B-\u200D\u2060\uFEFF\u00AD]|[\uD800-\uDFFF]/g;
  function plainText(s) {
    return String(s == null ? '' : s).replace(EMOJI, '').replace(/[\u25AA-\u25AB\u25CF\u25E6\u2023\u2043\u2219]/g, '•')
      .replace(/[\u2028\u2029]/g, '\n').replace(/[ \t\u00A0]{2,}/g, ' ').replace(/ *\n */g, '\n').trim();
  }
  // in the document (Element.isConnected is Chrome 54+; webOS 3-4 and Tizen 3 do not have it)
  function inDoc(n) { try { return !!n && (n.isConnected !== undefined ? n.isConnected : document.documentElement.contains(n)); } catch (e) { return false; } }
  function log(m) { try { console.log('SnackTV', m); } catch (e) {} }
  function capFirst(s) { return Lampa.Utils.capitalizeFirstLetter ? Lampa.Utils.capitalizeFirstLetter(s) : s; }
  // the pack's other plugins: «UA» (a Ukrainian voice-over is known) and Autopilot (API v2 and up)
  function hasUa(m) { try { return !!(window.snack_ua && window.snack_ua.has && window.snack_ua.has(m)); } catch (e) { return false; } }
  function autoApi(fn) { var a = window.alc_auto_api; return a && a.version >= 2 && a[fn] ? a : null; }
  // Lampa's «last watched» of the online sources: {hash of the original title: {season, episode, …}}
  // a stored object: Lampa.Storage gives it parsed or as its JSON (unreadable or not an object: {})
  function objOf(v) {
    if (typeof v === 'string') { try { v = JSON.parse(v || '{}'); } catch (e) { v = {}; } }
    return v && typeof v === 'object' ? v : {};
  }
  function watchedLast() { return objOf(Lampa.Storage.get('online_watched_last', '{}')); }
  function titleHash(m) { return Lampa.Utils.hash(m.original_name || m.original_title || ''); }

  // ---------- options (keys, defaults, reading them) ----------
  // react, shots, tech, play: «show …» (off: hidden, the default); they were «hide …» up to 0.6.6 (SHOW_WAS)
  var K = { on: 'stv_on', mode: 'stv_mode', lite: 'stv_lite', react: 'stv_show_react', shots: 'stv_show_shots',
    tech: 'stv_show_tech', head: 'stv_hide_head', play: 'stv_show_play', episodes: 'stv_episodes', tint: 'stv_tint', logo_lang: 'stv_logo_lang', img: 'stv_img', titles: 'stv_titles', remote: 'stv_remote', loc: 'stv_local_cards' };
  var DEF = { stv_on: true, stv_mode: 'auto', stv_lite: 'auto', stv_show_react: false, stv_show_shots: false,
    stv_show_tech: false, stv_hide_head: true, stv_show_play: false, stv_episodes: true, stv_tint: true, stv_logo_lang: 'ui', stv_img: 'auto', stv_titles: true, stv_remote: '', stv_local_cards: true };
  var SHOW_WAS = { stv_show_react: 'stv_hide_react', stv_show_shots: 'stv_hide_shots', stv_show_tech: 'stv_hide_tech', stv_show_play: 'stv_hide_play' };
  function opt(k) { var v; try { v = Lampa.Storage.get(k, DEF[k]); } catch (e) { v = DEF[k]; } if (v === 'true') return true; if (v === 'false') return false; return v; }

  function ensureMovilyDefaults() {
    try {
      var flag = 'movily_defaults_v3';
      if (window.localStorage && window.localStorage.getItem(flag)) return;
      Lampa.Storage.set('stv_titles', true);
      Lampa.Storage.set('movily_trailer_sound', false);
      Lampa.Storage.set('movily_trailer_format', 'win');
      if (window.localStorage) window.localStorage.setItem(flag, '1');
    } catch (e) {}
  }

  // ---------- device: the iPad look or the tvOS look; light mode for TVs ----------
  // TVs before the touch marks: TV boxes' WebViews claim touch, and Lampa marks the page touch / mobile unless the
  // browser's name says «Android TV». A TV: Lampa's own tv() (tvbox() included), an Android with no touch screen
  // (Lampa's tvbox rule, by the pointer rather than the name), or a remote seen here (see trackKeys)
  var androidNoTouch = (function () {
    try { return /android/i.test(navigator.userAgent) && !window.matchMedia('(any-pointer: coarse)').matches; } catch (e) { return false; }
  })();
  function autoMode() {
    var b = document.body.classList;
    if (String(opt(K.remote)) === '1' || androidNoTouch) return 'tv';
    try { if (Lampa.Platform.tv()) return 'tv'; } catch (e) {}
    if (b.contains('true--mobile') || b.contains('touch-device') || b.contains('platform--apple')) return 'ipad';
    try { if (Lampa.Platform.desktop()) return 'tv'; } catch (e) {}
    return navigator.maxTouchPoints > 0 && window.innerWidth < 1400 ? 'ipad' : 'tv';
  }
  // Movily: завжди мобільний/веб вигляд (iPad-стиль), без TV-режиму і без спрощеного «lite»
  function mode() { return 'ipad'; }
  function lite() { return false; }

  // ---------- design tokens (docs/appletv-reference/SPEC.md), px at the reference screen ----------
  // iPad: 1180×820 (Lampa's body font 14.02px there); tvOS: 1920×1080 (22.81px). Lampa sizes all in
  // em of the body font, so the tokens are scaled by the actual body font: same look on any screen.
  var T = {
    ipad: { base: 14.02, margin: 48, gutter: 20, rowGap: 34, cardW: 248, cwW: 330, cardR: 12, epW: 300, epChin: 66, castD: 96,
      title: 22, titleW: 700, sub: 15, cap: 12, cap2: 11,
      btnH: 50, btnPad: 28, btnFont: 17, round: 50, logoW: 300, logoH: 110, descW: 480,
      panelR: 22, rowR: 12, focusScale: 1, dur: 220, dot: 7 },
    tv: { base: 22.81, margin: 80, gutter: 40, rowGap: 56, cardW: 380, cwW: 410, cardR: 18, epW: 400, epChin: 100, castD: 150,
      title: 38, titleW: 700, sub: 25, cap: 23, cap2: 21,
      btnH: 64, btnPad: 40, btnFont: 29, round: 64, logoW: 560, logoH: 200, descW: 760,
      panelR: 32, rowR: 20, focusScale: 1.09, dur: 220, dot: 9 }
  };
  var M = 'ipad', L = false, k = 1;
  function px(n) { return (Math.round(n * k * 10) / 10) + 'px'; }

  // ---------- small caches: memory + a capped Lampa.Storage object ----------
  function Cache(name, max) {
    var mem = {}, timer = 0;
    try { mem = objOf(Lampa.Storage.get(name, '{}')); } catch (e) {}
    return {
      get: function (key) {
        var v = mem[key];
        // an empty answer ('' = no logo found) is only trusted for a day: TMDB gets logos later, a request may have failed
        if (v === '' && mem['~' + key] && Date.now() - mem['~' + key] > 864e5) { delete mem[key]; delete mem['~' + key]; return undefined; }
        if (v === '' && !mem['~' + key]) { delete mem[key]; return undefined; }
        return v;
      },
      set: function (key, v) {
        mem[key] = v;
        if (v === '') mem['~' + key] = Date.now(); else delete mem['~' + key];
        if (timer) return;
        timer = setTimeout(function () {
          timer = 0;
          var keys = Object.keys(mem);
          if (keys.length > max) keys.slice(0, keys.length - max).forEach(function (x) { delete mem[x]; });
          try { Lampa.Storage.set(name, mem, true); } catch (e) {}
        }, 4000);
      }
    };
  }
  // memory only: the oldest entry goes when the cap is passed
  function MemCache(max) {
    var mem = {};
    return {
      get: function (key) { return mem[key]; },
      set: function (key, v) { var keys = Object.keys(mem); if (keys.length > max) delete mem[keys[0]]; mem[key] = v; }
    };
  }
  var logos;   // made on first use (Lampa.Storage is ready by then; a banner may come before start())
  function logoCache() { return logos || (logos = Cache('stv_logos', 400)); }
  var tints = MemCache(60), seasonCache = MemCache(30);

  // ---------- TMDB through Lampa (the user's proxy, Lampa's key) ----------
  // a request object per call: Lampa.Reguest keeps every call it made until clear()
  // lang: a fixed language (episode titles in English / the original), else Lampa's TMDB language
  // Lampa's TMDB language, else the interface's
  function tmdbLang() { var l = ''; try { l = Lampa.Storage.field('tmdb_lang') || ''; } catch (e) {} return String(l || uiLang()); }
  function tmdb(path, ok, fail, lang) {
    try {
      var url = Lampa.TMDB.api(path + (path.indexOf('?') < 0 ? '?' : '&') + 'api_key=' + Lampa.TMDB.key() + '&language=' + (lang || tmdbLang()));
      new Lampa.Reguest().silent(url, ok, function () { if (fail) fail(); });
    } catch (e) { if (fail) fail(); }
  }
  // TMDB keeps some logos as SVG (e.g. Dark Machine): an <img> of that is tiny or blank on iOS, and sizes do
  // not apply to it. TMDB serves the same file rasterised when the extension is .png.
  function img(path, size) { if (path && /\.svg$/i.test(path)) path = path.replace(/\.svg$/i, '.png'); return path ? Lampa.TMDB.image('t/p/' + size + path) : ''; }
  // the TMDB size for a picture shown cssW wide: its real pixels (× the screen's density: iPad, phones,
  // 4K TVs) and the setting (economy ¾, maximum 1½); the smallest size that is at least ~90% of that.
  // Beyond the largest size (backdrops): «original» (1920+ px files) for maximum, and for a dense
  // screen that needs nearly twice the largest (a 4K TV, an iPad's full-width banner); else the largest.
  // Stills never take «original»: rows of 4K episode stills froze iPads (w780 at most)
  // (w500 is not in TMDB's list for backdrops and stills, but served for them: Lampa takes it for its
  // «collection» cards. Without it a TV's 410 px wide card took w780: 2.4× the pixels to decode and to keep)
  var TMDB_W = { poster: [154, 185, 342, 500, 780], backdrop: [300, 500, 780, 1280], still: [185, 300, 500, 780], logo: [92, 154, 185, 300, 500] };
  // The poster selector in Interface is explicit. Keep it authoritative for
  // every portrait asset, while backdrops and stills stay responsive.
  function movilyPosterSize() {
    try {
      var value = Lampa.Storage.get('appletv_agnative_poster_quality', 'w500') || 'w500';
      return ['w185', 'w342', 'w500', 'w780', 'original'].indexOf(value) >= 0 ? value : 'w500';
    } catch (e) { return 'w500'; }
  }
  function movilyBackdropSize() {
    try {
      var value = Lampa.Storage.get('appletv_agnative_backdrop_quality', 'w780') || 'w780';
      return ['w300', 'w500', 'w780', 'w1280', 'original'].indexOf(value) >= 0 ? value : 'w780';
    } catch (e) { return 'w780'; }
  }
  function tmdbSize(kind, cssW) {
    if (kind === 'poster') return movilyPosterSize();
    if (kind === 'backdrop') return movilyBackdropSize();
    var q = opt(K.img), list = TMDB_W[kind] || TMDB_W.poster;
    var need = (cssW || 0) * (window.devicePixelRatio || 1) * (q === 'eco' ? 0.75 : q === 'max' ? 1.5 : 1) * 0.9;
    for (var i = 0; i < list.length; i++) if (list[i] >= need) return 'w' + list[i];
    var top = list[list.length - 1];
    return kind === 'backdrop' && (q === 'max' || need >= top * 1.8) ? 'original' : 'w' + top;
  }
  // a Lampa card's picture URL with the size changed (only TMDB's /t/p/wNNN/ paths)
  function resized(url, size) { return String(url || '').replace(/\/t\/p\/w\d+\//, '/t/p/' + size + '/'); }
  // the widths the theme draws things at (px of this screen)
  // posters: so many across the screen (Apple's «See All»: phones 3, iPad 6, TVs 7), between the side margins
  function cols() { return M === 'tv' ? 7 : 6; }
  function posterCalc(t, n) { return 'calc((100vw - ' + px(2 * t.margin - t.gutter) + ') / ' + n + ' - ' + px(t.gutter) + ')'; }
  function posterCssW() { var t = T[M], n = window.innerWidth < 600 ? 3 : cols(); return (window.innerWidth - (2 * t.margin - t.gutter) * k) / n - t.gutter * k; }
  function logoLangs() {
    var l = opt(K.logo_lang);
    if (!l || l === 'ui') l = uiLang();
    var out = [l];
    if (l !== 'en') out.push('en');
    return out;
  }
  // the logo for a title: interface language -> English -> no language; '' = none (text is shown)
  function pickLogo(list) {
    if (!list || !list.length) return '';
    var langs = logoLangs(), i, j;
    for (i = 0; i < langs.length; i++) for (j = 0; j < list.length; j++) if (list[j].iso_639_1 === langs[i]) return list[j].file_path;
    for (j = 0; j < list.length; j++) if (!list[j].iso_639_1) return list[j].file_path;
    // anime: TMDB often has the logo only in Japanese, Chinese or Korean — better that than bare text
    var best = null;
    for (j = 0; j < list.length; j++) if (list[j].file_path && (!best || (list[j].vote_average || 0) > (best.vote_average || 0))) best = list[j];
    return best ? best.file_path : '';
  }
  function kindOf(m) { return m.name || m.original_name || m.first_air_date || m.number_of_seasons || m.media_type === 'tv' ? 'tv' : 'movie'; }
  // a phone held upright: Apple uses the vertical key art there (a 16:9 frame leaves a thin slice)
  function portrait() { return window.innerHeight > window.innerWidth * 1.15; }
  // the vertical art without the title printed on it (the logo goes over it), when TMDB has one
  function cleanPoster(m) {
    var list = (m.images && m.images.posters) || [], best = null;
    list.forEach(function (p) { if (!p.iso_639_1 && (!best || (p.vote_average || 0) > (best.vote_average || 0))) best = p; });
    return best ? best.file_path : m.poster_path;
  }
  function kindLabel(m) { return tr(kindOf(m) === 'tv' ? 'serial' : 'movie'); }
  function yearOf(m) { return String(m.release_date || m.first_air_date || '').slice(0, 4); }
  function runtimeText(min) {
    min = parseInt(min, 10) || 0;
    if (!min) return '';
    return min >= 60 ? tr('hm', Math.floor(min / 60), min % 60) : tr('min', min);
  }
  function logoKey(m, langs) { return kindOf(m) + m.id + ':' + (langs || logoLangs())[0]; }
  var logoWait = {};
  // a card from another source (Kodik, AnimeGO, JutSu…) has no TMDB id of its own: find the title in TMDB once
  var idWait = {};
  function tmdbIdOf(m, cb) {
    if (m.source === 'tmdb' || m.source === 'cub') return cb(m.id, kindOf(m));
    var names = [m.original_title, m.original_name, m.title, m.name].filter(function (x, i, a) { return x && a.indexOf(x) === i; });
    var key = 'q:' + (names[0] || '') + ':' + yearOf(m);
    var have = logoCache().get(key);
    if (have !== undefined) return cb(have ? have.id : 0, have ? have.kind : '');
    if (idWait[key]) { idWait[key].push(cb); return; }
    idWait[key] = [cb];
    function done(r) {
      logoCache().set(key, r || '');
      var w = idWait[key]; delete idWait[key];
      w.forEach(function (f) { f(r ? r.id : 0, r ? r.kind : ''); });
    }
    var kinds = kindOf(m) === 'tv' ? ['tv', 'movie'] : ['movie', 'tv'], ni = 0, ki = 0, y = yearOf(m);
    (function next() {
      if (ni >= names.length) return done(null);
      var kind = kinds[ki];
      tmdb('search/' + kind + '?query=' + encodeURIComponent(names[ni]) + '&include_adult=false', function (j) {
        var list = (j && j.results) || [], hit = null, i;
        for (i = 0; i < list.length && !hit; i++) {
          var yr = String(list[i].first_air_date || list[i].release_date || '').slice(0, 4);
          if (!y || !yr || Math.abs(parseInt(yr, 10) - parseInt(y, 10)) <= 1) hit = list[i];
        }
        if (hit) return done({ id: hit.id, kind: kind });
        if (++ki >= kinds.length) { ki = 0; ni++; }
        next();
      }, function () { if (++ki >= kinds.length) { ki = 0; ni++; } next(); });
    })();
  }
  function getLogo(m, cb) {
    if (!m) return cb('');
    var own = m.id && (!m.source || m.source === 'tmdb' || m.source === 'cub');
    if (!own && !(m.title || m.name || m.original_title || m.original_name)) return cb('');
    var langs = logoLangs(), key = own ? logoKey(m, langs) : 'x:' + (m.original_title || m.original_name || m.title || m.name) + ':' + yearOf(m) + ':' + langs[0], have = logoCache().get(key);
    if (have !== undefined) return cb(have);
    if (own && m.images && m.images.logos) { var p = pickLogo(m.images.logos); if (p) { logoCache().set(key, p); return cb(p); } }
    if (logoWait[key]) { logoWait[key].push(cb); return; }
    logoWait[key] = [cb];
    function finish(p) { logoCache().set(key, p || ''); var w = logoWait[key]; delete logoWait[key]; w.forEach(function (f) { f(p || ''); }); }
    function load(id, kind) {
      if (!id) return finish('');
      // 'ja' is asked too: anime logos often exist only in Japanese
      tmdb(kind + '/' + id + '/images?include_image_language=' + langs.join(',') + ',ja,null', function (j) { finish(pickLogo(j && j.logos)); }, function () { finish(''); });
    }
    if (own) load(m.id, kindOf(m)); else tmdbIdOf(m, load);
  }
  // the text title's size class: long names (anime) get a smaller font, see the CSS of the card and the banner
  function titleLen(el, text) {
    var n = String(text || '').length;
    el.classList.remove('stv-tl-long', 'stv-tl-xlong');
    if (n > 50) el.classList.add('stv-tl-xlong'); else if (n > 26) el.classList.add('stv-tl-long');
  }
  function textTitle(m) {
    if (!m) return '';
    var choices = [m.title, m.name, m.original_title, m.original_name];
    for (var i = 0; i < choices.length; i++) {
      var value = String(choices[i] || '').trim();
      if (value) return value;
    }
    return '';
  }
  function appendTextLogo(box, m) {
    if (box.textContent.trim()) return;
    var fallback = document.createElement('span');
    fallback.className = 'stv-text-logo';
    fallback.textContent = textTitle(m);
    if (fallback.textContent) box.appendChild(fallback);
  }
  // a logo picture; until it loads (or without one) the title text stays — no empty box, no "□□□".
  // wanted(): whether the box still wants it; without it, whether the box is on the page — a box filled
  // before it is put on the page (the banner from cached data) must pass wanted, or it keeps its text
  function logoInto(box, m, size, cls, mark, wanted, posterFallback, logoLoaded) {
    cls = cls || 'stv-logo';
    // Reserve the final logo/title geometry before the remote logo arrives.
    // Without this class the title is first rendered as a large text block and
    // then changes to the compact logo layout, shifting the whole page.
    box.classList.add('stv-logo-pending');
    getLogo(m, function (p) {
      // (two asks in flight for one box — a slide shown, left and shown again — one picture)
      if (!p || (wanted ? !wanted() : !inDoc(box)) || box.querySelector('img.' + cls)) {
        box.classList.remove('stv-logo-pending');
        if (!p && !(wanted && !wanted())) {
          var fromPoster = posterFallback && posterFallback();
          if (!fromPoster) appendTextLogo(box, m);
        }
        return;
      }
      var im = new Image();
      im.className = cls;
      im.alt = '';
      im.onload = function () {
        var target = mark || box;
        target.classList.add('stv-has-logo');
        target.classList.remove('stv-logo-pending');
        if (logoLoaded && !(wanted && !wanted())) logoLoaded(im);
      };
      im.onerror = function () {
        box.classList.remove('stv-logo-pending');
        if (im.parentNode) im.parentNode.removeChild(im);
        if (!(wanted ? !wanted() : !inDoc(box))) {
          var fromPoster = posterFallback && posterFallback();
          if (!fromPoster) appendTextLogo(box, m);
        }
      };
      im.src = img(p, size);
      box.appendChild(im);
    });
  }

  // ---------- colour from the backdrop: a 32×18 canvas once per picture, kept in memory ----------
  function tintOf(path, cb) {
    if (!path || !opt(K.tint)) return cb(null);
    var have = tints.get(path);
    if (have !== undefined) return cb(have);
    var im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = function () {
      try {
        var c = document.createElement('canvas'); c.width = 32; c.height = 18;
        var x = c.getContext('2d'); x.drawImage(im, 0, 0, 32, 18);
        var d = x.getImageData(0, 0, 32, 18).data, r = 0, g = 0, b = 0, n = 0;
        for (var i = 0; i < d.length; i += 4) {
          var mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]);
          var w = 1 + (mx - mn) / 32;   // colourful pixels count more than grey ones
          if (mx < 20) w = 0.2;
          r += d[i] * w; g += d[i + 1] * w; b += d[i + 2] * w; n += w;
        }
        var col = [Math.round(r / n), Math.round(g / n), Math.round(b / n)];
        tints.set(path, col);
        cb(col);
      } catch (e) { tints.set(path, null); cb(null); }   // a tainted canvas: same answer next time
    };
    im.onerror = function () { cb(null); };
    im.src = img(path, 'w300');
  }
  // the page colour: the picture's colour, very dark (Apple keeps the art for colour)
  function deep(col, f) { return 'rgb(' + col.map(function (v) { return Math.round(v * f); }).join(',') + ')'; }
  function deepA(col, f, a) { return 'rgba(' + col.map(function (v) { return Math.round(v * f); }).join(',') + ',' + a + ')'; }

  // ---------- CSS ----------
  var FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "Snack Inter", "Helvetica Neue", Roboto, Arial, sans-serif';
  // The theme's Inter (Cyrillic and Latin subsets) from <the script's folder>/snack_tv/. A host without that
  // folder (the hub, a copy of the script alone) would answer 404 on every start: with the FontFace API the
  // faces are dropped when they fail (the system font stays) and the folder is not asked again for a day.
  // The faces join document.fonts at once, as @font-face would (no later swap than before on our server).
  // Old TV browsers without the API: plain @font-face (the font is asked for on every start there)
  var FONT_FILES = [['inter-cyr', 'U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116'],
    ['inter-lat', 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD']];
  var FONT_MISS = 'stv_font_miss', fontsAsked = false;
  function fontFace() {
    var base = scriptBase();
    if (!base) return '';
    if (window.FontFace && document.fonts && document.fonts.add) { loadFonts(base); return ''; }
    return FONT_FILES.map(function (f) {
      return '@font-face{font-family:"Snack Inter";font-style:normal;font-weight:400 700;font-display:swap;src:url(' + base + 'snack_tv/' + f[0] + '.woff2) format("woff2");unicode-range:' + f[1] + '}';
    }).join('');
  }
  function loadFonts(base) {
    if (fontsAsked) return;
    fontsAsked = true;
    try { var miss = objOf(Lampa.Storage.get(FONT_MISS, '{}')); if (miss.b === base && Date.now() - miss.t < 864e5) return; } catch (e) {}
    FONT_FILES.forEach(function (f) { addFace(base, f, '400 700'); });
  }
  // one file as a face. Older engines (Chrome 53–61, old Safari) do not take a weight range: the face
  // fails to parse (a throw, status «error» or a SyntaxError from load) - then again as plain 400 (bold
  // drawn from it, as their CSS path does). Only a file that did not come (the network) is remembered
  function addFace(base, f, weight) {
    var again = function () { if (weight !== '400') addFace(base, f, '400'); };
    var face;
    try {
      face = new FontFace('Snack Inter', 'url(' + base + 'snack_tv/' + f[0] + '.woff2) format("woff2")',
        { style: 'normal', weight: weight, display: 'swap', unicodeRange: f[1] });
    } catch (e) { again(); return; }
    if (face.status === 'error') { again(); return; }
    try { document.fonts.add(face); } catch (e) { again(); return; }
    face.load().then(null, function (err) {
      try { document.fonts['delete'](face); } catch (e) {}
      if (err && err.name === 'SyntaxError') { again(); return; }
      try { Lampa.Storage.set(FONT_MISS, { b: base, t: Date.now() }, true); } catch (e) {}
    });
  }
  var BASE = '';
  function scriptBase() {
    if (BASE) return BASE;
    try {
      var s = document.currentScript && document.currentScript.src;
      if (!s) { var list = document.getElementsByTagName('script'); for (var i = 0; i < list.length; i++) if (/snack_tv\.js/.test(list[i].src)) s = list[i].src; }
      if (s) BASE = s.replace(/[^\/]*$/, '');
    } catch (e) {}
    return BASE;
  }
  scriptBase();

  var PHONE = '@media screen and (max-width:599px){';
  // a size in px for the look: (tvOS value, iPad value)
  function tp(tvN, padN) { return px(M === 'tv' ? tvN : padN); }
  // the values every part of the sheet shares
  function cssCtx() {
    var t = T[M], B = 'body.stv', G = L ? 'rgba(52,52,58,.92)' : 'rgba(40,40,46,.55)', ease = 'cubic-bezier(.2,.8,.2,1)', tv = M === 'tv';
    var blur = L ? '' : '-webkit-backdrop-filter:blur(30px) saturate(180%);backdrop-filter:blur(30px) saturate(180%);';
    return { t: t, B: B, G: G, ease: ease, tv: tv, PAGE: tv ? '#101014' : '#000', hH: window.innerHeight, F: B + ' .stv-full',
      glass: 'background:' + G + ';' + blur + (L ? '' : 'box-shadow:inset 0 1px 0 rgba(255,255,255,.16),inset 0 0 0 1px rgba(255,255,255,.07);'),
      MOVE: 'transition:transform ' + t.dur + 'ms ' + ease };
  }
  // the theme's whole stylesheet, part by part (the order of the parts is the cascade order)
  function css() {
    var c = cssCtx();
    return [fontFace(), cssBase(c), cssFull(c), cssEpisodes(c), cssAutopilot(c), cssRows(c), cssHero(c), cssPanels(c), cssSearch(c), cssPosters(c), cssPerson(c), cssSchedule(c), cssTorrents(c), cssBars(c)].join('\n');
  }
  // ---- the page: font, colour, header, what is hidden by default
  function cssBase(c) {
    var t = c.t, B = c.B, glass = c.glass, PAGE = c.PAGE, r = [];
    // ---- base: font, black, no Lampa accents
    r.push(B + '{font-family:' + FONT + ';-webkit-font-smoothing:antialiased}');
    r.push(B + ' .background{display:none}');
    // ---- header (Apple TV has no clock, date or tray icons)
    r.push(B + '.stv-head .head__time,' + B + '.stv-head .notice--icon,' + B + '.stv-head .full--screen,' + B + '.stv-head .open--broadcast,' +
      B + '.stv-head .head__markers,' + B + '.stv-head .head__logo-icon{display:none!important}');
    // the menu button where Lampa shows it (touch, mouse), even when a site's own CSS hides it for its logo
    // (siaivo: .head__menu-icon{display:none!important}), the logo being hidden here
    r.push(B + '.true--mobile .head__menu-icon,' + B + '.mouse--controll:not(.true--mobile) .head__menu-icon{display:block!important}');
    r.push(B + ' .head__title{font-weight:700;letter-spacing:-.01em}');
    r.push(B + ' .head,' + B + ' .head__body{background:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;box-shadow:none!important}');
    // the header floats over the page (Apple's bars do): Lampa measures it as 0 high, pages start at the
    // top; screens without a picture at the top get the header's height as an inset of their scroll
    var headH = Math.round(4 * t.base * k);
    // only on Home and the card (their picture runs under it); every other page keeps Lampa's layout
    var FH = B + '.stv-float-head';
    r.push(FH + ' .head{height:0;overflow:visible}');
    r.push(B + ' .head:before{content:"";position:absolute;left:0;right:0;top:0;height:' + Math.round(headH * 1.3) + 'px;z-index:-1;pointer-events:none;background:linear-gradient(to bottom,rgba(0,0,0,.6),rgba(0,0,0,0))}');
    r.push(FH + ' .wrap__content{padding-top:0}');
    // Home and the card: their picture runs under the floating header, no inset of Lampa's
    r.push(B + ' .activity.stv-home .scroll:not(.scroll--horizontal) > .scroll__content,' + B + ' .activity.stv-full .scroll:not(.scroll--horizontal) > .scroll__content,' + B + ' .activity.stv-apv .scroll:not(.scroll--horizontal) > .scroll__content{padding-top:0}');
    r.push(B + ':not(.stv-float-head) .head:before{display:none}');
    r.push(B + '.stv-head .head__title{display:none}');
    r.push(B + ' .head__actions{margin-left:auto}');
    // one page colour: Apple black on iPad, tvOS 26's near-black on TVs
    r.push(B + ',' + B + ' .wrap,' + B + ' .wrap__content,' + B + ' .activitys,' + B + ' .activity,' + B + ' .activity__body{background-color:' + PAGE + '}');
    r.push(B + ' .head__action{border-radius:50%;' + glass + 'color:#fff}');
    r.push(B + ' .head__action.focus{background:#fff;color:#000}');
    // ---- hidden by default (each comes back in the settings)
    r.push(B + '.stv-react .full-start-new__reactions,' + B + '.stv-react .button--reaction{display:none!important}');
    r.push(B + '.stv-tech .card__quality,' + B + '.stv-tech .full-start__status,' + B + '.stv-tech .card__type{display:none!important}');
    return r.join('\n');
  }
  // ---- the full card: backdrop, logo, meta line, buttons, cast, «About»
  function cssFull(c) {
    var t = c.t, B = c.B, G = c.G, glass = c.glass, ease = c.ease, tv = c.tv, hH = c.hH, MOVE = c.MOVE, F = c.F, r = [];
    r.push(F + '{background:#000;background:var(--stv-bg,#000)}');
    // the backdrop: full bleed, under the header, fading into the page at the bottom and the left
    r.push(F + ' .full-start__background{left:0;top:0;width:100%;height:100%;-webkit-mask-image:none;mask-image:none;object-fit:cover;' +
      'transition:opacity .5s;position:absolute;z-index:-1}');
    r.push(F + ' .full-start__background.loaded{opacity:1}');
    // the vertical art whole, across the width at the top (Apple's iPhone page), not stretched to the
    // screen's height and cut at the sides
    r.push(F + ' .stv-own-bg--poster{object-position:50% 0;height:auto!important;max-height:100%}');
    r.push(F + ' .alc-trailer-bg,' + F + ' .alc-trailer-bg iframe,' + B + ' .stv-hero .alc-trailer-bg iframe{pointer-events:none!important}');
    r.push(F + ' .full-start__background.dim{opacity:.35}');
    r.push(F + ' .stv-scrim{position:absolute;left:0;top:0;width:100%;height:100%;z-index:-1;pointer-events:none;' +
      'background:linear-gradient(to top,#000 0%,rgba(0,0,0,.6) ' + (tv ? 30 : 26) + '%,rgba(0,0,0,0) ' + (tv ? 62 : 58) + '%),linear-gradient(to right,rgba(0,0,0,.6) 0%,rgba(0,0,0,0) ' + (tv ? 55 : 62) + '%);' +
      'background:linear-gradient(to top,var(--stv-bg,#000) 0%,var(--stv-bg-a6,rgba(0,0,0,.6)) ' + (tv ? 30 : 26) + '%,rgba(0,0,0,0) ' + (tv ? 62 : 58) + '%),' +
      'linear-gradient(to right,var(--stv-bg-a6,rgba(0,0,0,.6)) 0%,rgba(0,0,0,0) ' + (tv ? 55 : 62) + '%)}');
    // under the title, the text and the buttons (bottom left): one more shade, so the description
    // stays readable over a light or busy backdrop (Apple darkens the same corner)
    r.push(F + ' .stv-scrim:after{content:"";position:absolute;left:0;top:0;width:100%;height:100%;' +
      'background:radial-gradient(ellipse 90% 85% at 0% 70%,rgba(0,0,0,.6) 0%,rgba(0,0,0,.6) 50%,rgba(0,0,0,0) 100%);' +
      'background:radial-gradient(ellipse 90% 85% at 0% 70%,var(--stv-bg-a6,rgba(0,0,0,.6)) 0%,var(--stv-bg-a6,rgba(0,0,0,.6)) 50%,rgba(0,0,0,0) 100%)}');
    // no poster; the info block sits at the bottom left of the first screen
    r.push(F + ' .full-start-new__left{display:none}');
    r.push(F + ' .full-start-new__right{margin:0!important;padding:0!important;border-radius:0!important;background:none!important;overflow:visible!important;' +
      '-webkit-backdrop-filter:none!important;backdrop-filter:none!important;box-shadow:none!important}');
    r.push(F + ' .full-start-new{padding:0 ' + px(t.margin) + ' ' + tp(36, 28) + '}');
    r.push(F + ' .full-start-new__body{min-height:' + Math.round(hH * (tv ? 0.72 : 0.62)) + 'px;display:flex;align-items:flex-end}');
    // phones in landscape (390 high): the logo + text + buttons outgrow the body and the logo went under the header
    if (!tv) r.push(F + ' .full-start-new__body{box-sizing:border-box;padding-top:' + px(64) + '}');
    r.push(F + ' .full-start-new__right{width:100%;max-width:none;padding:0}');
    r.push(F + ' .full-start-new__head,' + F + ' .full-start-new__details,' + F + ' .full-start-new__tagline{display:none}');
    // title: the logo art; the text only until (or without) it
    r.push(F + ' .full-start-new__title{font-size:' + tp(76, 40) + ';line-height:1.05;font-weight:800;letter-spacing:-.02em;margin:0 0 ' + tp(18, 12) + ';' +
      'max-width:' + px(t.descW + 100) + ';overflow-wrap:anywhere;display:block;max-height:none;overflow:visible;-webkit-line-clamp:unset}');
    r.push(F + ' .full-start-new__title .stv-text-logo{position:static;display:block;max-width:100%;font-size:1em;font-weight:800;line-height:1.05;letter-spacing:-.02em;color:#fff;text-shadow:0 1px 8px rgba(0,0,0,.6);overflow-wrap:anywhere;text-align:left}');
    // a long name without a logo (anime): smaller and at most 3 lines, else it pushed the buttons off the screen
    r.push(F + ' .full-start-new__title.stv-tl-long{font-size:' + tp(54, 30) + '}' + F + ' .full-start-new__title.stv-tl-xlong{font-size:' + tp(42, 24) + '}');
    r.push(F + ' .full-start-new__title:not(.stv-has-logo){display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden}');
    r.push(F + ' .mvt-row-sound-pending{display:none!important}');
    r.push(F + ' .button--movily-sound .mvt-row-sound-off{display:none}' + F + ' .button--movily-sound.mvt-row-sound-muted .mvt-row-sound-on{display:none}' + F + ' .button--movily-sound.mvt-row-sound-muted .mvt-row-sound-off{display:inline-block}');
    r.push(F + ' .full-start-new__title.stv-has-logo{font-size:0;line-height:0;color:transparent}');
    r.push(F + ' .full-start-new__title .stv-logo{display:block;max-width:' + px(t.logoW) + ';max-height:' + px(t.logoH) + ';width:auto;height:auto;' +
      'object-fit:contain;object-position:left bottom;opacity:0;transition:opacity .35s}');
    r.push(F + ' .full-start-new__title.stv-has-logo .stv-logo{opacity:1}');
    r.push(F + ' .full-start-new__title:not(.stv-has-logo) .stv-logo{position:absolute;width:1px;height:1px}');
    // meta line, badges, description
    r.push(F + ' .stv-meta,' + F + ' .stv-desc{text-shadow:0 1px 2px rgba(0,0,0,.45),0 0 18px rgba(0,0,0,.35)}');
    r.push(F + ' .stv-meta{font-size:' + px(t.sub) + ';color:rgba(235,235,245,.85);font-weight:500;margin-bottom:' + tp(12, 8) + ';display:flex;flex-wrap:wrap;align-items:center}');
    r.push(F + ' .stv-meta > span + span:before{content:"·";margin:0 .4em;opacity:.8}');
    r.push(F + ' .stv-badge{display:inline-block;border:1px solid rgba(255,255,255,.55);border-radius:.25em;padding:0 .3em;font-size:.82em;line-height:1.35;font-weight:600}');
    r.push(F + ' .stv-meta > span.stv-ua:before,' + F + ' .stv-meta > span.stv-nodot:before{content:"";margin:0 .25em}');
    r.push(F + ' .stv-ua .stv-badge{border-color:#ffd500;color:#ffd500}');
    r.push(F + ' .stv-meta .full-start-new__rate-line{display:inline-flex;align-items:center;margin:0;padding:0;font-size:1em;flex-wrap:nowrap}');
    r.push(F + ' .stv-meta .full-start-new__rate-line:before{content:"·";margin:0 .4em;opacity:.8}');
    r.push(F + ' .stv-meta .full-start__rate{display:inline-flex;align-items:baseline;margin:0 .55em 0 0;padding:0;border:0;background:none;font-size:1em;font-weight:600;color:#fff}');
    r.push(F + ' .stv-meta .full-start__rate > div{font-size:1em!important;margin:0;padding:0;line-height:1.2}');
    r.push(F + ' .stv-meta .full-start__rate > div + div{margin-left:.3em;font-weight:500;color:rgba(235,235,245,.6);font-size:.8em!important}');
    r.push(F + ' .stv-meta .full-start__rate.hide{display:none}');
    r.push(F + ' .full-start-new__rate-line .source--name{opacity:.7}');
    r.push(F + ' .full-start-new__rate-line .full-start__pg{display:none}');
    r.push(F + ' .stv-desc{font-size:' + tp(25, 15) + ';line-height:1.38;color:rgba(235,235,245,.9);max-width:' + px(t.descW) + ';margin-bottom:' + tp(26, 18) + '}');
    r.push(F + ' .stv-desc__text{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden}');
    r.push(F + ' .stv-desc.open .stv-desc__text{-webkit-line-clamp:unset;display:block}');
    r.push(F + ' .stv-desc__more{display:inline-block;margin-top:.25em;font-weight:700;color:#fff;text-transform:uppercase;font-size:.8em;letter-spacing:.04em}');
    r.push(F + ' .stv-desc:not(.long) .stv-desc__more{display:none}');
    // buttons: the white capsule (Autopilot / play) + round glass buttons
    var BTN = F + ' .full-start-new__buttons';
    r.push(BTN + '{display:flex;flex-wrap:nowrap;align-items:center;justify-content:center;width:100%;margin:0 auto;padding-bottom:' + px(8) + '}');
    // what the row leaves out is in «⋯» (see markButtons)
    r.push(BTN + ' > .full-start__button.stv-more{display:none!important}');
    r.push(BTN + ' > .full-start__button.button--play{display:none!important}');
    r.push(BTN + ' > .full-start__button{position:relative;width:' + px(t.round) + ';height:' + px(t.round) + ';min-width:0;padding:0;margin:0 ' + tp(22, 28) + ' ' + tp(10, 6) + ' 0;' +
      'border-radius:50%;justify-content:center;font-size:' + px(t.btnFont) + ';color:#fff;' + glass +
      MOVE + ',background-color .15s,color .15s}');
    r.push(BTN + ' > .full-start__button > svg{width:' + px(t.round * 0.42) + ';height:' + px(t.round * 0.42) + '}');
    // no labels under the round buttons: TVs show the focused one's name under it (as wide as it needs),
    // touch shows it on a long press (.stv-tip)
    r.push(BTN + ' > .full-start__button > span{position:absolute;top:100%;left:50%;transform:translateX(-50%);margin:' + px(6) + ' 0 0;font-size:' + px(t.cap2) + ';' +
      'line-height:1.15;color:rgba(235,235,245,.7);font-weight:500;text-align:center;white-space:nowrap;max-width:none;overflow:visible;' + (tv ? 'display:block!important}' : 'display:none!important}'));
    r.push(BTN + ' > .full-start__button > span:empty{display:none!important}');
    if (!tv) {
      r.push(B + ' .stv-tip{position:fixed;left:0;top:0;z-index:1000;padding:' + px(6) + ' ' + px(11) + ';border-radius:' + px(9) + ';background:rgba(44,44,48,.97);color:#fff;font-size:' + px(t.cap + 1) + ';' +
        'font-weight:600;white-space:nowrap;pointer-events:none;opacity:0;transform:translateY(' + px(4) + ');transition:opacity .15s,transform .15s' + (L ? '' : ';box-shadow:0 6px 20px rgba(0,0,0,.45)') + '}');
      r.push(B + ' .stv-tip.on{opacity:1;transform:none}');
    }
    r.push(BTN + ' > .full-start__button.stv-primary{margin-right:0;width:auto;min-width:' + tp(300, 200) + ';height:' + px(t.btnH) + ';border-radius:' + px(t.btnH) + ';padding:0 ' + px(t.btnPad) + ';' +
      'background:#fff;color:#000;box-shadow:none;-webkit-backdrop-filter:none;backdrop-filter:none}');
    r.push(BTN + ' > .full-start__button.stv-primary > svg{width:' + px(t.btnFont * 1.05) + ';height:' + px(t.btnFont * 1.05) + '}');
    r.push(BTN + ' > .full-start__button.stv-primary > span{display:inline!important;position:static;transform:none;margin:0 0 0 ' + px(10) + ';font-size:' + px(t.btnFont) + ';font-weight:600;color:inherit;max-width:none;overflow:visible;white-space:nowrap;width:auto;min-width:0}');
    if (tv) {
      // tvOS: unfocused = dark glass, focused = white with black text, lifted; labels only for the focused one
      r.push(BTN + ' > .full-start__button.stv-primary{background:' + G + ';color:#fff}');
      r.push(BTN + ' > .full-start__button > span{opacity:0;transition:opacity .15s}');
      r.push(BTN + ' > .full-start__button.stv-primary > span{opacity:1}');
      r.push(BTN + ' > .full-start__button.focus{background:#fff;color:#000;transform:scale(1.06)' + (L ? '' : ';box-shadow:0 14px 30px rgba(0,0,0,.45)') + '}');
      r.push(BTN + ' > .full-start__button.focus > span{opacity:1;color:#fff}');
      r.push(BTN + ' > .full-start__button.stv-primary.focus > span{color:#000}');
    } else {
      r.push(BTN + ' > .full-start__button:active{transform:scale(.95)}');
    }
    // Autopilot's white button is the one to press: Lampa's own Play goes (setting «Скрыть стандартную кнопку»)
    r.push(B + '.stv-noplay .stv-full .full-start-new__buttons > .button--play:not(.stv-primary){display:none!important}');
    // cast: circles
    r.push(F + ' .full-person{width:' + px(t.castD + (tv ? 20 : 14)) + ';margin-right:' + tp(22, 12) + ';background:none;display:block;text-align:center}');
    r.push(F + ' .full-person__photo{width:' + px(t.castD) + ';height:' + px(t.castD) + ';border-radius:50%;margin:0 auto ' + tp(12, 8) + ';overflow:hidden;background:rgba(255,255,255,.1)}');
    r.push(F + ' .full-person__photo img{width:100%;height:100%;object-fit:cover}');
    r.push(F + ' .full-person__body{padding:0}');
    r.push(F + ' .full-person__name{font-size:' + px(t.cap + 1) + ';font-weight:600;line-height:1.25}');
    r.push(F + ' .full-person__role{font-size:' + px(t.cap2) + ';color:rgba(235,235,245,.55);margin-top:.2em}');
    if (tv) r.push(F + ' .full-person.focus .full-person__photo{transform:scale(1.09);box-shadow:0 0 0 ' + px(3) + ' #fff;transition:transform ' + t.dur + 'ms ' + ease + '}');
    // focus / hover: Lampa paints a white box with black text; ours has no box, so the text stays white
    // (the ring and the lift on the portrait show the focus)
    r.push(F + ' .full-person.focus,' + F + ' .full-person.hover{background:none;color:#fff}');
    if (!tv) r.push(F + ' .full-person:active .full-person__photo{transform:scale(.95)}');
    // "About" / information: plain text on the page, keys small and bold
    r.push(F + ' .full-descr{padding:0 ' + px(t.margin) + '}');
    // "About": the details only — the text itself is in the info block («ещё» opens it in full)
    r.push(B + ' .stv-full .full-descr__text{display:none}');
    r.push(B + ' .stv-full .full-descr__details{margin-top:0}');
    r.push(F + ' .full-descr__info-name{font-size:' + px(t.cap) + ';font-weight:700;color:#fff;text-transform:none}');
    r.push(F + ' .full-descr__info-body{font-size:' + px(t.cap) + ';color:rgba(235,235,245,.6)}');
    r.push(F + ' .full-descr__tags{display:none}');
    // a phone (Apple TV on iPhone): the art fills the top, a deep gradient of its own colour under the
    // text, everything centred; the description below the buttons
    // (last in the part: the general rules above must not override it)
    var bgc = 'var(--stv-bg,#000)', bga = 'var(--stv-bg-a6,rgba(0,0,0,.6))';
    r.push(PHONE + F + ' .stv-scrim{background:linear-gradient(to top,#000 0%,#000 44%,rgba(0,0,0,.8) 62%,rgba(0,0,0,0) 86%);' +
      'background:linear-gradient(to top,' + bgc + ' 0%,' + bgc + ' 44%,' + bga + ' 62%,rgba(0,0,0,0) 86%)}' +
      F + ' .stv-scrim:after{display:none}' +
      F + ' .full-start-new__body{min-height:' + Math.round(hH * 0.86) + 'px}' +
      F + ' .full-start-new__right{display:flex;flex-direction:column;align-items:center;text-align:center}' +
      F + ' .full-start-new__title{order:1;margin-left:auto;margin-right:auto;max-width:100%}' +
      F + ' .full-start-new__title .stv-logo{max-width:78vw;object-position:center bottom;margin:0 auto}' +
      F + ' .stv-meta{order:3;justify-content:center}' +
      // the white button across, the round ones in one even row under it
      F + ' .full-start-new__buttons{order:4;flex-wrap:wrap!important;justify-content:center;gap:' + px(12) + ';width:100%}' +
      F + ' .full-start-new__buttons > .full-start__button.stv-primary{flex:1 0 100%;max-width:100%;margin:' + px(6) + ' 0 ' + px(16) + '!important}' +
      F + ' .full-start-new__buttons > .full-start__button:not(.stv-primary){margin:0 0 ' + px(12) + '!important}' +
      F + ' .stv-desc{order:5;text-align:center;max-width:100%;margin-top:' + px(4) + '}' +
      F + ' .full-start-new__title,' + F + ' .stv-meta,' + F + ' .stv-desc{text-shadow:0 1px 10px rgba(0,0,0,.45)}' +
      '}');
    // everything centred in landscape too (phones and tablets turned sideways); TVs keep Apple TV's left layout
    if (!tv) {
      var LAND = '@media screen and (min-width:600px){';
      r.push(LAND +
        F + ' .stv-scrim{background:linear-gradient(to top,#000 0%,rgba(0,0,0,.7) 30%,rgba(0,0,0,0) 66%);' +
        'background:linear-gradient(to top,var(--stv-bg,#000) 0%,var(--stv-bg-a6,rgba(0,0,0,.7)) 30%,rgba(0,0,0,0) 66%)}' +
        F + ' .stv-scrim:after{display:none}' +
        F + ' .full-start-new__right{display:flex;flex-direction:column;align-items:center;text-align:center}' +
        F + ' .full-start-new__title{order:1;margin-left:auto;margin-right:auto;max-width:100%}' +
        F + ' .full-start-new__title .stv-logo{object-position:center bottom;margin:0 auto}' +
        F + ' .full-start-new__title .stv-text-logo{text-align:center}' +
        F + ' .stv-meta{order:3;justify-content:center}' +
        F + ' .full-start-new__buttons{order:4;justify-content:center}' +
        F + ' .stv-desc{order:5;text-align:center;margin-left:auto;margin-right:auto}' +
        '}');
    }
    return r.join('\n');
  }
  // ---- the episode card: one rounded card, the still (16:9) and a strip under it; the text sits at the
  // bottom, over the still's lower part. Under the text: the still blurred and darkened (iPad, phones),
  // a plain dark strip in the light mode (TVs: no blur). root: the card's class (the theme's .stv-ep,
  // Autopilot's .alc-ep: the same parts, root__img, root__info …)
  function cssEpCard(c, root) {
    var t = c.t, tv = c.tv, MOVE = c.MOVE, r = [];
    var EP = c.B + ' ' + root, STRIP = L ? '#1c1c21' : 'rgba(18,18,22,.5)';
    r.push(EP + '{position:relative;width:' + px(t.epW) + ';margin-right:' + px(t.gutter * (tv ? 0.6 : 0.8)) + ';padding-bottom:' + px(t.epChin) + ';flex-shrink:0;vertical-align:top;white-space:normal;' +
      'border-radius:' + px(t.cardR) + ';overflow:hidden;background:' + (L ? '#1c1c21' : 'rgba(255,255,255,.08)') + ';' + MOVE + '}');
    r.push(EP + '__img{position:relative;padding-bottom:56.25%;overflow:hidden;background:none}');
    r.push(EP + '__img img{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity .3s}');
    r.push(EP + ' img.loaded{opacity:1}');
    if (L) r.push(EP + '__img:after{content:"";position:absolute;left:0;right:0;bottom:0;height:60%;background:linear-gradient(to bottom,rgba(0,0,0,0),' + STRIP + ')}');
    else {
      // no seam: the sharp still dissolves (a mask, not a dark band) into its blurred copy, which is
      // laid out the same way and only runs on under the strip
      r.push(EP + '__img img{-webkit-mask-image:linear-gradient(to bottom,#000 35%,rgba(0,0,0,.6) 62%,rgba(0,0,0,0) 100%);mask-image:linear-gradient(to bottom,#000 35%,rgba(0,0,0,.6) 62%,rgba(0,0,0,0) 100%)}');
      r.push(EP + '__blur{position:absolute;left:0;top:0;width:100%;height:100%;overflow:hidden}');
      r.push(EP + '__blur img{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover;object-position:50% 100%;opacity:0;transform:scale(1.15);-webkit-filter:blur(' + px(18) + ') brightness(.55) saturate(1.2);filter:blur(' + px(18) + ') brightness(.55) saturate(1.2)}');
      r.push(EP + ' ' + root + '__blur img.loaded{opacity:1}');
      // a soft shade under the text over both
      r.push(EP + ':after{content:"";position:absolute;left:0;right:0;bottom:0;height:62%;pointer-events:none;background:linear-gradient(to bottom,rgba(0,0,0,0),rgba(0,0,0,.35))}');
      r.push(EP + '__info{z-index:1}');
    }
    r.push(EP + '__info{position:absolute;left:0;right:0;bottom:0;padding:0 ' + tp(18, 12) + ' ' + tp(16, 11) + ';text-shadow:0 1px 3px rgba(0,0,0,.35)}');
    r.push(EP + '__cap{font-size:' + px(t.cap2) + ';letter-spacing:.06em;color:rgba(235,235,245,.7);font-weight:600}');
    r.push(EP + '__name{font-size:' + tp(27, 15) + ';font-weight:600;line-height:1.25;margin-top:.1em;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:1;overflow:hidden}');
    r.push(EP + '__descr{font-size:' + px(t.cap) + ';line-height:1.3;color:rgba(235,235,245,.72);margin-top:.2em;height:2.6em;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}');
    r.push(EP + '__time{display:flex;align-items:center;font-size:' + px(t.cap2) + ';color:rgba(235,235,245,.6);margin-top:.35em}');
    r.push(EP + '__bar{flex:0 0 ' + tp(60, 36) + ';height:' + tp(6, 4) + ';border-radius:9px;background:rgba(255,255,255,.3);overflow:hidden;margin-right:' + tp(10, 7) + '}');
    r.push(EP + '__bar > div{height:100%;background:#fff;border-radius:9px}');
    r.push(EP + '__seen{position:absolute;right:' + px(8) + ';top:' + px(8) + ';width:' + tp(34, 22) + ';height:' + tp(34, 22) + ';border-radius:50%;background:rgba(0,0,0,.55);' +
      'color:#fff;font-size:' + tp(20, 13) + ';line-height:' + tp(34, 22) + ';text-align:center;font-weight:700}');
    r.push(EP + root + '--soon ' + root + '__img img{opacity:.5}');
    if (tv) {
      r.push(EP + '.focus{transform:scale(' + t.focusScale + ');box-shadow:0 0 0 ' + px(3) + ' rgba(255,255,255,.75)' + (L ? '' : ',0 22px 44px rgba(0,0,0,.55)') + '}');
    } else r.push(EP + ':active{transform:scale(.97)}');
    return r.join('\n');
  }
  // ---- the card's episode row and its season pull-down
  function cssEpisodes(c) {
    var t = c.t, glass = c.glass, ease = c.ease, tv = c.tv, F = c.F, r = [];
    // the episode card (the card's episode row, the schedule)
    r.push(cssEpCard(c, '.stv-ep'));
    // the season pull-down at the head of the episode row
    r.push(F + ' .stv-season-title{display:inline-flex!important;align-items:center;cursor:pointer;border-radius:' + px(12) + ';padding:' + px(2) + ' ' + px(8) + ';margin-left:-' + px(8) + ';transition:background-color .15s,color .15s;white-space:nowrap;flex-shrink:0}');
    r.push(F + ' .stv-season-chev{display:inline-block;flex:0 0 auto;width:.5em!important;height:.8em!important;margin-left:.35em;opacity:.75}');
    if (tv) r.push(F + ' .stv-season-title.focus{background:#fff;color:#000}');
    else r.push(F + ' .stv-season-title:active{background:rgba(255,255,255,.15)}');
    r.push(F + ' .stv-season{display:inline-flex;align-items:center;height:' + tp(56, 34) + ';padding:0 ' + tp(26, 16) + ';border-radius:' + px(40) + ';' + glass +
      'font-size:' + tp(27, 15) + ';font-weight:600;color:#fff;margin-right:' + px(t.gutter) + ';flex-shrink:0;vertical-align:top;transition:transform ' + t.dur + 'ms ' + ease + '}');
    r.push(F + ' .stv-season:after{content:"";width:.45em;height:.45em;border-right:2px solid currentColor;border-bottom:2px solid currentColor;transform:rotate(45deg);margin:-.25em 0 0 .55em}');
    if (tv) r.push(F + ' .stv-season.focus{background:#fff;color:#000;transform:scale(1.06)}');
    r.push(F + ' .stv-eprow .scroll__body{display:flex;align-items:flex-start}');
    r.push(F + ' .stv-eprow .card-more,' + F + ' .stv-eprow .full-episode{display:none!important}');
    return r.join('\n');
  }
  // ---- Autopilot's screen (alc_auto: the head, the voice chips, a row per season, the movie's voices);
  // its own sheet lays it out plainly, this is the Apple look over it
  function cssAutopilot(c) {
    var t = c.t, B = c.B, G = c.G, glass = c.glass, tv = c.tv, hH = c.hH, PAGE = c.PAGE, MOVE = c.MOVE, r = [];
    var A = B + ' .alc-ap', M = px(t.margin), FADE = ',background-color .15s,color .15s';
    r.push(cssEpCard(c, '.alc-ep'));
    if (!L) r.push(B + ' .alc-ep__blur{display:block}');   // Autopilot's sheet hides it; it loads only when shown
    // an episode the series' voice lacks: grey, with the voice that has it; one still loading: dim
    r.push(B + ' .alc-ep--other .alc-ep__img img.loaded,' + B + ' .alc-ep--none .alc-ep__img img.loaded{opacity:.42;-webkit-filter:grayscale(1);filter:grayscale(1)}');
    r.push(B + ' .alc-ep--other .alc-ep__blur,' + B + ' .alc-ep--none .alc-ep__blur{opacity:.45}');
    r.push(B + ' .alc-ep--other .alc-ep__info,' + B + ' .alc-ep--none .alc-ep__info{opacity:.6}' + B + ' .alc-ep--wait .alc-ep__info{opacity:.7}');
    r.push(B + ' .alc-ep__tag{left:' + tp(14, 9) + ';bottom:auto;top:' + tp(14, 9) + ';padding:' + tp(6, 3) + ' ' + tp(16, 10) + ';border-radius:' + px(40) + ';font-size:' + px(t.cap2) + ';' +
      'font-weight:600;color:#fff;background:' + G + '}');   // (solid: a blur behind each tag costs old TVs)
    if (!tv) r.push(B + ' .alc-ep.focus{box-shadow:none}');   // touch: no focus ring (a tap plays)
    // the page: the theme's colour and margins; rows run to the right edge, the focused card stays on the margin
    r.push(A + '{padding-bottom:' + tp(80, 40) + '}');
    r.push(A + '-season,' + A + '__chips{padding-left:0;padding-right:0}');
    r.push(A + '-season > .scroll,' + A + '__chips > .scroll{padding-left:' + M + ';padding-top:' + tp(14, 4) + ';padding-bottom:' + tp(26, 6) + '}');
    r.push(A + '-season__top{padding:0 ' + M + '}');
    // the head: the art darkened, fading into the page; the logo small, the white button, «⋯»
    // the head: the card's picture (from the very top, under the floating header), lower than the card's so the
    // voices / seasons show at once
    r.push(A + '__head{min-height:' + Math.round(hH * 0.6) + 'px;padding:' + tp(150, 90) + ' ' + M + ' ' + tp(30, 22) + '}');
    r.push(PHONE + A + '__head{min-height:' + Math.round(hH * 0.5) + 'px}}');
    r.push(A + '__art img{object-position:50% 15%}');
    r.push(A + '__art img.loaded{opacity:.62}');
    r.push(A + '__shade{background:linear-gradient(to top,' + PAGE + ' 0%,rgba(0,0,0,.5) 38%,rgba(0,0,0,0) 72%),linear-gradient(to right,rgba(0,0,0,.55) 0%,rgba(0,0,0,0) 60%)}');
    r.push(A + '__logo img{max-width:' + px(t.logoW * 0.62) + ';max-height:' + px(t.logoH * 0.62) + ';margin-bottom:' + tp(16, 10) + ';object-fit:contain;object-position:left bottom}');
    r.push(A + '__title{font-size:' + tp(56, 32) + ';font-weight:800;letter-spacing:-.02em}');
    r.push(A + '__meta{font-size:' + px(t.sub) + ';color:rgba(235,235,245,.72);font-weight:500;opacity:1;margin-bottom:' + tp(22, 14) + '}');
    r.push(A + '__play{height:' + px(t.btnH) + ';padding:0 ' + px(t.btnPad) + ';border-radius:' + px(t.btnH) + ';font-size:' + px(t.btnFont) + ';font-weight:600;box-sizing:border-box;' +
      MOVE + FADE + '}');
    r.push(A + '__play svg{width:' + px(t.btnFont * 1.05) + ';height:' + px(t.btnFont * 1.05) + ';margin-right:' + px(10) + '}');
    r.push(A + '__bar{left:' + px(t.btnPad) + ';right:' + px(t.btnPad) + ';bottom:' + tp(9, 6) + ';height:' + tp(5, 3) + '}');
    r.push(A + '__more{width:' + px(t.round) + ';height:' + px(t.round) + ';margin-left:' + tp(22, 16) + ';color:#fff;' + glass + MOVE + '}');
    r.push(A + '__more svg{width:' + px(t.round * 0.42) + ';height:' + px(t.round * 0.42) + '}');
    if (tv) {
      // tvOS: unfocused = dark glass, focused = white, lifted
      r.push(A + '__play{background:' + G + ';color:#fff}' + A + '__play .alc-ap__bar{background:rgba(255,255,255,.25)}' + A + '__play .alc-ap__bar div{background:#fff}');
      r.push(A + '__play.focus,' + A + '__more.focus{background:#fff;color:#000;transform:scale(1.06);box-shadow:' + (L ? 'none' : '0 14px 30px rgba(0,0,0,.45)') + '}');
      r.push(A + '__play.focus .alc-ap__bar{background:rgba(0,0,0,.2)}' + A + '__play.focus .alc-ap__bar div{background:#000}');
    } else {
      r.push(A + '__play.focus,' + A + '__more.focus{box-shadow:none}' + A + '__more.focus{background:' + G + ';color:#fff}');
      r.push(A + '__play:active,' + A + '__more:active{transform:scale(.95)}');
    }
    // the voice chips: glass capsules, the series' voice white
    var CH = B + ' .alc-chip';
    r.push(CH + '{height:' + tp(52, 34) + ';line-height:' + tp(52, 34) + ';padding:0 ' + tp(26, 16) + ';margin-right:' + tp(16, 10) + ';border-radius:' + px(40) + ';font-size:' + tp(25, 15) + ';' +
      'font-weight:500;color:#fff;' + glass + MOVE + FADE + '}');
    r.push(CH + '--on{background:#fff;color:#000;font-weight:600;box-shadow:none}');
    r.push(CH + '--all{background:none;box-shadow:none;color:rgba(235,235,245,.8)}');
    if (tv) r.push(CH + '.focus{background:#fff;color:#000;transform:scale(1.08);box-shadow:' + (L ? 'none' : '0 10px 24px rgba(0,0,0,.45)') + '}' + CH + '--on:not(.focus){background:rgba(255,255,255,.85)}');
    else r.push(CH + '.focus{box-shadow:none}' + CH + ':active{transform:scale(.95)}');
    // a season: «Season 2» and its line (in which voice, what else has it)
    r.push(A + '-season{padding-top:' + tp(26, 18) + '}');
    r.push(A + '-season__head{margin:0 0 ' + tp(4, 2) + ' -' + px(8) + ';padding:' + px(2) + ' ' + px(8) + ';border-radius:' + px(12) + ';transition:background-color .15s,color .15s}');
    r.push(A + '-season__title{font-size:' + px(t.title) + ';font-weight:' + t.titleW + ';letter-spacing:-.01em;margin-right:' + tp(16, 10) + '}');
    r.push(A + '-season__sub{font-size:' + px(t.sub) + ';color:rgba(235,235,245,.6);opacity:1}');
    if (tv) r.push(A + '-season__head.focus{background:#fff;color:#000}' + A + '-season__head.focus .alc-ap-season__sub{color:rgba(0,0,0,.6)}');
    else r.push(A + '-season__head.focus{background:none;color:inherit}' + A + '-season__head:active{background:rgba(255,255,255,.12)}');
    // the movie's voices: one column, the glass list; wide (Autopilot's layoutVoices, columns at least --alc-vcol
    // wide, --alc-vgap apart): a plain tvOS list, no panels, the focused one white on TVs, a tint under the finger
    r.push(A + '__voices{padding:' + tp(10, 6) + ' ' + M + ' 0}');
    r.push(B + ' .alc-ap-vgroup{margin-bottom:' + tp(30, 20) + '}');
    r.push(B + ' .alc-ap-vgroup__title{font-size:' + px(t.cap) + ';color:rgba(235,235,245,.6);padding:0 ' + tp(28, 16) + ' ' + tp(10, 6) + '}');
    r.push(A + '__voices{--alc-vcol:' + tp(520, 400) + ';--alc-vgap:' + tp(18, 12) + '}');
    r.push(B + ' .alc-ap-vgroup__list{border-radius:' + px(t.rowR) + ';' + glass + '}');
    r.push(B + ' .alc-ap-vgroup__list--tiles{background:none;box-shadow:none;-webkit-backdrop-filter:none;backdrop-filter:none}');
    r.push(B + ' .alc-ap-vrow + .alc-ap-vrow{margin-top:' + tp(6, 4) + '}');
    r.push(B + ' .alc-ap-voice{padding:' + tp(20, 11) + ' ' + tp(28, 16) + ';border-radius:' + px(t.rowR) + ';font-size:' + tp(27, 16) + ';' + MOVE + FADE + '}');
    r.push(B + ' .alc-ap-voice+.alc-ap-voice:before{left:' + tp(28, 16) + ';background:rgba(255,255,255,.09)}');
    r.push(B + ' .alc-ap-voice__sub{font-size:' + px(t.cap) + ';color:rgba(235,235,245,.5);margin-top:' + tp(4, 2) + '}');
    r.push(B + ' .alc-ap-voice__check{width:' + tp(30, 18) + ';height:' + tp(30, 18) + ';margin-left:' + tp(20, 12) + '}');
    r.push(B + ' .alc-ap__vwait{font-size:' + px(t.cap) + ';color:rgba(235,235,245,.45);padding:0 ' + tp(28, 16) + '}');
    if (tv) r.push(B + ' .alc-ap-voice.focus{background:#fff;color:#000;transform:scale(1.02);box-shadow:' + (L ? 'none' : '0 12px 26px rgba(0,0,0,.45)') + '}' + B + ' .alc-ap-voice.focus .alc-ap-voice__sub{color:rgba(0,0,0,.55)}');
    else r.push(B + ' .alc-ap-voice.focus{background:none;color:inherit}' + B + ' .alc-ap-voice.focus .alc-ap-voice__sub{color:rgba(235,235,245,.5)}' +
      B + ' .alc-ap-voice.focus:before,' + B + ' .alc-ap-voice.focus+.alc-ap-voice:before{display:block}' + B + ' .alc-ap-voice:active{background:rgba(255,255,255,.12)}');
    r.push(A + '__msg-title{font-size:' + px(t.title) + ';font-weight:700}' + A + '__msg{padding:' + tp(40, 24) + ' ' + M + '}');
    return r.join('\n');
  }

  // ---- rows and wide cards (Home, sections, related rows), «Up Next»
  function cssRows(c) {
    var t = c.t, B = c.B, ease = c.ease, tv = c.tv, r = [];
    var R = B + ' .items-line';
    // TV: Lampa scrolls a focused row to the top edge; part of the gap sits above each row so its
    // title stays on screen (same spacing between rows)
    r.push(R + '{padding-bottom:' + tp(t.rowGap - 40, t.rowGap) + (tv ? ';padding-top:' + px(40) : '') + '}');
    r.push(R + ' .items-line__head{padding:0 ' + px(t.margin) + ';margin-bottom:' + tp(20, 10) + ';align-items:center;justify-content:flex-start}');
    // CUB's icon rows (Top 100, collections, people): no icon, the name is the row title
    r.push(R + ' .items-line__head .full-person__photo{display:none!important}');
    r.push(R + ' .items-line__head .full-person{display:block;width:auto;margin:0;padding:0;background:none}');
    r.push(R + ' .items-line__head .full-person__body{padding:0}');
    r.push(R + ' .items-line__head .full-person__name{font-size:' + px(t.title) + ';font-weight:' + t.titleW + ';letter-spacing:-.01em;line-height:1.2;color:#fff}');
    r.push(R + ' .items-line__title{padding-left:0!important;margin-left:0!important;font-size:' + px(t.title) + ';font-weight:' + t.titleW + ';letter-spacing:-.01em;line-height:1.2}');
    r.push(R + ' .items-line__more{margin-left:' + px(6) + ';background:none;padding:0 0 0 .3em;font-size:0;line-height:1;color:rgba(235,235,245,.5);border-radius:.4em}');
    r.push(R + ' .items-line__more:after{content:"›";font-size:' + px(t.title * 1.25) + ';font-weight:600}');
    if (tv) r.push(R + ' .items-line__more.focus{background:#fff;color:#000;padding:0 .35em}');
    r.push(R + ' .scroll--horizontal .scroll__content{padding:0 ' + px(t.margin) + '}');
    r.push(R + ' .scroll--horizontal{-webkit-mask-image:none;mask-image:none}');
    r.push(R + ' .items-line__body{overflow:visible}');
    // touch rows scroll natively (overflow auto on both axes): the title under a poster made them scroll up /
    // down a little. One axis only, and room for the title inside the row (taken from the gap under it)
    if (!tv) {
      var TH = 7 + Math.round(t.cap * 1.25) + 4;
      r.push(R + ' .scroll--horizontal{overflow-y:hidden!important;padding-bottom:' + px(TH) + '}');
      r.push(R + '{padding-bottom:' + px(Math.max(4, t.rowGap + 10 - TH)) + '}');
    }
    // posters in a row: Apple's density (iPad ~6, TV ~7 on screen; phones ~3 and the edge of the next)
    // one size for posters everywhere: a row's poster is as wide as a grid's (cols(): phones 3, iPad 6,
    // TVs 7 across the screen between the side margins); a row shows the edge of the next one
    var RP = 'body.stv:not(.stv-agn-cards)' + ' .items-line .card:not(.card--wide)';
    r.push(RP + '{width:' + posterCalc(t, cols()) + ';margin-right:' + px(t.gutter) + '}');
    r.push(PHONE + RP + '{width:' + posterCalc(t, 3) + '}}');
    // (Lampa puts 1em before every card of a row: the gap is the theme's gutter only)
    r.push(R + ' .mapping--line > .card{margin-left:0}');
    var C = B + ' .card--wide';
    r.push(C + '{width:' + px(t.cardW) + ';margin-right:' + px(t.gutter) + ';transition:transform ' + t.dur + 'ms ' + ease + '}');
    r.push(C + ' .card__view{padding-bottom:56.25%;border-radius:' + px(t.cardR) + ';margin-bottom:0;background:rgba(255,255,255,.07)}');
    r.push(C + ' .card__img{border-radius:' + px(t.cardR) + ';object-fit:cover;width:100%;height:100%}');
    r.push(C + ' .card__view:after{display:none!important}');
    r.push(C + ' .card__promo{padding:0;left:0;right:0;bottom:0;top:auto;height:62%;border-radius:0 0 ' + px(t.cardR) + ' ' + px(t.cardR) + ';' +
      'background:linear-gradient(to bottom,rgba(0,0,0,0),rgba(0,0,0,.62));pointer-events:none}');
    r.push(C + ' .card__promo-text{display:none}');
    r.push(C + ' .card__promo-title{position:absolute;left:' + tp(18, 11) + ';right:' + tp(18, 11) + ';bottom:' + tp(14, 9) + ';' +
      'font-size:' + tp(30, 17) + ';font-weight:800;line-height:1.1;letter-spacing:-.01em;text-shadow:0 1px 8px rgba(0,0,0,.6);-webkit-line-clamp:2}');
    r.push(C + '.stv-has-logo .card__promo-title{display:none}');
    r.push(C + ' .stv-card-logo{position:absolute;left:' + tp(18, 11) + ';bottom:' + tp(16, 10) + ';max-width:58%;max-height:40%;width:auto;height:auto;' +
      'object-fit:contain;object-position:left bottom;z-index:1;opacity:0;transition:opacity .3s' + (L ? '' : ';filter:drop-shadow(0 1px 6px rgba(0,0,0,.45))') + '}');
    r.push(C + ' .stv-text-logo{position:absolute;left:' + tp(18, 11) + ';right:' + tp(18, 11) + ';bottom:' + tp(14, 9) + ';z-index:1;color:#fff;font-size:' + tp(30, 17) + ';font-weight:800;line-height:1.1;letter-spacing:-.01em;text-shadow:0 1px 8px rgba(0,0,0,.6);display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;text-align:left}');
    r.push(C + '.stv-has-logo .stv-card-logo{opacity:1}');
    r.push(C + ' .card__icons,' + C + ' .card__marker,' + C + ' .card-watched,' + C + ' .card__type,' + C + ' .card__age,' + C + ' .card__title{display:none!important}');
    // rating and UA: small, inside the frame (nothing sticks out at the row edges)
    r.push(C + ' .card__vote{top:' + tp(12, 7) + ';right:' + tp(12, 7) + ';bottom:auto;left:auto;padding:' + tp(4, 2) + ' ' + tp(9, 6) + ';' +
      'font-size:' + tp(20, 11) + ';font-weight:700;line-height:1.2;border-radius:' + px(20) + ';background:rgba(0,0,0,.55);color:#fff;z-index:2}');
    r.push(C + ' .snack-ua{top:' + tp(12, 7) + ';left:' + tp(12, 7) + ';right:auto;font-size:' + tp(18, 10) + ';border-radius:' + px(5) + ';padding:' + tp(4, 2) + ' ' + tp(7, 4) + '}');
    r.push(C + ' .snack-sub-new{top:auto;bottom:' + px(8) + '}');
    // light mode: Lampa's will-change:transform on every card made each one a layer of its own (60+
    // textures on a TV's weak GPU); the focused card still scales smoothly (Chrome lifts it for the
    // transition only)
    if (L) r.push(B + ' .card{will-change:auto}');
    if (tv) {
      r.push(C + '.focus{transform:scale(' + t.focusScale + ');z-index:2}');
      r.push(C + '.focus .card__view{box-shadow:0 0 0 ' + px(3) + ' rgba(255,255,255,.8)' + (L ? '' : ',0 24px 48px rgba(0,0,0,.55)') + '}');
    } else r.push(C + ':active{transform:scale(.97)}');
    // "Up Next": progress and S2, E5 inside the frame
    r.push(B + ' .stv-cw{position:absolute;left:' + tp(16, 10) + ';right:' + tp(16, 10) + ';bottom:' + tp(12, 8) + ';z-index:2;display:flex;align-items:center;' +
      'font-size:' + tp(21, 12) + ';font-weight:600;color:#fff;text-shadow:0 1px 4px rgba(0,0,0,.6)}');
    r.push(B + ' .stv-cw__bar{flex:0 0 ' + tp(60, 36) + ';height:' + tp(6, 4) + ';border-radius:9px;background:rgba(255,255,255,.3);margin-right:' + tp(10, 7) + ';overflow:hidden}');
    r.push(B + ' .stv-cw__bar > div{height:100%;background:#fff}');
    r.push(C + '.stv-cw-card .stv-card-logo{bottom:' + tp(52, 32) + ';max-height:38%;max-width:62%}');
    r.push(C + '.stv-cw-card .card__promo-title{bottom:' + tp(50, 30) + '}');
    // «Continue»: one logo only (the theme's) - the other layer's overlay (title, year, genres) is off here;
    // a darker foot so the logo and the progress read on any picture; the progress as its own line
    r.push(B + ' .stv-cw-card .nfx-card-overlay,' + B + ' .stv-cw-card .card__age,' + B + ' .stv-cw-card .card__type,' + B + ' .stv-cw-card .card__title{display:none!important}');
    r.push(C + '.stv-cw-card .card__promo{height:78%;background:linear-gradient(to bottom,rgba(0,0,0,0) 0%,rgba(0,0,0,.35) 45%,rgba(0,0,0,.82) 100%)}');
    r.push(C + '.stv-cw-card .card__view{box-shadow:0 8px 24px rgba(0,0,0,.45)}');
    r.push(B + ' .stv-cw-card .stv-cw{left:' + tp(18, 12) + ';right:' + tp(18, 12) + ';bottom:' + tp(14, 10) + ';font-size:' + tp(22, 13) + ';font-weight:700;letter-spacing:.01em}');
    r.push(B + ' .stv-cw-card .stv-cw__bar{flex:1 1 auto;height:' + tp(6, 4) + ';margin-right:' + tp(14, 10) + ';background:rgba(255,255,255,.28)}');
    r.push(B + ' .stv-cw-card .stv-cw__bar > div{border-radius:9px;background:#fff}');
    r.push(B + ' .stv-cw-card .stv-cw > span{flex:0 0 auto;white-space:nowrap;opacity:.95}');
    r.push(B + ' .items-line--type-stv-cw .card--wide{width:' + px(t.cwW) + '}');
    r.push(PHONE + B + ' .items-line--type-stv-cw .card--wide{width:78vw}}');
    // Shots switched off: the row's empty stand-in
    r.push(B + ' .stv-pp{position:absolute;left:' + tp(14, 9) + ';right:' + tp(14, 9) + ';bottom:' + tp(14, 9) + ';height:' + tp(6, 4) + ';border-radius:9px;background:rgba(255,255,255,.3);overflow:hidden;z-index:3}');
    r.push(B + ' .stv-pp > div{height:100%;border-radius:9px;background:#fff}');
    r.push(B + ' .stv-shots-hidden{display:none!important}');
    return r.join('\n');
  }
  // ---- the banner on Home and the sections
  function cssHero(c) {
    var t = c.t, B = c.B, glass = c.glass, ease = c.ease, tv = c.tv, PAGE = c.PAGE, hH = c.hH, r = [];
    var H = B + ' .stv-hero', heroH = Math.round(hH * (tv ? 0.8 : 0.74));
    r.push(H + '{position:relative;height:' + heroH + 'px;margin:0 0 ' + tp(20, 12) + ';overflow:hidden;background:' + PAGE + '}');
    r.push(H + '__slide{position:absolute;left:0;top:0;width:100%;height:100%;opacity:0;transition:opacity 800ms ease-in-out}');
    r.push(H + '__slide.on{opacity:1}');
    r.push(H + '__slide img{width:100%;height:100%;object-fit:cover;object-position:50% 25%}');
    r.push(H + '__slide--poster img{object-position:50% 0}');
    r.push(H + '__scrim{position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;' +
      'background:linear-gradient(to top,' + PAGE + ' 0%,' + (tv ? 'rgba(16,16,20,.55)' : 'rgba(0,0,0,.55)') + ' 22%,rgba(0,0,0,0) 50%),linear-gradient(to right,rgba(0,0,0,.55) 0%,rgba(0,0,0,0) 55%),' +
      'linear-gradient(to bottom,rgba(0,0,0,.45) 0%,rgba(0,0,0,0) 18%)}');
    r.push(H + '__info{position:absolute;left:' + px(t.margin) + ';bottom:' + tp(70, 44) + ';width:' + px(t.descW) + ';transition:opacity .35s}');
    r.push(H + '__info.fade{opacity:0}');
    r.push(H + '__title{font-size:' + tp(70, 38) + ';line-height:1.05;font-weight:800;letter-spacing:-.02em;margin-bottom:' + tp(16, 10) + ';overflow-wrap:anywhere}');
    r.push(H + '__title.stv-tl-long{font-size:' + tp(50, 28) + '}' + H + '__title.stv-tl-xlong{font-size:' + tp(40, 22) + '}');
    r.push(H + '__title:not(.stv-has-logo){display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}');
    r.push(H + '__title.stv-has-logo{font-size:0;line-height:0}');
    r.push(H + '__title .stv-logo{display:block;max-width:' + px(t.logoW) + ';max-height:' + px(t.logoH) + ';width:auto;height:auto;object-fit:contain;object-position:left bottom}');
    r.push(H + '__title:not(.stv-has-logo) .stv-logo{position:absolute;width:1px;height:1px;opacity:0}');
    r.push(H + '__meta{font-size:' + px(t.sub) + ';color:rgba(235,235,245,.75);font-weight:500;margin-bottom:' + tp(10, 6) + '}');
    r.push(H + '__meta .stv-badge{display:inline-block;border:1px solid rgba(255,255,255,.55);border-radius:.25em;padding:0 .3em;font-size:.82em;line-height:1.35;font-weight:600}');
    r.push(H + '__meta .stv-ua{border-color:#ffd500;color:#ffd500}');
    r.push(H + '__text{font-size:' + tp(25, 15) + ';line-height:1.35;color:rgba(235,235,245,.85);display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;margin-bottom:' + tp(24, 16) + '}');
    r.push(H + '__btns{display:flex;align-items:center}');
    r.push(H + '__btn{display:inline-flex;align-items:center;justify-content:center;height:' + px(t.btnH) + ';padding:0 ' + px(t.btnPad) + ';border-radius:' + px(t.btnH) + ';' +
      'background:#fff;color:#000;font-size:' + px(t.btnFont) + ';font-weight:600;margin-right:' + tp(22, 14) + ';transition:transform ' + t.dur + 'ms ' + ease + '}');
    r.push(H + '__btn svg{width:' + px(t.btnFont) + ';height:' + px(t.btnFont) + ';margin-right:' + px(10) + '}');
    r.push(H + '__btn--round{width:' + px(t.btnH) + ';padding:0;' + glass + 'color:#fff}');
    r.push(H + '__btn--round svg{margin:0}');
    if (tv) {
      r.push(H + '__btn{' + glass + 'color:#fff}');
      r.push(H + '__btn.focus{background:#fff;color:#000;transform:scale(1.06)}');
    } else r.push(H + '__btn:active{transform:scale(.95)}');
    r.push(H + '__dots{position:absolute;left:50%;bottom:' + tp(26, 16) + ';transform:translateX(-50%);display:flex;align-items:center;padding:' + tp(8, 5) + ' ' + tp(12, 8) + ';border-radius:' + px(20) + ';' + (tv ? glass : '') + '}');
    r.push(H + '__dot{width:' + px(t.dot) + ';height:' + px(t.dot) + ';border-radius:' + px(t.dot) + ';background:rgba(255,255,255,.4);margin:0 ' + px(t.dot * 0.6) + ';transition:width 300ms ' + ease + ',background .3s}');
    r.push(H + '__dot.on{width:' + px(t.dot * 3.4) + ';background:#fff}');
    // phones: centred like the card (last in the part: the general rules above must not override it)
    r.push(PHONE + H + '__info{left:' + px(t.margin) + '!important;right:' + px(t.margin) + '!important;width:auto!important;text-align:center}' +
      H + '__title .stv-logo{object-position:center bottom;margin:0 auto;max-width:78vw}' +
      H + '__btns{position:relative;width:100%;height:' + px(t.btnH) + ';justify-content:center}' +
      H + '__btn--play{position:absolute!important;left:50%!important;margin-right:0!important;transform:translateX(-50%)!important;z-index:2}' +
      H + '__btn--info{position:absolute!important;left:calc(50% + ' + px(t.btnH * 1.85) + ')!important;margin-right:0!important;transform:none!important}' +
      H + '__scrim{background:linear-gradient(to top,' + PAGE + ' 0%,' + PAGE + ' 14%,rgba(0,0,0,.78) 34%,rgba(0,0,0,0) 62%),linear-gradient(to bottom,rgba(0,0,0,.45) 0%,rgba(0,0,0,0) 16%)}' +
      H + '__text{text-align:left}' +
      H + '__dots{bottom:' + px(10) + '}' +
      '}');
    return r.join('\n');
  }
  // ---- menus, dropdowns, settings (one glass panel style); plain buttons; Feed
  function cssPanels(c) {
    var t = c.t, B = c.B, glass = c.glass, ease = c.ease, tv = c.tv, hH = c.hH, r = [];
    var panelBg = L ? 'rgba(30,30,34,.97)' : 'rgba(30,30,34,.72)';
    var panelBlur = L ? '' : '-webkit-backdrop-filter:blur(40px) saturate(180%);backdrop-filter:blur(40px) saturate(180%);';
    var PN = B + ' .selectbox__content,' + B + ' .settings__content';
    r.push(PN + '{background:' + panelBg + ';' + panelBlur + 'border-radius:' + px(t.panelR) + ' 0 0 ' + px(t.panelR) + ';' + (L ? '' : 'box-shadow:-24px 0 60px rgba(0,0,0,.45),inset 1px 0 0 rgba(255,255,255,.08);') + '}');
    r.push(B + ' .selectbox__layer,' + B + ' .settings__layer{background:rgba(0,0,0,.45)}');
    r.push(B + ' .selectbox__head,' + B + ' .settings__head{padding:' + tp(36, 22) + ' ' + tp(40, 24) + ' ' + tp(16, 10) + '}');
    r.push(B + ' .selectbox__title,' + B + ' .settings__title{font-size:' + tp(38, 22) + ';font-weight:700;letter-spacing:-.01em}');
    var RW = B + ' .selectbox-item,' + B + ' .settings-folder,' + B + ' .settings-param';
    r.push(RW + '{margin:0 ' + tp(20, 12) + ' ' + tp(6, 3) + ';padding:' + tp(18, 11) + ' ' + tp(24, 14) + ';border-radius:' + px(t.rowR) + ';transition:transform ' + t.dur + 'ms ' + ease + ',background-color .15s}');
    r.push(B + ' .selectbox-item__title,' + B + ' .settings-folder__name,' + B + ' .settings-param__name{font-size:' + tp(29, 16) + ';font-weight:500;line-height:1.25}');
    r.push(B + ' .selectbox-item__subtitle,' + B + ' .settings-param__value,' + B + ' .settings-param__descr{font-size:' + tp(22, 13) + ';color:rgba(235,235,245,.6);opacity:1}');
    r.push(B + ' .settings-param__value{margin-top:.2em}');
    r.push(B + ' .settings-param-title{padding:' + tp(26, 16) + ' ' + tp(44, 26) + ' ' + tp(8, 5) + '}');
    r.push(B + ' .settings-param-title > span{font-size:' + tp(21, 12) + ';font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:rgba(235,235,245,.5)}');
    var FO = B + ' .selectbox-item.focus,' + B + ' .settings-folder.focus,' + B + ' .settings-param.focus';
    r.push(FO + '{background:#fff;color:#000' + (tv ? ';transform:scale(1.02)' : '') + '}');
    r.push(B + ' .selectbox-item.focus .selectbox-item__subtitle,' + B + ' .settings-param.focus .settings-param__value,' + B + ' .settings-param.focus .settings-param__descr{color:rgba(0,0,0,.6)}');
    // icons dark on the white focus: Lampa's own are drawn white and inverted; the plugins' draw in
    // currentColor, which the focus turns black — inverted again to white on white. White under the invert
    // makes both black. A menu's checkbox (drawn white) inverted too (as Lampa's glass style does both)
    var FI = ['settings-folder', 'settings-param', 'selectbox-item'].map(function (x) { return B + ' .' + x + '.focus .settings-folder__icon'; }).join(',');
    r.push(FI + '{color:#fff;-webkit-filter:invert(1);filter:invert(1)}');
    r.push(B + ' .selectbox-item.focus .selectbox-item__checkbox{-webkit-filter:invert(1);filter:invert(1)}');
    r.push(B + ' .selectbox-item.selected:not(.nomark)::after,' + B + ' .selectbox-item.picked::after{border-color:currentColor}');
    if (!tv) r.push(RW.split(',').map(function (x) { return x + ':active'; }).join(',') + '{background:rgba(255,255,255,.12)}');
    // the menu: a floating glass panel, the focused item a white capsule
    r.push(B + ' .wrap__left{background:none}');
    // Lampa gives the menu the column's full width: with our side margins it was wider than its column (iPad: a sideways scroll)
    r.push(B + ' .wrap__left .menu{width:auto!important}' + B + ' .wrap__left .scroll{overflow-x:hidden}');
    r.push(B + ' .wrap__left .menu{margin:' + tp(24, 14) + ' ' + tp(14, 10) + ';padding:' + tp(14, 8) + ' ' + tp(10, 6) + ';border-radius:' + px(t.panelR) + ';background:' + panelBg + ';' + panelBlur + '}');
    r.push(B + ' .menu__item{border-radius:' + px(40) + ';padding:' + tp(14, 9) + ' ' + tp(22, 14) + ';font-weight:500}');
    r.push(B + ' .menu__text{font-size:' + tp(27, 15) + '}');
    r.push(B + ' .menu__split{opacity:.25;margin:' + px(8) + ' ' + px(18) + '}');

    // a section page loads its next rows when scrolled to the end: wide rows are low, the first ones can
    // fit the phone's screen whole, with nothing to scroll and so no more rows ever (a dead page)
    // (Lampa measures the rows' body against the window: the body gets taller than the screen)
    r.push(B + '.stv-at-cat .activity--active .scroll:not(.scroll--horizontal) > .scroll__content > .scroll__body{min-height:' + (hH + 80) + 'px;min-height:calc(100vh + 80px)}');
    // Lampa's plain buttons (Feed «Смотреть», empty pages «Обновить», …): a capsule like the card's buttons
    r.push(B + ' .simple-button{display:inline-block;height:' + px(t.btnH) + ';line-height:' + px(t.btnH) + ';padding:0 ' + px(t.btnPad) + ';border-radius:' + px(t.btnH) + ';' +
      'background:rgba(255,255,255,.16);color:#fff;font-size:' + px(t.btnFont) + ';font-weight:600}');
    r.push(B + ' .simple-button.focus{background:#fff;color:#000}');
    if (!tv) r.push(B + ' .simple-button:active{background:rgba(255,255,255,.3)}');
    // Feed: the episode's art and poster rounded like the cards
    r.push(B + ' .feed-item img{border-radius:' + px(t.cardR) + '}');
    return r.join('\n');
  }
  // ---- search
  function cssSearch(c) {
    // Movily has its own search row; keep Lampa's legacy search screen on its base styles underneath it.
    var t = c.t, B = 'html:not(.movily-shell) ' + c.B, tv = c.tv, glass = c.glass, MOVE = c.MOVE, r = [];
    // Apple (iOS / tvOS 26): the field is a glass capsule with a magnifier; recent searches are glass
    // capsules; the sources one segmented control (the chosen one white). Lampa's layout stays:
    // the field is .search__input on TVs (with Lampa's on-screen keyboard), the input of its keyboard
    // on touch screens; on TVs with voice input the mic is a round key before the field
    var MAG = 'url("data:image/svg+xml;utf8,<svg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27%23ebebf5%27 stroke-opacity=%27.6%27 stroke-width=%272.4%27 stroke-linecap=%27round%27><circle cx=%2710.5%27 cy=%2710.5%27 r=%276.5%27/><path d=%27M15.5 15.5 21 21%27/></svg>")';
    var FH = tp(74, 46), IC = tp(30, 20), PL = tp(70, 44);
    var FIELD = 'height:' + FH + ';line-height:' + FH + ';border-radius:' + px(60) + ';' + glass + 'color:#fff;border:0;outline:0;box-sizing:border-box;' +
      'background-image:' + MAG + ';background-repeat:no-repeat;background-position:' + tp(26, 16) + ' 50%;background-size:' + IC + ' ' + IC + ';padding:0 ' + tp(28, 18) + ' 0 ' + PL;
    r.push(B + ' .search__input{' + FIELD + ';font-size:' + tp(34, 18) + ';font-weight:600;margin:0 ' + px(t.margin) + ' ' + tp(18, 12) + ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis}');
    r.push(B + ' .simple-keyboard-input{' + FIELD + ';font-size:' + tp(30, 17) + ';font-weight:500;width:100%;-webkit-appearance:none;appearance:none}');
    // (Lampa pads and rounds its input with stronger rules: the capsule and the room for the magnifier must win)
    r.push(B + ' .search__keypad .simple-keyboard-input{padding-left:' + PL + '!important;border-radius:' + px(60) + '!important}');
    r.push(B + ' .simple-keyboard-input::placeholder{color:rgba(235,235,245,.5)}');
    r.push(B + ' .simple-keyboard-input.focus,' + B + ' .simple-keyboard-input:focus{box-shadow:0 0 0 ' + px(2) + ' rgba(255,255,255,.75)}');
    // voice input: the mic inside the capsule's right end
    r.push(B + ' .simple-keyboard--with-mic{display:flex;align-items:center}');
    r.push(B + ' .simple-keyboard--with-mic .simple-keyboard-input{padding-right:' + tp(90, 60) + '}');
    r.push(B + ' .simple-keyboard-mic{order:2;position:relative;z-index:1;width:' + tp(58, 36) + ';height:' + tp(58, 36) + ';margin:0 0 0 -' + tp(72, 46) + ';border-radius:50%;background:rgba(255,255,255,.12);color:#fff}');
    r.push(B + ' .simple-keyboard-mic.focus{background:#fff;color:#000}');
    r.push(B + ' .simple-keyboard-mic.record{background:#ff453a;color:#fff}');
    // Lampa's on-screen keyboard (TVs): its keys and sizes, rounder, a white focus
    r.push(B + ' .simple-keyboard .hg-button{border-radius:' + tp(12, 8) + '}');
    r.push(B + ' .simple-keyboard .hg-button.focus{background:#fff;color:#000}');
    // the keys with icons (mic, language, symbols): the icon dark on the white focus
    r.push(B + ' .simple-keyboard .hg-button.focus svg{color:#000;fill:currentColor}');
    r.push(B + ' .simple-keyboard .hg-button.focus img,' + B + ' .simple-keyboard .hg-button.focus:after{-webkit-filter:invert(1);filter:invert(1)}');   // (Lampa draws some as an :after picture)
    // recent searches: glass capsules as high and as large as the sources (Lampa makes them .8em on phones)
    r.push(B + ' .search-history-key{border-radius:' + px(40) + ';' + glass + 'padding:0 ' + tp(18, 12) + ';font-size:1em;' + MOVE + '}');
    r.push(B + ' .search-history-key > div{font-size:1.3em;padding:' + tp(8, 5) + ' .1em}');
    r.push(B + ' .search-history-key:before{opacity:.6}');
    r.push(B + ' .search-history-key.focus{background:#fff;color:#000}');
    r.push(B + ' .search-history-key.focus:before{-webkit-filter:invert(1);filter:invert(1);opacity:.8}');
    // the sources: one segmented control
    r.push(B + ' .search__sources .scroll__body{display:inline-flex!important;width:auto!important;padding:' + px(4) + ';border-radius:' + px(40) + ';' + glass + '}');
    r.push(B + ' .search-source{border-radius:' + px(40) + ';background:none;padding:' + tp(8, 5) + ' ' + tp(20, 14) + ';margin:0;font-weight:600;color:rgba(235,235,245,.75)}');
    r.push(B + ' .search-source.active{background:#fff;color:#000}');
    r.push(B + ' .search-source.focus{background:rgba(255,255,255,' + (tv ? '.3' : '.2') + ');color:#fff}');
    r.push(B + ' .search-source.active.focus{background:#fff;color:#000;box-shadow:0 0 0 ' + px(2) + ' rgba(255,255,255,.5)}');
    if (!tv) r.push(B + ' .search-source:active,' + B + ' .search-history-key:active{transform:scale(.96)}');
    return r.join('\n');
  }

  // ---- poster cards (catalogs, grids, search): Apple corners, quiet captions; People tiles
  function cssPosters(c) {
    var t = c.t, B = 'body.stv:not(.stv-agn-cards)', ease = c.ease, tv = c.tv, MOVE = c.MOVE, r = [];
    var PC = B + ' .card:not(.card--wide)';
    r.push(PC + ' .card__view{border-radius:' + px(t.cardR) + ';background:rgba(255,255,255,.07)}');
    // grids (Releases, History, Favourites, «See all», catalogs) as Home's rows: the same side margin and
    // gap, Apple's «See All» columns (phones 3, iPad 6, TVs 7) — a poster as wide as in a row
    // (Lampa's grid: 1em at the sides, .5em around each cell, its own columns by screen width)
    var GR = B + ' .mapping--grid', g2 = px(t.gutter / 2);
    r.push(GR + '{padding:0 ' + px(t.margin - t.gutter / 2) + '}');
    r.push(GR + ' > *{width:' + (100 / cols()).toFixed(4) + '%;padding:0 ' + g2 + ' ' + px(t.gutter) + ';box-sizing:border-box}');
    r.push(PHONE + GR + ' > *{width:33.3333%}}');
    r.push(PC + ' .card__img{border-radius:' + px(t.cardR) + '}');
    r.push(B + ' .card .card__view::after{display:none!important}');
    // Apple's posters: the art only (the title is printed on it); badges: UA and «new episode»
    r.push(PC + ' .card__view{margin-bottom:0}');
    r.push(PC + ' .card__age,' + PC + ' .card__vote,' + PC + ' .card__icons,' + PC + ' .card__marker,' + PC + ' .card-watched{display:none!important}');
    r.push(PC + ' .snack-ua{right:auto;left:' + tp(10, 6) + ';top:' + tp(10, 6) + ';font-size:' + tp(17, 10) + '}');
    // the title: tvOS shows it under the focused poster only (HIG: hidden until focus); touch screens have no
    // focus: there it shows while the finger is on the poster (the poster sinks a little, like the wide cards);
    // the «always» option shows every title
    r.push(PC + ' .card__title{position:absolute;left:0;right:0;top:100%;margin-top:' + tp(12, 7) + ';font-size:' + px(t.cap) + ';font-weight:600;line-height:1.25;' +
      'text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-height:none;' + (tv ? 'display:block;opacity:0;transition:opacity .15s}' : 'display:none}'));
    r.push(PC + (tv ? '.focus' : '.stv-on') + ' .card__title,' + B + '.stv-titles .card:not(.card--wide) .card__title{display:block;opacity:1}');
    if (!tv) r.push(PC + '.stv-press .card__view{transform:scale(.96)}' + PC + ' .card__view{' + MOVE + '}');
    // grids: room under each poster for the title (a grid cell has Lampa's own bottom padding: the title sits
    // in it, just under the poster); rows: room under the posters with «always»
    var GC = [B + ' .mapping--grid > .card:not(.card--wide)', B + ' .category-full .card:not(.card--wide)'], GP = tv ? 66 : 40;
    r.push(GC.join(',') + '{padding-bottom:' + px(GP) + '!important}');
    r.push(GC.map(function (x) { return x + ' .card__title'; }).join(',') + '{top:auto;bottom:' + px(GP - (tv ? 12 : 7) - Math.round(t.cap * 1.25)) + ';margin-top:0;left:.5em;right:.5em}');
    if (tv) r.push(B + '.stv-titles .items-line .card:not(.card--wide){margin-bottom:' + px(Math.round(t.cap * 1.25) + 14) + '}');
    r.push(PC + '{transition:transform ' + t.dur + 'ms ' + ease + '}');
    if (tv) {
      r.push(PC + '.focus{transform:scale(1.07);z-index:2}');
      r.push(PC + '.focus .card__view{box-shadow:0 0 0 ' + px(3) + ' rgba(255,255,255,.8)' + (L ? '' : ',0 22px 44px rgba(0,0,0,.55)') + '}');
    }
    r.push(B + ' .card-more__box{border-radius:' + px(t.cardR) + ';background:rgba(118,118,128,.2)}');
    // People: round portraits in a grid (phones 3, iPad 6, TVs 8 a row), the name and «known for» under them
    var PP = B + ' .stv-people .mapping--grid > .card';
    r.push(B + ' .stv-people .mapping--grid > *{width:' + (tv ? '12.5%' : '16.666%') + '}');
    r.push(PHONE + B + ' .stv-people .mapping--grid > *{width:33.333%}}');
    r.push(PP + '{padding-bottom:' + tp(30, 18) + '!important;text-align:center}');
    r.push(PP + ' .card__view{padding-bottom:100%;border-radius:50%;overflow:hidden;background:rgba(255,255,255,.08);' + MOVE + '}');
    r.push(PP + ' .card__img{border-radius:50%;object-position:50% 20%}');
    r.push(PP + ' .card__title{display:block!important;position:static;opacity:1;margin-top:' + tp(14, 8) + ';font-size:' + px(t.cap + 2) + ';font-weight:600;line-height:1.25;' +
      'text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-height:none;left:auto;right:auto;top:auto;bottom:auto}');
    r.push(PP + ' .stv-known{font-size:' + px(t.cap2) + ';line-height:1.3;color:rgba(235,235,245,.55);margin-top:.2em;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}');
    if (tv) {
      r.push(PP + '.focus{transform:none}');
      r.push(PP + '.focus .card__view{transform:scale(1.07);box-shadow:0 0 0 ' + px(3) + ' #fff' + (L ? '' : ',0 18px 36px rgba(0,0,0,.5)') + '}');
    } else r.push(PP + ':active .card__view{transform:scale(.95)}');
    // People: the person's tile — a round portrait over «All titles», no grey box
    var PT = B + '.stv-at-person .card-more--first .card-more__box';
    r.push(PT + '{background:none;display:flex;flex-direction:column;align-items:center;justify-content:center}');
    r.push(PT + ' .stv-pphoto{width:86%;padding-top:86%;border-radius:50%;background:rgba(255,255,255,.1) center 20%/cover no-repeat;margin-bottom:' + tp(16, 10) + ';transition:transform ' + t.dur + 'ms ' + ease + '}');
    r.push(PT + ' .card-more__title{position:static;transform:none;font-size:' + px(t.sub) + ';font-weight:600;color:rgba(235,235,245,.7);text-align:center}');
    r.push(PT + ' .card-more__title:after{content:" \u203A"}');
    if (tv) {
      var PF = B + '.stv-at-person .card-more--first.focus';
      r.push(PF + ' .card-more__box{background:none;color:#fff;border:0;box-shadow:none}');
      r.push(PF + ' .card-more__box:after,' + PF + ':after{display:none}');
      r.push(PT + ' .stv-pphoto{margin-bottom:' + px(26) + '}');
      r.push(PF + ' .card-more__box .stv-pphoto{transform:scale(1.07);box-shadow:0 0 0 ' + px(3) + ' #fff}');
    }
    if (!tv) r.push(PT.replace(' .card-more__box', ':active .stv-pphoto') + '{transform:scale(.96)}');
    if (tv) r.push(B + ' .card-more.focus .card-more__box{background:#fff;color:#000}');
    return r.join('\n');
  }
  // ---- bars: iPad's tab capsule at the top, the TV header while scrolled
  // ---- the person page: Apple's header (a blurred band, the round portrait, the name, the biography)
  function cssPerson(c) {
    var t = c.t, B = c.B, tv = c.tv, glass = c.glass, PAGE = c.PAGE, r = [];
    var P = B + ' .stv-person .stv-pstart', D = tv ? 230 : 170;
    // the header sits in a row of Lampa's (its side padding, a rounded box): the band goes edge to edge
    r.push(B + ' .stv-person .items-line:first-child .scroll--horizontal .scroll__content{padding:0}');
    r.push(B + ' .stv-person .items-line:first-child .scroll__body{display:block;width:100%}');
    r.push(P + '{position:relative;width:100%;box-sizing:border-box;padding:' + tp(120, 76) + ' ' + px(t.margin) + ' ' + tp(36, 24) + ';margin:0;' +
      'border-radius:0;background:none;overflow:hidden}');
    // the band: the portrait blurred across the width, fading into the page
    r.push(P + ' .stv-pband{position:absolute;left:0;right:0;top:0;height:100%;z-index:0;background-size:cover;background-position:50% 30%;' +
      (L ? 'opacity:.35' : '-webkit-filter:blur(' + px(40) + ') saturate(1.6) brightness(.6);filter:blur(' + px(40) + ') saturate(1.6) brightness(.6);transform:scale(1.2)') + '}');
    r.push(P + ':after{content:"";position:absolute;left:0;right:0;bottom:0;height:45%;z-index:0;background:linear-gradient(to bottom,rgba(0,0,0,0),' + PAGE + ')}');
    r.push(P + ' .person-start__body{position:relative;z-index:1;display:flex;align-items:center;padding:0;margin:0}');
    r.push(P + ' .person-start__right{flex:0 0 auto;width:auto;margin:0 ' + tp(48, 32) + ' 0 0;padding:0}');
    r.push(P + ' .person-start__poster{width:' + px(D) + ';height:' + px(D) + ';padding:0;border-radius:50%;overflow:hidden;box-shadow:0 ' + px(10) + ' ' + px(24) + ' rgba(0,0,0,.35)}');
    r.push(P + ' .person-start__poster:before{display:none}');
    r.push(P + ' .person-start__img{position:static;width:100%;height:100%;object-fit:cover;object-position:50% 20%;border-radius:50%}');
    r.push(P + ' .person-start__left{flex:1 1 auto;min-width:0;padding:0;max-width:' + px(t.descW + 200) + '}');
    r.push(P + ' .person-start__tags,' + P + ' .person-start__place,' + P + ' .person-start__descr-mobile{display:none}');
    r.push(P + ' .person-start__name{font-size:' + tp(56, 34) + ';font-weight:700;line-height:1.15;letter-spacing:-.01em;margin:0 0 ' + tp(14, 10) + '}');
    r.push(P + ' .stv-pbio{font-size:' + px(t.sub) + ';line-height:1.4;color:rgba(235,235,245,.85);max-width:none;margin-bottom:' + tp(20, 14) + '}');
    r.push(P + ' .stv-pbio .stv-desc__text{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:4;overflow:hidden;white-space:normal}');
    r.push(P + ' .stv-pbio.open .stv-desc__text{-webkit-line-clamp:unset;display:block}');
    r.push(P + ' .stv-pbio .stv-desc__more{display:inline-block;margin-top:.3em;font-weight:700;color:#fff;text-transform:uppercase;font-size:.8em;letter-spacing:.04em}');
    r.push(P + ' .stv-pbio:not(.long) .stv-desc__more{display:none}');
    r.push(P + ' .person-start__bottom{margin:0;display:flex;align-items:center}');
    r.push(P + ' .person-start__bottom .full-start__button{height:' + px(t.btnH * 0.8) + ';border-radius:' + px(t.btnH) + ';padding:0 ' + px(t.btnPad * 0.7) + ';margin:0 ' + px(12) + ' 0 0;' + glass + 'color:#fff;font-size:' + px(t.btnFont * 0.85) + '}');
    r.push(P + ' .person-start__bottom .full-start__button.focus{background:#fff;color:#000}');
    // the info button: the biography is on the page already
    r.push(P + ' .person-start__bottom .button--info{display:none}');
    // phones: one column, centred (as Apple's)
    r.push(PHONE + P + ' .person-start__body{flex-direction:column;text-align:center}' + P + ' .person-start__right{margin:0 0 ' + px(16) + '}' +
      P + ' .person-start__bottom{justify-content:center}' + P + ' .stv-pbio{text-align:left}}');
    return r.join('\n');
  }
  // ---- the schedule: a title, days with a grid of episode cards; or an empty state that says how to fill it
  function cssSchedule(c) {
    var t = c.t, B = c.B, tv = c.tv, glass = c.glass, S = B + ' .stv-tt', g = px(t.gutter), r = [];
    r.push(S + '__body{padding:' + tp(30, 12) + ' ' + px(t.margin) + ' ' + tp(80, 48) + '}');
    r.push(S + '__title{font-size:' + tp(56, 34) + ';font-weight:700;letter-spacing:-.01em;line-height:1.15}');
    r.push(S + '__sub{font-size:' + px(t.sub) + ';color:rgba(235,235,245,.6);margin-top:' + px(6) + '}');
    r.push(S + '__day{font-size:' + px(t.title) + ';font-weight:' + t.titleW + ';margin:' + tp(50, 30) + ' 0 ' + tp(20, 12) + '}');
    r.push(S + '__day span{font-weight:400;color:rgba(235,235,245,.55);margin-left:.5em}');
    // Apple's «See All» of episodes: 4 across on TVs, 3 on iPad, 1 on phones
    r.push(S + '__grid{display:flex;flex-wrap:wrap;margin-right:-' + g + '}');
    r.push(S + '__grid .stv-ep{width:calc(' + (tv ? 25 : 33.3333) + '% - ' + g + ');margin:0 ' + g + ' ' + g + ' 0}');
    r.push(PHONE + S + '__grid .stv-ep{width:calc(100% - ' + g + ')}}');
    // empty: an icon, what the page is for, how to fill it
    r.push(S + '__empty{display:flex;flex-direction:column;align-items:center;text-align:center;max-width:' + tp(900, 520) + ';margin:' + tp(110, 64) + ' auto 0}');
    r.push(S + '__icon{width:' + tp(96, 64) + ';height:' + tp(96, 64) + ';color:rgba(235,235,245,.45);margin-bottom:' + tp(24, 16) + '}');
    r.push(S + '__icon svg{width:100%;height:100%}');
    r.push(S + '__etitle{font-size:' + tp(38, 22) + ';font-weight:700;margin-bottom:' + tp(14, 8) + '}');
    r.push(S + '__etext{font-size:' + px(t.sub) + ';line-height:1.45;color:rgba(235,235,245,.65)}');
    r.push(S + '__btn{display:inline-flex;align-items:center;height:' + px(t.btnH * 0.8) + ';padding:0 ' + px(t.btnPad * 0.8) + ';margin-top:' + tp(32, 22) + ';border-radius:' + px(t.btnH) + ';' +
      glass + 'color:#fff;font-size:' + px(t.btnFont * 0.85) + ';font-weight:600;cursor:pointer}');
    r.push(S + '__btn.focus{background:#fff;color:#000}');
    if (!tv) r.push(S + '__btn:active{transform:scale(.97)}');
    return r.join('\n');
  }
  // ---- Lampa's «Торренты» page: a header strip (poster, title, year), the filter as chips, the releases
  // as Apple's list rows (see torRow)
  function cssTorrents(c) {
    var t = c.t, B = c.B, glass = c.glass, tv = c.tv, MOVE = c.MOVE, r = [];
    var P = B + ' .stv-torp', X = P + ' .explorer', M = px(t.margin), FADE = ',background-color .15s,color .15s';
    // one column: the strip, the chips, the list
    // any page built on Lampa's Explorer (torrents, UAFilms, online plugins) is ONE column, whatever the screen:
    // Lampa's own two columns (a 27% card + 73% files) only hide under 768px wide, so a phone turned sideways
    // got the card strip as a column and the episodes squeezed to its right
    r.push(B + ' .explorer.layer--width{display:flex!important;flex-direction:column!important;height:100%}');
    r.push(B + ' .explorer.layer--width > .explorer__left{display:block!important;width:auto!important;max-width:none!important;flex:none!important}');
    r.push(B + ' .explorer.layer--width > .explorer__left > .scroll{height:auto!important;max-height:none!important}');
    r.push(B + ' .explorer.layer--width > .explorer__left .scroll__content{padding:0!important}');
    r.push(B + ' .explorer.layer--width .explorer__card{display:none!important}');
    r.push(B + ' .explorer.layer--width .explorer__files-head .torrent-filter{justify-content:center}');
    r.push(B + ' .explorer.layer--width .explorer__files-head .scroll--horizontal .scroll__body{display:flex;justify-content:center;min-width:100%}');
    r.push(B + '.appletv-agnative-topnav .explorer.layer--width .explorer__files-head{padding:calc(env(safe-area-inset-top,0px)*0 + 1.2em) 0 .6em!important}');
    r.push(B + ' .explorer.layer--width > .explorer__files{width:auto!important;max-width:none!important;flex:1 1 auto!important;min-width:0!important;margin:0!important}');
    r.push(X + '{display:flex;flex-direction:column;height:100%}');
    r.push(X + '__left{display:block!important;width:auto!important;flex:none;padding:0 ' + M + '}');
    r.push(X + '__left > .scroll{height:auto!important}');
    r.push(X + '__left .scroll__content{padding:0!important}');
    r.push(X + '__files{flex:1;width:auto!important;min-width:0;padding:0}');
    r.push(X + '-card{position:relative;display:flex;flex-direction:column;min-height:' + tp(150, 96) + ';padding:' + tp(110, 80) + ' 0 ' + tp(20, 14) + ' ' + tp(124, 80) + '}');
    r.push(X + '-card__head{order:2;display:block;margin:0}');
    r.push(X + '-card__body{order:1;margin:0;padding:0}');
    r.push(X + '-card__head-left{position:absolute;left:0;bottom:' + tp(20, 14) + ';margin:0}');
    r.push(X + '-card__head-img{width:' + tp(100, 64) + ';height:' + tp(150, 96) + ';border-radius:' + px(t.cardR * 0.6) + ';overflow:hidden;margin:0}');
    r.push(X + '-card__head-img img{width:100%;height:100%;object-fit:cover;border-radius:0}');
    r.push(X + '-card__head-body{display:flex;align-items:center;flex-wrap:wrap;font-size:' + px(t.sub) + ';color:rgba(235,235,245,.7);margin:' + tp(6, 4) + ' 0 0;padding:0}');
    r.push(X + '-card__head-body > div{margin:0 ' + tp(14, 10) + ' 0 0;padding:0;font-size:1em}');
    r.push(X + '-card__head-rate{display:flex;align-items:center}' + X + '-card__head-rate svg{width:.9em;height:.9em;margin-right:.25em}');
    r.push(X + '-card__head-age{border:1px solid rgba(255,255,255,.5);border-radius:.25em;padding:0 .3em!important;font-size:.85em!important;line-height:1.35}');
    r.push(X + '-card__title{font-size:' + tp(48, 28) + ';font-weight:700;letter-spacing:-.01em;line-height:1.1;margin:0;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:1;overflow:hidden}');
    r.push(X + '-card__genres,' + X + '-card__descr{display:none}');
    // the chips: search, sort, filter, 4K / 1080p / UKR
    r.push(X + '__files-head{padding:0 0 ' + tp(10, 6) + '}');
    r.push(X + '__files-body .scroll__content{padding-top:' + tp(10, 6) + '!important}');
    // no fade at the list's top edge (Lampa's scroll mask): the first row in focus looked grey there
    r.push(X + '__files-body .scroll--mask{-webkit-mask-image:none;mask-image:none}');
    r.push(X + '__files-head .scroll__body{padding:' + tp(12, 6) + ' ' + M + '}');
    r.push(P + ' .torrent-filter{display:flex;align-items:center;margin:0;padding:0}');
    r.push(P + ' .torrent-filter .simple-button{display:inline-flex;align-items:center;height:' + tp(52, 34) + ';padding:0 ' + tp(26, 16) + ';margin:0 ' + tp(16, 10) + ' 0 0;' +
      'border-radius:' + px(40) + ';font-size:' + tp(25, 15) + ';font-weight:500;color:#fff;white-space:nowrap;flex-shrink:0;border:0;' + glass + MOVE + FADE + '}');
    // (Lampa's glass style paints its buttons with !important)
    r.push(P + ' .torrent-filter .simple-button{background-color:' + c.G + '!important}');
    r.push(P + ' .torrent-filter .simple-button > span{color:#fff;margin:0}');
    r.push(P + ' .torrent-filter .simple-button > div{background:none!important;border:0;padding:0;margin:0 0 0 .4em;font-size:1em;color:rgba(235,235,245,.6);max-width:' + tp(320, 200) + ';overflow:hidden;text-overflow:ellipsis;white-space:nowrap}');
    r.push(P + ' .torrent-filter .simple-button > div.hide{display:none}');
    r.push(P + ' .torrent-filter .simple-button > svg{width:1em;height:1em;flex-shrink:0}');
    r.push(P + ' .torrent-filter .filter--back,' + P + ' .torrent-filter .filter--search:not(.stv-has-q){width:' + tp(52, 34) + ';padding:0;justify-content:center}');
    r.push(P + ' .torrent-filter .filter--search:not(.stv-has-q) > div{display:none}');
    r.push(P + ' .torrent-filter .filter--back svg{width:.8em;height:.8em}');
    r.push(P + ' .torrent-filter .simple-button.stv-tq--on{background-color:#fff!important;color:#000;font-weight:600;box-shadow:none}');
    if (tv) r.push(P + ' .torrent-filter .simple-button.focus{background-color:#fff!important;color:#000;transform:scale(1.08);box-shadow:' + (L ? 'none' : '0 10px 24px rgba(0,0,0,.45)') + '}' +
      P + ' .torrent-filter .simple-button.focus > span,' + P + ' .torrent-filter .simple-button.focus > div{color:#000}' + P + ' .torrent-filter .simple-button.stv-tq--on:not(.focus){background-color:rgba(255,255,255,.85)!important}');
    else r.push(P + ' .torrent-filter .simple-button.focus{box-shadow:none}' + P + ' .torrent-filter .simple-button:active{transform:scale(.95)}');
    // the list
    r.push(P + ' .torrent-list{padding:' + tp(8, 4) + ' ' + M + ' ' + tp(60, 40) + '}');
    var ROW = 'margin:0 0 ' + tp(14, 10) + ';padding:' + tp(22, 14) + ' ' + tp(28, 18) + ';border-radius:' + px(t.rowR) + ';background:rgba(255,255,255,.07);border:0;' + MOVE + FADE;
    r.push(P + ' .watched-history{display:flex;align-items:center;' + ROW + ';font-size:' + tp(24, 15) + ';color:rgba(235,235,245,.7)}');
    r.push(P + ' .watched-history__icon{width:' + tp(30, 20) + ';height:' + tp(30, 20) + ';margin-right:' + tp(16, 10) + ';opacity:.7}' + P + ' .watched-history__icon svg{width:100%;height:100%}');
    r.push(P + ' .torrent-item{position:relative;' + ROW + '}');
    r.push(P + ' .torrent-item.stv-tor-on > .torrent-item__title,' + P + ' .torrent-item.stv-tor-on > .torrent-item__ffprobe,' + P + ' .torrent-item.stv-tor-on > .torrent-item__details{display:none}');
    r.push(B + ' .stv-tor{display:flex;align-items:center}');
    r.push(B + ' .stv-tor__l{flex:1;min-width:0}');
    r.push(B + ' .stv-tor__top{display:flex;align-items:center;min-width:0}');
    r.push(B + ' .stv-tor__q{flex-shrink:0;display:inline-block;border:1px solid rgba(255,255,255,.6);border-radius:.3em;padding:0 .35em;margin-right:.45em;font-size:' + px(t.cap2) + ';font-weight:700;line-height:1.5;letter-spacing:.02em}');
    r.push(B + ' .stv-tor__q--hi{background:#fff;color:#000;border-color:#fff}');
    r.push(B + ' .stv-tor__name{font-size:' + tp(28, 16) + ';font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}');
    r.push(B + ' .stv-tor__sub{font-size:' + tp(23, 14) + ';color:rgba(235,235,245,.72);margin-top:' + tp(6, 4) + ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis}');
    r.push(B + ' .stv-tor__meta{font-size:' + px(t.cap2) + ';color:rgba(235,235,245,.5);margin-top:' + tp(4, 3) + ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis}');
    r.push(B + ' .stv-tor__r{flex-shrink:0;text-align:right;margin-left:' + tp(28, 16) + '}');
    r.push(B + ' .stv-tor__size{font-size:' + tp(28, 16) + ';font-weight:600;white-space:nowrap}');
    r.push(B + ' .stv-tor__seeds{font-size:' + tp(23, 14) + ';font-weight:600;color:#30d158;margin-top:' + tp(6, 4) + ';white-space:nowrap}');
    r.push(B + ' .stv-tor__seeds--none{color:rgba(235,235,245,.4)}');
    r.push(P + ' .stv-tor__top .torrent-item__viewed{position:static;flex-shrink:0;display:inline-block;vertical-align:middle;margin-left:.4em;width:' + tp(26, 18) + ';height:' + tp(26, 18) + ';opacity:.8}');
    // a mark Lampa adds later (after a play, or «mark» in the long-press menu) goes into the top line
    // (torViewed); until then, or without a MutationObserver: small in the row's corner, not a line of its own
    r.push(P + ' .torrent-item.stv-tor-on > .torrent-item__viewed{position:absolute;left:' + tp(8, 5) + ';top:' + tp(8, 5) + ';width:' + tp(18, 13) + ';height:' + tp(18, 13) + ';margin:0;opacity:.8}');
    if (tv) {
      r.push(P + ' .torrent-item.focus,' + P + ' .watched-history.focus{background:#fff!important;background-image:none!important;color:#000;transform:scale(1.02);box-shadow:' + (L ? 'none' : '0 14px 30px rgba(0,0,0,.5)') + '}');
      r.push(P + ' .torrent-item.focus .stv-tor__sub,' + P + ' .torrent-item.focus .stv-tor__meta,' + P + ' .watched-history.focus{color:rgba(0,0,0,.65)}');
      r.push(P + ' .torrent-item.focus .stv-tor__q{border-color:rgba(0,0,0,.6)}' + P + ' .torrent-item.focus .stv-tor__q--hi{background:#000;color:#fff;border-color:#000}');
      r.push(P + ' .torrent-item.focus .stv-tor__seeds{color:#1a7f37}' + P + ' .torrent-item.focus .stv-tor__seeds--none{color:rgba(0,0,0,.4)}');
      r.push(P + ' .torrent-item.focus:after,' + P + ' .torrent-item.focus:before,' + P + ' .watched-history.focus:after,' + P + ' .watched-history.focus:before{display:none}');
    } else {
      r.push(P + ' .torrent-item.focus,' + P + ' .watched-history.focus{background:rgba(255,255,255,.07);box-shadow:none}');
      r.push(P + ' .torrent-item:active,' + P + ' .watched-history:active{transform:scale(.98);background:rgba(255,255,255,.12)}');
    }
    // the files of a release (Lampa's window after a tap): the same rows
    r.push(B + ' .torrent-file,' + B + ' .torrent-serial{' + ROW + '}');
    r.push(B + ' .torrent-file__title,' + B + ' .torrent-serial__title{font-size:' + tp(26, 15) + ';font-weight:600}');
    r.push(B + ' .torrent-file__size,' + B + ' .torrent-serial__size,' + B + ' .torrent-serial__line{font-size:' + tp(22, 13) + ';color:rgba(235,235,245,.6)}');
    r.push(B + ' .torrent-serial__img{border-radius:' + px(t.cardR * 0.6) + '}');
    if (tv) r.push(B + ' .torrent-file.focus,' + B + ' .torrent-serial.focus{background:#fff;color:#000}' + B + ' .torrent-file.focus .torrent-file__size,' + B + ' .torrent-serial.focus .torrent-serial__size,' + B + ' .torrent-serial.focus .torrent-serial__line{color:rgba(0,0,0,.6)}');
    return r.join('\n');
  }
  function cssBars(c) {
    var B = c.B, glass = c.glass, tv = c.tv, r = [];
    // the profiles button of the server's syncpro plugin draws an emoji (👤): TVs without an emoji
    // font show a box. The same person drawn as an icon instead
    var PERSON = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='%23fff'%3E%3Ccircle cx='12' cy='8' r='4'/%3E%3Cpath d='M4 20c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5z'/%3E%3C/svg%3E\")";
    r.push(B + ' .open--syncpro-profile > span{font-size:0!important;width:' + tp(44, 30) + '!important;height:' + tp(44, 30) + '!important;background-image:' + PERSON + '!important;background-repeat:no-repeat!important;background-position:center!important;background-size:60%!important}');   // (!important: its own inline style; the em size went with the font)
    if (!tv) {
      var NB = B + ' .navigation-bar';
      // 0 wide and 0 high: in landscape Lampa moves its bar to the right edge and takes the bar's width off
      // the page (a bar across the screen left the pages 0 wide: everything gone after turning the phone)
      r.push(NB + ',' + B + '.orientation--landscape .navigation-bar{top:0;bottom:auto;left:50%;right:auto;width:0;min-width:0;height:0;padding:0;border:0;display:block;overflow:visible;z-index:16}');
      // a row in landscape too: Lampa stacks the phone's landscape bar in a column (stronger selector than NB's)
      // on the header's middle line: Lampa centres its menu button and circles in a header 0.5em + 3em +
      // 0.5em high (its middle 2em down); the pill is 36 + 2 × 4 high
      var midTop = 2 * c.t.base - 36 / 2;  // (snack-header.js re-centres it with the header scale)
      r.push(NB + ' .navigation-bar__body,' + B + '.orientation--landscape .navigation-bar .navigation-bar__body{position:absolute;top:' + px(midTop) + ';left:0;width:auto;height:auto;white-space:nowrap;transform:translateX(-50%);flex-direction:row;padding:' + px(3) + ';border-radius:' + px(40) + ';' + glass + '}');
      r.push(NB + ' .navigation-bar__item{display:flex;align-items:center;height:' + px(36) + ';padding:0 ' + px(16) + ';margin:0 ' + px(1) + ';border-radius:' + px(40) + ';color:rgba(235,235,245,.72);cursor:pointer}');
      r.push(NB + ' .navigation-bar__icon{width:' + px(18) + ';height:' + px(18) + ';margin:0}');
      r.push(NB + ' .navigation-bar__label{font-size:' + px(15) + ';font-weight:600;margin:0}');
      r.push(NB + ' .navigation-bar__item[data-action=main] .navigation-bar__icon,' + NB + ' .navigation-bar__item[data-action=settings] .navigation-bar__icon{display:none}');
      r.push(NB + ' .navigation-bar__item[data-action=search] .navigation-bar__label,' + NB + ' .navigation-bar__item[data-action=back] .navigation-bar__label{display:none}');
      r.push(NB + ' .navigation-bar__item[data-action=back]{order:-1;padding:0 ' + px(11) + '}');
      r.push(NB + ' .navigation-bar__item[data-action=search]{order:9;padding:0 ' + px(11) + '}');
      r.push(B + '.stv-at-main:not(.settings--open):not(.search--open) .navigation-bar__item[data-action=main],' + B + '.settings--open .navigation-bar__item[data-action=settings],' + B + '.search--open .navigation-bar__item[data-action=search]{background:rgba(255,255,255,.2);color:#fff}');
      r.push(NB + ' .navigation-bar__item:active{background:rgba(255,255,255,.28)}');
    }
    // TVs: the header's circles step aside while the page is scrolled (Apple keeps the top clear)
    if (tv) r.push(B + '.stv-scrolled .head__actions{opacity:0;transition:opacity .25s}');
    return r.join('\n');
  }

  // ---------- the theme on / off ----------
  // AppleTV AGNative draws the posters (its own switch «appletv_agnative_topnav_enabled», on by default)
  function agnOwnsCards() {
    try { return Lampa.Storage.get('appletv_agnative_topnav_enabled', 'on') !== 'off'; } catch (e) { return true; }
  }
  var styleEl = null, styleKey = '', started = false;
  function bodyClasses(on) {
    var b = document.body.classList, list = ['stv-agn-cards', 'stv', 'stv--ipad', 'stv--tv', 'stv--lite', 'stv-react', 'stv-tech', 'stv-shots', 'stv-head', 'stv-noplay', 'stv-titles'];
    list.forEach(function (c) { b.remove(c); });
    if (!on) return;
    b.add('stv'); b.add('stv--' + M);
    if (L) b.add('stv--lite');
    if (!opt(K.react)) b.add('stv-react');
    if (!opt(K.tech)) b.add('stv-tech');
    if (!opt(K.shots)) b.add('stv-shots');
    if (opt(K.head)) b.add('stv-head');
    if (opt(K.titles)) b.add('stv-titles');
    // posters in rows/grids belong to the built-in AppleTV AGNative (its settings: size, landscape/portrait, logo, rating)
    if (agnOwnsCards()) b.add('stv-agn-cards');
    if (noPlay()) b.add('stv-noplay');
    askServer();
  }
  // Lampa's own «Watch» is hidden (unless the viewer wants it) only while Autopilot has a server: without
  // one (stock Lampa) it is the way into the viewer's other online plugins. apBase: Autopilot's answer,
  // null = not known yet (hidden, as with a server: no flash in the usual case), '' = none
  var apBase = null;
  function apHasServer() { return !!window.alc_auto_api && apBase !== ''; }
  function noPlay() { return !opt(K.play) && apHasServer(); }
  function askServer() {
    if (typeof window.alc_auto_server !== 'function') return;   // an older Autopilot: as before
    try {
      window.alc_auto_server(function (b) {
        b = b || '';
        if (b === apBase) return;
        apBase = b;
        if (!themeOn()) return;
        document.body.classList.toggle('stv-noplay', noPlay());
        // the card open now: Lampa's Play comes out of «⋯» (no server) or goes back into it
        try { var a = Lampa.Activity.active(); if (a && a.component === 'full' && a.activity) markButtons(a.activity.render()); } catch (e) {}
      });
    } catch (e) {}
  }
  function measure() {
    M = mode(); L = lite();
    var f = parseFloat(window.getComputedStyle(document.body).fontSize) || T[M].base;
    k = f / T[M].base;
  }
  function themeWanted() { return !!opt(K.on); }
  function apply() {
    var on = themeWanted();
    measure();
    bodyClasses(on);
    if (!styleEl) { styleEl = document.createElement('style'); styleEl.id = 'snack-tv-css'; document.head.appendChild(styleEl); }
    // css() depends on the look, the scale and the screen height only: settings that switch body
    // classes (and resize_end without a size change) leave the sheet as it is
    var key = on ? [M, L, k, window.innerHeight, BASE].join('|') : '';
    if (key !== styleKey) { styleKey = key; styleEl.textContent = on ? css() : ''; }
    if (!on) document.body.classList.remove('stv-float-head'); else floatHead();
    fixOptions(on);
    try { if (Lampa.Layer && Lampa.Layer.update) Lampa.Layer.update(); } catch (e) {}
  }
  // Movily: the options must win over the other modules' !important rules (the header module forces the
  // reactions on, the dock module hides every .card__title). One last <style>, always the last in <head>
  function fixOptions(on) {
    var el = document.getElementById('movily-options-css');
    if (!el) { el = document.createElement('style'); el.id = 'movily-options-css'; }
    if (el.parentNode !== document.head || document.head.lastElementChild !== el) document.head.appendChild(el);
    if (!on) { el.textContent = ''; return; }
    var B = 'body.stv', r = [];
    // «Show reactions» off: no reactions row on the card
    r.push(B + '.stv-react .full-start-new__reactions,' + B + '.stv-react .full-start-new .button--reaction{display:none!important}');
    // «Titles under posters» on: the title under every poster (rows and grids), the row has room for it
    var T2 = 'body.stv:not(.stv-agn-cards)' + '.stv-titles .card:not(.card--wide):not(.card--collection)';
    r.push('body.stv:not(.stv-agn-cards)' + '.stv-titles .card:not(.card--wide) .card__title{display:block!important;position:absolute!important;left:0;right:0;top:100%;margin-top:6px;opacity:1!important;visibility:visible!important;' +
      'font-size:12px;font-weight:600;line-height:1.25;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-height:none;-webkit-line-clamp:unset;color:#fff}');
    r.push(T2 + '{margin-bottom:26px}');
    r.push(B + '.stv-titles .items-line .scroll--horizontal,' + B + '.stv-titles .items-line .scroll--horizontal .scroll__content,' + B + '.stv-titles .items-line .scroll--horizontal .scroll__body{overflow:visible}');
    r.push('body.stv:not(.stv-agn-cards)' + '.stv-titles .category-full .card:not(.card--wide),' + 'body.stv:not(.stv-agn-cards)' + '.stv-titles .mapping--grid > .card:not(.card--wide){padding-bottom:30px!important}');
    r.push('body.stv:not(.stv-agn-cards)' + '.stv-titles .category-full .card:not(.card--wide) .card__title,' + 'body.stv:not(.stv-agn-cards)' + '.stv-titles .mapping--grid > .card:not(.card--wide) .card__title{top:auto!important;bottom:6px}');
    el.textContent = r.join('\n');
  }
  function themeOn() { return document.body.classList.contains('stv'); }
  function guard(fn) { return function (e) { try { if (themeOn()) fn(e); } catch (x) { log(x && x.message); } }; }
  // ================= full card =================
  function metaLine(m, render) {
    var parts = [], serial = kindOf(m) === 'tv';
    parts.push('<span>' + esc(kindLabel(m)) + '</span>');
    (m.genres || []).slice(0, 2).forEach(function (g) { if (g && g.name) parts.push('<span>' + esc(capFirst(g.name)) + '</span>'); });
    var y = yearOf(m); if (y) parts.push('<span>' + esc(y) + '</span>');
    if (serial && m.number_of_seasons) parts.push('<span>' + esc(tr('seasons_n', m.number_of_seasons)) + '</span>');
    else if (!serial && m.runtime) parts.push('<span>' + esc(runtimeText(m.runtime)) + '</span>');
    var pg = render.find('.full-start__pg').first().text().trim();
    if (pg) parts.push('<span><span class="stv-badge">' + esc(pg) + '</span></span>');
    if (hasUa(m)) parts.push('<span class="stv-ua"><span class="stv-badge">UA</span></span>');
    return '<div class="stv-meta">' + parts.join('') + '</div>';
  }
  function descBlock(m) {
    var text = plainText(m.overview);
    if (!text) return null;
    var el = $('<div class="stv-desc"><div class="stv-desc__text"></div><div class="stv-desc__more"></div></div>');
    el.find('.stv-desc__text').text(text);
    el.find('.stv-desc__more').text(tr('more'));
    if (text.length > (M === 'tv' ? 220 : 180)) el.addClass('long');
    el.on('click', function () { el.toggleClass('open'); el.find('.stv-desc__more').text(el.hasClass('open') ? tr('less') : tr('more')); });
    return el;
  }
  // ---- the card's buttons, Apple's row: the white capsule (Autopilot's, else Lampa's Play), then round
  // buttons always in this order - Trailer, Favourites, Torrents, Subscribe (the pack's bell; Lampa's
  // CUB one when the bell is not there), «⋯». What is missing is left out. Everything else on the card
  // (Lampa's Play beside Autopilot, reactions, Shots, the CUB subscribe beside the bell, other plugins'
  // buttons) goes into «⋯»: Lampa's own «⋯» list (its «options» event), or ours on a Lampa without it.
  // No labels under the round buttons: TVs show the focused one's name, touch a long press (tipFor)
  var ROW = ['.button--alc-trailer', '.button--book', '.button--movily-like', '.button--alc-torrent'];
  var DOTS = '<svg viewBox="0 0 24 24" width="24" height="24"><circle cx="5" cy="12" r="2.2" fill="currentColor"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/><circle cx="19" cy="12" r="2.2" fill="currentColor"/></svg>';
  var SOUND = '<svg class="mvt-row-sound-on" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg><svg class="mvt-row-sound-off" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M22 9l-6 6"/><path d="M16 9l6 6"/></svg><span></span>';
  function toggleTrailerSound() {
    try {
      if (typeof window.__movily_toggle_trailer_sound === 'function') return window.__movily_toggle_trailer_sound();
      var overlay = document.querySelector('.mvt-sound.show');
      if (overlay) { overlay.click(); return true; }
    } catch (e) {}
    return false;
  }
  function ensureSoundButton(box) {
    var b = box.children('.button--movily-sound').first();
    if (!b.length) {
      b = $('<div class="full-start__button selector button--movily-sound mvt-row-sound-pending mvt-row-sound-muted" title="' + tr('sound') + '" aria-label="' + tr('sound') + '">' + SOUND + '</div>');
      var lastTap = 0;
      b.on('hover:enter click', function (e) {
        var now = Date.now();
        if (now - lastTap < 350) return;
        lastTap = now;
        if (e && e.type === 'click') e.preventDefault();
        toggleTrailerSound();
      });
      var bell = box.children('.button--subscribe').first();
      if (bell.length) bell.after(b); else box.children('.button--options').first().before(b);
    }
    b.children('span').text(tr('sound'));
    return b;
  }
  function markButtons(render) {
    document.body.classList.toggle('stv-noplay', noPlay());
    var box = render.find('.full-start-new__buttons').first();
    if (!box.length) return;
    liftSources(render, box);
    var all = box.children('.full-start__button');
    all.removeClass('stv-primary stv-more');
    // the remote skips what «⋯» holds (Lampa focuses the first .selector, hidden or not)
    all.each(function () { if (this.stv_unsel) { this.stv_unsel = false; this.classList.add('selector'); } });
    var main = box.children('.button--alc-auto:not(.hide)').first();
    if (!main.length) main = box.children('.button--priority:not(.hide)').first();
    // Movily: hide Lampa's «Watch» capsule; playback sources remain available in the round row.
    main.addClass('hide').removeClass('stv-primary');
    var sp = main.children('span')[0];
    if (sp && /S\d+E\d+/.test(sp.textContent)) sp.textContent = se(sp.textContent);
    var row = [];
    var add = function (sel) { var x = box.children(sel).not('.hide').not(main)[0]; if (x && row.indexOf(x) < 0) row.push(x); return !!x; };
    // Movily: the sources come first, then the rest (favourites, bell ...), «⋯» last
    box.children('.mv-src').not('.hide').each(function () { if (row.indexOf(this) < 0) row.push(this); });
    // the bell is always in the row: Lampa unhides it only when CUB answers, sometimes late or never
    box.children('.button--subscribe').removeClass('hide');
    // Movily: keep the trailer sound control immediately after the bell, like the mobile reference layout
    ensureSoundButton(box);
    // Lampa's own Play beside Autopilot's: in «⋯» only while Autopilot has a server and the viewer did
    // not ask for it (the setting); otherwise in the row (the way into the other online plugins)
    ROW.forEach(add);
    if (!add('.button--snack-sub')) add('.button--subscribe');
    add('.button--movily-sound');
    var more = moreButton(box);
    row.push(more[0]);
    all = box.children('.full-start__button');
    all.each(function () {
      if (this === main[0]) { this.classList.add('hide'); return; }
      if (row.indexOf(this) >= 0) return;
      this.classList.add('stv-more');
      if (this.classList.contains('selector')) { this.stv_unsel = true; this.classList.remove('selector'); }
    });
    // the row first, in its order: the order on screen is the order of the remote (moved only when it differs)
    var now = all.get().slice(0, row.length);
    if (now.some(function (x, i) { return x !== row[i]; })) for (var i = row.length - 1; i >= 0; i--) box.prepend(row[i]);
    if (M !== 'tv') row.forEach(function (x) { if (x !== main[0]) tipFor(x); });
    // the moves above are ours: not a reason for the observer (themeFull) to run this again
    if (box[0].stv_obs) box[0].stv_obs.takeRecords();
  }
  // Movily: no «Watch» capsule. The sources (online plugins: UAFresh, L-vid ...) sit in Lampa's hidden
  // .buttons--container; we move them into the round row (the buttons themselves, so their handlers stay)
  var SRC_SKIP = /\b(view--torrent|view--trailer|button--priority)\b/;
  function liftSources(render, box) {
    var cont = render.find('.buttons--container').first();
    if (!cont.length) return;
    cont.children('.full-start__button').each(function () {
      if (SRC_SKIP.test(this.className) || this.classList.contains('mv-src')) return;
      this.classList.add('mv-src');
      if (!this.classList.contains('selector')) this.classList.add('selector');
      var more = box.children('.button--options').first();
      if (more.length) more.before(this); else box.append(this);
    });
    // Lampa hides/shows «Watch» by the count of sources; we never show it
    box.children('.button--play').addClass('hide');
  }
  // a button's name: its label, else the hidden ones' known names
  function buttonName(el) {
    var t = $(el).children('span').text().trim() || $(el).text().trim() || el.getAttribute('title') || '';
    if (!t && el.classList.contains('button--reaction')) t = tr('h_react');
    if (!t && el.classList.contains('button--stv-more')) t = tr('b_more');
    return t;
  }
  // «⋯»: Lampa's own (its list is built by the «options» event: moreItems adds the hidden buttons), else
  // ours with the same list. The label (TVs show it under the focused button) is ours
  function moreButton(box) {
    var b = box.children('.button--options').first();
    if (!b.length) b = box.children('.button--stv-more').first();
    if (!b.length) b = newMoreButton(box);
    if (!b.children('span').length) b.append('<span></span>');
    b.children('span').text(tr('b_more'));
    return b;
  }
  function newMoreButton(box) {
    var b = $('<div class="full-start__button selector button--stv-more">' + DOTS + '</div>');
    b.on('hover:enter', function () {
      var ctl = Lampa.Controller.enabled().name, items = moreItems(box, ctl);
      if (!items.length) return;
      Lampa.Select.show({ title: tr('b_more'), items: items,
        onSelect: function () { Lampa.Controller.toggle(ctl); },
        onBack: function () { Lampa.Controller.toggle(ctl); } });
    });
    return b;
  }
  // the list of «⋯»: the buttons the row leaves out (each runs as its button does), Autopilot's menu
  function moreItems(box, ctl) {
    var items = [], bell = box.children('.button--snack-sub').length;
    var item = function (el) {
      var t = buttonName(el), icon = $(el).children('svg').prop('outerHTML');
      if (!t) return;
      if (bell && el.classList.contains('button--subscribe')) t += ' · CUB';   // the bell in the row subscribes too
      items.push({ title: t, template: icon ? 'selectbox_icon' : 'selectbox_item', icon: icon,
        onSelect: function () { Lampa.Controller.toggle(ctl); $(el).trigger('hover:enter'); } });
    };
    box.children('.full-start__button.stv-more').each(function () {
      if (this.classList.contains('hide') || this.classList.contains('button--options')) return;
      // Lampa's Play is a list of the sources (online plugins, torrents, trailers, Shots); while it is
      // hidden for Autopilot they are listed here one by one, but for what the row has already
      if (this.classList.contains('button--play') && noPlay()) {
        box.closest('.full-start-new').find('.buttons--container > .full-start__button').not('.hide').each(function () {
          if (this.classList.contains('view--torrent') && box.children('.button--alc-torrent').length) return;
          if (this.classList.contains('view--trailer') && box.children('.button--alc-trailer').length) return;
          item(this);
        });
        return;
      }
      item(this);
    });
    var ap = box.children('.button--alc-auto').first();
    if (ap.length) items.push({ title: tr('b_auto_set'), onSelect: function () { Lampa.Controller.toggle(ctl); ap.trigger('hover:long'); } });
    return items;
  }
  // Lampa's «⋯» was pressed: the hidden buttons first, then what other plugins add, then Lampa's own
  function moreOptions(e) {
    var html = e.link && e.link.html, box = html ? $(html).find('.full-start-new__buttons').first() : $();
    if (!box.length || !e.options || !box.closest('.stv-full').length) return;
    var ctl = 'full_start';
    try { ctl = Lampa.Controller.enabled().name; } catch (x) {}
    var mine = moreItems(box, ctl);
    for (var i = mine.length - 1; i >= 0; i--) e.options.unshift(mine[i]);
  }
  // touch: a long press on a round button shows its name over it a moment (iOS's tooltip)
  var tipEl = null, tipT = 0;
  function tipFor(el) {
    if (el.stv_tip) return;
    el.stv_tip = true;
    $(el).on('hover:long', function () {
      if (!themeOn() || M === 'tv' || el.classList.contains('stv-primary')) return;
      var t = buttonName(el);
      if (!t) return;
      if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'stv-tip'; document.body.appendChild(tipEl); }
      tipEl.textContent = t;
      tipEl.classList.add('on');
      var r = el.getBoundingClientRect(), w = tipEl.offsetWidth, h = tipEl.offsetHeight;
      tipEl.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
      tipEl.style.top = Math.max(8, r.top - h - 10) + 'px';
      clearTimeout(tipT);
      tipT = setTimeout(function () { tipEl.classList.remove('on'); }, 2200);
    });
  }
  function themeFull(e) {
    var render = e.object.activity.render(), movie = (e.data && e.data.movie) || e.object.card || {};
    var start = render.find('.full-start-new').first();
    if (!start.length) return;   // another layout of the card: Lampa's look stays
    render.addClass('stv-full');
    // scrim over the backdrop
    var bg = render.find('.full-start__background').first();
    var ownPosterBg = null;
    // Lampa draws no background picture on screens under 790 px (phones): the theme adds one in the same
    // place, so the page has its picture and «Трейлеры» its spot for the background trailer
    if (!bg.length) {
      var holder0 = start.closest('.scroll').parent();
      var path = portrait() && movie.poster_path ? movie.poster_path : movie.backdrop_path;
      if (holder0.length && path) {
        var own = new Image();
        var isPoster = path !== movie.backdrop_path;
        own.className = 'full-start__background stv-own-bg' + (isPoster ? ' stv-own-bg--poster' : '');
        own.alt = '';
        own.onload = function () { own.classList.add('loaded'); };
        own.src = img(path, isPoster ? tmdbSize('poster', window.innerWidth) : tmdbSize('backdrop', window.innerWidth));
        holder0.prepend(own);
        if (isPoster) ownPosterBg = own;
        bg = $(own);
      }
    }
    if (bg.length && !render.find('.stv-scrim').length) bg.after('<div class="stv-scrim"></div>');
    // the backdrop and the scrim sit at z-index -1: their container gets its own stacking layer, else
    // they go under the page colour of the activity
    if (bg.length) { var holder = bg[0].parentNode; if (window.getComputedStyle(holder).position === 'static') holder.style.position = 'relative'; holder.style.zIndex = '0'; holder.style.overflow = 'hidden'; }
    // The card shows the TMDB text logo (from the posters/images). While it loads, or when the title has none,
    // the text stays: title -> name -> original_title -> original_name.
    var title = start.find('.full-start-new__title').first();
    if (title.length) {
      title[0].style.display = '';
      var posterTitle = textTitle(movie) || title.text().trim();
      title[0].classList.remove('stv-has-logo');
      title[0].textContent = '';
      if (posterTitle) {
        var textLogo = document.createElement('span');
        textLogo.className = 'stv-text-logo';
        textLogo.textContent = posterTitle;
        title[0].appendChild(textLogo);
      }
      titleLen(title[0], posterTitle || title.text());
      if (!title.find('img.stv-logo').length) {
        var tEl = title[0];
        // the same logo the posters in the rows use: always asked from TMDB /images (not the card's own partial data)
        var logoMovie = { id: movie.id, source: movie.source, media_type: movie.media_type, name: movie.name, original_name: movie.original_name, first_air_date: movie.first_air_date, number_of_seasons: movie.number_of_seasons, title: movie.title, original_title: movie.original_title, release_date: movie.release_date };
        logoInto(tEl, logoMovie, tmdbSize('logo', T[M].logoW * k), null, null, function () { return inDoc(tEl); }, function () {
          // no TMDB text logo: the poster has the title printed on it, so show that poster as is
          // (not the "clean" one) and drop the text title above it, exactly as the rows do
          if (!portrait() || !ownPosterBg || !movie.poster_path) return false;
          ownPosterBg.src = img(movie.poster_path, tmdbSize('poster', window.innerWidth));
          tEl.style.display = 'none';
          return true;
        }, function () {
          // logo loaded: the text title is replaced by the picture
          // the big text becomes the small plain title UNDER the logo picture (the class snack-header.js styles),
          // made here at once so nothing is rebuilt after the logo appears
          var spans = tEl.querySelectorAll('.stv-text-logo');
          Array.prototype.forEach.call(spans, function (n) { n.parentNode.removeChild(n); });
          if (posterTitle && !tEl.querySelector('.snack-title-text')) {
            var plain = document.createElement('div');
            plain.className = 'snack-title-text';
            plain.textContent = posterTitle;
            tEl.appendChild(plain);
          }
          if (portrait() && ownPosterBg && movie.poster_path) {
            var clean = cleanPoster(movie);
            if (clean && clean !== movie.poster_path) ownPosterBg.src = img(clean, tmdbSize('poster', window.innerWidth));
          }
        });
      }
    }
    // meta line + description above the rate line
    var right = start.find('.full-start-new__right').first();
    if (!right.find('.stv-meta').length) {
      var meta = $(metaLine(movie, start));
      title.after(meta);
      // the ratings (TMDB, and IMDb / KP when Lampa fills them) join the meta line
      var rl = start.find('.full-start-new__rate-line').first();
      if (rl.length) { var ua = meta.find('.stv-ua'); if (ua.length) ua.before(rl); else meta.append(rl); }
      var d = descBlock(movie);
      if (d) meta.after(d);
    }
    askServer();   // a server found / lost since (Autopilot keeps «none» for a minute)
    markButtons(render);
    // the pack's and other plugins' buttons come on the same event (before or after this) or later
    var bx = render.find('.full-start-new__buttons')[0];
    if (bx && !bx.stv_obs && window.MutationObserver) {
      var due = 0;
      bx.stv_obs = new MutationObserver(function () {
        if (due) return;
        due = setTimeout(function () { due = 0; try { if (themeOn() && inDoc(bx)) markButtons(render); } catch (x) {} }, 30);
      });
      bx.stv_obs.observe(bx, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    }
    // sources (online plugins) arrive in Lampa's hidden .buttons--container, sometimes after the card is drawn
    var sc = render.find('.buttons--container')[0];
    if (sc && !sc.mv_obs && window.MutationObserver) {
      var due2 = 0;
      sc.mv_obs = new MutationObserver(function () {
        if (due2) return;
        due2 = setTimeout(function () { due2 = 0; try { if (themeOn() && inDoc(sc)) markButtons(render); } catch (x) {} }, 30);
      });
      sc.mv_obs.observe(sc, { childList: true });
    }
    // the page colour from the backdrop
    tintOf(movie.backdrop_path, function (col) {
      if (!col) return;
      var el = render[0];
      el.style.setProperty('--stv-bg', deep(col, 0.16));
      el.style.setProperty('--stv-bg-a6', deepA(col, 0.16, 0.62));
    });
  }

  // Apple's order of the rows: the info, episodes, cast, related; "About" (Lampa's description with
  // the details) last. CUB comments go with the reactions. Done on the row list before Lampa builds
  // it, so the remote moves through the rows in the order they are shown.
  var FIRST = { start: 0, episodes: 1, persons: 2, cards: 3, metadata_chart: 4, metadata_tags: 4, description: 6, discuss: 7 };
  function rowName(x) { return Object.prototype.toString.call(x) === '[object Array]' ? x[0] : x; }
  function reorderRows(link) {
    if (!link || typeof link.build !== 'function' || link.stv_rows) return;
    link.stv_rows = true;
    var orig = link.build;
    link.build = function (data) {
      try {
        if (themeOn() && this.rows && this.rows.length && rowName(this.rows[0]) === 'start') {
          var rows = this.rows.slice(), hide = !opt(K.react);
          rows = rows.filter(function (x) { return !(hide && rowName(x) === 'discuss'); });
          rows = rows.map(function (x, i) { return [x, i]; }).sort(function (a, b) {
            var fa = FIRST[rowName(a[0])], fb = FIRST[rowName(b[0])];
            fa = fa === undefined ? 5 : fa; fb = fb === undefined ? 5 : fb;
            return fa - fb || a[1] - b[1];
          }).map(function (x) { return x[0]; });
          this.rows.length = 0;
          Array.prototype.push.apply(this.rows, rows);
          data = this.rows.slice(0, this.view || 3);
        }
      } catch (e) { log(e && e.message); }
      return orig.call(this, data);
    };
  }

  // ---------- watch progress: Lampa's timelines (the card's episode row and Home's «Up Next») ----------
  function epHash(m, s, e) {
    var name = m.original_name || m.original_title || m.name || '';
    return Lampa.Utils.hash([s, s > 10 ? ':' : '', e, name].join(''));
  }
  function epView(m, s, e) { try { return Lampa.Timeline.view(epHash(m, s, e)) || {}; } catch (x) { return {}; } }
  // a movie's progress (Lampa keys it by the original title, as Autopilot's timelineHash does)
  function movieView(m) { try { return Lampa.Timeline.view(Lampa.Utils.hash(m.original_title || m.title || '')) || {}; } catch (x) { return {}; } }
  function seasonsList(m) {
    var out = [];
    (m.seasons || []).forEach(function (x) { var n = parseInt(x.season_number, 10); if (n > 0 && (x.episode_count || 0) > 0) out.push(n); });
    if (!out.length && m.number_of_seasons) for (var i = 1; i <= m.number_of_seasons; i++) out.push(i);
    return out.sort(function (a, b) { return a - b; });
  }
  // The furthest episode with any progress, from Lampa's own timelines (Autopilot's rule: an earlier
  // episode reopened later does not move it back): {s, e, pct, left (minutes)} or null. Any season: a
  // series started from season 4 is found there.
  // Read-only (Timeline.view); seasons from the card, else up to 12; a season's scan stops after a run
  // of episodes never started. first: the first episode with progress ends the scan (anyWatched).
  function lastWatched(m, first) {
    var best = null, seasons = parseInt(m.number_of_seasons, 10) || 12;
    seasons = Math.min(seasons, 30);
    for (var s = 1; s <= seasons; s++) {
      var miss = 0, max = s === 1 ? 120 : 60;
      for (var e = 1; e <= max; e++) {
        var v = epView(m, s, e);
        if (v.percent > 0) {
          if (first) return { s: s, e: e };
          miss = 0;
          if (!best || s > best.s || (s === best.s && e > best.e))
            best = { s: s, e: e, pct: v.percent, left: v.duration && v.time ? Math.round((v.duration - v.time) / 60) : 0 };
        } else if (++miss > 10 && e > 10) break;
      }
    }
    return best;
  }
  // any episode with progress (lastWatched's answer as a yes / no, without scanning on)
  function anyWatched(m) { return !!lastWatched(m, true); }
  // what comes after a watched episode: the next one, or the next season's first (when the card knows
  // the season's length)
  function nextAfter(m, s, e) {
    var count = 0;
    (m.seasons || []).forEach(function (x) { if (parseInt(x.season_number, 10) === s) count = x.episode_count || 0; });
    if (count && e >= count && s < (parseInt(m.number_of_seasons, 10) || 0)) return { s: s + 1, e: 1 };
    return { s: s, e: e + 1 };
  }
  // the season and episode to show first: the furthest episode watched (or the next one when it was watched
  // to the end), else what "Continue · S2E5" would play
  // lw: lastWatched(m) when the caller has it already (the scan is the costly part)
  function startPoint(m, fallbackSeason, lw) {
    try {
      if (lw === undefined) lw = lastWatched(m);
      if (lw) { if (lw.pct < 90) return { s: lw.s, e: lw.e }; var nx = nextAfter(m, lw.s, lw.e); return { s: nx.s, e: nx.e }; }
    } catch (x) {}
    try {
      var a = autoApi('label');
      if (a) { var l = a.label(m); if (l && l.season) return { s: l.season, e: l.episode }; }
    } catch (x) {}
    try {
      var w = watchedLast()[titleHash(m)];
      if (w && w.season) return { s: parseInt(w.season, 10), e: parseInt(w.episode, 10) || 1 };
    } catch (x) {}
    return { s: fallbackSeason || 1, e: 1 };
  }
  function playEpisode(m, s, e, render) {
    var a = autoApi('playEpisode');
    if (a) { a.playEpisode(m, s, e); return; }
    // no Autopilot: Lampa's own Play (its source menu)
    var play = render.find('.button--play').first();
    if (play.length) play.trigger('hover:enter');
  }
  // ---------- the episode row: stills, number, title, runtime, progress; a tap plays that episode ----------
  // Episode titles as Autopilot names them: TMDB answers "<word> 15" when an episode has no title in
  // the interface language; such titles (and titles in a script the interface language does not use)
  // take the English title, then the original-language one if it is readable in the interface script.
  // Nothing readable: no title line (the card says «СЕРИЯ 15» already). An empty description takes the
  // English one. The extra requests only for seasons that need them (one per language, cached).
  var PLACEHOLDER = /^[^\d]{1,24}\s\d{1,4}$/;
  var SCRIPTS = { cyr: /[\u0400-\u04FF]/g, cjk: /[\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF]/g, lat: /[A-Za-z\u00C0-\u024F]/g };
  function scriptOf(str) {
    var best = '', n = 0;
    for (var k2 in SCRIPTS) { var c = (String(str || '').match(SCRIPTS[k2]) || []).length; if (c > n) { n = c; best = k2; } }
    return best;
  }
  var uiScriptMemo = '';
  function uiScript() {
    if (uiScriptMemo) return uiScriptMemo;
    var l = uiLang(), name = '';
    try { if (window.Intl && Intl.DisplayNames) name = new Intl.DisplayNames([l], { type: 'language' }).of(l); } catch (e) {}
    uiScriptMemo = scriptOf(name) || (/^(ru|uk|be|bg|sr|kk)$/.test(l) ? 'cyr' : 'lat');
    return uiScriptMemo;
  }
  function goodName(n, ui) { if (!n || PLACEHOLDER.test(String(n).trim())) return false; var sc = scriptOf(n); return !sc || sc === ui; }
  // no description: empty, or blanks / emoji only (stv_txt: the overview as shown, see fillNames)
  function noText(e) { return !e.stv_txt; }
  // the names and descriptions the interface can show (TMDB's other languages for what is missing);
  // stv_txt / stv_name: the overview / name as plainText, once per episode, for the cards
  function fillNames(m, n, eps, cb) {
    var ui = uiScript();
    var done = function () { eps.forEach(function (e) { e.stv_name = plainText(e.name); }); cb(eps); };
    eps.forEach(function (e) { e.stv_txt = plainText(e.overview); });
    var bad = eps.filter(function (e) { return !goodName(e.name, ui) || noText(e); });
    if (!bad.length) return done();
    var langs = ['en-US'], orig = m.original_language;
    if (orig && orig !== 'en') langs.push(orig);
    (function next(i) {
      bad = bad.filter(function (e) { return (!goodName(e.name, ui) && !e.stv_named) || noText(e); });
      if (!bad.length || i >= langs.length) {
        eps.forEach(function (e) { if (!e.stv_named && !goodName(e.name, ui)) e.stv_noname = true; });
        return done();
      }
      tmdb('tv/' + m.id + '/season/' + n, function (j) {
        var alt = {};
        ((j && j.episodes) || []).forEach(function (x) { alt[x.episode_number] = x; });
        bad.forEach(function (e) {
          var a = alt[e.episode_number];
          if (!a) return;
          // English is the agreed fallback in any interface language; others must be readable
          if (!goodName(e.name, ui) && !e.stv_named && a.name && !PLACEHOLDER.test(String(a.name).trim()) && (langs[i] === 'en-US' || scriptOf(a.name) === ui)) { e.name = a.name; e.stv_named = true; }
          var txt = noText(e) && plainText(a.overview);
          if (txt && (langs[i] === 'en-US' || scriptOf(a.overview) === ui)) { e.overview = a.overview; e.stv_txt = txt; }
        });
        next(i + 1);
      }, function () { next(i + 1); }, langs[i]);
    })(0);
  }
  function seasonOf(m, n, cb) {
    var lang = tmdbLang();
    var key = m.id + ':' + n + ':' + lang, have = seasonCache.get(key);
    if (have) return cb(have);
    tmdb('tv/' + m.id + '/season/' + n, function (j) {
      fillNames(m, n, (j && j.episodes) || [], function (eps) { seasonCache.set(key, eps); cb(eps); });
    }, function () { cb(null); });
  }
  // one episode card, Apple's: the still and a strip under it, the text inside over the still's blurred
  // copy (the episode row, the schedule). o: {still (TMDB path), cap, name, descr, time, pct, soon}.
  // The pictures wait in data-src (loadImg)
  function epCard(o) {
    var el = document.createElement('div');
    el.className = 'stv-ep selector' + (o.soon ? ' stv-ep--soon' : '');
    // the blurred copy (under the text strip; not in the light mode) and the still over it
    el.innerHTML = (L ? '' : '<div class="stv-ep__blur"></div>') + '<div class="stv-ep__img"></div>' +
      '<div class="stv-ep__info"><div class="stv-ep__cap"></div><div class="stv-ep__name"></div><div class="stv-ep__descr"></div><div class="stv-ep__time"><span></span></div></div>';
    var box = el.querySelector('.stv-ep__img'), info = el.lastChild, time = info.lastChild, pct = o.pct || 0;
    if (o.still) {
      [el.querySelector('.stv-ep__blur'), box].forEach(function (holder) {
        if (!holder) return;
        var im = new Image();
        im.alt = '';
        im.onload = function () { im.classList.add('loaded'); };
        im.onerror = function () { if (im.parentNode) im.parentNode.removeChild(im); };
        // the blurred copy small: blurred, a big file buys nothing and costs a lot
        im.setAttribute('data-src', img(o.still, holder === box ? tmdbSize('still', T[M].epW * k) : 'w300'));
        holder.appendChild(im);
      });
    }
    if (pct > 0 && pct < 90) time.insertAdjacentHTML('afterbegin', '<div class="stv-ep__bar"><div style="width:' + Math.max(4, pct) + '%"></div></div>');
    else if (pct >= 90) box.insertAdjacentHTML('beforeend', '<div class="stv-ep__seen">✓</div>');
    info.children[0].textContent = o.cap || '';
    if (o.name) info.children[1].textContent = o.name;
    else info.children[1].style.display = 'none';
    info.children[2].textContent = o.descr || '';
    time.lastChild.textContent = o.time || '';
    return el;
  }
  function loadImg(el) { if (el && el.querySelectorAll) Array.prototype.forEach.call(el.querySelectorAll('img[data-src]'), function (im) { im.src = im.getAttribute('data-src'); im.removeAttribute('data-src'); }); }
  function dateText(d) { try { return Lampa.Utils.parseTime(d).full; } catch (e) { return String(d || ''); } }
  var CHEV = '<svg class="stv-season-chev" viewBox="0 0 12 20" width="0.55em" height="0.9em"><path d="M2 7.5 6 3.5l4 4M2 12.5l4 4 4-4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function themeEpisodes(e) {
    if (!opt(K.episodes)) return;
    var line = e.item, movie = (e.data && e.data.movie) || {};
    if (!line || !line.scroll || !line.html || !movie.id) return;
    var seasons = seasonsList(movie);
    if (!seasons.length) return;
    var body = line.scroll.body ? line.scroll.body(true) : line.html.querySelector('.scroll__body');
    if (!body) return;
    var render = e.body.closest('.activity');
    if (!render.length) render = e.body;
    var titleEl = line.html.querySelector('.items-line__title');
    var sp = startPoint(movie, seasons[seasons.length - 1]);
    if (seasons.indexOf(sp.s) < 0) { sp.s = seasons[0]; sp.e = 1; }
    var current = sp.s;

    // Apple: the row title «Season 1 ⌃⌄» is the season switch. On touch a tap opens the list; on TVs the
    // title joins the row's remote list (up from the episodes reaches it, up again leaves the row)
    var pick = titleEl ? titleEl : document.createElement('div');
    if (seasons.length > 1) pick.className += ' stv-season-title selector';
    $(pick).on('hover:enter', function () {
      if (seasons.length < 2) return;
      var items = seasons.map(function (n) { return { title: tr('season') + ' ' + n, n: n, selected: n === current }; });
      var ctl = Lampa.Controller.enabled().name;
      Lampa.Select.show({
        title: tr('season'), items: items,
        onSelect: function (a) { Lampa.Controller.toggle(ctl); if (a.n !== current) { current = a.n; draw(1); } },
        onBack: function () { Lampa.Controller.toggle(ctl); }
      });
    });
    $(pick).on('hover:focus', function () { line.last = pick; });
    var head = titleEl && titleEl.parentNode;
    if (head && seasons.length > 1) {
      try {
        line.use({ onController: function (c) {
          var sc = line.scroll.render(true);
          c.toggle = function () {
            Lampa.Controller.collectionSet(sc, head);
            Lampa.Controller.collectionFocus(line.last || false, sc);
            line.emit('toggle');
          };
          c.up = function () { if (Navigator.canmove('up')) Navigator.move('up'); else line.emit('up'); };
          c.down = function () { if (Navigator.canmove('down')) Navigator.move('down'); else line.emit('down'); };
        } });
      } catch (x) {}
    }

    function card(m, ep) {
      var s = ep.season_number, n = ep.episode_number, soon = ep.air_date && new Date(ep.air_date) > new Date();
      var bits = [];
      if (soon) bits.push(tr('soon') + ' · ' + dateText(ep.air_date));
      else { if (ep.runtime) bits.push(runtimeText(ep.runtime)); if (ep.air_date) bits.push(String(ep.air_date).slice(0, 4)); }
      var el = epCard({ still: ep.still_path, cap: tr('episode_cap', n), name: ep.stv_noname ? '' : ep.stv_name, descr: ep.stv_txt,
        time: bits.join(' · '), pct: epView(m, s, n).percent, soon: soon });
      $(el).on('hover:focus', function () { line.last = el; if (line.scroll.update) line.scroll.update(el, false); loadNear(el); });
      $(el).on('hover:enter', function () { if (!soon) playEpisode(m, s, n, render); });
      return el;
    }
    // stills: only for what is on screen and the next screen
    var shown = [];   // the row's episode cards, in order (el.stv_i = its place)
    function loadNear(el) {
      var i = el.stv_i, per = M === 'tv' ? 6 : 5;
      for (var j = Math.max(0, i - 1); j < Math.min(shown.length, i + per * 2); j++) loadImg(shown[j]);
    }
    var io = window.IntersectionObserver ? new IntersectionObserver(function (es) {
      es.forEach(function (x) { if (x.isIntersecting) { loadImg(x.target); io.unobserve(x.target); } });
    }, { rootMargin: '100% 100% 100% 100%' }) : null;

    function draw(focusEp) {
      if (titleEl) titleEl.innerHTML = esc(tr('season') + ' ' + current) + (seasons.length > 1 ? CHEV : '');
      var want = current;   // a season picked meanwhile wins over a late answer for this one
      seasonOf(movie, current, function (eps) { ready(eps, 0); });
      function ready(eps, tries) {
        if (want !== current) return;
        if (!eps || !eps.length) return;   // TMDB did not answer: Lampa's own row stays
        // the row may still sit in Lampa's fragment (built, not yet appended): a moment later
        if (!inDoc(body)) { if (tries < 20) setTimeout(function () { ready(eps, tries + 1); }, 50); return; }
        // on the page now: stopped when the page closes (see pruneWatched)
        if (io && !io.stv_listed) { io.stv_listed = true; rowIOs.push({ io: io, el: body }); }
        // Lampa's own episode items: hidden and out of the remote's reach; no more of them
        line.html.classList.add('stv-eprow');
        Array.prototype.forEach.call(body.querySelectorAll('.full-episode, .card-more'), function (x) { x.classList.remove('selector'); });
        try { line.scroll.onScroll = function () {}; } catch (x) {}
        Array.prototype.slice.call(body.querySelectorAll('.stv-ep')).forEach(function (x) { if (io) io.unobserve(x); x.parentNode.removeChild(x); });
        var els = shown = eps.map(function (ep, i) { var x = card(movie, ep); x.stv_i = i; return x; });
        els.forEach(function (x) { body.appendChild(x); if (io) io.observe(x); });
        var target = els[Math.max(0, Math.min(els.length - 1, (focusEp || 1) - 1))];
        if (!target) return;
        if (!io) loadNear(target);
        line.last = target;
        // keep the start point in view
        setTimeout(function () { try { if (line.scroll.update) line.scroll.update(target, false); } catch (x) {} if (!io) loadNear(target); }, 30);
        // the remote's list for this row is rebuilt when the row has the focus
        try { if (Lampa.Controller.own && Lampa.Controller.own(line)) line.toggle(); } catch (x) {}
      }
    }
    draw(current === sp.s ? sp.e : 1);
  }


  // ================= pages: which one, its state on the body, the remote =================
  // the page being opened: Lampa builds it (and its cards, from cached lists) between 'init' and 'start',
  // while Activity.active() is still the page it is opened from
  var building = null;
  function pageNow() { if (building) return building; try { return Lampa.Activity.active() || null; } catch (e) { return null; } }
  function screenNow() { var a = pageNow(); return (a && a.component) || ''; }
  // ---------- page state for the bars: Home (the iPad tab capsule), scrolled (TV header) ----------
  function pageState() {
    try {
      var a = pageNow(), b = document.body.classList;
      b.toggle('stv-at-main', !!(a && a.component === 'main'));
      b.toggle('stv-at-cat', !!(a && a.component === 'category'));
      b.toggle('stv-at-person', !!(a && a.component === 'myperson'));
      if (a && a.component === 'myperson' && themeOn()) personTilesSoon();
      if (M === 'tv') {   // only the TV header styles stv-scrolled
        var y = 0, sb = document.querySelector('.activity--active .scroll:not(.scroll--horizontal) > .scroll__content > .scroll__body');
        // Lampa's own inline translate3d (where it is heading) first: the computed style is a style recalc
        var m = sb && /translate3d\(\s*-?[\d.]+px,\s*(-?[\d.]+)px/.exec(sb.style.webkitTransform || sb.style.transform || '');
        if (m) y = parseFloat(m[1]);
        else if (sb) { m = /matrix.*,\s*(-?[\d.]+)\)$/.exec(window.getComputedStyle(sb).transform || ''); if (m) y = parseFloat(m[1]); }
        var head = false; try { head = Lampa.Controller.enabled().name === 'head'; } catch (e) {}
        b.toggle('stv-scrolled', y < -40 && !head);
      }
    } catch (e) {}
  }
  // People (the left menu): each row opens with the person — a round portrait and «All titles» in
  // place of Lampa's empty «More» tile (it opens the same list); the row title is the name
  function personTiles() {
    try {
      var rows = document.querySelectorAll('.activity--active .items-line');
      Array.prototype.forEach.call(rows, function (row) {
        var tile = row.querySelector('.card-more--first .card-more__box');
        if (!tile || tile.querySelector('.stv-pphoto')) return;
        var im = row.querySelector('.items-line__head .full-person__photo img');
        var src = im && (im.getAttribute('src') || '');
        if (!/image\.tmdb\.org/.test(src)) return;
        var ph = document.createElement('div');
        ph.className = 'stv-pphoto';
        ph.style.backgroundImage = 'url(' + src.replace(/\/t\/p\/[^/]+\//, '/t/p/w185/') + ')';
        var cap = tile.querySelector('.card-more__title');
        if (cap) cap.textContent = tr('all_films');
        tile.insertBefore(ph, tile.firstChild);
      });
    } catch (e) {}
  }
  // the rows come in batches: again a moment later (only the last call's retries are kept)
  var tileTimers = [];
  function personTilesSoon() {
    tileTimers.forEach(clearTimeout);
    personTiles();
    tileTimers = [setTimeout(personTiles, 1500), setTimeout(personTiles, 4000)];
  }
  // the header floats (0 high for Lampa's layout) only over Home, the card and Autopilot's screen
  function floatHead() {
    try {
      var a = pageNow(), b = document.body.classList;
      var on = themeOn() && !!a && (a.component === 'full' || a.component === 'alc_auto_view' || !!heroSection(a.component, a));
      if (b.contains('stv-float-head') === on) return;
      b.toggle('stv-float-head', on);
      if (Lampa.Layer && Lampa.Layer.update) Lampa.Layer.update();
    } catch (e) {}
  }
  // a poster's long-press menu: its title instead of Lampa's «Действие» (on a touch screen the title under
  // the poster is under the finger). The poster: the one last touched, else the one in focus (a remote)
  // touch on posters: the touched one stays «on» (its title shown, see cssPosters) until another poster is
  // touched, and «pressed» (it sinks) while the finger is down and still. Also the first touch of the session
  // (trackKeys: a touch screen, not a remote) and the poster last touched (cardMenuTitle)
  var touched = false, touchedCard = null, touchedAt = 0;
  function touchPosters() {
    var pressed = null, on = null, x0 = 0, y0 = 0, opts = { passive: true, capture: true };
    var move = function (e) { if (Math.abs(e.touches[0].clientX - x0) > 10 || Math.abs(e.touches[0].clientY - y0) > 10) release(); };
    var release = function () {
      if (!pressed) return;
      pressed.classList.remove('stv-press'); pressed = null;
      document.removeEventListener('touchmove', move, opts);
    };
    try {
      document.addEventListener('touchstart', function (e) {
        if (!touched) { touched = true; remoteOff(); }
        release();
        if (!themeOn()) return;
        var c = e.target && e.target.closest ? e.target.closest('.card') : null;
        if (!c) return;
        touchedCard = c; touchedAt = Date.now();
        if (c.classList.contains('card--wide')) return;
        if (on && on !== c) on.classList.remove('stv-on');
        on = c; c.classList.add('stv-on');
        pressed = c; c.classList.add('stv-press');
        x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
        document.addEventListener('touchmove', move, opts);
      }, opts);
      document.addEventListener('touchend', release, opts);
      document.addEventListener('touchcancel', release, opts);
    } catch (e) {}
  }
  // a poster's long-press menu: its title instead of Lampa's «Действие» (on a touch screen the title under the
  // poster is under the finger). The poster: the one just touched on the open page, else the focused one (a remote)
  function cardMenuTitle() {
    var show = Lampa.Select && Lampa.Select.show;
    if (!show || show.stvTitled) return;
    var fn = function (params) {
      try {
        if (themeOn() && params && params.title === Lampa.Lang.translate('title_action')) {
          var t = touchedCard && Date.now() - touchedAt < 1500 && $(touchedCard).closest('.activity--active').length ? touchedCard : null;
          var c = t || document.querySelector('.activity--active .card.focus');
          var name = c ? $.trim($(c).find('.card__title').first().text()) : '';
          if (name) params.title = name;
        }
      } catch (e) {}
      return show.apply(this, arguments);
    };
    fn.stvTitled = true;
    Lampa.Select.show = fn;
  }
  // the remote: the last up / down and a key counter (empty rows pass the focus on in that direction)
  var lastDir = 'down', keyCount = 0;
  var stateTimer = 0;
  function pageStateLater() { clearTimeout(stateTimer); stateTimer = setTimeout(pageState, 120); }
  function trackKeys() {
    // a remote: three arrow presses with no touch before them (and not typing): the TV look in «auto», kept for
    // this device; a touch takes it back (an iPad with a keyboard does not stay a TV)
    var arrows = 0;
    window.addEventListener('keydown', function (e) {
      var c = e.keyCode;
      keyCount++;
      if (c === 38) lastDir = 'up';
      else if (c === 40) lastDir = 'down';
      var t = e.target && e.target.tagName;
      if (c >= 37 && c <= 40 && !touched && t !== 'INPUT' && t !== 'TEXTAREA' && ++arrows === 3 && false && M !== 'tv') {
        try { Lampa.Storage.set(K.remote, '1'); } catch (x) {}
        apply();
        // the open page was built for touch: built again for the remote (as after the look is changed in settings)
        setTimeout(function () { try { Lampa.Activity.refresh(true); } catch (x) {} }, 0);
      }
      pageStateLater();
    }, true);
  }
  // the first touch: the device has a touch screen, the remote guess goes (see touchPosters)
  function remoteOff() {
    if (String(opt(K.remote)) !== '1') return;
    try { Lampa.Storage.set(K.remote, ''); } catch (x) {}
    if (opt(K.mode) === 'auto') apply();
  }

  // ================= home: wide cards with logos, "Up Next", Shots =================
  // Home's «Continue» and «Watched» rows: the 16:9 cards with progress
  // «Continue» / «Watched» (Lampa's continue_watch row): its cards are Lampa's own continue lists
  // (Favorite.continues: series, anime, movies) - the row starts where one of them starts and has none
  // of anything else; Lampa's own titles (its translation) as the fallback. The lists are read once per
  // drawing of Home (a second)
  var contMemo = null;
  function contLists() {
    if (contMemo && Date.now() - contMemo.t < 1000) return contMemo;
    var m = { t: Date.now(), firsts: {}, ids: {} };
    try {
      if (Lampa.Favorite && typeof Lampa.Favorite.continues === 'function') ['tv', 'anime', 'movie'].forEach(function (k) {
        var l = Lampa.Favorite.continues(k) || [];
        if (l[0]) m.firsts[l[0].id] = 1;
        l.forEach(function (d) { if (d && d.id) m.ids[d.id] = 1; });
      });
    } catch (e) {}
    return (contMemo = m);
  }
  function cwRow(line, scr) {
    if (scr !== 'main') return false;
    var res = line.results || [];
    if (res.length && !line.url && !line.source && res[0]) {
      var c = contLists();
      if (c.firsts[res[0].id] && res.every(function (x) { return x && c.ids[x.id]; })) return true;
    }
    cwTitles();
    return !!line.title && (line.title === cwTitle || line.title === cwTitle2);
  }
  // CUB's Shots row: its items are shots (a card id + a fragment), its icon Shots' sprite; the title as the fallback
  function shotsRow(line) {
    var res = line.results || [];
    if (res.length && res.every(function (x) { return x && typeof x === 'object' && 'card_id' in x && 'start_point' in x; })) return true;
    if (typeof line.icon_svg === 'string' && line.icon_svg.indexOf('sprite-shots') >= 0) return true;
    return /^shots$/i.test(String(line.title || '').trim());
  }
  function isTitleData(d) {
    return d && typeof d === 'object' && d.id && (d.title || d.name) && !d.gender && d.media_type !== 'person' && !(d.profile_path && !d.poster_path && !d.backdrop_path);
  }
  // what Lampa asks of a row object: handlers (use / emit as Lampa's own rows) and its element
  function rowBase(self, el) {
    var h = {};
    self.use = function (o) { for (var k2 in o) if (typeof o[k2] === 'function') (h[k2] = h[k2] || []).push(o[k2]); };
    self.emit = function (n) { var a = Array.prototype.slice.call(arguments, 1), f = h['on' + n.charAt(0).toUpperCase() + n.slice(1)] || []; f.forEach(function (x) { x.apply(self, a); }); };
    self.render = function (js) { return js ? el : $(el); };
  }
  // a row the viewer does not want (Shots): kept in Lampa's list of rows, so up/down still count it,
  // but it is empty and passes the focus on in the direction the remote was moving
  function SkipRow() {
    var self = this, el = document.createElement('div'), last = 0, lastKeys = -1;
    el.className = 'stv-shots-hidden';
    rowBase(this, el);
    this.create = function () {};
    this.toggle = function () {
      // toggled again with no key pressed in between = Lampa bounced it back (it is the last row): turn
      var now = Date.now(), again = keyCount === lastKeys && now - last < 1000;
      var dir = again ? (lastDir === 'up' ? 'down' : 'up') : lastDir;
      last = now; lastKeys = keyCount;
      setTimeout(function () { self.emit(dir); }, 0);
    };
    this.destroy = function () { if (el.parentNode) el.parentNode.removeChild(el); };
  }
  // Lampa's titles of the "Continue" rows (its language)
  var cwTitle = '', cwTitle2 = '';
  function cwTitles() { if (!cwTitle) try { cwTitle = Lampa.Lang.translate('title_continue'); cwTitle2 = Lampa.Lang.translate('title_watched'); } catch (e) {} }
  // ---------- rows: which are wide; cards: wide (16:9) or Apple's poster ----------
  // Apple TV (tvOS 26): a title is a 2:3 poster; 16:9 only for what is being watched — Home's «Continue» /
  // «Watched» rows — and for CUB's trailers row (the banner and episodes are the theme's own 16:9).
  // Decided per row when the row is made (the page being opened is known then); Lampa reuses the same
  // card objects on other pages (cached lists): every row writes the choice afresh.
  var trailersTitle = '';
  function lineHook(line, scr) {
    var main = scr === 'main', cw = cwRow(line, scr);
    if (!trailersTitle) try { trailersTitle = Lampa.Lang.translate('title_trailers') + ' - ' + Lampa.Lang.translate('title_new'); } catch (e) {}
    var wide = main && line.title === trailersTitle;   // «Continue» is a normal poster row (cw only marks its place)
    if (cw) { line.stv_continue = 1; (line.results || []).forEach(function (x) { if (x && typeof x === 'object') x.stv_cwp = 1; }); }
    if (scr === 'actor' && line.title && (line.results || []).length) {
      // the person page (Apple): «Movies», «TV Shows»… without Lampa's counts, the best known first
      line.title = String(line.title).replace(/\s*\(\d+\)\s*$/, '');
      line.results.sort(function (a, b) { return ((b && b.vote_count) || 0) - ((a && a.vote_count) || 0); });
    }
    (line.results || []).forEach(function (x) { if (x && typeof x === 'object') x.stv_wide = wide ? 1 : 0; });
    if (line.title === undefined) return;
    if (!opt(K.shots) && main && shotsRow(line)) {
      line.params = line.params || {};
      line.params.createInstance = function () { return new SkipRow(); };
    }
  }
  // Lampa's own style for a card (wide for CUB's «В высоком качестве» / trailers, default…) is kept on
  // the shared object the first time: the theme sets its own each time and puts Lampa's back when off
  function cardHook(d, scr) {
    var p = d.params = d.params || {};
    if (d.stv_emit0 === undefined) d.stv_emit0 = p.emit || null;
    if (d.stv_style0 === undefined) d.stv_style0 = p.style || null;
    var own = d.stv_style0 && d.stv_style0.name;
    if (own && own !== 'default' && own !== 'wide') return;   // another kind of card: Lampa's
    if (d.stv_wide && scr === 'main') { p.style = { name: 'wide' }; p.emit = wideEmit(d); }
    else { p.style = { name: 'default' }; p.emit = posterEmit(d); }
  }
  function cardRestore(d) {
    if (d.stv_style0 === undefined || !d.params) return;
    if (d.stv_style0) d.params.style = d.stv_style0; else delete d.params.style;
    if (d.stv_emit0) d.params.emit = d.stv_emit0; else delete d.params.emit;
    delete d.stv_style0;
  }
  // a card's hook: Lampa's own, plus the picture at the size the screen needs (and for a wide card its
  // logo and «Up Next»). Built from Lampa's own every time (the object comes back on every visit)
  function cardEmit(d, size, after) {
    var prev = d.stv_emit0 || {}, own = {};
    for (var k2 in prev) own[k2] = prev[k2];
    var pc = prev.onCreate;
    own.onCreate = function () {
      if (pc) pc.apply(this, arguments);
      var inst = this, gp = inst.getPosterPath;
      // the picture at the size the screen needs; a localized poster (localCard) first
      if (typeof gp === 'function' && !gp.stv) { inst.getPosterPath = function () { return inst.stv_locp || resized(gp.apply(inst, arguments), size); }; inst.getPosterPath.stv = 1; }
      if (after) try { after.call(this); } catch (e) {}
    };
    return own;
  }
  function wideEmit(d) { var t = T[M]; return cardEmit(d, tmdbSize('backdrop', (d.stv_cw ? t.cwW : t.cardW) * k), function () { wideCard(this.html, this.data || d); }); }
  // «Continue»: a normal poster with a thin progress line at its foot (and no label of its own)
  function posterProgress(el, d) {
    var view = el && el.querySelector('.card__view');
    if (!view || view.querySelector('.stv-pp')) return;
    var pct = 0;
    try {
      if (kindOf(d) === 'tv') {
        var lw = lastWatched(d);
        if (lw) pct = lw.pct < 90 ? lw.pct : 0;
      } else pct = movieView(d).percent || 0;
    } catch (e) {}
    if (!(pct > 0)) return;
    var b = document.createElement('div');
    b.className = 'stv-pp';
    b.innerHTML = '<div style="width:' + Math.max(6, Math.min(100, pct)) + '%"></div>';
    view.appendChild(b);
  }
  function posterEmit(d) {
    var size = tmdbSize('poster', posterCssW());
    if (d.stv_cwp) return cardEmit(d, size, function () { var inst = this; setTimeout(function () { try { posterProgress(inst.html && (inst.html.nodeType ? inst.html : inst.html[0]), d); } catch (e) {} }, 0); });
    if (!needsLocal(d)) return cardEmit(d, size);
    return cardEmit(d, size, function () { var inst = this; setTimeout(function () { try { localCard(inst, d, size); } catch (e) {} }, 0); });
  }
  // ---------- a card in another language: its title and poster from TMDB in the interface's ----------
  // Cards from CUB (Russian whatever the language) and cards Lampa saved earlier in Russian (bookmarks,
  // history, «We recommend») keep their stored data: only what this card shows on screen changes -
  // the title line and the poster - from TMDB in Lampa's TMDB language (its own poster for that
  // language, else TMDB's default). Not for a Russian / Belarusian interface. Russian is told by its
  // own letters (ы э ъ ё) or by CUB as the card's source. One request per title, kept (stv_loc, 400
  // titles, 30 days), two at a time, the newest cards first (40 waiting at most); anything that fails
  // leaves the card as Lampa drew it.
  var RU_ONLY = /[ыэъёЫЭЪЁ]/, locs, locQueue = [], locBusy = 0, locWait = {}, LOC_TTL = 30 * 24 * 3600 * 1000, LOC_QUEUE = 40;
  // the option and the language: read again at most every 2 s (a row's cards share one read)
  var locMemo = { at: 0, l: '' };
  function locLang() {
    if (Date.now() - locMemo.at > 2000) {
      var l = tmdbLang();
      locMemo = { at: Date.now(), l: opt(K.loc) && !/^(ru|be)/.test(l) ? l : '' };
    }
    return locMemo.l;
  }
  function needsLocal(d) {
    if (!d || typeof d.id !== 'number' || d.stv_cw || !locLang()) return false;
    return d.source === 'cub' || RU_ONLY.test(String(d.title || d.name || '') + ' ' + String(d.overview || '').slice(0, 200));
  }
  // waiters of a title: {cb, gone}; the request is skipped only when every card waiting is gone
  function getLocal(d, cb, gone) {
    var l = locLang(), key = kindOf(d) + d.id + ':' + l;
    locs = locs || Cache('stv_loc', 400);
    var have = locs.get(key);
    if (have && Date.now() - (have.at || 0) < LOC_TTL) return cb(have.t ? have : null);
    if (locWait[key]) { locWait[key].push({ cb: cb, gone: gone }); return; }
    locWait[key] = [{ cb: cb, gone: gone }];
    // a title TMDB has nothing for is kept (no asking again for LOC_TTL); a failed request is not
    var fin = function (v) {
      if (v) try { locs.set(key, v); } catch (e) {}
      var w = locWait[key] || []; delete locWait[key];
      w.forEach(function (x) { try { x.cb(v && v.t ? v : null); } catch (e) {} });
    };
    var job = function (next) {
      tmdb(kindOf(d) + '/' + d.id, function (j) {
        var t = j && (j.title || j.name);
        // TMDB's answer in another language than asked (no translation: the original) is fine, Russian is not
        fin(typeof t === 'string' && t && !RU_ONLY.test(t) ? { t: t, p: j.poster_path || '', at: Date.now() } : { at: Date.now() });
        next();
      }, function () { fin(null); next(); }, l);
    };
    job.gone = function () { return (locWait[key] || []).every(function (x) { return x.gone && x.gone(); }); };
    job.drop = function () { fin(null); };
    locQueue.push(job);
    // a long queue: the jobs of cards no longer on the page leave it (never the cards still there)
    if (locQueue.length > LOC_QUEUE) locQueue = locQueue.filter(function (j) { if (!j.gone()) return true; j.drop(); return false; });
    locPump();
  }
  function locPump() {
    while (locBusy < 2 && locQueue.length) {
      var job = locQueue.pop();   // the newest first: cards on screen now
      if (job.gone()) { job.drop(); continue; }
      locBusy++;
      job(function () { locBusy--; setTimeout(locPump, 0); });
    }
  }
  // inst: Lampa's card. A localized poster is used only once it loads: then it is the card's
  // getPosterPath (see cardEmit: Lampa takes it when the card comes into view), and a card already
  // drawn (or drawing) gets it at once
  function localCard(inst, d, size) {
    var html = inst && inst.html, el = html && (html.nodeType ? html : html[0]);
    if (!el) return;
    getLocal(d, function (v) {
      if (!v || !inDoc(el)) return;
      var t = el.querySelector('.card__title');
      if (t && v.t) t.textContent = v.t;
      var src = v.p && img(v.p, size);
      if (!src) return;
      var pre = new Image();
      pre.onload = function () {
        inst.stv_locp = src;
        var im = el.querySelector('.card__img');
        if (im && im.tagName === 'IMG' && /^https?:/.test(im.getAttribute('src') || '') && im.getAttribute('src') !== src) im.src = src;
      };
      pre.src = src;
    }, function () { return !inDoc(el); });
  }
  // Lampa's classes of a card and a row, by reference (Lampa.Maker); the function name only when Maker
  // does not know them (an older Lampa)
  var makerCls = {};   // name -> class, or null when Maker does not know it (asked once: every createInstance asks)
  function makerClass(n) {
    if (makerCls.hasOwnProperty(n)) return makerCls[n];
    // a class found is kept; one Maker does not list (yet) is asked again next time (it may register later)
    try { var M = Lampa.Maker, c = (M && M.list && M.list().indexOf(n) >= 0 && M.get(n, {})) || null; } catch (e) { return null; }
    if (c) makerCls[n] = c;
    return c;
  }
  function className(Base) {
    var c = makerClass('Card'), l = makerClass('Line');
    if (c && Base === c) return 'Card';
    if (l && Base === l) return 'Line';
    return c && l ? '' : (Base.name || '');
  }
  function hookInstances() {
    var U = Lampa.Utils, orig = U.createInstance;
    if (!orig || orig.stv) return;
    var wrapped = function (Base, element) {
      try {
        if (element && typeof Base === 'function') {
          var name = className(Base);
          if (!themeOn()) { if (name === 'Card') cardRestore(element); }
          else {
            var scr = screenNow();
            if (name === 'Line') lineHook(element, scr);
            if (name === 'Card' && isTitleData(element)) cardHook(element, scr);
          }
        }
      } catch (e) { log(e && e.message); }
      return orig.apply(this, arguments);
    };
    wrapped.stv = true;
    U.createInstance = wrapped;
  }
  // a logo over the frame — only for cards on screen or on the next screen
  var cardIO = null, watched = [], rowIOs = [];
  // a page closed: its cards never seen leave the observer (they kept the page's nodes and data alive);
  // the episode rows' observers of closed pages stop (a card the row never showed was held by its
  // observer, and through the card's handlers the whole closed card page: ~900 nodes a visit).
  // Only the destroyed page's (slide: its .activity): Lampa also takes the page two steps back out of
  // the document (kept, shown again after Back) - its observers stay. A node in no page and out of the
  // document (a row rebuilt) goes too
  function slideOf(n) { while (n && !(n.classList && n.classList.contains('activity'))) n = n.parentNode; return n || null; }
  function pruneWatched(slide) {
    var gone = function (el) { if (inDoc(el)) return false; var s = slideOf(el); return s ? s === slide : true; };
    rowIOs = rowIOs.filter(function (r) { if (!gone(r.el)) return true; r.io.disconnect(); return false; });
    if (!cardIO) return;
    watched = watched.filter(function (el) { if (!gone(el)) return true; cardIO.unobserve(el); return false; });
  }
  function cardLogo(el) {
    var view = el.querySelector('.card__view'), d = el.card_data || el.stv_data;
    if (view && d && !view.querySelector('.stv-card-logo')) logoInto(view, d, tmdbSize('logo', view.offsetWidth * 0.58), 'stv-card-logo', el);
  }
  function watchCard(el) {
    if (!cardIO && window.IntersectionObserver) {
      cardIO = new IntersectionObserver(function (list) {
        list.forEach(function (x) { if (x.isIntersecting) { cardIO.unobserve(x.target); var i = watched.indexOf(x.target); if (i >= 0) watched.splice(i, 1); cardLogo(x.target); } });
      }, { rootMargin: '100% 100% 100% 0px' });
    }
    if (cardIO) { cardIO.observe(el); watched.push(el); }
    else el.addEventListener('visible', function once() { el.removeEventListener('visible', once); cardLogo(el); });
  }

  // ---------- «Continue»: a backdrop with no title printed on it ----------
  // TMDB's default backdrop often carries the show's name in the picture; the logo goes over it and the
  // title shows twice. A backdrop with no language (iso_639_1 null) is clean: the best rated of those
  // (one request per title, kept 30 days), else the default one stays.
  var cleanBd;
  function cleanBdCache() { return cleanBd || (cleanBd = Cache('stv_cleanbd', 400)); }
  var cleanBdWait = {};
  function getCleanBackdrop(m, cb) {
    var own = m && m.id && (!m.source || m.source === 'tmdb' || m.source === 'cub');
    if (!own) return cb('');
    var key = kindOf(m) + m.id, have = cleanBdCache().get(key);
    if (have !== undefined) return cb(have);
    if (cleanBdWait[key]) { cleanBdWait[key].push(cb); return; }
    cleanBdWait[key] = [cb];
    function finish(p) { cleanBdCache().set(key, p || ''); var w = cleanBdWait[key]; delete cleanBdWait[key]; w.forEach(function (f) { f(p || ''); }); }
    tmdb(kindOf(m) + '/' + m.id + '/images?include_image_language=null', function (j) {
      var list = (j && j.backdrops) || [], best = null;
      list.forEach(function (b) {
        if (b.iso_639_1 || !b.file_path || b.width < 1280) return;
        // the best rated; of equal ones the wider picture
        if (!best || (b.vote_average || 0) > (best.vote_average || 0) + 0.15 || ((b.vote_average || 0) >= (best.vote_average || 0) - 0.15 && b.width > best.width && b.vote_average >= best.vote_average)) best = b;
      });
      finish(best ? best.file_path : '');
    }, function () { finish(''); });
  }
  function cleanBackdropCard(el, d, size) {
    var view = el && el.querySelector('.card__view');
    if (!view) return;
    getCleanBackdrop(d, function (p) {
      if (!p || !inDoc(el)) return;
      var src = img(p, size), pre = new Image();
      pre.onload = function () {
        var im = el.querySelector('.card__img');
        if (im && im.tagName === 'IMG' && im.getAttribute('src') !== src) { im.src = src; el.classList.add('stv-cw-clean'); }
      };
      pre.src = src;
    });
  }
  function wideCard(html, d) {
    var el = html && (html.nodeType ? html : html[0]);
    if (!el) return;
    el.stv_data = d;
    watchCard(el);
    if (d && d.stv_cw) { cwFooter(el, d); cleanBackdropCard(el, d, tmdbSize('backdrop', T[M].cwW * k)); }
  }
  // "Up Next": progress and S2, E5 (a series) or the time left (a movie)
  function cwFooter(el, d) {
    var view = el.querySelector('.card__view');
    if (!view) return;
    el.classList.add('stv-cw-card');
    var serial = kindOf(d) === 'tv', label = '', pct = 0;
    try {
      if (serial) {
        // an episode left unfinished: it, its progress and the time left; watched to the end: the next one
        var lw = lastWatched(d);
        if (lw && lw.pct < 90) { label = 'S' + lw.s + ', E' + lw.e + (lw.left > 0 ? ' · ' + runtimeText(lw.left) : ''); pct = lw.pct; }
        else if (lw) { var nx = nextAfter(d, lw.s, lw.e); label = 'S' + nx.s + ', E' + nx.e; }
        else { var sp = startPoint(d, 0, lw); if (sp.s) { label = 'S' + sp.s + ', E' + sp.e; pct = (epView(d, sp.s, sp.e).percent) || 0; } }
      } else {
        var v = movieView(d);
        pct = v.percent || 0;
        if (v.duration && v.time) { var left = Math.round((v.duration - v.time) / 60); if (left > 0) label = runtimeText(left); }
      }
    } catch (e) {}
    var f = document.createElement('div');
    f.className = 'stv-cw';
    f.innerHTML = (pct > 0 ? '<div class="stv-cw__bar"><div style="width:' + Math.max(6, Math.min(100, pct)) + '%"></div></div>' : '') + '<span></span>';
    f.lastChild.textContent = label;
    view.appendChild(f);
  }
  // Apple's order on Home: the banner, then «Continue», then «Streamings», then the rest.
  // Lampa builds the rows in batches (the first ones at once, the rest as the page scrolls), so the order
  // is fixed on the page itself after every batch: by the rows' titles, not by their place in a list.
  function rowTitleOf(el) {
    var h = el.querySelector('.items-line__title');
    return h ? String(h.textContent || '').replace(/\s+/g, ' ').trim() : '';
  }
  function fixHomeOrder(scrollBody) {
    try {
      if (!themeOn() || !scrollBody) return;
      cwTitles();
      var lines = [].slice.call(scrollBody.children).filter(function (x) { return x.classList && x.classList.contains('items-line'); });
      if (!lines.length) return;
      var sTitle = String(window.__movily_streamings_title || '').trim();
      var cont = null, stream = null, found = null;
      var fTitle = String(window.__movily_search_title || '').trim();
      lines.forEach(function (l) {
        var t = rowTitleOf(l);
        if (fTitle && t === fTitle) found = l;
        else if (t && (t === cwTitle || t === cwTitle2)) cont = l;
        else if (sTitle && t === sTitle) stream = l;
      });
      // the first row that is not the banner: the banner is the one with the hero mark
      var first = scrollBody.firstElementChild, anchor = null;
      for (var i = 0; i < scrollBody.children.length; i++) {
        var c = scrollBody.children[i];
        if (c.classList.contains('stv-hero') || c.querySelector('.stv-hero')) { anchor = c; continue; }
        break;
      }
      var ref = anchor ? anchor.nextSibling : scrollBody.firstChild;
      // search results go first (right after the banner), above «Continue» and «Streamings»
      if (found && found !== ref) { scrollBody.insertBefore(found, ref); }
      ref = found ? found.nextSibling : ref;
      if (cont && cont !== ref) { scrollBody.insertBefore(cont, ref); }
      ref = cont ? cont.nextSibling : ref;
      if (stream && stream !== ref) { scrollBody.insertBefore(stream, ref); }
    } catch (x) { log(x && x.message); }
  }
  function homeOrder(e) {
    if (e.type !== 'init' || e.component !== 'main') return;
    var comp = e.object && e.object.activity && e.object.activity.component;
    if (!comp || typeof comp.use !== 'function') return;
    var go = function () {
      var root = e.object && e.object.activity && e.object.activity.render && e.object.activity.render(true);
      var body = root && root.querySelector('.scroll__body');
      if (body) fixHomeOrder(body);
    };
    comp.use({
      onBuild: function () { setTimeout(go, 0); setTimeout(go, 400); },
      onPushLoaded: function () { setTimeout(go, 0); },
      onScroll: function () { setTimeout(go, 0); }
    }, 0);
  }

  // ================= home: the hero banner =================
  // Slides: what is being watched (Lampa's history + timelines, a series with its next episode),
  // then TMDB's trending titles, the ones known to have a Ukrainian voice-over first. One TMDB call
  // per slide (details + logos), only for the slide shown and the next one.
  var ICON_PLAY = '<svg viewBox="0 0 24 24"><path d="M7 4.8v14.4a1 1 0 0 0 1.5.86l11.9-7.2a1 1 0 0 0 0-1.72L8.5 3.94A1 1 0 0 0 7 4.8z" fill="currentColor"/></svg>';
  var ICON_INFO = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 10.5v6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="7.4" r="1.4" fill="currentColor"/></svg>';
  // sections: 'main' (Home: everything), 'movie', 'tv', 'anime' (the left menu's sections)
  function animeLike(d) {
    var a = false;
    (d.genre_ids || []).forEach(function (g) { if (g == 16) a = true; });
    (d.genres || []).forEach(function (g) { if (g && g.id == 16) a = true; });
    return a && (!d.original_language || /^(ja|zh|ko)$/.test(d.original_language));
  }
  function inSection(d, sec) {
    if (sec === 'main') return true;
    if (sec === 'anime') return animeLike(d);
    var g = /^(movie|tv)\/(\d+)$/.exec(sec);
    if (g) {   // a genre page (Cartoons, a genre from the Catalog): that kind with that genre
      var ids = d.genre_ids || (d.genres || []).map(function (x) { return x && x.id; });
      return kindOf(d) === g[1] && ids.indexOf(+g[2]) >= 0;
    }
    return kindOf(d) === sec && !animeLike(d);
  }
  // the banner as a row of Lampa's list (homeOrder finds it by the mark)
  var HERO_MARK = 'hero';
  function heroRow(sec) { return { title: '', results: [{ id: 1, title: HERO_MARK }], params: { createInstance: function () { return new Hero(sec); } } }; }
  var HERO_SRC = { main: 'trending/all/week', movie: 'trending/movie/week', tv: 'trending/tv/week',
    anime: 'discover/tv?with_genres=16&with_original_language=ja&sort_by=popularity.desc' };
  // TMDB's trending list is kept 30 min per section; «watching now» and the Ukrainian-first order are
  // local and cheap, so they are worked out on every call (a title just finished leaves at once). A
  // title keeps one entry, so its details fetched once (details(): item.src.full) stay with it.
  var heroCaches = {}, heroEntries = {};
  function heroItems(sec, cb) {
    var out = [], seen = {};
    function add(d, watching) {
      if (!d || !d.id || !d.backdrop_path) return;
      var key = kindOf(d) + d.id;
      if (seen[key]) return;
      seen[key] = 1;
      var x = heroEntries[key] || (heroEntries[key] = { d: d });
      x.watching = watching;
      out.push(x);
    }
    // 1. watching now
    try {
      var hist = (Lampa.Favorite.get({ type: 'history' }) || []).slice(0, 12), last = watchedLast();
      var n = 0;
      hist.forEach(function (d) {
        if (n >= 2 || !d || !inSection(d, sec)) return;
        var w = false;
        if (kindOf(d) === 'tv') {
          // one source for «watching» and the button's text: Autopilot when it is there (its button says
          // «Continue» exactly when it has an episode to go on with), else Lampa's online plugin
          var aa = autoApi('label');
          if (aa) { try { w = !!aa.label(d).season; } catch (e) { w = false; } }
          else w = anyWatched(d) || !!last[titleHash(d)];   // Lampa's timelines; its online plugin's mark too
        }
        else { var v = movieView(d); w = v.percent > 2 && v.percent < 90; }
        if (w) { add(d, true); n++; }
      });
    } catch (e) {}
    // 2. trending, Ukrainian voice-over first
    function fill(list) {
      if (window.snack_ua) list = list.filter(function (d) { return hasUa(d); }).concat(list.filter(function (d) { return !hasUa(d); }));
      list.forEach(function (d) { if (out.length < 6) add(d, false); });
      cb(out);
    }
    var hc = heroCaches[sec];
    if (hc && Date.now() - hc.at < 30 * 60000) return fill(hc.list);
    var gs = /^(movie|tv)\/(\d+)$/.exec(sec);
    tmdb(HERO_SRC[sec] || (gs ? 'discover/' + gs[1] + '?with_genres=' + gs[2] + '&sort_by=popularity.desc' : HERO_SRC.main), function (j) {
      var list = ((j && j.results) || []).filter(function (d) { return (!d.media_type || d.media_type === 'movie' || d.media_type === 'tv') && d.backdrop_path && !d.adult; });
      heroCaches[sec] = { list: list, at: Date.now() };
      fill(list);
    }, function () { cb(out); });
  }
  // a slide's full data (details + logos): one request per title — callers asking while it is on its
  // way wait for it, and the answer stays with the cached list (item.src) for the next Home
  function details(item, cb) {
    if (!item.full && item.src && item.src.full) item.full = item.src.full;
    if (item.full) return cb(item.full);
    if (item.wait) { item.wait.push(cb); return; }
    item.wait = [cb];
    var d = item.d, kind = kindOf(d), langs = logoLangs();
    function done(r) { var w = item.wait; item.wait = null; w.forEach(function (f) { f(r); }); }
    tmdb(kind + '/' + d.id + '?append_to_response=images&include_image_language=' + langs.join(',') + ',null', function (j) {
      if (j && j.id) {
        j.source = 'tmdb'; if (kind === 'tv') { j.original_title = j.original_name; }
        item.full = j; if (item.src) item.src.full = j;
        if (j.images && j.images.logos) logoCache().set(logoKey(j, langs), pickLogo(j.images.logos));
      }
      done(item.full || d);
    }, function () { done(d); });
  }
  function Hero(sec) {
    sec = sec || 'main';
    var self = this, items = [], idx = 0, timer = 0, touched = 0, alive = true, shownAt = 0, loaded = false;
    var el = document.createElement('div');
    el.className = 'stv-hero';
    el.innerHTML = '<div class="stv-hero__slides"></div><div class="stv-hero__scrim"></div>' +
      '<div class="stv-hero__info"><div class="stv-hero__title"></div><div class="stv-hero__meta"></div><div class="stv-hero__text"></div>' +
      '<div class="stv-hero__btns"><div class="stv-hero__btn stv-hero__btn--play selector">' + ICON_PLAY + '<span></span></div>' +
      '<div class="stv-hero__btn stv-hero__btn--round stv-hero__btn--info selector">' + ICON_INFO + '</div></div></div><div class="stv-hero__dots"></div>';
    var slides = el.firstChild, info = el.querySelector('.stv-hero__info'), dots = el.querySelector('.stv-hero__dots');
    var bPlay = el.querySelector('.stv-hero__btn--play'), bInfo = el.querySelector('.stv-hero__btn--info');
    rowBase(this, el);
    function cur() { return items[idx]; }
    function open(item) { var d = item.full || item.d; Lampa.Activity.push({ url: '', component: 'full', id: d.id, method: kindOf(d), card: d, source: 'tmdb' }); }
    function play(item) {
      var a = autoApi('press');
      details(item, function (d) {
        if (a) a.press(d, 'stv_hero'); else open(item);
      });
    }
    function bg(i) {
      var it = items[i];
      if (!it) return null;
      if (!it.img) {
        var box = document.createElement('div'); box.className = 'stv-hero__slide';
        var im = new Image(); im.alt = '';
        if (portrait() && it.d.poster_path) { im.src = img(it.d.poster_path, tmdbSize('poster', window.innerWidth)); box.classList.add('stv-hero__slide--poster'); }
        else im.src = img(it.d.backdrop_path, tmdbSize('backdrop', window.innerWidth));
        box.appendChild(im); slides.appendChild(box); it.img = box;
      }
      return it.img;
    }
    function fill(item) {
      details(item, function (d) {
        if (item !== cur()) return;
        var t = info.querySelector('.stv-hero__title');
        t.className = 'stv-hero__title';
        t.style.display = '';
        t.textContent = textTitle(d);
        titleLen(t, t.textContent);
        logoInto(t, d, tmdbSize('logo', T[M].logoW * k), null, null, function () { return alive && item === cur(); }, function () {
          if (!portrait() || !d.poster_path || !item.img || item !== cur()) return false;
          var posterImg = item.img.querySelector('img');
          if (!posterImg) return false;
          posterImg.src = img(d.poster_path, tmdbSize('poster', window.innerWidth));
          t.style.display = 'none';
          return true;
        }, function () {
          if (!portrait() || !d.poster_path || !item.img || item !== cur()) return;
          var posterImg = item.img.querySelector('img'), clean = cleanPoster(d);
          if (posterImg && clean && clean !== d.poster_path) posterImg.src = img(clean, tmdbSize('poster', window.innerWidth));
        });
        var meta = [esc(kindLabel(d))];
        (d.genres || []).slice(0, 2).forEach(function (x) { meta.push(esc(capFirst(x.name))); });
        var y = yearOf(d); if (y) meta.push(esc(y));
        if (d.vote_average) meta.push('★ ' + (Math.round(d.vote_average * 10) / 10));
        info.querySelector('.stv-hero__meta').innerHTML = meta.join(' · ') + (hasUa(d) ? ' &nbsp;<span class="stv-badge stv-ua">UA</span>' : '');
        info.querySelector('.stv-hero__text').textContent = d.overview || '';
        var label = tr('watch');
        try { var a = autoApi('label'); if (item.watching && a) label = a.label(d).text; } catch (e) {}
        bPlay.querySelector('span').textContent = se(label);
        info.classList.remove('fade');
      });
    }
    function show(i, now) {
      if (!items.length) return;
      idx = (i + items.length) % items.length;
      var s = bg(idx);
      Array.prototype.forEach.call(slides.children, function (x) { x.classList.toggle('on', x === s); });
      Array.prototype.forEach.call(dots.children, function (x, j) { x.classList.toggle('on', j === idx); });
      if (now) fill(cur());
      else { info.classList.add('fade'); setTimeout(function () { fill(cur()); }, 300); }
      shownAt = Date.now();
      trailer();
      // the next slide's picture, ahead of time (after its details: phones take the art without text)
      var nx = (idx + 1) % items.length;
      details(items[nx], function () { if (alive) bg(nx); });
    }
    // a muted trailer behind the slide (iPad / browsers; the «Трейлеры» plugin plays it)
    var trailerFor = null, trailerTimer = 0;
    function trailer() {
      clearTimeout(trailerTimer);
      var api = window.alc_trailers_api;
      if (trailerFor) { trailerFor = null; try { if (api) api.stop(); } catch (e) {} }
      if (!api || !api.bg) return;   // alc_trailers decides whether (its setting, and lite() via snack_tv.trailers)
      var it = cur();
      trailerTimer = setTimeout(function () {
        if (it !== cur() || !it.img || !vis()) return;
        details(it, function (d) {
          if (it !== cur()) return;
          trailerFor = it;
          api.bg(it.img, d, function () { return alive && trailerFor === it && it === cur() && vis(); });
        });
      }, 2500);
    }
    function vis() { return inDoc(el) && $(el).closest('.activity--active').length && !document.hidden; }
    function tick() {
      if (!alive) return;
      // a slide with its trailer stays longer
      if (trailerFor && trailerFor === cur() && Date.now() - shownAt < 45000) return;
      var busy = Date.now() - touched < 8000;
      try { busy = busy || Lampa.Player.opened(); } catch (e) {}
      if (vis() && !busy && items.length > 1) show(idx + 1);
    }
    function poke() { touched = Date.now(); }
    this.create = function () {
      setTimeout(function () { var act = $(el).closest('.activity'); if (act.length) act.addClass('stv-home'); }, 0);
      heroItems(sec, function (list) {
        if (!alive) return;
        // own copies: the list is cached for other Home pages, the slide boxes belong to this one
        items = list.map(function (x) { return { d: x.d, watching: x.watching, full: x.full, src: x }; });
        loaded = true;
        if (!items.length) { el.style.display = 'none'; return; }
        var act = $(el).closest('.activity');
        if (act.length) act.addClass('stv-home');
        dots.innerHTML = items.map(function () { return '<div class="stv-hero__dot"></div>'; }).join('');
        if (portrait()) details(items[0], function () { if (alive) show(0, true); });
        else show(0, true);
        timer = setInterval(tick, 8000);
      });
      $(bPlay).on('hover:enter', function () { poke(); if (cur()) play(cur()); });
      $(bInfo).on('hover:enter', function () { poke(); if (cur()) open(cur()); });
      $([bPlay, bInfo]).on('hover:focus', function () { poke(); self.emit('active'); });
      // iPad: a tap on the picture opens the title, a swipe changes the slide
      var x0 = null, y0 = 0;
      el.addEventListener('touchstart', function (e) { poke(); x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
      el.addEventListener('touchend', function (e) {
        if (x0 === null) return;
        var t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0;
        x0 = null;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) show(idx + (dx < 0 ? 1 : -1));
      }, { passive: true });
      slides.addEventListener('click', function () { if (cur()) open(cur()); });
    };
    this.toggle = function () {
      // nothing to show (TMDB down, nothing watched) or the theme was switched off: the next row
      if ((loaded && !items.length) || !themeOn()) { setTimeout(function () { self.emit(lastDir === 'up' ? 'up' : 'down'); }, 0); return; }
      poke();
      Lampa.Controller.add('stv_hero', {
        link: self,
        toggle: function () { Lampa.Controller.collectionSet(el); Lampa.Controller.collectionFocus(bPlay, el); self.emit('toggle'); self.emit('active'); },
        right: function () { poke(); if (Navigator.canmove('right')) Navigator.move('right'); else show(idx + 1); },
        left: function () { poke(); if (Navigator.canmove('left')) Navigator.move('left'); else self.emit('left'); },
        up: function () { self.emit('up'); },
        down: function () { self.emit('down'); },
        back: function () { self.emit('back'); }
      });
      Lampa.Controller.toggle('stv_hero');
    };
    this.destroy = function () { alive = false; clearInterval(timer); clearTimeout(trailerTimer); try { if (trailerFor && window.alc_trailers_api) window.alc_trailers_api.stop(); } catch (e) {} if (el.parentNode) el.parentNode.removeChild(el); };
  }
  // which banner a page gets: Home, Movies / Series / Anime from the left menu, genre pages
  function heroSection(component, o) {
    if (component === 'main') return 'main';
    if (component === 'category' && !o.genres && !o.keywords && /^(movie|tv|anime)$/.test(o.url || '')) return o.url;
    // a genre page (Cartoons in the menu, a genre from the Catalog): a banner of that genre, as Apple's genre pages
    if (component === 'category' && !o.keywords && /^(movie|tv)$/.test(o.url || '') && /^\d+$/.test(String(o.genres || ''))) return o.url + '/' + o.genres;
    return '';
  }
  function addHeroRow() {
    try {
      if (!Lampa.ContentRows || !Lampa.ContentRows.add) return;
      Lampa.ContentRows.add({
        name: 'stv_hero', title: tr('name'), index: 0, screen: ['main', 'category'],
        call: function (params, screen) {
          if (started ? !themeOn() : !themeWanted()) return null;
          var sec = heroSection(screen === 'category' ? 'category' : 'main', params || {});
          if (!sec) return null;
          return function (call) { call(heroRow(sec)); };
        }
      });
    } catch (e) { log(e && e.message); }
  }
  // Lampa adds no extra rows to genre pages (its own stop list): the banner goes in front of the
  // first batch of rows the source hands the page
  function genreHero() {
    try {
      ['tmdb', 'cub'].forEach(function (name) {
        var src = Lampa.Api && Lampa.Api.sources && Lampa.Api.sources[name];
        if (!src || typeof src.category !== 'function' || src.category.stv) return;
        var orig = src.category;
        src.category = function (params, oncomplite, onerror) {
          var sec = '';
          try { if (themeOn() && params && params.genres) sec = heroSection('category', params); } catch (e) {}
          if (!sec || typeof oncomplite !== 'function') return orig.apply(this, arguments);
          var first = true;
          return orig.call(this, params, function (data) {
            if (first && data && data.unshift) { first = false; data.unshift(heroRow(sec)); }
            oncomplite.apply(this, arguments);
          }, onerror);
        };
        src.category.stv = true;
      });
    } catch (e) { log(e && e.message); }
  }

  // ================= the person page: Apple's header =================
  // A wide band of the portrait blurred, the round portrait on it, the name and the biography (4 lines,
  // «more» opens it). Lampa builds the header after its request: looked for a moment later
  function themePerson(act, tries) {
    tries = tries || 0;
    var render = act && act.activity && act.activity.render && act.activity.render();
    var start = render && render.find('.person-start').first();
    if (!start || !start.length) { if (tries < 25) setTimeout(function () { themePerson(act, tries + 1); }, 200); return; }
    if (start.hasClass('stv-pstart')) return;
    start.addClass('stv-pstart');
    render.addClass('stv-person');
    var src = start.find('.person-start__img').attr('src') || '';
    if (src) {
      var band = document.createElement('div');
      band.className = 'stv-pband';
      band.style.backgroundImage = 'url(' + resized(src, 'w185') + ')';
      start.prepend(band);
    }
    var id = act.id || (act.card && act.card.id);
    if (!id) return;
    var bio = function (text) {   // text: plainText already
      if (!text || start.find('.stv-desc').length) return;
      var el = $('<div class="stv-desc stv-pbio"><div class="stv-desc__text"></div><div class="stv-desc__more"></div></div>');
      el.find('.stv-desc__text').text(text);
      el.find('.stv-desc__more').text(tr('more'));
      if (text.length > (M === 'tv' ? 300 : 240)) el.addClass('long');
      el.on('click', function () { el.toggleClass('open'); el.find('.stv-desc__more').text(el.hasClass('open') ? tr('less') : tr('more')); });
      start.find('.person-start__name').after(el);
    };
    tmdb('person/' + id, function (j) {
      var text = plainText(j && j.biography);
      if (text) bio(text);
      else tmdb('person/' + id, function (e) { bio(plainText(e && e.biography)); }, null, 'en-US');
    });
  }

  // ================= People (the left menu): a grid of round portraits =================
  // Apple TV has no people browse page; the closest is «Cast & Crew — See All»: circles, the name, a line
  // under it. The grid is Lampa's own (the class of «See all» pages, with its paging and remote): TMDB's
  // popular people, a tap opens Lampa's person page. Theme off (or an older Lampa): Lampa's own section.
  function peopleData(j) {
    // as Lampa's own section: actors and directors with a portrait; and a name readable in the interface
    // script (TMDB gives the native name when it has none in the language: 金城武 for a Russian interface)
    // (readable: Latin and Cyrillic letters only — CJK, Indic, Thai… would be boxes or unreadable here)
    function readable(x) { return !!x && !/[^\u0000-\u024F\u0400-\u04FF\u2000-\u206F\u2116]/.test(x); }
    var list = ((j && j.results) || []).filter(function (p) {
      return p && p.id && p.profile_path && !p.adult && /^(Acting|Directing)$/.test(p.known_for_department || '') && readable(p.name);
    });
    list.forEach(function (p) {
      p.source = 'tmdb';
      p.stv_known = (p.known_for || []).map(function (k) { return k.title || k.name || ''; }).filter(readable).slice(0, 2).join(', ');
    });
    return { results: list, page: j && j.page, total_pages: Math.min((j && j.total_pages) || 1, 50) };
  }
  function PeopleGrid(object) {
    var mod = Lampa.Maker.module('Category'), page = 1;
    var comp = Lampa.Utils.createInstance(Lampa.Maker.get('Category', object), object, { module: mod.MASK.base | mod.MASK.Pagination });
    function load(n, ok, fail) { tmdb('person/popular?page=' + n, function (j) { ok(peopleData(j)); }, fail); }
    comp.use({
      onCreate: function () {
        var self = this;
        try { object.activity.render().addClass('stv-people'); } catch (e) {}
        load(1, function (d) { if (d.results.length) self.build(d); else self.empty(); }, function () { self.empty(); });
      },
      onNext: function (resolve, reject) { var self = this; page++; load(page, function (d) { resolve.call(self, d); }, function () { reject.call(self); }); },
      onInstance: function (item, data) {
        item.use({ onEnter: function () { Lampa.Activity.push({ url: '', title: data.name, component: 'actor', id: data.id, source: 'tmdb' }); } });
        // «known for» under the name: the card's element exists once Lampa has built it
        function known() {
          try {
            var el = item.render && item.render(true);
            if (!el || !data.stv_known || el.querySelector('.stv-known')) return !!el;
            var k = document.createElement('div'); k.className = 'stv-known'; k.textContent = data.stv_known; el.appendChild(k);
            return true;
          } catch (e) { return true; }
        }
        if (!known()) setTimeout(known, 0);
      }
    });
    return comp;
  }

  // ================= Schedule (the left menu): new episodes of the bookmarked series =================
  // Lampa's page is a 30-day calendar, one cell per day, most of them empty. Apple TV has no calendar;
  // here what is coming is Apple's episode cards grouped by day («Today», «Tomorrow», «Friday, 10
  // October»), then what came out in the last two weeks. Lampa's own data (TimeTable: the season on air
  // of every bookmarked series, from TMDB). Nothing there: how to fill it.
  var SCHED_AHEAD = 30, SCHED_BACK = 14, DAY_MS = 864e5;
  function scheduleData() {
    var cards = [], byId = {}, days = {}, out = { tracked: 0, days: [], recent: [] };
    try { cards = Lampa.Favorite.full().card || []; } catch (e) {}
    try { if (Lampa.Account.Permit.sync) cards = Lampa.Account.Bookmarks.all() || cards; } catch (e) {}
    cards.forEach(function (c) { if (c && c.id) byId[c.id] = c; });
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    ((Lampa.TimeTable && Lampa.TimeTable.all()) || []).forEach(function (row) {
      var card = row && byId[row.id], seen = {};
      if (!card) return;
      out.tracked++;
      (row.episodes || []).concat(row.next ? [row.next] : []).forEach(function (ep) {
        var key = ep && ep.season_number + ':' + ep.episode_number;
        if (!ep || !ep.air_date || seen[key]) return;
        seen[key] = 1;
        var d = Math.round((Lampa.Utils.parseToDate(ep.air_date).getTime() - today.getTime()) / DAY_MS), it = { card: card, ep: ep, d: d };
        if (d >= 0 && d < SCHED_AHEAD) (days[d] = days[d] || []).push(it);
        else if (d < 0 && d >= -SCHED_BACK) out.recent.push(it);
      });
    });
    var byName = function (a, b) { return String(a.card.name || '').localeCompare(String(b.card.name || '')); };
    Object.keys(days).map(Number).sort(function (a, b) { return a - b; }).forEach(function (d) { out.days.push({ d: d, items: days[d].sort(byName) }); });
    out.recent.sort(function (a, b) { return b.d - a.d || byName(a, b); });
    return out;
  }
  function dayTitle(d, date) {
    if (d === 0) return tr('today');
    if (d === 1) return tr('tomorrow');
    var p = Lampa.Utils.parseTime(date), w = String(p.week || '');
    return (w ? w.charAt(0).toUpperCase() + w.slice(1) + ', ' : '') + String(p.full).toLowerCase();
  }
  function Schedule(object) {
    var self = this, last = null;
    var scroll = new Lampa.Scroll({ mask: false, over: true, step: 300 });
    var html = $('<div class="stv-tt"></div>'), body = $('<div class="stv-tt__body"></div>');
    function open(card) { Lampa.Activity.push({ url: '', component: 'full', id: card.id, method: 'tv', card: card, source: card.source || 'tmdb' }); }
    function focusable(el) {
      $(el).on('hover:focus', function () { last = el; scroll.update($(el), true); })
        .on('hover:hover', function () { last = el; try { Navigator.focused(el); } catch (e) {} });
      return el;
    }
    // a card: the still (the series' backdrop until TMDB has one), «S2 · E5», the series, the episode
    function card(it, aired) {
      var ep = it.ep, m = it.card, s = ep.season_number, n = ep.episode_number;
      var name = goodName(ep.name, uiScript()) ? ep.name : '';
      var el = epCard({ still: ep.still_path || m.backdrop_path, cap: tr('se_ep', s, n), name: m.name || m.title, descr: name,
        time: n === 1 ? tr('premiere', s) : '', pct: aired ? epView(m, s, n).percent : 0 });
      // out already: play it (Autopilot); coming: the series' page
      $(focusable(el)).on('hover:enter', function () {
        var a = aired && autoApi('playEpisode');
        if (a) a.playEpisode(m, s, n); else open(m);   // a cancel returns to the focused controller
      });
      loadImg(el);
      return el;
    }
    function section(title, sub, items, aired) {
      body.append($('<div class="stv-tt__day"></div>').text(title).append(sub ? $('<span></span>').text(sub) : ''));
      var grid = $('<div class="stv-tt__grid"></div>');
      items.forEach(function (it) { grid.append(card(it, aired)); });
      body.append(grid);
    }
    function empty(data) {
      var list = Lampa.Lang.translate('settings_input_links');
      var box = $('<div class="stv-tt__empty"><div class="stv-tt__icon"></div><div class="stv-tt__etitle"></div><div class="stv-tt__etext"></div></div>');
      box.find('.stv-tt__icon').html(CAL);
      box.find('.stv-tt__etitle').text(data.tracked ? tr('tt_none') : tr('tt_empty'));
      var others = ['title_look', 'title_wath', 'title_like'].map(function (x) { return '«' + Lampa.Lang.translate(x) + '»'; }).join(', ');
      box.find('.stv-tt__etext').text(data.tracked ? tr('tt_none_d', data.tracked) : tr('tt_empty_d', list, others));
      if (!data.tracked) {
        var btn = $('<div class="stv-tt__btn selector"></div>').text(tr('tt_open', list));
        $(focusable(btn[0])).on('hover:enter', function () {
          try { Lampa.Router.call('bookmarks', { title: list }); } catch (e) { Lampa.Activity.push({ url: '', title: list, component: 'bookmarks', page: 1 }); }
        });
        box.append(btn);
      }
      body.append(box);
    }
    this.create = function () {
      var data = { tracked: 0, days: [], recent: [] }, now = new Date();
      try { data = scheduleData(); } catch (e) { log(e && e.message); }
      body.append($('<div class="stv-tt__head"></div>').append($('<div class="stv-tt__title"></div>').text(object.title || tr('tt_title')),
        $('<div class="stv-tt__sub"></div>').text(tr('tt_sub'))));
      data.days.forEach(function (g) {
        var date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + g.d);
        section(dayTitle(g.d, date), g.d > 1 ? tr('in_days', g.d) : '', g.items, g.d === 0);
      });
      if (data.recent.length) section(tr('tt_recent'), '', data.recent.slice(0, 24), true);
      if (!data.days.length && !data.recent.length) empty(data);
      scroll.minus();
      scroll.append(body);
      html.append(scroll.render());
      this.activity.loader(false);
      this.activity.toggle();
      return this.render();
    };
    // up / down: the nearest card of the row above / below, even when nothing sits straight under the
    // focus (a day of one card under a day of three; Lampa's Navigator stays put then)
    function vertical(dir) {
      if (!last || !inDoc(last)) return false;
      var r = last.getBoundingClientRect(), best = null, score = Infinity;
      body.find('.selector').each(function () {
        var q = this.getBoundingClientRect(), dy = dir > 0 ? q.top - r.bottom : r.top - q.bottom;
        if (this === last || dy < -2) return;
        var sc = dy * 3 + Math.abs(q.left - r.left);
        if (sc < score) { score = sc; best = this; }
      });
      if (best) Lampa.Controller.collectionFocus(best, scroll.render());
      return !!best;
    }
    this.start = function () {
      var N = window.Navigator, C = Lampa.Controller;
      C.add('content', {
        link: self,
        toggle: function () { C.collectionSet(scroll.render()); C.collectionFocus(last || false, scroll.render()); },
        left: function () { if (N.canmove('left')) N.move('left'); else C.toggle('menu'); },
        right: function () { N.move('right'); },
        up: function () { if (!vertical(-1)) C.toggle('head'); },
        down: function () { vertical(1); },
        back: function () { Lampa.Activity.backward(); }
      });
      C.toggle('content');
    };
    this.pause = function () {};
    this.stop = function () {};
    this.render = function () { return html; };
    this.destroy = function () { scroll.destroy(); html.remove(); };
  }
  var CAL = '<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><rect x="3" y="4.5" width="18" height="16.5" rx="3" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="8" cy="14" r="1.2" fill="currentColor"/><circle cx="12" cy="14" r="1.2" fill="currentColor"/><circle cx="16" cy="14" r="1.2" fill="currentColor"/></svg>';

  // a section of the left menu the theme draws its own way while it is on (People, Schedule); theme off
  // (or the page fails to build): Lampa's own
  var lampaSections = {};
  function hookSection(name, make) {
    try {
      if (lampaSections[name] || !Lampa.Component || !Lampa.Component.get) return;
      var own = Lampa.Component.get(name);
      if (typeof own !== 'function') return;
      lampaSections[name] = own;
      Lampa.Component.add(name, function (object) {
        if (themeOn()) try { return make(object); } catch (e) { log(e && e.message); }
        return new own(object);
      });
    } catch (e) { log(e && e.message); }
  }

  // ---------- the pack's settings folders (the same block in every plugin of the pack) ----------
  // Lampa lists a folder's items in the order plugins added them, and the pack's plugins load in any
  // order. Here each item names its group and its place in it; when Lampa draws a folder (it reads the
  // list through getParam every time) the list comes in that order, an item whose snack_show() says no
  // is left out, and a group with nothing left loses its title. «Закусь», the pack's own folder, is a
  // menu of sub-folders (Lampa components hidden from Settings' own list, opened from «Закусь» with
  // Back leading to it): items are still added to «Закусь» with a group, and the group decides the
  // sub-folder they are drawn in (copies of an older block, loaded first, keep working the same way).
  // Its last group, «О паке», lists the installed plugins' versions and resets the pack's options (not
  // the data: favourite voices, subscriptions…). The newest copy of this block serves all.
  var PACKSET_V = 5;
  function packSettings() {
    var S = window.snack_set;
    if (S && S.v >= PACKSET_V) return S;
    var api = Lampa.SettingsApi, old = S || {};
    function L(a) { var l = 'ru'; try { l = String(Lampa.Storage.get('language', 'ru') || 'ru'); } catch (e) {} return a[l === 'uk' ? 1 : l === 'ru' || l === 'be' ? 0 : 2]; }
    var TXT = {
      about: ['О паке', 'Про пак', 'About the pack'], versions: ['Версии', 'Версії', 'Versions'],
      reset: ['Сбросить настройки', 'Скинути налаштування', 'Reset settings'],
      reset_d: ['Все пункты «Закуси», кроме ваших данных (озвучки, подписки) и адреса сервера', 'Усі пункти «Закусі», крім ваших даних (озвучення, підписки) й адреси сервера', 'Every «Закусь» option, not your data (voices, subscriptions) nor the server address'],
      reset_q: ['Сбросить настройки «Закуси»?', 'Скинути налаштування «Закусі»?', 'Reset the «Закусь» settings?'],
      yes: ['Сбросить', 'Скинути', 'Reset'], no: ['Отмена', 'Скасувати', 'Cancel'],
      watch: ['Просмотр', 'Перегляд', 'Watching'],
      watch_d: ['Автопилот: запуск, озвучки, источники', 'Автопілот: запуск, озвучення, джерела', 'Autopilot: playback, voices, sources'],
      langs: ['Языки и субтитры', 'Мови й субтитри', 'Languages and subtitles'],
      langs_d: ['Порядок языков озвучки и субтитров', 'Порядок мов озвучення й субтитрів', 'The order of voice and subtitle languages'],
      cards: ['Главная и карточки', 'Головна й картки', 'Home and cards'],
      cards_d: ['Метка UA, трейлеры, фильтр ленты', 'Мітка UA, трейлери, фільтр стрічки', 'UA badge, trailers, feed filter'],
      feed: ['Фильтр ленты', 'Фільтр стрічки', 'Feed filter'],
      feed_d: ['Что прятать в лентах TMDB и CUB', 'Що ховати у стрічках TMDB і CUB', 'What to hide from the TMDB and CUB lists'],
      subs: ['Подписки', 'Підписки', 'Subscriptions'],
      subs_d: ['Новые серии в выбранной озвучке', 'Нові серії в обраному озвученні', 'New episodes in a chosen voice'],
      server: ['Сервер', 'Сервер', 'Server'],
      server_d: ['Ваш сервер с онлайн-источниками', 'Ваш сервер з онлайн-джерелами', 'Your server with online sources']
    };
    S = window.snack_set = { v: PACKSET_V, pages: old.pages || {}, versions: old.versions || {}, seq: old.seq || 0, titled: old.titled || {}, txt: function (k) { return L(TXT[k] || [k, k, k]); } };
    // the sub-folders of «Закусь»: the groups drawn in them, their parent, their place in it
    var SUBS = [
      { id: 'snack_watch', group: 'watch', parent: 'snack', o: 10 },
      { id: 'snack_langs', group: 'langs', parent: 'snack', o: 20 },
      { id: 'snack_cards', group: 'cards', parent: 'snack', o: 30 },
      { id: 'snack_feed', group: 'feed', parent: 'snack_cards', o: 900 },
      { id: 'snack_subs', group: 'subs', parent: 'snack', o: 40 },
      { id: 'snack_server', group: 'server', parent: 'snack', o: 50, keep: true }   // keep: the viewer's own (reset leaves it)
    ];
    S.subs = SUBS;
    S.subId = {}; S.subGroup = {};
    SUBS.forEach(function (s) { S.subId[s.id] = s; S.subGroup[s.group] = s; });
    // a plugin may say what its sub-folder holds now (its button's line): S.describe(group, fn → text)
    S.descr = old.descr || {};
    S.describe = function (group, fn) { S.descr[group] = fn; };
    function subOf(group) { return S.subGroup[group] || null; }
    function subById(id) { return S.subId[id] || null; }
    if (!api.snack_get) {
      var get = api.getParam;
      api.snack_get = get;
      api.getParam = function (name) { var list = get.apply(this, arguments); try { return window.snack_set.list(name, list); } catch (e) { return list; } };
    }
    // the sub-folders are not in Settings' own list (they open from «Закусь»)
    if (!api.snack_all) {
      var all = api.allComponents;
      api.snack_all = all;
      api.allComponents = function () {
        var c = all.apply(this, arguments), out = {}, ids = (window.snack_set && window.snack_set.subId) || {};
        for (var k in c) if (!ids[k]) out[k] = c[k];
        return out;
      };
    }
    function visible(d) {
      if (d.snack_title) return true;
      try { return !d.snack_show || !!d.snack_show(); } catch (e) { return true; }
    }
    function seq(d) { if (d.snack_i === undefined) d.snack_i = ++S.seq; }
    function byPlace(a, b) { return (a.snack_o || 0) - (b.snack_o || 0) || a.snack_i - b.snack_i; }
    function inSub(d, group) { return d.snack_g === group && !d.snack_title; }
    // a sub-folder has something to show (its button is listed): the first shown item is enough
    function anyShown(group) {
      var l = api.snack_get('snack') || [];
      for (var i = 0; i < l.length; i++) if (inSub(l[i], group) && visible(l[i])) return true;
      return false;
    }
    // the list Lampa draws: shown items, by group, place, then the order they came in. «Закусь»: the
    // groups of the sub-folders leave it (their buttons stay); a sub-folder: the items of its group
    S.list = function (name, list) {
      var sub = subById(name);
      if (sub) {
        list = (api.snack_get('snack') || []).filter(function (d) { return inSub(d, sub.group); });
        list.forEach(seq);
        return list.filter(visible).sort(byPlace);
      }
      var pg = S.pages[name];
      if (!pg || !list) return list;
      if (name === 'snack') list = list.filter(function (d) { return !subOf(d.snack_g); });
      var rank = {}, used = {};
      pg.groups.forEach(function (g, i) { rank[g.id] = i; });
      var out = list.filter(function (d) {
        seq(d);
        if (d.snack_title) return true;
        var ok = visible(d);
        if (ok) used[d.snack_g] = 1;
        return ok;
      }).filter(function (d) { return !d.snack_title || used[d.snack_title]; });
      function r(d) { return d.snack_g === undefined ? pg.legacy : rank[d.snack_g] !== undefined ? rank[d.snack_g] : 99; }
      return out.sort(function (a, b) { return r(a) - r(b) || byPlace(a, b); });
    };
    // a folder: groups [{id, title}] in order; items of plugins that know no groups (an older copy of
    // this block) go at `legacy` (a group's index, may be fractional)
    S.page = function (id, def) {
      if (S.pages[id]) return S.pages[id];
      S.pages[id] = { groups: def.groups, legacy: def.legacy || 0 };
      api.addComponent({ component: id, name: def.name, icon: def.icon });
      return S.pages[id];
    };
    // an item: Lampa's addParam data, plus its group and place (snack_show: when to list it)
    S.add = function (id, group, order, data) {
      var pg = S.pages[id], g = pg && pg.groups.filter(function (x) { return x.id === group; })[0];
      if (g && g.title && !S.titled[id + '|' + group]) {
        S.titled[id + '|' + group] = 1;
        api.addParam({ component: id, param: { name: 'snack_t_' + id + '_' + group, type: 'title' }, field: { name: g.title }, snack_g: group, snack_o: -1e9, snack_title: group });
      }
      data.component = id;
      data.snack_g = group;
      data.snack_o = order;
      api.addParam(data);
    };
    // open a folder of the pack; a sub-folder's Back leads to its parent (also after Lampa redraws it),
    // the focus on the button of the sub-folder left (focus: an item's name)
    function focusIndex(id, name) {
      if (!name) return 0;
      var list = S.list(id, api.snack_get(id) || []) || [], i = 0, at = -1;
      list.forEach(function (d) { var t = d.param && d.param.type; if (t === 'title' || t === 'static') return; if (d.param.name === name) at = i; i++; });
      return at > 0 ? at : 0;
    }
    S.backTo = function (sub) { return function () { window.snack_set.open(sub.parent, 'snack_open_' + sub.group); }; };
    S.open = function (id, focus) {
      var sub = subById(id), params = {};
      if (sub) params.onBack = S.backTo(sub);
      var at = focusIndex(id, focus);
      if (at) params.last_index = at;
      Lampa.Settings.create(id, params);
    };
    // Lampa redraws a folder (Settings.update) without the params it was opened with: Back put back
    if (!api.snack_back) try {
      api.snack_back = true;
      Lampa.Settings.listener.follow('open', function (e) {
        var T = window.snack_set, s = e && T && T.subId && T.subId[e.name];
        if (s && e.params && !e.params.onBack) e.params.onBack = T.backTo(s);
      });
    } catch (e) {}
    // reset the pack's options (triggers, lists, fields of «Закусь» and its sub-folders) to their
    // defaults, after a question
    S.reset = function (id, done) {
      var back = function () { try { Lampa.Controller.toggle('settings_component'); } catch (e) {} };
      Lampa.Select.show({
        title: S.txt('reset_q'), items: [{ title: S.txt('yes'), yes: true }, { title: S.txt('no') }],
        onSelect: function (a) {
          back();
          if (!a.yes) return;
          (api.snack_get(id) || []).forEach(function (d) {
            var p = d.param || {}, sub = subOf(d.snack_g);
            if (sub && sub.keep) return;   // the viewer's own (the server address), like their data
            if (/^(trigger|select|input)$/.test(p.type) && p['default'] !== undefined) try { Lampa.Storage.set(p.name, p['default']); } catch (e) {}
          });
          try { if (done) done(); } catch (e) {}
          setTimeout(function () { try { Lampa.Settings.update(); } catch (e) {} }, 0);
        },
        onBack: back
      });
    };
    // «Закусь»: created by whichever plugin of the pack comes first; its sub-folders and their buttons
    S.version = function (name, v) { S.versions[name] = v; };
    var ICON = '<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M4 4h16l-2 16H6L4 4zm2.3 2 .3 2.5h10.8l.3-2.5H6.3z" fill="#fff"/></svg>';
    S.pack = function () {
      if (S.pages.snack && S.pages.snack.v2) return 'snack';
      window.snack_settings = true;   // older copies: the folder is there
      var made = !!S.pages.snack;
      S.pages.snack = { v2: true, groups: [{ id: 'menu' }, { id: 'about', title: S.txt('about') }], legacy: 0.5 };
      if (!made) api.addComponent({ component: 'snack', name: 'Закусь', icon: ICON });
      SUBS.forEach(function (s) {
        api.addComponent({ component: s.id, name: S.txt(s.group), icon: ICON });
        // the button: in «Закусь» (group menu) or, for a sub-folder of a sub-folder, in its parent's group
        var parent = subById(s.parent);
        S.add('snack', parent ? parent.group : 'menu', s.o, {
          param: { name: 'snack_open_' + s.group, type: 'button' }, field: { name: S.txt(s.group), description: S.txt(s.group + '_d') },
          snack_show: function () { return anyShown(s.group); },
          onRender: function (item) {
            var f = window.snack_set.descr[s.group], t = '';
            try { t = f ? f() : ''; } catch (e) {}
            if (t) item.find('.settings-param__descr').text(t);
          },
          onChange: function () { S.open(s.id); } });
      });
      var have = {};
      try { have = adopt(); } catch (e) {}
      if (!have.snack_versions) S.add('snack', 'about', 80, { param: { name: 'snack_versions', type: 'static' }, field: { name: S.txt('versions'), description: ' ' },
        onRender: function (item) {
          var v = window.snack_set.versions, list = Object.keys(v).sort().map(function (k) { return k + ' ' + v[k]; });
          item.find('.settings-param__descr').text(list.join(' · '));
        } });
      if (!have.snack_reset) S.add('snack', 'about', 90, { param: { name: 'snack_reset', type: 'button' }, field: { name: S.txt('reset'), description: S.txt('reset_d') },
        onChange: function () { window.snack_set.reset('snack'); } });
      return 'snack';
    };
    // «О паке» items an older copy added: kept (no second one), its reset button says what reset does now
    function adopt() {
      var have = {};
      (api.snack_get('snack') || []).forEach(function (d) {
        if (!d.param) return;
        have[d.param.name] = 1;
        if (d.param.name === 'snack_reset' && d.field) d.field.description = S.txt('reset_d');
      });
      return have;
    }
    // an older copy made «Закусь» already: take it over
    if (window.snack_settings && !(S.pages.snack && S.pages.snack.v2)) { delete window.snack_settings; S.pack(); }
    else try { adopt(); } catch (e) {}
    return S;
  }

  // ---------- the «Торренты» page: a release as one Apple list row ----------
  // Lampa draws a release as its whole title, a cloud of tags (resolution, every audio track, subtitles)
  // and a line of numbers. The row here: the quality pills, a short name (release type, resolution,
  // season), the size and the seeders on the right; under it the voices short (Ukrainian first, the
  // rest counted), the sound, the bitrate; then the tracker and the date. Lampa's parts stay in the row
  // (hidden: its marks and filters keep working); the full title is in the long-press menu.
  var REL_NAMES = { bdremux: 'BDRemux', remux: 'Remux', bdrip: 'BDRip', bluray: 'Blu-ray', 'blu-ray': 'Blu-ray', blueray: 'Blu-ray', 'blue-ray': 'Blu-ray', 'web-dl': 'WEB-DL', webdl: 'WEB-DL',
    'web-dlrip': 'WEB-DLRip', webrip: 'WEBRip', hdrip: 'HDRip', hdtvrip: 'HDTVRip', hdtv: 'HDTV', dvdrip: 'DVDRip', tvrip: 'TVRip', satrip: 'SATRip', camrip: 'CAMRip' };
  var REL = /(?:^|[^a-z])(bdremux|remux|bdrip|blue?-?ray|web-?dl(?:rip)?|webrip|hdtvrip|hdrip|hdtv|dvdrip|tvrip|satrip|camrip)(?![a-z])/i;
  var RES = /(?:^|[^\d])(2160|1080|720|576|480)[pрi]/i;
  var SEASON = /(?:сезон[ыи]?|season|сезони)\s*:?\s*(\d+(?:\s*[-–]\s*\d+)?)|\bS(\d{1,2})(?:E\d+)?\b/i;
  function torName(title) {
    var t = String(title || ''), m = REL.exec(t), r = RES.exec(t), sn = SEASON.exec(t), out = [];
    if (m) out.push(REL_NAMES[m[1].toLowerCase()] || m[1]);
    if (r) out.push(r[1] + 'p');   // (the pill says 4K / FHD; the name the exact lines)
    if (/(?:^|[^a-z])(?:hevc|[hx]\.?265)(?![a-z0-9])/i.test(t)) out.push('HEVC');
    if (sn) out.push(tr('tor_season', String(sn[1] || +sn[2]).replace(/\s+/g, '')));
    if (out.length) return out.join(' · ');
    // nothing known: the title's first part (before « / » or «[»)
    return t.split(/\s\/\s|\[/)[0].trim() || t;
  }
  // Lampa's ffprobe pills (<div class="m-resolution|m-audio|m-channels|…">text</div>), by kind
  function torPills(item) {
    var out = { resolution: [], audio: [], channels: [] };
    item.find('.torrent-item__ffprobe > *').each(function () {
      var k = /(?:^|\s)m-(\w+)/.exec(this.className), x = $(this).text().trim();
      if (k && out[k[1]] && x) out[k[1]].push(x);
    });
    return out;
  }
  // the voices short (a: the audio pills): Ukrainian tracks first, two shown, the rest as «+N»; without a
  // track list, the title's tail after its last «]» (rutracker writes the voices there)
  function torVoices(a, title) {
    if (!a.length) { var tail = String(title || '').split(']').pop().replace(/^[\s|,]+/, '').trim(); return tail.length > 60 ? tail.slice(0, 58) + '…' : tail; }
    var ua = a.filter(function (x) { return /^ukr|укр/i.test(x); }), rest = a.filter(function (x) { return ua.indexOf(x) < 0; });
    var list = ua.concat(rest), shown = list.slice(0, 2).join(', ');
    return list.length > 2 ? shown + ' +' + (list.length - 2) : shown;
  }
  function torRow(element, item) {
    if (!item || !item.length || item.hasClass('stv-tor-on')) return;
    // the fields Lampa prepared on the element (title, size, tracker, date, bitrate, seeds); its markup only
    // where one is missing. The pills are Lampa's own reading of ffprobe (its markup)
    var txt = function (v, sel) { v = v === undefined || v === null ? '' : String(v).trim(); return v || item.find(sel).text().trim(); };
    var title = element.title || element.Title || item.find('.torrent-item__title').text(), pills = torPills(item), q = pills.resolution;
    var seeds = parseInt(element.seeds !== undefined ? element.seeds : element.Seeders, 10) || 0, size = txt(element.size, '.torrent-item__size');
    var br = parseFloat(element.bitrate) > 0 ? element.bitrate + ' ' + Lampa.Lang.translate('torrent_item_mb') : item.find('.torrent-item__bitrate span').text().trim();
    var sub = [torVoices(pills.audio, title)].concat(pills.channels.slice(0, 1), br).filter(Boolean);
    var meta = [txt(element.tracker || element.Tracker, '.torrent-item__tracker'), txt(element.date, '.torrent-item__date')].filter(Boolean);
    if (/dolby\s*vision|(?:^|[^a-z])dv(?![a-z])/i.test(title) && q.indexOf('DV') < 0) q.push('DV');
    var top = q.map(function (x) { return '<span class="stv-tor__q' + (/^(4K|HDR|DV)/i.test(x) ? ' stv-tor__q--hi' : '') + '">' + esc(x) + '</span>'; }).join('');
    var row = $('<div class="stv-tor"><div class="stv-tor__l"><div class="stv-tor__top">' + top + '<span class="stv-tor__name">' + esc(torName(title)) + '</span></div>' +
      '<div class="stv-tor__sub">' + esc(sub.join(' · ')) + '</div><div class="stv-tor__meta">' + esc(meta.join(' · ')) + '</div></div>' +
      '<div class="stv-tor__r"><div class="stv-tor__size">' + esc(size) + '</div><div class="stv-tor__seeds' + (seeds ? '' : ' stv-tor__seeds--none') + '">↑ ' + seeds + '</div></div></div>');
    item.find('.torrent-item__viewed').appendTo(row.find('.stv-tor__top'));
    item.addClass('stv-tor-on').append(row);
  }
  // Lampa's «viewed» mark added to a row later (mark(): appended to the item) moved into the top line
  var viewedObs = null;
  function torViewed(item) {
    if (!window.MutationObserver || !item || !item.length || !item.hasClass('stv-tor-on')) return;
    if (viewedObs) viewedObs.disconnect();
    var el = item[0], move = function () {
      var v = item.children('.torrent-item__viewed');
      if (v.length) v.appendTo(item.find('.stv-tor__top').first());
    };
    viewedObs = new MutationObserver(move);
    viewedObs.observe(el, { childList: true });
  }
  // quick chips over the list: Lampa's own filter (quality, the Ukrainian language), switched in place
  var TQ = [{ key: 'quality', val: '4k', label: tr('filter_4k') }, { key: 'quality', val: '1080p', label: tr('filter_1080') }, { key: 'lang', uk: true, label: tr('filter_uk') }];
  function torComp() { try { var a = Lampa.Activity.active(); return a && a.component === 'torrents' && a.activity && a.activity.component; } catch (e) { return null; } }
  function torFilter(comp) { return objOf(comp.getFilterData()); }
  function tqVal(c) { return c.uk ? Lampa.Lang.translate('filter_lang_uk') : c.val; }
  function tqOn(d, c) { var v = d[c.key]; return $.isArray(v) && v.indexOf(tqVal(c)) >= 0; }
  function torChips() {
    var comp = torComp();
    // Lampa's torrent page methods the chips switch the filter with: all of them, else no chips
    if (!comp || ['getFilterData', 'setFilterData', 'buildFilterd', 'applyFilter', 'start'].some(function (f) { return typeof comp[f] !== 'function'; })) return;
    var line = $('.activity--active .torrent-filter');
    if (!line.length) return;
    if (!line.find('.stv-tq').length) {
      var after = line.find('.filter--filter'), made = [];
      TQ.slice().reverse().forEach(function (c) {
        var b = $('<div class="simple-button selector stv-tq"></div>').text(c.label);
        b.on('hover:enter', function () {
          var cmp = torComp(), chip = this;
          if (!cmp) return;
          var d = torFilter(cmp), v = tqVal(c), list = $.isArray(d[c.key]) ? d[c.key].slice() : [];
          if (list.indexOf(v) >= 0) list.splice(list.indexOf(v), 1); else list.push(v);
          d[c.key] = list;
          cmp.setFilterData(d);
          cmp.buildFilterd();
          cmp.applyFilter();
          torChipState();
          // as Lampa's own filter does: the remote's list built again (the rows are new), the chip kept
          cmp.start();
          try { Lampa.Controller.collectionFocus(chip, line); } catch (x) {}
        });
        after.after(b);
        made.push(b[0]);
      });
      // the page's remote list was made before the chips came: they join it (the focus stays where it is)
      var ctl = Lampa.Controller.enabled();
      if (made.length && ctl && ctl.name === 'content') { try { Lampa.Controller.collectionAppend(made); } catch (x) {} }
    }
    var q = line.find('.filter--search > div').text().trim();
    line.find('.filter--search').toggleClass('stv-has-q', !!q);
    torChipState();
    torFit();
  }
  // the list's height: Lampa makes it the screen less the header and the chips, not knowing the strip
  // (poster, title) the theme puts above them: its last rows were below the screen. Capped at the room
  // from its top to the screen's bottom (max-height: Lampa keeps setting the height)
  function torFit() {
    var sc = $('.activity--active.stv-torp .explorer__files-body > .scroll')[0];
    if (!sc) return;
    if (!themeOn()) { sc.style.maxHeight = ''; return; }
    var room = Math.floor(window.innerHeight - sc.getBoundingClientRect().top);
    if (room > 100) sc.style.maxHeight = room + 'px';
  }
  function torChipState() {
    var comp = torComp();
    if (!comp) return;
    var d = torFilter(comp);
    $('.activity--active .torrent-filter .stv-tq').each(function (i) { $(this).toggleClass('stv-tq--on', tqOn(d, TQ[i])); });
  }
  var torSoon = 0;
  function themeTorrent(e) {
    if (e.type === 'onenter' || e.type === 'onlong') torViewed(e.item);
    if (e.type === 'render') {
      torRow(e.element || {}, e.item);
      if (!torSoon) torSoon = setTimeout(function () { torSoon = 0; try { torChips(); } catch (x) {} }, 0);
    }
    // the full title first in the long-press menu (Lampa's own actions after it). Escaped: Lampa's template
    // puts it in as HTML through String.replace («$&» in a title would be replaced too: «$» as &#36;)
    if (e.type === 'onlong' && e.menu && e.element && e.element.Title) e.menu.unshift({ title: esc(e.element.Title).replace(/\$/g, '&#36;'), subtitle: tr('tor_full') });
  }

  // ---------- settings («Закусь TV»): the switch; Вид, Главная и карточка, Производительность (only
  // while the theme is on); О плагине ----------
  function freeText() { return (PACK.f || [])[langIdx()] || ''; }
  function settings() {
    try {
      var C = PACK.c, S = packSettings();
      S.version(tr('name'), VERSION);   // «Закусь» › «О паке» › versions
      // «hide …» (up to 0.6.6) → «show …»: the viewer's choice carried over once
      Object.keys(SHOW_WAS).forEach(function (n) {
        var was = Lampa.Storage.get(SHOW_WAS[n], ''), now = Lampa.Storage.get(n, '');
        if (was === null || was === undefined || was === '' || (now !== null && now !== undefined && now !== '')) return;
        Lampa.Storage.set(n, !(was === true || was === 'true'));
      });
      S.page(C, { name: tr('name'),
        icon: '<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><rect x="2.5" y="4.5" width="19" height="12.5" rx="2.5" fill="none" stroke="#fff" stroke-width="2"/><path d="M8 20.5h8" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>',
        groups: [{ id: 'main' }, { id: 'look', title: tr('g_look') }, { id: 'home', title: tr('g_home') }, { id: 'speed', title: tr('g_speed') }, { id: 'about', title: tr('g_about') }] });
      var on = function () { return opt(K.on) !== false; };
      var n = 0;
      var p = function (group, name, type, field, values, more) {
        var d = { param: { name: name, type: type, 'default': DEF[name] }, field: field, snack_show: on, onChange: function () { apply(); } };
        if (values) d.param.values = values;
        for (var x in more || {}) d[x] = more[x];
        S.add(C, group, ++n, d);
      };
      var three = { auto: tr('auto'), on: tr('on_'), off: tr('off_') };
      // on / off: the folder is drawn again (the other options come or go with it); the pages already
      // open are rebuilt (wide cards, the banner, the rows come or go) once the settings are closed
      // (rebuilding them now would close the settings)
      var rebuild = false;
      try { Lampa.Settings.listener.follow('close', function () { if (rebuild) { rebuild = false; try { Lampa.Activity.refresh(true); } catch (x) {} } }); } catch (x) {}
      p('main', K.on, 'trigger', { name: tr('on') }, null, { snack_show: null, onChange: function () {
        apply(); rebuild = true;
        setTimeout(function () { try { Lampa.Settings.update(); } catch (x) {} }, 0);
      } });
      p('look', K.head, 'trigger', { name: tr('h_head'), description: tr('h_head_d') });
      p('look', K.titles, 'trigger', { name: tr('titles'), description: tr('titles_d') });
      p('look', K.tint, 'trigger', { name: tr('tint'), description: tr('tint_d') });
      p('look', K.logo_lang, 'select', { name: tr('logo_lang') }, { ui: tr('logo_ui'), uk: 'Українська', ru: 'Русский', en: 'English' });
      p('home', K.episodes, 'trigger', { name: tr('episodes') });
      p('home', K.shots, 'trigger', { name: tr('h_shots') });
      p('home', K.loc, 'trigger', { name: tr('loc'), description: tr('loc_d') });
      p('home', K.react, 'trigger', { name: tr('h_react') });
      p('home', K.tech, 'trigger', { name: tr('h_tech'), description: tr('h_tech_d') });
      // Lampa's own round «Watch»: beside Autopilot's white button; without Autopilot it always stays
      p('home', K.play, 'trigger', { name: tr('h_play'), description: ' ' }, null, { onRender: function (item) {
        var d = item.find('.settings-param__descr');
        if (apHasServer()) d.remove(); else d.text(tr('h_play_d'));
      } });
      p('speed', K.img, 'select', { name: tr('img_q'), description: tr('img_q_d') }, { auto: tr('auto'), eco: tr('q_eco'), max: tr('q_max') });
      S.add(C, 'about', 1, { param: { name: 'stv_version', type: 'static' }, field: { name: tr('name') + ' ' + VERSION } });
      // who to ask, and that it is free (from the encoded block, like Autopilot's)
      S.add(C, 'about', 2, { param: { name: 'stv_support', type: 'static' }, field: { name: tr('support') + (PACK.n ? ' · ' + PACK.n : ''), description: (PACK.l || '') + '<br>' + freeText() } });
      S.add(C, 'about', 3, { param: { name: 'stv_reset', type: 'button' }, field: { name: tr('reset'), description: tr('reset_d') },
        onChange: function () { S.reset(C, function () { apply(); }); } });
    } catch (e) { log(e && e.message); }
  }

  // ---------- start ----------
  function start() {
    if (started || !PACK.c) return;
    ensureMovilyDefaults();
    started = true;
    logoCache();
    settings();
    apply();
    Lampa.Listener.follow('full', guard(function (e) {
      if (e.type === 'start') reorderRows(e.link);
      if (e.type === 'complite') themeFull(e);
      if (e.type === 'options') moreOptions(e);
      if (e.type === 'build' && e.name === 'episodes') themeEpisodes(e);
    }));
    try {
      Lampa.Controller.listener.follow('toggle', guard(function (e) {
        if (e.name !== 'full_start') return;
        var a = Lampa.Activity.active();
        if (a && a.activity) markButtons(a.activity.render());
      }));
    } catch (x) {}
    Lampa.Listener.follow('resize_end', function () { try { apply(); torFit(); } catch (x) {} });
    Lampa.Listener.follow('torrent', guard(themeTorrent));
    hookInstances();
    hookSection('myperson', PeopleGrid);
    hookSection('timetable', function (object) { return new Schedule(object); });
    trackKeys();
    touchPosters();
    cardMenuTitle();
    Lampa.Listener.follow('activity', function (e) {
      try {

        if (e.type === 'init') {
          building = e.object && e.object.component ? e.object : { component: e.component || '' };
          // Set the floating-header layout while the new Activity is still hidden.
          // Doing this at `start` makes the already visible page jump after loading.
          floatHead();
        }
        // the torrents page: its slide marked (the look of Explorer + Filter only there, not on the online
        // plugins' pages that use them too)
        if (e.type === 'init' && e.component === 'torrents' && e.object && e.object.activity) e.object.activity.render().addClass('stv-torp');
        // Autopilot's screen: its picture runs under the floating header (no inset of Lampa's, see cssBars)
        if (e.type === 'init' && e.component === 'alc_auto_view' && e.object && e.object.activity) e.object.activity.render().addClass('stv-apv');
        if (e.type === 'start' || e.type === 'archive' || e.type === 'destroy') building = null;
        if (e.type === 'destroy') pruneWatched(e.object && e.object.activity && e.object.activity.render ? e.object.activity.render(true) : null);
        homeOrder(e);
        if (e.type === 'archive') floatHead();
        if (e.type === 'start' || e.type === 'archive') pageStateLater();
        if (e.type === 'start' && e.component === 'actor' && themeOn()) themePerson(e.object);
      } catch (x) {}
    });
    try { Lampa.Controller.listener.follow('toggle', function () { pageStateLater(); }); } catch (x) {}
    pageState();
    log('ready ' + VERSION + ' ' + M + (L ? ' lite' : ''));
  }
  // for the pack's other plugins: «Трейлеры» asks whether background trailers fit the current look
  // (trailers: whether «auto» background trailers fit the current look: not in the light mode)
  // imgSize: the TMDB size the theme would take for a picture this wide (css px; the «Картинки» option),
  // so Autopilot's episode cards load the same stills as the theme's; plainText: TMDB text as the theme
  // shows it (no emoji boxes on TVs)
  window.snack_tv = { version: 2, trailers: function () { try { return themeOn() ? !lite() : true; } catch (e) { return true; } },
    imgSize: function (kind, cssW) { return tmdbSize(kind, cssW); },
    plainText: function (t) { return plainText(t); } };
  function startSafe() { try { start(); } catch (x) { log(x && x.message); } }
  if (window.appready) startSafe();
  else Lampa.Listener.follow('app', function (e) { if (e.type === 'ready') startSafe(); });
})();


/* ===== snack-leftdock ===== */
(function () {
  'use strict';

  const PLUGIN_GUARD_KEY = '__APPLETV_AGNATIVE_TOPNAV__';

  function canBootPlugin() {
    if (typeof window === 'undefined') return false;
    if (window[PLUGIN_GUARD_KEY]) return false;
    window[PLUGIN_GUARD_KEY] = true;
    return true;
  }

  const AGNATIVE_KEYS = {
    STYLE_ID: 'appletv-agnative-topnav-style',
    BODY_CLASS: 'appletv-agnative-topnav',
    CLOCK_ID: 'agnative-topnav-clock',
    TMDB_KEY: '4ef0d7355d9ffb5151e987764708ce96',
    ENABLE_KEY: 'appletv_agnative_topnav_enabled',
    GLARE_KEY: 'appletv_agnative_topnav_glare_enabled',
    CARD_ANIM_KEY: 'appletv_agnative_card_anim',
    CARD_ANIM_ATTR: 'data-agnative-card-anim',
    CARD_ANIM_ORBIT_KEY: 'appletv_agnative_card_anim_orbit',
    TOPNAV_ITEMS_KEY: 'appletv_agnative_topnav_items',
    LOGO_LANG_KEY: 'appletv_agnative_logo_lang',
    FONT_SIZE_KEY: 'appletv_agnative_font_size',
    UI_LANG_KEY: 'appletv_agnative_ui_lang',
    BACKDROP_KEY: 'appletv_agnative_backdrop',
    BADGE_KEY: 'appletv_agnative_badge',
    RATING_KEY: 'appletv_agnative_rating',
    RATING_STYLE_KEY: 'appletv_agnative_rating_style',
    CATEGORY_SIZE_KEY: 'appletv_agnative_category_size',
    CARD_SIZE_KEY: 'appletv_agnative_card_size',
    CLOCK_SECONDS_KEY: 'appletv_agnative_clock_seconds',
    CONTROL_PANEL_KEY: 'appletv_agnative_control_panel',
    PERF_MODE_KEY: 'appletv_agnative_perf_mode',
    SETTINGS_COMPONENT: 'agnative',
    TOPNAV_SETTINGS_COMPONENT: 'agnative_topnav',
    GLARE_CLASS: 'appletv-agnative-topnav-glare',
    FONT_SIZE_ATTR: 'data-agnative-font',
    BACKDROP_ATTR: 'data-agnative-backdrop',
    BADGE_ATTR: 'data-agnative-badge',
    RATING_ATTR: 'data-agnative-rating',
    RATING_STYLE_ATTR: 'data-agnative-rating-style',
    CATEGORY_SIZE_ATTR: 'data-agnative-category',
    CARD_SIZE_ATTR: 'data-agnative-card-size',
    LOGO_SIZE_KEY: 'appletv_agnative_logo_size',
    LOGO_SIZE_ATTR: 'data-agnative-logo-size',
    CACHE_SIZE_KEY: 'appletv_agnative_cache_size',
    POSTER_QUALITY_KEY: 'appletv_agnative_poster_quality',
    BACKDROP_QUALITY_KEY: 'appletv_agnative_backdrop_quality',
    PERF_ATTR: 'data-agnative-perf',
    FLEX_GAP_ATTR: 'data-agnative-flex-gap',
    OVERLAY_ALIGN_KEY: 'appletv_agnative_overlay_align',
    OVERLAY_ALIGN_ATTR: 'data-agnative-overlay-align',
    CARD_IMAGE_MODE_KEY: 'appletv_agnative_card_image_mode',
    CARD_IMAGE_MODE_ATTR: 'data-agnative-card-image-mode',
    LOGO_TITLE_KEY: 'appletv_agnative_logo_title_fallback',
    HERO_KEY: 'appletv_agnative_hero_enabled',
    HERO_SETTINGS_COMPONENT: 'agnative_hero',
    HERO_ALIGN_KEY: 'appletv_agnative_hero_align',
    HERO_ALIGN_ATTR: 'data-agnative-hero-align',
    HERO_INDICATORS_KEY: 'appletv_agnative_hero_indicators',
    HERO_ANIMATION_KEY: 'appletv_agnative_hero_animation',
    HERO_ANIMATION_ATTR: 'data-agnative-hero-anim',
    HERO_INTERVAL_KEY: 'appletv_agnative_hero_interval',
    HERO_PAN_KEY: 'appletv_agnative_hero_pan',
    HERO_BG_ANIM_KEY: 'appletv_agnative_hero_bg_anim',
    HERO_QUALITY_KEY: 'appletv_agnative_hero_quality',
    HERO_TRAILER_KEY: 'appletv_agnative_hero_trailer',
    HERO_TRAILER_MODE_KEY: 'appletv_agnative_hero_trailer_mode',
    HERO_TRAILER_DELAY_KEY: 'appletv_agnative_hero_trailer_delay',
    HERO_TRAILER_QUALITY_KEY: 'appletv_agnative_hero_trailer_quality',
    TOPNAV_ENABLE_KEY: 'appletv_agnative_topnav_visible',
    TOPNAV_ICONS_ORDER_KEY: 'appletv_agnative_topnav_icons_order',
    TOPNAV_SIZE_KEY: 'appletv_agnative_topnav_size',
    TOPNAV_SIZE_ATTR: 'data-agnative-topnav-size',
    SETTINGS_HIDE_KEY: 'appletv_agnative_settings_hide',
    SETTINGS_HIDE_COMPONENT: 'agnative_settings_hide'
  };

  const PLUGIN_VERSION = '0.4.3';
  const PLUGIN_AUTHORS = 'llowmikee, nrsua, gwynnbleiidd, arabianq, ang3el7z, dimir96';

  const ru = {
    nav_feed: 'Лента',
    badge_movie: 'ФИЛЬМ', badge_tv: 'СЕРИАЛ',
    set_about_version: 'Версия',
    set_about_authors: 'Авторы',
    set_main_title: 'Основные настройки',
    set_enable_name: 'AppleTV AgNative',
    set_enable_desc: 'Включает и выключает плагин',
    set_card_anim_name: 'Анимация карточек',
    set_card_anim_desc: 'Эффект при наведении/фокусе на карточку',
    val_card_anim_off: 'Выключено',
    val_card_anim_veoveo: 'Наклон veoveo.ru (arabian_q)',
    val_card_anim_appletv: 'DepthTV (based on marcreichel)',
    set_card_anim_orbit_name: 'Авто-анимация на ТВ',
    set_card_anim_orbit_desc: 'На сфокусированной карточке имитировать круговое движение',
    set_topnav_name: 'Пункты Topnav', set_topnav_desc: 'Меню вверху страницы',
    set_topnav_title: 'Пункты верхнего меню',
    set_topnav_item_desc: 'Пункт menu_list: ',
    set_logo_lang_name: 'Язык логотипов',
    set_logo_lang_desc: 'Если логотипа на выбранном языке нет, используется английский',
    set_font_size_name: 'Размер шрифта',
    set_font_size_desc: 'Масштаб текста',
    set_ui_lang_desc: 'Язык плагина',
    val_on: 'Включить', val_off: 'Выключить',
    val_hide: 'Скрыть',
    val_auto: 'Автоматически',
    val_size_xs: 'Мелкий', val_size_sm: 'Маленький',
    val_size_md: 'Обычный', val_size_lg: 'Крупный', val_size_xl: 'Огромный',
    val_rating_color: 'Цветной', val_rating_mono: 'Монохромный',
    set_backdrop_name: 'Горизонтальные карточки медиаконтента',
    set_backdrop_desc: 'Если опция включена отображаются горизонтальные карточки, если выключена то вертикальные',
    set_badge_name: 'Бейдж «Фильм/Сериал»',
    set_badge_desc: 'Бейдж в левом верхнем углу карточки',
    set_rating_desc: 'Показывать оценку в правом верхнем углу карточки',
    set_rating_style_name: 'Стиль рейтинга TMDB',
    set_rating_style_desc: 'Цветной или монохромный стиль рейтинга tmdb',
    set_reset_name: 'Сбросить настройки',
    set_reset_desc: 'Вернуть все параметры плагина к значениям по умолчанию',
    set_reset_done: 'Настройки AppleTV AgNative сброшены',
    set_category_size_name: 'Размер названий категорий',
    set_category_size_desc: 'Заголовки полок (Популярное, Новинки и т.д.)',
    set_card_size_name: 'Размер карточек',
    set_card_size_desc: 'Ширина карточек в лентах',
    set_logo_size_name: 'Размер логотипа фильма',
    set_logo_size_desc: 'Максимальная ширина логотипа на карточке относительно карточки медиаконтента',
    set_clock_seconds_name: 'Секунды в часах',
    set_clock_seconds_desc: 'Показывать секунды рядом с часами в шапке',
    set_control_panel_name: 'Панель по клику на часы',
    set_control_panel_desc: 'Settings, Synchronization, Player, Cache & Data',
    set_perf_mode_name: 'Режим производительности',
    set_perf_mode_desc: 'Снижает нагрузку на слабых устройствах: отключает блюр, блики и тяжёлую анимацию',
    val_unlimited: 'Без ограничений',
    set_cache_size_name: 'Размер кеша изображений',
    set_cache_size_desc: 'Максимальный объём изображений в локальном кеше. При превышении удаляются самые старые записи',
    val_perf_auto: 'Автоматически',
    val_perf_high: 'Максимум (все эффекты)',
    val_perf_low: 'Слабое устройство',
    val_perf_ultra: 'Очень слабое устройство',
    set_poster_quality_name: 'Качество постеров',
    set_poster_quality_desc: 'Разрешение изображений постеров с TMDB',
    set_overlay_align_name: 'Выравнивание подписи карточки',
    set_overlay_align_desc: 'Горизонтальное выравнивание названия и метаданных на карточке',
    val_overlay_align_start: 'По левому краю',
    val_overlay_align_center: 'По центру',
    val_overlay_align_end: 'По правому краю',
    set_section_cards: 'Карточки',
    set_section_text: 'Текст и шрифты',
    set_section_clock: 'Часы',
    set_section_data: 'Данные',
    set_card_image_mode_name: 'Тип изображения карточки',
    set_card_image_mode_desc: 'Бекдроп + логотип или постер без логотипа',
    val_card_image_backdrop: 'Бекдроп + Логотип',
    val_card_image_poster: 'Постер',
    set_logo_title_name: 'Название на локальном языке',
    set_logo_title_desc: 'Показывать название на локальном языке, если логотип или постер не на локальном',
    set_hero_name: 'Hero баннер',
    set_hero_desc: 'Большой баннер вверху главного экрана',
    set_hero_title: 'Настройки Hero баннера',
    set_hero_enable_name: 'Hero баннер',
    set_hero_enable_desc: 'Большой баннер вверху главного экрана',
    set_hero_align_name: 'Положение текста',
    set_hero_align_desc: 'Где расположен блок с названием и описанием',
    val_hero_align_top: 'Сверху',
    val_hero_align_center: 'По центру',
    val_hero_align_bottom: 'Снизу',
    set_hero_indicators_name: 'Полоски карточек',
    set_hero_indicators_desc: 'Показывать индикаторы, по нажатию открывают соответствующую карточку',
    set_hero_animation_name: 'Плавная анимация',
    set_hero_animation_desc: 'Плавная смена контента баннера при ротации',
    set_hero_interval_name: 'Интервал смены',
    set_hero_interval_desc: 'Как часто баннер переключается на следующую карточку',
    set_hero_bg_anim_name: 'Анимация фона',
    set_hero_bg_anim_desc: 'Плавное движение фоновой картинки за время одного слайда',
    val_anim_pan_down: 'Панорама ↓', val_anim_pan_up: 'Панорама ↑',
    val_anim_zoom_in: 'Приближение', val_anim_zoom_out: 'Отдаление',
    val_anim_drift: 'Дрейф', val_anim_breathe: 'Дыхание',
    set_hero_quality_name: 'Качество фона',
    set_hero_quality_desc: 'Разрешение фоновой картинки баннера',
    set_hero_trailer_name: 'Трейлер при простое',
    set_hero_trailer_desc: 'Через паузу без действий в баннере проигрывается трейлер (без звука)',
    set_hero_trailer_mode_name: 'Режим баннера',
    set_hero_trailer_mode_desc: 'Показывать ли трейлер поверх постера после простоя',
    val_trailer_mode_posters: 'Только постеры',
    val_trailer_mode_mixed: 'Постеры + трейлер после простоя',
    val_trailer_mode_trailers: 'Только трейлеры',
    set_hero_trailer_delay_name: 'Задержка трейлера',
    set_hero_trailer_delay_desc: 'Сколько ждать бездействия перед запуском трейлера',
    set_hero_trailer_quality_name: 'Качество трейлера',
    set_hero_trailer_quality_desc: 'Разрешение трейлеров в баннере',
    val_sec_short: 'сек',
    hero_btn_watch: 'Смотреть',
    set_section_beta: 'Beta - функции',
    set_section_topnav: 'Верхняя панель',
    set_section_hero_banner: 'Hero-баннер',
    set_section_logos: 'Логотипы и постеры',
    set_topnav_enable_name: 'Верхняя панель навигации',
    set_topnav_enable_desc: 'Показывать или скрыть верхнюю панель (меню / часы)',
    set_topnav_size_name: 'Размер верхней панели',
    set_topnav_size_desc: 'Масштаб панели сверху (пункты меню, часы, профиль)',
    set_topnav_icons_order_name: 'Поиск и избранное',
    set_topnav_icons_order_desc: 'Где разместить иконки поиска и избранного на верхней панели',
    val_topnav_icons_end: 'Оба в конце',
    val_topnav_icons_start: 'Оба в начале',
    val_topnav_icons_split: 'Поиск в начале, избранное в конце',
    set_topnav_position: 'Позиция',
    set_settings_hide_name: 'Скрыть разделы настроек',
    set_settings_hide_desc: 'Выбрать какие разделы верхнего уровня скрыть в настройках Lampa',
    set_settings_hide_title: 'Скрыть разделы',
    set_settings_hide_item_desc: 'Скрыть этот раздел из главных настроек Lampa'
  };

  const en = {
    nav_feed: 'Feed',
    badge_movie: 'MOVIE', badge_tv: 'TV SHOW',
    set_about_version: 'Version',
    set_about_authors: 'Authors',
    set_main_title: 'Main settings',
    set_enable_name: 'AppleTV AgNative',
    set_enable_desc: 'Enables and disables the plugin',
    set_card_anim_name: 'Card animation',
    set_card_anim_desc: 'Effect on card hover / focus',
    val_card_anim_off: 'Off',
    val_card_anim_veoveo: 'veoveo.ru tilt (arabian_q)',
    val_card_anim_appletv: 'DepthTV (based on marcreichel)',
    set_card_anim_orbit_name: 'Auto animation on TV',
    set_card_anim_orbit_desc: 'Simulate a circular motion on the focused card',
    set_topnav_name: 'Topnav items', set_topnav_desc: 'Top page menu',
    set_topnav_title: 'Top navigation items',
    set_topnav_item_desc: 'menu_list item: ',
    set_logo_lang_name: 'Logo language',
    set_logo_lang_desc: 'If no logo in chosen language, English is used',
    set_font_size_name: 'Font size',
    set_font_size_desc: 'Text scale',
    set_ui_lang_desc: 'Plugin language',
    val_on: 'Enable', val_off: 'Disable',
    val_hide: 'Hide',
    val_auto: 'Auto',
    val_size_xs: 'Extra small', val_size_sm: 'Small',
    val_size_md: 'Normal', val_size_lg: 'Large', val_size_xl: 'Extra large',
    val_rating_color: 'Colored', val_rating_mono: 'Monochrome',
    set_backdrop_name: 'Landscape media cards',
    set_backdrop_desc: 'If enabled shows landscape cards, if disabled shows portrait cards',
    set_badge_name: '"Movie/TV" badge',
    set_badge_desc: 'Badge in the top-left corner of the card',
    set_rating_desc: 'Show score in the top-right corner of the card',
    set_rating_style_name: 'TMDB rating style',
    set_rating_style_desc: 'Colored or monochrome tmdb rating style',
    set_reset_name: 'Reset settings',
    set_reset_desc: 'Restore all plugin options to defaults',
    set_reset_done: 'AppleTV AgNative settings reset',
    set_category_size_name: 'Category title size',
    set_category_size_desc: 'Section titles (Popular, New, etc.)',
    set_card_size_name: 'Card size',
    set_card_size_desc: 'Card width in rows',
    set_logo_size_name: 'Movie logo size',
    set_logo_size_desc: 'Maximum logo width relative to the media card',
    set_clock_seconds_name: 'Seconds in clock',
    set_clock_seconds_desc: 'Show seconds next to the header clock',
    set_control_panel_name: 'Clock click panel',
    set_control_panel_desc: 'Settings, Synchronization, Player, Cache & Data',
    set_perf_mode_name: 'Performance mode',
    set_perf_mode_desc: 'Reduces load on weak devices: disables blur, glare and heavy animations',
    val_unlimited: 'Unlimited',
    set_cache_size_name: 'Image cache size',
    set_cache_size_desc: 'Maximum size of locally cached images. Oldest entries are removed when the limit is exceeded',
    val_perf_auto: 'Auto',
    val_perf_high: 'Maximum (all effects)',
    val_perf_low: 'Weak device',
    val_perf_ultra: 'Very weak device',
    set_poster_quality_name: 'Poster quality',
    set_poster_quality_desc: 'Resolution of poster images from TMDB',
    set_overlay_align_name: 'Card overlay alignment',
    set_overlay_align_desc: 'Horizontal alignment of title and metadata on the card',
    val_overlay_align_start: 'Left',
    val_overlay_align_center: 'Center',
    val_overlay_align_end: 'Right',
    set_section_cards: 'Cards',
    set_section_text: 'Text & Fonts',
    set_section_clock: 'Clock',
    set_section_data: 'Data',
    set_card_image_mode_name: 'Card image type',
    set_card_image_mode_desc: 'Backdrop + logo or poster without logo',
    val_card_image_backdrop: 'Backdrop + Logo',
    val_card_image_poster: 'Poster',
    set_logo_title_name: 'Local language title',
    set_logo_title_desc: 'Show title in local language when the logo or poster is not in local',
    set_hero_name: 'Hero banner',
    set_hero_desc: 'Large banner at the top of the main screen',
    set_hero_title: 'Hero banner settings',
    set_hero_enable_name: 'Hero banner',
    set_hero_enable_desc: 'Large banner at the top of the main screen',
    set_hero_align_name: 'Text position',
    set_hero_align_desc: 'Where the title and description block sits',
    val_hero_align_top: 'Top',
    val_hero_align_center: 'Center',
    val_hero_align_bottom: 'Bottom',
    set_hero_indicators_name: 'Card strips',
    set_hero_indicators_desc: 'Show indicator strips, pressing opens the matching card',
    set_hero_animation_name: 'Smooth animation',
    set_hero_animation_desc: 'Smooth content transition when the banner rotates',
    set_hero_interval_name: 'Slide interval',
    set_hero_interval_desc: 'How often the banner rotates to the next card',
    set_hero_bg_anim_name: 'Background animation',
    set_hero_bg_anim_desc: 'Ambient motion applied to the backdrop image during each slide',
    val_anim_pan_down: 'Pan ↓', val_anim_pan_up: 'Pan ↑',
    val_anim_zoom_in: 'Zoom in', val_anim_zoom_out: 'Zoom out',
    val_anim_drift: 'Drift', val_anim_breathe: 'Breathe',
    set_hero_quality_name: 'Background quality',
    set_hero_quality_desc: 'Banner backdrop image resolution',
    set_hero_trailer_name: 'Trailer on idle',
    set_hero_trailer_desc: 'After a pause with no input, the banner plays the trailer (muted)',
    set_hero_trailer_mode_name: 'Banner mode',
    set_hero_trailer_mode_desc: 'Whether to play a trailer over the poster after idle',
    val_trailer_mode_posters: 'Posters only',
    val_trailer_mode_mixed: 'Posters + trailer after idle',
    val_trailer_mode_trailers: 'Trailers only',
    set_hero_trailer_delay_name: 'Trailer delay',
    set_hero_trailer_delay_desc: 'How long to wait while idle before starting the trailer',
    set_hero_trailer_quality_name: 'Trailer quality',
    set_hero_trailer_quality_desc: 'Resolution of trailers played in the banner',
    val_sec_short: 'sec',
    hero_btn_watch: 'Watch',
    set_section_beta: 'Beta features',
    set_section_topnav: 'Top navigation',
    set_section_hero_banner: 'Hero banner',
    set_section_logos: 'Logos and posters',
    set_topnav_enable_name: 'Top navigation bar',
    set_topnav_enable_desc: 'Show or hide the top navigation (logo / menu items / time)',
    set_topnav_size_name: 'Top navigation size',
    set_topnav_size_desc: 'Scale of the topnav bar (menu items, clock, profile)',
    set_topnav_icons_order_name: 'Search & favorites',
    set_topnav_icons_order_desc: 'Where to place the search and favorites icons on the top navigation',
    val_topnav_icons_end: 'Both at the end',
    val_topnav_icons_start: 'Both at the start',
    val_topnav_icons_split: 'Search at start, favorites at end',
    set_topnav_position: 'Position',
    set_settings_hide_name: 'Hide settings sections',
    set_settings_hide_desc: 'Choose which top-level sections to hide in Lampa settings',
    set_settings_hide_title: 'Hide sections',
    set_settings_hide_item_desc: 'Hide this section from main Lampa settings'
  };

  const uk = {
    nav_feed: 'Стрічка',
    badge_movie: 'ФІЛЬМ', badge_tv: 'СЕРІАЛ',
    set_about_version: 'Версія',
    set_about_authors: 'Автори',
    set_main_title: 'Основні налаштування',
    set_enable_name: 'AppleTV AgNative',
    set_enable_desc: 'Вмикає та вимикає плагін',
    set_card_anim_name: 'Анімація карток',
    set_card_anim_desc: 'Ефект при наведенні/фокусі на картку',
    val_card_anim_off: 'Вимкнено',
    val_card_anim_veoveo: 'Нахил veoveo.ru (arabian_q)',
    val_card_anim_appletv: 'DepthTV (based on marcreichel)',
    set_card_anim_orbit_name: 'Авто-анімація на ТВ',
    set_card_anim_orbit_desc: 'На сфокусованій картці імітувати круговий рух',
    set_topnav_name: 'Пункти Topnav', set_topnav_desc: 'Меню вгорі сторінки',
    set_topnav_title: 'Пункти верхнього меню',
    set_topnav_item_desc: 'Пункт menu_list: ',
    set_logo_lang_name: 'Мова логотипів',
    set_logo_lang_desc: 'Якщо логотип обраною мовою відсутній, використовується англійська',
    set_font_size_name: 'Розмір шрифту',
    set_font_size_desc: 'Масштаб тексту',
    set_ui_lang_desc: 'Мова плагіна',
    val_on: 'Увімкнути', val_off: 'Вимкнути',
    val_hide: 'Приховати',
    val_auto: 'Автоматично',
    val_size_xs: 'Дрібний', val_size_sm: 'Малий',
    val_size_md: 'Звичайний', val_size_lg: 'Великий', val_size_xl: 'Величезний',
    val_rating_color: 'Кольоровий', val_rating_mono: 'Монохромний',
    set_backdrop_name: 'Горизонтальні картки медіаконтенту',
    set_backdrop_desc: 'Якщо опція увімкнена відображаються горизонтальні картки, якщо вимкнена то вертикальні',
    set_badge_name: 'Бейдж «Фільм/Серіал»',
    set_badge_desc: 'Бейдж у лівому верхньому куті картки',
    set_rating_desc: 'Показувати оцінку у правому верхньому куті картки',
    set_rating_style_name: 'Стиль рейтингу TMDB',
    set_rating_style_desc: 'Кольоровий або монохромний вигляд стилю рейтингу tmdb',
    set_reset_name: 'Скинути налаштування',
    set_reset_desc: 'Повернути всі параметри плагіна до значень за замовчуванням',
    set_reset_done: 'Налаштування AppleTV AgNative скинуто',
    set_category_size_name: 'Розмір назв категорій',
    set_category_size_desc: 'Заголовки поличок (Популярне, Новинки тощо)',
    set_card_size_name: 'Розмір карточок',
    set_card_size_desc: 'Ширина карточок у стрічках',
    set_logo_size_name: 'Розмір логотипу фільму',
    set_logo_size_desc: 'Максимальна ширина логотипу на картці відносно картки медіаконтенту',
    set_clock_seconds_name: 'Секунди в годиннику',
    set_clock_seconds_desc: 'Показувати секунди поруч із годинником у шапці',
    set_control_panel_name: 'Панель за кліком на годинник',
    set_control_panel_desc: 'Settings, Synchronization, Player, Cache & Data',
    set_perf_mode_name: 'Режим продуктивності',
    set_perf_mode_desc: 'Зменшує навантаження на слабких пристроях: вимикає блюр, відблиски й важку анімацію',
    val_unlimited: 'Без обмежень',
    set_cache_size_name: 'Розмір кешу зображень',
    set_cache_size_desc: 'Максимальний обсяг зображень у локальному кеші. При перевищенні видаляються найстаріші записи',
    val_perf_auto: 'Автоматично',
    val_perf_high: 'Максимум (всі ефекти)',
    val_perf_low: 'Слабкий пристрій',
    val_perf_ultra: 'Дуже слабкий пристрій',
    set_poster_quality_name: 'Якість постерів',
    set_poster_quality_desc: 'Роздільна здатність зображень постерів з TMDB',
    set_overlay_align_name: 'Вирівнювання підпису картки',
    set_overlay_align_desc: 'Горизонтальне вирівнювання назви та метаданих на картці',
    val_overlay_align_start: 'Ліворуч',
    val_overlay_align_center: 'По центру',
    val_overlay_align_end: 'Праворуч',
    set_section_cards: 'Картки',
    set_section_text: 'Текст і шрифти',
    set_section_clock: 'Годинник',
    set_section_data: 'Дані',
    set_card_image_mode_name: 'Тип зображення картки',
    set_card_image_mode_desc: 'Бекдроп + логотип або постер без логотипу',
    val_card_image_backdrop: 'Бекдроп + Логотип',
    val_card_image_poster: 'Постер',
    set_logo_title_name: 'Назва на локальній мові',
    set_logo_title_desc: 'Показувати назву локальною мовою, якщо логотип або постер не на локальній',
    set_hero_name: 'Hero банер',
    set_hero_desc: 'Великий банер вгорі головного екрану',
    set_hero_title: 'Налаштування Hero банера',
    set_hero_enable_name: 'Hero банер',
    set_hero_enable_desc: 'Великий банер вгорі головного екрану',
    set_hero_align_name: 'Положення тексту',
    set_hero_align_desc: 'Де розташований блок з назвою та описом',
    val_hero_align_top: 'Зверху',
    val_hero_align_center: 'По центру',
    val_hero_align_bottom: 'Знизу',
    set_hero_indicators_name: 'Смужки карток',
    set_hero_indicators_desc: 'Показувати індикатори, по натисканню відкривають відповідну картку',
    set_hero_animation_name: 'Плавна анімація',
    set_hero_animation_desc: 'Плавна зміна контенту банера при ротації',
    set_hero_interval_name: 'Інтервал зміни',
    set_hero_interval_desc: 'Як часто банер перемикається на наступну картку',
    set_hero_bg_anim_name: 'Анімація фону',
    set_hero_bg_anim_desc: 'Плавний рух фонової картинки за час одного слайда',
    val_anim_pan_down: 'Панорама ↓', val_anim_pan_up: 'Панорама ↑',
    val_anim_zoom_in: 'Наближення', val_anim_zoom_out: 'Віддалення',
    val_anim_drift: 'Дрейф', val_anim_breathe: 'Дихання',
    set_hero_quality_name: 'Якість фону',
    set_hero_quality_desc: 'Роздільна здатність фонової картинки банера',
    set_hero_trailer_name: 'Трейлер при простої',
    set_hero_trailer_desc: 'Після паузи без дій у банері відтворюється трейлер (без звуку)',
    set_hero_trailer_mode_name: 'Режим банера',
    set_hero_trailer_mode_desc: 'Чи показувати трейлер поверх постера після простою',
    val_trailer_mode_posters: 'Лише постери',
    val_trailer_mode_mixed: 'Постери + трейлер після простою',
    val_trailer_mode_trailers: 'Тільки трейлери',
    set_hero_trailer_delay_name: 'Затримка трейлера',
    set_hero_trailer_delay_desc: 'Скільки чекати бездіяльності перед запуском трейлера',
    set_hero_trailer_quality_name: 'Якість трейлера',
    set_hero_trailer_quality_desc: 'Роздільна здатність трейлерів у банері',
    val_sec_short: 'сек',
    hero_btn_watch: 'Дивитися',
    set_section_beta: 'Beta - функції',
    set_section_topnav: 'Верхня панель',
    set_section_hero_banner: 'Hero-банер',
    set_section_logos: 'Логотипи та постери',
    set_topnav_enable_name: 'Верхня панель навігації',
    set_topnav_enable_desc: 'Показувати або приховати верхню панель (меню / годинник)',
    set_topnav_size_name: 'Розмір верхньої панелі',
    set_topnav_size_desc: 'Масштаб панелі вгорі (пункти меню, годинник, профіль)',
    set_topnav_icons_order_name: 'Пошук та обране',
    set_topnav_icons_order_desc: 'Де розмістити іконки пошуку та обраного на верхній панелі',
    val_topnav_icons_end: 'Обидва в кінці',
    val_topnav_icons_start: 'Обидва на початку',
    val_topnav_icons_split: 'Пошук на початку, обране в кінці',
    set_topnav_position: 'Позиція',
    set_settings_hide_name: 'Сховати розділи налаштувань',
    set_settings_hide_desc: 'Вибрати які розділи верхнього рівня сховати в налаштуваннях Lampa',
    set_settings_hide_title: 'Сховати розділи',
    set_settings_hide_item_desc: 'Сховати цей розділ з головних налаштувань Lampa'
  };

  const be = {
    nav_feed: 'Стужка',
    badge_movie: 'ФІЛЬМ', badge_tv: 'СЕРЫЯЛ',
    set_about_version: 'Версія',
    set_about_authors: 'Аўтары',
    set_main_title: 'Асноўныя налады',
    set_enable_name: 'AppleTV AgNative',
    set_enable_desc: 'Уключае і выключае плагін',
    set_card_anim_name: 'Анімацыя картак',
    set_card_anim_desc: 'Эфект пры навядзенні/фокусе на картку',
    val_card_anim_off: 'Выключана',
    val_card_anim_veoveo: 'Нахіл veoveo.ru (arabian_q)',
    val_card_anim_appletv: 'DepthTV (based on marcreichel)',
    set_card_anim_orbit_name: 'Аўта-анімацыя на ТВ',
    set_card_anim_orbit_desc: 'На сфакусаванай картцы імітаваць кругавы рух',
    set_topnav_name: 'Пункты Topnav', set_topnav_desc: 'Меню ўверсе старонкі',
    set_topnav_title: 'Пункты верхняга меню',
    set_topnav_item_desc: 'Пункт menu_list: ',
    set_logo_lang_name: 'Мова лагатыпаў',
    set_logo_lang_desc: 'Калі лагатыпа на выбранай мове няма, выкарыстоўваецца англійская',
    set_font_size_name: 'Памер шрыфту',
    set_font_size_desc: 'Маштаб тэксту',
    set_ui_lang_desc: 'Мова плагіна',
    val_on: 'Уключыць', val_off: 'Выключыць',
    val_hide: 'Схаваць',
    val_auto: 'Аўтаматычна',
    val_size_xs: 'Дробны', val_size_sm: 'Маленькі',
    val_size_md: 'Звычайны', val_size_lg: 'Крупны', val_size_xl: 'Велізарны',
    val_rating_color: 'Каляровы', val_rating_mono: 'Манахромны',
    set_backdrop_name: 'Гарызантальныя карткі медыякантэнту',
    set_backdrop_desc: 'Калі опцыя ўключана адлюстроўваюцца гарызантальныя карткі, калі выключана то вертыкальныя',
    set_badge_name: 'Бэйдж «Фільм/Серыял»',
    set_badge_desc: 'Бэйдж у левым верхнім куце карткі',
    set_rating_desc: 'Паказваць ацэнку ў правым верхнім куце карткі',
    set_rating_style_name: 'Стыль рэйтынгу TMDB',
    set_rating_style_desc: 'Каляровы ці манахромны выгляд стылю рэйтынгу tmdb',
    set_reset_name: 'Скінуць налады',
    set_reset_desc: 'Вярнуць усе параметры плагіна да значэнняў па змаўчанні',
    set_reset_done: 'Налады AppleTV AgNative скінуты',
    set_category_size_name: 'Памер назваў катэгорый',
    set_category_size_desc: 'Загалоўкі паліц (Папулярнае, Навінкі і г.д.)',
    set_card_size_name: 'Памер карткі',
    set_card_size_desc: 'Шырыня карткі ў стужках',
    set_logo_size_name: 'Памер лагатыпа фільма',
    set_logo_size_desc: 'Максімальная шырыня лагатыпа на картцы адносна карткі медыякантэнту',
    set_clock_seconds_name: 'Секунды ў гадзінніку',
    set_clock_seconds_desc: 'Паказваць секунды побач з гадзіннікам у шапцы',
    set_control_panel_name: 'Панэль па кліку на гадзіннік',
    set_control_panel_desc: 'Налады, Сінхранізацыя, Плэер, Кэш і Даныя',
    set_perf_mode_name: 'Рэжым прадукцыйнасці',
    set_perf_mode_desc: 'Зніжае нагрузку на слабых прыладах: адключае блюр, блікі і цяжкую анімацыю',
    val_unlimited: 'Без абмежаванняў',
    set_cache_size_name: 'Памер кэша выяў',
    set_cache_size_desc: 'Максімальны аб\'ём выяў у лакальным кэшы. Пры перавышэнні выдаляюцца самыя старыя запісы',
    val_perf_auto: 'Аўтаматычна',
    val_perf_high: 'Максімум (усе эфекты)',
    val_perf_low: 'Слабая прылада',
    val_perf_ultra: 'Вельмі слабая прылада',
    set_poster_quality_name: 'Якасць постэраў',
    set_poster_quality_desc: 'Разрозненне выяў постэраў з TMDB',
    set_overlay_align_name: 'Выраўноўванне подпісу карткі',
    set_overlay_align_desc: 'Гарызантальнае выраўноўванне назвы і метададзеных на картцы',
    val_overlay_align_start: 'Па левым краі',
    val_overlay_align_center: 'Па цэнтры',
    val_overlay_align_end: 'Па правым краі',
    set_section_cards: 'Карткі',
    set_section_text: 'Тэкст і шрыфты',
    set_section_clock: 'Гадзіннік',
    set_section_data: 'Даныя',
    set_card_image_mode_name: 'Тып выявы карткі',
    set_card_image_mode_desc: 'Бэкдроп + лагатып ці постэр без лагатыпа',
    val_card_image_backdrop: 'Бэкдроп + Лагатып',
    val_card_image_poster: 'Постэр',
    set_logo_title_name: 'Назва на мясцовай мове',
    set_logo_title_desc: 'Паказваць назву на мясцовай мове, калі лагатып або плакат не на мясцовай',
    set_hero_name: 'Hero банер',
    set_hero_desc: 'Вялікі банер угары галоўнага экрана',
    set_hero_title: 'Налады Hero банера',
    set_hero_enable_name: 'Hero банер',
    set_hero_enable_desc: 'Вялікі банер угары галоўнага экрана',
    set_hero_align_name: 'Размяшчэнне тэксту',
    set_hero_align_desc: 'Дзе размешчаны блок з назвай і апісаннем',
    val_hero_align_top: 'Зверху',
    val_hero_align_center: 'Па цэнтры',
    val_hero_align_bottom: 'Знізу',
    set_hero_indicators_name: 'Палоскі картак',
    set_hero_indicators_desc: 'Паказваць індыкатары, націсканне адкрывае адпаведную картку',
    set_hero_animation_name: 'Плыўная анімацыя',
    set_hero_animation_desc: 'Плыўная змена кантэнту банера пры ратацыі',
    set_hero_interval_name: 'Інтэрвал змены',
    set_hero_interval_desc: 'Як часта банер пераключаецца на наступную картку',
    set_hero_bg_anim_name: 'Анімацыя фону',
    set_hero_bg_anim_desc: 'Плыўны рух фонавай карцінкі за час аднаго слайда',
    val_anim_pan_down: 'Панарама ↓', val_anim_pan_up: 'Панарама ↑',
    val_anim_zoom_in: 'Набліжэнне', val_anim_zoom_out: 'Аддаленне',
    val_anim_drift: 'Дрэйф', val_anim_breathe: 'Дыханне',
    set_hero_quality_name: 'Якасць фону',
    set_hero_quality_desc: 'Раздзяляльная здольнасць фонавай карцінкі банера',
    set_hero_trailer_name: 'Трэйлер пры прастоі',
    set_hero_trailer_desc: 'Пасля паўзы без дзеянняў у банеры прайграецца трэйлер (без гуку)',
    set_hero_trailer_mode_name: 'Рэжым банера',
    set_hero_trailer_mode_desc: 'Ці паказваць трэйлер па-над постэрам пасля прастою',
    val_trailer_mode_posters: 'Толькі постэры',
    val_trailer_mode_mixed: 'Постэры + трэйлер пасля прастою',
    val_trailer_mode_trailers: 'Толькі трэйлеры',
    set_hero_trailer_delay_name: 'Затрымка трэйлера',
    set_hero_trailer_delay_desc: 'Колькі чакаць бяздзейнасці перад запускам трэйлера',
    set_hero_trailer_quality_name: 'Якасць трэйлера',
    set_hero_trailer_quality_desc: 'Раздзяляльная здольнасць трэйлераў у банеры',
    val_sec_short: 'сек',
    hero_btn_watch: 'Глядзець',
    set_section_beta: 'Beta - функцыі',
    set_section_topnav: 'Верхняя панэль',
    set_section_hero_banner: 'Hero-банер',
    set_section_logos: 'Лагатыпы і постэры',
    set_topnav_enable_name: 'Верхняя панэль навігацыі',
    set_topnav_enable_desc: 'Паказаць або схаваць верхнюю панэль (меню / гадзіннік)',
    set_topnav_size_name: 'Памер верхняй панэлі',
    set_topnav_size_desc: 'Маштаб верхняй панэлі (пункты меню, гадзіннік, профіль)',
    set_topnav_icons_order_name: 'Пошук і абранае',
    set_topnav_icons_order_desc: 'Дзе размясціць іконкі пошуку і абранага на верхняй панэлі',
    val_topnav_icons_end: 'Абодва ў канцы',
    val_topnav_icons_start: 'Абодва ў пачатку',
    val_topnav_icons_split: 'Пошук у пачатку, абранае ў канцы',
    set_topnav_position: 'Пазіцыя',
    set_settings_hide_name: 'Схаваць раздзелы налад',
    set_settings_hide_desc: 'Выбраць якія раздзелы верхняга ўзроўню схаваць у наладах Lampa',
    set_settings_hide_title: 'Схаваць раздзелы',
    set_settings_hide_item_desc: 'Схаваць гэты раздзел з галоўных налад Lampa'
  };

  const GENRE_MAP_LOCALIZED = {
    ru: {
      28: 'Боевик', 12: 'Приключения', 16: 'Мультфильм', 35: 'Комедия', 80: 'Криминал',
      99: 'Документальный', 18: 'Драма', 10751: 'Семейный', 14: 'Фэнтези', 36: 'История',
      27: 'Ужасы', 10402: 'Музыка', 9648: 'Детектив', 10749: 'Мелодрама', 878: 'Фантастика',
      10770: 'Телефильм', 53: 'Триллер', 10752: 'Военный', 37: 'Вестерн', 10759: 'Боевик',
      10762: 'Детский', 10765: 'Фантастика', 10767: 'Ток-шоу'
    },
    en: {
      28: 'Action', 12: 'Adventure', 16: 'Animation', 35: 'Comedy', 80: 'Crime',
      99: 'Documentary', 18: 'Drama', 10751: 'Family', 14: 'Fantasy', 36: 'History',
      27: 'Horror', 10402: 'Music', 9648: 'Mystery', 10749: 'Romance', 878: 'Sci-Fi',
      10770: 'TV Movie', 53: 'Thriller', 10752: 'War', 37: 'Western', 10759: 'Action',
      10762: 'Kids', 10765: 'Sci-Fi', 10767: 'Talk'
    },
    uk: {
      28: 'Бойовик', 12: 'Пригоди', 16: 'Мультфільм', 35: 'Комедія', 80: 'Кримінал',
      99: 'Документальний', 18: 'Драма', 10751: 'Сімейний', 14: 'Фентезі', 36: 'Історичний',
      27: 'Жахи', 10402: 'Музика', 9648: 'Детектив', 10749: 'Мелодрама', 878: 'Фантастика',
      10770: 'Телефільм', 53: 'Трилер', 10752: 'Воєнний', 37: 'Вестерн', 10759: 'Бойовик',
      10762: 'Дитячий', 10765: 'Фантастика', 10767: 'Ток-шоу'
    },
    be: {
      28: 'Баявік', 12: 'Прыгоды', 16: 'Мультфільм', 35: 'Камедыя', 80: 'Крымінал',
      99: 'Дакументальны', 18: 'Драма', 10751: 'Сямейны', 14: 'Фэнтэзі', 36: 'Гісторыя',
      27: 'Жахі', 10402: 'Музыка', 9648: 'Дэтэктыў', 10749: 'Меладрама', 878: 'Фантастыка',
      10770: 'Тэлефільм', 53: 'Трылер', 10752: 'Вайсковы', 37: 'Вэстэрн', 10759: 'Баявік',
      10762: 'Дзіцячы', 10765: 'Фантастыка', 10767: 'Ток-шоу'
    }
  };

  const I18N = { ru, en, uk, be };
  const I18N_CODES = Object.keys(I18N);

  function hasI18nCode(code) {
    return I18N_CODES.indexOf(code) !== -1;
  }

  function registerI18nToLampa() {
    if (!window.Lampa || !Lampa.Lang || typeof Lampa.Lang.add !== 'function') return;
    if (window.__APPLETV_AGNATIVE_I18N_REGISTERED__) return;

    var payload = {};

    I18N_CODES.forEach(function (code) {
      var dict = I18N[code] || {};
      Object.keys(dict).forEach(function (key) {
        if (!payload[key]) payload[key] = {};
        payload[key][code] = dict[key];
      });
    });

    Lampa.Lang.add(payload);
    window.__APPLETV_AGNATIVE_I18N_REGISTERED__ = true;
  }

  var DB_NAME = 'agnative-cache';
  var DB_VERSION = 2;
  var STORE_META = 'meta';
  var STORE_IMG = 'img';
  var STORE_VIDEO = 'video';
  var FAILED_TTL = 24 * 60 * 60 * 1000;
  var VIDEO_FAILED_TTL = 6 * 60 * 60 * 1000;

  var _db = null;
  var _dbQueue = [];
  var _dbOpening = false;

  function openDB(callback) {
    if (_db) { callback(_db); return; }
    _dbQueue.push(callback);
    if (_dbOpening) return;
    _dbOpening = true;

    try {
      var req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function (e) {
        var db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_META)) db.createObjectStore(STORE_META, { keyPath: 'key' });
        if (!db.objectStoreNames.contains(STORE_IMG)) db.createObjectStore(STORE_IMG, { keyPath: 'key' });
        if (!db.objectStoreNames.contains(STORE_VIDEO)) db.createObjectStore(STORE_VIDEO, { keyPath: 'key' });
      };
      req.onsuccess = function (e) {
        _db = e.target.result;
        _dbOpening = false;
        var q = _dbQueue.splice(0);
        q.forEach(function (cb) { cb(_db); });
      };
      req.onerror = function () {
        _dbOpening = false;
        var q = _dbQueue.splice(0);
        q.forEach(function (cb) { cb(null); });
      };
    } catch (e) {
      _dbOpening = false;
      var q = _dbQueue.splice(0);
      q.forEach(function (cb) { cb(null); });
    }
  }

  function idbGet(store, key, callback) {
    openDB(function (db) {
      if (!db) { callback(undefined); return; }
      try {
        var req = db.transaction(store, 'readonly').objectStore(store).get(key);
        req.onsuccess = function () {
          var entry = req.result;
          if (!entry) { callback(undefined); return; }
          callback(entry.v);
        };
        req.onerror = function () { callback(undefined); };
      } catch (e) { callback(undefined); }
    });
  }

  function idbSet(store, key, value, extra) {
    openDB(function (db) {
      if (!db) return;
      try {
        var record = { key: key, v: value, t: Date.now() };
        if (extra) Object.keys(extra).forEach(function (k) { record[k] = extra[k]; });
        db.transaction(store, 'readwrite').objectStore(store).put(record);
      } catch (e) {}
    });
  }

  function idbPruneMeta() {
  }

  function idbPruneImg(maxBytes) {
    openDB(function (db) {
      if (!db) return;
      try {
        var now = Date.now();
        var surviving = [];
        db.transaction(STORE_IMG, 'readwrite').objectStore(STORE_IMG).openCursor().onsuccess = function (e) {
          var cursor = e.target.result;
          if (!cursor) {
            if (maxBytes === Infinity) return;
            var total = surviving.reduce(function (s, r) { return s + r.s; }, 0);
            if (total <= maxBytes) return;
            surviving.sort(function (a, b) { return a.t - b.t; });
            try {
              var tx2 = db.transaction(STORE_IMG, 'readwrite');
              var store2 = tx2.objectStore(STORE_IMG);
              for (var i = 0; i < surviving.length && total > maxBytes; i++) {
                store2.delete(surviving[i].key);
                total -= surviving[i].s;
              }
            } catch (e2) {}
            return;
          }
          if (cursor.value.failed && now - cursor.value.t > FAILED_TTL) {
            cursor.delete();
          } else {
            surviving.push({ key: cursor.value.key, t: cursor.value.t, s: cursor.value.s || 0 });
          }
          cursor.continue();
        };
      } catch (e) {}
    });
  }

  function metaGet(key, callback) {
    idbGet(STORE_META, key, callback);
  }

  function metaSet(key, value) {
    idbSet(STORE_META, key, value);
  }

  function prune(maxImgBytes) {
    idbPruneMeta();
    idbPruneImg(maxImgBytes === undefined ? Infinity : maxImgBytes);
  }

  function clearAll() {
    openDB(function (db) {
      if (!db) return;
      try {
        var stores = [STORE_META, STORE_IMG];
        if (db.objectStoreNames.contains(STORE_VIDEO)) stores.push(STORE_VIDEO);
        var tx = db.transaction(stores, 'readwrite');
        tx.objectStore(STORE_META).clear();
        tx.objectStore(STORE_IMG).clear();
        if (db.objectStoreNames.contains(STORE_VIDEO)) tx.objectStore(STORE_VIDEO).clear();
      } catch (e) {}
    });
  }

  var _fetchTried = {};

  function imgKey(url) {
    if (typeof url !== 'string') return url;
    var i = url.indexOf('/t/p/');
    if (i < 0) return url;
    var key = url.substring(i);
    var q = key.indexOf('?');
    if (q >= 0) key = key.substring(0, q);
    return key;
  }

  function getImgEntry(key, callback) {
    openDB(function (db) {
      if (!db) { callback(null); return; }
      try {
        var req = db.transaction(STORE_IMG, 'readonly').objectStore(STORE_IMG).get(key);
        req.onsuccess = function () {
          var entry = req.result;
          if (!entry) { callback(null); return; }
          if (entry.failed && Date.now() - entry.t > FAILED_TTL) { callback(null); return; }
          callback(entry);
        };
        req.onerror = function () { callback(null); };
      } catch (e) { callback(null); }
    });
  }

  function attemptStore(url, key) {
    if (_fetchTried[key]) return;
    _fetchTried[key] = true;
    fetch(url).then(function (r) {
      if (!r.ok) { idbSet(STORE_IMG, key, null, { s: 0, failed: true }); return; }
      r.blob().then(function (b) { idbSet(STORE_IMG, key, b, { s: b.size }); });
    }).catch(function () {
      idbSet(STORE_IMG, key, null, { s: 0, failed: true });
    });
  }

  function imgLoad(url, callback) {
    var key = imgKey(url);
    getImgEntry(key, function (entry) {
      if (entry && entry.v) {
        try {
          callback(URL.createObjectURL(entry.v));
          return;
        } catch (e) {}
      }
      callback(url);
      if (entry && entry.failed) {
        _fetchTried[key] = true;
        return;
      }
      attemptStore(url, key);
    });
  }

  function imgPreload(url) {
    var key = imgKey(url);
    getImgEntry(key, function (entry) {
      if (entry && (entry.v || entry.failed)) return;
      attemptStore(url, key);
    });
  }

  var _videoTried = {};
  var _videoUrlMap = {};

  function getVideoEntry(key, callback) {
    openDB(function (db) {
      if (!db || !db.objectStoreNames.contains(STORE_VIDEO)) { callback(null); return; }
      try {
        var req = db.transaction(STORE_VIDEO, 'readonly').objectStore(STORE_VIDEO).get(key);
        req.onsuccess = function () {
          var entry = req.result;
          if (!entry) { callback(null); return; }
          if (entry.failed && Date.now() - entry.t > VIDEO_FAILED_TTL) { callback(null); return; }
          callback(entry);
        };
        req.onerror = function () { callback(null); };
      } catch (e) { callback(null); }
    });
  }

  function attemptStoreVideo(url, key, onDone) {
    if (_videoTried[key]) { if (onDone) onDone(false); return; }
    _videoTried[key] = true;
    try {
      if (typeof fetch !== 'function') { if (onDone) onDone(false); return; }
      fetch(url, { mode: 'cors', credentials: 'omit' }).then(function (r) {
        try {
          if (!r.ok) {
            idbSet(STORE_VIDEO, key, null, { s: 0, failed: true });
            if (onDone) onDone(false);
            return;
          }
          r.blob().then(function (b) {
            try { idbSet(STORE_VIDEO, key, b, { s: b.size }); } catch (e) {}
            if (onDone) onDone(true);
          }, function () {
            if (onDone) onDone(false);
          });
        } catch (e) {
          if (onDone) onDone(false);
        }
      }, function () {
        try { idbSet(STORE_VIDEO, key, null, { s: 0, failed: true }); } catch (e) {}
        if (onDone) onDone(false);
      });
    } catch (e) {
      if (onDone) onDone(false);
    }
  }

  function videoLoad(url, callback) {
    var key = url;
    getVideoEntry(key, function (entry) {
      if (entry && entry.v) {
        try {
          var obj = URL.createObjectURL(entry.v);
          _videoUrlMap[key] = obj;
          callback(obj, true);
          return;
        } catch (e) {}
      }
      callback(url, false);
      if (entry && entry.failed) {
        _videoTried[key] = true;
        return;
      }
      attemptStoreVideo(url, key);
    });
  }

  function videoPreload(url, onDone) {
    var key = url;
    getVideoEntry(key, function (entry) {
      if (entry && entry.v) { if (onDone) onDone(true); return; }
      if (entry && entry.failed) { if (onDone) onDone(false); return; }
      attemptStoreVideo(url, key, onDone);
    });
  }

  function videoMarkFailed(url) {
    idbSet(STORE_VIDEO, url, null, { s: 0, failed: true });
    _videoTried[url] = true;
  }

  function videoRevoke(objUrl) {
    if (typeof objUrl === 'string' && objUrl.indexOf('blob:') === 0) {
      try { URL.revokeObjectURL(objUrl); } catch (e) {}
    }
  }

  (function () {
    'use strict';

    if (!canBootPlugin()) return;
    registerI18nToLampa();

    var {
      STYLE_ID,
      BODY_CLASS,
      CLOCK_ID,
      TMDB_KEY,
      ENABLE_KEY,
      GLARE_KEY,
      CARD_ANIM_KEY,
      CARD_ANIM_ATTR,
      CARD_ANIM_ORBIT_KEY,
      TOPNAV_ITEMS_KEY,
      LOGO_LANG_KEY,
      FONT_SIZE_KEY,
      UI_LANG_KEY,
      BACKDROP_KEY,
      BADGE_KEY,
      RATING_KEY,
      RATING_STYLE_KEY,
      CATEGORY_SIZE_KEY,
      CARD_SIZE_KEY,
      LOGO_SIZE_KEY,
      CACHE_SIZE_KEY,
      POSTER_QUALITY_KEY,
      CLOCK_SECONDS_KEY,
      CONTROL_PANEL_KEY,
      PERF_MODE_KEY,
      SETTINGS_COMPONENT,
      TOPNAV_SETTINGS_COMPONENT,
      GLARE_CLASS,
      FONT_SIZE_ATTR,
      BACKDROP_ATTR,
      BADGE_ATTR,
      RATING_ATTR,
      RATING_STYLE_ATTR,
      CATEGORY_SIZE_ATTR,
      CARD_SIZE_ATTR,
      LOGO_SIZE_ATTR,
      PERF_ATTR,
      FLEX_GAP_ATTR,
      OVERLAY_ALIGN_KEY,
      OVERLAY_ALIGN_ATTR,
      CARD_IMAGE_MODE_KEY,
      CARD_IMAGE_MODE_ATTR,
      LOGO_TITLE_KEY,
      HERO_KEY,
      HERO_SETTINGS_COMPONENT,
      HERO_ALIGN_KEY,
      HERO_ALIGN_ATTR,
      HERO_INDICATORS_KEY,
      HERO_ANIMATION_KEY,
      HERO_ANIMATION_ATTR,
      HERO_INTERVAL_KEY,
      HERO_PAN_KEY,
      HERO_BG_ANIM_KEY,
      HERO_QUALITY_KEY,
      HERO_TRAILER_KEY,
      HERO_TRAILER_MODE_KEY,
      HERO_TRAILER_DELAY_KEY,
      HERO_TRAILER_QUALITY_KEY,
      TOPNAV_ENABLE_KEY,
      TOPNAV_ICONS_ORDER_KEY,
      TOPNAV_SIZE_KEY,
      TOPNAV_SIZE_ATTR,
      SETTINGS_HIDE_KEY,
      SETTINGS_HIDE_COMPONENT
    } = AGNATIVE_KEYS;

    var scheduled = false;
    var clockTimer = null;
    var logoCache = {};
    var logoPending = {};
    var posterCache = {};
    var posterPending = {};
    var titledBackdropCache = {};
    var titledBackdropPending = {};
    var heroRotationTimer = null;
    var heroExitDirection = null;
    var heroCurrentIndex = 0;
    var heroItems = [];
    var heroCurrentItem = null;
    var heroIdleTimer = null;
    var heroTrailerActive = false;
    var heroTrailerCache = {};
    var heroTrailerPending = {};
    var heroVideoEl = null;
    var heroVideoCurrentSrc = '';
    var heroVideoObjUrl = '';
    var heroVideoReadyTimer = null;
    var heroVideoRevealTimer = null;
    var heroVideoDurationTimer = null;
    var HERO_TRAILER_START_SEC = 5;
    var HERO_TRAILER_FAIL_LIMIT = 10;
    var HERO_COOLDOWN_RESET_MS = 5 * 60 * 1000;
    var heroCooldownTimer = null;
    var heroTrailerAttempt = 0;
    var heroUnplayable = {};
    var heroImdbIdCache = {};
    var heroImdbIdPending = {};
    var heroResolvedTrailer = {};
    var heroVideoNetFailures = 0;
    var heroVideoCooldown = false;
    var heroPrefetchQueue = [];
    var heroPrefetchActive = false;
    var heroBlobCached = {};
    var heroRevealAfterTs = 0;
    var HERO_PROXY_BASE = 'https://kp.pris.cam/';
    var HERO_IMDB_API_BASE = 'https://api.imdbapi.dev';
    var HERO_VIDEO_BASE = 'https://imdb-video.media-imdb.com/mc';
    var HERO_TRAILER_RESOLVED_LS = 'agnative_hero_trailer_resolved';

    function heroProxyUrl(url) {
      if (!url) return url;
      if (url.indexOf(HERO_PROXY_BASE) === 0) return url;
      return HERO_PROXY_BASE + url;
    }
    var storageListenerBound = false;
    var activityListenerBound = false;
    var fullListenerBound = false;
    var topnavSettingsOpen = false;
    var perfModeDirty = false;
    var controlPanelOpen = false;
    var controlPanelPrevController = '';
    var controlPanelControllerReady = false;
    var controlPanelOutsideHandler = null;
    var controlPanelSwallowHandler = null;
    var topnavControllerReady = false;
    var menuControllerNeutralized = false;
    var activityPushPatched = false;
    var activityPushOriginal = null;
    var leftdockControllerReady = false;
    var leftdockHoverHandler = null;
    var leftdockHoverHideTimer = 0;
    var controllerTogglePatched = false;
    var controllerToggleOriginal = null;
    var menuChangesObserver = null;
    var menuListObservedNode = null;
    var menuRebuildTimer = 0;
    var settingsOutsideHandler = null;
    var settingsLifecycleObserver = null;
    var swallowClickUntil = 0;
    var styleSignature = '';
    var detectedPerfLevel = null;
    var flexGapSupport = null;
    var cardPatchTimer = 0;

    function qs(sel, root) {
      return (root || document).querySelector(sel);
    }

    function qsa(sel, root) {
      return Array.prototype.slice.call((root || document).querySelectorAll(sel));
    }

    function pluginEnabled() {
      try {
        if (!window.Lampa || !Lampa.Storage) return true;
        return Lampa.Storage.get(ENABLE_KEY, 'on') !== 'off';
      } catch (e) {
        return true;
      }
    }

    function detectLampaLang() {
      try {
        if (!window.Lampa) return 'ru';
        var l = '';
        if (Lampa.Storage && Lampa.Storage.get) l = Lampa.Storage.get('language', '') || '';
        if (!l && Lampa.Lang && Lampa.Lang.selected) l = Lampa.Lang.selected();
        l = (l || '').toLowerCase();
        if (l.indexOf('uk') === 0 || l === 'ua') return 'uk';
        if (l.indexOf('en') === 0) return 'en';
        if (l.indexOf('ru') === 0) return 'ru';
        if (l.indexOf('be') === 0) return 'be';
        return 'ru';
      } catch (e) { return 'ru'; }
    }

    function getUiLang() {
      try {
        if (!window.Lampa || !Lampa.Storage) return detectLampaLang();
        var v = Lampa.Storage.get(UI_LANG_KEY, 'auto');
        if (!v || v === 'auto') return detectLampaLang();
        if (hasI18nCode(v)) return v;
        return 'ru';
      } catch (e) { return 'ru'; }
    }

    function getLogoLang() {
      try {
        if (!window.Lampa || !Lampa.Storage) return 'ru';
        var v = Lampa.Storage.get(LOGO_LANG_KEY, 'auto');
        if (!v || v === 'auto') return detectLampaLang();
        return v;
      } catch (e) { return 'ru'; }
    }

    function logoTitleEnabled() {
      try {
        if (!window.Lampa || !Lampa.Storage) return false;
        var v = Lampa.Storage.get(LOGO_TITLE_KEY, 'false');
        return v === true || v === 'true' || v === 'on';
      } catch (e) { return false; }
    }

    function getFontSize() {
      try {
        if (!window.Lampa || !Lampa.Storage) return 'md';
        return Lampa.Storage.get(FONT_SIZE_KEY, 'md') || 'md';
      } catch (e) { return 'md'; }
    }

    function getCategorySize() {
      try {
        if (!window.Lampa || !Lampa.Storage) return 'md';
        return Lampa.Storage.get(CATEGORY_SIZE_KEY, 'md') || 'md';
      } catch (e) { return 'md'; }
    }

    function getCardSize() {
      try {
        if (!window.Lampa || !Lampa.Storage) return 'xs';
        return Lampa.Storage.get(CARD_SIZE_KEY, 'xs') || 'xs';
      } catch (e) { return 'md'; }
    }

    function getLogoSize() {
      try {
        if (!window.Lampa || !Lampa.Storage) return 'md';
        return Lampa.Storage.get(LOGO_SIZE_KEY, 'md') || 'md';
      } catch (e) { return 'md'; }
    }

    function getCacheMaxBytes() {
      try {
        if (!window.Lampa || !Lampa.Storage) return 100 * 1024 * 1024;
        var v = Lampa.Storage.get(CACHE_SIZE_KEY, '100');
        if (v === 'unlimited') return Infinity;
        return (parseInt(v, 10) || 100) * 1024 * 1024;
      } catch (e) { return 100 * 1024 * 1024; }
    }

    function getPosterQuality() {
      try {
        if (!window.Lampa || !Lampa.Storage) return 'w500';
        var v = Lampa.Storage.get(POSTER_QUALITY_KEY, 'w500') || 'w500';
        var valid = ['w185', 'w342', 'w500', 'w780', 'original'];
        return valid.indexOf(v) > -1 ? v : 'w500';
      } catch (e) { return 'w500'; }
    }

    function getCardImageMode() {
      try {
        if (!window.Lampa || !Lampa.Storage) return 'backdrop';
        var v = Lampa.Storage.get(CARD_IMAGE_MODE_KEY, 'backdrop') || 'backdrop';
        return v === 'poster' ? 'poster' : 'backdrop';
      } catch (e) { return 'backdrop'; }
    }

    function getBackdropQuality() {
      try {
        if (window.Lampa && Lampa.Storage) {
          var selected = Lampa.Storage.get(BACKDROP_QUALITY_KEY, '') || '';
          var valid = ['w300', 'w500', 'w780', 'w1280', 'original'];
          if (valid.indexOf(selected) > -1) return selected;
        }
      } catch (e) { }
      var q = getPosterQuality();
      if (q === 'w185' || q === 'w342') return 'w300';
      if (q === 'w500') return 'w780';
      if (q === 'w780') return 'w1280';
      return 'original';
    }

    function getRatingStyle() {
      try {
        if (!window.Lampa || !Lampa.Storage) return 'color';
        var value = Lampa.Storage.get(RATING_STYLE_KEY, 'color') || 'color';
        return value === 'mono' ? 'mono' : 'color';
      } catch (e) { return 'color'; }
    }

    function storageFlagOn(key, def) {
      try {
        if (!window.Lampa || !Lampa.Storage) return def !== 'off';
        return Lampa.Storage.get(key, def) !== 'off';
      } catch (e) { return def !== 'off'; }
    }

    function backdropEnabled() { return storageFlagOn(BACKDROP_KEY, 'off'); }
    function badgeEnabled() { return storageFlagOn(BADGE_KEY, 'on'); }
    function ratingEnabled() { return storageFlagOn(RATING_KEY, 'off'); }
    function clockSecondsEnabled() { return storageFlagOn(CLOCK_SECONDS_KEY, 'off'); }
    function controlPanelEnabled() { return storageFlagOn(CONTROL_PANEL_KEY, 'off'); }

    function getPerfMode() {
      try {
        if (!window.Lampa || !Lampa.Storage) return 'auto';
        var v = Lampa.Storage.get(PERF_MODE_KEY, 'auto') || 'auto';
        if (v === 'high' || v === 'low' || v === 'ultra' || v === 'auto') return v;
        return 'auto';
      } catch (e) { return 'auto'; }
    }

    function detectPerfLevel() {
      if (detectedPerfLevel) return detectedPerfLevel;
      try {
        var nav = window.navigator || {};
        var dm = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : 0;
        var hc = typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : 0;
        var ua = (nav.userAgent || '').toLowerCase();
        var chromeVer = 999;
        var m = ua.match(/chrome\/(\d+)/);
        if (m) chromeVer = parseInt(m[1], 10) || 999;
        var isAndroid = ua.indexOf('android') > -1;
        var isTV = ua.indexOf('tv') > -1 || ua.indexOf('webos') > -1 || ua.indexOf('tizen') > -1;

        if ((dm > 0 && dm <= 1) || chromeVer < 80 || (hc > 0 && hc <= 2)) {
          detectedPerfLevel = 'ultra';
        } else if ((dm > 0 && dm <= 2) || chromeVer < 88 || (isAndroid && hc > 0 && hc <= 4) || isTV) {
          detectedPerfLevel = 'low';
        } else {
          detectedPerfLevel = 'high';
        }
      } catch (e) { detectedPerfLevel = 'high'; }
      return detectedPerfLevel;
    }

    function resolvePerfLevel() {
      var mode = getPerfMode();
      if (mode === 'auto') return detectPerfLevel();
      return mode;
    }

    function detectFlexGapSupport() {
      if (flexGapSupport !== null) return flexGapSupport;
      try {
        if (!document.body) return true;
        var test = document.createElement('div');
        test.style.cssText = 'display:flex;flex-direction:column;row-gap:1px;position:absolute;visibility:hidden;';
        test.appendChild(document.createElement('div'));
        test.appendChild(document.createElement('div'));
        document.body.appendChild(test);
        flexGapSupport = test.scrollHeight === 1;
        document.body.removeChild(test);
      } catch (e) { flexGapSupport = true; }
      return flexGapSupport;
    }

    function t(key) {
      try {
        if (window.Lampa && Lampa.Lang && typeof Lampa.Lang.translate === 'function') {
          registerI18nToLampa();
          return Lampa.Lang.translate(key, getUiLang());
        }
      } catch (e) { }
      return key;
    }

    function getCardAnim() {
      try {
        if (!window.Lampa || !Lampa.Storage) return 'veoveo';
        var raw = Lampa.Storage.get(CARD_ANIM_KEY, null);
        if (raw === 'off' || raw === 'veoveo' || raw === 'appletv') return raw;
        var legacy = Lampa.Storage.get(GLARE_KEY, 'on');
        if (legacy === 'off') return 'off';
        return 'veoveo';
      } catch (e) { return 'veoveo'; }
    }

    function glareEnabled() {
      return getCardAnim() === 'veoveo';
    }

    function cardAnimOrbitEnabled() {
      try {
        if (!window.Lampa || !Lampa.Storage) return false;
        var v = Lampa.Storage.get(CARD_ANIM_ORBIT_KEY, 'false');
        return v === true || v === 'true' || v === 'on';
      } catch (e) { return false; }
    }

    function sceneActive() {
      return true;
    }

    function removePluginUi() {
      try {
        if (document.body) {
          document.body.classList.remove(BODY_CLASS);
          document.body.classList.remove(GLARE_CLASS);
          document.body.removeAttribute(CARD_ANIM_ATTR);
          document.body.removeAttribute(FONT_SIZE_ATTR);
          document.body.removeAttribute(CATEGORY_SIZE_ATTR);
          document.body.removeAttribute(CARD_SIZE_ATTR);
          document.body.removeAttribute(LOGO_SIZE_ATTR);
          document.body.removeAttribute(BACKDROP_ATTR);
          document.body.removeAttribute(BADGE_ATTR);
          document.body.removeAttribute(RATING_ATTR);
          document.body.removeAttribute(PERF_ATTR);
          document.body.removeAttribute(FLEX_GAP_ATTR);
          document.body.removeAttribute(CARD_IMAGE_MODE_ATTR);
          document.body.removeAttribute(TOPNAV_SIZE_ATTR);
        }
        var style = document.getElementById(STYLE_ID);
        if (style) style.remove();
        styleSignature = '';
        var shell = document.querySelector('.agnative-topnav-shell');
        if (shell) shell.remove();
        var dock = document.querySelector('.agnative-topnav-rightdock');
        if (dock) dock.remove();
        var clock = document.getElementById(CLOCK_ID);
        if (clock) clock.remove();
        var panel = document.querySelector('.agnative-control-panel');
        if (panel) panel.remove();
        var leftdock = document.querySelector('.agnative-leftdock');
        if (leftdock) leftdock.remove();
        removeHeroBanner();
        disconnectMenuObserver();
        disconnectSettingsLifecycle();
        controlPanelOpen = false;
        unbindControlPanelOutsideClose();
        var headEl = document.querySelector('.head');
        if (headEl && headEl.__agnativeWheelBound) {
          headEl.removeEventListener('wheel', forwardWheelBelowTopnav, { passive: false });
          headEl.__agnativeWheelBound = false;
        }
        if (activityPushPatched && activityPushOriginal && window.Lampa && Lampa.Activity) {
          Lampa.Activity.push = activityPushOriginal;
          activityPushPatched = false;
          activityPushOriginal = null;
        }
        if (controllerTogglePatched && controllerToggleOriginal && window.Lampa && Lampa.Controller) {
          Lampa.Controller.toggle = controllerToggleOriginal;
          controllerTogglePatched = false;
          controllerToggleOriginal = null;
        }
      } catch (e) { }
    }

    function showReloadConfirm(cancel) {
      try {
        if (!window.Lampa || !Lampa.Modal || !Lampa.Lang || !window.$) return;
        Lampa.Modal.open({
          title: '',
          align: 'center',
          zIndex: 300,
          html: $('<div class="about">' + Lampa.Lang.translate('plugins_need_reload') + '</div>'),
          buttons: [
            {
              name: Lampa.Lang.translate('settings_param_no'),
              onSelect: function () {
                Lampa.Modal.close();
                if (typeof cancel === 'function') cancel();
              }
            },
            {
              name: Lampa.Lang.translate('settings_param_yes'),
              onSelect: function () {
                window.location.reload();
              }
            }
          ]
        });
      } catch (e) { }
    }

    function openSettingsSection(name, back) {
      if (!name || !window.Lampa || !Lampa.Settings || !Lampa.Settings.create) return;
      setTimeout(function () {
        Lampa.Settings.create(name, back ? {
          onBack: function () {
            Lampa.Settings.create(back);
          }
        } : {});
      }, 0);
    }

    function openTopnavSettingsSection() {
      if (!window.Lampa || !Lampa.Settings || !Lampa.Settings.create) return;
      topnavSettingsOpen = true;
      setTimeout(function () {
        Lampa.Settings.create(TOPNAV_SETTINGS_COMPONENT, {
          onBack: function () {
            topnavSettingsOpen = false;
            Lampa.Settings.create(SETTINGS_COMPONENT);
            setTimeout(function () { startPlugin(); }, 50);
            setTimeout(function () { schedulePatch(); }, 120);
          }
        });
      }, 0);
    }

    function openHeroSettingsSection() {
      if (!window.Lampa || !Lampa.Settings || !Lampa.Settings.create) return;
      setTimeout(function () {
        Lampa.Settings.create(HERO_SETTINGS_COMPONENT, {
          onBack: function () {
            Lampa.Settings.create(SETTINGS_COMPONENT);
          }
        });
      }, 0);
    }

    function openSettingsHideSection() {
      if (!window.Lampa || !Lampa.Settings || !Lampa.Settings.create) return;
      setTimeout(function () {
        Lampa.Settings.create(SETTINGS_HIDE_COMPONENT, {
          onBack: function () {
            Lampa.Settings.create(SETTINGS_COMPONENT);
            setTimeout(function () { schedulePatch(); }, 80);
          }
        });
      }, 0);
    }

    // Standard Lampa top-level settings sections (data-component values in settings/main template).
    function getSettingsSectionDefs() {
      return [
        { id: 'account',          label: langText('settings_cub_sync', 'Sync') },
        { id: 'interface',        label: langText('settings_main_interface', 'Interface') },
        { id: 'player',           label: langText('settings_main_player', 'Player') },
        { id: 'parser',           label: langText('settings_main_parser', 'Parser') },
        { id: 'server',           label: langText('settings_main_torrserver', 'TorrServer') },
        { id: 'tmdb',             label: 'TMDB' },
        { id: 'plugins',          label: langText('settings_main_plugins', 'Plugins') },
        { id: 'parental_control', label: langText('title_parental_control', 'Parental control') },
        { id: 'more',             label: langText('settings_main_rest', 'More') }
      ];
    }

    function getHiddenSettingsSections() {
      try {
        if (!window.Lampa || !Lampa.Storage) return [];
        var raw = Lampa.Storage.get(SETTINGS_HIDE_KEY, []);
        if (typeof raw === 'string') {
          try { raw = JSON.parse(raw); }
          catch (e) { raw = raw.split(',').map(function (s) { return s.trim(); }).filter(Boolean); }
        }
        return Array.isArray(raw) ? raw : [];
      } catch (e) { return []; }
    }

    function setHiddenSettingsSections(list) {
      try {
        if (!window.Lampa || !Lampa.Storage) return;
        Lampa.Storage.set(SETTINGS_HIDE_KEY, Array.isArray(list) ? list : []);
      } catch (e) { }
    }

    function toggleSettingsSectionHidden(id, hidden) {
      var list = getHiddenSettingsSections();
      var idx = list.indexOf(id);
      if (hidden && idx === -1) list.push(id);
      if (!hidden && idx !== -1) list.splice(idx, 1);
      setHiddenSettingsSections(list);
    }

    function getFallbackTopnavItems() {
      return [
        { action: 'main', label: langText('menu_main', t('nav_main')) },
        { action: 'movie', label: langText('menu_movies', t('nav_movie')) },
        { action: 'tv', label: langText('menu_tv', t('nav_tv')) },
        { action: 'cartoon', label: langText('menu_multmovie', t('nav_cartoon')) },
        { action: 'anime', label: langText('menu_anime', t('nav_anime')) },
        { action: 'release', label: langText('title_new', t('nav_release')) },
        { action: 'releases', label: langText('title_new', t('nav_release')) },
        { action: 'collection', label: langText('menu_collections', t('nav_collection')) },
        { action: 'collections', label: langText('menu_collections', t('nav_collection')) },
        { action: 'schedule', label: langText('menu_timeline', t('nav_schedule')) },
        { action: 'history', label: langText('menu_history', t('nav_history')) },
        { action: 'bookmarks', label: langText('menu_bookmark', t('nav_bookmarks')) },
        { action: 'notice', label: langText('title_notice', t('nav_notice')) },
        { action: 'feed', label: t('nav_feed') },
        { action: 'console', label: langText('menu_torrents', t('nav_console')) }
      ];
    }

    function getAvailableTopnavItems() {
      var defs = [];
      var seen = {};

      qsa('.menu .menu__item.selector[data-action]').forEach(function (item) {
        var action = item.getAttribute('data-action');
        if (!action || seen[action]) return;
        if (action === 'search' || action === 'settings') return;
        var label = '';
        var labelNode = qs('.menu__text, .menu__item-name, .menu__item-text', item);
        if (labelNode) label = (labelNode.textContent || '').trim();
        if (!label) label = (item.textContent || '').trim();
        if (!label) label = action;
        seen[action] = true;
        defs.push({ action: action, label: label });
      });

      getFallbackTopnavItems().forEach(function (item) {
        if (seen[item.action]) return;
        seen[item.action] = true;
        defs.push(item);
      });

      return defs;
    }

    function getStoredTopnavActions() {
      try {
        if (!window.Lampa || !Lampa.Storage) return ['main', 'movie', 'tv', 'cartoon'];
        var raw = Lampa.Storage.get(TOPNAV_ITEMS_KEY, null);
        if (raw === null || typeof raw === 'undefined') return ['main', 'movie', 'tv', 'cartoon'];
        if (typeof raw === 'string') {
          try {
            raw = JSON.parse(raw);
          } catch (e) {
            raw = raw.split(',').map(function (item) { return item.trim(); }).filter(Boolean);
          }
        }
        return Array.isArray(raw) ? raw : ['main', 'movie', 'tv', 'cartoon'];
      } catch (e) {
        return ['main', 'movie', 'tv', 'cartoon'];
      }
    }

    function setStoredTopnavActions(actions) {
      try {
        if (!window.Lampa || !Lampa.Storage) return;
        Lampa.Storage.set(TOPNAV_ITEMS_KEY, actions);
      } catch (e) { }
    }

    function syncGlareClass() {
      if (!document.body) return;
      if (glareEnabled() && pluginEnabled()) document.body.classList.add(GLARE_CLASS);
      else document.body.classList.remove(GLARE_CLASS);
      var mode = pluginEnabled() ? getCardAnim() : 'off';
      if (resolvePerfLevel() === 'ultra') mode = 'off';
      document.body.setAttribute(CARD_ANIM_ATTR, mode);
    }

    function syncFontSize() {
      if (!document.body) return;
      document.body.setAttribute(FONT_SIZE_ATTR, getFontSize());
      document.body.setAttribute(CATEGORY_SIZE_ATTR, getCategorySize());
    }

    function syncCardSize() {
      if (!document.body) return;
      document.body.setAttribute(CARD_SIZE_ATTR, getCardSize());
    }

    function syncLogoSize() {
      if (!document.body) return;
      document.body.setAttribute(LOGO_SIZE_ATTR, getLogoSize());
    }

    function syncCardFlags() {
      if (!document.body) return;
      document.body.setAttribute(BACKDROP_ATTR, backdropEnabled() ? 'on' : 'off');
      document.body.setAttribute(BADGE_ATTR, badgeEnabled() ? 'on' : 'off');
      document.body.setAttribute(RATING_ATTR, ratingEnabled() ? 'on' : 'off');
      document.body.setAttribute(RATING_STYLE_ATTR, getRatingStyle());
      document.body.setAttribute(CARD_IMAGE_MODE_ATTR, getCardImageMode());
    }

    function syncPerfMode() {
      if (!document.body) return;
      var level = resolvePerfLevel();
      document.body.setAttribute(PERF_ATTR, level);
      if (level === 'ultra') document.body.classList.remove(GLARE_CLASS);
    }

    function syncFlexGapFlag() {
      if (!document.body) return;
      document.body.setAttribute(FLEX_GAP_ATTR, detectFlexGapSupport() ? 'yes' : 'no');
    }

    function getOverlayAlign() {
      try {
        if (!window.Lampa || !Lampa.Storage) return 'start';
        var v = Lampa.Storage.get(OVERLAY_ALIGN_KEY, 'start') || 'start';
        return (v === 'center' || v === 'end') ? v : 'start';
      } catch (e) { return 'start'; }
    }

    function syncOverlayAlign() {
      if (!document.body) return;
      document.body.setAttribute(OVERLAY_ALIGN_ATTR, getOverlayAlign());
    }

    function restoreOriginalImg(cardEl) {
      var img = cardEl.querySelector('.card__img');
      if (!img) return;
      var origSrc = img.getAttribute('data-nfx-original-src');
      if (origSrc !== null) {
        if (img.tagName === 'IMG') img.src = origSrc;
        img.style.objectFit = '';
        img.style.objectPosition = '';
      }
      var origBg = img.getAttribute('data-nfx-original-bg');
      if (origBg !== null) {
        img.style.backgroundImage = origBg;
        img.style.backgroundSize = '';
        img.style.backgroundPosition = '';
      }
    }

    function resetCardSwitches() {
      qsa('.card[data-nfx-switched]').forEach(function (c) {
        restoreOriginalImg(c);
        c.removeAttribute('data-nfx-switched');
        var overlay = c.querySelector('.nfx-card-overlay');
        if (overlay) overlay.remove();
        var badge = c.querySelector('.nfx-card-logo');
        if (badge) badge.remove();
        var rating = c.querySelector('.nfx-card-rating');
        if (rating) rating.remove();
      });
    }

    function resetSettings() {
      try {
        if (!window.Lampa || !Lampa.Storage) return;
        Lampa.Storage.set(ENABLE_KEY, 'on');
        Lampa.Storage.set(GLARE_KEY, 'on');
        Lampa.Storage.set(CARD_ANIM_KEY, 'veoveo');
        Lampa.Storage.set(CARD_ANIM_ORBIT_KEY, 'false');
        Lampa.Storage.set(UI_LANG_KEY, 'auto');
        Lampa.Storage.set(LOGO_LANG_KEY, 'auto');
        Lampa.Storage.set(FONT_SIZE_KEY, 'md');
        Lampa.Storage.set(CATEGORY_SIZE_KEY, 'md');
        Lampa.Storage.set(BACKDROP_KEY, 'on');
        Lampa.Storage.set(BADGE_KEY, 'on');
        Lampa.Storage.set(RATING_KEY, 'off');
        Lampa.Storage.set(RATING_STYLE_KEY, 'color');
        Lampa.Storage.set(CLOCK_SECONDS_KEY, 'off');
        Lampa.Storage.set(CONTROL_PANEL_KEY, 'off');
        Lampa.Storage.set(PERF_MODE_KEY, 'auto');
        Lampa.Storage.set(LOGO_SIZE_KEY, 'md');
        Lampa.Storage.set(POSTER_QUALITY_KEY, 'w500');
        Lampa.Storage.set(BACKDROP_QUALITY_KEY, 'w780');
        Lampa.Storage.set(OVERLAY_ALIGN_KEY, 'start');
        Lampa.Storage.set(CARD_IMAGE_MODE_KEY, 'backdrop');
        Lampa.Storage.set(LOGO_TITLE_KEY, 'false');
        Lampa.Storage.set(HERO_ALIGN_KEY, 'top');
        Lampa.Storage.set(HERO_INDICATORS_KEY, 'false');
        Lampa.Storage.set(HERO_ANIMATION_KEY, 'true');
        Lampa.Storage.set(HERO_INTERVAL_KEY, '40');
        Lampa.Storage.set(HERO_BG_ANIM_KEY, 'off');
        Lampa.Storage.set(HERO_QUALITY_KEY, 'w1280');
        Lampa.Storage.set(TOPNAV_ITEMS_KEY, ['main', 'movie', 'tv', 'cartoon']);
        logoCache = {};
        titledBackdropCache = {};
        posterCache = {};
        clearAll();
        syncGlareClass();
        syncFontSize();
        syncLogoSize();
        syncCardFlags();
        syncPerfMode();
        syncOverlayAlign();
        syncTopnavSize();
        resetCardSwitches();
        setTimeout(function () { schedulePatch(); }, 80);
        try {
          if (Lampa.Noty && Lampa.Noty.show) Lampa.Noty.show(t('set_reset_done'));
        } catch (e) { }
        setTimeout(function () {
          try {
            if (Lampa.Settings && Lampa.Settings.create) Lampa.Settings.create(SETTINGS_COMPONENT);
          } catch (e) { }
        }, 120);
      } catch (e) { }
    }

    function setTopnavActionState(action, enabled) {
      var current = getStoredTopnavActions().filter(function (item, index, arr) {
        return item && arr.indexOf(item) === index;
      });

      if (enabled) {
        if (current.indexOf(action) === -1) current.push(action);
      } else {
        current = current.filter(function (item) { return item !== action; });
      }

      // Preserve user-defined order, no auto-sorting
      setStoredTopnavActions(current);
    }

    function moveTopnavAction(action, direction) {
      var current = getStoredTopnavActions().filter(function (item, index, arr) {
        return item && arr.indexOf(item) === index;
      });
      var idx = current.indexOf(action);
      if (idx === -1) return;
      var newIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (newIdx < 0 || newIdx >= current.length) return;
      var tmp = current[idx];
      current[idx] = current[newIdx];
      current[newIdx] = tmp;
      setStoredTopnavActions(current);
    }

    function getSelectedTopnavItems() {
      var selected = getStoredTopnavActions();
      var map = {};
      getAvailableTopnavItems().forEach(function (item) {
        map[item.action] = item;
      });
      return selected.map(function (action) {
        return map[action];
      }).filter(Boolean);
    }

    // pages that may carry the hero banner: the home screen and every other list page with rows
    // (movies, series, cartoons, categories); never a card, a player, search or settings
    function isHeroComponent(c) { return c === 'main' || c === 'category' || c === 'category_full'; }
    function isOnMainPage() {
      try {
        if (window.Lampa && Lampa.Activity && typeof Lampa.Activity.active === 'function') {
          var active = Lampa.Activity.active();
          if (active && active.component) return isHeroComponent(active.component);
        }
      } catch (e) {}
      return false;
    }

    function heroBannerEnabled() {
      return false;
    }

    function getHeroAlign() {
      try {
        if (!window.Lampa || !Lampa.Storage) return 'top';
        var v = Lampa.Storage.get(HERO_ALIGN_KEY, 'top') || 'top';
        return (v === 'center' || v === 'bottom') ? v : 'top';
      } catch (e) { return 'top'; }
    }

    function heroIndicatorsEnabled() {
      try {
        if (!window.Lampa || !Lampa.Storage) return false;
        var v = Lampa.Storage.get(HERO_INDICATORS_KEY, 'false');
        return v === true || v === 'true' || v === 'on';
      } catch (e) { return false; }
    }

    function heroAnimationEnabled() {
      try {
        if (!window.Lampa || !Lampa.Storage) return true;
        var v = Lampa.Storage.get(HERO_ANIMATION_KEY, 'true');
        return !(v === false || v === 'false' || v === 'off');
      } catch (e) { return true; }
    }

    function getHeroIntervalMs() {
      try {
        if (!window.Lampa || !Lampa.Storage) return 40000;
        var v = parseInt(Lampa.Storage.get(HERO_INTERVAL_KEY, '40'), 10);
        if (!v || v < 2) v = 40;
        if (v > 60) v = 60;
        return v * 1000;
      } catch (e) { return 40000; }
    }

    function getHeroTrailerMode() {
      try {
        if (!window.Lampa || !Lampa.Storage) return 'mixed';
        var v = Lampa.Storage.get(HERO_TRAILER_MODE_KEY, '');
        if (v === 'posters') return 'posters';
        if (v === 'trailers') return 'trailers';
        if (v === 'mixed' || v === 'video') return 'mixed';
        var legacy = Lampa.Storage.get(HERO_TRAILER_KEY, 'true');
        if (legacy === false || legacy === 'false' || legacy === 'off') return 'posters';
        return 'mixed';
      } catch (e) { return 'mixed'; }
    }

    function heroTrailerEnabled() {
      return false;   // Movily: трейлери в банері (IMDb) вимкнено, трейлери беруться лише з The Trailer Database
    }

    function getHeroTrailerQuality() {
      try {
        if (!window.Lampa || !Lampa.Storage) return '720p';
        var v = Lampa.Storage.get(HERO_TRAILER_QUALITY_KEY, '720p') || '720p';
        if (v === '1080p' || v === '720p' || v === '480p') return v;
        return '720p';
      } catch (e) { return '720p'; }
    }

    function getHeroTrailerDelayMs() {
      try {
        if (!window.Lampa || !Lampa.Storage) return 8000;
        var v = parseInt(Lampa.Storage.get(HERO_TRAILER_DELAY_KEY, '8'), 10);
        if (!v || v < 2) v = 8;
        if (v > 60) v = 60;
        return v * 1000;
      } catch (e) { return 8000; }
    }

    var HERO_BG_ANIM_VALUES = ['off', 'pan-down', 'pan-up', 'zoom-in', 'zoom-out', 'drift', 'breathe'];

    function getHeroBgAnim() {
      try {
        if (!window.Lampa || !Lampa.Storage) return 'off';
        // backward compat: old pan toggle on → treat as pan-down if new key not set
        var legacy = Lampa.Storage.get(HERO_PAN_KEY, 'false');
        var v = Lampa.Storage.get(HERO_BG_ANIM_KEY, '');
        if (!v && (legacy === true || legacy === 'true' || legacy === 'on')) return 'pan-down';
        return HERO_BG_ANIM_VALUES.indexOf(v) >= 0 ? v : 'off';
      } catch (e) { return 'off'; }
    }

    function getHeroQuality() {
      try {
        if (!window.Lampa || !Lampa.Storage) return 'w1280';
        var v = Lampa.Storage.get(HERO_QUALITY_KEY, 'w1280') || 'w1280';
        if (v === 'w780' || v === 'w1280' || v === 'original') return v;
        return 'w1280';
      } catch (e) { return 'w1280'; }
    }

    function measureHeroPan(bg) {
      if (!bg) bg = document.querySelector('.agnative-hero__bg');
      if (!bg) return;
      var hero = bg.parentNode;
      if (!hero) return;
      var overflow = bg.offsetHeight - hero.offsetHeight;
      bg.style.setProperty('--hero-pan-y', Math.max(0, overflow) + 'px');
    }

    function applyHeroBgAnim() {
      var bg = document.querySelector('.agnative-hero__bg');
      if (!bg) return;
      bg.style.animation = 'none';
      var anim = getHeroBgAnim();
      if (anim === 'off') return;
      measureHeroPan(bg);
      void bg.offsetWidth;
      var dur = (getHeroIntervalMs() / 1000) + 's';
      if      (anim === 'pan-down') bg.style.animation = 'agnative-hero-pan-down '  + dur + ' linear forwards';
      else if (anim === 'pan-up')   bg.style.animation = 'agnative-hero-pan-up '    + dur + ' linear forwards';
      else if (anim === 'zoom-in')  bg.style.animation = 'agnative-hero-zoom-in '   + dur + ' ease-in-out forwards';
      else if (anim === 'zoom-out') bg.style.animation = 'agnative-hero-zoom-out '  + dur + ' ease-in-out forwards';
      else if (anim === 'drift')    bg.style.animation = 'agnative-hero-drift '     + dur + ' ease-in-out forwards';
      else if (anim === 'breathe')  bg.style.animation = 'agnative-hero-breathe ' + dur + ' ease-in-out infinite';
    }

    function syncHeroAttrs(hero) {
      if (!hero) hero = document.querySelector('.agnative-hero');
      if (!hero) return;
      hero.setAttribute(HERO_ALIGN_ATTR, getHeroAlign());
      hero.setAttribute(HERO_ANIMATION_ATTR, heroAnimationEnabled() ? 'on' : 'off');
    }

    function stopHeroRotation() {
      if (heroRotationTimer) { clearInterval(heroRotationTimer); heroRotationTimer = null; }
    }

    function removeHeroBanner() {
      stopHeroRotation();
      if (heroIdleTimer) { clearTimeout(heroIdleTimer); heroIdleTimer = null; }
      heroTrailerActive = false;
      var hero = document.querySelector('.agnative-hero');
      if (hero) hero.remove();
      heroItems = [];
      heroCurrentIndex = 0;
      heroCurrentItem = null;
      applyHeroAccent(null);
      if (document.body) {
        document.body.classList.remove('agnative-has-hero');
        document.body.classList.remove('agnative-hero-collapsed');
      }
    }

    function extractDominantColor(url, callback) {
      if (!url) return callback(null);
      var img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = function () {
        try {
          var canvas = document.createElement('canvas');
          var w = 32, h = 32;
          canvas.width = w; canvas.height = h;
          var ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          var data = ctx.getImageData(0, 0, w, h).data;
          var r = 0, g = 0, b = 0, count = 0;
          for (var i = 0; i < data.length; i += 4) {
            var pr = data[i], pg = data[i + 1], pb = data[i + 2];
            var lum = (pr + pg + pb) / 3;
            if (lum < 25 || lum > 230) continue;
            r += pr; g += pg; b += pb; count++;
          }
          if (count === 0) return callback(null);
          callback({ r: Math.round(r / count), g: Math.round(g / count), b: Math.round(b / count) });
        } catch (e) { callback(null); }
      };
      img.onerror = function () { callback(null); };
      img.src = url;
    }

    function applyHeroAccent(rgb) {
      // Reverted: accent gradient on body was creating a dark band at top of screen.
      // Keeping function as no-op to preserve API for other callers.
      return;
    }

    function detectHeroItemType(item) {
      if (!item) return 'movie';
      if (item.media_type === 'tv' || item.media_type === 'movie') return item.media_type;
      if (item.number_of_seasons || item.seasons || item.episode_run_time) return 'tv';
      if (item.runtime) return 'movie';
      if (item.first_air_date && !item.release_date) return 'tv';
      if (item.release_date && !item.first_air_date) return 'movie';
      if (item.name && !item.title) return 'tv';
      return 'movie';
    }

    function renderHeroSlide(item) {
      var hero = document.querySelector('.agnative-hero');
      if (!hero || !item) return;
      heroCurrentItem = item;
      updateHeroIndicators();
      applyHeroInstantClass(item);
      try {
        var id = item.id;
        var type = detectHeroItemType(item);

        var bg = hero.querySelector('.agnative-hero__bg');
        if (bg) {
          var newSrc = item.backdrop_path ? Lampa.TMDB.image('t/p/' + getHeroQuality() + item.backdrop_path) : (item._heroFallbackImg || '');
          if (bg.src !== newSrc) {
            bg.src = newSrc;
            extractDominantColor(newSrc, applyHeroAccent);
          } else {
            applyHeroBgAnim();
          }
        }

        var badgeEl = hero.querySelector('.agnative-hero__badge');
        if (badgeEl) badgeEl.textContent = type === 'tv' ? t('badge_tv') : t('badge_movie');

        var year = (item.release_date || item.first_air_date || '').slice(0, 4);
        var genres = getGenreNames(item).slice(0, 3).join(' · ');
        var yearEl = hero.querySelector('.agnative-hero__year');
        if (yearEl) yearEl.textContent = year || '';
        var metaEl = hero.querySelector('.agnative-hero__meta');
        if (metaEl) metaEl.textContent = genres;

        var overviewEl = hero.querySelector('.agnative-hero__overview');
        if (overviewEl) overviewEl.textContent = item.overview || '';

        var titleEl = hero.querySelector('.agnative-hero__title');
        var logoEl = hero.querySelector('.agnative-hero__logo');
        if (titleEl) { titleEl.textContent = item.title || item.name || ''; titleEl.style.display = ''; }
        if (logoEl) { logoEl.src = ''; logoEl.style.display = 'none'; }

        if (id) {
          var requestedId = id;
          var logoType = item.name ? 'tv' : 'movie';
          fetchLogo(id, logoType, function (logo) {
            if (!heroCurrentItem || heroCurrentItem.id !== requestedId) return;
            var h = document.querySelector('.agnative-hero');
            if (!h) return;
            var lEl = h.querySelector('.agnative-hero__logo');
            var tEl = h.querySelector('.agnative-hero__title');
            if (!logo || !logo.path) {
              if (lEl) lEl.style.display = 'none';
              if (tEl) tEl.style.display = '';
              return;
            }
            var logoUrl = logoImgUrl(logo.path);
            imgLoad(logoUrl, function (src) {
              if (!heroCurrentItem || heroCurrentItem.id !== requestedId) {
                if (src !== logoUrl) { try { URL.revokeObjectURL(src); } catch (e) {} }
                return;
              }
              if (!lEl) return;
              lEl.onload = function () { if (src !== logoUrl) { try { URL.revokeObjectURL(src); } catch (e) {} } };
              lEl.onerror = function () {
                if (src !== logoUrl) { try { URL.revokeObjectURL(src); } catch (e) {} }
                lEl.style.display = 'none';
                if (tEl) tEl.style.display = '';
              };
              lEl.src = src;
              lEl.style.display = '';
              if (tEl) tEl.style.display = 'none';
            });
          });
        }

      } catch (e) { }
    }

    function openHeroCurrentItem() {
      try {
        var item = heroCurrentItem;
        if (!item || !window.Lampa || !Lampa.Activity) return;
        var type = detectHeroItemType(item);
        var src = (Lampa.Storage && Lampa.Storage.field) ? Lampa.Storage.field('source') : 'tmdb';
        Lampa.Activity.push({ url: '', title: item.title || item.name || '', component: 'full', id: item.id, method: type, source: src, card: item });
      } catch (e) { }
    }

    function scrollActivityToHero(hero) {
      try {
        if (!hero) hero = document.querySelector('.agnative-hero');
        if (!hero) return;
        var scrollBody = hero.closest ? hero.closest('.scroll__body') : null;
        if (!scrollBody) {
          scrollBody = document.querySelector('.activity--active .scroll__body') ||
                       document.querySelector('.scroll__body');
        }
        if (scrollBody) {
          scrollBody.style.transform = 'translate3d(0px, 0px, 0px)';
          scrollBody.style.webkitTransform = 'translate3d(0px, 0px, 0px)';
        }
        var scrollHost = hero.closest ? hero.closest('.scroll') : null;
        if (scrollHost) scrollHost.scrollTop = 0;
      } catch (e) { }
    }

    function ensureHeroController() {
      if (window.__AGNATIVE_HERO_CONTROLLER__) return;
      if (!window.Lampa || !Lampa.Controller || !Lampa.Controller.add || !window.$) return;
      window.__AGNATIVE_HERO_CONTROLLER__ = true;
      Lampa.Controller.add('agnative_hero', {
        toggle: function () {
          var btn = document.querySelector('.agnative-hero__play');
          var hero = document.querySelector('.agnative-hero');
          if (!btn || !hero) {
            try { Lampa.Controller.toggle('content'); } catch (e) { }
            return;
          }
          heroExitDirection = null;
          hero.classList.remove('agnative-hero--hidden');
          if (document.body) document.body.classList.remove('agnative-hero-collapsed');
          scrollActivityToHero(hero);
          try {
            Lampa.Controller.collectionSet($(hero));
            Lampa.Controller.collectionFocus(btn, $(hero));
          } catch (e) { }
        },
        up: function () {
          heroClearIdle();
          if (window.Navigator && Navigator.canmove && Navigator.canmove('up')) {
            Navigator.move('up');
            return;
          }
          heroExitDirection = 'up';
          try { Lampa.Controller.toggle('head'); } catch (e) { }
        },
        down: function () {
          heroClearIdle();
          if (window.Navigator && Navigator.canmove && Navigator.canmove('down')) {
            Navigator.move('down');
            return;
          }
          heroExitDirection = 'down';
          try { Lampa.Controller.toggle('content'); } catch (e) { }
        },
        left: function () {
          // Browse hero items leftwards; at the first item hand off to the left menu.
          if (heroItems.length > 1 && heroCurrentIndex > 0) {
            transitionHeroToIndex(heroCurrentIndex - 1);
            startHeroRotation();
            return;
          }
          heroClearIdle();
          heroExitDirection = 'left';
          try { Lampa.Controller.toggle('menu'); } catch (e) { }
        },
        right: function () {
          // Browse hero items rightwards; stop at the last item.
          if (heroItems.length > 1 && heroCurrentIndex < heroItems.length - 1) {
            transitionHeroToIndex(heroCurrentIndex + 1);
            startHeroRotation();
          }
        },
        back: function () {
          try { if (Lampa.Activity && Lampa.Activity.backward) Lampa.Activity.backward(); } catch (e) { }
        }
      });
    }

    function focusHeroPlayButton() {
      try {
        var btn = document.querySelector('.agnative-hero__play');
        if (!btn || !window.Lampa || !Lampa.Controller) return;
        ensureHeroController();
        Lampa.Controller.toggle('agnative_hero');
      } catch (e) { }
    }

    var heroTransitionTimer = null;

    function transitionHeroToIndex(idx, force) {
      if (idx < 0 || idx >= heroItems.length || !heroItems[idx]) return;
      if (idx === heroCurrentIndex) return;
      var hero = document.querySelector('.agnative-hero');
      if (!hero) return;
      if (heroTrailerActive) stopHeroTrailer();
      if (heroTransitionTimer) { clearTimeout(heroTransitionTimer); heroTransitionTimer = null; }
      heroCurrentIndex = idx;
      var nextItem = heroItems[idx];
      heroCurrentItem = nextItem;
      updateHeroIndicators();
      if (heroItems.length > 1) {
        var nextIdx = (idx + 1) % heroItems.length;
        bumpHeroPrefetchPriority(heroItems[nextIdx]);
      }
      applyHeroInstantClass(nextItem);

      var earlyTrailer = heroTrailerEnabled() && !heroVideoCooldown && (heroPlayFocused() || force) && !isUiLayerOpen();
      var lvl = resolvePerfLevel();
      if (lvl === 'ultra') earlyTrailer = false;
      if (earlyTrailer) heroStartTrailer(true);

      var instantTransition = hero.classList.contains('agnative-hero--instant-trailer');

      if (heroAnimationEnabled() && !instantTransition) {
        hero.classList.add('agnative-hero--switching');
        heroTransitionTimer = setTimeout(function () {
          heroTransitionTimer = null;
          renderHeroSlide(nextItem);
          if (!earlyTrailer && (force || heroPlayFocused())) heroResetIdle(force);
          setTimeout(function () {
            var hh = document.querySelector('.agnative-hero.agnative-hero--switching');
            if (hh) hh.classList.remove('agnative-hero--switching');
          }, 2000);
        }, 320);
      } else {
        renderHeroSlide(nextItem);
        if (!earlyTrailer) heroResetIdle(force);
      }
    }

    function startHeroRotation() {
      stopHeroRotation();
      if (heroItems.length < 2) return;
      heroRotationTimer = setInterval(function () {
        var hero = document.querySelector('.agnative-hero');
        if (!hero) { stopHeroRotation(); return; }
        var nextIdx = (heroCurrentIndex + 1) % heroItems.length;
        transitionHeroToIndex(nextIdx);
      }, getHeroIntervalMs());
    }

    function heroPlayFocused() {
      var btn = document.querySelector('.agnative-hero__play');
      if (btn && (btn.classList.contains('focus') || btn.classList.contains('hover'))) return true;
      var hero = document.querySelector('.agnative-hero');
      if (hero && !hero.classList.contains('agnative-hero--unfocused') && !hero.classList.contains('agnative-hero--hidden')) {
        try {
          if (window.Lampa && Lampa.Controller && Lampa.Controller.enabled) {
            var en = Lampa.Controller.enabled();
            if (en && en.name === 'agnative_hero') return true;
          }
        } catch (e) { }
      }
      return false;
    }

    function cleanupHeroVideoOnly() {
      if (heroVideoReadyTimer)    { clearTimeout(heroVideoReadyTimer);    heroVideoReadyTimer = null; }
      if (heroVideoRevealTimer)   { clearTimeout(heroVideoRevealTimer);   heroVideoRevealTimer = null; }
      if (heroVideoDurationTimer) { clearTimeout(heroVideoDurationTimer); heroVideoDurationTimer = null; }
      if (heroVideoEl) {
        try {
          heroVideoEl.pause();
          heroVideoEl.removeAttribute('src');
          heroVideoEl.load();
        } catch (e) { }
        if (heroVideoEl.parentNode) {
          try { heroVideoEl.parentNode.removeChild(heroVideoEl); } catch (e) { }
        }
        heroVideoEl = null;
      }
      if (heroVideoObjUrl) { videoRevoke(heroVideoObjUrl); heroVideoObjUrl = ''; }
      heroVideoCurrentSrc = '';
    }

    function heroVideoUrlsForKey(key, preferredQuality) {
      var quals = ['1080p', '720p', '480p'];
      var pref = (preferredQuality === '1080p' || preferredQuality === '720p' || preferredQuality === '480p') ? preferredQuality : '720p';
      var ordered = [pref];
      for (var i = 0; i < quals.length; i++) if (quals[i] !== pref) ordered.push(quals[i]);
      return ordered.map(function (q) { return heroProxyUrl(HERO_VIDEO_BASE + '/' + key + '/' + key + '_' + q + '.mp4'); });
    }

    function heroReadResolvedTrailer(imdbId) {
      if (!imdbId) return null;
      if (heroResolvedTrailer[imdbId]) return heroResolvedTrailer[imdbId];
      try {
        var raw = localStorage.getItem(HERO_TRAILER_RESOLVED_LS);
        if (!raw) return null;
        var obj = JSON.parse(raw);
        if (obj && obj[imdbId]) {
          heroResolvedTrailer[imdbId] = obj[imdbId];
          return obj[imdbId];
        }
      } catch (e) { }
      return null;
    }

    function heroWriteResolvedTrailer(imdbId, payload) {
      if (!imdbId) return;
      heroResolvedTrailer[imdbId] = payload;
      try {
        var raw = localStorage.getItem(HERO_TRAILER_RESOLVED_LS);
        var obj = raw ? JSON.parse(raw) : {};
        if (!obj || typeof obj !== 'object') obj = {};
        obj[imdbId] = payload;
        localStorage.setItem(HERO_TRAILER_RESOLVED_LS, JSON.stringify(obj));
      } catch (e) { }
    }

    function heroForgetResolvedTrailer(imdbId) {
      if (!imdbId) return;
      delete heroResolvedTrailer[imdbId];
      try {
        var raw = localStorage.getItem(HERO_TRAILER_RESOLVED_LS);
        if (!raw) return;
        var obj = JSON.parse(raw);
        if (obj && obj[imdbId]) {
          delete obj[imdbId];
          localStorage.setItem(HERO_TRAILER_RESOLVED_LS, JSON.stringify(obj));
        }
      } catch (e) { }
    }

    function heroNoteNetFailure() {
      heroVideoNetFailures++;
      if (heroVideoNetFailures >= HERO_TRAILER_FAIL_LIMIT) {
        heroVideoCooldown = true;
        if (heroCooldownTimer) clearTimeout(heroCooldownTimer);
        heroCooldownTimer = setTimeout(function () {
          heroVideoCooldown = false;
          heroVideoNetFailures = 0;
          heroCooldownTimer = null;
        }, HERO_COOLDOWN_RESET_MS);
      }
    }

    function heroNoteNetSuccess() {
      heroVideoNetFailures = 0;
      if (heroVideoCooldown) {
        heroVideoCooldown = false;
        if (heroCooldownTimer) { clearTimeout(heroCooldownTimer); heroCooldownTimer = null; }
      }
    }

    function heroResolveImdbIdSync(item) {
      if (!item || !item.id) return '';
      if (typeof item.imdb_id === 'string' && item.imdb_id.indexOf('tt') === 0) return item.imdb_id;
      var type = detectHeroItemType(item);
      var key = 'imdb_id/' + type + '/' + item.id;
      var v = heroImdbIdCache[key];
      return (typeof v === 'string' && v.indexOf('tt') === 0) ? v : '';
    }

    function heroIsTrailerInstant(item) {
      var imdbId = heroResolveImdbIdSync(item);
      if (!imdbId) return false;
      var resolved = heroReadResolvedTrailer(imdbId);
      if (!resolved || !resolved.key) return false;
      var url = heroVideoUrlsForKey(resolved.key, getHeroTrailerQuality())[0];
      return !!heroBlobCached[url];
    }

    function heroClearInstant() {
      var hero = document.querySelector('.agnative-hero');
      if (hero) hero.classList.remove('agnative-hero--instant-trailer');
    }

    function applyHeroInstantClass(item) {
      var hero = document.querySelector('.agnative-hero');
      if (!hero) return;
      var instant = getHeroTrailerMode() === 'trailers' && heroIsTrailerInstant(item);
      hero.classList.toggle('agnative-hero--instant-trailer', instant);
    }

    function resolveImdbId(tmdbId, type, callback, sourceItem) {
      if (!tmdbId) return callback('');
      if (sourceItem && typeof sourceItem.imdb_id === 'string' && sourceItem.imdb_id.indexOf('tt') === 0) {
        return callback(sourceItem.imdb_id);
      }
      var cacheKey = 'imdb_id_v2/' + type + '/' + tmdbId;
      if (heroImdbIdCache[cacheKey] !== undefined) return callback(heroImdbIdCache[cacheKey]);
      if (heroImdbIdPending[cacheKey]) { heroImdbIdPending[cacheKey].push(callback); return; }
      heroImdbIdPending[cacheKey] = [callback];

      function finish(value, persist) {
        heroImdbIdCache[cacheKey] = value || '';
        if (persist) { try { metaSet(cacheKey, value || ''); } catch (e) {} }
        var cbs = heroImdbIdPending[cacheKey] || [];
        delete heroImdbIdPending[cacheKey];
        for (var i = 0; i < cbs.length; i++) {
          try { cbs[i](value || ''); } catch (e) {}
        }
      }

      metaGet(cacheKey, function (persisted) {
        if (persisted !== undefined && persisted !== null) {
          heroImdbIdCache[cacheKey] = persisted || '';
          var cbs = heroImdbIdPending[cacheKey] || [];
          delete heroImdbIdPending[cacheKey];
          for (var i = 0; i < cbs.length; i++) {
            try { cbs[i](persisted || ''); } catch (e) {}
          }
          return;
        }
        var url = 'https://api.themoviedb.org/3/' + type + '/' + tmdbId + '/external_ids?api_key=' + TMDB_KEY;
        fetchJsonWithTimeout(url, 8000).then(function (data) {
          finish((data && data.imdb_id) || '', !!(data && data.imdb_id));
        }, function () {
          finish('', false);
        });
      });
    }

    function stopHeroTrailer() {
      var hero = document.querySelector('.agnative-hero');
      var wasActive = heroTrailerActive;
      heroTrailerActive = false;
      heroTrailerAttempt++;

      cleanupHeroVideoOnly();

      if (hero) {
        hero.classList.remove('agnative-hero--trailer');
        var wrap = hero.querySelector('.agnative-hero__trailer');
        if (wrap) { wrap.innerHTML = ''; wrap.remove(); }
      }
      if (wasActive && hero && heroItems.length > 1) startHeroRotation();
    }

    function heroClearIdle() {
      if (heroIdleTimer) { clearTimeout(heroIdleTimer); heroIdleTimer = null; }
      stopHeroTrailer();
    }

    function updateHeroTrailerDelayVisibility() {
      try {
        var rows = document.querySelectorAll('[data-agnative-hero-trailer-delay]');
        var show = getHeroTrailerMode() === 'mixed';
        for (var i = 0; i < rows.length; i++) {
          rows[i].style.display = show ? '' : 'none';
        }
      } catch (e) { }
    }

    function heroResetIdle(force) {
      if (heroIdleTimer) { clearTimeout(heroIdleTimer); heroIdleTimer = null; }
      var mode = getHeroTrailerMode();
      if (mode === 'posters') return;
      var lvl = resolvePerfLevel();
      if (lvl === 'ultra') return;
      if (!force && !heroPlayFocused()) return;
      if (isUiLayerOpen()) return;
      if (heroVideoCooldown) return;
      var delay = mode === 'trailers' ? 0 : getHeroTrailerDelayMs();
      heroRevealAfterTs = delay > 0 ? Date.now() + delay : 0;
      heroStartTrailer(force);
    }

    // Validity check after any async step: trailer still wanted, same item, hero present.
    function heroValid(reqId, force) {
      if (!heroTrailerActive) return false;
      if (!force && !heroPlayFocused()) return false;
      if (!heroCurrentItem || heroCurrentItem.id !== reqId) return false;
      return !!document.querySelector('.agnative-hero');
    }

    function heroEnsureTrailerWrap() {
      var hero = document.querySelector('.agnative-hero');
      if (!hero) return null;
      var wrap = hero.querySelector('.agnative-hero__trailer');
      if (!wrap) {
        wrap = document.createElement('div');
        wrap.className = 'agnative-hero__trailer';
        var bgEl = hero.querySelector('.agnative-hero__bg');
        if (bgEl && bgEl.nextSibling) hero.insertBefore(wrap, bgEl.nextSibling);
        else hero.appendChild(wrap);
      }
      wrap.innerHTML = '';
      return wrap;
    }

    function heroRevealTrailer() {
      var h = document.querySelector('.agnative-hero');
      if (h && heroTrailerActive) h.classList.add('agnative-hero--trailer');
    }

    function heroStartTrailer(force) {
      if (!heroTrailerEnabled()) return;
      if (heroTrailerActive) return;
      if (!force && !heroPlayFocused()) return;
      if (heroVideoCooldown) return;
      var item = heroCurrentItem;
      if (!item || !item.id) return;
      if (!document.querySelector('.agnative-hero')) return;

      var reqId = item.id;
      var type = detectHeroItemType(item);

      heroTrailerActive = true;
      stopHeroRotation();

      fetchHeroTrailer(item.id, type, function (keys) {
        if (!heroCurrentItem || heroCurrentItem.id !== reqId) return;
        if (!heroTrailerActive) return;
        if (!force && !heroPlayFocused()) { stopHeroTrailer(); return; }
        if (!document.querySelector('.agnative-hero')) return;
        if (!keys || !keys.length) { heroClearInstant(); stopHeroTrailer(); return; }
        attemptHeroTrailerKey(reqId, keys, 0, force);
      }, item);
    }

    function heroTrailerDurationElapsed(reqId, myAttempt) {
      if (myAttempt !== heroTrailerAttempt) return;
      if (!heroValid(reqId, true)) { stopHeroTrailer(); return; }
      if (heroItems.length > 1) {
        var nextIdx = (heroCurrentIndex + 1) % heroItems.length;
        transitionHeroToIndex(nextIdx, true);
        return;
      }
      try {
        if (heroVideoEl) {
          heroVideoEl.currentTime = HERO_TRAILER_START_SEC;
          var p = heroVideoEl.play();
          if (p && typeof p.catch === 'function') p.catch(function () { });
        }
      } catch (e) { }
      heroVideoDurationTimer = setTimeout(function () {
        heroTrailerDurationElapsed(reqId, myAttempt);
      }, getHeroIntervalMs());
    }

    function attemptHeroTrailerKey(reqId, queue, index, force) {
      if (!heroCurrentItem || heroCurrentItem.id !== reqId) return;
      if (!heroTrailerActive) return;
      if (!force && !heroPlayFocused()) { stopHeroTrailer(); return; }
      if (!document.querySelector('.agnative-hero')) return;
      if (heroVideoCooldown) { heroClearInstant(); stopHeroTrailer(); return; }

      while (index < queue.length && heroUnplayable[queue[index]]) index++;
      if (index >= queue.length) { heroClearInstant(); stopHeroTrailer(); return; }

      cleanupHeroVideoOnly();

      var key = queue[index];
      var myAttempt = ++heroTrailerAttempt;
      var quality = getHeroTrailerQuality();
      var urls = heroVideoUrlsForKey(key, quality);

      var wrap = heroEnsureTrailerWrap();
      if (!wrap) { stopHeroTrailer(); return; }

      function isStale() { return myAttempt !== heroTrailerAttempt; }

      var revealed = false;
      var urlIdx = 0;

      function abandonKey() {
        if (isStale()) return;
        heroUnplayable[key] = true;
        var item = heroCurrentItem;
        if (item && item.id) {
          var type = detectHeroItemType(item);
          resolveImdbId(item.id, type, function (imdbId) {
            var resolved = imdbId ? heroReadResolvedTrailer(imdbId) : null;
            if (resolved && resolved.key === key) heroForgetResolvedTrailer(imdbId);
          });
        }
        cleanupHeroVideoOnly();
        attemptHeroTrailerKey(reqId, queue, index + 1, force);
      }

      var fromCacheFlag = false;
      function tryNextUrl() {
        if (isStale()) return;
        while (urlIdx < urls.length && heroUnplayable[urls[urlIdx]]) urlIdx++;
        if (urlIdx >= urls.length) { abandonKey(); return; }
        var url = urls[urlIdx++];
        heroVideoCurrentSrc = url;
        videoLoad(url, function (resolvedSrc, fromCache) {
          if (isStale()) {
            if (resolvedSrc !== url) videoRevoke(resolvedSrc);
            return;
          }
          if (heroVideoObjUrl && heroVideoObjUrl !== resolvedSrc) {
            videoRevoke(heroVideoObjUrl);
          }
          heroVideoObjUrl = resolvedSrc !== url ? resolvedSrc : '';
          fromCacheFlag = !!fromCache;
          if (fromCache) heroBlobCached[url] = true;
          if (!heroVideoEl) { abandonKey(); return; }
          heroVideoEl.muted = true;
          heroVideoEl.volume = 0;
          heroVideoEl.setAttribute('muted', '');
          heroVideoEl.src = resolvedSrc;
          try { heroVideoEl.load(); } catch (e) { }
          var attemptPlay = function () {
            if (isStale() || !heroVideoEl) return;
            try {
              heroVideoEl.muted = true;
              var pp = heroVideoEl.play();
              if (pp && typeof pp.catch === 'function') pp.catch(function () { });
            } catch (e) { }
          };
          attemptPlay();
          setTimeout(attemptPlay, 80);
        });
      }

      var video = document.createElement('video');
      video.className = 'agnative-hero__video';
      video.setAttribute('muted', '');
      video.setAttribute('autoplay', '');
      video.setAttribute('playsinline', '');
      video.setAttribute('webkit-playsinline', '');
      video.setAttribute('disablepictureinpicture', '');
      video.setAttribute('disableremoteplayback', '');
      video.setAttribute('tabindex', '-1');
      video.setAttribute('aria-hidden', 'true');
      video.muted = true;
      video.defaultMuted = true;
      video.playsInline = true;
      video.autoplay = true;
      video.controls = false;
      video.preload = 'auto';
      video.volume = 0;
      wrap.appendChild(video);
      heroVideoEl = video;

      function revealAndStartDuration() {
        if (isStale()) return;
        if (!heroTrailerActive || !heroValid(reqId, force)) return;
        var nowMs = Date.now();
        if (heroRevealAfterTs && nowMs < heroRevealAfterTs) {
          if (heroVideoRevealTimer) clearTimeout(heroVideoRevealTimer);
          heroVideoRevealTimer = setTimeout(revealAndStartDuration, Math.max(50, heroRevealAfterTs - nowMs));
          return;
        }
        if (heroVideoRevealTimer) { clearTimeout(heroVideoRevealTimer); heroVideoRevealTimer = null; }
        if (heroVideoReadyTimer)  { clearTimeout(heroVideoReadyTimer);  heroVideoReadyTimer = null; }
        heroRevealTrailer();
        heroNoteNetSuccess();
        var item = heroCurrentItem;
        if (item && item.id) {
          var type = detectHeroItemType(item);
          resolveImdbId(item.id, type, function (imdbId) {
            if (imdbId) heroWriteResolvedTrailer(imdbId, { key: key });
          });
        }
        if (heroVideoDurationTimer) clearTimeout(heroVideoDurationTimer);
        heroVideoDurationTimer = setTimeout(function () {
          heroTrailerDurationElapsed(reqId, myAttempt);
        }, getHeroIntervalMs());
      }

      var startSec = HERO_TRAILER_START_SEC;
      var seekFallbackTimer = null;
      video.addEventListener('loadedmetadata', function () {
        if (isStale()) return;
        var dur = isFinite(video.duration) ? video.duration : 0;
        if (dur > 0 && dur < HERO_TRAILER_START_SEC + 4) startSec = 0;
        try { video.currentTime = startSec; } catch (e) { }
        if (startSec > 0) {
          if (seekFallbackTimer) clearTimeout(seekFallbackTimer);
          seekFallbackTimer = setTimeout(function () {
            if (isStale() || revealed) return;
            startSec = 0;
            revealed = true;
            revealAndStartDuration();
          }, 3500);
        }
      });

      video.addEventListener('seeked', function () {
        if (isStale() || revealed) return;
        if (video.currentTime + 0.5 >= startSec) {
          revealed = true;
          revealAndStartDuration();
        }
      });

      video.addEventListener('playing', function () {
        if (isStale() || revealed) return;
        if (fromCacheFlag && video.currentTime + 0.5 >= startSec) {
          revealed = true;
          revealAndStartDuration();
          return;
        }
        if (video.currentTime + 0.5 < startSec) return;
        revealed = true;
        revealAndStartDuration();
      });

      video.addEventListener('timeupdate', function () {
        if (isStale() || revealed) return;
        if (video.currentTime + 0.3 >= startSec && video.currentTime > 0.1) {
          revealed = true;
          revealAndStartDuration();
        }
      });

      video.addEventListener('ended', function () {
        if (isStale() || !revealed) return;
        heroTrailerDurationElapsed(reqId, myAttempt);
      });

      video.addEventListener('error', function () {
        if (isStale()) return;
        heroUnplayable[heroVideoCurrentSrc] = true;
        if (urlIdx < urls.length) {
          tryNextUrl();
        } else {
          heroNoteNetFailure();
          if (heroVideoCooldown) { abandonKey(); return; }
          abandonKey();
        }
      });

      heroVideoReadyTimer = setTimeout(function () {
        if (isStale() || revealed) return;
        abandonKey();
      }, 10000);

      tryNextUrl();
    }

    function buildHeroIndicators(container) {
      if (!container) return;
      container.innerHTML = '';
      if (!heroIndicatorsEnabled()) {
        container.style.display = 'none';
        return;
      }
      container.style.display = '';
      for (var i = 0; i < heroItems.length; i++) {
        (function (idx) {
          var dot = document.createElement('div');
          dot.className = 'agnative-hero__indicator';
          dot.setAttribute('data-hero-index', String(idx));
          container.appendChild(dot);
          dot.addEventListener('mouseenter', function () {
            focusHeroPlayButton();
            transitionHeroToIndex(idx);
            startHeroRotation();
          });
          dot.addEventListener('click', function () {
            focusHeroPlayButton();
            transitionHeroToIndex(idx);
            startHeroRotation();
          });
        })(i);
      }
      updateHeroIndicators();
    }

    function updateHeroIndicators() {
      var dots = document.querySelectorAll('.agnative-hero__indicator');
      for (var i = 0; i < dots.length; i++) {
        if (i === heroCurrentIndex) dots[i].classList.add('agnative-hero__indicator--active');
        else dots[i].classList.remove('agnative-hero__indicator--active');
      }
    }

    function openHeroItemAt(idx) {
      try {
        var item = heroItems[idx];
        if (!item || !window.Lampa || !Lampa.Activity) return;
        var type = detectHeroItemType(item);
        var src = (Lampa.Storage && Lampa.Storage.field) ? Lampa.Storage.field('source') : 'tmdb';
        Lampa.Activity.push({ url: '', title: item.title || item.name || '', component: 'full', id: item.id, method: type, source: src, card: item });
      } catch (e) { }
    }

    function buildHeroBanner() {
      try {
        if (resolvePerfLevel() === 'ultra') return;
        if (!heroBannerEnabled()) return;
        if (!isOnMainPage()) return;
        if (document.querySelector('.agnative-hero')) return;

        var scrollContent = document.querySelector('.activity--active .scroll__content') || document.querySelector('.scroll__content');
        if (!scrollContent) return;
        var firstLine = scrollContent.querySelector('.items-line');
        if (!firstLine) return;

        var lineCount = scrollContent.querySelectorAll('.items-line').length;
        if (lineCount < 2) return;
        if (document.querySelector('.full-start, .info-start, .player__maket')) return;

        var cards = scrollContent.querySelectorAll('.items-line .card');
        heroItems = [];
        for (var i = 0; i < cards.length && heroItems.length < 5; i++) {
          var data = extractCardData(cards[i]);
          if (!data || !data.id) continue;
          if (data.backdrop_path) {
            heroItems.push(data);
          } else {
            var imgEl = cards[i].querySelector('.card__img');
            var src = imgEl && (imgEl.tagName === 'IMG' ? imgEl.src : '') || imgEl && imgEl.getAttribute('data-nfx-original-src') || '';
            if (src && src.indexOf('tmdb') !== -1) { data._heroFallbackImg = src; heroItems.push(data); }
          }
        }
        if (!heroItems.length) return;

        var hero = document.createElement('div');
        hero.className = 'agnative-hero agnative-hero--visible';

        var bg = document.createElement('img');
        bg.className = 'agnative-hero__bg';
        bg.alt = '';
        var clearHeroSwitching = function () {
          var h = bg.parentNode;
          if (h && h.classList && h.classList.contains('agnative-hero--switching')) {
            requestAnimationFrame(function () {
              h.classList.remove('agnative-hero--switching');
            });
          }
        };
        bg.addEventListener('load', function () {
          measureHeroPan(bg);
          applyHeroBgAnim();
          clearHeroSwitching();
        });
        bg.addEventListener('error', clearHeroSwitching);

        var content = document.createElement('div');
        content.className = 'agnative-hero__content';

        var badgeEl = document.createElement('div');
        badgeEl.className = 'agnative-hero__badge';

        var logoEl = document.createElement('img');
        logoEl.className = 'agnative-hero__logo';
        logoEl.alt = '';

        var titleEl = document.createElement('div');
        titleEl.className = 'agnative-hero__title';

        var yearEl = document.createElement('div');
        yearEl.className = 'agnative-hero__year';

        var metaEl = document.createElement('div');
        metaEl.className = 'agnative-hero__meta';

        var overviewEl = document.createElement('div');
        overviewEl.className = 'agnative-hero__overview';

        var playBtn = document.createElement('div');
        playBtn.className = 'agnative-hero__play selector';
        playBtn.setAttribute('tabindex', '0');
        playBtn.setAttribute('data-selector', 'true');
        playBtn.textContent = t('hero_btn_watch');

        content.appendChild(badgeEl);
        content.appendChild(logoEl);
        content.appendChild(titleEl);
        content.appendChild(yearEl);
        content.appendChild(metaEl);
        content.appendChild(overviewEl);

        var indicatorsEl = document.createElement('div');
        indicatorsEl.className = 'agnative-hero__indicators';

        hero.appendChild(bg);
        hero.appendChild(content);
        hero.appendChild(playBtn);
        hero.appendChild(indicatorsEl);
        syncHeroAttrs(hero);

        var insertParent = firstLine.parentNode;
        try { insertParent.insertBefore(hero, firstLine); }
        catch (e) { scrollContent.insertBefore(hero, scrollContent.firstChild); }

        bindAction(playBtn, openHeroCurrentItem);
        buildHeroIndicators(indicatorsEl);

        // Track hero focus state:
        // - hero gets --unfocused class when focus leaves (used for margin animation)
        // - hero gets --hidden class only when focus moves DOWN to cards
        //   (when moving UP to topnav, hero stays visible)
        try {
          var $$ = window.$ || window.jQuery;
          if ($$) {
            $$(playBtn).on('hover:focus.agnativeHeroState hover:hover.agnativeHeroState', function () {
              hero.classList.remove('agnative-hero--unfocused');
              hero.classList.remove('agnative-hero--hidden');
              if (document.body) document.body.classList.remove('agnative-hero-collapsed');
              heroExitDirection = null;
              heroResetIdle(true);
            });
            $$(playBtn).on('hover:blur.agnativeHeroState hover:out.agnativeHeroState', function () {
              hero.classList.add('agnative-hero--unfocused');
              heroClearIdle();
              if (heroExitDirection === 'down' && getHeroTrailerMode() !== 'trailers') {
                hero.classList.add('agnative-hero--hidden');
                if (document.body) document.body.classList.add('agnative-hero-collapsed');
              }
            });
          }
        } catch (e) { }

        if (document.body) document.body.classList.add('agnative-has-hero');

        heroCurrentIndex = 0;
        renderHeroSlide(heroItems[0]);
        startHeroRotation();
        ensureHeroController();
        if (!isUiLayerOpen()) setTimeout(focusHeroPlayButton, 100);
        if (heroTrailerEnabled() && !heroVideoCooldown) {
          scheduleHeroPrefetch(heroItems.slice());
        }
      } catch (e) { }
    }

    function scheduleHeroPrefetch(items) {
      if (!items || !items.length) return;
      for (var i = 0; i < items.length; i++) heroPrefetchQueue.push(items[i]);
      if (heroPrefetchActive) return;
      heroPrefetchActive = true;
      setTimeout(runHeroPrefetchStep, 600);
    }

    function bumpHeroPrefetchPriority(item) {
      if (!item) return;
      for (var i = 0; i < heroPrefetchQueue.length; i++) {
        if (heroPrefetchQueue[i] === item) heroPrefetchQueue.splice(i--, 1);
      }
      heroPrefetchQueue.unshift(item);
      if (!heroPrefetchActive && heroTrailerEnabled() && !heroVideoCooldown) {
        heroPrefetchActive = true;
        setTimeout(runHeroPrefetchStep, 0);
      }
    }

    function runHeroPrefetchStep() {
      if (heroVideoCooldown) { heroPrefetchQueue = []; heroPrefetchActive = false; return; }
      if (!heroTrailerEnabled()) { heroPrefetchQueue = []; heroPrefetchActive = false; return; }
      var item = heroPrefetchQueue.shift();
      if (!item) { heroPrefetchActive = false; return; }
      if (!item.id) { setTimeout(runHeroPrefetchStep, 50); return; }

      var stepDone = false;
      var stepWatchdog = setTimeout(function () {
        if (stepDone) return;
        stepDone = true;
        setTimeout(runHeroPrefetchStep, 100);
      }, 20000);
      function finishStep(delay) {
        if (stepDone) return;
        stepDone = true;
        clearTimeout(stepWatchdog);
        setTimeout(runHeroPrefetchStep, delay || 250);
      }

      var type = detectHeroItemType(item);
      resolveImdbId(item.id, type, function (imdbId) {
        if (!imdbId) { finishStep(250); return; }
        var resolved = heroReadResolvedTrailer(imdbId);
        if (resolved && resolved.key) {
          var url = heroVideoUrlsForKey(resolved.key, getHeroTrailerQuality())[0];
          videoPreload(url, function (ok) {
            if (ok) heroBlobCached[url] = true;
            finishStep(250);
          });
          return;
        }
        fetchImdbVideos(imdbId, function (keys) {
          if (!keys || !keys.length) { finishStep(250); return; }
          var firstKey = keys[0];
          var prefetchUrl = heroVideoUrlsForKey(firstKey, getHeroTrailerQuality())[0];
          heroWriteResolvedTrailer(imdbId, { key: firstKey });
          videoPreload(prefetchUrl, function (ok) {
            if (ok) heroBlobCached[prefetchUrl] = true;
            finishStep(400);
          });
        });
      }, item);
    }

    function isUiLayerOpen() {
      try {
        if (!document.body) return false;
        if (document.body.classList.contains('settings--open')) return true;
        if (document.body.classList.contains('selectbox--open')) return true;
        if (document.body.classList.contains('search--open')) return true;
        if (document.querySelector('.modal, .player, .youtube-player, .search-box')) return true;
        return false;
      } catch (e) { return false; }
    }

    function registerSettings() {
      try {
        if (!window.Lampa || !Lampa.SettingsApi || window.__APPLETV_AGNATIVE_TOPNAV_SETTINGS__) return;
        window.__APPLETV_AGNATIVE_TOPNAV_SETTINGS__ = true;

        if (Lampa.Template && Lampa.Template.add) {
          Lampa.Template.add('settings_' + SETTINGS_COMPONENT, '<div></div>');
          Lampa.Template.add('settings_' + TOPNAV_SETTINGS_COMPONENT, '<div></div>');
          Lampa.Template.add('settings_' + HERO_SETTINGS_COMPONENT, '<div></div>');
          Lampa.Template.add('settings_' + SETTINGS_HIDE_COMPONENT, '<div></div>');
        }

        Lampa.SettingsApi.addComponent({
          component: SETTINGS_COMPONENT,
          icon: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="icon icon-tabler icons-tabler-outline icon-tabler-device-ipad-horizontal"><path stroke="none" d="M0 0h24v24H0z" fill="none" /><path d="M3 6a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-12" /><path d="M9 17h6" /></svg>',
          name: 'Agnative'
        });

        Lampa.SettingsApi.addParam({
          component: SETTINGS_COMPONENT,
          param: { name: 'agnative_about_info', type: 'static' },
          field: {
            name: 'AppleTV AgNative',
            description: t('set_about_version') + ' ' + PLUGIN_VERSION + '  ' + t('set_about_authors') + ': ' + PLUGIN_AUTHORS
          }
        });

        // ═══════════════════════════════════════════════════════════
        // 1. Основные
        // ═══════════════════════════════════════════════════════════
        Lampa.SettingsApi.addParam({
          component: SETTINGS_COMPONENT,
          param: { type: 'title' },
          field: { name: t('set_main_title') }
        });

        Lampa.SettingsApi.addParam({
          component: SETTINGS_COMPONENT,
          param: {
            name: ENABLE_KEY,
            type: 'select',
            values: { on: t('val_on'), off: t('val_off') },
            default: 'on'
          },
          field: {
            name: t('set_enable_name'),
            description: t('set_enable_desc')
          },
          onChange: function (value) {
            if (value === 'off') {
              removePluginUi();
              return;
            }
            setTimeout(function () {
              startPlugin();
              schedulePatch();
              setTimeout(function () { schedulePatch(); }, 150);
              setTimeout(function () { schedulePatch(); }, 500);
            }, 50);
          }
        });

        Lampa.SettingsApi.addParam({
          component: SETTINGS_COMPONENT,
          param: {
            name: UI_LANG_KEY,
            type: 'select',
            values: {
              auto: t('val_auto'),
              ru: langText('filter_lang_ru', t('val_ru')),
              en: langText('filter_lang_en', t('val_en')),
              uk: langText('filter_lang_uk', t('val_uk')),
              be: langText('filter_lang_be', t('val_be'))
            },
            default: 'auto'
          },
          field: {
            name: langText('settings_interface_lang', t('set_ui_lang_name')),
            description: t('set_ui_lang_desc')
          },
          onChange: function () {
            setTimeout(function () { schedulePatch(); }, 80);
          }
        });

        Lampa.SettingsApi.addParam({
          component: SETTINGS_COMPONENT,
          param: {
            name: PERF_MODE_KEY,
            type: 'select',
            values: {
              auto: t('val_perf_auto'),
              high: t('val_perf_high'),
              low: t('val_perf_low'),
              ultra: t('val_perf_ultra')
            },
            default: 'auto'
          },
          field: {
            name: t('set_perf_mode_name'),
            description: t('set_perf_mode_desc')
          },
          onChange: function () {
            syncPerfMode();
            initGlareRuntime();
            perfModeDirty = true;
            showReloadConfirm(function () {
              try { Lampa.Controller.toggle('settings_component'); } catch (e) { }
            });
          }
        });

        Lampa.SettingsApi.addParam({
          component: SETTINGS_COMPONENT,
          param: { name: 'agnative_reset_button', type: 'button' },
          field: {
            name: t('set_reset_name'),
            description: t('set_reset_desc')
          },
          onChange: function () {
            resetSettings();
          }
        });

        // ═══════════════════════════════════════════════════════════
        // 2. Верхняя панель
        // ═══════════════════════════════════════════════════════════
        Lampa.SettingsApi.addParam({
          component: SETTINGS_COMPONENT,
          param: { type: 'title' },
          field: { name: t('set_section_topnav') }
        });

        Lampa.SettingsApi.addParam({
          component: SETTINGS_COMPONENT,
          param: {
            name: TOPNAV_ENABLE_KEY,
            type: 'select',
            values: { on: t('val_on'), off: t('val_off') },
            default: 'on'
          },
          field: {
            name: t('set_topnav_enable_name'),
            description: t('set_topnav_enable_desc')
          },
          onChange: function (value) {
            if (value === 'off') removeTopnavUi();
            else setTimeout(function () { schedulePatch(); }, 50);
          }
        });

        Lampa.SettingsApi.addParam({
          component: SETTINGS_COMPONENT,
          param: {
            name: TOPNAV_SIZE_KEY,
            type: 'select',
            values: {
              xs: t('val_size_xs'),
              sm: t('val_size_sm'),
              md: t('val_size_md'),
              lg: t('val_size_lg'),
              xl: t('val_size_xl')
            },
            default: 'xs'
          },
          field: {
            name: t('set_topnav_size_name'),
            description: t('set_topnav_size_desc')
          },
          onChange: function () {
            syncTopnavSize();
          }
        });

        Lampa.SettingsApi.addParam({
          component: SETTINGS_COMPONENT,
          param: {
            name: TOPNAV_ICONS_ORDER_KEY,
            type: 'select',
            values: {
              end: t('val_topnav_icons_end'),
              start: t('val_topnav_icons_start'),
              split: t('val_topnav_icons_split')
            },
            default: 'end'
          },
          field: {
            name: t('set_topnav_icons_order_name'),
            description: t('set_topnav_icons_order_desc')
          },
          onChange: function () {
            setTimeout(function () { schedulePatch(); }, 50);
          }
        });

        Lampa.SettingsApi.addParam({
          component: SETTINGS_COMPONENT,
          param: { name: 'agnative_open_topnav_settings', type: 'button' },
          field: {
            name: t('set_topnav_name'),
            description: t('set_topnav_desc')
          },
          onChange: function () {
            openTopnavSettingsSection();
          }
        });

        // ═══════════════════════════════════════════════════════════
        // 3. Hero-баннер (BETA)
        // ═══════════════════════════════════════════════════════════
        Lampa.SettingsApi.addParam({
          component: SETTINGS_COMPONENT,
          param: { type: 'title' },
          field: { name: t('set_section_hero_banner') + ' <span class="agnative-beta-badge">BETA</span>' }
        });

        Lampa.SettingsApi.addParam({
          component: SETTINGS_COMPONENT,
          param: { name: 'agnative_open_hero_settings', type: 'button' },
          field: {
            name: t('set_hero_name'),
            description: t('set_hero_desc')
          },
          onChange: function () {
            openHeroSettingsSection();
          }
        });

        // ═══════════════════════════════════════════════════════════
        // 4. Карточки
        // ═══════════════════════════════════════════════════════════
        Lampa.SettingsApi.addParam({
          component: SETTINGS_COMPONENT,
          param: { type: 'title' },
          field: { name: t('set_section_cards') }
        });

        Lampa.SettingsApi.addParam({
          component: SETTINGS_COMPONENT,
          param: {
            name: BACKDROP_KEY,
            type: 'select',
            values: { on: t('val_on'), off: t('val_off') },
            default: 'off'
          },
          field: {
            name: t('set_backdrop_name'),
            description: t('set_backdrop_desc')
          },
          onChange: function () {
            syncCardFlags();
            resetCardSwitches();
            setTimeout(function () { schedulePatch(); }, 80);
          }
        });

        Lampa.SettingsApi.addParam({
          component: SETTINGS_COMPONENT,
          param: {
            name: CARD_IMAGE_MODE_KEY,
            type: 'select',
            values: {
              backdrop: t('val_card_image_backdrop'),
              poster: t('val_card_image_poster')
            },
            default: 'backdrop'
          },
          field: {
            name: t('set_card_image_mode_name'),
            description: t('set_card_image_mode_desc')
          },
          onChange: function () {
            posterCache = {};
            logoCache = {};
            titledBackdropCache = {};
            clearAll();
            syncCardFlags();
            resetCardSwitches();
            setTimeout(function () { schedulePatch(); }, 80);
          }
        });

        Lampa.SettingsApi.addParam({
          component: SETTINGS_COMPONENT,
          param: {
            name: CARD_SIZE_KEY,
            type: 'select',
            values: {
              xs: t('val_size_xs'),
              sm: t('val_size_sm'),
              md: t('val_size_md'),
              lg: t('val_size_lg'),
              xl: t('val_size_xl')
            },
            default: 'xs'
          },
          field: {
            name: t('set_card_size_name'),
            description: t('set_card_size_desc')
          },
          onChange: function () {
            syncCardSize();
          }
        });

        Lampa.SettingsApi.addParam({
          component: SETTINGS_COMPONENT,
          param: {
            name: OVERLAY_ALIGN_KEY,
            type: 'select',
            values: {
              start: t('val_overlay_align_start'),
              center: t('val_overlay_align_center'),
              end: t('val_overlay_align_end')
            },
            default: 'start'
          },
          field: {
            name: t('set_overlay_align_name'),
            description: t('set_overlay_align_desc')
          },
          onChange: function () {
            syncOverlayAlign();
          }
        });

        Lampa.SettingsApi.addParam({
          component: SETTINGS_COMPONENT,
          param: {
            name: BADGE_KEY,
            type: 'select',
            values: { on: t('val_on'), off: t('val_off') },
            default: 'on'
          },
          field: {
            name: t('set_badge_name'),
            description: t('set_badge_desc')
          },
          onChange: function () {
            syncCardFlags();
            if (badgeEnabled()) {
              resetCardSwitches();
              setTimeout(function () { schedulePatch(); }, 80);
            }
          }
        });

        Lampa.SettingsApi.addParam({
          component: SETTINGS_COMPONENT,
          param: {
            name: RATING_KEY,
            type: 'select',
            values: { on: t('val_on'), off: t('val_off') },
            default: 'off'
          },
          field: {
            name: langText('title_rating', t('set_rating_name')),
            description: t('set_rating_desc')
          },
          onChange: function () {
            syncCardFlags();
            if (ratingEnabled()) {
              resetCardSwitches();
              setTimeout(function () { schedulePatch(); }, 80);
            }
          }
        });

        Lampa.SettingsApi.addParam({
          component: SETTINGS_COMPONENT,
          param: {
            name: RATING_STYLE_KEY,
            type: 'select',
            values: { color: t('val_rating_color'), mono: t('val_rating_mono') },
            default: 'color'
          },
          field: {
            name: t('set_rating_style_name'),
            description: t('set_rating_style_desc')
          },
          onChange: function () {
            syncCardFlags();
          }
        });

        Lampa.SettingsApi.addParam({
          component: SETTINGS_COMPONENT,
          param: {
            name: CARD_ANIM_KEY,
            type: 'select',
            values: {
              off: t('val_card_anim_off'),
              veoveo: t('val_card_anim_veoveo'),
              appletv: t('val_card_anim_appletv')
            },
            default: 'veoveo'
          },
          field: {
            name: t('set_card_anim_name'),
            description: t('set_card_anim_desc')
          },
          onChange: function () {
            syncGlareClass();
          }
        });

        Lampa.SettingsApi.addParam({
          component: SETTINGS_COMPONENT,
          param: {
            name: CARD_ANIM_ORBIT_KEY,
            type: 'trigger',
            default: 'false'
          },
          field: {
            name: t('set_card_anim_orbit_name'),
            description: t('set_card_anim_orbit_desc')
          },
          onChange: function () { }
        });

        // ═══════════════════════════════════════════════════════════
        // 5. Логотипы и постеры
        // ═══════════════════════════════════════════════════════════
        Lampa.SettingsApi.addParam({
          component: SETTINGS_COMPONENT,
          param: { type: 'title' },
          field: { name: t('set_section_logos') }
        });

        Lampa.SettingsApi.addParam({
          component: SETTINGS_COMPONENT,
          param: {
            name: LOGO_LANG_KEY,
            type: 'select',
            values: {
              auto: t('val_auto'),
              ru: langText('filter_lang_ru', t('val_ru')),
              en: langText('filter_lang_en', t('val_en')),
              uk: langText('filter_lang_uk', t('val_uk')),
              be: langText('filter_lang_be', t('val_be'))
            },
            default: 'auto'
          },
          field: {
            name: t('set_logo_lang_name'),
            description: t('set_logo_lang_desc')
          },
          onChange: function () {
            logoCache = {};
            titledBackdropCache = {};
            clearAll();
            setTimeout(function () { schedulePatch(); }, 80);
          }
        });

        try {
          if (window.Lampa && Lampa.Storage) {
            var legacyLogoTitle = Lampa.Storage.get(LOGO_TITLE_KEY, 'false');
            if (legacyLogoTitle === 'below' || legacyLogoTitle === 'above' || legacyLogoTitle === 'on') {
              Lampa.Storage.set(LOGO_TITLE_KEY, 'true');
            } else if (legacyLogoTitle === 'off') {
              Lampa.Storage.set(LOGO_TITLE_KEY, 'false');
            }
          }
        } catch (e) { }

        Lampa.SettingsApi.addParam({
          component: SETTINGS_COMPONENT,
          param: {
            name: LOGO_TITLE_KEY,
            type: 'trigger',
            default: 'false'
          },
          field: {
            name: t('set_logo_title_name'),
            description: t('set_logo_title_desc')
          },
          onChange: function () {
            logoCache = {};
            clearAll();
            resetCardSwitches();
            setTimeout(function () { schedulePatch(); }, 80);
          }
        });

        Lampa.SettingsApi.addParam({
          component: SETTINGS_COMPONENT,
          param: {
            name: LOGO_SIZE_KEY,
            type: 'select',
            values: {
              xs: t('val_size_xs'),
              sm: t('val_size_sm'),
              md: t('val_size_md'),
              lg: t('val_size_lg'),
              xl: t('val_size_xl')
            },
            default: 'md'
          },
          field: {
            name: t('set_logo_size_name'),
            description: t('set_logo_size_desc')
          },
          onChange: function () {
            syncLogoSize();
          }
        });

        Lampa.SettingsApi.addParam({
          component: SETTINGS_COMPONENT,
          param: {
            name: POSTER_QUALITY_KEY,
            type: 'select',
            values: {
              w185: t('val_size_xs'),
              w342: t('val_size_sm'),
              w500: t('val_size_md'),
              w780: t('val_size_lg'),
              original: t('val_size_xl')
            },
            default: 'w500'
          },
          field: {
            name: t('set_poster_quality_name'),
            description: t('set_poster_quality_desc')
          },
          onChange: function () {
            posterCache = {};
            clearAll();
            resetCardSwitches();
            setTimeout(function () { schedulePatch(); }, 80);
          }
        });

        // ═══════════════════════════════════════════════════════════
        // 6. Текст и шрифты
        // ═══════════════════════════════════════════════════════════
        Lampa.SettingsApi.addParam({
          component: SETTINGS_COMPONENT,
          param: { type: 'title' },
          field: { name: t('set_section_text') }
        });

        Lampa.SettingsApi.addParam({
          component: SETTINGS_COMPONENT,
          param: {
            name: FONT_SIZE_KEY,
            type: 'select',
            values: {
              xs: t('val_size_xs'),
              sm: t('val_size_sm'),
              md: t('val_size_md'),
              lg: t('val_size_lg'),
              xl: t('val_size_xl')
            },
            default: 'md'
          },
          field: {
            name: t('set_font_size_name'),
            description: t('set_font_size_desc')
          },
          onChange: function () {
            syncFontSize();
          }
        });

        Lampa.SettingsApi.addParam({
          component: SETTINGS_COMPONENT,
          param: {
            name: CATEGORY_SIZE_KEY,
            type: 'select',
            values: {
              xs: t('val_size_xs'),
              sm: t('val_size_sm'),
              md: t('val_size_md'),
              lg: t('val_size_lg'),
              xl: t('val_size_xl')
            },
            default: 'md'
          },
          field: {
            name: t('set_category_size_name'),
            description: t('set_category_size_desc')
          },
          onChange: function () {
            syncFontSize();
          }
        });

        // ═══════════════════════════════════════════════════════════
        // 7. Часы и панель
        // ═══════════════════════════════════════════════════════════
        Lampa.SettingsApi.addParam({
          component: SETTINGS_COMPONENT,
          param: { type: 'title' },
          field: { name: t('set_section_clock') }
        });

        Lampa.SettingsApi.addParam({
          component: SETTINGS_COMPONENT,
          param: {
            name: CLOCK_SECONDS_KEY,
            type: 'select',
            values: { on: t('val_on'), off: t('val_off') },
            default: 'off'
          },
          field: {
            name: t('set_clock_seconds_name'),
            description: t('set_clock_seconds_desc')
          },
          onChange: function () {
            restartClock();
          }
        });

        Lampa.SettingsApi.addParam({
          component: SETTINGS_COMPONENT,
          param: {
            name: CONTROL_PANEL_KEY,
            type: 'select',
            values: { on: t('val_on'), off: t('val_off') },
            default: 'off'
          },
          field: {
            name: t('set_control_panel_name'),
            description: t('set_control_panel_desc')
          },
          onChange: function (value) {
            if (value === 'off') closeControlPanel(true);
            setTimeout(function () { schedulePatch(); }, 80);
          }
        });

        Lampa.SettingsApi.addParam({
          component: SETTINGS_COMPONENT,
          param: { name: 'agnative_open_settings_hide', type: 'button' },
          field: {
            name: t('set_settings_hide_name'),
            description: t('set_settings_hide_desc')
          },
          onChange: function () {
            openSettingsHideSection();
          }
        });

        // ═══════════════════════════════════════════════════════════
        // 8. Данные
        // ═══════════════════════════════════════════════════════════
        Lampa.SettingsApi.addParam({
          component: SETTINGS_COMPONENT,
          param: { type: 'title' },
          field: { name: t('set_section_data') }
        });

        Lampa.SettingsApi.addParam({
          component: SETTINGS_COMPONENT,
          param: {
            name: CACHE_SIZE_KEY,
            type: 'select',
            values: {
              '50': '50 MB',
              '100': '100 MB',
              '200': '200 MB',
              '500': '500 MB',
              'unlimited': t('val_unlimited')
            },
            default: '100'
          },
          field: {
            name: t('set_cache_size_name'),
            description: t('set_cache_size_desc')
          },
          onChange: function () {
            prune(getCacheMaxBytes());
          }
        });

        Lampa.SettingsApi.addParam({
          component: HERO_SETTINGS_COMPONENT,
          param: { type: 'title' },
          field: { name: t('set_hero_title') }
        });

        Lampa.SettingsApi.addParam({
          component: HERO_SETTINGS_COMPONENT,
          param: {
            name: HERO_KEY,
            type: 'trigger',
            default: 'false'
          },
          field: {
            name: t('set_hero_enable_name'),
            description: t('set_hero_enable_desc')
          },
          onChange: function () {
            if (heroBannerEnabled()) buildHeroBanner();
            else removeHeroBanner();
          }
        });

        Lampa.SettingsApi.addParam({
          component: HERO_SETTINGS_COMPONENT,
          param: {
            name: HERO_ALIGN_KEY,
            type: 'select',
            values: {
              top: t('val_hero_align_top'),
              center: t('val_hero_align_center'),
              bottom: t('val_hero_align_bottom')
            },
            default: 'top'
          },
          field: {
            name: t('set_hero_align_name'),
            description: t('set_hero_align_desc')
          },
          onChange: function () {
            syncHeroAttrs();
          }
        });

        Lampa.SettingsApi.addParam({
          component: HERO_SETTINGS_COMPONENT,
          param: {
            name: HERO_INDICATORS_KEY,
            type: 'trigger',
            default: 'false'
          },
          field: {
            name: t('set_hero_indicators_name'),
            description: t('set_hero_indicators_desc')
          },
          onChange: function () {
            var hero = document.querySelector('.agnative-hero');
            if (!hero) return;
            var indicators = hero.querySelector('.agnative-hero__indicators');
            if (indicators) buildHeroIndicators(indicators);
          }
        });

        Lampa.SettingsApi.addParam({
          component: HERO_SETTINGS_COMPONENT,
          param: {
            name: HERO_ANIMATION_KEY,
            type: 'trigger',
            default: 'true'
          },
          field: {
            name: t('set_hero_animation_name'),
            description: t('set_hero_animation_desc')
          },
          onChange: function () {
            syncHeroAttrs();
          }
        });

        var heroIntervalSec = t('val_sec_short');
        Lampa.SettingsApi.addParam({
          component: HERO_SETTINGS_COMPONENT,
          param: {
            name: HERO_INTERVAL_KEY,
            type: 'select',
            values: {
              '5': '5 ' + heroIntervalSec,
              '10': '10 ' + heroIntervalSec,
              '15': '15 ' + heroIntervalSec,
              '20': '20 ' + heroIntervalSec,
              '25': '25 ' + heroIntervalSec,
              '30': '30 ' + heroIntervalSec,
              '35': '35 ' + heroIntervalSec,
              '40': '40 ' + heroIntervalSec,
              '50': '50 ' + heroIntervalSec,
              '60': '60 ' + heroIntervalSec
            },
            default: '40'
          },
          field: {
            name: t('set_hero_interval_name'),
            description: t('set_hero_interval_desc')
          },
          onChange: function () {
            if (document.querySelector('.agnative-hero')) {
              startHeroRotation();
              applyHeroBgAnim();
            }
          }
        });

        Lampa.SettingsApi.addParam({
          component: HERO_SETTINGS_COMPONENT,
          param: {
            name: HERO_BG_ANIM_KEY,
            type: 'select',
            values: {
              'off':      t('val_off'),
              'pan-down': t('val_anim_pan_down'),
              'pan-up':   t('val_anim_pan_up'),
              'zoom-in':  t('val_anim_zoom_in'),
              'zoom-out': t('val_anim_zoom_out'),
              'drift':    t('val_anim_drift'),
              'breathe':  t('val_anim_breathe')
            },
            default: 'off'
          },
          field: {
            name: t('set_hero_bg_anim_name'),
            description: t('set_hero_bg_anim_desc')
          },
          onChange: function () {
            applyHeroBgAnim();
          }
        });

        Lampa.SettingsApi.addParam({
          component: HERO_SETTINGS_COMPONENT,
          param: {
            name: HERO_QUALITY_KEY,
            type: 'select',
            values: {
              w780: t('val_size_md'),
              w1280: t('val_size_lg'),
              original: t('val_size_xl')
            },
            default: 'w1280'
          },
          field: {
            name: t('set_hero_quality_name'),
            description: t('set_hero_quality_desc')
          },
          onChange: function () {
            if (heroCurrentItem) {
              var bg = document.querySelector('.agnative-hero__bg');
              if (bg) bg.src = '';
              renderHeroSlide(heroCurrentItem);
            }
          }
        });

        try {
          if (window.Lampa && Lampa.Storage) {
            var currentMode = Lampa.Storage.get(HERO_TRAILER_MODE_KEY, '');
            if (currentMode === 'video') {
              Lampa.Storage.set(HERO_TRAILER_MODE_KEY, 'mixed');
            } else if (currentMode !== 'posters' && currentMode !== 'mixed' && currentMode !== 'trailers') {
              var legacy = Lampa.Storage.get(HERO_TRAILER_KEY, 'true');
              var migrated = (legacy === false || legacy === 'false' || legacy === 'off') ? 'posters' : 'mixed';
              Lampa.Storage.set(HERO_TRAILER_MODE_KEY, migrated);
            }
          }
        } catch (e) { }

        Lampa.SettingsApi.addParam({
          component: HERO_SETTINGS_COMPONENT,
          param: {
            name: HERO_TRAILER_MODE_KEY,
            type: 'select',
            values: {
              posters:  t('val_trailer_mode_posters'),
              mixed:    t('val_trailer_mode_mixed'),
              trailers: t('val_trailer_mode_trailers')
            },
            default: 'mixed'
          },
          field: {
            name: t('set_hero_trailer_mode_name'),
            description: t('set_hero_trailer_mode_desc')
          },
          onChange: function () {
            updateHeroTrailerDelayVisibility();
            showReloadConfirm(function () {
              try { Lampa.Controller.toggle('settings_component'); } catch (e) { }
            });
          }
        });

        Lampa.SettingsApi.addParam({
          component: HERO_SETTINGS_COMPONENT,
          param: {
            name: HERO_TRAILER_QUALITY_KEY,
            type: 'select',
            values: {
              '480p':  '480p',
              '720p':  '720p',
              '1080p': '1080p'
            },
            default: '720p'
          },
          field: {
            name: t('set_hero_trailer_quality_name'),
            description: t('set_hero_trailer_quality_desc')
          },
          onChange: function () {
            showReloadConfirm(function () {
              try { Lampa.Controller.toggle('settings_component'); } catch (e) { }
            });
          }
        });

        var heroTrailerSec = t('val_sec_short');
        Lampa.SettingsApi.addParam({
          component: HERO_SETTINGS_COMPONENT,
          param: {
            name: HERO_TRAILER_DELAY_KEY,
            type: 'select',
            values: {
              '4': '4 ' + heroTrailerSec,
              '6': '6 ' + heroTrailerSec,
              '8': '8 ' + heroTrailerSec,
              '12': '12 ' + heroTrailerSec,
              '15': '15 ' + heroTrailerSec,
              '20': '20 ' + heroTrailerSec
            },
            default: '8'
          },
          field: {
            name: t('set_hero_trailer_delay_name'),
            description: t('set_hero_trailer_delay_desc')
          },
          onRender: function (item) {
            try { item.attr('data-agnative-hero-trailer-delay', '1'); } catch (e) { }
            if (getHeroTrailerMode() !== 'mixed') {
              try { item.hide(); } catch (e) { }
            }
          },
          onChange: function () {
            heroResetIdle();
          }
        });

        Lampa.SettingsApi.addParam({
          component: TOPNAV_SETTINGS_COMPONENT,
          param: { type: 'title' },
          field: { name: t('set_topnav_title') }
        });

        var posMax = 15;
        var posValues = { off: t('val_hide') };
        for (var pi = 1; pi <= posMax; pi++) posValues['p' + pi] = t('set_topnav_position') + ' ' + pi;

        getAvailableTopnavItems().forEach(function (item) {
          var stored = getStoredTopnavActions();
          var currentIdx = stored.indexOf(item.action);
          var currentDefault = currentIdx === -1 ? 'off' : ('p' + (currentIdx + 1));

          Lampa.SettingsApi.addParam({
            component: TOPNAV_SETTINGS_COMPONENT,
            param: {
              name: 'agnative_topnav_item_' + item.action,
              type: 'select',
              values: posValues,
              default: currentDefault
            },
            field: {
              name: item.label,
              description: t('set_topnav_item_desc') + item.action
            },
            onChange: function (value) {
              if (value === 'off') {
                setTopnavActionState(item.action, false);
                return;
              }
              var targetPos = parseInt(value.replace('p', ''), 10) - 1;
              if (isNaN(targetPos) || targetPos < 0) return;
              var current = getStoredTopnavActions().filter(function (a, i, arr) { return a && arr.indexOf(a) === i; });
              var oldIdx = current.indexOf(item.action);
              if (oldIdx !== -1) current.splice(oldIdx, 1);
              if (targetPos > current.length) targetPos = current.length;
              current.splice(targetPos, 0, item.action);
              setStoredTopnavActions(current);
            }
          });
        });

        Lampa.SettingsApi.addParam({
          component: SETTINGS_HIDE_COMPONENT,
          param: { type: 'title' },
          field: { name: t('set_settings_hide_title') }
        });

        var hiddenList = getHiddenSettingsSections();
        getSettingsSectionDefs().forEach(function (sec) {
          var isHidden = hiddenList.indexOf(sec.id) !== -1;
          Lampa.SettingsApi.addParam({
            component: SETTINGS_HIDE_COMPONENT,
            param: {
              name: 'agnative_settings_hide_' + sec.id,
              type: 'trigger',
              default: isHidden ? 'true' : 'false'
            },
            field: {
              name: sec.label,
              description: t('set_settings_hide_item_desc')
            },
            onChange: function (value) {
              var hide = value === true || value === 'true' || value === 'on';
              toggleSettingsSectionHidden(sec.id, hide);
              applyHiddenSettingsSectionsCSS();
            }
          });
        });
      } catch (e) { }
    }

    function applyHiddenSettingsSectionsCSS() {
      var styleId = 'appletv-agnative-settings-hide-style';
      var style = document.getElementById(styleId);
      if (!style) {
        style = document.createElement('style');
        style.id = styleId;
        (document.head || document.body || document.documentElement).appendChild(style);
      }
      var hidden = getHiddenSettingsSections();
      if (!hidden.length) { style.textContent = ''; return; }
      var rules = hidden.map(function (id) {
        var safe = String(id).replace(/[^a-zA-Z0-9_-]/g, '');
        return 'body.' + BODY_CLASS + ' .settings .settings-folder[data-component="' + safe + '"], ' +
               'body.' + BODY_CLASS + ' .settings .settings__item[data-component="' + safe + '"] { display:none !important; }';
      });
      style.textContent = rules.join('\n');
    }

    function bindRuntimeListeners() {
      if (!window.Lampa || !Lampa.Listener || !Lampa.Storage || !Lampa.Storage.listener) return;

      if (!activityListenerBound) {
        activityListenerBound = true;
        Lampa.Listener.follow('activity', function (e) {
          if (!pluginEnabled()) return;
          if (e.type === 'start' || e.type === 'activity') {
            if (perfModeDirty) {
              perfModeDirty = false;
              resetCardSwitches();
              setTimeout(function () { schedulePatch(); }, 80);
            }
            setTimeout(function () {
              try {
                var render = e.object && e.object.activity ? e.object.activity.render() : null;
                if (!render || !render.length) return;
                var body = render.find ? (render.find('.activity__body')[0] || render[0]) : render[0];
                if (!body) return;
                processCards(body);
              } catch (err) { }
            }, 500);
            schedulePatch();
            try {
              var comp = e.object && e.object.component;
              if (!isHeroComponent(comp)) {
                if (document.body) document.body.classList.remove('agnative-has-hero');
                removeHeroBanner();
              }
            } catch (err) { }
          }
        });
      }

      if (!fullListenerBound) {
        fullListenerBound = true;
        Lampa.Listener.follow('full', function (e) {
          if (!pluginEnabled()) return;
          if (e.type === 'complite') {
            try {
              var render = e.object.activity.render();
              if (render && render.length) processCards(render[0]);
            } catch (err) { }
          }
        });
      }

      if (!storageListenerBound) {
        storageListenerBound = true;
        Lampa.Storage.listener.follow('change', function (e) {
          if (e.name === ENABLE_KEY) {
            if (pluginEnabled()) {
              setTimeout(function () { startPlugin(); }, 50);
              setTimeout(function () { schedulePatch(); }, 120);
            } else {
              removePluginUi();
            }
            return;
          }

          if (e.name === GLARE_KEY || e.name === CARD_ANIM_KEY) {
            syncGlareClass();
            return;
          }

          if (e.name === CLOCK_SECONDS_KEY) {
            restartClock();
            return;
          }

          if (e.name === FONT_SIZE_KEY || e.name === CATEGORY_SIZE_KEY) {
            syncFontSize();
            return;
          }

          if (e.name === LOGO_LANG_KEY) {
            logoCache = {};
            titledBackdropCache = {};
            clearAll();
            setTimeout(function () { schedulePatch(); }, 80);
            return;
          }

          if (e.name === UI_LANG_KEY) {
            setTimeout(function () { schedulePatch(); }, 80);
            return;
          }

          if (e.name === BACKDROP_KEY || e.name === BADGE_KEY || e.name === RATING_KEY) {
            syncCardFlags();
            if (e.name === BACKDROP_KEY || (e.value && e.value !== 'off')) {
              resetCardSwitches();
              setTimeout(function () { schedulePatch(); }, 80);
            }
            return;
          }

          /* the same reactions the original AppleTV AgNative options run in their own onChange,
             so the poster options shown in «Interface» behave exactly like the original ones */
          if (e.name === CARD_IMAGE_MODE_KEY) {
            posterCache = {};
            logoCache = {};
            titledBackdropCache = {};
            clearAll();
            syncCardFlags();
            resetCardSwitches();
            setTimeout(function () { schedulePatch(); }, 80);
            return;
          }

          if (e.name === RATING_STYLE_KEY) {
            syncCardFlags();
            return;
          }

          if (e.name === CARD_SIZE_KEY) {
            syncCardSize();
            return;
          }

          if (e.name === OVERLAY_ALIGN_KEY) {
            syncOverlayAlign();
            return;
          }

          if (e.name === LOGO_SIZE_KEY) {
            syncLogoSize();
            return;
          }

          if (e.name === LOGO_TITLE_KEY) {
            logoCache = {};
            clearAll();
            resetCardSwitches();
            setTimeout(function () { schedulePatch(); }, 80);
            return;
          }

          if (e.name === POSTER_QUALITY_KEY) {
            posterCache = {};
            clearAll();
            resetCardSwitches();
            setTimeout(function () { schedulePatch(); }, 80);
            return;
          }

          if (e.name === CACHE_SIZE_KEY) {
            prune(getCacheMaxBytes());
            return;
          }

          if (e.name === PERF_MODE_KEY) {
            syncPerfMode();
            initGlareRuntime();
            perfModeDirty = true;
            return;
          }

          if (e.name === TOPNAV_ITEMS_KEY) {
            if (topnavSettingsOpen) return;
            setTimeout(function () { startPlugin(); }, 50);
            setTimeout(function () { schedulePatch(); }, 120);
            return;
          }

          if (e.name === 'lampac_theme' || e.name === 'lampac_interface_scene') {
            if (pluginEnabled()) {
              setTimeout(function () { startPlugin(); }, 50);
              setTimeout(function () { schedulePatch(); }, 120);
            } else {
              removePluginUi();
            }
          }
        });
      }
    }

    function isMobile() {
      return window.innerWidth < 768 || (window.innerWidth < 1024 && 'ontouchstart' in window);
    }

    // On mobile Lampa only renders rows visible in the initial viewport (~4).
    // Simulate a scroll-down so the IntersectionObserver triggers 2 extra rows,
    // then snap back to top — invisible to the user but forces 6 rows to render.
    function triggerExtraRowRender() {
      if (!isMobile()) return;
      var scroll = document.querySelector('.activity--active .scroll.scroll--mask.scroll--over') ||
                   document.querySelector('.activity--active .scroll');
      if (!scroll || scroll.scrollTop !== 0) return;
      var rowHeight = Math.round(window.innerHeight * 0.38); // ~height of 2 rows
      scroll.scrollTop = rowHeight * 2;
      setTimeout(function () {
        var s = document.querySelector('.activity--active .scroll.scroll--mask.scroll--over') ||
                document.querySelector('.activity--active .scroll');
        if (s && s.scrollTop > 0) s.scrollTop = 0;
      }, 120);
    }

    function escapeHtml(str) {
      var div = document.createElement('div');
      div.appendChild(document.createTextNode(str));
      return div.innerHTML;
    }

    function extractCardData(cardEl) {
      if (!cardEl) return null;
      try {
        if (cardEl.card_data) return cardEl.card_data;
      } catch (e) { }
      try {
        if (window.$) {
          var data = $(cardEl).data('card') || $(cardEl).data('json');
          if (data) return data;
        }
      } catch (e) { }
      return null;
    }

    function getGenreNames(item) {
      var names = [];
      if (!item) return names;
      var map = GENRE_MAP_LOCALIZED[getUiLang()] || GENRE_MAP_LOCALIZED.ru;
      if (item.genres && item.genres.length) {
        for (var i = 0; i < item.genres.length; i++) {
          if (item.genres[i] && item.genres[i].name) names.push(item.genres[i].name);
        }
      } else if (item.genre_ids && item.genre_ids.length) {
        for (var j = 0; j < item.genre_ids.length; j++) {
          if (map[item.genre_ids[j]]) names.push(map[item.genre_ids[j]]);
        }
      }
      return names;
    }

    function injectStyle() {
      if (!document.head && !document.body) return;
      var existing = document.getElementById(STYLE_ID);
      if (existing && styleSignature === STYLE_ID) return;

      var style = existing || document.createElement('style');
      style.id = STYLE_ID;
      var text = [
        'body.' + BODY_CLASS + ' .settings__content.layer--height {',
        '  background: rgba(28,30,34,.82) !important;',
        '  background-image: none !important;',
        '  box-shadow: inset 0 1px 0 rgba(255,255,255,.05), 0 18px 44px rgba(0,0,0,.28) !important;',
        '  border: 1px solid rgba(255,255,255,.05) !important;',
        '  filter: none !important;',
        '  backdrop-filter: blur(18px) saturate(132%) !important;',
        '  -webkit-backdrop-filter: blur(18px) saturate(132%) !important;',
        '}',
        'body.' + BODY_CLASS + ' .settings__body {',
        '  min-height: 0;',
        '}',
        'body.' + BODY_CLASS + ' .settings-param,',
        'body.' + BODY_CLASS + ' .settings-folder {',
        '  background: rgba(255,255,255,.05) !important;',
        '  border-radius: 1.05em !important;',
        '  box-shadow: inset 0 1px 0 rgba(255,255,255,.05) !important;',
        '  border: 1px solid rgba(255,255,255,.06) !important;',
        '  padding: .78em 1.1em !important;',
        '  margin: 0 0 .32em !important;',
        '  transition: background .18s ease, box-shadow .18s ease !important;',
        '}',
        'body.' + BODY_CLASS + ' .settings-param:last-child,',
        'body.' + BODY_CLASS + ' .settings-folder:last-child {',
        '  margin-bottom: 0 !important;',
        '}',
        'body.' + BODY_CLASS + ' .settings__body [data-parent] {',
        '  margin-bottom: .32em !important;',
        '}',
        'body.' + BODY_CLASS + ' .settings__body [data-parent]:last-child {',
        '  margin-bottom: 0 !important;',
        '}',
        'body.' + BODY_CLASS + ' .settings-param-title {',
        '  padding: .9em 1.1em .3em !important;',
        '  margin: 0 !important;',
        '  background: transparent !important;',
        '  border: 0 !important;',
        '  box-shadow: none !important;',
        '}',
        'body.' + BODY_CLASS + ' .settings-param-title > span {',
        '  font-size: .82em !important;',
        '  font-weight: 700 !important;',
        '  letter-spacing: .06em !important;',
        '  text-transform: uppercase !important;',
        '  color: rgba(255,255,255,.38) !important;',
        '}',
        'body.' + BODY_CLASS + ' .settings-param-text {',
        '  padding: .5em 1.1em !important;',
        '  font-size: .92em !important;',
        '  color: rgba(255,255,255,.55) !important;',
        '  line-height: 1.5 !important;',
        '}',
        'body.' + BODY_CLASS + ' .settings-param__name {',
        '  font-size: 1em !important;',
        '  font-weight: 600 !important;',
        '  color: rgba(255,255,255,.95) !important;',
        '  margin-bottom: .2em !important;',
        '  line-height: 1.3 !important;',
        '  position: relative !important; z-index: 1 !important;',
        '}',
        'body.' + BODY_CLASS + ' .settings-param__value {',
        '  font-size: .88em !important;',
        '  color: rgba(255,255,255,.52) !important;',
        '  line-height: 1.25 !important;',
        '  position: relative !important; z-index: 1 !important;',
        '}',
        'body.' + BODY_CLASS + ' .settings-param--button .settings-param__name {',
        '  margin-bottom: 0 !important;',
        '}',
        'body.' + BODY_CLASS + ' .settings-param__descr {',
        '  font-size: .82em !important;',
        '  color: rgba(255,255,255,.38) !important;',
        '  opacity: 1 !important;',
        '  margin-top: .55em !important;',
        '  line-height: 1.45 !important;',
        '  position: relative !important; z-index: 1 !important;',
        '}',
        'body.' + BODY_CLASS + ' .settings-param__label {',
        '  font-size: .75em !important;',
        '  background: rgba(255,255,255,.92) !important;',
        '  color: #1a1c20 !important;',
        '  border-radius: .4em !important;',
        '  padding: .15em .55em !important;',
        '}',
        'body.' + BODY_CLASS + ' .settings-param__status {',
        '  left: 95% !important;',
        '  top: 15% !important;',
        '  transform: none !important;',
        '}',
        'body.' + BODY_CLASS + ' .settings-folder {',
        '  display: flex !important;',
        '  align-items: center !important;',
        '}',
        'body.' + BODY_CLASS + ' .settings-folder__icon {',
        '  flex-shrink: 0 !important;',
        '  margin-right: .85em !important;',
        '  width: 1.7em !important;',
        '  height: 1.7em !important;',
        '  display: flex !important;',
        '  align-items: center !important;',
        '  justify-content: center !important;',
        '  color: rgba(255,255,255,.75) !important;',
        '  position: relative !important; z-index: 1 !important;',
        '}',
        'body.' + BODY_CLASS + ' .settings-folder__icon > * {',
        '  width: 1.5em !important;',
        '  height: 1.5em !important;',
        '}',
        'body.' + BODY_CLASS + ' .settings-folder__name {',
        '  font-size: 1em !important;',
        '  font-weight: 600 !important;',
        '  color: rgba(255,255,255,.95) !important;',
        '  line-height: 1.3 !important;',
        '  position: relative !important; z-index: 1 !important;',
        '}',
        'body.' + BODY_CLASS + ' .settings-folder__descr {',
        '  font-size: .82em !important;',
        '  color: rgba(255,255,255,.42) !important;',
        '  margin-top: .18em !important;',
        '  line-height: 1.35 !important;',
        '  position: relative !important; z-index: 1 !important;',
        '}',
        'body.' + BODY_CLASS + ' .settings-param.focus,',
        'body.' + BODY_CLASS + ' .settings-folder.focus,',
        'body.' + BODY_CLASS + ' .settings-param.hover,',
        'body.' + BODY_CLASS + ' .settings-folder.hover {',
        '  background: rgba(255,255,255,.12) !important;',
        '  box-shadow: inset 0 1px 0 rgba(255,255,255,.10), 0 0 0 1px rgba(255,255,255,.10) !important;',
        '  border-color: rgba(255,255,255,.14) !important;',
        '}',
        'body.' + BODY_CLASS + ' .settings-param.focus .settings-param__value {',
        '  color: rgba(255,255,255,.72) !important;',
        '}',
        'body.' + BODY_CLASS + ' .settings-folder.focus::before,',
        'body.' + BODY_CLASS + ' .settings-folder.focus::after,',
        'body.' + BODY_CLASS + ' .settings-param.focus::before,',
        'body.' + BODY_CLASS + ' .settings-param.focus::after {',
        '  display: none !important;',
        '  content: none !important;',
        '}',
        'body.' + BODY_CLASS + ' .selectbox-item {',
        '  border-radius: 1em !important;',
        '}',
        'body.' + BODY_CLASS + ' .selectbox-item__title,',
        'body.' + BODY_CLASS + ' .selectbox-item__subtitle {',
        '  position: relative !important;',
        '  z-index: 1 !important;',
        '}',
        'body.' + BODY_CLASS + ' .selectbox-item .shots-view-button__count {',
        '  position: static !important;',
        '  top: auto !important;',
        '  left: auto !important;',
        '  right: auto !important;',
        '  bottom: auto !important;',
        '  display: inline-block !important;',
        '  vertical-align: baseline !important;',
        '  margin-left: .5em !important;',
        '  background: rgba(255,255,255,.18) !important;',
        '  color: #fff !important;',
        '  font-size: .78em !important;',
        '  font-weight: 700 !important;',
        '  line-height: 1.2 !important;',
        '  padding: .1em .55em !important;',
        '  border-radius: 1em !important;',
        '  min-width: 1.4em !important;',
        '  text-align: center !important;',
        '}',
        'body.' + BODY_CLASS + ' .selectbox-item.focus .shots-view-button__count,',
        'body.' + BODY_CLASS + ' .selectbox-item.hover .shots-view-button__count {',
        '  background: rgba(255,255,255,.28) !important;',
        '  color: #fff !important;',
        '}',
        'body.' + BODY_CLASS + ' .selectbox-item.focus,',
        'body.' + BODY_CLASS + ' .selectbox-item.hover {',
        '  background: rgba(255,255,255,.14) !important;',
        '  box-shadow: inset 0 1px 0 rgba(255,255,255,.10), 0 0 0 1px rgba(255,255,255,.09) !important;',
        '  border-color: rgba(255,255,255,.12) !important;',
        '}',
        'body.' + BODY_CLASS + ' .selectbox-item.focus::before,',
        'body.' + BODY_CLASS + ' .selectbox-item.focus::after {',
        '  display: none !important;',
        '  content: none !important;',
        '}',
        'body.' + BODY_CLASS + '[' + RATING_ATTR + '="off"] .settings-param[data-name="' + RATING_STYLE_KEY + '"] { display: none !important; }',
        'body.' + BODY_CLASS + ' .settings-icon-holder,',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .settings__content.layer--height,',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .selectbox__content.layer--height,',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .settings__content.layer--height { background: rgba(28,30,34,.96) !important; }',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .selectbox__content.layer--height { background: rgba(26,29,34,.97) !important; }',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .settings__content.layer--height { background: rgb(22,24,30) !important; box-shadow: 0 4px 12px rgba(0,0,0,.4) !important; }',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .selectbox__content.layer--height { background: rgb(22,24,30) !important; box-shadow: 0 4px 12px rgba(0,0,0,.4) !important; }',
        'body.' + BODY_CLASS + ' .agnative-leftdock {',
        '  position: fixed !important;',
        '  left: 1em !important;',
        '  top: 50% !important;',
        '  transform: translateX(-130%) translateY(-50%) !important;',
        '  z-index: 25 !important;',
        '  width: max-content !important;',
        '  max-width: 16em !important;',
        '  max-height: 80vh !important;',
        '  overflow-y: auto !important;',
        '  display: inline-flex !important;',
        '  flex-direction: column !important;',
        '  padding: .32em !important;',
        '  border-radius: 1.35em !important;',
        '  background: rgba(22,24,30,.42) !important;',
        '  border: 1px solid rgba(255,255,255,.10) !important;',
        '  box-shadow: inset 0 1px 0 rgba(255,255,255,.10), 0 12px 32px rgba(0,0,0,.28) !important;',
        '  backdrop-filter: blur(22px) saturate(140%) !important;',
        '  -webkit-backdrop-filter: blur(22px) saturate(140%) !important;',
        '  font-size: calc(clamp(0.92rem, 0.5rem + 1.4vmin, 1.7rem) * var(--agnative-scale, 1)) !important;',
        '  opacity: 0 !important;',
        '  visibility: hidden !important;',
        '  pointer-events: none !important;',
        '  transition: transform .28s cubic-bezier(.22,.61,.36,1), opacity .2s ease, visibility 0s linear .28s !important;',
        '}',
        // closed panels must not paint at all (iOS draws their blur and shadow as a dark band on the left edge)
        'body.' + BODY_CLASS + ' .agnative-leftdock:not(.is-visible) { box-shadow: none !important; backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }',
        'body.' + BODY_CLASS + ' .wrap__left--hidden, body.' + BODY_CLASS + ' .wrap__left--hidden .menu { box-shadow: none !important; backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }',
        'body.' + BODY_CLASS + ' .agnative-leftdock.is-visible {',
        '  transform: translateX(0) translateY(-50%) !important;',
        '  opacity: 1 !important;',
        '  visibility: visible !important;',
        '  pointer-events: auto !important;',
        '  transition-delay: 0s !important;',
        '}',
        'body.' + BODY_CLASS + ' .agnative-leftdock__inner { display: flex; flex-direction: column; gap: .12em; }',
        'body.' + BODY_CLASS + ' .agnative-leftdock__case { display: flex; flex-direction: column; gap: .04em; }',
        'body.' + BODY_CLASS + ' .agnative-leftdock__split { height: 1px; margin: .3em .4em; background: rgba(255,255,255,.10); }',
        'body.' + BODY_CLASS + ' .agnative-leftdock__item.selector {',
        '  appearance: none; -webkit-appearance: none; border: 0; background: none;',
        '  color: rgba(255,255,255,.92);',
        '  min-height: 2.6em;',
        '  display: flex; align-items: center; gap: .35em;',
        '  padding: .4em .9em;',
        '  border-radius: 999px;',
        '  font-size: .92em; font-weight: 700; line-height: 1.1; white-space: nowrap;',
        '  transition: background .2s ease, transform .2s ease, box-shadow .2s ease;',
        '  cursor: pointer;',
        '}',
        'body.' + BODY_CLASS + ' .agnative-leftdock__item.is-active,',
        'body.' + BODY_CLASS + ' .agnative-leftdock__item.hover,',
        'body.' + BODY_CLASS + ' .agnative-leftdock__item.focus {',
        '  background: rgba(255,255,255,.16) !important;',
        '  box-shadow: inset 0 1px 0 rgba(255,255,255,.14) !important;',
        '  transform: translateX(.04em) !important;',
        '}',
        'body.' + BODY_CLASS + ' .agnative-leftdock__item .menu__ico { width: 1.5em; height: 1.5em; min-width: 1.5em; display: inline-flex; align-items: center; justify-content: center; flex: 0 0 auto; margin-right: .3em !important; color: currentColor; }',
        'body.' + BODY_CLASS + ' .agnative-leftdock__item .menu__ico svg { width: 1.5em; height: 1.5em; color: currentColor; }',
        'body.' + BODY_CLASS + ' .agnative-leftdock__item .menu__text { display: inline-block; flex: 1 1 auto; }',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .agnative-leftdock {',
        '  backdrop-filter: none !important;',
        '  -webkit-backdrop-filter: none !important;',
        '  background: rgba(22,24,30,.94) !important;',
        '  box-shadow: 0 4px 12px rgba(0,0,0,.4) !important;',
        '}',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .agnative-leftdock {',
        '  backdrop-filter: none !important;',
        '  -webkit-backdrop-filter: none !important;',
        '  background: rgb(22,24,30) !important;',
        '  box-shadow: 0 4px 12px rgba(0,0,0,.4) !important;',
        '}',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .agnative-leftdock {',
        '  transition: opacity .15s ease !important;',
        '}',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .agnative-leftdock {',
        '  transition: none !important;',
        '  transform: translateX(-130%) translateY(-50%) !important;',
        '}',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .agnative-leftdock.is-visible {',
        '  transform: translateX(0) translateY(-50%) !important;',
        '}',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .agnative-leftdock__item.selector,',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .agnative-leftdock__item.selector {',
        '  transition: background .12s ease !important;',
        '}',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .agnative-leftdock__item.selector {',
        '  transition: none !important;',
        '}',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .agnative-leftdock__item.is-active,',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .agnative-leftdock__item.hover,',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .agnative-leftdock__item.focus,',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .agnative-leftdock__item.is-active,',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .agnative-leftdock__item.hover,',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .agnative-leftdock__item.focus {',
        '  transform: none !important;',
        '  box-shadow: 0 0 0 2px rgba(86,141,255,.92) !important;',
        '}',
        'body.' + BODY_CLASS + ' .settings {',
        '  position: fixed !important;',
        '  top: 0 !important;',
        '  right: 0 !important;',
        '  bottom: 0 !important;',
        '  left: 0 !important;',
        '  width: 100% !important;',
        '  height: 100% !important;',
        '  max-width: none !important;',
        '  max-height: none !important;',
        '  margin: 0 !important;',
        '  padding: 0 !important;',
        '  background: transparent !important;',
        '  z-index: 30 !important;',
        '  pointer-events: none !important;',
        '  font-size: calc(clamp(0.62rem, 0.34rem + 1.45vmin, 2.05rem) * var(--agnative-scale, 1)) !important;',
        '}',
        'body.' + BODY_CLASS + ' .settings__layer {',
        '  position: absolute !important;',
        '  top: 0 !important; right: 0 !important; bottom: 0 !important; left: 0 !important;',
        '  background: rgba(0,0,0,.28) !important;',
        '  pointer-events: auto !important;',
        '  z-index: 1 !important;',
        '  cursor: pointer !important;',
        '}',
        'body.' + BODY_CLASS + ' .settings__content,',
        'body.' + BODY_CLASS + ' .settings__content.layer--height {',
        '  position: absolute !important;',
        '  top: 5vh !important;',
        '  bottom: 5vh !important;',
        '  right: 1em !important;',
        '  left: auto !important;',
        '  width: min(32em, 42vw) !important;',
        '  min-width: 18em !important;',
        '  max-width: calc(100vw - 2em) !important;',
        '  height: auto !important;',
        '  max-height: none !important;',
        '  margin: 0 !important;',
        '  padding: 1.1em 1em .9em !important;',
        '  border-radius: 1.35em !important;',
        '  background: rgba(22,24,30,.42) !important;',
        '  background-image: none !important;',
        '  box-shadow: inset 0 1px 0 rgba(255,255,255,.10), 0 12px 32px rgba(0,0,0,.28) !important;',
        '  border: 1px solid rgba(255,255,255,.10) !important;',
        '  filter: none !important;',
        '  backdrop-filter: blur(22px) saturate(140%) !important;',
        '  -webkit-backdrop-filter: blur(22px) saturate(140%) !important;',
        '  pointer-events: auto !important;',
        '  z-index: 2 !important;',
        '  transform: translateX(120%) !important;',
        '  opacity: 0 !important;',
        '  transition: transform .28s cubic-bezier(.22,.61,.36,1), opacity .2s ease !important;',
        '  display: flex !important;',
        '  flex-direction: column !important;',
        '}',
        'body.' + BODY_CLASS + '.settings--open .settings__content,',
        'body.' + BODY_CLASS + '.settings--open .settings__content.layer--height {',
        '  transform: translateX(0) !important;',
        '  opacity: 1 !important;',
        '}',
        'body.' + BODY_CLASS + ' .settings__body {',
        '  flex: 1 1 auto !important;',
        '  min-height: 0 !important;',
        '  height: auto !important;',
        '  max-height: none !important;',
        '  overflow-y: auto !important;',
        '  padding-right: .15em !important;',
        '  padding-top: .35em !important;',
        '  padding-bottom: .35em !important;',
        '  -webkit-mask-image: linear-gradient(to bottom, transparent 0, #000 1.6em, #000 calc(100% - 1.6em), transparent 100%) !important;',
        '  mask-image: linear-gradient(to bottom, transparent 0, #000 1.6em, #000 calc(100% - 1.6em), transparent 100%) !important;',
        '}',
        'body.' + BODY_CLASS + ' .settings__title,',
        'body.' + BODY_CLASS + ' .settings__head {',
        '  flex: 0 0 auto !important;',
        '  margin-bottom: .6em !important;',
        '}',
        'body.' + BODY_CLASS + '.settings--open .settings__layer { animation: agnativeSettingsLayerIn .25s ease both; }',
        'body.' + BODY_CLASS + ' .settings-input {',
        '  position: fixed !important;',
        '  top: 0 !important; left: 0 !important; right: 0 !important; bottom: 0 !important;',
        '  display: flex !important;',
        '  z-index: 50 !important;',
        '  background: transparent !important;',
        '  backdrop-filter: none !important;',
        '  -webkit-backdrop-filter: none !important;',
        '  font-size: calc(clamp(0.62rem, 0.34rem + 1.45vmin, 2.05rem) * var(--agnative-scale, 1)) !important;',
        '}',
        'body.' + BODY_CLASS + ' .settings-input__content,',
        'body.' + BODY_CLASS + ' .settings-input__content.layer--height {',
        '  width: 100% !important;',
        '  flex-shrink: 0 !important;',
        '  display: flex !important;',
        '  flex-direction: column !important;',
        '  justify-content: center !important;',
        '  padding: 1.5em !important;',
        '  box-sizing: border-box !important;',
        '  background: rgba(22,24,30,.92) !important;',
        '  background-image: none !important;',
        '  backdrop-filter: blur(24px) saturate(140%) !important;',
        '  -webkit-backdrop-filter: blur(24px) saturate(140%) !important;',
        '  filter: none !important;',
        '  border: 0 !important;',
        '  border-radius: 0 !important;',
        '  box-shadow: none !important;',
        '}',
        'body.' + BODY_CLASS + ' .settings-input__title {',
        '  font-size: 2.2em !important;',
        '  font-weight: 300 !important;',
        '  margin-bottom: 0.7em !important;',
        '  color: rgba(255,255,255,.96) !important;',
        '}',
        'body.' + BODY_CLASS + ' .settings-input__input {',
        '  font-size: 2.1em !important;',
        '  margin-bottom: 1em !important;',
        '  min-height: 2.3em !important;',
        '  border-bottom: 2px solid rgba(255,255,255,.08) !important;',
        '  padding: 0.6em 0 !important;',
        '  color: rgba(255,255,255,.95) !important;',
        '}',
        'body.' + BODY_CLASS + ' .settings-input__links {',
        '  margin-top: 1em !important;',
        '  background: rgba(221,221,221,.06) !important;',
        '  border-radius: 10em !important;',
        '  padding: 0.7em 1em !important;',
        '  font-size: 1.2em !important;',
        '  text-align: center !important;',
        '  color: rgba(255,255,255,.65) !important;',
        '}',
        'body.' + BODY_CLASS + ' .settings-input--free {',
        '  background: rgba(22,24,30,.94) !important;',
        '  backdrop-filter: blur(20px) saturate(140%) !important;',
        '  -webkit-backdrop-filter: blur(20px) saturate(140%) !important;',
        '}',
        'body.' + BODY_CLASS + ' .settings-input--free .settings-input__content,',
        'body.' + BODY_CLASS + ' .settings-input--free .settings-input__content.layer--height {',
        '  margin: 0 auto !important;',
        '  background: transparent !important;',
        '  box-shadow: none !important;',
        '  border: 0 !important;',
        '  backdrop-filter: none !important;',
        '  -webkit-backdrop-filter: none !important;',
        '}',
        'body.' + BODY_CLASS + ' .settings-input--focus .settings-input__content,',
        'body.' + BODY_CLASS + ' .settings-input--align-top .settings-input__content { justify-content: flex-start !important; }',
        'body.' + BODY_CLASS + ' .settings-input--align-center .settings-input__content { justify-content: center !important; }',
        'body.' + BODY_CLASS + ' .settings-input--align-bottom .settings-input__content { justify-content: flex-end !important; }',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .settings-input__content,',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .settings-input__content,',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .settings-input__content.layer--height,',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .settings-input__content.layer--height {',
        '  backdrop-filter: none !important;',
        '  -webkit-backdrop-filter: none !important;',
        '  background: rgba(22,24,30,.99) !important;',
        '}',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .settings-input--free,',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .settings-input--free {',
        '  backdrop-filter: none !important;',
        '  -webkit-backdrop-filter: none !important;',
        '  background: rgba(22,24,30,.99) !important;',
        '}',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .settings__content,',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .settings__content.layer--height {',
        '  transition: transform .15s ease, opacity .15s ease !important;',
        '  backdrop-filter: none !important;',
        '  -webkit-backdrop-filter: none !important;',
        '  background: rgba(22,24,30,.94) !important;',
        '  box-shadow: 0 4px 12px rgba(0,0,0,.4) !important;',
        '}',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .settings__content,',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .settings__content.layer--height {',
        '  transition: none !important;',
        '  backdrop-filter: none !important;',
        '  -webkit-backdrop-filter: none !important;',
        '  background: rgb(22,24,30) !important;',
        '  box-shadow: 0 4px 12px rgba(0,0,0,.4) !important;',
        '}',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"].settings--open .settings__layer { animation: none !important; }',
        'body.' + BODY_CLASS + ' .selectbox {',
        '  display: none !important;',
        '  position: fixed !important;',
        '  top: 0 !important; right: 0 !important; bottom: 0 !important; left: 0 !important;',
        '  width: 100% !important; height: 100% !important;',
        '  max-width: none !important; max-height: none !important;',
        '  margin: 0 !important; padding: 0 !important;',
        '  background: transparent !important;',
        '  z-index: 55 !important;',
        '  pointer-events: none !important;',
        '  font-size: calc(clamp(0.62rem, 0.34rem + 1.45vmin, 2.05rem) * var(--agnative-scale, 1)) !important;',
        '}',
        'body.' + BODY_CLASS + ' .selectbox.animate {',
        '  display: block !important;',
        '}',
        'body.' + BODY_CLASS + ' .selectbox__layer {',
        '  position: absolute !important;',
        '  top: 0 !important; right: 0 !important; bottom: 0 !important; left: 0 !important;',
        '  background: rgba(0,0,0,.42) !important;',
        '  pointer-events: auto !important;',
        '  z-index: 1 !important;',
        '  cursor: pointer !important;',
        '}',
        'body.' + BODY_CLASS + ' .selectbox.animate .selectbox__layer {',
        '  animation: agnativeSelectboxLayerIn .25s ease both;',
        '}',
        '@keyframes agnativeSelectboxLayerIn { from { opacity: 0; } to { opacity: 1; } }',
        'body.' + BODY_CLASS + ' .selectbox__content,',
        'body.' + BODY_CLASS + ' .selectbox__content.layer--height {',
        '  position: absolute !important;',
        '  top: 5vh !important;',
        '  bottom: 5vh !important;',
        '  right: 1em !important;',
        '  left: auto !important;',
        '  width: min(32em, 42vw) !important;',
        '  min-width: 18em !important;',
        '  max-width: calc(100vw - 2em) !important;',
        '  height: auto !important;',
        '  max-height: none !important;',
        '  margin: 0 !important;',
        '  padding: 1.1em 1em .9em !important;',
        '  border-radius: 1.35em !important;',
        '  background: rgba(22,24,30,.42) !important;',
        '  background-image: none !important;',
        '  box-shadow: inset 0 1px 0 rgba(255,255,255,.10), 0 18px 44px rgba(0,0,0,.34) !important;',
        '  border: 1px solid rgba(255,255,255,.10) !important;',
        '  filter: none !important;',
        '  backdrop-filter: blur(22px) saturate(140%) !important;',
        '  -webkit-backdrop-filter: blur(22px) saturate(140%) !important;',
        '  pointer-events: auto !important;',
        '  z-index: 2 !important;',
        '  display: flex !important;',
        '  flex-direction: column !important;',
        '}',
        'body.' + BODY_CLASS + ' .selectbox.animate .selectbox__content,',
        'body.' + BODY_CLASS + ' .selectbox.animate .selectbox__content.layer--height {',
        '  animation: agnativeSelectboxIn .28s cubic-bezier(.22,.61,.36,1) both;',
        '}',
        '@keyframes agnativeSelectboxIn {',
        '  from { opacity: 0; transform: translateX(120%); }',
        '  to   { opacity: 1; transform: translateX(0); }',
        '}',
        'body.' + BODY_CLASS + ' .selectbox__head {',
        '  flex: 0 0 auto !important;',
        '  margin: 0 0 .6em !important;',
        '  padding: 0 .2em !important;',
        '}',
        'body.' + BODY_CLASS + ' .selectbox__title {',
        '  font-size: 1.05em !important;',
        '  font-weight: 700 !important;',
        '  letter-spacing: .01em !important;',
        '  color: rgba(255,255,255,.96) !important;',
        '  text-align: center !important;',
        '  margin: 0 !important;',
        '  padding: 0 !important;',
        '}',
        'body.' + BODY_CLASS + ' .selectbox__body,',
        'body.' + BODY_CLASS + ' .selectbox__body.layer--wheight {',
        '  flex: 1 1 auto !important;',
        '  min-height: 0 !important;',
        '  height: auto !important;',
        '  max-height: none !important;',
        '  overflow-y: auto !important;',
        '  -webkit-mask-image: linear-gradient(to bottom, transparent 0, #000 1.6em, #000 calc(100% - 1.6em), transparent 100%) !important;',
        '  mask-image: linear-gradient(to bottom, transparent 0, #000 1.6em, #000 calc(100% - 1.6em), transparent 100%) !important;',
        '  padding: .35em .15em !important;',
        '}',
        'body.' + BODY_CLASS + ' .selectbox-item.selector {',
        '  background: rgba(255,255,255,.04) !important;',
        '  border: 1px solid rgba(255,255,255,.06) !important;',
        '  border-radius: 1em !important;',
        '  padding: .75em 1em !important;',
        '  margin: 0 0 .35em !important;',
        '  color: rgba(255,255,255,.92) !important;',
        '  transition: background .2s ease, transform .2s ease, box-shadow .2s ease !important;',
        '  cursor: pointer !important;',
        '}',
        'body.' + BODY_CLASS + ' .selectbox-item.selector:last-child { margin-bottom: 0 !important; }',
        'body.' + BODY_CLASS + ' .selectbox-item.focus,',
        'body.' + BODY_CLASS + ' .selectbox-item.hover {',
        '  background: rgba(255,255,255,.14) !important;',
        '  box-shadow: inset 0 1px 0 rgba(255,255,255,.12), 0 0 0 1px rgba(255,255,255,.09) !important;',
        '  transform: translateY(-.02em) !important;',
        '}',
        'body.' + BODY_CLASS + ' .selectbox-item.selected {',
        '  background: rgba(255,255,255,.10) !important;',
        '  border-color: rgba(255,255,255,.22) !important;',
        '  box-shadow: inset 0 1px 0 rgba(255,255,255,.08) !important;',
        '}',
        'body.' + BODY_CLASS + ' .selectbox-item.selected.focus,',
        'body.' + BODY_CLASS + ' .selectbox-item.selected.hover {',
        '  background: rgba(255,255,255,.20) !important;',
        '  border-color: rgba(255,255,255,.35) !important;',
        '  box-shadow: inset 0 1px 0 rgba(255,255,255,.16), 0 0 0 1px rgba(255,255,255,.14) !important;',
        '}',
        'body.' + BODY_CLASS + ' .selectbox-item__title {',
        '  font-size: .98em !important;',
        '  font-weight: 600 !important;',
        '  line-height: 1.25 !important;',
        '  color: inherit !important;',
        '  flex: 1 1 auto !important;',
        '}',
        'body.' + BODY_CLASS + ' .selectbox-item--checkbox {',
        '  padding-right: 3.2em !important;',
        '}',
        'body.' + BODY_CLASS + ' .selectbox-item__checkbox {',
        '  position: absolute !important;',
        '  top: 50% !important;',
        '  right: .9em !important;',
        '  transform: translateY(-50%) !important;',
        '  width: 1.1em !important;',
        '  height: 1.1em !important;',
        '  border-radius: .28em !important;',
        '  border: 2px solid rgba(255,255,255,.28) !important;',
        '  background: transparent !important;',
        '  transition: border-color .15s ease, background .15s ease !important;',
        '}',
        'body.' + BODY_CLASS + ' .selectbox-item.selected .selectbox-item__checkbox {',
        '  border-color: rgba(255,255,255,.75) !important;',
        '  background: rgba(255,255,255,.18) !important;',
        '}',
        'body.' + BODY_CLASS + ' .selectbox-item.selected .selectbox-item__checkbox::after {',
        '  content: "" !important;',
        '  position: absolute !important;',
        '  left: .22em !important; top: .04em !important;',
        '  width: .35em !important; height: .6em !important;',
        '  border: 2px solid rgba(255,255,255,.92) !important;',
        '  border-top: none !important; border-left: none !important;',
        '  transform: rotate(44deg) !important;',
        '}',
        'body.' + BODY_CLASS + ' .selectbox-item.selected:not(.nomark):not(.selectbox-item--checkbox)::after,',
        'body.' + BODY_CLASS + ' .selectbox-item.picked:not(.selectbox-item--checkbox)::after {',
        '  content: "◉" !important;',
        '  display: block !important;',
        '  width: auto !important;',
        '  height: fit-content !important;',
        '  border: none !important;',
        '  position: absolute !important;',
        '  top: 0 !important;',
        '  bottom: 0 !important;',
        '  right: 1em !important;',
        '  margin: auto 0 !important;',
        '  transform: none !important;',
        '  font-size: 1.1em !important;',
        '  font-weight: 700 !important;',
        '  color: rgba(255,255,255,.82) !important;',
        '  line-height: 1 !important;',
        '  z-index: 2 !important;',
        '}',
        'body.' + BODY_CLASS + ' .selectbox-item.selected:not(.nomark):not(.selectbox-item--checkbox),',
        'body.' + BODY_CLASS + ' .selectbox-item.picked:not(.selectbox-item--checkbox) {',
        '  padding-right: 2.8em !important;',
        '}',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .selectbox__content,',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .selectbox__content.layer--height,',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .selectbox__content,',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .selectbox__content.layer--height {',
        '  backdrop-filter: none !important;',
        '  -webkit-backdrop-filter: none !important;',
        '  background: rgba(22,24,30,.96) !important;',
        '  box-shadow: 0 8px 24px rgba(0,0,0,.45) !important;',
        '  animation: none !important;',
        '}',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"].selectbox--open .selectbox__content,',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"].selectbox--open .selectbox__content.layer--height,',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"].selectbox--open .selectbox__content,',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"].selectbox--open .selectbox__content.layer--height {',
        '  transform: translate3d(0, 0, 0) !important;',
        '}',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .selectbox__layer { animation: none !important; }',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .selectbox-item.selector { transition: none !important; }',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .selectbox-item.focus,',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .selectbox-item.hover { transform: none !important; outline: 2px solid rgba(86,141,255,.92) !important; outline-offset: -2px !important; box-shadow: none !important; }',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .settings-param.focus,',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .settings-param.hover,',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .settings-folder.focus,',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .settings-folder.hover { outline: 2px solid rgba(86,141,255,.92) !important; outline-offset: -2px !important; box-shadow: none !important; transform: none !important; }',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .selectbox-item__checkbox { transition: none !important; }',
        '@media (max-width: 480px) {',
        '  body.' + BODY_CLASS + ' .settings__content,',
        '  body.' + BODY_CLASS + ' .settings__content.layer--height {',
        '    width: 100% !important;',
        '    max-width: 100% !important;',
        '    left: 0 !important;',
        '    right: 0 !important;',
        '    top: unset !important;',
        '    bottom: 0 !important;',
        '    height: auto !important;',
        '    max-height: 92vh !important;',
        '    border-radius: 1.8em 1.8em 0 0 !important;',
        '    transform: translate3d(0, 100%, 0) !important;',
        '    transition: none !important;',
        '    opacity: 1 !important;',
        '  }',
        '  body.' + BODY_CLASS + '.settings--open .settings__content,',
        '  body.' + BODY_CLASS + '.settings--open .settings__content.layer--height {',
        '    transform: translate3d(0, 0, 0) !important;',
        '  }',
        '  body.' + BODY_CLASS + ' .selectbox__content,',
        '  body.' + BODY_CLASS + ' .selectbox__content.layer--height {',
        '    width: 100% !important;',
        '    max-width: 100% !important;',
        '    left: 0 !important;',
        '    right: 0 !important;',
        '    top: unset !important;',
        '    bottom: 0 !important;',
        '    height: auto !important;',
        '    max-height: 92vh !important;',
        '    border-radius: 1.8em 1.8em 0 0 !important;',
        '    transform: translate3d(0, 100%, 0) !important;',
        '    animation: none !important;',
        '  }',
        '  body.selectbox--open body.' + BODY_CLASS + ' .selectbox__content,',
        '  body.' + BODY_CLASS + ' .selectbox.animate .selectbox__content,',
        '  body.' + BODY_CLASS + ' .selectbox.animate .selectbox__content.layer--height {',
        '    transform: translate3d(0, 0, 0) !important;',
        '    animation: none !important;',
        '  }',
        '  body.' + BODY_CLASS + ' .settings__body { font-size: 1.1em !important; }',
        '}',

        /* ── Explorer (online / torrent source picker) ── */
        // Main layout — hide left info panel, center the files list in a tidy zone
        'body.' + BODY_CLASS + ' .explorer.layer--width { background:transparent !important; box-shadow:none !important; display:block !important; }',
        'body.' + BODY_CLASS + ' .explorer__left, body.' + BODY_CLASS + ' .explorer__card { display:none !important; }',
        'body.' + BODY_CLASS + ' .explorer__files { width:100% !important; max-width:78em !important; margin:0 auto !important; padding:0 1.5em !important; }',
        'body.' + BODY_CLASS + ' .explorer__files-head { padding:4.1em 0 .8em !important; }',
        'body.' + BODY_CLASS + ' .explorer__files-head .torrent-filter { display:flex !important; justify-content:center !important; align-items:center !important; gap:.55em !important; flex-wrap:wrap !important; }',

        // Filter / search buttons
        'body.' + BODY_CLASS + ' .explorer__files .torrent-filter .simple-button { background:rgba(255,255,255,.08) !important; border:1px solid rgba(255,255,255,.13) !important; border-radius:999px !important; padding:.42em 1.15em !important; color:rgba(255,255,255,.88) !important; font-size:.88em !important; font-weight:600 !important; line-height:1.2 !important; transition:background .18s ease, box-shadow .18s ease, transform .18s ease !important; box-shadow:inset 0 1px 0 rgba(255,255,255,.08) !important; margin:0 !important; height:auto !important; }',
        // Source / Filter chips: label and the grey value badge on ONE line (alignment only, sizes stay as they are)
        'body.' + BODY_CLASS + ' .explorer__files .torrent-filter .simple-button--filter { display:inline-flex !important; flex-direction:row !important; align-items:center !important; flex-wrap:nowrap !important; white-space:nowrap !important; }',
        'body.' + BODY_CLASS + ' .explorer__files .torrent-filter .simple-button--filter > span { margin:0 !important; flex-shrink:0 !important; }',
        'body.' + BODY_CLASS + ' .explorer__files .torrent-filter .simple-button--filter > div { margin:0 0 0 .6em !important; }',
        'body.' + BODY_CLASS + ' .explorer__files .torrent-filter .simple-button.focus, body.' + BODY_CLASS + ' .explorer__files .torrent-filter .simple-button.hover { background:rgba(255,255,255,.18) !important; border-color:rgba(255,255,255,.16) !important; outline:none !important; box-shadow:inset 0 1px 0 rgba(255,255,255,.16), 0 4px 10px rgba(0,0,0,.22) !important; transform:scale(1.04) !important; color:#fff !important; }',

        'body.' + BODY_CLASS + ' .explorer__files .torrent-filter .simple-button.agnative-explorer-back { display:inline-flex !important; align-items:center !important; justify-content:center !important; width:auto !important; height:auto !important; aspect-ratio:1 / 1 !important; padding:.42em !important; border-radius:50% !important; flex-shrink:0 !important; line-height:1 !important; color:rgba(255,255,255,.95) !important; }',
        'body.' + BODY_CLASS + ' .explorer__files .torrent-filter .simple-button.agnative-explorer-back > svg { display:block !important; width:1.2em !important; height:1.2em !important; color:inherit !important; fill:none !important; stroke:currentColor !important; margin:0 !important; flex-shrink:0 !important; }',
        'body.' + BODY_CLASS + ' .explorer__files .torrent-filter .simple-button.agnative-explorer-back.focus, body.' + BODY_CLASS + ' .explorer__files .torrent-filter .simple-button.agnative-explorer-back.hover { color:#fff !important; transform:scale(1.04) !important; animation:none !important; }',

        // Torrent / online-prestige / watched-history result rows
        'body.' + BODY_CLASS + ' .torrent-item.selector, body.' + BODY_CLASS + ' .online-prestige.selector, body.' + BODY_CLASS + ' .watched-history.selector { background:rgba(255,255,255,.055) !important; border:1px solid rgba(255,255,255,.09) !important; border-radius:1.1em !important; margin-bottom:.55em !important; padding:.85em 1.1em !important; box-shadow:inset 0 1px 0 rgba(255,255,255,.06) !important; transition:background .2s ease, box-shadow .2s ease, transform .2s ease !important; }',
        'body.' + BODY_CLASS + ' .torrent-item.selector.focus, body.' + BODY_CLASS + ' .torrent-item.selector.hover, body.' + BODY_CLASS + ' .online-prestige.selector.focus, body.' + BODY_CLASS + ' .online-prestige.selector.hover, body.' + BODY_CLASS + ' .watched-history.selector.focus, body.' + BODY_CLASS + ' .watched-history.selector.hover { background:rgba(255,255,255,.13) !important; border-color:rgba(255,255,255,.14) !important; outline:none !important; box-shadow:inset 0 1px 0 rgba(255,255,255,.14), 0 14px 36px rgba(0,0,0,.4), 0 6px 16px rgba(0,0,0,.22) !important; transform:scale(1.025) !important; position:relative !important; z-index:5 !important; }',
        'body.' + BODY_CLASS + ' .torrent-item.selector.focus::after, body.' + BODY_CLASS + ' .torrent-item.selector.focus::before, body.' + BODY_CLASS + ' .torrent-item.selector.hover::after, body.' + BODY_CLASS + ' .torrent-item.selector.hover::before, body.' + BODY_CLASS + ' .online-prestige.selector.focus::after, body.' + BODY_CLASS + ' .online-prestige.selector.focus::before, body.' + BODY_CLASS + ' .online-prestige.selector.hover::after, body.' + BODY_CLASS + ' .online-prestige.selector.hover::before, body.' + BODY_CLASS + ' .watched-history.selector.focus::after, body.' + BODY_CLASS + ' .watched-history.selector.focus::before, body.' + BODY_CLASS + ' .watched-history.selector.hover::after, body.' + BODY_CLASS + ' .watched-history.selector.hover::before { display:none !important; content:none !important; border:0 !important; box-shadow:none !important; }',

        // Row content
        'body.' + BODY_CLASS + ' .torrent-item__title { font-size:.92em !important; font-weight:600 !important; color:rgba(255,255,255,.92) !important; line-height:1.35 !important; margin-bottom:.45em !important; }',
        'body.' + BODY_CLASS + ' .torrent-item__details { display:flex !important; flex-wrap:wrap !important; gap:.3em !important; margin-bottom:.45em !important; align-items:center !important; }',
        'body.' + BODY_CLASS + ' .torrent-item__bitrate.bitrate, body.' + BODY_CLASS + ' .bitrate > span { background:rgba(255,255,255,.1) !important; border-radius:.4em !important; padding:.12em .45em !important; font-size:.7em !important; font-weight:700 !important; color:rgba(255,255,255,.8) !important; border:0 !important; }',
        'body.' + BODY_CLASS + ' .torrent-item__size { background:rgba(255,255,255,.14) !important; border-radius:.55em !important; padding:.22em .7em !important; font-size:.78em !important; font-weight:700 !important; color:#fff !important; white-space:nowrap !important; }',
        'body.' + BODY_CLASS + ' .torrent-item__date, body.' + BODY_CLASS + ' .torrent-item__tracker { font-size:.7em !important; color:rgba(255,255,255,.45) !important; }',
        'body.' + BODY_CLASS + ' .torrent-item__seeds, body.' + BODY_CLASS + ' .torrent-item__grabs { font-size:.7em !important; color:rgba(255,255,255,.45) !important; }',
        'body.' + BODY_CLASS + ' .torrent-item__viewed { opacity:.5 !important; }',

        // Torrent serial (season/episode list within item)
        'body.' + BODY_CLASS + ' .torrent-serial.selector { background:rgba(255,255,255,.04) !important; border:1px solid rgba(255,255,255,.08) !important; border-radius:1em !important; margin-bottom:.4em !important; transition:background .18s ease, box-shadow .18s ease !important; }',
        'body.' + BODY_CLASS + ' .torrent-serial.selector.focus, body.' + BODY_CLASS + ' .torrent-serial.selector.hover { background:rgba(255,255,255,.11) !important; border-color:rgba(255,255,255,.12) !important; outline:none !important; box-shadow:inset 0 1px 0 rgba(255,255,255,.12), 0 10px 28px rgba(0,0,0,.32) !important; transform:scale(1.02) !important; position:relative !important; z-index:5 !important; }',
        'body.' + BODY_CLASS + ' .torrent-serial.selector.focus::after, body.' + BODY_CLASS + ' .torrent-serial.selector.focus::before, body.' + BODY_CLASS + ' .torrent-serial.selector.hover::after, body.' + BODY_CLASS + ' .torrent-serial.selector.hover::before { display:none !important; content:none !important; border:0 !important; box-shadow:none !important; }',

        // Performance mode "low" — smaller scale, lighter shadows
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .torrent-item.selector, body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .torrent-serial.selector, body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .online-prestige.selector, body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .watched-history.selector, body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .explorer__files .torrent-filter .simple-button { transition: background .15s ease, transform .15s ease !important; }',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .torrent-item.selector.focus, body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .torrent-item.selector.hover, body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .online-prestige.selector.focus, body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .online-prestige.selector.hover, body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .watched-history.selector.focus, body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .watched-history.selector.hover { transform:scale(1.015) !important; box-shadow:inset 0 1px 0 rgba(255,255,255,.12), 0 6px 16px rgba(0,0,0,.28) !important; }',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .torrent-serial.selector.focus, body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .torrent-serial.selector.hover { transform:scale(1.012) !important; box-shadow:inset 0 1px 0 rgba(255,255,255,.10), 0 4px 12px rgba(0,0,0,.22) !important; }',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .explorer__files .torrent-filter .simple-button.focus, body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .explorer__files .torrent-filter .simple-button.hover { transform:scale(1.03) !important; box-shadow:inset 0 1px 0 rgba(255,255,255,.14), 0 3px 8px rgba(0,0,0,.18) !important; }',

        // Performance mode "ultra" — no scale, no shadows, only background change
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .torrent-item.selector, body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .torrent-serial.selector, body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .online-prestige.selector, body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .watched-history.selector, body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .explorer__files .torrent-filter .simple-button { transition:none !important; will-change:auto !important; }',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .torrent-item.selector.focus, body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .torrent-item.selector.hover, body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .torrent-serial.selector.focus, body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .torrent-serial.selector.hover, body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .online-prestige.selector.focus, body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .online-prestige.selector.hover, body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .watched-history.selector.focus, body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .watched-history.selector.hover { transform:none !important; box-shadow:none !important; background:rgba(255,255,255,.18) !important; border-color:rgba(255,255,255,.28) !important; }',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .explorer__files .torrent-filter .simple-button.focus, body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .explorer__files .torrent-filter .simple-button.hover { transform:none !important; box-shadow:none !important; background:rgba(255,255,255,.26) !important; }',

        // --- restored from the original AppleTV AGNative: poster / card styles (landscape + portrait, size, logo) ---
        'body.' + BODY_CLASS + ' .items-line--type-default { min-height:auto !important; padding-top:0 !important; padding-bottom:.12em !important; margin-bottom:.32em !important; transition:transform .35s cubic-bezier(.22,.61,.36,1) !important; }',
        'body.' + BODY_CLASS + ' .items-line.layer--visible.layer--render.items-line--type-default { padding-top:0 !important; }',
        'body.' + BODY_CLASS + ' .items-line--type-default .items-line__head { margin-bottom:1.1em !important; min-height:auto !important; padding:0 1.25em .45em !important; font-size:1em !important; }',
        'body.' + BODY_CLASS + ' .items-line__more.selector { font-size:.88em !important; font-weight:600 !important; color:#fff !important; padding:.3em .6em !important; opacity:1 !important; }',
        'body.' + BODY_CLASS + ' .items-line__more.selector:after { font-size:.72em !important; color:#fff !important; margin-left:.2em !important; vertical-align:.04em !important; }',
        'body.' + BODY_CLASS + ' .items-line--type-default .items-cards { padding:0 1.25em !important; font-size:.86em !important; }',
        'body.' + BODY_CLASS + ' .items-cards { padding-left:1.25em !important; padding-right:1.25em !important; gap:.62em !important; }',
        'body.' + BODY_CLASS + ' .items-line .scroll--horizontal .scroll__content { padding-left:0 !important; padding-right:0 !important; }',
        'body.' + BODY_CLASS + ' .items-line__body { padding-left:0 !important; }',
        'body.' + BODY_CLASS + ' .items-line__title { font-size:1em !important; line-height:1.2 !important; font-weight:700 !important; }',
        'body.' + BODY_CLASS + ' .scroll__body.mapping--line { display:flex !important; gap:1.5em !important; padding-left:1.25em !important; padding-right:1.25em !important; }',
        'body.' + BODY_CLASS + ' .scroll__body.mapping--line .full-person:not(.full-person--small) { padding: .6em .55em !important; display:flex !important; flex-direction:column !important; align-items:center !important; text-align:center !important; width:9em !important; border-radius:1.2em !important; background:transparent !important; color:inherit !important; transition: transform .28s cubic-bezier(.34,1.4,.64,1) !important; will-change: transform !important; }',
        'body.' + BODY_CLASS + ' .scroll__body.mapping--line .full-person:not(.full-person--small) .full-person__photo { width:6.8em !important; height:6.8em !important; border-radius:50% !important; margin:0 0 .65em !important; background-color:rgba(255,255,255,.06) !important; background-size:cover !important; background-position:50% 50% !important; overflow:hidden !important; flex-shrink:0 !important; box-shadow: inset 0 1px 0 rgba(255,255,255,.18), inset 0 0 0 1px rgba(255,255,255,.06), 0 6px 14px rgba(0,0,0,.18), 0 12px 28px rgba(0,0,0,.22) !important; transition: box-shadow .28s ease, filter .28s ease !important; }',
        'body.' + BODY_CLASS + ' .scroll__body.mapping--line .full-person:not(.full-person--small) .full-person__photo > img { width:100% !important; height:100% !important; border-radius:50% !important; object-fit:cover !important; object-position:center 20% !important; }',
        'body.' + BODY_CLASS + ' .scroll__body.mapping--line .full-person:not(.full-person--small) .full-person__body { display:flex !important; flex-direction:column !important; align-items:center !important; padding:0 !important; margin:0 !important; max-width:100% !important; }',
        'body.' + BODY_CLASS + ' .scroll__body.mapping--line .full-person:not(.full-person--small) .full-person__name { font-size:1em !important; font-weight:600 !important; color:rgba(255,255,255,.95) !important; margin:0 0 .2em !important; line-height:1.2 !important; max-width:100% !important; overflow:hidden !important; text-overflow:ellipsis !important; display:-webkit-box !important; -webkit-line-clamp:2 !important; -webkit-box-orient:vertical !important; }',
        'body.' + BODY_CLASS + ' .scroll__body.mapping--line .full-person:not(.full-person--small) .full-person__role { font-size:.82em !important; font-weight:400 !important; color:rgba(255,255,255,.58) !important; margin:0 !important; line-height:1.25 !important; max-width:100% !important; overflow:hidden !important; text-overflow:ellipsis !important; display:-webkit-box !important; -webkit-line-clamp:2 !important; -webkit-box-orient:vertical !important; }',
        'body.' + BODY_CLASS + ' .scroll__body.mapping--line .full-person:not(.full-person--small).focus, body.' + BODY_CLASS + ' .scroll__body.mapping--line .full-person:not(.full-person--small).hover { background:transparent !important; color:inherit !important; transform: scale(1.06) translateY(-4px) !important; z-index:10 !important; position:relative !important; }',
        'body.' + BODY_CLASS + ' .scroll__body.mapping--line .full-person:not(.full-person--small).focus .full-person__photo, body.' + BODY_CLASS + ' .scroll__body.mapping--line .full-person:not(.full-person--small).hover .full-person__photo { box-shadow: inset 0 1px 0 rgba(255,255,255,.22), 0 0 0 2px rgba(86,141,255,.92), 0 18px 42px rgba(0,0,0,.28), 0 8px 20px rgba(0,0,0,.16) !important; filter: saturate(1.06) brightness(1.02) !important; }',
        'body.' + BODY_CLASS + ' .scroll__body.mapping--line .full-person:not(.full-person--small).focus .full-person__name, body.' + BODY_CLASS + ' .scroll__body.mapping--line .full-person:not(.full-person--small).hover .full-person__name { color:#fff !important; }',
        'body.' + BODY_CLASS + ' .scroll__body.mapping--line .full-person:not(.full-person--small).focus .full-person__role, body.' + BODY_CLASS + ' .scroll__body.mapping--line .full-person:not(.full-person--small).hover .full-person__role { color:rgba(255,255,255,.78) !important; }',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .scroll__body.mapping--line .full-person:not(.full-person--small).focus, body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .scroll__body.mapping--line .full-person:not(.full-person--small).hover { transform: scale(1.04) translateY(-2px) !important; }',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .scroll__body.mapping--line .full-person:not(.full-person--small) { transition:none !important; will-change:auto !important; }',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .scroll__body.mapping--line .full-person:not(.full-person--small).focus, body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .scroll__body.mapping--line .full-person:not(.full-person--small).hover { transform:none !important; }',
        'body.' + BODY_CLASS + ' .mapping--grid { display:grid !important; grid-template-columns:repeat(auto-fit, minmax(17.6em, 1fr)) !important; gap: 1em .52em !important; align-items:start !important; }',
        'body.' + BODY_CLASS + '[' + BACKDROP_ATTR + '="off"] .mapping--grid { grid-template-columns:repeat(auto-fit, minmax(13em, 1fr)) !important; }',
        'body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="xs"] .mapping--grid { grid-template-columns:repeat(auto-fit, minmax(14em, 1fr)) !important; }',
        'body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="xs"][' + BACKDROP_ATTR + '="off"] .mapping--grid { grid-template-columns:repeat(auto-fit, minmax(10.4em, 1fr)) !important; }',
        'body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="sm"] .mapping--grid { grid-template-columns:repeat(auto-fit, minmax(15.8em, 1fr)) !important; }',
        'body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="sm"][' + BACKDROP_ATTR + '="off"] .mapping--grid { grid-template-columns:repeat(auto-fit, minmax(11.7em, 1fr)) !important; }',
        'body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="md"] .mapping--grid { grid-template-columns:repeat(auto-fit, minmax(17.6em, 1fr)) !important; }',
        'body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="md"][' + BACKDROP_ATTR + '="off"] .mapping--grid { grid-template-columns:repeat(auto-fit, minmax(13em, 1fr)) !important; }',
        'body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="lg"] .mapping--grid { grid-template-columns:repeat(auto-fit, minmax(19.4em, 1fr)) !important; }',
        'body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="lg"][' + BACKDROP_ATTR + '="off"] .mapping--grid { grid-template-columns:repeat(auto-fit, minmax(14.3em, 1fr)) !important; }',
        'body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="xl"] .mapping--grid { grid-template-columns:repeat(auto-fit, minmax(21.2em, 1fr)) !important; }',
        'body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="xl"][' + BACKDROP_ATTR + '="off"] .mapping--grid { grid-template-columns:repeat(auto-fit, minmax(15.6em, 1fr)) !important; }',
        '@media (max-width: 1279px) { body.' + BODY_CLASS + ' .mapping--grid { grid-template-columns:repeat(auto-fit, minmax(15em, 1fr)) !important; } }',
        '@media (max-width: 1279px) { body.' + BODY_CLASS + '[' + BACKDROP_ATTR + '="off"] .mapping--grid { grid-template-columns:repeat(auto-fit, minmax(11.1em, 1fr)) !important; } }',
        '@media (max-width: 1279px) { body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="xs"] .mapping--grid { grid-template-columns:repeat(auto-fit, minmax(11.9em, 1fr)) !important; } }',
        '@media (max-width: 1279px) { body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="xs"][' + BACKDROP_ATTR + '="off"] .mapping--grid { grid-template-columns:repeat(auto-fit, minmax(8.8em, 1fr)) !important; } }',
        '@media (max-width: 1279px) { body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="sm"] .mapping--grid { grid-template-columns:repeat(auto-fit, minmax(13.4em, 1fr)) !important; } }',
        '@media (max-width: 1279px) { body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="sm"][' + BACKDROP_ATTR + '="off"] .mapping--grid { grid-template-columns:repeat(auto-fit, minmax(9.9em, 1fr)) !important; } }',
        '@media (max-width: 1279px) { body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="md"] .mapping--grid { grid-template-columns:repeat(auto-fit, minmax(15em, 1fr)) !important; } }',
        '@media (max-width: 1279px) { body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="md"][' + BACKDROP_ATTR + '="off"] .mapping--grid { grid-template-columns:repeat(auto-fit, minmax(11.1em, 1fr)) !important; } }',
        '@media (max-width: 1279px) { body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="lg"] .mapping--grid { grid-template-columns:repeat(auto-fit, minmax(16.5em, 1fr)) !important; } }',
        '@media (max-width: 1279px) { body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="lg"][' + BACKDROP_ATTR + '="off"] .mapping--grid { grid-template-columns:repeat(auto-fit, minmax(12.2em, 1fr)) !important; } }',
        '@media (max-width: 1279px) { body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="xl"] .mapping--grid { grid-template-columns:repeat(auto-fit, minmax(18em, 1fr)) !important; } }',
        '@media (max-width: 1279px) { body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="xl"][' + BACKDROP_ATTR + '="off"] .mapping--grid { grid-template-columns:repeat(auto-fit, minmax(13.3em, 1fr)) !important; } }',
        '@media (max-width: 767px) { body.' + BODY_CLASS + ' .mapping--grid { grid-template-columns:repeat(auto-fit, minmax(15em, 1fr)) !important; } }',
        '@media (max-width: 767px) { body.' + BODY_CLASS + '[' + BACKDROP_ATTR + '="off"] .mapping--grid { grid-template-columns:repeat(auto-fit, minmax(11.1em, 1fr)) !important; } }',
        '@media (max-width: 767px) { body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="xs"] .mapping--grid { grid-template-columns:repeat(auto-fit, minmax(11.9em, 1fr)) !important; } }',
        '@media (max-width: 767px) { body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="xs"][' + BACKDROP_ATTR + '="off"] .mapping--grid { grid-template-columns:repeat(auto-fit, minmax(8.8em, 1fr)) !important; } }',
        '@media (max-width: 767px) { body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="sm"] .mapping--grid { grid-template-columns:repeat(auto-fit, minmax(13.4em, 1fr)) !important; } }',
        '@media (max-width: 767px) { body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="sm"][' + BACKDROP_ATTR + '="off"] .mapping--grid { grid-template-columns:repeat(auto-fit, minmax(9.9em, 1fr)) !important; } }',
        '@media (max-width: 767px) { body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="md"] .mapping--grid { grid-template-columns:repeat(auto-fit, minmax(15em, 1fr)) !important; } }',
        '@media (max-width: 767px) { body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="md"][' + BACKDROP_ATTR + '="off"] .mapping--grid { grid-template-columns:repeat(auto-fit, minmax(11.1em, 1fr)) !important; } }',
        '@media (max-width: 767px) { body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="lg"] .mapping--grid { grid-template-columns:repeat(auto-fit, minmax(16.5em, 1fr)) !important; } }',
        '@media (max-width: 767px) { body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="lg"][' + BACKDROP_ATTR + '="off"] .mapping--grid { grid-template-columns:repeat(auto-fit, minmax(12.2em, 1fr)) !important; } }',
        '@media (max-width: 767px) { body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="xl"] .mapping--grid { grid-template-columns:repeat(auto-fit, minmax(18em, 1fr)) !important; } }',
        '@media (max-width: 767px) { body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="xl"][' + BACKDROP_ATTR + '="off"] .mapping--grid { grid-template-columns:repeat(auto-fit, minmax(13.3em, 1fr)) !important; } }',
        'body.' + BODY_CLASS + ' .card { width:auto !important; margin:0 !important; padding-bottom:0 !important; transform-origin:center center !important; overflow:visible !important; }',
        'body.' + BODY_CLASS + ' .items-line .card { width:17.6em !important; flex:0 0 auto !important; }',
        'body.' + BODY_CLASS + '[' + BACKDROP_ATTR + '="off"] .items-line .card { width:13em !important; }',
        'body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="xs"] .items-line .card { width:14em !important; }',
        'body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="xs"][' + BACKDROP_ATTR + '="off"] .items-line .card { width:10.4em !important; }',
        'body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="sm"] .items-line .card { width:15.8em !important; }',
        'body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="sm"][' + BACKDROP_ATTR + '="off"] .items-line .card { width:11.7em !important; }',
        'body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="md"] .items-line .card { width:17.6em !important; }',
        'body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="md"][' + BACKDROP_ATTR + '="off"] .items-line .card { width:13em !important; }',
        'body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="lg"] .items-line .card { width:19.4em !important; }',
        'body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="lg"][' + BACKDROP_ATTR + '="off"] .items-line .card { width:14.3em !important; }',
        'body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="xl"] .items-line .card { width:21.2em !important; }',
        'body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="xl"][' + BACKDROP_ATTR + '="off"] .items-line .card { width:15.6em !important; }',
        // Compact service/genre cards (e.g. from SURS plugin) — half size of regular cards
        'body.' + BODY_CLASS + ' .card.card--button-compact .nfx-card-overlay, body.' + BODY_CLASS + ' .card.card--button-compact .nfx-card-logo, body.' + BODY_CLASS + ' .card.card--button-compact .nfx-card-rating, body.' + BODY_CLASS + ' .card.streaming-card--button-compact .nfx-card-overlay, body.' + BODY_CLASS + ' .card.streaming-card--button-compact .nfx-card-logo, body.' + BODY_CLASS + ' .card.streaming-card--button-compact .nfx-card-rating, body.' + BODY_CLASS + ' .card.card--genre-compact .nfx-card-overlay, body.' + BODY_CLASS + ' .card.card--genre-compact .nfx-card-logo, body.' + BODY_CLASS + ' .card.card--genre-compact .nfx-card-rating { display:none !important; }',
        'body.' + BODY_CLASS + ' .card.card--button-compact .card__view, body.' + BODY_CLASS + ' .card.streaming-card--button-compact .card__view, body.' + BODY_CLASS + ' .card.card--genre-compact .card__view { display:flex !important; align-items:center !important; justify-content:center !important; padding-bottom:56% !important; background-color:rgba(200,200,200,.16) !important; }',
        'body.' + BODY_CLASS + ' .card.card--button-compact .card__button-label, body.' + BODY_CLASS + ' .card.card--genre-compact .card__genre-label { display:block !important; position:absolute !important; bottom:.42em !important; left:0 !important; right:0 !important; text-align:center !important; color:#fff !important; padding:.34em !important; font-size:calc(.78em * var(--agnative-scale, 1)) !important; font-weight:600 !important; line-height:1.1 !important; z-index:2 !important; text-shadow:0 1px 2px rgba(0,0,0,.7) !important; pointer-events:none !important; }',
        'body.' + BODY_CLASS + ' .card.card--button-compact .card__svg-icon, body.' + BODY_CLASS + ' .card.card--genre-compact .card__svg-icon { position:absolute !important; top:42% !important; left:50% !important; transform:translate(-50%, -50%) !important; width:42% !important; height:42% !important; display:flex !important; align-items:center !important; justify-content:center !important; z-index:1 !important; }',
        'body.' + BODY_CLASS + ' .card.streaming-card--button-compact .streaming-card__svg-icon { position:absolute !important; top:50% !important; left:50% !important; transform:translate(-50%, -50%) !important; width:60% !important; height:60% !important; display:flex !important; align-items:center !important; justify-content:center !important; z-index:1 !important; }',
        'body.' + BODY_CLASS + ' .card.card--button-compact .card__svg-icon svg, body.' + BODY_CLASS + ' .card.card--genre-compact .card__svg-icon svg, body.' + BODY_CLASS + ' .card.streaming-card--button-compact .streaming-card__svg-icon svg, body.' + BODY_CLASS + ' .card.streaming-card--button-compact .streaming-card__svg-icon img { width:100% !important; height:100% !important; object-fit:contain !important; }',
        'body.' + BODY_CLASS + ' .card.card--button-compact .card__svg-icon, body.' + BODY_CLASS + ' .card.card--genre-compact .card__svg-icon, body.' + BODY_CLASS + ' .card.streaming-card--button-compact .streaming-card__svg-icon { transform: translate(-50%, -50%) !important; transition: transform .14s ease-out !important; }',
        'body.' + BODY_CLASS + ' .card.card--button-compact .card__button-label, body.' + BODY_CLASS + ' .card.card--genre-compact .card__genre-label { transform: translate(0, 0) !important; transition: transform .14s ease-out !important; }',
        'body.' + BODY_CLASS + '[' + CARD_ANIM_ATTR + '="appletv"] .card.card--button-compact.focus .card__svg-icon, body.' + BODY_CLASS + '[' + CARD_ANIM_ATTR + '="appletv"] .card.card--button-compact.hover .card__svg-icon, body.' + BODY_CLASS + '[' + CARD_ANIM_ATTR + '="appletv"] .card.card--genre-compact.focus .card__svg-icon, body.' + BODY_CLASS + '[' + CARD_ANIM_ATTR + '="appletv"] .card.card--genre-compact.hover .card__svg-icon, body.' + BODY_CLASS + '[' + CARD_ANIM_ATTR + '="appletv"] .card.streaming-card--button-compact.focus .streaming-card__svg-icon, body.' + BODY_CLASS + '[' + CARD_ANIM_ATTR + '="appletv"] .card.streaming-card--button-compact.hover .streaming-card__svg-icon { transform: translate(calc(-50% + var(--atv-lx, 0em)), calc(-50% + var(--atv-ly, 0em))) !important; }',
        'body.' + BODY_CLASS + '[' + CARD_ANIM_ATTR + '="appletv"] .card.card--button-compact.focus .card__button-label, body.' + BODY_CLASS + '[' + CARD_ANIM_ATTR + '="appletv"] .card.card--button-compact.hover .card__button-label, body.' + BODY_CLASS + '[' + CARD_ANIM_ATTR + '="appletv"] .card.card--genre-compact.focus .card__genre-label, body.' + BODY_CLASS + '[' + CARD_ANIM_ATTR + '="appletv"] .card.card--genre-compact.hover .card__genre-label { transform: translate(var(--atv-lx, 0em), var(--atv-ly, 0em)) !important; }',
        'body.' + BODY_CLASS + ' .items-line .card.card--button-compact, body.' + BODY_CLASS + ' .items-line .card.streaming-card--button-compact, body.' + BODY_CLASS + ' .items-line .card.card--genre-compact { width:8.8em !important; flex:0 0 auto !important; }',
        'body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="xs"] .items-line .card.card--button-compact, body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="xs"] .items-line .card.streaming-card--button-compact, body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="xs"] .items-line .card.card--genre-compact { width:7em !important; }',
        'body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="sm"] .items-line .card.card--button-compact, body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="sm"] .items-line .card.streaming-card--button-compact, body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="sm"] .items-line .card.card--genre-compact { width:7.9em !important; }',
        'body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="md"] .items-line .card.card--button-compact, body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="md"] .items-line .card.streaming-card--button-compact, body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="md"] .items-line .card.card--genre-compact { width:8.8em !important; }',
        'body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="lg"] .items-line .card.card--button-compact, body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="lg"] .items-line .card.streaming-card--button-compact, body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="lg"] .items-line .card.card--genre-compact { width:9.7em !important; }',
        'body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="xl"] .items-line .card.card--button-compact, body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="xl"] .items-line .card.streaming-card--button-compact, body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="xl"] .items-line .card.card--genre-compact { width:10.6em !important; }',
        // Scale text inside (logo labels, etc) accordingly
        'body.' + BODY_CLASS + ' .card.card--button-compact .card__view, body.' + BODY_CLASS + ' .card.streaming-card--button-compact .card__view, body.' + BODY_CLASS + ' .card.card--genre-compact .card__view { font-size:.85em !important; }',
        'body.' + BODY_CLASS + ' .card .card-watched { position:absolute !important; left:.55em !important; right:.55em !important; bottom:.55em !important; top:auto !important; z-index:3 !important; display:block !important; opacity:0 !important; transform:translateY(.45em) scale(.94) !important; transition: opacity .18s ease 0s, transform .18s ease 0s !important; pointer-events:none !important; background:rgba(15,17,22,.72) !important; border:1px solid rgba(255,255,255,.09) !important; border-radius:.85em !important; box-shadow:0 10px 22px rgba(0,0,0,.4), inset 0 1px 0 rgba(255,255,255,.07) !important; backdrop-filter:blur(16px) saturate(140%) !important; -webkit-backdrop-filter:blur(16px) saturate(140%) !important; overflow:hidden !important; max-height:calc(100% - 1.2em) !important; }',
        'body.' + BODY_CLASS + ' .card.focus .card-watched, body.' + BODY_CLASS + ' .card.hover .card-watched { opacity:1 !important; transform:translateY(0) scale(1) !important; transition: opacity .32s ease 1s, transform .14s ease-out !important; }',
        'body.' + BODY_CLASS + ' .card .card-watched__inner { padding:.5em .75em .6em !important; }',
        'body.' + BODY_CLASS + ' .card .card-watched__body { font-size:.7em !important; line-height:1.25 !important; }',
        'body.' + BODY_CLASS + ' .card .card-watched__item { margin-top:.4em !important; }',
        'body.' + BODY_CLASS + ' .card .card-watched__item:first-child { margin-top:0 !important; }',
        'body.' + BODY_CLASS + ' .card .card__view { padding-bottom:56.25% !important; margin-bottom:0 !important; border-radius:1.55em !important; overflow:hidden !important; clip-path: inset(0 round 1.55em); -webkit-clip-path: inset(0 round 1.55em); box-shadow: inset 0 1px 0 rgba(255,255,255,.22), inset 0 -1.5px 1px rgba(0,0,0,.18), inset 0 0 0 1px rgba(255,255,255,.06), 0 6px 14px rgba(0,0,0,.14), 0 12px 28px rgba(0,0,0,.16) !important; transition: transform .28s cubic-bezier(.22,.61,.36,1), box-shadow .28s ease, filter .28s ease, opacity .18s ease !important; border: 0 !important; box-sizing: border-box !important; }',
        'body.' + BODY_CLASS + ' .card__view > *, body.' + BODY_CLASS + ' .card__view img, body.' + BODY_CLASS + ' .card__view .card__img, body.' + BODY_CLASS + ' .card__view .card__image, body.' + BODY_CLASS + ' .card__img, body.' + BODY_CLASS + ' .card__image, body.' + BODY_CLASS + ' .card__filter, body.' + BODY_CLASS + ' .card__filter::before, body.' + BODY_CLASS + ' .card__filter::after { border-radius:1.55em !important; }',
        'body.' + BODY_CLASS + ' .card__img, body.' + BODY_CLASS + ' .card__image { object-fit:cover !important; object-position:center 20% !important; border:none !important; box-shadow:none !important; background-clip:padding-box !important; }',
        'body.' + BODY_CLASS + ' .card.focus .card__view { transform: translateY(-.08em) scale(1.06) !important; filter: saturate(1.06) brightness(1.02) !important; box-shadow: inset 0 1px 0 rgba(255,255,255,.22), 0 0 0 2px rgba(86,141,255,.92), 0 18px 42px rgba(0,0,0,.26), 0 8px 20px rgba(0,0,0,.14) !important; }',
        'body.' + BODY_CLASS + ' .card.hover .card__view { transform: translateY(-.04em) scale(1.03) !important; filter: saturate(1.02) brightness(1.01) !important; box-shadow: inset 0 1px 0 rgba(255,255,255,.18), 0 10px 24px rgba(0,0,0,.16) !important; }',
        'body.' + BODY_CLASS + ' .card.focus::after, body.' + BODY_CLASS + ' .card.hover::after, body.' + BODY_CLASS + ' .card__view::before, body.' + BODY_CLASS + ' .card__view::after { display:none !important; content:none !important; }',
        'body.' + BODY_CLASS + ' .card { transition: transform .28s cubic-bezier(.34,1.4,.64,1) !important; will-change: transform !important; transform-style: preserve-3d !important; }',
        'body.' + BODY_CLASS + ' .card.focus, body.' + BODY_CLASS + ' .card.hover, body.' + BODY_CLASS + ' .card.traverse { transform: scale(1.07) translateY(-6px) rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg)) !important; z-index: 10 !important; position: relative !important; }',
        'body.' + BODY_CLASS + ' .card.focus ~ .card, body.' + BODY_CLASS + ' .card.hover ~ .card { transform: translateX(4px) !important; transition: transform .22s ease !important; }',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .card.focus, body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .card.hover, body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .card.traverse { transform: scale(1.05) translateY(-3px) !important; }',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .card { transition: none !important; will-change: auto !important; }',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .card.focus, body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .card.hover, body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .card.traverse { transform: none !important; }',
        'body.' + BODY_CLASS + ' .card-episode { width:17.6em !important; flex:0 0 auto !important; margin:0 !important; padding:0 !important; background:transparent !important; border:0 !important; outline:0 !important; box-shadow:none !important; transform:none !important; transform-origin:center center !important; overflow:visible !important; }',
        'body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="xs"] .card-episode { width:14em !important; }',
        'body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="sm"] .card-episode { width:15.8em !important; }',
        'body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="md"] .card-episode { width:17.6em !important; }',
        'body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="lg"] .card-episode { width:19.4em !important; }',
        'body.' + BODY_CLASS + '[' + CARD_SIZE_ATTR + '="xl"] .card-episode { width:21.2em !important; }',
        'body.' + BODY_CLASS + ' .card-episode.focus, body.' + BODY_CLASS + ' .card-episode.hover, body.' + BODY_CLASS + ' .card-episode.focus .card-episode__body, body.' + BODY_CLASS + ' .card-episode.hover .card-episode__body { border:0 !important; outline:0 !important; box-shadow:none !important; background:transparent !important; }',
        'body.' + BODY_CLASS + ' .card-episode { transition: transform .28s cubic-bezier(.34,1.4,.64,1), box-shadow .28s ease !important; will-change: transform !important; }',
        'body.' + BODY_CLASS + ' .card-episode.focus, body.' + BODY_CLASS + ' .card-episode.hover, body.' + BODY_CLASS + ' .card-episode.traverse { transform: scale(1.05) translateY(-4px) !important; box-shadow: 0 16px 40px rgba(0,0,0,.5), 0 6px 16px rgba(0,0,0,.3) !important; z-index: 10 !important; position: relative !important; }',
        'body.' + BODY_CLASS + ' .card-episode__body { background:transparent !important; border:0 !important; outline:0 !important; box-shadow:none !important; padding:0 !important; margin:0 !important; display:block !important; overflow:visible !important; }',
        'body.' + BODY_CLASS + ' .card-episode .full-episode { position:relative !important; display:block !important; background:transparent !important; border:0 !important; box-shadow:none !important; padding:0 !important; margin:0 !important; overflow:visible !important; transform-origin:center center !important; transition: transform .28s cubic-bezier(.22,.61,.36,1) !important; }',
        'body.' + BODY_CLASS + ' .card-episode .full-episode__img { position:relative !important; width:100% !important; height:0 !important; padding-bottom:56.25% !important; margin:0 !important; border-radius:1.55em !important; overflow:hidden !important; clip-path: inset(0 round 1.55em); -webkit-clip-path: inset(0 round 1.55em); box-shadow: inset 0 1px 0 rgba(255,255,255,.22), inset 0 -1.5px 1px rgba(0,0,0,.18), inset 0 0 0 1px rgba(255,255,255,.06), 0 6px 14px rgba(0,0,0,.14), 0 12px 28px rgba(0,0,0,.16) !important; transition: box-shadow .28s ease, filter .28s ease !important; border: 0.1em solid transparent !important; box-sizing: border-box !important; }',
        'body.' + BODY_CLASS + ' .card-episode .full-episode__img > *, body.' + BODY_CLASS + ' .card-episode .full-episode__img img { border-radius:1.55em !important; }',
        'body.' + BODY_CLASS + ' .card-episode .full-episode__img img { position:absolute !important; top:0 !important; left:0 !important; width:100% !important; height:100% !important; object-fit:cover !important; object-position:center center !important; }',
        'body.' + BODY_CLASS + ' .card-episode .full-episode__img::before { content:none !important; display:none !important; }',
        'body.' + BODY_CLASS + ' .card-episode .full-episode__body { position:absolute !important; left:1.02em !important; right:1.02em !important; bottom:.9em !important; top:auto !important; z-index:3 !important; padding:0 !important; margin:0 !important; background:transparent !important; border:0 !important; display:flex !important; flex-direction:column !important; align-items:flex-start !important; text-shadow:0 1px 2px rgba(0,0,0,.95), 0 2px 8px rgba(0,0,0,.85), 0 4px 16px rgba(0,0,0,.7) !important; pointer-events:none !important; }',
        'body.' + BODY_CLASS + ' .card-episode .full-episode__num { position:absolute !important; top:.72em !important; right:.82em !important; left:auto !important; bottom:auto !important; z-index:4 !important; display:inline-flex !important; align-items:center !important; justify-content:center !important; min-width:1.9em !important; font-size: calc(.72em * var(--agnative-scale, 1)) !important; font-weight:800 !important; color:#fff !important; letter-spacing:.04em !important; line-height:1 !important; margin:0 !important; padding:.34em .66em !important; border-radius:.85em !important; background:rgba(12,14,20,.68) !important; border:1px solid rgba(255,255,255,.14) !important; backdrop-filter: blur(10px) saturate(140%) !important; -webkit-backdrop-filter: blur(10px) saturate(140%) !important; box-shadow: 0 4px 10px rgba(0,0,0,.24) !important; text-shadow:none !important; }',
        'body.' + BODY_CLASS + ' .card-episode .full-episode__num::before { content:"EP " !important; opacity:.7 !important; font-weight:700 !important; margin-right:.04em !important; }',
        'body.' + BODY_CLASS + ' .card-episode .full-episode__name { font-size: calc(.82em * var(--agnative-scale, 1)) !important; font-weight:700 !important; color:#fff !important; line-height:1.18 !important; max-width:100% !important; overflow:hidden !important; text-overflow:ellipsis !important; white-space:nowrap !important; margin:0 !important; padding:0 !important; }',
        'body.' + BODY_CLASS + ' .card-episode .full-episode__date { font-size: calc(.68em * var(--agnative-scale, 1)) !important; font-weight:500 !important; color:rgba(255,255,255,.78) !important; line-height:1.2 !important; margin-top:.18em !important; padding:0 !important; letter-spacing:.01em !important; gap: .5em;}',
        'body.' + BODY_CLASS + ' .card-episode__footer { display:none !important; }',
        'body.' + BODY_CLASS + ' .card-episode::before, body.' + BODY_CLASS + ' .card-episode::after, body.' + BODY_CLASS + ' .card-episode__body::before, body.' + BODY_CLASS + ' .card-episode__body::after, body.' + BODY_CLASS + ' .card-episode .full-episode::before, body.' + BODY_CLASS + ' .card-episode .full-episode::after { display:none !important; content:none !important; border:0 !important; outline:0 !important; box-shadow:none !important; background:transparent !important; }',
        'body.' + BODY_CLASS + ' .card-episode.focus .full-episode__img { filter: saturate(1.06) brightness(1.02) !important; box-shadow: inset 0 1px 0 rgba(255,255,255,.22), 0 0 0 2px rgba(86,141,255,.92), 0 18px 42px rgba(0,0,0,.26), 0 8px 20px rgba(0,0,0,.14) !important; }',
        'body.' + BODY_CLASS + ' .card-episode.hover .full-episode__img { filter: saturate(1.02) brightness(1.01) !important; box-shadow: inset 0 1px 0 rgba(255,255,255,.18), 0 10px 24px rgba(0,0,0,.16) !important; }',
        'body.' + BODY_CLASS + ':not(.' + GLARE_CLASS + ') .card-episode.focus .full-episode { transform: translateY(-.08em) scale(1.06) !important; }',
        'body.' + BODY_CLASS + ':not(.' + GLARE_CLASS + ') .card-episode.hover .full-episode { transform: translateY(-.04em) scale(1.03) !important; }',
        'body.' + BODY_CLASS + '[' + CARD_ANIM_ATTR + '="appletv"] .card .card__view > *, body.' + BODY_CLASS + '[' + CARD_ANIM_ATTR + '="appletv"] .card-episode .full-episode > *:not(.full-episode__img) { transition: transform .14s ease-out; }',
        'body.' + BODY_CLASS + '[' + CARD_ANIM_ATTR + '="appletv"][' + PERF_ATTR + '="low"] .card.focus .card__view, body.' + BODY_CLASS + '[' + CARD_ANIM_ATTR + '="appletv"][' + PERF_ATTR + '="low"] .card.hover .card__view, body.' + BODY_CLASS + '[' + CARD_ANIM_ATTR + '="appletv"][' + PERF_ATTR + '="low"] .card-episode.focus .full-episode__img, body.' + BODY_CLASS + '[' + CARD_ANIM_ATTR + '="appletv"][' + PERF_ATTR + '="low"] .card-episode.hover .full-episode__img { filter: none !important; }',
        'body.' + BODY_CLASS + '[' + CARD_ANIM_ATTR + '="appletv"] .card.focus .card__view > *:not(.card__img):not(.card__image):not(.card__svg-icon):not(.streaming-card__svg-icon):not(.card__button-label):not(.card__genre-label), body.' + BODY_CLASS + '[' + CARD_ANIM_ATTR + '="appletv"] .card.hover .card__view > *:not(.card__img):not(.card__image):not(.card__svg-icon):not(.streaming-card__svg-icon):not(.card__button-label):not(.card__genre-label), body.' + BODY_CLASS + '[' + CARD_ANIM_ATTR + '="appletv"] .card-episode.focus .full-episode__body, body.' + BODY_CLASS + '[' + CARD_ANIM_ATTR + '="appletv"] .card-episode.hover .full-episode__body, body.' + BODY_CLASS + '[' + CARD_ANIM_ATTR + '="appletv"] .card-episode.focus .full-episode__num, body.' + BODY_CLASS + '[' + CARD_ANIM_ATTR + '="appletv"] .card-episode.hover .full-episode__num { transform: translate(var(--atv-lx, 0em), var(--atv-ly, 0em)) !important; will-change: transform; }',
        'body.' + BODY_CLASS + ' .card__view::before { content:"" !important; display:block !important; position:absolute; left:0; right:0; bottom:0; height:8.5em; z-index:1 !important; pointer-events:none; border-radius:0 0 1.55em 1.55em; background:linear-gradient(to top, rgba(0,0,0,.92) 0%, rgba(0,0,0,.78) 18%, rgba(0,0,0,.5) 42%, rgba(0,0,0,.22) 64%, rgba(0,0,0,.06) 82%, transparent 100%) !important; }',
        'body.' + BODY_CLASS + ' .card.card--button-compact .card__view::before, body.' + BODY_CLASS + ' .card.streaming-card--button-compact .card__view::before, body.' + BODY_CLASS + ' .card.card--genre-compact .card__view::before { height:2.4em !important; }',
        'body.' + BODY_CLASS + ' .card.card--button-compact .card__svg-icon, body.' + BODY_CLASS + ' .card.card--genre-compact .card__svg-icon, body.' + BODY_CLASS + ' .card.streaming-card--button-compact .streaming-card__svg-icon { border-radius:.35em !important; overflow:visible !important; background:transparent !important; clip-path:none !important; -webkit-clip-path:none !important; }',
        'body.' + BODY_CLASS + ' .card.card--button-compact .card__svg-icon svg, body.' + BODY_CLASS + ' .card.card--genre-compact .card__svg-icon svg, body.' + BODY_CLASS + ' .card.streaming-card--button-compact .streaming-card__svg-icon svg, body.' + BODY_CLASS + ' .card.streaming-card--button-compact .streaming-card__svg-icon img { border-radius:0 !important; clip-path:none !important; -webkit-clip-path:none !important; }',
        'body.' + BODY_CLASS + ' { --agnative-scale: 1; --agnative-category-scale: 1; }',
        'body.' + BODY_CLASS + '[' + FONT_SIZE_ATTR + '="xs"] { --agnative-scale: .85; }',
        'body.' + BODY_CLASS + '[' + FONT_SIZE_ATTR + '="sm"] { --agnative-scale: .92; }',
        'body.' + BODY_CLASS + '[' + FONT_SIZE_ATTR + '="md"] { --agnative-scale: 1; }',
        'body.' + BODY_CLASS + '[' + FONT_SIZE_ATTR + '="lg"] { --agnative-scale: 1.12; }',
        'body.' + BODY_CLASS + '[' + FONT_SIZE_ATTR + '="xl"] { --agnative-scale: 1.24; }',
        'body.' + BODY_CLASS + '[' + CATEGORY_SIZE_ATTR + '="xs"] { --agnative-category-scale: .78; }',
        'body.' + BODY_CLASS + '[' + CATEGORY_SIZE_ATTR + '="sm"] { --agnative-category-scale: .9; }',
        'body.' + BODY_CLASS + '[' + CATEGORY_SIZE_ATTR + '="md"] { --agnative-category-scale: 1; }',
        'body.' + BODY_CLASS + '[' + CATEGORY_SIZE_ATTR + '="lg"] { --agnative-category-scale: 1.18; }',
        'body.' + BODY_CLASS + '[' + CATEGORY_SIZE_ATTR + '="xl"] { --agnative-category-scale: 1.4; }',
        'body.' + BODY_CLASS + ' .items-line__title { font-size: calc(1em * var(--agnative-scale, 1) * var(--agnative-category-scale, 1)) !important; }',
        'body.' + BODY_CLASS + ' .items-line__more.selector { font-size: calc(.72em * var(--agnative-scale, 1) * var(--agnative-category-scale, 1)) !important; }',
        'body.' + BODY_CLASS + '[' + BACKDROP_ATTR + '="off"] .card .card__view { padding-bottom:140% !important; }',
        'body.' + BODY_CLASS + '[' + BACKDROP_ATTR + '="off"] .card.card--button-compact .card__view, body.' + BODY_CLASS + '[' + BACKDROP_ATTR + '="off"] .card.streaming-card--button-compact .card__view, body.' + BODY_CLASS + '[' + BACKDROP_ATTR + '="off"] .card.card--genre-compact .card__view { padding-bottom:56% !important; }',
        'body.' + BODY_CLASS + '[' + BACKDROP_ATTR + '="off"] .card__img, body.' + BODY_CLASS + '[' + BACKDROP_ATTR + '="off"] .card__image { object-position:center center !important; }',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .card-episode .full-episode__num { backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .card-episode .full-episode__num { background: rgba(12,14,20,.88) !important; }',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .card .card__view::after,',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .card-episode .full-episode__img::after,',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .card.focus .card__view { filter: none !important; box-shadow: 0 0 0 2px rgba(86,141,255,.92), 0 6px 14px rgba(0,0,0,.22) !important; }',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .card.hover .card__view { filter: none !important; box-shadow: 0 0 0 2px rgba(86,141,255,.60), 0 6px 14px rgba(0,0,0,.18) !important; }',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .card-episode.focus .full-episode__img { filter: none !important; box-shadow: 0 0 0 2px rgba(86,141,255,.92), 0 6px 14px rgba(0,0,0,.22) !important; }',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .card-episode.hover .full-episode__img { filter: none !important; box-shadow: 0 0 0 2px rgba(86,141,255,.60), 0 6px 14px rgba(0,0,0,.18) !important; }',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .card .card__view::after,',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .card-episode .full-episode__img::after,',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .card,',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .card-episode,',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .card__view,',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .card-episode .full-episode__img,',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .card-episode .full-episode { transition: none !important; }',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .card .card__view, body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .card-episode .full-episode__img { clip-path: none !important; -webkit-clip-path: none !important; }',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .card.focus .card__view { transform: none !important; filter: none !important; box-shadow: 0 2px 6px rgba(0,0,0,.4) !important; box-sizing: border-box !important; border-color: rgba(86,141,255,.95) !important; }',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .card.hover .card__view { transform: none !important; filter: none !important; box-shadow: 0 2px 6px rgba(0,0,0,.4) !important; box-sizing: border-box !important; border-color: rgba(86,141,255,.65) !important; }',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .card-episode.focus .full-episode__img { filter: none !important; box-shadow: 0 2px 6px rgba(0,0,0,.4) !important; box-sizing: border-box !important; border-color: rgba(86,141,255,.95) !important; }',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .card-episode.hover .full-episode__img { filter: none !important; box-shadow: 0 2px 6px rgba(0,0,0,.4) !important; box-sizing: border-box !important; border-color: rgba(86,141,255,.65) !important; }',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .card-episode.focus .full-episode, body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .card-episode.hover .full-episode { transform: none !important; }',
        // --- end restored card styles ---
        'body.' + BODY_CLASS + ' .card[data-nfx-switched="1"] .card__view { opacity:1 !important; }',
        'body.' + BODY_CLASS + ' .card-episode .nfx-episode-logo { display:block !important; max-height:2.35em !important; max-width:80% !important; margin:0 0 .32em !important; padding:0 !important; background:transparent !important; border:0 !important; border-radius:0 !important; clip-path:none !important; -webkit-clip-path:none !important; object-fit:contain !important; object-position:left center !important; filter: drop-shadow(0 2px 6px rgba(0,0,0,.55)) !important; }',
        'body.' + BODY_CLASS + ' .card-episode .nfx-episode-title { font-size: calc(.95em * var(--agnative-scale, 1)) !important; font-weight:800 !important; color:#fff !important; line-height:1.14 !important; max-width:100% !important; overflow:hidden !important; text-overflow:ellipsis !important; white-space:nowrap !important; margin:0 0 .3em !important; padding:0 !important; letter-spacing:.005em !important; }',
        'body.' + BODY_CLASS + ' .card__vote, body.' + BODY_CLASS + ' .card__quality, body.' + BODY_CLASS + ' .card__type, body.' + BODY_CLASS + ' .card__promo-text, body.' + BODY_CLASS + ' .card__promo-title, body.' + BODY_CLASS + ' .nfx-card-overlay__match { display:none !important; }',
        'body.' + BODY_CLASS + ' .card__title, body.' + BODY_CLASS + ' .card__age { display:none !important; }',
        'body.' + BODY_CLASS + ' .nfx-card-overlay { position:absolute; left:0; right:0; bottom:0; z-index:2; display:flex !important; flex-direction:column; justify-content:center; align-items:flex-start; opacity:1 !important; visibility:visible !important; border-radius:0 0 1.55em 1.55em !important; background:transparent !important; padding:2.15em 1.02em .92em !important; transform: translateZ(14px); transition: transform .28s cubic-bezier(.22,.61,.36,1), opacity .24s ease; pointer-events:none; }',
        'body.' + BODY_CLASS + '[' + OVERLAY_ALIGN_ATTR + '="start"] .nfx-card-overlay { align-items:flex-start !important; }',
        'body.' + BODY_CLASS + '[' + OVERLAY_ALIGN_ATTR + '="start"] .nfx-card-overlay__title,',
        'body.' + BODY_CLASS + '[' + OVERLAY_ALIGN_ATTR + '="start"] .nfx-card-overlay__local-title,',
        'body.' + BODY_CLASS + '[' + OVERLAY_ALIGN_ATTR + '="start"] .nfx-card-overlay__meta { text-align:left !important; }',
        'body.' + BODY_CLASS + '[' + OVERLAY_ALIGN_ATTR + '="center"] .nfx-card-overlay { align-items:center !important; }',
        'body.' + BODY_CLASS + '[' + OVERLAY_ALIGN_ATTR + '="center"] .nfx-card-overlay__title,',
        'body.' + BODY_CLASS + '[' + OVERLAY_ALIGN_ATTR + '="center"] .nfx-card-overlay__local-title,',
        'body.' + BODY_CLASS + '[' + OVERLAY_ALIGN_ATTR + '="center"] .nfx-card-overlay__meta { text-align:center !important; }',
        'body.' + BODY_CLASS + '[' + OVERLAY_ALIGN_ATTR + '="end"] .nfx-card-overlay { align-items:flex-end !important; }',
        'body.' + BODY_CLASS + '[' + OVERLAY_ALIGN_ATTR + '="end"] .nfx-card-overlay__title,',
        'body.' + BODY_CLASS + '[' + OVERLAY_ALIGN_ATTR + '="end"] .nfx-card-overlay__local-title,',
        'body.' + BODY_CLASS + '[' + OVERLAY_ALIGN_ATTR + '="end"] .nfx-card-overlay__meta { text-align:right !important; }',
        'body.' + BODY_CLASS + ' .card.focus .nfx-card-overlay { transform: translateZ(18px) translateY(-.02em); }',
        'body.' + BODY_CLASS + ' .nfx-card-overlay__logo, body.' + BODY_CLASS + ' img.nfx-card-overlay__logo { display:block !important; opacity:1 !important; visibility:visible !important; max-height:2.55em !important; max-width:82% !important; margin-bottom:.28em !important; border-radius:0 !important; clip-path:none !important; -webkit-clip-path:none !important; mask-image:none !important; -webkit-mask-image:none !important; overflow:visible !important; }',
        'body.' + BODY_CLASS + ' .nfx-card-overlay__title { color:#fff; font-size:1.02em !important; line-height:1.14 !important; font-weight:800 !important; text-shadow:0 1px 2px rgba(0,0,0,.95), 0 2px 8px rgba(0,0,0,.85), 0 4px 16px rgba(0,0,0,.7) !important; white-space:normal !important; display:-webkit-box !important; -webkit-line-clamp:2 !important; -webkit-box-orient:vertical !important; overflow:hidden !important; }',
        'body.' + BODY_CLASS + ' .nfx-card-overlay__local-title { color:rgba(255,255,255,.92) !important; opacity:.85 !important; font-size:.78em !important; line-height:1.2 !important; font-weight:600 !important; letter-spacing:.01em !important; text-shadow:0 1px 2px rgba(0,0,0,.95), 0 2px 6px rgba(0,0,0,.85), 0 3px 12px rgba(0,0,0,.7) !important; white-space:normal !important; display:-webkit-box !important; -webkit-line-clamp:2 !important; -webkit-box-orient:vertical !important; overflow:hidden !important; margin-bottom:.22em !important; }',
        'body.' + BODY_CLASS + ' .nfx-card-overlay__meta { color:rgba(255,255,255,.92); font-size:.74em !important; margin-top:.2em !important; line-height:1.28 !important; white-space:normal !important; max-width:100% !important; text-shadow:0 1px 2px rgba(0,0,0,.95), 0 2px 6px rgba(0,0,0,.85), 0 3px 12px rgba(0,0,0,.7) !important; }',
        'body.' + BODY_CLASS + ' .nfx-card-logo { position:absolute; top:.7em; left:.82em; z-index:4; display:inline-flex !important; opacity:1 !important; visibility:visible !important; align-items:center; justify-content:center; padding:.38em .88em; border-radius:.92em; background:rgba(12,14,20,.62); border:1px solid rgba(255,255,255,.12); color:rgba(255,255,255,.96); font-size:.74em; font-weight:800; letter-spacing:.05em; backdrop-filter: blur(10px) saturate(140%); -webkit-backdrop-filter: blur(10px) saturate(140%); pointer-events:none; }',
        'body.' + BODY_CLASS + ' .nfx-card-overlay__title { font-size: calc(1em * var(--agnative-scale, 1)) !important; }',
        'body.' + BODY_CLASS + ' .nfx-card-overlay__meta { font-size: calc(.72em * var(--agnative-scale, 1)) !important; }',
        'body.' + BODY_CLASS + ' .nfx-card-logo { font-size: calc(.72em * var(--agnative-scale, 1)) !important; }',
        'body.' + BODY_CLASS + ' .nfx-card-rating { position:absolute; top:.7em; right:.82em; z-index:4; display:inline-flex; align-items:center; justify-content:center; padding:.32em .66em; border-radius:.85em; background:rgba(12,14,20,.68); border:1px solid rgba(255,255,255,.14); color:rgba(255,255,255,.96); font-size: calc(.72em * var(--agnative-scale, 1)); font-weight:800; letter-spacing:.02em; backdrop-filter: blur(10px) saturate(140%); -webkit-backdrop-filter: blur(10px) saturate(140%); pointer-events:none; box-shadow: 0 4px 10px rgba(0,0,0,.24); }',
        'body.' + BODY_CLASS + '[' + RATING_STYLE_ATTR + '="color"] .nfx-card-rating[data-score="1"]  { color:#ff4444 !important; border-color:rgba(255,68,68,.35) !important; }',
        'body.' + BODY_CLASS + '[' + RATING_STYLE_ATTR + '="color"] .nfx-card-rating[data-score="2"]  { color:#ff6633 !important; border-color:rgba(255,102,51,.35) !important; }',
        'body.' + BODY_CLASS + '[' + RATING_STYLE_ATTR + '="color"] .nfx-card-rating[data-score="3"]  { color:#ff8800 !important; border-color:rgba(255,136,0,.35) !important; }',
        'body.' + BODY_CLASS + '[' + RATING_STYLE_ATTR + '="color"] .nfx-card-rating[data-score="4"]  { color:#ffaa00 !important; border-color:rgba(255,170,0,.35) !important; }',
        'body.' + BODY_CLASS + '[' + RATING_STYLE_ATTR + '="color"] .nfx-card-rating[data-score="5"]  { color:#ffcc00 !important; border-color:rgba(255,204,0,.35) !important; }',
        'body.' + BODY_CLASS + '[' + RATING_STYLE_ATTR + '="color"] .nfx-card-rating[data-score="6"]  { color:#ddee00 !important; border-color:rgba(221,238,0,.35) !important; }',
        'body.' + BODY_CLASS + '[' + RATING_STYLE_ATTR + '="color"] .nfx-card-rating[data-score="7"]  { color:#aadd00 !important; border-color:rgba(170,221,0,.35) !important; }',
        'body.' + BODY_CLASS + '[' + RATING_STYLE_ATTR + '="color"] .nfx-card-rating[data-score="8"]  { color:#66cc33 !important; border-color:rgba(102,204,51,.35) !important; }',
        'body.' + BODY_CLASS + '[' + RATING_STYLE_ATTR + '="color"] .nfx-card-rating[data-score="9"]  { color:#33bb33 !important; border-color:rgba(51,187,51,.35) !important; }',
        'body.' + BODY_CLASS + '[' + RATING_STYLE_ATTR + '="color"] .nfx-card-rating[data-score="10"] { color:#00bb44 !important; border-color:rgba(0,187,68,.35) !important; }',
        'body.' + BODY_CLASS + '[' + RATING_STYLE_ATTR + '="mono"] .nfx-card-rating { color:rgba(255,255,255,.96) !important; background:rgba(255,255,255,.12) !important; border-color:rgba(255,255,255,.18) !important; }',
        'body.' + BODY_CLASS + '[' + BADGE_ATTR + '="off"] .nfx-card-logo { display:none !important; }',
        'body.' + BODY_CLASS + '[' + RATING_ATTR + '="off"] .nfx-card-rating { display:none !important; }',
        'body.' + BODY_CLASS + '[' + BACKDROP_ATTR + '="off"] .nfx-card-overlay { display:flex !important; background:transparent !important; padding:5em 1em 1em !important; border-radius:0 0 1.55em 1.55em !important; }',
        'body.' + BODY_CLASS + '[' + BACKDROP_ATTR + '="off"] .nfx-card-rating { display:inline-flex !important; }',
        'body.' + BODY_CLASS + '[' + BACKDROP_ATTR + '="off"] .nfx-card-logo { display:inline-flex !important; }',
        'body.' + BODY_CLASS + '[' + BADGE_ATTR + '="off"][' + BACKDROP_ATTR + '="off"] .nfx-card-logo { display:none !important; }',
        'body.' + BODY_CLASS + '[' + RATING_ATTR + '="off"][' + BACKDROP_ATTR + '="off"] .nfx-card-rating { display:none !important; }',
        'body.' + BODY_CLASS + '[' + BACKDROP_ATTR + '="off"] .nfx-card-overlay__logo { max-height:2.2em !important; max-width:78% !important; margin-bottom:.24em !important; }',
        'body.' + BODY_CLASS + '[' + LOGO_SIZE_ATTR + '="xs"] .nfx-card-overlay__logo { max-width:50% !important; max-height:1.7em !important; }',
        'body.' + BODY_CLASS + '[' + LOGO_SIZE_ATTR + '="sm"] .nfx-card-overlay__logo { max-width:64% !important; max-height:1.95em !important; }',
        'body.' + BODY_CLASS + '[' + LOGO_SIZE_ATTR + '="lg"] .nfx-card-overlay__logo { max-width:90% !important; max-height:2.6em !important; }',
        'body.' + BODY_CLASS + '[' + LOGO_SIZE_ATTR + '="xl"] .nfx-card-overlay__logo { max-width:100% !important; max-height:3.1em !important; }',
        'body.' + BODY_CLASS + '[' + BACKDROP_ATTR + '="off"] .nfx-card-overlay__title { font-size: calc(.95em * var(--agnative-scale, 1)) !important; font-weight:800 !important; line-height:1.16 !important; white-space:normal !important; display:-webkit-box !important; -webkit-line-clamp:2 !important; -webkit-box-orient:vertical !important; overflow:hidden !important; }',
        'body.' + BODY_CLASS + '[' + BACKDROP_ATTR + '="off"] .nfx-card-overlay__meta { font-size: calc(.68em * var(--agnative-scale, 1)) !important; margin-top:.18em !important; opacity:.85 !important; white-space:normal !important; }',
        'body.' + BODY_CLASS + '[' + BACKDROP_ATTR + '="off"] .card__title { display:none !important; }',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .nfx-card-logo,',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .nfx-card-rating,',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .nfx-card-logo,',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .nfx-card-rating,',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="low"] .nfx-card-overlay,',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .nfx-card-overlay,',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .nfx-card-logo,',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .nfx-card-rating,',
        'body.' + BODY_CLASS + '[' + PERF_ATTR + '="ultra"] .nfx-card-overlay { background: transparent !important; }',


      ].join('\n');
      if (style.textContent !== text) style.textContent = text;
      if (!style.parentNode) {
        if (document.body) document.body.appendChild(style);
        else document.head.appendChild(style);
      }
      styleSignature = STYLE_ID;
    }

    function iconSearch() {
      return '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="11" cy="11" r="6.5" stroke="currentColor" stroke-width="2"></circle><path d="M16 16L21 21" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path></svg>';
    }

    function iconSettings() {
      return '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path stroke="none" d="M0 0h24v24H0z" fill="none"/><path d="M19.875 6.27a2.225 2.225 0 0 1 1.125 1.948v7.284c0 .809 -.443 1.555 -1.158 1.948l-6.75 4.27a2.269 2.269 0 0 1 -2.184 0l-6.75 -4.27a2.225 2.225 0 0 1 -1.158 -1.948v-7.285c0 -.809 .443 -1.554 1.158 -1.947l6.75 -3.98a2.33 2.33 0 0 1 2.25 0l6.75 3.98h-.033"/><path d="M9 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0"/></svg>';
    }

    function iconProfile() {
      return '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><circle cx="12" cy="8" r="4.1" stroke="currentColor" stroke-width="2"></circle><path d="M4 20c0-3.9 3.8-6 8-6s8 2.1 8 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path></svg>';
    }

    function iconFavorite() {
      return '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M7 3.5H15.5C17.433 3.5 19 5.067 19 7V21L12 17.1L5 21V7C5 5.067 6.567 3.5 8.5 3.5H7Z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"></path></svg>';
    }

    function iconSync() {
      return '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M20 12a8 8 0 0 0-13.66-5.66" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path><path d="M4 5v4h4" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path><path d="M4 12a8 8 0 0 0 13.66 5.66" stroke="currentColor" stroke-width="2" stroke-linecap="round"></path><path d="M20 19v-4h-4" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path></svg>';
    }

    function iconPlayer() {
      return '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><rect x="3" y="6" width="18" height="12" rx="2" stroke="currentColor" stroke-width="2"></rect><path d="M10 9.5L15 12L10 14.5V9.5Z" fill="currentColor"></path></svg>';
    }

    function iconData() {
      return '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><ellipse cx="12" cy="6" rx="7" ry="3" stroke="currentColor" stroke-width="2"></ellipse><path d="M5 6V18C5 19.66 8.13 21 12 21C15.87 21 19 19.66 19 18V6" stroke="currentColor" stroke-width="2"></path><path d="M5 12C5 13.66 8.13 15 12 15C15.87 15 19 13.66 19 12" stroke="currentColor" stroke-width="2"></path></svg>';
    }

    function iconBackward() {
      return '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M15 18L9 12L15 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path></svg>';
    }

    function iconEdit() {
      return '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17V21H7L17 11L13 7L3 17Z"/><path d="M14 6L18 10"/></svg>';
    }

    function iconCircleLetter(letter) {
      var ch = (letter || '').charAt(0).toUpperCase() || '·';
      return '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">'
        + '<circle cx="12" cy="12" r="9.5" stroke="currentColor" stroke-width="2"/>'
        + '<text x="12" y="16" text-anchor="middle" font-size="11" font-weight="700" fill="currentColor">' + escapeHtml(ch) + '</text>'
        + '</svg>';
    }

    function pickLeftdockIcon(action, label) {
      var a = (action || '').toLowerCase();
      if (a === 'search') return iconSearch();
      if (a === 'favorite' || a === 'bookmarks') return iconFavorite();
      if (a === 'settings') return iconSettings();
      if (a === 'edit' || a === 'more') return iconEdit();
      return iconCircleLetter(label);
    }

    function iconHome() {
      return '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M3 9L12 2L21 9V20C21 20.5304 20.7893 21.0391 20.4142 21.4142C20.0391 21.7893 19.5304 22 19 22H5C4.46957 22 3.96086 21.7893 3.58579 21.4142C3.21071 21.0391 3 20.5304 3 20V9Z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path><path d="M9 22V12H15V22" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path></svg>';
    }

    function getProfileButtonHtml() {
      try {
        var permit = window.Lampa && Lampa.Account && Lampa.Account.Permit ? Lampa.Account.Permit : null;
        var profile = permit && permit.account ? permit.account.profile : null;
        var icon = profile && profile.icon ? profile.icon : '';
        var protocol = window.Lampa && Lampa.Utils && typeof Lampa.Utils.protocol === 'function' ? Lampa.Utils.protocol() : '';
        var domain = window.Lampa && Lampa.Manifest ? Lampa.Manifest.cub_domain : '';
        if (icon && protocol && domain) {
          return '<img class="agnative-topnav-right__profile-img" src="' + protocol + domain + '/img/profiles/' + icon + '.png" alt="profile">';
        }
      } catch (e) { }
      return iconProfile();
    }

    function triggerSelectorEvent(node, eventName) {
      if (!node || !eventName) return false;
      try {
        if (window.$) {
          $(node).trigger(eventName);
          return true;
        }
      } catch (e) { }
      return false;
    }

    function triggerSelectorEnter(node) {
      if (!node) return false;
      if (triggerSelectorEvent(node, 'hover:enter')) return true;
      clickNode(node);
      return true;
    }

    function normalizeTopnavAction(action) {
      var value = String(action || '').trim().toLowerCase();
      if (!value) return '';
      if (value === 'release' || value === 'releases') return 'relise';
      if (value === 'bookmarks') return 'favorite';
      if (value === 'schedule') return 'timetable';
      if (value === 'collection' || value === 'collections') return 'catalog';
      return value;
    }

    function clickNode(node) {
      if (!node) return;
      try {
        if (typeof node.click === 'function') node.click();
        else node.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      } catch (e) { }
    }

    function getMenuItem(action) {
      action = normalizeTopnavAction(action);
      return qs('.menu .menu__item.selector[data-action="' + action + '"]');
    }

    function triggerMenuAction(action) {
      action = normalizeTopnavAction(action);
      try {
        if (!window.Lampa) return false;
        var nativeMenuItem = getMenuItem(action);
        if (nativeMenuItem && triggerSelectorEnter(nativeMenuItem)) return true;

        var Storage = Lampa.Storage;
        var Lang = Lampa.Lang;
        if (!Storage || !Lang || !Lampa.Activity) return false;

        if (action === 'movie' || action === 'tv' || action === 'anime') {
          Lampa.Activity.push({
            url: action,
            title: (action === 'movie' ? Lang.translate('menu_movies') : action === 'anime' ? Lang.translate('menu_anime') : Lang.translate('menu_tv')) + ' - ' + Storage.field('source').toUpperCase(),
            component: 'category',
            source: action === 'anime' ? 'cub' : Storage.field('source'),
            page: 1
          });
          return true;
        }

        if (action === 'cartoon') {
          Lampa.Activity.push({
            url: 'movie',
            title: Lang.translate('menu_multmovie') + ' - ' + Storage.field('source').toUpperCase(),
            component: 'category',
            genres: 16,
            page: 1
          });
          return true;
        }

        if (action === 'main') {
          Lampa.Activity.push({
            url: '',
            title: Lang.translate('title_main') + ' - ' + Storage.field('source').toUpperCase(),
            component: 'main',
            source: Storage.field('source')
          });
          return true;
        }
      } catch (e) { }
      return false;
    }

    function triggerSearch() {
      closeControlPanel(false);
      try {
        var menuItem = getMenuItem('search');
        if (menuItem && triggerSelectorEnter(menuItem)) return true;

        if (window.Lampa && Lampa.Search && typeof Lampa.Search.open === 'function') {
          Lampa.Search.open({});
          return true;
        }
      } catch (e) { }
      return false;
    }

    function triggerSettings() {
      closeControlPanel(false);
      try {
        var menuItem = getMenuItem('settings');
        if (menuItem) {
          triggerSelectorEnter(menuItem);
          return true;
        }

        if (window.Lampa && Lampa.ParentalControl && typeof Lampa.ParentalControl.personal === 'function') {
          Lampa.ParentalControl.personal('settings', function () {
            var nativeBtn = qs('.head__settings, .settings-icon-holder, .head__action.open--settings, .open--settings');
            if (nativeBtn) {
              triggerSelectorEnter(nativeBtn);
              return;
            }
            if (Lampa.Controller && typeof Lampa.Controller.toggle === 'function') {
              Lampa.Controller.toggle('settings');
            }
          }, false, true);
          return true;
        }
      } catch (e) { }
      return false;
    }

    function openSettingsComponent(componentName) {
      try {
        if (!window.Lampa) return false;
        if (Lampa.Controller && typeof Lampa.Controller.toggle === 'function') {
          Lampa.Controller.toggle('settings');
        }
        if (Lampa.Settings && typeof Lampa.Settings.create === 'function') {
          setTimeout(function () {
            try {
              Lampa.Settings.create(componentName);
            } catch (e) {
              if (componentName !== 'more') Lampa.Settings.create('more');
            }
          }, 40);
          return true;
        }
      } catch (e) { }
      return triggerSettings();
    }

    function triggerSyncSettings() {
      closeControlPanel(false);
      return openSettingsComponent('account');
    }

    function triggerPlayerSettings() {
      closeControlPanel(false);
      return openSettingsComponent('player');
    }

    function triggerCacheDataSettings() {
      closeControlPanel(false);
      return openSettingsComponent('data');
    }

    function triggerFavorite() {
      closeControlPanel(false);
      try {
        var menuItem = getMenuItem('favorite');
        if (menuItem && triggerSelectorEnter(menuItem)) return true;

        if (window.Lampa && Lampa.ParentalControl && typeof Lampa.ParentalControl.personal === 'function' && Lampa.Activity && Lampa.Lang) {
          Lampa.ParentalControl.personal('bookmarks', function () {
            Lampa.Activity.push({ component: 'bookmarks', title: Lampa.Lang.translate('settings_input_links') });
          }, false, true);
          return true;
        }
      } catch (e) { }
      return false;
    }

    function langText(key, fallback) {
      try {
        if (window.Lampa && Lampa.Lang && typeof Lampa.Lang.translate === 'function') {
          var value = Lampa.Lang.translate(key);
          if (value && value !== key) return value;
        }
      } catch (e) { }
      return fallback;
    }

    function triggerProfile() {
      closeControlPanel(false);
      try {
        var openProfilesDirect = function () {
          if (window.Lampa && Lampa.Account && Lampa.Account.Profile && typeof Lampa.Account.Profile.select === 'function') {
            Lampa.Account.Profile.select(function () {
              if (window.Lampa && Lampa.Controller && typeof Lampa.Controller.toggle === 'function') {
                Lampa.Controller.toggle('head');
              }
            });
            return true;
          }

          if (window.Lampa && Lampa.Account && typeof Lampa.Account.showProfiles === 'function') {
            Lampa.Account.showProfiles(function () {
              if (window.Lampa && Lampa.Controller && typeof Lampa.Controller.toggle === 'function') {
                Lampa.Controller.toggle('head');
              }
            });
            return true;
          }
          return false;
        };

        var nativeBtn = qs('.head__action.open--profile, .open--profile');
        if (nativeBtn) {
          triggerSelectorEnter(nativeBtn);
          setTimeout(function () {
            if (!document.body) return;
            if (document.body.classList.contains('selectbox--open')) return;
            openProfilesDirect();
          }, 80);
          return true;
        }

        return openProfilesDirect();
      } catch (e) { }
      return false;
    }

    function consumeEvent(e) {
      if (!e) return false;
      if (e.preventDefault) e.preventDefault();
      if (e.stopPropagation) e.stopPropagation();
      if (e.stopImmediatePropagation) e.stopImmediatePropagation();
      return false;
    }

    function markSwallowClick(ms) {
      swallowClickUntil = Date.now() + (typeof ms === 'number' ? ms : 260);
    }

    function bindControlPanelOutsideClose() {
      if (controlPanelOutsideHandler || !document || !document.addEventListener) return;

      controlPanelOutsideHandler = function (e) {
        if (!controlPanelOpen) return;
        var target = e && e.target;
        if (!target) return;
        if (target.closest && target.closest('.agnative-control-panel')) return;
        if (target.closest && target.closest('.agnative-topnav-clock')) return;
        closeControlPanel(true);
        markSwallowClick(280);
        consumeEvent(e);
      };

      controlPanelSwallowHandler = function (e) {
        if (Date.now() >= swallowClickUntil) return;
        consumeEvent(e);
      };

      document.addEventListener('mousedown', controlPanelOutsideHandler, true);
      document.addEventListener('touchstart', controlPanelOutsideHandler, true);
      document.addEventListener('click', controlPanelSwallowHandler, true);
    }

    function unbindControlPanelOutsideClose() {
      if (!controlPanelOutsideHandler) return;
      document.removeEventListener('mousedown', controlPanelOutsideHandler, true);
      document.removeEventListener('touchstart', controlPanelOutsideHandler, true);
      document.removeEventListener('click', controlPanelSwallowHandler, true);
      controlPanelOutsideHandler = null;
      controlPanelSwallowHandler = null;
    }

    function ensureControlPanelController(panel) {
      if (controlPanelControllerReady || !window.Lampa || !Lampa.Controller || !Lampa.Controller.add || !window.$) return;
      controlPanelControllerReady = true;

      Lampa.Controller.add('agnative_control_panel', {
        toggle: function () {
          var view = $(panel);
          var target = qs('.agnative-control-panel__tile.selected', panel) || qs('.agnative-control-panel__tile.selector', panel);
          Lampa.Controller.collectionSet(view);
          Lampa.Controller.collectionFocus(target || false, view, true);
        },
        up: function () { if (window.Navigator && Navigator.move) Navigator.move('up'); },
        down: function () { if (window.Navigator && Navigator.move) Navigator.move('down'); },
        left: function () { if (window.Navigator && Navigator.move) Navigator.move('left'); },
        right: function () { if (window.Navigator && Navigator.move) Navigator.move('right'); },
        back: function () { closeControlPanel(true); }
      });
    }

    function ensureControlPanel(head) {
      if (!controlPanelEnabled()) return null;
      if (!head) return null;
      var panel = qs('.agnative-control-panel', head);
      if (!panel) {
        panel = document.createElement('div');
        panel.className = 'agnative-control-panel';
        panel.setAttribute('aria-hidden', 'true');
        head.appendChild(panel);
      }

      panel.innerHTML = '<div class="agnative-control-panel__title">' + escapeHtml(langText('settings_cub_account', 'Account')) + '</div><div class="agnative-control-panel__grid"></div>';
      var grid = qs('.agnative-control-panel__grid', panel);
      if (!grid) return panel;

      [
        { role: 'settings', title: langText('title_settings', 'Settings'), icon: iconSettings(), handler: triggerSettings },
        { role: 'sync', title: langText('settings_cub_sync', 'Synchronization'), icon: iconSync(), handler: triggerSyncSettings },
        { role: 'player', title: langText('settings_main_player', 'Player'), icon: iconPlayer(), handler: triggerPlayerSettings },
        { role: 'data', title: langText('settings_rest_cache_all', 'Cache & Data'), icon: iconData(), handler: triggerCacheDataSettings }
      ].forEach(function (def) {
        var tile = document.createElement('div');
        tile.className = 'agnative-control-panel__tile selector';
        tile.setAttribute('data-role', def.role);
        tile.setAttribute('data-selector', 'true');
        tile.setAttribute('tabindex', '0');
        tile.innerHTML = '<span class="agnative-control-panel__icon">' + def.icon + '</span><span class="agnative-control-panel__label">' + escapeHtml(def.title) + '</span>';
        bindAction(tile, function () {
          closeControlPanel(true);
          def.handler();
        });
        grid.appendChild(tile);
      });

      ensureControlPanelController(panel);
      return panel;
    }

    function openControlPanel(head) {
      var panel = ensureControlPanel(head || qs('.head__body') || qs('.head'));
      if (!panel) return false;
      if (controlPanelOpen) return true;

      controlPanelOpen = true;
      panel.classList.add('is-open');
      panel.setAttribute('aria-hidden', 'false');
      bindControlPanelOutsideClose();

      try {
        if (window.Lampa && Lampa.Controller && typeof Lampa.Controller.enabled === 'function') {
          var current = Lampa.Controller.enabled();
          controlPanelPrevController = current && current.name ? current.name : '';
        }
        if (window.Lampa && Lampa.Controller && typeof Lampa.Controller.toggle === 'function') {
          Lampa.Controller.toggle('agnative_control_panel');
        }
      } catch (e) { }
      return true;
    }

    function closeControlPanel(restoreController) {
      var panel = qs('.agnative-control-panel');
      if (!panel || !controlPanelOpen) return false;

      controlPanelOpen = false;
      panel.classList.remove('is-open');
      panel.setAttribute('aria-hidden', 'true');
      unbindControlPanelOutsideClose();

      try {
        if (restoreController && controlPanelPrevController && window.Lampa && Lampa.Controller && typeof Lampa.Controller.toggle === 'function') {
          Lampa.Controller.toggle(controlPanelPrevController);
        }
      } catch (e) { }

      return true;
    }

    function triggerClockActions(head) {
      if (!controlPanelEnabled()) {
        closeControlPanel(false);
        return false;
      }
      if (controlPanelOpen) return closeControlPanel(true);
      return openControlPanel(head);
    }

    function bindAction(btn, fn) {
      if (!btn || !fn) return;
      var busy = false;
      function run(e) {
        if (busy) return false;
        busy = true;
        setTimeout(function () { busy = false; }, 180);
        if (e && e.preventDefault) e.preventDefault();
        if (e && e.stopPropagation) e.stopPropagation();
        fn();
        return false;
      }
      btn.addEventListener('click', run);
      btn.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') run(e);
      });
      btn.addEventListener('mouseenter', function () { btn.classList.add('hover'); });
      btn.addEventListener('mouseleave', function () { btn.classList.remove('hover'); });
      if (window.$) {
        try {
          $(btn).off('.agnativeTopnavAction');
          $(btn).on('hover:enter.agnativeTopnavAction', run);
          $(btn).on('hover:focus.agnativeTopnavAction hover:hover.agnativeTopnavAction', function () {
            btn.classList.add('focus');
          });
          $(btn).on('hover:blur.agnativeTopnavAction hover:out.agnativeTopnavAction', function () {
            btn.classList.remove('focus');
          });
        } catch (e) { }
      }
    }

    function bindMenu(btn, actionName, sourceNode) {
      if (!btn) return;
      var busy = false;
      function run(e) {
        if (busy) return false;
        busy = true;
        setTimeout(function () { busy = false; }, 180);
        if (e && e.preventDefault) e.preventDefault();
        if (e && e.stopPropagation) e.stopPropagation();
        if (actionName && triggerMenuAction(actionName)) return;
        if (sourceNode) clickNode(sourceNode);
        return false;
      }
      btn.addEventListener('click', run);
      btn.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') run(e);
      });
      btn.addEventListener('mouseenter', function () { btn.classList.add('hover'); });
      btn.addEventListener('mouseleave', function () { btn.classList.remove('hover'); });
      if (window.$) {
        try {
          $(btn).off('.agnativeTopnavMenu');
          $(btn).on('hover:enter.agnativeTopnavMenu', run);
          $(btn).on('hover:focus.agnativeTopnavMenu hover:hover.agnativeTopnavMenu', function () {
            btn.classList.add('focus');
          });
          $(btn).on('hover:blur.agnativeTopnavMenu hover:out.agnativeTopnavMenu', function () {
            btn.classList.remove('focus');
          });
        } catch (e) { }
      }
    }

    function forwardWheelBelowTopnav(e) {
      if (e.__agnativeForwardedWheel) return;
      var head = qs('.head');
      if (!head) return;
      var prev = head.style.pointerEvents;
      head.style.pointerEvents = 'none';
      var below = null;
      try { below = document.elementFromPoint(e.clientX, e.clientY); } catch (err) { }
      head.style.pointerEvents = prev;
      if (!below || head.contains(below)) return;
      var WE = window.WheelEvent;
      if (typeof WE !== 'function') return;
      try {
        var clone = new WE('wheel', {
          bubbles: true,
          cancelable: true,
          deltaX: e.deltaX,
          deltaY: e.deltaY,
          deltaZ: e.deltaZ,
          deltaMode: e.deltaMode,
          clientX: e.clientX,
          clientY: e.clientY,
          ctrlKey: e.ctrlKey,
          shiftKey: e.shiftKey,
          altKey: e.altKey,
          metaKey: e.metaKey
        });
        clone.__agnativeForwardedWheel = true;
        below.dispatchEvent(clone);
        if (e.preventDefault) e.preventDefault();
        if (e.stopPropagation) e.stopPropagation();
      } catch (err) { }
    }

    function attachTopnavWheelForwarding() {
      var head = qs('.head');
      if (!head || head.__agnativeWheelBound) return;
      head.__agnativeWheelBound = true;
      head.addEventListener('wheel', forwardWheelBelowTopnav, { passive: false });
    }

    function neutralizeMenuController() {
      if (menuControllerNeutralized) return;
      if (!window.Lampa || !Lampa.Controller || typeof Lampa.Controller.add !== 'function') return;
      menuControllerNeutralized = true;
      try {
        Lampa.Controller.add('menu', {
          toggle: function () {
            try { Lampa.Controller.toggle('agnative_leftdock'); } catch (e) { }
          },
          update: function () { },
          left:  function () { try { Lampa.Controller.toggle('agnative_leftdock'); } catch (e) { } },
          right: function () { try { Lampa.Controller.toggle('content'); }          catch (e) { } },
          up:    function () { try { Lampa.Controller.toggle('agnative_leftdock'); } catch (e) { } },
          down:  function () { try { Lampa.Controller.toggle('content'); }          catch (e) { } },
          back:  function () { try { Lampa.Controller.toggle('content'); }          catch (e) { } }
        });
      } catch (e) {
        menuControllerNeutralized = false;
      }
    }

    function patchActivityPushForMenu() {
      if (activityPushPatched) return;
      if (!window.Lampa || !Lampa.Activity || typeof Lampa.Activity.push !== 'function') return;
      activityPushPatched = true;
      try {
        activityPushOriginal = Lampa.Activity.push.bind(Lampa.Activity);
        Lampa.Activity.push = function (params) {
          if (params && params.component === 'menu') {
            try { Lampa.Controller.toggle('agnative_leftdock'); } catch (e) { }
            return;
          }
          return activityPushOriginal(params);
        };
      } catch (e) {
        activityPushPatched = false;
        activityPushOriginal = null;
      }
    }

    function registerTopnavController(shell) {
      if (!shell || !window.Lampa || !Lampa.Controller || !window.$) return;
      if (topnavControllerReady || typeof Lampa.Controller.add !== 'function') return;
      topnavControllerReady = true;
      try {
        Lampa.Controller.add('head', {
          toggle: function () {
            var headEl = qs('.head__body') || qs('.head');
            if (!headEl) return;
            var view = $(headEl);
            var firstItem = qs('.agnative-topnav-shell__item.selector', headEl)
              || qs('.agnative-topnav-shell .selector', headEl)
              || qs('.selector', headEl);
            Lampa.Controller.collectionSet(view);
            Lampa.Controller.collectionFocus(firstItem || false, view, true);
          },
          update: function () { },
          left: function () {
            if (window.Navigator && Navigator.canmove && !Navigator.canmove('left')) {
              try { Lampa.Controller.toggle('agnative_leftdock'); } catch (e) { }
              return;
            }
            if (window.Navigator && Navigator.move) Navigator.move('left');
          },
          right: function () {
            if (window.Navigator && Navigator.move) Navigator.move('right');
          },
          up: function () { },
          down: function () {
            if (window.Navigator && Navigator.canmove && Navigator.canmove('down')) {
              Navigator.move('down');
              return;
            }
            try { Lampa.Controller.toggle('content'); } catch (e) { }
          },
          back: function () {
            try { Lampa.Controller.toggle('agnative_leftdock'); } catch (e) { }
          }
        });
      } catch (e) {
        topnavControllerReady = false;
      }
    }

    function showLeftdock() {
      var dock = qs('.agnative-leftdock');
      if (!dock) return;
      dock.classList.add('is-visible');
      if (leftdockHoverHideTimer) {
        clearTimeout(leftdockHoverHideTimer);
        leftdockHoverHideTimer = 0;
      }
    }

    function hideLeftdock(immediate, force) {
      var dock = qs('.agnative-leftdock');
      if (!dock) return;
      if (!force && window.Lampa && Lampa.Controller && typeof Lampa.Controller.enabled === 'function') {
        var enabled = Lampa.Controller.enabled();
        if (enabled && enabled.name === 'agnative_leftdock') return;
      }
      if (immediate) {
        if (leftdockHoverHideTimer) {
          clearTimeout(leftdockHoverHideTimer);
          leftdockHoverHideTimer = 0;
        }
        dock.classList.remove('is-visible');
        return;
      }
      if (leftdockHoverHideTimer) clearTimeout(leftdockHoverHideTimer);
      leftdockHoverHideTimer = setTimeout(function () {
        dock.classList.remove('is-visible');
        leftdockHoverHideTimer = 0;
      }, 220);
    }

    function scrollSettingsItemIntoView(item, scroller) {
      if (!item || !scroller) return;
      var scrollerRect = scroller.getBoundingClientRect();
      var itemRect = item.getBoundingClientRect();
      var pad = 18;
      if (itemRect.top < scrollerRect.top + pad) {
        scroller.scrollTop -= (scrollerRect.top + pad - itemRect.top);
      } else if (itemRect.bottom > scrollerRect.bottom - pad) {
        scroller.scrollTop += (itemRect.bottom - (scrollerRect.bottom - pad));
      }
    }

    function watchSettingsLifecycle() {
      if (settingsLifecycleObserver || typeof MutationObserver !== 'function' || !document.body) return;

      var attachInner = function () {
        var sb = qs('.settings__body');
        if (!sb || sb.__agnativeSettingsScrollObserver) return;
        var inner = new MutationObserver(function (muts) {
          for (var i = 0; i < muts.length; i++) {
            var m = muts[i];
            if (m.type !== 'attributes' || m.attributeName !== 'class') continue;
            var t = m.target;
            if (!t || !t.classList || !t.classList.contains('focus')) continue;
            scrollSettingsItemIntoView(t, sb);
          }
        });
        inner.observe(sb, {
          attributes: true,
          attributeFilter: ['class'],
          subtree: true
        });
        sb.__agnativeSettingsScrollObserver = inner;
      };

      var detachInner = function () {
        var sb = qs('.settings__body');
        if (sb && sb.__agnativeSettingsScrollObserver) {
          sb.__agnativeSettingsScrollObserver.disconnect();
          sb.__agnativeSettingsScrollObserver = null;
        }
      };

      settingsLifecycleObserver = new MutationObserver(function () {
        if (document.body.classList.contains('settings--open')) {
          setTimeout(attachInner, 80);
        } else {
          detachInner();
        }
      });
      settingsLifecycleObserver.observe(document.body, {
        attributes: true,
        attributeFilter: ['class']
      });
    }

    function disconnectSettingsLifecycle() {
      if (settingsLifecycleObserver) {
        settingsLifecycleObserver.disconnect();
        settingsLifecycleObserver = null;
      }
      var sb = qs('.settings__body');
      if (sb && sb.__agnativeSettingsScrollObserver) {
        sb.__agnativeSettingsScrollObserver.disconnect();
        sb.__agnativeSettingsScrollObserver = null;
      }
    }

    function observeMenuChanges() {
      var menuList = qs('.menu .menu__list');
      if (!menuList) return;
      if (menuListObservedNode === menuList && menuChangesObserver) return;
      if (menuChangesObserver) {
        menuChangesObserver.disconnect();
        menuChangesObserver = null;
      }
      menuListObservedNode = menuList;
      if (typeof MutationObserver !== 'function') return;
      menuChangesObserver = new MutationObserver(function () {
        if (menuRebuildTimer) clearTimeout(menuRebuildTimer);
        menuRebuildTimer = setTimeout(function () {
          menuRebuildTimer = 0;
          buildLeftdock();
          syncLeftdockActive();
        }, 80);
      });
      menuChangesObserver.observe(menuList, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['class']
      });
    }

    function disconnectMenuObserver() {
      if (menuChangesObserver) {
        menuChangesObserver.disconnect();
        menuChangesObserver = null;
      }
      menuListObservedNode = null;
      if (menuRebuildTimer) {
        clearTimeout(menuRebuildTimer);
        menuRebuildTimer = 0;
      }
    }

    function heroReadyForRouting() {
      if (!window.__AGNATIVE_HERO_CONTROLLER__) return false;
      if (!document.body || !document.body.classList.contains('agnative-has-hero')) return false;
      return !!document.querySelector('.agnative-hero');
    }

    function patchControllerToggleForLeftdock() {
      if (controllerTogglePatched) return;
      if (!window.Lampa || !Lampa.Controller || typeof Lampa.Controller.toggle !== 'function') return;
      controllerTogglePatched = true;
      try {
        controllerToggleOriginal = Lampa.Controller.toggle.bind(Lampa.Controller);
        Lampa.Controller.toggle = function (name) {
          if (name && name !== 'agnative_leftdock') hideLeftdock(true, true);
          try {
            if (name && heroReadyForRouting()) {
              var enabled = Lampa.Controller.enabled && Lampa.Controller.enabled();
              var current = enabled && enabled.name;
              if (name === 'head' && (current === 'items_line' || current === 'content')) {
                name = 'agnative_hero';
              } else if (name === 'content' && current === 'head') {
                name = 'agnative_hero';
              }
            }
          } catch (err) { }
          return controllerToggleOriginal(name);
        };
      } catch (e) {
        controllerTogglePatched = false;
        controllerToggleOriginal = null;
      }
    }

    function bindHeadMenuIconClick() {
      var btn = qs('.head__menu-icon');
      if (!btn || btn.__agnativeMenuIconBound) return;
      btn.__agnativeMenuIconBound = true;

      var lastTrigger = 0;
      var trigger = function (e) {
        var now = Date.now();
        if (now - lastTrigger < 250) {
          if (e && e.preventDefault) e.preventDefault();
          if (e && e.stopPropagation) e.stopPropagation();
          if (e && e.stopImmediatePropagation) e.stopImmediatePropagation();
          return;
        }
        lastTrigger = now;
        if (e && e.preventDefault) e.preventDefault();
        if (e && e.stopPropagation) e.stopPropagation();
        if (e && e.stopImmediatePropagation) e.stopImmediatePropagation();
        try {
          var enabled = (Lampa.Controller.enabled && Lampa.Controller.enabled()) || null;
          if (enabled && enabled.name === 'agnative_leftdock') {
            Lampa.Controller.toggle('content');
          } else {
            Lampa.Controller.toggle('agnative_leftdock');
          }
        } catch (err) { }
      };

      var swallow = function (e) {
        if (e && e.stopPropagation) e.stopPropagation();
        if (e && e.stopImmediatePropagation) e.stopImmediatePropagation();
      };

      btn.addEventListener('pointerup', trigger, true);
      btn.addEventListener('click', trigger, true);
      btn.addEventListener('touchstart', swallow, { capture: true, passive: true });
      btn.addEventListener('touchend', swallow, { capture: true, passive: true });
      btn.addEventListener('mousedown', swallow, true);
    }

    function buildLeftdock() {
      if (!document.body) return null;
      /* Movily header is on: its own header replaces the floating left dock, nothing to build */
      try { if (document.documentElement.classList.contains('movily-shell')) return null; } catch (e) {}
      var dock = qs('.agnative-leftdock');
      if (!dock) {
        dock = document.createElement('div');
        dock.className = 'agnative-leftdock';
        document.body.appendChild(dock);
      }

      var sourceMenu = qs('.menu');
      if (!sourceMenu) return dock;

      var inner = document.createElement('div');
      inner.className = 'agnative-leftdock__inner';

      Array.prototype.slice.call(sourceMenu.children).forEach(function (child) {
        if (!child || !child.classList) return;
        if (child.classList.contains('menu__case')) {
          var caseEl = document.createElement('div');
          caseEl.className = 'agnative-leftdock__case';
          qsa('.menu__item.selector', child).forEach(function (item) {
            if (item.classList.contains('hidden')) return;
            var _a = item.getAttribute('data-action');
            var _ln = qs('.menu__text, .menu__item-name, .menu__item-text', item);
            var _l = String(_ln ? _ln.textContent : item.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
            if (['feed','subscribe','subscriptions','subscription','notice','schedule','console','torrent','torrents'].indexOf(_a) !== -1) return;
            if (['стрічка','лента','feed','підписки','подписки','subscriptions','розклад','расписание','schedule','торренти','торренты','torrents','torrent'].indexOf(_l) !== -1) return;
            var btn = document.createElement('div');
            btn.className = 'agnative-leftdock__item selector';
            btn.setAttribute('data-selector', 'true');
            btn.setAttribute('tabindex', '0');
            var action = item.getAttribute('data-action');
            if (action) btn.setAttribute('data-action', action);
            btn.innerHTML = item.innerHTML;
            var labelNode = qs('.menu__text, .menu__item-name, .menu__item-text', btn);
            var label = labelNode ? (labelNode.textContent || '').trim() : '';
            var icoEl = qs('.menu__ico', btn);
            if (icoEl) {
              icoEl.innerHTML = pickLeftdockIcon(action, label || action);
            }
            (function (sourceItem) {
              bindAction(btn, function () { triggerSelectorEnter(sourceItem); });
            })(item);
            caseEl.appendChild(btn);
          });
          if (caseEl.children.length) inner.appendChild(caseEl);
        } else if (child.classList.contains('menu__split')) {
          var split = document.createElement('div');
          split.className = 'agnative-leftdock__split';
          inner.appendChild(split);
        }
      });

      dock.innerHTML = '';
      dock.appendChild(inner);

      registerLeftdockController(dock);
      bindLeftdockAutoScroll(dock);
      syncLeftdockActive();
      return dock;
    }

    function scrollLeftdockItemIntoView(item, dock) {
      if (!item || !dock) return;
      var dockRect = dock.getBoundingClientRect();
      var itemRect = item.getBoundingClientRect();
      var pad = 6;
      if (itemRect.top < dockRect.top + pad) {
        dock.scrollTop -= (dockRect.top + pad - itemRect.top);
      } else if (itemRect.bottom > dockRect.bottom - pad) {
        dock.scrollTop += (itemRect.bottom - (dockRect.bottom - pad));
      }
    }

    function bindLeftdockAutoScroll(dock) {
      if (!dock || dock.__agnativeAutoScrollObserver || typeof MutationObserver !== 'function') return;
      var observer = new MutationObserver(function (mutations) {
        for (var i = 0; i < mutations.length; i++) {
          var m = mutations[i];
          if (m.type !== 'attributes' || m.attributeName !== 'class') continue;
          var target = m.target;
          if (!target || !target.classList) continue;
          if (!target.classList.contains('agnative-leftdock__item')) continue;
          if (!target.classList.contains('focus')) continue;
          scrollLeftdockItemIntoView(target, dock);
        }
      });
      observer.observe(dock, {
        attributes: true,
        attributeFilter: ['class'],
        subtree: true
      });
      dock.__agnativeAutoScrollObserver = observer;
    }

    function syncLeftdockActive() {
      var dock = qs('.agnative-leftdock');
      if (!dock) return;
      qsa('.agnative-leftdock__item[data-action]', dock).forEach(function (btn) {
        btn.classList.remove('is-active');
        var source = getMenuItem(btn.getAttribute('data-action'));
        if (source && (source.classList.contains('active') || source.classList.contains('focus') || source.classList.contains('hover'))) {
          btn.classList.add('is-active');
        }
      });
    }

    function registerLeftdockController(dock) {
      if (leftdockControllerReady) return;
      if (!dock || !window.Lampa || !Lampa.Controller || typeof Lampa.Controller.add !== 'function' || !window.$) return;
      leftdockControllerReady = true;
      try {
        Lampa.Controller.add('agnative_leftdock', {
          toggle: function () {
            var d = qs('.agnative-leftdock');
            if (!d) return;
            showLeftdock();
            var view = $(d);
            var current = qs('.agnative-leftdock__item.is-active', d)
              || qs('.agnative-leftdock__item.selector', d);
            Lampa.Controller.collectionSet(view);
            Lampa.Controller.collectionFocus(current || false, view, true);
          },
          update: function () { },
          gone: function () {
            hideLeftdock(true, true);
          },
          up: function () {
            if (window.Navigator && Navigator.move) Navigator.move('up');
          },
          down: function () {
            if (window.Navigator && Navigator.move) Navigator.move('down');
          },
          left: function () { },
          right: function () {
            try { Lampa.Controller.toggle('content'); } catch (e) { }
          },
          back: function () {
            try { Lampa.Controller.toggle('content'); } catch (e) { }
          }
        });
      } catch (e) {
        leftdockControllerReady = false;
      }
    }

    function ensureRightDock(head) {
      if (!head) return null;
      var dock = qs('.agnative-topnav-rightdock', head);
      if (!dock) {
        dock = document.createElement('div');
        dock.className = 'agnative-topnav-rightdock';
        head.appendChild(dock);
      }
      return dock;
    }

    function ensureClock(head) {
      if (!head) return null;
      var dock = ensureRightDock(head) || head;
      var clock = qs('#' + CLOCK_ID, dock) || qs('#' + CLOCK_ID, head);
      if (!clock) {
        clock = document.createElement('div');
        clock.id = CLOCK_ID;
        clock.className = 'agnative-topnav-clock selector';
        clock.setAttribute('data-selector', 'true');
        clock.setAttribute('tabindex', '0');
        bindAction(clock, function () { triggerClockActions(head); });
      }
      if (clock.parentNode !== dock) dock.appendChild(clock);
      return clock;
    }

    function ensureProfileButton(head) {
      if (!head) return null;
      var dock = ensureRightDock(head) || head;
      var profileBtn = qs('.agnative-topnav-right__profile[data-role="profile"]', dock) || qs('.agnative-topnav-right__profile[data-role="profile"]', head);
      if (!profileBtn) {
        profileBtn = document.createElement('div');
        profileBtn.className = 'agnative-topnav-shell__item agnative-topnav-right__profile selector';
        profileBtn.setAttribute('data-role', 'profile');
        profileBtn.setAttribute('data-selector', 'true');
        profileBtn.setAttribute('tabindex', '0');
        bindAction(profileBtn, triggerProfile);
      }
      profileBtn.innerHTML = getProfileButtonHtml();
      if (profileBtn.parentNode !== dock) dock.appendChild(profileBtn);
      return profileBtn;
    }

    function updateClock() {
      var clock = document.getElementById(CLOCK_ID);
      if (!clock) return;
      var d = new Date();
      var text = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
      if (clockSecondsEnabled()) text += ':' + String(d.getSeconds()).padStart(2, '0');
      clock.textContent = text;
    }

    function startClock() {
      updateClock();
      if (clockTimer) return;
      var period = clockSecondsEnabled() ? 1000 : 1000 * 20;
      clockTimer = setInterval(updateClock, period);
    }

    function restartClock() {
      if (clockTimer) {
        clearInterval(clockTimer);
        clockTimer = null;
      }
      startClock();
    }

    function topnavEnabled() {
      try { return window.Lampa && Lampa.Storage.get(TOPNAV_ENABLE_KEY, 'on') !== 'off'; } catch (e) { return true; }
    }

    function getTopnavIconsOrder() {
      var v = 'end';
      try { v = Lampa.Storage.get(TOPNAV_ICONS_ORDER_KEY, 'end'); } catch (e) { }
      if (v !== 'start' && v !== 'split') v = 'end';
      return v;
    }

    function syncTopnavSize() {
      if (!document.body) return;
      var size = 'md';
      try { size = Lampa.Storage.get(TOPNAV_SIZE_KEY, 'xs'); } catch (e) { }
      if (!/^(xs|sm|md|lg|xl)$/.test(size)) size = 'md';
      document.body.setAttribute(TOPNAV_SIZE_ATTR, size);
    }

    function removeTopnavUi() {
      try {
        var shell = document.querySelector('.agnative-topnav-shell');
        if (shell) shell.remove();
        var dock = document.querySelector('.agnative-topnav-rightdock');
        if (dock) dock.remove();
        var clock = document.getElementById(CLOCK_ID);
        if (clock) clock.remove();
        var panel = document.querySelector('.agnative-control-panel');
        if (panel) panel.remove();
      } catch (e) { }
    }

    function patchTopnav() {
      // Snack TV draws its own header; only the burger is hooked up to the left menu here.
      removeTopnavUi();
      bindHeadMenuIconClick();
      return false;
      if (!topnavEnabled()) { removeTopnavUi(); return false; }
      var head = qs('.head__body') || qs('.head');
      if (!head) return false;

      attachTopnavWheelForwarding();
      bindHeadMenuIconClick();
      ensureClock(head);
      ensureProfileButton(head);
      startClock();

      var shell = qs('.agnative-topnav-shell', head);
      if (!shell) {
        shell = document.createElement('div');
        shell.className = 'agnative-topnav-shell';
        shell.innerHTML = '<div class="agnative-topnav-shell__inner"><div class="agnative-topnav-shell__items"></div><div class="agnative-topnav-shell__right"></div></div>';
      }
      if (shell.parentNode !== head || head.firstChild !== shell) {
        head.insertBefore(shell, head.firstChild);
      }

      var itemsWrap = qs('.agnative-topnav-shell__items', shell);
      var rightWrap = qs('.agnative-topnav-shell__right', shell);
      if (!itemsWrap || !rightWrap) return false;

      itemsWrap.innerHTML = '';
      rightWrap.innerHTML = '';

      getSelectedTopnavItems().forEach(function (def) {
        var sourceNode = getMenuItem(def.action);
        var btn = document.createElement('div');
        btn.className = 'agnative-topnav-shell__item selector';
        btn.setAttribute('data-action', def.action);
        btn.setAttribute('data-selector', 'true');
        btn.setAttribute('tabindex', '0');
        btn.textContent = def.label;
        bindMenu(btn, def.action, sourceNode);
        itemsWrap.appendChild(btn);
      });

      function buildIconButton(def) {
        var btn = document.createElement('div');
        btn.className = 'agnative-topnav-shell__item agnative-topnav-shell__item--icon selector';
        btn.setAttribute('data-role', def.role);
        btn.setAttribute('data-selector', 'true');
        btn.setAttribute('tabindex', '0');
        btn.innerHTML = def.svg;
        bindAction(btn, def.handler);
        return btn;
      }

      var searchDef = { role: 'search', svg: iconSearch(), handler: triggerSearch };
      var favoriteDef = { role: 'favorite', svg: iconFavorite(), handler: triggerFavorite };

      var order = getTopnavIconsOrder();
      var startDefs = [];
      var endDefs = [];
      if (order === 'start') {
        startDefs = [searchDef, favoriteDef];
      } else if (order === 'split') {
        startDefs = [searchDef];
        endDefs = [favoriteDef];
      } else {
        endDefs = [searchDef, favoriteDef];
      }
      // Settings icon (shown only when the clock control panel is off) always stays at the end.
      if (!controlPanelEnabled()) {
        endDefs.push({ role: 'settings', svg: iconSettings(), handler: triggerSettings });
      }

      var firstMenu = itemsWrap.firstChild;
      startDefs.forEach(function (def) {
        itemsWrap.insertBefore(buildIconButton(def), firstMenu);
      });
      endDefs.forEach(function (def) {
        rightWrap.appendChild(buildIconButton(def));
      });

      registerTopnavController(shell);

      qsa('.agnative-topnav-shell__item[data-action]', shell).forEach(function (btn) {
        btn.classList.remove('is-active');
        var source = getMenuItem(btn.getAttribute('data-action'));
        if (source && (source.classList.contains('active') || source.classList.contains('focus') || source.classList.contains('hover'))) {
          btn.classList.add('is-active');
        }
      });

      return true;
    }

    function pickImdbTrailerKeys(videos) {
      if (!videos || !videos.length) return [];
      var trailers = [];
      var promos = [];
      for (var i = 0; i < videos.length; i++) {
        var v = videos[i];
        if (!v || !v.id) continue;
        var t = (v.type || '').toLowerCase();
        if (t === 'trailer') trailers.push(v.id);
        else if (t === 'promotional' || t === 'promo') promos.push(v.id);
      }
      var out = [];
      var seen = {};
      function add(arr) {
        for (var j = 0; j < arr.length; j++) {
          if (!seen[arr[j]]) { seen[arr[j]] = 1; out.push(arr[j]); }
        }
      }
      add(trailers); add(promos);
      return out;
    }

    function fetchJsonWithTimeout(url, ms) {
      try {
        if (typeof fetch !== 'function') return Promise.reject(new Error('no fetch'));
        if (typeof AbortController === 'undefined') {
          return fetch(url).then(function (r) { return r.json(); });
        }
        var ctrl = new AbortController();
        var to = setTimeout(function () { try { ctrl.abort(); } catch (e) { } }, ms);
        function done() { clearTimeout(to); }
        return fetch(url, { signal: ctrl.signal })
          .then(function (r) { return r.json(); })
          .then(function (data) { done(); return data; }, function (err) { done(); throw err; });
      } catch (e) {
        return Promise.reject(e);
      }
    }

    function fetchImdbVideos(imdbId, callback) {
      if (!imdbId) return callback([]);
      var cacheKey = 'imdb_videos_v2/' + imdbId;
      if (cacheKey in heroTrailerCache) return callback(heroTrailerCache[cacheKey]);
      if (heroTrailerPending[cacheKey]) { heroTrailerPending[cacheKey].push(callback); return; }
      heroTrailerPending[cacheKey] = [callback];

      function finish(keys, persist) {
        var val = (keys && keys.length) ? keys : [];
        heroTrailerCache[cacheKey] = val;
        if (persist) { try { metaSet(cacheKey, val); } catch (e) {} }
        var cbs = heroTrailerPending[cacheKey] || [];
        delete heroTrailerPending[cacheKey];
        for (var i = 0; i < cbs.length; i++) {
          try { cbs[i](val); } catch (e) {}
        }
      }

      metaGet(cacheKey, function (persisted) {
        if (persisted !== undefined) {
          var arr = Array.isArray(persisted) ? persisted : [];
          heroTrailerCache[cacheKey] = arr;
          var cbs = heroTrailerPending[cacheKey] || [];
          delete heroTrailerPending[cacheKey];
          for (var i = 0; i < cbs.length; i++) {
            try { cbs[i](arr); } catch (e) {}
          }
          return;
        }
        var url = HERO_IMDB_API_BASE + '/titles/' + encodeURIComponent(imdbId) + '/videos?pageSize=50&types=trailer&types=promotional';
        fetchJsonWithTimeout(url, 9000).then(function (data) {
          if (data && data.error) { finish([], false); return; }
          finish(pickImdbTrailerKeys(data && data.videos), true);
        }, function () {
          var fallback = HERO_IMDB_API_BASE + '/titles/' + encodeURIComponent(imdbId) + '/videos?pageSize=50';
          fetchJsonWithTimeout(fallback, 9000).then(function (d2) {
            finish(pickImdbTrailerKeys(d2 && d2.videos), true);
          }, function () { finish([], false); });
        });
      });
    }

    function fetchHeroTrailer(tmdbId, type, callback, sourceItem) {
      if (!tmdbId) return callback([]);
      if (heroVideoCooldown) return callback([]);

      resolveImdbId(tmdbId, type, function (imdbId) {
        if (!imdbId) return callback([]);

        var resolved = heroReadResolvedTrailer(imdbId);
        if (resolved && resolved.key) {
          fetchImdbVideos(imdbId, function (all) {
            var queue = [resolved.key];
            for (var i = 0; i < all.length; i++) if (all[i] !== resolved.key) queue.push(all[i]);
            callback(queue);
          });
          return;
        }
        fetchImdbVideos(imdbId, callback);
      }, sourceItem);
    }

    function fetchLogo(id, type, callback) {
      if (!id) return callback(null);
      var lang = getLogoLang();
      var cacheKey = type + '/' + id + '/' + lang;

      if (cacheKey in logoCache) return callback(logoCache[cacheKey]);

      if (logoPending[cacheKey]) {
        logoPending[cacheKey].push(callback);
        return;
      }

      logoPending[cacheKey] = [callback];

      metaGet(cacheKey, function (persisted) {
        if (persisted !== undefined) {
          logoCache[cacheKey] = persisted;
          var cbs = logoPending[cacheKey] || [];
          delete logoPending[cacheKey];
          for (var i = 0; i < cbs.length; i++) cbs[i](persisted);
          return;
        }

        var langs = [lang];
        if (lang !== 'en') langs.push('en');
        langs.push('ja');   // anime often has its logo only in Japanese
        langs.push('null');

        var url = 'https://api.themoviedb.org/3/' + type + '/' + id +
          '/images?api_key=' + TMDB_KEY + '&include_image_language=' + langs.join(',');

        fetch(url).then(function (r) { return r.json(); }).then(function (data) {
          var logo = null;
          if (data.logos && data.logos.length) {
            var preferred = data.logos.filter(function (l) { return l.iso_639_1 === lang; });
            var english = data.logos.filter(function (l) { return l.iso_639_1 === 'en'; });
            var unlang = data.logos.filter(function (l) { return !l.iso_639_1; });
            var picked = preferred[0] || english[0] || unlang[0] || data.logos[0];
            if (picked && picked.file_path) {
              logo = {
                path: picked.file_path,
                width: picked.width,
                height: picked.height,
                iso_639_1: picked.iso_639_1 || null
              };
            }
          }
          logoCache[cacheKey] = logo;
          metaSet(cacheKey, logo);
          if (logo) imgPreload(logoImgUrl(logo.path));
          var cbs = logoPending[cacheKey] || [];
          delete logoPending[cacheKey];
          for (var i = 0; i < cbs.length; i++) cbs[i](logo);
        }).catch(function () {
          logoCache[cacheKey] = null;
          var cbs = logoPending[cacheKey] || [];
          delete logoPending[cacheKey];
          for (var i = 0; i < cbs.length; i++) cbs[i](null);
        });
      });
    }

    function logoImgUrl(logoPath) {
      /* SVG logos (TMDB keeps some) do not draw as a sized <img>: ask for the PNG TMDB renders from them */
      return Lampa.TMDB.image('t/p/w300' + String(logoPath || '').replace(/\.svg$/i, '.png'));
    }

    function fetchTitledBackdrop(id, type, callback) {
      if (!id) return callback(null);
      var lang = getLogoLang();
      var cacheKey = 'titled_backdrop/' + type + '/' + id + '/' + lang;

      if (cacheKey in titledBackdropCache) return callback(titledBackdropCache[cacheKey]);

      if (titledBackdropPending[cacheKey]) {
        titledBackdropPending[cacheKey].push(callback);
        return;
      }
      titledBackdropPending[cacheKey] = [callback];

      metaGet(cacheKey, function (persisted) {
        if (persisted !== undefined) {
          titledBackdropCache[cacheKey] = persisted;
          var cbs = titledBackdropPending[cacheKey] || [];
          delete titledBackdropPending[cacheKey];
          for (var i = 0; i < cbs.length; i++) cbs[i](persisted);
          return;
        }

        var langs = [lang];
        if (lang !== 'en') langs.push('en');

        var url = 'https://api.themoviedb.org/3/' + type + '/' + id +
          '/images?api_key=' + TMDB_KEY + '&include_image_language=' + langs.join(',');

        fetch(url).then(function (r) { return r.json(); }).then(function (data) {
          var path = null;
          if (data.backdrops && data.backdrops.length) {
            var preferred = data.backdrops.filter(function (b) { return b.iso_639_1 === lang; });
            var english = data.backdrops.filter(function (b) { return b.iso_639_1 === 'en'; });
            var candidates = preferred.length ? preferred : english;
            if (candidates.length) {
              candidates.sort(function (a, b) { return (b.vote_average || 0) - (a.vote_average || 0); });
              path = candidates[0].file_path;
            }
          }
          titledBackdropCache[cacheKey] = path;
          metaSet(cacheKey, path);
          if (path) imgPreload(Lampa.TMDB.image('t/p/' + getBackdropQuality() + path));
          var cbs = titledBackdropPending[cacheKey] || [];
          delete titledBackdropPending[cacheKey];
          for (var i = 0; i < cbs.length; i++) cbs[i](path);
        }).catch(function () {
          titledBackdropCache[cacheKey] = null;
          var cbs = titledBackdropPending[cacheKey] || [];
          delete titledBackdropPending[cacheKey];
          for (var i = 0; i < cbs.length; i++) cbs[i](null);
        });
      });
    }

    function fetchCleanPoster(id, type, callback) {
      var cacheKey = 'poster/' + type + '/' + id;
      if (cacheKey in posterCache) return callback(posterCache[cacheKey]);

      if (posterPending[cacheKey]) { posterPending[cacheKey].push(callback); return; }
      posterPending[cacheKey] = [callback];

      metaGet(cacheKey, function (persisted) {
        if (persisted !== undefined) {
          posterCache[cacheKey] = persisted;
          var cbs = posterPending[cacheKey] || [];
          delete posterPending[cacheKey];
          for (var i = 0; i < cbs.length; i++) cbs[i](persisted);
          return;
        }

        var url = 'https://api.themoviedb.org/3/' + type + '/' + id +
          '/images?api_key=' + TMDB_KEY + '&include_image_language=null';

        fetch(url).then(function (r) { return r.json(); }).then(function (data) {
          var path = null;
          if (data.posters && data.posters.length) {
            var neutrals = data.posters.filter(function (p) { return !p.iso_639_1; });
            var picked = neutrals[0] || data.posters[0];
            if (picked && picked.file_path) path = picked.file_path;
          }
          posterCache[cacheKey] = path;
          metaSet(cacheKey, path);
          if (path) imgPreload(Lampa.TMDB.image('t/p/' + getPosterQuality() + path));
          var cbs = posterPending[cacheKey] || [];
          delete posterPending[cacheKey];
          for (var i = 0; i < cbs.length; i++) cbs[i](path);
        }).catch(function () {
          posterCache[cacheKey] = null;
          var cbs = posterPending[cacheKey] || [];
          delete posterPending[cacheKey];
          for (var i = 0; i < cbs.length; i++) cbs[i](null);
        });
      });
    }

    function isSursButtonCard(cardEl) {
      if (!cardEl || !cardEl.classList) return false;
      return cardEl.classList.contains('card--button-compact') ||
             cardEl.classList.contains('streaming-card--button-compact') ||
             cardEl.classList.contains('card--genre-compact');
    }

    function switchCardToBackdrop(cardEl) {
      if (cardEl.getAttribute('data-nfx-switched')) return;
      if (isSursButtonCard(cardEl)) {
        cardEl.setAttribute('data-nfx-switched', 'surs');
        return;
      }
      cardEl.setAttribute('data-nfx-switched', '1');

      var data = extractCardData(cardEl);
      if (!data) return;

      var perfLevel = resolvePerfLevel();
      var isUltra = perfLevel === 'ultra';
      var cardImageMode = getCardImageMode();

      var imgEl = cardEl.querySelector('.card__img');
      var useHorizontal = backdropEnabled();

      function setImgUrl(url) {
        if (!imgEl) return;
        if (imgEl.tagName === 'IMG') {
          imgLoad(url, function (src) {
            imgEl.onload = function () { if (src !== url) URL.revokeObjectURL(src); };
            imgEl.onerror = function () { if (src !== url) URL.revokeObjectURL(src); };
            imgEl.src = src;
            imgEl.style.objectFit = 'cover';
            imgEl.style.objectPosition = 'center';
          });
        } else {
          imgLoad(url, function (src) {
            var prev = imgEl.getAttribute('data-nfx-blob');
            if (prev) URL.revokeObjectURL(prev);
            if (src !== url) imgEl.setAttribute('data-nfx-blob', src);
            imgEl.style.backgroundImage = 'url(' + src + ')';
            imgEl.style.backgroundSize = 'cover';
            imgEl.style.backgroundPosition = 'center';
          });
        }
      }

      if (imgEl && cardImageMode === 'backdrop') {
        if (imgEl.tagName === 'IMG') {
          if (!imgEl.hasAttribute('data-nfx-original-src')) {
            imgEl.setAttribute('data-nfx-original-src', imgEl.getAttribute('src') || '');
          }
        } else if (!imgEl.hasAttribute('data-nfx-original-bg')) {
          imgEl.setAttribute('data-nfx-original-bg', imgEl.style.backgroundImage || '');
        }
        if (useHorizontal) {
          if (data.backdrop_path) {
            setImgUrl(Lampa.TMDB.image('t/p/' + getBackdropQuality() + data.backdrop_path));
          }
        } else {
          var bTmdbType = data.name ? 'tv' : 'movie';
          if (data.poster_path) {
            setImgUrl(Lampa.TMDB.image('t/p/' + getPosterQuality() + data.poster_path));
          }
          if (data.id) {
            fetchCleanPoster(data.id, bTmdbType, function (cleanPath) {
              if (cleanPath) {
                setImgUrl(Lampa.TMDB.image('t/p/' + getPosterQuality() + cleanPath));
              } else if (data.backdrop_path) {
                setImgUrl(Lampa.TMDB.image('t/p/' + getBackdropQuality() + data.backdrop_path));
              }
            });
          } else if (data.backdrop_path) {
            setImgUrl(Lampa.TMDB.image('t/p/' + getBackdropQuality() + data.backdrop_path));
          }
        }
      }

      if (cardImageMode === 'poster') {
        if (imgEl) {
          if (imgEl.tagName === 'IMG') {
            if (!imgEl.hasAttribute('data-nfx-original-src')) {
              imgEl.setAttribute('data-nfx-original-src', imgEl.getAttribute('src') || '');
            }
          } else if (!imgEl.hasAttribute('data-nfx-original-bg')) {
            imgEl.setAttribute('data-nfx-original-bg', imgEl.style.backgroundImage || '');
          }
        }

        var pTmdbType = data.name ? 'tv' : 'movie';
        var pView = cardEl.querySelector('.card__view');
        var pVote = data.vote_average ? parseFloat(data.vote_average) : 0;
        var pYear = '';
        if (data.release_date) pYear = data.release_date.substring(0, 4);
        else if (data.first_air_date) pYear = data.first_air_date.substring(0, 4);
        var pGenreNames = getGenreNames(data);
        var pMetaLeft = [];
        if (pVote > 0) pMetaLeft.push('<span class="nfx-card-overlay__match">' + Math.round(pVote * 10) + '%</span>');
        if (pYear) pMetaLeft.push('<span>' + pYear + '</span>');
        var pMetaParts = [];
        if (pMetaLeft.length) pMetaParts.push(pMetaLeft.join(' '));
        if (pGenreNames.length) pMetaParts.push('<span>' + escapeHtml(pGenreNames.slice(0, 2).join(', ')) + '</span>');
        var pMetaHtml = pMetaParts.length ? '<div class="nfx-card-overlay__meta">' + pMetaParts.join('<span style="opacity:0.4"> · </span>') + '</div>' : '';

        function buildPosterOverlay() {
          if (!pView || pView.querySelector('.nfx-card-overlay')) return;
          var pLocalLang = getLogoLang();
          var pTitleText = data.title || data.name || '';
          var pPosterNonLocal = pTitleText && pLocalLang !== 'en' && data.original_language && data.original_language !== pLocalLang;
          var pTitleHtml = (logoTitleEnabled() && pPosterNonLocal) ? '<div class="nfx-card-overlay__local-title">' + escapeHtml(pTitleText) + '</div>' : '';
          if (pTitleHtml || pMetaHtml) {
            var pOverlay = document.createElement('div');
            pOverlay.className = 'nfx-card-overlay';
            pOverlay.innerHTML = pTitleHtml + pMetaHtml;
            pView.appendChild(pOverlay);
          }
          if (badgeEnabled() && (data.title || data.name)) {
            var pBadge = document.createElement('div');
            pBadge.className = 'nfx-card-logo';
            pBadge.textContent = data.name ? t('badge_tv') : t('badge_movie');
            pView.appendChild(pBadge);
          }
          if (ratingEnabled() && pVote > 0) {
            var pRating = document.createElement('div');
            pRating.className = 'nfx-card-rating';
            pRating.setAttribute('data-score', Math.min(10, Math.max(1, Math.round(pVote))));
            pRating.textContent = pVote.toFixed(1);
            pView.appendChild(pRating);
          }
        }

        if (useHorizontal && data.id && !isUltra) {
          if (data.poster_path) setImgUrl(Lampa.TMDB.image('t/p/' + getPosterQuality() + data.poster_path));
          fetchTitledBackdrop(data.id, pTmdbType, function (titledPath) {
            if (titledPath) {
              setImgUrl(Lampa.TMDB.image('t/p/' + getBackdropQuality() + titledPath));
            }
            buildPosterOverlay();
          });
        } else {
          if (data.poster_path) setImgUrl(Lampa.TMDB.image('t/p/' + getPosterQuality() + data.poster_path));
          buildPosterOverlay();
        }
        return;
      }

      var view = cardEl.querySelector('.card__view');
      if (!view || view.querySelector('.nfx-card-overlay')) return;

      var title = data.title || data.name || '';
      if (!title) {
        var titleEl = cardEl.querySelector('.card__title');
        if (titleEl) title = titleEl.textContent.trim();
      }

      var vote = data.vote_average ? parseFloat(data.vote_average) : 0;
      var year = '';
      if (data.release_date) year = data.release_date.substring(0, 4);
      else if (data.first_air_date) year = data.first_air_date.substring(0, 4);

      var overlay = document.createElement('div');
      overlay.className = 'nfx-card-overlay';

      var metaLeft = [];
      if (vote > 0) metaLeft.push('<span class="nfx-card-overlay__match">' + Math.round(vote * 10) + '%</span>');
      if (year) metaLeft.push('<span>' + year + '</span>');
      var genreNames = getGenreNames(data);
      var metaParts = [];
      if (metaLeft.length) metaParts.push(metaLeft.join(' '));
      if (genreNames.length) metaParts.push('<span>' + escapeHtml(genreNames.slice(0, 2).join(', ')) + '</span>');
      var metaHtml = metaParts.length ? '<div class="nfx-card-overlay__meta">' + metaParts.join('<span style="opacity:0.4"> · </span>') + '</div>' : '';

      var titleHtml = title ? '<div class="nfx-card-overlay__title">' + escapeHtml(title) + '</div>' : '';
      overlay.innerHTML = titleHtml + metaHtml;
      view.appendChild(overlay);

      var tmdbType = data.name ? 'tv' : 'movie';

      if (!isUltra) {
        fetchLogo(data.id, tmdbType, function (logo) {
          if (!logo) return;
          var titleDiv = overlay.querySelector('.nfx-card-overlay__title');
          if (titleDiv) {
            var img = document.createElement('img');
            img.className = 'nfx-card-overlay__logo';
            img.alt = title;
            img.loading = 'lazy';
            var logoUrl = logoImgUrl(logo.path);
            imgLoad(logoUrl, function (src) {
              img.onload = function () { if (src !== logoUrl) URL.revokeObjectURL(src); };
              img.onerror = function () { if (src !== logoUrl) URL.revokeObjectURL(src); img.style.display = 'none'; };
              img.src = src;
            });
            titleDiv.replaceWith(img);

            var logoLang = getLogoLang();
            var isNonLocalLogo = logoLang !== 'en' && logo.iso_639_1 && logo.iso_639_1 !== logoLang;
            if (logoTitleEnabled() && isNonLocalLogo && title) {
              var localTitle = document.createElement('div');
              localTitle.className = 'nfx-card-overlay__local-title';
              localTitle.textContent = title;
              img.parentNode.insertBefore(localTitle, img.nextSibling);
            }
          }
        });
      }

      if (badgeEnabled() && (data.title || data.name)) {
        var badge = document.createElement('div');
        badge.className = 'nfx-card-logo';
        badge.textContent = data.name ? t('badge_tv') : t('badge_movie');
        view.appendChild(badge);
      }

      if (ratingEnabled() && vote > 0) {
        var rating = document.createElement('div');
        rating.className = 'nfx-card-rating';
        rating.setAttribute('data-score', Math.min(10, Math.max(1, Math.round(vote))));
        rating.textContent = vote.toFixed(1);
        view.appendChild(rating);
      }
    }

    function extractEpisodeShowId(cardEl, data) {
      if (data) {
        if (data.serial && data.serial.id) return { id: data.serial.id, name: data.serial.name || data.serial.original_name || '' };
        if (data.show && data.show.id) return { id: data.show.id, name: data.show.name || data.show.original_name || '' };
        if (data.show_id) return { id: data.show_id, name: data.show_name || '' };
        if (data.tv_id) return { id: data.tv_id, name: data.tv_name || '' };
        if (data.source_id) return { id: data.source_id, name: data.source_name || '' };
        if (data.id && (data.name || data.original_name) && (data.first_air_date || data.episode_run_time || data.number_of_seasons)) {
          return { id: data.id, name: data.name || data.original_name };
        }
      }
      if (cardEl) {
        var titleEl = cardEl.querySelector('.card-episode__footer .card__title');
        if (titleEl) return { id: null, name: titleEl.textContent.trim() };
      }
      return null;
    }

    function switchEpisodeCardToBackdrop(cardEl) {
      if (!cardEl || cardEl.getAttribute('data-nfx-ep-switched')) return;
      cardEl.setAttribute('data-nfx-ep-switched', '1');
      if (isMobile()) return;
      if (resolvePerfLevel() === 'ultra') return;

      var body = cardEl.querySelector('.full-episode__body');
      if (!body) return;

      var fullEp = cardEl.querySelector('.full-episode');
      var numEl = cardEl.querySelector('.full-episode__num');
      if (fullEp && numEl && numEl.parentNode !== fullEp) {
        fullEp.appendChild(numEl);
      }

      var data = extractCardData(cardEl);
      var showInfo = extractEpisodeShowId(cardEl, data);

      if (body.querySelector('.nfx-episode-title') || body.querySelector('.nfx-episode-logo')) return;

      var titleEl = document.createElement('div');
      titleEl.className = 'nfx-episode-title';
      titleEl.textContent = (showInfo && showInfo.name) ? showInfo.name : '';
      if (titleEl.textContent) body.insertBefore(titleEl, body.firstChild);

      if (showInfo && showInfo.id) {
        fetchLogo(showInfo.id, 'tv', function (logo) {
          if (!logo) return;
          var host = cardEl.querySelector('.full-episode__body');
          if (!host) return;
          var existing = host.querySelector('.nfx-episode-title');
          var img = document.createElement('img');
          img.className = 'nfx-episode-logo';
          img.alt = showInfo.name || '';
          img.loading = 'lazy';
          var epLogoUrl = logoImgUrl(logo.path);
          imgLoad(epLogoUrl, function (src) {
            img.onload = function () { if (src !== epLogoUrl) URL.revokeObjectURL(src); };
            img.onerror = function () { if (src !== epLogoUrl) URL.revokeObjectURL(src); img.style.display = 'none'; };
            img.src = src;
          });
          if (existing) existing.replaceWith(img);
          else host.insertBefore(img, host.firstChild);
        });
      }
    }

    function processCards(container) {
      if (!container) return;
      var cards = container.querySelectorAll('.card');
      for (var i = 0; i < cards.length; i++) switchCardToBackdrop(cards[i]);
      var eps = container.querySelectorAll('.card-episode');
      for (var j = 0; j < eps.length; j++) switchEpisodeCardToBackdrop(eps[j]);
    }

    function injectExplorerBackButton(scope) {
      if (!scope || scope.nodeType !== 1) return;
      var filters = [];
      if (scope.classList && scope.classList.contains('torrent-filter')) {
        filters.push(scope);
      } else if (scope.querySelectorAll) {
        var found = scope.querySelectorAll('.torrent-filter');
        for (var k = 0; k < found.length; k++) filters.push(found[k]);
      }
      for (var i = 0; i < filters.length; i++) {
        var filter = filters[i];
        if (filter.__agnativeBackInjected) continue;
        if (filter.querySelector('.agnative-explorer-back')) continue;
        filter.__agnativeBackInjected = true;
        var btn = document.createElement('div');
        btn.className = 'simple-button selector agnative-explorer-back';
        btn.setAttribute('data-selector', 'true');
        btn.setAttribute('tabindex', '0');
        btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M14.5 5.5L8 12l6.5 6.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
        bindAction(btn, function () {
          try { if (window.Lampa && Lampa.Activity && Lampa.Activity.backward) Lampa.Activity.backward(); } catch (e) {}
        });
        filter.insertBefore(btn, filter.firstChild);
      }
    }

    function observeCards() {
      if (!window.MutationObserver) return;
      if (window.__AGNATIVE_CARD_OBSERVER__) return;
      window.__AGNATIVE_CARD_OBSERVER__ = true;

      var pendingNodes = [];
      var flushing = false;

      function flushPending() {
        flushing = false;
        cardPatchTimer = 0;
        var nodes = pendingNodes;
        pendingNodes = [];
        for (var i = 0; i < nodes.length; i++) {
          var node = nodes[i];
          if (!node || node.nodeType !== 1) continue;
          if (node.classList && node.classList.contains('card')) {
            switchCardToBackdrop(node);
          } else if (node.classList && node.classList.contains('card-episode')) {
            switchEpisodeCardToBackdrop(node);
          } else if (node.querySelectorAll) {
            var cards = node.querySelectorAll('.card');
            for (var k = 0; k < cards.length; k++) switchCardToBackdrop(cards[k]);
            var eps = node.querySelectorAll('.card-episode');
            for (var m = 0; m < eps.length; m++) switchEpisodeCardToBackdrop(eps[m]);
          }
          injectExplorerBackButton(node);
        }
        if (!document.querySelector('.agnative-hero')) setTimeout(buildHeroBanner, 200);
      }

      new MutationObserver(function (mutations) {
        for (var i = 0; i < mutations.length; i++) {
          var added = mutations[i].addedNodes;
          for (var j = 0; j < added.length; j++) pendingNodes.push(added[j]);
        }
        if (flushing) return;
        flushing = true;
        var delay = resolvePerfLevel() === 'ultra' ? 160 : 60;
        cardPatchTimer = setTimeout(flushPending, delay);
      }).observe(document.body, { childList: true, subtree: true });
    }

    function bindInputModeDetector() {
      if (window.__AGNATIVE_INPUT_MODE_BOUND__) return;
      window.__AGNATIVE_INPUT_MODE_BOUND__ = true;
      try {
        var setMouse = function () {
          if (document.body) document.body.classList.add('agnative-mouse-mode');
        };
        var setRemote = function () {
          if (document.body) document.body.classList.remove('agnative-mouse-mode');
        };
        window.addEventListener('mousemove', setMouse, { capture: true, passive: true });
        window.addEventListener('mousedown', setMouse, { capture: true, passive: true });
        window.addEventListener('keydown', function (e) {
          var k = e.keyCode;
          if (k === 13 || k === 32 || (k >= 37 && k <= 40)) setRemote();
        }, { capture: true });
      } catch (e) { }
    }

    function initGlareRuntime() {
      if (window.__AGNATIVE_TOPNAV_GLARE_RUNTIME__) return;
      if (resolvePerfLevel() === 'ultra') return;
      window.__AGNATIVE_TOPNAV_GLARE_RUNTIME__ = true;
      if (!document.body) return;

      var GLARE_SEL = '.card, .card-episode, .full-start-new__poster';
      var activeCard = null;
      var activeRect = null;
      var lastClientX = 0;
      var lastClientY = 0;
      var rafScheduled = false;
      var cardAnimMode = getCardAnim();

      if (window.Lampa && Lampa.Storage && Lampa.Storage.listener && Lampa.Storage.listener.follow) {
        try {
          Lampa.Storage.listener.follow('change', function (e) {
            if (!e) return;
            if (e.name === CARD_ANIM_KEY || e.name === GLARE_KEY) cardAnimMode = getCardAnim();
            if (e.name === CARD_ANIM_KEY || e.name === CARD_ANIM_ORBIT_KEY) {
              if (orbitActive()) {
                var focused = document.querySelector('.card.focus, .card-episode.focus, .full-start-new__poster.focus');
                if (focused) startOrbit(focused);
              } else {
                stopOrbit();
              }
            }
          });
        } catch (err) { }
      }

      function animActive() {
        return cardAnimMode !== 'off' && resolvePerfLevel() !== 'ultra';
      }

      function flushGlare() {
        rafScheduled = false;
        if (!activeCard || !activeRect) return;
        var x = lastClientX - activeRect.left;
        var y = lastClientY - activeRect.top;
        var w = activeRect.width || 1;
        var h = activeRect.height || 1;
        var xPct = (x / w) * 2 - 1;
        var yPct = (y / h) * 2 - 1;
        var s = activeCard.style;
        if (cardAnimMode === 'appletv') {
          s.setProperty('--atv-rx', (yPct * -4) + 'deg');
          s.setProperty('--atv-ry', (xPct * 4) + 'deg');
          s.setProperty('--atv-lx', (xPct * 0.3) + 'em');
          s.setProperty('--atv-ly', (yPct * 0.3) + 'em');
        } else {
          s.setProperty('--gx', x + 'px');
          s.setProperty('--gy', y + 'px');
          s.setProperty('--rx', (yPct * -7) + 'deg');
          s.setProperty('--ry', (xPct * 7) + 'deg');
        }
      }

      function setActiveCard(card) {
        if (card === activeCard) return;
        activeCard = card;
        activeRect = card ? card.getBoundingClientRect() : null;
      }

      document.body.addEventListener('mouseover', function (e) {
        if (!animActive()) { activeCard = null; activeRect = null; return; }
        var card = e.target.closest ? e.target.closest(GLARE_SEL) : null;
        setActiveCard(card);
      });

      document.body.addEventListener('mousemove', function (e) {
        if (!activeCard) return;
        lastClientX = e.clientX;
        lastClientY = e.clientY;
        if (!rafScheduled) {
          rafScheduled = true;
          requestAnimationFrame(flushGlare);
        }
      });

      window.addEventListener('scroll', function () {
        if (activeCard) activeRect = activeCard.getBoundingClientRect();
      }, { capture: true, passive: true });

      window.addEventListener('resize', function () {
        if (activeCard) activeRect = activeCard.getBoundingClientRect();
      });

      document.body.addEventListener('mouseout', function (e) {
        var card = e.target.closest ? e.target.closest(GLARE_SEL) : null;
        if (!card) return;
        var related = e.relatedTarget;
        if (related && card.contains(related)) return;
        var s = card.style;
        s.setProperty('--rx', '0deg');
        s.setProperty('--ry', '0deg');
        s.setProperty('--gx', '50%');
        s.setProperty('--gy', '50%');
        s.removeProperty('--atv-rx');
        s.removeProperty('--atv-ry');
        s.removeProperty('--atv-lx');
        s.removeProperty('--atv-ly');
        if (activeCard === card) { activeCard = null; activeRect = null; }
      });

      var orbitCard = null;
      var orbitStart = 0;
      var orbitRaf = null;
      var ORBIT_PERIOD = 4200;
      var ORBIT_RADIUS = 0.9;

      function orbitActive() {
        return cardAnimMode === 'appletv' && cardAnimOrbitEnabled() && resolvePerfLevel() !== 'ultra';
      }

      function clearOrbitVars(card) {
        if (!card) return;
        var s = card.style;
        s.removeProperty('--atv-rx');
        s.removeProperty('--atv-ry');
        s.removeProperty('--atv-lx');
        s.removeProperty('--atv-ly');
      }

      function stopOrbit() {
        if (orbitRaf) { cancelAnimationFrame(orbitRaf); orbitRaf = null; }
        if (orbitCard) { clearOrbitVars(orbitCard); orbitCard = null; }
      }

      function inMouseMode() {
        return document.body.classList.contains('agnative-mouse-mode');
      }

      function stepOrbit(now) {
        orbitRaf = null;
        if (!orbitCard || !orbitActive() || inMouseMode()) { stopOrbit(); return; }
        var t = (now - orbitStart) / ORBIT_PERIOD;
        var ang = t * Math.PI * 2;
        var xPct = Math.cos(ang) * ORBIT_RADIUS;
        var yPct = Math.sin(ang) * ORBIT_RADIUS;
        var s = orbitCard.style;
        s.setProperty('--atv-rx', (yPct * -4) + 'deg');
        s.setProperty('--atv-ry', (xPct * 4) + 'deg');
        s.setProperty('--atv-lx', (xPct * 0.3) + 'em');
        s.setProperty('--atv-ly', (yPct * 0.3) + 'em');
        orbitRaf = requestAnimationFrame(stepOrbit);
      }

      function startOrbit(card) {
        if (!card || !orbitActive() || inMouseMode()) return;
        if (orbitCard === card && orbitRaf) return;
        if (orbitCard && orbitCard !== card) clearOrbitVars(orbitCard);
        orbitCard = card;
        orbitStart = performance.now();
        if (!orbitRaf) orbitRaf = requestAnimationFrame(stepOrbit);
      }

      function findFocusedCard() {
        return document.querySelector('.card.focus, .card-episode.focus, .full-start-new__poster.focus');
      }

      window.addEventListener('keydown', function (e) {
        var k = e.keyCode;
        if (k !== 13 && k !== 32 && !(k >= 37 && k <= 40)) return;
        if (!orbitActive()) return;
        var tries = 0;
        function tryStart() {
          tries++;
          if (!orbitActive() || inMouseMode()) return;
          if (orbitRaf) return;
          var focused = findFocusedCard();
          if (focused) startOrbit(focused);
          else if (tries < 8) setTimeout(tryStart, 40);
        }
        setTimeout(tryStart, 0);
      }, { capture: true });

      if (window.MutationObserver) {
        var orbitObs = new MutationObserver(function (muts) {
          if (!orbitActive() || inMouseMode()) { if (orbitCard) stopOrbit(); return; }
          for (var i = 0; i < muts.length; i++) {
            var target = muts[i].target;
            if (!target || !target.classList || target.nodeType !== 1) continue;
            if (!target.matches || !target.matches(GLARE_SEL)) continue;
            if (target.classList.contains('focus')) startOrbit(target);
            else if (orbitCard === target) stopOrbit();
          }
        });
        try {
          orbitObs.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
        } catch (e) { }
      }
    }

    function safePatch() {
      scheduled = false;
      if (!pluginEnabled()) {
        removePluginUi();
        return;
      }
      injectStyle();
      if (document.body) document.body.classList.add(BODY_CLASS);
      syncFontSize();
      syncCardFlags();
      syncPerfMode();

      var content = qs('.activity--active .scroll__content') || qs('.scroll__content');
      patchTopnav();
      buildLeftdock();
      syncLeftdockActive();
      observeMenuChanges();
      if (!content) return;
      processCards(content);
      injectExplorerBackButton(document.body);
      if (!document.querySelector('.agnative-hero')) setTimeout(buildHeroBanner, 300);
    }

    function schedulePatch() {
      if (scheduled) return;
      scheduled = true;
      setTimeout(safePatch, 120);
    }

    function startPlugin() {
      registerSettings();
      bindRuntimeListeners();
      removeHeroBanner();
      if (!pluginEnabled()) {
        removePluginUi();
        return;
      }
      // Snack TV owns every page. Only the left side menu and the settings sections live here.
      injectStyle();
      if (document.body) document.body.classList.add(BODY_CLASS);
      syncPerfMode();
      applyHiddenSettingsSectionsCSS();
      bindInputModeDetector();
      neutralizeMenuController();
      patchActivityPushForMenu();
      patchControllerToggleForLeftdock();
      watchSettingsLifecycle();
      buildLeftdock();
      bindHeadMenuIconClick();
      injectExplorerBackButton(document.body);
      syncCardSize(); syncLogoSize(); syncCardFlags(); syncOverlayAlign(); syncFontSize();
      syncTopnavSize();
      try {
        Lampa.Storage.listener.follow('change', function (e) {
          if (e && e.name === TOPNAV_SIZE_KEY) syncTopnavSize();
        });
      } catch (e) { }
      setInterval(syncTopnavSize, 1500);
      try { processCards(document.body); } catch (e) { }
      try {
        var cardTimer = 0, cardQueue = [];
        new MutationObserver(function (muts) {
          for (var i = 0; i < muts.length; i++) {
            var add = muts[i].addedNodes;
            for (var j = 0; j < add.length; j++) {
              injectExplorerBackButton(add[j]);
              if (add[j] && add[j].nodeType === 1) cardQueue.push(add[j]);
            }
          }
          if (cardTimer || !cardQueue.length) return;
          cardTimer = setTimeout(function () {
            var nodes = cardQueue; cardQueue = []; cardTimer = 0;
            for (var k = 0; k < nodes.length; k++) {
              var n = nodes[k];
              try {
                if (n.classList && n.classList.contains('card')) switchCardToBackdrop(n);
                else if (n.classList && n.classList.contains('card-episode')) switchEpisodeCardToBackdrop(n);
                else if (n.querySelectorAll) processCards(n);
              } catch (e) { }
            }
          }, 120);
        }).observe(document.body, { childList: true, subtree: true });
      } catch (e) { }
      var tries = 0;
      var t = setInterval(function () {
        tries++;
        buildLeftdock();
        bindHeadMenuIconClick();
        if (tries > 20) clearInterval(t);
      }, 800);
    }

    function bootPlugin() {
      registerSettings();
      startPlugin();
    }

    if (window.appready) bootPlugin();
    else {
      try {
        Lampa.Listener.follow('app', function (e) {
          if (e.type === 'ready') bootPlugin();
        });
      } catch (e) {
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootPlugin);
        else bootPlugin();
      }
    }
  })();

})();


/* ===== snack-settings-merge ===== */
/* Keep legacy theme folders hidden, but expose the AppleTV image/card controls
   in Lampa's visible «Interface» settings. */
(function () {
  'use strict';
  if (window.__movily_hide_legacy_settings) return;
  window.__movily_hide_legacy_settings = true;

  var NAMES = ['закусь tv', 'zakus tv', 'snack tv', 'agnative', 'appletv agnative', 'apple tv agnative'];
  var KEYS = {
    backdrop: 'appletv_agnative_backdrop',
    imageMode: 'appletv_agnative_card_image_mode',
    cardSize: 'appletv_agnative_card_size',
    overlayAlign: 'appletv_agnative_overlay_align',
    badge: 'appletv_agnative_badge',
    rating: 'appletv_agnative_rating',
    ratingStyle: 'appletv_agnative_rating_style',
    logoTitle: 'appletv_agnative_logo_title_fallback',
    logoSize: 'appletv_agnative_logo_size',
    poster: 'appletv_agnative_poster_quality',
    backdropQuality: 'appletv_agnative_backdrop_quality',
    cardAnim: 'appletv_agnative_card_anim',
    cardAnimOrbit: 'appletv_agnative_card_anim_orbit',
    logoLang: 'appletv_agnative_logo_lang',
    fontSize: 'appletv_agnative_font_size',
    categorySize: 'appletv_agnative_category_size',
    cacheSize: 'appletv_agnative_cache_size',
    hero: 'appletv_agnative_hero_quality'
  };

  function lc(text) {
    return String(text || '').replace(/<[^>]*>/g, '').trim().toLowerCase();
  }

  function lang() {
    try { return String(Lampa.Storage.get('language', 'uk') || 'uk').toLowerCase(); } catch (e) { return 'uk'; }
  }

  function labels() {
    var l = lang();
    var uk = l !== 'en' && l !== 'ru' && l !== 'be';
    var ru = l === 'ru' || l === 'be';
    return {
      section: uk ? 'Постери та картки' : ru ? 'Постеры и карточки' : 'Posters and cards',
      on: uk ? 'Увімкнено' : ru ? 'Включено' : 'On',
      off: uk ? 'Вимкнено' : ru ? 'Выключено' : 'Off',
      poster: uk ? 'Постер' : ru ? 'Постер' : 'Poster',
      backdrop: uk ? 'Широке зображення' : ru ? 'Широкое изображение' : 'Backdrop',
      tiny: uk ? 'Дуже мала' : ru ? 'Очень маленькое' : 'Very small',
      small: uk ? 'Мала' : ru ? 'Маленькое' : 'Small',
      normal: uk ? 'Звичайна' : ru ? 'Обычная' : 'Standard',
      large: uk ? 'Велика' : ru ? 'Большая' : 'Large',
      original: uk ? 'Оригінальна' : ru ? 'Оригинал' : 'Original',
      cardSize: uk ? 'Розмір карток' : ru ? 'Размер карточек' : 'Card size',
      cardSizeDesc: uk ? 'Фізичний розмір карток Apple TV' : ru ? 'Физический размер карточек Apple TV' : 'Physical Apple TV card size',
      imageMode: uk ? 'Зображення картки' : ru ? 'Изображение карточки' : 'Card image',
      imageModeDesc: uk ? 'Показувати постери або широкі зображення на картках' : ru ? 'Показывать постеры или широкие изображения на карточках' : 'Show posters or backdrops on cards',
      backdropSetting: uk ? 'Фон картки' : ru ? 'Фон карточки' : 'Card backdrop',
      quality: uk ? 'Якість постерів' : ru ? 'Качество постеров' : 'Poster quality',
      qualityDesc: uk ? 'Роздільна здатність постерів з TMDB. Зміна перебудовує картки.' : ru ? 'Разрешение постеров с TMDB. Изменение перестраивает карточки.' : 'TMDB poster resolution. Changing it rebuilds the cards.',
      horizontalQuality: uk ? 'Якість горизонтальних постерів' : ru ? 'Качество горизонтальных постеров' : 'Horizontal poster quality',
      horizontalQualityDesc: uk ? 'Роздільна здатність широких зображень карток з TMDB.' : ru ? 'Разрешение широких изображений карточек с TMDB.' : 'TMDB resolution for wide card images.',
      overlay: uk ? 'Вирівнювання тексту на постері' : ru ? 'Выравнивание текста на постере' : 'Poster text alignment',
      start: uk ? 'Зліва' : ru ? 'Слева' : 'Start', center: uk ? 'По центру' : ru ? 'По центру' : 'Center', end: uk ? 'Справа' : ru ? 'Справа' : 'End',
      badges: uk ? 'Бейджі на картках' : ru ? 'Бейджи на карточках' : 'Card badges',
      ratings: uk ? 'Рейтинги на картках' : ru ? 'Рейтинги на карточках' : 'Card ratings',
      ratingStyle: uk ? 'Стиль рейтингу' : ru ? 'Стиль рейтинга' : 'Rating style',
      color: uk ? 'Кольоровий' : ru ? 'Цветной' : 'Color', mono: uk ? 'Монохромний' : ru ? 'Монохромный' : 'Monochrome',
      logoTitle: uk ? 'Назва, якщо немає логотипу' : ru ? 'Название, если нет логотипа' : 'Title when no logo',
      logoSize: uk ? 'Розмір логотипу' : ru ? 'Размер логотипа' : 'Logo size',
      heroQuality: uk ? 'Якість hero-фону' : ru ? 'Качество hero-фона' : 'Hero background quality',
      heroDesc: uk ? 'Роздільна здатність широкого зображення на сторінці тайтлу' : ru ? 'Разрешение широкого изображения на странице тайтла' : 'Resolution of the wide image on the title page'
    };
  }

  /* The built-in AgNative listens to the storage change and reacts itself (like the original onChange),
     so no page reload is needed. */
  function refresh() {}

  function addSetting(key, values, title, description, defaultValue, onChange, type) {
    var api = window.Lampa && Lampa.SettingsApi;
    if (!api || typeof api.addParam !== 'function') return false;
    api.__movily_interface_image_settings = api.__movily_interface_image_settings || {};
    if (api.__movily_interface_image_settings[key]) return true;
    var param = { name: key, type: type || 'select', default: defaultValue || Object.keys(values)[0] };
    if (!type || type === 'select') param.values = values;
    api.addParam({
      component: 'interface',
      param: param,
      field: { name: title, description: description || '' },
      onChange: onChange || refresh
    });
    api.__movily_interface_image_settings[key] = true;
    return true;
  }

  /* Texts: taken word for word from the original AppleTV AgNative dictionaries (it registers them in
     Lampa.Lang under the same keys, in ru / en / uk / be), in the language chosen in the plugin. */
  function ui() {
    var v = '';
    try { v = String(Lampa.Storage.get('appletv_agnative_ui_lang', 'auto') || 'auto'); } catch (e) {}
    if (v === 'ru' || v === 'en' || v === 'uk' || v === 'be') return v;
    var l = lang();
    return l.indexOf('uk') === 0 || l === 'ua' ? 'uk' : l.indexOf('en') === 0 ? 'en' : l.indexOf('be') === 0 ? 'be' : 'ru';
  }
  function tr(key, fallback) {
    try {
      if (window.Lampa && Lampa.Lang && typeof Lampa.Lang.translate === 'function') {
        var value = Lampa.Lang.translate(key, ui());
        if (value && value !== key) return value;
      }
    } catch (e) {}
    return fallback || key;
  }

  function addTitle(text) {
    var api = window.Lampa && Lampa.SettingsApi;
    if (!api) return;
    api.__movily_interface_image_settings = api.__movily_interface_image_settings || {};
    if (api.__movily_interface_image_settings['__title_' + text]) return;
    api.__movily_interface_image_settings['__title_' + text] = true;
    api.addParam({ component: 'interface', param: { type: 'title' }, field: { name: text } });
  }

  function addImageSettings() {
    var api = window.Lampa && Lampa.SettingsApi;
    if (!api || typeof api.addParam !== 'function') return false;
    /* the original strings are registered by the built-in AgNative a moment later: wait for them */
    if (!window.Lampa.Lang || tr('set_card_size_name', 'set_card_size_name') === 'set_card_size_name') return false;
    api.__movily_interface_image_settings = api.__movily_interface_image_settings || {};
    var sizes = function () { return { xs: tr('val_size_xs'), sm: tr('val_size_sm'), md: tr('val_size_md'), lg: tr('val_size_lg'), xl: tr('val_size_xl') }; };
    var langs = function () { return { auto: tr('val_auto'), ru: 'Русский', en: 'English', uk: 'Українська', be: 'Беларуская' }; };
    var t = labels();

    /* ----- Cards (original section 4, same order) ----- */
    addTitle(tr('set_section_cards'));
    addSetting(KEYS.backdrop, { on: tr('val_on'), off: tr('val_off') }, tr('set_backdrop_name'), tr('set_backdrop_desc'), 'on', refresh);
    addSetting(KEYS.imageMode, { backdrop: tr('val_card_image_backdrop'), poster: tr('val_card_image_poster') }, tr('set_card_image_mode_name'), tr('set_card_image_mode_desc'), 'backdrop', refresh);
    addSetting(KEYS.cardSize, sizes(), tr('set_card_size_name'), tr('set_card_size_desc'), 'md', refresh);
    addSetting(KEYS.overlayAlign, { start: tr('val_overlay_align_start'), center: tr('val_overlay_align_center'), end: tr('val_overlay_align_end') }, tr('set_overlay_align_name'), tr('set_overlay_align_desc'), 'start', refresh);
    addSetting(KEYS.badge, { on: tr('val_on'), off: tr('val_off') }, tr('set_badge_name'), tr('set_badge_desc'), 'on', refresh);
    addSetting(KEYS.rating, { on: tr('val_on'), off: tr('val_off') }, tr('title_rating', tr('set_rating_name')), tr('set_rating_desc'), 'off', refresh);
    addSetting(KEYS.ratingStyle, { color: tr('val_rating_color'), mono: tr('val_rating_mono') }, tr('set_rating_style_name'), tr('set_rating_style_desc'), 'color', refresh);
    addSetting(KEYS.cardAnim, { off: tr('val_card_anim_off'), veoveo: tr('val_card_anim_veoveo'), appletv: tr('val_card_anim_appletv') }, tr('set_card_anim_name'), tr('set_card_anim_desc'), 'veoveo', refresh);
    addSetting(KEYS.cardAnimOrbit, {}, tr('set_card_anim_orbit_name'), tr('set_card_anim_orbit_desc'), 'false', refresh, 'trigger');

    /* ----- Logos and posters (original section 5) ----- */
    addTitle(tr('set_section_logos'));
    addSetting(KEYS.logoLang, langs(), tr('set_logo_lang_name'), tr('set_logo_lang_desc'), 'auto', refresh);
    addSetting(KEYS.logoTitle, {}, tr('set_logo_title_name'), tr('set_logo_title_desc'), 'false', refresh, 'trigger');
    addSetting(KEYS.logoSize, sizes(), tr('set_logo_size_name'), tr('set_logo_size_desc'), 'md', refresh);
    addSetting(KEYS.poster, { w185: tr('val_size_xs'), w342: tr('val_size_sm'), w500: tr('val_size_md'), w780: tr('val_size_lg'), original: tr('val_size_xl') }, tr('set_poster_quality_name'), tr('set_poster_quality_desc'), 'w500', refresh);
    /* Movily's own extras, not in the original */
    addSetting(KEYS.backdropQuality, { w300: t.tiny, w500: t.small, w780: t.normal, w1280: t.large, original: t.original }, t.horizontalQuality, t.horizontalQualityDesc, 'w780', refresh);

    /* ----- Text and fonts (original section 6) ----- */
    addTitle(tr('set_section_text'));
    addSetting(KEYS.fontSize, sizes(), tr('set_font_size_name'), tr('set_font_size_desc'), 'md', refresh);
    addSetting(KEYS.categorySize, sizes(), tr('set_category_size_name'), tr('set_category_size_desc'), 'md', refresh);

    /* ----- Data (original section 8): the image cache ----- */
    addTitle(tr('set_section_data'));
    addSetting(KEYS.cacheSize, { '50': '50 MB', '100': '100 MB', '200': '200 MB', '500': '500 MB', unlimited: tr('val_unlimited') }, tr('set_cache_size_name'), tr('set_cache_size_desc'), '100', refresh);

    addSetting(KEYS.hero, { w780: t.normal, w1280: t.large, original: t.original }, t.heroQuality, t.heroDesc, 'w1280', refresh);
    return true;
  }

  function hiddenComponent(id, item) {
    var key = String(id || '').toLowerCase();
    var name = lc(item && item.name);
    return NAMES.indexOf(name) >= 0 || key.indexOf('agnative') === 0 || key.indexOf('appletv_agnative') === 0;
  }

  function patch() {
    var api = window.Lampa && Lampa.SettingsApi;
    if (!api || typeof api.allComponents !== 'function') return false;
    var added = addImageSettings();
    if (api.__movily_hidden_legacy_settings) return added;
    api.__movily_hidden_legacy_settings = true;

    var allComponents = api.allComponents;
    api.allComponents = function () {
      var components = allComponents.apply(api, arguments) || {};
      var visible = {};
      for (var id in components) {
        if (!hiddenComponent(id, components[id])) visible[id] = components[id];
      }
      return visible;
    };
    return added;
  }

  function hideRows() {
    try {
      var rows = document.querySelectorAll('.settings-folder');
      for (var i = 0; i < rows.length; i++) {
        var row = rows[i];
        var label = row.querySelector('.settings-folder__name');
        var id = row.getAttribute('data-component') || '';
        if (!hiddenComponent(id, { name: label ? label.textContent : '' })) continue;
        row.style.setProperty('display', 'none', 'important');
        row.classList.remove('selector');
        if (row.parentNode) row.parentNode.removeChild(row);
      }
    } catch (e) {}
  }

  function start() {
    var tries = 0;
    (function wait() {
      var done = patch();
      hideRows();
      if (!done && tries++ < 300) setTimeout(wait, 100);
    })();
    setInterval(hideRows, 500);
    if (window.MutationObserver && document.body) {
      new MutationObserver(hideRows).observe(document.body, { childList: true, subtree: true });
    }
  }

  if (document.body) start();
  else document.addEventListener('DOMContentLoaded', start, { once: true });
})();


/* ===== snack-settings-hide ===== */
/* Settings: hide the sections «Канали» (content_rows), «Парсер», «TorrServer» and the «Скрінсейвер» block of «Інше».
   Only what is drawn is hidden: nothing is removed, the features and the stored values stay as they are. */
(function () {
  'use strict';
  if (window.__snack_settings_hide) return;
  window.__snack_settings_hide = true;

  /* sections of the main Settings list (data-component) */
  var FOLDERS = ['content_rows', 'parser', 'server'];
  /* the options of the screensaver block (data-name) */
  var PARAMS = ['screensaver', 'screensaver_type', 'screensaver_time', 'navigation_type'];

  function css() {
    if (document.getElementById('snack-hide-css')) return;
    var st = document.createElement('style');
    st.id = 'snack-hide-css';
    var rules = [];
    FOLDERS.forEach(function (f) { rules.push('.settings-folder[data-component="' + f + '"]'); });
    PARAMS.forEach(function (n) { rules.push('.settings-param[data-name="' + n + '"]'); });
    st.textContent = rules.join(',') + '{display:none!important}';
    (document.head || document.documentElement).appendChild(st);
  }

  /* take the folders out of the page itself (a plain CSS rule can lose to the theme or a late re-render) */
  function dropFolders() {
    try {
      FOLDERS.forEach(function (f) {
        var list = document.querySelectorAll('.settings-folder[data-component="' + f + '"]');
        for (var i = 0; i < list.length; i++) {
          list[i].style.setProperty('display', 'none', 'important');
          list[i].classList.remove('selector');
          if (list[i].parentNode) list[i].parentNode.removeChild(list[i]);
        }
      });
    } catch (e) {}
  }

  /* the block's title is a plain div without a name: find it as the title right before the first hidden option */
  function hideTitles() {
    try {
      var first = document.querySelector('.settings-param[data-name="screensaver"]');
      if (!first) return;
      var prev = first.previousElementSibling;
      while (prev && !prev.classList.contains('settings-param-title')) prev = prev.previousElementSibling;
      if (prev && prev.style.display !== 'none') prev.style.display = 'none';
    } catch (e) {}
  }

  /* also take them out of the lists Lampa builds (so the remote/keyboard never lands on a hidden row) */
  function patchApi() {
    try {
      var api = window.Lampa && Lampa.SettingsApi;
      if (!api || api.__snack_hide) return !!(api && api.__snack_hide);
      api.__snack_hide = true;
      var all = api.allComponents;
      api.allComponents = function () {
        var c = all.apply(api, arguments), out = {}, k;
        for (k in c) if (FOLDERS.indexOf(k) < 0) out[k] = c[k];
        return out;
      };
    } catch (e) {}
    return true;
  }

  function start() {
    css();
    hideTitles();
    dropFolders();
    var tries = 0;
    (function wait() { if (!patchApi() && tries++ < 200) setTimeout(wait, 100); })();
    if (window.MutationObserver && document.body) {
      new MutationObserver(function () { hideTitles(); dropFolders(); }).observe(document.body, { childList: true, subtree: true });
    }
    setInterval(function () { hideTitles(); dropFolders(); }, 500);
  }

  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start, { once: true });
})();


/* ===== streamings ===== */
/* Streamings: ряд «Стрімінги» на головній (формат плагіна tvigl/streamings.js)
   + підбірки всередині сервісу (з плагіна syvyj/studios.js). Логотипи: Wikimedia Commons. */
(function () {
  'use strict';
  if (window.__movily_streamings) return;
  window.__movily_streamings = true;

  var SERVICES = [
 {
  "id": "netflix",
  "name": "Netflix",
  "svg": "<svg viewBox=\"0 0 256 69\" fill=\"none\" xmlns=\"http://www.w3.org/2000/svg\"><path d=\"M35.2 64.726c-3.85.676-7.77.88-11.823 1.42L11.013 29.93V67.7c-3.85.405-7.364.946-11.013 1.486V0h10.27l14.053 39.255V0H35.2v64.726zm21.283-39.39l14.46-.203v10.8l-14.46.203v16.08l19.12-1.15v10.404l-29.93 2.365V0h29.93v10.8h-19.12v14.526zm59.32-14.526H104.59v49.727l-10.8.135V10.81H82.564V0h33.24v10.81zm17.567 13.783h14.797v10.8H133.37V59.93h-10.608V0h30.202v10.8H133.37v13.783zm37.16 25.877c6.15.135 12.364.608 18.377.946V62.09l-29.187-1.42V0h10.8v50.47zm27.5 12.364c3.446.203 7.094.406 10.607.81V0H198.03v62.835zM256 0l-13.716 32.904L256 69.186c-4.054-.54-8.108-1.284-12.162-1.96l-7.77-19.998-7.904 18.378c-3.92-.676-7.703-.88-11.62-1.42l13.918-31.688L217.894 0h11.62l7.094 18.175L244.176 0H256z\" fill=\"#E50914\"/></svg>",
  "gradient": "linear-gradient(135deg, #000000, #4c0000)",
  "categories": [
   {
    "title": "Нові фільми",
    "url": "discover/movie",
    "params": {
     "with_watch_providers": "8",
     "watch_region": "UA",
     "sort_by": "primary_release_date.desc",
     "primary_release_date.lte": "{current_date}",
     "vote_count.gte": "5"
    }
   },
   {
    "title": "Нові серіали",
    "url": "discover/tv",
    "params": {
     "with_networks": "213",
     "sort_by": "first_air_date.desc",
     "first_air_date.lte": "{current_date}",
     "vote_count.gte": "5"
    }
   },
   {
    "title": "В тренді на Netflix",
    "url": "discover/tv",
    "params": {
     "with_networks": "213",
     "sort_by": "popularity.desc"
    }
   },
   {
    "title": "Екшн та Блокбастери",
    "url": "discover/movie",
    "params": {
     "with_companies": "213",
     "with_genres": "28,12",
     "sort_by": "popularity.desc"
    }
   },
   {
    "title": "Фантастичні світи",
    "url": "discover/tv",
    "params": {
     "with_networks": "213",
     "with_genres": "10765",
     "sort_by": "vote_average.desc",
     "vote_count.gte": "200"
    }
   },
   {
    "title": "Реаліті-шоу: Хіти",
    "url": "discover/tv",
    "params": {
     "with_networks": "213",
     "with_genres": "10764",
     "sort_by": "popularity.desc"
    }
   },
   {
    "title": "Кримінальні драми",
    "url": "discover/tv",
    "params": {
     "with_networks": "213",
     "with_genres": "80",
     "sort_by": "popularity.desc"
    }
   },
   {
    "title": "K-Dramas (Корейські серіали)",
    "url": "discover/tv",
    "params": {
     "with_networks": "213",
     "with_original_language": "ko",
     "sort_by": "popularity.desc"
    }
   },
   {
    "title": "Аніме колекція",
    "url": "discover/tv",
    "params": {
     "with_networks": "213",
     "with_genres": "16",
     "with_keywords": "210024",
     "sort_by": "popularity.desc"
    }
   },
   {
    "title": "Документальне кіно",
    "url": "discover/movie",
    "params": {
     "with_companies": "213",
     "with_genres": "99",
     "sort_by": "release_date.desc"
    }
   },
   {
    "title": "Вибір критиків (Високий рейтинг)",
    "url": "discover/movie",
    "params": {
     "with_companies": "213",
     "vote_average.gte": "7.5",
     "vote_count.gte": "300",
     "sort_by": "vote_average.desc"
    }
   }
  ]
 },
 {
  "id": "disney",
  "name": "Disney+",
  "svg": "<svg width=\"1041px\" height=\"565px\" viewBox=\"0 0 1041 565\" xmlns=\"http://www.w3.org/2000/svg\" xmlns:xlink=\"http://www.w3.org/1999/xlink\" version=\"1.1\"> <g id=\"Layer_1\"> <g id=\"group\"> <g id=\"group-1\"> <g id=\"group-2\"> <path id=\"Path\" d=\"M735.8 365.7 C721.4 369 683.5 370.9 683.5 370.9 L678.7 385.9 C678.7 385.9 697.6 384.3 711.4 385.7 711.4 385.7 715.9 385.2 716.4 390.8 716.6 396 716 401.6 716 401.6 716 401.6 715.7 405 710.9 405.8 705.7 406.7 670.1 408 670.1 408 L664.3 427.5 C664.3 427.5 662.2 432 667 430.7 671.5 429.5 708.8 422.5 713.7 423.5 718.9 424.8 724.7 431.7 723 438.1 721 445.9 683.8 469.7 661.1 468 661.1 468 649.2 468.8 639.1 452.7 629.7 437.4 642.7 408.3 642.7 408.3 642.7 408.3 636.8 394.7 641.1 390.2 641.1 390.2 643.7 387.9 651.1 387.3 L660.2 368.4 C660.2 368.4 649.8 369.1 643.6 361.5 637.8 354.2 637.4 350.9 641.8 348.9 646.5 346.6 689.8 338.7 719.6 339.7 719.6 339.7 730 338.7 738.9 356.7 738.8 356.7 743.2 364 735.8 365.7 Z M623.7 438.3 C619.9 447.3 609.8 456.9 597.3 450.9 584.9 444.9 565.2 404.6 565.2 404.6 565.2 404.6 557.7 389.6 556.3 389.9 556.3 389.9 554.7 387 553.7 403.4 552.7 419.8 553.9 451.7 547.4 456.7 541.2 461.7 533.7 459.7 529.8 453.8 526.3 448 524.8 434.2 526.7 410 529 385.8 534.6 360 541.8 351.9 549 343.9 554.8 349.7 557 351.8 557 351.8 566.6 360.5 582.5 386.1 L585.3 390.8 C585.3 390.8 599.7 415 601.2 414.9 601.2 414.9 602.4 416 603.4 415.2 604.9 414.8 604.3 407 604.3 407 604.3 407 601.3 380.7 588.2 336.1 588.2 336.1 586.2 330.5 587.6 325.3 588.9 320 594.2 322.5 594.2 322.5 594.2 322.5 614.6 332.7 624.4 365.9 634.1 399.4 627.5 429.3 623.7 438.3 Z M523.5 353 C521.8 356.4 520.8 361.3 512.2 362.6 512.2 362.6 429.9 368.2 426 374 426 374 423.1 377.4 427.6 378.4 432.1 379.3 450.7 381.8 459.7 382.3 469.3 382.4 501.7 382.7 513.3 397.2 513.3 397.2 520.2 404.1 519.9 419.7 519.6 435.7 516.8 441.3 510.6 447.1 504.1 452.5 448.3 477.5 412.3 439.1 412.3 439.1 395.7 420.6 418 406.6 418 406.6 434.1 396.9 475 408.3 475 408.3 487.4 412.8 486.8 417.3 486.1 422.1 476.6 427.2 462.8 426.9 449.4 426.5 439.6 420.1 441.5 421.1 443.3 421.8 427.1 413.3 422.1 419.1 417.1 424.4 418.3 427.7 423.2 431 435.7 438.1 484 435.6 498.4 419.6 498.4 419.6 504.1 413.1 495.4 407.8 486.7 402.8 461.8 399.8 452.1 399.3 442.8 398.8 408.2 399.4 403.2 390.2 403.2 390.2 398.2 384 403.7 366.4 409.5 348 449.8 340.9 467.2 339.3 467.2 339.3 515.1 337.6 523.9 347.4 523.8 347.4 525 349.7 523.5 353 Z M387.5 460.9 C381.7 465.2 369.4 463.3 365.9 458.5 362.4 454.2 361.2 437.1 361.9 410.3 362.6 383.2 363.2 349.6 369 344.3 375.2 338.9 379 343.6 381.4 347.3 384 350.9 387.1 354.9 387.8 363.4 388.4 371.9 390.4 416.5 390.4 416.5 390.4 416.5 393 456.7 387.5 460.9 Z M400 317.1 C383.1 322.7 371.5 320.8 361.7 316.6 357.4 324.1 354.9 326.4 351.6 326.9 346.8 327.4 342.5 319.7 341.7 317.2 340.9 315.3 338.6 312.1 341.4 304.5 331.8 295.9 331.1 284.3 332.7 276.5 335.1 267.5 351.3 233.3 400.6 229.3 400.6 229.3 424.7 227.5 428.8 240.4 L429.5 240.4 C429.5 240.4 452.9 240.5 452.4 261.3 452.1 282.2 426.4 308.2 400 317.1 Z M354 270.8 C349 278.8 348.8 283.6 351.1 286.9 356.8 278.2 367.2 264.5 382.5 254.1 370.7 255.1 360.8 260.2 354 270.8 Z M422.1 257.4 C406.6 259.7 382.6 280.5 371.2 297.5 388.7 300.7 419.6 299.5 433.3 271.6 433.2 271.6 439.8 254.3 422.1 257.4 Z M842.9 418.5 C833.6 434.7 807.5 468.5 772.7 460.6 761.2 488.5 751.6 516.6 746.1 558.8 746.1 558.8 744.9 567 738.1 564.1 731.4 561.7 720.2 550.5 718 535 715.6 514.6 724.7 480.1 743.2 440.6 737.8 431.8 734.1 419.2 737.3 401.3 737.3 401.3 742 368.1 775.3 338.1 775.3 338.1 779.3 334.6 781.6 335.7 784.2 336.8 783 347.6 780.9 352.8 778.8 358 763.9 383.8 763.9 383.8 763.9 383.8 754.6 401.2 757.2 414.9 774.7 388 814.5 333.7 839.2 350.8 847.5 356.7 851.3 369.6 851.3 383.5 851.2 395.8 848.3 408.8 842.9 418.5 Z M835.7 375.9 C835.7 375.9 834.3 365.2 823.9 377 814.9 386.9 798.7 405.6 785.6 430.9 799.3 429.4 812.5 421.9 816.5 418.1 823 412.3 838.1 396.7 835.7 375.9 Z M350.2 389.5 C348.3 413.7 339 454.4 273.1 474.5 229.6 487.6 188.5 481.3 166.1 475.6 165.6 484.5 164.6 488.3 163.2 489.8 161.3 491.7 147.1 499.9 139.3 488.3 135.8 482.8 134 472.8 133 463.9 82.6 440.7 59.4 407.3 58.5 405.8 57.4 404.7 45.9 392.7 57.4 378 68.2 364.7 103.5 351.4 135.3 346 136.4 318.8 139.6 298.3 143.4 288.9 148 278 153.8 287.8 158.8 295.2 163 300.7 165.5 324.4 165.7 343.3 186.5 342.3 198.8 343.8 222 348 252.2 353.5 272.4 368.9 270.6 386.4 269.3 403.6 253.5 410.7 247.5 411.2 241.2 411.7 231.4 407.2 231.4 407.2 224.7 404 230.9 401.2 239 397.7 247.8 393.4 245.8 389 245.8 389 242.5 379.4 203.3 372.7 164.3 372.7 164.1 394.2 165.2 429.9 165.7 450.7 193 455.9 213.4 454.9 213.4 454.9 213.4 454.9 313 452.1 316 388.5 319.1 324.8 216.7 263.7 141 244.3 65.4 224.5 22.6 238.3 18.9 240.2 14.9 242.2 18.6 242.8 18.6 242.8 18.6 242.8 22.7 243.4 29.8 245.8 37.3 248.2 31.5 252.1 31.5 252.1 18.6 256.2 4.1 253.6 1.3 247.7 -1.5 241.8 3.2 236.5 8.6 228.9 14 220.9 19.9 221.2 19.9 221.2 113.4 188.8 227.3 247.4 227.3 247.4 334 301.5 352.2 364.9 350.2 389.5 Z M68 386.2 C57.4 391.4 64.7 398.9 64.7 398.9 84.6 420.3 109.1 433.7 132.4 442 135.1 405.1 134.7 392.1 135 373.5 98.6 376 77.6 381.8 68 386.2 Z\" fill=\"#01147c\" fill-opacity=\"1\" stroke=\"none\"/> </g> </g> <g id=\"group-3\"> <g id=\"group-4\"> <g id=\"group-5\"> <path id=\"Path-1\" d=\"M1040.9 378.6 L1040.9 391.8 C1040.9 394.7 1038.6 397 1035.7 397 L972.8 397 C972.8 400.3 972.9 403.2 972.9 405.9 972.9 425.4 972.1 441.3 970.2 459.2 969.9 461.9 967.7 463.9 965.1 463.9 L951.5 463.9 C950.1 463.9 948.8 463.3 947.9 462.3 947 461.3 946.5 459.9 946.7 458.5 948.6 440.7 949.5 425 949.5 405.9 949.5 403.1 949.5 400.2 949.4 397 L887.2 397 C884.3 397 882 394.7 882 391.8 L882 378.6 C882 375.7 884.3 373.4 887.2 373.4 L948.5 373.4 C947.2 351.9 944.6 331.2 940.4 310.2 940.2 308.9 940.5 307.6 941.3 306.6 942.1 305.6 943.3 305 944.6 305 L959.3 305 C961.6 305 963.5 306.6 964 308.9 968.1 330.6 970.7 351.7 972 373.4 L1035.7 373.4 C1038.5 373.4 1040.9 375.8 1040.9 378.6 Z\" fill=\"#01147c\" fill-opacity=\"1\" stroke=\"none\"/> </g> </g> </g> <g id=\"group-6\"> <g id=\"group-7\"> <path id=\"Path-2\" d=\"M200.2 204.3 L200.1 204.3 M199.4 204.4 C199.1 204.4 198.8 204.3 198.5 204.3 198.8 204.4 199.1 204.4 199.4 204.4 L199.7 204.4 C199.6 204.4 199.5 204.4 199.4 204.4 Z M199.4 204.4 C199.1 204.4 198.8 204.3 198.5 204.3 198.8 204.4 199.1 204.4 199.4 204.4 L199.7 204.4 C199.6 204.4 199.5 204.4 199.4 204.4 Z\" fill=\"none\" stroke=\"none\"/> <defs> <radialGradient id=\"radial-gradient\" gradientUnits=\"userSpaceOnUse\" cx=\"942.524\" cy=\"279.896\" r=\"760.124\" fx=\"942.524\" fy=\"279.896\"> <stop offset=\"0.007\" stop-color=\"#021192\" stop-opacity=\"1\"/> <stop offset=\"0.03\" stop-color=\"#021096\" stop-opacity=\"1\"/> <stop offset=\"0.057\" stop-color=\"#010cb4\" stop-opacity=\"1\"/> <stop offset=\"0.084\" stop-color=\"#0008ce\" stop-opacity=\"1\"/> <stop offset=\"0.111\" stop-color=\"#0006d7\" stop-opacity=\"1\"/> <stop offset=\"0.138\" stop-color=\"#0004e1\" stop-opacity=\"1\"/> <stop offset=\"0.165\" stop-color=\"#0001fa\" stop-opacity=\"1\"/> <stop offset=\"0.191\" stop-color=\"#0000fe\" stop-opacity=\"1\"/> <stop offset=\"0.216\" stop-color=\"#0f1eff\" stop-opacity=\"1\"/> <stop offset=\"1\" stop-color=\"#00ffff\" stop-opacity=\"0\"/> </radialGradient> </defs> <path id=\"Path-3\" d=\"M955.3 273.9 C922.8 194 867.9 125.9 796.5 76.9 723.4 26.8 637.7 0.3 548.7 0.3 401.5 0.3 264.9 73.4 183.4 195.9 182.5 197.2 182.3 198.9 182.8 200.4 183.3 202 184.5 203.1 186 203.6 L197.4 207.5 C198.1 207.7 198.8 207.8 199.4 207.8 201.5 207.8 203.5 206.7 204.7 205 242.1 150 292.7 104.3 351.1 72.7 411.4 40.1 479.7 22.8 548.6 22.8 631.9 22.8 712.2 47.4 781 93.8 848.1 139.1 900.2 202.4 931.7 276.7 932.6 278.9 934.8 280.4 937.2 280.4 L950.8 280.4 C952.4 280.4 953.9 279.6 954.7 278.3 955.7 277 955.9 275.4 955.3 273.9 Z M199.4 204.4 C199.1 204.4 198.8 204.3 198.5 204.2 198.8 204.3 199.1 204.4 199.4 204.4 L199.6 204.4 C199.6 204.4 199.5 204.4 199.4 204.4 Z M934.4 278.6 C934.7 278.8 935 279 935.3 279.1 935 278.9 934.7 278.8 934.4 278.6 Z\" fill-opacity=\"1\" fill=\"url(#radial-gradient)\" stroke=\"none\"/> </g> </g> </g> </g> </svg>",
  "gradient": "linear-gradient(135deg, #050f2c, #1a2f63)",
  "categories": [
   {
    "title": "Нові фільми на Disney+",
    "url": "discover/movie",
    "params": {
     "with_watch_providers": "337",
     "watch_region": "UA",
     "sort_by": "primary_release_date.desc",
     "primary_release_date.lte": "{current_date}",
     "vote_count.gte": "5"
    }
   },
   {
    "title": "Нові серіали на Disney+",
    "url": "discover/tv",
    "params": {
     "with_watch_providers": "337",
     "watch_region": "UA",
     "sort_by": "first_air_date.desc",
     "first_air_date.lte": "{current_date}",
     "vote_count.gte": "5"
    }
   },
   {
    "title": "Marvel: Кіновсесвіт (MCU)",
    "url": "discover/movie",
    "params": {
     "with_companies": "420",
     "sort_by": "release_date.desc",
     "vote_count.gte": "200"
    }
   },
   {
    "title": "Marvel: Серіали",
    "url": "discover/tv",
    "params": {
     "with_companies": "420",
     "with_networks": "2739",
     "sort_by": "first_air_date.desc"
    }
   },
   {
    "title": "Зоряні Війни: Фільми",
    "url": "discover/movie",
    "params": {
     "with_companies": "1",
     "sort_by": "release_date.asc"
    }
   },
   {
    "title": "Зоряні Війни: Мандалорець та інші",
    "url": "discover/tv",
    "params": {
     "with_companies": "1",
     "with_keywords": "1930",
     "sort_by": "popularity.desc"
    }
   },
   {
    "title": "Класика Disney",
    "url": "discover/movie",
    "params": {
     "with_companies": "6125",
     "sort_by": "popularity.desc"
    }
   },
   {
    "title": "Pixar: Нескінченність і далі",
    "url": "discover/movie",
    "params": {
     "with_companies": "3",
     "sort_by": "popularity.desc"
    }
   },
   {
    "title": "FX: Дорослі хіти (The Bear, Shogun)",
    "url": "discover/tv",
    "params": {
     "with_networks": "88",
     "sort_by": "popularity.desc"
    }
   },
   {
    "title": "Сімпсони та анімація FOX",
    "url": "discover/tv",
    "params": {
     "with_networks": "19",
     "with_genres": "16",
     "sort_by": "popularity.desc"
    }
   }
  ]
 },
 {
  "id": "hbo",
  "name": "HBO Max",
  "svg": "<svg id=\"레이어_1\" data-name=\"레이어 1\" xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 1240 894.5\"> <g> <g> <g> <path d=\"M985.6482.0953c-100.4861,0-187.3514,58.5811-228.67,143.6164-.1018-1.1192-.2146-2.2465-.345-3.3865C749.9079,81.5007,701.6393,8.3742,616.1691,8.3742h-224.7v500.52H611.2316c79.341,0,140.7414-70.3358,145.2314-130.5054q.41-5.5.4337-10.7219c41.2863,85.1247,128.2,143.7813,228.7515,143.7813,140.4746,0,254.3518-114.47,254.3518-255.6765S1126.1228.0953,985.6482.0953ZM583.8624,393.714H519.7767V307.8607h64.0857c29.1569,0,41.8413,24.0916,41.8413,42.9266C625.7037,373.4106,608.8692,393.714,583.8624,393.714Zm0-188.5518H519.7767V119.309h64.0857c25.0068,0,41.8413,20.3034,41.8413,42.9265C625.7037,181.0705,613.0193,205.1622,583.8624,205.1622Zm98.8226,50.2735c12.3981-3.8318,33.9048-13.4754,50.6956-32.52a259.8885,259.8885,0,0,0,.8,71.4576C717.5083,271.7588,695.6065,259.5328,682.685,255.4357ZM985.9132,382.4119A127.253,127.253,0,1,1,1113.1661,255.159,127.2529,127.2529,0,0,1,985.9132,382.4119Z\"/> <circle cx=\"985.9131\" cy=\"255.159\" r=\"100.0913\" transform=\"translate(108.3426 771.8802) rotate(-45)\"/> </g> <polygon points=\"225.562 8.374 225.562 195.489 139.102 195.489 139.102 8.374 0 8.374 0 508.895 139.102 508.895 139.102 315.288 225.562 315.288 225.562 508.895 364.664 508.895 364.664 8.374 225.562 8.374\"/> </g> <g> <path d=\"M843.4549,576.9984s49.0535,77.73,127.8337,152.3122c-25.7061,24.5422-85.2422,84.7844-134.8356,160.497h90.5248c35.92-56.0952,70.47-93.1441,90.2269-112.1843,19.7569,19.04,54.3072,56.0891,90.2269,112.1843h90.5249c-49.5934-75.7126-109.1295-135.9547-134.8357-160.497,78.78-74.5819,127.8338-152.3122,127.8338-152.3122H1100.43s-21.6688,39.9-83.225,106.2046C955.6486,616.898,933.98,576.9984,933.98,576.9984Z\"/> <path d=\"M266.786,889.8076V680.5512c122.5577-106.3484,118.5219,4.562,118.5219,4.562V889.8076h72.53V671.8755s0-102.8368-84.0544-102.8368c-28.54,0-45.4135,6.4759-67.1467,18.2178,0,0-24.3683,13.11-50.0206,37.9793-4.6973-20.1625-21.6863-56.1971-83.1223-56.1971-39.8132,0-79.07,29.8727-99.2613,48.0384V576.9984H1.7026V889.8076h72.53V681.8585c124.091-108.559,120.0223,3.2547,120.0223,3.2547V889.8076Z\"/> <path d=\"M743.3317,576.9984V614.866c-23.435-28.9267-58.2409-46.8488-104.5181-46.8488-85.4748,0-154.7659,73.0643-154.7659,163.1937s69.2911,163.1938,154.7659,163.1938c46.2772,0,81.0831-18.39,104.5181-47.319v42.7219h72.5944V576.9984ZM648.5184,824.71a94.776,94.776,0,1,1,94.776-94.776A94.7761,94.7761,0,0,1,648.5184,824.71Z\"/> </g> </g> </svg>",
  "gradient": "linear-gradient(135deg, #0f0c29, #302b63)",
  "categories": [
   {
    "title": "Нові фільми WB/HBO",
    "url": "discover/movie",
    "params": {
     "with_companies": "174|49",
     "sort_by": "primary_release_date.desc",
     "primary_release_date.lte": "{current_date}",
     "vote_count.gte": "10"
    }
   },
   {
    "title": "Нові серіали HBO/Max",
    "url": "discover/tv",
    "params": {
     "with_networks": "49|3186",
     "sort_by": "first_air_date.desc",
     "first_air_date.lte": "{current_date}",
     "vote_count.gte": "5"
    }
   },
   {
    "title": "HBO: Головні хіти",
    "url": "discover/tv",
    "params": {
     "with_networks": "49",
     "sort_by": "popularity.desc"
    }
   },
   {
    "title": "Max Originals",
    "url": "discover/tv",
    "params": {
     "with_networks": "3186",
     "sort_by": "popularity.desc"
    }
   },
   {
    "title": "Блокбастери Warner Bros.",
    "url": "discover/movie",
    "params": {
     "with_companies": "174",
     "sort_by": "revenue.desc",
     "vote_count.gte": "1000"
    }
   },
   {
    "title": "Золота колекція HBO (Найвищий рейтинг)",
    "url": "discover/tv",
    "params": {
     "with_networks": "49",
     "sort_by": "vote_average.desc",
     "vote_count.gte": "500",
     "vote_average.gte": "8.0"
    }
   },
   {
    "title": "Епічні світи (Фентезі)",
    "url": "discover/tv",
    "params": {
     "with_networks": "49|3186",
     "with_genres": "10765",
     "sort_by": "popularity.desc"
    }
   },
   {
    "title": "Преміальні драми",
    "url": "discover/tv",
    "params": {
     "with_networks": "49",
     "with_genres": "18",
     "without_genres": "10765",
     "sort_by": "popularity.desc"
    }
   },
   {
    "title": "Доросла анімація (Adult Swim)",
    "url": "discover/tv",
    "params": {
     "with_networks": "3186|80",
     "with_genres": "16",
     "sort_by": "popularity.desc"
    }
   },
   {
    "title": "Всесвіт DC (Фільми)",
    "url": "discover/movie",
    "params": {
     "with_companies": "174",
     "with_keywords": "9715",
     "sort_by": "release_date.desc"
    }
   }
  ]
 },
 {
  "id": "apple",
  "name": "Apple TV+",
  "svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 45.046 17.091\"><defs><style>.a{fill:#000;}</style></defs><title>TV+</title><path class=\"a\" d=\"M9.436,2.742A3.857,3.857,0,0,0,10.316,0a3.769,3.769,0,0,0-2.51,1.311,3.622,3.622,0,0,0-.9,2.631,3.138,3.138,0,0,0,2.53-1.2m.82,1.381c-1.4-.081-2.58.8-3.25.8s-1.69-.756-2.79-.736a4.117,4.117,0,0,0-3.5,2.147c-1.5,2.6-.4,6.473,1.06,8.59.71,1.006,1.56,2.205,2.69,2.166s1.48-.7,2.77-.7,1.67.7,2.79.675,1.9-1.008,2.6-2.1a9.317,9.317,0,0,0,1.17-2.42,3.814,3.814,0,0,1-2.27-3.468,3.9,3.9,0,0,1,1.83-3.256,3.991,3.991,0,0,0-3.1-1.7m8.93-2.016V4.96h2.28V6.845h-2.28V13.6c0,1.008.45,1.522,1.45,1.522a7.482,7.482,0,0,0,.82-.06v1.9a7.823,7.823,0,0,1-1.35.1c-2.36,0-3.27-.917-3.27-3.216V6.89h-1.79V5h1.74V2.107Zm10.25,14.853h-2.5L22.736,5h2.49l2.95,9.608h.06L31.186,5h2.44Zm10.98,0h-2.16v-4.9h-4.64V9.9h4.63V5h2.16V9.9h4.64v2.158h-4.63Z\"/></svg>",
  "gradient": "linear-gradient(135deg, #000000, #333333)",
  "categories": [
   {
    "title": "Нові фільми",
    "url": "discover/movie",
    "params": {
     "with_watch_providers": "350",
     "watch_region": "UA",
     "sort_by": "primary_release_date.desc",
     "primary_release_date.lte": "{current_date}",
     "vote_count.gte": "5"
    }
   },
   {
    "title": "Нові серіали",
    "url": "discover/tv",
    "params": {
     "with_watch_providers": "350",
     "watch_region": "UA",
     "sort_by": "first_air_date.desc",
     "first_air_date.lte": "{current_date}",
     "vote_count.gte": "5"
    }
   },
   {
    "title": "Хіти Apple TV+",
    "url": "discover/tv",
    "params": {
     "with_watch_providers": "350",
     "watch_region": "UA",
     "sort_by": "popularity.desc"
    }
   },
   {
    "title": "Apple Original Films",
    "url": "discover/movie",
    "params": {
     "with_watch_providers": "350",
     "watch_region": "UA",
     "sort_by": "release_date.desc",
     "vote_count.gte": "10"
    }
   },
   {
    "title": "Фантастика Apple",
    "url": "discover/tv",
    "params": {
     "with_watch_providers": "350",
     "watch_region": "UA",
     "with_genres": "10765",
     "sort_by": "vote_average.desc",
     "vote_count.gte": "200"
    }
   },
   {
    "title": "Комедії та Feel-good",
    "url": "discover/tv",
    "params": {
     "with_watch_providers": "350",
     "watch_region": "UA",
     "with_genres": "35",
     "sort_by": "popularity.desc"
    }
   },
   {
    "title": "Трилери та Детективи",
    "url": "discover/tv",
    "params": {
     "with_watch_providers": "350",
     "watch_region": "UA",
     "with_genres": "9648,80",
     "sort_by": "popularity.desc"
    }
   }
  ]
 },
 {
  "id": "amazon",
  "name": "Prime Video",
  "svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 84.6 26.6\"> <path d=\"M39.08 26.46a29.04 29.04 0 0 1-11.33-3 19.2 19.2 0 0 1-5.44-3.86c-1.26-1.27-1.89-2.1-2.01-2.68-.1-.46.08-.75.5-.75.27 0 .71.26 1.47.85 3.32 2.58 7.94 4.45 13.08 5.28a41.02 41.02 0 0 0 19.1-1.46c1.1-.37 1.8-.66 2.93-1.21.74-.37.97-.46 1.21-.47.29-.03.3-.02.46.15.23.25.22.58-.03.96-.23.35-.64.76-1.25 1.25-3.13 2.52-8.22 4.33-13.68 4.86-.98.1-4.15.14-5.01.08zm20.48-2.98c-.32-.27-.26-.57.25-1.42a11.28 11.28 0 0 0 1.4-3.31c.11-.7-.07-.93-.84-1.07-.72-.12-2.41-.03-3.48.19-.2.04-.55.07-.78.07-.4 0-.45 0-.55-.12a.7.7 0 0 1-.15-.33c-.02-.18 0-.23.15-.4a7.1 7.1 0 0 1 4.59-1.6c1.57 0 2.84.38 3.26.98.15.22.16.24.18.97.01.54 0 .87-.07 1.21a7.9 7.9 0 0 1-1.45 3.24 8.82 8.82 0 0 1-1.74 1.59c-.4.2-.55.2-.77 0zM.25 15.84a.48.48 0 0 1-.17-.09C0 15.7 0 15.35 0 9.7c0-3.29.02-6 .03-6.03.09-.13.25-.16 1.03-.16.45 0 .84.02.88.03.11.04.15.16.27.74.06.3.13.56.15.58.02.02.09-.08.16-.22.16-.3.63-.8.94-.97a2.6 2.6 0 0 1 1.71-.34c1.36.21 2.3 1.37 2.72 3.33.1.5.13 2.16.04 2.8a5.27 5.27 0 0 1-1.14 2.78c-.57.6-1.1.87-1.83.9-.53.04-.88-.02-1.28-.22a2.9 2.9 0 0 1-1.03-.97 1.1 1.1 0 0 0-.2-.26c-.02 0-.04.87-.04 1.94 0 1.08-.02 1.99-.04 2.05-.07.17-.25.2-1.18.2-.47 0-.9-.01-.94-.03zm4.1-4.82c.33-.1.64-.44.82-.86.2-.48.28-.95.31-1.7.05-1.3-.25-2.4-.75-2.83-.16-.14-.58-.3-.77-.3-.97 0-1.6 1.11-1.6 2.83 0 1.23.25 2.1.72 2.58.34.33.81.44 1.28.28zm32 2.09a4.08 4.08 0 0 1-3.18-3.16c-.57-2.26.05-4.64 1.52-5.83a3.65 3.65 0 0 1 4.67.01c.56.5.89.96 1.2 1.72.25.62.35 1.16.38 2.02.02.4.01.77 0 .83-.07.27.07.25-2.78.25-1.43 0-2.61.02-2.63.04-.05.08.12.88.25 1.23.18.47.52.83.87.93.75.21 1.47-.13 1.71-.82.17-.47.19-.5.38-.52.14-.01 1.16.2 1.78.35.26.07.29.2.12.62-.18.48-.42.87-.75 1.22a3.45 3.45 0 0 1-2.7 1.13c-.35.01-.73 0-.85-.02zm2.1-5.9c0-.45-.28-1.28-.55-1.6a1.16 1.16 0 0 0-.83-.36c-.47 0-.83.22-1.1.67-.16.29-.35.85-.4 1.2l-.03.23h2.91zM9.28 12.84l-.12-.1V8.2c0-4.18 0-4.56.07-4.61.1-.08 1.66-.12 1.85-.04.15.06.2.17.31.78.05.27.1.5.13.52.01.02.1-.1.18-.26.2-.37.65-.85.96-1a2.8 2.8 0 0 1 1.87-.18c.37.1.52.23.52.44 0 .15-.3 1.4-.43 1.81-.1.3-.16.33-.6.16a3 3 0 0 0-1.04-.26c-.67 0-1.1.35-1.3 1.1-.08.23-.09.6-.11 3.2a22.69 22.69 0 0 1-.08 2.99c-.05.04-.32.06-1.08.07-.98.01-1.02 0-1.13-.08zm6.6.04a.23.23 0 0 1-.13-.1c-.02-.05-.05-8.19-.03-9.02 0-.23.14-.26 1.26-.26 1.11 0 1.13.01 1.15.3v4.54c0 4.35 0 4.41-.09 4.5-.08.08-.14.09-1.08.09-.55 0-1.04-.02-1.09-.05zm3.92 0a.3.3 0 0 1-.15-.15c-.03-.08-.04-1.76-.04-4.58 0-3.77 0-4.46.06-4.54.06-.08.13-.09.92-.1.58-.01.9 0 .98.04.13.05.15.1.3.9l.11.42c.02.01.1-.11.19-.28.28-.56.74-.98 1.3-1.18.21-.08.37-.1.78-.1.55 0 .77.04 1.23.27a3 3 0 0 1 .98 1c.1.17.18.3.2.3.01 0 .09-.09.17-.2a3.24 3.24 0 0 1 1.59-1.28 3.03 3.03 0 0 1 1.6 0c.92.32 1.46 1 1.8 2.27.08.35.09.45.1 3.7.02 2.9 0 3.37-.05 3.45-.06.08-.12.09-1.08.1-.98.01-1.03.01-1.14-.08l-.12-.1-.02-3.02c-.01-2.98-.01-3.03-.11-3.32-.2-.6-.53-.86-1.08-.86-.56 0-.96.3-1.17.89-.15.42-.17.96-.17 3.67 0 2.59 0 2.65-.1 2.74-.08.08-.14.09-1.07.09-1 0-1.11-.02-1.2-.18a35.6 35.6 0 0 1-.05-2.9c0-2.8-.01-3.14-.16-3.6-.2-.64-1-.92-1.63-.57-.41.22-.63.68-.7 1.49-.03.23-.05 1.58-.05 3v2.58l-.1.09c-.1.08-.15.09-1.06.09-.53 0-1-.03-1.06-.05zM16.52 2.8a1.5 1.5 0 0 1-.9-.78 1.76 1.76 0 0 1 0-1.21c.13-.29.41-.57.7-.7a1.8 1.8 0 0 1 1.22 0c.32.15.64.5.75.84.1.34.07.82-.08 1.15-.14.3-.47.58-.8.68-.24.07-.7.08-.89.02zm43.91 10.3c-1.12-.21-2.06-1.34-2.44-2.92a9.49 9.49 0 0 1-.04-3.72c.31-1.43 1-2.48 1.95-2.92a2.44 2.44 0 0 1 3.19.89c.12.18.24.32.26.3.03-.01.05-.81.05-2.03 0-1.97 0-2.01.09-2.1.09-.09.13-.1 1.13-.08a4.1 4.1 0 0 1 1.1.07c.1.1.12 1.02.1 6.6l-.02 5.54-.1.1c-.08.1-.11.1-.92.1a7.2 7.2 0 0 1-.91-.03c-.12-.05-.2-.24-.3-.81a3.2 3.2 0 0 0-.13-.55l-.15.26c-.2.38-.73.89-1.15 1.1-.18.09-.44.18-.57.2-.29.06-.84.06-1.14 0zm1.96-2.12c.73-.35 1.11-1.51 1.03-3.1-.07-1.43-.5-2.27-1.25-2.48a.87.87 0 0 0-.53-.02c-.73.16-1.13.81-1.28 2.05a6.6 6.6 0 0 0 .14 2.32c.17.64.47 1.06.89 1.26.25.12.73.1 1-.03zm7.97 2.1a3.1 3.1 0 0 1-1.12-.42 4.5 4.5 0 0 1-2.07-3.24c-.1-.59-.1-1.69 0-2.27a4.87 4.87 0 0 1 1.99-3.28 4.12 4.12 0 0 1 2-.59c.38 0 1 .12 1.36.26a4.02 4.02 0 0 1 2.12 2.22c.3.71.42 1.37.43 2.3 0 .63 0 .71-.08.8-.08.1-.1.1-2.71.1h-2.63v.15c0 .27.12.81.27 1.15.17.41.38.67.68.82.32.17.83.17 1.18.02.28-.12.6-.46.7-.73l.13-.37c.05-.16.08-.18.22-.19.2-.02 1.8.33 1.95.42.15.1.11.3-.14.83a3.78 3.78 0 0 1-1.07 1.35c-.7.52-1.26.7-2.25.72-.45.01-.76 0-.96-.04zm2.19-5.78c.04-.03.04-.1-.02-.43-.15-.79-.46-1.32-.9-1.52-.65-.3-1.4.1-1.72.92-.14.4-.26.97-.2 1.03.06.06 2.74.06 2.84 0zm6.71 5.78a4.2 4.2 0 0 1-2.7-2.25 6.53 6.53 0 0 1-.5-1.63c-.27-1.9.27-3.74 1.41-4.83a3.5 3.5 0 0 1 1.86-1c2.52-.51 4.7 1.55 4.82 4.58a5.74 5.74 0 0 1-.86 3.4 4.25 4.25 0 0 1-2.18 1.67 5 5 0 0 1-1.85.06zm1.35-2.02c.41-.2.72-.7.89-1.4.08-.36.1-.55.1-1.42 0-.81-.02-1.07-.08-1.34-.23-.97-.62-1.48-1.22-1.61-.8-.16-1.42.43-1.65 1.55-.28 1.35-.11 3.03.38 3.77.14.21.46.47.66.54.2.06.73.02.92-.09zm-33.49 1.78c-.09-.1-.13-.22-.4-1.23A349.58 349.58 0 0 0 45.6 7.6l-.85-3.06c-.11-.39-.2-.74-.2-.8 0-.2.12-.23 1.25-.23.95 0 1.07.01 1.16.08.08.07.15.33.45 1.67l.62 2.81c.23 1 .5 2.24.5 2.3 0 .15.07 0 .12-.25l.74-3.35c.6-2.7.68-3.08.76-3.16.06-.06.22-.08 1.13-.09 1.14 0 1.27.01 1.3.2.01.1-.14.67-.82 3.1l-.97 3.48c-.15.57-.27.98-.62 2.2-.05.17-.12.33-.16.37-.05.06-.26.07-1.44.07-1.3 0-1.38 0-1.45-.09zm6.97 0-.12-.1.01-4.53c.01-4.27.02-4.53.1-4.6.07-.07.18-.08 1.07-.1.85 0 1.03 0 1.14.06l.14.07v4.5c0 3.24-.02 4.55-.05 4.63a.27.27 0 0 1-.15.13c-.05.02-.53.03-1.06.03-.9 0-.97 0-1.08-.1zm.7-10.05c-.4-.1-.8-.47-.92-.86-.1-.27-.1-.7 0-1 .07-.28.39-.65.66-.79s.96-.16 1.25-.04c.33.15.54.34.7.64.11.25.13.32.13.68 0 .48-.09.7-.35.98-.27.28-.55.4-.97.42-.2 0-.42 0-.5-.03z\" fill=\"#0779ff\"/> </svg>",
  "gradient": "linear-gradient(135deg, #0f1c29, #004d40)",
  "categories": [
   {
    "title": "В тренді на Prime Video",
    "url": "discover/tv",
    "params": {
     "with_networks": "1024",
     "sort_by": "popularity.desc"
    }
   },
   {
    "title": "Нові фільми",
    "url": "discover/movie",
    "params": {
     "with_watch_providers": "119",
     "watch_region": "UA",
     "sort_by": "primary_release_date.desc",
     "primary_release_date.lte": "{current_date}",
     "vote_count.gte": "5"
    }
   },
   {
    "title": "Нові серіали",
    "url": "discover/tv",
    "params": {
     "with_networks": "1024",
     "sort_by": "first_air_date.desc",
     "first_air_date.lte": "{current_date}",
     "vote_count.gte": "5"
    }
   },
   {
    "title": "Жорсткий екшн та Антигерої",
    "url": "discover/tv",
    "params": {
     "with_networks": "1024",
     "with_genres": "10765,10759",
     "sort_by": "popularity.desc"
    }
   },
   {
    "title": "Блокбастери MGM та Amazon",
    "url": "discover/movie",
    "params": {
     "with_companies": "1024|21",
     "sort_by": "revenue.desc"
    }
   },
   {
    "title": "Комедії",
    "url": "discover/tv",
    "params": {
     "with_networks": "1024",
     "with_genres": "35",
     "sort_by": "vote_average.desc"
    }
   },
   {
    "title": "Найвищий рейтинг IMDb",
    "url": "discover/tv",
    "params": {
     "with_networks": "1024",
     "vote_average.gte": "8.0",
     "vote_count.gte": "500",
     "sort_by": "vote_average.desc"
    }
   }
  ]
 },
 {
  "id": "hulu",
  "name": "Hulu",
  "svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 216 71.15\"> <g style=\"fill:#1CE783\"> <path d=\"M102.07,22.2c0,0,0,27.75,0,28.71c0,2.54-2.05,4.6-4.6,4.6H87.5c-2.54,0-4.6-2.06-4.6-4.6 c0-0.96,0-28.71,0-28.71H65.74v30.14c0,12.32,7.88,18.81,19.53,18.81H99.7c11.65,0,19.53-6.49,19.53-18.81V22.2H102.07z\"/> <path d=\"M198.85,22.2c0,0,0,27.75,0,28.71c0,2.54-2.05,4.6-4.6,4.6h-9.98c-2.54,0-4.6-2.06-4.6-4.6 c0-0.96,0-28.71,0-28.71h-17.16v30.14c0,12.32,7.88,18.81,19.53,18.81h14.42c11.65,0,19.53-6.49,19.53-18.81V22.2H198.85z\"/> <path d=\"M33.95,22.2c0,0-8.94,0-11,0c-3.86,0-5.8,1.04-5.8,1.04V0H0v71.15h17.15V42.44c0-2.54,2.06-4.6,4.6-4.6h9.98 c2.54,0,4.59,2.06,4.59,4.6v28.71l17.16,0V40.21C53.48,27.21,44.81,22.2,33.95,22.2z\"/> <rect x=\"132.3\" width=\"17.16\" height=\"71.15\"/> </g> </svg>",
  "gradient": "linear-gradient(135deg, #0b1a0e, #1ce783)",
  "categories": [
   {
    "title": "Hulu Originals: У тренді",
    "url": "discover/tv",
    "params": {
     "with_networks": "453",
     "sort_by": "popularity.desc"
    }
   },
   {
    "title": "Драми та Трилери Hulu",
    "url": "discover/tv",
    "params": {
     "with_networks": "453",
     "with_genres": "18,9648",
     "sort_by": "vote_average.desc"
    }
   },
   {
    "title": "Комедії та Анімація для дорослих",
    "url": "discover/tv",
    "params": {
     "with_networks": "453",
     "with_genres": "35,16",
     "sort_by": "popularity.desc"
    }
   },
   {
    "title": "Міні-серіали (Limited Series)",
    "url": "discover/tv",
    "params": {
     "with_networks": "453",
     "with_keywords": "158718",
     "sort_by": "first_air_date.desc"
    }
   }
  ]
 },
 {
  "id": "paramount",
  "name": "Paramount+",
  "svg": "<svg version=\"1.1\" id=\"Layer_1\" xmlns=\"http://www.w3.org/2000/svg\" xmlns:xlink=\"http://www.w3.org/1999/xlink\" x=\"0px\" y=\"0px\" width=\"1000px\" height=\"230.363px\" viewBox=\"-161.599 95.381 1000 230.363\" enable-background=\"new -161.599 95.381 1000 230.363\" xml:space=\"preserve\"> <path fill=\"#0064FF\" d=\"M94.026,154.07c0-39.614-42.017-58.689-91.935-58.689c-53.398,0-102.392,23.657-120.375,60.339 c-4.963,9.773-7.542,20.584-7.528,31.546c-0.227,9.479,2.396,18.807,7.528,26.779c7.705,11.377,21.466,18.527,41.652,18.527 c24.776,0,44.411-13.576,44.411-37.234c0,0,0.364-6.598-7.341-6.598c-6.239,0-7.893,4.399-7.708,6.598 c0.922,18.525-10.092,33.382-29.728,33.382c-22.014,0-31.197-18.708-31.197-38.698c0-40.902,30.829-68.05,62.942-79.786 c15.007-5.667,30.944-8.47,46.985-8.259c36.333,0,66.061,13.942,66.061,51.361c0,31.175-26.24,57.77-57.623,60.157l1.284-4.216 c6.425-22.929,14.315-48.054,27.157-66.58c0.739-1.107,2.02-2.936,3.489-4.768l-1.833-2.203c-2.746,1.666-5.383,3.503-7.897,5.501 c-60.183,46.956-62.011,179.01-142.209,179.01c-2.762,0-5.519-0.184-8.256-0.551c-16.696-2.75-25.51-13.941-25.51-29.523 c0-3.119,1.103-7.34,1.103-9.721c0.127-4.43-3.361-8.123-7.791-8.252c-0.035,0-0.068,0-0.101,0h-0.915 c-7.155,0-10.092,5.678-10.276,13.754c-0.548,23.293,16.696,36.861,43.309,39.434c2.933,0.182,5.87,0.363,8.99,0.363 c62.571,0,100.923-47.32,117.257-104.729c8.273-0.969,16.441-2.686,24.403-5.131C61.374,207.805,94.026,188.373,94.026,154.07z M690.057,167.825h-22.029l-4.949,11.557l-8.629,19.441h-10.269l-3.133,6.604h10.652l-12.853,28.43 c-9.161,19.99-23.479,39.617-31.738,39.617c-1.832,0-2.94-0.738-2.94-2.566c0-1.826,0.547-3.49,2.571-8.623 c2.571-6.057,6.796-14.857,9.914-21.275c4.58-9.354,11.924-23.844,11.924-30.997c0-7.154-4.581-12.841-13.579-12.841 c-10.091,0-19.267,6.059-27.718,14.853l5.511-13.204h-20.729l-16.889,38.516c-6.782,13.574-20.553,36.133-29.182,36.133 c-1.832,0-2.571-1.102-2.571-2.934c0.179-1.648,0.612-3.258,1.286-4.771c0.738-1.65,10.83-25.309,10.83-25.309l18.351-42.001 h-22.384l-17.805,40.898c-5.496,12.658-19.443,34.117-28.442,34.117c-1.567,0.154-2.964-0.992-3.117-2.563c0,0,0,0,0-0.002v-0.738 c0-2.199,1.655-6.236,2.941-9.172l9.353-20.539l19.266-42.001h-22.192l-4.418,9.537c-3.294,6.417-8.806,13.937-17.611,13.937 c-4.225,0-6.235-1.646-7.151-3.299c-1.285-14.124-10.283-21.644-23.493-21.644c-18.351,0-31.381,10.821-40.011,24.029 c-5.653,9.104-10.094,18.906-13.206,29.158c-7.893,13.027-16.146,23.117-22.754,23.117c-1.653,0-2.756-0.922-2.756-3.121 c0-2.201,2.204-7.15,2.938-8.992l14.497-30.811c4.037-9.533,6.796-15.77,6.796-22.007c0-6.604-4.58-11.376-12.116-11.376 c-10.46,0-21.84,6.057-30.83,15.958c0.305-1.572,0.427-3.173,0.366-4.772c0-7.338-3.667-11.191-11.195-11.191 c-9.539,0-19.447,5.692-28.438,15.958l5.873-14.313h-20.189l-17.062,38.528c-8.073,18.16-21.102,36.139-28.445,36.139 c-1.649,0-2.751-0.924-2.751-3.121c0-3.484,3.854-12.105,5.32-15.59l22.573-51.17c1.651-3.85-9.178-6.238-22.94-6.238 c-14.129,0-28.627,6.973-39.267,15.958c-7.523,6.232-13.029,9.354-15.787,9.354c-0.899,0.193-1.785-0.381-1.979-1.279 c-0.026-0.121-0.038-0.246-0.036-0.369c0-3.119,7.523-11.927,7.523-18.711c0-3.117-1.649-5.137-5.875-5.137 c-8.069,0-17.616,7.705-24.588,15.772l5.873-14.125h-19.815l-17.063,38.519c-8.076,18.16-21.472,37.055-28.812,37.055 c-1.653,0-2.749-0.916-2.749-3.121c0-3.484,3.67-11.916,5.687-16.324l22.572-51.352c1.651-3.85-9.177-6.238-22.942-6.238 c-20.369,0-40.189,13.756-50.647,27.879c-11.559,15.219-19.447,31.361-19.633,44.57c-0.18,10.637,5.318,17.238,16.331,17.238 c12.296,0,22.208-9.719,27.893-17.057c-0.337,1.451-0.584,2.922-0.739,4.404c0,7.332,2.937,12.652,11.927,12.652 c7.889,0,18.35-6.602,26.792-17.057l-6.798,15.592h21.467l21.105-47.873c6.989-15.586,14.88-23.654,17.074-23.654 c0.505-0.096,0.993,0.234,1.091,0.738c0.01,0.059,0.016,0.119,0.016,0.178c0,1.652-3.301,6.059-3.301,10.088s2.195,7.15,8.076,7.15 c4.58,0,9.721-2.201,14.31-5.139c-10.826,14.678-18.173,30.084-18.173,42.742c-0.181,10.639,5.318,17.24,16.333,17.24 c11.558,0,22.385-11.006,28.257-18.342c-0.221,1.703-0.343,3.418-0.366,5.135c0,7.156,4.039,13.207,12.295,13.207 c9.172,0,16.515-5.689,25.69-16.873l-6.796,15.406h22.016l20.183-45.672c8.809-19.809,20.734-30.451,26.607-30.451 c1.467-0.151,2.782,0.915,2.935,2.384c0,0.002,0,0.006,0.001,0.008v0.547c-0.242,2.227-0.863,4.398-1.834,6.418l-28.967,66.947 h22.571l20.554-46.59c8.803-19.988,18.533-29.714,25.872-29.714c2.201,0,3.122,1.108,3.122,3.486 c-0.196,2.555-0.882,5.047-2.019,7.346l-19.821,42.18c-1.825,4.061-2.942,8.4-3.304,12.836c0,6.422,3.485,12.117,13.399,12.117 c12.854,0,22.571-9.721,33.577-24.211v3.117c0.921,11.555,7.342,21.643,24.406,21.643c20.184,0,36.524-13.941,46.424-36.129 c3.744-7.801,6.167-16.172,7.165-24.77c2.21,1.121,4.68,1.631,7.151,1.479c3.335,0.037,6.621-0.785,9.545-2.389l-3.486,7.518 c-4.049,8.439-8.452,17.793-11.924,25.686c-2.199,4.666-3.508,9.701-3.855,14.85c0,7.883,4.402,13.574,13.386,13.574 s21.291-8.438,30.098-20.359h0.191c-0.59,2.465-0.901,4.986-0.931,7.518c0,6.605,2.024,12.842,11.199,12.842 c10.653,0,18.898-7.705,26.979-17.428l-6.796,15.41h22.206l17.806-40.352c10.092-22.742,20.183-36.496,29.534-36.496 c1.607-0.057,2.981,1.148,3.133,2.75v0.543c0,3.855-5.511,14.309-10.461,24.762c-4.595,9.539-8.082,16.871-10.461,22.563 c-2.208,4.795-3.514,9.953-3.855,15.219c0,6.967,3.855,12.287,12.485,12.287c12.839,0,25.871-12.471,32.83-21.828 c-1.57,4.486-2.433,9.186-2.557,13.936c0,12.846,7.697,19.264,18.527,19.264c7.196-0.055,14.191-2.363,20.006-6.6 c8.437-5.873,15.234-14.674,20.922-22.744l-3.855-3.672c-5.319,7.521-11.199,14.676-17.258,19.078 c-3.193,2.699-7.199,4.25-11.378,4.402c-4.579,0-7.52-2.387-7.52-8.25s2.748-13.76,6.975-24.4 c0.176-0.178,6.234-13.754,11.923-26.773c4.772-11.012,9.544-21.645,10.461-23.846h14.495l2.938-6.604h-14.315L690.057,167.825z M64.122,273.656c-3.118,0-5.32-1.1-5.32-5.135c0.182-10.824,9.171-30.08,20.372-45.49c7.888-10.637,18.163-18.521,29.174-18.521 L94.4,235.685C83.94,259.166,72.563,273.656,64.122,273.656z M201.383,273.656c-3.117,0-5.319-1.1-5.5-5.135 c0.182-10.824,9.172-30.08,20.369-45.49c7.886-10.637,18.165-18.521,29.175-18.521l-13.95,31.175 c-10.64,24.033-21.466,37.971-30.097,37.971H201.383z M445.071,212.951c-0.547,11.918-11.008,40.709-23.301,57.957 c-4.949,6.969-9.176,8.984-12.839,8.984c-5.143,0-6.62-4.221-5.882-10.455c1.094-10.82,10.092-36.131,22.577-53.555 c5.688-7.887,9.545-11.19,13.947-11.19C443.977,204.692,445.262,208.362,445.071,212.951z M787.559,198.821l20.212-46.649h-23.92 l-20.213,46.649h-50.841l-8.481,19.563h50.856l-20.212,46.648h23.92l20.214-46.648h50.84l8.467-19.563H787.559z\"/> </svg>",
  "gradient": "linear-gradient(135deg, #003366, #0066cc)",
  "categories": [
   {
    "title": "Блокбастери Paramount Pictures",
    "url": "discover/movie",
    "params": {
     "with_companies": "4",
     "sort_by": "revenue.desc"
    }
   },
   {
    "title": "Paramount+ Originals",
    "url": "discover/tv",
    "params": {
     "with_networks": "4330",
     "sort_by": "popularity.desc"
    }
   },
   {
    "title": "Всесвіт Йеллоустоун",
    "url": "discover/tv",
    "params": {
     "with_networks": "318|4330",
     "with_genres": "37,18",
     "sort_by": "popularity.desc"
    }
   },
   {
    "title": "Star Trek: Остання межа",
    "url": "discover/tv",
    "params": {
     "with_networks": "4330",
     "with_keywords": "159223",
     "sort_by": "first_air_date.desc"
    }
   },
   {
    "title": "Nickelodeon: Для дітей",
    "url": "discover/tv",
    "params": {
     "with_networks": "13",
     "sort_by": "popularity.desc"
    }
   }
  ]
 },
 {
  "id": "syfy",
  "name": "Syfy",
  "svg": "<svg version=\"1.1\" id=\"Layer_1\" xmlns=\"http://www.w3.org/2000/svg\" xmlns:xlink=\"http://www.w3.org/1999/xlink\" x=\"0px\" y=\"0px\" width=\"1000px\" height=\"245.582px\" viewBox=\"-326.5 140.209 1000 245.582\" enable-background=\"new -326.5 140.209 1000 245.582\" xml:space=\"preserve\"> <g id=\"Clip-2\"> </g> <g id=\"Clip-5\"> </g> <g id=\"Clip-8\"> </g> <g> <defs> <filter id=\"Adobe_OpacityMaskFilter\" filterUnits=\"userSpaceOnUse\" x=\"-80.986\" y=\"140.209\" width=\"242.146\" height=\"245.58\"> <feColorMatrix type=\"matrix\" values=\"1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 1 0\"/> </filter> </defs> <mask maskUnits=\"userSpaceOnUse\" x=\"-80.986\" y=\"140.209\" width=\"242.146\" height=\"245.58\" id=\"mask-2\"> <g filter=\"url(#Adobe_OpacityMaskFilter)\"> <polygon id=\"path-1\" fill=\"#FFFFFF\" points=\"-80.986,140.21 161.16,140.21 161.16,385.789 -80.986,385.789 \"/> </g> </mask> <path id=\"Fill-1\" mask=\"url(#mask-2)\" d=\"M155.556,140.209H57.469c-2.189,2.19-3.416,3.418-5.604,5.605v116.616H27.187V145.815 l-5.604-5.605h-96.964c-2.189,2.19-3.415,3.418-5.604,5.605v117.738l66.425,67.021v49.611c2.189,2.188,3.415,3.412,5.604,5.604 H88.01c2.189-2.191,3.415-3.416,5.604-5.604v-50.188l67.546-67.567V145.815C158.972,143.627,157.745,142.4,155.556,140.209\"/> <defs> <filter id=\"Adobe_OpacityMaskFilter_1_\" filterUnits=\"userSpaceOnUse\" x=\"431.353\" y=\"140.212\" width=\"242.147\" height=\"245.579\"> <feColorMatrix type=\"matrix\" values=\"1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 1 0\"/> </filter> </defs> <mask maskUnits=\"userSpaceOnUse\" x=\"431.353\" y=\"140.212\" width=\"242.147\" height=\"245.579\" id=\"mask-4\"> <g filter=\"url(#Adobe_OpacityMaskFilter_1_)\"> <polygon id=\"path-3\" fill=\"#FFFFFF\" points=\"673.5,140.212 673.5,385.791 431.353,385.791 431.353,140.212 \"/> </g> </mask> <path id=\"Fill-4\" mask=\"url(#mask-4)\" d=\"M667.896,140.212h-98.088c-2.189,2.189-3.415,3.419-5.604,5.607v116.616h-24.678V145.819 c-2.189-2.188-3.414-3.417-5.604-5.607h-96.964c-2.189,2.189-3.416,3.419-5.605,5.607v117.734l66.426,67.021v49.611 c2.189,2.189,3.414,3.416,5.604,5.605h96.967c2.189-2.189,3.416-3.416,5.604-5.605v-50.184l67.547-67.567V145.819 C671.311,143.631,670.084,142.401,667.896,140.212\"/> <defs> <filter id=\"Adobe_OpacityMaskFilter_2_\" filterUnits=\"userSpaceOnUse\" x=\"-326.5\" y=\"140.209\" width=\"220.834\" height=\"122.221\"> <feColorMatrix type=\"matrix\" values=\"1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 1 0\"/> </filter> </defs> <mask maskUnits=\"userSpaceOnUse\" x=\"-326.5\" y=\"140.209\" width=\"220.834\" height=\"122.221\" id=\"mask-6\"> <g filter=\"url(#Adobe_OpacityMaskFilter_2_)\"> <polygon id=\"path-5\" fill=\"#FFFFFF\" points=\"-326.5,140.21 -105.666,140.21 -105.666,262.431 -326.5,262.431 \"/> </g> </mask> <path id=\"Fill-7\" mask=\"url(#mask-6)\" d=\"M-111.27,140.209h-166.187l-49.044,49.058v67.573c2.19,2.19,3.417,3.416,5.604,5.59 h104.813v-24.106h104.813c2.19-2.19,3.415-3.418,5.604-5.609v-86.9C-107.854,143.627-109.079,142.4-111.27,140.209\"/> <path id=\"Fill-10\" d=\"M-320.895,286.539c-2.189,2.189-3.417,3.418-5.604,5.607v88.037c2.188,2.188,3.415,3.416,5.604,5.605h166.187 l49.042-49.057v-68.693c-2.188-2.191-3.415-3.42-5.604-5.607h-104.813v24.107H-320.895z\"/> <path id=\"Fill-12\" d=\"M401.07,140.212H234.883l-49.043,49.059v190.915c2.189,2.189,3.417,3.416,5.604,5.605h96.967 c2.188-2.189,3.415-3.416,5.604-5.605v-30.553H401.07c2.189-2.193,3.414-3.42,5.604-5.609v-75.982 c-2.189-2.191-3.414-3.416-5.604-5.606H294.016v-24.109H401.07c2.189-2.189,3.414-3.417,5.604-5.606v-86.9 C404.484,143.631,403.26,142.401,401.07,140.212\"/> </g> </svg>",
  "gradient": "linear-gradient(135deg, #1a0b2e, #6a1b9a)",
  "categories": [
   {
    "title": "Хіти телеканалу Syfy",
    "url": "discover/tv",
    "params": {
     "with_networks": "77",
     "sort_by": "popularity.desc"
    }
   },
   {
    "title": "Космічні подорожі та Наукова Фантастика",
    "url": "discover/tv",
    "params": {
     "with_networks": "77",
     "with_genres": "10765",
     "with_keywords": "3801",
     "sort_by": "vote_average.desc"
    }
   },
   {
    "title": "Містика, Жахи та Фентезі",
    "url": "discover/tv",
    "params": {
     "with_networks": "77",
     "with_genres": "9648,10765",
     "without_keywords": "3801",
     "sort_by": "popularity.desc"
    }
   }
  ]
 },
 {
  "id": "educational_and_reality",
  "name": "Пізнавальне",
  "svg": "<svg viewBox=\"0 0 64 64\" xmlns=\"http://www.w3.org/2000/svg\"><circle cx=\"32\" cy=\"32\" r=\"26\" fill=\"none\" stroke=\"#f57c00\" stroke-width=\"4\"/><ellipse cx=\"32\" cy=\"32\" rx=\"11\" ry=\"26\" fill=\"none\" stroke=\"#f57c00\" stroke-width=\"3\"/><path d=\"M6 32h52M10 19h44M10 45h44\" stroke=\"#f57c00\" stroke-width=\"3\" fill=\"none\"/></svg>",
  "gradient": "linear-gradient(135deg, #3e2723, #ff6f00)",
  "categories": [
   {
    "title": "Нові випуски: Discovery, NatGeo, BBC",
    "url": "discover/tv",
    "params": {
     "with_networks": "64|91|43|2696|4|65",
     "sort_by": "first_air_date.desc",
     "first_air_date.lte": "{current_date}",
     "vote_count.gte": "0"
    }
   },
   {
    "title": "Discovery Channel: Хіти",
    "url": "discover/tv",
    "params": {
     "with_networks": "64",
     "sort_by": "popularity.desc"
    }
   },
   {
    "title": "National Geographic: Світ навколо",
    "url": "discover/tv",
    "params": {
     "with_networks": "43",
     "sort_by": "popularity.desc"
    }
   },
   {
    "title": "Animal Planet: Тварини",
    "url": "discover/tv",
    "params": {
     "with_networks": "91",
     "sort_by": "popularity.desc"
    }
   },
   {
    "title": "BBC Earth: Природа (Високий рейтинг)",
    "url": "discover/tv",
    "params": {
     "with_networks": "4",
     "with_genres": "99",
     "sort_by": "vote_average.desc",
     "vote_count.gte": "50"
    }
   },
   {
    "title": "Кулінарні битви та Шеф-кухарі",
    "url": "discover/tv",
    "params": {
     "with_genres": "10764",
     "with_keywords": "222083",
     "without_keywords": "10636,5481",
     "sort_by": "popularity.desc"
    }
   },
   {
    "title": "Голос, Танці та Шоу талантів",
    "url": "discover/tv",
    "params": {
     "with_genres": "10764",
     "with_keywords": "4542|4568|2643",
     "without_keywords": "5481,9714",
     "sort_by": "popularity.desc"
    }
   },
   {
    "title": "Шоу про виживання",
    "url": "discover/tv",
    "params": {
     "with_genres": "10764",
     "with_keywords": "5481|10348",
     "sort_by": "popularity.desc"
    }
   },
   {
    "title": "Наука, Техніка та Експерименти",
    "url": "discover/tv",
    "params": {
     "with_genres": "99",
     "with_keywords": "12554|4924",
     "sort_by": "popularity.desc"
    }
   },
   {
    "title": "Подорожі та Туризм",
    "url": "discover/tv",
    "params": {
     "with_genres": "99,10764",
     "with_keywords": "9714",
     "sort_by": "vote_average.desc",
     "vote_count.gte": "20"
    }
   },
   {
    "title": "True Crime: Реальні розслідування",
    "url": "discover/tv",
    "params": {
     "with_genres": "99",
     "with_keywords": "10714|9840",
     "sort_by": "popularity.desc"
    }
   }
  ]
 }
];

  var I18N = {
    title: { uk: 'Стрімінги', ru: 'Стриминги', en: 'Streaming' }
  };
  function lang() {
    var l = String(Lampa.Storage.get('language', 'uk') || 'uk').toLowerCase();
    if (l === 'ua') l = 'uk';
    return ['uk', 'ru', 'en'].indexOf(l) < 0 ? 'en' : l;
  }
  function tr(k) { var p = I18N[k]; return p ? (p[lang()] || p.uk) : k; }

  function byId(id) { for (var i = 0; i < SERVICES.length; i++) if (SERVICES[i].id === id) return SERVICES[i]; return null; }
  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function tmdbUrl(path, params, page) {
    var q = ['api_key=' + Lampa.TMDB.key(), 'language=' + (Lampa.Storage.get('tmdb_lang', '') || Lampa.Storage.get('language', 'uk'))];
    if (page) q.push('page=' + page);
    for (var k in (params || {})) {
      var v = params[k];
      if (v === '{current_date}') v = today();
      q.push(k + '=' + encodeURIComponent(v).replace(/%7C/g, '|').replace(/%2C/g, ','));
    }
    return Lampa.TMDB.api(path + '?' + q.join('&'));
  }
  function fixPosters(json) {
    if (json && json.results) json.results.forEach(function (i) { if (!i.poster_path && i.backdrop_path) i.poster_path = i.backdrop_path; });
  }

  // ---------- CSS ----------
  function addCss() {
    if (document.getElementById('movily-streamings-css')) return;
    var st = document.createElement('style');
    st.id = 'movily-streamings-css';
    var S = 'body .card.card--studio';
    st.textContent = [
      S + '{width:12em!important;height:6.75em!important;min-width:0!important;padding:0!important;margin-right:.9em!important;background:#f5f7fa!important;border-radius:.8em!important;display:flex!important;align-items:center;justify-content:center;overflow:hidden;box-shadow:0 3px 10px rgba(0,0,0,.35);border:1px solid rgba(255,255,255,.06);transition:transform .18s ease-out,box-shadow .18s ease-out}',
      S + '.focus{transform:scale(1.06);box-shadow:0 0 18px rgba(255,255,255,.9);z-index:10}',
      S + ' .card__view{width:100%!important;height:100%!important;padding:.6em!important;margin:0!important;box-sizing:border-box!important;display:block!important;position:relative;background:none!important;border-radius:0!important;box-shadow:none!important}',
      S + ' .card__view:after,' + S + ' .card__view:before{display:none!important}',
      S + ' .card__img,' + S + ' .card__icons,' + S + ' .card__vote,' + S + ' .card__age,' + S + ' .card__type,' + S + ' .card__title,' + S + ' .card__promo,' + S + ' .card__marker,' + S + ' .nfx-card-overlay{display:none!important}',
      '.studio-logo-wrap{width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center}',
      '.studio-logo-img{display:flex;align-items:center;justify-content:center;width:70%;height:55%}',
      '.studio-logo-img svg{max-width:100%;max-height:100%;width:100%;height:100%}',
      '.studio-name-under-logo{font-size:.85em;font-weight:600;color:#000;text-align:center;margin-top:.5em;width:100%}',
      'body .studios_main .card--wide,body .studios_view .card--wide{width:18.3em!important}',
      '.studios_view .category-full{padding-top:1em}'
    ].join('\n');
    // built-in AppleTV AGNative styles every «.items-line .card» with a higher specificity: repeat the
    // studio rules under the same prefix so the streaming row keeps its own size and logo
    st.textContent += '\n' + st.textContent.split('\n').filter(function (l) { return l.indexOf(S) === 0; })
      .map(function (l) { return l.split(S).join('body.appletv-agnative-topnav[data-agnative-backdrop][data-agnative-card-size] .items-line .card.card--studio[data-nfx-switched]'); }).join('\n');
    (document.head || document.documentElement).appendChild(st);
  }

  function setBg(grad) {
    try { $('.background').css('background', grad); $('.background__img').css('opacity', 0); } catch (e) {}
  }

  // ---------- ряд на головній ----------
  function open(s) {
    Lampa.Activity.push({ url: '', title: s.name, component: 'studios_main', service_id: s.id, page: 1 });
  }
  function addRow() {
    window.__movily_streamings_title = tr('title');
    if (!Lampa.ContentRows || !Lampa.ContentRows.add) return;
    Lampa.ContentRows.add({
      index: 1,
      name: 'movily_streamings_row',
      title: tr('title'),
      screen: ['main'],
      call: function () {
        return function (callback) {
          var items = SERVICES.map(function (s) {
            return {
              title: s.name,
              params: {
                createInstance: function () {
                  return Lampa.Maker.make('Card', this, function (module) { return module.only('Card', 'Callback'); });
                },
                emit: {
                  onFocus: function () { setBg(s.gradient); },
                  onHover: function () { setBg(s.gradient); },
                  onCreate: function () {
                    var item = $(this.html);
                    item.addClass('card--studio').attr('data-nfx-switched', 'surs');
                    var view = item.find('.card__view');
                    view.empty().append(
                      $('<div class="studio-logo-wrap"></div>')
                        .append($('<div class="studio-logo-img"></div>').html(s.svg))
                        .append($('<div class="studio-name-under-logo"></div>').text(s.name))
                    );
                  },
                  onlyEnter: function () { open(s); }
                }
              }
            };
          });
          callback({ results: items, title: tr('title'), params: { items: { view: 15, mapping: 'line' } } });
        };
      }
    });
  }

  // ---------- сторінка сервісу: підбірки (syvyj/studios.js) ----------
  function StudiosMain(object) {
    var comp = new Lampa.InteractionMain(object);
    var s = byId(object.service_id);
    if (!s) return comp;

    comp.create = function () {
      var _this = this;
      this.activity.loader(true);
      var cats = s.categories;
      var network = new Lampa.Reguest();
      var status = new Lampa.Status(cats.length);

      status.onComplite = function () {
        var full = [];
        Object.keys(status.data || {}).sort(function (a, b) { return a - b; }).forEach(function (key) {
          var data = status.data[key], cat = cats[parseInt(key, 10)];
          if (cat && data && data.results && data.results.length) {
            Lampa.Utils.extendItemsParams(data.results, { style: { name: 'wide' } });
            full.push({ title: cat.title, results: data.results, url: cat.url, params: cat.params, service_id: s.id });
          }
        });
        if (full.length) { _this.build(full); _this.activity.loader(false); }
        else _this.empty();
      };

      cats.forEach(function (cat, i) {
        network.silent(tmdbUrl(cat.url, cat.params), function (json) {
          fixPosters(json);
          status.append(String(i), json);
        }, function () { status.error(); });
      });
      return this.render();
    };

    comp.onMore = function (data) {
      Lampa.Activity.push({ url: data.url, params: data.params, title: data.title, component: 'studios_view', page: 1 });
    };
    return comp;
  }

  function StudiosView(object) {
    var comp = new Lampa.InteractionCategory(object);
    var network = new Lampa.Reguest();

    comp.create = function () {
      var _this = this;
      network.silent(tmdbUrl(object.url, object.params, 1), function (json) {
        fixPosters(json);
        _this.build(json);
      }, this.empty.bind(this));
    };
    comp.nextPageReuest = function (page, resolve, reject) {
      network.silent(tmdbUrl(object.url, object.params, page), function (json) { fixPosters(json); resolve(json); }, reject);
    };
    return comp;
  }

  function start() {
    addCss();
    Lampa.Component.add('studios_main', StudiosMain);
    Lampa.Component.add('studios_view', StudiosView);
    addRow();
  }
  start();
})();


/* ===== movily-home-rails ===== */
/* Movily: separate TMDB carousels on the Home screen. */
(function () {
  'use strict';
  if (window.__movily_home_rails) return;
  window.__movily_home_rails = true;

  var cache = {};
  var TTL = 20 * 60 * 1000;
  var searchCache = {};
  var searchQuery = '';
  var searchRefreshTimer = 0;
  var searchOrderObserver = null;
  var searchOrderTimer = 0;
  var SEARCH_TTL = 5 * 60 * 1000;

  function refreshHomeSearch() {
    try {
      var lampa = L();
      var active = lampa && lampa.Activity && lampa.Activity.active();
      if (active && active.component === 'main' && active.activity && typeof active.activity.refresh === 'function') active.activity.refresh();
    } catch (e) {}
  }

  function setHomeSearchQuery(value) {
    var query = String(value || '').replace(/\s+/g, ' ').trim();
    if (query.length < 2) query = '';
    if (query === searchQuery) return;
    searchQuery = query;
    window.__movily_search_title = query ? searchResultsTitle() : '';
    clearTimeout(searchRefreshTimer);
    searchRefreshTimer = setTimeout(function () {
      searchRefreshTimer = 0;
      refreshHomeSearch();
    }, 400);
  }
  window.__movilySetHomeSearchQuery = setHomeSearchQuery;
  window.__movilySubmitHomeSearch = function (value) {
    var query = String(value || '').replace(/\s+/g, ' ').trim();
    if (query.length < 2) query = '';
    searchQuery = query;
    window.__movily_search_title = query ? searchResultsTitle() : '';
    clearTimeout(searchRefreshTimer);
    searchRefreshTimer = 0;
    refreshHomeSearch();
  };

  function L() { return window.Lampa; }
  function language() {
    try { return String(L().Storage.get('language', 'uk') || 'uk'); } catch (e) { return 'uk'; }
  }
  function tmdbLanguage() {
    try { return String(L().Storage.field('tmdb_lang') || language()); } catch (e) { return language(); }
  }
  function titleFor(row) {
    var lang = language();
    return lang === 'ru' || lang === 'be' ? row.ru : lang === 'en' ? row.en : row.uk;
  }
  function request(path, ok, fail) {
    try {
      var lampa = L();
      var query = (path.indexOf('?') < 0 ? '?' : '&') + 'api_key=' + lampa.TMDB.key() + '&language=' + encodeURIComponent(tmdbLanguage());
      var url = lampa.TMDB.api(path + query);
      new lampa.Reguest().silent(url, ok, fail || function () {});
    } catch (e) {
      if (fail) fail(e);
    }
  }
  function isAnime(item) {
    var language = String(item && item.original_language || '').toLowerCase();
    var animation = false;
    (item && item.genre_ids || []).forEach(function (id) { if (Number(id) === 16) animation = true; });
    return animation && /^(ja|zh|ko)$/.test(language);
  }
  function visibleItems(row, list) {
    return (list || []).filter(function (item) {
      if (!item || !item.id || item.adult || !item.poster_path) return false;
      if (row.kind === 'cartoons') return !isAnime(item);
      if (row.kind === 'anime') return isAnime(item);
      return true;
    }).slice(0, 14);
  }
  function card(item, type) {
    var data = {};
    Object.keys(item).forEach(function (key) { data[key] = item[key]; });
    data.source = 'tmdb';
    data.method = type;
    data.media_type = type;
    if (!data.title) data.title = data.name || '';
    if (type === 'tv' && !data.original_title) data.original_title = data.original_name || '';
    data.params = data.params || {};
    data.params.createInstance = function () {
      return L().Maker.make('Card', data, function (module) { return module.only('Card', 'Callback'); });
    };
    data.params.emit = {
      onlyEnter: function () {
        L().Activity.push({ url: '', component: 'full', id: data.id, method: type, card: data, source: 'tmdb' });
      }
    };
    return data;
  }
  function searchResultsTitle() {
    var lang = language();
    return lang === 'ru' || lang === 'be' ? 'Результаты поиска' : lang === 'en' ? 'Search results' : 'Результати пошуку';
  }
  function deliverSearch(callback, items) {
    var results = (items || []).filter(function (item) {
      return item && item.id && !item.adult && item.poster_path && (item.media_type === 'movie' || item.media_type === 'tv');
    }).slice(0, 20).map(function (item) {
      return card(item, item.media_type === 'tv' ? 'tv' : 'movie');
    });
    callback({ title: searchResultsTitle(), results: results, params: { items: { view: 15, mapping: 'line' } } });
  }
  function loadSearch(query, callback) {
    var key = tmdbLanguage() + ':' + query.toLowerCase();
    var saved = searchCache[key];
    if (saved && Date.now() - saved.time < SEARCH_TTL) return deliverSearch(callback, saved.items);
    request('search/multi?query=' + encodeURIComponent(query) + '&include_adult=false&page=1', function (json) {
      var items = json && Array.isArray(json.results) ? json.results : [];
      searchCache[key] = { time: Date.now(), items: items };
      if (query !== searchQuery) return;
      deliverSearch(callback, items);
    }, function () {
      if (query === searchQuery) deliverSearch(callback, []);
    });
  }
  function placeSearchBeforeStreamings() {
    searchOrderTimer = 0;
    window.__movily_search_title = searchQuery.length >= 2 ? searchResultsTitle() : '';
    if (searchQuery.length < 2) return;
    try {
      var lampa = L();
      var active = lampa && lampa.Activity && lampa.Activity.active();
      if (!active || active.component !== 'main') return;
      var streamTitle = String(window.__movily_streamings_title || 'Стрімінги').trim();
      var headings = document.querySelectorAll('.items-line__title');
      var searchRow = null;
      var streamRow = null;
      Array.prototype.forEach.call(headings, function (heading) {
        var title = String(heading.textContent || '').trim();
        if (title === searchResultsTitle()) searchRow = heading.parentElement && heading.parentElement.parentElement;
        if (title === streamTitle) streamRow = heading.parentElement && heading.parentElement.parentElement;
      });
      if (!searchRow || !streamRow || searchRow === streamRow || searchRow.parentNode !== streamRow.parentNode) return;
      var sibling = streamRow.nextElementSibling;
      while (sibling && sibling !== searchRow) sibling = sibling.nextElementSibling;
      if (sibling === searchRow) searchRow.parentNode.insertBefore(searchRow, streamRow);
    } catch (e) {}
  }
  function observeSearchOrder() {
    if (searchOrderObserver || !window.MutationObserver || !document.body) return;
    searchOrderObserver = new MutationObserver(function () {
      if (searchQuery.length < 2 || searchOrderTimer) return;
      searchOrderTimer = setTimeout(placeSearchBeforeStreamings, 80);
    });
    searchOrderObserver.observe(document.body, { childList: true, subtree: true });
  }
  function moreTitle() {
    var lang = language();
    return lang === 'ru' || lang === 'be' ? 'Ещё' : lang === 'en' ? 'More' : 'Ще';
  }
  function openMore(row) {
    var lampa = L();
    var source = row.kind === 'anime' ? 'cub' : 'tmdb';
    if (row.kind !== 'anime') {
      try { source = lampa.Storage.field('source') || source; } catch (e) {}
    }
    var page = { url: row.more.url, title: titleFor(row), component: 'category', source: source, page: 1 };
    if (row.more.genres) page.genres = row.more.genres;
    lampa.Activity.push(page);
  }
  function moreCard(row, posterPath) {
    var label = moreTitle();
    var data = {
      id: 'movily_more_' + row.kind,
      title: label,
      name: label,
      source: 'tmdb',
      method: row.type,
      media_type: row.type,
      params: {}
    };
    if (posterPath) data.poster_path = posterPath;
    else data.img = './img/img_load.svg';
    data.params.createInstance = function () {
      return L().Maker.make('Card', data, function (module) { return module.only('Card', 'Callback'); });
    };
    data.params.emit = {
      onCreate: function () {
        var root = this.html && (this.html[0] || this.html);
        var view = root && root.querySelector && root.querySelector('.card__view');
        if (!view) return;
        if (root.classList) root.classList.add('card--movily-more');
        view.style.position = 'relative';
        var overlay = document.createElement('div');
        overlay.className = 'movily-more-label';
        overlay.textContent = label;
        overlay.style.cssText = 'position:absolute;top:0;right:0;bottom:0;left:0;display:flex;align-items:center;justify-content:center;padding:8px;background:linear-gradient(145deg,rgba(4,10,26,.38),rgba(4,10,26,.82));color:#fff;font-size:22px;font-weight:700;text-shadow:0 2px 5px rgba(0,0,0,.9);pointer-events:none;';
        view.appendChild(overlay);
      },
      onlyEnter: function () { openMore(row); }
    };
    return data;
  }
  function deliver(row, callback, list) {
    var items = visibleItems(row, list);
    var results = items.map(function (item) { return card(item, row.type); });
    results.push(moreCard(row, items.length ? items[items.length - 1].poster_path : ''));
    callback({
      title: titleFor(row),
      results: results,
      params: { items: { view: 15, mapping: 'line' } }
    });
  }
  var rowsRegistered = false;
  var homeRows = {
    movily_streamings_row: true,
    movily_home_movies: true,
    movily_home_series: true,
    movily_home_cartoons: true,
    movily_home_anime: true
  };
  function load(row, callback) {
    var key = row.kind + ':' + tmdbLanguage();
    var saved = cache[key];
    if (saved && Date.now() - saved.time < TTL) return deliver(row, callback, saved.items);
    request(row.url, function (json) {
      var items = json && Array.isArray(json.results) ? json.results : [];
      cache[key] = { time: Date.now(), items: items };
      deliver(row, callback, items);
    }, function () {
      deliver(row, callback, []);
    });
  }
  function addRows() {
    var lampa = L();
    if (!lampa || !lampa.ContentRows || !lampa.ContentRows.add || !lampa.TMDB || !lampa.Reguest) return false;
    if (rowsRegistered) return true;
    var rows = [
      { kind: 'movies', type: 'movie', index: 3, url: 'trending/movie/week', more: { url: 'movie' }, uk: 'Фільми', ru: 'Фильмы', en: 'Movies' },
      { kind: 'series', type: 'tv', index: 4, url: 'trending/tv/week', more: { url: 'tv' }, uk: 'Серіали', ru: 'Сериалы', en: 'TV Series' },
      { kind: 'cartoons', type: 'movie', index: 5, url: 'discover/movie?with_genres=16&sort_by=popularity.desc', more: { url: 'movie', genres: 16 }, uk: 'Мультфільми', ru: 'Мультфильмы', en: 'Cartoons' },
      { kind: 'anime', type: 'tv', index: 6, url: 'discover/tv?with_genres=16&with_original_language=ja&sort_by=popularity.desc', more: { url: 'anime' }, uk: 'Аніме', ru: 'Аниме', en: 'Anime' }
    ];
    rows.forEach(function (row) {
      lampa.ContentRows.add({
        name: 'movily_home_' + row.kind,
        title: titleFor(row),
        index: row.index,
        screen: ['main'],
        call: function () {
          return function (callback) { load(row, callback); };
        }
      });
    });
    rowsRegistered = true;
    return true;
  }
  function filterHomeSource(source, api) {
    if (!source || typeof source.main !== 'function' || source.main.__movily_home_filter) return false;
    var originalMain = source.main;
    var filteredMain = function () {
      var lampa = L();
      var contentRows = lampa && lampa.ContentRows;
      var storage = lampa && lampa.Storage;
      var originalRowsCall = contentRows && contentRows.call;
      var originalPartNext = api.partNext;
      var originalStorageGet = storage && storage.get;
      if (typeof originalRowsCall !== 'function' || typeof originalPartNext !== 'function' || typeof originalStorageGet !== 'function') {
        return originalMain.apply(this, arguments);
      }

      var allowed = [];
      var sawMainRows = false;
      contentRows.call = function (screen, params, calls) {
        if (screen !== 'main' || !Array.isArray(calls)) return originalRowsCall.apply(this, arguments);
        sawMainRows = true;
        var rowCalls = [];
        storage.get = function (key, fallback) {
          if (typeof key === 'string' && key.indexOf('content_rows_') === 0 && !homeRows[key.slice('content_rows_'.length)]) return false;
          return originalStorageGet.apply(this, arguments);
        };
        try {
          originalRowsCall.call(this, screen, params, rowCalls);
        } finally {
          storage.get = originalStorageGet;
        }
        rowCalls.forEach(function (rowCall) { allowed.push(rowCall); });
        Array.prototype.push.apply(calls, rowCalls);
      };
      api.partNext = function (parts) {
        if (sawMainRows && Array.isArray(parts)) {
          for (var i = parts.length - 1; i >= 0; i--) {
            if (allowed.indexOf(parts[i]) < 0) parts.splice(i, 1);
          }
        }
        return originalPartNext.apply(this, arguments);
      };
      try {
        return originalMain.apply(this, arguments);
      } finally {
        contentRows.call = originalRowsCall;
        api.partNext = originalPartNext;
        storage.get = originalStorageGet;
      }
    };
    filteredMain.__movily_home_filter = true;
    source.main = filteredMain;
    return true;
  }
  function filterHome() {
    var lampa = L();
    var api = lampa && lampa.Api;
    var sources = api && api.sources;
    if (!api || typeof api.partNext !== 'function' || !sources) return false;
    var installed = 0;
    Object.keys(sources).forEach(function (name) {
      if (filterHomeSource(sources[name], api)) installed++;
    });
    return installed > 0;
  }
  function setup() {
    if (!addRows()) return false;
    observeSearchOrder();
    /* Keep Lampa's original Home categories. Movily's dedicated rows are added
       alongside them instead of replacing the native catalog. */
    return true;
  }
  function start() {
    if (setup()) return;
    var tries = 0;
    var timer = setInterval(function () {
      if (setup() || ++tries >= 100) clearInterval(timer);
    }, 200);
  }
  if (window.appready) start();
  else if (L() && L().Listener) L().Listener.follow('app', function (event) { if (event.type === 'ready') start(); });
})();


/* ===== movily-brand ===== */
/* Movily brand: the Movily logo instead of the burger icon in the header button.
   Only the picture changes: the button is still Lampa's own .head__menu-icon, so the click,
   the focus and the left menu keep working exactly as before. */
(function () {
  'use strict';
  if (window.__movily_brand) return;
  window.__movily_brand = true;

  var ID = 'movily-brand-css';
  var LOGO = 'img/logo-icon.svg';

  function css() {
    if (document.getElementById(ID)) return;
    var st = document.createElement('style');
    st.id = ID;
    st.textContent = [
      /* hide the burger drawing, show the logo in its place */
      'body .head__menu-icon svg{opacity:0!important}',
      'body .head__menu-icon{background-image:url("' + LOGO + '")!important;background-repeat:no-repeat!important;background-position:center!important;background-size:62%!important}',
      /* the logo is the whole button: a bit bigger than the old burger so the "M" reads well */
      'body.stv .head__menu-icon{background-size:64%!important}'
    ].join('\n');
    (document.head || document.documentElement).appendChild(st);
  }

  css();

  /* Movily is the mobile web interface, never the TV one: the flag Lampa reads for "touch screen" stays on */
  try { if (window.localStorage) window.localStorage.setItem('is_true_mobile', 'true'); } catch (e) {}
})();


/* ===== episode-views ===== */
/* Movily: view modes for the online / episodes list (Explorer page).
   A toolbar under the Source / Filter chips switches how the .online-prestige rows are drawn:
   1 big cards, 2 compact list, 3 cards with a thumbnail, 4 table, 5 grid 2 columns, 6 banners.
   Only CSS classes change (mv-view-N on .explorer__files-body); Lampa's rows, focus and clicks stay as they are.
   The chosen mode is kept in localStorage. Sizes of the header and the chips are not touched. */
(function () {
  'use strict';
  if (window.__movily_episode_views) return;
  window.__movily_episode_views = true;

  var KEY = 'movily_episode_view';
  var DEFAULT = 3;
  var BAR = 'mv-views';

  var ICONS = {
    1: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.6"/></svg>',
    2: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="4" width="5" height="5" rx="1.2"/><rect x="3.5" y="14" width="5" height="5" rx="1.2"/><path d="M12 6.5h8.5M12 16.5h8.5"/></svg>',
    3: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3.5" y="3.5" width="17" height="7" rx="2.2"/><rect x="3.5" y="13.5" width="17" height="7" rx="2.2"/><circle cx="8" cy="7" r="1" fill="currentColor"/><circle cx="8" cy="17" r="1" fill="currentColor"/></svg>',
    4: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4.5 7h15M4.5 12h15M4.5 17h15"/></svg>',
    5: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3.5" y="3.5" width="17" height="6.5" rx="1.8"/><rect x="3.5" y="13" width="7.5" height="7.5" rx="1.8"/><rect x="13.5" y="13" width="7" height="7.5" rx="1.8"/></svg>',
    6: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="3.5" width="17" height="11" rx="2"/><path d="M3.5 18.5h17M3.5 21h10"/></svg>',
    7: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l1-4L16.5 4.5a2 2 0 0 1 3 3L8 19l-4 1z"/><path d="M14.5 6.5l3 3"/></svg>'
  };
  var TITLES = { 1: 'Великі картки', 2: 'Список з мініатюрою', 3: 'Картки з мініатюрою', 4: 'Таблиця', 5: 'Сітка', 6: 'Банери', 7: 'Режим за замовчуванням' };

  function get() {
    try {
      var v = parseInt(localStorage.getItem(KEY), 10);
      if (v >= 1 && v <= 6) return v;
    } catch (e) {}
    return DEFAULT;
  }
  function set(v) { try { localStorage.setItem(KEY, String(v)); } catch (e) {} }

  var CSS = [
    /* the toolbar */
    '.' + BAR + '{display:flex;justify-content:space-between;align-items:center;margin:.9em 1.2em 0;padding:.35em .5em;border-radius:1.2em;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.08)}',
    '.' + BAR + ' .mv-views__btn{flex:1 1 0;display:flex;align-items:center;justify-content:center;height:2.7em;margin:0 .1em;border-radius:.8em;color:rgba(255,255,255,.62);cursor:pointer;-webkit-tap-highlight-color:transparent}',
    '.' + BAR + ' .mv-views__btn svg{width:1.35em;height:1.35em}',
    '.' + BAR + ' .mv-views__btn.mv-on{background:rgba(255,255,255,.12);color:#fff}',
    '.' + BAR + ' .mv-views__btn.focus{background:#fff;color:#000}',

    /* every mode: the rows are plain blocks we lay out ourselves */
    '.mv-vw .online-prestige{position:relative;overflow:hidden;box-sizing:border-box;max-width:100%}',
    '.mv-vw .online-prestige__body{min-width:0}',
    '.mv-vw .online-prestige__episode-number{font-weight:600}',

    /* 1: big cards, picture on top */
    '.mv-view-1 .online-prestige{display:block!important;margin:0 0 1em!important;padding:0!important;border-radius:1.2em!important}',
    '.mv-view-1 .online-prestige__img{width:100%!important;height:auto!important;min-height:0!important;padding-bottom:56.25%;position:relative}',
    '.mv-view-1 .online-prestige__img>img{border-radius:0!important}',
    '.mv-view-1 .online-prestige__episode-number{top:auto!important;right:auto!important;left:.7em!important;bottom:.7em!important;font-size:.9em!important;padding:.15em .55em;border-radius:.5em;background:rgba(0,0,0,.65);display:block!important}',
    '.mv-view-1 .online-prestige__body{padding:.8em 1em 1em!important}',
    '.mv-view-1 .online-prestige__timeline{margin:.5em 0!important}',

    /* 2: compact list: number | small picture | title ... time */
    '.mv-view-2 .online-prestige{display:grid!important;grid-template-columns:2.2em 6em minmax(0,1fr) auto;grid-template-areas:"n i b t";align-items:center;column-gap:.7em;margin:0 0 .5em!important;padding:.4em .9em .4em .6em!important;border-radius:1em!important}',
    '.mv-view-2 .online-prestige__img{grid-area:i;width:6em!important;height:3.4em!important;min-height:0!important;overflow:hidden;border-radius:.6em}',
    '.mv-view-2 .online-prestige__episode-number{display:none!important}',
    '.mv-view-2 .online-prestige::before{content:attr(data-mv-n);grid-area:n;color:rgba(255,255,255,.5);font-weight:600;font-size:1.05em}',
    '.mv-view-2 .online-prestige__body{display:contents}',
    '.mv-view-2 .online-prestige__head{display:contents}',
    '.mv-view-2 .online-prestige__title{grid-area:b;font-size:1.1em!important;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block!important}',
    '.mv-view-2 .online-prestige__time{grid-area:t;padding:0!important;white-space:nowrap;color:rgba(255,255,255,.55)}',
    '.mv-view-2 .online-prestige__timeline,.mv-view-2 .online-prestige__footer{display:none!important}',

    /* 3: cards with a thumbnail */
    '.mv-view-3 .online-prestige{margin:0 0 .8em!important;border-radius:1.1em!important}',
    '.mv-view-3 .online-prestige__img{width:9.5em!important;min-height:6em!important}',
    '.mv-view-3 .online-prestige__episode-number{top:.4em!important;left:.4em!important;right:auto!important;bottom:auto!important;font-size:.8em!important;padding:.15em .5em;border-radius:.45em;background:rgba(0,0,0,.7);display:block!important}',

    /* 4: table: # | episode | rating | time, a header row on top */
    '.mv-view-4 .scroll__body{padding-top:0}',
    '.mv-view-4 .online-prestige{display:grid!important;grid-template-columns:2.4em minmax(0,1fr) 3.6em 4.6em;grid-template-areas:"n b r t";align-items:center;column-gap:.5em;margin:0!important;padding:.75em .5em!important;border-radius:0!important;background:none!important;border:0!important;border-bottom:1px solid rgba(255,255,255,.08)!important;box-shadow:none!important}',
    '.mv-view-4 .online-prestige.focus{background:rgba(255,255,255,.1)!important}',
    '.mv-view-4 .online-prestige__img{display:none!important}',
    '.mv-view-4 .online-prestige::before{content:attr(data-mv-n);grid-area:n;color:rgba(255,255,255,.5);font-weight:600}',
    '.mv-view-4 .online-prestige__body{display:contents}',
    '.mv-view-4 .online-prestige__head{display:contents}',
    '.mv-view-4 .online-prestige__title{grid-area:b;font-size:1.1em!important;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block!important}',
    '.mv-view-4 .online-prestige__time{grid-area:t;padding:0!important;text-align:right;white-space:nowrap;color:rgba(255,255,255,.55)}',
    '.mv-view-4 .online-prestige__footer{display:contents}',
    '.mv-view-4 .online-prestige__info{grid-area:r;justify-content:center;font-size:1em}',
    '.mv-view-4 .online-prestige__info>*:not(:first-child),.mv-view-4 .online-prestige-split,.mv-view-4 .online-prestige-rate>svg{display:none!important}',
    '.mv-view-4 .online-prestige-rate>span{padding:0!important}',
    '.mv-view-4 .online-prestige__timeline,.mv-view-4 .online-prestige__quality{display:none!important}',

    /* 5: grid, 2 columns: the picture fills the whole card, title + time lie on it */
    '.mv-view-5 .scroll__body{display:flex!important;flex-wrap:wrap;align-items:flex-start;margin:0 -.4em}',
    '.mv-view-5 .online-prestige{display:block!important;box-sizing:border-box;flex:0 0 calc(50% - .8em)!important;width:calc(50% - .8em)!important;max-width:calc(50% - .8em)!important;margin:0 .4em .8em!important;padding:0!important;border-radius:1em!important;overflow:hidden}',
    '.mv-view-5 .online-prestige+.online-prestige{margin-top:0!important}',
    '.mv-view-5 .online-prestige__img{position:relative!important;display:block!important;width:100%!important;height:0!important;min-height:0!important;padding:0 0 62% 0!important;margin:0!important;border-radius:0!important}',
    '.mv-view-5 .online-prestige__img>img{border-radius:0!important}',
    '.mv-view-5 .online-prestige__episode-number{top:.45em!important;left:.45em!important;right:auto!important;bottom:auto!important;width:auto!important;height:auto!important;font-size:.8em!important;padding:.1em .55em;border-radius:.45em;background:rgba(0,0,0,.72);display:block!important}',
    '.mv-view-5 .online-prestige__body{position:absolute!important;left:0;right:0;bottom:0;padding:1.6em .75em .35em!important;background:linear-gradient(to top,rgba(0,0,0,.88) 25%,rgba(0,0,0,0))}',
    '.mv-view-5 .online-prestige__head{display:block!important}',
    '.mv-view-5 .online-prestige__title{display:block!important;font-size:1em!important;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.mv-view-5 .online-prestige__time{padding:0!important;font-size:.85em;color:rgba(255,255,255,.72)}',
    '.mv-view-5 .online-prestige__timeline{margin:.35em 0 0!important}',
    '.mv-view-5 .online-prestige__footer,.mv-view-5 .online-prestige__quality{display:none!important}',

    /* 6: banners: the picture is a dimmed background; label + title on the left, time on the right, rating at the bottom */
    '.mv-view-6 .online-prestige{display:block!important;min-height:9.5em;margin:0 0 .8em!important;padding:0!important;border-radius:1.2em!important}',
    '.mv-view-6 .online-prestige__img{position:absolute!important;left:0;top:0;right:0;bottom:0;width:100%!important;height:100%!important;min-height:0!important}',
    '.mv-view-6 .online-prestige__img>img{filter:brightness(.4)}',
    '.mv-view-6 .online-prestige__episode-number,.mv-view-6 .online-prestige__loader{display:none!important}',
    '.mv-view-6 .online-prestige__body{position:relative;z-index:1;min-height:9.5em;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between;padding:1em 1.1em!important}',
    '.mv-view-6 .online-prestige__head{align-items:flex-start!important}',
    '.mv-view-6 .online-prestige__title{font-size:1.4em!important;font-weight:700;-webkit-line-clamp:2!important;line-clamp:2!important}',
    '.mv-view-6 .online-prestige__time{padding:.1em .6em!important;border-radius:.5em;background:rgba(0,0,0,.55);font-size:.9em}',
    '.mv-view-6 .online-prestige__timeline{display:none!important}',
    '.mv-view-6 .online-prestige__footer{margin:0!important}',
    '.mv-view-6 .online-prestige__info{color:rgba(255,255,255,.8)}',

    /* the list starts below the toolbar (Lampa sized it as «screen minus header», not knowing the bar) */
    '.mv-vw.scroll,.mv-vw .scroll__content{padding-top:.4em}'
  ].join('\n');

  function addCss() {
    if (document.getElementById('movily-episode-views-css')) return;
    var st = document.createElement('style');
    st.id = 'movily-episode-views-css';
    st.textContent = CSS;
    (document.head || document.documentElement).appendChild(st);
  }

  function apply(root, mode) {
    var body = root.querySelector('.explorer__files-body') || root;
    for (var i = 1; i <= 6; i++) body.classList.remove('mv-view-' + i);
    body.classList.add('mv-vw', 'mv-view-' + mode);
    var btns = root.querySelectorAll('.' + BAR + ' .mv-views__btn');
    for (var j = 0; j < btns.length; j++) {
      var n = parseInt(btns[j].getAttribute('data-mode'), 10);
      btns[j].classList.toggle('mv-on', n === mode);
    }
  }

  function build(root) {
    var head = root.querySelector('.explorer__files-head');
    if (!head || root.querySelector('.' + BAR)) return;
    // only pages that list episodes / sources (online plugins); not the torrents page
    if (!root.querySelector('.online-prestige')) return;
    var bar = document.createElement('div');
    bar.className = BAR;
    var html = '';
    for (var i = 1; i <= 7; i++) {
      html += '<div class="mv-views__btn selector" data-mode="' + i + '" title="' + TITLES[i] + '">' + ICONS[i] + '</div>';
    }
    bar.innerHTML = html;
    head.parentNode.insertBefore(bar, head.nextSibling);
    var cur = get();
    apply(root, cur);
    bar.style.display = head.classList.contains('hide') ? 'none' : '';
    bar.addEventListener('click', function (e) {
      var b = e.target;
      while (b && b !== bar && !(b.classList && b.classList.contains('mv-views__btn'))) b = b.parentNode;
      if (!b || b === bar) return;
      var n = parseInt(b.getAttribute('data-mode'), 10);
      if (n === 7) { set(cur); return; }
      cur = n;
      set(n);
      apply(root, n);
    });
    // Lampa's remote / keyboard: Enter on a focused button
    try {
      var btns = bar.querySelectorAll('.mv-views__btn');
      for (var k = 0; k < btns.length; k++) {
        if (window.$) window.$(btns[k]).on('hover:enter', function () { this.click(); });
      }
    } catch (e) {}
  }


  // the episode number for the modes that draw it themselves (data attribute from Lampa's own badge)
  function numberRows(root) {
    var rows = root.querySelectorAll('.online-prestige');
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (r.getAttribute('data-mv-n')) continue;
      var n = r.querySelector('.online-prestige__episode-number');
      var t = n && n.textContent.trim();
      if (!t) {
        var m = (r.querySelector('.online-prestige__title') || {}).textContent;
        var x = m && /^\s*(\d+)\./.exec(m);
        t = x ? (x[1].length < 2 ? '0' + x[1] : x[1]) : '';
      }
      if (t) r.setAttribute('data-mv-n', t);
    }
  }

  // Lampa sizes the list as «the screen minus the header», not knowing the toolbar: cap it to the room that is left
  function fit(root) {
    var sc = root.querySelector('.explorer__files-body > .scroll');
    if (!sc) return;
    var top = sc.getBoundingClientRect().top;
    var room = Math.floor(window.innerHeight - top);
    if (room > 120) sc.style.maxHeight = room + 'px';
  }

  function scan() {
    var roots = document.querySelectorAll('.explorer');
    for (var i = 0; i < roots.length; i++) {
      var r = roots[i];
      var have = r.querySelector('.' + BAR);
      if (have) {
        // rows arrive later: keep the mode on the freshly built list
        var body = r.querySelector('.explorer__files-body');
        if (body && !body.classList.contains('mv-vw')) apply(r, get());
        // Lampa hides / shows the head (chips) itself: the toolbar follows it, and stays right after it
        var hd = r.querySelector('.explorer__files-head');
        if (hd) {
          have.style.display = hd.classList.contains('hide') ? 'none' : '';
          if (hd.nextSibling !== have) hd.parentNode.insertBefore(have, hd.nextSibling);
        }
      } else build(r);
      numberRows(r);
      fit(r);
    }
  }

  function start() {
    addCss();
    scan();
    window.addEventListener('resize', function () { try { scan(); } catch (e) {} });
    if (window.MutationObserver) {
      var t = 0;
      new MutationObserver(function () {
        if (t) return;
        t = setTimeout(function () { t = 0; try { scan(); } catch (e) {} }, 120);
      }).observe(document.body, { childList: true, subtree: true });
    } else setInterval(scan, 800);
  }

  if (document.body) start();
  else document.addEventListener('DOMContentLoaded', start);
})();


/* ===== movily-smooth ===== */
/* Movily smooth navigation.
   Short, GPU-friendly page transitions. Blur is applied only to the page being moved,
   never to the whole interface, so fast navigation stays stable on phones. */
(function () {
  'use strict';
  if (window.__movily_smooth) return;
  window.__movily_smooth = true;

  var ID = 'movily-smooth-css';
  var MOTION = 'movily-motion';
  var ENTER = 'movily-page-enter';
  var EXIT = 'movily-page-exit';
  var HOLD = 'movily-page-hold';
  var DURATION = 260;
  var EASE = 'cubic-bezier(.22,.61,.36,1)';
  var previous = null;
  var activeObserver = null;
  var cleanupTimer = 0;
  var finishTimer = 0;

  function addCss() {
    if (document.getElementById(ID)) return;
    var style = document.createElement('style');
    style.id = ID;
    style.textContent = [
      /* Lampa's body fade creates a second animation and a dark flash. */
      'body .activity__body{transition:none!important;animation:none!important}',
      'body .activity--load .activity__body{opacity:0}',
      'body .activity{transition:none!important;will-change:auto}',
      'body .activity:not(.activity--active){pointer-events:none}',
      'body.' + MOTION + ' .activity.' + HOLD + '{z-index:1!important;opacity:1!important;filter:none!important;transform:none!important;will-change:auto}',

      /* Incoming page: subtle lift, scale and motion blur. */
      'body.' + MOTION + ' .activity.' + ENTER + '{z-index:2!important;opacity:1!important;animation:movily-page-in ' + DURATION + 'ms ' + EASE + ' both;will-change:transform,opacity}',
      'body.' + MOTION + ' .activity.' + ENTER + '.activity--load{opacity:0!important;animation:none;will-change:auto}',
      '@keyframes movily-page-in{0%{opacity:0;transform:translate3d(0,14px,0)}100%{opacity:1;transform:translate3d(0,0,0)}}',

      /* Outgoing page: stays visible until the incoming page is ready. */
      'body.' + MOTION + ' .activity.' + EXIT + '{z-index:1!important;opacity:1!important;animation:movily-page-out ' + Math.round(DURATION * .7) + 'ms ' + EASE + ' forwards;will-change:transform,opacity;pointer-events:none}',
      '@keyframes movily-page-out{0%{opacity:1}100%{opacity:0}}',

      /* Blur is restricted to the two moving activity layers, not every glass element. */
      'body.' + MOTION + ' .activity.' + ENTER + ' *,body.' + MOTION + ' .activity.' + EXIT + ' *{-webkit-backdrop-filter:none!important;backdrop-filter:none!important}',
      '@media (prefers-reduced-motion:reduce){body .activity.' + ENTER + ',body .activity.' + EXIT + '{animation:none!important;filter:none!important;transform:none!important;transition:none!important}body .activity.' + ENTER + '.activity--load{opacity:0!important}}'
    ].join('\n');
    (document.head || document.documentElement).appendChild(style);
  }

  function clearPageClasses(el) {
    if (!el || !el.classList) return;
    el.classList.remove(ENTER, EXIT, HOLD);
  }

  function stopMotion() {
    clearTimeout(cleanupTimer);
    clearTimeout(finishTimer);
    if (activeObserver) { activeObserver.disconnect(); activeObserver = null; }
    if (previous) clearPageClasses(previous);
    var slides = document.querySelector('.activitys__slides');
    if (slides) Array.prototype.forEach.call(slides.children, clearPageClasses);
    previous = null;
    if (document.body) document.body.classList.remove(MOTION);
  }

  function finish(next) {
    if (!next || next.classList.contains('activity--load')) return false;
    if (previous && previous !== next) {
      previous.classList.remove(HOLD, EXIT);
      previous.classList.add(EXIT);
    }
    next.classList.add(ENTER);
    clearTimeout(cleanupTimer);
    cleanupTimer = setTimeout(function () {
      if (previous) clearPageClasses(previous);
      clearPageClasses(next);
      if (document.body) document.body.classList.remove(MOTION);
      previous = null;
    }, DURATION + 180);
    return true;
  }

  function animate(next, old) {
    if (!document.body || !next) return;
    clearTimeout(finishTimer);
    if (activeObserver) { activeObserver.disconnect(); activeObserver = null; }
    document.body.classList.add(MOTION);
    if (previous && previous !== old) clearPageClasses(previous);
    previous = old && old !== next ? old : null;
    if (previous) {
      previous.classList.remove(ENTER);
      /* It remains visible while the next activity is loading. */
      previous.classList.remove(EXIT);
      previous.classList.add(HOLD);
    }

    if (!next.classList.contains('activity--load')) {
      finish(next);
      return;
    }

    /* Wait for data, then crossfade. This removes the empty/dark flash on slow sources. */
    var slides = document.querySelector('.activitys__slides');
    if (slides && window.MutationObserver) {
      activeObserver = new MutationObserver(function () {
        var current = slides.querySelector('.activity--active');
        if (current && !current.classList.contains('activity--load')) {
          activeObserver.disconnect();
          activeObserver = null;
          finish(current);
        }
      });
      activeObserver.observe(slides, { attributes: true, attributeFilter: ['class'], subtree: true });
    }
    finishTimer = setTimeout(function () {
      var current = document.querySelector('.activity--active');
      if (current) finish(current);
    }, 4000);
  }

  function hook() {
    try {
      if (!window.Lampa || !Lampa.Listener || !Lampa.Activity) return false;
      Lampa.Listener.follow('activity', function (event) {
        if (!event || (event.type !== 'start' && event.type !== 'destroy')) return;
        var next = document.querySelector('.activity--active');
        if (next) animate(next, previous);
      });

      var activity = Lampa.Activity;
      ['push', 'replace', 'backward'].forEach(function (name) {
        var original = activity[name];
        if (typeof original !== 'function' || original.__movilySmooth) return;
        activity[name] = function () {
          var old = document.querySelector('.activity--active');
          var result = original.apply(this, arguments);
          var next = document.querySelector('.activity--active');
          if (next) animate(next, old);
          return result;
        };
        activity[name].__movilySmooth = true;
      });
      return true;
    } catch (error) {
      return false;
    }
  }

  addCss();
  if (!hook()) {
    var tries = 0;
    var timer = setInterval(function () {
      if (hook() || ++tries > 40) clearInterval(timer);
    }, 250);
  }
})();


/* ===== movily-navfix ===== */
/* Movily nav fix: no jerk when pressing «Головна» (or any Activity change).
   1) scrollTop = 0 for every .scroll BEFORE the switch, without animation
   2) .no-transition on <body> for 350 ms: kills transitions on .navigation-bar / .head / float-head
   3) one «Головна» transition at a time: spam clicks and a click on an already open Home are ignored */
(function () {
  'use strict';
  if (window.__movily_navfix) return;
  window.__movily_navfix = true;

  var CLS = 'no-transition';
  var HOLD_MS = 350;
  var LOCK_MS = 700;
  var offTimer = 0;
  var lockUntil = 0;

  function addCss() {
    if (document.getElementById('movily-navfix-css')) return;
    var s = document.createElement('style');
    s.id = 'movily-navfix-css';
    s.textContent = 'body.' + CLS + ' .navigation-bar,body.' + CLS + ' .navigation-bar *,body.' + CLS + ' .head,body.' + CLS + ' .head *,body.' + CLS + ' .wrap__content,body.' + CLS + ' .scroll,body.' + CLS + ' .scroll__body{transition:none!important}';
    (document.head || document.documentElement).appendChild(s);
  }

  function resetScroll() {
    var list = document.querySelectorAll('.scroll');
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      if (el.classList.contains('scroll--horizontal')) continue;
      var body = el.querySelector('.scroll__body');
      if (body) { body.style.transition = 'none'; body.style.transform = 'translate3d(0,0,0)'; }
      el.scrollTop = 0;
    }
  }

  function freeze() {
    if (!document.body) return;
    document.body.classList.add(CLS);
    clearTimeout(offTimer);
    offTimer = setTimeout(function () { document.body.classList.remove(CLS); }, HOLD_MS);
  }

  function isMainNow() {
    try {
      var a = Lampa.Activity.active();
      return !!a && a.component === 'main';
    } catch (e) { return false; }
  }

  function wrapPush() {
    var A = window.Lampa && Lampa.Activity;
    if (!A || typeof A.push !== 'function' || A.push.__movilyNavfix) return false;
    var original = A.push;
    A.push = function (params) {
      var toMain = params && params.component === 'main';
      if (toMain) {
        var now = Date.now();
        if (now < lockUntil || isMainNow()) return; // already going to / already on Home
        lockUntil = now + LOCK_MS;
      }
      resetScroll();
      freeze();
      return original.apply(this, arguments);
    };
    A.push.__movilyNavfix = true;
    return true;
  }

  function init() {
    addCss();
    // backward / replace also swap the page: same treatment
    ['backward', 'replace'].forEach(function (n) {
      var A = window.Lampa && Lampa.Activity, f = A && A[n];
      if (typeof f !== 'function' || f.__movilyNavfix) return;
      A[n] = function () { resetScroll(); freeze(); return f.apply(this, arguments); };
      A[n].__movilyNavfix = true;
    });
    // belt and braces: Lampa's own 'start' event (the new page is shown)
    Lampa.Listener.follow('activity', function (e) {
      if (e && e.type === 'start') { resetScroll(); freeze(); }
    });
    return wrapPush();
  }

  var tries = 0, t = setInterval(function () {
    try { if (window.Lampa && Lampa.Activity && Lampa.Listener && init()) clearInterval(t); } catch (e) {}
    if (++tries > 60) clearInterval(t);
  }, 100);
})();


/* ===== movily-trailers ===== */
/* Movily: трейлер на сторінці фільму/серіалу.
   Джерело: The Trailer Database (trailerdb.org), SQL-API https://trailerdb.mhadifilms.workers.dev/query.
   База віддає YouTube-ID, тому відтворення йде через YouTube iframe (youtube-nocookie), без елементів керування.
   Вибір ролика: тільки повноцінні трейлери (trailer / teaser / red_band / imax / tv_spot), офіційні й доступні,
   мова: українська > оригінальна мова фільму > англійська > будь-яка; всередині мови: за переглядами.
   Каскад: база (SQL з фільтром і сортуванням) > TMDB напряму (включно з відео без мови) > відео з картки. Кандидатів кілька: недоступний ролик пропускається.
   Цикл: затримка > трейлер плавно проявляється (постер згасає) > кінець > постер повертається > пауза > знову.
   Відео показується одним видимим блоком 16:9 без додаткового фонового дубля.
   Вмикається/вимикається в Налаштування > Інтерфейс. Автономний модуль на подіях Lampa (full / complite). */
(function () {
  'use strict';
  if (window.__movily_trailers) return;
  window.__movily_trailers = true;

  var K = { on: 'movily_trailer', sound: 'movily_trailer_sound', delay: 'movily_trailer_delay' };
  var DEF = { movily_trailer: true, movily_trailer_sound: false, movily_trailer_delay: '1500' };
  var FADE = 600;
  var DB = 'https://trailerdb.mhadifilms.workers.dev/query';
  var MAX_SEC = 240;            // довші ролики (фічерети, добірки) не беремо

  var STR = {
    uk: { grp: 'Трейлери',
           on: 'Трейлер у картці фільму', on_d: 'На сторінці фільму трейлер сам запускається фоном. Джерело: The Trailer Database.',
          sound: 'Звук трейлера', sound_d: 'Вмикати звук одразу. Якщо браузер не дозволяє, трейлер стартує без звуку.',
          delay: 'Затримка трейлера', d1: '1 секунда', d15: '1,5 секунди', d3: '3 секунди', d5: '5 секунд',
          mute: 'Звук', unmute: 'Вимкнути звук',
          fmt: 'Формат трейлера', fmt_d: 'Як трейлер виглядає в картці: фоном на весь екран або окремим вікном 16:9 під шапкою, логотип поверх нього.', f_bg: 'На весь фон', f_win: 'Вікно 16:9' },
    ru: { grp: 'Трейлеры',
           on: 'Трейлер в карточке фильма', on_d: 'На странице фильма трейлер сам запускается фоном. Источник: The Trailer Database.',
          sound: 'Звук трейлера', sound_d: 'Включать звук сразу. Если браузер не разрешает, трейлер стартует без звука.',
          delay: 'Задержка трейлера', d1: '1 секунда', d15: '1,5 секунды', d3: '3 секунды', d5: '5 секунд',
          mute: 'Звук', unmute: 'Выключить звук',
          fmt: 'Формат трейлера', fmt_d: 'Как трейлер выглядит в карточке: фоном на весь экран или отдельным окном 16:9 под шапкой, логотип поверх него.', f_bg: 'На весь фон', f_win: 'Окно 16:9' },
    en: { grp: 'Trailers',
           on: 'Trailer in the movie card', on_d: 'On a movie page the trailer starts by itself in the background. Source: The Trailer Database.',
          sound: 'Trailer sound', sound_d: 'Start with sound. If the browser blocks it, the trailer starts muted.',
          delay: 'Trailer delay', d1: '1 second', d15: '1.5 seconds', d3: '3 seconds', d5: '5 seconds',
          mute: 'Sound', unmute: 'Mute',
          fmt: 'Trailer format', fmt_d: 'How the trailer looks in the card: full-screen background or a separate 16:9 window under the header with the logo over it.', f_bg: 'Full background', f_win: '16:9 window' }
  };
  function lang() { var l = 'uk'; try { l = String(Lampa.Storage.get('language', 'uk') || 'uk'); } catch (e) {} return STR[l] ? l : (l === 'be' ? 'ru' : 'en'); }
  function tr(k) { return (STR[lang()] || STR.en)[k] || STR.en[k] || k; }
  function log(m) { try { console.log('MovilyTrailer', m); } catch (e) {} }

  function opt(k) {
    var v; try { v = Lampa.Storage.get(k, DEF[k]); } catch (e) { v = DEF[k]; }
    if (v === 'true') return true; if (v === 'false') return false; return v;
  }

  function syncRowSound(render, muted) {
    try { render.find('.button--movily-sound').toggleClass('mvt-row-sound-muted', !!muted); } catch (e) {}
  }

  /* ---------- CSS ---------- */
  function css() {
    if (document.getElementById('movily-trailer-css')) return;
    var st = document.createElement('style');
    st.id = 'movily-trailer-css';
    st.textContent = [
      '.mvt-box{position:absolute;left:0;top:0;width:100%;height:100%;z-index:-1;overflow:hidden;pointer-events:none;opacity:0;background:#000;',
      'transition:opacity ' + FADE + 'ms ease-in-out;-webkit-mask-image:linear-gradient(to bottom,#000 55%,rgba(0,0,0,0) 100%);mask-image:linear-gradient(to bottom,#000 55%,rgba(0,0,0,0) 100%)}',
      '.mvt-box.loaded{opacity:1}',
      /* iframe більший за кадр і по центру: ховає чорні смуги 16:9 та елементи YouTube по краях */
      '.mvt-box iframe{position:absolute;left:0;top:0;width:100%;height:100%;min-width:0;min-height:0;',
      'transform:none;border:0;pointer-events:none}',
      /* поки відео не заграло: iframe прозорий, жодних плашок YouTube (назва, пауза, логотип) */
      '.mvt-box iframe{opacity:0;transition:opacity .35s}',
      '.mvt-box.loaded iframe{opacity:1}',
      /* фон і постер згасають, поки грає трейлер */
      '.mvt-on .full-start__background,.mvt-on .stv-own-bg{opacity:0!important;transition:opacity ' + FADE + 'ms ease-in-out}',
      '.mvt-on .full-start__poster,.mvt-on .full-start-new__poster{opacity:0;transition:opacity ' + FADE + 'ms ease-in-out}',
      /* кнопка звуку */
      '.mvt-sound{position:absolute;right:1.1em;top:5.2em;z-index:30;width:2.6em;height:2.6em;border-radius:50%;display:none;align-items:center;justify-content:center;',
      'background:rgba(30,30,34,.55);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);color:#fff;cursor:pointer;opacity:0;transition:opacity .4s}',
      '.mvt-sound.show{display:flex;opacity:1}',
      '.mvt-sound svg{width:55%;height:55%}',
      '.mvt-sound .mvt-ic-off{display:none}',
      '.mvt-sound.muted .mvt-ic-on{display:none}',
      '.mvt-sound.muted .mvt-ic-off{display:block}',
      /* ФОРМАТ «ВІКНО 16:9» (телефон, портрет): відео на всю ширину під шапкою, ПЕРШИЙ формат.
         Текстове лого й назва лежать ПОВЕРХ нижньої частини відео. Блок абсолютний, під час скролу
         js зсуває його разом із контентом і плавно гасить (див. bindScroll). */
      '.mvt-win .mvt-box{left:0;top:calc(env(safe-area-inset-top,0px) + 4.6em);width:100%;height:auto;aspect-ratio:16/9;z-index:1;',
      '-webkit-mask-image:none;mask-image:none;background:transparent;will-change:transform,opacity;border:0;outline:0;box-shadow:none}',
      '.mvt-win .mvt-box.mvt-scrolling{transition:none}',
      '.mvt-win .mvt-box iframe{left:0;top:0;width:100%;height:100%;min-width:0;min-height:0;transform:none}',
      /* поки грає: постер-фон гасне в чорне */
      '.mvt-win.mvt-on .full-start__background,.mvt-win.mvt-on .stv-own-bg,.mvt-win.mvt-on .stv-scrim{opacity:0!important}',
      '.mvt-win.mvt-on{background:transparent}',
      '.mvt-win .mvt-sound{top:calc(env(safe-area-inset-top,0px) + 4.6em + 56.25vw - 3.4em)}',
      /* Геометрія: відео стоїть absolute від top = шапка(4.6em) і має висоту 56.25vw. Тіло картки (flex-колонка)
         починається під відео мінус «запас накладання» (22vw): лого й назва лягають на нижню частину відео. */
      'body.stv .mvt-win .full-start-new__body{min-height:0!important;align-items:flex-start!important;position:relative!important;z-index:2!important;',
      'padding-top:calc(env(safe-area-inset-top,0px) + 4.6em + 56.25vw + 1em)!important}',
      'body.stv .mvt-win .full-start-new__title{position:relative!important;z-index:3!important;margin-top:0!important}',
      'body.stv .mvt-win .full-start-new__title .stv-logo{filter:drop-shadow(0 2px 14px rgba(0,0,0,.7))}',
      'body.stv .mvt-win .full-start-new__title{text-shadow:0 2px 16px rgba(0,0,0,.8)}',
      'body.stv .mvt-win .full-start-new__right{align-items:center!important;text-align:center}',
      'body.stv .mvt-win .stv-meta,body.stv .mvt-win .full-start-new__buttons,body.stv .mvt-win .full-start-new__reactions{justify-content:center!important;text-align:center}',
      'body.stv .mvt-win .stv-desc{text-align:center}',
      /* м'яке затемнення знизу відео, щоб лого й назва читалися поверх картинки */
      '.mvt-win .mvt-box:after{content:"";position:absolute;left:0;right:0;bottom:0;height:55%;pointer-events:none;',
      'background:linear-gradient(to bottom,rgba(0,0,0,0),rgba(0,0,0,.85))}'
    ].join('');
    (document.head || document.documentElement).appendChild(st);
  }

  /* ---------- джерело: The Trailer Database ---------- */
  var cache = {};

  function getJSON(url, ok, fail) {
    var x = new XMLHttpRequest();
    x.open('GET', url, true);
    x.timeout = 12000;
    x.onload = function () { try { ok(JSON.parse(x.responseText)); } catch (e) { fail(e); } };
    x.onerror = x.ontimeout = function () { fail(new Error('net')); };
    x.send();
  }
  function sqlStr(v) { return String(v).replace(/[^0-9]/g, ''); }

  /* пріоритет: мова, офіційність, тип ролика, перегляди. Повертає СПИСОК кандидатів (унікальні YouTube-ID):
     якщо перший ролик прибрано з YouTube або заборонено до вбудовування, плеєр бере наступний */
  var TYPE_RANK = { trailer: 0, teaser: 1, red_band: 2, imax: 3, tv_spot: 4 };
  var MAX_CAND = 6;
  function uniq(a) { var o = [], seen = {}; a.forEach(function (x) { if (x && !seen[x]) { seen[x] = 1; o.push(x); } }); return o; }

  function pickAll(rows, origLang) {
    var list = [];
    rows.forEach(function (r) {
      if (!r || !r.youtube_id || r.is_available === 0) return;
      if (!(r.trailer_type in TYPE_RANK)) return;                          // без кліпів, фічеретів, бекстейджів
      if (r.duration_seconds && r.duration_seconds > MAX_SEC) return;
      list.push(r);
    });
    function langRank(l) { l = (l || '').toLowerCase(); return l === 'uk' ? 0 : (origLang && l === origLang ? 1 : (l === 'en' ? 2 : 3)); }
    list.sort(function (a, b) {
      return (langRank(a.language) - langRank(b.language)) ||
             ((b.is_official || 0) - (a.is_official || 0)) ||
             (TYPE_RANK[a.trailer_type] - TYPE_RANK[b.trailer_type]) ||
             ((b.view_count || 0) - (a.view_count || 0));
    });
    return uniq(list.map(function (r) { return r.youtube_id; }));
  }

  /* відео TMDB (ті, що Lampa вже завантажила, або запит напряму): лише YouTube-трейлери/тізери */
  function pickTmdb(videos, origLang) {
    var list = ((videos && videos.results) || []).filter(function (v) {
      return v && v.key && String(v.site || '').toLowerCase() === 'youtube' && (v.type === 'Trailer' || v.type === 'Teaser');
    });
    function rank(v) { var l = String(v.iso_639_1 || '').toLowerCase(); return l === 'uk' ? 0 : (origLang && l === origLang ? 1 : (l === 'en' ? 2 : (l === '' ? 3 : 4))); }
    list.sort(function (a, b) {
      return (rank(a) - rank(b)) || ((b.official ? 1 : 0) - (a.official ? 1 : 0)) || ((a.type === 'Trailer' ? 0 : 1) - (b.type === 'Trailer' ? 0 : 1)) ||
             (new Date(b.published_at || 0) - new Date(a.published_at || 0));
    });
    return uniq(list.map(function (v) { return v.key; }));
  }

  /* TMDB напряму. Lampa просить відео лише українською й англійською, без «мовних» (null) і оригінальної мови,
     тому для багатьох фільмів і майже всіх серіалів у картці трейлерів немає, хоча вони є на TMDB */
  function tmdbVideos(movie, isTv, cb) {
    var tries = 0;
    function go(langs) {
      var url;
      try { url = Lampa.TMDB.api((isTv ? 'tv/' : 'movie/') + movie.id + '/videos?api_key=' + Lampa.TMDB.key() + '&include_video_language=' + langs); } catch (e) { return cb(null); }
      getJSON(url, function (j) { cb(j); }, function () { if (tries++ < 1) go(langs); else cb(null); });
    }
    var ol = movie.original_language && movie.original_language !== 'uk' && movie.original_language !== 'en' ? ',' + movie.original_language : '';
    go('uk,en' + ol + ',null');
  }

  /* База -> TMDB напряму -> відео з картки. Кожен наступний крок лише якщо попередній нічого не дав.
     SQL сам відфільтровує тип/доступність/тривалість і сортує: раніше «LIMIT 80» без сортування віддавав
     випадкові 80 записів із тисяч (кліпи, фічеретки), і справжній трейлер у вибірку не потрапляв. */
  function trailerKey(movie, videos, cb) {
    var isTv = !!(movie.name || movie.first_air_date || movie.number_of_seasons);
    var id = sqlStr(movie.id);
    if (!id) return cb(null);
    var key = (isTv ? 'tv/' : 'movie/') + id, c = cache[key];
    if (c && Date.now() - c.t < 30 * 60000) return cb(c.k);
    function done(list) { list = list && list.length ? list.slice(0, MAX_CAND) : null; cache[key] = { k: list, t: Date.now() }; cb(list); }

    function viaTmdb(prev) {
      tmdbVideos(movie, isTv, function (j) {
        var l = pickTmdb(j, movie.original_language);
        if (!l.length) l = pickTmdb(videos, movie.original_language);
        done(uniq((prev || []).concat(l)));
      });
    }

    var tbl = isTv ? 'series_trailers' : 'trailers', par = isTv ? 'series' : 'movies', fk = isTv ? 'series_id' : 'movie_id';
    var ol = String(movie.original_language || '').replace(/[^a-z]/gi, '').toLowerCase();
    var sql = 'SELECT t.youtube_id,t.trailer_type,t.language,t.view_count,t.duration_seconds,t.is_official,t.is_available FROM ' + tbl + ' t JOIN ' + par + ' s ON s.id=t.' + fk +
      ' WHERE s.tmdb_id=' + id + " AND t.trailer_type IN ('trailer','teaser','red_band','imax','tv_spot') AND t.is_available!=0 AND (t.duration_seconds IS NULL OR t.duration_seconds<=" + MAX_SEC + ')' +
      " ORDER BY CASE t.language WHEN 'uk' THEN 0 WHEN '" + ol + "' THEN 1 WHEN 'en' THEN 2 ELSE 3 END, t.is_official DESC, CASE t.trailer_type WHEN 'trailer' THEN 0 WHEN 'teaser' THEN 1 ELSE 2 END, t.view_count DESC LIMIT 12";
    getJSON(DB + '?sql=' + encodeURIComponent(sql), function (j) {
      var l = (j && j.success && j.rows) ? pickAll(j.rows, movie.original_language) : [];
      if (l.length >= 2) return done(l);          // у базі достатньо: запасне джерело не потрібне
      viaTmdb(l);                                 // мало або нічого: додаємо TMDB (бази-кандидати лишаються першими)
    }, function () { viaTmdb([]); });
  }

  /* ---------- плеєр (YouTube iframe, без елементів керування) ---------- */
  var cur = null, seq = 0, pendingTrailer = null;
  var PAUSE_BETWEEN = 8000;   // скільки показуємо постер між повторами (так само 8 с, як перед першим стартом)
  var YT_STATE = { ENDED: 0, PLAYING: 1 };

  /* Затримка перед стартом трейлера фіксована: 8 секунд від відкриття картки (пункту в налаштуваннях немає); перед кожним повтором теж 8 с (PAUSE_BETWEEN). */
  var TRAILER_DELAY_MS = 8000;
  function trailerDelayMs() { return TRAILER_DELAY_MS; }

  function clearPendingTrailer() {
    if (!pendingTrailer) return;
    clearTimeout(pendingTrailer.timer);
    pendingTrailer = null;
  }

  function schedulePendingTrailer(job) {
    if (!job || pendingTrailer !== job || job.token !== seq) return;
    clearTimeout(job.timer);
    var remaining = job.startedAt + trailerDelayMs() - Date.now();
    if (remaining > 0) {
      job.timer = setTimeout(function () { schedulePendingTrailer(job); }, remaining);
      return;
    }
    if (!job.ready) return;
    pendingTrailer = null;
    if (!opt(K.on) || !job.ids || !job.ids.length) {
      if (!job.ids || !job.ids.length) log('трейлера немає');
      return;
    }
    var active = null; try { active = Lampa.Activity.active(); } catch (e) {}
    if (active && active.activity && active.activity.render()[0] !== job.render[0]) return;
    if (!document.body.contains(job.render[0])) return;
    var bg = job.render.find('.full-start__background').first();
    var holder = bg.length ? bg[0].parentNode : (job.render.find('.full-start-new').first().closest('.scroll').parent()[0] || job.render[0]);
    if (!holder) return;
    if (window.getComputedStyle(holder).position === 'static') holder.style.position = 'relative';
    play(job.render, job.ids, holder, bg.length ? bg[0] : null);
  }

  function stop(now) {
    if (!cur) return;
    var c = cur; cur = null;
    clearTimeout(c.timer); clearTimeout(c.loop);
    try { window.removeEventListener('message', c.onMsg); } catch (e) {}
    try {
      if (c.box && c.box.parentNode) {
        var rm = function () {
          try { c.frame.src = 'about:blank'; } catch (e) {}
          if (c.box.parentNode) c.box.parentNode.removeChild(c.box);
        };
        if (now) rm(); else { c.box.classList.remove('loaded'); setTimeout(rm, FADE); }
      }
    } catch (e) {}
    try { if (c.unScroll) c.unScroll(); } catch (e) {}
    try { if (c.btn && c.btn.parentNode) c.btn.parentNode.removeChild(c.btn); } catch (e) {}
    try { c.render.removeClass('mvt-on'); c.render.removeClass('mvt-win'); } catch (e) {}
  }

  function cmd(c, func, args) {
    try { c.frame.contentWindow.postMessage(JSON.stringify({ event: 'command', func: func, args: args || [] }), '*'); } catch (e) {}
  }

  /* ---------- скрол: трейлер їде вгору разом із контентом і плавно гасне ---------- */
  function scrollY(render) {
    var y = 0, list = render.find('.scroll'), i, el, body, m;
    for (i = 0; i < list.length; i++) {
      el = list[i];
      if (el.scrollTop > y) y = el.scrollTop;
      body = el.querySelector('.scroll__body');
      if (body) {
        m = /translate3d?\(\s*[-\d.]+(?:px)?\s*,\s*(-?[\d.]+)px/.exec(body.style.transform || '');
        if (m && -parseFloat(m[1]) > y) y = -parseFloat(m[1]);
      }
    }
    return y;
  }
  function bindScroll(c) {
    var raf = 0, hidden = false;
    function apply() {
      raf = 0;
      if (cur !== c || !c.box.parentNode) return;
      var y = scrollY(c.render);
      var h = c.box.offsetHeight || 1;
      var k = Math.max(0, Math.min(1, y / (h * 0.65)));            // 0 = на місці, 1 = зникло
      c.box.classList.toggle('mvt-scrolling', y > 0);
      c.box.style.transform = y ? 'translate3d(0,' + (-y) + 'px,0)' : '';
      c.box.style.opacity = y ? String(c.box.classList.contains('loaded') ? (1 - k) : 0) : '';
      if (c.amb) {
        c.amb.style.transition = y ? 'none' : '';
        c.amb.style.transform = y ? 'translate3d(0,' + (-y) + 'px,0)' : '';
        c.amb.style.opacity = y ? String(1 - k) : '';
      }
      if (c.btn) c.btn.style.opacity = y ? String(Math.max(0, 1 - k * 2)) : '';
      var gone = k >= 1;
      if (gone && !hidden) { hidden = true; cmd(c, 'pauseVideo'); }
      else if (!gone && hidden) { hidden = false; if (c.started) cmd(c, 'playVideo'); }
    }
    c.onScroll = function () { if (!raf) raf = requestAnimationFrame(apply); };
    var po = { capture: true, passive: true };
    document.addEventListener('scroll', c.onScroll, po);
    document.addEventListener('touchmove', c.onScroll, po);
    document.addEventListener('wheel', c.onScroll, po);
    c.unScroll = function () {
      document.removeEventListener('scroll', c.onScroll, true);
      document.removeEventListener('touchmove', c.onScroll, true);
      document.removeEventListener('wheel', c.onScroll, true);
      if (raf) cancelAnimationFrame(raf);
    };
  }

  function play(render, ids, holder, bgEl) {
    ids = (ids instanceof Array) ? ids.slice() : [ids];
    var ytId = ids.shift();
    stop(true);
    var box = document.createElement('div');
    box.className = 'mvt-box';
    var frame = document.createElement('iframe');
    frame.setAttribute('allow', 'autoplay; encrypted-media');
    frame.setAttribute('sandbox', 'allow-scripts allow-same-origin');
    frame.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    frame.setAttribute('tabindex', '-1');
    frame.setAttribute('aria-hidden', 'true');
    box.appendChild(frame);
    holder.insertBefore(box, bgEl ? bgEl.nextSibling : holder.firstChild);

    var c = cur = { box: box, frame: frame, render: render, muted: opt(K.sound) !== true, started: false, btn: null, timer: 0, loop: 0, onMsg: null };

    bindScroll(c);
    var btn = document.createElement('div');
    btn.className = 'mvt-sound muted';
    btn.innerHTML = '<svg class="mvt-ic-on" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>' +
      '<svg class="mvt-ic-off" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M22 9l-6 6"/><path d="M16 9l6 6"/></svg>';
    btn.title = tr('mute');
    var onTap = function (ev) {
      if (ev) { ev.preventDefault && ev.preventDefault(); ev.stopPropagation && ev.stopPropagation(); }
      if (cur !== c) return;
      c.muted = !c.muted;
      if (c.muted) cmd(c, 'mute'); else { cmd(c, 'unMute'); cmd(c, 'setVolume', [60]); }
      btn.classList.toggle('muted', c.muted);
      syncRowSound(render, c.muted);
    };
    btn.addEventListener('click', onTap);
    btn.addEventListener('touchend', onTap);
    c.btn = btn;
    syncRowSound(render, c.muted);

    function showTrailer() {
      if (cur !== c) return;
      c.started = true;
      clearTimeout(c.timer);
      box.classList.add('loaded');
      render.addClass('mvt-win').removeClass('mvt-bg');
      render.addClass('mvt-on');
      render.find('.button--movily-sound').removeClass('mvt-row-sound-pending');
      syncRowSound(render, c.muted);
      if (!c.muted) { cmd(c, 'unMute'); cmd(c, 'setVolume', [60]); btn.classList.remove('muted'); }
    }
    function hideTrailer() {            // постер повертається
      box.classList.remove('loaded');
      render.removeClass('mvt-on');
      render.removeClass('mvt-win').removeClass('mvt-bg');
      render.find('.button--movily-sound').addClass('mvt-row-sound-pending');
    }
    function replay() {                 // пауза з постером, потім трейлер знову
      if (cur !== c) return;
      hideTrailer();
      c.loop = setTimeout(function () {
        if (cur !== c || !opt(K.on)) return;
        cmd(c, 'seekTo', [0, true]);
        cmd(c, 'playVideo');
      }, PAUSE_BETWEEN);
    }

    /* ролик недоступний (прибраний, заборонено вбудовування, віковий): пробуємо наступний кандидат */
    function next() {
      if (cur !== c) return;
      if (!ids.length) { stop(); return; }
      var rest = ids.slice();
      log('наступний кандидат, лишилось ' + rest.length);
      play(render, rest, holder, bgEl);
    }

    /* події плеєра приходять через postMessage (enablejsapi=1 + listening) */
    c.onMsg = function (ev) {
      if (cur !== c || ev.source !== frame.contentWindow) return;
      var d = ev.data;
      if (typeof d === 'string') { try { d = JSON.parse(d); } catch (e) { return; } }
      if (!d) return;
      if (d.event === 'onReady' || d.event === 'initialDelivery') { cmd(c, 'playVideo'); }
      if (d.event === 'onStateChange') {
        if (d.info === YT_STATE.PLAYING) showTrailer();
        else if (d.info === YT_STATE.ENDED) replay();
      } else if (d.event === 'infoDelivery' && d.info) {
        if (typeof d.info.playerState === 'number') {
          if (d.info.playerState === YT_STATE.PLAYING) showTrailer();
          else if (d.info.playerState === YT_STATE.ENDED) replay();
        }
      } else if (d.event === 'onError') {
        log('помилка плеєра ' + d.info);
        if (!c.started) next();
      }
    };
    window.addEventListener('message', c.onMsg);
    function listen(f) {
      try { f.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), '*'); } catch (e) {}
      try { f.contentWindow.postMessage(JSON.stringify({ event: 'command', func: 'addEventListener', args: ['onStateChange'] }), '*'); } catch (e) {}
    }
    frame.addEventListener('load', function () {
      if (cur !== c) return;
      listen(frame);
    });
    c.timer = setTimeout(function () { if (cur === c && !c.started) { log('не стартував'); next(); } }, 12000);

    frame.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(ytId) +
      '?autoplay=1&mute=1&controls=0&disablekb=1&fs=0&iv_load_policy=3&cc_load_policy=0&rel=0&modestbranding=1&showinfo=0&autohide=1&playsinline=1&enablejsapi=1' +
      '&origin=' + encodeURIComponent(location.origin);
  }

  /* ---------- картка фільму ---------- */
  function onFull(e) {
    /* нова картка: попередній трейлер завжди зупиняємо (навіть коли функцію вимкнено) */
    if (e.type === 'start' || e.type === 'complite') { seq++; clearPendingTrailer(); stop(true); }
    if (e.type !== 'complite' || !opt(K.on)) return;
    var movie = (e.data && e.data.movie) || (e.object && e.object.card) || null;
    if (!movie || !movie.id || movie.adult) return;
    var render = e.object.activity.render();
    var token = ++seq;
    var job = pendingTrailer = { token: token, render: render, startedAt: Date.now(), ready: false, ids: null, timer: 0 };
    schedulePendingTrailer(job);

    /* Відлік стартує від відкриття картки; пошук відео йде паралельно й не скидає затримку. */
    trailerKey(movie, (e.data && e.data.videos) || null, function (ytId) {   /* ytId: список кандидатів */
      if (pendingTrailer !== job || token !== seq) return;
      job.ids = ytId;
      job.ready = true;
      schedulePendingTrailer(job);
    });
  }

  window.__movily_toggle_trailer_sound = function () {
    if (!cur || !cur.btn || !cur.started) return false;
    cur.btn.click();
    return true;
  };
  function pause() { if (cur) cmd(cur, 'pauseVideo'); }
  function resume() { if (cur && cur.started) cmd(cur, 'playVideo'); }

  /* ---------- налаштування (Інтерфейс) ---------- */
  function settings() {
    var api = Lampa.SettingsApi;
    if (!api || window.__movily_trailers_set) return;
    window.__movily_trailers_set = true;
    api.addParam({ component: 'interface', param: { name: 'movily_trailers_title', type: 'title' }, field: { name: tr('grp') } });
    api.addParam({ component: 'interface', param: { name: K.on, type: 'trigger', 'default': DEF[K.on] },
      field: { name: tr('on'), description: tr('on_d') },
      onChange: function (v) { if (v === false || v === 'false') { seq++; clearPendingTrailer(); stop(); } } });
    api.addParam({ component: 'interface', param: { name: K.sound, type: 'trigger', 'default': DEF[K.sound] },
      field: { name: tr('sound'), description: tr('sound_d') } });
  }

  function start() {
    try {
      var flag = 'movily_defaults_v6';
      if (!window.localStorage || !window.localStorage.getItem(flag)) {
        Lampa.Storage.set('movily_trailer_sound', false);
        if (window.localStorage) window.localStorage.setItem(flag, '1');
      }
    } catch (e) {}
    css();
    settings();
    Lampa.Listener.follow('full', function (e) { try { onFull(e); } catch (x) { log(x && x.message); } });
    /* будь-яка зміна активного екрана, окрім самої картки фільму, зупиняє трейлер */
    function guardActive() {
      try {
        if (!cur) return;
        var a = Lampa.Activity.active();
        var el = a && a.activity && a.activity.render && a.activity.render()[0];
        if (!el || el !== cur.render[0]) { seq++; stop(); }
      } catch (x) {}
    }
    Lampa.Listener.follow('activity', function (e) { try { if (e.type === 'start' || e.type === 'archive' || e.type === 'destroy') setTimeout(guardActive, 50); } catch (x) {} });
    setInterval(guardActive, 1500);
    try { Lampa.Player.listener.follow('start', function () { seq++; clearPendingTrailer(); stop(); }); } catch (x) {}
    document.addEventListener('visibilitychange', function () { document.hidden ? pause() : resume(); });
  }

  if (window.Lampa && Lampa.Listener && Lampa.SettingsApi) start();
  else {
    var t = setInterval(function () { if (window.Lampa && Lampa.Listener && Lampa.SettingsApi) { clearInterval(t); start(); } }, 200);
  }
})();


/* ===== movily-hide-continue ===== */
/* Movily: прибирає рядок «Продовжити перегляд» з головної.
   Використовує штатний перемикач рядків Lampa (content_rows_continue_watch), тому
   рядок не завантажується взагалі. Значення примусово скидається при кожному запуску. */
(function () {
  'use strict';
  if (window.__movily_hide_continue) return;
  window.__movily_hide_continue = true;
  var KEY = 'content_rows_continue_watch';
  function off() {
    try { if (Lampa.Storage.get(KEY, 'true') !== false) Lampa.Storage.set(KEY, false); } catch (e) {}
  }
  off();
  try { Lampa.Listener.follow('app', function (e) { if (e && e.type === 'ready') off(); }); } catch (e) {}
  try { Lampa.Listener.follow('activity', function (e) { if (e && e.type === 'start') off(); }); } catch (e) {}
})();


/* ===== movily-episode-art ===== */
/* Movily: кадри та назви серій для джерел, де Lampa не підібрала серію з TMDB (у списку видно лише «2 серия» і порожню картинку).
   Причина: онлайн-плагін шукає серію в TMDB за номером, який віддає джерело; якщо номера немає або він не збігається,
   картка лишається без кадру. Тут номер береться з самої картки («02» на мініатюрі, «2 серия», «Серія 2», «Episode 2»),
   сезон з фільтра, а кадр, назва, оцінка і тривалість з TMDB для цього сезону. Нічого, що Lampa вже намалювала, не чіпається. */
(function () {
  'use strict';
  if (window.__movily_episode_art) return;
  window.__movily_episode_art = true;

  var cache = {};      // 'id:season' -> {state:'loading'|'ok'|'fail', eps:{n:episode}, wait:[]}

  function L() { return window.Lampa; }
  function activeCard() {
    try { var a = L().Activity.active(); return a && (a.card || a.movie); } catch (e) { return null; }
  }
  function tmdbId(card) {
    var id = card && card.id;
    if (card && ['cub', 'tmdb'].indexOf(card.source || 'tmdb') === -1) id = card.tmdb_id;
    return /^\d+$/.test(String(id || '')) ? parseInt(id, 10) : null;
  }

  // the season shown: Filter chip «Сезон: 1 сезон», else the card of the first row, else 1
  function seasonOf(root) {
    try {
      var chips = root.querySelectorAll('.explorer__files-head .simple-button, .filter--filter, .torrent-filter .simple-button');
      for (var i = 0; i < chips.length; i++) {
        var m = /(?:сезон|season)\D{0,3}(\d+)|(\d+)\s*(?:сезон|season)/i.exec(chips[i].textContent || '');
        if (m) return parseInt(m[1] || m[2], 10);
      }
      var w = root.querySelector('.online-prestige-watched__body');
      var m2 = w && /(?:сезон|season)\s*(\d+)/i.exec(w.textContent);
      if (m2) return parseInt(m2[1], 10);
    } catch (e) {}
    return 1;
  }

  function episodeNumber(row, index) {
    var b = row.querySelector('.online-prestige__episode-number');
    var t = b && b.textContent.trim();
    if (t && /^\d+$/.test(t)) return parseInt(t, 10);
    var title = (row.querySelector('.online-prestige__title') || {}).textContent || '';
    var m = /(\d+)\s*(?:сери|серія|серия|ep|episode|эпизод)|(?:сери[яі]|серія|episode|ep\.?|эпизод)\s*(\d+)|^\s*(\d+)[.\s]/i.exec(title);
    if (m) return parseInt(m[1] || m[2] || m[3], 10);
    return index + 1;
  }

  function load(id, season, done) {
    var key = id + ':' + season, c = cache[key];
    if (c && c.state === 'ok') return done(c.eps);
    if (c && c.state === 'fail') return done(null);
    if (c) { c.wait.push(done); return; }
    c = cache[key] = { state: 'loading', eps: {}, wait: [done] };
    function fin(ok) { c.state = ok ? 'ok' : 'fail'; var w = c.wait; c.wait = []; w.forEach(function (f) { f(ok ? c.eps : null); }); }
    try {
      L().Api.sources.tmdb.get('tv/' + id + '/season/' + season, {}, function (j) {
        // Lampa splits a season with long release gaps (OVA) into fake seasons and keeps only the first part in «episodes»;
        // the full list is in «episodes_original»
        (j.episodes_original || j.episodes || []).forEach(function (e) { c.eps[e.episode_number] = e; });
        fin(Object.keys(c.eps).length > 0);
      }, function () { fin(false); });
    } catch (e) { fin(false); }
  }


  // «Геллсінґ II», «Геллсінґ  І», «Part IV» -> «Геллсінґ 2», «Геллсінґ 1», «Part 4»: a Roman numeral at the END of the title becomes a normal number.
  // The Cyrillic І / Х / С / М / Д look like Latin I / X / C / M / D, so they are treated the same.
  function romanToInt(r) {
    var v = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 }, t = 0, p = 0;
    for (var i = r.length - 1; i >= 0; i--) { var c = v[r[i]]; if (!c) return 0; t += c < p ? -c : c; p = c; }
    return t;
  }
  function fixRoman(txt) {
    if (!txt) return txt;
    var s = txt.replace(/[\u0406\u0456]/g, 'I').replace(/\u0425/g, 'X').replace(/\u0421/g, 'C').replace(/\u041C/g, 'M').replace(/\u0414/g, 'D').replace(/\u0412/g, 'V');
    var m = /^(.*?[\s\u00a0.:-]+)([IVXLC]+)\s*$/.exec(s.replace(/\s+/g, ' ').trim());
    if (!m) return txt;
    var n = romanToInt(m[2]);
    if (!n || n > 199) return txt;
    // only a real numeral: canonical form (so a word such as «МІХ» is not touched)
    var back = (function (x) { var map = [[100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']], o = ''; map.forEach(function (a) { while (x >= a[0]) { o += a[1]; x -= a[0]; } }); return o; })(n);
    if (back !== m[2]) return txt;
    return txt.replace(/\s+/g, ' ').trim().replace(/[\s\u00a0.:-]+\S+$/, function (tail) { return tail.replace(/\S+$/, '') + n; });
  }

  function fixTitles() {
    try {
      var ts = document.querySelectorAll('.online-prestige__title');
      for (var i = 0; i < ts.length; i++) {
        var old = ts[i].textContent, nw = fixRoman(old);
        if (nw !== old && nw) ts[i].textContent = nw;
      }
    } catch (e) {}
  }

  function isBare(txt) { return /^\s*(\d+\s*)?(сери[яи]|серія|episode|ep\.?|эпизод)\s*(\d+)?\s*$/i.test(txt || ''); }

  // the best picture we can find: this episode's still, else the card's backdrop (never an empty card)
  function pickPath(ep, card) {
    if (ep && ep.still_path) return ep.still_path;
    return (card && (card.backdrop_path || card.poster_path)) || null;
  }

  function fill(row, ep, card) {
    if (row.getAttribute('data-mv-art') === '1') return;
    row.setAttribute('data-mv-art', '1');
    try {
      // picture: only when Lampa left it empty
      var imgBox = row.querySelector('.online-prestige__img');
      var img = imgBox && imgBox.querySelector('img');
      var hasPic = imgBox && imgBox.classList.contains('online-prestige__img--loaded');
      var path = pickPath(ep, card);
      var cur = (img && img.getAttribute('src')) || '';
      var isCardArt = !!card && !!cur && ((card.backdrop_path && cur.indexOf(card.backdrop_path) >= 0) || (card.poster_path && cur.indexOf(card.poster_path) >= 0));
      var real = !!(ep && ep.still_path);
      // set the picture when it is empty / broken, or when it is only the card's own art and this episode has a real still
      var need = img && path && (!hasPic || /img_broken/.test(cur) || !cur || (real && isCardArt));
      if (need && cur.indexOf(path) < 0) {
        var loader = imgBox.querySelector('.online-prestige__loader');
        img.onerror = function () { img.src = './img/img_broken.svg'; };
        img.onload = function () {
          imgBox.classList.add('online-prestige__img--loaded');
          if (loader && loader.parentNode) loader.parentNode.removeChild(loader);
        };
        img.src = L().TMDB.image('t/p/w300' + path);
      }
      if (!ep) return;
      // title only when the source gave a bare «Episode N» / «N серия» and TMDB has a real name
      var tt = row.querySelector('.online-prestige__title');
      if (tt && ep.name && isBare(tt.textContent) && !isBare(ep.name)) tt.textContent = ep.name;
      // time
      var tm = row.querySelector('.online-prestige__time');
      if (tm && ep.runtime && !/[1-9]/.test(tm.textContent)) {
        var hh = Math.floor(ep.runtime / 60), mm = ep.runtime % 60;
        tm.textContent = (hh ? ('0' + hh).slice(-2) + ':' : '') + ('0' + mm).slice(-2) + (hh ? '' : ':00');
      }
      // rating
      var info = row.querySelector('.online-prestige__info');
      if (info && ep.vote_average && !info.querySelector('.online-prestige-rate')) {
        var sp = document.createElement('span');
        sp.innerHTML = L().Template.get('lampac_prestige_rate', { rate: parseFloat(ep.vote_average + '').toFixed(1) }, true);
        info.insertBefore(sp, info.firstChild);
        var dot = document.createElement('span');
        dot.className = 'online-prestige-split';
        dot.textContent = '●';
        info.insertBefore(dot, sp.nextSibling);
      }
    } catch (e) {}
  }

  function scan() {
    fixTitles();
    scanUafresh();
    try {
      var card = activeCard(), id = tmdbId(card);
      if (!id || !card.name && !card.original_name) return;
      var roots = document.querySelectorAll('.explorer');
      for (var r = 0; r < roots.length; r++) {
        var rows = roots[r].querySelectorAll('.online-prestige:not([data-mv-art])');
        if (!rows.length) continue;
        var season = seasonOf(roots[r]);
        (function (rowsList, season) {
          load(id, season, function (eps) {
            for (var i = 0; i < rowsList.length; i++) {
              var row = rowsList[i];
              var n = episodeNumber(row, i);
              fill(row, eps ? eps[n] : null, card);
            }
            fixTitles();
          });
        })(Array.prototype.slice.call(rows), season);
      }
    } catch (e) {}
  }

  // UAFresh currently asks TMDB with movie.id directly. Resolve the same source-aware ID as
  // the player modules do, then repair only thumbnails that remain on UAFresh's shared fallback.
  function uafreshNumber(value) {
    return /^\d+$/.test(String(value == null ? '' : value)) ? parseInt(value, 10) : null;
  }

  function uafreshSeason(item, row) {
    var season = uafreshNumber(item && item.season);
    if (season == null && item && item.timeline) season = uafreshNumber(item.timeline.season);
    if (season != null) return season;
    var info = row.querySelector('.uakino-online__info');
    var text = info && info.textContent || '';
    var match = /(?:сезон|season)\s*(\d+)|(\d+)\s*(?:сезон|season)/i.exec(text);
    if (match) return parseInt(match[1] || match[2], 10);
    var tabs = document.querySelectorAll('.uakino-online .uakino-online__tabs .uakino-online__filter--active');
    for (var i = 0; tabs && i < tabs.length; i++) {
      match = /(?:сезон|season)\s*(\d+)|(\d+)\s*(?:сезон|season)/i.exec(tabs[i].textContent || '');
      if (match) return parseInt(match[1] || match[2], 10);
    }
    return null;
  }

  function uafreshEpisode(item, row) {
    var episode = uafreshNumber(item && item.episode);
    if (episode == null && item && item.timeline) episode = uafreshNumber(item.timeline.episode);
    if (episode != null && episode > 0) return episode;
    var num = row.querySelector('.uakino-online__num');
    episode = uafreshNumber(num && num.textContent.trim());
    if (episode != null && episode > 0) return episode;
    var title = String(item && item.title || '').replace(/<[^>]*>/g, '');
    var match = /(\d+)\s*(?:сери|серія|серия|ep|episode|эпизод)|(?:сери[яі]|серія|episode|ep\.?|эпизод)\s*(\d+)|^\s*(\d+)[.\s)]/i.exec(title);
    return match ? parseInt(match[1] || match[2] || match[3], 10) : null;
  }

  function scanUafresh() {
    try {
      var card = activeCard(), id = tmdbId(card);
      if (!card || !id) return;
      var jq = window.jQuery || window.$;
      if (!jq) return;
      var lists = document.querySelectorAll('.uakino-online__list');
      for (var l = 0; l < lists.length; l++) {
        var rows = lists[l].querySelectorAll('.uakino-online__item');
        for (var i = 0; i < rows.length; i++) {
          var row = rows[i];
          var thumb = row.querySelector('.uakino-online__thumb--fallback');
          if (!thumb) continue;
          var item = jq(row).data('item') || {};
          var season = uafreshSeason(item, row);
          var episode = uafreshEpisode(item, row);
          if (season == null || episode == null || episode < 1) continue;
          var marker = id + ':' + season + ':' + episode;
          if (thumb.getAttribute('data-mv-episode-art') === marker) continue;
          thumb.setAttribute('data-mv-episode-art', marker);
          (function (row, thumb, season, episode) {
            load(id, season, function (eps) {
              if (!eps || !document.documentElement.contains(row)) return;
              var ep = eps[episode];
              if (!ep || !ep.still_path || !thumb.classList.contains('uakino-online__thumb--fallback')) return;
              var src = L().TMDB.image('t/p/w300' + ep.still_path);
              if (!src) return;
              thumb.style.backgroundImage = 'url("' + src + '")';
              thumb.classList.remove('uakino-online__thumb--fallback');
              if (ep.name) {
                var title = row.querySelector('.uakino-online__title');
                if (title && /^\s*(\d+\s*)?(сери[яи]|серія|episode|ep\.?|эпизод)\s*\d*\s*$/i.test(title.textContent)) {
                  title.textContent = episode + '. ' + ep.name;
                }
              }
            });
          })(row, thumb, season, episode);
        }
      }
    } catch (e) {}
  }

  function start() {
    var t = 0;
    function later() { if (t) return; t = setTimeout(function () { t = 0; scan(); }, 250); }
    if (window.MutationObserver) new MutationObserver(later).observe(document.body, { childList: true, subtree: true });
    else setInterval(scan, 1000);
    // the season can change without a new row set arriving at once: rows drawn for another season get checked again
    document.addEventListener('click', function () { setTimeout(function () {
      var done = [];
      for (var i = 0; i < done.length; i++) done[i].removeAttribute('data-mv-art');
    }, 600); }, true);
    scan();
  }

  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();


/* ===== movily-player-next ===== */
/* Movily: «Наступна серія» (кадр + назва) і плейлист із кадрами в ВБУДОВАНОМУ плеєрі завжди, з будь-якого джерела.
   Причина: Lampa малює картку «Наступна серія» і картинки в плейлисті лише коли елемент плейлиста має thumbnail.
   Джерела (UAFresh, L-vid та ін.) віддають тільки {title, url}, тому на частині джерел картки не було.
   Тут перед тим, як плейлист потрапляє в плеєр, кожному елементу без кадру додаються: номер серії, кадр (still з TMDB,
   запасний варіант: backdrop картки) і справжня назва серії, якщо джерело дало лише «2 серия».
   TMDB вантажиться асинхронно, тому після відповіді «Наступна серія» і плейлист оновлюються на місці.
   Те, що джерело вже віддало (власний thumbnail, назва), не чіпається. */
(function () {
  'use strict';
  if (window.__movily_player_next) return;
  window.__movily_player_next = true;

  var cache = {};          // 'id:season' -> {state, eps, wait[]}
  var lastSet = null;      // останній плейлист, який ми обробили

  function L() { return window.Lampa; }
  function activeCard(data) {
    try {
      if (data && data.card && typeof data.card === 'object') return data.card;
      var a = L().Activity.active();
      return a && (a.card || a.movie);
    } catch (e) { return null; }
  }
  function tmdbId(card) {
    var id = card && card.id;
    if (card && ['cub', 'tmdb'].indexOf(card.source || 'tmdb') === -1) id = card.tmdb_id;
    return typeof id === 'number' ? id : null;
  }
  function isSerial(card) { return !!(card && (card.name || card.original_name || card.number_of_seasons)); }

  function isBare(txt) { return /^\s*(\d+\s*)?(сери[яи]|серія|episode|ep\.?|эпизод)\s*(\d+)?\s*$/i.test(txt || ''); }

  // номер серії з самого елемента: поле, інакше з назви («2 серия», «Серія 2», «Episode 2», «02. ...»), інакше позиція
  function episodeOf(it, index) {
    var n = it.episode !== undefined ? it.episode : (it.timeline && it.timeline.episode);
    if (n !== undefined && n !== null && /^\d+$/.test(String(n))) return parseInt(n, 10);
    var t = String(it.title || '').replace(/<[^>]*>/g, '');
    var m = /(\d+)\s*(?:сери|серія|серия|ep|episode|эпизод)|(?:сери[яі]|серія|episode|ep\.?|эпизод)\s*(\d+)|^\s*(\d+)[.\s)]/i.exec(t);
    if (m) return parseInt(m[1] || m[2] || m[3], 10);
    return index + 1;
  }
  function explicitSeasonOf(it) {
    var text = String(it && (it.title || it.name || it.url) || '').replace(/<[^>]*>/g, '');
    var m = /(?:\bs|season|сезон\s*)(\d{1,2})/i.exec(text);
    return m ? parseInt(m[1], 10) : null;
  }
  function sourceSeason() {
    try {
      var nodes = document.querySelectorAll('.uakino-online__filter--active, .uakino-online__tabs .active, .uakino-online__tabs .focus');
      for (var i = 0; i < nodes.length; i++) {
        var m = /(?:сезон|season)\s*(\d{1,2})/i.exec(nodes[i].textContent || '');
        if (m) return parseInt(m[1], 10);
      }
    } catch (e) {}
    return null;
  }
  function seasonOf(list, playdata) {
    var s;
    // UAFresh/L-vid мають реальний активний сезон у своєму source-екрані, але
    // при запуску вони передають у Lampa.Player.play() лише {url,title}.
    // Він має перевагу над playdata, який може залишитися від попереднього сезону.
    s = sourceSeason();
    if (s !== null) return s;
    // Під час запуску Lampa вже знає сезон поточної серії. Він має пріоритет над
    // першим елементом плейлиста: джерела часто створюють список без season або
    // помилково ставлять усім елементам season=1.
    s = playdata && (playdata.season !== undefined ? playdata.season : (playdata.timeline && playdata.timeline.season));
    if (s !== undefined && s !== null && /^\d+$/.test(String(s))) return parseInt(s, 10);
    try {
      var card = activeCard();
      s = card && (card.season !== undefined ? card.season : (card.season_number !== undefined ? card.season_number : (card.timeline && card.timeline.season)));
      if (s !== undefined && s !== null && /^\d+$/.test(String(s))) return parseInt(s, 10);
    } catch (e) {}
    // Поточна серія іноді зберігає сезон тільки в назві/шляху.
    try {
      var current = playdata && (playdata.title || playdata.name || playdata.url || '');
      var currentMatch = /(?:s|season|сезон\s*)(\d{1,2})/i.exec(String(current));
      if (currentMatch) return parseInt(currentMatch[1], 10);
    } catch (e) {}
    // Фільтр на сторінці джерела: «Сезон: 2 сезон».
    try {
      var chips = document.querySelectorAll('.explorer__files-head .simple-button, .filter--filter, .torrent-filter .simple-button');
      for (var c = 0; c < chips.length; c++) {
        var m = /(?:сезон|season)\D{0,3}(\d+)|(\d+)\s*(?:сезон|season)/i.exec(chips[c].textContent || '');
        if (m) return parseInt(m[1] || m[2], 10);
      }
    } catch (e) {}
    // Лише після всіх контекстних джерел дивимося на елементи плейлиста.
    for (var i = 0; i < list.length; i++) {
      s = list[i].season !== undefined ? list[i].season : (list[i].timeline && list[i].timeline.season);
      if (s !== undefined && s !== null && /^\d+$/.test(String(s))) return parseInt(s, 10);
    }
    return 1;
  }

  function load(id, season, done) {
    var key = id + ':' + season, c = cache[key];
    if (c && c.state === 'ok') return done(c.eps);
    if (c && c.state === 'fail') return done(null);
    if (c) { c.wait.push(done); return; }
    c = cache[key] = { state: 'loading', eps: {}, wait: [done] };
    function fin(ok) { c.state = ok ? 'ok' : 'fail'; var w = c.wait; c.wait = []; w.forEach(function (f) { f(ok ? c.eps : null); }); }
    try {
      L().Api.sources.tmdb.get('tv/' + id + '/season/' + season, {}, function (j) {
        // повний список серій сезону лежить в episodes_original (Lampa ріже сезони з довгими паузами)
        (j.episodes_original || j.episodes || []).forEach(function (e) { c.eps[e.episode_number] = e; });
        fin(Object.keys(c.eps).length > 0);
      }, function () { fin(false); });
    } catch (e) { fin(false); }
  }

  function img(path, size) {
    try { return L().TMDB.image('t/p/' + (size || 'w300') + path); } catch (e) { return null; }
  }
  // кадр цієї серії, інакше backdrop/постер картки: картка не лишається без картинки
  function pic(ep, card) {
    var p = (ep && ep.still_path) || (card && (card.backdrop_path || card.poster_path));
    return p ? img(p) : null;
  }

  // дописує елементу те, чого не вистачає. Повертає true, якщо щось змінилось
  function enrich(it, ep, card, n, season) {
    var changed = false;
    if (it.episode === undefined || it.episode === null) { it.episode = n; changed = true; }
    var explicitSeason = explicitSeasonOf(it);
    if (isSerial(card) && (it.season === undefined || it.season === null || (it.season === 1 && season !== 1 && explicitSeason === null))) {
      it.season = explicitSeason || season;
      changed = true;
    }
    if (!it.thumbnail || it.__mv_thumb) {
      var p = pic(ep, card);
      // реальний кадр серії замінює запасний backdrop, але не чужий thumbnail від джерела
      if (p && it.thumbnail !== p && (!it.thumbnail || (it.__mv_thumb !== 'real' && ep && ep.still_path))) {
        it.thumbnail = p;
        it.__mv_thumb = (ep && ep.still_path) ? 'real' : 'fallback';
        changed = true;
      }
    }
    if (ep && ep.name && isBare(String(it.title || '').replace(/<[^>]*>/g, '')) && !isBare(ep.name)) {
      it.title = ep.name;
      changed = true;
    }
    return changed;
  }

  // оновити вже намальовану «Наступну серію» і відкритий плейлист
  function redraw(list) {
    try {
      var P = L().PlayerPlaylist;
      if (!P || P.get() !== list) return;
      P.active();
      var pos = 0;
      for (var i = 0; i < list.length; i++) if (list[i].selected) { pos = i; break; }
      // повторне 'set' змушує Lampa перемалювати «Наступну серію» (вона слухає цю подію)
      P.listener.send('set', { playlist: list, position: pos });
    } catch (e) {}
  }

  function process(list) {
    if (!list || !list.length || !isSerial(activeCard())) return;
    var card = activeCard();
    var id = tmdbId(card);
    var play = null;
    try { play = L().Player.playdata(); } catch (e) {}
    var season = seasonOf(list, play);
    var nums = list.map(function (it, i) { return episodeOf(it, i); });

    // 1) одразу, без очікування TMDB: хоча б запасний кадр і номер, щоб картка з'явилась миттєво
    var any = false;
    list.forEach(function (it, i) { if (enrich(it, null, card, nums[i], season)) any = true; });

    // 2) коли прийде TMDB: справжні кадри і назви. Групуємо за сезоном,
    // щоб плейлист іншого сезону не отримував назви/кадри першого.
    if (id) {
      var groups = {};
      list.forEach(function (it, i) {
        // Якщо Lampa/джерело віддало всім елементам season=1, контекст плеєра
        // важливіший. Явний S02/Season 2 у назві все ж має перевагу.
        var explicitSeason = explicitSeasonOf(it);
        var itemSeason = explicitSeason || season;
        if (!groups[itemSeason]) groups[itemSeason] = [];
        groups[itemSeason].push({ item: it, index: i, episode: nums[i] });
      });
      Object.keys(groups).forEach(function (seasonKey) {
        var groupSeason = parseInt(seasonKey, 10);
        load(id, groupSeason, function (eps) {
          if (!eps) return;
          var ch = false;
          groups[seasonKey].forEach(function (entry) {
            if (enrich(entry.item, eps[entry.episode], card, entry.episode, groupSeason)) ch = true;
          });
          if (ch) redraw(list);
        });
      });
    }
    return any;
  }

  function hook() {
    var P = L().PlayerPlaylist;
    if (!P || P.__mv_wrapped) return false;
    P.__mv_wrapped = true;
    var orig = P.set;
    P.set = function (list) {
      try { lastSet = list; process(list); } catch (e) {}
      return orig.apply(this, arguments);
    };
    // PlayerPlaylist.init слухає Player 'start' і сам викликає внутрішній set (не через P.set), тому обробляємо й цей шлях
    try {
      L().Player.listener.follow('start', function (data) {
        setTimeout(function () {
          try {
            var list = P.get();
            if (list && list.length && list !== lastSet) { lastSet = list; process(list); redraw(list); }
          } catch (e) {}
        }, 0);
      });
    } catch (e) {}
    return true;
  }

  function boot() {
    if (!L() || !L().PlayerPlaylist || !L().Player || !L().Player.listener) return false;
    return hook();
  }
  if (!boot()) {
    var t = setInterval(function () { if (boot()) clearInterval(t); }, 300);
    setTimeout(function () { clearInterval(t); }, 30000);
  }
})();


/* ===== movily-stream-url ===== */
/* Movily: нормалізація URL потоків перед передачею в Lampa Player. */
(function () {
  'use strict';
  if (window.__movily_stream_url) return;
  window.__movily_stream_url = true;

  var HLS_PROXY = 'https://movily-hls-proxy.vakdabpro.workers.dev/';

  function proxyAshdiHls(url) {
    if (typeof url !== 'string' || !url) return url;
    if (/^https:\/\/movily-hls-proxy\.vakdabpro\.workers\.dev\//i.test(url)) return url;
    try {
      var parsed = new URL(url, window.location.href);
      if (!/^https?:$/i.test(parsed.protocol)) return url;
      if (!/(^|\.)ashdi\.vip$/i.test(parsed.hostname)) return url;
      if (!/\.m3u8(?:$|[?#])/i.test(parsed.pathname + parsed.search + parsed.hash)) return url;
      return HLS_PROXY + '?url=' + encodeURIComponent(url);
    } catch (e) {
      return url;
    }
  }

  function clean(value) {
    if (typeof value !== 'string') return value;
    var url = value.trim().replace(/^['"]|['"]$/g, '').replace(/&amp;/g, '&');
    if (/^https?:\/\//i.test(url)) return url;
    if (/^\/\//.test(url)) return window.location.protocol + url;
    return url;
  }

  function urlFrom(value) {
    if (typeof value === 'string') {
      var text = clean(value);
      if ((text.charAt(0) === '{' || text.charAt(0) === '[')) {
        try { return urlFrom(JSON.parse(text)); } catch (e) {}
      }
      return proxyAshdiHls(text);
    }
    if (Array.isArray(value)) {
      for (var i = 0; i < value.length; i++) {
        var found = urlFrom(value[i]);
        if (typeof found === 'string' && found) return found;
      }
      return '';
    }
    if (value && typeof value === 'object') {
      return urlFrom(value.url || value.src || value.file || value.stream || value.source || '');
    }
    return value || '';
  }

  function normalizeItem(item) {
    if (!item || typeof item !== 'object') return item;
    if (item.url != null) item.url = urlFrom(item.url);
    else if (item.stream != null) item.url = urlFrom(item.stream);
    else if (item.source != null) item.url = urlFrom(item.source);
    if (item.src != null) item.src = urlFrom(item.src);
    if (item.stream && typeof item.stream === 'object' && item.stream.url != null) item.stream.url = urlFrom(item.stream.url);
    if (item.quality && typeof item.quality === 'object') {
      Object.keys(item.quality).forEach(function (key) {
        var entry = item.quality[key];
        if (typeof entry === 'string') item.quality[key] = urlFrom(entry);
        else if (entry && typeof entry === 'object' && entry.url != null) entry.url = urlFrom(entry.url);
      });
    }
    return item;
  }

  function install() {
    var L = window.Lampa;
    if (!L || !L.Player || !L.PlayerVideo || L.Player.__movilyStreamUrl) return !!(L && L.Player && L.Player.__movilyStreamUrl);
    L.Player.__movilyStreamUrl = true;
    var originalPlay = L.Player.play;
    var originalPlaylist = L.Player.playlist;
    var originalVideoUrl = L.PlayerVideo.url;
    L.Player.play = function (data) {
      return originalPlay.call(this, normalizeItem(data));
    };
    if (originalPlaylist) {
      L.Player.playlist = function (list) {
        if (Array.isArray(list)) list.forEach(normalizeItem);
        return originalPlaylist.call(this, list);
      };
    }
    if (originalVideoUrl) {
      L.PlayerVideo.url = function (url) {
        var args = Array.prototype.slice.call(arguments);
        args[0] = urlFrom(url);
        return originalVideoUrl.apply(this, args);
      };
    }
    return true;
  }

  if (!install()) {
    var timer = setInterval(function () { if (install()) clearInterval(timer); }, 200);
    setTimeout(function () { clearInterval(timer); }, 30000);
  }
})();


/* ===== movily-player-voices ===== */
/* Movily: озвучки зовнішніх source-плагінів у штатному меню «Аудіодоріжки».
   UAFresh/L-vid віддають озвучки як окремі group/URL, а не як embedded HLS audio tracks. */
(function () {
  'use strict';
  if (window.__movily_player_voices) return;
  window.__movily_player_voices = true;
  var originalSetTracks = null;
  var baseTracks = [];
  var activeGroup = window.__movily_voice_group || '';
  var appliedKey = '';
  var syncTimer = 0;

  function L() { return window.Lampa; }
  function number(value) {
    if (value == null || value === '') return null;
    var parsed = parseInt(value, 10);
    return isFinite(parsed) ? parsed : null;
  }
  function directUrl(item) {
    if (!item) return '';
    if (item.stream && typeof item.stream.url === 'string' && item.stream.url) return item.stream.url;
    return typeof item.url === 'string' ? item.url : '';
  }
  function sourceItems() {
    var out = [];
    try {
      var nodes = document.querySelectorAll('.uakino-online__item');
      for (var i = 0; i < nodes.length; i++) {
        var item = window.jQuery ? window.jQuery(nodes[i]).data('item') : null;
        if (item && item.group && number(item.episode) !== null && directUrl(item)) out.push(item);
      }
    } catch (e) {}
    return out;
  }
  function current() {
    try { return L().Player.playdata() || {}; } catch (e) { return {}; }
  }
  function sourceSeason() {
    try {
      var nodes = document.querySelectorAll('.uakino-online__filter--active, .uakino-online__tabs .active, .uakino-online__tabs .focus');
      for (var i = 0; i < nodes.length; i++) {
        var match = /(?:сезон|season)\s*(\d{1,2})/i.exec(nodes[i].textContent || '');
        if (match) return parseInt(match[1], 10);
      }
    } catch (e) {}
    return null;
  }
  function episodeFromText(value) {
    var text = String(value || '').replace(/<[^>]*>/g, ' ');
    var match = /\bs\d{1,2}[\s._-]*e(?:p)?\s*(\d{1,3})\b/i.exec(text);
    if (!match) match = /(?:сер(?:ія|ия|ии)?|episode|ep\.?|епізод|эпизод)\s*(\d{1,3})/i.exec(text);
    if (!match) match = /^\s*(\d{1,3})[.\s)]/.exec(text);
    return match ? number(match[1]) : null;
  }
  function seasonFromText(value) {
    var match = /(?:\bs|season|сезон\s*)(\d{1,2})/i.exec(String(value || '').replace(/<[^>]*>/g, ' '));
    return match ? number(match[1]) : null;
  }
  function playbackUrl(play) {
    return directUrl(play) || (play && typeof play.src === 'string' ? play.src : '');
  }
  function sameUrl(a, b) {
    return !!a && !!b && String(a).replace(/#.*$/, '') === String(b).replace(/#.*$/, '');
  }
  function context(play, items) {
    var season = number(play && play.season);
    var episode = number(play && play.episode);
    if (play && play.timeline) {
      if (season === null) season = number(play.timeline.season);
      if (episode === null) episode = number(play.timeline.episode);
    }
    var url = playbackUrl(play);
    var match = null;
    if (url) {
      for (var i = 0; i < items.length; i++) {
        if (sameUrl(url, directUrl(items[i]))) { match = items[i]; break; }
      }
    }
    if (!match && episode === null) episode = episodeFromText(play && (play.title || play.name));
    if (match) {
      if (episode === null) episode = number(match.episode);
      if (season === null) season = number(match.season);
    }
    if (episode === null) {
      try {
        var playlist = L().PlayerPlaylist.get() || [];
        var selected = null;
        for (var p = 0; p < playlist.length; p++) {
          if (sameUrl(url, directUrl(playlist[p]))) { selected = playlist[p]; break; }
          if (!selected && playlist[p].selected) selected = playlist[p];
        }
        if (selected) {
          episode = number(selected.episode);
          if (season === null) season = number(selected.season);
        }
      } catch (e) {}
    }
    if (season === null) season = seasonFromText(play && (play.title || play.name || play.url));
    if (season === null) season = sourceSeason();
    if (season === null && episode !== null) {
      var seasons = [];
      items.forEach(function (item) {
        var itemSeason = number(item.season);
        if (number(item.episode) === episode && itemSeason !== null && seasons.indexOf(itemSeason) < 0) seasons.push(itemSeason);
      });
      if (seasons.length === 1) season = seasons[0];
      else if (seasons.length > 1) return null;
    }
    if (episode === null) return null;
    return { season: season, episode: episode, url: url, match: match };
  }
  function itemsForCurrent() {
    var play = current();
    var bridge = window.__movily_uafresh_voice_bridge;
    if (bridge && typeof bridge.list === 'function') {
      try {
        var bridged = bridge.list(play) || [];
        if (bridged.length) {
          var meta = play && play.movily_uafresh || {};
          var season = number(meta.season);
          var episode = number(meta.episode);
          var url = playbackUrl(play);
          var match = null;
          for (var b = 0; b < bridged.length; b++) {
            if (meta.group && bridged[b].group === meta.group) { match = bridged[b]; break; }
            if (url && sameUrl(url, directUrl(bridged[b]))) { match = bridged[b]; }
          }
          if (match) {
            if (season === null) season = number(match.season);
            if (episode === null) episode = number(match.episode);
          }
          return {
            play: play,
            context: { season: season, episode: episode, url: url, match: match, uafresh: true },
            items: bridged
          };
        }
      } catch (e) {}
    }
    var all = sourceItems();
    var episode = context(play, all);
    if (!episode) return { play: play, context: null, items: [] };
    var items = all.filter(function (item) {
      if (number(item.episode) !== episode.episode) return false;
      var itemSeason = number(item.season);
      return episode.season === null || itemSeason === null || itemSeason === episode.season;
    });
    return { play: play, context: episode, items: items };
  }
  function voiceGroups(items) {
    var groups = [];
    items.forEach(function (item) {
      if (item.group && groups.indexOf(item.group) < 0) groups.push(item.group);
    });
    return groups;
  }
  function playbackTime(play) {
    var video = null;
    try { video = L().PlayerVideo.video(); } catch (e) {}
    if (!video) video = document.querySelector('.player video');
    var time = video && isFinite(video.currentTime) ? Math.max(0, Number(video.currentTime)) : null;
    var duration = video && isFinite(video.duration) ? Number(video.duration) : 0;
    if (time === null && play && play.timeline && isFinite(play.timeline.time)) time = Math.max(0, Number(play.timeline.time));
    if (duration <= 0 && play && play.timeline && isFinite(play.timeline.duration)) duration = Number(play.timeline.duration);
    var source = video && (video.currentSrc || video.src) || '';
    return { video: video, source: source, time: time === null ? 0 : time, duration: duration, paused: !!(video && video.paused) };
  }
  function makeTimeline(play, state) {
    var timeline = {};
    if (play && play.timeline && typeof play.timeline === 'object') {
      Object.keys(play.timeline).forEach(function (key) { timeline[key] = play.timeline[key]; });
    }
    timeline.time = state.time;
    if (state.duration > 0) timeline.duration = state.duration;
    // Не показувати запит «продовжити з…» при зміні озвучення; час нижче відновлюється напряму.
    timeline.percent = 0;
    timeline.continued = false;
    return timeline;
  }
  function restorePlayback(state) {
    if (!state || state.time <= 0) return;
    var previousSrc = state.source || state.video && (state.video.currentSrc || state.video.src) || '';
    var tries = 0;
    var timer = setInterval(function () {
      var video = null;
      try { video = L().PlayerVideo.video(); } catch (e) {}
      if (!video) video = document.querySelector('.player video');
      tries++;
      if (!video || tries > 60) { clearInterval(timer); return; }
      var src = video.currentSrc || video.src || '';
      var changed = !previousSrc || (src && !sameUrl(previousSrc, src));
      if (!changed || video.readyState < 1 || !isFinite(video.duration) || video.duration <= 0) return;
      var target = Math.min(state.time, Math.max(0, video.duration - 1));
      try { video.currentTime = target; } catch (e) { return; }
      if (state.paused) {
        try { video.pause(); } catch (e) {}
      } else if (video.paused) {
        try { var promise = video.play(); if (promise && promise.catch) promise.catch(function () {}); } catch (e) {}
      }
      clearInterval(timer);
    }, 150);
  }
  function makePlaylist(items, group, oldList, season) {
    var byEpisode = {};
    (oldList || []).forEach(function (item) {
      if (!item || item.episode == null) return;
      var itemSeason = number(item.season);
      byEpisode[(itemSeason === null ? '' : itemSeason) + ':' + number(item.episode)] = item;
    });
    return items.filter(function (item) {
      var itemSeason = number(item.season);
      return item.group === group && directUrl(item) && (season === null || itemSeason === null || itemSeason === season);
    }).sort(function (a, b) {
      return number(a.episode) - number(b.episode);
    }).map(function (item) {
      var itemSeason = number(item.season);
      var key = (itemSeason === null ? '' : itemSeason) + ':' + number(item.episode);
      var old = byEpisode[key] || {};
      var out = {};
      Object.keys(old).forEach(function (name) {
        if (name !== 'url' && name !== 'playlist' && name !== 'selected') out[name] = old[name];
      });
      out.url = directUrl(item);
      out.title = old.title || item.title || ('Серія ' + item.episode);
      out.episode = number(item.episode);
      out.season = itemSeason === null ? season : itemSeason;
      return out;
    });
  }
  function switchVoice(item, group) {
    var data = itemsForCurrent();
    var play = data.play || {};
    var episode = data.context;
    var season = episode ? episode.season : number(item && item.season);
    var currentEpisode = episode ? episode.episode : number(item && item.episode);
    if (episode && episode.uafresh) {
      var state = playbackTime(play);
      var bridge = window.__movily_uafresh_voice_bridge;
      if (bridge && typeof bridge.switchVoice === 'function') {
        var bridgePlay = {};
        Object.keys(play).forEach(function (key) { bridgePlay[key] = play[key]; });
        bridgePlay.movily_uafresh = {
          provider: 'uafresh',
          group: episode.match && episode.match.group || '',
          season: season,
          episode: currentEpisode
        };
        if (bridge.switchVoice(group, bridgePlay, makeTimeline(play, state))) {
          restorePlayback(state);
          activeGroup = group;
          window.__movily_voice_group = group;
        }
      }
      return;
    }
    var oldList = [];
    try { oldList = L().PlayerPlaylist.get() || []; } catch (e) {}
    var next = makePlaylist(sourceItems(), group, oldList, season);
    var target = next.filter(function (entry) { return number(entry.episode) === currentEpisode; })[0];
    if (!target) target = { url: directUrl(item), title: play.title || item.title, episode: currentEpisode, season: season };
    if (!target.url) return;
    var state = playbackTime(play);
    target.timeline = makeTimeline(play, state);
    target.selected = true;
    activeGroup = group;
    window.__movily_voice_group = group;
    try {
      L().Player.play(target);
      restorePlayback(state);
      if (next.length > 1) {
        setTimeout(function () { try { L().Player.playlist(next); } catch (e) {} }, 0);
      }
    } catch (e) {}
  }
  function buildVoiceTracks(items, episode) {
    var groups = voiceGroups(items);
    if (groups.length < 2) return [];
    var selected = episode && episode.uafresh && episode.match ? episode.match.group : '';
    if (!selected) selected = activeGroup && groups.indexOf(activeGroup) >= 0 ? activeGroup : '';
    if (!selected && episode && episode.match) selected = episode.match.group;
    if (!selected) selected = groups[0];
    activeGroup = selected;
    return groups.map(function (group) {
      var item = items.filter(function (entry) { return entry.group === group; })[0];
      var track = { name: group, language: group, label: '', ignore_translate: true, __movily_voice: true };
      Object.defineProperty(track, 'selected', {
        get: function () { return group === selected; },
        set: function (value) { if (value) selected = group; }
      });
      Object.defineProperty(track, 'enabled', {
        get: function () { return group === selected; },
        set: function (value) {
          if (!value || group === selected) return;
          selected = group;
          switchVoice(item, group);
        }
      });
      return track;
    });
  }
  function mergeTracks(tracks) {
    var base = Array.isArray(tracks) ? tracks.filter(function (track) { return !track || !track.__movily_voice; }) : [];
    var data = itemsForCurrent();
    if (!data.context || data.items.length < 2) return base;
    var external = buildVoiceTracks(data.items, data.context);
    return external.length ? base.concat(external) : base;
  }
  function signature(tracks) {
    var data = itemsForCurrent();
    if (!data.context) return '';
    var groups = voiceGroups(data.items);
    if (groups.length < 2) return '';
    var card = data.play && data.play.card;
    var cardId = card && (card.id || card.tmdb_id) || '';
    return [cardId, data.context.season, data.context.episode, groups.join('|'), (tracks || []).length].join(':');
  }
  function applyTracks(tracks) {
    if (!originalSetTracks) return false;
    var list = mergeTracks(tracks);
    var key = signature(tracks);
    if (!key || list.length === (tracks || []).length) return false;
    if (key === appliedKey) return true;
    appliedKey = key;
    try { originalSetTracks.call(L().PlayerPanel, list); return true; } catch (e) { return false; }
  }
  function install() {
    if (!L() || !L().PlayerPanel || !L().PlayerPanel.setTracks) return false;
    if (!originalSetTracks) {
      originalSetTracks = L().PlayerPanel.setTracks;
      L().PlayerPanel.setTracks = function (tracks) {
        baseTracks = Array.isArray(tracks) ? tracks.filter(function (track) { return !track || !track.__movily_voice; }) : [];
        var list = mergeTracks(baseTracks);
        var key = signature(baseTracks);
        if (key) appliedKey = key;
        return originalSetTracks.call(this, list);
      };
    }
    return applyTracks(baseTracks);
  }
  function scheduleSync() {
    if (syncTimer) clearInterval(syncTimer);
    var tries = 0;
    syncTimer = setInterval(function () {
      install();
      if (++tries >= 80) {
        clearInterval(syncTimer);
        syncTimer = 0;
      }
    }, 250);
  }
  function boot() {
    if (!L() || !L().Player || !L().Player.listener) return false;
    try {
      install();
      L().Player.listener.follow('start', function (data) {
        baseTracks = data && Array.isArray(data.voiceovers) ? data.voiceovers.slice() : [];
        appliedKey = '';
        scheduleSync();
      });
      L().Player.listener.follow('destroy', function () {
        if (syncTimer) clearInterval(syncTimer);
        syncTimer = 0;
        baseTracks = [];
        appliedKey = '';
      });
    } catch (e) {}
    return true;
  }
  if (!boot()) {
    var timer = setInterval(function () { if (boot()) clearInterval(timer); }, 300);
    setTimeout(function () { clearInterval(timer); }, 30000);
  }
})();


/* ===== movily-player-ui ===== */
/* Movily: liquid-glass overlay для вбудованого відеоплеєра Lampa.
   Адаптує реальні елементи плеєра під макет: PiP/закриття зверху, назва та метадані по центру,
   перемотка і play/pause у центрі, картка наступної серії, час над timeline та нижні дії.
   Не масштабує DOM до фіксованого полотна і не додає штучний фон чи регулятор гучності. */
(function () {
  'use strict';
  if (window.__movily_player_ui) return;
  window.__movily_player_ui = true;

  var STEP = 10;
  function L() { return window.Lampa; }

  var css = [
    /* Єдина liquid-glass поверхня для панелей, кнопок і чипів. */
    '.player-panel .player-panel__box-buttons,.player .mv-glass,.player .mv-skip,.player .mv-btn,.player-info__values>div,.player-panel__timenow,.player-panel__timeend,.player-panel__time{background:rgba(255,255,255,.16)!important;-webkit-backdrop-filter:blur(22px) saturate(1.6);backdrop-filter:blur(22px) saturate(1.6);border:1px solid rgba(255,255,255,.22);box-shadow:inset 0 1px 0 rgba(255,255,255,.28),0 6px 20px rgba(0,0,0,.25);color:#fff;}',
    '.player-panel .button{background:transparent;color:#fff;transition:background .15s;} ',
    '.player-panel .button.focus,.player .mv-btn.focus,.player .mv-skip.focus{background:rgba(255,255,255,.4)!important;color:#fff!important;transform:none!important;}',

    /* Не затемнювати відео під час появи контролів: прибираємо і панель, і штатний Lampa overlay. */
    '.player-panel{top:0;bottom:0;pointer-events:none;background:transparent!important;background-image:none!important;}',
    '.player.player--panel-visible .player-video__overlay{background:transparent!important;animation:none!important;}',
    '.player .player-video__paused{display:none!important;}',
    '.player-panel__body{position:absolute;inset:0;padding:max(1.2em,env(safe-area-inset-top)) max(1.2em,env(safe-area-inset-right)) max(1em,env(safe-area-inset-bottom)) max(1.2em,env(safe-area-inset-left));display:flex;flex-direction:column;justify-content:flex-end;font-size:1em;}',
    '.player-panel .selector,.player-panel .button,.player-panel__timeline,.mv-btn{pointer-events:auto;}',

    /* Наступна серія: звільняємо її від 50% обмеження і повертаємо thumbnail до рідного 9:5.4. */
    '.player-panel__apex{transform:none;margin-bottom:.55em;max-width:none;width:100%;display:flex;align-items:flex-end;}',
    '.player-panel__apex-left-side{width:auto!important;max-width:min(32em,calc(100vw - 2.4em));flex:0 1 auto;}',
    '.player-panel__apex-right-side{width:auto!important;flex:0 1 auto;margin-left:auto;}',
    '.player-next__episode{box-sizing:border-box;width:max-content;min-width:min(25em,calc(100vw - 2.4em));max-width:min(32em,calc(100vw - 2.4em));min-height:7.1em;flex:0 1 auto;gap:.8em;background:rgba(255,255,255,.16)!important;-webkit-backdrop-filter:blur(22px) saturate(1.6);backdrop-filter:blur(22px) saturate(1.6);border:1px solid rgba(255,255,255,.22);border-radius:1.1em!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.28),0 6px 20px rgba(0,0,0,.25);padding:.55em 1em .55em .55em;}',
    '.player-next__thumbnail{width:9em!important;min-width:9em;height:5.4em;flex:0 0 9em;border-radius:.75em;overflow:hidden;}',
    '.player-next__thumbnail-img{width:9em!important;height:5.4em!important;object-fit:cover;}',
    '.player-next__body{min-width:0;flex:1 1 auto;}',
    '.player-next__title{font-size:.9em;opacity:.9;}',
    '.player-next__episode-title{font-size:1.05em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:18em;}',

    /* Центральний ряд: −10 / play-pause / +10. */
    '.player-panel__line-two{display:block;position:static;font-size:1em!important;}',
    '.player-panel__center{position:absolute;left:50%;top:42%;transform:translate(-50%,-50%);width:auto;display:flex;align-items:center;gap:3em;}',
    '.player-panel__center .player-panel__playpause{box-sizing:border-box!important;flex:0 0 4.75em;width:4.75em;height:4.75em;min-width:4.75em;min-height:4.75em;padding:0!important;margin:0!important;font-size:1em!important;line-height:1;transform:none!important;border-radius:50%!important;background:rgba(255,255,255,.2)!important;-webkit-backdrop-filter:blur(22px) saturate(1.6);backdrop-filter:blur(22px) saturate(1.6);border:1px solid rgba(255,255,255,.24);box-shadow:inset 0 1px 0 rgba(255,255,255,.32),0 6px 20px rgba(0,0,0,.3);}',
    '.player-panel__center .player-panel__playpause.focus{transform:none!important;}',
    '.player-panel__center .player-panel__playpause svg{width:2em;height:2em;}',
    '.mv-skip{width:4em;height:4em;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#fff;position:relative;cursor:pointer;}',
    '.mv-skip svg{width:2.05em;height:2.05em;overflow:visible;}',

    /* Поточний час і залишок — скляні чипи над лінією прогресу. */
    '.player-panel__line-one{order:2;display:flex;align-items:center;justify-content:space-between;margin:.15em 0 .55em;}',
    '.player-panel__timenow,.player-panel__timeend{position:static!important;display:block;padding:.28em .75em;border-radius:1em;font-size:.78em;font-weight:700;line-height:1.35;white-space:nowrap;color:#fff;}',
    '.player-panel__timeend{margin-left:auto;}',
    '.player-panel__timeline{order:3;height:.6em;border-radius:1em;background:rgba(255,255,255,.3)!important;margin-bottom:.75em;overflow:visible;}',
    '.player-panel__timeline.focus{height:.7em;}',
    '.player-panel__peding{background:rgba(255,255,255,.42);}',
    '.player-panel__position{background:#fff;}',
    '.player-panel__line-two{order:4;display:flex!important;align-items:center;justify-content:space-between;}',
    '.player-panel__line-two .player-panel__left,.player-panel__line-two .player-panel__right{width:auto;display:flex!important;align-items:center;gap:.55em;}',
    '.player-panel__line-two .player-panel__center{position:fixed!important;left:50%;top:42%!important;}',
    '.player-panel__line-two>.player-panel__right.player-panel__tv-visible{margin-left:auto;justify-content:flex-end;}',
    '.player-panel__line-two>.player-panel__left{margin-right:auto;}',
    '.player-panel__line-two .player-panel__box-buttons{padding:.12em;border-radius:3em!important;}',
    '.player-panel__line-two .button{width:2.75em;height:2.75em;padding:.7em;border-radius:50%;}',
    '.player-panel__line-two .button svg{width:1.2em!important;height:1.2em!important;}',

    /* Верх: штатна назва, чипи роздільності/джерела та окремі close і PiP. */
    '.player-info{pointer-events:none;z-index:4;text-align:center;}',
    '.player-info__body{padding:max(1.1em,env(safe-area-inset-top)) 5.2em 0;display:flex;flex-direction:column;align-items:center;}',
    '.player-info .head-backward,.player-info__line{display:none!important;}',
    '.player-info__title{font-size:clamp(1.1em,2.4vw,1.4em);font-weight:700;letter-spacing:.03em;line-height:1.25;width:min(74vw,48em);margin:0;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
    '.player-info__values{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:.45em;margin-top:.45em;}',
    '.player.player--ios .player-info__values{display:flex!important;}',
    '.player-info__values>div{display:flex;align-items:center;margin:0;padding:.28em .75em;border-radius:2em;font-size:.76em;line-height:1.3;white-space:nowrap;}',
    '.player-info__values .value--stat,.player-info__values .value--speed,.player-info__values .value--pieces{display:none!important;}',
    '.player-info__values .value--size span{background:transparent!important;padding:0!important;}',
    '.player-info__values .value--name span{font-weight:600;}',
    '.mv-top{position:fixed;z-index:6;top:max(1.1em,env(safe-area-inset-top));left:max(1.2em,env(safe-area-inset-left));display:flex;gap:.65em;align-items:center;transition:opacity .3s,transform .3s;opacity:0;transform:translateY(-1.2em);pointer-events:none;}',
    '.player--panel-visible .mv-top{opacity:1;transform:none;pointer-events:auto;}',
    '.mv-btn{box-sizing:border-box;width:3.05em;height:3.05em;display:flex;align-items:center;justify-content:center;border-radius:50%;color:#fff;cursor:pointer;}',
    '.mv-btn svg{width:1.4em;height:1.4em;}',
    '.mv-clock{position:fixed;z-index:6;top:max(1.1em,env(safe-area-inset-top));right:max(1.2em,env(safe-area-inset-right));display:flex;align-items:center;justify-content:center;min-width:3.4em;padding:.72em .95em;border-radius:2em;background:rgba(255,255,255,.16);-webkit-backdrop-filter:blur(22px) saturate(1.6);backdrop-filter:blur(22px) saturate(1.6);border:1px solid rgba(255,255,255,.24);box-shadow:inset 0 1px 0 rgba(255,255,255,.32),0 6px 20px rgba(0,0,0,.3);color:#fff;font-size:1.05em;font-weight:800;line-height:1;font-variant-numeric:tabular-nums;letter-spacing:.04em;pointer-events:none;opacity:0;transform:translateY(-1.2em);transition:opacity .3s,transform .3s;}',
    '.player--panel-visible .mv-clock{opacity:1;transform:none;}',

    /* Нижні дії: плейлист і наступна серія зліва; решта штатних дій справа. */
    'body.true--mobile .player-panel .player-panel__tv-visible{display:flex!important;}',
    'body.true--mobile .player-panel .player-panel__mobile-visible,.player-panel .player-panel__right.player-panel__mobile-visible{display:none!important;}',
    '.player-panel__box-buttons:empty,.player-panel__box-buttons:not(:has(.button:not(.hide))){display:none!important;}',
    '.player-panel__tv-visible .player-panel__quality,.player-panel__tv-visible .player-panel__volume,.player-panel__tv-visible .player-panel__pip{display:none!important;}',
    '.player-panel__mobile-visible .player-panel__quality,.player-panel__mobile-visible .player-panel__volume,.player-panel__mobile-visible .player-panel__pip{display:none!important;}',
    '.player-panel__playlist-buttons{display:flex!important;}',
    '.player-panel__playlist-buttons.hide{display:none!important;}',
    '.player-panel__tv-visible .button.hide:not(.player-panel__playinfo){display:none!important;}',
    '.player-panel__tv-visible .player-panel__settings,.player-panel__tv-visible .player-panel__subs,.player-panel__tv-visible .player-panel__tracks{display:flex!important;}',
    '.player-panel__tv-visible .player-panel__settings.hide,.player-panel__tv-visible .player-panel__subs.hide,.player-panel__tv-visible .player-panel__tracks.hide{display:none!important;}',
    '.player-panel__next-episode-name{font-size:.8em;max-width:18em;}',

    /* Компактний вибір формату відео під кнопкою у верхньому меню. */
    '.mv-size-button{position:relative;}',
    '.mv-size-menu{position:absolute;top:calc(100% + .45em);left:-1em;width:min(16.5em,calc(100vw - 2em));padding:.3em;border-radius:.9em;background:rgba(28,31,38,.92);-webkit-backdrop-filter:blur(24px) saturate(1.5);backdrop-filter:blur(24px) saturate(1.5);border:1px solid rgba(255,255,255,.2);box-shadow:0 12px 34px rgba(0,0,0,.42),inset 0 1px 0 rgba(255,255,255,.18);opacity:0;pointer-events:none;transform:translateY(-.35em) scale(.96);transform-origin:top left;transition:opacity .16s ease,transform .16s ease;z-index:20;}',
    '.mv-size-menu.is-open{opacity:1;pointer-events:auto;transform:none;}',
    '.mv-size-button>.mv-size-menu{left:calc(-1.6em - 5mm)!important;width:min(16em,calc(100vw - 2em))!important;padding:.3em!important;box-sizing:border-box;}',
    '.mv-size-menu__item{display:block;width:100%;padding:.5em .62em;border:0;border-radius:.62em;background:transparent;color:#fff;text-align:left;font:inherit;line-height:1.12;cursor:pointer;}',
    '.mv-size-menu__item + .mv-size-menu__item{margin-top:.08em;}',
    '.mv-size-menu__item.is-selected,.mv-size-menu__item:active{background:rgba(255,255,255,.18);}',
    '.mv-size-menu__title{display:block;font-size:.78em;font-weight:700;}',
    '.mv-size-menu__description{display:block;margin-top:.18em;color:rgba(255,255,255,.58);font-size:.62em;line-height:1.2;}',
    '.mv-size-menu__item.is-selected .mv-size-menu__description{color:rgba(255,255,255,.75);}',
    '.mv-size-menu__item--cinema .mv-size-menu__title::after{content:"21:9";float:right;font-size:.78em;opacity:.72;letter-spacing:.04em;}',
    '.player.mv-size-21-9{background:#000!important;}',
    '.player.mv-size-21-9 .player-video__video{left:8mm!important;top:0!important;width:calc(100% - 16mm)!important;height:100%!important;max-width:none!important;object-fit:fill!important;transform:none!important;}',
    '.player-panel__line-two .mv-quality-button{box-sizing:border-box!important;display:flex!important;align-items:center;justify-content:center;width:3.35em!important;min-width:3.35em!important;height:2.75em!important;padding:.35em .2em!important;margin:0!important;border-radius:50%!important;font-size:.72em;font-weight:800;letter-spacing:.02em;line-height:1;}',
    '.mv-quality-capsule{display:flex;align-items:center;gap:.12em;padding:.12em;border-radius:3em;background:rgba(255,255,255,.16)!important;-webkit-backdrop-filter:blur(22px) saturate(1.6);backdrop-filter:blur(22px) saturate(1.6);border:1px solid rgba(255,255,255,.22);box-shadow:inset 0 1px 0 rgba(255,255,255,.28),0 6px 20px rgba(0,0,0,.25);}',
    '.player-panel__line-two .mv-quality-capsule .mv-quality-button,.player-panel__line-two .mv-quality-capsule .mv-mute-button{flex:0 0 auto;}',
    '.player-panel__line-two .mv-quality-capsule{min-height:3.2em;padding:.12em .35em;}',
    '.player-panel__line-two .mv-quality-capsule .mv-quality-button{width:4.15em!important;min-width:4.15em!important;height:3.2em!important;border-radius:2em!important;background:transparent!important;}',
    '.mv-mute-button{box-sizing:border-box;display:flex;align-items:center;justify-content:center;width:3.2em;height:3.2em;padding:.78em;border-radius:50%;background:rgba(255,255,255,.16)!important;-webkit-backdrop-filter:blur(22px) saturate(1.6);backdrop-filter:blur(22px) saturate(1.6);border:1px solid rgba(255,255,255,.22);box-shadow:inset 0 1px 0 rgba(255,255,255,.28),0 6px 20px rgba(0,0,0,.25);color:#fff;cursor:pointer;}',
    '.mv-mute-button svg{width:1.2em!important;height:1.2em!important;}',
    '.mv-mute-button .mv-mute-line{display:none;}',
    '.mv-mute-button.is-muted .mv-mute-line{display:block;}',
    '.mv-speed-badge{position:fixed;z-index:8;top:42%;display:flex;align-items:center;justify-content:center;min-width:4.8em;padding:.58em .82em;border-radius:2em;background:rgba(28,31,38,.78);-webkit-backdrop-filter:blur(18px) saturate(1.7);backdrop-filter:blur(18px) saturate(1.7);border:1px solid rgba(255,255,255,.34);box-shadow:inset 0 1px 0 rgba(255,255,255,.3),0 8px 24px rgba(0,0,0,.38);color:#fff;font-size:1.05em;font-weight:800;letter-spacing:.04em;opacity:0;pointer-events:none;transform:translateY(-50%) scale(.72);transition:opacity .18s ease,transform .18s ease;}',
    '.mv-speed-badge--left{left:18%;}',
    '.mv-speed-badge--right{right:18%;}',
    '.mv-speed-badge.is-visible{opacity:1;transform:translateY(-50%) scale(1);animation:mv-speed-pulse .9s ease-in-out infinite alternate;}',
    '@keyframes mv-speed-pulse{from{box-shadow:inset 0 1px 0 rgba(255,255,255,.3),0 8px 24px rgba(0,0,0,.38);filter:brightness(1)}to{box-shadow:inset 0 1px 0 rgba(255,255,255,.48),0 10px 30px rgba(255,255,255,.16);filter:brightness(1.12)}}',
    '@media (max-width:480px){.mv-size-menu{width:min(16em,calc(100vw - 2em));font-size:.94em;}}',

    /* У портреті не повертаємо весь плеєр: стискаємо центральні кнопки під екран. */
    '@media (orientation:portrait){.player-panel__body{padding:max(1em,env(safe-area-inset-top)) max(.9em,env(safe-area-inset-right)) max(1.15em,env(safe-area-inset-bottom)) max(.9em,env(safe-area-inset-left));font-size:clamp(.82em,3.4vw,1em)}.player-panel__center{top:50%!important;gap:1.35em}.player-panel__line-two .player-panel__center{top:50%!important;z-index:8}.player-panel__center .player-panel__playpause{flex-basis:4.5em;width:4.5em;height:4.5em;min-width:4.5em;min-height:4.5em}.mv-skip{width:3.4em;height:3.4em}.player-panel__apex{width:100%;max-width:none;margin-bottom:.7em}.player-panel__apex-left-side{max-width:100%;min-width:0}.player-panel__apex-right-side{min-width:0}.player-next__episode{box-sizing:border-box;width:100%;min-width:0;max-width:100%;min-height:6.4em;padding:.5em .65em}.player-next__thumbnail,.player-next__thumbnail-img{width:6.6em!important;min-width:6.6em;height:4em!important;flex-basis:6.6em}.player-next__body{min-width:0}.player-next__episode-title{max-width:calc(100vw - 12em)}.player-panel__timenow,.player-panel__timeend{font-size:.7em}.player-panel__line-two{gap:.35em}.player-panel__line-two .player-panel__left,.player-panel__line-two .player-panel__right{gap:.35em;min-width:0}.player-panel__line-two .button{width:2.6em;height:2.6em;padding:.62em}.player-panel__line-two .player-panel__box-buttons{max-width:100%;overflow:visible}.player-info__body{padding-top:max(1.1em,env(safe-area-inset-top));padding-left:4.5em;padding-right:4.5em}.player-info__title{width:calc(100vw - 9em);max-width:100%;font-size:1.05em}.player-info__values{max-width:calc(100vw - 2em);gap:.35em}.mv-top{top:max(1.1em,env(safe-area-inset-top));left:max(.9em,env(safe-area-inset-left));gap:.45em}.mv-clock{top:max(1.1em,env(safe-area-inset-top));right:max(.9em,env(safe-area-inset-right));font-size:.9em}.mv-btn{width:2.85em;height:2.85em}}'
  ].join('\n');

  function addStyle() {
    if (document.getElementById('movily-player-ui-style')) return;
    var s = document.createElement('style');
    s.id = 'movily-player-ui-style';
    s.textContent = css;
    document.head.appendChild(s);
  }

  var ICON_CLOSE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 5l14 14M19 5L5 19"/></svg>';
  var ICON_PIP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3.5"/><rect x="12" y="11" width="6" height="5" rx="1" fill="currentColor" stroke="none"/></svg>';
  var ICON_SIZE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M8 10h3V7m5 7h-3v3M8 14h3v3m5-7h-3V7"/></svg>';
  var ICON_REW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 1 0 2.5-5.8"/><path d="M4 4v4h4"/><text x="12" y="15.5" text-anchor="middle" font-size="8" font-weight="700" fill="#fff" stroke="none">10</text></svg>';
  var ICON_FWD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.5-5.8"/><path d="M20 4v4h-4"/><text x="12" y="15.5" text-anchor="middle" font-size="8" font-weight="700" fill="#fff" stroke="none">10</text></svg>';

  var SIZE_MODES = [
    { value: 'default', label: 'За замовчуванням', description: 'Розмір відео за замовчуванням' },
    { value: 'cover', label: 'Розширити', description: 'Розширює відео на весь екран' },
    { value: 'fill', label: 'Заповнити', description: 'Помістити відео на весь екран' },
    { value: 'cinema219', label: '21:9', description: 'Повна висота, чорні поля по 8 мм з боків', cinema: true }
  ];
  var clockTimer = 0;
  var clockElement = null;

  function updateClock() {
    if (!clockElement) return;
    var now = new Date();
    clockElement.textContent = ('0' + now.getHours()).slice(-2) + ':' + ('0' + now.getMinutes()).slice(-2);
  }

  function startClock(element) {
    stopClock();
    clockElement = element;
    updateClock();
    clockTimer = setInterval(updateClock, 15000);
  }

  function stopClock() {
    if (clockTimer) clearInterval(clockTimer);
    clockTimer = 0;
    clockElement = null;
  }

  function currentSize() {
    try { return L().Storage.get('player_size', 'cinema219') || 'cinema219'; }
    catch (e) { return 'cinema219'; }
  }

  function setSizeButtonLabel(button, value) {
    var label = 'Розмір відео';
    for (var i = 0; i < SIZE_MODES.length; i++) {
      if (SIZE_MODES[i].value === value) { label += ': ' + SIZE_MODES[i].label; break; }
    }
    button.setAttribute('aria-label', label);
    button.setAttribute('title', label);
  }

  function setVideoSize(value) {
    var player = document.querySelector('.player');
    var cinema = value === 'cinema219';
    if (player) player.classList.toggle('mv-size-21-9', cinema);
    if (document.body) document.body.classList.toggle('lampa-player-cinema-fill', cinema);
    var coreValue = value === 'cinema219' ? 'default' : value;
    try {
      if (L().PlayerPanel && L().PlayerPanel.listener) {
        L().PlayerPanel.listener.send('size', { size: coreValue });
      } else if (L().PlayerVideo) {
        L().PlayerVideo.size(coreValue);
      }
    } catch (e) {}
    try { L().Storage.set('player_size', value); } catch (e) {}
  }

  function closeSizeMenu(menu) {
    if (menu) menu.classList.remove('is-open');
  }

  function openSizeMenu(button) {
    var menu = button.querySelector('.mv-size-menu');
    if (!menu) return;
    var open = menu.classList.toggle('is-open');
    if (!open) return;
    var current = currentSize();
    var items = menu.querySelectorAll('.mv-size-menu__item');
    for (var i = 0; i < items.length; i++) {
      items[i].classList.toggle('is-selected', items[i].getAttribute('data-size') === current);
    }
  }

  function video() {
    try { return L().PlayerVideo.video(); }
    catch (e) { return document.querySelector('.player video'); }
  }

  function seek(delta) {
    var v = video();
    if (!v || !isFinite(v.duration)) return;
    v.currentTime = Math.max(0, Math.min(v.duration, v.currentTime + delta));
    try { L().PlayerPanel.listener.send('visible', { status: true }); } catch (e) {}
  }

  function bindTap(el, fn) {
    var lastAt = 0;
    function invoke(e) {
      var now = Date.now();
      if (now - lastAt < 280) return;
      lastAt = now;
      if (e && e.stopPropagation) e.stopPropagation();
      fn();
    }
    el.addEventListener('click', invoke);
    try { $(el).on('hover:enter', invoke); } catch (e) {}
  }

  function bindSideSpeedHold(player) {
    if (player.getAttribute('data-mv-speed-hold') === '1') return;
    player.setAttribute('data-mv-speed-hold', '1');
    var timer = 0;
    var reverseTimer = 0;
    var active = false;
    var side = '';
    var previousRate = 1;
    var wasPaused = false;
    var leftBadge = document.createElement('div');
    leftBadge.className = 'mv-speed-badge mv-speed-badge--left';
    leftBadge.textContent = '↶ 2×';
    var rightBadge = document.createElement('div');
    rightBadge.className = 'mv-speed-badge mv-speed-badge--right';
    rightBadge.textContent = '2× ↷';
    player.appendChild(leftBadge);
    player.appendChild(rightBadge);

    function clearHold() {
      if (timer) clearTimeout(timer);
      if (reverseTimer) clearInterval(reverseTimer);
      timer = 0;
      reverseTimer = 0;
      leftBadge.classList.remove('is-visible');
      rightBadge.classList.remove('is-visible');
      if (!active) { side = ''; return; }
      var v = video();
      if (v) {
        v.playbackRate = previousRate;
        if (wasPaused) { try { v.pause(); } catch (e) {} }
        else if (side === 'left') { try { v.play(); } catch (e) {} }
      }
      active = false;
      side = '';
    }

    function isInteractive(target) {
      return target && target.closest && target.closest('.selector,.button,.mv-btn,.player-panel__timeline,input,button');
    }

    player.addEventListener('touchstart', function (e) {
      if (!e.touches || e.touches.length !== 1 || isInteractive(e.target)) return;
      var rect = player.getBoundingClientRect();
      var x = e.touches[0].clientX - rect.left;
      if (x < rect.width * .32) side = 'left';
      else if (x > rect.width * .68) side = 'right';
      else return;
      var v = video();
      if (!v) { side = ''; return; }
      timer = setTimeout(function () {
        active = true;
        if (side === 'left') leftBadge.classList.add('is-visible');
        else rightBadge.classList.add('is-visible');
        try { L().PlayerPanel.listener.send('visible', { status: false }); } catch (err) {}
        previousRate = v.playbackRate || 1;
        wasPaused = v.paused;
        if (side === 'right') {
          v.playbackRate = 2;
          if (wasPaused) { try { v.play(); } catch (err) {} }
        } else {
          v.pause();
          reverseTimer = setInterval(function () {
            v.currentTime = Math.max(0, v.currentTime - .1);
          }, 50);
        }
      }, 320);
    }, { passive: false, capture: true });
    player.addEventListener('touchend', clearHold, { passive: true, capture: true });
    player.addEventListener('touchcancel', clearHold, { passive: true, capture: true });
    player.addEventListener('touchmove', function (e) {
      if (active && side && e.touches && e.touches.length === 1) {
        e.preventDefault();
        e.stopPropagation();
      }
    }, { passive: false, capture: true });
  }

  function topButton(icon, label, action) {
    var button = document.createElement('div');
    button.className = 'mv-btn selector';
    button.setAttribute('role', 'button');
    button.setAttribute('aria-label', label);
    button.setAttribute('title', label);
    button.innerHTML = icon;
    bindTap(button, action);
    return button;
  }

  function build() {
    var panel = document.querySelector('.player-panel');
    var player = document.querySelector('.player');
    if (!panel || !player || player.getAttribute('data-mv-ui') === '1') return;
    player.setAttribute('data-mv-ui', '1');
    bindSideSpeedHold(player);
    var cinema = currentSize() === 'cinema219';
    player.classList.toggle('mv-size-21-9', cinema);
    if (document.body) document.body.classList.toggle('lampa-player-cinema-fill', cinema);

    var center = panel.querySelector('.player-panel__center');
    var pp = center && center.querySelector('.player-panel__playpause');
    if (center && pp) {
      var back = document.createElement('div');
      back.className = 'mv-skip selector';
      back.setAttribute('role', 'button');
      back.setAttribute('aria-label', 'Назад на 10 секунд');
      back.innerHTML = ICON_REW;
      var fwd = document.createElement('div');
      fwd.className = 'mv-skip selector';
      fwd.setAttribute('role', 'button');
      fwd.setAttribute('aria-label', 'Вперед на 10 секунд');
      fwd.innerHTML = ICON_FWD;
      center.insertBefore(back, pp);
      center.appendChild(fwd);
      bindTap(back, function () { seek(-STEP); });
      bindTap(fwd, function () { seek(STEP); });
    }

    var top = document.createElement('div');
    top.className = 'mv-top';
    top.appendChild(topButton(ICON_CLOSE, 'Закрити плеєр', function () {
      try { L().Player.close(); } catch (e) {}
    }));
    top.appendChild(topButton(ICON_PIP, 'Картинка в картинці', function () {
      try {
        if (L().PlayerPanel && L().PlayerPanel.listener) L().PlayerPanel.listener.send('pip', {});
      } catch (e) {
        var pip = document.querySelector('.player-panel__pip');
        if (pip) pip.click();
      }
    }));
    var sizeButton = topButton(ICON_SIZE, 'Розмір відео', function () { openSizeMenu(sizeButton); });
    sizeButton.classList.add('mv-size-button');
    var sizeMenu = document.createElement('div');
    sizeMenu.className = 'mv-size-menu';
    sizeMenu.setAttribute('role', 'menu');
    for (var i = 0; i < SIZE_MODES.length; i++) {
      var mode = SIZE_MODES[i];
      var item = document.createElement('button');
      item.type = 'button';
      item.className = 'mv-size-menu__item' + (mode.cinema ? ' mv-size-menu__item--cinema' : '');
      item.setAttribute('data-size', mode.value);
      item.setAttribute('role', 'menuitemradio');
      item.innerHTML = '<span class="mv-size-menu__title">' + mode.label + '</span><span class="mv-size-menu__description">' + mode.description + '</span>';
      (function (value) {
        bindTap(item, function () {
          setVideoSize(value);
          setSizeButtonLabel(sizeButton, value);
          closeSizeMenu(sizeMenu);
        });
      })(mode.value);
      sizeMenu.appendChild(item);
    }
    sizeButton.appendChild(sizeMenu);
    setSizeButtonLabel(sizeButton, currentSize());
    top.appendChild(sizeButton);
    document.addEventListener('click', function (e) {
      if (!sizeButton.contains(e.target)) closeSizeMenu(sizeMenu);
    });
    player.appendChild(top);

    var tracksButton = panel.querySelector('.player-panel__tracks');
    var qualityButton = panel.querySelector('.player-panel__quality');
    if (tracksButton && qualityButton && !panel.querySelector('.mv-quality-button')) {
      var qualityCapsule = document.createElement('div');
      qualityCapsule.className = 'mv-quality-capsule';
      var customQuality = document.createElement('div');
      customQuality.className = 'mv-quality-button button selector';
      customQuality.setAttribute('role', 'button');
      customQuality.setAttribute('aria-label', 'Якість відео');
      customQuality.setAttribute('title', 'Якість відео');
      customQuality.textContent = qualityButton.textContent || 'HD';
      bindTap(customQuality, function () {
        try { $(qualityButton).trigger('hover:enter'); }
        catch (e) { qualityButton.click(); }
      });
      var muteButton = document.createElement('div');
      muteButton.className = 'mv-mute-button selector';
      muteButton.setAttribute('role', 'button');
      muteButton.setAttribute('aria-label', 'Увімкнути звук');
      muteButton.setAttribute('title', 'Увімкнути звук');
      muteButton.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10v4h3l4 3V7l-4 3H4z"/><path d="M15 9.5c1.8 1.4 1.8 3.6 0 5"/><path class="mv-mute-line" d="M16 8l5 8"/></svg>';
      function syncMute() {
        var currentVideo = video();
        var muted = !!(currentVideo && currentVideo.muted);
        muteButton.classList.toggle('is-muted', muted);
        muteButton.setAttribute('aria-label', muted ? 'Увімкнути звук' : 'Вимкнути звук');
        muteButton.setAttribute('title', muted ? 'Увімкнути звук' : 'Вимкнути звук');
      }
      bindTap(muteButton, function () {
        var currentVideo = video();
        if (!currentVideo) return;
        currentVideo.muted = !currentVideo.muted;
        syncMute();
      });
      qualityCapsule.appendChild(customQuality);
      var tracksGroup = tracksButton.parentNode;
      var controlsRight = tracksButton.closest ? tracksButton.closest('.player-panel__right') : null;
      (controlsRight || tracksGroup).insertBefore(qualityCapsule, tracksGroup);
      (controlsRight || tracksGroup).insertBefore(muteButton, tracksGroup);
      syncMute();
      try {
        L().PlayerPanel.listener.follow('quality', function () {
          customQuality.textContent = qualityButton.textContent || 'HD';
          setTimeout(syncMute, 0);
        });
      } catch (e) {}
    }

    var clock = document.createElement('div');
    clock.className = 'mv-clock';
    clock.setAttribute('role', 'timer');
    clock.setAttribute('aria-label', 'Поточний час');
    player.appendChild(clock);
    startClock(clock);
  }

  function tick() { try { build(); } catch (e) {} }

  function start() {
    addStyle();
    try { L().Player.listener.follow('start', function () { setTimeout(tick, 0); setTimeout(tick, 400); }); } catch (e) {}
    try { L().Player.listener.follow('destroy', stopClock); } catch (e) {}
    tick();
  }

  if (L() && L().Player && L().Player.listener && document.head) start();
  else {
    var t = setInterval(function () {
      if (L() && L().Player && L().Player.listener && document.head) { clearInterval(t); start(); }
    }, 300);
    setTimeout(function () { clearInterval(t); }, 30000);
  }
})();


/* ===== movily-shell ===== */
/* Movily shell: the header, the navigation, «Мої списки» and the CUB sign-in window, exactly as in the
   Movily mock-up, wired to the real Lampa:
   - every navigation pill triggers Lampa's own menu item (same as the left menu), the search field opens
     Lampa's search, the gear opens Lampa's settings;
   - «Вхід» uses the same CUB device code API as Lampa and stores it the same way (account / account_email),
     «Вийти» is Lampa.Account.logoff;
   - «Мої списки» opens Lampa's own bookmarks / history screen; the chips filter its cards.
   The mock-up's markup and CSS live in a Shadow DOM, so they stay word for word and never clash with
   Lampa's styles. The switch is Settings > Interface > «Шапка Movily» (on by default). */
(function () {
  'use strict';
  if (window.__movily_shell) return;
  window.__movily_shell = true;

  var KEY = 'movily_shell';
  var LOGO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAKAAAACgCAYAAACLz2ctAAAY0UlEQVR42u2debRdVX3HP+e895JHEpIwJCQ0EAkggQYBQ5AhJAyColCoCtpaZKFUl6KsagetVm1rV6muWqQWXGXV0tq5lkFQAcFCIcxDBDEMghCQySQQSIAM757bP/b+cX45OffeM+1zzr337LXueu8l95679+/33b95/7ZH/w0PGAEC+5IxA9gLOATYCVgMzLPv9ewrAF4HngBWAb8E7gGeBbaoZ40A7cjzm+GImf00Vx9oqX/bBzgGOA44DJgDTE353HUWiDcBP7Y/N9j/8+3PBohDPkbU75OB9wLfAzZaSaVfgQVpklcQ8/lngAutJNXf7zVsGL7hKyk0BTjXqk4NmAn76gSoXi8BrDxH/r0FXAYc0WEjNGOIpN5ZwM8i4JjICLherxawNQLQbwGz1aZopOGA26Ui9d4MXB6Rdi0HoOv00iB/EjgzIp2bMcBO0e8Aa5RUKhN40ZeWiN8GpjUqeTDtPYBJwDc7ML/KV0vZiPcCi+x8RxvWDQ74xoGrYtRfnV6yIZ4HljWScLDA933L3C01BF4UhAHwEnBkIwn73+GYAlxbM5Xb67XJ/lyvJGEDwj4Dn6iu7/SJ5IuzC9vAiw0I+zfOd26fSb64UI1IwqUNCPvL7jsIeI3sWYy6ScKXgKMaEPaH3bcDsDLCwPYAgPBFTHFE4x3XXPX+QUSFDcJL1rIBOLqRhPVUvR6mTm/dAKjeXuq4AWFNpd8/DKD066SOG8ekZo7H3jbcEgyg9ItTx68AyxsQdgdFWc4HmIqSMQu+QS5rkmMDOwJXWnU80YCwOs8XYCam/H1QPN806ng9TbC6ctvv5CEDX6OOa6SCNQDbQ7gBtTpe1qjj8tXvFMLzHMMmAaPq+GWajEnpUvagIfF+09iEQ6+O/RK/49gh8X6T0CPAHKS/CnOueWjVcRkAlEPdyxplsB0Ip1ubcGljE7q1/6ZiDnwPs/3XyyZcHokYNKPA8MtxhGdsG+A1NmFpKliaAp1g/241e7KrTXglTcbEiQq+ncEuPmiqaGoMvj0x9XGNCm7UcakqWOy/QzGdBFo0PVWS8KNl1fH3rO080OrYJQAl3XZK5O9m9N64YhNe1oRo8qnfScDDTfgllzpeR9girgFhSsm6CNjc2H+5q2hexmRMBg6EvuPnLrNSsLH/8qljyZgMXBWNKwBK+u34BkOFxgmvauKEye2/aZimjo3916jj0tWGqF85dtnYf8XnjgeivN9lGGapims19l+x6ni6jRMu73d17AKAUu+3NKKSXdma0r5Xd8vXB94HFYQzgasZ8nrCTvbfXGCtw/BLmu6p0esXBlEd9+3h91EHu7MFvBXYxRLIK1ji+crOfBrT4Gg9pgvBBOaarqnAAcACwobishlGBkwSijo+GVP0MWrpMNQOyF9SfPWLftZ3MSVes7vMZQfMVV4fBX4UkRzBAErCFxnyKhpP/byj4PCLNK9chTlbEpUEI5FXnG27DHMXXHsAQ0O6imZoQzTC9HmWEEXZfwK+a4CdI6DzemyIuPedp+Y3QROiGZghiz29QAkj4LtaqfesNpyWjAcCjw0wCF8ZRhDKQi+hmJ7PAoybrFPhFRQ2knnuDfx8gEG4jiE6/O4p1fhAARJQPrsa2MNBzFKk6HzgkQG2CdcwJKVcuvvBRE77L7DP2AKcmFPtJgHhfpiOXUGNQKgD6zrA3jTJ7KLWPOBT5L/vQwD8Nw7BF1XHb88Q4C76FSQAWiuluTChQDjQ6lgk4OU5bSoh/sPW4y3jbl5hyJcrtAej3/kQ5uaoi4GLMFeYPZwxhKQdk4E86KS7Xz2dU/2Kujm5BOkXDdeMAndWYA8K+DZjbow6DpjcIbD+HuCGDDTWIZqBixMKSI7OyTxhxOUOnI6kEnwR5g64MrIl2ua8Djgkhq76pcf5GbI6A9upVYjzhRwqTJixAXNLetkA1Ou4sARVrMH3OQWEkS4Bds++T+b5hxnmqYtaByZtJ0C5IQfjynQ8uq3DwxRRrMFdIW2g1nuOAlfSNXsKNH+bgea6A0PfS0JfxdM25nA8AuBXlvllOB69pOB5DqWgPPOTkQhCFrt1BLgnh2PS93fbCcPypN+EIX9cA0JIM6XpwBMOHBJZ61dygC9K+yXAqxlCSPqWz771joUIF9jFb80o/VbbsEtR6bYi1vQnBUtBec4VJCumSBNCuijjXLVjclQ/g/CujNJCCPbZihyPbmbFXhTXVEmk08/VRvMKmquHKbzdkNFu1bnjI/sJhMKo/awKyBKbCmzscJcCmVLk2q4oSArK512kFn2lhbLOVduEfZO2EyKenXHh8v4/rdDz7bY2DzitADtQ1vlVR4yVuS7EXP6dVVprEPZFsFoAcynpy68CZXvMq5n0Q81lB+AXOUCoU4vjDj18ryCJ3TfesWbQQxkYJGC9uIbSL87BysJUifdtxX0DcpGCp1BcKdz6Ogerxe44lPSVL4FizqIcjHEdL5Q5HUO2Ui0B7EUlbDLRIFMoph2erqKpZbBaiPmpDNJBpN9lNZZ+USn/WEqmioO1BphTUnhJ6PhViqlIr3WIRoh5FdlTQUtJl4KKAuMwGzAug6kXpmSqrPG8EjeZfMfblJYJCgRhbbxjAcAM4KmUkkHiYbfnUKGibu4jLDf3HTLVA96ZQg2L9HsU0xuxrNSipwDyIMVlcXScsBbqOM/lM9Ek/GhGyXugfc7pjiWMMHVHq06TrFcYdkoFJobQ8+tky0z1xWm7MfvzS6QrvxfGPUd4vtfL8N0e8Ef2ed8sgRjRau+tCTbYtRXZt9pxKrovT23OmAhobkpp/8n7/i6H2pTvvs4+6w7yJfTTbLjP9JAqoqK3EhaXjlTAGymmWE3xxRQahJWcthNGzyEsvwpSSMCtwOKMXqG8f3dMQaUUVu6eUZqm/d6DEm6wf6nYuxdAfBc3JWUTKlhdehWNfNFpGcISbeDeHEa5MPQ9EUKcVJIdONOaD3GbTjzO1zApsSqreoQOH8FdTWNhbUDSEkkaPkpSPUj5uX8nbLGWdSxXthjAwY4lYNsydT2m+DNu3dKU81IbCPZT0MbFfAFus/a5T/GNOnVruFIbp0s5+KoUElCkxUZMu7QswPfUd8vJNbl/5ArHoRi9u78UI1VE+r0CvIl61DR6DsIx3dTxK5RQwKBDIJtSBDol9ndNAc7HLEzpvl78T4k/xuhCrX0wBoDy+99XbPvFzfdfKSYrklQdO80dy6I+kdH7PSfH5OS7j1eAloVvsnaXSykoz93f2nla8gVKutdB+mkafxz3J/xyVdFkIdbyiK2R1H76QUq7MU4Cvpnw9iCxQyZbYLi2AwGetURGgdCzkuYx+3uQck0uhsxhpdrALhu268bp309jE/opiNXC9FtekuKzsjNWWA8yq3Eunzmkw78vLsmu2mjtXwGgbyXwBRkAVUYH/8etyVLGiIIw0RUSfoqHSyxsD0X8pM7DNTnVkzBrzw5SZL5jpsp6W5hzHVjiejbe9khK6Qduc8QimddYGzmr5snjHV+OKYyY6GYXp5GAAIdbRAcJmTZibaarlcrKInkEALtG5iM/D8WUTQW4T/w/oGyczcBfZ3jGOKZsarJjMHgKgGUNAeHOmAsW97Mb18/7UKwkS2rU6va6ebxDAdRumIoMHdrRqaG5jm0rmf9hav3/k3JtUl1zrA1dzHI4Z1F9Hy7JEenE/5+Qs9OZTr89T/L0myz44zldc1/Zee2Y7xcQHu84DCLzWIg5BRhYjZCmplGe8R92zgc49N7lmUdhAtJV3NknILwkzzqFuCdGwg9Jyu43WRGch8i9yr8E6L/rGICyEadbw/76jHb0foRneN/lMG4m893Zeu9VXRouIPytOP6kAcUy5dn2EqVyQ9I9mMLMtAZ6HCFn9TCmDyghvIEFzwZMlXSa03zyvo/ZaIJnPUbXY6PyhKu4O09SgV+zPNzGTvcTEE0MyKUpQCsguV45I3l38p4dANhWMUKX3p58z2RMHeKPlAmQZA0B5hqxD6hn/bpDYAjdt2CKQKoEYAtz/PYr0QiKn5D5c0me9NeAu7mAhctnd+3w/bKGfa136doT3gR8wzI2rRT4oKXl1hLjlwDPUO2Q5MFZmKTBGwUpSQF4OOYMSEBy9fuU2nlBAQCc0WOOe1lHqQw1nNaelUsSP9HBU3U9HiiJLr1CaePA57VASgrAI1MASR5+nw015C0Hks/u1IGI+jDO3JIIHaTc/XJGZH+rjkbUmsZKkNpPKtVX1R3K8t1nWHs9AEb8HuCTVMrxGXb+bRSbnO9msIsddmDFO73TBvIxZ6ijm2Z3K9ldZnDA3N38asV0EDt4EqozbC8Agmn9lYaxvrWPbiF79iNO2uzWZQ7ynnk1A6DYPkswuVFRxSINduli2xYpqZ+1JlFVjkgUU6fZSMCE34N4AO+wBJtIQCRRJc9iiiGLXPDUBDbZPhGJWJfxMQVGPcYIDz25ZPoWTBKhagDKxtsLe6jJT7B7Ds8g8u+18SevwAW3Euysg8kXcyya8S1rl54W2dR6TClJ6jxfk80owfBjuwFQiDcVk4HoRLxO4ycZvcVOxJtMssT9dOVZVq2GZe1nWmcjGsCXjbmH4/kK3x4uICJR1IbwrEky5vcg3sHA7BRemnzujoInPUOpYK8LUGcSBqy9Guz0EcIUlNdBW8wqab4v1UQCyjr3Bnb2e7zp7SQvIpX433q2LdosYrLjPWwlUbtTCXPPVQJQQi/H2U0cdxKwrZy8MkJGT2XQZK4A2LYbb4nfw5k4MQUzZaGPWiekSFtsNAHhgki4pg6e8IcSqL2ZJYSBAF6IOAJVDglNzfc7qNHAhj3SHPaRRa0syP6LeotJswYLKvb2JPe5APgNeufCJ0oC4Grg9ZpFB+b4XdTe2zClPGmj9Pc6kEBjCSSgfN9ba2LjnGqdol70Gy9pXptrEh3Q44BuAFyawmtqWwnVonP3gLxSJalEnVUT5+NDPTaiF1HBZYCjbvHRmX4MUSTgfEwGVbre2oBFq8AkdXfy/9MIz62UbQfqsv2DSXZ4a1pJJsPrVFsXGEsvvwMT903pTcrufRBzCKloxo+RvHBiT0zoqAoiSxXwuSkkzo6RKIKrsQXTvaBWoxMAF1vCJJUiwuxVSh0XAQBPSZakzJlB58oZ17QMMAUGJydwPnQT9DLKsgLCgoS6SMCgk1TR5y/SAGV1hQv0lP01uSIAYsE3g2RHFyDsI+1SKnsledypbVI/wkDpfnA06Uqp5H03OzKoR2LA3m3sUQUxLR0+nNJ2nkx5weG6AfBBP4ax8zFpkrQSRM7nujTu2wnmAKbaokwJKJmPwzClV0mcD33bwKQStAOERwHqMp7wY6TYESqkktT+8zDnDlx5WWkl6k4VEfQMwkB00jFeggRsZ4holLEh1voxkzwxIzh+gUl4e1Rn5Mr37lIyMVvWmTg1xmRIOucy6DK1BuDTNQP3+REi7ojJgGRRXy873GVp5zKzAufjFEz6rYr4Y1LajVfgnHXaDE9pFaz776XpfqXHaoeTnpxQWuhuAC6coW4EfX/NQhxxNJxZg3kIfe4CNvuRXXySkoZpx8MOJz0lJaB2UO93udsl9jcfOKFmdlYcDV1faZFGIt+qiSWMXZbR+3UtAYMMxC7zfrZ3W/OlRb3Urx6jNdgcolk3YDpLvNEyK8Ac6j4qwy4uI8g5O+HGyJI5yQM+KTQ9uwaSpRdN9qS8yptOQzqZ3YSpGfV95bEdaSVHGrUl6Sa5TdGVDfSWlO8fKWG3S2HnIYS3KNVR/erutn7FUloE3rflb02wZTkM902YLgiuxsKU7x8rEQxn2e/LU+rk2nHxCAt1q6oJFMF2P6ZpqYdNxUn3g5NyGNGbMVUwLiY9ibDlRtLhOr8qjtoMTPA5j/Ph47ZVrxyDPLBiJ0nif+cr06Utk9mLsNF3FvHcUjZgUbtZVNwCYBHp2ry5NrhlHr+JObowkeP7xggbL3kONoo0DV9SoZ0qRSL3Y262eiNbpNNvk3OELeSaUhe2y0l28q2Un3VJaGkwdG4BTPVxlwsWOiyxWqQqO1WE0mcwdYnbNag8Maf0ajvauaMpPUzdRnfcIVNl0y4mfwNOn7Ao1XPE/FMrtP/kmoZ/A/43TphMw9x9keVSO7EvXqDYA9bC0PeT/k5i+X2RI5tH5nYx+bvPy3zfFXl2UZvYwxRmPE01PaJb9jtfwIT5tivx8639lzdCPkZxRaBSzDCV8HbKdorPypjpQKqI7TIXOL0AgAeO5yp39M2rIPzSVt/5aUxvmu2aHPjWPkgb/4uOcYppsiNXHgTAXxA2MvRTLhzclGQJfc7BtFXLy1RhxuyCASiMnmPtrjblOx8tK5i+iLknejTOjveV9Mtjq40XIEXljtsJTC/l3yPbDTuBMi2KZKqsdQz47QKlPQXH6Dwl/S60IMx7SXgWu28U+GcrSLo6kVeS71JjuQfifTnsGH3Zy/swge1WRptFbLIvku4SmbR2aRGXQMtcbygI0D7hAacvUM0NSVvsz/9KGpFYkZOgssCvZQSgPhH2yQ4ORZb5FHmTugDZxxy8L4qxssa11q7M2tLYi9Dx8xWAL1Df99+E/Xx6bqq7CwLgXSkZrvO1uwDfIflNTEmY+qQNb3gFSBZh7lkFSr/oVWPSN3kSyYouJI+vN/xczM3t7RwaJA8G2sC3CDuZJcLC/QUQVQLRi2OkWpwk0QQ+MxIGCgpk6sk95pNEsggx97eSqmjGyvMeVc6IzDnuFadhfg34fcJu+K0KpN56tYlSbfqVBUxaJnFjBwLGVaccB/ywwy4qYkcGmLIfLS3IKFkOchxLk2fegbmRoFdueBKmvOoMTGXJOkd07DbfrervuwgrllJloTz74SUFeEry+f+0rv9zMe+Zi+k581HC3jOBo4CxpMsusPOhh40VdxB/N0yD8c+qUJUrb1KHSh60mknueZtkA/2TMNXe+2GOT0yKrNd1ClI2imzOFzD3JX9DZTxaaVXMLZhOWEUQV56xFvgB5oaejZhzxkswd6PNjjB8xDHBfOvp/zlh78Juduk8TI3facA7Ca+HKCOUEaRUX4Gioas0nrw0uJ+3IZYL2LbxZeowkmc9ltMLJHCv57RyhGvyzGfCerAPYUrH1tr/n4XJukyzam0hYW62LMnSCVjCo3ZMuMXD3d0iQYcQ1iMWeP+ogDeiJGMm725VwQvwI3ZNnH1V5pD02Sjmyokk10601Ger6KnsU17gWPNqNPLdW4DHMbeeXoU5SLRJYadFzp6Do8AvHSzKo/pm2FHV2o7YeZ5igPbc6jZ3l2qVGIfraeB268D9H/AY294MOqK839xjFHOnxxbc9yepengUe3ddPwNOq+5fAT+zEYkV9vcNMRtY1HOraKbsiLnZch/Kzxk2ww3gdHQhKs23Aj+1zueNFnTrOgAuCt7Cx6hF+73WU203/Otb0EUBp6XW48CdmBtMb2T7JgJexJkorZe0ZAh+SNhaohn9o1YD5TRoSfcsJqh9G6Zn4yq2v65VA7RNRb0DxRbYFZMK2olqaseakSw80lbeqh7rLeButz/vIwwzla5Ws3irLUzR4AdUyKIZ9VGr0TjkZivVVtgQyX2Y/ozRUI5XN8DFAVCKQN8BXNs4IrXwVuMC349h4nArbHjkcbbNPOjPBPSJPe+pyQfWZjiCMI/ajHIAFxcees6GRH5sQXcn2x99HWX7+GZfDd3Mp9VIwdLsuLjwyCsWcDfb193Amhg7zovYg309vIgID4DrMOeEGylYnB0X5zhstoC706rUuzFtjul3tZoXgIcQ3vfmKuE9TOERPR7HlL9db4H3CNvH3EYGGXC9hiz+fKo50NJvL0lNTRBf0PsicA3wZ8ChhCf1ojQfofyKm9pJQC3xRjFtFI5qVHFHxyHOjnvdhkdusB7rHR3sOOoeHqkKgFoVvwlTqDCd+jZfrNqOa2PSWius43AX4W2hmsYjg+Q4uAag9orfiylYHSZ7UAMuzo57yjoMN1pb+QG2vYlch1SCBnDZh+z2syn/mF8VdtzWDjbvWkws7nOYYtYZPey4ZjgA4TkRZg0C6CbY9mSX7vRwK/B1zLmQ3TuYKUPrOFQJwlafescCuIkOUnw18E/ARzB1kZ0AN9IArtrwzEmYpLdIioD6q9U4if0MJuD+acztAKMdNl6jVmsIwn0x1bTtmknDlpJycfG4W2w87gRM+Vnc+kYbtdofIJyKOWf7eoT5VdlxUUn8GqbK+0Jrxy3ooFYTN9BpRn2GVklvAS5n+5YNrtpXtLo8/yHgUmurLiQ+eN7YcQMUP9QMfjcmvxntzzKRI3wTJFCrVwBfxqS5xnuERxrQDag01BJxOXCJjZ11AlSSVxxgX8UEgP8K0/VqpwZwgyHJirINddR/DqbL03JM8HZf0l+b8DLmkPQtmMqRWzFVwXEboElzDTkAo06KLjGaamNrB1nvcyHmCOgObHs38SZMn8BHbZhkpQXgphjVH9f6oxl9OP4fkb/z5LdeMRkAAAAASUVORK5CYII=';
  var CSS = "\n:host{color-scheme:dark;--bg:#0f0f0f;--fg:#fff;--muted:#aaa;--chip:#272727;--chip-active:#fff;--chip-active-fg:#0f0f0f;--logo-bg:#fff;--logo-fg:#0f0f0f;\nbox-sizing:border-box;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}\n*{box-sizing:border-box}\n\nheader{position:relative;background:transparent;-webkit-backdrop-filter:none;backdrop-filter:none;z-index:5}\n.top{display:flex;align-items:center;justify-content:space-between;padding:7px 15px 1px}\n.brand{display:flex;align-items:center;gap:7px;font-weight:700;font-size:21px;letter-spacing:-.04em}\n.logo{width:26px;height:26px;background:var(--fg);-webkit-mask:url(data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAKAAAACgCAYAAACLz2ctAAAY0UlEQVR42u2debRdVX3HP+e895JHEpIwJCQ0EAkggQYBQ5AhJAyColCoCtpaZKFUl6KsagetVm1rV6muWqQWXGXV0tq5lkFQAcFCIcxDBDEMghCQySQQSIAM757bP/b+cX45OffeM+1zzr337LXueu8l95679+/33b95/7ZH/w0PGAEC+5IxA9gLOATYCVgMzLPv9ewrAF4HngBWAb8E7gGeBbaoZ40A7cjzm+GImf00Vx9oqX/bBzgGOA44DJgDTE353HUWiDcBP7Y/N9j/8+3PBohDPkbU75OB9wLfAzZaSaVfgQVpklcQ8/lngAutJNXf7zVsGL7hKyk0BTjXqk4NmAn76gSoXi8BrDxH/r0FXAYc0WEjNGOIpN5ZwM8i4JjICLherxawNQLQbwGz1aZopOGA26Ui9d4MXB6Rdi0HoOv00iB/EjgzIp2bMcBO0e8Aa5RUKhN40ZeWiN8GpjUqeTDtPYBJwDc7ML/KV0vZiPcCi+x8RxvWDQ74xoGrYtRfnV6yIZ4HljWScLDA933L3C01BF4UhAHwEnBkIwn73+GYAlxbM5Xb67XJ/lyvJGEDwj4Dn6iu7/SJ5IuzC9vAiw0I+zfOd26fSb64UI1IwqUNCPvL7jsIeI3sWYy6ScKXgKMaEPaH3bcDsDLCwPYAgPBFTHFE4x3XXPX+QUSFDcJL1rIBOLqRhPVUvR6mTm/dAKjeXuq4AWFNpd8/DKD066SOG8ekZo7H3jbcEgyg9ItTx68AyxsQdgdFWc4HmIqSMQu+QS5rkmMDOwJXWnU80YCwOs8XYCam/H1QPN806ng9TbC6ctvv5CEDX6OOa6SCNQDbQ7gBtTpe1qjj8tXvFMLzHMMmAaPq+GWajEnpUvagIfF+09iEQ6+O/RK/49gh8X6T0CPAHKS/CnOueWjVcRkAlEPdyxplsB0Ip1ubcGljE7q1/6ZiDnwPs/3XyyZcHokYNKPA8MtxhGdsG+A1NmFpKliaAp1g/241e7KrTXglTcbEiQq+ncEuPmiqaGoMvj0x9XGNCm7UcakqWOy/QzGdBFo0PVWS8KNl1fH3rO080OrYJQAl3XZK5O9m9N64YhNe1oRo8qnfScDDTfgllzpeR9girgFhSsm6CNjc2H+5q2hexmRMBg6EvuPnLrNSsLH/8qljyZgMXBWNKwBK+u34BkOFxgmvauKEye2/aZimjo3916jj0tWGqF85dtnYf8XnjgeivN9lGGapims19l+x6ni6jRMu73d17AKAUu+3NKKSXdma0r5Xd8vXB94HFYQzgasZ8nrCTvbfXGCtw/BLmu6p0esXBlEd9+3h91EHu7MFvBXYxRLIK1ji+crOfBrT4Gg9pgvBBOaarqnAAcACwobishlGBkwSijo+GVP0MWrpMNQOyF9SfPWLftZ3MSVes7vMZQfMVV4fBX4UkRzBAErCFxnyKhpP/byj4PCLNK9chTlbEpUEI5FXnG27DHMXXHsAQ0O6imZoQzTC9HmWEEXZfwK+a4CdI6DzemyIuPedp+Y3QROiGZghiz29QAkj4LtaqfesNpyWjAcCjw0wCF8ZRhDKQi+hmJ7PAoybrFPhFRQ2knnuDfx8gEG4jiE6/O4p1fhAARJQPrsa2MNBzFKk6HzgkQG2CdcwJKVcuvvBRE77L7DP2AKcmFPtJgHhfpiOXUGNQKgD6zrA3jTJ7KLWPOBT5L/vQwD8Nw7BF1XHb88Q4C76FSQAWiuluTChQDjQ6lgk4OU5bSoh/sPW4y3jbl5hyJcrtAej3/kQ5uaoi4GLMFeYPZwxhKQdk4E86KS7Xz2dU/2Kujm5BOkXDdeMAndWYA8K+DZjbow6DpjcIbD+HuCGDDTWIZqBixMKSI7OyTxhxOUOnI6kEnwR5g64MrIl2ua8Djgkhq76pcf5GbI6A9upVYjzhRwqTJixAXNLetkA1Ou4sARVrMH3OQWEkS4Bds++T+b5hxnmqYtaByZtJ0C5IQfjynQ8uq3DwxRRrMFdIW2g1nuOAlfSNXsKNH+bgea6A0PfS0JfxdM25nA8AuBXlvllOB69pOB5DqWgPPOTkQhCFrt1BLgnh2PS93fbCcPypN+EIX9cA0JIM6XpwBMOHBJZ61dygC9K+yXAqxlCSPqWz771joUIF9jFb80o/VbbsEtR6bYi1vQnBUtBec4VJCumSBNCuijjXLVjclQ/g/CujNJCCPbZihyPbmbFXhTXVEmk08/VRvMKmquHKbzdkNFu1bnjI/sJhMKo/awKyBKbCmzscJcCmVLk2q4oSArK512kFn2lhbLOVduEfZO2EyKenXHh8v4/rdDz7bY2DzitADtQ1vlVR4yVuS7EXP6dVVprEPZFsFoAcynpy68CZXvMq5n0Q81lB+AXOUCoU4vjDj18ryCJ3TfesWbQQxkYJGC9uIbSL87BysJUifdtxX0DcpGCp1BcKdz6Ogerxe44lPSVL4FizqIcjHEdL5Q5HUO2Ui0B7EUlbDLRIFMoph2erqKpZbBaiPmpDNJBpN9lNZZ+USn/WEqmioO1BphTUnhJ6PhViqlIr3WIRoh5FdlTQUtJl4KKAuMwGzAug6kXpmSqrPG8EjeZfMfblJYJCgRhbbxjAcAM4KmUkkHiYbfnUKGibu4jLDf3HTLVA96ZQg2L9HsU0xuxrNSipwDyIMVlcXScsBbqOM/lM9Ek/GhGyXugfc7pjiWMMHVHq06TrFcYdkoFJobQ8+tky0z1xWm7MfvzS6QrvxfGPUd4vtfL8N0e8Ef2ed8sgRjRau+tCTbYtRXZt9pxKrovT23OmAhobkpp/8n7/i6H2pTvvs4+6w7yJfTTbLjP9JAqoqK3EhaXjlTAGymmWE3xxRQahJWcthNGzyEsvwpSSMCtwOKMXqG8f3dMQaUUVu6eUZqm/d6DEm6wf6nYuxdAfBc3JWUTKlhdehWNfNFpGcISbeDeHEa5MPQ9EUKcVJIdONOaD3GbTjzO1zApsSqreoQOH8FdTWNhbUDSEkkaPkpSPUj5uX8nbLGWdSxXthjAwY4lYNsydT2m+DNu3dKU81IbCPZT0MbFfAFus/a5T/GNOnVruFIbp0s5+KoUElCkxUZMu7QswPfUd8vJNbl/5ArHoRi9u78UI1VE+r0CvIl61DR6DsIx3dTxK5RQwKBDIJtSBDol9ndNAc7HLEzpvl78T4k/xuhCrX0wBoDy+99XbPvFzfdfKSYrklQdO80dy6I+kdH7PSfH5OS7j1eAloVvsnaXSykoz93f2nla8gVKutdB+mkafxz3J/xyVdFkIdbyiK2R1H76QUq7MU4Cvpnw9iCxQyZbYLi2AwGetURGgdCzkuYx+3uQck0uhsxhpdrALhu268bp309jE/opiNXC9FtekuKzsjNWWA8yq3Eunzmkw78vLsmu2mjtXwGgbyXwBRkAVUYH/8etyVLGiIIw0RUSfoqHSyxsD0X8pM7DNTnVkzBrzw5SZL5jpsp6W5hzHVjiejbe9khK6Qduc8QimddYGzmr5snjHV+OKYyY6GYXp5GAAIdbRAcJmTZibaarlcrKInkEALtG5iM/D8WUTQW4T/w/oGyczcBfZ3jGOKZsarJjMHgKgGUNAeHOmAsW97Mb18/7UKwkS2rU6va6ebxDAdRumIoMHdrRqaG5jm0rmf9hav3/k3JtUl1zrA1dzHI4Z1F9Hy7JEenE/5+Qs9OZTr89T/L0myz44zldc1/Zee2Y7xcQHu84DCLzWIg5BRhYjZCmplGe8R92zgc49N7lmUdhAtJV3NknILwkzzqFuCdGwg9Jyu43WRGch8i9yr8E6L/rGICyEadbw/76jHb0foRneN/lMG4m893Zeu9VXRouIPytOP6kAcUy5dn2EqVyQ9I9mMLMtAZ6HCFn9TCmDyghvIEFzwZMlXSa03zyvo/ZaIJnPUbXY6PyhKu4O09SgV+zPNzGTvcTEE0MyKUpQCsguV45I3l38p4dANhWMUKX3p58z2RMHeKPlAmQZA0B5hqxD6hn/bpDYAjdt2CKQKoEYAtz/PYr0QiKn5D5c0me9NeAu7mAhctnd+3w/bKGfa136doT3gR8wzI2rRT4oKXl1hLjlwDPUO2Q5MFZmKTBGwUpSQF4OOYMSEBy9fuU2nlBAQCc0WOOe1lHqQw1nNaelUsSP9HBU3U9HiiJLr1CaePA57VASgrAI1MASR5+nw015C0Hks/u1IGI+jDO3JIIHaTc/XJGZH+rjkbUmsZKkNpPKtVX1R3K8t1nWHs9AEb8HuCTVMrxGXb+bRSbnO9msIsddmDFO73TBvIxZ6ijm2Z3K9ldZnDA3N38asV0EDt4EqozbC8Agmn9lYaxvrWPbiF79iNO2uzWZQ7ynnk1A6DYPkswuVFRxSINduli2xYpqZ+1JlFVjkgUU6fZSMCE34N4AO+wBJtIQCRRJc9iiiGLXPDUBDbZPhGJWJfxMQVGPcYIDz25ZPoWTBKhagDKxtsLe6jJT7B7Ds8g8u+18SevwAW3Euysg8kXcyya8S1rl54W2dR6TClJ6jxfk80owfBjuwFQiDcVk4HoRLxO4ycZvcVOxJtMssT9dOVZVq2GZe1nWmcjGsCXjbmH4/kK3x4uICJR1IbwrEky5vcg3sHA7BRemnzujoInPUOpYK8LUGcSBqy9Guz0EcIUlNdBW8wqab4v1UQCyjr3Bnb2e7zp7SQvIpX433q2LdosYrLjPWwlUbtTCXPPVQJQQi/H2U0cdxKwrZy8MkJGT2XQZK4A2LYbb4nfw5k4MQUzZaGPWiekSFtsNAHhgki4pg6e8IcSqL2ZJYSBAF6IOAJVDglNzfc7qNHAhj3SHPaRRa0syP6LeotJswYLKvb2JPe5APgNeufCJ0oC4Grg9ZpFB+b4XdTe2zClPGmj9Pc6kEBjCSSgfN9ba2LjnGqdol70Gy9pXptrEh3Q44BuAFyawmtqWwnVonP3gLxSJalEnVUT5+NDPTaiF1HBZYCjbvHRmX4MUSTgfEwGVbre2oBFq8AkdXfy/9MIz62UbQfqsv2DSXZ4a1pJJsPrVFsXGEsvvwMT903pTcrufRBzCKloxo+RvHBiT0zoqAoiSxXwuSkkzo6RKIKrsQXTvaBWoxMAF1vCJJUiwuxVSh0XAQBPSZakzJlB58oZ17QMMAUGJydwPnQT9DLKsgLCgoS6SMCgk1TR5y/SAGV1hQv0lP01uSIAYsE3g2RHFyDsI+1SKnsledypbVI/wkDpfnA06Uqp5H03OzKoR2LA3m3sUQUxLR0+nNJ2nkx5weG6AfBBP4ax8zFpkrQSRM7nujTu2wnmAKbaokwJKJmPwzClV0mcD33bwKQStAOERwHqMp7wY6TYESqkktT+8zDnDlx5WWkl6k4VEfQMwkB00jFeggRsZ4holLEh1voxkzwxIzh+gUl4e1Rn5Mr37lIyMVvWmTg1xmRIOucy6DK1BuDTNQP3+REi7ojJgGRRXy873GVp5zKzAufjFEz6rYr4Y1LajVfgnHXaDE9pFaz776XpfqXHaoeTnpxQWuhuAC6coW4EfX/NQhxxNJxZg3kIfe4CNvuRXXySkoZpx8MOJz0lJaB2UO93udsl9jcfOKFmdlYcDV1faZFGIt+qiSWMXZbR+3UtAYMMxC7zfrZ3W/OlRb3Urx6jNdgcolk3YDpLvNEyK8Ac6j4qwy4uI8g5O+HGyJI5yQM+KTQ9uwaSpRdN9qS8yptOQzqZ3YSpGfV95bEdaSVHGrUl6Sa5TdGVDfSWlO8fKWG3S2HnIYS3KNVR/erutn7FUloE3rflb02wZTkM902YLgiuxsKU7x8rEQxn2e/LU+rk2nHxCAt1q6oJFMF2P6ZpqYdNxUn3g5NyGNGbMVUwLiY9ibDlRtLhOr8qjtoMTPA5j/Ph47ZVrxyDPLBiJ0nif+cr06Utk9mLsNF3FvHcUjZgUbtZVNwCYBHp2ry5NrhlHr+JObowkeP7xggbL3kONoo0DV9SoZ0qRSL3Y262eiNbpNNvk3OELeSaUhe2y0l28q2Un3VJaGkwdG4BTPVxlwsWOiyxWqQqO1WE0mcwdYnbNag8Maf0ajvauaMpPUzdRnfcIVNl0y4mfwNOn7Ao1XPE/FMrtP/kmoZ/A/43TphMw9x9keVSO7EvXqDYA9bC0PeT/k5i+X2RI5tH5nYx+bvPy3zfFXl2UZvYwxRmPE01PaJb9jtfwIT5tivx8639lzdCPkZxRaBSzDCV8HbKdorPypjpQKqI7TIXOL0AgAeO5yp39M2rIPzSVt/5aUxvmu2aHPjWPkgb/4uOcYppsiNXHgTAXxA2MvRTLhzclGQJfc7BtFXLy1RhxuyCASiMnmPtrjblOx8tK5i+iLknejTOjveV9Mtjq40XIEXljtsJTC/l3yPbDTuBMi2KZKqsdQz47QKlPQXH6Dwl/S60IMx7SXgWu28U+GcrSLo6kVeS71JjuQfifTnsGH3Zy/swge1WRptFbLIvku4SmbR2aRGXQMtcbygI0D7hAacvUM0NSVvsz/9KGpFYkZOgssCvZQSgPhH2yQ4ORZb5FHmTugDZxxy8L4qxssa11q7M2tLYi9Dx8xWAL1Df99+E/Xx6bqq7CwLgXSkZrvO1uwDfIflNTEmY+qQNb3gFSBZh7lkFSr/oVWPSN3kSyYouJI+vN/xczM3t7RwaJA8G2sC3CDuZJcLC/QUQVQLRi2OkWpwk0QQ+MxIGCgpk6sk95pNEsggx97eSqmjGyvMeVc6IzDnuFadhfg34fcJu+K0KpN56tYlSbfqVBUxaJnFjBwLGVaccB/ywwy4qYkcGmLIfLS3IKFkOchxLk2fegbmRoFdueBKmvOoMTGXJOkd07DbfrervuwgrllJloTz74SUFeEry+f+0rv9zMe+Zi+k581HC3jOBo4CxpMsusPOhh40VdxB/N0yD8c+qUJUrb1KHSh60mknueZtkA/2TMNXe+2GOT0yKrNd1ClI2imzOFzD3JX9DZTxaaVXMLZhOWEUQV56xFvgB5oaejZhzxkswd6PNjjB8xDHBfOvp/zlh78Juduk8TI3facA7Ca+HKCOUEaRUX4Gioas0nrw0uJ+3IZYL2LbxZeowkmc9ltMLJHCv57RyhGvyzGfCerAPYUrH1tr/n4XJukyzam0hYW62LMnSCVjCo3ZMuMXD3d0iQYcQ1iMWeP+ogDeiJGMm725VwQvwI3ZNnH1V5pD02Sjmyokk10601Ger6KnsU17gWPNqNPLdW4DHMbeeXoU5SLRJYadFzp6Do8AvHSzKo/pm2FHV2o7YeZ5igPbc6jZ3l2qVGIfraeB268D9H/AY294MOqK839xjFHOnxxbc9yepengUe3ddPwNOq+5fAT+zEYkV9vcNMRtY1HOraKbsiLnZch/Kzxk2ww3gdHQhKs23Aj+1zueNFnTrOgAuCt7Cx6hF+73WU203/Otb0EUBp6XW48CdmBtMb2T7JgJexJkorZe0ZAh+SNhaohn9o1YD5TRoSfcsJqh9G6Zn4yq2v65VA7RNRb0DxRbYFZMK2olqaseakSw80lbeqh7rLeButz/vIwwzla5Ws3irLUzR4AdUyKIZ9VGr0TjkZivVVtgQyX2Y/ozRUI5XN8DFAVCKQN8BXNs4IrXwVuMC349h4nArbHjkcbbNPOjPBPSJPe+pyQfWZjiCMI/ajHIAFxcees6GRH5sQXcn2x99HWX7+GZfDd3Mp9VIwdLsuLjwyCsWcDfb193Amhg7zovYg309vIgID4DrMOeEGylYnB0X5zhstoC706rUuzFtjul3tZoXgIcQ3vfmKuE9TOERPR7HlL9db4H3CNvH3EYGGXC9hiz+fKo50NJvL0lNTRBf0PsicA3wZ8ChhCf1ojQfofyKm9pJQC3xRjFtFI5qVHFHxyHOjnvdhkdusB7rHR3sOOoeHqkKgFoVvwlTqDCd+jZfrNqOa2PSWius43AX4W2hmsYjg+Q4uAag9orfiylYHSZ7UAMuzo57yjoMN1pb+QG2vYlch1SCBnDZh+z2syn/mF8VdtzWDjbvWkws7nOYYtYZPey4ZjgA4TkRZg0C6CbY9mSX7vRwK/B1zLmQ3TuYKUPrOFQJwlafescCuIkOUnw18E/ARzB1kZ0AN9IArtrwzEmYpLdIioD6q9U4if0MJuD+acztAKMdNl6jVmsIwn0x1bTtmknDlpJycfG4W2w87gRM+Vnc+kYbtdofIJyKOWf7eoT5VdlxUUn8GqbK+0Jrxy3ooFYTN9BpRn2GVklvAS5n+5YNrtpXtLo8/yHgUmurLiQ+eN7YcQMUP9QMfjcmvxntzzKRI3wTJFCrVwBfxqS5xnuERxrQDag01BJxOXCJjZ11AlSSVxxgX8UEgP8K0/VqpwZwgyHJirINddR/DqbL03JM8HZf0l+b8DLmkPQtmMqRWzFVwXEboElzDTkAo06KLjGaamNrB1nvcyHmCOgObHs38SZMn8BHbZhkpQXgphjVH9f6oxl9OP4fkb/z5LdeMRkAAAAASUVORK5CYII=) center/contain no-repeat;mask:url(data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAKAAAACgCAYAAACLz2ctAAAY0UlEQVR42u2debRdVX3HP+e895JHEpIwJCQ0EAkggQYBQ5AhJAyColCoCtpaZKFUl6KsagetVm1rV6muWqQWXGXV0tq5lkFQAcFCIcxDBDEMghCQySQQSIAM757bP/b+cX45OffeM+1zzr337LXueu8l95679+/33b95/7ZH/w0PGAEC+5IxA9gLOATYCVgMzLPv9ewrAF4HngBWAb8E7gGeBbaoZ40A7cjzm+GImf00Vx9oqX/bBzgGOA44DJgDTE353HUWiDcBP7Y/N9j/8+3PBohDPkbU75OB9wLfAzZaSaVfgQVpklcQ8/lngAutJNXf7zVsGL7hKyk0BTjXqk4NmAn76gSoXi8BrDxH/r0FXAYc0WEjNGOIpN5ZwM8i4JjICLherxawNQLQbwGz1aZopOGA26Ui9d4MXB6Rdi0HoOv00iB/EjgzIp2bMcBO0e8Aa5RUKhN40ZeWiN8GpjUqeTDtPYBJwDc7ML/KV0vZiPcCi+x8RxvWDQ74xoGrYtRfnV6yIZ4HljWScLDA933L3C01BF4UhAHwEnBkIwn73+GYAlxbM5Xb67XJ/lyvJGEDwj4Dn6iu7/SJ5IuzC9vAiw0I+zfOd26fSb64UI1IwqUNCPvL7jsIeI3sWYy6ScKXgKMaEPaH3bcDsDLCwPYAgPBFTHFE4x3XXPX+QUSFDcJL1rIBOLqRhPVUvR6mTm/dAKjeXuq4AWFNpd8/DKD066SOG8ekZo7H3jbcEgyg9ItTx68AyxsQdgdFWc4HmIqSMQu+QS5rkmMDOwJXWnU80YCwOs8XYCam/H1QPN806ng9TbC6ctvv5CEDX6OOa6SCNQDbQ7gBtTpe1qjj8tXvFMLzHMMmAaPq+GWajEnpUvagIfF+09iEQ6+O/RK/49gh8X6T0CPAHKS/CnOueWjVcRkAlEPdyxplsB0Ip1ubcGljE7q1/6ZiDnwPs/3XyyZcHokYNKPA8MtxhGdsG+A1NmFpKliaAp1g/241e7KrTXglTcbEiQq+ncEuPmiqaGoMvj0x9XGNCm7UcakqWOy/QzGdBFo0PVWS8KNl1fH3rO080OrYJQAl3XZK5O9m9N64YhNe1oRo8qnfScDDTfgllzpeR9girgFhSsm6CNjc2H+5q2hexmRMBg6EvuPnLrNSsLH/8qljyZgMXBWNKwBK+u34BkOFxgmvauKEye2/aZimjo3916jj0tWGqF85dtnYf8XnjgeivN9lGGapims19l+x6ni6jRMu73d17AKAUu+3NKKSXdma0r5Xd8vXB94HFYQzgasZ8nrCTvbfXGCtw/BLmu6p0esXBlEd9+3h91EHu7MFvBXYxRLIK1ji+crOfBrT4Gg9pgvBBOaarqnAAcACwobishlGBkwSijo+GVP0MWrpMNQOyF9SfPWLftZ3MSVes7vMZQfMVV4fBX4UkRzBAErCFxnyKhpP/byj4PCLNK9chTlbEpUEI5FXnG27DHMXXHsAQ0O6imZoQzTC9HmWEEXZfwK+a4CdI6DzemyIuPedp+Y3QROiGZghiz29QAkj4LtaqfesNpyWjAcCjw0wCF8ZRhDKQi+hmJ7PAoybrFPhFRQ2knnuDfx8gEG4jiE6/O4p1fhAARJQPrsa2MNBzFKk6HzgkQG2CdcwJKVcuvvBRE77L7DP2AKcmFPtJgHhfpiOXUGNQKgD6zrA3jTJ7KLWPOBT5L/vQwD8Nw7BF1XHb88Q4C76FSQAWiuluTChQDjQ6lgk4OU5bSoh/sPW4y3jbl5hyJcrtAej3/kQ5uaoi4GLMFeYPZwxhKQdk4E86KS7Xz2dU/2Kujm5BOkXDdeMAndWYA8K+DZjbow6DpjcIbD+HuCGDDTWIZqBixMKSI7OyTxhxOUOnI6kEnwR5g64MrIl2ua8Djgkhq76pcf5GbI6A9upVYjzhRwqTJixAXNLetkA1Ou4sARVrMH3OQWEkS4Bds++T+b5hxnmqYtaByZtJ0C5IQfjynQ8uq3DwxRRrMFdIW2g1nuOAlfSNXsKNH+bgea6A0PfS0JfxdM25nA8AuBXlvllOB69pOB5DqWgPPOTkQhCFrt1BLgnh2PS93fbCcPypN+EIX9cA0JIM6XpwBMOHBJZ61dygC9K+yXAqxlCSPqWz771joUIF9jFb80o/VbbsEtR6bYi1vQnBUtBec4VJCumSBNCuijjXLVjclQ/g/CujNJCCPbZihyPbmbFXhTXVEmk08/VRvMKmquHKbzdkNFu1bnjI/sJhMKo/awKyBKbCmzscJcCmVLk2q4oSArK512kFn2lhbLOVduEfZO2EyKenXHh8v4/rdDz7bY2DzitADtQ1vlVR4yVuS7EXP6dVVprEPZFsFoAcynpy68CZXvMq5n0Q81lB+AXOUCoU4vjDj18ryCJ3TfesWbQQxkYJGC9uIbSL87BysJUifdtxX0DcpGCp1BcKdz6Ogerxe44lPSVL4FizqIcjHEdL5Q5HUO2Ui0B7EUlbDLRIFMoph2erqKpZbBaiPmpDNJBpN9lNZZ+USn/WEqmioO1BphTUnhJ6PhViqlIr3WIRoh5FdlTQUtJl4KKAuMwGzAug6kXpmSqrPG8EjeZfMfblJYJCgRhbbxjAcAM4KmUkkHiYbfnUKGibu4jLDf3HTLVA96ZQg2L9HsU0xuxrNSipwDyIMVlcXScsBbqOM/lM9Ek/GhGyXugfc7pjiWMMHVHq06TrFcYdkoFJobQ8+tky0z1xWm7MfvzS6QrvxfGPUd4vtfL8N0e8Ef2ed8sgRjRau+tCTbYtRXZt9pxKrovT23OmAhobkpp/8n7/i6H2pTvvs4+6w7yJfTTbLjP9JAqoqK3EhaXjlTAGymmWE3xxRQahJWcthNGzyEsvwpSSMCtwOKMXqG8f3dMQaUUVu6eUZqm/d6DEm6wf6nYuxdAfBc3JWUTKlhdehWNfNFpGcISbeDeHEa5MPQ9EUKcVJIdONOaD3GbTjzO1zApsSqreoQOH8FdTWNhbUDSEkkaPkpSPUj5uX8nbLGWdSxXthjAwY4lYNsydT2m+DNu3dKU81IbCPZT0MbFfAFus/a5T/GNOnVruFIbp0s5+KoUElCkxUZMu7QswPfUd8vJNbl/5ArHoRi9u78UI1VE+r0CvIl61DR6DsIx3dTxK5RQwKBDIJtSBDol9ndNAc7HLEzpvl78T4k/xuhCrX0wBoDy+99XbPvFzfdfKSYrklQdO80dy6I+kdH7PSfH5OS7j1eAloVvsnaXSykoz93f2nla8gVKutdB+mkafxz3J/xyVdFkIdbyiK2R1H76QUq7MU4Cvpnw9iCxQyZbYLi2AwGetURGgdCzkuYx+3uQck0uhsxhpdrALhu268bp309jE/opiNXC9FtekuKzsjNWWA8yq3Eunzmkw78vLsmu2mjtXwGgbyXwBRkAVUYH/8etyVLGiIIw0RUSfoqHSyxsD0X8pM7DNTnVkzBrzw5SZL5jpsp6W5hzHVjiejbe9khK6Qduc8QimddYGzmr5snjHV+OKYyY6GYXp5GAAIdbRAcJmTZibaarlcrKInkEALtG5iM/D8WUTQW4T/w/oGyczcBfZ3jGOKZsarJjMHgKgGUNAeHOmAsW97Mb18/7UKwkS2rU6va6ebxDAdRumIoMHdrRqaG5jm0rmf9hav3/k3JtUl1zrA1dzHI4Z1F9Hy7JEenE/5+Qs9OZTr89T/L0myz44zldc1/Zee2Y7xcQHu84DCLzWIg5BRhYjZCmplGe8R92zgc49N7lmUdhAtJV3NknILwkzzqFuCdGwg9Jyu43WRGch8i9yr8E6L/rGICyEadbw/76jHb0foRneN/lMG4m893Zeu9VXRouIPytOP6kAcUy5dn2EqVyQ9I9mMLMtAZ6HCFn9TCmDyghvIEFzwZMlXSa03zyvo/ZaIJnPUbXY6PyhKu4O09SgV+zPNzGTvcTEE0MyKUpQCsguV45I3l38p4dANhWMUKX3p58z2RMHeKPlAmQZA0B5hqxD6hn/bpDYAjdt2CKQKoEYAtz/PYr0QiKn5D5c0me9NeAu7mAhctnd+3w/bKGfa136doT3gR8wzI2rRT4oKXl1hLjlwDPUO2Q5MFZmKTBGwUpSQF4OOYMSEBy9fuU2nlBAQCc0WOOe1lHqQw1nNaelUsSP9HBU3U9HiiJLr1CaePA57VASgrAI1MASR5+nw015C0Hks/u1IGI+jDO3JIIHaTc/XJGZH+rjkbUmsZKkNpPKtVX1R3K8t1nWHs9AEb8HuCTVMrxGXb+bRSbnO9msIsddmDFO73TBvIxZ6ijm2Z3K9ldZnDA3N38asV0EDt4EqozbC8Agmn9lYaxvrWPbiF79iNO2uzWZQ7ynnk1A6DYPkswuVFRxSINduli2xYpqZ+1JlFVjkgUU6fZSMCE34N4AO+wBJtIQCRRJc9iiiGLXPDUBDbZPhGJWJfxMQVGPcYIDz25ZPoWTBKhagDKxtsLe6jJT7B7Ds8g8u+18SevwAW3Euysg8kXcyya8S1rl54W2dR6TClJ6jxfk80owfBjuwFQiDcVk4HoRLxO4ycZvcVOxJtMssT9dOVZVq2GZe1nWmcjGsCXjbmH4/kK3x4uICJR1IbwrEky5vcg3sHA7BRemnzujoInPUOpYK8LUGcSBqy9Guz0EcIUlNdBW8wqab4v1UQCyjr3Bnb2e7zp7SQvIpX433q2LdosYrLjPWwlUbtTCXPPVQJQQi/H2U0cdxKwrZy8MkJGT2XQZK4A2LYbb4nfw5k4MQUzZaGPWiekSFtsNAHhgki4pg6e8IcSqL2ZJYSBAF6IOAJVDglNzfc7qNHAhj3SHPaRRa0syP6LeotJswYLKvb2JPe5APgNeufCJ0oC4Grg9ZpFB+b4XdTe2zClPGmj9Pc6kEBjCSSgfN9ba2LjnGqdol70Gy9pXptrEh3Q44BuAFyawmtqWwnVonP3gLxSJalEnVUT5+NDPTaiF1HBZYCjbvHRmX4MUSTgfEwGVbre2oBFq8AkdXfy/9MIz62UbQfqsv2DSXZ4a1pJJsPrVFsXGEsvvwMT903pTcrufRBzCKloxo+RvHBiT0zoqAoiSxXwuSkkzo6RKIKrsQXTvaBWoxMAF1vCJJUiwuxVSh0XAQBPSZakzJlB58oZ17QMMAUGJydwPnQT9DLKsgLCgoS6SMCgk1TR5y/SAGV1hQv0lP01uSIAYsE3g2RHFyDsI+1SKnsledypbVI/wkDpfnA06Uqp5H03OzKoR2LA3m3sUQUxLR0+nNJ2nkx5weG6AfBBP4ax8zFpkrQSRM7nujTu2wnmAKbaokwJKJmPwzClV0mcD33bwKQStAOERwHqMp7wY6TYESqkktT+8zDnDlx5WWkl6k4VEfQMwkB00jFeggRsZ4holLEh1voxkzwxIzh+gUl4e1Rn5Mr37lIyMVvWmTg1xmRIOucy6DK1BuDTNQP3+REi7ojJgGRRXy873GVp5zKzAufjFEz6rYr4Y1LajVfgnHXaDE9pFaz776XpfqXHaoeTnpxQWuhuAC6coW4EfX/NQhxxNJxZg3kIfe4CNvuRXXySkoZpx8MOJz0lJaB2UO93udsl9jcfOKFmdlYcDV1faZFGIt+qiSWMXZbR+3UtAYMMxC7zfrZ3W/OlRb3Urx6jNdgcolk3YDpLvNEyK8Ac6j4qwy4uI8g5O+HGyJI5yQM+KTQ9uwaSpRdN9qS8yptOQzqZ3YSpGfV95bEdaSVHGrUl6Sa5TdGVDfSWlO8fKWG3S2HnIYS3KNVR/erutn7FUloE3rflb02wZTkM902YLgiuxsKU7x8rEQxn2e/LU+rk2nHxCAt1q6oJFMF2P6ZpqYdNxUn3g5NyGNGbMVUwLiY9ibDlRtLhOr8qjtoMTPA5j/Ph47ZVrxyDPLBiJ0nif+cr06Utk9mLsNF3FvHcUjZgUbtZVNwCYBHp2ry5NrhlHr+JObowkeP7xggbL3kONoo0DV9SoZ0qRSL3Y262eiNbpNNvk3OELeSaUhe2y0l28q2Un3VJaGkwdG4BTPVxlwsWOiyxWqQqO1WE0mcwdYnbNag8Maf0ajvauaMpPUzdRnfcIVNl0y4mfwNOn7Ao1XPE/FMrtP/kmoZ/A/43TphMw9x9keVSO7EvXqDYA9bC0PeT/k5i+X2RI5tH5nYx+bvPy3zfFXl2UZvYwxRmPE01PaJb9jtfwIT5tivx8639lzdCPkZxRaBSzDCV8HbKdorPypjpQKqI7TIXOL0AgAeO5yp39M2rIPzSVt/5aUxvmu2aHPjWPkgb/4uOcYppsiNXHgTAXxA2MvRTLhzclGQJfc7BtFXLy1RhxuyCASiMnmPtrjblOx8tK5i+iLknejTOjveV9Mtjq40XIEXljtsJTC/l3yPbDTuBMi2KZKqsdQz47QKlPQXH6Dwl/S60IMx7SXgWu28U+GcrSLo6kVeS71JjuQfifTnsGH3Zy/swge1WRptFbLIvku4SmbR2aRGXQMtcbygI0D7hAacvUM0NSVvsz/9KGpFYkZOgssCvZQSgPhH2yQ4ORZb5FHmTugDZxxy8L4qxssa11q7M2tLYi9Dx8xWAL1Df99+E/Xx6bqq7CwLgXSkZrvO1uwDfIflNTEmY+qQNb3gFSBZh7lkFSr/oVWPSN3kSyYouJI+vN/xczM3t7RwaJA8G2sC3CDuZJcLC/QUQVQLRi2OkWpwk0QQ+MxIGCgpk6sk95pNEsggx97eSqmjGyvMeVc6IzDnuFadhfg34fcJu+K0KpN56tYlSbfqVBUxaJnFjBwLGVaccB/ywwy4qYkcGmLIfLS3IKFkOchxLk2fegbmRoFdueBKmvOoMTGXJOkd07DbfrervuwgrllJloTz74SUFeEry+f+0rv9zMe+Zi+k581HC3jOBo4CxpMsusPOhh40VdxB/N0yD8c+qUJUrb1KHSh60mknueZtkA/2TMNXe+2GOT0yKrNd1ClI2imzOFzD3JX9DZTxaaVXMLZhOWEUQV56xFvgB5oaejZhzxkswd6PNjjB8xDHBfOvp/zlh78Juduk8TI3facA7Ca+HKCOUEaRUX4Gioas0nrw0uJ+3IZYL2LbxZeowkmc9ltMLJHCv57RyhGvyzGfCerAPYUrH1tr/n4XJukyzam0hYW62LMnSCVjCo3ZMuMXD3d0iQYcQ1iMWeP+ogDeiJGMm725VwQvwI3ZNnH1V5pD02Sjmyokk10601Ger6KnsU17gWPNqNPLdW4DHMbeeXoU5SLRJYadFzp6Do8AvHSzKo/pm2FHV2o7YeZ5igPbc6jZ3l2qVGIfraeB268D9H/AY294MOqK839xjFHOnxxbc9yepengUe3ddPwNOq+5fAT+zEYkV9vcNMRtY1HOraKbsiLnZch/Kzxk2ww3gdHQhKs23Aj+1zueNFnTrOgAuCt7Cx6hF+73WU203/Otb0EUBp6XW48CdmBtMb2T7JgJexJkorZe0ZAh+SNhaohn9o1YD5TRoSfcsJqh9G6Zn4yq2v65VA7RNRb0DxRbYFZMK2olqaseakSw80lbeqh7rLeButz/vIwwzla5Ws3irLUzR4AdUyKIZ9VGr0TjkZivVVtgQyX2Y/ozRUI5XN8DFAVCKQN8BXNs4IrXwVuMC349h4nArbHjkcbbNPOjPBPSJPe+pyQfWZjiCMI/ajHIAFxcees6GRH5sQXcn2x99HWX7+GZfDd3Mp9VIwdLsuLjwyCsWcDfb193Amhg7zovYg309vIgID4DrMOeEGylYnB0X5zhstoC706rUuzFtjul3tZoXgIcQ3vfmKuE9TOERPR7HlL9db4H3CNvH3EYGGXC9hiz+fKo50NJvL0lNTRBf0PsicA3wZ8ChhCf1ojQfofyKm9pJQC3xRjFtFI5qVHFHxyHOjnvdhkdusB7rHR3sOOoeHqkKgFoVvwlTqDCd+jZfrNqOa2PSWius43AX4W2hmsYjg+Q4uAag9orfiylYHSZ7UAMuzo57yjoMN1pb+QG2vYlch1SCBnDZh+z2syn/mF8VdtzWDjbvWkws7nOYYtYZPey4ZjgA4TkRZg0C6CbY9mSX7vRwK/B1zLmQ3TuYKUPrOFQJwlafescCuIkOUnw18E/ARzB1kZ0AN9IArtrwzEmYpLdIioD6q9U4if0MJuD+acztAKMdNl6jVmsIwn0x1bTtmknDlpJycfG4W2w87gRM+Vnc+kYbtdofIJyKOWf7eoT5VdlxUUn8GqbK+0Jrxy3ooFYTN9BpRn2GVklvAS5n+5YNrtpXtLo8/yHgUmurLiQ+eN7YcQMUP9QMfjcmvxntzzKRI3wTJFCrVwBfxqS5xnuERxrQDag01BJxOXCJjZ11AlSSVxxgX8UEgP8K0/VqpwZwgyHJirINddR/DqbL03JM8HZf0l+b8DLmkPQtmMqRWzFVwXEboElzDTkAo06KLjGaamNrB1nvcyHmCOgObHs38SZMn8BHbZhkpQXgphjVH9f6oxl9OP4fkb/z5LdeMRkAAAAASUVORK5CYII=) center/contain no-repeat}\n.actions{display:flex;align-items:center;gap:12px}\n.actions .login{flex:none;display:block;border:0;border-radius:999px;background:var(--fg);color:var(--bg);font:inherit;font-size:13px;font-weight:600;padding:5px 12px;cursor:pointer;-webkit-tap-highlight-color:transparent}\n.actions button{background:none;border:0;color:var(--fg);padding:3px;cursor:pointer;display:flex}\n.actions svg{width:20px;height:20px}\n.actions .ico{padding:2px}\nnav{display:flex;flex-direction:column;align-items:center;gap:8px;padding:0 15px 10px}\nnav .row{display:flex;justify-content:center;gap:8px}\nnav a{flex:none;padding:7px 15px;border-radius:999px;background:var(--chip);color:var(--fg);text-decoration:none;font-size:14px;font-weight:500;white-space:nowrap;-webkit-tap-highlight-color:transparent;transition:background .2s,color .2s}\nnav a.active{background:var(--chip-active);color:var(--chip-active-fg)}\n.search{display:flex;align-items:center;gap:10px;height:44px;width:100%;margin:6px 0 10px;padding:0 15px;border-radius:0;background:var(--chip);color:var(--muted)}\n.search svg{width:20px;height:20px;flex:none}\n.search input{flex:1;min-width:0;height:100%;border:0;outline:0;background:none;color:var(--fg);font:inherit;font-size:16px}\n.search input::placeholder{color:var(--muted)}\n.search input{position:relative;z-index:2;-webkit-text-fill-color:#fff;color:#fff;opacity:1;caret-color:#fff;-webkit-appearance:none;appearance:none;-webkit-user-select:text;user-select:text;text-overflow:clip}\n.search.has-value input{-webkit-text-fill-color:transparent;color:transparent}\n.search.has-value input::placeholder{color:transparent;opacity:0}\nheader{transition:transform .38s cubic-bezier(.4,0,.2,1)}\nheader.hide,header.animating{will-change:transform}\nheader.hide{transform:translateY(calc(-1 * var(--hbar,98px)))}\n.hbar{transition:opacity .25s ease}\nheader.hide .hbar{opacity:0;pointer-events:none}\n\n/* ===== \u0412\u0445\u0456\u0434 (\u0441\u043a\u043b\u044f\u043d\u0430 \u043a\u0430\u0440\u0442\u043a\u0430 \u043f\u043e\u0432\u0435\u0440\u0445 \u0441\u0430\u0439\u0442\u0443) ===== */\n\n#auth{--auth-photo:none;position:fixed;inset:0;z-index:900;color:#fff;overflow-y:auto;-webkit-overflow-scrolling:touch;background:#1c2427;\n opacity:0;visibility:hidden;transform:scale(1.02);transition:opacity .35s ease,transform .35s ease,visibility .35s}\n#auth.open{opacity:1;visibility:visible;transform:none}\n#auth *{box-sizing:border-box}\n#auth .a-bg{position:fixed;inset:0;z-index:0;pointer-events:none}\n#auth .a-bg svg{width:100%;height:100%;display:block}\n#auth .a-photo{position:absolute;inset:0;background:var(--auth-photo) center/cover no-repeat}\n#auth .a-dim{position:absolute;inset:0;background:linear-gradient(180deg,rgba(10,16,18,.15),rgba(10,16,18,.45))}\n#auth .a-wrap{position:relative;z-index:1;min-height:100%;display:flex;align-items:center;justify-content:center;\n padding:calc(env(safe-area-inset-top,0px) + 56px) 16px calc(env(safe-area-inset-bottom,0px) + 24px)}\n#auth .a-close{position:fixed;z-index:2;top:calc(env(safe-area-inset-top,0px) + 12px);right:14px;width:40px;height:40px;border-radius:50%;\n background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.35);color:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer;\n -webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);-webkit-tap-highlight-color:transparent;padding:0}\n#auth .a-close svg{width:20px;height:20px}\n#auth .a-card{width:100%;max-width:380px;padding:28px clamp(20px,6vw,32px) 24px;border-radius:18px;\n background:rgba(255,255,255,.09);border:1px solid rgba(255,255,255,.4);\n -webkit-backdrop-filter:blur(16px) saturate(1.2);backdrop-filter:blur(16px) saturate(1.2);box-shadow:0 20px 50px rgba(0,0,0,.35)}\n#auth h1{margin:0 0 22px;text-align:center;font-size:28px;font-weight:700;letter-spacing:-.01em;line-height:1.1;text-transform:lowercase}\n#auth .a-field{margin-bottom:14px}\n#auth .a-input{position:relative;display:flex;align-items:center;height:46px;border-radius:999px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.4);transition:border-color .2s,background .2s}\n#auth .a-input:focus-within{border-color:#fff;background:rgba(255,255,255,.1)}\n#auth .a-input.invalid{border-color:#ffb4ab}\n#auth .a-input input{flex:1;min-width:0;height:100%;padding:0 18px;border:0;outline:0;background:none;color:#fff;font:inherit;font-size:16px}\n#auth .a-input input::placeholder{color:rgba(255,255,255,.78)}\n#auth .a-input input:-webkit-autofill{-webkit-text-fill-color:#fff;transition:background-color 9999s ease-in-out 0s}\n#auth .a-input.has-eye input{padding-right:0}\n#auth .a-eye{flex:none;width:46px;height:100%;display:flex;align-items:center;justify-content:center;background:none;border:0;color:rgba(255,255,255,.8);cursor:pointer;padding:0;-webkit-tap-highlight-color:transparent}\n#auth .a-eye svg{width:20px;height:20px}\n#auth .a-eye .off{display:none}\n#auth .a-eye[aria-pressed=\"true\"] .on{display:none}\n#auth .a-eye[aria-pressed=\"true\"] .off{display:block}\n#auth .a-err{margin:6px 16px 0;color:#ffb4ab;font-size:13px;display:none}\n#auth .a-input.invalid + .a-err{display:block}\n#auth .a-row{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:2px 4px 16px;flex-wrap:wrap;font-size:13.5px}\n#auth .a-check{display:flex;align-items:center;gap:8px;cursor:pointer;user-select:none;-webkit-tap-highlight-color:transparent}\n#auth .a-check input{position:absolute;opacity:0;pointer-events:none}\n#auth .a-tick{width:16px;height:16px;border-radius:4px;border:1.5px solid rgba(255,255,255,.8);display:flex;align-items:center;justify-content:center;transition:background .2s;flex:none}\n#auth .a-tick svg{width:12px;height:12px;color:#111;opacity:0;transition:opacity .15s}\n#auth .a-check input:checked + .a-tick{background:#fff}\n#auth .a-check input:checked + .a-tick svg{opacity:1}\n#auth .a-check input:focus-visible + .a-tick{outline:2px solid #fff;outline-offset:2px}\n#auth .a-link{color:#fff;text-decoration:none;opacity:.92}\n#auth .a-link:hover{text-decoration:underline}\n#auth .a-btn{width:100%;height:46px;border:0;border-radius:999px;background:#fff;color:#111;font:inherit;font-size:16px;font-weight:700;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:10px;-webkit-tap-highlight-color:transparent;transition:opacity .2s,transform .1s}\n#auth .a-btn:active{transform:scale(.98)}\n#auth .a-btn[disabled]{opacity:.65;cursor:default}\n#auth .a-spin{width:18px;height:18px;border-radius:50%;border:2.5px solid currentColor;border-right-color:transparent;animation:a-spin .7s linear infinite;display:none}\n#auth .a-btn.loading .a-spin{display:block}\n@keyframes a-spin{to{transform:rotate(360deg)}}\n#auth .a-alert{display:none;margin:0 0 14px;padding:10px 14px;border-radius:14px;font-size:14px;line-height:1.4;background:rgba(255,120,110,.22);border:1px solid rgba(255,180,171,.5);color:#ffe3e0}\n#auth .a-alert.show{display:block}\n#auth .a-alert.ok{background:rgba(80,200,120,.22);border-color:rgba(150,230,180,.5);color:#e4ffee}\n#auth .a-or{display:flex;align-items:center;gap:12px;margin:16px 0;color:rgba(255,255,255,.8);font-size:13px}\n#auth .a-or::before,#auth .a-or::after{content:\"\";flex:1;height:1px;background:rgba(255,255,255,.35)}\n#auth .a-google{width:100%;height:46px;border-radius:999px;border:1px solid rgba(255,255,255,.5);background:rgba(255,255,255,.06);color:#fff;font:inherit;font-size:15px;font-weight:600;display:flex;align-items:center;justify-content:center;gap:10px;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:background .2s}\n#auth .a-google:hover{background:rgba(255,255,255,.16)}\n#auth .a-google svg{width:20px;height:20px;flex:none;background:#fff;border-radius:50%;padding:2px}\n#auth .a-google[disabled]{opacity:.65;cursor:default}\n#auth .a-reg{margin:18px 0 0;text-align:center;font-size:14.5px}\n#auth .a-reg a{color:#fff;font-weight:700;text-decoration:none}\n#auth .a-reg a:hover{text-decoration:underline}\n@media (max-height:600px){#auth .a-wrap{align-items:flex-start}}\n@media (prefers-reduced-motion:reduce){#auth,#auth *{transition-duration:.01ms!important;animation-duration:.01ms!important}}\n#auth.reg .a-forgot-wrap{visibility:hidden}\n#auth .a-row{min-height:20px}\n\n/* ===== \u041c\u043e\u0434\u0430\u043b\u044c\u043d\u0435 \u0432\u0456\u043a\u043d\u043e \u0432\u0445\u043e\u0434\u0443 ===== */\n\n#auth{background:transparent;transform:none;overscroll-behavior:contain;touch-action:manipulation;\n  transition:opacity .28s ease,visibility 0s linear .28s}\n#auth.open{transition:opacity .28s ease,visibility 0s}\n#auth .a-bg{display:none}\n#auth .a-dim{position:fixed;inset:0;background:rgba(8,10,12,.55);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}\n#auth .a-wrap{padding:16px calc(16px + env(safe-area-inset-right,0px)) calc(16px + env(safe-area-inset-bottom,0px)) calc(16px + env(safe-area-inset-left,0px))}\n#auth .a-card{position:relative;width:100%;max-width:320px;padding:28px 22px 20px;border-radius:22px;\n  background:linear-gradient(160deg,rgba(48,52,56,.95),rgba(26,28,31,.95));\n  border:1px solid rgba(255,255,255,.16);box-shadow:0 30px 80px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.14);\n  opacity:0;transform:translateY(24px) scale(.94);transition:opacity .22s ease,transform .22s ease}\n#auth.open .a-card{opacity:1;transform:none;transition:opacity .35s ease,transform .5s cubic-bezier(.2,.9,.3,1.15)}\n/* \u0440\u043e\u0437\u043c\u0456\u0440\u0438 */\n#auth h1{font-size:22px;margin:0 0 16px}\n#auth .a-field{margin-bottom:10px}\n#auth .a-input{height:42px}\n/* 16px \u2014 \u0456\u043d\u0430\u043a\u0448\u0435 iOS \u0437\u0431\u0456\u043b\u044c\u0448\u0443\u0454 \u0441\u0442\u043e\u0440\u0456\u043d\u043a\u0443 \u043f\u0440\u0438 \u0444\u043e\u043a\u0443\u0441\u0456 \u043d\u0430 \u043f\u043e\u043b\u0456 */\n#auth .a-input input,#auth input{font-size:16px;padding:0 16px;-webkit-text-size-adjust:100%}\n#auth .a-input.has-eye input{padding-right:0}\n#auth .a-eye{width:42px}\n#auth .a-eye svg{width:18px;height:18px}\n#auth .a-row{margin:2px 4px 12px;font-size:12.5px}\n#auth .a-btn,#auth .a-google{height:42px;font-size:14.5px}\n#auth .a-or{margin:12px 0;font-size:12px}\n#auth .a-reg{margin:14px 0 0;font-size:13px}\n#auth .a-alert{font-size:13px;padding:8px 12px;margin-bottom:12px}\n#auth .a-close{position:absolute;top:10px;right:10px;width:28px;height:28px;background:rgba(255,255,255,.08);border:0;\n  -webkit-backdrop-filter:none;backdrop-filter:none;transition:background .2s,transform .3s}\n#auth .a-close:hover{background:rgba(255,255,255,.18);transform:rotate(90deg)}\n#auth .a-close svg{width:15px;height:15px}\n/* \u043f\u043e\u044f\u0432\u0430 \u0435\u043b\u0435\u043c\u0435\u043d\u0442\u0456\u0432 \u043f\u043e \u0447\u0435\u0440\u0437\u0456 (fill: backwards \u2014 \u0449\u043e\u0431 \u043d\u0435 \u0431\u043b\u043e\u043a\u0443\u0432\u0430\u0442\u0438 :active/hover \u043f\u0456\u0441\u043b\u044f \u0437\u0430\u0432\u0435\u0440\u0448\u0435\u043d\u043d\u044f) */\n@keyframes a-rise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}\n#auth.open .a-card>h1,#auth.open .a-card form>:not([hidden]),#auth.open .a-or,#auth.open .a-google,#auth.open .a-reg{\n  animation:a-rise .5s cubic-bezier(.2,.8,.3,1) backwards}\n#auth.open .a-card>h1{animation-delay:.12s}\n#auth.open form>:nth-child(1){animation-delay:.17s}\n#auth.open form>:nth-child(2){animation-delay:.22s}\n#auth.open form>#a-f-confirm{animation-delay:0s}\n#auth.open form>:nth-child(4){animation-delay:.28s}\n#auth.open form>:nth-child(5){animation-delay:.33s}\n#auth.open .a-or{animation-delay:.37s}\n#auth.open .a-google{animation-delay:.41s}\n#auth.open .a-reg{animation-delay:.45s}\n\n/* ===== \u0412\u0445\u0456\u0434 \u0447\u0435\u0440\u0435\u0437 CUB (\u043a\u043e\u0434 \u0456\u0437 cub.best/add) ===== */\n#auth .a-cub{display:none;position:relative}\n#auth.cub .a-card>h1,#auth.cub #a-form,#auth.cub .a-or,#auth.cub .a-google,#auth.cub .a-reg{display:none}\n#auth.cub .a-cub{display:block}\n#auth .a-cubbtn{margin-top:8px}\n#auth .a-cubbtn svg{background:none;padding:0;border-radius:0;color:#fff}\n#auth .a-cub h1{text-transform:none;font-size:20px;margin:0 0 12px;padding:0 30px}\n#auth .a-cub-txt{margin:0 0 14px;font-size:13.5px;line-height:1.55;color:rgba(255,255,255,.85);text-align:center}\n#auth .a-chip{display:inline-block;padding:1px 8px;border-radius:7px;background:rgba(255,255,255,.1);color:#e6cf9d;text-decoration:none;white-space:nowrap}\n#auth .a-back{position:absolute;top:-16px;left:-12px;width:28px;height:28px;border-radius:50%;border:0;background:rgba(255,255,255,.08);color:#fff;\n  display:flex;align-items:center;justify-content:center;padding:0;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:background .2s}\n#auth .a-back:hover{background:rgba(255,255,255,.18)}\n#auth .a-back svg{width:16px;height:16px}\n#auth .a-code{display:grid;grid-template-columns:repeat(6,1fr);gap:6px;margin-bottom:14px}\n#auth .a-cell{height:44px;border-radius:8px 8px 3px 3px;background:rgba(255,255,255,.08);border-bottom:2px solid rgba(255,255,255,.4);\n  display:flex;align-items:center;justify-content:center;font-size:20px;font-weight:700;color:rgba(255,255,255,.4);transition:border-color .2s,background .2s,transform .15s}\n#auth .a-cell.on{color:#fff}\n#auth .a-cell.cur{border-bottom-color:#fff;background:rgba(255,255,255,.14)}\n#auth .a-cell.pop{transform:scale(1.08)}\n#auth .a-cell.bad{border-bottom-color:#ffb4ab}\n#auth .a-pad{display:grid;grid-template-columns:repeat(6,1fr);gap:6px;margin-bottom:14px}\n#auth .a-pad button{height:38px;padding:0;border:0;border-radius:8px;background:rgba(255,255,255,.08);color:#fff;font:inherit;font-size:17px;font-weight:500;\n  display:flex;align-items:center;justify-content:center;cursor:pointer;user-select:none;-webkit-user-select:none;touch-action:manipulation;-webkit-tap-highlight-color:transparent;transition:background .15s,transform .1s}\n#auth .a-pad button:active{background:rgba(255,255,255,.22);transform:scale(.94)}\n#auth .a-pad svg{width:19px;height:19px}\n#auth .a-cub-row{display:grid;grid-template-columns:1fr 1fr;gap:8px}\n#auth .a-ghost{height:42px;border-radius:999px;border:1px solid rgba(255,255,255,.4);background:rgba(255,255,255,.06);color:#fff;text-decoration:none;\n  display:flex;align-items:center;justify-content:center;font-size:14.5px;font-weight:600;-webkit-tap-highlight-color:transparent;transition:background .2s}\n#auth .a-ghost:hover{background:rgba(255,255,255,.16)}\n#auth.open.cub .a-cub>*{animation:a-rise .45s cubic-bezier(.2,.8,.3,1) backwards}\n#auth.open.cub .a-cub>h1{animation-delay:.04s}\n#auth.open.cub .a-cub-txt{animation-delay:.08s}\n#auth.open.cub .a-code{animation-delay:.12s}\n#auth.open.cub .a-pad{animation-delay:.17s}\n#auth.open.cub .a-cub-row{animation-delay:.22s}\n\n/* ===== \u0413\u043e\u043b\u043e\u0432\u043d\u0438\u0439 \u0435\u043a\u0440\u0430\u043d \u0432\u0456\u043a\u043d\u0430 (\u0442\u0435\u043a\u0441\u0442 \u043f\u0440\u043e CUB) ===== */\n#auth .a-intro h1{text-transform:none;text-align:left;font-size:20px;line-height:1.25;margin:0 0 12px;padding-right:30px}\n#auth .a-intro-txt{margin:0 0 12px;font-size:13.5px;line-height:1.55;color:rgba(255,255,255,.85)}\n#auth .a-list{list-style:none;margin:0 0 18px;padding:0;font-size:13.5px;line-height:1.5;color:rgba(255,255,255,.85)}\n#auth .a-list li{position:relative;padding-left:14px;margin-bottom:3px}\n#auth .a-list li::before{content:\"\u2013\";position:absolute;left:0;color:rgba(255,255,255,.6)}\n#auth.cub .a-intro{display:none}\n#auth .a-cub h2{margin:0 0 12px;padding:0 30px;text-align:center;font-size:20px;font-weight:700;line-height:1.2}\n#auth.open .a-intro>*{animation:a-rise .5s cubic-bezier(.2,.8,.3,1) backwards}\n#auth.open .a-intro>h1{animation-delay:.10s}\n#auth.open .a-intro-txt{animation-delay:.15s}\n#auth.open .a-list{animation-delay:.20s}\n#auth.open .a-intro>.a-btn{animation-delay:.26s}\n#auth.open.cub .a-cub>h2{animation-delay:.04s}\n\n/* ===== \u0428\u0435\u0441\u0442\u0435\u0440\u043d\u044f, \u0437\u0433\u043e\u0440\u0442\u0430\u043d\u043d\u044f \u043c\u0435\u043d\u044e, \u0442\u043e\u0441\u0442 ===== */\n.actions .ico[hidden]{display:none}\n.navwrap{display:grid;grid-template-rows:1fr;background:rgba(15,15,15,.9);border-radius:0 0 22px 22px;overflow:hidden;transition:grid-template-rows .38s cubic-bezier(.4,0,.2,1),background .25s ease}\n.navwrap>.navin{overflow:hidden;min-height:0;transition:opacity .25s ease,transform .38s cubic-bezier(.4,0,.2,1)}\n.navwrap.closed>.navin{opacity:0;transform:translateY(-8px)}\n.navwrap:not(.closed)>.navin{opacity:1;transform:none}\n.navin{position:relative}\n.navfilter{position:absolute;right:15px;bottom:10px;width:32px;height:32px;border:1px solid rgba(255,255,255,.08);border-radius:50%;background:var(--chip);color:var(--fg);display:flex;align-items:center;justify-content:center;padding:0;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:background .2s,color .2s,transform .15s,border-color .2s}\n.navfilter:active{transform:scale(.92);background:#333}\n.navfilter:focus-visible{outline:2px solid var(--fg);outline-offset:2px}\n.navfilter[aria-pressed=\"true\"]{background:var(--chip-active);color:var(--chip-active-fg);border-color:transparent}\n.navfilter svg{width:17px;height:17px}\n.navwrap.closed{grid-template-rows:0fr;background:transparent}\n.navwrap.closed nav{visibility:hidden;transition:visibility 0s linear .38s}\nheader.hide .navwrap{background:transparent}\nheader.hide .navwrap>.navin{opacity:0;transform:translateY(-8px);pointer-events:none}\n.navtoggle{display:flex;align-items:center;justify-content:center;width:52px;height:20px;margin:0 auto 6px;padding:0;border:0;border-radius:10px;\n  background:var(--chip);color:var(--muted);cursor:pointer;-webkit-tap-highlight-color:transparent;transition:background .2s}\n.navtoggle:active{background:#333}\n.navtoggle svg{width:18px;height:18px;transition:transform .38s cubic-bezier(.4,0,.2,1)}\n.navtoggle[aria-expanded=\"false\"] svg{transform:rotate(180deg)}\n#toast{position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 28px);z-index:950;max-width:calc(100% - 32px);padding:11px 18px;border-radius:999px;\n  background:#2a2a2a;color:#fff;font-size:14px;box-shadow:0 10px 30px rgba(0,0,0,.5);opacity:0;transform:translate(-50%,16px);pointer-events:none;\n  transition:opacity .25s ease,transform .35s cubic-bezier(.2,.9,.3,1.2)}\n#toast.show{opacity:1;transform:translate(-50%,0)}\n\n/* ===== \u041c\u043e\u0457 \u0441\u043f\u0438\u0441\u043a\u0438 ===== */\n#lists{display:none;flex-direction:column;align-items:center;justify-content:flex-start;gap:12px;padding:2px 0 8px}\n#lists.show{display:flex}\n\n.l-icons{display:flex;justify-content:center;gap:20px}\n.l-btn{display:flex;flex-direction:column;align-items:center;gap:4px;background:none;border:0;padding:0;color:var(--muted);font:inherit;font-size:11px;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:color .2s}\n.l-btn span.c{width:42px;height:42px;border-radius:50%;background:var(--chip);display:flex;align-items:center;justify-content:center;transition:background .2s,color .2s}\n.l-btn svg{width:20px;height:20px}\n.l-btn.active{color:var(--fg)}\n.l-btn.active span.c{background:var(--chip-active);color:var(--chip-active-fg)}\n.l-filter{display:none;flex-wrap:wrap;justify-content:center;gap:6px}\n.l-filter.show{display:flex}\n.l-filter button{flex:none;padding:5px 11px;border-radius:999px;border:0;background:var(--chip);color:var(--fg);font:inherit;font-size:12.5px;font-weight:500;white-space:nowrap;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:background .2s,color .2s}\n.l-filter button.active{background:var(--chip-active);color:var(--chip-active-fg)}\n\n.brand,.brand span{color:#fff!important}\n.actions{gap:10px}\n.actions .login{display:none!important}\n.actions .login{flex:none;width:36px;height:36px;padding:0;border-radius:50%;display:flex;align-items:center;justify-content:center;overflow:hidden;background:rgba(255,255,255,.14);color:#fff;border:0;box-shadow:inset 0 1px 0 rgba(255,255,255,.16),inset 0 0 0 1px rgba(255,255,255,.07);transition:transform .12s,background .2s}\n.actions .login:active{transform:scale(.93)}\n.actions .login.on{background:rgba(255,255,255,.22)}\n.actions .login svg{width:20px;height:20px}\n.actions .login img{width:100%;height:100%;object-fit:cover;display:block;border-radius:50%}\n.actions .ico{width:36px;height:36px;padding:0;border-radius:50%;align-items:center;justify-content:center;background:rgba(255,255,255,.14)}\n.actions .ico svg{width:19px;height:19px}\n.top{position:relative}\n.a-menu{position:absolute;right:15px;top:calc(100% + 2px);z-index:20;min-width:200px;padding:6px;border-radius:16px;background:rgba(32,34,40,.97);box-shadow:0 18px 50px rgba(0,0,0,.55),inset 0 0 0 1px rgba(255,255,255,.1);display:none}\n.a-menu.show{display:block}\n.a-menu button{display:block;width:100%;text-align:left;padding:11px 14px;border:0;border-radius:11px;background:none;color:#fff;font:inherit;font-size:14.5px;cursor:pointer}\n.a-menu button:active{background:rgba(255,255,255,.12)}\n.a-menu .who{padding:8px 14px 6px;font-size:12px;color:#aaa;word-break:break-all}\n";
  var HEADER = "<header>\n  <div class=\"hbar\">\n  <div class=\"top\">\n    <div class=\"brand\">\n      <span class=\"logo\" aria-hidden=\"true\"></span>\n      <span>Movily</span>\n    </div>\n    <div class=\"actions\">\n      <button class=\"login\" id=\"profile\" type=\"button\" aria-label=\"\u041f\u0440\u043e\u0444\u0456\u043b\u044c\"><svg viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"8.2\" r=\"4.2\"/><path d=\"M3.8 21c0-4.2 3.7-6.6 8.2-6.6s8.2 2.4 8.2 6.6c0 .6-.4 1-1 1H4.8c-.6 0-1-.4-1-1z\"/></svg></button>\n      <button class=\"ico\" id=\"search-action\" type=\"button\" aria-label=\"\u041f\u043e\u0448\u0443\u043a\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.4\" stroke-linecap=\"round\"><circle cx=\"10.5\" cy=\"10.5\" r=\"6.8\"/><path d=\"M20.5 20.5l-5.2-5.2\"/></svg></button>\n      <button class=\"ico\" id=\"gear\" type=\"button\" aria-label=\"\u041d\u0430\u043b\u0430\u0448\u0442\u0443\u0432\u0430\u043d\u043d\u044f\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 2.8l8 4.6v9.2l-8 4.6-8-4.6V7.4z\"/><circle cx=\"12\" cy=\"12\" r=\"3.1\"/></svg></button>\n    </div>\n  </div>\n  <div class=\"a-menu\" id=\"a-menu\" role=\"menu\"></div>\n  </div>\n  <div class=\"navwrap\" id=\"navwrap\"><div class=\"navin\"><nav id=\"nav\">\n    <div class=\"row\">\n      <a href=\"#\">\u041c\u043e\u0457 \u0441\u043f\u0438\u0441\u043a\u0438</a>\n    </div>\n    <div class=\"row\">\n      <a href=\"#\" class=\"active\">\u0413\u043e\u043b\u043e\u0432\u043d\u0430</a>\n      <a href=\"#\">\u041a\u0430\u0442\u0430\u043b\u043e\u0433</a>\n      <a href=\"#\">\u0424\u0456\u043b\u044c\u043c\u0438</a>\n    </div>\n    <div class=\"row\">\n      <a href=\"#\">\u041c\u0443\u043b\u044c\u0442\u0444\u0456\u043b\u044c\u043c\u0438</a>\n      <a href=\"#\">\u0421\u0435\u0440\u0456\u0430\u043b\u0438</a>\n      <a href=\"#\">\u0410\u043d\u0456\u043c\u0435</a>\n    </div>\n    <div class=\"row\">\n      <a href=\"#\">\u0420\u0435\u043b\u0456\u0437\u0438</a>\n      <a href=\"#\">\u041e\u0441\u043e\u0431\u0438</a>\n    </div>\n  </nav><button class=\"navfilter\" id=\"navfilter\" type=\"button\" aria-pressed=\"false\" aria-label=\"\u0424\u0456\u043b\u044c\u0442\u0440\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4 7h9M17 7h3M4 17h3M11 17h9\"/><circle cx=\"15\" cy=\"7\" r=\"2\"/><circle cx=\"9\" cy=\"17\" r=\"2\"/></svg></button></div></div>\n  <button class=\"navtoggle\" id=\"navtoggle\" type=\"button\" aria-expanded=\"true\" aria-controls=\"nav\" aria-label=\"\u0421\u0445\u043e\u0432\u0430\u0442\u0438 \u043c\u0435\u043d\u044e\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M6 15l6-6 6 6\"/></svg></button>\n</header>";
  var AUTH = "<div id=\"toast\" role=\"status\" aria-live=\"polite\"></div>\n<div id=\"auth\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"a-title\" aria-hidden=\"true\">\n  <div class=\"a-dim\" aria-hidden=\"true\"></div>\n  <div class=\"a-wrap\" id=\"a-wrap\">\n    <div class=\"a-card\">\n      <button class=\"a-close\" id=\"a-close\" type=\"button\" aria-label=\"\u0417\u0430\u043a\u0440\u0438\u0442\u0438\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\"><path d=\"M6 6l12 12M18 6L6 18\"/></svg></button>\n      <div class=\"a-intro\" id=\"a-intro\">\n        <h1 id=\"a-title\">\u0429\u0435 \u043d\u0435 \u043c\u0430\u0454\u0442\u0435 \u043e\u0431\u043b\u0456\u043a\u043e\u0432\u043e\u0433\u043e \u0437\u0430\u043f\u0438\u0441\u0443?</h1>\n        <p class=\"a-intro-txt\">\u0412\u0456\u0434\u043a\u0440\u0438\u0439\u0442\u0435 \u0431\u0456\u043b\u044c\u0448\u0435 \u043c\u043e\u0436\u043b\u0438\u0432\u043e\u0441\u0442\u0435\u0439 \u0437 \u043e\u0431\u043b\u0456\u043a\u043e\u0432\u043e\u0433\u043e \u0437\u0430\u043f\u0438\u0441\u0443 CUB. \u0417\u0430\u0440\u0435\u0454\u0441\u0442\u0440\u0443\u0439\u0442\u0435\u0441\u044c \u043d\u0430 \u0441\u0430\u0439\u0442\u0456 <a class=\"a-chip\" href=\"https://cub.best\" target=\"_blank\" rel=\"noopener\">cub.best</a> \u0442\u0430 \u043e\u0442\u0440\u0438\u043c\u0430\u0439\u0442\u0435 \u0434\u043e\u0441\u0442\u0443\u043f \u0434\u043e \u0441\u0438\u043d\u0445\u0440\u043e\u043d\u0456\u0437\u0430\u0446\u0456\u0457 \u0432\u0430\u0448\u0438\u0445 \u0437\u0430\u043a\u043b\u0430\u0434\u043e\u043a, \u0442\u0430\u0439\u043c-\u043a\u043e\u0434\u0456\u0432 \u0442\u0430 \u0456\u043d\u0448\u0438\u0445 \u043c\u043e\u0436\u043b\u0438\u0432\u043e\u0441\u0442\u0435\u0439 \u043e\u0431\u043b\u0456\u043a\u043e\u0432\u043e\u0433\u043e \u0437\u0430\u043f\u0438\u0441\u0443 CUB.</p>\n        <ul class=\"a-list\">\n          <li>\u0417\u0430\u043a\u043b\u0430\u0434\u043a\u0438 \u0442\u0430 \u0456\u0441\u0442\u043e\u0440\u0456\u044f \u043f\u0435\u0440\u0435\u0433\u043b\u044f\u0434\u0456\u0432 \u0437\u0431\u0435\u0440\u0456\u0433\u0430\u044e\u0442\u044c\u0441\u044f \u0443 \u0445\u043c\u0430\u0440\u0456</li>\n          <li>\u0421\u0438\u043d\u0445\u0440\u043e\u043d\u0456\u0437\u0430\u0446\u0456\u044f \u043c\u0456\u0436 \u043f\u0440\u0438\u0441\u0442\u0440\u043e\u044f\u043c\u0438</li>\n          <li>\u0421\u043f\u043e\u0432\u0456\u0449\u0435\u043d\u043d\u044f \u043f\u0440\u043e \u043d\u043e\u0432\u0456 \u0441\u0435\u0440\u0456\u0457 \u0442\u0430 \u0440\u0435\u043b\u0456\u0437\u0438</li>\n          <li>\u0421\u0442\u0432\u043e\u0440\u044e\u0439\u0442\u0435 \u043a\u0456\u043b\u044c\u043a\u0430 \u043f\u0440\u043e\u0444\u0456\u043b\u0456\u0432 \u0432 \u043e\u0434\u043d\u043e\u043c\u0443 \u043e\u0431\u043b\u0456\u043a\u043e\u0432\u043e\u043c\u0443 \u0437\u0430\u043f\u0438\u0441\u0456</li>\n        </ul>\n        <button class=\"a-btn\" id=\"a-cub-open\" type=\"button\">\u0423\u0432\u0456\u0439\u0442\u0438</button>\n      </div>\n      <div class=\"a-alert\" id=\"a-alert\" role=\"alert\" aria-live=\"polite\"></div>\n      <div class=\"a-cub\" id=\"a-cub\">\n        <button class=\"a-back\" id=\"a-cub-back\" type=\"button\" aria-label=\"\u041d\u0430\u0437\u0430\u0434\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2.2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M15 5l-7 7 7 7\"/></svg></button>\n        <h2>\u0414\u043e\u0434\u0430\u0442\u0438 \u043f\u0440\u0438\u0441\u0442\u0440\u0456\u0439</h2>\n        <p class=\"a-cub-txt\">\u041f\u0435\u0440\u0435\u0439\u0434\u0456\u0442\u044c \u043d\u0430 <a class=\"a-chip\" href=\"https://cub.best/add\" target=\"_blank\" rel=\"noopener\">cub.best/add</a>, \u0449\u043e\u0431 \u043e\u0442\u0440\u0438\u043c\u0430\u0442\u0438 \u043a\u043e\u0434 \u0434\u043b\u044f \u0434\u043e\u0434\u0430\u0432\u0430\u043d\u043d\u044f \u043f\u0440\u0438\u0441\u0442\u0440\u043e\u044e.</p>\n        <div class=\"a-code\" id=\"a-code\" role=\"group\" aria-label=\"\u041a\u043e\u0434 \u0456\u0437 6 \u0446\u0438\u0444\u0440\">\n          <div class=\"a-cell\"></div><div class=\"a-cell\"></div><div class=\"a-cell\"></div><div class=\"a-cell\"></div><div class=\"a-cell\"></div><div class=\"a-cell\"></div>\n        </div>\n        <div class=\"a-pad\" id=\"a-pad\">\n          <button type=\"button\" data-k=\"0\">0</button><button type=\"button\" data-k=\"1\">1</button><button type=\"button\" data-k=\"2\">2</button><button type=\"button\" data-k=\"3\">3</button><button type=\"button\" data-k=\"4\">4</button>\n          <button type=\"button\" data-k=\"del\" aria-label=\"\u0421\u0442\u0435\u0440\u0442\u0438\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M9 5h11a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H9l-6-7 6-7z\"/><path d=\"M13 10l5 4M18 10l-5 4\"/></svg></button>\n          <button type=\"button\" data-k=\"5\">5</button><button type=\"button\" data-k=\"6\">6</button><button type=\"button\" data-k=\"7\">7</button><button type=\"button\" data-k=\"8\">8</button><button type=\"button\" data-k=\"9\">9</button>\n          <button type=\"button\" data-k=\"ok\" aria-label=\"\u041f\u0456\u0434\u0442\u0432\u0435\u0440\u0434\u0438\u0442\u0438\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M20 6v6a2 2 0 0 1-2 2H5\"/><path d=\"M9 10l-4 4 4 4\"/></svg></button>\n        </div>\n        <div class=\"a-cub-row\">\n          <a class=\"a-ghost\" href=\"https://cub.best/add\" target=\"_blank\" rel=\"noopener\">\u0412\u0456\u0434\u043a\u0440\u0438\u0442\u0438 \u0441\u0430\u0439\u0442</a>\n          <button class=\"a-btn\" id=\"a-cub-submit\" type=\"button\"><span class=\"a-spin\" aria-hidden=\"true\"></span><span id=\"a-cub-text\">\u0423\u0432\u0456\u0439\u0442\u0438</span></button>\n        </div>\n      </div>\n    </div>\n  </div>\n</div>\n";
  var LISTS = "<section id=\"lists\" aria-label=\"\u041c\u043e\u0457 \u0441\u043f\u0438\u0441\u043a\u0438\">\n    <div class=\"l-icons\" id=\"l-icons\">\n      <button class=\"l-btn\" type=\"button\" data-list=\"history\"><span class=\"c\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M12 7v5l3 2\"/></svg></span>\u0406\u0441\u0442\u043e\u0440\u0456\u044f</button>\n      <button class=\"l-btn\" type=\"button\" data-list=\"liked\"><span class=\"c\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 20.5s-7.5-4.6-9-9.4C2 7.8 4 5 7 5c1.9 0 3.5 1 5 2.8C13.5 6 15.1 5 17 5c3 0 5 2.8 4 6.1-1.5 4.8-9 9.4-9 9.4z\"/></svg></span>\u0423\u043b\u044e\u0431\u043b\u0435\u043d\u0435</button>\n      <button class=\"l-btn\" type=\"button\" data-list=\"saved\"><span class=\"c\"><svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.9\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M6 3.5h12a1 1 0 0 1 1 1V21l-7-4.5L5 21V4.5a1 1 0 0 1 1-1z\"/></svg></span>\u0412\u0438\u0431\u0440\u0430\u043d\u0435</button>\n    </div>\n    <div class=\"l-filter\" id=\"l-filter\">\n      <button type=\"button\" class=\"active\">\u0423\u0441\u0456</button>\n      <button type=\"button\">\u0424\u0456\u043b\u044c\u043c\u0438</button>\n      <button type=\"button\">\u0421\u0435\u0440\u0456\u0430\u043b\u0438</button>\n      <button type=\"button\">\u041c\u0443\u043b\u044c\u0442\u0444\u0456\u043b\u044c\u043c\u0438</button>\n      <button type=\"button\">\u0410\u043d\u0456\u043c\u0435</button>\n    </div>\n  </section>";

  var host = null, root = null, hdr = null, hbar = null, lists = null, filterEl = null, chipsEl = null;
  var wasLoggedIn = false;
  var activeNav = 'main', activeList = '', activeFilter = 'all';

  function S() { return window.Lampa && Lampa.Storage; }
  function on() { try { return S() ? S().get(KEY, 'true') !== 'false' && S().get(KEY, 'true') !== false : true; } catch (e) { return true; } }
  function $(id) { return root.getElementById ? root.getElementById(id) : root.querySelector('#' + id); }

  /* ---------- the nav: label -> Lampa menu action ---------- */
  var NAV = {
    'Мої списки': 'lists',
    'Головна': 'main',
    'Каталог': 'catalog',
    'Фільми': 'movie',
    'Мультфільми': 'cartoon',
    'Серіали': 'tv',
    'Аніме': 'anime',
    'Релізи': 'relise',
    'Особи': 'myperson'
  };

  function menuItem(action) {
    return document.querySelector('.menu .menu__item.selector[data-action="' + action + '"]') ||
           document.querySelector('.menu__item[data-action="' + action + '"]');
  }
  function enter(node) {
    if (!node) return false;
    try { if (window.$) { window.$(node).trigger('hover:enter'); return true; } } catch (e) {}
    try { node.click(); return true; } catch (e) {}
    return false;
  }
  function source() { try { return String(S().field('source') || 'tmdb'); } catch (e) { return 'tmdb'; } }

  function go(action) {
    if (!window.Lampa) return;
    if (enter(menuItem(action))) return;
    /* the menu may not be built yet: the same activities Lampa's own menu opens */
    try {
      var T = function (k) { return Lampa.Lang.translate(k); };
      if (action === 'main') Lampa.Activity.push({ url: '', title: T('title_main') + ' - ' + source().toUpperCase(), component: 'main', source: source() });
      else if (action === 'movie' || action === 'tv') Lampa.Activity.push({ url: action, title: T(action === 'movie' ? 'menu_movies' : 'menu_tv') + ' - ' + source().toUpperCase(), component: 'category', source: source(), page: 1 });
      else if (action === 'anime') Lampa.Activity.push({ url: 'anime', title: T('menu_anime'), component: 'category', source: 'cub', page: 1 });
      else if (action === 'cartoon') Lampa.Activity.push({ url: 'movie', title: T('menu_multmovie') + ' - ' + source().toUpperCase(), component: 'category', genres: 16, page: 1 });
    } catch (e) {}
  }

  /* ---------- CSS / DOM ---------- */
  function build() {
    if (host) return;
    host = document.createElement('div');
    host.id = 'movily-shell';
    host.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:2147482000;';
    root = host.attachShadow({ mode: 'open' });
    var css = CSS.split('LOGO_DATA').join(LOGO);
    root.innerHTML =
      '<style>' + css + '\n' +
      ':host{all:initial;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}' +
      '*{-webkit-tap-highlight-color:transparent}' +
      'header{position:relative;padding-top:env(safe-area-inset-top,0px)}' +
      'header.search-open{background:rgba(15,15,15,.98)!important;-webkit-backdrop-filter:blur(12px)!important;backdrop-filter:blur(12px)!important}' +
      '.top{padding:7px 15px 1px!important}' +
      '.brand{gap:7px!important;font-size:21px!important}' +
      '.logo{width:26px!important;height:26px!important}' +
      '.actions{gap:12px!important}' +
      '.actions .ico{width:28px!important;height:28px!important}' +
      '.actions .ico svg{width:20px!important;height:20px!important}' +
      '.navtoggle{width:52px!important;height:20px!important;margin-bottom:6px!important;border-radius:10px!important}' +
      '.navtoggle svg{width:16px!important;height:16px!important}' +
      '#lists{gap:12px!important;padding:2px 15px 8px!important}' +
      '.l-icons{gap:20px!important}' +
      '.l-btn{gap:5px!important;font-size:11px!important}' +
      '.l-btn span.c{width:42px!important;height:42px!important}' +
      '.l-btn svg{width:20px!important;height:20px!important}' +
      '.l-filter{max-width:300px!important;gap:6px!important}' +
      '.l-filter button{padding:5px 10px!important;font-size:12.5px!important}' +
      '.card-back{display:none;position:fixed;top:calc(env(safe-area-inset-top,0px) + 8px);left:14px;z-index:2147482001;align-items:center;justify-content:center;gap:8px;min-height:40px;padding:0 15px 0 12px;border:1px solid rgba(255,255,255,.2);border-radius:999px;background:rgba(28,28,30,.82);color:#fff;font:inherit;font-size:14px;font-weight:600;line-height:1;box-shadow:0 3px 14px rgba(0,0,0,.24);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);cursor:pointer;pointer-events:auto;-webkit-tap-highlight-color:transparent}' +
      '.card-back svg{width:18px;height:18px;flex:none}' +
      'header.card-mode{height:0!important;padding:0!important;overflow:visible!important;background:transparent!important;pointer-events:none}' +
      'header.card-mode>*:not(.card-back){display:none!important}' +
      'header.card-mode .card-back{display:inline-flex}' +
      '#toast{z-index:950}' +
      '</style>' +
      HEADER.replace('</header>', LISTS + '<button class="card-back" id="card-back" type="button" aria-label="Назад"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg><span>Назад</span></button></header>') +
      AUTH;
    /* the sign-in window covers the whole screen, not only the header's box */
    document.body.appendChild(host);
    hdr = root.querySelector('header');
    hbar = root.querySelector('.hbar');
    lists = root.getElementById('lists');
    filterEl = root.getElementById('l-filter');
    chipsEl = filterEl;
    /* nothing of the mock's demo state: the real one is read from Lampa */
    root.querySelectorAll('#nav a').forEach(function (a) { a.classList.remove('active'); });
  }

  var cachedH = 0, lastTop = -1;
  function setTop(v) {
    if (v === lastTop) return;
    lastTop = v;
    document.documentElement.style.setProperty('--movily-top', v + 'px');
  }
  function measure() {
    if (!hdr) return;
    if (hdr.classList.contains('card-mode')) {
      document.documentElement.style.setProperty('--movily-hbar', '0px');
      setTop(0);
      return;
    }
    cachedH = hdr.offsetHeight;
    var barHeight = hbar.offsetHeight;
    hdr.style.setProperty('--hbar', barHeight + 'px');
    document.documentElement.style.setProperty('--movily-hbar', barHeight + 'px');
    /* Keep the page below every visible part of the compact header. The list
       buttons and filters remain visible when the main menu is collapsed. */
    var navwrap = root && root.getElementById('navwrap');
    if (navwrap && navwrap.classList.contains('closed')) {
      var toggle = root.getElementById('navtoggle');
      var toggleStyle = toggle ? getComputedStyle(toggle) : null;
      var toggleSpace = toggle ? toggle.offsetHeight + parseFloat(toggleStyle.marginTop || 0) + parseFloat(toggleStyle.marginBottom || 0) : 0;
      var safeTop = parseFloat(getComputedStyle(hdr).paddingTop) || 0;
      setTop(safeTop + hbar.offsetHeight + toggleSpace + (lists ? lists.offsetHeight : 0));
    } else setTop(cachedH);
  }

  function syncSearchHeader() {
    if (!hdr || !document.body) return;
    var active = document.body.classList.contains('search--open');
    if (hdr.classList.contains('search-open') === active) return;
    hdr.classList.toggle('search-open', active);
    if (active) { measure(); setTimeout(measure, 80); }
  }

  var STYLE_ID = 'movily-shell-page-css';
  function pageCss() {
    var st = document.getElementById(STYLE_ID);
    if (!st) { st = document.createElement('style'); st.id = STYLE_ID; (document.head || document.documentElement).appendChild(st); }
    /* Lampa's own header goes away, the pages start under the Movily header */
    st.textContent = [
      'html.movily-shell .head,html.movily-shell .head__menu-icon,html.movily-shell #snack-header-dock,html.movily-shell .snack-hbtn,html.movily-shell .navigation-bar,html.movily-shell .agnative-leftdock,html.movily-shell .agnative-topnav-shell,html.movily-shell .agnative-topnav-rightdock{display:none!important}',
      'html.movily-shell .wrap__content{padding-top:var(--movily-top,0px)!important;transition:translate .38s cubic-bezier(.4,0,.2,1)!important}',
      'html.movily-shell.movily-card-page .wrap__content,html.movily-shell.movily-card-page body.stv-float-head .wrap__content{padding-top:0!important}',
      'html.movily-shell .activity .scroll:not(.scroll--horizontal) > .scroll__content{padding-top:0!important}',
      'html.movily-shell body.stv-float-head .wrap__content{padding-top:var(--movily-top,0px)!important}',
      'html.movily-shell.movily-card-page body.stv-float-head .wrap__content{padding-top:0!important}',
      'html.movily-shell.movily-header-collapsed:not(.movily-card-page) .wrap__content{translate:0 calc(-1 * var(--movily-hbar,0px))!important}',
      '@supports not (translate:0 1px){html.movily-shell.movily-header-collapsed:not(.movily-card-page) .wrap__content{position:relative!important;top:calc(-1 * var(--movily-hbar,0px))!important}}',
      'html.movily-shell body.search--open .main-search .head-backward{display:none!important}',
      'html.movily-shell body.search--open .main-search .search-looking{display:none!important}',
      'html.movily-shell body.search--open .main-search .search__keypad{padding-top:max(var(--movily-top,62px),calc(env(safe-area-inset-top,0px) + 62px))!important;padding-left:0!important;padding-right:0!important}',
      'html.movily-shell body.search--open .main-search .search__keypad .simple-keyboard{display:flex!important;align-items:center!important;gap:10px!important;height:44px!important;width:100%!important;margin:6px 0 10px!important;padding:0 15px!important;border-radius:0!important;background:#272727!important;color:#aaa!important;box-sizing:border-box!important}',
      'html.movily-shell body.search--open .main-search .search__keypad .simple-keyboard::before{content:\'\'!important;display:block!important;flex:none!important;width:20px!important;height:20px!important;background:url("data:image/svg+xml;utf8,<svg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'%23aaa\' stroke-width=\'2.4\' stroke-linecap=\'round\'><circle cx=\'10.5\' cy=\'10.5\' r=\'6.8\'/><path d=\'M20.5 20.5l-5.2-5.2\'/></svg>") center/contain no-repeat!important}',
      'html.movily-shell body.search--open .main-search .search__keypad .simple-keyboard-input{display:block!important;flex:1 1 auto!important;min-width:0!important;width:auto!important;height:100%!important;margin:0!important;padding:0!important;border:0!important;outline:0!important;border-radius:0!important;background:none!important;color:#fff!important;-webkit-text-fill-color:#fff!important;font:inherit!important;font-size:16px!important;-webkit-appearance:none!important;appearance:none!important}',
      'html.movily-shell body.search--open .main-search .search__keypad .simple-keyboard-input:focus,html.movily-shell body.search--open .main-search .search__keypad .simple-keyboard-input.focus{box-shadow:none!important;outline:none!important}',
      'html.movily-shell body.search--open .main-search .search__keypad .simple-keyboard-input::placeholder{color:#aaa!important;opacity:1!important}',
      'html.movily-shell body.search--open .main-search .search__keypad .simple-keyboard-buttons{display:none!important}'
    ].join('\n');
  }

  function apply() {
    var yes = on();
    document.documentElement.classList.toggle('movily-shell', yes);
    document.documentElement.classList.remove('movily-header-collapsed');
    if (hdr) hdr.classList.remove('hide');
    if (yes) { build(); host.style.display = ''; pageCss(); measure(); syncSearchHeader(); syncActive(); syncUser(); dropOld(); setTimeout(dropOld, 800); setTimeout(dropOld, 2500); }
    else {
      document.documentElement.classList.remove('movily-card-page');
      if (host) host.style.display = 'none';
    }
    try { if (window.Lampa && Lampa.Layer && Lampa.Layer.update) Lampa.Layer.update(); } catch (e) {}
  }

  /* ---------- which pill is lit, from the real activity ---------- */
  function currentAction() {
    try {
      var a = Lampa.Activity.active();
      if (!a) return 'main';
      var c = a.component, p = a;
      if (c === 'main') return 'main';
      if (c === 'favorite' || c === 'bookmarks' || c === 'watch_history') return 'lists';
      if (c === 'relise') return 'relise';
      if (c === 'myperson' || c === 'person' || c === 'persons') return 'myperson';
      if (c === 'catalog' || c === 'collections') return 'catalog';
      if (c === 'category' || c === 'category_full') {
        if (p.genres === 16 || String(p.genres) === '16') return 'cartoon';
        if (p.url === 'anime') return 'anime';
        if (p.url === 'movie') return 'movie';
        if (p.url === 'tv') return 'tv';
      }
    } catch (e) {}
    return '';
  }
  function isCardPage() {
    try {
      var a = Lampa.Activity.active();
      return !!a && a.component === 'full';
    } catch (e) { return false; }
  }
  function syncActive() {
    if (!root) return;
    var cardPage = isCardPage();
    if (hdr) {
      hdr.classList.toggle('card-mode', cardPage);
      if (cardPage) {
        hdr.classList.remove('hide');
        document.documentElement.classList.remove('movily-header-collapsed');
      }
    }
    document.documentElement.classList.toggle('movily-card-page', cardPage && on());
    var act = currentAction();
    root.querySelectorAll('#nav a').forEach(function (a) {
      a.classList.toggle('active', NAV[a.textContent.trim()] === act);
    });
    var listsOn = act === 'lists';
    /* the search field lives on Home only: every other screen has Lampa's own search through the field's Enter */
    var sb = root.querySelector('label.search');
    if (sb) sb.style.display = act === 'main' ? '' : 'none';
    lists.classList.toggle('show', listsOn);
    if (!listsOn) { filterEl.classList.remove('show'); activeList = ''; root.querySelectorAll('.l-btn').forEach(function (b) { b.classList.remove('active'); }); }
    else {
      var t = '';
      try { var a2 = Lampa.Activity.active(); t = a2.type || (a2.component === 'watch_history' ? 'history' : ''); } catch (e) {}
      root.querySelectorAll('.l-btn').forEach(function (b) {
        var m = { history: 'history', like: 'liked', book: 'saved' }[t];
        b.classList.toggle('active', b.dataset.list === m);
      });
      filterEl.classList.toggle('show', !!t);
    }
    measure();
  }

  /* ---------- «Мої списки» ---------- */
  var TYPE = { history: 'history', liked: 'like', saved: 'book' };
  function openList(name) {
    var type = TYPE[name];
    activeList = name;
    activeFilter = 'all';
    root.querySelectorAll('#l-filter button').forEach(function (b, i) { b.classList.toggle('active', i === 0); });
    try {
      if (type === 'history') Lampa.Activity.push(Object.assign({ url: '', page: 1 }, Lampa.Favorite.historyActivity()));
      else Lampa.Activity.push({ url: '', title: type === 'book' ? Lampa.Lang.translate('title_book') : Lampa.Lang.translate('title_like'), component: 'favorite', type: type, page: 1 });
    } catch (e) {}
  }

  /* the chips filter the cards Lampa's own screen shows */
  var CHIP = ['all', 'movie', 'tv', 'cartoon', 'anime'];
  function kind(c) {
    if (!c) return 'movie';
    var ids = c.genre_ids || (c.genres || []).map(function (g) { return g.id; }) || [];
    var cartoon = ids.indexOf(16) >= 0;
    var jp = (c.original_language || '') === 'ja';
    if (cartoon && jp) return 'anime';
    if (cartoon) return 'cartoon';
    return (c.name || c.number_of_seasons || c.first_air_date) && !c.title ? 'tv' : 'movie';
  }
  function applyFilter() {
    var cards = document.querySelectorAll('.activity--active .card');
    for (var i = 0; i < cards.length; i++) {
      var d = null;
      try { d = cards[i].card_data || (window.$ && window.$(cards[i]).data('card')) || null; } catch (e) {}
      var show = activeFilter === 'all' || (d && kind(d) === activeFilter);
      cards[i].style.display = show ? '' : 'none';
    }
    try { Lampa.Layer.update(); } catch (e) {}
  }

  /* ---------- sign-in: Lampa's own CUB device code ---------- */
  var CUB_HOSTS = ['cub.best', 'cub.black'];
  function loggedIn() {
    try { var p = Lampa.Account.Permit; return !!(p && p.account && p.account.token); } catch (e) { return false; }
  }
  function email() { try { return Lampa.Account.Permit.account.email || S().get('account_email', '') || ''; } catch (e) { return ''; } }
  var PERSON = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="8.2" r="4.2"/><path d="M3.8 21c0-4.2 3.7-6.6 8.2-6.6s8.2 2.4 8.2 6.6c0 .6-.4 1-1 1H4.8c-.6 0-1-.4-1-1z"/></svg>';
  function avatarUrl() {
    try {
      var ic = Lampa.Account.Permit.account.profile.icon;
      if (ic) return String(Lampa.Utils.protocol()) + String(Lampa.Manifest.cub_domain) + '/img/profiles/' + ic + '.png';
    } catch (e) {}
    return '';
  }
  var lastUserKey = null;
  function syncUser() {
    if (!root) return;
    var btn = root.getElementById('profile');
    var yes = loggedIn();
    var url = yes ? avatarUrl() : '';
    var key = yes + '|' + url;
    if (key === lastUserKey) return;           /* nothing changed: don't touch the DOM */
    lastUserKey = key;
    btn.classList.toggle('on', yes);
    btn.title = yes ? email() : 'Увійти';
    btn.innerHTML = url ? '<img alt="" src="' + url + '">' : PERSON;
    wasLoggedIn = yes;
  }

  /* the profile menu: switch profile / sign out (only when signed in) */
  function closeMenu() { var m = root && root.getElementById('a-menu'); if (m) m.classList.remove('show'); }
  function openMenu() {
    var m = root.getElementById('a-menu');
    m.innerHTML = '<div class="who"></div><button type="button" data-a="profile">Змінити профіль</button><button type="button" data-a="settings">Акаунт</button><button type="button" data-a="out">Вийти з акаунта</button>';
    m.querySelector('.who').textContent = email() || 'CUB';
    m.classList.add('show');
  }

  function deviceAdd(code) {
    /* the same request Lampa makes (Api.url() + 'device/add'), with the same fallbacks to the other host */
    var tries = [];
    try { tries.push(String(Lampa.Utils.protocol()) + String(Lampa.Manifest.cub_domain) + '/api/device/add'); } catch (e) {}
    CUB_HOSTS.forEach(function (h) { tries.push('https://' + h + '/api/device/add'); });
    tries = tries.filter(function (u, i) { return u.indexOf('undefined') < 0 && tries.indexOf(u) === i; });
    var idx = 0;
    function next() {
      if (idx >= tries.length) { var e = new Error('net'); e.code = 'cub/network'; return Promise.reject(e); }
      var url = tries[idx++];
      return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'code=' + encodeURIComponent(code) })
        .then(function (r) {
          if (!r.ok && (r.status === 400 || r.status === 415 || r.status === 422))
            return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: parseInt(code, 10) }) });
          return r;
        })
        .then(function (r) {
          return r.json().catch(function () { return null; }).then(function (d) {
            if (r.ok && d && (d.token || d.access_token)) return d;
            var e = new Error('bad'); e.code = 'cub/bad-code'; throw e;
          });
        })
        .catch(function (e) { if (e && e.code === 'cub/bad-code') throw e; return next(); });
    }
    return next();
  }

  function wireAuth() {
    var auth = root.getElementById('auth');
    var openBtn = root.querySelector('.actions .login');
    var alertBox = root.getElementById('a-alert');
    var cells = [].slice.call(root.querySelectorAll('#a-code .a-cell'));
    var submitBtn = root.getElementById('a-cub-submit'), submitText = root.getElementById('a-cub-text');
    var code = '', busy = false, lastFocus = null;

    function openAuth() { setView(false); lastFocus = document.activeElement; auth.classList.add('open'); auth.setAttribute('aria-hidden', 'false'); document.documentElement.style.overflow = 'hidden'; }
    function closeAuth() { auth.classList.remove('open'); auth.setAttribute('aria-hidden', 'true'); document.documentElement.style.overflow = ''; try { if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true }); } catch (e) {} }
    function showAlert(m, ok) { alertBox.textContent = m; alertBox.classList.toggle('ok', !!ok); alertBox.classList.add('show'); }
    function hideAlert() { alertBox.classList.remove('show'); }
    function renderCode(bad) {
      cells.forEach(function (c, i) {
        var ch = code[i];
        c.textContent = ch || '-';
        c.classList.toggle('on', !!ch);
        c.classList.toggle('cur', i === Math.min(code.length, 5) && !bad);
        c.classList.toggle('bad', !!bad);
      });
    }
    function setView(cub) { auth.classList.toggle('cub', !!cub); hideAlert(); if (cub) { code = ''; renderCode(); } }
    function push(k) {
      if (busy) return; hideAlert();
      if (k === 'del') code = code.slice(0, -1);
      else if (k === 'ok') { submit(); return; }
      else if (/^\d$/.test(k) && code.length < 6) {
        code += k; renderCode();
        var c = cells[code.length - 1]; c.classList.add('pop'); setTimeout(function () { c.classList.remove('pop'); }, 140);
        if (code.length === 6) setTimeout(submit, 180);
        return;
      }
      renderCode();
    }

    function submit() {
      if (busy) return; hideAlert();
      if (code.length !== 6) { showAlert('Введіть 6-значний код із cub.best/add'); return; }
      busy = true; submitBtn.disabled = true; submitBtn.classList.add('loading'); submitText.textContent = 'Входимо…';
      deviceAdd(code).then(function (d) {
        /* exactly what Lampa's own sign-in stores, then it reloads and Lampa picks the account up */
        S().set('account', d, true);
        S().set('account_email', d.email || (d.user && d.user.email) || '', true);
        showAlert('Успішний вхід!', true);
        setTimeout(function () { window.location.reload(); }, 700);
      }).catch(function (e) {
        var bad = e && e.code === 'cub/bad-code';
        showAlert(bad ? 'Код невірний або застарів. Отримайте новий на cub.best/add' : 'Не вдалося з’єднатися з CUB. Перевірте інтернет і спробуйте ще раз');
        code = ''; renderCode(bad); setTimeout(function () { renderCode(); }, 900);
      }).then(function () { busy = false; submitBtn.disabled = false; submitBtn.classList.remove('loading'); submitText.textContent = 'Увійти'; });
    }

    root.getElementById('a-close').addEventListener('click', closeAuth);
    root.getElementById('a-wrap').addEventListener('click', function (e) { if (e.target === e.currentTarget) closeAuth(); });
    root.getElementById('a-pad').addEventListener('click', function (e) { var b = e.target.closest('button[data-k]'); if (b) push(b.dataset.k); });
    root.getElementById('a-cub-open').addEventListener('click', function () { setView(true); });
    root.getElementById('a-cub-back').addEventListener('click', function () { setView(false); });
    submitBtn.addEventListener('click', submit);
    document.addEventListener('keydown', function (e) {
      if (!auth.classList.contains('open')) return;
      if (e.key === 'Escape') { closeAuth(); return; }
      if (!auth.classList.contains('cub') || e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^\d$/.test(e.key)) { push(e.key); e.preventDefault(); e.stopPropagation(); }
      else if (e.key === 'Backspace') { push('del'); e.preventDefault(); e.stopPropagation(); }
      else if (e.key === 'Enter') { submit(); e.preventDefault(); e.stopPropagation(); }
    }, true);
    document.addEventListener('paste', function (e) {
      if (!auth.classList.contains('cub')) return;
      var d = ((e.clipboardData || window.clipboardData).getData('text') || '').replace(/\D/g, '').slice(0, 6);
      if (d) { code = d; renderCode(); e.preventDefault(); if (d.length === 6) setTimeout(submit, 180); }
    });

    openBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (!loggedIn()) { closeMenu(); openAuth(); return; }
      var m = root.getElementById('a-menu');
      if (m.classList.contains('show')) closeMenu(); else openMenu();
    });
    root.getElementById('a-menu').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-a]'); if (!b) return;
      closeMenu();
      var a = b.dataset.a;
      try {
        if (a === 'out') Lampa.Account.logoff({ email: email() });
        else if (a === 'profile') { if (Lampa.Account.Profile && Lampa.Account.Profile.select) Lampa.Account.Profile.select(function () {}); else Lampa.Settings.open('account'); }
        else Lampa.Settings.open('account');
      } catch (er) {}
    });
    root.addEventListener('click', function (e) { if (!e.target.closest('#a-menu') && !e.target.closest('#profile')) closeMenu(); });
  }


  /* the old Snack TV chrome (bottom/top bar and the floating left dock) is removed from the page for good;
     Lampa's own .head and .menu stay in place (the menu actions, search and settings go through them) */
  var OLD = '.navigation-bar,.agnative-leftdock,#snack-header-dock,.agnative-topnav-shell,.agnative-topnav-rightdock,#agnative-topnav-clock,.agnative-control-panel';
  function dropOld() {
    if (!on()) return;
    var n = document.querySelectorAll(OLD);
    for (var i = 0; i < n.length; i++) if (n[i].parentNode) n[i].parentNode.removeChild(n[i]);
  }

  /* ---------- wiring ---------- */
  function wire() {
    root.getElementById('card-back').addEventListener('click', function () {
      try {
        if (Lampa.Activity && typeof Lampa.Activity.backward === 'function') Lampa.Activity.backward();
        else history.back();
      } catch (e) { try { history.back(); } catch (ignore) {} }
    });
    /* navigation pills */
    root.querySelectorAll('#nav a').forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        var act = NAV[a.textContent.trim()];
        if (!act) return;
        if (act === 'lists') {
          /* the screen of lists: the three buttons below choose which one */
          root.querySelectorAll('#nav a').forEach(function (x) { x.classList.toggle('active', x === a); });
          lists.classList.add('show');
          measure();
          return;
        }
        go(act);
      });
    });
    /* the three list buttons and the chips */
    root.querySelectorAll('.l-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        root.querySelectorAll('.l-btn').forEach(function (x) { x.classList.toggle('active', x === b); });
        filterEl.classList.add('show');
        openList(b.dataset.list);
        setTimeout(measure, 50);
      });
    });
    var chips = [].slice.call(filterEl.querySelectorAll('button'));
    chips.forEach(function (c, i) {
      c.addEventListener('click', function () {
        chips.forEach(function (x) { x.classList.toggle('active', x === c); });
        activeFilter = CHIP[i] || 'all';
        applyFilter();
      });
    });
    /* Search opens Lampa's original search activity. */
    /* the gear: Lampa's settings */
    /* Lampa creates its own search input each time the page opens: give it the Home bar's placeholder. */
    (function () {
      var PH = 'Пошук фільмів і серіалів';
      function fix() {
        var i = document.getElementById('orsay-keyboard');
        if (i && i.getAttribute('placeholder') !== PH) { i.setAttribute('placeholder', PH); i.setAttribute('aria-label', 'Пошук'); i.setAttribute('inputmode', 'search'); i.setAttribute('enterkeyhint', 'search'); }
      }
      try {
        new MutationObserver(function () { if (document.body.classList.contains('search--open')) fix(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
      } catch (e) {}
      document.addEventListener('focusin', fix, true);
    })();
    try { new MutationObserver(syncSearchHeader).observe(document.body, { attributes: true, attributeFilter: ['class'] }); } catch (e) {}
    syncSearchHeader();
    var searchAction = root.getElementById('search-action');
    if (searchAction) searchAction.addEventListener('click', function () {
      try { if (window.Lampa && Lampa.Activity && typeof Lampa.Activity.push === 'function') Lampa.Search && typeof Lampa.Search.open === 'function' ? Lampa.Search.open() : Lampa.Activity.push({ url: '', title: 'Пошук', component: 'search' }); } catch (e) {}
    });
    var gear = root.getElementById('gear');
    gear.addEventListener('click', function () {
      var s = document.querySelector('.open--settings');
      if (s) { enter(s) || s.click(); return; }
      go('settings');
    });
    /* the filter button next to the menu: Lampa's filter screen */
    var nf = root.getElementById('navfilter');
    nf.addEventListener('click', function () { nf.setAttribute('aria-pressed', 'false'); go('filter'); });
    /* Keep the content edge aligned with the visible compact header without
       changing page padding during an iOS scroll gesture. */
    var lastY = 0, pendingY = null, raf = 0;
    function setHeaderHidden(hidden) {
      hdr.classList.toggle('hide', hidden);
      document.documentElement.classList.toggle('movily-header-collapsed', hidden && !hdr.classList.contains('card-mode'));
    }
    function applyScroll() {
      raf = 0;
      var y = pendingY; pendingY = null;
      if (y === null) return;
      if (hdr.classList.contains('card-mode')) { setHeaderHidden(false); lastY = y; return; }
      var d = y - lastY, hide = hdr.classList.contains('hide');
      if (y <= 10) { if (hide) setHeaderHidden(false); }
      else if (d > 8) {
        if (!hide) setHeaderHidden(true);
        /* Close the large nav once scrolling starts. This keeps only the compact
           logo/settings row and prevents its background from covering posters. */
        if (wrap && !wrap.classList.contains('closed')) setClosed(true, false);
      }
      else if (d < -8) { if (hide) setHeaderHidden(false); }
      if (Math.abs(d) > 8 || y <= 10) lastY = y;
    }
    function onScroll(el) {
      pendingY = Math.max(0, el.scrollTop || 0);
      if (!raf) raf = requestAnimationFrame(applyScroll);
    }
    document.addEventListener('scroll', function (e) {
      var t = e.target;
      if (t && t.classList && t.classList.contains('scroll') && !t.classList.contains('scroll--horizontal') && t.closest('.activity--active')) onScroll(t);
      else if (t === document) onScroll(document.scrollingElement || document.documentElement);
    }, { passive: true, capture: true });
    /* the collapsible menu */
    var wrap = root.getElementById('navwrap'), tg = root.getElementById('navtoggle');
    function setClosed(closed, save) {
      wrap.classList.toggle('closed', closed);
      tg.setAttribute('aria-expanded', String(!closed));
      tg.setAttribute('aria-label', closed ? 'Показати меню' : 'Сховати меню');
      if (save) try { localStorage.setItem('movily-nav', closed ? 'closed' : 'open'); } catch (e) {}
      setTimeout(measure, 400); measure();
    }
    try {
      /* Migrate old installs once: the compact header is the default state. */
      if (!localStorage.getItem('movily-nav-default-v1')) {
        localStorage.setItem('movily-nav', 'closed');
        localStorage.setItem('movily-nav-default-v1', '1');
      }
      if (localStorage.getItem('movily-nav') === 'closed') setClosed(true, false);
    } catch (e) {}
    tg.addEventListener('click', function () { setClosed(!wrap.classList.contains('closed'), true); });
    /* toast for things the mock-up promised "later": none left, kept for parity */
    wireAuth();
    window.addEventListener('resize', measure);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', measure);
    window.addEventListener('load', measure);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
  }

  /* ---------- the setting ---------- */
  function addSetting() {
    var api = window.Lampa && Lampa.SettingsApi;
    if (!api || typeof api.addParam !== 'function' || api.__movily_shell_setting) return !!(api && api.__movily_shell_setting);
    api.__movily_shell_setting = true;
    api.addParam({
      component: 'interface',
      param: { name: KEY, type: 'trigger', default: true },
      field: { name: 'Шапка Movily', description: 'Шапка, навігація, «Мої списки» та вхід через CUB як у макеті Movily. Вимкніть, щоб повернути шапку Snack TV' },
      onChange: function () { apply(); }
    });
    return true;
  }

  function init() {
    addSetting();
    apply();
    if (on() && root && !root.__wired) { root.__wired = true; wire(); }
    try {
      Lampa.Listener.follow('activity', function () { setTimeout(syncActive, 60); });
      Lampa.Listener.follow('app', function () { setTimeout(syncActive, 200); });
      Lampa.Storage.listener.follow('change', function (e) {
        if (e.name === KEY) { apply(); if (on() && root && !root.__wired) { root.__wired = true; wire(); } }
        if (e.name === 'account' || e.name === 'account_email') syncUser();
      });
      /* cards drawn later: watch only the active screen, and only while a chip filter is on */
      var mo = null, moT = 0;
      Lampa.Listener.follow('activity', function () {
        if (mo) { mo.disconnect(); mo = null; }
        if (activeFilter === 'all' || currentAction() !== 'lists') return;
        setTimeout(function () {
          var box = document.querySelector('.activity--active'); if (!box) return;
          mo = new MutationObserver(function () { clearTimeout(moT); moT = setTimeout(applyFilter, 120); });
          mo.observe(box, { childList: true, subtree: true });
        }, 100);
      });
    } catch (e) {}
  }

  function ready() { return window.Lampa && Lampa.Listener && Lampa.Storage && Lampa.SettingsApi && Lampa.Activity && document.body; }
  (function wait() { if (ready()) init(); else setTimeout(wait, 150); })();
})();


/* ===== movily-perf ===== */
/* Movily performance layer.
   Lampa renders hundreds of cards. The visual skin put will-change, preserve-3d, clip-path,
   multi-layer shadows and backdrop blur on every one of them, which makes scrolling stutter
   on phones. This module keeps the look but removes the per-frame cost:
   - touch devices: no tilt/glare/3D, no permanent will-change, no blur on cards;
   - off-screen rows are skipped by the renderer (content-visibility);
   - while the finger/wheel is scrolling, shadows/filters/transitions are paused. */
(function () {
  'use strict';
  if (window.__movily_perf) return;
  window.__movily_perf = true;

  var ID = 'movily-perf-css';
  var SCROLLING = 'movily-scrolling';
  var TOUCH = 'movily-touch';

  var isTouch = false;
  try {
    isTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints || 0) > 0 ||
      (window.matchMedia && window.matchMedia('(pointer:coarse)').matches);
  } catch (e) {}

  /* Prefix each selector so these rules win over the skin's `body.<class> .card ... !important`. */
  function T(sels, decl) { return sels.split('|').map(function (x) { return 'html body.' + TOUCH + '.' + TOUCH + ':not(#mv) ' + x; }).join(',') + '{' + decl + '}'; }
  function S(sels, decl) { return sels.split('|').map(function (x) { return 'html body.' + SCROLLING + '.' + SCROLLING + ':not(#mv) ' + x; }).join(',') + '{' + decl + '}'; }

  function addCss() {
    if (document.getElementById(ID)) return;
    var s = document.createElement('style');
    s.id = ID;
    s.textContent = [
      /* Skip layout/paint of rows that are far off-screen. */
      '.activity--active .items-line{content-visibility:auto;contain-intrinsic-size:auto 22em}',
      '.activity--active .items-line:nth-child(-n+2){content-visibility:visible}',
      /* A card change must not re-layout the whole page. */
      '.card,.card-episode{contain:layout style}',

      /* Touch devices: remove the expensive hover/3D skin. */
      T('.card|.card-episode', 'will-change:auto!important;transform-style:flat!important;transition:none!important'),
      T('.card.focus|.card.hover|.card.traverse|.card-episode.focus|.card-episode.hover|.card-episode.traverse', 'transform:none!important;box-shadow:none!important'),
      T('.card.focus ~ .card|.card.hover ~ .card', 'transform:none!important'),
      T('.card .card__view|.card-episode .full-episode__img', 'will-change:auto!important;filter:none!important'),
      T('.card .card__view', 'box-shadow:none!important'),
      T('.card *|.card-episode *|.items-line *', '-webkit-backdrop-filter:none!important;backdrop-filter:none!important'),

      /* While scrolling: pause everything that costs paint time. */
      S('.card|.card *|.card-episode|.card-episode *', 'transition:none!important;animation:none!important;box-shadow:none!important;filter:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important'),

      '@media (prefers-reduced-motion:reduce){.card,.card-episode{transition:none!important}}'
    ].join('\n');
    (document.head || document.documentElement).appendChild(s);
  }

  function bindScroll() {
    var timer = 0, on = false;
    function stop() { on = false; timer = 0; if (document.body) document.body.classList.remove(SCROLLING); }
    function bump() {
      if (!document.body) return;
      if (!on) { on = true; document.body.classList.add(SCROLLING); }
      clearTimeout(timer);
      timer = setTimeout(stop, 140);
    }
    var opt = { passive: true, capture: true };
    document.addEventListener('scroll', bump, opt);
    document.addEventListener('touchmove', bump, opt);
    document.addEventListener('wheel', bump, opt);
  }

  function init() {
    if (!document.body) { setTimeout(init, 50); return; }
    if (isTouch) document.body.classList.add(TOUCH);
    addCss();
    bindScroll();
  }
  init();
})();


/* ===== movily-card ===== */
/* Movily title card layout.
   - reactions sit directly under the text logo, in ONE even row (never wrap, shrink to fit);
   - the glass "back" button is a small round icon without a label. */
(function () {
  'use strict';
  if (window.__movily_card) return;
  window.__movily_card = true;

  var ID = 'movily-card-css';
  function P(sels, decl) { return sels.split('|').map(function (x) { return 'html body.stv:not(#mv) ' + x; }).join(',') + '{' + decl + '}'; }

  function addCss() {
    if (document.getElementById(ID)) return;
    var s = document.createElement('style');
    s.id = ID;
    s.textContent = [
      /* order: logo/title, reactions, meta, buttons, description */
      P('.full-start-new__right', 'display:flex!important;flex-direction:column!important'),
      P('.full-start-new__title', 'order:1!important'),
      P('.full-start-new__reactions', 'order:2!important;display:flex!important;flex-wrap:nowrap!important;justify-content:center!important;align-items:center!important;gap:clamp(4px,1.6vw,8px)!important;margin:2px 0 12px!important;padding:0 8px!important;min-height:0!important;width:100%!important;box-sizing:border-box!important;overflow:visible!important'),
      P('.full-start-new__reactions > div', 'flex:1 1 0!important;min-width:0!important;max-width:84px!important;padding:0!important;margin:0!important'),
      /* every reaction pill identical in size, content centred */
      P('.full-start-new__reactions .reaction', 'width:100%!important;box-sizing:border-box!important;justify-content:center!important;padding:.42em .3em!important;gap:.15em;white-space:nowrap'),
      P('.full-start-new__reactions .reaction__icon', 'flex:none;width:1.35em!important;height:1.35em!important'),
      P('.full-start-new__reactions .reaction__count', 'padding:0 .2em!important;font-size:.95em!important;min-width:0'),
      /* plain title under the text logo: visible, centred, same width as the reactions row */
      P('.full-start-new__title.stv-has-logo', 'font-size:clamp(16px,4.6vw,22px)!important;line-height:1.2!important;color:#fff!important;display:flex!important;flex-direction:column!important;align-items:center!important;text-align:center!important;gap:8px!important;width:100%!important;box-sizing:border-box!important;padding:0 8px!important'),
      P('.full-start-new__title .snack-title-text', 'display:block!important;order:2!important;width:100%!important;font-size:clamp(16px,4.6vw,22px)!important;line-height:1.2!important;color:#fff!important;font-weight:800!important;text-align:center!important;margin:0!important;overflow:hidden;text-overflow:ellipsis;display:-webkit-box!important;-webkit-line-clamp:2;-webkit-box-orient:vertical'),
      /* favourites heart */
      P('.button--movily-like', 'cursor:pointer'),
      P('.button--movily-like svg', 'width:22px;height:22px;display:block;fill:transparent;stroke:currentColor;transition:fill .18s,stroke .18s,transform .18s'),
      P('.button--movily-like.is-on svg', 'fill:#ff3b5c;stroke:#ff3b5c'),
      P('.button--movily-like.is-pop svg', 'transform:scale(1.25)'),
      P('.stv-meta', 'order:3!important'),
      P('.full-start-new__buttons', 'order:4!important'),
      P('.stv-desc', 'order:5!important')
    ].join('\n');
    (document.head || document.documentElement).appendChild(s);
  }

  /* glass round back button, inside the shell's shadow root */
  var BACK_CSS = [
    '.card-back{width:42px!important;height:42px!important;min-height:0!important;padding:0!important;gap:0!important;border-radius:50%!important;',
    'background:rgba(255,255,255,.14)!important;border:1px solid rgba(255,255,255,.28)!important;',
    '-webkit-backdrop-filter:blur(22px) saturate(180%)!important;backdrop-filter:blur(22px) saturate(180%)!important;',
    'box-shadow:inset 0 1px 0 rgba(255,255,255,.35),inset 0 -1px 0 rgba(255,255,255,.06),0 4px 16px rgba(0,0,0,.28)!important;',
    'left:14px!important}',
    '.card-back span{display:none!important}',
    '.card-back svg{width:20px!important;height:20px!important;margin-right:2px}'
  ].join('');

  function patchBack() {
    var all = document.querySelectorAll('*'), done = false;
    for (var i = 0; i < all.length; i++) {
      var sr = all[i].shadowRoot;
      if (!sr) continue;
      if (!sr.getElementById('card-back')) continue;
      if (!sr.getElementById('movily-card-back-css')) {
        var st = document.createElement('style');
        st.id = 'movily-card-back-css';
        st.textContent = BACK_CSS;
        sr.appendChild(st);
      }
      done = true;
    }
    return done;
  }

  /* ---------- favourites heart, right after the bookmark ---------- */
  var HEART = '<svg viewBox="0 0 24 24" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M12 21s-7.5-4.7-9.6-9.3C.8 8.2 2.7 4.5 6.3 4.5c2 0 3.5 1.1 4.2 2.4h3c.7-1.3 2.2-2.4 4.2-2.4 3.6 0 5.5 3.7 3.9 7.2C19.5 16.3 12 21 12 21z" transform="translate(0 .3)"/></svg>';
  function activeCard() {
    try { var a = Lampa.Activity.active(); return a && a.component === 'full' ? a.card : null; } catch (e) { return null; }
  }
  function isLiked(card) {
    try { return !!(card && Lampa.Favorite.check(card).like); } catch (e) { return false; }
  }
  function paint(btn, card) {
    btn.classList.toggle('is-on', isLiked(card));
    btn.setAttribute('aria-pressed', isLiked(card) ? 'true' : 'false');
  }
  function toast(t) { try { Lampa.Noty.show(t); } catch (e) {} }
  function ensureHeart() {
    var card = activeCard();
    if (!card) return;
    var box = document.querySelector('.activity--active .full-start-new__buttons');
    if (!box) return;
    var b = box.querySelector('.button--movily-like');
    if (!b) {
      var book = box.querySelector('.button--book');
      if (!book) return;
      b = document.createElement('div');
      b.className = 'full-start__button selector button--movily-like';
      b.setAttribute('role', 'button');
      b.setAttribute('aria-label', 'В улюблене');
      b.setAttribute('title', 'В улюблене');
      b.innerHTML = HEART;
      var lastTap = 0;
      var act = function (e) {
        var now = Date.now();
        if (now - lastTap < 350) return;
        lastTap = now;
        if (e && e.type === 'click' && e.preventDefault) e.preventDefault();
        var c = activeCard();
        if (!c) return;
        try {
          var added = Lampa.Favorite.toggle('like', c);
          paint(b, c);
          b.classList.add('is-pop');
          setTimeout(function () { b.classList.remove('is-pop'); }, 220);
          toast(added ? 'Додано в улюблене' : 'Прибрано з улюбленого');
        } catch (err) {}
      };
      if (window.jQuery) window.jQuery(b).on('hover:enter click', act);
      else { b.addEventListener('click', act); }
      book.parentNode.insertBefore(b, book.nextSibling);
    } else if (b.previousElementSibling && !b.previousElementSibling.classList.contains('button--book')) {
      var bk = box.querySelector('.button--book');
      if (bk) bk.parentNode.insertBefore(b, bk.nextSibling);
    }
    paint(b, card);
  }
  function watchHeart() {
    var timer = 0;
    function run() { timer = 0; try { ensureHeart(); } catch (e) {} }
    function sched() { if (!timer) timer = setTimeout(run, 80); }
    try {
      new MutationObserver(sched).observe(document.body, { childList: true, subtree: true });
      Lampa.Listener.follow('activity', sched);
      Lampa.Listener.follow('full', sched);
      Lampa.Listener.follow('state:changed', sched);
    } catch (e) {}
    sched();
  }
  var wt = setInterval(function () {
    if (window.Lampa && Lampa.Listener && Lampa.Favorite && document.body) { clearInterval(wt); watchHeart(); }
  }, 300);

  addCss();
  var tries = 0;
  var t = setInterval(function () { if (patchBack() || ++tries > 60) clearInterval(t); }, 500);
})();


    try {
      if (window.__movilyRevealInterface) window.__movilyRevealInterface();
      else document.documentElement.classList.add('movily-interface-ready');
    } catch (e) {}
  }
  function ready() { return window.Lampa && Lampa.Listener && Lampa.Storage && Lampa.Settings && Lampa.Template; }
  function start() {
    if (window.appready) run();
    else Lampa.Listener.follow('app', function (e) { if (e.type === 'ready') run(); });
  }
  if (ready()) start();
  else { var t = setInterval(function () { if (ready()) { clearInterval(t); start(); } }, 200); }
})();
