/* Movily: озвучки зовнішніх source-плагінів у штатному меню «Аудіодоріжки».
   UAFresh/L-vid віддають озвучки як окремі group/URL, а не як embedded HLS audio tracks. */
(function () {
  'use strict';
  if (window.__movily_player_voices) return;
  window.__movily_player_voices = true;

  function L() { return window.Lampa; }
  function sourceItems() {
    var out = [];
    try {
      var nodes = document.querySelectorAll('.uakino-online__item');
      for (var i = 0; i < nodes.length; i++) {
        var item = window.jQuery ? window.jQuery(nodes[i]).data('item') : null;
        if (item && item.group && item.episode != null) out.push(item);
      }
    } catch (e) {}
    return out;
  }
  function number(v) { return v == null || v === '' ? null : parseInt(v, 10); }
  function current() {
    try { return L().Player.playdata() || {}; } catch (e) { return {}; }
  }
  function sameEpisode(item, play) {
    return number(item.season) === number(play.season) && number(item.episode) === number(play.episode);
  }
  function directUrl(item) {
    return item && item.stream && item.stream.url || item && typeof item.url === 'string' && item.url || '';
  }
  function makePlaylist(items, group, oldList) {
    var byEpisode = {};
    (oldList || []).forEach(function (item) {
      if (item && item.episode != null) byEpisode[item.episode] = item;
    });
    return items.filter(function (item) {
      return item.group === group && directUrl(item);
    }).sort(function (a, b) {
      return number(a.episode) - number(b.episode);
    }).map(function (item) {
      var old = byEpisode[item.episode] || {};
      var out = {};
      Object.keys(old).forEach(function (key) {
        if (key !== 'url' && key !== 'playlist' && key !== 'selected') out[key] = old[key];
      });
      out.url = directUrl(item);
      out.title = old.title || item.title || ('Серія ' + item.episode);
      out.episode = number(item.episode);
      out.season = number(item.season);
      return out;
    });
  }
  function switchVoice(item, group) {
    var play = current();
    var all = sourceItems();
    var oldList = [];
    try { oldList = L().PlayerPlaylist.get() || []; } catch (e) {}
    var next = makePlaylist(all, group, oldList);
    var target = next.filter(function (x) { return number(x.episode) === number(play.episode); })[0];
    if (!target) target = { url: directUrl(item), title: play.title || item.title, episode: item.episode, season: item.season };
    if (!target.url) return;
    target.timeline = play.timeline;
    target.selected = true;
    window.__movily_voice_group = group;
    try {
      L().Player.play(target);
      if (next.length > 1) {
        setTimeout(function () { try { L().Player.playlist(next); } catch (e) {} }, 0);
      }
    } catch (e) {}
  }
  function install() {
    var panel = document.querySelector('.player-panel');
    if (!panel || !L() || !L().PlayerPanel || !L().PlayerPanel.setTracks) return;
    var play = current();
    if (!play || play.episode == null || play.season == null) return;
    var items = sourceItems().filter(function (item) { return sameEpisode(item, play); });
    var groups = [];
    items.forEach(function (item) { if (groups.indexOf(item.group) < 0) groups.push(item.group); });
    if (groups.length < 2) return;
    var selected = window.__movily_voice_group && groups.indexOf(window.__movily_voice_group) >= 0 ? window.__movily_voice_group : groups[0];
    var tracks = groups.map(function (group, index) {
      var item = items.filter(function (x) { return x.group === group; })[0];
      var track = { name: group, label: group, language: 'Озвучка', selected: group === selected, ignore_translate: true };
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
    window.__movilyVoiceTracks = tracks;
    try { L().PlayerPanel.setTracks(tracks); } catch (e) {}
  }
  window.__movilyGetVoiceTracks = function () {
    return window.__movilyVoiceTracks || [];
  };
  function boot() {
    if (!L() || !L().Player || !L().Player.listener) return false;
    try {
      L().Player.listener.follow('start', function () {
        var tries = 0;
        var timer = setInterval(function () {
          install();
          if (++tries > 20 || document.querySelector('.player-panel')) clearInterval(timer);
        }, 250);
      });
    } catch (e) {}
    return true;
  }
  if (!boot()) {
    var timer = setInterval(function () { if (boot()) clearInterval(timer); }, 300);
    setTimeout(function () { clearInterval(timer); }, 30000);
  }
})();
