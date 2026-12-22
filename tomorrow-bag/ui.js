/* 내일 가방 — 화면 그리기, 전환, 알림, 쪽 넘기기, 가방 그림 */
var UI = (function () {
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  // 보내기 아이콘 — index.html 머리 버튼과 같은 선 SVG
  // 날짜 카드의 이날만 바꾸기 아이콘 (연필)
  var EDIT_IC = '<svg class="ic ic-edit" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4" stroke="var(--muted)"/></svg>';
  var SHARE_IC ='<svg class="ic ic-share" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4M7.5 8.5L12 4l4.5 4.5"/><path d="M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" stroke="var(--muted)"/></svg>';

  // ---- 전환: 화면·시트·겹침 창은 모두 이 함수를 거친다 (CSS 의 --dur 0.22초, 움직임 줄이기면 0) ----
  function transit(el, on) {
    if (!el) return;
    if (el.classList.contains('screen')) {
      if (on) {
        el.classList.remove('on');
        void el.offsetWidth; // 애니메이션 다시 걸기
        el.classList.add('on');
      } else el.classList.remove('on');
      return;
    }
    el.setAttribute('aria-hidden', on ? 'false' : 'true');
    if (on) el.classList.add('on'); else el.classList.remove('on');
  }

  // R-115 탭 순서 따라 옆으로 미는 화면 전환: 오른쪽 탭으로 가면 from-r(오른쪽에서 들어옴), 왼쪽 탭이면 from-l.
  // 같은 화면·처음 그리기면 붙이지 않는다(기본 scrIn). animationend 에 떼고, 움직임 줄이기처럼 끝 이벤트가 안 오면 시간으로도 뗀다.
  var TAB_ORDER = ['bag', 'week', 'packs', 'more'];
  var curScreen = null;
  function dropDir(el) { if (el) el.classList.remove('from-r', 'from-l'); }
  function show(name) {
    var prev = curScreen;
    curScreen = name;
    var all = document.querySelectorAll('.screen');
    for (var i = 0; i < all.length; i++) {
      if (all[i].id !== 'screen-' + name) { dropDir(all[i]); transit(all[i], false); }
    }
    var el = $('screen-' + name);
    if (el) {
      dropDir(el);
      var a = TAB_ORDER.indexOf(prev), b = TAB_ORDER.indexOf(name);
      if (prev !== name && a >= 0 && b >= 0) {
        var cls = b > a ? 'from-r' : 'from-l';
        el.classList.add(cls);
        var done = function (e) {
          if (e && e.target !== el) return;   // 안쪽 요소의 애니메이션 끝은 무시
          el.removeEventListener('animationend', done);
          el.classList.remove(cls);
        };
        el.addEventListener('animationend', done);
        setTimeout(function () { done(); }, 600);
      }
    }
    transit(el, true);
    var tabs = document.querySelectorAll('.tab');
    for (var j = 0; j < tabs.length; j++) tabs[j].classList.toggle('on', tabs[j].getAttribute('data-to') === name);
    placeTabInd();
  }

  // R-118 고른 탭 뒤 알약(#tab-ind)을 그 .tab 의 offsetLeft·offsetWidth 로 옮긴다. 처음 놓을 때는 미끄러지지 않고 바로 놓는다.
  // 탭 줄이 안 보여 넓이가 0 이면 건너뛴다(다음 show·resize 때 맞춘다)
  var tabIndPlaced = false;
  function placeTabInd() {
    var ind = $('tab-ind');
    if (!ind) return;
    var on = document.querySelector('.tabs .tab.on');
    if (!on) { ind.classList.add('off'); return; }
    var w = on.offsetWidth;
    if (!w) return;
    ind.classList.remove('off');
    if (!tabIndPlaced) ind.style.transition = 'none';
    ind.style.transform = 'translateX(' + on.offsetLeft + 'px)';
    ind.style.width = w + 'px';
    if (!tabIndPlaced) {
      void ind.offsetWidth;
      ind.style.transition = '';
      tabIndPlaced = true;
    }
  }
  window.addEventListener('resize', placeTabInd);

  // R-93 시트를 열면 브라우저 기록을 한 칸 남긴다: 휴대폰 뒤로가기가 앱을 떠나지 않고 맨 위 시트만 닫는다 (app.js onPop)
  function openSheet(id) {
    transit($(id), true);
    fadeSoon($(id));   // R-97 시트 안 한 줄 칩(.chips.one-line 등)은 열린 뒤에야 넓이가 생긴다
    try {
      var st = history.state;
      if (!(st && st.sheet === id)) history.pushState({ sheet: id }, '');   // 같은 시트가 이미 맨 위면 다시 넣지 않는다
    } catch (e) { /* file:// 등 기록을 못 남기는 곳이면 그냥 연다 */ }
  }
  function closeSheet(id) { transit($(id), false); }
  function openSheets() { return document.querySelectorAll('.dim.on'); }
  function isOpen(id) { var el = $(id); return !!el && el.classList.contains('on'); }

  // ---- R-97 옆으로 넘치는 줄 끝 흐림: 더 밀 수 있는 쪽 끝을 흐리게 (style.css .fade-l · .fade-r) ----
  // 넘치지 않으면 둘 다 뗀다. 오른쪽에 남은 것이 있으면 fade-r, 이미 왼쪽으로 밀었으면 fade-l
  var FADE_SEL = '.strip, #kids, #bs-band, #bs-kids, .chips.one-line';
  function stripFade(el) {
    if (!el || !el.classList) return;
    var over = el.scrollWidth > el.clientWidth + 1;
    var left = over && el.scrollLeft > 0;
    var right = over && el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
    el.classList.toggle('fade-l', left);
    el.classList.toggle('fade-r', right);
  }
  // el 에 scroll 이벤트를 한 번만 걸고 바로 한 번 잰다
  function bindFade(el) {
    if (!el) return;
    if (!el._fadeOn) {
      el._fadeOn = true;
      el.addEventListener('scroll', function () { stripFade(el); }, { passive: true });
    }
    stripFade(el);
  }
  // root 안(root 자신 포함)의 넘칠 수 있는 줄 모두
  function fadeIn(root) {
    if (!root || !root.querySelectorAll) return;
    if (root.matches && root.matches(FADE_SEL)) bindFade(root);
    Array.prototype.forEach.call(root.querySelectorAll(FADE_SEL), bindFade);
  }
  // 그린 바로 뒤와 한 박자 뒤(시트 열림·글꼴 적용 뒤 넓이가 바뀜)에 다시 잰다
  function fadeSoon(root) {
    fadeIn(root);
    var again = function () { fadeIn(root); };
    if (window.requestAnimationFrame) window.requestAnimationFrame(again);   // window 에 붙여 불러야 한다(떼어 부르면 Illegal invocation)
    else setTimeout(again, 16);
  }
  // 화면 크기가 바뀌면(가로로 돌림 등) 화면의 줄을 모두 다시 잰다
  window.addEventListener('resize', function () { fadeIn(document.body); });

  // ---- 알림 ----
  var toastTimer = null;
  // undo: true 면 '되돌리기', 'draft' 면 R-114 아이 넣기 '처음부터' 버튼
  // R-141·R-147 알림 자리: 맨 위 열린 창이 .sheet 를 가진 시트면, 그 시트 안의 .bs-foot · #bs-pages .dots · .pager 가운데
  // 보이는(크기 0이 아닌) 것의 윗변 최솟값보다 8px 위에 띄운다(쪽 점·'모두 ✓'·칸 격자를 가리지 않게). 보이는 것이 없으면 .sheet 윗변.
  // 위로 비킬 자리가 160px 안 되면 시트 위쪽(#bs-band 아래, 없으면 시트 윗변 아래)에 두고 class 'top' 을 붙인다.
  // 열린 시트가 없으면 style.bottom 을 비워 CSS 기본값(.toast bottom: 92px)으로 둔다.
  var TOAST_AVOID = ['.bs-foot', '#bs-pages .dots', '.pager'];
  function toastSheet() {
    var on = openSheets();
    if (!on.length) return null;
    return on[on.length - 1].querySelector('.sheet');
  }
  function toastTop(sh) {
    var top = null;
    TOAST_AVOID.forEach(function (sel) {
      Array.prototype.forEach.call(sh.querySelectorAll(sel), function (el) {
        var r = el.getBoundingClientRect();
        if (!r.width || !r.height) return;   // adult-only·아이 '하나씩' 등으로 숨은 것은 빼고
        if (top === null || r.top < top) top = r.top;
      });
    });
    return top === null ? sh.getBoundingClientRect().top : top;
  }
  // R-150 가방 시트가 맨 위면 알림을 가방 덮개(.bag-lid) 안 한 줄로 둔다(띠·'늘 넣어 둬요' 줄·칸을 덮지 않게)
  function clearLid(t) {
    t.classList.remove('in-lid');
    t.style.left = ''; t.style.height = ''; t.style.maxWidth = '';
  }
  function placeLid(t, sh) {
    var dim = sh.closest ? sh.closest('#sheet-bag') : null;
    if (!dim) return false;
    var lid = sh.querySelector('.bag-lid');
    var lr = lid ? lid.getBoundingClientRect() : null;
    if (!lr || !lr.width || !lr.height) return false;
    t.classList.remove('top');
    t.classList.add('in-lid');
    t.style.bottom = 'auto';
    t.style.top = lr.top + 'px';
    t.style.height = Math.min(lr.height, 34) + 'px';
    t.style.left = (lr.left + lr.width / 2) + 'px';
    t.style.maxWidth = Math.max(120, lr.width - 16) + 'px';
    return true;
  }
  function placeToast() {
    var t = $('toast');
    if (!t) return;
    var sh = toastSheet();
    if (!sh) { t.style.bottom = ''; t.style.top = ''; t.classList.remove('top'); clearLid(t); return; }
    if (placeLid(t, sh)) return;
    clearLid(t);
    var h = window.innerHeight || document.documentElement.clientHeight;
    var top = Math.min(toastTop(sh), h);
    if (top >= 160) {
      t.classList.remove('top');
      t.style.top = '';
      t.style.bottom = Math.max(8, Math.round(h - top + 8)) + 'px';
      return;
    }
    // 위로 비킬 자리가 모자라면 시트 위쪽 띠 아래로
    var band = sh.querySelector('#bs-band, .band');
    var br = band ? band.getBoundingClientRect() : null;
    var y = (br && (br.width || br.height)) ? br.bottom : sh.getBoundingClientRect().top;
    t.classList.add('top');
    t.style.bottom = 'auto';
    t.style.top = Math.max(8, Math.round(y + 8)) + 'px';
  }
  var toastPlaceTimer = null;
  function toast(msg, undo) {
    $('toast-msg').textContent = msg;
    $('toast-undo').style.display = undo && undo !== 'draft' ? '' : 'none';
    var dr = $('toast-draft');
    if (dr) dr.style.display = undo === 'draft' ? '' : 'none';
    placeToast();
    // 시트가 막 열리는 중이면(아래에서 올라오는 움직임) 움직임이 끝난 뒤 한 번 더 잰다
    clearTimeout(toastPlaceTimer);
    toastPlaceTimer = setTimeout(function () { placeToast(); toastPlaceTimer = setTimeout(placeToast, 240); }, 260);
    transit($('toast'), true);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { transit($('toast'), false); }, undo ? 5000 : 2200);
  }
  function hideToast() { transit($('toast'), false); }
  window.addEventListener('resize', function () { var t = $('toast'); if (t && t.classList.contains('on')) placeToast(); });

  // 잘못된 입력: 입력란을 흔들고 이유를 바로 아래에
  function fieldErr(inputId, errId, msg) {
    var el = $(inputId);
    if (el) {
      el.classList.remove('bad');
      void el.offsetWidth;
      el.classList.add('bad');
      el.setAttribute('aria-invalid', 'true');
      try { el.focus(); } catch (e) { /* 포커스 못 해도 된다 */ }
    }
    if (errId) $(errId).textContent = msg;
  }
  function clearErr(inputId, errId) {
    var el = $(inputId);
    if (el) { el.classList.remove('bad'); el.removeAttribute('aria-invalid'); }
    if (errId) $(errId).textContent = '';
  }
  function flash(el) {
    if (!el) return;
    el.classList.remove('done-burst');
    void el.offsetWidth;
    el.classList.add('done-burst');
  }

  // ---- 물건 그림 (data.js ICONS, 사람 그림이 오기 전까지 선 SVG) ----
  function pic(name) {
    var ic = Logic.iconFor(name);
    return svgPic(ic);
  }
  // R-112 가방 물건 칸 그림: buildBag 이 정한 it.pic(부모가 고른 그림 또는 이름으로 찾은 그림)
  function itemPic(it) {
    return svgPic(iconById(it && it.pic) || Logic.iconFor((it || {}).name));
  }
  function svgPic(ic) {
    return '<svg class="pic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + ic.d + '</svg>';
  }
  // 과목·학원 꾸러미 그림: p.pic → (예전에 저장한 기본 꾸러미면 data.js 의 pic) → 이름으로 찾은 그림
  function packPicId(p) {
    p = p || {};
    var id = p.pic;
    if (!id && p.id) DATA.SUBJECTS.concat(DATA.ACADEMIES).forEach(function (d) { if (d.id === p.id) id = d.pic; });
    if (!id || !iconById(id)) id = Logic.iconFor(p.name).id;
    return id;
  }
  function packPic(p) {
    return svgPic(iconById(packPicId(p)) || Logic.iconFor((p || {}).name));
  }
  // 꾸러미 고치기 시트의 그림 고르기: 과목·학원 그림과 자주 쓰는 물건 그림 (DATA.ICONS id)
  var PACK_PICS = ['kor', 'math', 'abc', 'flask', 'map', 'sprout', 'shield', 'heart', 'apron', 'gym', 'sheetmusic', 'paint',
    'puzzle', 'book', 'pencil', 'notebook', 'dobok', 'goggles', 'keys', 'brush', 'ball', 'jumprope', 'tights', 'laptop',
    'baduk', 'school', 'mic', 'recorder', 'textbook', 'bag'];
  function renderPackPics(cur) {
    var box = $('pack-pics');
    if (!box) return;
    var ids = PACK_PICS.slice();
    if (cur && ids.indexOf(cur) < 0 && iconById(cur)) ids.unshift(cur);
    box.innerHTML = ids.map(function (id) {
      var ic = iconById(id);
      if (!ic) return '';
      var on = id === cur;
      return '<button class="chip pack-pic' + (on ? ' on' : '') + '" type="button" data-act="pack-pic" data-pic="' + id + '" aria-pressed="' + on + '" aria-label="' + esc(ic.name) + ' 그림">' +
        '<span class="sup-ic" aria-hidden="true">' + svgPic(ic) + '</span></button>';
    }).join('');
  }

  // ---- 쪽 넘기기: 옆으로 밀거나 아래 점을 누른다. id 마다 하나 ----
  function pagerHTML(id, pages, cur) {
    var n = Math.max(1, pages.length);
    cur = Math.max(0, Math.min(cur || 0, n - 1));
    var h = '<div class="pager" data-pg="' + id + '" data-n="' + n + '" data-cur="' + cur + '"><div class="track" style="transform:translateX(' + (-cur * 100) + '%)">';
    // 지금 쪽 .pg 에만 class 'cur' (R-124: 처음 안내는 쪽을 겹쳐 놓고 cur 쪽만 보이게 한다)
    pages.forEach(function (p, i) { h += '<div class="pg' + (i === cur ? ' cur' : '') + '"' + (p.g ? ' data-g="' + p.g + '"' : '') + '>' + p.html + '</div>'; });
    return h + '</div></div>' + dotsHTML(id, n, cur);
  }
  function dotsHTML(id, n, cur) {
    if (n <= 1) return '';
    var h = '<div class="dots" data-dots="' + id + '">';
    if (n <= 7) {
      for (var i = 0; i < n; i++) h += '<button class="dot' + (i === cur ? ' on' : '') + '" type="button" data-act="pg" data-pg="' + id + '" data-n="' + i + '" aria-label="' + (i + 1) + '쪽"></button>';
    } else {
      h += '<button class="icon-btn" type="button" data-act="pg-step" data-pg="' + id + '" data-d="-1" aria-label="앞 쪽">‹</button>' +
        '<span class="pg-count">' + (cur + 1) + ' / ' + n + '</span>' +
        '<button class="icon-btn" type="button" data-act="pg-step" data-pg="' + id + '" data-d="1" aria-label="다음 쪽">›</button>';
    }
    return h + '</div>';
  }
  // n 쪽으로 옮기고 실제로 옮긴 쪽 번호를 돌려준다
  function setPage(id, n) {
    var pager = document.querySelector('.pager[data-pg="' + id + '"]');
    if (!pager) return 0;
    var max = (+pager.getAttribute('data-n') || 1) - 1;
    n = Math.max(0, Math.min(n, max));
    pager.setAttribute('data-cur', n);
    pager.firstChild.style.transform = 'translateX(' + (-n * 100) + '%)';
    var dots = document.querySelector('.dots[data-dots="' + id + '"]');
    if (dots) {
      var ds = dots.querySelectorAll('.dot');
      for (var i = 0; i < ds.length; i++) ds[i].classList.toggle('on', i === n);
      var c = dots.querySelector('.pg-count');
      if (c) c.textContent = (n + 1) + ' / ' + (max + 1);
    }
    // 이 pager 의 지금 쪽에만 'cur' 를 붙이고 나머지에서는 뗀다 (R-124)
    // R-130 바로 아래 쪽(.track > .pg)만 센다: 처음 안내는 찍은 그림 안에 가방 시트의 .pg 가 들어 있어, 자손으로 세면 쪽 번호가 밀린다
    var pgs = pager.firstChild ? pager.firstChild.children : [];
    // R-136 처음 안내: 나가는 쪽에 따로 표시를 붙이지 않는다. style.css 가 .cur 가 아닌 장을 바로 숨기고(visibility hidden)
    // 들어오는 .cur 만 shotIn 으로 나타나, 넘기는 어느 순간에도 보이는 장은 하나뿐이다
    for (var p = 0; p < pgs.length; p++) pgs[p].classList.toggle('cur', p === n);
    var pg = pgs[n];
    var g = pg && pg.getAttribute('data-g');
    var band = document.querySelector('[data-band="' + id + '"]');
    // 쪽마다 칩 하나인 띠(role=tablist, 처음 안내 R-120): 칩의 data-n 으로 .on 과 aria-selected 를 옮긴다
    if (band && band.getAttribute('role') === 'tablist') {
      var ts = band.querySelectorAll('[role="tab"]');
      for (var k = 0; k < ts.length; k++) {
        var sel = +ts[k].getAttribute('data-n') === n;
        ts[k].classList.toggle('on', sel);
        ts[k].setAttribute('aria-selected', sel ? 'true' : 'false');
      }
      return n;
    }
    if (band && g) {
      var bs = band.querySelectorAll('.group-title');
      for (var j = 0; j < bs.length; j++) {
        var isOn = bs[j].getAttribute('data-g') === g;
        bs[j].classList.toggle('on', isOn);
        // 띠가 넘칠 때 지금 쪽 이름이 화면 밖에 남지 않게 가운데로 민다
        if (isOn) bs[j].scrollIntoView({ inline: 'center', block: 'nearest' });
      }
    }
    return n;
  }

  // ---- 가방 그림: 둘레 진행 고리 + 챙긴 물건 그림이 몸통 위로 쌓이는 가방 (0 빈 가방 · 1~3 차오름 · 4 다 차서 닫힘) ----
  var RING_R = 100, RING_C = 2 * Math.PI * RING_R;
  var LV_Y = 108, LV_H = 50;
  function stageOf(pr) {
    if (!pr.total || !pr.done) return 0;
    if (pr.done >= pr.total) return 4;
    if (pr.pct < 34) return 1;
    if (pr.pct < 67) return 2;
    return 3;
  }
  function artLabel(pr) { return '가방 그림: ' + pr.total + '개 중 ' + pr.done + '개 챙겼어요'; }
  // 가방 몸통 위로 삐죽 나오는 챙긴 물건 자리 6개 (x, y, 기울기). 앞줄 3 → 뒷줄 2 → 맨 위 1 차례로 채운다
  var BAG_SLOTS = [[64, 62, -12], [96, 58, 0], [128, 62, 12], [78, 38, -6], [114, 38, 8], [96, 18, 0]];
  function iconById(id) {
    for (var i = 0; i < DATA.ICONS.length; i++) if (DATA.ICONS[i].id === id) return DATA.ICONS[i];
    return null;
  }
  function bagItemHTML(id, slot, settle) {
    var ic = iconById(id), s = BAG_SLOTS[slot];
    if (!ic || !s) return '';
    return '<g class="bag-item' + (settle ? ' settle' : '') + '" data-pic="' + id + '" data-slot="' + slot + '" transform="translate(' + s[0] + ' ' + s[1] + ') rotate(' + s[2] + ' 14 14)">' +
      '<g class="bi"><rect width="28" height="28" rx="8" fill="var(--surface)" stroke="var(--line)" stroke-width="1.5"/>' +
      '<g transform="translate(2 2)" fill="none" stroke="var(--ink)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + ic.d + '</g></g></g>';
  }
  // 챙긴 물건 그림 id: 챙긴 차례대로, 넘치면 마지막 6개
  function checkedPics(S, kid, bag) {
    var done = S.checks[Logic.checkKey(kid.id, bag.date)] || [];
    var by = {};
    bag.items.forEach(function (it) { by[it.name] = it.pic; });
    var out = [];
    // R-140 늘 가방에 있는 물건은 처음부터 가방 그림 안에 있다
    bag.items.forEach(function (it) { if (it.always && done.indexOf(it.name) < 0 && it.pic) out.push(it.pic); });
    done.forEach(function (n) { if (by[n]) out.push(by[n]); });
    return out.slice(-BAG_SLOTS.length);
  }
  // 이미 그린 .bag-item 은 그대로 두고, 빠진 그림만 빼고 새 그림만 빈 자리에 더한다 (새로 들어간 것에 settle)
  function setBagItems(art, pics) {
    var box = art.querySelector('.items');
    if (!box) return;
    var want = {};
    pics.forEach(function (p) { want[p] = (want[p] || 0) + 1; });
    var used = {};
    var els = box.querySelectorAll('.bag-item');
    for (var i = 0; i < els.length; i++) {
      var p = els[i].getAttribute('data-pic');
      if (want[p]) { want[p]--; used[els[i].getAttribute('data-slot')] = true; }
      else box.removeChild(els[i]);
    }
    var add = '';
    pics.forEach(function (p) {
      if (!want[p]) return;
      want[p]--;
      for (var s = 0; s < BAG_SLOTS.length; s++) if (!used[s]) { used[s] = true; add += bagItemHTML(p, s, true); break; }
    });
    if (add) box.insertAdjacentHTML('beforeend', add);
  }
  function bagArt(pr, pics) {
    var st = stageOf(pr);
    var hh = LV_H * pr.pct / 100;
    var items = '';
    (pics || []).slice(0, BAG_SLOTS.length).forEach(function (p, i) { items += bagItemHTML(p, i, false); });
    return '<svg class="bag-art s' + st + '" viewBox="0 0 220 220" role="img" aria-label="' + artLabel(pr) + '">' +
      '<circle class="bgc" cx="110" cy="110" r="' + RING_R + '" fill="none" stroke-width="10"/>' +
      '<circle class="fg" cx="110" cy="110" r="' + RING_R + '" fill="none" stroke-width="10" stroke-linecap="round" stroke-dasharray="' + RING_C.toFixed(1) +
      '" stroke-dashoffset="' + (RING_C * (1 - pr.pct / 100)).toFixed(1) + '" transform="rotate(-90 110 110)"/>' +
      '<path class="strap" d="M56 104 C38 110 38 152 56 164" fill="none" stroke="var(--accent-deep)" stroke-width="8" stroke-linecap="round"/>' +
      '<path class="strap" d="M164 104 C182 110 182 152 164 164" fill="none" stroke="var(--accent-deep)" stroke-width="8" stroke-linecap="round"/>' +
      '<path d="M96 84 V74 a14 12 0 0 1 28 0 V84" fill="none" stroke="var(--ink)" stroke-width="7" stroke-linecap="round"/>' +
      '<g class="items">' + items + '</g>' +
      '<rect class="bag-main" x="56" y="84" width="108" height="94" rx="24" fill="var(--bag, var(--accent))"/>' +
      '<path class="zip" d="M72 97 H148 M140 97 v7" fill="none" stroke="var(--on-accent)" stroke-width="4" stroke-linecap="round"/>' +
      '<rect class="pocket" x="72" y="' + LV_Y + '" width="76" height="' + LV_H + '" rx="12" fill="var(--soft)"/>' +
      '<rect class="lvfill" x="72" y="' + (LV_Y + LV_H - hh).toFixed(1) + '" width="76" height="' + hh.toFixed(1) + '" rx="12" fill="var(--sub)"/>' +
      '<path class="flap" d="M56 108 Q56 84 80 84 H140 Q164 84 164 108 V118 H56Z" fill="var(--accent-deep)"/>' +
      '<path class="ok" d="M92 136 l12 12 l24 -24" fill="none" stroke="var(--on-accent)" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<g class="spark" fill="var(--gold)"><path d="M40 52 l4 10 10 4 -10 4 -4 10 -4 -10 -10 -4 10 -4z"/><path d="M178 40 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3z"/><path d="M182 160 l3 7 7 3 -7 3 -3 7 -3 -7 -7 -3 7 -3z"/></g>' +
      '</svg>';
  }
  // 가방 그림 뒤 장면 (R-94): 지금 시각으로 밤·아침·낮을 정한다 (보는 날짜가 아니라 이 기기의 지금 시각)
  function sceneTime() {
    var hr = new Date().getHours();
    return (hr >= 18 || hr < 5) ? 'night' : (hr >= 5 && hr <= 11) ? 'morning' : 'day';
  }
  function cloudPath(x, y, s) {
    // 구름 하나: 아래가 평평한 둥근 덩어리 (x,y 는 왼쪽 아래, s 는 크기 비)
    function p(n) { return (n * s).toFixed(1); }
    return '<path class="cloud" d="M' + x + ' ' + y + ' h' + p(46) + ' a' + p(10) + ' ' + p(10) + ' 0 0 0 ' + p(-6) + ' ' + p(-18) +
      ' a' + p(14) + ' ' + p(14) + ' 0 0 0 ' + p(-22) + ' ' + p(-8) + ' a' + p(11) + ' ' + p(11) + ' 0 0 0 ' + p(-18) + ' ' + p(10) +
      ' a' + p(8) + ' ' + p(8) + ' 0 0 0 0 ' + p(16) + 'z"/>';
  }
  // 그림만 있는 꾸밈이라 aria-hidden. 색은 :root·body.dark 변수만 쓴다(style.css .scene)
  function sceneArt(time) {
    var h = '<svg class="scene" aria-hidden="true" focusable="false" viewBox="0 0 360 220" preserveAspectRatio="xMidYMid meet" data-time="' + time + '">';
    if (time === 'night') {
      h += '<path class="moon" d="M58 22 a24 24 0 1 0 22 34 a19 19 0 1 1 -22 -34z"/>';
      var stars = [[26, 96, 1], [110, 22, 0.8], [250, 30, 1.1], [318, 70, 0.9], [300, 150, 0.7], [44, 170, 0.8], [338, 24, 0.6]];
      stars.forEach(function (s, i) {
        var r = (4 * s[2]).toFixed(1), q = (1.4 * s[2]).toFixed(1);
        h += '<path class="star" style="animation-delay:' + (i * 0.37).toFixed(2) + 's" d="M' + s[0] + ' ' + (s[1] - r) +
          ' L' + (s[0] + +q) + ' ' + (s[1] - q) + ' L' + (s[0] + +r) + ' ' + s[1] + ' L' + (s[0] + +q) + ' ' + (s[1] + +q) +
          ' L' + s[0] + ' ' + (s[1] + +r) + ' L' + (s[0] - q) + ' ' + (s[1] + +q) + ' L' + (s[0] - r) + ' ' + s[1] +
          ' L' + (s[0] - q) + ' ' + (s[1] - q) + 'Z"/>';
      });
    } else if (time === 'morning') {
      h += '<g class="sun"><circle cx="306" cy="46" r="20"/>' +
        '<path class="ray" d="M306 14 v-8 M306 78 v8 M274 46 h-8 M338 46 h8 M283 23 l-6 -6 M329 69 l6 6 M329 23 l6 -6 M283 69 l-6 6"/></g>';
      h += cloudPath(18, 58, 1) + cloudPath(250, 120, 0.8) + cloudPath(40, 170, 0.7);
    } else {
      h += cloudPath(20, 50, 0.9) + cloudPath(270, 74, 0.75);
    }
    return h + '</svg>';
  }
  function setArt(art, pr) {
    art.setAttribute('class', 'bag-art s' + stageOf(pr));
    art.setAttribute('aria-label', artLabel(pr));
    var fg = art.querySelector('.fg');
    if (fg) fg.setAttribute('stroke-dashoffset', (RING_C * (1 - pr.pct / 100)).toFixed(1));
    var lv = art.querySelector('.lvfill');
    if (lv) {
      var hh = LV_H * pr.pct / 100;
      lv.setAttribute('y', (LV_Y + LV_H - hh).toFixed(1));
      lv.setAttribute('height', hh.toFixed(1));
    }
  }
  // 처음 안내의 미리보기: 빈 가방에 물건 그림 4개가 하나씩 들어가 s0→s4(덮개 닫힘), 잠깐 멈췄다 처음부터. 움직임 줄이기면 다 찬 가방 한 장
  var DEMO_PICS = ['notice', 'gym', 'bottle', 'pencilcase'], DEMO_MS = 600, demoTimer = null;
  function welcomeDemo(on) {
    clearTimeout(demoTimer);
    demoTimer = null;
    var box = $('welcome-demo');
    if (!box) return;
    if (!on) { box.innerHTML = ''; return; }
    var n = DEMO_PICS.length;
    function pr(k) { return { done: k, total: n, pct: Math.round(k * 100 / n) }; }
    if (document.body.classList.contains('reduce')) { box.innerHTML = bagArt(pr(n), DEMO_PICS); return; }
    box.innerHTML = bagArt(pr(0));
    var art = box.firstChild, k = 0;
    function tick() {
      // 다 찬 뒤 두 박자 쉬고 비운다
      k = k >= n + 2 ? 0 : k + 1;
      var d = Math.min(k, n);
      setArt(art, pr(d));
      setBagItems(art, DEMO_PICS.slice(0, d));
      demoTimer = setTimeout(tick, DEMO_MS);
    }
    demoTimer = setTimeout(tick, DEMO_MS);
  }
  // R-132 처음 안내에서 직접 눌러 보기: 물건 칸 3개 + 옆 가방 그림(#welcome-demo). sel 은 누른 그림 id (app.js V.welcomeTry)
  var TRY_PICS = ['notice', 'gym', 'bottle'];
  function tryProgress(sel) {
    var n = TRY_PICS.length, d = Math.min((sel || []).length, n);
    return { done: d, total: n, pct: Math.round(d * 100 / n) };
  }
  function renderWelcomeTry(sel) {
    sel = sel || [];
    var box = $('welcome-try');
    if (!box) return 0;
    var n = 0;
    box.innerHTML = TRY_PICS.map(function (id) {
      var ic = iconById(id);
      if (!ic) return '';
      n++;
      var on = sel.indexOf(id) >= 0;
      return '<button class="check try-cell' + (on ? ' done' : '') + '" type="button" data-act="welcome-try" data-pic="' + id + '" aria-pressed="' + on + '" aria-label="' + esc(ic.name) + '">' +
        '<span class="it-ic" aria-hidden="true">' + svgPic(ic) + '</span><span class="nm">' + esc(ic.name) + '</span><span class="box" aria-hidden="true">✓</span></button>';
    }).join('');
    var demo = $('welcome-demo');
    if (demo) demo.innerHTML = bagArt(tryProgress(sel), sel);
    return n;
  }
  // morning: 밤 물건을 다 챙기고 남은 아침 물건 수 (morningLeft 의 길이)
  function countText(pr, morning) {
    if (!pr.total) return '아직 챙길 물건이 없어요';
    if (pr.done >= pr.total) return '가방 다 챙겼어요!';
    if (morning) return '아침에 넣을 것 ' + morning + '개 남았어요';
    return pr.total + '개 중 ' + pr.done + '개 챙겼어요';
  }
  // 밤 물건을 다 챙겼으면(Logic.nightDone) 아직 안 챙긴 아침 물건들, 아니면 []
  function morningLeft(S, kid, bag) {
    if (!Logic.nightDone(S, kid, bag)) return [];
    var done = S.checks[Logic.checkKey(kid.id, bag.date)] || [];
    return bag.items.filter(function (it) { return !it.always && done.indexOf(it.name) < 0; });   // R-140 늘 가방 물건은 남은 것이 아니다
  }
  // 가방 화면 #extra-line 안의 아침 물건 묶음: 칩을 누르면 가방 시트 칸과 같은 toggleCheck 로 챙긴다
  function morningRowHTML(list) {
    if (!list.length) return '';
    return '<span class="xg morning-left no-print" id="morning-left" role="group" aria-label="아침에 넣을 것"><span class="xhead">아침</span>' +
      list.map(function (it) {
        return '<button class="chip ml-chip" type="button" data-act="check" data-name="' + esc(it.name) + '" aria-label="' + esc(it.name) + ' 챙기기">' +
          '<span class="it-ic" aria-hidden="true">' + itemPic(it) + '</span>' + esc(it.name) + '</button>';
      }).join('') + '</span>';
  }

  var ARTS = {
    bag: '<svg class="art" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="62" r="54" fill="var(--soft)"/><path class="strap" d="M32 54 C20 58 20 84 32 92" fill="none" stroke="var(--accent-deep)" stroke-width="5" stroke-linecap="round"/><path class="strap" d="M88 54 C100 58 100 84 88 92" fill="none" stroke="var(--accent-deep)" stroke-width="5" stroke-linecap="round"/><path d="M52.5 38 V34 a7.5 7.5 0 0 1 15 0 V38" fill="none" stroke="var(--ink)" stroke-width="5"/><rect x="30" y="38" width="60" height="62" rx="16" fill="var(--accent)"/><path class="zip" d="M40 52 H80 M75 52 v5" fill="none" stroke="var(--on-accent)" stroke-width="3" stroke-linecap="round"/><rect class="pocket" x="40" y="64" width="40" height="22" rx="7" fill="var(--surface)"/><path d="M50 75 l7 6 l13 -12" fill="none" stroke="var(--sub)" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    week: '<svg class="art" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="62" r="54" fill="var(--subsoft)"/><rect x="24" y="30" width="72" height="66" rx="12" fill="var(--surface)" stroke="var(--sub)" stroke-width="4"/><rect x="24" y="30" width="72" height="16" rx="8" fill="var(--sub)"/><g fill="var(--line)"><rect x="32" y="54" width="14" height="10" rx="3"/><rect x="53" y="54" width="14" height="10" rx="3"/><rect x="74" y="54" width="14" height="10" rx="3"/><rect x="32" y="72" width="14" height="10" rx="3"/></g><rect x="53" y="72" width="14" height="10" rx="3" fill="var(--accent)"/></svg>',
    rest: '<svg class="art" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="62" r="54" fill="var(--soft)"/><circle cx="60" cy="56" r="20" fill="var(--gold)"/><path d="M30 92 q30 -18 60 0" fill="none" stroke="var(--sub)" stroke-width="6" stroke-linecap="round"/></svg>',
    pack: '<svg class="art" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="62" r="54" fill="var(--soft)"/><path d="M28 52 h64 l-8 44 h-48 z" fill="var(--gold)"/><rect x="40" y="34" width="12" height="26" rx="3" fill="var(--sub)"/><rect x="56" y="28" width="10" height="32" rx="3" fill="var(--accent)"/><rect x="70" y="38" width="12" height="22" rx="3" fill="var(--violet)"/></svg>'
  };

  function emptyBox(art, title, text, btns) {
    var h = '<div class="card empty">' + (ARTS[art] || '') + '<h3>' + esc(title) + '</h3>' + (text ? '<p>' + esc(text) + '</p>' : '') + '<div class="row wrap" style="justify-content:center;width:100%;max-width:360px">';
    // 주 버튼은 폭을 채운 큰 버튼, 나머지는 그 아래로 세로로 쌓는다
    btns.forEach(function (b, i) {
      h += '<button class="btn ' + (i === 0 ? 'main big wide' : 'wide') + '" type="button" data-act="' + b.act + '"' + (b.extra || '') + '>' + esc(b.label) + '</button>';
    });
    return h + '</div></div>';
  }

  // 카드·시트 안의 작은 빈 목록: 선 그림(DATA.ICONS id) + 한 줄 + 바로 시작 버튼
  // MINI_PICS: 이 파일에서 miniEmpty 에 넘기는 그림 id 모두 (logic.js selfTest 가 ICONS 에 있는지 본다)
  var MINI_PICS = ['bag', 'kid', 'calendar', 'school', 'book', 'pencil', 'bottle', 'search', 'person', 'sun'];
  function miniEmpty(id, text, btn) {
    var ic = iconById(id) || iconById('bag');
    return '<div class="mini-empty"><span class="em" aria-hidden="true">' + svgPic(ic) + '</span><p>' + esc(text) + '</p>' +
      '<button class="btn small main" type="button" data-act="' + btn.act + '"' + (btn.extra || '') + '>' + esc(btn.label) + '</button></div>';
  }

  // ---- 아이 고르기 줄 ----
  function renderKids(S) {
    // 아이가 없으면 줄을 숨긴다(가방 빈 화면 카드의 '시작하기'가 같은 일을 한다)
    var empty = S.kids.length === 0;
    $('kids').classList.toggle('hidden', empty);
    // 보낼 글이 없으니 머리의 보내기 버튼도 숨긴다
    var share = document.querySelector('.top [data-act=share]');
    if (share) share.hidden = empty;
    if (empty) { $('kids').innerHTML = ''; return; }
    var h = '';
    var bk = Logic.bagDate(new Date(), S.settings);
    S.kids.forEach(function (k) {
      var c = kidChipState(S, k, bk);
      h += '<button class="chip kid-chip' + (k.id === S.cur ? ' on' : '') + (c.all ? ' kid-done' : '') + '" type="button" data-act="kid-pick" data-id="' + k.id + '" aria-label="' + esc(c.label) + '">' +
        kidAvaHTML(k) + esc(k.name) + (k.sample ? ' (예시)' : '') +
        (c.pr.total ? '<span class="kid-prog" aria-hidden="true">' + (c.all ? '✓' : c.pr.done + '/' + c.pr.total) + '</span>' : '') + '</button>';
    });
    h += '<button class="chip add" type="button" data-act="kid-new" aria-label="아이 넣기">+</button>';
    $('kids').innerHTML = h;
    fadeSoon($('kids'));   // R-97 아이가 많아 넘치면 끝 흐림
  }

  // 아이 칩 하나의 오늘 밤 진행: 다 챙겼거나(아침 물건만 남았어도) 밤 챙기기가 끝났으면 all
  function kidChipState(S, k, bk) {
    var bag = Logic.buildBag(S, k, bk);
    var pr = Logic.progress(S, k, bag);
    var all = pr.total > 0 && (pr.done === pr.total || Logic.nightDone(S, k, bag));
    var name = k.name + (k.sample ? ' (예시)' : '');
    var label = !pr.total ? name : name + ', ' + (all ? pr.total + '개 가운데 ' + pr.done + '개 챙김, 오늘 밤 다 챙김' : pr.total + '개 가운데 ' + pr.done + '개 챙김');
    return { pr: pr, all: all, label: label };
  }

  // 체크 하나를 바꾼 뒤 그 아이 칩만 고친다 (updateBag 은 다시 그리지 않으므로)
  function updateKidChip(S, kid, k) {
    // 가방 시트 위 칩 줄(#bs-kids)은 시트가 보여 주는 날(k)로 센다
    var bc = document.querySelector('#bs-kids [data-act="bs-kid"][data-id="' + kid.id + '"]');
    if (bc && k) updateChipEl(bc, kidChipState(S, kid, k));
    var chip = document.querySelector('#kids [data-act="kid-pick"][data-id="' + kid.id + '"]');
    if (!chip) return;
    updateChipEl(chip, kidChipState(S, kid, Logic.bagDate(new Date(), S.settings)));
  }
  function updateChipEl(chip, c) {
    chip.classList.toggle('kid-done', c.all);
    chip.setAttribute('aria-label', c.label);
    var sp = chip.querySelector('.kid-prog');
    if (!c.pr.total) { if (sp) chip.removeChild(sp); return; }
    if (!sp) {
      sp = document.createElement('span');
      sp.className = 'kid-prog';
      sp.setAttribute('aria-hidden', 'true');
      chip.appendChild(sp);
    }
    sp.textContent = c.all ? '✓' : c.pr.done + '/' + c.pr.total;
  }

  // ---- 가방 화면: 한 화면에 이름 칩 · 날짜 카드 · 가방 그림 · 수업 한 줄 · 방과후 한 줄 · 버튼 ----
  function dDay(k, todayKey) { return Math.round((Logic.fromKey(k) - Logic.fromKey(todayKey)) / 86400000); }

  // 처음 설정 3단계 카드: 날짜 카드 자리를 대신해 머리에 그 날짜를 보인다. 셋을 다 끝내거나(app.js renderAll 이 setupDone 을 저장) 건너뛰면(setup-skip) 그리지 않는다
  // R-96 첫 아이를 넣자마자 다른 보호자 초대: submitKid 가 V.invite 에 그 아이 id 를 둔다. 가족 링크를 한 번 열면(inviteAsked) 다시 그리지 않는다
  // R-126 권유는 한 번에 하나씩: 둘러보기 중(V.tour !== null)에는 초대 줄·형제 줄 모두 그리지 않고, 끝나면 초대 줄 → (가족 링크를 연 뒤) 형제 줄 차례로 나온다
  function inviteOn(S, V, kid) {
    if (V && V.tour !== null && V.tour !== undefined) return false;   // 둘러보기 중 (V.tour !== null)
    return !!(kid && !kid.sample && V && V.invite === kid.id && !V.kidMode && S.settings.inviteAsked === false);
  }
  // R-102 첫 아이 뒤 형제 넣기 권하기: 예시가 아닌 아이가 1명이고 아직 묻지 않았으면(siblingAsked false) 카드 맨 아래에 두 버튼
  function siblingOn(S, V) {
    if (!S || !S.settings || S.settings.siblingAsked !== false) return false;
    if (V && V.tour !== null && V.tour !== undefined) return false;   // 둘러보기 중 (V.tour !== null)
    if (V && V.kidMode) return false;
    var own = (S.kids || []).filter(function (x) { return x && !x.sample; });
    return own.length === 1;
  }
  function siblingRow(S, V) {
    if (!siblingOn(S, V)) return '';
    return '<div class="sibling-row" id="sibling-row"><span class="tiny">동생이나 형·언니도 챙기나요? 지금 넣으면 아이마다 가방이 따로 생겨요</span>' +
      '<div class="row wrap"><button class="btn small wide" data-act="sibling-add">다른 아이도 넣기</button>' +
      '<button class="btn small wide" data-act="sibling-no">혼자예요</button></div></div>';
  }
  function setupCard(S, kid, k, V) {
    if (S.settings.setupDone) return '';
    var st = Logic.setupSteps(S, kid);
    if (!st || st.all) return '';
    var dw = Logic.dow(k);
    var rows = [
      { s: st.steps[0], title: '시간표 칸 5개 채우기 (' + st.steps[0].filled + ' / ' + st.steps[0].total + ')', act: 'go', extra: ' data-to="week"', label: '시간표' },
      { s: st.steps[1], title: '방과후 · 학원 1개 넣기', act: 'after-new', extra: ' data-d="' + (dw >= 1 && dw <= 5 ? dw : 1) + '"', label: '+ 방과후' },
      { s: st.steps[2], title: '알림장 넣거나 한 번 챙기기', act: 'note-new', extra: '', label: '+ 알림장' }
    ];
    var h = '<div class="card setup-steps no-print" id="setup-steps"><div class="row"><div class="setup-head"><b>처음 설정 3단계</b><span class="tiny">' + Logic.dayLabel(k) + '</span></div><span class="pill">' + st.n + ' / 3</span>' +
      '<button class="btn small" type="button" data-act="setup-skip">건너뛰기</button></div>';
    rows.forEach(function (r, i) {
      h += '<div class="step' + (r.s.done ? ' done' : '') + '"><span class="st-no" aria-hidden="true">' + (r.s.done ? '✓' : (i + 1)) + '</span>' +
        '<b style="flex:1">' + esc(r.title) + '</b>' +
        (r.s.done ? '<span class="tiny">끝</span>' : '<button class="btn small" type="button" data-act="' + r.act + '"' + r.extra + '>' + esc(r.label) + '</button>') + '</div>';
    });
    // 카드 맨 아래: 다른 보호자 폰에도 같은 시간표를 넣는 가족 링크 (R-96)
    var inviteRow = inviteOn(S, V, kid) ? '<div class="invite-row" id="invite-row"><span class="tiny">함께 챙기는 보호자 폰에도 같은 시간표를 넣어요</span>' +
      '<button class="btn small wide invite-btn" type="button" data-act="family-link" data-id="' + kid.id + '">다른 보호자 폰에도 넣기</button></div>' : '';
    // 카드 맨 아래: 초대 줄이 있으면 그것만, 없을 때만 형제 넣기 권하기 (R-102, R-126 한 번에 하나씩)
    h += inviteOn(S, V, kid) ? inviteRow : (siblingOn(S, V) ? siblingRow(S, V) : '');
    return h + '</div>';
  }

  // 처음 가방 카드: 기본 시간표로 아이를 넣자마자 그 시간표가 만든 가방을 알려 준다 (app.js submitKid 가 V.firstBag 을 둔다)
  function firstBagCard(bag, S, V, kid) {
    var cnt = groupCounts(bag, []);
    var parts = [];
    PAGE_G.forEach(function (g) { if (cnt[g]) parts.push(PAGE_NAME[g] + ' ' + cnt[g].t); });
    // R-96 첫 아이를 넣자마자 다른 보호자 폰에도 넣기 (가족 링크)
    var inviteRow = inviteOn(S, V, kid) ? '<div class="invite-row" id="invite-row"><span class="tiny">함께 챙기는 보호자 폰에도 같은 가방이 생겨요</span>' +
      '<button class="btn small wide invite-btn" type="button" data-act="family-link" data-id="' + kid.id + '">다른 보호자 폰에도 넣기</button></div>' : '';
    // R-126 둘러보기 중에는 '교과서는 학교에 둬요' 버튼도 그리지 않는다 (끝나면 app.js endTour 가 다시 그려 나타난다)
    var touring = !!(V && V.tour !== null && V.tour !== undefined);   // V.tour !== null
    var stay = touring ? '' : '<button class="btn small" type="button" data-act="stay-textbooks">교과서는 학교에 둬요</button>';
    return '<div class="card first-bag no-print" id="first-bag">' +
      '<h3>' + esc(Logic.dayLabel(bag.date)) + ' 가방이 만들어졌어요</h3>' +
      '<p class="fb-count">' + esc(parts.join(' · ') || '챙길 물건 0') + '</p>' +
      '<p class="tiny">시간표의 수업마다 챙길 물건을 모았어요. 다른 날도 시간표만 맞으면 저절로 바뀌어요.</p>' +
      '<div class="row wrap">' + stay +
      '<button class="btn small" type="button" data-act="first-bag-week">시간표 고치기</button>' +
      '<button class="btn small main" type="button" data-act="first-bag-ok">알겠어요</button></div>' +
      (inviteOn(S, V, kid) ? inviteRow : (siblingOn(S, V) ? siblingRow(S, V) : '')) + '</div>';
  }

  var DAY_TAG = ' <span class="day-tag">이날</span>';   // 시간표와 다른 칸의 표 (색만으로 알리지 않게 글자로)

  function renderBag(S, V, kid, k, todayKey) {
    var root = $('bag-root');
    if (!kid) {
      root.innerHTML = emptyBox('bag', '아이를 알려 주세요', '', [
        { act: 'kid-new', label: '시작하기' }, { act: 'sample-add', label: '예시로 둘러보기' }]);
      $('print-area').innerHTML = '';
      return;
    }
    var bag = Logic.buildBag(S, kid, k);
    var pr = Logic.progress(S, kid, bag);
    var h = '';

    // 예시 아이를 보고 있으면 맨 위에 '내 아이로 시작' 한 줄
    if (kid.sample) {
      h += '<div class="sample-bar no-print" id="sample-bar"><span class="sb-tag">예시예요</span>' +
        '<span class="sb-txt">' + esc(Logic.nameI(kid.name)) + ' 가방은 둘러보기용이에요</span>' +
        '<button class="btn small main" type="button" data-act="sample-start">내 아이로 시작</button></div>';
    }

    // 아이를 막 넣었으면 처음 가방 카드, 아니면 처음 설정 카드가 날짜 카드 자리를 대신한다
    var setup = (V.firstBag && !S.settings.firstBagSeen && bag.school) ? firstBagCard(bag, S, V, kid) : setupCard(S, kid, k, V);
    // 이날만 바꾸기: 아래 줄 옆 세로 버튼 대신 날짜 카드 안 연필 아이콘 버튼 (학교 가는 날만)
    var editBtn = bag.school ? '<button class="icon-btn day-edit-btn no-print" type="button" data-act="edit-open" aria-label="이날만 바꾸기">' + EDIT_IC + '</button>' : '';
    h += setup || ('<div class="card date-card" data-swipe="day">' +
      '<button class="icon-btn" type="button" data-act="day-prev" aria-label="앞 학교 가는 날">‹</button>' +
      '<div class="mid"><span class="rel">' + Logic.relLabel(k, todayKey) + ' 가방' +
      (bag.breakDay ? ' <span class="day-tag break-tag" id="break-tag">쉬는 날 · 학원만</span>' : '') + '</span><div class="big">' + Logic.label(k) + '</div></div>' +
      editBtn +
      '<button class="icon-btn" type="button" data-act="day-next" aria-label="다음 학교 가는 날">›</button></div>');

    // 며칠 뒤 준비물: 날짜 카드 바로 아래 작은 알약, 누르면 시트
    var up = Logic.upcoming(S, kid, k, 7);
    var top = '';
    if (up.length) {
      top += '<button class="up-pill" type="button" id="bag-upcoming" data-act="upcoming">D-' + dDay(up[0].date, todayKey) + ' ' + esc(up[0].title || '알림장') + ' 준비물' +
        (up.length > 1 ? ' 외 ' + (up.length - 1) : '') + '</button>';
    }
    top += '<span class="spacer"></span>';
    if (V.offset !== 0) top += '<button class="chip" type="button" data-act="day-now">↺ 지금 가방</button>';
    // 처음 설정·처음 가방 카드가 날짜 카드를 대신하는 동안에는 이날만 바꾸기를 이 줄에 둔다
    if (setup && editBtn) top += editBtn;
    // 이번 주 가방 한눈에 (학교 가는 날 5일)
    top += '<button class="chip" type="button" id="bag-weekbag" data-act="weekbag-open">이번 주</button>';
    h += '<div class="top-row no-print">' + top + '</div>';

    if (!bag.school && !bag.breakDay) {
      root.innerHTML = h + emptyBox('rest', '이날은 쉬는 날이에요', '', [{ act: 'day-next', label: '다음 학교 가는 날' }]);
      $('print-area').innerHTML = '';
      return;
    }

    var ml = morningLeft(S, kid, bag);
    var time = sceneTime();
    h += '<div class="bag-stage" id="bag-ring" data-time="' + time + '" style="' + bagStyle(kid) + '">' + bagArt(pr, checkedPics(S, kid, bag)) + '</div>';
    h += '<p class="bag-count" id="bag-count" aria-live="polite">' + countText(pr, ml.length) + '</p>';

    // 그날 수업 한 줄 · 방과후 한 줄 (이 두 줄만. 입고·빨래·아침은 아래 #extra-line 한 줄로 합친다)
    h += '<div class="day-lines"><div class="dl-col">';
    // 그날 수업 한 줄 (넘치면 옆으로 밀기). 이날만 바꾼 칸에는 '이날' 표
    // 교시 칩은 버튼: 누르면 그 요일·교시 과목 고르기 시트가 열려 바로 고친다(app.js period-fix). 빈 교시는 '+' 칩
    // R-98 쉬는 날 가방(breakDay)은 수업 줄을 그리지 않고 방과후 줄만
    if (!bag.breakDay) {
      h += '<div class="strip" aria-label="수업"><span class="lab">수업</span>';
      var any = false;
      bag.periods.forEach(function (p, i) {
        var ch = bag.changedP.indexOf(i) >= 0;
        if (p) any = true;
        var n = i + 1;
        var al = n + '교시 과목 고치기' + (p ? ', 지금 ' + p : ', 빈 칸') + (ch ? ', 이날만 바꿈' : '');
        h += '<button class="ls' + (ch ? ' changed' : '') + (p || ch ? '' : ' add') + '" type="button" data-act="period-fix" data-i="' + i + '" aria-label="' + esc(al) + '">' +
          (p ? n + '교시 ' + esc(p) : (ch ? n + '교시 없음' : '+ ' + n + '교시')) + (ch ? DAY_TAG : '') + '</button>';
      });
      if (!any) h += '<button class="chip" type="button" data-act="go" data-to="week">시간표 넣기 ›</button>';
      h += '</div>';
    }

    // 방과후 · 데리러 갈 사람 한 줄
    h += '<div class="strip" aria-label="방과후와 데리러 갈 사람"><span class="lab">방과후</span>';
    // R-113 하교 칩: 마지막 교시 끝 시각과 그 요일 하교 데리러 갈 사람. 누르면 사람 고르기 시트(app.js home-who)
    var dm = Logic.dismissal(S, kid, k);
    if (dm) {
      var dmAl = dm.time + ' 하교, ' + (dm.who ? dm.who + '이(가) 데리러 가요' : '데리러 갈 사람 정하지 않음') + '. 눌러서 ' + DATA.DOW[Logic.dow(k)] + '요일 하교 데리러 갈 사람 고르기';
      h += '<button class="pk home-pk' + (dm.who ? '' : ' unset') + '" type="button" data-act="home-who" data-d="' + Logic.dow(k) + '" aria-label="' + esc(dmAl) + '">' +
        '<span class="em" aria-hidden="true">🏫</span>' + esc(dm.time) + ' 하교 → ' + (dm.who ? '<b>' + esc(dm.who) + '</b>' : '정하기') + '</button>';
    }
    if (!bag.pickups.length && !dm) h += '<span class="tiny">없어요</span>';
    bag.pickups.forEach(function (p) {
      h += '<span class="pk' + (p.changed ? ' changed' : '') + '"><span class="em" aria-hidden="true">' + packPic(p) + '</span>' + esc(p.time || '') + ' ' + esc(p.name) +
        (p.off ? ' 쉼' : (p.who ? ' → <b>' + esc(p.who) + '</b>' : '')) + (p.changed ? DAY_TAG : '') + '</span>';
    });
    // 데리러 갈 사람 겹침: 같은 사람이 40분 안에 두 곳 이상이면 경고 칩. 누르면 이날만 바꾸기 시트에서 사람을 바꾼다
    Logic.pickupConflicts(S, k).forEach(function (c) {
      var n = c.items.length;
      var cnt = n === 2 ? '두' : n === 3 ? '세' : n === 4 ? '네' : String(n);
      var al = c.who + ' ' + c.items.map(function (x) { return x.time + ' ' + x.kid + ' ' + x.name; }).join(', ') + ' 겹쳐요. 눌러서 이날 데리러 갈 사람 바꾸기';
      h += '<button class="chip pk-clash no-print" type="button" data-act="edit-open" aria-label="' + esc(al) + '">⚠ ' +
        esc(c.who) + ' ' + esc(c.items[0].time) + ' ' + cnt + ' 곳</button>';
    });
    h += '</div></div></div>';   // 방과후 줄 · .dl-col · .day-lines 닫기

    // 덧붙임 한 줄 #extra-line: 입고 · 빨래 · 아침 묶음을 머리 글자 칩과 함께 한 줄에 (셋 다 없으면 그리지 않는다)
    var ex = '';
    // 입고 갈 것: 그날 가방에 입고 갈 것(S.wear)
    var wearIt = bag.items.filter(function (it) { return it.wear; });
    if (wearIt.length) {
      ex += '<span class="xg wear-line" id="wear-line" role="group" aria-label="입고 갈 것 (전날 밤 꺼내 두기)"><span class="xhead">입고</span>' +
        wearIt.map(function (it) {
          return '<span class="ls wear"><span class="it-ic" aria-hidden="true">' + itemPic(it) + '</span>' + esc(it.name) + '</span>';
        }).join('') + '</span>';
    }
    // 빨래해 둘 것: 앞 학교 가는 날 쓴 체육복·수영복 같은 것이 사흘 안에 또 필요하면
    var wash = Logic.washPlan(S, kid, k);
    if (wash.length) {
      ex += '<span class="xg wash-line" id="wash-line" role="group" aria-label="빨래해 둘 것"><span class="xhead">빨래</span>' +
        wash.map(function (w) {
          return '<span class="ls wash"><span class="it-ic" aria-hidden="true">' + pic(w.name) + '</span>' +
            Logic.shortLabel(w.date) + ' ' + esc(w.name) + '</span>';
        }).join('') + '</span>';
    }
    // 하교 때 집에 가져올 것: 그날 '집에' 규칙(실내화·주말 숙제)과 쓰고 난 체육복·빈 도시락통
    // R-149 가방 화면은 다음 날 가방을 보이므로 하교 줄은 앞 학교 가는 날(Logic.prevSchoolDay(k))의 하교 물건이다.
    //        칩은 버튼: 누르면 가져왔다고 표시하거나 지운다(app.js home-check, S.homeChecks[Logic.checkKey(kid.id, 그날)]).
    //        가져온 것은 .done 과 ✓
    var homeK = Logic.prevSchoolDay(k, (S.settings && S.settings.holidays) || []);
    var home = Logic.homeItems(S, kid, homeK);
    if (home.length) {
      var hGot = {};
      (((S.homeChecks || {})[Logic.checkKey(kid.id, homeK)]) || []).forEach(function (x) { hGot[Logic.norm(x).toLowerCase()] = true; });
      var hLeft = Logic.homeLeft(S, kid, homeK).length;
      ex += '<span class="xg home-line" id="home-line" role="group" data-k="' + homeK + '" aria-label="' + esc(Logic.shortLabel(homeK) + ' 하교 때 집에 가져올 것, ' + (hLeft ? hLeft + '개 남음' : '다 가져왔어요')) + '"><span class="xhead">하교</span>' +
        home.map(function (x) {
          var got = !!hGot[Logic.norm(x.name).toLowerCase()];
          return '<button class="ls home' + (got ? ' done' : '') + '" type="button" data-act="home-check" data-name="' + esc(x.name) + '" aria-pressed="' + got + '" title="' + esc(x.why) + '"' +
            ' aria-label="' + esc(x.name + (got ? ', 가져왔어요. 누르면 표시 지우기' : ', 누르면 가져왔다고 표시')) + '">' +
            '<span class="it-ic" aria-hidden="true">' + pic(x.name) + '</span>' + esc(x.name) + (got ? '<span class="hc-mark" aria-hidden="true">✓</span>' : '') + '</button>';
        }).join('') + '</span>';
    }
    // 밤 물건을 다 챙겼으면 아침에 넣을 물건
    ex += morningRowHTML(ml);
    if (ex) h += '<div class="strip extra-line" id="extra-line" aria-label="입고 · 빨래 · 하교 · 아침">' + ex + '</div>';

    // R-107 살 것이 있으면 가방 버튼 바로 위에 '사 둘 것 n개' 칩 (누르면 며칠 뒤 준비물 시트의 살 것 줄로). 0개면 그리지 않는다
    var nBuy = (S.buy || []).length;
    if (nBuy) h += '<div class="buy-line-row no-print"><button class="chip buy-line" id="buy-line" type="button" data-act="buy-open" aria-label="사 둘 것 ' + nBuy + '개 보기">🛒 사 둘 것 ' + nBuy + '개</button></div>';

    h += '<div class="bag-btns no-print">' +
      '<button class="btn main big" type="button" data-act="bag-open"' + (bag.items.length ? '' : ' disabled') + '>가방 챙기기</button>' +
      '<button class="btn" type="button" data-act="note-new">+ 알림장</button></div>';
    // 장면은 다시 만들지 않는다: 같은 때(밤·아침·낮)의 장면이 이미 있으면 그 요소를 떼어 두었다가 새 .bag-stage 의 bag-art 뒤에 다시 붙인다
    // (날짜 카드로 다른 날을 봐도 별 반짝임이 처음부터 다시 돌지 않는다. updateBag 은 .bag-art 만 고치므로 장면을 건드리지 않는다)
    var oldScene = root.querySelector('.bag-stage > .scene');
    if (oldScene && oldScene.getAttribute('data-time') === time) oldScene.parentNode.removeChild(oldScene);
    else oldScene = null;
    root.innerHTML = h;
    var stage = $('bag-ring');
    if (stage) {
      if (oldScene) stage.appendChild(oldScene);
      else stage.insertAdjacentHTML('beforeend', sceneArt(time));
    }
    renderPrint(kid, bag);
    // R-97 수업 줄·방과후 줄·#extra-line 이 넘치면 끝을 흐리게 (줄마다 scroll 에 stripFade 를 건다)
    fadeSoon(root);
  }

  // 인쇄할 때만: 그날 가방을 쪽 이름별 목록으로
  function renderPrint(kid, bag) {
    var h = '<h1>' + esc(Logic.nameI(kid.name)) + ' ' + Logic.dayLabel(bag.date) + ' 가방</h1>';
    PAGE_G.forEach(function (g) {
      var list = bag.items.filter(function (it) { return pageGroup(it) === g; });
      if (!list.length) return;
      h += '<h2>' + PAGE_NAME[g] + '</h2><ul>' + list.map(function (it) { return '<li>☐ ' + esc(it.name) + (it.qty > 1 ? ' ×' + it.qty : '') + ' — ' + esc(it.sources.join(' · ')) + '</li>'; }).join('') + '</ul>';
    });
    $('print-area').innerHTML = h;
  }

  // ---- 가방 시트: 쪽 이름 띠(알림장 · 수업 · 방과후 · 매일 · 아침), 한 쪽에 12칸(아이가 챙겨요는 9칸) ----
  var PAGE_G = ['note', 'class', 'after', 'sub', 'daily', 'wear', 'morning', 'out'];
  var PAGE_NAME = { note: '알림장', class: '수업', after: '방과후', sub: '보조가방', daily: '매일', wear: '입고 가요', morning: '아침', out: '꺼낼 것' };
  // 요일마다 챙길 것은 매일 쪽 맨 앞에, 입고 갈 것(S.wear)은 '입고 가요' 쪽에, 아침에 넣을 물건(S.morning)은 맨 끝 아침 쪽에
  // R-128 보조가방 꾸러미에서만 온 물건(it.sub)은 '보조가방' 쪽에 (입고 갈 것은 가방에 넣지 않으니 '입고 가요' 가 먼저)
  function pageGroup(it) { return it.wear ? 'wear' : it.sub ? 'sub' : it.morning ? 'morning' : (it.group === 'rule' ? 'daily' : it.group); }

  // 자주 덜 챙긴 물건(최근 30일 2번 이상)은 말없이 그 쪽 맨 앞 칸에 놓기만 한다
  // 어제 가방에만 있던 물건(out)은 맨 끝 '꺼낼 것' 쪽에
  // 챙긴 물건(done)은 같은 쪽(g) 안에서 안 챙긴 물건 뒤로 가라앉는다(R-70). 자주 덜 챙긴 것 맨 앞은 안 챙긴 것들 안에서만
  // R-152 쪽 나누기 기준: S.settings.bagOrder 'place' 이면 Logic.placeGroups 묶음마다 쪽 하나(키 'p0'·'p1'…, 놓는 곳이 없는 물건은
  // 맨 끝 'pz' = '자리 안 정함'), 아니면 예전대로 알림장·수업… 쪽. keyOf(it) 는 그 물건의 쪽 키, order 는 쪽 차례, name 은 띠 이름
  var PLACE_NONE = '자리 안 정함';
  function isPlaceOrder(S) { return !!(S && S.settings && S.settings.bagOrder === 'place'); }
  function bagGroups(S, bag) {
    if (!isPlaceOrder(S)) return { place: false, keyOf: pageGroup, order: PAGE_G, name: PAGE_NAME };
    var map = {}, order = [], name = {};
    Logic.placeGroups(S, bag).forEach(function (pg, i) {
      var key = pg.place ? 'p' + i : 'pz';
      order.push(key);
      name[key] = pg.place || PLACE_NONE;
      pg.items.forEach(function (it) { map[it.name] = key; });
    });
    order.push('out');
    name.out = PAGE_NAME.out;
    return { place: true, keyOf: function (it) { return map[it.name] || 'pz'; }, order: order, name: name };
  }
  function bagPages(bag, miss, per, out, done, bg) {
    done = done || [];
    bg = bg || bagGroups(null, bag);
    var by = {};
    bag.items.forEach(function (it, i) {
      var g = bg.keyOf(it);
      var d = done.indexOf(it.name) >= 0 ? 1 : 0;
      (by[g] || (by[g] = [])).push({ it: it, i: i, d: d, first: !d && (miss[Logic.norm(it.name).toLowerCase()] || 0) >= 2 ? 1 : 0 });
    });
    if (out.length) by.out = out.map(function (name, i) { return { it: { name: name }, i: i, d: 0, first: 0 }; });
    var pages = [];
    bg.order.forEach(function (g) {
      var list = by[g];
      if (!list) return;
      list.sort(function (a, b) { return (a.d - b.d) || (b.first - a.first) || (a.i - b.i); });
      for (var s = 0; s < list.length; s += per) pages.push({ g: g, rows: list.slice(s, s + per) });
    });
    return pages;
  }
  // 칸 순번(그 쪽 안 0~11): 가방 시트를 열 때 cellIn 이 calc(var(--i) * 30ms) 만큼 늦게 시작해 차례로 튀어나온다
  function idxAttr(i) { return typeof i === 'number' ? ' style="--i:' + Math.min(i, 11) + '"' : ''; }
  // isNew: 어제 가방에 없던 물건이면 칸 왼쪽 위에 '새로'. data-g: 쪽마다 그림 바탕 색(style.css)
  // 수량이 2 이상이면 이름 옆에 '×n' (R-80: '휴지 심'·'휴지 심 2개' 를 한 칸으로 합치고 가장 큰 수를 보인다)
  // place: R-95 아이가 챙겨요일 때만 넘어오는 집 안 놓는 곳 (있으면 이름 아래 작은 줄 + 읽기 이름에 붙인다)
  // R-142 교과서·공책·책 칸의 과목: it.sources 의 'n교시 과목이름' 출처 가운데 처음 맞는 과목 꾸러미(S.packs, kind 'subj'). 없으면 null
  var SUBJ_PICS = ['textbook', 'notebook', 'book'];
  function subjPackOf(S, it) {
    if (!S || !it || SUBJ_PICS.indexOf(it.pic) < 0 || !Array.isArray(it.sources)) return null;
    var packs = S.packs || [];
    for (var s = 0; s < it.sources.length; s++) {
      var m = /^\d+교시 (.+)$/.exec(it.sources[s]);
      if (!m) continue;
      for (var p = 0; p < packs.length; p++) if (packs[p] && packs[p].kind === 'subj' && packs[p].name === m[1]) return packs[p];
    }
    return null;
  }
  function cellHTML(it, on, isNew, i, place, S) {
    var q = it.qty > 1 ? it.qty : 0;
    var al = !!it.always;   // R-140 늘 가방에 있는 물건: 늘 챙긴 칸 + ✓ 도장
    if (al) on = true;
    var pk = subjPackOf(S, it);   // R-142 과목 표시 + 과목 색 (--c)
    var st = typeof i === 'number' ? '--i:' + Math.min(i, 11) : '';
    if (pk) st += (st ? ';' : '') + '--c:var(' + cellColor(pk) + ')';
    // R-151 한 칸에 꼬리표는 하나만: 과목 표가 있는 칸은 '새로' 표 대신 .check.is-new(왼쪽 위 점 하나)
    var newTag = isNew && !pk, newDot = isNew && !!pk;
    return '<button class="check' + (on ? ' done' : '') + (al ? ' always' : '') + (newDot ? ' is-new' : '') + '"' + (st ? ' style="' + st + '"' : '') + ' type="button" data-act="check" data-g="' + pageGroup(it) + '"' + (pk ? ' data-subj="' + esc(pk.id || pk.name) + '"' : '') + ' data-name="' + esc(it.name) + '" aria-pressed="' + on + '" aria-label="' + esc(it.name) + (q ? ' ' + q + '개' : '') + (pk ? ', ' + esc(pk.name) + ' 시간' : '') + (al ? ', 늘 가방에 있음' : '') + (it.wear ? ', 입고 갈 것 (꺼내 두기)' : '') + (isNew ? ', 어제 없던 물건' : '') + (place ? ', 놓는 곳 ' + esc(place) : '') + '">' +
      (newTag ? '<span class="new-tag" aria-hidden="true">새로</span>' : '') +
      (al ? '<span class="always-stamp" aria-hidden="true">✓ 늘</span>' : '') +
      '<span class="it-ic">' + itemPic(it) + (pk ? '<span class="subj-tag" aria-hidden="true">' + esc(UI.shortName(pk)) + '</span>' : '') + '</span><span class="nm">' + esc(it.name) + (q ? ' <span class="qty" aria-hidden="true">×' + q + '</span>' : '') + '</span>' +
      (place ? '<span class="place" aria-hidden="true">📍 ' + esc(place) + '</span>' : '') +
      '<span class="box" aria-hidden="true">✓</span></button>';
  }
  // '꺼낼 것' 칸: 눌러 꺼냈다고 표시만 한다 (챙김 수에 넣지 않는다)
  function outCellHTML(name, on, i) {
    return '<button class="check out-cell' + (on ? ' done' : '') + '"' + idxAttr(i) + ' type="button" data-act="out-check" data-name="' + esc(name) + '" aria-pressed="' + on + '" aria-label="' + esc(name) + ' 꺼내기">' +
      '<span class="it-ic">' + pic(name) + '</span><span class="nm">' + esc(name) + '</span><span class="box" aria-hidden="true">✓</span></button>';
  }
  // '+ 물건' 칸: 가방 시트에서 바로 그날 알림장에 물건을 하나 더 넣는다 (어른만, 챙김 수에 들지 않는다)
  function addCellHTML(i) {
    return '<button class="check add-cell adult-only"' + idxAttr(i) + ' data-act="bag-add" type="button" data-g="note" aria-label="이날 가방에 물건 더 넣기">' +
      '<span class="it-ic add-plus" aria-hidden="true">+</span><span class="nm">+ 물건</span></button>';
  }
  // 물건 넣기 줄(#bag-add-row)을 열거나 닫는다
  function showBagAdd(on) {
    var row = $('bag-add-row');
    if (!row) return;
    row.hidden = !on;
    clearErr('bag-add', 'bag-add-err');
    if (!on) { $('bag-add').value = ''; return; }
    try { $('bag-add').focus({ preventScroll: true }); } catch (e) { /* 포커스 못 해도 된다 */ }
  }
  // 이름으로 찾은 칸이 있는 쪽으로 옮긴다 (새로 넣은 물건이 바로 보이게). 옮긴 쪽 번호, 못 찾으면 -1
  function pageOfCell(name) {
    var cell = cellByName(name);
    var pg = cell && cell.closest('.pg');
    if (!pg) return -1;
    var all = $('bs-pages').querySelectorAll('.pg');
    for (var i = 0; i < all.length; i++) if (all[i] === pg) return setPage('bag', i);
    return -1;
  }
  // R-127 #bs-pages 에서 물건 칸(.check, '+ 물건' 칸 빼고)이 가장 많은 쪽 번호 (같으면 앞쪽, 쪽이 없으면 0). 처음 안내·도움말 미리보기의 가방 시트를 이 쪽으로 찍는다
  function fullestBagPage() {
    var root = $('bs-pages');
    if (!root) return 0;
    var pgs = root.querySelectorAll('.pg'), best = 0, bestN = -1;
    for (var i = 0; i < pgs.length; i++) {
      var n = pgs[i].querySelectorAll('.check:not(.add-cell)').length;
      if (n > bestN) { bestN = n; best = i; }
    }
    return best;
  }
  function groupCounts(bag, done, bg) {
    var cnt = {}, keyOf = bg ? bg.keyOf : pageGroup;
    bag.items.forEach(function (it) {
      var g = keyOf(it);
      var c = cnt[g] || (cnt[g] = { d: 0, t: 0 });
      c.t++;
      if (it.always || done.indexOf(it.name) >= 0) c.d++;   // R-140 늘 가방 물건은 챙긴 것
    });
    return cnt;
  }
  function renderBagSheet(S, V, kid, bag) {
    var sheet = $('sheet-bag').querySelector('.bag-sheet');
    var done = S.checks[Logic.checkKey(kid.id, bag.date)] || [];
    // R-140 늘 가방에 있는 물건(it.always)은 누르지 않아도 챙긴 칸으로 그리고 센다
    done = done.concat(bag.items.filter(function (it) { return it.always && done.indexOf(it.name) < 0; }).map(function (it) { return it.name; }));
    var pr = Logic.progress(S, kid, bag);
    sheet.classList.toggle('kid', !!V.kidMode);
    sheet.classList.toggle('closed', pr.total > 0 && pr.done >= pr.total);
    // R-106 덮개·몸통 테두리를 이 아이 가방 색으로 (끌어 닫는 중의 transform 은 건드리지 않게 --bag 만 바꾼다)
    sheet.style.setProperty('--bag', 'var(' + bagColorOf(kid) + ')');
    $('bs-title').innerHTML = kidAvaHTML(kid) + '<span>' + esc(Logic.nameI(kid.name) + ' ' + Logic.shortLabel(bag.date)) + '</span>';   // R-139 '하윤이 12/21(월)' 짧게 (잘리지 않게)
    // 아이가 둘 이상이면 시트를 닫지 않고 아이를 바꾸는 칩 줄 (아이가 챙겨요 중에는 .adult-only 로 숨는다)
    var bh = '';
    if (S.kids.length >= 2) S.kids.forEach(function (o) {
      var c = kidChipState(S, o, bag.date);
      bh += '<button class="chip kid-chip' + (o.id === kid.id ? ' on' : '') + (c.all ? ' kid-done' : '') + '" type="button" data-act="bs-kid" data-id="' + esc(o.id) + '" aria-pressed="' + (o.id === kid.id) + '" aria-label="' + esc(c.label) + '">' +
        kidAvaHTML(o) + esc(o.name) +
        (c.pr.total ? '<span class="kid-prog" aria-hidden="true">' + (c.all ? '✓' : c.pr.done + '/' + c.pr.total) + '</span>' : '') + '</button>';
    });
    $('bs-kids').innerHTML = bh;
    var kb = $('kid-mode');
    kb.setAttribute('aria-pressed', String(!!V.kidMode));
    kb.setAttribute('aria-label', '아이가 챙겨요');   // R-148 글자 대신 SVG 아이콘만 (켜짐은 aria-pressed 와 accent 바탕으로)
    kb.title = V.kidMode ? '아이가 챙겨요 (길게 누르면 꺼져요)' : '아이가 챙겨요';
    var miss = Logic.missCounts(S.history, kid.id, Logic.addDays(bag.date, -30), bag.date);
    // R-153 앞 학교 가는 날 가방을 챙긴 적이 없으면(첫날·예시 처음) 비교할 가방이 없으니 '새로' 표·'꺼낼 것' 쪽을 그리지 않는다
    var hasPrev = Logic.hasPrevBag(S, kid, bag.date);
    var diff = hasPrev ? Logic.bagDiff(S, kid, bag.date) : { add: [], out: [] };
    var outDone = S.outs[Logic.checkKey(kid.id, bag.date)] || [];
    var per = V.kidMode ? 9 : 12;
    var bg = bagGroups(S, bag);   // R-152 쪽별 · 자리별
    var ob = $('bs-order');
    if (ob) {
      ob.setAttribute('aria-pressed', String(bg.place));
      ob.textContent = bg.place ? '자리별' : '쪽별';
      ob.setAttribute('aria-label', bg.place ? '집 안 자리 순서로 보는 중 (누르면 쪽별)' : '알림장·수업 쪽별로 보는 중 (누르면 자리별)');
    }
    var pages = bagPages(bag, miss, per, diff.out, done, bg);
    // 어른이 챙길 때: 알림장 쪽 마지막 칸 자리에 '+ 물건' 칸 (알림장 쪽이 없으면 첫 쪽 앞에 새 알림장 쪽, 꽉 찼으면 그 뒤에 새 쪽)
    // 이 칸은 물건이 아니라 Logic.progress 수에 들지 않는다
    // R-152 자리별이면 새 물건은 놓는 곳이 없으니 '자리 안 정함'(pz) 쪽 끝에 (없으면 '꺼낼 것' 앞에 새 쪽)
    if (!V.kidMode) {
      var addG = bg.place ? 'pz' : 'note';
      var lastNote = -1;
      for (var pi = 0; pi < pages.length; pi++) if (pages[pi].g === addG) lastNote = pi;
      if (lastNote < 0) {
        if (!bg.place) pages.unshift({ g: 'note', rows: [], add: true });
        else {
          var at = pages.length;
          while (at > 0 && pages[at - 1].g === 'out') at--;
          pages.splice(at, 0, { g: 'pz', rows: [], add: true });
        }
      }
      else if (pages[lastNote].rows.length >= per) pages.splice(lastNote + 1, 0, { g: addG, rows: [], add: true });
      else pages[lastNote].add = true;
    }
    var cur = Math.max(0, Math.min(V.pg.bag || 0, pages.length - 1));
    var curG = pages[cur] ? pages[cur].g : '';
    var cnt = groupCounts(bag, done, bg);
    if (diff.out.length) cnt.out = { d: diff.out.filter(function (x) { return outDone.indexOf(x) >= 0; }).length, t: diff.out.length };
    var band = '';
    bg.order.forEach(function (g) {
      var c = cnt[g];
      if (!c) return;
      var first = 0;
      for (var i = 0; i < pages.length; i++) if (pages[i].g === g) { first = i; break; }
      band += '<button class="group-title g-' + g + (bg.place && g !== 'out' ? ' g-place' : '') + (c.d === c.t ? ' all-done' : '') + (g === curG ? ' on' : '') + '" type="button" data-act="pg" data-pg="bag" data-n="' + first + '" data-g="' + g + '">' +
        esc(bg.name[g]) + ' <span class="g-count" aria-label="' + c.t + '개 가운데 ' + c.d + '개 ' + (g === 'out' ? '꺼냄' : '챙김') + '">' + c.d + '/' + c.t + '</span></button>';
    });
    $('bs-band').innerHTML = band;
    if (!cur) $('bs-band').scrollLeft = 0;   // 다시 열면 띠도 첫 쪽 이름부터
    fadeSoon($('bs-band'));   // R-97 쪽 이름 띠·아이 바꾸기 줄 끝 흐림
    fadeSoon($('bs-kids'));
    renderAlwaysAsk(S, V, bag);   // R-144 첫 가방에서 늘 넣어 두는 것 고르기 줄
    setBagProgress(pr, false);
    var html = pages.map(function (p) {
      return { g: p.g, html: '<div class="grid' + (V.kidMode ? ' c3' : '') + '">' + p.rows.map(function (r, j) {
        var name = r.it.name;
        return p.g === 'out' ? outCellHTML(name, outDone.indexOf(name) >= 0, j) : cellHTML(r.it, done.indexOf(name) >= 0, hasPrev && diff.add.indexOf(name) >= 0, j, V.kidMode ? Logic.placeOf(S, name) : '', S);
      }).join('') + (p.add ? addCellHTML(p.rows.length) : '') + '</div>' };
    });
    if (!html.length) html = [{ g: '', html: miniEmpty('bag', '챙길 물건이 없어요',{ act: 'note-new', label: '+ 알림장' }) }];
    $('bs-pages').innerHTML = pagerHTML('bag', html, cur);
    V.pg.bag = cur;
    // 처음 한 번: 아직 챙기지 않은 첫 칸에 맥박 테두리 (보고 있는 쪽 먼저, 없으면 맨 앞 칸)
    if (!S.settings.coachSeen && !V.kidMode) {
      var pgs = $('bs-pages').querySelectorAll('.pg');
      var cc = (pgs[cur] && pgs[cur].querySelector(OPEN_CELL)) || $('bs-pages').querySelector(OPEN_CELL);
      if (cc) cc.classList.add('coach');
    }
    var ca = sheet.querySelector('[data-act="check-all"]');
    if (ca) ca.disabled = !bag.items.length || pr.done >= pr.total;
    var bd = sheet.querySelector('[data-act="bag-done"]');
    if (bd) bd.disabled = !bag.items.length;
    var bm = sheet.querySelector('[data-act="bs-more"]');
    if (bm) bm.disabled = !bag.items.length;   // 메뉴 두 동작 모두 물건이 있어야 뜻이 있다
    showBsMenu(false);
    renderCarry(S, kid, bag, done);
    hideBubble();
    renderKidOne(S, V, kid, bag);
  }
  // R-144 alwaysAsked 가 false 이고 아이가 챙겨요가 아니며 그날 group 'daily' 물건이 1개 이상이면 #bs-band 바로 아래에
  // '늘 넣어 두는 것' 칩 한 줄(#always-ask)을 그린다. 아니면 지운다. 칩은 always-pick, 끝 버튼은 always-ask-done
  function renderAlwaysAsk(S, V, bag) {
    var old = $('always-ask');
    var oldRow = old && old.querySelector('.aa-chips'), keepX = oldRow ? oldRow.scrollLeft : 0;   // 칩을 누를 때 다시 그려도 밀어 둔 자리 그대로
    if (old && old.parentNode) old.parentNode.removeChild(old);
    if (S.settings.alwaysAsked !== false || V.kidMode) return;
    var seen = {}, daily = bag.items.filter(function (it) {
      if (it.group !== 'daily' || seen[it.name]) return false;
      seen[it.name] = true;
      return true;
    });
    if (!daily.length) return;
    var chips = daily.map(function (it) {
      var on = Logic.isAlways(S, it.name);
      return '<button class="chip always-chip' + (on ? ' on' : '') + '" type="button" data-act="always-pick" data-name="' + esc(it.name) + '" aria-pressed="' + on + '">' +
        '<span class="aa-ic">' + itemPic(it) + '</span>' + esc(it.name) + '</button>';
    }).join('');
    var h = '<div id="always-ask" class="always-ask adult-only' + (old ? ' no-in' : '') + '" role="group" aria-label="늘 가방에 넣어 두는 것 고르기">' +
      '<span class="aa-q">늘 넣어 둬요?</span>' +
      '<div class="chips one-line aa-chips">' + chips + '</div>' +
      '<button class="btn small aa-done" type="button" data-act="always-ask-done">다 골랐어요</button></div>';
    var band = $('bs-band');
    if (band.parentNode && band.parentNode.classList.contains('bs-band-row')) band = band.parentNode;   // R-152 '쪽별'/'자리별' 칩과 띠를 묶은 줄 바로 아래
    band.insertAdjacentHTML('afterend', h);
    var row = $('always-ask').querySelector('.aa-chips');
    if (row) { row.scrollLeft = keepX; fadeSoon(row); }
  }
  // R-143 아이가 챙겨요 하나씩: 읽어 주기는 app.js 의 speak 를 받아 쓴다 (UI.setSpeak)
  var speakFn = null, kidOneLast = '';
  function setSpeak(f) { speakFn = typeof f === 'function' ? f : null; }
  // 하나씩 볼 물건: 늘 가방 물건(it.always)과 아침 물건(it.morning)을 빼고 bag.items 순서대로
  function kidOneList(bag) {
    return bag.items.filter(function (it) { return !it.always && !it.morning; });
  }
  // V.kidMode 이면 '하나씩'/'모두 보기' 칩을 보이고, V.kidOne 이면 #bs-pages 를 숨기고 #kid-one 에 아직 챙기지 않은 첫 물건을 크게 그린다
  function renderKidOne(S, V, kid, bag) {
    var box = $('kid-one'), chip = $('kid-one-toggle'), pages = $('bs-pages');
    if (!box || !chip || !pages) return '';
    var kidOn = !!V.kidMode, one = kidOn && !!V.kidOne;
    chip.hidden = !kidOn;
    chip.setAttribute('aria-pressed', String(one));
    chip.textContent = one ? '모두 보기' : '하나씩';
    chip.setAttribute('aria-label', one ? '물건 칸 모두 보기' : '물건 하나씩 크게 보기');
    pages.hidden = one;
    box.hidden = !one;
    if (!one) { kidOneLast = ''; return ''; }
    var done = S.checks[Logic.checkKey(kid.id, bag.date)] || [];
    var list = kidOneList(bag);
    var left = list.filter(function (it) { return done.indexOf(it.name) < 0; });
    var it = left[0] || null;
    var picEl = $('kid-one-pic'), nameEl = $('kid-one-name'), placeEl = $('kid-one-place'), leftEl = $('kid-one-left');
    var inBtn = box.querySelector('[data-act="kid-one-in"]');
    leftEl.textContent = left.length + '/' + list.length;
    leftEl.setAttribute('aria-label', list.length + '개 가운데 ' + left.length + '개 남았어요');
    if (!it) {
      picEl.innerHTML = '<span class="kid-one-all" aria-hidden="true">✓</span>';
      picEl.removeAttribute('data-g');
      nameEl.textContent = list.length ? '다 넣었어요!' : '넣을 물건이 없어요';
      placeEl.textContent = '';
      placeEl.hidden = true;
      inBtn.disabled = true;
      inBtn.removeAttribute('data-name');
      kidOneLast = '';
      return '';
    }
    var q = it.qty > 1 ? ' ×' + it.qty : '';
    picEl.innerHTML = itemPic(it);
    picEl.setAttribute('data-g', pageGroup(it));
    nameEl.textContent = it.name + q;
    var place = Logic.placeOf(S, it.name);
    placeEl.textContent = place ? '📍 ' + place : '';
    placeEl.hidden = !place;
    inBtn.disabled = false;
    inBtn.setAttribute('data-name', it.name);
    inBtn.setAttribute('aria-label', it.name + ' 넣었어요');
    if (it.name !== kidOneLast) {
      kidOneLast = it.name;
      // 새 물건이 들어올 때 살짝 튀어나온다 (body.reduce 에서는 CSS 가 움직임을 끈다)
      var card = box.querySelector('.kid-one-card');
      if (card) { card.classList.remove('kid-one-next'); void card.offsetWidth; card.classList.add('kid-one-next'); }
      if (speakFn) speakFn(it.name + (place ? ', ' + place : ''));
    }
    return it.name;
  }
  // '어제 넣은 것 그대로 n개': 앞 학교 가는 날 챙겼고 오늘도 있는 물건(아침 물건 빼고) 가운데 아직 안 챙긴 것. 0개면 버튼을 그리지 않는다
  function carryLeft(S, kid, bag, done) {
    done = done || S.checks[Logic.checkKey(kid.id, bag.date)] || [];
    return Logic.carryOver(S, kid, bag.date).filter(function (x) { return done.indexOf(x) < 0; });
  }
  function renderCarry(S, kid, bag, done) {
    var box = $('bs-carry');
    if (!box) return;
    var n = carryLeft(S, kid, bag, done).length;
    box.innerHTML = n ? '<button class="btn small carry-btn" type="button" data-act="carry-check" aria-label="어제 가방에 넣은 물건 ' + n + '개를 그대로 챙김으로 표시">어제 넣은 것 그대로 ' + n + '개</button>' : '';
  }
  // R-139 가방 시트 아래 줄 ⋯ 메뉴 (이어서 챙기기 링크 · 오늘은 여기까지). focus: 열 때 첫 칸 / 닫을 때 ⋯ 로 돌려보낼지
  function bsMenuOpen() { var m = $('bs-menu'); return !!m && !m.hidden; }
  function showBsMenu(on, focus) {
    var m = $('bs-menu'), b = document.querySelector('#sheet-bag [data-act="bs-more"]');
    if (!m || !b) return;
    on = !!on;
    if (!on && m.hidden) return;
    m.hidden = !on;
    b.setAttribute('aria-expanded', String(on));
    if (on && focus) { var f = bsMenuItems()[0]; if (f) f.focus(); }
    if (!on && focus) b.focus();
  }
  function bsMenuItems() {
    var m = $('bs-menu');
    return m ? Array.prototype.filter.call(m.querySelectorAll('[role="menuitem"]'), function (x) { return !x.disabled; }) : [];
  }
  // 메뉴 안에서 위·아래 키로 옮긴다 (Home/End 는 처음·끝)
  function stepBsMenu(d) {
    var list = bsMenuItems();
    if (!list.length) return;
    var i = list.indexOf(document.activeElement);
    var n = d === 'home' ? 0 : d === 'end' ? list.length - 1 : (i < 0 ? 0 : (i + d + list.length) % list.length);
    list[n].focus();
  }
  function cellByName(name) {
    var all = document.querySelectorAll('#sheet-bag .check');
    for (var i = 0; i < all.length; i++) if (all[i].getAttribute('data-name') === name) return all[i];
    return null;
  }
  // 시트 덮개의 진행 막대와 n/m: 요소는 그대로 두고 값만 고친다 (막대가 0.3초에 걸쳐 차오르게)
  function setBagProgress(pr, bump) {
    var bar = $('bs-progress'), num = $('bs-count');
    bar.setAttribute('aria-valuenow', pr.pct);
    bar.setAttribute('aria-valuetext', pr.total + '개 중 ' + pr.done + '개 챙겼어요');
    bar.firstElementChild.style.width = pr.pct + '%';
    var txt = pr.done + '/' + pr.total;
    if (num.textContent === txt) return;
    num.textContent = txt;
    if (!bump) return;
    num.classList.remove('bump');
    void num.offsetWidth; // 애니메이션 다시 걸기
    num.classList.add('bump');
  }
  // 아직 챙기지 않은 칸 ('꺼낼 것' 칸과 '+ 물건' 칸은 챙김 수에 들지 않는다)
  var OPEN_CELL = '.check:not(.done):not(.out-cell):not(.add-cell)';
  // 지금 쪽을 다 챙겼으면 다음에 챙길 쪽 번호: 뒤쪽 먼저, 없으면 앞쪽으로 돌아간다. 아침 쪽은 밤에 챙길 쪽이 남아 있으면 뒤로 미룬다. 없으면 -1
  function nextBagPage() {
    var pager = document.querySelector('.pager[data-pg="bag"]');
    if (!pager) return -1;
    var pgs = pager.querySelectorAll('.pg'), n = pgs.length, cur = +pager.getAttribute('data-cur') || 0;
    if (!pgs[cur] || pgs[cur].querySelector(OPEN_CELL)) return -1;
    var later = -1;
    for (var s = 1; s < n; s++) {
      var j = (cur + s) % n;
      if (!pgs[j].querySelector(OPEN_CELL)) continue;
      if (pgs[j].getAttribute('data-g') !== 'morning') return j;
      if (later < 0) later = j;
    }
    return later;
  }
  // 키보드로 챙기는 중이면 옆으로 밀려난 칸에 포커스가 남지 않게 새 쪽의 첫 칸으로 옮긴다
  function focusBagPage(n) {
    var root = $('bs-pages');
    if (!root.contains(document.activeElement)) return;
    var pg = root.querySelectorAll('.pg')[n];
    var cell = pg && pg.querySelector(OPEN_CELL);
    if (cell) cell.focus({ preventScroll: true });
  }

  // 쪽 이름 띠가 미완료 → 다 챙김으로 막 바뀐 순간에만 한 번 축하(R-67).
  // 'just-done' 을 붙였다 bandDone 이 끝나면(animationend) 뗀다. 움직임 줄이기면 애니메이션이 없어
  // animationend 가 오지 않으므로 잠시 뒤 타이머로도 뗀다
  function bandCheer(head) {
    head.classList.remove('just-done');
    void head.offsetWidth;
    head.classList.add('just-done');
    var off = function (e) {
      if (e && e.animationName && e.animationName !== 'bandDone') return;
      head.classList.remove('just-done');
      head.removeEventListener('animationend', off);
    };
    head.addEventListener('animationend', off);
    setTimeout(off, 700);
  }

  // 챙긴 칸은 같은 .grid 안 마지막 안 챙긴 칸 뒤로 가라앉고, 다시 뺀 칸은 안 챙긴 칸 맨 뒤로 돌아온다(R-70).
  // '+ 물건' 칸(.add-cell)은 늘 grid 맨 끝에 남는다. 옮기기 전 칸들의 자리(getBoundingClientRect)와 비교해
  // Element.animate 로 translate→0 (FLIP) 움직임을 준다. 움직임 줄이기면 자리만 바꾼다. 옮겼으면 true
  var SINK_MS = 260;
  function sinkCell(btn) {
    var grid = btn && btn.closest('.grid');
    if (!grid || btn.classList.contains('out-cell') || btn.classList.contains('add-cell')) return false;
    var cells = [].slice.call(grid.querySelectorAll('.check:not(.add-cell)'));
    var others = cells.filter(function (c) { return c !== btn; });
    var p = 0;   // others 가운데 btn 이 들어갈 자리 = 마지막 안 챙긴 칸 바로 뒤 (없으면 맨 앞)
    others.forEach(function (c, k) { if (!c.classList.contains('done')) p = k + 1; });
    if (!p && btn.classList.contains('done')) return false;   // 안 챙긴 칸이 없으면 그대로
    if (cells.indexOf(btn) === p) return false;               // 이미 그 자리
    var ref = others[p] || grid.querySelector('.add-cell');   // 이 칸 앞에 넣는다 ('+ 물건' 칸은 늘 맨 끝)
    var anim = !document.body.classList.contains('reduce') && typeof btn.animate === 'function';
    var before = anim ? cells.map(function (c) { return c.getBoundingClientRect(); }) : null;
    var hadFocus = document.activeElement === btn;
    if (ref) grid.insertBefore(btn, ref); else grid.appendChild(btn);
    if (hadFocus) { try { btn.focus({ preventScroll: true }); } catch (e) { /* 포커스 못 해도 된다 */ } }
    if (!anim) return true;
    cells.forEach(function (c, k) {
      var r = c.getBoundingClientRect();
      var dx = before[k].left - r.left, dy = before[k].top - r.top;
      if (!dx && !dy) return;
      c.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px)' }, { transform: 'translate(0,0)' }],
        { duration: SINK_MS, easing: 'cubic-bezier(.2,.8,.2,1)' });
    });
    return true;
  }

  // 칸 하나만 바꾸기: 다시 그리지 않고 이미 있는 요소만 고친다
  // (가방 그림 SVG 가 그대로 남아 고리의 stroke-dashoffset·차오름 transition 이 돈다). 못 찾으면 false
  function updateBag(S, kid, bag, name) {
    var pr = Logic.progress(S, kid, bag);
    updateKidChip(S, kid, bag.date);
    setBagProgress(pr, true);
    var art = document.querySelector('#bag-ring .bag-art');
    if (!art) return false;
    setArt(art, pr);
    setBagItems(art, checkedPics(S, kid, bag));
    var ml = morningLeft(S, kid, bag);
    var cnt = $('bag-count');
    if (cnt) cnt.textContent = countText(pr, ml.length);
    // 아침 물건 줄: 챙긴 칩만 빼고, 다 챙기면 줄을 지운다. 새로 생겨야 하면 다시 그린다(false)
    var row = $('morning-left');
    var want = ml.map(function (it) { return it.name; });
    if (row) {
      var chips = row.querySelectorAll('[data-act="check"]');
      var have = [];
      for (var j = 0; j < chips.length; j++) {
        var cn = chips[j].getAttribute('data-name');
        if (want.indexOf(cn) < 0) row.removeChild(chips[j]); else have.push(cn);
      }
      if (!want.length) {
        var xl = row.parentNode;
        xl.removeChild(row);
        // 입고·빨래 묶음도 없으면 #extra-line 째로 지운다
        if (xl.id === 'extra-line' && !xl.querySelector('.xg')) xl.parentNode.removeChild(xl);
      } else if (have.length !== want.length) return false;
    } else if (want.length) return false;
    if (!isOpen('sheet-bag')) return true;
    var btn = cellByName(name);
    var item = bag.items.filter(function (it) { return it.name === name; })[0];
    if (!btn || !item) return false;
    var done = S.checks[Logic.checkKey(kid.id, bag.date)] || [];
    var on = done.indexOf(name) >= 0;
    btn.classList.toggle('done', on);
    btn.setAttribute('aria-pressed', String(on));
    var bg = bagGroups(S, bag);   // R-152 자리별이면 띠 키도 자리 묶음 키
    var g = bg.keyOf(item);
    var head = document.querySelector('#bs-band .group-title[data-g="' + g + '"]');
    if (head) {
      var c = groupCounts(bag, done, bg)[g] || { d: 0, t: 0 };
      var wasDone = head.classList.contains('all-done');
      head.classList.toggle('all-done', c.d === c.t);
      if (!wasDone && c.t > 0 && c.d === c.t) bandCheer(head);
      var gc = head.querySelector('.g-count');
      if (gc) { gc.textContent = c.d + '/' + c.t; gc.setAttribute('aria-label', c.t + '개 가운데 ' + c.d + '개 챙김'); }
    }
    var sheet = $('sheet-bag').querySelector('.bag-sheet');
    sheet.classList.toggle('closed', pr.total > 0 && pr.done >= pr.total);
    var ca = sheet.querySelector('[data-act="check-all"]');
    if (ca) ca.disabled = pr.done >= pr.total;
    renderCarry(S, kid, bag, done);
    return true;
  }

  // '꺼낼 것' 칸 하나와 쪽 이름 띠의 꺼낸 수만 고친다
  function updateOut(btn, on) {
    btn.classList.toggle('done', on);
    btn.setAttribute('aria-pressed', String(on));
    var t = document.querySelectorAll('#bs-pages .out-cell').length;
    var d = document.querySelectorAll('#bs-pages .out-cell.done').length;
    var head = document.querySelector('#bs-band .group-title[data-g="out"]');
    if (!head) return;
    var wasDone = head.classList.contains('all-done');
    head.classList.toggle('all-done', d === t);
    if (!wasDone && t > 0 && d === t) bandCheer(head);
    var gc = head.querySelector('.g-count');
    if (gc) { gc.textContent = d + '/' + t; gc.setAttribute('aria-label', t + '개 가운데 ' + d + '개 꺼냄'); }
  }

  // 칸을 누르면 물건이 통 튀어 가방 입구로 쏙 (0.3초, 아이가 챙겨요는 조금 더 크게 돌며)
  // to: 날아갈 곳 (없으면 가방 시트의 #bag-mouth. R-132 처음 안내 눌러 보기는 #welcome-demo)
  function fly(btn, kidMode, to) {
    if (!btn || document.body.classList.contains('reduce')) return;
    var src = btn.querySelector('.it-ic'), mouth = to || $('bag-mouth');
    if (!src || !mouth) return;
    var a = src.getBoundingClientRect(), m = mouth.getBoundingClientRect();
    if (!a.width || !m.width) return;
    var el = document.createElement('div');
    el.className = 'fly';
    el.innerHTML = src.innerHTML;
    el.style.left = a.left + 'px'; el.style.top = a.top + 'px';
    el.style.width = a.width + 'px'; el.style.height = a.height + 'px';
    document.body.appendChild(el);
    function end() { if (el.parentNode) el.parentNode.removeChild(el); }
    var dx = m.left + m.width / 2 - (a.left + a.width / 2), dy = m.top + m.height / 2 - (a.top + a.height / 2);
    var up = kidMode ? 70 : 36;
    if (el.animate) {
      try {
        var an = el.animate([
          { transform: 'translate(0px, 0px) scale(1) rotate(0deg)', opacity: 1 },
          { transform: 'translate(' + (dx * 0.4).toFixed(0) + 'px, ' + (dy * 0.4 - up).toFixed(0) + 'px) scale(' + (kidMode ? 1.3 : 1.12) + ') rotate(' + (kidMode ? 180 : 15) + 'deg)', opacity: 1, offset: 0.4 },
          { transform: 'translate(' + dx.toFixed(0) + 'px, ' + dy.toFixed(0) + 'px) scale(0.25) rotate(' + (kidMode ? 360 : 30) + 'deg)', opacity: 0.3 }
        ], { duration: kidMode ? 420 : 300, easing: 'ease-in' });
        an.onfinish = end;
      } catch (e) { end(); }
    }
    setTimeout(end, 800);
    setTimeout(function () { mouth.classList.remove('gulp'); void mouth.offsetWidth; mouth.classList.add('gulp'); }, kidMode ? 380 : 260);
  }
  function stamp(btn) {
    if (!btn) return;
    btn.classList.remove('pop');
    void btn.offsetWidth;
    btn.classList.add('pop');
  }

  // R-110 수업·방과후 물건(it.group 'class'·'after')이면 '꾸러미에서 빼기'(pack-item-out)도 (어른만)
  // 길게 누르면: 왜 필요한지 + '내일은 빼기' · '아침에 넣기'/'밤에 넣기' · '늘 학교에 둬요' (아이가 챙겨요일 때는 이유만)
  // R-95 place: 그 물건의 집 안 놓는 곳 (있으면 '📍 거실 서랍' 한 줄, 아이가 챙겨요에서도 보인다. '놓는 곳' 버튼은 어른만)
  // R-107 bought: 그 물건이 이미 살 것(S.buy)에 있으면 true → '살 것에서 빼기', 아니면 '다 떨어졌어요' (어른만)
  // R-146 어른 모드: #bubble 바로 안에는 버튼 3개만 — '내일은 빼기'(skip-item), 그 물건에 맞는 것 1개
  //   ('냈어요' note-delivered 가 있으면 그것, 없으면 '아침에 넣기' morning-toggle), '더 보기'(bubble-more, aria-expanded).
  //   나머지 동작은 <div id="bubble-more" role="menu" hidden> 안 .bm-grid(4열, 칸마다 선 그림 + 짧은 이름)에 넣고
  //   '더 보기'를 누르면 펼친다 (ACTIONS['bubble-more'] → toggleBubbleMore). data-act 이름과 동작은 예전 그대로다
  var BM_IC = {   // 24×24 선 그림 (stroke currentColor)
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
    wear: '<path d="M8 4l-4 3 2 4 2-1v10h8V10l2 1 2-4-4-3c-1 1.5-2.5 2-4 2s-3-.5-4-2z"/>',
    school: '<path d="M3 10l9-6 9 6M5 10v10h14V10M10 20v-5h4v5"/>',
    always: '<rect x="5" y="7" width="14" height="13" rx="3"/><path d="M9 7V5h6v2M9 13l2 2 4-4"/>',
    place: '<path d="M12 21s-6-6-6-11a6 6 0 0 1 12 0c0 5-6 11-6 11z"/><circle cx="12" cy="10" r="2"/>',
    buy: '<path d="M4 5h2l2 10h10l2-7H7"/><circle cx="9" cy="19" r="1.3"/><circle cx="17" cy="19" r="1.3"/>',
    out: '<rect x="4" y="6" width="16" height="13" rx="2"/><path d="M9 12h6"/>',
    pic: '<rect x="4" y="5" width="16" height="14" rx="2"/><circle cx="9" cy="10" r="1.5"/><path d="M5 18l5-5 3 3 2-2 4 4"/>'
  };
  function bmCell(act, nm, ic, short, full, extra) {
    return '<button class="bm-cell" type="button" role="menuitem" data-act="' + act + '" data-name="' + nm + '" aria-label="' + full + '"' + (extra || '') + '>' +
      '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + BM_IC[ic] + '</svg>' +
      '<span>' + short + '</span></button>';
  }
  function showBubble(btn, it, word, kidMode, place, bought) {
    var b = $('bubble'), sheet = b.parentNode;
    var nm = esc(it.name);
    var note = it.group === 'note' && it.dues && it.dues.length;
    // R-134 기한 알림장 물건이면 '냈어요' (누르면 그 알림장 기한까지 다시 넣지 않는다, 아이가 챙겨요에서도)
    var noteBtn = note ? '<button class="btn small" type="button" data-act="note-delivered" data-name="' + nm + '" data-notes="' + esc(it.dues.join(',')) + '">냈어요</button>' : '';
    var morningFull = it.morning ? '밤에 넣기' : '아침에 넣기';
    var grid = (note ? bmCell('morning-toggle', nm, it.morning ? 'moon' : 'sun', it.morning ? '밤에' : '아침에', morningFull) : '') +
      bmCell('wear-toggle', nm, 'wear', it.wear ? '가방에' : '입고 가요', it.wear ? '가방에 넣어요' : '입고 가요') +
      bmCell('stay-toggle', nm, 'school', it.stay ? '학교 말고' : '학교에 둬요', it.stay ? '학교에 두지 않아요' : '늘 학교에 둬요') +
      // R-140 늘 가방에 들어 있는 물건(필통·손수건): 누르지 않아도 챙긴 것으로 센다
      bmCell('always-toggle', nm, 'always', it.always ? '매일 확인' : '늘 가방에', it.always ? '매일 확인할래요' : '늘 가방에 있어요', ' aria-pressed="' + !!it.always + '"') +
      bmCell('place-edit', nm, 'place', '놓는 곳', '놓는 곳') +
      bmCell('buy-mark', nm, 'buy', bought ? '살 것 빼기' : '다 떨어짐', bought ? '살 것에서 빼기' : '다 떨어졌어요', ' aria-pressed="' + !!bought + '"') +
      // R-110 수업·방과후 꾸러미에서 온 물건이면 그 꾸러미에서 아예 뺀다 (다음부터 안 나온다)
      (it.group === 'class' || it.group === 'after' ? bmCell('pack-item-out', nm, 'out', '꾸러미 빼기', '꾸러미에서 빼기') : '') +
      // R-112 칸 그림을 직접 고른다 (이름으로 못 찾아 가방 그림이 된 물건도 알맞은 그림으로)
      bmCell('pic-edit', nm, 'pic', '그림', '그림 바꾸기');
    // 차례: 이름 + 버튼(한 줄) → 놓는 곳 → 출처 글 → (펼치면) 나머지 동작 격자
    b.innerHTML = '<b title="' + nm + '">' + nm + '</b>' +
      (kidMode ? noteBtn :
        '<button class="btn small" type="button" data-act="skip-item" data-name="' + nm + '">' + word + '은 빼기</button>' +
        (note ? noteBtn : '<button class="btn small" type="button" data-act="morning-toggle" data-name="' + nm + '">' + morningFull + '</button>') +
        '<button class="btn small bubble-more-btn" type="button" data-act="bubble-more" aria-haspopup="menu" aria-expanded="false" aria-controls="bubble-more">더 보기</button>') +
      (place ? '<span class="bubble-place">📍 ' + esc(place) + '</span>' : '') +
      '<span class="tiny">' + esc(it.sources.join(' · ')) + '</span>' +
      (kidMode ? '' : '<div id="bubble-more" role="menu" aria-label="' + nm + ' 더 할 수 있는 것" hidden><div class="bm-grid">' + grid + '</div></div>');
    b.hidden = false;
    b._anchor = btn;
    placeBubble(b, sheet, btn);
  }
  // R-146 '더 보기': 나머지 동작 묶음(#bubble-more)의 hidden·aria-expanded 를 뒤집고 placeBubble 로 자리를 다시 잡는다
  function toggleBubbleMore(open) {
    var b = $('bubble'), box = $('bubble-more');
    if (!b || b.hidden || !box) return false;
    var btn = b.querySelector('[data-act="bubble-more"]');
    if (open === undefined) open = box.hidden;
    box.hidden = !open;
    if (btn) { btn.setAttribute('aria-expanded', String(!!open)); btn.textContent = open ? '접기' : '더 보기'; }
    if (b._anchor && b._anchor.isConnected) placeBubble(b, b.parentNode, b._anchor);
    if (open) { var first = box.querySelector('button'); if (first) try { first.focus(); } catch (e) { /* 초점을 못 줘도 누를 수 있다 */ } }
    return !!open;
  }
  // R-95 말풍선 안에서 놓는 곳 쓰기: input#place-input(20자) + 저장 (비우고 저장하면 지운다)
  function showPlaceEdit(name, place) {
    var b = $('bubble');
    if (!b || b.hidden) return false;
    b.innerHTML = '<b>' + esc(name) + '</b>' +
      '<label class="bubble-place-edit"><span>집에서 어디에 둬요?</span>' +
      '<input id="place-input" type="text" maxlength="20" autocomplete="off" placeholder="예: 거실 서랍" value="' + esc(place || '') + '"></label>' +
      '<button class="btn small" type="button" data-act="place-save" data-name="' + esc(name) + '">저장</button>' +
      '<span class="tiny">비우고 저장하면 지워요</span>';
    var inp = $('place-input');
    try { inp.focus(); inp.select(); } catch (e) { /* 초점을 못 줘도 쓸 수 있다 */ }
    return true;
  }
  // R-112 말풍선 안에서 칸 그림 고르기: DATA.ICONS 의 물건 그림 칩(빈 목록 표지 'ui-' 그림은 빼고). cur 는 지금 그림 id
  function showPicEdit(name, cur) {
    var b = $('bubble');
    if (!b || b.hidden) return false;
    var ids = DATA.ICONS.filter(function (ic) { return !ic.w.some(function (w) { return w.indexOf('ui-') === 0; }); });
    b.innerHTML = '<b>' + esc(name) + '</b>' +
      '<span class="tiny">칸에 그릴 그림을 골라요 (가방 그림을 고르면 처음 그림으로)</span>' +
      '<div class="pic-pick" role="group" aria-label="' + esc(name) + ' 그림 고르기">' +
      ids.map(function (ic) {
        var on = ic.id === cur;
        return '<button class="chip pic-chip' + (on ? ' on' : '') + '" type="button" data-act="pic-set" data-name="' + esc(name) + '" data-pic="' + ic.id + '" aria-pressed="' + on + '" aria-label="' + esc(ic.name) + ' 그림">' +
          '<span class="sup-ic" aria-hidden="true">' + svgPic(ic) + '</span></button>';
      }).join('') + '</div>';
    return true;
  }
  // 말풍선을 칸 아래에 (자리가 없으면 위에)
  function placeBubble(b, sheet, btn) {
    var sr = sheet.getBoundingClientRect(), r = btn.getBoundingClientRect();
    var top = r.bottom - sr.top + 6;
    if (top + b.offsetHeight > sheet.clientHeight - 8) top = r.top - sr.top - b.offsetHeight - 6;
    b.style.top = Math.max(8, top) + 'px';
  }
  // 처음 한 칸을 챙긴 뒤 한 번만: 길게 누르면 무엇을 할 수 있는지 알려 준다. 가방 시트의 칸이 아니면 띄우지 않는다(false)
  function showHoldTip(cell) {
    var b = $('bubble');
    if (!b || !cell || !isOpen('sheet-bag') || !$('sheet-bag').contains(cell)) return false;
    b.innerHTML = '<span>길게 누르면 왜 필요한지 보이고, 빼거나 학교에 둘 수 있어요</span>' +
      '<button class="btn small" type="button" data-act="hold-tip-ok">알겠어요</button>';
    b.hidden = false;
    placeBubble(b, b.parentNode, cell);
    return true;
  }
  function hideBubble() {
    var b = $('bubble');
    if (!b || b.hidden) return;
    b.hidden = true;
    b.innerHTML = '';
  }
  function bubbleOpen() { var b = $('bubble'); return !!b && !b.hidden; }

  // ---- 칭찬 스티커 ----
  // 직접 그린 그림 (data.js STICKERS 의 d). 색은 style.css .stk-pic 의 var(--on-accent)·var(--c) 로만 칠한다
  function stickerPic(s) {
    return '<svg class="stk-pic" viewBox="0 0 24 24" aria-hidden="true">' + s.d + '</svg>';
  }
  // ---- 아이 얼굴 (kid.avatar = DATA.STICKERS 번호 0~11) ----
  function avaIndex(kid) {
    var a = kid ? kid.avatar : 0;
    return typeof a === 'number' && a % 1 === 0 && a >= 0 && a < DATA.STICKERS.length ? a : 0;
  }
  // 아이 칩·가방 시트 제목·다 챙겼어요 창에 붙는 동그란 얼굴. 그림은 꾸밈이라 aria-hidden (이름은 옆 글자·aria-label 이 말한다)
  function kidAvaHTML(kid, big) {
    var s = DATA.STICKERS[avaIndex(kid)];
    return '<span class="kid-ava' + (big ? ' big' : '') + '" style="--c:var(' + s.c + ')" aria-hidden="true">' + stickerPic(s) + '</span>';
  }
  // 챙길 때마다 아이 얼굴이 반응한다: 'hop' 은 가방 시트 제목 얼굴이 폴짝, 'party' 는 다 챙겼어요 창 얼굴이 빙글 춤춘다.
  // 같은 class 를 뗐다 다시 붙여(void offsetWidth) 연달아 눌러도 매번 처음부터 움직이고, 끝나면(animationend) 뗀다.
  // 움직임 줄이기(body.reduce)에서는 CSS 가 animation 을 끄므로 animationend 가 오지 않아 시간으로도 뗀다.
  function avaCheer(kind) {
    var sel = kind === 'party' ? '#done-art .kid-ava' : kind === 'hop' ? '#bs-title .kid-ava' : null;
    if (!sel) return false;
    var el = document.querySelector(sel);
    if (!el) return false;
    var cls = kind === 'party' ? 'ava-party' : 'ava-hop';
    el.classList.remove('ava-hop', 'ava-party');
    void el.offsetWidth;
    el.classList.add(cls);
    var off = function () {
      el.classList.remove(cls);
      el.removeEventListener('animationend', off);
      clearTimeout(t);
    };
    var t = setTimeout(off, kind === 'party' ? 1600 : 800);
    el.addEventListener('animationend', off);
    return true;
  }
  // 아이 넣기·고치기 1단계: 얼굴 12개 중 하나 고르기
  function renderKidAvatars(sel) {
    var h = '';
    DATA.STICKERS.forEach(function (s, i) {
      var on = i === sel;
      h += '<button class="ava-chip' + (on ? ' on' : '') + '" type="button" data-act="kid-avatar" data-i="' + i + '" aria-pressed="' + on + '" aria-label="' + esc(s.name) + ' 얼굴" style="--c:var(' + s.c + ')">' + stickerPic(s) + '</button>';
    });
    $('kid-avatars').innerHTML = h;
  }
  // 아이 넣기·고치기 1단계 학년 (R-99): 1~6학년 칩 하나를 누르면 바로 고른다. 고른 칩만 .on·aria-checked=true·tabindex 0 (방향 키는 app.js onKey)
  function renderKidGrades(sel) {
    sel = +sel >= 1 && +sel <= 6 ? +sel : 1;
    var h = '';
    for (var g = 1; g <= 6; g++) {
      var on = g === sel;
      h += '<button type="button" class="chip' + (on ? ' on' : '') + '" role="radio" data-act="kid-grade" data-g="' + g + '" aria-checked="' + on + '" tabindex="' + (on ? 0 : -1) + '">' + g + '학년</button>';
    }
    $('kid-grades').innerHTML = h;
  }
  // R-106 가방 색: Store.BAG_COLORS(:root 변수 이름 6개)를 동그란 칩으로. 고른 칩만 .on·aria-checked=true·tabindex 0 (방향 키는 app.js onKey)
  var BAG_COLOR_NAMES = { '--accent': '빨강', '--sub': '청록', '--gold': '노랑', '--violet': '보라', '--ok': '초록', '--accent-deep': '밤색' };
  function bagColorOf(kid) {
    return kid && Store.BAG_COLORS.indexOf(kid.bagColor) >= 0 ? kid.bagColor : '--accent';
  }
  function bagStyle(kid) { return '--bag:var(' + bagColorOf(kid) + ')'; }
  function renderKidBagColors(sel) {
    if (Store.BAG_COLORS.indexOf(sel) < 0) sel = '--accent';
    var h = '';
    Store.BAG_COLORS.forEach(function (c) {
      var on = c === sel;
      h += '<button type="button" class="chip bagcolor-chip' + (on ? ' on' : '') + '" role="radio" data-act="kid-bagcolor" data-c="' + c + '" aria-checked="' + on + '" tabindex="' + (on ? 0 : -1) +
        '" aria-label="' + BAG_COLOR_NAMES[c] + ' 가방" style="--bag:var(' + c + ')"><span class="bc-dot" aria-hidden="true"></span>' + BAG_COLOR_NAMES[c] + '</button>';
    });
    $('kid-bagcolors').innerHTML = h;
  }
  // si: 붙일 스티커 번호(R-86 아이가 고른 것). 없으면 날짜로 정한 것
  function stickerHTML(k, big, si) {
    var s = DATA.STICKERS[Logic.validStk(si) ? si : Logic.stickerFor(k)];
    return '<span class="stk' + (big ? ' big' : '') + '" style="--c:var(' + s.c + ')" role="img" aria-label="' + esc(s.name) + ' 스티커">' +
      stickerPic(s) + (big ? '<span class="sd" aria-hidden="true">' + Logic.shortDay(k) + '</span>' : '') + '</span>';
  }
  function renderDone(S, kid, k, kidMode) {
    $('done-art').style.setProperty('--bag', 'var(' + bagColorOf(kid) + ')');   // R-106 다 챙겼어요 창 가방도 이 아이 색
    $('done-art').innerHTML = bagArt({ done: 1, total: 1, pct: 100 }) + kidAvaHTML(kid, true);
    // 밤 알림은 한 번만 권한다. 아이가 챙기는 중이면 어른이 볼 때까지 미룬다
    $('done-remind-slot').innerHTML = (S.settings.remindAsked || kidMode) ? '' :
      '<button class="btn wide" type="button" id="done-remind" data-act="remind-open" style="margin-top:8px">밤 알림 받기</button>';
    // R-90 홈 화면에 앱 넣기는 한 번만 권한다. 이미 홈 화면에서 연 앱(standalone)이거나 아이가 챙기는 중이면 그리지 않는다
    var isApp = false;
    try { isApp = !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; } catch (e) { isApp = false; }
    var ins = $('done-install-slot');
    if (ins) ins.innerHTML = (S.settings.installAsked === false && !isApp && !kidMode) ?
      '<button class="btn wide" type="button" id="done-install" data-act="install-app" style="margin-top:8px">홈 화면에 내일 가방 넣기</button>' : '';
    // R-86 그날 스티커: 아이가 고른 것(history stk)이 있으면 그것, 없으면 날짜로 정한 것
    var si = Logic.stickerOf(S.history, kid.id, k);
    var s = DATA.STICKERS[si];
    // 그 아이가 이 스티커를 처음 받았으면(오늘 기록을 빼면 0장) 모음판에 새로 붙는다고 알린다
    var before = Logic.stickerBook(S.history.filter(function (h) { return h.date !== k; }), kid.id);
    var first = !before[si];
    $('done-sticker').classList.toggle('first', first);
    // R-85 큰 스티커는 버튼: 아이가 눌러 아래 이번 주 달력의 그날 칸에 직접 붙인다
    $('done-sticker').innerHTML = '<button class="stk-btn" type="button" data-act="sticker-stick" data-stk="' + si + '" aria-label="스티커 붙이기">' + stickerHTML(k, true, si) +
      '<span class="stk-hint" aria-hidden="true">눌러서 붙이기</span></button>' +
      '<span class="muted">' + Logic.dayLabel(k) + '<br><b>' + esc(s.name) + '</b> 스티커' +
      (first ? '<br><span class="new-stk">새 스티커!</span>' : '') + '</span>';
    // R-86 스티커 셋 중 고르기: 날짜로 정한 3개(아직 없는 것 1개 이상), 고른 것은 aria-pressed=true. 붙이면(R-85) 잠긴다
    var picks = Logic.stickerChoices(S.history, kid.id, k), ph = '';
    picks.forEach(function (n) {
      var ps = DATA.STICKERS[n], on = n === si, nw = !before[n];
      ph += '<button class="pick-stk' + (on ? ' on' : '') + (nw ? ' new' : '') + '" type="button" data-act="sticker-pick" data-i="' + n + '" aria-pressed="' + on + '"' +
        ' aria-label="' + esc(ps.name) + ' 스티커 고르기' + (nw ? ', 아직 없는 스티커' : '') + '">' +
        '<span class="stk" style="--c:var(' + ps.c + ')" aria-hidden="true">' + stickerPic(ps) + '</span>' +
        (nw ? '<span class="pk-new" aria-hidden="true">새</span>' : '') + '</button>';
    });
    var pw = $('done-pick');
    pw.setAttribute('data-kid', kid.id);
    pw.setAttribute('data-date', k);
    pw.innerHTML = '<span class="pick-h tiny">갖고 싶은 스티커를 골라요</span><span class="pick-row">' + ph + '</span>';
    // R-92 아이가 챙긴 날(history pending)은 #done-sticker 바로 아래에 어른 확인 버튼(길게 누르기)을 둔다
    var pend = false;
    S.history.forEach(function (h) { if (h.kid === kid.id && h.date === k && h.pending === true) pend = true; });
    var cf = $('done-confirm-slot');
    if (cf) cf.innerHTML = pend ?
      '<button class="btn wide confirm-btn" type="button" id="done-confirm" data-act="adult-confirm" data-kid="' + esc(kid.id) + '" data-date="' + k + '" aria-label="어른이 길게 눌러 확인, 스티커는 확인한 뒤 모음판에 들어가요">' +
      '<span class="cf-fill" aria-hidden="true"></span><span class="cf-t">어른이 길게 눌러 확인</span></button>' +
      '<span class="cf-note tiny muted">어른이 가방을 보고 확인하면 스티커가 모여요</span>' : '';
    $('done-week').innerHTML = doneWeekHTML(S, kid, k);
    // 연속으로 다 챙긴 날이 2일 이상일 때만 보인다 (끊긴 날은 아무 말도 하지 않는다)
    var sk = Logic.streak(S.history, kid.id, k, S.settings.holidays);
    // 약속 상을 정했으면 다 모으기까지 남은 장 수(다 모았으면 상 이름)를 한 줄로
    var gp = Logic.goalProgress(S.history, kid.id, S.settings.goal);
    var gz = esc((S.settings.goal && S.settings.goal.prize) || '약속한 상');
    $('done-streak-slot').innerHTML = (sk >= 2 ? '<p id="done-streak" class="done-streak">연속 ' + sk + '일 다 챙겼어요</p>' : '') +
      (gp.n ? '<p id="done-goal" class="done-streak">' + (gp.done ? '<b>' + gz + '</b> 받을 차례예요!' : '<b>' + gz + '</b>까지 ' + gp.left + '장 남았어요 (' + gp.got + '/' + gp.n + ')') + '</p>' : '');
    $('done-line').textContent = Logic.shareText(S, kid, Logic.buildBag(S, kid, k));
    // 형제 가방 이어서: 지금 아이가 아니고, 챙길 날 가방에 물건이 있는데 아직 다 챙기지 않은 첫 아이
    var nk = nextKidBag(S, kid);
    $('done-next-slot').innerHTML = nk ?
      '<button class="btn main wide" type="button" data-act="next-kid-bag" data-id="' + esc(nk.id) + '" aria-label="' + esc(nk.name) + ' 가방도 챙기기">' + esc(nk.name) + ' 가방도 챙기기</button>' : '';
  }
  // R-85 이번 주 학교 가는 날(월~금) 5칸 미니 달력. 이미 다 챙긴 날은 스티커, 오늘(k) 칸은 붙일 자리(.today)로 비워 둔다
  function doneWeekHTML(S, kid, k) {
    var mon = Logic.addDays(k, -((Logic.dow(k) + 6) % 7));
    var got = {};
    (S.history || []).forEach(function (h) {
      if (h.kid === kid.id && h.total > 0 && h.done === h.total) got[h.date] = true;
    });
    var h = '';
    for (var i = 0; i < 5; i++) {
      var d = Logic.addDays(mon, i), dw = DATA.DOW[Logic.dow(d)];
      var off = !Logic.isSchoolDay(d, S.settings.holidays);
      var cls = 'dw-cell' + (d === k ? ' today' : '') + (off ? ' off' : '') + (d !== k && got[d] ? ' got' : '');
      var inner = d === k ? '<span class="dw-slot" aria-hidden="true"></span>' :
        got[d] ? stickerHTML(d, false, Logic.stickerOf(S.history, kid.id, d)) : off ? '<span class="dw-off">쉼</span>' : '<span class="dw-slot" aria-hidden="true"></span>';
      h += '<div class="' + cls + '" data-date="' + d + '" aria-label="' + dw + '요일' + (d === k ? ' 오늘 붙일 자리' : got[d] ? ' 다 챙김' : off ? ' 쉬는 날' : '') + '">' +
        '<span class="dw-d">' + dw + '</span>' + inner + '</div>';
    }
    return h;
  }
  // R-85 스티커 붙이기: 큰 스티커를 그날 .dw-cell 위치로 날려(Element.animate) 그 칸에 .stk 를 넣고 'stuck'(살짝 눌림)을 붙인다.
  // 버튼은 한 번만 눌린다. 움직임 줄이기(body.reduce)거나 animate 가 없으면 날리지 않고 칸에만 넣는다
  function stickSticker() {
    var btn = document.querySelector('#done-sticker [data-act="sticker-stick"]');
    if (!btn || btn.disabled) return false;
    btn.disabled = true;
    btn.classList.add('used');
    // R-86 붙였으면 고르기는 끝: 고르기 버튼을 잠근다
    Array.prototype.forEach.call(document.querySelectorAll('#done-pick [data-act="sticker-pick"]'), function (p) { p.disabled = true; });
    var cell = document.querySelector('#done-week .dw-cell.today');
    if (!cell) return false;
    var k = cell.getAttribute('data-date');
    var si = +btn.getAttribute('data-stk');
    var placed = false, anim = null;
    var put = function () {
      if (placed) return;
      placed = true;
      if (anim) { try { anim.cancel(); } catch (e) { /* 이미 끝났으면 그대로 */ } }
      var slot = cell.querySelector('.dw-slot');
      if (slot) slot.parentNode.removeChild(slot);
      if (!cell.querySelector('.stk')) cell.insertAdjacentHTML('beforeend', stickerHTML(k, false, si));
      cell.classList.add('got');
      cell.classList.remove('stuck');
      void cell.offsetWidth;
      cell.classList.add('stuck');
      btn.classList.add('flown');
    };
    var src = btn.querySelector('.stk');
    if (document.body.classList.contains('reduce') || !src || typeof src.animate !== 'function') { put(); return true; }
    var a = src.getBoundingClientRect(), b = cell.getBoundingClientRect();
    var dx = Math.round((b.left + b.width / 2) - (a.left + a.width / 2));
    var dy = Math.round((b.top + b.height / 2) - (a.top + a.height / 2));
    var sc = Math.max(0.2, Math.min(1, (b.width * 0.7) / (a.width || 1)));
    try {
      anim = src.animate([
        { transform: 'translate(0px, 0px) scale(1) rotate(-8deg)' },
        { transform: 'translate(' + Math.round(dx * 0.4) + 'px, ' + Math.round(dy * 0.4 - 30) + 'px) scale(' + ((1 + sc) / 2 + 0.1).toFixed(2) + ') rotate(120deg)', offset: 0.45 },
        { transform: 'translate(' + dx + 'px, ' + dy + 'px) scale(' + sc.toFixed(2) + ') rotate(352deg)' }
      ], { duration: 460, easing: 'cubic-bezier(.45, 0, .55, 1)', fill: 'forwards' });
      anim.onfinish = put;
    } catch (e) { put(); return true; }
    setTimeout(put, 700);   // 탭이 숨겨져 onfinish 가 늦어도 칸에는 붙는다
    return true;
  }
  function nextKidBag(S, kid) {
    var bk = Logic.bagDate(new Date(), S.settings);
    for (var i = 0; i < S.kids.length; i++) {
      var o = S.kids[i];
      if (!o || (kid && o.id === kid.id)) continue;
      var bag = Logic.buildBag(S, o, bk);
      if (!bag.items.length) continue;
      var pr = Logic.progress(S, o, bag);
      if (pr.done === pr.total) continue;
      if (Logic.nightDone(S, o, bag)) continue;
      return o;
    }
    return null;
  }

  // 다 챙김 창 위로 색종이 24장이 떨어지며 돌고 1.1초 뒤 지운다 (움직임 줄이기면 만들지 않는다)
  var CONFETTI_C = ['var(--accent)', 'var(--sub)', 'var(--gold)', 'var(--violet)'];
  function confetti(el) {
    if (document.body.classList.contains('reduce')) return 0;
    if (typeof el === 'string') el = $(el);
    if (!el) el = $('ov-done');
    if (!el) return 0;
    Array.prototype.forEach.call(el.querySelectorAll('.confetti'), function (c) { c.parentNode.removeChild(c); });
    var n = 24, made = [];
    for (var i = 0; i < n; i++) {
      var c = document.createElement('i');
      c.className = 'confetti' + (i % 3 === 0 ? ' round' : '');
      c.setAttribute('aria-hidden', 'true');
      c.style.left = (4 + (i * 92 / (n - 1)) + (Math.random() * 6 - 3)).toFixed(1) + '%';
      c.style.background = CONFETTI_C[i % CONFETTI_C.length];
      c.style.setProperty('--dx', Math.round(Math.random() * 80 - 40) + 'px');
      c.style.setProperty('--rot', Math.round(360 + Math.random() * 360) * (i % 2 ? 1 : -1) + 'deg');
      c.style.animationDelay = Math.round(Math.random() * 180) + 'ms';
      el.appendChild(c);
      made.push(c);
    }
    setTimeout(function () { made.forEach(function (c) { if (c.parentNode) c.parentNode.removeChild(c); }); }, 1100);
    return n;
  }

  // ---- 가방 달력: 다 챙긴 날마다 칭찬 스티커, 덜 챙긴 날은 비워 둔다 ----
  function renderCal(S, kid, ym) {
    var p = ym.split('-'), y = +p[0], m = +p[1];
    $('cal-month').textContent = y + '년 ' + m + '월';
    $('cal-title').textContent = kid ? Logic.nameI(kid.name) + ' 가방 달력' : '가방 달력';
    if (!kid) {
      $('cal-grid').innerHTML = miniEmpty('kid', '아이를 알려 주세요',{ act: 'cal-kid', label: '시작하기' });
      $('cal-sum').innerHTML = '';
      $('sticker-book').innerHTML = '';
      $('goal-box').hidden = true;
      return;
    }
    $('goal-box').hidden = false;
    renderGoal(S, kid);
    var first = new Date(y, m - 1, 1, 12).getDay(), days = new Date(y, m, 0, 12).getDate();
    var full = {}, pend = {};
    S.history.forEach(function (h) {
      if (h.kid === kid.id && h.date.slice(0, 7) === ym && h.total > 0 && h.done === h.total) {
        full[h.date] = true;
        if (h.pending === true) pend[h.date] = true;   // R-92 아이가 챙기고 어른 확인을 기다리는 날
      }
    });
    var h = '', today = Logic.toKey(new Date());
    DATA.DOW.forEach(function (d) { h += '<span class="cal-h">' + d + '</span>'; });
    for (var i = 0; i < first; i++) h += '<span class="cal-d empty"></span>';
    for (var d = 1; d <= days; d++) {
      var k = ym + '-' + (d < 10 ? '0' : '') + d;
      // R-92 확인 대기 날은 'pending' 으로 흐린 스티커를 그린다 (스티커 수·모음판에는 아직 들지 않는다)
      h += '<span class="cal-d' + (full[k] ? (pend[k] ? ' pending' : ' got') : '') + (k === today ? ' today' : '') + '"' + (k === today ? ' aria-current="date"' : '') +
        (pend[k] ? ' title="어른 확인을 기다려요"' : '') + '><span class="cn">' + d + '</span>' + (full[k] ? stickerHTML(k, false, Logic.stickerOf(S.history, kid.id, k)) : '') + '</span>';
    }
    $('cal-grid').innerHTML = h;
    var n = Logic.monthStickers(S.history, kid.id, ym);
    var sk = Logic.streak(S.history, kid.id, Logic.bagDate(new Date(), S.settings), S.settings.holidays);
    $('cal-sum').innerHTML = (n ? '<p>이 달 칭찬 스티커 ' + n + '장이 모였어요</p>' :
      miniEmpty('bag', '이 달 스티커가 없어요',{ act: 'bag-open', label: '가방 챙기기' })) +
      (sk >= 2 ? '<p class="cal-streak">연속 ' + sk + '일 다 챙겼어요</p>' : '');
    // 스티커 모음판: 12칸, 받은 칸에는 장 수, 아직 못 받은 칸은 잠가 둔다
    var book = Logic.stickerBook(S.history, kid.id), got = 0, b = '';
    DATA.STICKERS.forEach(function (s, i) {
      var c = book[i];
      if (c) got++;
      b += '<span class="stk' + (c ? '' : ' locked') + '" style="--c:var(' + s.c + ')" role="img" aria-label="' + esc(s.name) + (c ? ' 스티커 ' + c + '장' : ' 스티커 아직 없음') + '">' +
        stickerPic(s) + (c ? '<span class="sn" aria-hidden="true">' + c + '</span>' : '') + '</span>';
    });
    $('sticker-book').innerHTML = '<div class="stk-book-h tiny">스티커 모음 ' + got + '/12</div><div class="stk-book-g">' + b + '</div>';
  }

  // ---- 약속 상: 정한 날부터 다 챙긴 날 수를 막대로, 다 모으면 상 이름을 크게 ----
  function renderGoal(S, kid) {
    var g = S.settings.goal || { n: 0, prize: '' };
    var gp = Logic.goalProgress(S.history, kid.id, g);
    var prize = g.prize || '약속한 상';
    var bar = $('goal-bar');
    bar.setAttribute('aria-valuemax', String(gp.n));
    bar.setAttribute('aria-valuenow', String(gp.got));
    bar.setAttribute('aria-valuetext', gp.n ? gp.got + '/' + gp.n + '장' : '약속 없음');
    bar.hidden = !gp.n;
    bar.querySelector('.goal-fill').style.width = gp.pct + '%';
    bar.classList.toggle('full', gp.done);
    $('goal-box').classList.toggle('done', gp.done);
    $('goal-head').innerHTML = !gp.n ? '<b>약속 상</b> <span class="muted tiny">스티커를 몇 장 모으면 무엇을 받을지 정해 보세요</span>' :
      gp.done ? '<b>' + esc(prize) + '</b> 받을 차례예요! <span class="tiny">(' + gp.n + '장 다 모음)</span>' :
      '<b>' + esc(prize) + '</b>까지 <b>' + gp.left + '장</b> 남았어요 <span class="tiny">(' + gp.got + '/' + gp.n + ')</span>';
    // 입력 칸은 쓰는 중이 아닐 때만 저장값으로 맞춘다
    if (document.activeElement !== $('goal-prize')) $('goal-prize').value = g.prize || '';
    // 가져온 데이터의 약속 수가 5·10·15·20 이 아니면(0~60) 그 수 칸을 하나 더 둔다
    var sel = $('goal-n'), gv = String(g.n || 0);
    if (!sel.querySelector('option[value="' + gv + '"]')) {
      var o = document.createElement('option');
      o.value = gv; o.textContent = gv + '장';
      sel.appendChild(o);
    }
    if (document.activeElement !== sel) sel.value = gv;
    $('goal-err').textContent = '';
  }

  // ---- 며칠 뒤 준비물 시트 ----
  function renderUpcoming(S, kid, k, todayKey) {
    var list = Logic.upcoming(S, kid, k, 7).slice(0, 6);
    var buy = (S.buy || []).map(function (x) { return Logic.norm(x).toLowerCase(); });
    var h = '';
    list.forEach(function (n) {
      // 준비물마다 칩: 누르면 살 것에 넣고 빼기 (집에 없는 것만 골라 둔다)
      var chips = n.items.map(function (it) {
        var on = buy.indexOf(Logic.norm(it).toLowerCase()) >= 0;
        return '<button class="chip' + (on ? ' on' : '') + '" type="button" data-act="buy-toggle" data-name="' + esc(it) + '" aria-pressed="' + on + '" aria-label="' + esc(it) + ' 살 것">' + (on ? '🛒 ' : '') + esc(it) + '</button>';
      }).join('');
      // R-116 미리 챙겨 두기: 그날 가방 칸 이름으로 S.checks[그날] 에 넣고 뺀다 (그날이 되면 이미 챙긴 칸으로 보인다)
      var bagNames = {};
      Logic.buildBag(S, kid, n.date).items.forEach(function (bi) { bagNames[Logic.norm(bi.name).toLowerCase()] = bi.name; });
      var done = S.checks[Logic.checkKey(kid.id, n.date)] || [];
      var seenPre = {};
      var pre = n.items.map(function (it) {
        var base = Logic.splitQty(it).base, low = Logic.norm(base).toLowerCase();
        if (!low || seenPre[low]) return '';
        seenPre[low] = true;
        var nm = bagNames[low] || base;
        var on = done.indexOf(nm) >= 0;
        return '<button class="chip pre' + (on ? ' on' : '') + '" type="button" data-act="pre-check" data-date="' + n.date + '" data-name="' + esc(nm) + '" aria-pressed="' + on + '" aria-label="' + esc(nm) + ' 미리 가방에 챙김">' + (on ? '✓ ' : '') + esc(nm) + '</button>';
      }).join('');
      h += '<div class="up-row"><span class="pill soon">D-' + dDay(n.date, todayKey) + '</span>' +
        '<span class="tx"><b>' + Logic.shortLabel(n.date) + '</b> ' + esc(n.title || '알림장') + '</span>' +
        '<button class="btn small" type="button" data-act="note-edit" data-id="' + n.id + '">고치기</button>' +
        (chips ? '<div class="chips up-buy">' + chips + '</div>' : '') +
        (pre ? '<div class="chips up-buy up-pre"><span class="tiny up-pre-lbl">미리 챙김</span>' + pre + '</div>' : '') + '</div>';
    });
    if (!list.length) h = miniEmpty('calendar', '며칠 뒤 준비물이 없어요',{ act: 'note-new', label: '+ 알림장' });
    else h += '<p class="tiny up-buy-tip">집에 없는 것을 눌러 살 것에 모으고, 벌써 가방에 넣은 것은 \'미리 챙김\'에서 눌러 두세요</p>';
    // R-107 지금 살 것: 알림장이 0개여도 S.buy 칩 줄을 보인다 (누르면 살 것에서 뺀다)
    if ((S.buy || []).length) {
      h += '<div class="up-buy-now" id="up-buy-now"><b class="tiny">살 것</b><div class="chips up-buy">' +
        S.buy.map(function (it) {
          return '<button class="chip on" type="button" data-act="buy-toggle" data-name="' + esc(it) + '" aria-pressed="true" aria-label="' + esc(it) + ' 살 것에서 빼기">🛒 ' + esc(it) + '</button>';
        }).join('') + '</div></div>';
    }
    // R-131 되풀이되는 알림장 → 요일 규칙 제안: 지난 4주 같은 요일에 3번 넘게 온 물건을 '매주 넣기' 버튼으로 (맨 위)
    var sug = Logic.ruleSuggest(S, kid, todayKey);
    if (sug.length) {
      h = '<div class="rule-sug" id="rule-suggest" role="group" aria-label="요일마다 챙길 것으로 넣기"><b class="tiny">알림장에 자주 와요</b>' +
        sug.map(function (s) {
          var d = DATA.DOW[s.dow];
          return '<div class="rule-sug-row"><span class="tx">📅 매주 <b>' + d + '요일</b> ' + esc(s.item) + ' <span class="tiny">· 4주에 ' + s.n + '번</span></span>' +
            '<button class="btn small" type="button" data-act="rule-suggest-add" data-dow="' + s.dow + '" data-item="' + esc(s.item) + '" aria-label="' +
            '매주 ' + d + '요일 ' + esc(s.item) + ' 챙기기로 넣기">매주 넣기</button>' +
            '<button class="btn small subtle" type="button" data-act="rule-suggest-no" data-dow="' + s.dow + '" data-item="' + esc(s.item) + '" aria-label="' +
            '매주 ' + d + '요일 ' + esc(s.item) + ' 다시 권하지 않기">괜찮아요</button></div>';
        }).join('') + '<p class="tiny">넣으면 알림장에 안 적어도 그 요일 가방에 들어가요</p></div>' + h;
    }
    $('up-list').innerHTML = h;
    var n = (S.buy || []).length;
    var bb = $('up-buy-copy');
    bb.disabled = !n;
    bb.textContent = '살 것 ' + n + '개 복사';
  }

  // ---- 이번 주 가방 시트: 학교 가는 날 5일을 날마다 한 줄 (날짜 · 물건 n개 · 알림장 · 앞날보다 더 챙길 물건 칩). 누르면 그날 가방으로 ----
  function renderWeekBag(S, kid, k, todayKey) {
    var box = $('weekbag-list');
    if (!box) return;
    var list = Logic.weekBags(S, kid, k);
    var h = '';
    list.forEach(function (d) {
      var chips = d.add.slice(0, 8).map(function (x) { return '<span class="chip wb-add">+ ' + esc(x) + '</span>'; }).join('') +
        (d.add.length > 8 ? '<span class="chip wb-add">외 ' + (d.add.length - 8) + '개</span>' : '');
      h += '<button class="wb-row' + (d.date === k ? ' on' : '') + '" type="button" data-act="weekbag-day" data-date="' + d.date + '" aria-label="' +
        Logic.shortLabel(d.date) + ' 가방 물건 ' + d.total + '개' + (d.add.length ? ', 더 챙길 것 ' + esc(d.add.join(', ')) : '') + (d.notes ? ', 알림장 ' + d.notes + '개' : '') + '">' +
        '<span class="wb-head"><b>' + Logic.shortLabel(d.date) + '</b><span class="tiny">' + Logic.relLabel(d.date, todayKey) + '</span>' +
        '<span class="spacer"></span><span class="wb-n">물건 ' + d.total + '개</span>' +
        (d.notes ? '<span class="pill soon">📝 ' + d.notes + '</span>' : '') + '</span>' +
        '<span class="chips one-line wb-chips">' + (chips || '<span class="tiny">앞날과 같아요</span>') + '</span></button>';
    });
    if (!list.length) h = miniEmpty('calendar', '이번 주 가방이 없어요', { act: 'go', label: '시간표 넣기', extra: ' data-to="week"' });
    else h += '<p class="tiny">+ 는 앞 학교 가는 날보다 더 챙길 물건이에요. 줄을 누르면 그날 가방으로 가요</p>';
    box.innerHTML = h;
  }

  // ---- 시간표: 한 표 — 위 머리 줄 월~금, 왼쪽 열 교시(이름 아래 시간), 맨 아래 방과후 줄 ----
  function sortAfter(list) { return list.slice().sort(function (a, b) { return (a.time || '').localeCompare(b.time || ''); }); }
  // 시간표 칸 색: 꾸러미의 c 가 이 목록(style.css :root 색 변수)에 있을 때만 쓴다. 가져온 글의 c 는 style 에 그대로 넣지 않는다
  var CELL_COLORS = ['--accent', '--accent-deep', '--sub', '--ok', '--gold', '--violet', '--danger', '--muted'];
  function cellColor(pk) {
    return CELL_COLORS.indexOf(pk && pk.c) >= 0 ? pk.c : '--sub';
  }
  // 좁은 시간표 칸에 쓰는 짧은 이름: 꾸러미의 short(기본 과목 15개는 data.js 에 정해 둠), 없으면 이름 앞 3글자
  function shortName(pk) {
    if (!pk) return '';
    if (pk.short) return pk.short;
    return Array.from(pk.name || '').slice(0, 3).join('');
  }

  // 아이 넣기 1단계: '학년 기본 시간표로 채우기' 가 켜져 있으면 채워질 표를 작게 미리 보여 준다
  // (월~금 머리 줄 + 교시 줄, 칸마다 과목 짧은 이름 shortName, 빈 칸은 '·'). 꺼졌거나 고치기 모드면 비우고 숨긴다
  // 칸은 눌러 고치는 버튼(data-act="tpl-cell"): 누르면 아래 #kid-tpl-pick 에 과목 칩이 열린다 (app.js tpl-cell · tpl-set)
  // edits: { 'd-i': 꾸러미 id | null } 사람이 고친 칸 (기본 시간표 위에 덮음, class 'edited'), sel: 고르는 중인 칸 {d, i}
  function tplPreviewWeek(S, grade, edits) {
    var np = S.settings.gradeP[grade] || 6;
    var tw = Logic.gradeWeek(DATA.TIMETABLES, S.packs, grade, np);
    if (!tw) return null;
    Object.keys(edits || {}).forEach(function (key) {
      var m = /^([1-5])-(\d+)$/.exec(key);
      if (!m || +m[2] >= np) return;
      var id = edits[key];
      tw[+m[1]][+m[2]] = id && Logic.findPack(S.packs, id) ? id : null;
    });
    return tw;
  }
  function renderTplPreview(S, grade, on, edits, sel) {
    var box = $('kid-tpl-preview');
    if (!box) return;
    edits = edits || {};
    var np = S.settings.gradeP[grade] || 6;   // store.js fill 이 1~6학년 모두 4~7 로 채운다
    var tw = on ? tplPreviewWeek(S, grade, edits) : null;
    if (!tw) { box.innerHTML = ''; box.style.display = 'none'; box.setAttribute('aria-hidden', 'true'); return; }
    var h = '', label = grade + '학년 기본 시간표 미리 보기, ' + np + '교시. 칸을 누르면 과목을 바꿔요';
    for (var d = 1; d <= 5; d++) h += '<div class="tp-hd" aria-hidden="true">' + DATA.DOW[d] + '</div>';
    for (var i = 0; i < np; i++) {
      for (var e = 1; e <= 5; e++) {
        var pk = tw[e][i] ? Logic.findPack(S.packs, tw[e][i]) : null;
        var cls = 'tp-c' + (pk ? ' full' : '') + (Object.prototype.hasOwnProperty.call(edits, e + '-' + i) ? ' edited' : '') +
          (sel && sel.d === e && sel.i === i ? ' sel' : '');
        var aria = DATA.DOW[e] + '요일 ' + (i + 1) + '교시 ' + (pk ? pk.name : '빈 칸');
        h += '<button type="button" class="' + cls + '" data-act="tpl-cell" data-d="' + e + '" data-i="' + i + '"' +
          (pk ? ' style="--c:var(' + cellColor(pk) + ')"' : '') + ' aria-label="' + esc(aria) + '"' +
          (sel ? ' aria-expanded="' + (sel.d === e && sel.i === i) + '"' : '') + '>' +
          (pk ? esc(shortName(pk)) : '·') + '</button>';
      }
    }
    box.innerHTML = h;
    box.style.display = '';
    box.setAttribute('aria-hidden', 'false');
    box.setAttribute('aria-label', label);
  }
  // 미리 보기 칸 아래 고르기 줄: '빈 칸' 칩 + 과목(subj) 꾸러미 칩 (data-act="tpl-set"). 고르는 칸이 없으면 비우고 숨긴다
  function renderTplPick(S, grade, edits, sel) {
    var box = $('kid-tpl-pick');
    if (!box) return;
    var tw = sel ? tplPreviewWeek(S, grade, edits) : null;
    if (!tw) { box.innerHTML = ''; box.hidden = true; return; }
    var cur = tw[sel.d][sel.i] || null;
    var h = '<button class="chip' + (cur ? '' : ' on') + '" type="button" data-act="tpl-set" data-id="" aria-pressed="' + !cur + '">빈 칸</button>';
    S.packs.filter(function (p) { return p.kind === 'subj'; }).forEach(function (p) {
      h += '<button class="chip' + (p.id === cur ? ' on' : '') + '" type="button" data-act="tpl-set" data-id="' + esc(p.id) + '" aria-pressed="' + (p.id === cur) + '">' + esc(p.name) + '</button>';
    });
    box.innerHTML = h;
    box.setAttribute('aria-label', DATA.DOW[sel.d] + '요일 ' + (sel.i + 1) + '교시 과목 고르기');
    box.hidden = false;
  }

  function renderWeek(S, V, kid, todayKey) {
    var root = $('week-root');
    if (!kid) {
      root.innerHTML = '<h1>시간표</h1>' + emptyBox('week', '아이를 알려 주세요', '', [{ act: 'kid-new', label: '시작하기' }]);
      return;
    }
    var tw = Logic.dow(todayKey);
    // 가방 챙길 날(밤이면 내일, 쉬는 날 건너뜀) 요일 열을 머리 칸·교시·방과후까지 테로 묶는다. 월~금일 때만
    var bd = Logic.dow(Logic.bagDate(new Date(), S.settings));
    if (bd < 1 || bd > 5) bd = 0;
    var bc = function (d) { return d === bd ? ' bagday' : ''; };
    var pt = Logic.periodTimes(S.settings);
    // R-104 보고 고치는 시간표: V.term 이 kid.weeks 의 시작 날이면 그 학기 시간표, 아니면 지금(kid.week)
    var wk = Logic.termWeek(kid, V.term);
    var term = wk !== kid.week ? V.term : '';
    var h = '<div class="row head-row"><h1>' + esc(Logic.nameI(kid.name)) + ' 시간표</h1>' +
      '<button class="btn small" type="button" data-act="week-new-term" aria-label="정한 날부터 바뀌는 시간표 미리 넣기">바뀌는 시간표</button>' +
      '<button class="btn small" type="button" data-act="week-paste-open" aria-label="받은 시간표 글 붙여 넣어 한 번에 채우기">글로 채우기</button></div>';
    // R-104 미리 넣어 둔 시간표 고르기: '지금' 칩 + 시작 날마다 칩. 고른 칩의 시간표를 아래 표에서 보고 고친다
    var terms = Array.isArray(kid.weeks) ? kid.weeks.filter(function (e) { return e && Logic.validKey(e.from); }) : [];
    if (terms.length) {
      var used = Logic.weekFor(kid, todayKey);   // 오늘 가방이 쓰는 시간표
      h += '<div class="chips one-line term-chips" role="group" aria-label="볼 시간표 고르기">' +
        '<button class="chip' + (term ? '' : ' on') + '" type="button" data-act="week-term" data-from="" aria-pressed="' + !term + '"' +
        (used === kid.week ? ' aria-label="지금 시간표, 오늘 가방이 쓰는 중"' : '') + '>지금</button>';
      terms.forEach(function (e) {
        var on = e.from === term;
        h += '<button class="chip' + (on ? ' on' : '') + '" type="button" data-act="week-term" data-from="' + esc(e.from) + '" aria-pressed="' + on + '" aria-label="' +
          esc(Logic.shortLabel(e.from)) + '부터 쓰는 시간표' + (used === e.week ? ', 오늘 가방이 쓰는 중' : '') + '">' + esc(Logic.shortLabel(e.from)) + '부터</button>';
      });
      // 고른 학기 시간표를 지우는 칩 (askConfirm 뒤 지운다)
      if (term) h += '<button class="chip" type="button" data-act="week-term-del" data-from="' + esc(term) + '" aria-label="' + esc(Logic.shortLabel(term)) + '부터 쓰는 시간표 지우기">✕ 지우기</button>';
      h += '</div>';
    }
    if (term) {
      h += '<p class="tiny term-note" role="note">' + esc(Logic.shortLabel(term)) + '부터 쓰는 시간표를 고치고 있어요. 그날부터 가방이 이 시간표로 챙겨요.</p>';
    } else {
      // R-101 미리 넣어 둔 학기 시간표가 곧 바뀌면 알린다 (가방은 그날부터 저절로 새 시간표를 쓴다)
      var nf = Logic.nextWeekFrom(kid, todayKey);
      if (nf) h += '<p class="tiny" role="note">' + esc(Logic.shortLabel(nf)) + '부터 미리 넣어 둔 새 시간표로 가방을 챙겨요.</p>';
    }
    h += '<div class="week" style="grid-template-rows:minmax(32px,auto) repeat(' + kid.periods + ', minmax(44px,1fr)) minmax(72px,auto)"><div class="corner"></div>';
    for (var d = 1; d <= 5; d++) h += '<div class="hd' + (d === tw ? ' today' : '') + bc(d) + '"' + (d === bd ? ' aria-label="' + DATA.DOW[d] + '요일, 가방 챙길 날"' : '') + '>' +
      DATA.DOW[d] + (d === bd ? '<span class="bd-tag" aria-hidden="true">가방</span>' : '') + '</div>';
    // R-103 지금 교시: 오늘이 학교 가는 월~금이고 지금 시각이 그 교시 시작~끝 안이면 'now', 끝난 교시의 오늘 칸은 'past'
    var nowD = new Date();
    var inSchool = !term && tw >= 1 && tw <= 5 && Logic.isSchoolDay(todayKey, S.settings.holidays);   // R-104 미리 넣는 시간표를 볼 때는 지금 교시를 띄우지 않는다
    var np = inSchool ? Logic.nowPeriod(pt, kid.periods, nowD) : -1;
    for (var i = 0; i < kid.periods; i++) {
      var t = pt[i] || ['', ''];
      var isNow = i === np, isPast = inSchool && !isNow && Logic.periodDone(pt, i, nowD);
      h += '<div class="pn' + (isNow ? ' now' : '') + '"><b>' + (i + 1) + '교시</b>' +
        (isNow ? '<span class="now-tag">지금</span>' : '<span class="tm">' + t[0] + '<br>~' + t[1] + '</span>') + '</div>';
      for (var e = 1; e <= 5; e++) {
        var pk = wk[e].p[i] ? Logic.findPack(S.packs, wk[e].p[i]) : null;
        var nc = e === tw ? (isNow ? ' now' : (isPast ? ' past' : '')) : '';
        h += '<button class="cell' + (pk ? ' full' : '') + bc(e) + nc + '" type="button" data-act="cell" data-d="' + e + '" data-i="' + i + '" id="cell-' + e + '-' + i + '"' +
          (pk ? ' style="--c:var(' + cellColor(pk) + ')"' : '') + (nc === ' now' ? ' aria-current="time"' : '') + ' aria-label="' +
          DATA.DOW[e] + '요일 ' + (i + 1) + '교시 ' + (pk ? esc(pk.name) : '빈 칸') + (nc === ' now' ? ', 지금 수업' : (nc === ' past' ? ', 끝난 수업' : '')) + '">' +
          (pk ? '<span class="ic" aria-hidden="true">' + packPic(pk) + '</span><span class="sn">' + esc(shortName(pk)) + '</span>' : '+') + '</button>';
      }
    }
    // 방과후 줄: 요일마다 학원 이름 · 시작 시각 · 데리러 갈 사람 (여러 개면 칸 안에서 줄을 나눈다)
    h += '<div class="pn after-lab"><b>방과후</b></div>';
    for (var w = 1; w <= 5; w++) {
      var af = sortAfter(wk[w].after);
      var lines = '', label = DATA.DOW[w] + '요일 방과후 ';
      af.slice(0, 3).forEach(function (a) {
        var p = Logic.findPack(S.packs, a.packId);
        var nm = p ? p.name : '지운 꾸러미';
        lines += '<span class="af"><b>' + esc(nm) + '</b><span>' + esc(a.time || '') + '</span>' + (a.who ? '<span class="who">' + esc(a.who) + '</span>' : '') + '</span>';
        label += nm + ' ' + (a.time || '') + (a.who ? ' ' + a.who : '') + ', ';
      });
      if (af.length > 3) lines += '<span class="af more">+' + (af.length - 3) + '</span>';
      h += '<button class="cell after' + (af.length ? ' full' : '') + bc(w) + '" type="button" data-act="after-cell" data-d="' + w + '" aria-label="' + esc(af.length ? label.replace(/, $/, '') : label + '빈 칸') + '">' +
        (lines || '+') + '</button>';
    }
    h += '</div>';
    root.innerHTML = h;
    fadeSoon(root);   // R-97 한 줄 칩(.chips.one-line)이 넘치면 끝 흐림
  }

  // 요일 방과후 시트 (방과후가 있는 칸을 누르면)
  function renderDay(S, kid, d, week) {
    $('day-title').textContent = DATA.DOW[d] + '요일 방과후';
    var af = sortAfter((week || kid.week)[d].after);   // R-104 시간표 탭에서 고르고 있는 학기 시간표
    var h = '';
    af.slice(0, 6).forEach(function (a) {
      var p = Logic.findPack(S.packs, a.packId);
      h += '<div class="after-row"><span class="em" aria-hidden="true">' + (p ? packPic(p) : '❔') + '</span><span style="flex:1;min-width:0"><b>' + esc(a.time || '') + '</b> ' + esc(p ? p.name : '지운 꾸러미') +
        (a.who ? ' → <b>' + esc(a.who) + '</b>' : '') + (a.onBreak === true ? ' <span class="tiny">· 쉬는 날에도</span>' : '') + '</span>' +
        '<button class="btn small" type="button" data-act="after-edit" data-d="' + d + '" data-id="' + a.id + '">고치기</button></div>';
    });
    if (!af.length) h += miniEmpty('school', '방과후가 없어요', { act: 'after-new', label: '+ 방과후 넣기', extra: ' data-d="' + d + '"' });
    else if (af.length < 6) h += '<button class="btn main wide" type="button" data-act="after-new" data-d="' + d + '" style="margin-top:12px">+ 방과후 넣기</button>';
    $('day-list').innerHTML = h;
  }

  // 이날만 바꾸기 시트: 교시마다 과목 고르기(두 줄 격자), 방과후마다 데리러 갈 사람 + 쉼. 저장해야 들어간다
  function renderEdit(S, kid, k) {
    var day = Logic.weekFor(kid, k)[Logic.dow(k)];   // R-101 그날 쓰는 학기 시간표
    var e = S.dayEdits[Logic.checkKey(kid.id, k)] || {};
    var ep = e.p || {}, ea = e.after || {};
    var subj = S.packs.filter(function (p) { return p.kind === 'subj'; });
    $('edit-title').textContent = Logic.dayLabel(k) + '만 바꾸기';
    var h = '<div class="ed-grid">';
    day.p.forEach(function (pid, i) {
      var no = i + 1, base = pid || '';
      var cur = Object.prototype.hasOwnProperty.call(ep, no) ? (ep[no] || '') : base;
      h += '<label class="ed-cell' + (cur !== base ? ' changed' : '') + '"><span class="ed-lab">' + no + '교시</span><select data-no="' + no + '" data-base="' + esc(base) + '" aria-label="' + no + '교시 과목">' +
        '<option value="">빈 칸</option>' + subj.map(function (p) {
          return '<option value="' + esc(p.id) + '"' + (p.id === cur ? ' selected' : '') + '>' + esc(p.name) + '</option>';
        }).join('') + '</select></label>';
    });
    h += '</div>';
    var af = sortAfter(day.after);
    if (af.length) h += '<h3>방과후</h3>';
    af.forEach(function (a) {
      var p = Logic.findPack(S.packs, a.packId);
      if (!p) return;
      var o = ea[a.id] || {}, base = a.who || '';
      var who = typeof o.who === 'string' ? o.who : base;
      // 지금 사람 목록에 없는 이름(사람을 뺐어도 시간표에 남은 이름)도 고를 수 있게 넣는다
      var names = S.settings.guardians.slice();
      [base, who].forEach(function (n) { if (n && names.indexOf(n) < 0) names.push(n); });
      h += '<div class="ed-cell ed-row' + (who !== base || o.off ? ' changed' : '') + '"><span class="ed-name"><b>' + esc(a.time || '') + '</b> ' + esc(p.name) + '</span>' +
        '<select data-aid="' + esc(a.id) + '" data-base="' + esc(base) + '" aria-label="' + esc(p.name) + ' 데리러 갈 사람"' + (o.off ? ' disabled' : '') + '>' +
        '<option value="">정하지 않음</option>' + names.map(function (n) {
          return '<option value="' + esc(n) + '"' + (n === who ? ' selected' : '') + '>' + esc(n) + '</option>';
        }).join('') + '</select>' +
        '<button class="chip' + (o.off ? ' on' : '') + '" type="button" data-act="edit-off" data-id="' + esc(a.id) + '" aria-pressed="' + !!o.off + '" aria-label="' + esc(p.name) + ' 이날 쉬기">쉼</button></div>';
    });
    $('edit-list').innerHTML = h;
    $('edit-reset').style.display = S.dayEdits[Logic.checkKey(kid.id, k)] ? '' : 'none';
  }
  // 쉼 칩: 켜면 그 줄의 사람 고르기를 잠근다
  function setEditOff(btn, on) {
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-pressed', String(on));
    var row = btn.parentNode, sel = row.querySelector('select');
    if (sel) sel.disabled = on;
    row.classList.toggle('changed', on || (!!sel && sel.value !== sel.getAttribute('data-base')));
  }

  // 과목 고르기 시트: 과목 그림 격자 (한 쪽 16칸)
  function renderCellSheet(S, V, kid) {
    var c = V.cell;
    $('cell-title').textContent = (c.bag ? Logic.shortLabel(c.k) : DATA.DOW[c.d] + '요일') + ' ' + (c.i + 1) + '교시';
    var cur = (c.bag ? Logic.weekFor(kid, c.k) : Logic.termWeek(kid, V.term))[c.d].p[c.i];   // R-104 시간표 탭이면 고르고 있는 학기 시간표   // R-101 가방에서 열면 그날 쓰는 학기 시간표
    // 가방 화면 수업 줄에서 열었을 때만: 매주(시간표) / 이날만(dayEdits) 고르기. 시간표 탭에서 열면 숨기고 다음 칸으로 넘어간다
    var scope = $('cell-scope');
    scope.style.display = c.bag ? '' : 'none';
    $('cell-skip-btn').style.display = c.bag ? 'none' : '';
    $('cell-copy-btn').style.display = c.bag ? 'none' : '';
    if (c.bag) {
      Array.prototype.forEach.call(scope.querySelectorAll('[data-act="cell-scope"]'), function (b) {
        var on = b.getAttribute('data-v') === c.scope;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', String(on));
      });
      var e = S.dayEdits[Logic.checkKey(kid.id, c.k)];
      if (c.scope === 'day' && e && e.p && Object.prototype.hasOwnProperty.call(e.p, c.i + 1)) cur = e.p[c.i + 1];
    }
    var list = S.packs.filter(function (p) { return p.kind === 'subj'; });
    var pages = [];
    for (var s = 0; s < list.length; s += 16) {
      pages.push({ html: '<div class="grid r4">' + list.slice(s, s + 16).map(function (p) {
        return '<button class="pick' + (p.id === cur ? ' on' : '') + '" type="button" data-act="cell-set" data-id="' + p.id + '"><span class="em" aria-hidden="true">' + packPic(p) + '</span>' + esc(p.name) + '</button>';
      }).join('') + '</div>' });
    }
    $('cell-picks').innerHTML = pages.length ? pagerHTML('cellp', pages, 0) :
      miniEmpty('book', '과목 꾸러미가 없어요',{ act: 'pack-new', label: '+ 새 꾸러미' });
    $('cell-copy-row').innerHTML = '';
  }

  function renderCopyRow(d) {
    var h = '';
    for (var w = 1; w <= 5; w++) if (w !== d) h += '<button class="chip" type="button" data-act="cell-copy-to" data-d="' + w + '">' + DATA.DOW[d] + ' → ' + DATA.DOW[w] + '</button>';
    $('cell-copy-row').innerHTML = h;
  }

  // 아이 넣기 시트의 방과후 고르기: 한 곳씩 꾸러미는 하나만, 요일(월~금)은 여러 개, 데리러 갈 사람은 하나만. 넣어 둔 곳은 위에 칩으로 (누르면 빠짐)
  function renderKidAfter(S, sel) {
    sel = sel || { pack: null, days: [], who: '', list: [] };
    var acad = S.packs.filter(function (p) { return p.kind === 'acad'; });
    $('kid-after-list').innerHTML = sel.list.map(function (a, i) {
      var p = Logic.findPack(S.packs, a.pack);
      if (!p) return '';
      var when = a.days.map(function (d) { return DATA.DOW[d]; }).join('·') + ' ' + a.time;
      return '<button class="chip on" type="button" data-act="kid-after-remove" data-i="' + i + '" aria-label="' + esc(p.name) + ' ' + when + ' 빼기">' + packPic(p) + esc(p.name) + ' ' + when + ' ✕</button>';
    }).join('');
    // 그림 격자 (.ka-grid, 한 줄 4칸): 꾸러미 전부와 '+ 직접 쓰기' 가 옆으로 밀지 않고 한눈에 보인다. 칸은 그림 위·이름 아래
    $('kid-after-packs').innerHTML = acad.map(function (p) {
      var on = p.id === sel.pack;
      return '<button class="chip ka-cell' + (on ? ' on' : '') + '" type="button" data-act="kid-after-pack" data-id="' + p.id + '" aria-pressed="' + on + '" aria-label="' + esc(p.name) + '">' +
        '<span class="em" aria-hidden="true">' + packPic(p) + '</span><span class="sn">' + esc(p.name) + '</span></button>';
    }).join('') +
      // 목록에 없는 학원은 맨 끝 칸으로 그 자리에서 이름만 써서 만든다 (물건은 꾸러미 탭에서)
      '<button class="chip ka-cell' + (sel.custom ? ' on' : '') + '" type="button" data-act="kid-after-custom" aria-pressed="' + !!sel.custom + '" aria-controls="kid-after-new-row" aria-label="+ 직접 쓰기">' +
        '<span class="em" aria-hidden="true">' + svgPic({ d: '<path d="M12 5v14M5 12h14"/>' }) + '</span><span class="sn">+ 직접 쓰기</span></button>';
    $('kid-after-new-row').style.display = sel.custom ? '' : 'none';
    var h = '';
    for (var d = 1; d <= 5; d++) {
      var dn = sel.days.indexOf(d) >= 0;
      h += '<button class="chip' + (dn ? ' on' : '') + '" type="button" data-act="kid-after-day" data-d="' + d + '" aria-pressed="' + dn + '"' + (sel.pack ? '' : ' disabled') + '>' + DATA.DOW[d] + '</button>';
    }
    $('kid-after-days').innerHTML = h;
    var off = sel.pack ? '' : ' disabled';
    $('kid-after-who').innerHTML = S.settings.guardians.concat(['']).map(function (g) {
      var on = (sel.who || '') === g;
      return '<button class="chip' + (on ? ' on' : '') + '" type="button" data-act="kid-after-who" data-who="' + esc(g) + '" aria-pressed="' + on + '"' + off + '>' + (g ? esc(g) : '정하지 않음') + '</button>';
    }).join('') +
      // 목록에 없는 사람은 맨 끝 '+ 사람' 칩으로 그 자리에서 넣는다 (꾸러미를 고르기 전에는 누를 수 없다)
      '<button class="chip' + (sel.whoCustom ? ' on' : '') + '" type="button" data-act="kid-after-who-custom" aria-pressed="' + !!sel.whoCustom + '" aria-controls="kid-after-who-row"' + off + '>+ 사람</button>';
    $('kid-after-who-row').style.display = sel.pack && sel.whoCustom ? '' : 'none';
    $('kid-after-time').disabled = !sel.pack;
    // 고르기 전에는 요일·시각·데리러 갈 사람 줄을 숨겨 2단계가 390×844 에서 시트 스크롤 없이 저장 버튼까지 들어가게 한다
    var vis = sel.pack ? '' : 'none';
    $('kid-after-when').style.display = vis;
    $('kid-after-who-lab').style.display = vis;
    $('kid-after-who').style.display = vis;
    $('kid-after-add').disabled = !sel.pack;
    $('kid-skip').disabled = !!sel.pack || sel.list.length > 0;   // 고른 것이 있으면 저장으로 (건너뛰기로 잃지 않게)
    $('kid-after').style.display = acad.length ? '' : 'none';
  }

  // 아이 넣기 3단계 오늘 알림장: 자주 쓰는 순 준비물 앞 9개를 칩 격자(3열×3줄)로. sel = 고른 이름 배열 (V.kidNote)
  // 2번 이상 직접 쓴 준비물(목록에 없는 것)도 들어간다
  function renderKidNote(sel, S) {
    sel = sel || [];
    var list = Logic.findSupplies('', 'all', 'often', Logic.supplyUsage(S || { notes: [] }), 2).slice(0, 9);
    $('kid-note-chips').innerHTML = list.map(function (x) {
      var on = sel.indexOf(x) >= 0;
      return '<button class="chip' + (on ? ' pick' : '') + '" type="button" data-act="kid-note-supply" data-name="' + esc(x) + '" aria-pressed="' + on + '">' +
        '<span class="sup-ic" aria-hidden="true">' + pic(x) + '</span><span class="sup-nm">' + esc(x) + '</span></button>';
    }).join('');
  }

  // ---- 꾸러미: 그림 카드 격자 (한 쪽 9개), 옆으로 넘긴다 ----
  function renderPacks(S, V) {
    var h = '<div class="row head-row"><h1>꾸러미</h1><button class="btn small main" type="button" data-act="pack-new">+ 새 꾸러미</button></div>' +
      '<div class="row"><button class="btn small" type="button" data-act="daily-open">매일 · 요일</button><button class="btn small" type="button" data-act="event-new">행사 꾸러미</button></div>';
    var list = S.packs.filter(function (p) { return p.kind === 'subj'; }).concat(S.packs.filter(function (p) { return p.kind !== 'subj'; }));
    if (!list.length) {
      h += emptyBox('pack', '꾸러미가 없어요', '',[{ act: 'pack-new', label: '+ 새 꾸러미' }]);
    } else {
      var pages = [];
      for (var s = 0; s < list.length; s += 9) {
        pages.push({ html: '<div class="grid c3">' + list.slice(s, s + 9).map(function (p) {
          return '<button class="pcard' + (p.kind === 'acad' ? ' acad' : '') + '" type="button" data-act="pack-edit" data-id="' + p.id + '"><span class="em" aria-hidden="true">' + packPic(p) + '</span>' +
            '<span class="nm">' + esc(p.name) + '</span><span class="tiny">' + (p.kind === 'acad' ? '방과후' : '수업') + ' · ' + p.items.length + '개</span></button>';
        }).join('') + '</div>' });
      }
      h += pagerHTML('packs', pages, V.pg.packs || 0);
    }
    $('packs-root').innerHTML = h;
  }

  // 꾸러미 시트 안 물건 격자 (그림 + 이름, 누르면 빼기)
  function renderPackItems(items, cur) {
    var pages = [];
    for (var s = 0; s < items.length; s += 12) {
      pages.push({ html: '<div class="grid">' + items.slice(s, s + 12).map(function (x, j) {
        return '<button class="check" type="button" data-act="pack-item-del" data-i="' + (s + j) + '" aria-label="' + esc(x) + ' 빼기"><span class="it-ic">' + pic(x) + '</span><span class="nm">' + esc(x) + '</span><span class="x" aria-hidden="true">✕</span></button>';
      }).join('') + '</div>' });
    }
    $('pack-items').innerHTML = pages.length ? pagerHTML('pitems', pages, cur || 0) :
      miniEmpty('pencil', '물건이 없어요',{ act: 'focus', label: '물건 넣기', extra: ' data-target="pack-add"' });
  }

  // 매일 · 요일 시트
  // scope: null 이면 모든 아이 공용(S.daily·S.rules), 아이 id 면 그 아이 목록 (kid.daily·kid.rules 가 배열이 아니면 공용을 보여 준다)
  function renderDaily(S, scope) {
    var kid = null;
    S.kids.forEach(function (k) { if (k.id === scope) kid = k; });
    var sc = '';
    if (S.kids.length) {
      sc += '<button class="chip' + (!kid ? ' on' : '') + '" type="button" data-act="daily-scope" data-id="" aria-pressed="' + !kid + '">모든 아이</button>';
      S.kids.forEach(function (k) {
        var on = !!kid && kid.id === k.id;
        var own = Array.isArray(k.daily) || Array.isArray(k.rules);
        sc += '<button class="chip' + (on ? ' on' : '') + '" type="button" data-act="daily-scope" data-id="' + esc(k.id) + '" aria-pressed="' + on + '">' + esc(k.name) + (own ? ' ✎' : '') + '</button>';
      });
    }
    $('daily-scope').innerHTML = sc;
    var note = '';
    if (kid) {
      var ownD = Array.isArray(kid.daily), ownR = Array.isArray(kid.rules);
      note = (ownD || ownR) ?
        esc(kid.name) + ' 목록만 따로 써요. <button class="btn small" type="button" data-act="daily-scope-reset">모든 아이와 같게</button>' :
        '지금은 모든 아이와 같아요. 고치면 ' + esc(kid.name) + ' 목록만 따로 바뀌어요.';
    } else if (S.kids.length > 1) {
      note = '따로 쓰는 아이(✎)는 이 목록을 쓰지 않아요.';
    }
    $('daily-scope-note').innerHTML = note;
    var daily = (kid && Array.isArray(kid.daily)) ? kid.daily : S.daily;
    var rules = (kid && Array.isArray(kid.rules)) ? kid.rules : S.rules;
    var h = '';
    daily.forEach(function (x, i) {
      h += '<button class="chip" type="button" data-act="daily-del" data-i="' + i + '" aria-label="' + esc(x) + ' 빼기">' + esc(x) + ' ✕</button>';
    });
    if (!daily.length) h = miniEmpty('bottle', '매일 챙길 것이 없어요',{ act: 'daily-default', label: '기본 넣기' });
    $('daily-chips').innerHTML = h;
    var r = '';
    if (!rules.length) r = miniEmpty('calendar', '요일마다 챙길 것이 없어요',{ act: 'rules-default', label: '기본 규칙 넣기' });
    rules.forEach(function (x) {
      // R-89 격주 규칙은 '격주' 표를 붙인다
      r += '<div class="toggle"><span>' + (x.every === 2 ? '<span class="pill every-pill">격주</span> ' : '') + DATA.DOW[x.dow] + '요일 · ' + (x.kind === 'home' ? '하교 때 ' : '') + esc(x.item) + '</span><button class="btn small' + (x.on ? ' main' : '') + '" type="button" data-act="rule-toggle" data-id="' + x.id + '" aria-pressed="' + x.on + '">' + (x.on ? '켜짐' : '꺼짐') + '</button><button class="icon-btn" type="button" data-act="rule-del" data-id="' + x.id + '" aria-label="' + DATA.DOW[x.dow] + '요일 ' + esc(x.item) + ' 빼기">✕</button></div>';
    });
    $('rules-list').innerHTML = r;
    var st = '';
    S.stay.forEach(function (x, i) {
      st += '<button class="chip" type="button" data-act="stay-del" data-i="' + i + '" aria-label="' + esc(x) + ' 다시 가방에 넣기">' + esc(x) + ' ✕</button>';
    });
    if (!S.stay.length) st = miniEmpty('school', '학교에 두는 물건이 없어요',{ act: 'stay-textbooks', label: '교과서는 학교에 둬요' });
    $('stay-list').innerHTML = st;
  }

  // 알림장 시트
  function renderNoteItems(items) {
    var h = '';
    items.forEach(function (x, i) {
      h += '<button class="chip pick" type="button" data-act="note-item-del" data-i="' + i + '" aria-label="' + esc(x) + ' 빼기"><span class="sup-ic" aria-hidden="true">' + pic(x) + '</span><span class="sup-nm">' + esc(x) + '</span> ✕</button>';
    });
    $('note-items').innerHTML = h;
  }
  // 준비물 고르기: 찾기 · 갈래 거르기 · 순서, 한 쪽 9개
  function renderSupplies(S, V, picked) {
    // 갈래: 모두 · data.js 갈래들 · 내가 쓴 것(알림장에 직접 쳐 넣은, 목록에 없는 준비물)
    var cats = [['all', '모두']].concat(DATA.SUPPLIES.map(function (g) { return [g.cat, g.cat]; }), [[Logic.MINE_CAT, Logic.MINE_CAT]]);
    $('note-cats').innerHTML = cats.map(function (c) {
      return '<button class="chip' + (V.noteCat === c[0] ? ' on' : '') + '" type="button" data-act="note-cat" data-v="' + esc(c[0]) + '" aria-pressed="' + (V.noteCat === c[0]) + '">' + esc(c[1]) + '</button>';
    }).join('');
    // 접혀 있으면(V.noteMore 가 아니면) 갈래·찾기를 무시하고 자주 쓰는 순 앞 9개만 한 쪽으로
    // 직접 쓴 준비물: 펼치면 한 번 쓴 것부터, 접힌 9개에는 2번 이상 쓴 것만
    var usage = Logic.supplyUsage(S);
    var list = V.noteMore ? Logic.findSupplies(V.noteQ, V.noteCat, V.noteSort, usage) :
      Logic.findSupplies('', 'all', 'often', usage, 2).slice(0, 9);
    var hint = $('note-more-hint');
    if (hint) hint.textContent = V.noteMore ? '찾기·갈래로 고르기' : '자주 쓰는 준비물';
    var pages = [];
    for (var s = 0; s < list.length; s += 9) {
      pages.push({ html: '<div class="grid c3">' + list.slice(s, s + 9).map(function (x) {
        var on = picked.indexOf(x) >= 0;
        return '<button class="chip' + (on ? ' pick' : '') + '" type="button" data-act="note-supply" data-name="' + esc(x) + '" aria-pressed="' + on + '"><span class="sup-ic" aria-hidden="true">' + pic(x) + '</span><span class="sup-nm">' + esc(x) + '</span></button>';
      }).join('') + '</div>' });
    }
    $('note-supplies').innerHTML = pages.length ? pagerHTML('sup', pages, V.pg.sup || 0) :
      (V.noteCat === Logic.MINE_CAT && !V.noteQ ? miniEmpty('pencil', '직접 쓴 준비물이 아직 없어요', { act: 'note-q-clear', label: '모두 보기' }) :
        miniEmpty('search','‘' + V.noteQ + '’ 준비물이 없어요',{ act: 'note-q-clear', label: '찾기 지우기' }));
  }

  // R-119 알림장·행사를 여러 아이에게: 아이가 2명 이상일 때만 칩 줄을 보인다. sel = 고른 아이 id 배열
  // hide: 고치기 모드(알림장 하나만 고친다)에서는 칩 줄을 숨긴다
  function renderKidPick(S, boxId, act, sel, hide) {
    var box = $(boxId);
    if (!box) return;
    var many = S.kids.length >= 2 && !hide;
    box.hidden = !many;
    if (!many) { box.innerHTML = ''; return; }
    box.innerHTML = S.kids.map(function (o) {
      var on = sel.indexOf(o.id) >= 0;
      return '<button class="chip kid-chip' + (on ? ' on' : '') + '" type="button" data-act="' + act + '" data-id="' + esc(o.id) + '" aria-pressed="' + on + '" aria-label="' + esc(o.name) + (on ? ' 가방에 넣음' : ' 가방에 넣기') + '">' + kidAvaHTML(o) + esc(o.name) + (on ? ' ✓' : '') + '</button>';
    }).join('');
  }
  function renderEvents(sel) {
    var h = '';
    DATA.EVENTS.forEach(function (e) {
      h += '<button class="pick' + (e.id === sel ? ' on' : '') + '" type="button" data-act="event-pick" data-id="' + e.id + '"><span class="em" aria-hidden="true">' + packPic(e) + '</span>' + esc(e.name) + '</button>';
    });
    $('event-list').innerHTML = h;
    var ev = DATA.EVENTS.filter(function (e) { return e.id === sel; })[0];
    $('event-items').textContent = ev ? ev.items.join(', ') : '';
  }

  // ---- 설정: 한 줄에 하나씩, 왼쪽 이름 · 오른쪽 지금 값이나 › ----
  function setRow(act, nm, val, extra, cls) {
    return '<button class="set-row' + (cls ? ' ' + cls : '') + '" type="button" data-act="' + act + '"' + (extra || '') + '><span class="nm">' + esc(nm) + '</span>' +
      (val ? '<span class="val">' + esc(val) + '</span>' : '') + '<span class="chev" aria-hidden="true">›</span></button>';
  }
  var FONT_NAME = { 1: '보통', 1.15: '크게', 1.3: '아주 크게' };
  // 화면 색 이름: 'auto' → 기기 따라, true → 어둡게, false → 밝게
  function darkName(d) { return d === 'auto' ? '기기 따라' : (d === true ? '어둡게' : '밝게'); }
  function renderMore(S, kid) {
    var st = S.settings;
    var ym = Logic.toKey(new Date()).slice(0, 7);
    var pt = Logic.periodTimes(st);
    // R-122 내보내기 줄: 마지막으로 내보낸 날(오늘·n일 전·아직 안 함). 보관할 때가 됐으면 .due 점 표시
    var tk = Logic.toKey(new Date());
    var exAge = Logic.exportAge(S, tk);
    var exVal = exAge < 0 ? '아직 안 함' : (exAge === 0 ? '오늘' : exAge + '일 전');
    var exDue = Logic.backupDue(S, tk);
    var h = '<h1 class="set-h">설정</h1><div class="set-list">' +
      setRow('kids-open', '아이', S.kids.length + '명') +
      setRow('guard-open', '데리러 갈 사람', st.guardians.length + '명') +
      setRow('times-open', '교시 시간', '1교시 ' + pt[0][0]) +
      setRow('days-open', '쉬는 날', st.holidays.length + '일') +
      setRow('font', '글자 크기', FONT_NAME[st.font] || '보통') +
      setRow('look-open', '화면 색', darkName(st.dark)) +
      // 선생님 모드는 부모가 쓰는 화면에 섞이지 않게 여기서 켤 때만 링크 줄이 보인다
      setRow('toggle-set', '선생님 모드', st.teacher ? '켜짐' : '꺼짐', ' data-k="teacher" aria-pressed="' + !!st.teacher + '"', st.teacher ? 'on' : '') +
      (st.teacher ? setRow('teacher-open', '반 준비물 링크', '', '', 'sub') : '') +
      setRow('export-open', '내보내기', exVal, exDue ? ' aria-label="내보내기, ' + exVal + ', 보관할 때가 됐어요"' : '', exDue ? 'due' : '') +
      setRow('backup', '가져오기', '') +
      setRow('cal-open', '가방 달력', kid ? '스티커 ' + Logic.monthStickers(S.history, kid.id, ym) + '장' : '') +
      setRow('remind-open', '밤 알림', st.remindAt || '꺼짐') +
      setRow('install-app', '홈 화면에 넣기', '') +
      setRow('help', '도움말', '') +
      setRow('privacy-open', '개인정보 처리방침', '') +
      '</div>';
    $('more-root').innerHTML = h;
  }
  // 화면 색 시트: 화면 색 · 움직임 줄이기 · 소리 · 진동 · 읽어 주기
  function renderLook(S) {
    var st = S.settings;
    $('look-list').innerHTML =
      setRow('look-dark', '화면 색', darkName(st.dark), ' aria-label="화면 색, ' + darkName(st.dark) + ', 누르면 바뀜"', st.dark === true ? 'on' : '') +
      setRow('toggle-set', '움직임 줄이기', st.reduce ? '켜짐' : '꺼짐', ' data-k="reduce" aria-pressed="' + !!st.reduce + '"', st.reduce ? 'on' : '') +
      setRow('toggle-set', '소리', st.mute ? '꺼짐' : '켜짐', ' data-k="mute" aria-pressed="' + !st.mute + '"', st.mute ? '' : 'on') +
      setRow('toggle-set', '진동', st.vibe ? '켜짐' : '꺼짐', ' data-k="vibe" aria-pressed="' + !!st.vibe + '"', st.vibe ? 'on' : '') +
      setRow('toggle-set', '읽어 주기', st.speak ? '켜짐' : '꺼짐', ' data-k="speak" aria-pressed="' + !!st.speak + '"', st.speak ? 'on' : '');
  }
  // 교시 시간 시트: 교시마다 시작·끝 시각, 점심 자리 표시, 학년별 교시 수
  function renderTimes(list, gp) {
    var lunch = Logic.lunchAfter(list, list.length);
    var h = '';
    list.forEach(function (t, i) {
      h += '<div class="pt-row"><b>' + (i + 1) + '교시</b>' +
        '<input type="time" id="pt-s-' + i + '" value="' + t[0] + '" aria-label="' + (i + 1) + '교시 시작">' +
        '<span aria-hidden="true">~</span>' +
        '<input type="time" id="pt-e-' + i + '" value="' + t[1] + '" aria-label="' + (i + 1) + '교시 끝"></div>';
      if (i === lunch) h += '<div class="lunch">점심 ' + t[1] + '~' + list[i + 1][0] + '</div>';
    });
    $('times-list').innerHTML = h;
    var g = '';
    for (var y = 1; y <= 6; y++) {
      g += '<label class="gp"><span>' + y + '학년</span><select id="gp-' + y + '" aria-label="' + y + '학년 교시 수">';
      for (var n = 4; n <= Logic.MAX_P; n++) g += '<option value="' + n + '"' + (n === gp[y] ? ' selected' : '') + '>' + n + '교시</option>';
      g += '</select></label>';
    }
    $('grade-list').innerHTML = g;
  }

  function renderKidsSheet(S) {
    var h = '';
    S.kids.forEach(function (k) {
      h += '<div class="toggle"><span>' + esc(k.name) + (k.sample ? ' (예시)' : '') + ' · ' + k.grade + '학년</span><button class="btn small" type="button" data-act="family-link" data-id="' + k.id + '" aria-label="' + esc(k.name) + ' 가족 링크">가족 링크</button><button class="btn small" type="button" data-act="kid-edit" data-id="' + k.id + '">고치기</button></div>';
    });
    if (!S.kids.length) h = miniEmpty('kid', '아이가 없어요',{ act: 'kid-new', label: '시작하기' });
    $('kids-list').innerHTML = h;
  }
  // R-113 하교 데리러 갈 사람 시트: S.settings.guardians 칩 + '정하지 않음'(혼자 와요). 지금 사람이 눌린 칩.
  // 사람 목록에 없는 지금 이름(사람을 뺐어도 시간표에 남은 이름)도 칩으로 둔다
  function renderHomeWho(S, kid, k, d) {
    var dm = Logic.dismissal(S, kid, k);
    var cur = dm ? dm.who : '';
    $('homewho-title').textContent = DATA.DOW[d] + '요일 하교 데리러 갈 사람';
    $('homewho-sub').textContent = (dm ? Logic.nameI(kid.name) + ' ' + dm.time + ' 하교 · ' : '') + '매주 ' + DATA.DOW[d] + '요일 같은 사람이 데리러 가요.';
    var names = S.settings.guardians.slice();
    if (cur && names.indexOf(cur) < 0) names.push(cur);
    var h = names.map(function (g) {
      var on = g === cur;
      return '<button class="chip' + (on ? ' on' : '') + '" type="button" role="radio" aria-checked="' + on + '" data-act="home-who-set" data-who="' + esc(g) + '">' + esc(g) + '</button>';
    }).join('');
    h += '<button class="chip' + (cur ? '' : ' on') + '" type="button" role="radio" aria-checked="' + !cur + '" data-act="home-who-set" data-who="">정하지 않음</button>';
    if (!S.settings.guardians.length) h += '<button class="chip" type="button" data-act="guard-open">+ 사람 넣기</button>';
    $('homewho-chips').innerHTML = h;
  }
  function renderGuards(S) {
    var h = '';
    S.settings.guardians.forEach(function (g, i) {
      h += '<button class="chip" type="button" data-act="guard-del" data-i="' + i + '" aria-label="' + esc(g) + ' 빼기">' + esc(g) + ' ✕</button>';
    });
    if (!S.settings.guardians.length) h = miniEmpty('person','데리러 갈 사람이 없어요',{ act: 'focus', label: '사람 넣기', extra: ' data-target="guard-add"' });
    $('guard-chips').innerHTML = h;
    renderGuardWeek(S);
  }
  // 이번 주(지금 챙길 가방 날부터 학교 가는 날 5일) 누가 데리러 가나: 사람마다 한 줄(이름 + 맡은 날 칩, 옆으로 밀기)과 복사 버튼.
  // 줄 순서: 설정의 사람 → 가족 링크 등으로 온 다른 이름 → 정하지 않음. 맡은 날이 없으면 '이번 주 없음' 한 칸
  function renderGuardWeek(S) {
    var box = $('guard-week');
    if (!box) return;
    var wk = Logic.pickupWeek(S, Logic.bagDate(new Date(), S.settings));
    var names = S.settings.guardians.slice();
    Object.keys(wk).forEach(function (w) { if (w !== Logic.NO_WHO && names.indexOf(w) < 0) names.push(w); });
    if (wk[Logic.NO_WHO]) names.push(Logic.NO_WHO);
    if (!names.length) { box.innerHTML = ''; return; }
    var h = '<h3>이번 주 데리러 가기</h3>';
    // 같은 사람이 같은 날 40분 안에 두 곳 이상이면(Logic.pickupConflicts) 그 칩에 .clash
    var clash = {}, cdone = {};
    Object.keys(wk).forEach(function (w) {
      wk[w].forEach(function (p) {
        if (cdone[p.date]) return;
        cdone[p.date] = true;
        Logic.pickupConflicts(S, p.date).forEach(function (c) {
          c.items.forEach(function (x) { clash[c.who + '|' + p.date + '|' + x.time + '|' + x.kid + '|' + x.name] = true; });
        });
      });
    });
    names.forEach(function (w) {
      var list = wk[w] || [], none = w === Logic.NO_WHO;
      h += '<div class="gw-row' + (none ? ' none' : '') + '"><div class="gw-head"><span class="gw-name">' + esc(w) + '</span>' +
        '<span class="tiny">' + (list.length ? list.length + '번' : '') + '</span>' +
        '<button class="btn small" type="button" data-act="guard-week-copy" data-who="' + esc(w) + '" aria-label="' + esc(w) + ' 이번 주 데리러 갈 날 복사">복사</button></div>' +
        '<div class="chips one-line gw-chips">';
      if (!list.length) h += '<span class="chip gw-chip gw-empty">이번 주 없음</span>';
      list.forEach(function (p) {
        var cl = clash[w + '|' + p.date + '|' + p.time + '|' + p.kid + '|' + p.name];
        h += '<span class="chip gw-chip' + (cl ? ' clash' : '') + '">' + (cl ? '⚠ ' : '') + esc(Logic.pickupLine(p)) + '</span>';
      });
      h += '</div></div>';
    });
    box.innerHTML = h;
  }
  function renderDays(S, todayKey) {
    var st = S.settings, sel = $('set-hour'), o = '';
    for (var hr = 9; hr <= 20; hr++) o += '<option value="' + hr + '"' + (hr === st.switchHour ? ' selected' : '') + '>' + (hr < 12 ? '오전 ' + hr : '오후 ' + (hr === 12 ? 12 : hr - 12)) + '시</option>';
    sel.innerHTML = o;
    var list = st.holidays.slice().sort().filter(function (d) { return d >= todayKey; });
    var past = st.holidays.length - list.length;
    var h = '';
    // 이어진 날(사이에 주말만 있는 날)은 칩 하나 '7/21(월)~8/22(금) · 25일' 로 묶는다
    var groups = Logic.holidayGroups(list), more = 0;
    groups.forEach(function (g, i) {
      if (i >= 12) { more += g.length; return; }
      var d = g[0];
      if (g.length === 1) {
        h += '<button class="chip" type="button" data-act="holiday-del" data-date="' + d + '" aria-label="' + Logic.shortLabel(d) + ' 빼기">' + Logic.shortLabel(d) + ' ✕</button>';
      } else {
        var e = g[g.length - 1], txt = Logic.shortLabel(d) + '~' + Logic.shortLabel(e) + ' · ' + g.length + '일';
        h += '<button class="chip" type="button" data-act="holiday-range-del" data-from="' + d + '" data-to="' + e + '" aria-label="' + txt + ' 모두 빼기">' + txt + ' ✕</button>';
      }
    });
    if (more) h += '<span class="tiny">그 뒤 ' + more + '일 더 있어요</span>';
    if (!list.length) h = miniEmpty('sun','쉬는 날이 없어요',{ act: 'focus', label: '쉬는 날 고르기', extra: ' data-target="holiday-add"' });
    $('holiday-chips').innerHTML = h;
  }

  // ---- 선생님 모드 ----
  function renderTeachItems(items) {
    var h = '';
    items.forEach(function (x, i) {
      h += '<button class="chip pick" type="button" data-act="teach-item-del" data-i="' + i + '" aria-label="' + esc(x) + ' 빼기">' + esc(x) + ' ✕</button>';
    });
    $('teach-items').innerHTML = h;
  }
  // o 가 없으면 만든 링크를 치우고 입력 칸을 다시 보인다 (내용이 바뀌면 옛 링크가 남지 않게)
  function renderTeachOut(o) {
    var el = $('teach-out');
    $('form-teacher').classList.toggle('has-out', !!o);
    if (!o) { el.innerHTML = ''; return; }
    var h = '<div class="teach-card">' +
      '<h3>' + esc(o.cls) + ' · ' + Logic.dayLabel(o.d) + ' 준비물 ' + o.n + '개</h3>' +
      '<div class="qr-box">' + o.qr + '</div>' +
      '<label class="f" for="teach-link">링크</label>' +
      '<textarea id="teach-link" class="teach-link" readonly>' + esc(o.link) + '</textarea>' +
      '<div class="row wrap" style="margin-top:8px">' +
      '<button class="btn main" type="button" data-act="teach-share" style="flex:1 1 100%">' + SHARE_IC + '공유하기</button>' +
      '<button class="btn" type="button" data-act="teach-copy">링크 복사</button>' +
      '<button class="btn" type="button" data-act="teach-edit">내용 고치기</button></div>';
    el.innerHTML = h + '</div>';
    flash(el.firstChild);
  }
  // 가족 링크 시트: 담긴 것 한 줄, QR코드(너무 길면 링크만), 링크, 공유·복사
  function renderFamily(o) {
    $('family-out').innerHTML = '<div class="teach-card">' +
      '<h3>' + esc(Logic.nameI(o.name)) + ' · ' + o.grade + '학년 · ' + o.periods + '교시</h3>' +
      '<p class="tiny">방과후 ' + o.after + '개 · 꾸러미 ' + o.packs + '개 · 알림장 ' + o.notes + '개</p>' +
      (o.qr ? '<div class="qr-box">' + o.qr + '</div>' : '') +
      '<label class="f" for="family-url">링크</label>' +
      '<textarea id="family-url" class="teach-link" readonly>' + esc(o.link) + '</textarea>' +
      '<div class="row wrap" style="margin-top:8px">' +
      '<button class="btn main" type="button" data-act="family-share" style="flex:1 1 100%">' + SHARE_IC + '공유하기</button>' +
      '<button class="btn" type="button" data-act="family-copy" style="flex:1 1 100%">링크 복사</button></div></div>';
  }

  // ---- 도움말: 예시 데이터로 그린 실제 화면을 찍어 두고, 그 위에 번호 점 + 옆에 한 줄 말풍선 ----
  var HELP_PAGES = [
    { title: '가방', notes: [
      ['.kids', '아이 고르기 · + 로 더하기'],
      ['.top [data-act=share]', '가족에게 보낼 글 복사'],
      ['.date-card', '‹ › 로 다른 날 가방'],
      ['.up-pill', '며칠 뒤 준비물 모아 보기'],
      ['.bag-stage', '챙긴 만큼 가방이 차올라요'],
      ['.day-edit-btn', '그날 수업 · 방과후를 이날만 바꾸기'],
      ['.bag-btns', '가방 챙기기 · 알림장 넣기']] },
    { title: '가방 시트', notes: [
      ['.kid-btn', '아이가 챙기면 칸이 커져요'],
      ['.band', '쪽 이름을 눌러 넘겨요'],
      ['.grid .check:not(.done):not(.add-cell)', '누르면 가방에 쏙'],
      ['.grid .check.done', '✓ 는 챙긴 물건'],
      ['.grid .check:nth-child(6)', '길게 누르면 왜 필요한지'],
      ['.dots', '옆으로 밀어 다음 쪽'],
      ['.bs-foot', '모두 ✓ · ⋯ 에 오늘은 여기까지']] },
    { title: '시간표', notes: [
      ['.week .hd', '월~금 요일'],
      ['.week .pn', '교시와 그 교시 시간'],
      ['.week .cell.full', '누르면 과목 고르기'],
      ['.week .cell.after.full', '학원 · 시각 · 데리러 갈 사람'],
      ['.week .cell.after:not(.full)', '빈 칸을 눌러 방과후 넣기']] },
    { title: '꾸러미', notes: [
      ['.head-row .main', '새 꾸러미 만들기'],
      ['.fill > .row:not(.head-row)', '매일 · 요일 · 행사 꾸러미'],
      ['.pcard', '누르면 늘 챙기는 물건 고치기'],
      ['.pcard.acad', '방과후 · 학원 꾸러미'],
      ['.dots', '옆으로 밀어 다음 쪽']] },
    { title: '설정', notes: [
      ['.set-row:nth-child(1)', '아이 이름 · 학년'],
      ['.set-row:nth-child(3)', '교시마다 시작 · 끝 시각'],
      ['.set-row:nth-child(7)', '켜면 반 준비물 링크'],
      ['.set-row:nth-child(8)', '모든 내용을 글로 복사'],
      ['.set-row:nth-child(9)', '내보낸 글로 되살리기'],
      ['.set-row:nth-child(10)', '다 챙긴 날 칭찬 스티커'],
      ['.set-row:nth-child(13)', '넣은 내용은 이 기기에만']] }
  ];
  var HELP_N = HELP_PAGES.length + 1;   // 마지막 쪽은 도움말 한 줄

  // 화면 하나를 그림처럼 복사한다: id·동작을 떼고 버튼·입력은 span 으로 (누를 수 없고 탭으로 옮겨 가지 않게)
  function makeShot(src, isSheet) {
    var c = src.cloneNode(true);
    var hid = c.querySelectorAll('.screen:not(.on)');
    for (var i = 0; i < hid.length; i++) hid[i].parentNode.removeChild(hid[i]);
    // 미리보기에는 깔끔한 실제 화면만: '예시예요' 띠(.sample-bar)·둘러보기(#tour)·말풍선(#bubble)·알림(.toast)은 찍지 않는다
    // (id 를 떼기 전에 지운다. 실제 화면의 #sample-bar 는 그대로 남는다 — 복제본에서만 지운다)
    var junk = c.querySelectorAll('.sample-bar, #sample-bar, #tour, .tour-ov, #bubble, .bubble, #toast, .toast');
    for (var j = 0; j < junk.length; j++) if (junk[j].parentNode) junk[j].parentNode.removeChild(junk[j]);
    var all = [c].concat([].slice.call(c.querySelectorAll('*')));
    all.forEach(function (el) { el.removeAttribute('id'); el.removeAttribute('data-act'); el.removeAttribute('for'); el.removeAttribute('aria-live'); });
    [].slice.call(c.querySelectorAll('button, input, select, textarea, label')).forEach(function (b) {
      var s = document.createElement('span');
      s.className = 'as-btn' + (b.className ? ' ' + b.className : '');
      s.innerHTML = b.innerHTML;
      if (b.getAttribute('style')) s.setAttribute('style', b.getAttribute('style'));
      b.parentNode.replaceChild(s, b);
    });
    if (!isSheet) { c.className = 'app-frame'; return c; }
    var f = document.createElement('div');
    f.className = 'app-frame sheet-frame';
    f.appendChild(c);
    return f;
  }

  // 처음 안내의 실제 화면 미리보기: 찍어 둔 가방·가방 시트·시간표 3장을 크게 키워, 쪽마다 볼 곳(focus)만 잘린 창에 보여 옆으로 넘긴다
  // 화면 전체를 줄이면 글자가 6~7px 로 뭉개져서, 0.72 배로 키우고 높이 260px(남는 높이가 있으면 최대 420px) 창 가운데에 그 부분을 둔다
  var WELCOME_S = 0.72, WELCOME_H = 260, WELCOME_MIN_H = 110, WELCOME_MAX_H = 420;
  // 쪽마다 볼 곳: 가방 그림 · 가방 시트 칸(찍은 그림에는 id 가 없어 .grid 로 찾는다) · 시간표
  var WELCOME_FOCUS = ['.bag-stage', '#bs-pages, .grid', '.week'];
  // R-120 쪽마다 붙는 화면 이름 (pager 위 띠 칩): 가방 · 가방 챙기기(가방 시트) · 시간표
  var WELCOME_NAMES = ['가방', '가방 챙기기', '시간표'];
  function welcomeBandHTML(list, cur) {
    var h = '<div class="band welcome-band" data-band="welcome" role="tablist" aria-label="미리보기 화면">';
    list.forEach(function (it, i) {
      var on = i === cur;
      h += '<button class="group-title welcome-tab' + (on ? ' on' : '') + '" type="button" role="tab" data-act="pg" data-pg="welcome" data-n="' + i + '" aria-selected="' + on + '">' + esc(it.name) + '</button>';
    });
    return h + '</div>';
  }
  function renderWelcomeShots(shots, focus) {
    var root = $('welcome-shots');
    if (!root) return 0;
    focus = focus || WELCOME_FOCUS;
    shots = (shots || []).slice(0, 3);
    var list = [];
    shots.forEach(function (s, i) { if (s) list.push({ el: s, focus: focus[i] || '', name: WELCOME_NAMES[i] || ((i + 1) + '쪽') }); });
    if (!list.length) { root.innerHTML = ''; root.hidden = true; return 0; }
    root.hidden = false;
    // R-138 쪽마다 창 전체를 덮는 투명 버튼: 누르면 예시로 그 화면(가방·가방 챙기기·시간표)을 연다 (.shot 은 pointer-events none 그대로)
    var pages = list.map(function (it, i) {
      return { html: '<div class="shot-box" aria-hidden="true"><div class="shot"></div></div>' +
        '<button type="button" class="shot-hit" data-act="welcome-shot" data-n="' + i + '" aria-label="예시로 \'' + esc(it.name) + '\' 둘러보기"></button>' };
    });
    root.innerHTML = welcomeBandHTML(list, 0) + pagerHTML('welcome', pages, 0);
    var pgs = root.querySelectorAll('.pg'), boxes = root.querySelectorAll('.shot');
    for (var i = 0; i < boxes.length; i++) {
      boxes[i].appendChild(list[i].el);
      pgs[i].setAttribute('data-focus', list[i].focus);
    }
    fitWelcomeShots();
    return list.length;
  }
  // 찍은 화면(390×844, 줄이기 전) 안에서 요소의 왼쪽 위 자리: offsetTop/offsetLeft 를 .shot 까지 더한다
  function shotOffset(el, shot) {
    var x = 0, y = 0;
    while (el && el !== shot && shot.contains(el)) {
      x += el.offsetLeft; y += el.offsetTop;
      el = el.offsetParent;
    }
    return { x: x, y: y };
  }
  // 쪽마다 focus 요소의 가운데가 창 가운데 오게 .shot 을 옮긴다 (창 밖 빈 곳이 보이지 않게 끝에서는 멈춘다)
  function aimWelcomeShots(root, s) {
    var pgs = root.querySelectorAll('.pg');
    for (var i = 0; i < pgs.length; i++) {
      var box = pgs[i].querySelector('.shot-box'), shot = box && box.querySelector('.shot');
      if (!shot) continue;
      var sel = pgs[i].getAttribute('data-focus'), f = null;
      try { f = sel ? shot.querySelector(sel) : null; } catch (e) { f = null; }
      var bw = box.clientWidth, bh = box.clientHeight, tx = 0, ty = 0;
      if (f && f.offsetWidth > 0) {
        var o = shotOffset(f, shot);
        tx = bw / 2 - (o.x + f.offsetWidth / 2) * s;
        ty = bh / 2 - (o.y + f.offsetHeight / 2) * s;
        tx = Math.min(0, Math.max(bw - 390 * s, tx));
        ty = Math.min(0, Math.max(bh - 844 * s, ty));
      }
      shot.style.transform = 'translate(' + tx.toFixed(1) + 'px, ' + ty.toFixed(1) + 'px) scale(' + s + ')';
      // R-121 잘린 끝만 흐리게: 창이 화면 맨 위(ty === 0)·맨 아래(ty === 창높이 − 844·s)에 닿은 쪽은 잘린 것이 아니라서 흐리지 않는다
      var atTop = ty === 0 || ty > -0.5, atBottom = ty === bh - 844 * s || ty - (bh - 844 * s) < 0.5;
      box.classList.toggle('edge-top', atTop);
      box.classList.toggle('edge-bottom', atBottom);
    }
  }
  // 처음 안내 카드가 자랄 수 있는 가장 큰 높이: 카드의 max-height(92dvh)와 바탕(#ov-welcome)의 안쪽 높이 가운데 작은 것
  function welcomeSheetMax(sheet) {
    var cs = getComputedStyle(sheet), mh = parseFloat(cs.maxHeight);
    var dim = sheet.parentElement, lim = Infinity;
    if (dim) {
      var ds = getComputedStyle(dim);
      lim = dim.clientHeight - (parseFloat(ds.paddingTop) || 0) - (parseFloat(ds.paddingBottom) || 0);
    }
    if (!(mh > 0) || mh > lim) mh = lim;
    if (!(mh > 0) || !isFinite(mh)) mh = 0;
    // 좁은 화면에서는 style.css 가 카드를 화면 높이로 늘려 두므로(min-height) 그 높이가 더 크면 그것을 쓴다
    return Math.max(mh, sheet.clientHeight);
  }
  // 카드 안 내용이 실제로 차지하는 높이: 보이는 자식의 높이+바깥 여백과 카드 위아래 안쪽 여백을 더한다
  // (카드가 min-height 로 늘어나 있으면 scrollHeight 는 clientHeight 와 같아져 남는 높이를 알 수 없어서 직접 잰다)
  function welcomeContentH(sheet) {
    var cs = getComputedStyle(sheet), sum = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
    for (var c = sheet.firstElementChild; c; c = c.nextElementSibling) {
      var st = getComputedStyle(c);
      if (st.display === 'none' || st.position === 'absolute' || st.position === 'fixed') continue;
      sum += c.offsetHeight + (parseFloat(st.marginTop) || 0) + (parseFloat(st.marginBottom) || 0);
    }
    return Math.ceil(Math.max(sum, 0));
  }
  // 390×844 같은 화면에서 처음 안내가 스크롤 없이 화면을 채우게: 넘치면 창 높이를 줄이고(최소 WELCOME_MIN_H),
  // 남는 높이가 있으면(카드 내용 scrollHeight 가 카드가 될 수 있는 높이 clientHeight 보다 작으면) 그만큼 창을 키운다(최대 WELCOME_MAX_H).
  // --shot-s 는 0.7 아래로 줄이지 않는다. 창 높이가 바뀌면 볼 곳을 다시 맞춘다(aimWelcomeShots).
  function fitWelcomeShots() {
    var root = $('welcome-shots');
    if (!root || root.hidden) return;
    var sheet = root.closest('.sheet');
    var s = Math.max(0.7, WELCOME_S), h = WELCOME_H;
    root.style.setProperty('--shot-s', s);
    root.style.setProperty('--shot-h', h + 'px');
    if (sheet) {
      var over = sheet.scrollHeight - sheet.clientHeight;
      if (over > 0) {
        h = Math.max(WELCOME_MIN_H, Math.floor(WELCOME_H - over - 2));
        root.style.setProperty('--shot-h', h + 'px');
      } else {
        // 남는 높이 = 카드가 될 수 있는 높이 - 내용 높이 (scrollHeight 가 clientHeight 보다 작은 것과 같은 뜻)
        var room = Math.floor(welcomeSheetMax(sheet) - Math.min(sheet.scrollHeight, welcomeContentH(sheet)));
        if (room > 2) {
          h = Math.min(WELCOME_MAX_H, WELCOME_H + room - 2);
          root.style.setProperty('--shot-h', h + 'px');
          // 키운 뒤 글꼴·줄바꿈 차이로 넘치면 넘친 만큼 되돌린다
          var over2 = sheet.scrollHeight - sheet.clientHeight;
          if (over2 > 0) {
            h = Math.max(WELCOME_H, h - over2 - 2);
            root.style.setProperty('--shot-h', h + 'px');
          }
        }
      }
    }
    aimWelcomeShots(root, s);
  }

  // 그림 안에 보이는 첫 요소 (크기가 0 이거나 옆 쪽에 숨은 것은 건너뛴다)
  function firstShown(root, sel, br) {
    var list = root.querySelectorAll(sel);
    for (var i = 0; i < list.length; i++) {
      var r = list[i].getBoundingClientRect();
      var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      if (r.width > 0 && r.height > 0 && cx > br.left && cx < br.right && cy > br.top && cy < br.bottom) return r;
    }
    return null;
  }

  function renderHelpPage(i, shots, V) {
    var last = i >= HELP_PAGES.length;
    var page = HELP_PAGES[i];
    $('help-title').textContent = last ? '도움말 한 줄' : page.title;
    $('help-count').textContent = (i + 1) + ' / ' + HELP_N;
    $('help-prev').disabled = i === 0;
    $('help-next').textContent = i === HELP_N - 1 ? '닫기' : '다음';
    var body = $('help-body');
    if (last || !shots[i]) {
      body.innerHTML = '<div class="tips-page"><div id="help-tips" class="fill"></div>' +
        '<button class="btn wide" type="button" data-act="selftest-open">계산 점검</button></div>';
      var pages = DATA.TIPS.map(function (t) { return { html: '<div class="tip">' + esc(t) + '</div>' }; });
      $('help-tips').innerHTML = pagerHTML('tips', pages, V.pg.tips || 0);
      return;
    }
    body.innerHTML = '<div class="tour"><div class="shot-box" aria-hidden="true"><div class="shot"></div></div><ol class="notes"></ol></div>';
    var tour = body.firstChild, box = tour.firstChild, list = tour.lastChild;
    box.firstChild.appendChild(shots[i]);
    var br = box.getBoundingClientRect(), tr = tour.getBoundingClientRect();
    var n = 0, items = [];
    page.notes.forEach(function (p) {
      var r = firstShown(shots[i], p[0], br);
      if (!r) return;
      n++;
      var x = r.left + r.width / 2 - br.left, y = r.top + r.height / 2 - br.top;
      var d = document.createElement('span');
      d.className = 'hdot';
      d.textContent = n;
      d.style.left = x.toFixed(0) + 'px';
      d.style.top = y.toFixed(0) + 'px';
      box.appendChild(d);
      var li = document.createElement('li');
      li.className = 'note';
      li.innerHTML = '<span class="no" aria-hidden="true">' + n + '</span><span>' + esc(p[1]) + '</span>';
      list.appendChild(li);
      items.push({ el: li, y: y + br.top - tr.top });
    });
    // 말풍선을 그 점 높이에 맞추되 서로 겹치지 않게 (아래로 밀고, 넘치면 위로 당긴다)
    var bottom = 0, H = tour.clientHeight;
    items.forEach(function (it) {
      var h = it.el.offsetHeight;
      it.top = Math.max(it.y - h / 2, bottom + 4);
      bottom = it.top + h;
    });
    var limit = H;
    for (var j = items.length - 1; j >= 0; j--) {
      var hh = items[j].el.offsetHeight;
      if (items[j].top + hh > limit) items[j].top = Math.max(0, limit - hh);
      limit = items[j].top - 4;
    }
    items.forEach(function (it) { it.el.style.top = it.top.toFixed(0) + 'px'; });
  }
  // 날짜를 넘기면 새 날 카드·가방·수업 줄이 민 쪽에서 밀려 들어온다 (dir 1 = 다음 날 → 왼쪽으로, -1 = 앞 날 → 오른쪽으로)
  function slideDay(dir) {
    var root = $('bag-root');
    if (!root) return;
    var cls = dir > 0 ? 'slide-in-l' : 'slide-in-r';
    var els = root.querySelectorAll('.date-card, .bag-stage, .day-lines, :scope > .empty');
    Array.prototype.forEach.call(els, function (el) {
      el.classList.remove('slide-in-l', 'slide-in-r');
      void el.offsetWidth;   // 같은 칸에 다시 붙여도 처음부터 돈다
      el.classList.add(cls);
      el.addEventListener('animationend', function off() { el.classList.remove(cls); el.removeEventListener('animationend', off); });
    });
  }

  // 계산 점검 결과: 한 쪽에 10줄
  function renderSelfTest(res) {
    var ok = res.filter(function (r) { return r.ok; }).length;
    var pages = [];
    for (var s = 0; s < res.length; s += 10) {
      pages.push({ html: res.slice(s, s + 10).map(function (r) {
        return '<div class="st-line' + (r.ok ? '' : ' bad-line') + '">' + (r.ok ? '✓ ' : '✗ ') + esc(r.name) + ' = ' + esc(r.got) + (r.ok ? '' : ' (기대 ' + esc(r.want) + ')') + '</div>';
      }).join('') });
    }
    $('selftest-out').innerHTML = '<b>' + ok + ' / ' + res.length + ' 맞아요</b>' + pagerHTML('st', pages, 0);
  }

  // 가방 탭 배지: 남은 물건 수 n (0 이하면 숨긴다, 100 이상은 99+). 읽기 프로그램은 탭 이름으로 듣는다
  function setTabBadge(n) {
    var b = $('tab-badge');
    if (!b) return;
    n = Math.max(0, Math.floor(+n || 0));
    var tab = b.closest ? b.closest('.tab') : null;
    var txt = n > 99 ? '99+' : String(n);
    if (!n) {
      b.hidden = true;
      b.textContent = '';
      if (tab) tab.removeAttribute('aria-label');
      return;
    }
    if (b.hidden || b.textContent !== txt) {
      b.textContent = txt;
      b.hidden = false;
      if (!document.body.classList.contains('reduce')) {
        b.classList.add('pop');
        setTimeout(function () { b.classList.remove('pop'); }, 220);
      }
    }
    if (tab) tab.setAttribute('aria-label', '가방, 남은 물건 ' + n + '개');
  }

  // ---- 첫 둘러보기: 가방 화면의 네 곳(맨 위 카드 → .bag-stage → .day-lines → .bag-btns)을 차례로 밝힌다 ----
  // '예시로 둘러보기' 와 '시작하기'로 넣은 내 아이(기본 시간표로 채운 경우) 모두 처음 한 번 나온다 (app.js)
  // 첫 걸음: 막 넣은 아이면 처음 가방 카드(#first-bag), 아니면 날짜 카드(.date-card)
  var TOUR = [
    ['#first-bag, .date-card', '맨 위 카드에 어느 날 가방인지 보여요. 시간표만 맞으면 날마다 저절로 바뀌어요.'],
    ['.bag-stage', '챙긴 물건만큼 가방이 차올라요. 꽉 차면 내일 준비 끝!'],
    ['.day-lines', '그날 수업과 방과후, 데리러 갈 사람이 한 줄씩 보여요.'],
    ['.bag-btns', '여기서 가방을 챙기고, 알림장 준비물을 넣어요.']
  ];
  // n 걸음을 보인다. 그 걸음 요소가 화면에 없으면(예: 처음 설정 카드가 날짜 카드 자리를 대신함) 다음 걸음을 찾는다.
  // 보인 걸음 번호 + 1 을 돌려준다(부른 쪽이 V.tour 를 맞춘다). 밝힐 곳이 하나도 없으면 false (부른 쪽이 둘러보기를 끝낸다)
  function showTour(n) {
    var ov = $('tour'), hole = $('tour-hole'), box = $('tour-box');
    if (!ov || n < 0 || n >= TOUR.length) return false;
    var root = $('bag-root');
    var el = null, r = null;
    for (; n < TOUR.length; n++) {
      el = root ? root.querySelector(TOUR[n][0]) : null;   // 쉼표로 이은 선택자도 가방 화면 안에서만 찾는다
      r = el ? el.getBoundingClientRect() : null;
      if (r && r.width && r.height) break;
    }
    if (n >= TOUR.length) return false;
    var pad = 6, H = window.innerHeight || document.documentElement.clientHeight;
    ov.hidden = false;
    hole.style.left = Math.round(r.left - pad) + 'px';
    hole.style.top = Math.round(r.top - pad) + 'px';
    hole.style.width = Math.round(r.width + pad * 2) + 'px';
    hole.style.height = Math.round(r.height + pad * 2) + 'px';
    $('tour-step').textContent = (n + 1) + ' / ' + TOUR.length;
    $('tour-msg').textContent = TOUR[n][1];
    var last = n === TOUR.length - 1;
    $('tour-next').textContent = last ? '가방 챙기기' : '다음';
    // 말풍선: 밝힌 곳 아래에 자리가 있으면 아래, 없으면 위
    var bh = box.offsetHeight || 120, gap = 12;
    var top = r.bottom + pad + gap;
    if (top + bh > H - 8) top = r.top - pad - gap - bh;
    top = Math.max(8, Math.min(top, H - bh - 8));
    box.style.top = Math.round(top) + 'px';
    try { $('tour-next').focus(); } catch (e) { /* 포커스 못 해도 된다 */ }
    return n + 1;
  }
  function hideTour() { var ov = $('tour'); if (ov) ov.hidden = true; }
  function tourOpen() { var ov = $('tour'); return !!ov && !ov.hidden; }
  var TOUR_N = TOUR.length;

  return {
    showTour: showTour, hideTour: hideTour, tourOpen: tourOpen, TOUR_N: TOUR_N,
    showBsMenu: showBsMenu, bsMenuOpen: bsMenuOpen, stepBsMenu: stepBsMenu,
    $: $, esc: esc, stripFade: stripFade, fadeIn: fadeIn, setTabBadge: setTabBadge, packPic: packPic, packPicId: packPicId, renderPackPics: renderPackPics, MINI_PICS: MINI_PICS,transit: transit, show: show, placeTabInd: placeTabInd, openSheet: openSheet, closeSheet: closeSheet, openSheets: openSheets, isOpen: isOpen,
    toast: toast, hideToast: hideToast, fieldErr: fieldErr, clearErr: clearErr, flash: flash,
    setPage: setPage, welcomeDemo: welcomeDemo, renderWelcomeTry: renderWelcomeTry, tryProgress: tryProgress, TRY_PICS: TRY_PICS, setArt: setArt, setBagItems: setBagItems,renderKids: renderKids, renderKidAvatars: renderKidAvatars, renderKidGrades: renderKidGrades, renderKidBagColors: renderKidBagColors, kidAvaHTML: kidAvaHTML, avaCheer: avaCheer, renderBag: renderBag, renderBagSheet: renderBagSheet, renderKidOne: renderKidOne, setSpeak: setSpeak, showBagAdd: showBagAdd, pageOfCell: pageOfCell, fullestBagPage: fullestBagPage, updateBag: updateBag, updateOut: updateOut, cellByName: cellByName, nextBagPage: nextBagPage, focusBagPage: focusBagPage, sinkCell: sinkCell,
    fly: fly, stamp: stamp, showBubble: showBubble, toggleBubbleMore: toggleBubbleMore, showPlaceEdit: showPlaceEdit, showPicEdit: showPicEdit, showHoldTip: showHoldTip, hideBubble: hideBubble, bubbleOpen: bubbleOpen, renderDone: renderDone, stickSticker: stickSticker, confetti: confetti, renderCal: renderCal, renderUpcoming: renderUpcoming, renderWeekBag: renderWeekBag,
    renderWeek: renderWeek, renderDay: renderDay, renderEdit: renderEdit, setEditOff: setEditOff, renderCellSheet: renderCellSheet, renderCopyRow: renderCopyRow, renderKidAfter: renderKidAfter, renderKidNote: renderKidNote, renderTplPreview: renderTplPreview, renderTplPick: renderTplPick, tplPreviewWeek: tplPreviewWeek, shortName: shortName,
    renderPacks: renderPacks, renderPackItems: renderPackItems, renderDaily: renderDaily, renderNoteItems: renderNoteItems, renderSupplies: renderSupplies,
    renderEvents: renderEvents, renderKidPick: renderKidPick, renderMore: renderMore, renderLook: renderLook, renderTimes: renderTimes, renderKidsSheet: renderKidsSheet, renderGuards: renderGuards, renderHomeWho: renderHomeWho, renderDays: renderDays,
    renderTeachItems: renderTeachItems, renderTeachOut: renderTeachOut, renderFamily: renderFamily, makeShot: makeShot, renderWelcomeShots: renderWelcomeShots, fitWelcomeShots: fitWelcomeShots, renderHelpPage: renderHelpPage, HELP_N: HELP_N, renderSelfTest: renderSelfTest, slideDay: slideDay
  };
})();
