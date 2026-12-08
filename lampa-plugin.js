(function () {
    'use strict';

    // Movily Player — мінімальний сумісний плагін для Lampa.
    // Коренева адреса навмисно повертає JavaScript, щоб Lampa визнавала плагін.
    window.lampa_settings = window.lampa_settings || {};
    window.lampa_settings.disable_features = window.lampa_settings.disable_features || {};

    // Плеєр Lampa залишається штатним; цей плагін не додає каталогів,
    // джерел або сторонніх запитів.
    window.MovilyPlayerPlugin = {
        version: '1.0.0',
        player: 'https://movily.cc.cd/player'
    };
})();
