(function () {
    'use strict';

    // Movily Player-only: тільки оформлення та функції вбудованого плеєра Lampa.
    // Не підключає moon-interface, Snack TV, шапку, каталог або головну сторінку.
    if (window.__movily_lampa_player_only) return;
    window.__movily_lampa_player_only = true;

    var base = new URL('.', document.baseURI).href;
    var files = [
        'plugin/src-modules/lampa-mobile-apple.js?player-only-v2',
        'plugin/src-modules/movily-player-next.js?player-only-v2',
        'plugin/src-modules/movily-stream-url.js?player-only-v2',
        'plugin/src-modules/movily-player-voices.js?player-only-v2',
        'plugin/src-modules/movily-player-ui.js?player-only-v2',
        'plugin/dist/pipfs.js?player-only-v2',
        'plugin/dist/movily-shaka.js?player-only-v2'
    ];

    function load(path) {
        var key = path.split('?')[0];
        if (document.querySelector('script[data-movily-player-only="' + key + '"]')) return;
        var script = document.createElement('script');
        script.src = base + path;
        script.async = false;
        script.setAttribute('data-movily-player-only', key);
        (document.head || document.documentElement).appendChild(script);
    }

    function start() {
        files.forEach(load);
        window.MovilyPlayerPlugin = {
            version: '2.1.0',
            mode: 'player-only',
            interface: false,
            catalog: false,
            pip: true,
            hls: 'shaka'
        };
    }

    if (window.appready || (window.Lampa && window.Lampa.PlayerVideo)) start();
    else if (window.Lampa && window.Lampa.Listener) {
        window.Lampa.Listener.follow('app', function (event) {
            if (event.type === 'ready') start();
        });
        setTimeout(start, 1200);
    } else {
        setTimeout(start, 500);
    }
})();
