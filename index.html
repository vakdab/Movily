(function () {
    'use strict';

    // Movily Player — стиль і модулі вбудованого плеєра для Lampa.
    if (window.__movily_lampa_player_plugin) return;
    window.__movily_lampa_player_plugin = true;

    window.lampa_settings = window.lampa_settings || {};
    window.lampa_settings.disable_features = window.lampa_settings.disable_features || {};

    var base = 'https://movily.cc.cd/';
    var files = [
        'plugin/dist/moon-interface-v54.js?player-style-v1',
        'plugin/dist/pipfs.js?player-style-v1',
        'plugin/dist/movily-shaka.js?player-style-v1'
    ];

    function load(src) {
        if (document.querySelector('script[data-movily-player="' + src.split('?')[0] + '"]')) return;
        var script = document.createElement('script');
        script.src = base + src;
        script.async = false;
        script.setAttribute('data-movily-player', src.split('?')[0]);
        (document.head || document.documentElement).appendChild(script);
    }

    function start() {
        files.forEach(load);
        window.MovilyPlayerPlugin = {
            version: '2.0.0',
            style: 'moon-interface',
            pip: true,
            hls: 'shaka'
        };
    }

    // Плагін може завантажитися до готовності Lampa, тому чекаємо appready.
    if (window.appready || (window.Lampa && Lampa.Player && Lampa.PlayerVideo)) start();
    else if (window.Lampa && Lampa.Listener) {
        Lampa.Listener.follow('app', function (event) {
            if (event.type === 'ready') start();
        });
        setTimeout(start, 1200);
    } else {
        setTimeout(start, 500);
    }
})();
