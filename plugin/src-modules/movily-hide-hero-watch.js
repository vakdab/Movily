(function () {
    'use strict';

    if (window.__movily_hide_hero_watch) return;
    window.__movily_hide_hero_watch = true;

    var style = document.createElement('style');
    style.id = 'movily-hide-hero-watch';
    style.textContent = [
        '.mobui-hero__watch,',
        '.mobui-hero-skel__watch { display: none !important; }',
        '.mobui-hero__bottom { justify-content: flex-end !important; }'
    ].join('\n');
    (document.head || document.documentElement).appendChild(style);
})();
