(function () {
  'use strict';
  var VIDEOS = window.TOWEL_VIDEOS || [];
  var FAV_KEY = 'towel-shorts-fav';
  var $ = function (id) { return document.getElementById(id); };

  var PART_ORDER = ['全身', '肩頸', '肩膀', '頸部', '背部', '腰部', '核心', '手部', '膝蓋', '下肢', '足部'];
  var KIND_ORDER = ['伸展', '肌力', '關節活動', '有氧律動', '協調'];
  var AUD_ORDER = ['銀髮', '團體帶領', '上班族', '一般'];
  var FACETS = [
    { key: 'parts', el: 'f-parts', order: PART_ORDER, get: function (v) { return v.parts; } },
    { key: 'kind', el: 'f-kind', order: KIND_ORDER, get: function (v) { return [v.kind]; } },
    { key: 'aud', el: 'f-aud', order: AUD_ORDER, get: function (v) { return v.aud; } }
  ];

  var state = { q: '', favOnly: false, parts: {}, kind: {}, aud: {} };
  var favs = loadFavs();
  var shown = [];      // 目前篩選後的清單
  var current = -1;    // modal 正在播的 shown 索引
  var lastFocus = null;

  function loadFavs() {
    try { return JSON.parse(localStorage.getItem(FAV_KEY)) || {}; } catch (e) { return {}; }
  }
  function saveFavs() {
    try { localStorage.setItem(FAV_KEY, JSON.stringify(favs)); } catch (e) { /* 無痕模式等：收藏只留在這次瀏覽 */ }
  }

  // 卡片上的標題：拿掉 #hashtag 與多餘空白，全是 hashtag 的就改用說明
  function cleanTitle(v) {
    // 結尾一串 hashtag 整個拿掉；句子中間的 hashtag 只去掉 # 保留字
    var t = v.title.replace(/(\s*#[^\s#]+)+\s*$/, '').replace(/\s*#\s*/g, ' ').replace(/\s+/g, ' ')
      .replace(/(\s@\S+)+\s*$/, '').replace(/[\s｜|\-–—【（(]+$/, '').trim();
    return t.length >= 4 ? t : v.note.replace(/。$/, '');
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function shortUrl(id) { return 'https://www.youtube.com/shorts/' + id; }

  VIDEOS.forEach(function (v) {
    v.clean = cleanTitle(v);
    v.hay = [v.title, v.channel, v.note, v.kind].concat(v.parts, v.aud, v.tags).join(' ').toLowerCase();
  });

  function selected(key) { return Object.keys(state[key]).filter(function (k) { return state[key][k]; }); }

  function matches(v, skipKey) {
    if (state.favOnly && !favs[v.id]) return false;
    if (state.q) {
      var words = state.q.toLowerCase().split(/\s+/).filter(Boolean);
      for (var i = 0; i < words.length; i++) if (v.hay.indexOf(words[i]) < 0) return false;
    }
    for (var f = 0; f < FACETS.length; f++) {
      var F = FACETS[f];
      if (F.key === skipKey) continue;
      var sel = selected(F.key);
      if (!sel.length) continue;
      var vals = F.get(v), hit = false;
      for (var j = 0; j < sel.length; j++) if (vals.indexOf(sel[j]) >= 0) { hit = true; break; }
      if (!hit) return false;
    }
    return true;
  }

  function renderChips() {
    FACETS.forEach(function (F) {
      // 數字＝在其他條件不變下，點這個選項會看到幾支
      var pool = VIDEOS.filter(function (v) { return matches(v, F.key); });
      var html = F.order.map(function (name) {
        var n = pool.filter(function (v) { return F.get(v).indexOf(name) >= 0; }).length;
        var on = !!state[F.key][name];
        if (!n && !on) return '';
        return '<button type="button" class="chip" data-facet="' + F.key + '" data-val="' + esc(name) +
          '" aria-pressed="' + on + '">' + esc(name) + '<small>' + n + '</small></button>';
      }).join('');
      $(F.el).innerHTML = html;
    });
  }

  function cardHtml(v, i) {
    var fav = !!favs[v.id];
    return '<article class="card">' +
      '<button type="button" class="star" data-fav="' + v.id + '" aria-pressed="' + fav + '" aria-label="' +
        (fav ? '取消收藏' : '加入收藏') + '">' + (fav ? '★' : '☆') + '</button>' +
      '<button type="button" class="cardbtn" data-open="' + i + '" data-vid="' + v.id + '">' +
        '<div class="thumb"><img loading="lazy" alt="" src="https://i.ytimg.com/vi/' + v.id + '/oar2.jpg" data-id="' + v.id + '">' +
        '<span class="badge">' + esc(v.parts[0]) + '</span></div>' +
        '<div class="cbody"><h3 class="ctitle">' + esc(v.clean) + '</h3>' +
        '<div class="cmeta">' + esc(v.channel) + '</div>' +
        '<div class="ctags"><span class="tag">' + esc(v.kind) + '</span>' +
          v.tags.slice(0, 2).map(function (t) { return '<span class="tag">' + esc(t) + '</span>'; }).join('') +
        '</div></div>' +
      '</button></article>';
  }

  function render() {
    shown = VIDEOS.filter(function (v) { return matches(v); });
    renderChips();
    $('grid').innerHTML = shown.map(cardHtml).join('');
    $('empty').hidden = shown.length > 0;
    $('empty').textContent = state.favOnly && !Object.keys(favs).length
      ? '還沒有收藏。點影片右上角的 ☆ 就能加入收藏。'
      : '找不到符合的影片，換個關鍵字或清除篩選試試。';
    var filtered = state.q || state.favOnly || FACETS.some(function (F) { return selected(F.key).length; });
    $('count').textContent = filtered ? '符合 ' + shown.length + ' 支（共 ' + VIDEOS.length + ' 支）' : '全部 ' + VIDEOS.length + ' 支';
    $('clear').hidden = !filtered;
    var nFav = Object.keys(favs).length;
    $('favCount').textContent = nFav ? '(' + nFav + ')' : '';
    $('copyFav').hidden = !nFav;
    $('favOnly').setAttribute('aria-pressed', state.favOnly);
  }

  // 直式縮圖不存在時退回一般縮圖
  document.addEventListener('error', function (e) {
    var img = e.target;
    if (img.tagName === 'IMG' && img.dataset.id && !img.dataset.fb) {
      img.dataset.fb = '1';
      img.src = 'https://i.ytimg.com/vi/' + img.dataset.id + '/hqdefault.jpg';
    }
  }, true);

  function toggleFav(id) {
    if (favs[id]) delete favs[id]; else favs[id] = 1;
    saveFavs();
  }

  function toast(msg) {
    var t = $('toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(function () { t.hidden = true; }, 2200);
  }
  function copy(text, ok) {
    var done = function () { toast(ok); };
    var fallback = function () {
      var ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { toast('複製失敗，請手動複製'); }
      ta.remove();
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback);
    else fallback();
  }

  // ── modal 播放器
  function openAt(i) {
    var v = shown[i];
    if (!v) return;
    if ($('modal').hidden) lastFocus = document.activeElement;
    current = i;
    $('m-frame').innerHTML = '<iframe title="' + esc(v.clean) + '" src="https://www.youtube.com/embed/' + v.id +
      '?autoplay=1&rel=0&playsinline=1" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>';
    $('m-title').textContent = v.clean;
    $('m-note').textContent = v.note;
    $('m-channel').textContent = v.channel;
    $('m-channel').href = v.channelUrl;
    $('m-yt').href = shortUrl(v.id);
    $('m-tags').innerHTML = v.parts.concat([v.kind], v.aud, v.tags).map(function (t) { return '<span class="tag">' + esc(t) + '</span>'; }).join('');
    $('m-pos').textContent = (i + 1) + ' / ' + shown.length;
    $('m-prev').disabled = i === 0;
    $('m-next').disabled = i === shown.length - 1;
    syncModalFav();
    $('modal').hidden = false;
    document.body.style.overflow = 'hidden';
    if (location.hash !== '#v=' + v.id) history.replaceState(null, '', '#v=' + v.id);
    $('m-close').focus();
  }
  function syncModalFav() {
    var v = shown[current];
    if (!v) return;
    $('m-fav').textContent = favs[v.id] ? '★ 已收藏' : '☆ 收藏';
    $('m-fav').setAttribute('aria-pressed', !!favs[v.id]);
  }
  function closeModal() {
    if ($('modal').hidden) return;
    var id = shown[current] && shown[current].id;
    $('modal').hidden = true;
    $('m-frame').innerHTML = '';
    document.body.style.overflow = '';
    history.replaceState(null, '', location.pathname + location.search);
    current = -1;
    render(); // 收藏狀態可能在 modal 裡改過
    var back = id && document.querySelector('[data-open][data-vid="' + id + '"]');
    if (back) back.focus(); else if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
  }

  // ── 事件
  $('q').addEventListener('input', function (e) { state.q = e.target.value.trim(); render(); });
  $('favOnly').addEventListener('click', function () { state.favOnly = !state.favOnly; render(); });
  $('clear').addEventListener('click', function () {
    state.q = ''; state.favOnly = false; state.parts = {}; state.kind = {}; state.aud = {};
    $('q').value = ''; render();
  });
  $('copyFav').addEventListener('click', function () {
    var list = VIDEOS.filter(function (v) { return favs[v.id]; });
    var text = '毛巾操影片清單（' + list.length + ' 支）\n\n' + list.map(function (v, i) {
      return (i + 1) + '. ' + v.clean + '｜' + v.channel + '\n' + shortUrl(v.id);
    }).join('\n\n');
    copy(text, '已複製 ' + list.length + ' 支收藏的清單');
  });
  document.querySelector('.filters').addEventListener('click', function (e) {
    var b = e.target.closest('.chip');
    if (!b) return;
    var f = b.dataset.facet, val = b.dataset.val;
    state[f][val] = !state[f][val];
    render();
    var again = document.querySelector('.chip[data-facet="' + f + '"][data-val="' + val + '"]');
    if (again) again.focus();
  });
  $('grid').addEventListener('click', function (e) {
    var s = e.target.closest('[data-fav]');
    if (s) {
      toggleFav(s.dataset.fav);
      if (state.favOnly) { render(); return; }
      var on = !!favs[s.dataset.fav];
      s.setAttribute('aria-pressed', on);
      s.setAttribute('aria-label', on ? '取消收藏' : '加入收藏');
      s.textContent = on ? '★' : '☆';
      var n = Object.keys(favs).length;
      $('favCount').textContent = n ? '(' + n + ')' : '';
      $('copyFav').hidden = !n;
      return;
    }
    var o = e.target.closest('[data-open]');
    if (o) openAt(+o.dataset.open);
  });
  $('m-close').addEventListener('click', closeModal);
  $('modal').addEventListener('click', function (e) { if (e.target === $('modal')) closeModal(); });
  $('m-prev').addEventListener('click', function () { openAt(current - 1); });
  $('m-next').addEventListener('click', function () { openAt(current + 1); });
  $('m-fav').addEventListener('click', function () { toggleFav(shown[current].id); syncModalFav(); });
  $('m-copy').addEventListener('click', function () { copy(shortUrl(shown[current].id), '已複製影片連結'); });
  document.addEventListener('keydown', function (e) {
    if ($('modal').hidden) return;
    if (e.key === 'Escape') closeModal();
    else if (e.key === 'ArrowLeft' && current > 0) openAt(current - 1);
    else if (e.key === 'ArrowRight' && current < shown.length - 1) openAt(current + 1);
  });

  $('total').textContent = VIDEOS.length;
  $('updated').textContent = window.TOWEL_UPDATED || '';
  render();

  // 分享連結 #v=影片ID 直接開啟
  var m = /^#v=([\w-]{11})$/.exec(location.hash);
  if (m) {
    for (var i = 0; i < shown.length; i++) if (shown[i].id === m[1]) { openAt(i); break; }
  }
})();
