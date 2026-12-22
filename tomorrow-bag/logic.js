/* 내일 가방 — 날짜 계산, 가방 목록 만들기, 물건 그림 찾기, 칭찬 스티커, 계산 점검 */
var Logic = (function () {
  // ---- 날짜 (모두 기기 현지 날짜, 'YYYY-MM-DD') ----
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function toKey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function fromKey(k) {
    var p = k.split('-');
    return new Date(+p[0], +p[1] - 1, +p[2], 12, 0, 0); // 정오로 잡아 서머타임·자정 넘김에 흔들리지 않게
  }
  // new Date(y, m, d + n) 이 월말·윤년을 넘겨 준다
  function addDays(k, n) {
    var d = fromKey(k);
    return toKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12, 0, 0));
  }
  function dow(k) { return fromKey(k).getDay(); }
  function validKey(k) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(k)) return false;
    return toKey(fromKey(k)) === k; // 2월 30일 같은 없는 날은 다른 날로 바뀌어 걸러진다
  }

  // R-89 격주 규칙: every 2 이면 from 이 든 주의 월요일과 k 가 든 주의 월요일 사이 주 수가 짝수일 때만 true.
  // every 가 없거나 1 이면(또는 from 이 틀리면) 매주 → true. 요일(r.dow)과 켜짐(r.on)은 부르는 쪽이 본다
  function weekMon(k) { return addDays(k, -((dow(k) + 6) % 7)); }
  function ruleOn(rule, k) {
    if (!rule || rule.every !== 2) return true;
    if (!validKey(k) || typeof rule.from !== 'string' || !validKey(rule.from)) return true;
    var a = fromKey(weekMon(rule.from)).getTime(), b = fromKey(weekMon(k)).getTime();
    var weeks = Math.round((b - a) / (7 * 86400000));
    return weeks % 2 === 0;   // -2 % 2 === -0 도 0 과 같다 (from 앞 주도 같은 줄기로 센다)
  }

  function isSchoolDay(k, holidays) {
    var w = dow(k);
    if (w === 0 || w === 6) return false;
    return (holidays || []).indexOf(k) < 0;
  }

  // 쉬는 날을 한 번에 넣을 수 있는 가장 긴 기간(일, 시작·끝 포함)
  var HOLIDAY_MAX_DAYS = 120;
  // 시작~끝(둘 다 포함) 사이 날 수. 끝이 앞이면 0
  function spanDays(from, to) {
    if (to < from) return 0;
    var n = 1, c = from;
    while (c < to && n <= 400) { c = addDays(c, 1); n++; }
    return n;
  }
  // 시작~끝(둘 다 포함) 사이 주말이 아닌 날 배열. 끝이 시작보다 앞이면 []. 끝을 비우면 시작 하루만
  function holidayRange(from, to) {
    if (!to) to = from;
    if (!validKey(from) || !validKey(to) || to < from) return [];
    var out = [];
    for (var c = from, i = 0; c <= to && i < 400; c = addDays(c, 1), i++) {
      var w = dow(c);
      if (w !== 0 && w !== 6) out.push(c);
    }
    return out;
  }
  // 쉬는 날 칩 묶기: 이어진 날(사이에 주말만 있는 날)을 한 묶음으로. 정렬된 배열 → [[날,…],…]
  function holidayGroups(list) {
    var ks = (list || []).slice().sort(), out = [], cur = null;
    ks.forEach(function (k) {
      if (cur && nextSchoolDay(cur[cur.length - 1], []) === k) cur.push(k);
      else { cur = [k]; out.push(cur); }
    });
    return out;
  }

  // k 다음의 학교 가는 날 (k 는 빼고), 방학처럼 쉬는 날이 길어도(최대 120일) 200일 안에서 찾는다
  function nextSchoolDay(k, holidays) {
    var c = k;
    for (var i = 0; i < 200; i++) {
      c = addDays(c, 1);
      if (isSchoolDay(c, holidays)) return c;
    }
    return addDays(k, 1);
  }
  function prevSchoolDay(k, holidays) {
    var c = k;
    for (var i = 0; i < 200; i++) {
      c = addDays(c, -1);
      if (isSchoolDay(c, holidays)) return c;
    }
    return addDays(k, -1);
  }

  // R-101 학기별 시간표: kid.weeks = [{ from: 'YYYY-MM-DD', week: {1..5:{p,after}} }] 가운데
  // from <= k 인 항목 중 from 이 가장 늦은 것의 week. 없으면(또는 weeks 가 없으면) kid.week
  function weekFor(kid, k) {
    if (!kid) return null;
    var best = null;
    if (Array.isArray(kid.weeks) && typeof k === 'string') {
      kid.weeks.forEach(function (e) {
        if (!e || typeof e.from !== 'string' || !validKey(e.from) || !e.week || typeof e.week !== 'object') return;
        if (e.from <= k && (!best || e.from > best.from)) best = e;
      });
    }
    return best ? best.week : kid.week;
  }
  // R-104 시간표 탭에서 보고 고치는 시간표: from 이 kid.weeks 의 시작 날이면 그 week, 아니면(''·없는 날) kid.week
  function termWeek(kid, from) {
    if (!kid) return null;
    if (from && Array.isArray(kid.weeks)) {
      for (var i = 0; i < kid.weeks.length; i++) {
        var e = kid.weeks[i];
        if (e && e.from === from && e.week && typeof e.week === 'object') return e.week;
      }
    }
    return kid.week;
  }
  // k 뒤(빼고)에 바뀔 시간표의 시작 날 (가장 가까운 것). 없으면 ''
  function nextWeekFrom(kid, k) {
    var out = '';
    if (kid && Array.isArray(kid.weeks)) kid.weeks.forEach(function (e) {
      if (e && typeof e.from === 'string' && validKey(e.from) && e.from > k && (!out || e.from < out)) out = e.from;
    });
    return out;
  }

  // R-98 가방을 챙기는 날: 학교 가는 날이면 true. 평일인데 쉬는 날(방학·재량휴업일)이면
  // 그 요일 방과후(weekFor(kid,k)[요일].after) 가운데 onBreak 가 true 인 것이 있을 때 true. 주말은 false
  function isBagDay(state, kid, k) {
    var hs = (state && state.settings && state.settings.holidays) || [];
    if (isSchoolDay(k, hs)) return true;
    var w = dow(k);
    var wk = weekFor(kid, k);
    if (w < 1 || w > 5 || !wk || !wk[w]) return false;
    return (wk[w].after || []).some(function (a) { return a && a.onBreak === true; });
  }
  // k 다음(빼고)·앞의 가방 챙기는 날. state·kid 가 없으면 학교 가는 날과 같다
  function nextBagDay(state, kid, k) {
    var hs = (state && state.settings && state.settings.holidays) || [];
    if (!state || !kid) return nextSchoolDay(k, hs);
    var c = k;
    for (var i = 0; i < 200; i++) {
      c = addDays(c, 1);
      if (isBagDay(state, kid, c)) return c;
    }
    return nextSchoolDay(k, hs);
  }
  function prevBagDay(state, kid, k) {
    var hs = (state && state.settings && state.settings.holidays) || [];
    if (!state || !kid) return prevSchoolDay(k, hs);
    var c = k;
    for (var i = 0; i < 200; i++) {
      c = addDays(c, -1);
      if (isBagDay(state, kid, c)) return c;
    }
    return prevSchoolDay(k, hs);
  }

  // 지금 챙길 가방의 날짜: 학교 가는 날 바뀌는 시각 전이면 오늘, 아니면 다음 학교 가는 날
  // R-98 state·kid 를 주면 쉬는 날에도 가는 방과후가 있는 날(isBagDay)까지 가방 날로 본다
  function bagDate(now, settings, state, kid) {
    var today = toKey(now);
    var hs = settings.holidays || [];
    if (state && kid) {
      if (isBagDay(state, kid, today) && now.getHours() < settings.switchHour) return today;
      return nextBagDay(state, kid, today);
    }
    if (isSchoolDay(today, hs) && now.getHours() < settings.switchHour) return today;
    return nextSchoolDay(today, hs);
  }

  function label(k) {
    var d = fromKey(k);
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + DATA.DOW[d.getDay()] + '요일';
  }
  function shortLabel(k) {
    var d = fromKey(k);
    return (d.getMonth() + 1) + '/' + d.getDate() + '(' + DATA.DOW[d.getDay()] + ')';
  }
  // 오늘과의 거리로 '오늘·내일·모레·n일 뒤'
  function relLabel(k, todayKey) {
    var diff = Math.round((fromKey(k) - fromKey(todayKey)) / 86400000);
    if (diff === 0) return '오늘';
    if (diff === 1) return '내일';
    if (diff === 2) return '모레';
    if (diff > 2) return diff + '일 뒤';
    if (diff === -1) return '어제';
    return (-diff) + '일 전';
  }
  // '11월 2일(월)' — 가족에게 보낼 한 줄, 가방 시트 제목
  function dayLabel(k) {
    var d = fromKey(k);
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일(' + DATA.DOW[d.getDay()] + ')';
  }
  // '11/2' — 칭찬 스티커 위 날짜
  function shortDay(k) {
    var d = fromKey(k);
    return (d.getMonth() + 1) + '/' + d.getDate();
  }
  // 받침이 있는 한글 이름이면 '이'를 붙여 부르는 이름으로 (하윤 → 하윤이, 서아 → 서아)
  function nameI(name) {
    var s = String(name || '');
    var c = s.charCodeAt(s.length - 1);
    if (c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 !== 0) return s + '이';
    return s;
  }

  // ---- 물건 그림: 이름에 든 말로 가장 비슷한 그림을 찾는다. 없으면 가방 그림 ----
  function iconFor(name) {
    var n = norm(name).toLowerCase();
    var best = null, score = 0;
    DATA.ICONS.forEach(function (ic) {
      ic.w.forEach(function (w) {
        // 한 글자 말(자·풀·책·띠·물·공·옷·통)은 낱말 하나로 있을 때만 맞는다 (모자·연필 두 자루에 '자'가 붙지 않게)
        var ok = w.length > 1 ? n.indexOf(w) >= 0 :
          (n === w || n.indexOf(w + ' ') === 0 || n.slice(-(w.length + 1)) === ' ' + w || n.indexOf(' ' + w + ' ') >= 0);
        if (ok && w.length > score) { score = w.length; best = ic; }
      });
    });
    if (best) return best;
    for (var i = 0; i < DATA.ICONS.length; i++) if (DATA.ICONS[i].id === 'bag') return DATA.ICONS[i];
    return DATA.ICONS[DATA.ICONS.length - 1];
  }
  // R-112 물건 칸 그림 직접 고르기: state.itemPics 의 키(norm·소문자, 수량 뗀 이름)
  function picKey(name) {
    return norm(splitQty(name).base || name).toLowerCase();
  }
  function isIconId(id) {
    for (var i = 0; i < DATA.ICONS.length; i++) if (DATA.ICONS[i].id === id) return true;
    return false;
  }
  // 그 물건 칸에 그릴 그림 id: 부모가 고른 그림(itemPics)이 있으면 그것, 없으면 이름으로 찾은 그림
  function picFor(state, name) {
    var ps = state && state.itemPics, key = picKey(name);
    if (ps && typeof ps === 'object' && Object.prototype.hasOwnProperty.call(ps, key) && isIconId(ps[key])) return ps[key];
    return iconFor(norm(name)).id;
  }

  // ---- 칭찬 스티커: 날짜마다 정해진 하나 (12가지) ----
  function stickerFor(k) {
    var p = String(k).split('-');
    return ((+p[0]) * 7 + (+p[1]) * 31 + (+p[2]) * 5) % 12;
  }
  // R-92 스티커로 세는 날: 다 챙겼고 어른 확인을 기다리는 중(pending)이 아닌 기록 줄
  function stickerDay(h) {
    return !!h && h.total > 0 && h.done === h.total && h.pending !== true;
  }
  // 그 달(YYYY-MM)에 가방을 다 챙긴 날 수 = 가방 달력의 스티커 수 (어른 확인 대기 날은 세지 않는다)
  function monthStickers(history, kidId, ym) {
    var seen = {};
    (history || []).forEach(function (h) {
      if (h.kid === kidId && String(h.date).slice(0, 7) === ym && stickerDay(h)) seen[h.date] = true;
    });
    return Object.keys(seen).length;
  }
  // 기록 한 줄의 고른 스티커 번호(h.stk)가 쓸 수 있는 값인지: 0~11 정수
  function validStk(v) {
    return typeof v === 'number' && v % 1 === 0 && v >= 0 && v <= 11;
  }
  // R-86 그날 붙는 스티커: 아이가 고른 것(h.stk)이 있으면 그것, 없으면 날짜로 정해진 것(stickerFor)
  function stickerOf(history, kidId, k) {
    var hs = history || [];
    for (var i = 0; i < hs.length; i++) {
      var h = hs[i];
      if (h && h.kid === kidId && h.date === k && validStk(h.stk)) return h.stk;
    }
    return stickerFor(k);
  }
  // 스티커 모음판: 그 아이가 다 챙긴 날(같은 날은 한 번)을 스티커 12가지별로 센다 → 길이 12 배열 (고른 스티커가 있으면 그 번호로)
  function stickerBook(history, kidId) {
    var out = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], seen = {};
    (history || []).forEach(function (h) {
      if (h.kid !== kidId || !stickerDay(h) || seen[h.date]) return;   // R-92 어른 확인 대기 날은 세지 않는다
      seen[h.date] = true;
      out[validStk(h.stk) ? h.stk : stickerFor(h.date)]++;
    });
    return out;
  }
  // R-86 다 챙기면 고를 스티커 셋: 날짜로 정한 서로 다른 번호 3개(같은 날은 같은 결과).
  // 첫째는 늘 그날 정해진 스티커(stickerFor). 그날 기록은 빼고 센 모음판에서 그 아이가 아직 0장인 번호가 셋 안에 없으면
  // 셋째를 날짜 차례에서 가장 먼저 오는 0장 번호로 바꾼다(다 모았으면 그대로)
  function stickerChoices(history, kidId, k) {
    var p = String(k).split('-');
    var seed = (+p[0]) * 13 + (+p[1]) * 37 + (+p[2]) * 11;
    if (!isFinite(seed)) seed = 0;
    var start = stickerFor(k), steps = [1, 5, 7, 11], step = steps[Math.abs(seed) % 4];   // 12 와 서로소라 12칸을 한 번씩 돈다
    var order = [];
    for (var i = 0; i < 12; i++) order.push(((start + i * step) % 12 + 12) % 12);
    var out = order.slice(0, 3);
    var book = stickerBook((history || []).filter(function (h) { return h && h.date !== k; }), kidId);
    var hasNew = out.some(function (n) { return !book[n]; });
    if (!hasNew) {
      for (var j = 3; j < 12; j++) if (!book[order[j]]) { out[2] = order[j]; break; }
    }
    return out;
  }
  // 스티커 모아 받는 약속 상: goal = { n: 약속 수(0이면 약속 없음), prize: 상 이름, since: 약속을 정한 날 YYYY-MM-DD(없으면 처음부터) }
  // since 날부터 그 아이가 다 챙긴 날(같은 날은 한 번)을 센다 → { n, got(n을 넘지 않음), all, left, pct(0~100 정수), done }
  function goalProgress(history, kidId, goal) {
    var n = goal && goal.n > 0 ? Math.floor(goal.n) : 0;
    var since = goal && /^\d{4}-\d{2}-\d{2}$/.test(goal.since) ? goal.since : '';
    var seen = {}, all = 0;
    (history || []).forEach(function (h) {
      if (h.kid !== kidId || !stickerDay(h) || seen[h.date]) return;   // R-92 어른 확인 대기 날은 세지 않는다
      if (since && String(h.date) < since) return;
      seen[h.date] = true;
      all++;
    });
    var got = n ? Math.min(all, n) : 0;
    return { n: n, got: got, all: all, left: n ? n - got : 0, pct: n ? Math.round(got * 100 / n) : 0, done: n > 0 && all >= n };
  }
  // 연속으로 다 챙긴 학교 가는 날 수: todayKey 를 아직 다 챙기지 않았으면 그 앞 학교 가는 날부터 거슬러 센다
  // 주말·쉬는 날은 prevSchoolDay 가 건너뛰므로 끊지 않는다
  function streak(history, kidId, todayKey, holidays) {
    var full = {};
    (history || []).forEach(function (h) {
      if (h.kid === kidId && stickerDay(h)) full[h.date] = true;   // R-92 어른 확인 대기 날은 세지 않는다
    });
    var k = full[todayKey] ? todayKey : prevSchoolDay(todayKey, holidays), n = 0;
    while (full[k] && n < 1000) { n++; k = prevSchoolDay(k, holidays); }
    return n;
  }

  // ---- 가방 목록 ----
  var GROUPS = ['note', 'rule', 'class', 'after', 'daily'];
  var GROUP_NAME = { note: '알림장 준비물', rule: '요일마다', class: '수업', after: '방과후', daily: '매일' };

  function norm(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }

  // 수량 떼기 (R-80): 끝의 'n개·n장·n자루·n권·n켤레' 또는 '한·두·세·네 자루/개/장' → { base, qty }. 수량이 없으면 qty 1
  // '휴지 심 2개' → { base: '휴지 심', qty: 2 }, '연필 두 자루' → { base: '연필', qty: 2 }
  var QTY_WORD = { '한': 1, '두': 2, '세': 3, '네': 4 };
  function splitQty(name) {
    var n = norm(name);
    var m = /^(.*\S)\s*(\d{1,3})\s*(개|장|자루|권|켤레)$/.exec(n);
    if (m && +m[2] > 0) return { base: norm(m[1]), qty: +m[2] };
    m = /^(.*\S)\s+(한|두|세|네)\s*(자루|개|장)$/.exec(n);
    if (m) return { base: norm(m[1]), qty: QTY_WORD[m[2]] };
    return { base: n, qty: 1 };
  }

  function findPack(packs, id) {
    for (var i = 0; i < packs.length; i++) if (packs[i].id === id) return packs[i];
    return null;
  }

  // 차별점의 중심: 시간표(교시·방과후) + 요일 규칙 + 알림장 + 매일 물건을 한 목록으로 합치고, 물건마다 왜 필요한지(출처)를 모은다
  function buildBag(state, kid, k) {
    var map = {};
    var order = [];
    // icon: 처음 나온 출처의 그림 (꾸러미면 pk.icon, 알림장 📝, 요일 규칙 📅, 매일 🎒)
    // pic: 물건 이름으로 찾은 물건 그림 id (가방 시트 칸에 그린다)
    // 수량이 붙은 이름은 수량을 떼어 같은 물건과 한 칸으로 합치고, it.qty 에 가장 큰 수를 담는다 (R-80)
    // R-128 sub: 이 출처가 보조가방 꾸러미(pk.sub === true)인지. 물건의 it.sub 는 출처가 모두 보조가방일 때만 true
    function add(name, src, group, icon, sub) {
      var sq = splitQty(name), n = sq.base;
      if (!n) return;
      var key = norm(n).toLowerCase();
      var it = map[key];
      if (it) it.sub = it.sub && sub === true;
      if (!it) {
        it = { name: n, qty: sq.qty, sources: [], group: group, icon: icon || '🎒', pic: iconFor(norm(name)).id, sub: sub === true };
        // R-112 부모가 고른 그림이 있으면 그 id
        var ip = state.itemPics;
        if (ip && typeof ip === 'object' && ip[key] && isIconId(ip[key])) it.pic = ip[key];
        map[key] = it;
        order.push(it);
      }
      if (sq.qty > it.qty) it.qty = sq.qty;
      if (it.sources.indexOf(src) < 0) it.sources.push(src);
      if (GROUPS.indexOf(group) < GROUPS.indexOf(it.group)) it.group = group;
    }
    var w = dow(k);
    var wk = weekFor(kid, k);   // R-101 그날 쓰는 학기 시간표
    var day = (w >= 1 && w <= 5 && wk) ? (wk[w] || null) : null;
    // R-98 쉬는 날인데 쉬는 날에도 가는 방과후가 있으면: 교시 과목·요일 규칙은 빼고 그 방과후·매일 물건(과 그날 알림장)만 담는다
    var school = isSchoolDay(k, (state.settings && state.settings.holidays) || []);
    var brk = !school && isBagDay(state, kid, k);
    var periods = [];
    var pickups = [];
    var changedP = [];   // 이날만 바꾼 교시 자리 (0 부터)
    // 이날만 바꾼 것을 시간표보다 먼저 본다: p 는 교시번호(1 부터) → 꾸러미 id 또는 null(빈 칸), after 는 방과후 id → {who, off}
    var edit = (state.dayEdits && kid && state.dayEdits[checkKey(kid.id, k)]) || {};
    var editP = edit.p || {}, editAfter = edit.after || {};

    // R-134 기한 알림장(n.until): n.date <= k <= n.until 인 날마다 넣는다. '냈어요' 한 물건(state.delivered['아이|알림장 id'])은 뺀다.
    // 출처 글은 '알림장 · (제목 ·) 금요일까지' 꼴, 물건의 it.dues 에 그 알림장 id 를 모아 말풍선 '냈어요' 버튼에 쓴다
    var dv = (state.delivered && typeof state.delivered === 'object' && !Array.isArray(state.delivered)) ? state.delivered : {};
    (state.notes || []).forEach(function (n) {
      if (!n || n.kid !== kid.id || !Array.isArray(n.items)) return;
      var due = typeof n.until === 'string' && validKey(n.until) && n.until >= n.date;
      var last = due ? n.until : n.date;
      if (!(n.date <= k && k <= last)) return;
      var gone = (due && n.id && Array.isArray(dv[kid.id + '|' + n.id])) ? dv[kid.id + '|' + n.id].map(function (x) { return norm(splitQty(String(x)).base).toLowerCase(); }) : [];
      var src = '알림장' + (n.title ? ' · ' + n.title : '') + (due ? ' · ' + untilLabel(n.until, k) : '');
      n.items.forEach(function (x) {
        var key = norm(splitQty(x).base).toLowerCase();
        if (gone.indexOf(key) >= 0) return;
        add(x, src, 'note', '📝');
        var it = map[key];
        if (due && n.id && it) { if (!it.dues) it.dues = []; if (it.dues.indexOf(n.id) < 0) it.dues.push(n.id); }
      });
    });
    // 아이마다 따로 둔 매일·요일 목록이 있으면 그것을, 없으면 모든 아이 공용(state.daily·state.rules)을 쓴다
    var rules = (kid && Array.isArray(kid.rules)) ? kid.rules : (state.rules || []);
    var daily = (kid && Array.isArray(kid.daily)) ? kid.daily : (state.daily || []);
    // kind 'home'(하교 때 집에 가져올 것)은 아침 가방에 넣지 않는다 → homeItems 가 모은다
    if (!brk) rules.forEach(function (r) {
      if (r && r.on && r.dow === w && ruleOn(r, k) && r.kind !== 'home') add(r.item, (r.every === 2 ? '격주 ' : '') + DATA.DOW[w] + '요일', 'rule', '📅');
    });
    if (day) {
      if (!brk) day.p.forEach(function (pid, i) {
        var over = Object.prototype.hasOwnProperty.call(editP, i + 1);
        var id = over ? editP[i + 1] : pid;
        if (over && (id || null) !== (pid || null)) changedP.push(i);
        var pk = id ? findPack(state.packs, id) : null;
        periods.push(pk ? pk.name : '');
        if (pk) pk.items.forEach(function (x) { add(x, (i + 1) + '교시 ' + pk.name, 'class', pk.icon, pk.sub === true); });
      });
      day.after.slice().sort(function (a, b) { return (a.time || '').localeCompare(b.time || ''); }).forEach(function (a) {
        if (brk && !(a && a.onBreak === true)) return;   // R-98 쉬는 날에는 쉬는 날에도 가는 방과후만
        var pk = findPack(state.packs, a.packId);
        if (!pk) return;
        var ae = editAfter[a.id] || {};
        var base = a.who || '';
        var who = typeof ae.who === 'string' ? ae.who : base;
        var off = !!ae.off;
        // 이날 쉬는 방과후는 물건을 넣지 않고, 쉰다고 보여 주려고 pickups 에만 남긴다
        if (!off) pk.items.forEach(function (x) { add(x, '방과후 ' + pk.name, 'after', pk.icon, pk.sub === true); });
        var pu = { id: pk.id, aid: a.id, time: a.time || '', name: pk.name, icon: pk.icon, pic: pk.pic, who: who };
        if (off) pu.off = true;
        if (off || who !== base) pu.changed = true;
        pickups.push(pu);
      });
    }
    daily.forEach(function (x) { add(x, '매일', 'daily', '🎒'); });

    // 가방 시트에서 '내일은 빼기' 한 물건은 그날 가방에서만 뺀다
    var skip = (state.skips && kid && state.skips[checkKey(kid.id, k)]) || [];
    if (skip.length) order = order.filter(function (it) { return skip.indexOf(it.name) < 0; });
    // 늘 학교에 두는 물건은 모든 날에 뺀다. 알림장·선생님 링크로 온 것은 그날 가져가야 하니 남긴다
    order = order.filter(function (it) { return it.group === 'note' || !isStay(state, it.name); });
    order.sort(function (a, b) { return GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group); });
    order.forEach(function (it) {
      it.morning = isMorning(state, it.name);   // 가방 시트에서 '아침' 쪽으로 모은다
      it.wear = isWear(state, it.name);         // 입고 갈 것: 가방 시트에서 '입고 가요' 쪽으로 모은다
      it.stay = isStay(state, it.name);         // 알림장으로 남은 물건이면 말풍선에서 되돌릴 수 있게
      it.always = isAlways(state, it.name);     // R-140 늘 가방에 있는 물건: 누르지 않아도 챙긴 것으로 센다
    });
    return { date: k, items: order, periods: periods, changedP: changedP, pickups: pickups, school: school, breakDay: brk };
  }

  function checkKey(kidId, k) { return kidId + '|' + k; }
  // R-134 기한 알림장 출처 글: 그 주 안(6일 안)이면 '금요일까지', 더 멀면 '11/20까지'
  function untilLabel(until, k) {
    var diff = Math.round((fromKey(until) - fromKey(k)) / 86400000);
    if (diff <= 0) return '오늘까지';
    if (diff <= 6) return DATA.DOW[dow(until)] + '요일까지';
    var d = fromKey(until);
    return (d.getMonth() + 1) + '/' + d.getDate() + '까지';
  }

  // R-110 가방 칸의 '꾸러미에서 빼기': 그날 buildBag 에서 그 물건의 sources('n교시 이름'·'방과후 이름')에 든 꾸러미 가운데
  // kind 가 subj/acad 이고 items 에 그 물건(Logic.norm·소문자, 수량 뗀 이름)이 있는 것 → 꾸러미 배열. 수업·방과후 물건이 아니면 []
  function sameItem(x, key) {
    var n = norm(x).toLowerCase();
    return n === key || splitQty(x).base.toLowerCase() === key;
  }
  function itemPacks(state, kid, k, name) {
    var it = buildBag(state, kid, k).items.filter(function (x) { return x.name === name; })[0];
    if (!it || (it.group !== 'class' && it.group !== 'after')) return [];
    var key = norm(name).toLowerCase(), used = [];
    it.sources.forEach(function (src) {
      var m = /^(?:\d+교시|방과후) (.+)$/.exec(src);
      if (m && used.indexOf(m[1]) < 0) used.push(m[1]);
    });
    return (state.packs || []).filter(function (p) {
      return p && (p.kind === 'subj' || p.kind === 'acad') && used.indexOf(p.name) >= 0 &&
        (p.items || []).some(function (x) { return sameItem(x, key); });
    });
  }
  // 그 꾸러미들의 items 에서 같은 이름을 지운다 → 지운 개수
  function packItemOut(packs, name) {
    var key = norm(name).toLowerCase(), n = 0;
    (packs || []).forEach(function (p) {
      var before = p.items.length;
      p.items = p.items.filter(function (x) { return !sameItem(x, key); });
      n += before - p.items.length;
    });
    return n;
  }

  // R-113 하교 시각과 하교 데리러 갈 사람: 그날 buildBag 의 periods 가운데 마지막으로 채운 교시 i 의
  // periodTimes(state.settings)[i][1] 이 time, weekFor(kid,k)[요일].home.who 가 who → { time, who }.
  // 수업이 없거나(채운 교시 없음) 쉬는 날(주말·방학, 쉬는 날 방과후 가방 포함)이면 null
  var HOME_NAME = '하교';
  function dismissal(state, kid, k) {
    if (!state || !kid || typeof k !== 'string' || !validKey(k)) return null;
    var w = dow(k);
    if (w < 1 || w > 5) return null;
    var bag = buildBag(state, kid, k);
    if (!bag.school || bag.breakDay) return null;
    var last = -1;
    bag.periods.forEach(function (p, i) { if (p) last = i; });
    if (last < 0) return null;
    var times = periodTimes(state.settings);
    var t = times[last] && times[last][1];
    if (typeof t !== 'string' || toMin(t) < 0) return null;
    var wk = weekFor(kid, k);
    var h = wk && wk[w] && wk[w].home;
    var who = (h && typeof h === 'object' && typeof h.who === 'string') ? h.who : '';
    return { time: t, who: who };
  }

  // 이번 주 누가 데리러 가나: fromKey 부터(학교 가는 날이 아니면 다음 학교 가는 날부터) 학교 가는 날 5일 동안
  // 모든 아이의 buildBag(...).pickups 가운데 쉬지 않는 것을 사람별로 모은다 → { 사람이름: [{date, time, kid, name}] }
  // who 가 '' 이면 '정하지 않음' 키. buildBag 이 dayEdits 를 보므로 이날만 바꾼 사람도 그대로 반영된다
  var NO_WHO = '정하지 않음';
  function pickupWeek(state, fromKey) {
    var hs = (state.settings && state.settings.holidays) || [];
    var k = isSchoolDay(fromKey, hs) ? fromKey : nextSchoolDay(fromKey, hs);
    var out = {};
    for (var i = 0; i < 5; i++) {
      (state.kids || []).forEach(function (kid) {
        buildBag(state, kid, k).pickups.forEach(function (p) {
          if (p.off) return;
          var who = p.who || NO_WHO;
          (out[who] = out[who] || []).push({ date: k, time: p.time, kid: kid.name, name: p.name });
        });
        // R-113 하교: 데리러 갈 사람을 정한 날만 센다 (혼자 오는 날까지 '정하지 않음'에 쌓지 않게)
        var dm = dismissal(state, kid, k);
        if (dm && dm.who) (out[dm.who] = out[dm.who] || []).push({ date: k, time: dm.time, kid: kid.name, name: HOME_NAME });
      });
      k = nextSchoolDay(k, hs);
    }
    Object.keys(out).forEach(function (w) {
      out[w].sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.time || '').localeCompare(b.time || ''); });
    });
    return out;
  }
  // 데리러 갈 사람 겹침: 날짜 k 에 모든 아이의 buildBag(...).pickups 가운데 쉬지 않고 사람이 정해진 것을
  // 사람별로 시각순으로 놓고, 바로 앞 것과 40분 안(차이 ≤ 40분)이면 한 묶음으로 잇는다. 둘 이상 묶인 것만 돌려준다
  // → [{ who, items: [{kid, time, name}] }]  (시각이 없는 방과후는 비교하지 않는다)
  var CLASH_MIN = 40;
  function pickupConflicts(state, k) {
    var by = {};
    (state.kids || []).forEach(function (kid) {
      if (!isBagDay(state, kid, k)) return;   // R-98 그 아이가 가방을 챙기지 않는 날(쉬는 날)은 세지 않는다
      buildBag(state, kid, k).pickups.forEach(function (p) {
        if (p.off || !p.who || toMin(p.time) < 0) return;
        (by[p.who] = by[p.who] || []).push({ kid: kid.name, time: p.time, name: p.name });
      });
      // R-113 하교 데리러 가기도 같은 사람의 다른 곳과 40분 안이면 겹침
      var dm = dismissal(state, kid, k);
      if (dm && dm.who) (by[dm.who] = by[dm.who] || []).push({ kid: kid.name, time: dm.time, name: HOME_NAME });
    });
    var out = [];
    Object.keys(by).forEach(function (who) {
      var list = by[who].sort(function (a, b) { return toMin(a.time) - toMin(b.time); });
      var grp = [list[0]];
      for (var i = 1; i <= list.length; i++) {
        if (i < list.length && toMin(list[i].time) - toMin(list[i - 1].time) <= CLASH_MIN) { grp.push(list[i]); continue; }
        if (grp.length >= 2) out.push({ who: who, items: grp });
        if (i < list.length) grp = [list[i]];
      }
    });
    out.sort(function (a, b) { return toMin(a.items[0].time) - toMin(b.items[0].time); });
    return out;
  }

  // 칩 한 칸 글: '11/16(월) 14:30 하윤 태권도'
  function pickupLine(p) { return shortLabel(p.date) + ' ' + (p.time ? p.time + ' ' : '') + p.kid + ' ' + p.name; }
  // 복사할 글: '아빠 이번 주 데리러 갈 날: 11/16(월) 14:30 하윤 태권도, …' (없으면 '아빠 이번 주 데리러 갈 날: 없음')
  function pickupWeekText(who, list) {
    var head = (who === NO_WHO ? '데리러 갈 사람을 정하지 않은 날' : who + ' 이번 주 데리러 갈 날') + ': ';
    return head + ((list && list.length) ? list.map(pickupLine).join(', ') : '없음');
  }

  // 앞 학교 가는 날 가방과 달라진 것: { add: 오늘에만 있는 이름, out: 어제에만 있는 이름 } (norm·소문자로 비교, 매일 물건은 양쪽에 있어 빠진다)
  function bagDiff(state, kid, k) {
    var cur = buildBag(state, kid, k).items;
    var prev = buildBag(state, kid, prevSchoolDay(k, state.settings.holidays)).items;
    function keys(list) {
      var o = {};
      list.forEach(function (it) { o[norm(it.name).toLowerCase()] = true; });
      return o;
    }
    function only(list, other) {
      return list.filter(function (it) { return !other[norm(it.name).toLowerCase()]; }).map(function (it) { return it.name; });
    }
    return { add: only(cur, keys(prev)), out: only(prev, keys(cur)) };
  }

  // R-153 앞 학교 가는 날(prevSchoolDay(k)) 가방을 실제로 챙긴 적이 있나: 그날 그 아이의 S.checks 가 1개 이상이거나 history 줄이 있으면 true.
  // false(첫날·예시로 처음 둘러볼 때)면 가방 화면은 '새로' 표와 '꺼낼 것' 쪽을 그리지 않는다
  function hasPrevBag(state, kid, k) {
    if (!state || !kid || !k) return false;
    var pk = prevSchoolDay(k, (state.settings && state.settings.holidays) || []);
    var c = (state.checks || {})[checkKey(kid.id, pk)];
    if (Array.isArray(c) && c.length > 0) return true;
    return (state.history || []).some(function (h) { return h && h.kid === kid.id && h.date === pk; });
  }

  // 이번 주 가방 한눈에: fromKey 부터(학교 가는 날이 아니면 다음 학교 가는 날부터) 학교 가는 날 5일 동안
  // 날마다 { date, total: 그날 가방 물건 수, add: 앞 학교 가는 날보다 더 챙길 물건(bagDiff add), notes: 그날 알림장 수 }
  function weekBags(state, kid, fromKey) {
    if (!kid) return [];
    var hs = (state.settings && state.settings.holidays) || [];
    var k = isSchoolDay(fromKey, hs) ? fromKey : nextSchoolDay(fromKey, hs);
    var out = [];
    for (var i = 0; i < 5; i++) {
      var day = k;
      out.push({
        date: day,
        total: buildBag(state, kid, day).items.length,
        add: bagDiff(state, kid, day).add,
        notes: (state.notes || []).filter(function (n) { return n.kid === kid.id && n.date === day; }).length
      });
      k = nextSchoolDay(k, hs);
    }
    return out;
  }

  // 빨래해 둘 것: 앞 학교 가는 날(prevSchoolDay(k)) 가방에서 이름(norm·소문자)에 DATA.WASH 말이 든 물건이
  // k 부터(학교 가는 날이 아니면 다음 학교 가는 날부터) 학교 가는 날 3일 안의 가방에 다시 나오면 [{ name, date }].
  // 이름마다 가장 가까운 날 하나, 날짜순. 매일 물건(손수건 등)은 여러 벌 돌려 쓰므로 뺀다
  function washPlan(state, kid, k) {
    if (!kid || !validKey(k)) return [];
    var hs = (state.settings && state.settings.holidays) || [];
    var words = ((typeof DATA !== 'undefined' && DATA.WASH) || []).map(function (w) { return norm(w).toLowerCase(); });
    var want = {};   // 소문자 이름 → 앞날 가방의 이름
    buildBag(state, kid, prevSchoolDay(k, hs)).items.forEach(function (it) {
      if (it.group === 'daily') return;
      var n = norm(it.name).toLowerCase();
      if (words.some(function (w) { return w && n.indexOf(w) >= 0; })) want[n] = it.name;
    });
    if (!Object.keys(want).length) return [];
    var out = [];
    var day = isSchoolDay(k, hs) ? k : nextSchoolDay(k, hs);
    for (var i = 0; i < 3; i++) {
      buildBag(state, kid, day).items.forEach(function (it) {
        var n = norm(it.name).toLowerCase();
        if (want[n]) { out.push({ name: want[n], date: day }); delete want[n]; }
      });
      day = nextSchoolDay(day, hs);
    }
    out.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    return out;
  }

  // 하교 때 집에 가져올 것: 그날(k) 요일이 맞고 켜진 kind 'home' 규칙 물건 + 그날 가방 이름 가운데
  // DATA.WASH 말이나 '도시락'이 든 물건(쓰고 난 체육복·빈 도시락통). 이름(norm·소문자)이 겹치면 한 번만, 규칙 물건 먼저
  // → [{ name, why }]  why: 규칙이면 '금요일', 빨래 말이면 '빨래', 도시락이면 '빈 통'
  function homeItems(state, kid, k) {
    if (!state || !kid || !validKey(k)) return [];
    var out = [], seen = {};
    function push(x, why) {
      var n = norm(x), key = n.toLowerCase();
      if (!n || seen[key]) return;
      seen[key] = true;
      out.push({ name: n, why: why });
    }
    var w = dow(k);
    var rules = Array.isArray(kid.rules) ? kid.rules : (state.rules || []);
    rules.forEach(function (r) {
      if (r && r.on && r.dow === w && ruleOn(r, k) && r.kind === 'home') push(r.item, (r.every === 2 ? '격주 ' : '') + DATA.DOW[w] + '요일');
    });
    if (!state.settings) return out;   // 가방을 만들 수 없는 조각 state(글 만들기 시험 등)는 규칙 물건만
    var words = ((typeof DATA !== 'undefined' && DATA.WASH) || []).map(function (x) { return norm(x).toLowerCase(); });
    buildBag(state, kid, k).items.forEach(function (it) {
      var n = norm(it.name).toLowerCase();
      if (n.indexOf('도시락') >= 0) push(it.name, '빈 통');
      else if (words.some(function (x) { return x && n.indexOf(x) >= 0; })) push(it.name, '빨래');
    });
    return out;
  }

  // R-149 하교 때 아직 안 가져온 것: homeItems(k) 이름 가운데 state.homeChecks[checkKey(kid.id, k)] 에 없는 것 (norm·소문자 비교)
  // → [이름]. homeChecks 가 없거나 비었으면 homeItems 이름 전부
  function homeLeft(state, kid, k) {
    if (!state || !kid) return [];
    var got = {};
    var arr = (state.homeChecks && state.homeChecks[checkKey(kid.id, k)]) || [];
    if (Array.isArray(arr)) arr.forEach(function (x) { got[norm(x).toLowerCase()] = true; });
    return homeItems(state, kid, k).filter(function (h) { return !got[norm(h.name).toLowerCase()]; })
      .map(function (h) { return h.name; });
  }

  // 어제 넣은 물건 그대로: 앞 학교 가는 날 챙긴 물건(S.checks) 가운데 오늘 가방에도 있는 것 (norm·소문자 비교).
  // 아침에 넣을 물건(물병·도시락)은 밤사이 꺼내므로 뺀다. 오늘 가방의 이름으로 돌려준다
  function carryOver(state, kid, k) {
    if (!kid) return [];
    var prevK = prevSchoolDay(k, (state.settings && state.settings.holidays) || []);
    var had = {};
    ((state.checks || {})[checkKey(kid.id, prevK)] || []).forEach(function (x) { had[norm(x).toLowerCase()] = true; });
    return buildBag(state, kid, k).items.filter(function (it) {
      return had[norm(it.name).toLowerCase()] && !isMorning(state, it.name) && !it.always;   // R-140 늘 가방 물건은 이미 챙긴 것
    }).map(function (it) { return it.name; });
  }

  function progress(state, kid, bag) {
    var done = state.checks[checkKey(kid.id, bag.date)] || [];
    var n = 0;
    bag.items.forEach(function (it) { if (it.always || done.indexOf(it.name) >= 0) n++; });
    return { done: n, total: bag.items.length, pct: bag.items.length ? Math.round(n * 100 / bag.items.length) : 0 };
  }

  // R-128 보조가방만 센 챙김: bag.items 가운데 it.sub 인 것 → { done, total }
  function subProgress(state, kid, bag) {
    var done = (kid && state.checks && state.checks[checkKey(kid.id, bag.date)]) || [];
    var n = 0, t = 0;
    (bag.items || []).forEach(function (it) {
      if (!it.sub) return;
      t++;
      if (done.indexOf(it.name) >= 0) n++;
    });
    return { done: n, total: t };
  }

  // 아침에 넣을 물건(물병·도시락처럼 밤에는 넣지 않는 것)인지: 이름을 다듬어 소문자로 비교한다
  function isMorning(state, name) {
    var key = norm(name).toLowerCase();
    return (state.morning || []).some(function (m) { return norm(m).toLowerCase() === key; });
  }

  // 입고 갈 것(체육복처럼 가방에 넣지 않고 입고 가는 것)인지: 이름을 다듬어 소문자로 비교한다
  function isWear(state, name) {
    var key = norm(name).toLowerCase();
    return (state.wear || []).some(function (m) { return norm(m).toLowerCase() === key; });
  }

  // 늘 학교에 두는 물건인지: 이름을 다듬어 소문자로 비교한다
  function isStay(state, name) {
    var key = norm(name).toLowerCase();
    return (state.stay || []).some(function (m) { return norm(m).toLowerCase() === key; });
  }

  // R-140 늘 가방에 들어 있는 물건인지(필통·손수건처럼 꺼내지 않는 것): 이름을 다듬어 소문자로 비교한다
  function isAlways(state, name) {
    var key = norm(name).toLowerCase();
    return (state.always || []).some(function (m) { return norm(m).toLowerCase() === key; });
  }

  // 밤에 챙길 것(아침 물건을 뺀 나머지)이 하나 이상 있고 모두 챙겼으면 true — 아침 물건은 남아도 다 챙긴 것으로 친다
  function nightDone(state, kid, bag) {
    if (!kid || !bag.items.length) return false;
    var done = state.checks[checkKey(kid.id, bag.date)] || [];
    var night = bag.items.filter(function (it) { return !isMorning(state, it.name); });
    return night.length > 0 && night.every(function (it) { return it.always || done.indexOf(it.name) >= 0; });
  }

  // 그날 가방을 기록 한 줄로 (챙기지 않은 아침 물건은 아침에 넣으니 덜 챙긴 것으로 세지 않는다)
  function snapshot(state, kid, k) {
    var bag = buildBag(state, kid, k);
    var done = state.checks[checkKey(kid.id, k)] || [];
    var items = bag.items.filter(function (it) { return it.always || done.indexOf(it.name) >= 0 || !isMorning(state, it.name); });
    // R-140 늘 가방에 있는 물건은 누르지 않았어도 챙긴 것으로 센다
    var missed = items.filter(function (it) { return !it.always && done.indexOf(it.name) < 0; }).map(function (it) { return it.name; });
    return { kid: kid.id, date: k, total: items.length, done: items.length - missed.length, missed: missed };
  }

  // 지나간 날 가운데 체크를 했지만 기록이 없는 날을 기록으로 닫는다
  function closePast(state, todayKey) {
    var added = 0;
    Object.keys(state.checks).forEach(function (ck) {
      var p = ck.split('|');
      var kid = null;
      state.kids.forEach(function (x) { if (x.id === p[0]) kid = x; });
      if (!kid || !p[1] || p[1] >= todayKey) return;
      var has = state.history.some(function (h) { return h.kid === kid.id && h.date === p[1]; });
      if (!has) {
        var s = snapshot(state, kid, p[1]);
        s.auto = true;
        state.history.push(s);
        added++;
      }
    });
    return added;
  }

  // 자주 덜 챙긴 물건: fromKey 부터(toKey 가 있으면 그날 앞까지) 그 아이 기록의 missed 를 이름(norm·소문자)별로 센다
  // 화면에 말로 보이지 않는다. 가방 시트에서 2번 이상인 물건을 그 쪽 맨 앞 칸에 놓기만 한다 (ui.js bagPages)
  function missCounts(history, kidId, fromKey, toKey) {
    var out = {};
    (history || []).forEach(function (h) {
      if (h.kid !== kidId || (fromKey && h.date < fromKey) || (toKey && h.date >= toKey)) return;
      var seen = {};
      (h.missed || []).forEach(function (m) {
        var key = norm(m).toLowerCase();
        if (!key || seen[key]) return;
        seen[key] = true;
        out[key] = (out[key] || 0) + 1;
      });
    });
    return out;
  }

  // 알림장 준비물 고르기: 찾는 말(이름에 든 것)·갈래 거르기(all 또는 갈래 이름)·순서(base 갈래 순서 / name 가나다순 / often 자주 쓰는 순)
  // usage: supplyUsage(state) — 지금까지 알림장에 넣은 횟수 { 이름(소문자): { n, name } } (예전 꼴 { 이름(소문자): n } 도 받는다)
  //   usage 에 있고 DATA.SUPPLIES 에 없는 이름(직접 쓴 준비물)은 cat 이 'all' 또는 MINE_CAT('내가 쓴 것')일 때 원래 글자(name)로 결과에 넣는다
  //   minMine: 직접 쓴 준비물을 넣는 가장 적은 횟수 (기본 1. 접힌 자주 쓰는 9개·아이 넣기 칩은 2)
  var MINE_CAT = '내가 쓴 것';
  function useN(v) { return typeof v === 'number' ? v : ((v && v.n) || 0); }
  function findSupplies(q, cat, sort, usage, minMine) {
    var t = norm(q).toLowerCase();
    var out = [], seen = {}, known = {};
    usage = usage || {};
    DATA.SUPPLIES.forEach(function (g) {
      g.items.forEach(function (x) { known[x.toLowerCase()] = true; });
      if (cat && cat !== 'all' && g.cat !== cat) return;
      g.items.forEach(function (x) {
        if (seen[x]) return;
        if (t && x.toLowerCase().indexOf(t) < 0) return;
        seen[x] = true;
        out.push({ name: x, o: out.length });
      });
    });
    if (!cat || cat === 'all' || cat === MINE_CAT) {
      var least = minMine || 1;
      Object.keys(usage).forEach(function (key) {
        var v = usage[key];
        var nm = (v && typeof v === 'object' && v.name) ? v.name : '';
        if (!nm || known[key] || seen['~' + key] || useN(v) < least) return;
        if (t && key.indexOf(t) < 0) return;
        seen['~' + key] = true;
        out.push({ name: nm, o: out.length });
      });
    }
    if (sort === 'name') out.sort(function (a, b) { return a.name.localeCompare(b.name, 'ko'); });
    else if (sort === 'often') out.sort(function (a, b) { return useN(usage[b.name.toLowerCase()]) - useN(usage[a.name.toLowerCase()]) || a.o - b.o; });
    return out.map(function (x) { return x.name; });
  }
  // 알림장에 넣은 준비물 횟수 (자주 쓰는 순) { 이름(norm·소문자): { n: 횟수, name: 처음 쓴 원래 글자(norm) } }
  function supplyUsage(state) {
    var u = {};
    ((state && state.notes) || []).forEach(function (n) {
      (n.items || []).forEach(function (x) {
        var nm = norm(x), key = nm.toLowerCase();
        if (!key) return;
        if (!u[key]) u[key] = { n: 0, name: nm };
        u[key].n++;
      });
    });
    return u;
  }

  // 알림장 글 붙여 넣기: 학교 알림 앱·문자로 온 글에서 가져갈 날과 준비물을 뽑는다 → { date: 'YYYY-MM-DD' 또는 null, items: [...] }
  // items: ① 글 안에 든 DATA.SUPPLIES 이름 (긴 말 먼저 찾고 찾은 자리는 지워 '딱풀' 안의 '풀'이 또 잡히지 않게, 한 글자 말은 낱말일 때만)
  //        ② '준비물:'·'준비물 -' 뒤(빈 줄 앞까지)를 쉼표·줄바꿈·'/'로 나눈 말 (norm, 40자 이하). 대소문자·띄어쓰기 무시하고 중복 없음
  // date: 글에서 가장 먼저 나온 '내일'·'모레'·'n월 n일'·'n/n'. 해가 없는 날짜가 baseKey 보다 60일 넘게 앞이면 다음 해로 본다
  var SUP_BY_LEN = null;
  function parseNoteText(text, baseKey) {
    var raw = String(text || '');
    // seen: 수량 뗀 이름(splitQty base) → { at: items 자리, qty }. '휴지 심'·'휴지 심 2개' 는 한 칸, 수량이 큰 쪽 글을 남긴다 (R-80)
    var items = [], seen = {};
    function push(x) {
      var n = norm(x);
      if (!n || n.length > 40) return;
      var sq = splitQty(n), key = norm(sq.base).toLowerCase();
      if (!key) return;
      var s = seen[key];
      if (s) {
        if (sq.qty > s.qty) { items[s.at] = n; s.qty = sq.qty; }
        return;
      }
      seen[key] = { at: items.length, qty: sq.qty };
      items.push(n);
    }
    if (!SUP_BY_LEN) {
      var all = [];
      DATA.SUPPLIES.forEach(function (g) { g.items.forEach(function (x) { if (all.indexOf(x) < 0) all.push(x); }); });
      SUP_BY_LEN = all.map(function (x, i) { return { x: x, i: i }; })
        .sort(function (a, b) { return b.x.length - a.x.length || a.i - b.i; })
        .map(function (o) { return o.x; });
    }
    var hay = raw.replace(/\s+/g, ' ').toLowerCase();
    SUP_BY_LEN.forEach(function (x) {
      var w = x.toLowerCase(), from = 0, hit = false, at;
      while ((at = hay.indexOf(w, from)) >= 0) {
        from = at + w.length;
        if (w.length === 1) {
          var pv = hay.charAt(at - 1), nx = hay.charAt(at + 1);
          if (/[가-힣a-z0-9]/.test(pv)) continue;
          if (/[가-힣]/.test(nx) && '을를이가은는과와도랑만'.indexOf(nx) < 0) continue;
        }
        hit = true;
        hay = hay.slice(0, at) + new Array(w.length + 1).join('\u0001') + hay.slice(at + w.length);
      }
      if (hit) push(x);
    });
    var mk = /준비물\s*(?::|：|-)\s*/.exec(raw);
    if (mk) {
      raw.slice(mk.index + mk[0].length).split(/\n\s*\n/)[0].split(/[,，、\n\/]/).forEach(function (p) {
        push(p.replace(/^\s*(?:[-•·*▶▷○●◦]+|\d+[.)])\s*/, ''));
      });
    }

    var cands = [];
    var re, m;
    re = /내일\s*모레|내일|모레/g;
    while ((m = re.exec(raw))) cands.push({ at: m.index, key: addDays(baseKey, m[0] === '내일' ? 1 : 2) });
    function md(at, mo, d) {
      var y = +baseKey.slice(0, 4);
      var k = y + '-' + pad(mo) + '-' + pad(d);
      if (validKey(k) && k < addDays(baseKey, -60)) k = (y + 1) + '-' + pad(mo) + '-' + pad(d);
      if (validKey(k)) cands.push({ at: at, key: k });
    }
    re = /(\d{1,2})\s*월\s*(\d{1,2})\s*일/g;
    while ((m = re.exec(raw))) md(m.index, +m[1], +m[2]);
    re = /(^|[^\d\/])(\d{1,2})\/(\d{1,2})(?![\d\/])/g;
    while ((m = re.exec(raw))) md(m.index + m[1].length, +m[2], +m[3]);
    cands.sort(function (a, b) { return a.at - b.at; });
    return { date: cands.length ? cands[0].key : null, items: items };
  }

  // 며칠 뒤 준비물: fromKey 다음 날부터 days 일 안의 그 아이 알림장을 날짜순으로 (미리 사 둘 것)
  function upcoming(state, kid, fromKey, days) {
    if (!kid) return [];
    var end = addDays(fromKey, days || 7);
    return (state.notes || []).filter(function (n) {
      return n.kid === kid.id && n.date > fromKey && n.date <= end;
    }).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
  }

  // 살 것 글: '사 둘 것: 휴지 심 2개, 돗자리' (빈 이름·같은 이름(띄어쓰기·대소문자 무시)은 한 번만)
  function buyText(list) {
    var seen = [], out = [];
    (list || []).forEach(function (x) {
      var t = norm(x), low = t.toLowerCase();
      if (!t || seen.indexOf(low) >= 0) return;
      seen.push(low); out.push(t);
    });
    return out.length ? '사 둘 것: ' + out.join(', ') : '';
  }

  // 처음 설정 3단계: ① 시간표 칸 5개 이상 ② 방과후 1개 이상 ③ 알림장 1개 이상 또는 체크 1회
  function setupSteps(state, kid) {
    if (!kid) return null;
    var filled = 0, total = 0, after = 0;
    for (var d = 1; d <= 5; d++) {
      var w = kid.week[d];
      total += w.p.length;
      w.p.forEach(function (x) { if (x) filled++; });
      after += w.after.length;
    }
    var notes = (state.notes || []).filter(function (n) { return n.kid === kid.id; }).length;
    var checked = Object.keys(state.checks || {}).some(function (ck) {
      return ck.indexOf(kid.id + '|') === 0 && state.checks[ck].length > 0;
    }) || (state.history || []).some(function (h) { return h.kid === kid.id; });
    var steps = [
      { key: 'week', done: filled >= 5, filled: filled, total: total },
      { key: 'after', done: after >= 1, n: after },
      { key: 'note', done: notes >= 1 || checked, n: notes }
    ];
    return { steps: steps, n: steps.filter(function (s) { return s.done; }).length, all: steps.every(function (s) { return s.done; }) };
  }

  // 학년 기본 시간표: grade 가 든 묶음을 periods 길이로 자르고(모자라면 빈 칸), 지운 꾸러미 칸은 비운다
  function gradeWeek(tables, packs, grade, periods) {
    var t = null;
    (tables || []).forEach(function (x) { if (x.grades.indexOf(grade) >= 0) t = x; });
    if (!t) return null;
    var w = {};
    for (var d = 1; d <= 5; d++) {
      var p = [];
      for (var i = 0; i < periods; i++) {
        var id = t.week[d][i];
        p.push(id && findPack(packs, id) ? id : null);
      }
      w[d] = p;
    }
    return w;
  }

  // 받은 시간표 글 붙여 넣기: 알림장·문자로 온 '월: 국어, 수학 / 체육 …' 꼴 글을 요일별 칸으로 → {1:[id|null…], …, 5:[…]}
  // 줄이 '월'~'금'(또는 '월요일')으로 시작하고 그 뒤가 한글이 아닐 때만 요일 줄로 본다 ('수학, 국어' 줄은 수요일이 아니다)
  // 그 뒤를 쉼표·'/'로 나누고, 한 조각이 꾸러미 이름과 통째로 같으면('안전한 생활') 그대로, 아니면 공백으로 더 나눈다
  // 말마다 subj 꾸러미 이름(norm·소문자)과 같은 것 → 이름이 그 말로 시작하는 것 → 앞 2글자가 같은 것 순으로 찾고, 못 찾으면 null(빈 칸)
  // '1교시'·'1.'·'(1)' 같은 번호 말은 칸으로 세지 않는다. 한 요일 7칸(MAX_P)까지. 요일 줄이 없으면 그 요일은 [] (그대로 둔다)
  // 맞는 칸이 하나도 없으면 null
  function parseWeekText(text, packs) {
    var subj = (packs || []).filter(function (p) { return p && p.kind === 'subj' && norm(p.name); })
      .map(function (p) { return { id: p.id, n: norm(p.name).toLowerCase() }; });
    function exact(w) { for (var i = 0; i < subj.length; i++) if (subj[i].n === w) return subj[i].id; return null; }
    function match(w) {
      var hit = exact(w), i;
      if (hit) return hit;
      for (i = 0; i < subj.length; i++) if (subj[i].n.indexOf(w) === 0 && w.length >= 2) return subj[i].id;
      if (Array.from(w).length >= 2) {
        var two = Array.from(w).slice(0, 2).join('');
        for (i = 0; i < subj.length; i++) if (Array.from(subj[i].n).slice(0, 2).join('') === two) return subj[i].id;
      }
      return null;
    }
    var out = { 1: [], 2: [], 3: [], 4: [], 5: [] }, hits = 0;
    String(text || '').split(/\r?\n/).forEach(function (line) {
      var m = /^\s*[\[(<【]?\s*([월화수목금])(?:요일)?(?![가-힣])\s*[\])>】]?\s*[:：\-–.)]?\s*(.*)$/.exec(line);
      if (!m) return;
      var d = '월화수목금'.indexOf(m[1]) + 1, row = [];
      m[2].split(/[,，、\/|·]/).forEach(function (seg) {
        var s = norm(seg).toLowerCase();
        if (!s) return;
        var whole = exact(s);
        var words = whole ? [s] : s.split(' ');
        words.forEach(function (w) {
          w = w.replace(/^[\[(<"'“‘]+|[\])>"'”’:.]+$/g, '');
          if (!w || /^\(?\d+\)?(?:교시)?[.):]?$/.test(w)) return;
          if (row.length >= MAX_P) return;
          var id = match(w);
          if (id) hits++;
          row.push(id);
        });
      });
      if (row.length) out[d] = row;
    });
    return hits ? out : null;
  }

  // ---- 교시 시간: 기본 1교시 09:00~09:40, 쉬는 시간 10분, 4교시 뒤 점심 50분 ----
  var MAX_P = 7;
  function hm(min) { var h = Math.floor(min / 60), m = min % 60; return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m; }
  function toMin(t) { var m = /^(\d{2}):(\d{2})$/.exec(t || ''); return m ? (+m[1]) * 60 + (+m[2]) : -1; }
  function defaultTimes() {
    var out = [], t = 9 * 60;
    for (var i = 0; i < MAX_P; i++) {
      out.push([hm(t), hm(t + 40)]);
      t += 40 + (i === 3 ? 50 : 10);
    }
    return out;
  }
  // 저장된 교시 시간이 맞으면 그대로, 아니면 기본값
  function periodTimes(settings) {
    var p = settings && settings.ptimes;
    if (!Array.isArray(p) || p.length !== MAX_P) return defaultTimes();
    var ok = p.every(function (x) { return Array.isArray(x) && toMin(x[0]) >= 0 && toMin(x[1]) > toMin(x[0]); });
    return ok ? p : defaultTimes();
  }
  // 고친 교시 시간 검사: 틀린 첫 칸 { i, end, msg } 또는 null
  function checkTimes(list) {
    for (var i = 0; i < list.length; i++) {
      var s = toMin(list[i][0]), e = toMin(list[i][1]);
      if (s < 0) return { i: i, end: false, msg: (i + 1) + '교시 시작 시각을 골라 주세요.' };
      if (e < 0) return { i: i, end: true, msg: (i + 1) + '교시 끝 시각을 골라 주세요.' };
      if (e <= s) return { i: i, end: true, msg: (i + 1) + '교시는 시작보다 늦게 끝나야 해요.' };
      if (i && s < toMin(list[i - 1][1])) return { i: i, end: false, msg: (i + 1) + '교시는 ' + i + '교시가 끝난 뒤에 시작해요.' };
    }
    return null;
  }
  // 점심: 앞 교시 끝과 다음 교시 시작 사이가 30분 이상인 첫 자리 (그 앞 교시 번호, 0 부터). 없으면 -1
  function lunchAfter(list, n) {
    for (var i = 0; i + 1 < Math.min(n, list.length); i++) if (toMin(list[i + 1][0]) - toMin(list[i][1]) >= 30) return i;
    return -1;
  }
  // R-103 지금 교시: date 의 시·분이 times[i] 시작 이상·끝 미만인 교시 번호(0 부터, n 교시까지만). 쉬는 시간·수업 전후면 -1
  function nowPeriod(times, n, date) {
    if (!Array.isArray(times) || !date || typeof date.getHours !== 'function') return -1;
    var m = date.getHours() * 60 + date.getMinutes();
    for (var i = 0; i < Math.min(n, times.length); i++) {
      var s = toMin(times[i] && times[i][0]), e = toMin(times[i] && times[i][1]);
      if (s >= 0 && e > s && m >= s && m < e) return i;
    }
    return -1;
  }
  // R-103 끝난 교시인지: date 의 시·분이 times[i] 끝 이상
  function periodDone(times, i, date) {
    if (!Array.isArray(times) || !times[i] || !date) return false;
    var e = toMin(times[i][1]);
    return e >= 0 && date.getHours() * 60 + date.getMinutes() >= e;
  }

  // 가족에게 보낼 글: 첫 줄 '하윤이 11월 2일(월) 가방 다 챙겼어요 🎒' (다 챙기기 전에는 '챙기고 있어요'),
  // 데리러 갈 사람이 있으면 둘째 줄 '14:30 태권도 → 아빠' (여럿이면 · 로 이어 한 줄)
  function shareText(state, kid, bag) {
    var pr = progress(state, kid, bag);
    var full = (pr.total > 0 && pr.done === pr.total) || nightDone(state, kid, bag);
    var first = nameI(kid.name) + ' ' + dayLabel(bag.date) + (full ? ' 가방 다 챙겼어요 🎒' : ' 가방을 챙기고 있어요 🎒');
    var who = bag.pickups.filter(function (p) { return p.who && !p.off; }).map(function (p) {
      return (p.time ? p.time + ' ' : '') + p.name + ' → ' + p.who;
    });
    // R-113 하교 데리러 갈 사람이 있으면 맨 앞에 '13:40 하교 → 엄마'
    var dm = dismissal(state, kid, bag.date);
    if (dm && dm.who) who.unshift(dm.time + ' ' + HOME_NAME + ' → ' + dm.who);
    var lines = [first];
    if (who.length) lines.push(who.join(' · '));
    // R-128 보조가방에 넣을 물건이 있으면 '보조가방: 도복, 띠' (방과후 데리러 갈 사람이 함께 챙겨 가게)
    var subs = bag.items.filter(function (it) { return it.sub; }).map(function (it) { return it.name; });
    if (subs.length) lines.push('보조가방: ' + subs.join(', '));
    // 하교 때 집에 가져올 것이 있으면 한 줄 더 (R-77)
    // R-149 이미 가져왔다고 표시한 것(homeChecks)은 빼고 homeLeft 만
    var home = homeLeft(state, kid, bag.date);
    if (home.length) lines.push('하교 때 가져올 것: ' + home.join(', '));
    return lines.join('\n');
  }

  // 다 챙겼을 때 가족·선생님께 보낼 글 (shareText 와 같다). 다 챙기지 않았으면 ''
  function doneText(state, kid, bag) {
    if (!kid || !bag.items.length) return '';
    var done = state.checks[checkKey(kid.id, bag.date)] || [];
    if (!bag.items.every(function (it) { return done.indexOf(it.name) >= 0; }) && !nightDone(state, kid, bag)) return '';
    return shareText(state, kid, bag);
  }

  // ---- 선생님 모드: 반 이름·날짜·준비물·메모를 링크 주소 # 뒤에 담는다 (서버 없음) ----
  // 담는 꼴: JSON { v:1, c:반 이름, d:날짜, i:[준비물], m:메모 } → UTF-8 → base64url
  var B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  function utf8Bytes(s) {
    var out = [];
    s = String(s);
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c >= 0xD800 && c < 0xDC00 && i + 1 < s.length) {
        var d = s.charCodeAt(i + 1);
        if (d >= 0xDC00 && d < 0xE000) { c = 0x10000 + ((c - 0xD800) << 10) + (d - 0xDC00); i++; }
      }
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xC0 | (c >> 6), 0x80 | (c & 63));
      else if (c < 0x10000) out.push(0xE0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      else out.push(0xF0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return out;
  }
  function bytesText(b) {
    var s = '', i = 0;
    while (i < b.length) {
      var c = b[i++];
      if (c >= 0xF0) { c = ((c & 7) << 18) | ((b[i++] & 63) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63); c -= 0x10000; s += String.fromCharCode(0xD800 + (c >> 10), 0xDC00 + (c & 1023)); continue; }
      if (c >= 0xE0) c = ((c & 15) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63);
      else if (c >= 0xC0) c = ((c & 31) << 6) | (b[i++] & 63);
      s += String.fromCharCode(c);
    }
    return s;
  }
  function b64url(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i += 3) {
      var n = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0);
      s += B64[(n >> 18) & 63] + B64[(n >> 12) & 63];
      if (i + 1 < bytes.length) s += B64[(n >> 6) & 63];
      if (i + 2 < bytes.length) s += B64[n & 63];
    }
    return s;
  }
  function unb64url(s) {
    var out = [], acc = 0, nb = 0;
    for (var i = 0; i < s.length; i++) {
      var v = B64.indexOf(s.charAt(i));
      if (v < 0) return null;
      acc = (acc << 6) | v; nb += 6;
      if (nb >= 8) { nb -= 8; out.push((acc >> nb) & 255); }
    }
    return out;
  }
  function teacherPack(t) {
    return b64url(utf8Bytes(JSON.stringify({ v: 1, c: t.c, d: t.d, i: t.i, m: t.m || '' })));
  }
  // 링크에서 다시 읽기. 꼴이 틀리면 null
  function teacherUnpack(s) {
    var b = unb64url(String(s || ''));
    if (!b) return null;
    var o;
    try { o = JSON.parse(bytesText(b)); } catch (e) { return null; }
    if (!o || o.v !== 1 || typeof o.c !== 'string' || !validKey(o.d) || !Array.isArray(o.i)) return null;
    var items = o.i.filter(function (x) { return typeof x === 'string' && norm(x); }).map(norm);
    if (!items.length) return null;
    return { c: norm(o.c), d: o.d, i: items, m: typeof o.m === 'string' ? norm(o.m) : '' };
  }

  // 부모 쪽: 선생님 링크 준비물을 그 아이·그날 알림장에 넣는다.
  // 그날 가방에 이미 있는 물건(알림장·수업·방과후·요일·매일 어디서든, 띄어쓰기·대소문자 무시)은 새로 넣지 않고 하나로 합친다.
  // 같은 반 링크를 또 열면 그 반 알림장 하나에 이어 붙인다. 저장 검사(store.js validate)를 넘지 않게 길이를 자른다.
  function mergeTeacher(state, kid, t, newId) {
    var cls = norm(t.c).slice(0, 20) || '선생님';
    var memo = norm(t.m).slice(0, 100);
    var items = t.i.map(norm).filter(function (x) { return x && x.length <= 40; }).slice(0, 15);
    var have = {};
    buildBag(state, kid, t.d).items.forEach(function (it) { have[it.name.toLowerCase()] = true; });
    var added = [], merged = [];
    items.forEach(function (x) {
      var key = x.toLowerCase();
      if (have[key]) { if (merged.indexOf(x) < 0 && added.indexOf(x) < 0) merged.push(x); return; }
      have[key] = true;
      added.push(x);
    });
    var note = null;
    (state.notes || []).forEach(function (n) { if (n.kid === kid.id && n.date === t.d && n.from === cls) note = n; });
    if (added.length) {
      if (note) note.items = note.items.concat(added).slice(0, 30);
      else {
        note = { id: newId, kid: kid.id, date: t.d, title: cls + ' 선생님', items: added.slice(), from: cls };
        state.notes.push(note);
      }
    }
    if (note && memo) note.memo = memo;
    return { cls: cls, date: t.d, added: added, merged: merged, note: note };
  }

  // ---- 가족 링크: 아이 하나의 시간표를 링크 주소(#f=…) 안에 담아 다른 보호자 폰으로 넘긴다 (서버 없음) ----
  // 담는 꼴: JSON { v:1, n:이름, g:학년, c:교시 수, w:[요일마다 칸별 꾸러미 번호(1부터, 0은 빈 칸)], a:[[요일, 꾸러미 번호, 시각, 데리러 갈 사람]],
  //   k:[꾸러미], u:[데리러 갈 사람], o:[[날짜, 이유, [준비물], 메모, 반]] } → UTF-8 → base64url
  // QR코드에 담기게, 고치지 않은 기본 꾸러미는 id 만 담는다
  function defaultPack(id) {
    var out = null;
    function look(list, kind) {
      list.forEach(function (d) {
        if (d.id !== id) return;
        out = { id: d.id, kind: kind, name: d.name, icon: d.icon, pic: d.pic, items: d.items.slice() };
        if (kind === 'acad') out.sub = true;   // R-128 store.js copyPacks 와 같게 기본 학원은 보조가방
      });
    }
    look(DATA.SUBJECTS, 'subj');
    look(DATA.ACADEMIES, 'acad');
    return out;
  }
  function samePack(a, b) { return a.name === b.name && a.kind === b.kind && a.items.join('\n') === b.items.join('\n'); }
  function familyPack(state, kid, todayKey) {
    var today = todayKey || toKey(new Date());
    var ids = [], used = [];
    function packNo(id) {
      if (!id) return 0;
      var at = ids.indexOf(id);
      if (at >= 0) return at + 1;
      var p = findPack(state.packs, id);
      if (!p) return 0;
      ids.push(id);
      used.push(p);
      return ids.length;
    }
    var w = [], a = [];
    var wk = weekFor(kid, today);   // R-101 보내는 날 쓰는 학기 시간표
    for (var d = 1; d <= 5; d++) {
      var day = (wk && wk[d]) || { p: [], after: [] };
      var row = [];
      for (var i = 0; i < kid.periods; i++) row.push(packNo((day.p || [])[i]));
      w.push(row);
      (day.after || []).forEach(function (x) {
        var n = packNo(x.packId);
        if (n) a.push([d, n, x.time || '', x.who || '']);
      });
    }
    var k = used.map(function (p) {
      var base = defaultPack(p.id);
      if (base && samePack(p, base) && p.icon === base.icon && (!p.pic || p.pic === base.pic)) return p.id;
      return [p.id, p.kind === 'acad' ? 'acad' : 'subj', p.name, p.icon || '', p.pic || '', p.items];
    });
    var o = (state.notes || []).filter(function (n) {
      return n.kid === kid.id && n.date >= today && validKey(n.date);
    }).map(function (n) { return [n.date, n.title || '', n.items, n.memo || '', n.from || '']; });
    return b64url(utf8Bytes(JSON.stringify({ v: 1, n: kid.name, g: +kid.grade || 1, c: kid.periods, w: w, a: a, k: k, u: state.settings.guardians || [], o: o })));
  }
  // 링크에서 다시 읽기. 꼴이 틀리면 null. 받은 값은 믿지 않는다: id 는 글자를 가리고, 긴 글은 저장 검사(store.js validate)를 넘지 않게 자른다
  function familyUnpack(s) {
    var b = unb64url(String(s || ''));
    if (!b) return null;
    var o;
    try { o = JSON.parse(bytesText(b)); } catch (e) { return null; }
    function isInt(x, lo, hi) { return typeof x === 'number' && x % 1 === 0 && x >= lo && x <= hi; }
    function str(x) { return typeof x === 'string'; }
    function cut(x, n) { return norm(x).slice(0, n); }
    function words(list) { return list.filter(str).map(function (x) { return cut(x, 60); }).filter(Boolean); }
    if (!o || o.v !== 1 || !str(o.n) || !isInt(o.g, 1, 6) || !isInt(o.c, 4, 7)) return null;
    if (!Array.isArray(o.w) || o.w.length !== 5 || !Array.isArray(o.a) || !Array.isArray(o.k) || !Array.isArray(o.u) || !Array.isArray(o.o)) return null;
    var name = cut(o.n, 30);
    if (!name) return null;

    var packs = [], i;
    for (i = 0; i < o.k.length; i++) {
      var e = o.k[i], pk = null;
      if (str(e)) pk = defaultPack(e);
      else if (Array.isArray(e) && e.length === 6 && str(e[0]) && /^[A-Za-z0-9_-]{1,40}$/.test(e[0]) && (e[1] === 'subj' || e[1] === 'acad') &&
        str(e[2]) && cut(e[2], 40) && str(e[3]) && str(e[4]) && Array.isArray(e[5])) {
        pk = { id: e[0], kind: e[1], name: cut(e[2], 40), icon: e[3].slice(0, 8), pic: e[4].slice(0, 20), items: words(e[5]) };
      }
      if (!pk || findPack(packs, pk.id)) return null;
      packs.push(pk);
    }

    var week = {}, d;
    for (d = 1; d <= 5; d++) {
      var row = o.w[d - 1];
      if (!Array.isArray(row) || row.length !== o.c) return null;
      var p = [];
      for (i = 0; i < row.length; i++) {
        if (!isInt(row[i], 0, packs.length)) return null;
        p.push(row[i] ? packs[row[i] - 1].id : null);
      }
      week[d] = { p: p, after: [] };
    }
    for (i = 0; i < o.a.length; i++) {
      var x = o.a[i];
      if (!Array.isArray(x) || x.length !== 4 || !isInt(x[0], 1, 5) || !isInt(x[1], 1, packs.length) || !str(x[2]) || !str(x[3])) return null;
      if (x[2] && !/^\d{2}:\d{2}$/.test(x[2])) return null;
      // 같은 링크를 또 열어도 방과후 id 가 그대로라 이날만 바꾼 것이 이어진다
      week[x[0]].after.push({ id: 'f' + x[0] + '-' + week[x[0]].after.length, packId: packs[x[1] - 1].id, time: x[2], who: cut(x[3], 12) });
    }

    var notes = [];
    for (i = 0; i < o.o.length; i++) {
      var n = o.o[i];
      if (!Array.isArray(n) || n.length !== 5 || !str(n[0]) || !validKey(n[0]) || !str(n[1]) || !Array.isArray(n[2]) || !str(n[3]) || !str(n[4])) return null;
      var its = words(n[2]);
      if (its.length) notes.push({ date: n[0], title: cut(n[1], 40), items: its, memo: cut(n[3], 100), from: cut(n[4], 20) });
    }
    return { name: name, grade: o.g, periods: o.c, week: week, packs: packs, notes: notes,
      guardians: o.u.filter(str).map(function (x) { return cut(x, 12); }).filter(Boolean).slice(0, 8) };
  }
  // 받는 쪽: 그 아이 것만 넣고 다른 아이·기록은 건드리지 않는다. 같은 이름의 아이가 있으면 시간표만 바꾸고 달력 기록은 둔다.
  // 이 폰에서 고친 꾸러미는 덮어쓰지 않고 따로 더한다(다른 아이 가방이 바뀌지 않게). 같은 링크를 또 열어도 늘어나지 않는다.
  function mergeFamily(state, f, newId) {
    var target = f.packs.map(function (p) {
      var cur = findPack(state.packs, p.id);
      if (cur && samePack(cur, p)) return p.id;
      var twin = cur ? state.packs.filter(function (x) { return samePack(x, p); })[0] : null;
      if (twin) return twin.id;
      var id = cur ? newId('p') : p.id;
      var np = { id: id, kind: p.kind, name: p.name, icon: p.icon, pic: p.pic, items: p.items.slice() };
      if (p.sub === true) np.sub = true;   // R-128
      state.packs.push(np);
      return id;
    });
    function mapped(id) {
      for (var i = 0; i < f.packs.length; i++) if (f.packs[i].id === id) return target[i];
      return null;
    }
    var week = {};
    for (var d = 1; d <= 5; d++) {
      week[d] = {
        p: f.week[d].p.map(function (id) { return id ? mapped(id) : null; }),
        after: f.week[d].after.map(function (a) { return { id: a.id, packId: mapped(a.packId), time: a.time, who: a.who }; })
      };
    }
    var kid = state.kids.filter(function (x) { return !x.sample && x.name === f.name; })[0] || null;
    var isNew = !kid;
    if (isNew) {
      kid = { id: newId('k'), name: f.name, grade: f.grade, periods: f.periods, week: week, avatar: 0, bagColor: '--accent' };
      state.kids.push(kid);
    } else {
      kid.grade = f.grade;
      kid.periods = f.periods;
      kid.week = week;
    }
    // 시간표에 적힌 사람도 고를 수 있게 함께 더한다
    var gs = state.settings.guardians;
    var people = f.guardians.slice();
    for (d = 1; d <= 5; d++) week[d].after.forEach(function (a) { if (a.who) people.push(a.who); });
    people.forEach(function (g) { if (gs.indexOf(g) < 0 && gs.length < 8) gs.push(g); });
    // 알림장: 같은 날·같은 이유면 한 장에 이어 붙인다
    f.notes.forEach(function (n) {
      var cur = state.notes.filter(function (x) { return x.kid === kid.id && x.date === n.date && (x.title || '') === n.title; })[0];
      if (cur) {
        cur.items = cur.items.concat(n.items.filter(function (x) { return cur.items.indexOf(x) < 0; })).slice(0, 30);
        if (n.memo) cur.memo = n.memo;
        return;
      }
      var note = { id: newId('n'), kid: kid.id, date: n.date, title: n.title, items: n.items.slice(0, 30) };
      if (n.memo) note.memo = n.memo;
      if (n.from) note.from = n.from;
      state.notes.push(note);
    });
    return { kid: kid, isNew: isNew };
  }

  // ---- R-125 이어서 챙기기 링크: 그날 가방에서 챙긴 표시·뺀 물건을 링크 주소(#b=…) 안에 담아 다른 보호자 폰으로 넘긴다 (서버 없음) ----
  // 담는 꼴: JSON { v:1, n:아이 이름, d:날짜, c:[그날 checks 이름], s:[그날 skips 이름] } → UTF-8 → base64url
  var BAG_NAME_MAX = 40, BAG_LIST_MAX = 200;
  function bagStatePack(state, kid, k) {
    function names(list) {
      return (Array.isArray(list) ? list : []).filter(function (x) { return typeof x === 'string'; }).map(norm)
        .filter(function (x) { return x && x.length <= BAG_NAME_MAX; }).slice(0, BAG_LIST_MAX);
    }
    var ck = checkKey(kid.id, k);
    return b64url(utf8Bytes(JSON.stringify({ v: 1, n: norm(kid.name), d: k,
      c: names(state.checks && state.checks[ck]), s: names(state.skips && state.skips[ck]) })));
  }
  // 링크에서 다시 읽기. 꼴이 틀리면(날짜가 없는 날·배열 아님·글자 아님·이름 40자 초과) null. 받은 값은 믿지 않는다
  function bagStateUnpack(s) {
    var b = unb64url(String(s || ''));
    if (!b) return null;
    var o;
    try { o = JSON.parse(bytesText(b)); } catch (e) { return null; }
    if (!o || o.v !== 1 || typeof o.n !== 'string' || typeof o.d !== 'string' || !validKey(o.d)) return null;
    if (!Array.isArray(o.c) || !Array.isArray(o.s) || o.c.length > BAG_LIST_MAX || o.s.length > BAG_LIST_MAX) return null;
    var name = norm(o.n);
    if (!name || name.length > BAG_NAME_MAX) return null;
    function names(list) {
      var out = [];
      for (var i = 0; i < list.length; i++) {
        if (typeof list[i] !== 'string') return null;
        var n = norm(list[i]);
        if (!n || n.length > BAG_NAME_MAX) return null;
        if (out.indexOf(n) < 0) out.push(n);
      }
      return out;
    }
    var c = names(o.c), sk = names(o.s);
    if (!c || !sk) return null;
    return { n: name, d: o.d, c: c, s: sk };
  }
  // 받는 쪽: 이 폰의 그날 가방(buildBag)에 있는 이름(norm·소문자 비교)만 챙긴 표시에 중복 없이 합친다. 가방에 없는 이름은 버린다.
  // 보낸 쪽이 '내일은 빼기' 한 물건도 이 폰 가방에 있고 아직 챙기지 않았을 때만 그날 뺀 것으로 맞춘다. 같은 링크를 또 열어도 늘어나지 않는다.
  function mergeBagState(state, kid, b) {
    var have = {};
    buildBag(state, kid, b.d).items.forEach(function (it) { have[norm(it.name).toLowerCase()] = it.name; });
    var ck = checkKey(kid.id, b.d);
    if (!state.checks || typeof state.checks !== 'object') state.checks = {};
    var list = Array.isArray(state.checks[ck]) ? state.checks[ck] : [];
    var added = 0, skipped = 0;
    (b.c || []).forEach(function (x) {
      var nm = have[norm(x).toLowerCase()];
      if (!nm || list.indexOf(nm) >= 0) return;
      list.push(nm);
      added++;
    });
    if (list.length) state.checks[ck] = list;
    var sk = (state.skips && Array.isArray(state.skips[ck])) ? state.skips[ck] : [];
    (b.s || []).forEach(function (x) {
      var nm = have[norm(x).toLowerCase()];
      if (!nm || list.indexOf(nm) >= 0 || sk.indexOf(nm) >= 0) return;
      sk.push(nm);
      skipped++;
    });
    if (skipped) {
      if (!state.skips || typeof state.skips !== 'object') state.skips = {};
      state.skips[ck] = sk;
    }
    return { added: added, skipped: skipped };
  }

  // ---- 밤 알림: 다음 날 학교 가는 밤(일~목)마다 울리는 달력 파일 글 (서버 없음, 아이 이름은 넣지 않는다) ----
  // 시작은 todayKey 부터 처음 오는 일~목. UID 를 고정해 시각을 바꿔 다시 넣으면 그 일정을 고치게 한다
  function remindIcs(time, todayKey) {
    var k = todayKey;
    while (dow(k) === 5 || dow(k) === 6) k = addDays(k, 1);
    var stamp = new Date().toISOString().replace(/[-:]|\.\d{3}/g, '');
    return [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//내일 가방//밤 알림//KO',
      'BEGIN:VEVENT',
      'UID:night-reminder@tomorrow-bag',
      'DTSTAMP:' + stamp,
      'DTSTART:' + k.replace(/-/g, '') + 'T' + time.replace(':', '') + '00',
      'DURATION:PT10M',
      'RRULE:FREQ=WEEKLY;BYDAY=SU,MO,TU,WE,TH',
      'SUMMARY:내일 가방 챙기기',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'DESCRIPTION:내일 가방을 챙길 시간이에요',
      'TRIGGER:PT0S',
      'END:VALARM',
      'END:VEVENT',
      'END:VCALENDAR'
    ].join('\r\n') + '\r\n';
  }

  // ---- R-122 내보내기 보관 알림 ----
  // 마지막 내보내기에서 며칠 지났나. 한 적 없거나 날짜가 틀리면 -1, 기기 날짜가 뒤로 가 있으면 0(오늘)
  function exportAge(state, todayKey) {
    var at = state && state.settings && state.settings.lastExportAt;
    if (typeof at !== 'string' || !validKey(at) || !validKey(todayKey)) return -1;
    return Math.max(0, Math.round((fromKey(todayKey) - fromKey(at)) / 86400000));
  }
  // 보관할 때가 됐나: 예시가 아닌 아이가 1명 이상이고 가방 기록이 5줄 이상인데,
  // 내보낸 적이 없거나 마지막 내보내기에서 30일 넘게 지났으면 true
  var BACKUP_DAYS = 30, BACKUP_MIN_HISTORY = 5;
  function backupDue(state, todayKey) {
    if (!state || !Array.isArray(state.kids) || !Array.isArray(state.history)) return false;
    if (!state.kids.some(function (k) { return k && !k.sample; })) return false;
    if (state.history.length < BACKUP_MIN_HISTORY) return false;
    var age = exportAge(state, todayKey);
    return age < 0 || age > BACKUP_DAYS;
  }

  // R-95 물건의 집 안 놓는 곳 (S.places 키는 norm·소문자 이름). 없으면 ''
  function placeOf(S, name) {
    var pl = S && S.places;
    if (!pl || typeof pl !== 'object' || Array.isArray(pl)) return '';
    var v = pl[norm(name).toLowerCase()];
    return typeof v === 'string' ? v : '';
  }

  // R-152 가방 물건을 집 안 놓는 곳(placeOf)마다 묶는다. 묶음은 그 자리 물건이 가방 목록에 처음 나온 차례,
  // 놓는 곳이 없는 물건은 맨 끝 묶음 { place: '' } 하나에. [{ place: '거실 서랍', items: [it, …] }, …]
  function placeGroups(state, bag) {
    var by = {}, order = [], none = [];
    ((bag && bag.items) || []).forEach(function (it) {
      var p = placeOf(state, it && it.name);
      if (!p) { none.push(it); return; }
      if (!by[p]) { by[p] = []; order.push(p); }
      by[p].push(it);
    });
    var out = order.map(function (p) { return { place: p, items: by[p] }; });
    if (none.length) out.push({ place: '', items: none });
    return out;
  }

  // ---- 계산 점검: 기획서 `계산 예시` 와 같은 값을 내는지 ----
  function selfTest() {
    var res = [];
    function eq(name, got, want) { res.push({ name: name, ok: got === want, got: got, want: want }); }
    // 1) 금요일 다음 학교 가는 날은 월요일
    eq('2026-10-30(금) 다음 학교 가는 날', nextSchoolDay('2026-10-30', []), '2026-11-02');
    // 2) 윤년 2월 28일(월) 다음 날은 2월 29일(화)
    eq('2028-02-28(월) 다음 학교 가는 날', nextSchoolDay('2028-02-28', []), '2028-02-29');
    // 3) 연말 + 쉬는 날: 2026-12-31(목) 다음, 2027-01-01(금) 쉬면 2027-01-04(월)
    eq('2026-12-31 다음 (1/1 쉬는 날)', nextSchoolDay('2026-12-31', ['2027-01-01']), '2027-01-04');
    // 3-1) 긴 쉬는 날: 2027-07-19(월)~2027-08-20(금) 평일 25일, 이미 넣은 7/19 는 빼고 24일
    eq('holidayRange 7/20~7/31 평일 10일', holidayRange('2026-07-20', '2026-07-31').length, 10);
    eq('holidayRange 끝이 앞이면 []', holidayRange('2026-07-31', '2026-07-20').length, 0);
    eq('holidayRange 끝을 비우면 하루만', holidayRange('2026-11-17', '').length, 1);
    eq('여름방학 7/19~8/20 평일 25일', holidayRange('2027-07-19', '2027-08-20').length, 25);
    eq('기간 120일 (1/1~4/30)', spanDays('2027-01-01', '2027-04-30'), 120);
    eq('기간 121일 (1/1~5/1)', spanDays('2027-01-01', '2027-05-01'), 121);
    // 이어진 날(사이에 주말만)은 한 묶음: 7/20~7/31 + 따로 떨어진 8/5 → 2묶음, 첫 묶음 10일
    var hg = holidayGroups(['2026-08-05'].concat(holidayRange('2026-07-20', '2026-07-31')));
    eq('쉬는 날 묶음 수', hg.length, 2);
    eq('첫 묶음 날 수', hg[0].length, 10);
    // 6/1~8/31 쉬면 5/31(월) 다음 학교 가는 날은 9/1(수) — 60일보다 긴 쉬는 날도 건너뛴다
    eq('긴 방학 뒤 학교 가는 날', nextSchoolDay('2027-05-31', holidayRange('2027-06-01', '2027-08-31')), '2027-09-01');
    // R-137 학사일정 글: 10/9 한글날(금) + 11/20 재량휴업일(금) + 12/24~2/28 겨울방학(평일 47일) = 49일,
    // 12/23 방학식은 쉬는 날이 아니라 행사, 10월 15일 현장체험학습도 행사
    var sc = parseScheduleText('10/9 한글날, 11/20 재량휴업일\n12월 23일 방학식\n12/24~2/28 겨울방학\n10월 15일 현장체험학습', '2026-10-01');
    eq('학사일정 쉬는 날 수', sc.holidays.length, 49);
    eq('학사일정 겨울방학 끝은 다음 해', sc.holidays[sc.holidays.length - 1], '2027-02-26');
    eq('학사일정 방학식 날은 학교 감', sc.holidays.indexOf('2026-12-23'), -1);
    eq('학사일정 행사 2개', sc.events.map(function (e) { return e.date + ' ' + e.id; }).join(', '), '2026-10-15 e-trip, 2026-12-23 e-end');
    // 4) 합치기: 같은 물병이 1·3교시 체육, 방과후 수영, 매일에서 나오면 한 줄, 출처 4개
    var st = {
      packs: [
        { id: 'A', name: '체육', items: ['체육복', '물병'] },
        { id: 'B', name: '국어', items: ['국어 교과서'] },
        { id: 'C', name: '수영', items: ['수영복', '물병'] }
      ],
      daily: ['물병', '필통'],
      rules: [{ dow: 1, item: '실내화 주머니', on: true }],
      notes: [{ kid: 'k', date: '2026-10-26', items: ['색종이', '필통'] }],
      checks: { 'k|2026-10-26': ['물병', '체육복'] },
      settings: { holidays: [] }
    };
    var kid = { id: 'k', week: { 1: { p: ['A', 'B', 'A'], after: [{ packId: 'C', time: '15:00', who: '아빠' }] } } };
    var bag = buildBag(st, kid, '2026-10-26');
    var bottle = bag.items.filter(function (i) { return i.name === '물병'; })[0];
    eq('합친 물건 수', bag.items.length, 7);
    eq('물병 출처 수', bottle ? bottle.sources.length : 0, 4);
    eq('맨 위 물건 (알림장 먼저)', bag.items[0].name, '색종이');
    eq('알림장 물건 그림', bag.items[0].icon, '📝');
    eq('진행 고리', progress(st, kid, bag).pct, 29); // 2/7 = 28.6% → 29
    eq('물병 그림', bottle ? bottle.pic : '', 'bottle');
    // 4-1a) R-140 늘 가방에 있는 물건: always ['필통'] 이면 누르지 않아도 챙긴 것 → 3/7(43%), 빼면 다시 2/7
    st.always = [' 필통 '];
    var abag = buildBag(st, kid, '2026-10-26');
    var ap = progress(st, kid, abag);
    eq('늘 가방 필통 isAlways', isAlways(st, '필통'), true);
    eq('늘 가방 필통 있으면 진행 3/7', ap.done + '/' + ap.total + ' ' + ap.pct, '3/7 43');
    st.always = [];
    var ap0 = progress(st, kid, buildBag(st, kid, '2026-10-26'));
    eq('늘 가방에서 빼면 진행 2/7', ap0.done + '/' + ap0.total, '2/7');
    delete st.always;
    // 4-1b) R-110 '꾸러미에서 빼기': 꾸러미 items 에서 아예 지운다 (st 는 그대로 두고 사본으로)
    var pst = JSON.parse(JSON.stringify(st));
    pst.packs.forEach(function (p) { p.kind = p.id === 'C' ? 'acad' : 'subj'; });
    eq('물병이 든 꾸러미 (체육·수영)', itemPacks(pst, kid, '2026-10-26', '물병').map(function (p) { return p.name; }).join('|'), '체육|수영');
    eq('매일 물건은 꾸러미 없음', itemPacks(pst, kid, '2026-10-26', '필통').length, 0);
    var pSw = JSON.parse(JSON.stringify(pst));
    packItemOut(pSw.packs.filter(function (p) { return p.name === '수영'; }), '물병');
    var bSw = buildBag(pSw, kid, '2026-10-26').items.filter(function (i) { return i.name === '물병'; })[0];
    eq('수영 꾸러미에서 물병 빼면 출처 3개', bSw ? bSw.sources.length : 0, 3);
    var pPe = JSON.parse(JSON.stringify(pst));
    eq('체육 꾸러미에서 물병 지운 수', packItemOut(pPe.packs.filter(function (p) { return p.name === '체육'; }), '물병'), 1);
    var bPe = buildBag(pPe, kid, '2026-10-26').items.filter(function (i) { return i.name === '물병'; })[0];
    eq('체육 꾸러미에서 물병 빼면 출처 2개 (1·3교시 둘 다 빠짐)', bPe ? bPe.sources.length : 0, 2);
    var pCl = JSON.parse(JSON.stringify(pst));
    packItemOut(itemPacks(pCl, kid, '2026-10-26', '체육복'), '체육복');
    eq('체육복 빼면 물건 수 1 줄어', buildBag(pCl, kid, '2026-10-26').items.length, 6);
    eq('원래 꾸러미는 그대로', st.packs[0].items.length, 2);
    // 4-2) '내일은 빼기': 그날 가방에서만 뺀다 → 6개, 다른 날은 그대로
    st.skips = { 'k|2026-10-26': ['필통'] };
    eq('내일은 빼기 뒤 물건 수', buildBag(st, kid, '2026-10-26').items.length, 6);
    delete st.skips;
    // 4-2b) 늘 학교에 두는 물건: 수업 물건은 모든 날에 빠지고(6개 → 5개), 같은 이름이 알림장에 있으면 남는다
    var ys = { packs: st.packs, daily: st.daily, rules: st.rules, notes: [], checks: {}, settings: st.settings, stay: [' 국어  교과서 '] };
    eq('학교에 두는 물건 비교', isStay(ys, '국어 교과서'), true);
    eq('학교에 두는 물건 뺀 수', buildBag(ys, kid, '2026-10-26').items.length, 5);
    ys.notes = [{ kid: 'k', date: '2026-10-26', items: ['국어 교과서'] }];
    var ybag = buildBag(ys, kid, '2026-10-26');
    eq('알림장에 있으면 남음', ybag.items.length + '|' + ybag.items[0].name + '|' + ybag.items[0].group, '6|국어 교과서|note');
    // 4-2c) 사람이 넣은 목요일 규칙: 그 주 목요일(10/29) 가방에만 들어가고 수요일(10/28)에는 없다
    var rs = { packs: [], daily: [], rules: [{ id: 'r1', dow: 4, item: '영어 단어장', on: true }], notes: [], checks: {}, settings: { holidays: [] } };
    var rhas = function (k) { return buildBag(rs, kid, k).items.some(function (i) { return i.name === '영어 단어장' && i.group === 'rule'; }); };
    eq('목요일 규칙 목요일에 들어감', rhas('2026-10-29'), true);
    eq('목요일 규칙 수요일엔 없음', rhas('2026-10-28'), false);
    // 4-2d) 아이마다 따로: 형(kid.daily·kid.rules 있음)은 독서록·목요일 도서관 책, 동생(없음)은 공용 목록
    var ps = { packs: [], daily: ['필통'], rules: [{ id: 'r1', dow: 4, item: '영어 단어장', on: true }], notes: [], checks: {}, settings: { holidays: [] } };
    var big = { id: 'b', week: kid.week, daily: ['필통', '독서록'], rules: [{ id: 'r2', dow: 4, item: '도서관 책', on: true }] };
    var small = { id: 's', week: kid.week };
    var pnames = function (k, c) { return buildBag(ps, c, k).items.map(function (i) { return i.name; }).join(','); };
    eq('아이마다 따로 — 형 목요일', pnames('2026-10-29', big), '도서관 책,필통,독서록');
    eq('아이마다 따로 — 동생 목요일', pnames('2026-10-29', small), '영어 단어장,필통');
    // 4-3) 어제와 달라진 것: 월 체육(체육복·물병·Pen) → 화 국어(국어 교과서·' pen '). 매일 필통과 대소문자만 다른 pen 은 빠진다
    var ds = { packs: [{ id: 'A', name: '체육', items: ['체육복', '물병', 'Pen'] }, { id: 'B', name: '국어', items: ['국어 교과서', ' pen '] }],
      daily: ['필통'], rules: [], notes: [], checks: {}, settings: { holidays: [] } };
    var dd = bagDiff(ds, { id: 'k', week: { 1: { p: ['A'], after: [] }, 2: { p: ['B'], after: [] } } }, '2026-10-27');
    eq('어제와 달라진 것', dd.add.join(',') + '|' + dd.out.join(','), '국어 교과서|체육복,물병');
    // R-153 앞 학교 가는 날(월 10/26)을 챙긴 적이 없으면 false, checks 1개 또는 history 줄이 있으면 true
    var hpk = { id: 'k' };
    eq('앞날 체크·기록이 없으면 hasPrevBag false', hasPrevBag(ds, hpk, '2026-10-27'), false);
    eq('앞날 checks 가 있으면 hasPrevBag true', hasPrevBag({ checks: { 'k|2026-10-26': ['물병'] }, history: [], settings: { holidays: [] } }, hpk, '2026-10-27'), true);
    eq('앞날 history 만·다른 날·다른 아이', [
      hasPrevBag({ checks: { 'k|2026-10-26': [] }, history: [{ kid: 'k', date: '2026-10-26' }], settings: { holidays: [] } }, hpk, '2026-10-27'),
      hasPrevBag({ checks: { 'k|2026-10-23': ['물병'] }, history: [{ kid: 'j', date: '2026-10-26' }], settings: { holidays: [] } }, hpk, '2026-10-27')].join(','),
      'true,false');
    // 4-4) 어제 넣은 것 그대로: 월요일에 Pen·필통·물병·체육복을 챙겼고 화요일 가방은 국어 교과서·pen·필통·물병.
    //      대소문자만 다른 pen 과 필통은 이어받고, 체육복은 오늘 가방에 없어 빠지고, 물병은 아침 물건이라 빠진다
    var cs = { packs: ds.packs, daily: ['필통', '물병'], rules: [], notes: [], settings: { holidays: [] },
      checks: { 'k|2026-10-26': ['Pen', '필통', '물병', '체육복'] } };
    var ck = { id: 'k', week: { 1: { p: ['A'], after: [] }, 2: { p: ['B'], after: [] } } };
    eq('어제 넣은 것 그대로 수', carryOver(cs, ck, '2026-10-27').length, 3);
    cs.morning = [' 물병 '];
    eq('어제 넣은 것 (아침 물건 뺌)', carryOver(cs, ck, '2026-10-27').join(','), 'pen,필통');
    eq('어제 챙긴 것 없으면 0개', carryOver({ packs: ds.packs, daily: ['필통'], rules: [], notes: [], checks: {}, settings: { holidays: [] } }, ck, '2026-10-27').length, 0);
    // 5) 가방 달력: 10/21 다 챙김, 10/22 덜 챙김, 10/23 다 챙김, 11/2 다 챙김 → 10월 스티커 2장
    var hs = [
      { kid: 'k', date: '2026-10-21', total: 10, done: 10, missed: [] },
      { kid: 'k', date: '2026-10-22', total: 10, done: 8, missed: ['리코더', '물병'] },
      { kid: 'k', date: '2026-10-23', total: 5, done: 5, missed: [] },
      { kid: 'k', date: '2026-11-02', total: 5, done: 5, missed: [] }
    ];
    eq('10월 칭찬 스티커', monthStickers(hs, 'k', '2026-10'), 2);
    eq('스티커는 12가지 안', stickerFor('2026-11-02') >= 0 && stickerFor('2026-11-02') < 12, true);
    // 5-0) 스티커 모음판: 다 챙긴 3일(10/21 5번·10/23 3번·11/2 1번)만, 다른 아이·같은 날 두 줄은 빼고 → 칸 12개 합 3
    var sb0 = stickerBook(hs.concat([{ kid: 'x', date: '2026-10-24', total: 3, done: 3 }, { kid: 'k', date: '2026-10-21', total: 2, done: 2 }]), 'k');
    eq('스티커 모음판', sb0.length + '|' + sb0.reduce(function (a, b) { return a + b; }, 0) + '|' + sb0[5] + sb0[3] + sb0[1], '12|3|111');
    // 5-0a) R-86 스티커 셋 중 고르기: 서로 다른 3개, 같은 날 같은 결과, 첫째는 그날 정해진 스티커
    var sc0 = stickerChoices(hs, 'k', '2026-11-03');
    eq('고를 스티커 3개·중복 없음', sc0.length + '|' + sc0.filter(function (n, i) { return sc0.indexOf(n) === i && validStk(n); }).length + '|' + (sc0[0] === stickerFor('2026-11-03')), '3|3|true');
    eq('고를 스티커 같은 날 같은 결과', stickerChoices(hs, 'k', '2026-11-03').join(','), sc0.join(','));
    // 0장인 번호를 꼭 넣는다: 9번만 못 모은 아이 → 셋 안에 9. 다 모은 아이도 3개
    var hm = [];
    for (var si0 = 0; si0 < 12; si0++) if (si0 !== 9) hm.push({ kid: 'm', date: '2026-09-' + (si0 < 9 ? '0' : '') + (si0 + 1), total: 1, done: 1, missed: [], stk: si0 });
    eq('못 모은 번호를 넣음', stickerChoices(hm, 'm', '2026-11-03').indexOf(9) >= 0, true);
    var hAll = hm.concat([{ kid: 'm', date: '2026-09-20', total: 1, done: 1, missed: [], stk: 9 }]);
    eq('다 모았으면 아무거나 3개', stickerChoices(hAll, 'm', '2026-11-03').length, 3);
    // 고른 스티커(stk)가 있으면 모음판·그날 스티커가 그 번호로: 10/21(정해진 5번)에 7번을 고름
    var hs7 = [{ kid: 'k', date: '2026-10-21', total: 2, done: 2, missed: [], stk: 7 }];
    eq('고른 스티커로 모음판', stickerBook(hs7, 'k')[7] + '|' + stickerBook(hs7, 'k')[5] + '|' + stickerOf(hs7, 'k', '2026-10-21'), '1|0|7');
    eq('틀린 stk 는 정해진 스티커로', stickerOf([{ kid: 'k', date: '2026-10-21', total: 2, done: 2, missed: [], stk: 12 }], 'k', '2026-10-21'), stickerFor('2026-10-21'));
    // 5-0a2) R-92 아이가 챙기고 어른 확인을 기다리는 날(pending)은 모음판·달 스티커·약속 상·연속에서 빠진다
    var hp = [{ kid: 'k', date: '2026-10-21', total: 2, done: 2, missed: [], stk: 7 }, { kid: 'k', date: '2026-10-22', total: 2, done: 2, missed: [], stk: 4, pending: true }];
    var sbp = stickerBook(hp, 'k');
    eq('확인 대기 날은 모음판에서 빠짐', sbp[7] + '|' + sbp[4] + '|' + sbp.reduce(function (a, b) { return a + b; }, 0), '1|0|1');
    eq('확인 대기 날은 달 스티커에서 빠짐', monthStickers(hp, 'k', '2026-10'), 1);
    eq('확인하면(pending false) 다시 셈', monthStickers([{ kid: 'k', date: '2026-10-22', total: 2, done: 2, missed: [], pending: false }], 'k', '2026-10'), 1);
    var hpOk = hp.map(function (h) { var c = {}; for (var x in h) c[x] = h[x]; delete c.pending; return c; });
    eq('확인 대기 날은 약속 상·연속에서 빠짐', goalProgress(hp, 'k', { n: 5, prize: '' }).all + '|' + streak(hp, 'k', '2026-10-22', []) + '|' + streak(hpOk, 'k', '2026-10-22', []), '1|1|2');
    // 5-0b) 약속 상: 5장 약속, 10/22 부터 → 10/23·11/2 두 장(다른 아이·덜 챙긴 날 뺌), 3장 남음, 40%
    var gp0 = goalProgress(hs.concat([{ kid: 'x', date: '2026-10-24', total: 3, done: 3 }]), 'k', { n: 5, prize: '공원', since: '2026-10-22' });
    eq('약속 상 진행', gp0.got + '|' + gp0.left + '|' + gp0.pct + '|' + gp0.done, '2|3|40|false');
    var gp1 = goalProgress(hs, 'k', { n: 2, prize: '' });
    eq('약속 상 채움 (넘쳐도 n까지)', gp1.got + '|' + gp1.all + '|' + gp1.pct + '|' + gp1.done, '2|3|100|true');
    eq('약속 없음', goalProgress(hs, 'k', { n: 0, prize: '' }).pct, 0);
    // 5-1) 물건 그림 찾기: 이름에 든 말로, 한 글자 말은 낱말일 때만, 없으면 가방
    eq('그림 찾기 가위', iconFor('가위').id, 'scissors');
    eq('그림 찾기 실내화 주머니', iconFor('실내화 주머니').id, 'indoor');
    eq('그림 찾기 30cm 자', iconFor('30cm 자').id, 'ruler');
    eq('그림 찾기 연필 두 자루', iconFor('연필 두 자루').id, 'pencil');
    eq('그림 찾기 없는 물건', iconFor('우주선 모형').id, 'bag');
    // R-112 물건 칸 그림 직접 고르기: itemPics 에 고른 그림이 있으면 그 id, 없으면 이름으로 찾은 그림(없는 물건은 가방)
    var picSt = { packs: [], daily: ['우주선 모형'], rules: [], notes: [], checks: {}, settings: { holidays: [] }, itemPics: { '우주선 모형': 'rocket' } };
    var picKid = { id: 'pk', week: { 1: { p: [], after: [] } } };
    var picIt = buildBag(picSt, picKid, '2026-10-26').items.filter(function (i) { return i.name === '우주선 모형'; })[0];
    eq('고른 그림 우주선 모형 → rocket', picIt ? picIt.pic : '', 'rocket');
    eq('picFor 고른 그림', picFor(picSt, ' 우주선  모형 '), 'rocket');
    picSt.itemPics = {};
    var picIt2 = buildBag(picSt, picKid, '2026-10-26').items.filter(function (i) { return i.name === '우주선 모형'; })[0];
    eq('고른 그림 없으면 가방', picIt2 ? picIt2.pic : '', 'bag');
    eq('picFor 고른 그림 없으면 가방', picFor(picSt, '우주선 모형'), 'bag');
    eq('ICONS 에 없는 id 는 쓰지 않음', picFor({ itemPics: { '우주선 모형': 'nope' } }, '우주선 모형'), 'bag');
    // 5-1b) 과목·학원 꾸러미 30개의 pic 은 모두 있는 선 그림 id
    var picIds = {};
    DATA.ICONS.forEach(function (ic) { picIds[ic.id] = true; });
    eq('꾸러미 그림 모두 있음', DATA.SUBJECTS.concat(DATA.ACADEMIES).filter(function (p) { return !picIds[p.pic]; }).length, 0);
    // 5-1b2) 과목 15개는 모두 시간표 칸 색(c, :root 색 변수 이름)이 있고, 5가지 이상 쓴다
    var subjC = {};
    DATA.SUBJECTS.forEach(function (p) { if (/^--[a-z-]+$/.test(p.c || '')) subjC[p.c] = true; });
    eq('과목 칸 색 모두 있음', DATA.SUBJECTS.filter(function (p) { return !/^--[a-z-]+$/.test(p.c || ''); }).length, 0);
    eq('과목 칸 색 5가지 이상', Object.keys(subjC).length >= 5, true);
    // 5-1b3) 과목 15개는 모두 짧은 이름(short, 1~3글자)이 있고 서로 겹치지 않는다 (시간표 칸·미리 보기 글자)
    var subjS = {};
    DATA.SUBJECTS.forEach(function (p) { if (typeof p.short === 'string') subjS[p.short] = true; });
    eq('SUBJECTS short 모두 3글자 이하·겹침 없음', DATA.SUBJECTS.filter(function (p) {
      var n = typeof p.short === 'string' ? Array.from(p.short).length : 0;
      return n < 1 || n > 3;
    }).length + '|' + Object.keys(subjS).length, '0|' + DATA.SUBJECTS.length);
    eq('짧은 이름 예: 창체·받쓰·독서', ['s-cre', 's-dict', 's-read'].map(function (id) {
      return (DATA.SUBJECTS.filter(function (p) { return p.id === id; })[0] || {}).short;
    }).join(','), '창체,받쓰,독서');
    // 5-1c) 행사 12개의 pic 은 모두 있는 선 그림 id, 스티커 12개는 모두 직접 그린 그림(d)이 있다
    eq('행사 그림 모두 있음', DATA.EVENTS.filter(function (e) { return !picIds[e.pic]; }).length, 0);
    eq('스티커 그림 모두 있음', DATA.STICKERS.filter(function (s) { return !s.d; }).length, 0);
    // 5-1d) 빈 목록(ui.js miniEmpty)에 넘기는 그림 id 10개는 모두 있는 선 그림 id, 새 빈 목록 그림 말은 물건 이름 그림을 바꾸지 않는다
    var miniPics = (typeof UI !== 'undefined' && UI.MINI_PICS) || ['bag', 'kid', 'calendar', 'school', 'book', 'pencil', 'bottle', 'search', 'person', 'sun'];
    eq('miniEmpty 그림 id 모두 ICONS에 있음', miniPics.filter(function (id) { return !picIds[id]; }).length, 0);
    eq('miniEmpty 그림 10가지', miniPics.length, 10);
    eq('그림 찾기 아이 이름표', iconFor('아이 이름표').id, 'nametag');
    // 5-2) 자주 덜 챙긴 것: 30일 앞(9/25)·다른 아이·그날(10/26) 기록은 빼고, ' 리코더'·'리코더' 는 같은 것 → 리코더 2, 물병 1
    var mc = missCounts([
      { kid: 'k', date: '2026-09-20', missed: ['리코더'] },
      { kid: 'k', date: '2026-10-20', missed: ['리코더', '물병'] },
      { kid: 'k', date: '2026-10-22', missed: [' 리코더 '] },
      { kid: 'x', date: '2026-10-23', missed: ['리코더'] },
      { kid: 'k', date: '2026-10-26', missed: ['물병'] }
    ], 'k', addDays('2026-10-26', -30), '2026-10-26');
    eq('맨 앞에 놓을 물건 횟수', (mc['리코더'] || 0) + '|' + (mc['물병'] || 0), '2|1');
    // 5-3) 준비물 찾기: '풀' → 풀·딱풀, 자주 쓰는 순이면 많이 넣은 딱풀이 먼저
    eq('준비물 찾기 풀', findSupplies('풀', 'all', 'base').join(','), '풀,딱풀');
    eq('준비물 자주 쓰는 순', findSupplies('풀', 'all', 'often', { '딱풀': 3 })[0], '딱풀');
    (function () {
      // 5-3b) 직접 쓴 준비물: 3번 넣은 '영어 단어 시험지'(한 번은 띄어쓰기가 두 칸이어도 같은 것)가 자주 쓰는 순 맨 앞, '내가 쓴 것' 갈래에 하나
      var st = { notes: [{ items: ['영어 단어 시험지', '딱풀'] }, { items: ['영어 단어  시험지'] }, { items: ['영어 단어 시험지', '줄넘기 급수표'] }] };
      var us = supplyUsage(st);
      eq('직접 쓴 준비물 원래 글자·횟수', us['영어 단어 시험지'].name + '|' + us['영어 단어 시험지'].n, '영어 단어 시험지|3');
      eq('직접 쓴 준비물 자주 쓰는 순 맨 앞', findSupplies('', 'all', 'often', us)[0], '영어 단어 시험지');
      eq('내가 쓴 것 갈래 찾기', findSupplies('시험지', '내가 쓴 것', 'base', us).length, 1);
      eq('내가 쓴 것 갈래에 목록 물건 없음', findSupplies('', MINE_CAT, 'base', us).join(','), '영어 단어 시험지,줄넘기 급수표');
      eq('직접 쓴 준비물 찾는 말 거르기', findSupplies('풀', 'all', 'base', us).join(','), '풀,딱풀');
      eq('다른 갈래에는 직접 쓴 것 없음', findSupplies('시험지', DATA.SUPPLIES[0].cat, 'base', us).length, 0);
      eq('2번 이상만 (접힌 9개)', findSupplies('', MINE_CAT, 'base', us, 2).join(','), '영어 단어 시험지');
    })();
    // 5-4) 알림장 글 뽑기: 날짜 'n월 n일', 긴 말 먼저(딱풀 안의 풀은 안 잡음), '준비물:' 뒤 쉼표·'/'·줄바꿈 말, 중복 없음
    var pn = parseNoteText('[알림장] 11월 3일 준비물: 색종이, 딱풀 / 휴지 심 2개\n체육복', '2026-11-01');
    eq('알림장 글 날짜', pn.date, '2026-11-03');
    eq('알림장 글 준비물 (수량 붙은 같은 물건은 한 칸)', pn.items.join(','), '휴지 심 2개,색종이,체육복,딱풀');
    // R-80) 수량 떼기와 가방 한 칸 합치기
    eq('수량 떼기 n개', JSON.stringify(splitQty('휴지 심 2개')), '{"base":"휴지 심","qty":2}');
    eq('수량 떼기 두 자루', (function (s) { return s.base + '|' + s.qty; })(splitQty('연필 두 자루')), '연필|2');
    eq('수량 떼기 켤레', JSON.stringify(splitQty('실내화 1켤레')), '{"base":"실내화","qty":1}');
    eq('수량 없음', JSON.stringify(splitQty('색종이')), '{"base":"색종이","qty":1}');
    (function () {
      var qk = { id: 'qk', name: 'q', week: {} };
      var qs = { notes: [{ kid: 'qk', date: '2026-11-03', items: ['연필', '휴지 심'] }, { kid: 'qk', date: '2026-11-03', items: ['연필 두 자루', '휴지 심 3개'] }],
        rules: [], daily: [], packs: [], skips: {}, checks: {}, settings: { holidays: [] } };
      var qb = buildBag(qs, qk, '2026-11-03').items;
      eq('수량 붙은 같은 물건 한 칸', qb.map(function (i) { return i.name + 'x' + i.qty; }).join(','), '연필x2,휴지 심x3');
      // 알림장 '휴지 심'+'휴지 심 2개' → 물건 1개·qty 2
      var ts = { notes: [{ kid: 'qk', date: '2026-11-03', items: ['휴지 심', '휴지 심 2개'] }], rules: [], daily: [], packs: [], skips: {}, checks: {}, settings: { holidays: [] } };
      var tb = buildBag(ts, qk, '2026-11-03').items;
      eq('알림장 휴지 심 합친 물건 수·qty', tb.length + '|' + (tb[0] && tb[0].qty), '1|2');
      // 꾸러미 '연필'(2교시) + 알림장 '연필 두 자루' → 한 칸, 출처 둘
      var pkid = { id: 'qp', name: 'p', week: { 2: { p: ['', 'qpk'], after: [] } } };
      var pst = { notes: [{ kid: 'qp', date: '2026-11-03', items: ['연필 두 자루'] }], rules: [], daily: [], skips: {}, checks: {},
        packs: [{ id: 'qpk', name: '국어', icon: '📘', items: ['연필'] }], settings: { holidays: [] } };
      var pb = buildBag(pst, pkid, '2026-11-03').items.filter(function (i) { return i.name === '연필'; });
      eq('꾸러미 연필 + 알림장 연필 두 자루 한 칸', pb.length + '|' + (pb[0] && pb[0].qty) + '|' + (pb[0] && pb[0].sources.length), '1|2|2');
      // R-119 두 아이에게 한 번에 넣은 알림장 → 두 아이 그날 가방에 모두, id 는 따로
      var mk = 0, ka = { id: 'ma', name: 'a', week: {} }, kb2 = { id: 'mb', name: 'b', week: {} };
      var ms2 = { notes: notesForKids(['ma', 'mb', 'ma'], '2026-11-03', '운동회', ['돗자리'], function () { return 'm' + (++mk); }),
        rules: [], daily: [], packs: [], skips: {}, checks: {}, settings: { holidays: [] } };
      var has = function (kd) { return buildBag(ms2, kd, '2026-11-03').items.some(function (i) { return i.name === '돗자리'; }); };
      eq('여러 아이 알림장 두 가방 모두', ms2.notes.length + '|' + has(ka) + '|' + has(kb2) + '|' + (ms2.notes[0].id !== ms2.notes[1].id), '2|true|true|true');
    })();
    eq('알림장 글 모레 (해 넘김)', parseNoteText('모레 현장체험 있어요', '2026-12-31').date, '2027-01-02');
    eq('알림장 글 n/n (다음 해)', parseNoteText('1/5 개학', '2026-12-28').date, '2027-01-05');
    eq('알림장 글 날짜 없음', parseNoteText('준비물 - 모자', '2026-11-01').date, null);
    eq('알림장 글 한 글자 말', parseNoteText('모자, 자세히 보기', '2026-11-01').items.join(','), '모자');
    // 6) 없는 날짜 거르기
    eq('2026-02-30 은 없는 날', validKey('2026-02-30'), false);
    // 7) 며칠 뒤 준비물: 10/26 가방 기준, 그날(10/26)·8일 뒤(11/3)·다른 아이는 빼고 10/28·11/2 두 개, 날짜순
    var up = upcoming({ notes: [
      { kid: 'k', date: '2026-11-02', items: ['돗자리'] },
      { kid: 'k', date: '2026-10-26', items: ['색종이'] },
      { kid: 'k', date: '2026-11-03', items: ['휴지 심'] },
      { kid: 'x', date: '2026-10-27', items: ['풀'] },
      { kid: 'k', date: '2026-10-28', items: ['리코더'] }
    ] }, { id: 'k' }, '2026-10-26', 7);
    eq('며칠 뒤 준비물 수', up.length, 2);
    eq('며칠 뒤 준비물 첫 날', up.length ? up[0].date : '', '2026-10-28');
    eq('살 것 글', buyText(['휴지 심 2개', ' 돗자리 ', '휴지  심 2개', '']), '사 둘 것: 휴지 심 2개, 돗자리');
    eq('살 것 없으면 빈 글', buyText([]), '');
    eq('다 떨어졌어요로 담은 같은 이름은 한 번만', buyText(['풀', 'Glue', ' 풀 ', 'glue', '색종이']), '사 둘 것: 풀, Glue, 색종이');
    // 7-2) 처음 설정 단계: 칸 4개·방과후 1개·체크 1회면 2/3, 칸을 5개로 채우면 셋 다
    var sw = { 1: { p: ['a', 'b', 'c', null], after: [{ id: 'a1' }] }, 2: { p: ['d', null, null, null], after: [] }, 3: { p: [null, null, null, null], after: [] }, 4: { p: [null, null, null, null], after: [] }, 5: { p: [null, null, null, null], after: [] } };
    var sst = { notes: [], checks: { 'k|2026-10-26': ['물병'] }, history: [] };
    var ss = setupSteps(sst, { id: 'k', week: sw });
    eq('처음 설정 끝낸 단계', ss.n + '|' + ss.steps[0].filled + '/' + ss.steps[0].total, '2|4/20');
    sw[2].p[1] = 'e';
    eq('처음 설정 셋 다', setupSteps(sst, { id: 'k', week: sw }).all, true);
    // 8) 선생님 링크: 담은 것을 다시 읽으면 같다 (한글·이모지 포함)
    var tp = teacherUnpack(teacherPack({ c: '2학년 3반', d: '2026-10-27', i: ['색종이', '풀 🧴'], m: '이름 쓰기' }));
    eq('선생님 링크 다시 읽기', tp ? tp.c + '|' + tp.d + '|' + tp.i.join(',') + '|' + tp.m : '', '2학년 3반|2026-10-27|색종이,풀 🧴|이름 쓰기');
    eq('망가진 선생님 링크', teacherUnpack('@@'), null);
    // 9) 부모가 링크를 열면: 10/26 가방에 색종이(알림장)·물병(매일)이 이미 있으면 그 둘은 합치고 풀만 새로, 같은 링크를 또 열면 0개
    var ps = { packs: [], rules: [], daily: ['물병'], checks: {}, settings: { holidays: [] },
      notes: [{ id: 'n1', kid: 'k', date: '2026-10-26', items: ['색종이'] }] };
    var pk = { id: 'k', week: { 1: { p: [], after: [] } } };
    var link = { c: '2학년 3반', d: '2026-10-26', i: ['색종이', ' 물병 ', '풀'], m: '' };
    var m1 = mergeTeacher(ps, pk, link, 'n2');
    eq('링크 받기 새로 넣은 것', m1.added.join(','), '풀');
    eq('링크 받기 합친 것', m1.merged.join(','), '색종이,물병');
    eq('링크 받은 뒤 가방 물건 수', buildBag(ps, pk, '2026-10-26').items.length, 3);
    eq('같은 링크 또 열기', mergeTeacher(ps, pk, link, 'n3').added.length + '|' + ps.notes.length, '0|2');
    // 9-2) 가족에게 보낼 글: 하나라도 남으면 다 챙김 글은 '', 다 챙기면 '하윤이 10월 26일(월) 가방 다 챙겼어요 🎒'
    var dk = { id: 'k', name: '하윤', week: pk.week };
    var dbag = buildBag(ps, dk, '2026-10-26');
    ps.checks[checkKey('k', '2026-10-26')] = ['풀'];
    eq('다 챙김 글 (남은 것 있음)', doneText(ps, dk, dbag), '');
    ps.checks[checkKey('k', '2026-10-26')] = dbag.items.map(function (it) { return it.name; });
    eq('다 챙김 글', doneText(ps, dk, dbag), '하윤이 10월 26일(월) 가방 다 챙겼어요 🎒');
    // 9-3) 데리러 갈 사람 줄: '14:30 태권도 → 아빠' 한 줄만 더한다
    var sb = { date: '2026-11-02', items: [], pickups: [{ time: '14:30', name: '태권도', who: '아빠' }, { time: '16:00', name: '수영', who: '' }] };
    eq('가족 글 둘째 줄', shareText({ checks: {} }, { id: 'k', name: '서아' }, sb), '서아 11월 2일(월) 가방을 챙기고 있어요 🎒\n14:30 태권도 → 아빠');
    // 9-3a) 이날만 바꾸기: 월요일 1교시 체육→국어, 3교시 체육→빈 칸, 수영 → 할머니, 저녁 체육 쉼. 다음 월요일은 그대로
    var es = { packs: st.packs, daily: [], rules: [], notes: [], checks: {}, settings: { holidays: [] },
      dayEdits: { 'k|2026-10-26': { p: { 1: 'B', 3: null }, after: { a1: { who: '할머니', off: false }, a2: { who: '엄마', off: true } } } } };
    var ek = { id: 'k', name: '서아', week: { 1: { p: ['A', 'B', 'A'], after: [{ id: 'a1', packId: 'C', time: '15:00', who: '아빠' }, { id: 'a2', packId: 'A', time: '17:00', who: '엄마' }] } } };
    var eb = buildBag(es, ek, '2026-10-26');
    eq('이날만 수업', eb.periods.join(',') + '|' + eb.changedP.join(','), '국어,국어,|0,2');
    eq('이날만 물건 (국어 교과서·수영복·물병)', eb.items.length, 3);
    eq('이날만 데리러 갈 사람', eb.pickups[0].who + '|' + !!eb.pickups[0].changed, '할머니|true');
    eq('이날만 쉬는 방과후', !!eb.pickups[1].off + '|' + !!eb.pickups[1].changed, 'true|true');
    eq('이날만 가족 글', shareText(es, ek, eb), '서아 10월 26일(월) 가방을 챙기고 있어요 🎒\n15:00 수영 → 할머니\n하교 때 가져올 것: 수영복');
    var eb2 = buildBag(es, ek, '2026-11-02');
    eq('다른 날은 그대로', eb2.periods.join(',') + '|' + eb2.pickups[0].who + '|' + !!eb2.pickups[0].changed, '체육,국어,체육|아빠|false');
    // 9-3b) 아침에 넣을 물건: 4번 가방(7개)에서 물병을 아침에 넣으면, 밤에 나머지 6개만 챙겨도 다 챙김. 기록은 6개 가운데 6개
    var ms = { packs: st.packs, daily: st.daily, rules: st.rules, notes: st.notes, settings: st.settings, morning: [' 물병 '],
      checks: { 'k|2026-10-26': ['색종이', '필통', '실내화 주머니', '체육복', '국어 교과서'] } };
    var mbag = buildBag(ms, kid, '2026-10-26');
    eq('밤 물건 하나 남음', nightDone(ms, kid, mbag), false);
    ms.checks['k|2026-10-26'].push('수영복');
    eq('밤 물건 다 챙김 (물병은 아침에)', nightDone(ms, kid, mbag), true);
    var msn = snapshot(ms, kid, '2026-10-26');
    eq('아침 물건 뺀 기록', msn.done + '/' + msn.total, '6/6');
    eq('아침 물건 없으면 다 챙겨야', nightDone(st, kid, bag), false);
    // 9-4) 학년 기본 시간표: 4학년은 3~4학년 묶음, 4교시로 자르고 지운 꾸러미 칸은 비운다
    var gt = [{ grades: [3, 4], week: { 1: ['a', 'b', 'x', 'a', 'b', 'a'], 2: ['b'], 3: [], 4: [], 5: [] } }];
    var gw = gradeWeek(gt, [{ id: 'a' }, { id: 'b' }], 4, 4);
    eq('학년 기본 시간표 (4교시)', gw[1].join(',') + '|' + gw[2].length, 'a,b,,a|4');
    eq('학년 기본 시간표 (없는 학년)', gradeWeek(gt, [], 1, 6), null);
    // 실제 기본 시간표: 1학년 5교시(수요일 4교시), 3학년 수요일 6교시는 빈 칸
    var full = function (w) { return [1, 2, 3, 4, 5].map(function (d) { return w[d].filter(function (x) { return x; }).length; }).join(','); };
    eq('1학년 기본 시간표 (5교시, 수 4교시)', full(gradeWeek(DATA.TIMETABLES, DATA.SUBJECTS, 1, 5)), '5,5,4,5,5');
    eq('3학년 기본 시간표 (수 6교시 비움)', full(gradeWeek(DATA.TIMETABLES, DATA.SUBJECTS, 3, 6)), '6,6,5,6,6');
    // 9-4b) 받은 시간표 글: 요일 줄만 읽고('수학' 줄은 수요일 아님), 통째 이름·앞 2글자로 맞추고, 못 맞춘 말은 빈 칸, 번호 말은 건너뛴다
    var wpk = DATA.SUBJECTS.map(function (p) { return { id: p.id, kind: 'subj', name: p.name }; }).concat([{ id: 'a-x', kind: 'acad', name: '수영' }]);
    var wt = parseWeekText('[2학년 3반 시간표]\n월: 국어, 수학 / 통합, 안전한 생활\n화요일 - 1교시 체육 2교시 음악 수영\n수학 숙제 있어요\n금) 미술,영어', wpk);
    eq('시간표 글 월', wt ? wt[1].join(',') : '', 's-kor,s-math,s-int,s-safe');
    eq('시간표 글 화 (번호 빼고, 학원은 빈 칸)', wt ? wt[2].map(function (x) { return x || '-'; }).join(',') : '', 's-pe,s-mus,-');
    eq('시간표 글 요일 줄 아님·없는 요일', wt ? wt[3].length + '|' + wt[4].length + '|' + wt[5].join(',') : '', '0|0|s-art,s-eng');
    eq('시간표 글 맞는 칸 없음', parseWeekText('월: 점심, 놀이\n오늘 수학 숙제', wpk), null);
    var wt2 = parseWeekText('월 국어 수학 체육\n화: 영어, 음악', wpk);
    eq('시간표 글 월 3칸·화 2칸', wt2 ? wt2[1].join(',') + '|' + wt2[2].join(',') : '', 's-kor,s-math,s-pe|s-eng,s-mus');
    eq('시간표 글 요일 줄 없음', parseWeekText('국어 수학 체육\n영어, 음악', wpk), null);
    // 9-5) 교시 시간: 기본값과 검사
    var dt = defaultTimes();
    eq('기본 1교시 시간', dt[0].join('~'), '09:00~09:40');
    eq('기본 5교시 시간 (점심 50분 뒤)', dt[4].join('~'), '13:00~13:40');
    eq('기본 7교시 시간', dt[6].join('~'), '14:40~15:20');
    eq('점심 자리', lunchAfter(dt, 6), 3);
    // R-103 지금 교시 (2026-12-07 월요일 기준 시각만 본다)
    eq('09:10 지금 교시', nowPeriod(dt, 6, new Date(2026, 11, 7, 9, 10)), 0);
    eq('12:00 점심이면 지금 교시 없음', nowPeriod(dt, 6, new Date(2026, 11, 7, 12, 0)), -1);
    eq('09:45 쉬는 시간이면 없음', nowPeriod(dt, 6, new Date(2026, 11, 7, 9, 45)), -1);
    eq('14:50 은 6교시 아이에겐 없음(7교시)', nowPeriod(dt, 6, new Date(2026, 11, 7, 14, 50)) + '|' + nowPeriod(dt, 7, new Date(2026, 11, 7, 14, 50)), '-1|6');
    eq('10:00 에 1교시 끝남·2교시 안 끝남', periodDone(dt, 0, new Date(2026, 11, 7, 10, 0)) + '|' + periodDone(dt, 1, new Date(2026, 11, 7, 10, 0)), 'true|false');
    var bt = dt.map(function (x) { return x.slice(); });
    bt[2][0] = '10:20';
    eq('겹친 교시 시간', (checkTimes(bt) || {}).i, 2);
    // 9-6) 가족 링크: 쓰는 꾸러미(없어진 칸·안 쓰는 꾸러미 빼고), 방과후 시각·사람, 오늘부터의 그 아이 알림장만 담는다
    var fas = { packs: [
        { id: 's-kor', kind: 'subj', name: '국어', icon: '📖', pic: 'kor', items: ['국어 교과서', '국어 활동 책', '받아쓰기 공책'] },
        { id: 'pX', kind: 'acad', name: '수영 🏊', icon: '🏊', pic: '', items: ['수영복'] },
        { id: 'pU', kind: 'subj', name: '안 쓰는 과목', icon: '', pic: '', items: ['책'] }
      ],
      notes: [
        { id: 'n4', kid: 'k', date: '2026-11-07', title: '오늘', items: ['풀'] },
        { id: 'n1', kid: 'k', date: '2026-11-08', title: '체험', items: ['돗자리'] },
        { id: 'n2', kid: 'k', date: '2026-11-01', title: '지난', items: ['가위'] },
        { id: 'n3', kid: 'x', date: '2026-11-09', title: '다른 아이', items: ['자'] }
      ],
      settings: { guardians: ['엄마', '아빠'] } };
    var fak = { id: 'k', name: '서아', grade: 2, periods: 4, week: {} };
    for (var fad = 1; fad <= 5; fad++) fak.week[fad] = { p: [null, null, null, null], after: [] };
    fak.week[1].p = ['s-kor', null, 's-kor', 'gone'];
    fak.week[2].after = [{ id: 'a1', packId: 'pX', time: '15:00', who: '아빠' }];
    var fp2 = familyUnpack(familyPack(fas, fak, '2026-11-07'));
    eq('가족 링크 아이', fp2.name + '|' + fp2.grade + '|' + fp2.periods, '서아|2|4');
    eq('가족 링크 시간표', fp2.week[1].p.join(','), 's-kor,,s-kor,');
    eq('가족 링크 방과후', fp2.week[2].after[0].packId + '|' + fp2.week[2].after[0].time + '|' + fp2.week[2].after[0].who, 'pX|15:00|아빠');
    eq('가족 링크 쓰는 꾸러미만', fp2.packs.map(function (p) { return p.id; }).join(','), 's-kor,pX');
    eq('가족 링크 기본 꾸러미 되읽기', fp2.packs[0].items.join(','), '국어 교과서,국어 활동 책,받아쓰기 공책');
    eq('가족 링크 이모지 되읽기', fp2.packs.length > 1 ? fp2.packs[1].name : '', '수영 🏊');
    eq('가족 링크 오늘부터 알림장', fp2.notes.map(function (n) { return n.date; }).join(','), '2026-11-07,2026-11-08');
    eq('가족 링크 데리러 갈 사람', fp2.guardians.join(','), '엄마,아빠');
    eq('망가진 가족 링크', familyUnpack('@@'), null);
    eq('선생님 링크는 가족 링크가 아님', familyUnpack(teacherPack({ c: '2반', d: '2026-11-07', i: ['풀'], m: '' })), null);
    // 9-7) 가족 링크 받기: 같은 이름 아이는 시간표만 바꾸고, 이 폰에서 고친 꾸러미는 그대로 둔 채 따로 더하고, 또 열어도 늘어나지 않는다
    var far = { kids: [{ id: 'z', name: '서아', grade: 1, periods: 6, week: {} }],
      packs: [{ id: 's-kor', kind: 'subj', name: '국어', icon: '📖', pic: 'kor', items: ['내가 고친 책'] }],
      notes: [{ id: 'o1', kid: 'z', date: '2026-11-08', title: '체험', items: ['모자'] }],
      settings: { guardians: ['할머니'] } };
    var fac = 0;
    function faId(p) { fac++; return p + fac; }
    var fam = mergeFamily(far, fp2, faId);
    eq('가족 링크 받기 같은 아이', far.kids.length + '|' + fam.kid.id + '|' + fam.kid.periods + '|' + fam.isNew, '1|z|4|false');
    eq('가족 링크 받기 꾸러미', findPack(far.packs, 's-kor').items[0] + '|' + fam.kid.week[1].p[0] + '|' + far.packs.length, '내가 고친 책|p1|3');
    eq('가족 링크 받기 알림장', far.notes[0].items.join(',') + '|' + far.notes.length, '모자,돗자리|2');
    eq('가족 링크 받기 사람', far.settings.guardians.join(','), '할머니,엄마,아빠');
    mergeFamily(far, fp2, faId);
    eq('같은 가족 링크 또 열기', far.packs.length + '|' + far.notes.length + '|' + far.notes[0].items.length, '3|2|2');
    // 9-7b) R-125 이어서 챙기기 링크: 담은 것을 다시 읽으면 같고, 받는 폰 가방에 없는 이름(색종이)은 합치지 않고, 또 열어도 늘어나지 않는다
    var hs = { packs: [], rules: [], daily: ['물병', '필통', '실내화'], notes: [{ id: 'h1', kid: 'k', date: '2026-10-26', items: ['색종이'] }],
      checks: { 'k|2026-10-26': ['물병', '색종이'] }, skips: { 'k|2026-10-26': ['실내화'] }, settings: { holidays: [] } };
    var hk = { id: 'k', name: '서아', week: { 1: { p: [], after: [] } } };
    var hb = bagStateUnpack(bagStatePack(hs, hk, '2026-10-26'));
    eq('이어서 챙기기 링크 왕복', hb ? hb.n + '|' + hb.d + '|' + hb.c.join(',') + '|' + hb.s.join(',') : '', '서아|2026-10-26|물병,색종이|실내화');
    eq('망가진 이어서 챙기기 링크', bagStateUnpack('@@'), null);
    eq('선생님 링크는 이어서 챙기기 링크가 아님', bagStateUnpack(teacherPack({ c: '2반', d: '2026-10-26', i: ['풀'], m: '' })), null);
    eq('이어서 챙기기 링크 없는 날', bagStateUnpack(b64url(utf8Bytes(JSON.stringify({ v: 1, n: '서아', d: '2026-02-30', c: [], s: [] })))), null);
    eq('이어서 챙기기 링크 41자 이름', bagStateUnpack(b64url(utf8Bytes(JSON.stringify({ v: 1, n: '서아', d: '2026-10-26', c: [new Array(42).join('가')], s: [] })))), null);
    eq('이어서 챙기기 링크 배열 아님', bagStateUnpack(b64url(utf8Bytes(JSON.stringify({ v: 1, n: '서아', d: '2026-10-26', c: '물병', s: [] })))), null);
    var hr = { packs: [], rules: [], daily: ['물병', '필통', '실내화'], notes: [], checks: { 'z|2026-10-26': ['필통'] }, skips: {}, settings: { holidays: [] } };
    var hz = { id: 'z', name: '서아', week: { 1: { p: [], after: [] } } };
    var hm = hb ? mergeBagState(hr, hz, hb) : { added: -1 };
    eq('이어서 챙기기 가방에 없는 이름은 합치지 않음', hm.added + '|' + (hr.checks['z|2026-10-26'] || []).join(','), '1|필통,물병');
    eq('이어서 챙기기 뺀 물건 맞춤', (hr.skips['z|2026-10-26'] || []).join(',') + '|' + buildBag(hr, hz, '2026-10-26').items.length, '실내화|2');
    eq('같은 이어서 챙기기 링크 또 열기', (hb ? mergeBagState(hr, hz, hb).added : -1) + '|' + (hr.checks['z|2026-10-26'] || []).length + '|' + (hr.skips['z|2026-10-26'] || []).length, '0|2|1');
    // 9-8) 밤 알림 달력 파일: 2026-11-08 은 일요일이라 그날부터, 금요일(11/13)이면 일요일(11/15)부터, 줄바꿈은 모두 CRLF
    var ri = remindIcs('21:00', '2026-11-08');
    eq('밤 알림 시작 (일요일은 그날)', ri.indexOf('DTSTART:20261108T210000') >= 0, true);
    eq('밤 알림 요일', ri.indexOf('BYDAY=SU,MO,TU,WE,TH') >= 0, true);
    eq('밤 알림 시작 (금요일은 일요일로)', remindIcs('20:30', '2026-11-13').indexOf('DTSTART:20261115T203000') >= 0, true);
    eq('밤 알림 줄바꿈', ri.replace(/\r\n/g, '').indexOf('\n'), -1);
    // 9-8-2) R-122 내보내기 보관 알림: 아이 1명·가방 기록 5줄일 때 31일 전이면 알리고, 오늘·30일 전이면 알리지 않는다
    function bkState(at, nHist, sample) {
      var hs = [];
      for (var bi = 0; bi < nHist; bi++) hs.push({ kid: 'bk', date: addDays('2026-11-02', bi), total: 3, done: 3, missed: [] });
      var bkKid = { id: 'bk', name: '보관' };
      if (sample) bkKid.sample = true;
      return { kids: [bkKid], history: hs, settings: { lastExportAt: at } };
    }
    eq('보관 알림 31일 전', backupDue(bkState(addDays('2026-12-13', -31), 5), '2026-12-13'), true);
    eq('보관 알림 오늘', backupDue(bkState('2026-12-13', 5), '2026-12-13'), false);
    eq('보관 알림 30일 전', backupDue(bkState(addDays('2026-12-13', -30), 5), '2026-12-13'), false);
    eq('보관 알림 한 적 없음', backupDue(bkState('', 5), '2026-12-13'), true);
    eq('보관 알림 기록 4줄', backupDue(bkState('', 4), '2026-12-13'), false);
    eq('보관 알림 예시 아이만', backupDue(bkState('', 5, true), '2026-12-13'), false);
    eq('마지막 내보내기 며칠 전', exportAge(bkState('2026-12-10', 0), '2026-12-13') + '|' + exportAge(bkState('', 0), '2026-12-13'), '3|-1');
    // 9-9) 연속으로 다 챙긴 날: 2026-11-06(금)·11-09(월)·11-10(화)는 주말을 넘어 이어지고, 11-05(목)은 덜 챙겨 끊긴다
    var skh = [
      { kid: 'k', date: '2026-11-05', total: 5, done: 4 },
      { kid: 'k', date: '2026-11-06', total: 5, done: 5 },
      { kid: 'k', date: '2026-11-09', total: 4, done: 4 },
      { kid: 'k', date: '2026-11-10', total: 6, done: 6 },
      { kid: 'x', date: '2026-11-04', total: 3, done: 3 }
    ];
    eq('연속 다 챙김 (주말 넘어 이어짐)', streak(skh, 'k', '2026-11-10', []), 3);
    eq('연속 다 챙김 (오늘 아직이면 앞 학교 날부터)', streak(skh, 'k', '2026-11-11', []), 3);
    eq('연속 다 챙김 (쉬는 날 건너뜀)', streak(skh.concat([{ kid: 'k', date: '2026-11-12', total: 2, done: 2 }]), 'k', '2026-11-12', ['2026-11-11']), 4);
    eq('연속 다 챙김 (덜 챙긴 날에서 끊김)', streak(skh, 'k', '2026-11-06', []), 1);
    // 9-10) 이번 주 데리러 가기: 일요일(11/08)이면 월~금(11/09~13). 화요일은 이날만 엄마로 바꿈, 목요일은 사람 없음, 금요일은 쉼
    //        둘째 아이(하윤)는 월·수 아빠
    var pws = { kids: [{ id: 'k', name: '서아', week: {} }, { id: 'h', name: '하윤', week: {} }],
      packs: [{ id: 'pX', kind: 'acad', name: '수영', icon: '🏊', items: ['수경'] }, { id: 'pT', kind: 'acad', name: '태권도', icon: '🥋', items: ['도복'] }],
      settings: { holidays: [] }, dayEdits: { 'k|2026-11-10': { after: { a1: { who: '엄마' } } }, 'k|2026-11-13': { after: { a3: { off: true } } } } };
    for (var pwd = 1; pwd <= 5; pwd++) { pws.kids[0].week[pwd] = { p: [], after: [] }; pws.kids[1].week[pwd] = { p: [], after: [] }; }
    pws.kids[0].week[2].after = [{ id: 'a1', packId: 'pX', time: '15:00', who: '아빠' }];
    pws.kids[0].week[4].after = [{ id: 'a2', packId: 'pX', time: '16:00', who: '' }];
    pws.kids[0].week[5].after = [{ id: 'a3', packId: 'pX', time: '14:00', who: '아빠' }];
    pws.kids[1].week[1].after = [{ id: 'b1', packId: 'pT', time: '14:30', who: '아빠' }];
    pws.kids[1].week[3].after = [{ id: 'b2', packId: 'pT', time: '14:30', who: '아빠' }];
    var pw = pickupWeek(pws, '2026-11-08');
    eq('이번 주 데리러 가기 사람', Object.keys(pw).sort().join(','), '아빠,엄마,정하지 않음');
    eq('이번 주 데리러 가기 사람별 수', pw['아빠'].length + '|' + pw['엄마'].length + '|' + pw['정하지 않음'].length, '2|1|1');
    eq('이번 주 데리러 가기 바꾼 사람', pw['엄마'][0].date + '|' + pw['엄마'][0].time + '|' + pw['엄마'][0].kid + '|' + pw['엄마'][0].name, '2026-11-10|15:00|서아|수영');
    eq('이번 주 데리러 가기 아빠 날짜순', pw['아빠'].map(function (p) { return p.date; }).join(','), '2026-11-09,2026-11-11');
    eq('이번 주 데리러 가기 글', pickupWeekText('아빠', pw['아빠']), '아빠 이번 주 데리러 갈 날: 11/9(월) 14:30 하윤 태권도, 11/11(수) 14:30 하윤 태권도');
    // 9-10b) 데리러 갈 사람 겹침: 월(11/09) 하윤 태권도 14:30 아빠 + 서아 수영 15:00 아빠(30분 차이) → 한 묶음.
    //         화(11/10)는 서아가 이날만 엄마라 겹침 없음. 금(11/13) 서아 수영은 쉼이라 빠진다
    var pcs = JSON.parse(JSON.stringify(pws));
    pcs.kids[0].week[1].after = [{ id: 'c1', packId: 'pX', time: '15:00', who: '아빠' }];
    pcs.kids[1].week[2].after = [{ id: 'c2', packId: 'pT', time: '15:20', who: '아빠' }];
    pcs.kids[1].week[5].after = [{ id: 'c3', packId: 'pT', time: '14:10', who: '아빠' }];
    var pc1 = pickupConflicts(pcs, '2026-11-09');
    eq('데리러 갈 사람 겹침', pc1.length + '|' + (pc1[0] ? pc1[0].who + '|' + pc1[0].items.map(function (x) { return x.time + x.kid + x.name; }).join(',') : ''), '1|아빠|14:30하윤태권도,15:00서아수영');
    eq('데리러 갈 사람 겹침 없음 (이날만 엄마·쉼)', pickupConflicts(pcs, '2026-11-10').length + '|' + pickupConflicts(pcs, '2026-11-13').length, '0|0');
    pcs.kids[0].week[1].after[0].time = '15:11';
    eq('데리러 갈 사람 41분 차이는 겹침 아님', pickupConflicts(pcs, '2026-11-09').length, 0);
    // 두 아이 14:30·14:50 아빠면 겹침 1개, 15:30 이면 0개
    pcs.kids[0].week[1].after[0].time = '14:50';
    eq('데리러 갈 사람 14:30·14:50 겹침 1개', pickupConflicts(pcs, '2026-11-09').length, 1);
    pcs.kids[0].week[1].after[0].time = '15:30';
    eq('데리러 갈 사람 14:30·15:30 겹침 0개', pickupConflicts(pcs, '2026-11-09').length, 0);
    // 9-11) 이번 주 가방: 일요일(11/08)이면 월~금. 서아는 화·목 수영(수경), 금요일은 쉼, 수요일 알림장 색종이
    var wbs = { kids: pws.kids, packs: pws.packs, settings: pws.settings, dayEdits: pws.dayEdits,
      notes: [{ id: 'n1', kid: 'k', date: '2026-11-11', title: '', items: ['색종이'] }] };
    var wb = weekBags(wbs, pws.kids[0], '2026-11-08');
    eq('이번 주 가방 길이 5', wb.length, 5);
    // 금요일(11/13)부터, 다음 주 월요일(11/16)이 쉬는 날이면 둘째 날은 다음 주 화요일(11/17)
    var wbf = weekBags({ kids: wbs.kids, packs: wbs.packs, notes: [], settings: { holidays: ['2026-11-16'] } }, pws.kids[0], '2026-11-13');
    eq('이번 주 가방 금요일부터 둘째 날', wbf[0].date + '|' + wbf[1].date + '|' + wbf.length, '2026-11-13|2026-11-17|5');
    eq('이번 주 가방 날짜',wb.map(function (d) { return d.date.slice(5); }).join(','), '11-09,11-10,11-11,11-12,11-13');
    eq('이번 주 가방 물건 수', wb.map(function (d) { return d.total; }).join(','), '0,1,1,1,0');
    eq('이번 주 가방 더 챙길 것·알림장', wb[1].add.join(',') + '|' + wb[2].add.join(',') + '|' + wb[2].notes + '|' + wb[3].notes, '수경|색종이|1|0');
    // 9-12) 빨래해 둘 것: 월 체육(체육복)·화 국어·수 체육이면 화요일(10/27) 가방에서 '체육복은 수요일에 또'.
    //       매일 손수건(수건 말이 들어도 매일 물건)은 빼고, 수요일 체육이 없으면 0개
    var wsK = { id: 'k', week: { 1: { p: ['A'], after: [] }, 2: { p: ['B'], after: [] }, 3: { p: ['A'], after: [] } } };
    var wsS = { packs: ds.packs, daily: ['필통', '손수건'], rules: [], notes: [], checks: {}, settings: { holidays: [] } };
    var wp = washPlan(wsS, wsK, '2026-10-27');
    eq('빨래해 둘 것', wp.map(function (w) { return w.name + '|' + w.date; }).join(','), '체육복|2026-10-28');
    eq('빨래해 둘 것 다시 안 나오면 0', washPlan(wsS, { id: 'k', week: { 1: { p: ['A'], after: [] }, 2: { p: ['B'], after: [] } } }, '2026-10-27').length, 0);
    // 금요일 체육: 학교 가는 날 사흘(화·수·목) 밖이라 0개, 수요일이 쉬는 날이면 사흘이 화·목·금이 되어 금요일
    var wsF = { id: 'k', week: { 1: { p: ['A'], after: [] }, 2: { p: ['B'], after: [] }, 5: { p: ['A'], after: [] } } };
    var wsH = function (hs) { return { packs: ds.packs, daily: [], rules: [], notes: [], checks: {}, settings: { holidays: hs } }; };
    eq('빨래해 둘 것 사흘·쉬는 날', washPlan(wsH([]), wsF, '2026-10-27').length + '|' +
      washPlan(wsH(['2026-10-28']), wsF, '2026-10-27').map(function (w) { return w.date; }).join(','), '0|2026-10-30');
    // 9-12b) 하교 때 집에 가져올 것: 금요일(10/30) kind 'home' 규칙은 가방에 없고 homeItems 에 있다.
    //        그날 체육(체육복)·알림장 도시락은 함께, 겹치는 이름(띄어쓰기·대소문자)은 한 번, 꺼진 규칙·다른 요일은 없다
    var hmS = { packs: ds.packs, daily: ['필통'], notes: [{ kid: 'k', date: '2026-10-30', items: ['도시락', ' 체육복 '] }], checks: {}, settings: { holidays: [] },
      rules: [{ id: 'h1', dow: 5, item: '실내화 집에 가져오기', on: true, kind: 'home' }, { id: 'h2', dow: 5, item: '주말 숙제', on: false, kind: 'home' },
        { id: 'h3', dow: 1, item: '빈 물통', on: true, kind: 'home' }, { id: 'h4', dow: 5, item: '리코더', on: true }] };
    var hmK = { id: 'k', week: { 5: { p: ['A'], after: [] } } };
    var hmBag = buildBag(hmS, hmK, '2026-10-30').items.map(function (it) { return it.name; });
    eq('집에 가져올 것 가방에 없음', hmBag.indexOf('실내화 집에 가져오기') < 0 && hmBag.indexOf('리코더') >= 0, true);
    var hmOf = function (k) { return homeItems(hmS, hmK, k).map(function (h) { return h.name + '/' + h.why; }).join(','); };
    eq('집에 가져올 것', hmOf('2026-10-30'), '실내화 집에 가져오기/금요일,도시락/빈 통,체육복/빨래');
    eq('집에 가져올 것 다른 요일', hmOf('2026-10-29'), '');
    eq('집에 가져올 것 체육 있는 날 체육복', homeItems({ packs: ds.packs, daily: [], rules: [], notes: [], checks: {}, settings: { holidays: [] } },
      { id: 'k', week: { 1: { p: ['A'], after: [] } } }, '2026-10-26').map(function (h) { return h.name; }).join(','), '체육복');
    // R-149 하교 때 가져온 것 표시: homeChecks 가 비었으면 homeLeft 는 homeItems 와 같은 수,
    //        ' 체육복 '(띄어쓰기 다름)을 가져왔다고 표시하면 homeLeft 에서 빠지고 나머지 둘은 남는다
    eq('하교 가져온 것 없으면 homeItems 와 같은 수', homeLeft(hmS, hmK, '2026-10-30').length, homeItems(hmS, hmK, '2026-10-30').length);
    var hlS = JSON.parse(JSON.stringify(hmS));
    hlS.homeChecks = {}; hlS.homeChecks[checkKey('k', '2026-10-30')] = [' 체육복 '];
    eq('체육복 가져옴 표시 뒤 homeLeft', homeLeft(hlS, hmK, '2026-10-30').join(','), '실내화 집에 가져오기,도시락');
    // 9-13) 입고 갈 것: 월요일 체육이면 체육복의 wear 가 true(띄어쓰기·대소문자 달라도), 다른 물건은 false, wear 에서 빼면 false
    var wrS = { packs: ds.packs, daily: ['필통'], rules: [], notes: [], checks: {}, settings: { holidays: [] }, wear: [' 체육복 '] };
    var wrK = { id: 'k', week: { 1: { p: ['A'], after: [] } } };
    var wrOf = function (st) {
      return buildBag(st, wrK, '2026-10-26').items.filter(function (it) { return it.wear; }).map(function (it) { return it.name; }).join(',');
    };
    eq('입고 갈 것 체육 날 체육복', wrOf(wrS), '체육복');
    eq('입고 갈 것 isWear', isWear(wrS, '체육복') + '|' + isWear(wrS, '물병'), 'true|false');
    wrS.wear = [];
    eq('입고 갈 것 빼면 false', wrOf(wrS) + '|' + isWear(wrS, '체육복'), '|false');
    // 9-14) R-89 격주 규칙: 2026-11-02(월) 기준 격주 월요일 '도서관 책' 은 11/02·11/16 가방에 있고 11/09 에는 없다.
    //        매주 규칙(every 없음)은 셋 다 있다. 하교 때(kind home) 격주 규칙도 같은 주에만 나온다
    var bwS = { packs: [], daily: [], notes: [], checks: {}, settings: { holidays: [] },
      rules: [{ id: 'b1', dow: 1, item: '도서관 책', on: true, every: 2, from: '2026-11-02' }, { id: 'b2', dow: 1, item: '실내화 주머니', on: true },
        { id: 'b3', dow: 1, item: '빈 물통', on: true, kind: 'home', every: 2, from: '2026-11-04' }] };
    var bwK = { id: 'k', week: {} };
    var bwHas = function (k, name) { return buildBag(bwS, bwK, k).items.some(function (it) { return it.name === name; }); };
    eq('격주 규칙 11/02 있음', bwHas('2026-11-02', '도서관 책'), true);
    eq('격주 규칙 11/09 없음', bwHas('2026-11-09', '도서관 책'), false);
    eq('격주 규칙 11/16 있음', bwHas('2026-11-16', '도서관 책'), true);
    eq('매주 규칙은 매주', bwHas('2026-11-09', '실내화 주머니') && bwHas('2026-11-16', '실내화 주머니'), true);
    eq('격주 ruleOn 앞 주·매주', ruleOn(bwS.rules[0], '2026-10-19') + '|' + ruleOn(bwS.rules[0], '2026-10-26') + '|' + ruleOn(bwS.rules[1], '2026-11-09'), 'true|false|true');
    var bwHome = function (k) { return homeItems(bwS, bwK, k).filter(function (h) { return h.name === '빈 물통'; }).length; };
    eq('격주 하교 때', bwHome('2026-11-02') + '|' + bwHome('2026-11-09'), '1|0');
    // R-95 놓는 곳: 키는 norm·소문자라 띄어쓰기·대소문자가 달라도 같은 물건으로 찾는다
    var plS = { places: { '리코더': '거실 서랍', 'usb 메모리': '책상 위' } };
    eq('놓는 곳 띄어쓰기 무시', placeOf(plS, '  리코더 '), '거실 서랍');
    eq('놓는 곳 대소문자·띄어쓰기 무시', placeOf(plS, 'USB  메모리'), '책상 위');
    eq('놓는 곳 없으면 빈 글', placeOf(plS, '실내화 주머니') + '|' + placeOf({}, '리코더'), '|');
    // R-152 자리별 묶음: 같은 놓는 곳 물건은 한 묶음, 놓는 곳이 없는 물건은 마지막 묶음
    var pgS = { places: { '리코더': '거실 서랍', '필통': '거실 서랍' } };
    var pgG = placeGroups(pgS, { items: [{ name: '국어 교과서' }, { name: '리코더' }, { name: '물병' }, { name: '필통' }] });
    eq('자리별 첫 묶음 이름·물건 수', pgG[0].place + '|' + pgG[0].items.length, '거실 서랍|2');
    eq('놓는 곳 없는 물건은 마지막 묶음', pgG.length + '|' + pgG[pgG.length - 1].place + '|' + pgG[pgG.length - 1].items.map(function (it) { return it.name; }).join(','), '2||국어 교과서,물병');
    // R-98 쉬는 날에도 가는 방과후: 2026-12-21(월)~12-23(수) 방학. 수요일 수영(onBreak) 은 방학에도 가방 날(국어 교과서는 없고 수영복·매일 물병만),
    //        화요일 태권도(onBreak 없음)는 가방 날이 아니다
    var obS = { packs: [{ id: 'kr', name: '국어', icon: '📕', items: ['국어 교과서'] }, { id: 'tk', name: '태권도', icon: '🥋', items: ['도복'] }, { id: 'sw', name: '수영', icon: '🏊', items: ['수영복'] }],
      daily: ['물병'], notes: [], checks: {}, rules: [{ id: 'o1', dow: 3, item: '실내화', on: true }],
      settings: { holidays: ['2026-12-21', '2026-12-22', '2026-12-23'], switchHour: 18 } };
    var obK = { id: 'ok', week: { 1: { p: [], after: [] }, 2: { p: ['kr'], after: [{ id: 'a2', packId: 'tk', time: '16:00', who: '' }] },
      3: { p: ['kr'], after: [{ id: 'a1', packId: 'sw', time: '15:00', who: '엄마', onBreak: true }] }, 4: { p: [], after: [] }, 5: { p: [], after: [] } } };
    var obB = buildBag(obS, obK, '2026-12-23');
    var obN = obB.items.map(function (it) { return it.name; });
    eq('쉬는 날 수요일 onBreak 수영: 수영복 있고 국어 교과서 없음', (obN.indexOf('수영복') >= 0) + '|' + (obN.indexOf('국어 교과서') >= 0), 'true|false');
    eq('쉬는 날 가방 모양', obN.join(',') + '|' + obB.pickups.length + '|' + obB.breakDay + '|' + obB.school + '|' + obB.periods.length, '수영복,물병|1|true|false|0');
    eq('onBreak 없으면 isBagDay false', isBagDay(obS, obK, '2026-12-22') + '|' + isBagDay(obS, obK, '2026-12-21') + '|' + isBagDay(obS, obK, '2026-12-19') + '|' + isBagDay(obS, obK, '2026-12-24'), 'false|false|false|true');
    eq('쉬는 날 다음·앞 가방 날', nextBagDay(obS, obK, '2026-12-18') + '|' + nextBagDay(obS, obK, '2026-12-23') + '|' + prevBagDay(obS, obK, '2026-12-24'), '2026-12-23|2026-12-24|2026-12-23');
    // R-101 학기별 시간표: 2027-03-02 부터 2학기(수요일 1교시 국어 → 태권도 없음), 2027-09-01 부터 다른 시간표.
    //        그 전 날은 kid.week, from 이 같거나 지난 날은 가장 늦은 from 의 week
    var smA = { 1: { p: [], after: [] }, 2: { p: [], after: [] }, 3: { p: ['kr'], after: [] }, 4: { p: [], after: [] }, 5: { p: [], after: [] } };
    var smB = { 1: { p: [], after: [] }, 2: { p: [], after: [] }, 3: { p: ['tk'], after: [] }, 4: { p: [], after: [] }, 5: { p: [], after: [] } };
    var smK = { id: 'sm', week: obK.week, weeks: [{ from: '2027-09-01', week: smB }, { from: '2027-03-02', week: smA }, { from: '2027-02-30', week: smB }] };
    eq('weekFor 앞날은 kid.week', weekFor(smK, '2027-03-01') === obK.week, true);
    eq('weekFor 시작 날부터', weekFor(smK, '2027-03-02') === smA, true);
    eq('weekFor 가장 늦은 from', weekFor(smK, '2027-09-08') === smB, true);
    eq('weekFor weeks 없으면 kid.week', weekFor(obK, '2027-09-08') === obK.week, true);
    eq('termWeek 시작 날이면 그 시간표', termWeek(smK, '2027-03-02') === smA, true);
    eq('termWeek 지금(빈 값)·없는 날은 kid.week', termWeek(smK, '') === obK.week && termWeek(smK, '2027-03-03') === obK.week, true);
    var smS = { packs: obS.packs, daily: [], notes: [], checks: {}, rules: [], settings: { holidays: [], switchHour: 18 } };
    eq('학기 시간표로 가방', buildBag(smS, smK, '2027-03-03').items.map(function (it) { return it.name; }).join(',') + '|' +
      buildBag(smS, smK, '2027-09-01').items.map(function (it) { return it.name; }).join(','), '국어 교과서|도복');
    // R-104 바뀌는 시간표 만들기(app.js submitTerm 과 같은 차례): 지금 시간표를 깊게 복사해 2027-03-03(수)부터 넣고,
    //        그 시간표의 수요일 1교시만 태권도로 고치면 그날 가방은 도복, 앞 주 수요일은 그대로 국어 교과서, 지금 시간표는 안 바뀐다
    var tmK = { id: 'tm', week: JSON.parse(JSON.stringify(smA)) };
    tmK.weeks = [{ from: '2027-03-03', week: JSON.parse(JSON.stringify(termWeek(tmK, ''))) }];
    termWeek(tmK, '2027-03-03')[3].p[0] = 'tk';
    var tmN = function (k) { return buildBag(smS, tmK, k).items.map(function (it) { return it.name; }).join(','); };
    eq('새 학기 시간표로 바뀐 과목 가방', tmN('2027-02-24') + '|' + tmN('2027-03-03') + '|' + tmK.week[3].p[0], '국어 교과서|도복|kr');
    eq('다음 바뀔 시간표 날', nextWeekFrom(smK, '2027-03-02') + '|' + nextWeekFrom(smK, '2027-09-01'), '2027-09-01|');
    // R-113 하교 시각과 하교 데리러 갈 사람: 기본 교시 시간(5교시 13:00~13:40)에서 월요일(11/02) 1~5교시를 채우면 하교 13:40,
    //        home.who '엄마' 면 가족 글 둘째 줄 '13:40 하교 → 엄마'. 수업 없는 화요일·주말·방학은 null.
    //        같은 엄마가 14:10 수영을 데리러 가면 겹침 1개(하교 포함), 이번 주 엄마 목록에 하교
    var dsS = { packs: obS.packs, daily: [], notes: [], checks: {}, rules: [], settings: { holidays: ['2026-11-09'] } };
    var dsK = { id: 'ds', name: '서아', week: { 1: { p: ['kr', 'kr', 'kr', 'kr', 'kr', null], after: [], home: { who: '엄마' } },
      2: { p: [null, null], after: [] }, 3: { p: ['kr', 'kr', 'kr'], after: [] }, 4: { p: [], after: [] }, 5: { p: [], after: [] } } };
    var dsD = dismissal(dsS, dsK, '2026-11-02');
    eq('하교 시각 5교시 끝 13:40', dsD ? dsD.time : null, '13:40');
    eq('하교 데리러 갈 사람', dsD ? dsD.who : null, '엄마');
    eq('하교 가족 글 둘째 줄', shareText(dsS, dsK, buildBag(dsS, dsK, '2026-11-02')).split('\n')[1], '13:40 하교 → 엄마');
    eq('수업 없는 날 하교 null', dismissal(dsS, dsK, '2026-11-03'), null);
    eq('주말·쉬는 날 하교 null', dismissal(dsS, dsK, '2026-11-07') === null && dismissal(dsS, dsK, '2026-11-09') === null, true);
    var dsW = dismissal(dsS, dsK, '2026-11-04');
    eq('사람 안 정한 날 하교 (3교시 끝 11:20)', dsW ? dsW.time + '|' + dsW.who : null, '11:20|');
    eq('사람 안 정한 날 가족 글은 한 줄', shareText(dsS, dsK, buildBag(dsS, dsK, '2026-11-04')).split('\n').length, 1);
    // R-129 예시 꼴 아이(app.js fillSample): 월~금 5교시까지 채우고 home.who 를 엄마·아빠 번갈아 → 다섯 날 모두 하교 사람이 있다
    var spW = {};
    for (var spD = 1; spD <= 5; spD++) spW[spD] = { p: ['kr', 'kr', 'kr', 'kr', 'kr', null], after: [], home: { who: spD % 2 ? '엄마' : '아빠' } };
    var spK = { id: 'sp', name: '하윤', week: spW };
    eq('예시 꼴 하교 사람 월~금', ['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06'].map(function (d) {
      var x = dismissal(dsS, spK, d); return x ? x.who : '';
    }).join(','), '엄마,아빠,엄마,아빠,엄마');
    var dsC = JSON.parse(JSON.stringify(dsS));
    dsC.kids = [JSON.parse(JSON.stringify(dsK))];
    dsC.kids[0].week[1].after = [{ id: 'ha', packId: 'sw', time: '14:10', who: '엄마' }];
    var dsPc = pickupConflicts(dsC, '2026-11-02');
    eq('하교와 방과후 겹침', dsPc.length + '|' + (dsPc[0] ? dsPc[0].items.map(function (x) { return x.time + x.name; }).join(',') : ''), '1|13:40하교,14:10수영');
    var dsPw = pickupWeek(dsC, '2026-11-01');
    eq('이번 주 엄마 데리러 가기에 하교', (dsPw['엄마'] || []).map(function (x) { return x.date.slice(5) + ' ' + x.time + ' ' + x.name; }).join(','), '11-02 13:40 하교,11-02 14:10 수영');
    // R-128 보조가방: 태권도(sub) 도복·띠 + 매일 물병 + 매일에도 있는 띠 → 물병·띠 책가방, 도복만 보조가방
    var sbS = { packs: [{ id: 'tk', kind: 'acad', name: '태권도', icon: '🥋', items: ['도복', '띠'], sub: true }], daily: ['물병', '띠'],
      notes: [], rules: [], checks: { 'sb|2026-11-02': ['도복'] }, settings: { holidays: [] } };
    var sbK = { id: 'sb', name: '서아', week: { 1: { p: [null], after: [{ id: 'a1', packId: 'tk', time: '15:00', who: '' }] },
      2: { p: [], after: [] }, 3: { p: [], after: [] }, 4: { p: [], after: [] }, 5: { p: [], after: [] } } };
    var sbB = buildBag(sbS, sbK, '2026-11-02');
    function sbOf(n) { var x = sbB.items.filter(function (it) { return it.name === n; })[0]; return x ? x.sub : null; }
    eq('보조가방 물건 표시 (물병·도복·띠)', sbOf('물병') + '|' + sbOf('도복') + '|' + sbOf('띠'), 'false|true|false');
    var sbP = subProgress(sbS, sbK, sbB);
    eq('보조가방 챙김 수', sbP.done + '/' + sbP.total, '1/1');
    eq('가족 글 보조가방 줄', shareText(sbS, sbK, sbB).split('\n').indexOf('보조가방: 도복') > 0, true);
    // R-131 요일 규칙 제안: 목요일(11-05·12·19·26) 알림장 '영어 단어장'(한 번은 '영어 단어장 2권') 4번, 화요일 '리코더' 3번(그중 하나는 30일 전이라 빠져 2번),
    // 금요일 '줄넘기' 3번이지만 이미 금요일 규칙 → 제안은 목 영어 단어장 4 하나
    var rsS = { rules: [{ id: 'r1', dow: 5, item: ' 줄넘기 ', on: true }], notes: [
      { kid: 'rs', date: '2026-11-05', items: ['영어 단어장'] }, { kid: 'rs', date: '2026-11-12', items: ['영어 단어장 2권', '영어 단어장'] },
      { kid: 'rs', date: '2026-11-19', items: ['영어  단어장'] }, { kid: 'rs', date: '2026-11-26', items: ['영어 단어장'] },
      { kid: 'rs', date: '2026-10-27', items: ['리코더'] }, { kid: 'rs', date: '2026-11-10', items: ['리코더'] }, { kid: 'rs', date: '2026-11-17', items: ['리코더'] },
      { kid: 'rs', date: '2026-11-06', items: ['줄넘기'] }, { kid: 'rs', date: '2026-11-13', items: ['줄넘기'] }, { kid: 'rs', date: '2026-11-20', items: ['줄넘기'] },
      { kid: 'zz', date: '2026-11-03', items: ['리코더'] }] };
    var rsK = { id: 'rs', name: '하린' };
    eq('요일 규칙 제안', ruleSuggest(rsS, rsK, '2026-11-27').map(function (s) { return s.dow + s.item + s.n; }).join(','), '4영어 단어장4');
    rsK.rules = [{ id: 'r2', dow: 4, item: '영어 단어장', on: false }];
    eq('요일 규칙 제안 (아이 규칙에 있음 → 줄넘기)', ruleSuggest(rsS, rsK, '2026-11-27').map(function (s) { return s.dow + s.item + s.n; }).join(','), '5줄넘기3');
    var rs3 = { rules: [], notes: [{ kid: 'r3', date: '2026-11-12', items: ['영어 단어장'] }, { kid: 'r3', date: '2026-11-19', items: ['영어 단어장'] },
      { kid: 'r3', date: '2026-11-26', items: ['영어 단어장'] }] };
    var rs3K = { id: 'r3', name: '도윤' };
    var rs3A = ruleSuggest(rs3, rs3K, '2026-11-30');
    eq('목요일 3주 연속 영어 단어장 → 제안 1개', rs3A.length + '|' + (rs3A[0] ? rs3A[0].dow + rs3A[0].item + rs3A[0].n : ''), '1|4영어 단어장3');
    rs3.rules = [{ id: 'r9', dow: 4, item: '영어 단어장', on: true }];
    eq('이미 목요일 규칙이면 제안 0개', ruleSuggest(rs3, rs3K, '2026-11-30').length, 0);
    rs3.rules = []; rs3.ruleNo = ['4|영어 단어장'];
    eq('괜찮아요 한 제안은 0개', ruleSuggest(rs3, rs3K, '2026-11-30').length, 0);
    // R-134 기한 알림장: 11/02(월)~11/06(금) 동의서는 11/04 가방에 있고 11/09 에는 없다. 냈다고 표시하면 11/05 에 없다
    var dvS = { packs: [], daily: [], rules: [], checks: {}, skips: {}, settings: { holidays: [] }, delivered: {},
      notes: [{ id: 'dn', kid: 'dv', date: '2026-11-02', until: '2026-11-06', title: '', items: ['동의서'] }] };
    var dvK = { id: 'dv', week: kid.week };
    var dvHas = function (k) { return buildBag(dvS, dvK, k).items.filter(function (i) { return i.name === '동의서' && i.group === 'note'; })[0] || null; };
    var dv4 = dvHas('2026-11-04');
    eq('기한 동의서 11/04 가방에 있음', !!dv4 + '|' + (dv4 ? dv4.sources.join(',') + '|' + dv4.dues.join(',') : ''), 'true|알림장 · 금요일까지|dn');
    eq('기한 동의서 11/09 에는 없음', dvHas('2026-11-09'), null);
    dvS.delivered['dv|dn'] = ['동의서'];
    eq('냈다고 표시한 뒤 11/05 에 없음', dvHas('2026-11-05'), null);
    eq('기한 없는 알림장은 그날만', buildBag({ packs: [], daily: [], rules: [], settings: { holidays: [] },
      notes: [{ id: 'd1', kid: 'dv', date: '2026-11-02', items: ['색종이'] }] }, dvK, '2026-11-03').items.length, 0);
    eq('쉬는 날 bagDate',bagDate(new Date(2026, 11, 19, 10, 0, 0), obS.settings, obS, obK) + '|' + bagDate(new Date(2026, 11, 19, 10, 0, 0), obS.settings), '2026-12-23|2026-12-24');
    if (typeof QR !== 'undefined') {
      // 10) QR 오류 정정: 1-M 'HELLO WORLD' 데이터 16글자의 오류 정정 10글자
      var hw = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17];
      eq('QR 오류 정정 글자', QR.rsRemainder(hw, QR.rsDivisor(10)).join(','), '196,35,39,119,235,215,231,226,93,23');
      eq('QR 1-M 데이터 글자 수', QR.dataCodewords(1), 16);
      eq('QR 10-M 데이터 글자 수', QR.dataCodewords(10), 216);
      var q = QR.make('ABCDEFGHIJKLMN'); // 14바이트 → 1판(21칸)
      eq('QR 14바이트 판 크기', q ? q.size : 0, 21);
    }
    return res;
  }

  // R-119 알림장·행사를 여러 아이에게: 고른 아이 id 마다 알림장 하나 (id 는 따로, 준비물은 복사)
  function notesForKids(kidIds, date, title, items, uid) {
    var seen = {};
    return (kidIds || []).filter(function (id) { if (!id || seen[id]) return false; seen[id] = 1; return true; })
      .map(function (id) { return { id: uid(), kid: id, date: date, title: title || '', items: (items || []).slice() }; });
  }

  // R-137 학사일정 글 → { holidays: [YYYY-MM-DD…], events: [{date, id}] }
  // 줄(과 쉼표·쌍반점으로 나눈 토막)마다 'n/n'·'n월 n일' 날짜와 '~' 기간(…~n/n, …~n월 n일, …~n일)을 읽는다.
  // 연도는 baseKey 의 해로 잡고, baseKey 60일 앞보다 이르면 다음 해 (학년도: 10월에 넣은 '2/28' 은 다음 해 2월).
  // 기간 끝이 시작보다 앞이면 끝을 다음 해로 ('12/24~2/28').
  // 쉬는 말(방학·휴업·공휴일·쉬는/쉼·대체·개교기념, 공휴일 이름)이 들면 holidays 에 holidayRange(평일만)로.
  // DATA.EVENTS 이름 앞 2글자(방학식·개학식은 '방학식'·'개학')가 들면 events 에 그 토막 첫 날짜로.
  var SCHED_OFF = ['방학', '휴업', '공휴일', '쉬는', '쉼', '대체', '개교기념', '재량', '한글날', '개천절', '성탄절', '크리스마스',
    '설날', '설 연휴', '추석', '어린이날', '현충일', '광복절', '삼일절', '3·1절', '신정', '부처님', '선거일', '연휴'];
  function schedEventKeys() {
    var evs = (typeof DATA !== 'undefined' && DATA && Array.isArray(DATA.EVENTS)) ? DATA.EVENTS : [];
    return evs.map(function (e) {
      var k = String(e.name || '').replace(/\s+/g, '').slice(0, 2);
      if (k === '방학') k = '방학식';   // '겨울방학'(쉬는 날)과 '방학식'(학교 가는 행사 날)을 가른다
      return { id: e.id, key: k };
    }).filter(function (x) { return x.key.length >= 2; });
  }
  function schedKey(m, d, baseKey) {
    m = +m; d = +d;
    if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31)) return null;
    var y = +baseKey.slice(0, 4);
    var k = y + '-' + pad(m) + '-' + pad(d);
    if (!validKey(k) || k < addDays(baseKey, -60)) k = (y + 1) + '-' + pad(m) + '-' + pad(d);
    return validKey(k) ? k : null;
  }
  function nextYearKey(k) {
    var n = (+k.slice(0, 4) + 1) + k.slice(4);
    return validKey(n) ? n : null;
  }
  function parseScheduleText(text, baseKey) {
    var out = { holidays: [], events: [] };
    if (typeof text !== 'string' || !text) return out;
    if (typeof baseKey !== 'string' || !validKey(baseKey)) baseKey = toKey(new Date());
    var hSeen = {}, eSeen = {}, evKeys = schedEventKeys();
    var DATE = /(\d{1,2})\s*(?:\/|월\s*)(\d{1,2})\s*일?/g;
    var RANGE = /^\s*(?:\([^)]{0,4}\))?\s*[~～〜\-–—]\s*(?:(\d{1,2})\s*(?:\/|월\s*))?(\d{1,2})\s*일?/;
    text.slice(0, 5000).split(/\r?\n|[,;，]/).forEach(function (seg) {
      if (!seg || !/\d/.test(seg)) return;
      var spans = [], m;
      DATE.lastIndex = 0;
      while ((m = DATE.exec(seg))) {
        var from = schedKey(m[1], m[2], baseKey);
        if (!from) continue;
        var to = from, rest = seg.slice(DATE.lastIndex), r = RANGE.exec(rest);
        if (r) {
          var em = r[1] ? +r[1] : +m[1], ed = +r[2];
          var cand = schedKey(em, ed, baseKey);
          if (cand && cand < from) cand = nextYearKey(cand);
          if (cand && cand >= from && spanDays(from, cand) <= HOLIDAY_MAX_DAYS) {
            to = cand;
            DATE.lastIndex += r[0].length;
          }
        }
        spans.push({ from: from, to: to });
      }
      if (!spans.length) return;
      var words = seg.replace(DATE, ' ').replace(/\s+/g, '');
      var off = words.replace(/방학식/g, '');
      var isOff = SCHED_OFF.some(function (w) { return off.indexOf(w.replace(/\s+/g, '')) >= 0; });
      if (isOff) {
        spans.forEach(function (s) {
          holidayRange(s.from, s.to).forEach(function (k) { if (!hSeen[k]) { hSeen[k] = 1; out.holidays.push(k); } });
        });
      }
      evKeys.forEach(function (e) {
        if (words.indexOf(e.key) < 0) return;
        var k = spans[0].from + '|' + e.id;
        if (eSeen[k]) return;
        eSeen[k] = 1;
        out.events.push({ date: spans[0].from, id: e.id });
      });
    });
    out.holidays.sort();
    out.events.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    return out;
  }

  // R-131 되풀이되는 알림장 → 요일 규칙 제안: todayKey 앞 28일(todayKey 빼고) 그 아이 알림장에서
  // 같은 요일(월~금)에 같은 물건(splitQty base, norm·소문자)이 다른 날 3번 이상 나오고 아직 그 요일 규칙이 아닌 것
  // → [{dow, item, n}] (n 많은 순, 같으면 요일·이름 순, 최대 3개). 규칙은 buildBag 처럼 kid.rules 가 있으면 그것, 없으면 state.rules
  function ruleSuggest(state, kid, todayKey) {
    if (!state || !kid || !validKey(todayKey)) return [];
    var from = addDays(todayKey, -28);
    var rules = Array.isArray(kid.rules) ? kid.rules : (state.rules || []);
    var have = {};
    rules.forEach(function (r) { if (r && r.dow >= 1 && r.dow <= 5) have[r.dow + '|' + norm(r.item).toLowerCase()] = 1; });
    // '괜찮아요' 한 제안(state.ruleNo, '요일|norm·소문자 이름')은 다시 권하지 않는다
    (Array.isArray(state.ruleNo) ? state.ruleNo : []).forEach(function (x) {
      if (typeof x !== 'string') return;
      var i = x.indexOf('|');
      if (i > 0) have[x.slice(0, i) + '|' + norm(x.slice(i + 1)).toLowerCase()] = 1;
    });
    var cnt = {}, order = [];
    (state.notes || []).forEach(function (n) {
      if (!n || n.kid !== kid.id || typeof n.date !== 'string' || !validKey(n.date)) return;
      if (n.date < from || n.date >= todayKey) return;
      var w = dow(n.date);
      if (w < 1 || w > 5) return;
      (n.items || []).forEach(function (x) {
        var base = splitQty(x).base, low = norm(base).toLowerCase();
        if (!low) return;
        var key = w + '|' + low;
        if (have[key]) return;
        var c = cnt[key];
        if (!c) { c = cnt[key] = { dow: w, item: norm(base), days: {} }; order.push(c); }
        c.days[n.date] = 1;   // 같은 날 여러 번 적혀도 한 번
      });
    });
    return order.map(function (c) { return { dow: c.dow, item: c.item, n: Object.keys(c.days).length }; })
      .filter(function (s) { return s.n >= 3; })
      .sort(function (a, b) { return b.n - a.n || a.dow - b.dow || a.item.localeCompare(b.item); })
      .slice(0, 3);
  }

  return {
    ruleSuggest: ruleSuggest, parseScheduleText: parseScheduleText,
    notesForKids: notesForKids, subProgress: subProgress,
    toKey: toKey, fromKey: fromKey, addDays: addDays, dow: dow, validKey: validKey, placeOf: placeOf, placeGroups: placeGroups,
    holidayRange: holidayRange, holidayGroups: holidayGroups, spanDays: spanDays, HOLIDAY_MAX_DAYS: HOLIDAY_MAX_DAYS,
    isSchoolDay: isSchoolDay, nextSchoolDay: nextSchoolDay, prevSchoolDay: prevSchoolDay, bagDate: bagDate,
    isBagDay: isBagDay, nextBagDay: nextBagDay, prevBagDay: prevBagDay, weekFor: weekFor, termWeek: termWeek, nextWeekFrom: nextWeekFrom,
    label: label, shortLabel: shortLabel, relLabel: relLabel, dayLabel: dayLabel, shortDay: shortDay, nameI: nameI,
    buildBag: buildBag, itemPacks: itemPacks, packItemOut: packItemOut, ruleOn: ruleOn, pickupWeek: pickupWeek, pickupConflicts: pickupConflicts, dismissal: dismissal, HOME_NAME: HOME_NAME, pickupLine: pickupLine, pickupWeekText: pickupWeekText, NO_WHO: NO_WHO, bagDiff: bagDiff, hasPrevBag: hasPrevBag, weekBags: weekBags, washPlan: washPlan, homeItems: homeItems, homeLeft: homeLeft, carryOver: carryOver, progress: progress, isMorning: isMorning, isWear: isWear, isStay: isStay, isAlways: isAlways, nightDone: nightDone, snapshot: snapshot, closePast: closePast, checkKey: checkKey,
    iconFor: iconFor, picFor: picFor, picKey: picKey, isIconId: isIconId, stickerFor: stickerFor, monthStickers: monthStickers, stickerBook: stickerBook, stickerChoices: stickerChoices, stickerOf: stickerOf, validStk: validStk, stickerDay: stickerDay, goalProgress: goalProgress, streak: streak, findSupplies: findSupplies, supplyUsage: supplyUsage, MINE_CAT: MINE_CAT, parseNoteText: parseNoteText,
    missCounts: missCounts, upcoming: upcoming, buyText: buyText,setupSteps: setupSteps, gradeWeek: gradeWeek, parseWeekText: parseWeekText, defaultTimes: defaultTimes, periodTimes: periodTimes, checkTimes: checkTimes, lunchAfter: lunchAfter, nowPeriod: nowPeriod, periodDone: periodDone, MAX_P: MAX_P, shareText: shareText, doneText: doneText, teacherPack: teacherPack, teacherUnpack: teacherUnpack, mergeTeacher: mergeTeacher, familyPack: familyPack, familyUnpack: familyUnpack, mergeFamily: mergeFamily, bagStatePack: bagStatePack, bagStateUnpack: bagStateUnpack, mergeBagState: mergeBagState, remindIcs: remindIcs, backupDue: backupDue, exportAge: exportAge, selfTest: selfTest, findPack: findPack, norm: norm, splitQty: splitQty,
    GROUPS: GROUPS, GROUP_NAME: GROUP_NAME
  };
})();
