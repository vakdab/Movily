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
