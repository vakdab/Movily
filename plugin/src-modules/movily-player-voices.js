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
