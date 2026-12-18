(function () {
    'use strict';

    if (window.__movily_hide_hero_watch) return;
    window.__movily_hide_hero_watch = true;

    var style = document.createElement('style');
    style.id = 'movily-hide-hero-watch';
    style.textContent = [
        'html body .mobui-hero__bottom > .mobui-hero__watch,',
        'html body .mobui-hero-skel__watch { display: none !important; visibility: hidden !important; }',
        'html body .mobui-hero__bottom { justify-content: flex-end !important; }',
        'body.mobui .mobui-online__watch { display: none !important; visibility: hidden !important; }',
        'body.mobui .full-start-new__buttons > .button--play,',
        'body.mobui .full-start__buttons > .button--play { display: none !important; visibility: hidden !important; }'
    ].join('\n');
    (document.head || document.documentElement).appendChild(style);
})();
