/* 내일 가방 — 저장·불러오기·내보내기·가져오기 */
var Store = (function () {
  var KEY = 'tomorrowbag.v1';
  var MAX_NAME = 30;
  // R-106 아이마다 고르는 가방 색: style.css :root 색 변수 이름만 (새 # 색 코드 없음). 첫 값이 기본
  var BAG_COLORS = ['--accent', '--sub', '--gold', '--violet', '--ok', '--accent-deep'];

  function uid(p) {
    return (p || 'x') + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
  }

  function emptyWeek(periods) {
    var w = {};
    for (var d = 1; d <= 5; d++) {
      var p = [];
      for (var i = 0; i < periods; i++) p.push(null);
      w[d] = { p: p, after: [] };
    }
    return w;
  }

  // R-113 요일 하교 데리러 갈 사람 week[d].home = { who: '' }: 객체가 아니면 지우고,
  // who 가 글이 아니거나 12자를 넘으면 '' 로 둔다
  var HOME_WHO_MAX = 12;
  function fillHome(day) {
    if (!day || typeof day !== 'object' || !('home' in day)) return;
    var h = day.home;
    if (!h || typeof h !== 'object' || Array.isArray(h)) { delete day.home; return; }
    if (typeof h.who !== 'string' || Array.from(h.who).length > HOME_WHO_MAX) h.who = '';
  }

  function copyPacks() {
    var out = [];
    DATA.SUBJECTS.forEach(function (s) { out.push({ id: s.id, kind: 'subj', name: s.name, short: s.short, icon: s.icon, pic: s.pic, c: s.c, items: s.items.slice() }); });
    // R-128 학원 꾸러미는 처음부터 보조가방(sub: true)에 넣는다
    DATA.ACADEMIES.forEach(function (s) { out.push({ id: s.id, kind: 'acad', name: s.name, icon: s.icon, pic: s.pic, items: s.items.slice(), sub: true }); });
    return out;
  }

  function defaults() {
    return {
      v: 1,
      kids: [],
      cur: null,
      packs: copyPacks(),
      daily: DATA.DAILY.slice(),
      morning: ['물병', '도시락', '간식'],                   // 아침에 넣을 물건 (밤에는 남아도 다 챙긴 것으로 친다)
      wear: ['체육복'],                                      // 입고 갈 것 (가방에 넣지 않고 전날 밤 꺼내 둔다. 가방 시트 '입고 가요' 쪽)
      stay: [],                                              // 늘 학교에 두는 물건 (알림장에 적히지 않으면 가방에 넣지 않는다)
      always: [],                                            // R-140 늘 가방에 들어 있는 물건 (필통·손수건처럼 꺼내지 않는 것. 누르지 않아도 챙긴 것으로 센다)
      buy: [],                                               // 며칠 뒤 준비물에서 고른 살 것 (복사해 장 보러 간다)
      places: {},                                            // R-95 물건마다 집 안 놓는 곳 { 'norm·소문자 이름': '거실 서랍' } (20자 이하)
      itemPics: {},                                          // R-112 물건마다 부모가 고른 칸 그림 { 'norm·소문자 이름': DATA.ICONS id }
      rules: DATA.RULES.map(function (r) { var o = { id: r.id, dow: r.dow, item: r.item, on: true }; if (r.kind) o.kind = r.kind; return o; }),
      notes: [],
      delivered: {},                                         // R-134 기한 알림장에서 '냈어요' 한 물건 { '아이 id|알림장 id': ['동의서'] } (그 뒤 가방에 넣지 않는다)
      ruleNo: [],                                           // R-131 '알림장에 자주 와요' 에서 '괜찮아요' 한 것 ['요일|norm·소문자 이름'] (다시 권하지 않는다)
      checks: {},
      skips: {},
      homeChecks: {},                                        // R-149 하교 때 집에 가져왔다고 표시한 것 { '아이 id|날짜': ['체육복'] }
      outs: {},                                              // 어제 가방에서 꺼냈다고 표시한 물건 (챙김 수·기록에는 넣지 않는다)
      dayEdits: {},                                          // 이날만 바꾼 것 { '아이|날짜': { p: {교시번호(1부터): 꾸러미 id 또는 null}, after: {방과후 id: {who, off}} } }
      history: [],
      settings: {
        switchHour: 14,
        font: 1,
        reduce: false,
        dark: 'auto',                                        // 화면 색: 'auto'(기기 따라) · true(어둡게) · false(밝게)
        mute: false,
        vibe: true,                                          // 칸을 누를 때 짧은 진동 (진동이 되는 기기만)
        speak: true,                                         // 아이가 챙겨요에서 넣은 물건 이름을 읽어 준다 (기기 음성, 소리가 켜졌을 때만)
        teacher: false,
        holidays: [],
        goal: { n: 0, prize: '' },                           // 스티커 모아 받는 약속 상 (n장 모으면 prize, 0이면 약속 없음. 저장할 때 since 날짜를 붙인다)
        guardians: ['엄마', '아빠'],
        ptimes: Logic.defaultTimes(),                        // 교시마다 [시작, 끝]
        gradeP: { 1: 5, 2: 5, 3: 6, 4: 6, 5: 6, 6: 6 },      // 학년별 교시 수 (새 아이에 쓴다, 1~2학년은 5교시)
        welcomed: false,
        setupDone: false,
        remindAt: '',                                        // 달력 파일로 받은 밤 알림 시각 (받은 적 없으면 '')
        lastExportAt: '',                                    // R-122 마지막으로 내보내기(글 복사·파일로 저장)한 날 YYYY-MM-DD (한 적 없으면 '')
        remindAsked: false,                                  // 다 챙김 창에서 밤 알림을 한 번 권했다
        installAsked: false,                                 // R-90 다 챙김 창에서 홈 화면에 앱 넣기를 한 번 권했다
        inviteAsked: false,                                  // R-96 첫 아이를 넣은 뒤 가족 링크(다른 보호자 폰에도 넣기)를 한 번 열었다
        siblingAsked: false,                                 // R-102 첫 아이 뒤 '다른 아이도 넣기 / 혼자예요' 를 한 번 물었다 (둘 중 하나를 누르면 true)
        firstBagSeen: false,                                // 아이를 넣자마자 보여 준 처음 가방 카드를 닫았다
        coachSeen: false,                                    // 가방 시트에서 처음 한 칸을 눌러 봤다 (누르기 안내를 끈다)
        holdTipSeen: false,                                  // 처음 챙긴 뒤 길게 누르기 말풍선을 봤거나 직접 길게 눌러 봤다
        alwaysAsked: false,                                  // R-144 첫 가방 시트에서 '늘 넣어 두는 것' 고르기 줄을 '다 골랐어요'로 닫았다
        bagOrder: 'group',                                   // R-152 가방 시트 쪽 순서: 'group'(알림장·수업… 쪽별) · 'place'(집 안 놓는 곳 자리별)
        tourSeen: false                                     // 첫 가방 화면 4걸음 안내('예시로 둘러보기' 또는 '시작하기' 뒤)를 끝냈거나 건너뛰었다
      }
    };
  }

  function load() {
    var raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { return { data: defaults(), ok: false }; }
    if (!raw) return { data: defaults(), ok: true };
    try {
      var d = JSON.parse(raw);
      var r = validate(d);
      if (!r.ok) return { data: defaults(), ok: false };
      return { data: fill(d), ok: true };
    } catch (e) {
      return { data: defaults(), ok: false };
    }
  }

  function save(state) {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      return false;
    }
  }

  function clear() {
    try { localStorage.removeItem(KEY); } catch (e) { /* 저장소가 없어도 앱은 돈다 */ }
  }

  // 비어 있는 칸을 처음 값으로 채운다 (예전 판 데이터·가져온 데이터)
  function fill(d) {
    var base = defaults();
    Object.keys(base).forEach(function (k) { if (d[k] === undefined) d[k] = base[k]; });
    Object.keys(base.settings).forEach(function (k) { if (d.settings[k] === undefined) d.settings[k] = base.settings[k]; });
    if (!Array.isArray(d.morning)) d.morning = base.morning.slice();
    d.morning = d.morning.filter(function (x) { return typeof x === 'string' && x.trim(); });
    if (!Array.isArray(d.wear)) d.wear = base.wear.slice();
    d.wear = d.wear.filter(function (x) { return typeof x === 'string' && x.trim(); });
    if (!Array.isArray(d.stay)) d.stay = [];
    d.stay = d.stay.filter(function (x) { return typeof x === 'string' && x.trim(); });
    // R-140 늘 가방에 있는 물건: 배열이 아니면 [], 글자가 아닌 값·빈 글은 거른다
    if (!Array.isArray(d.always)) d.always = [];
    d.always = d.always.filter(function (x) { return typeof x === 'string' && x.trim(); });
    if (!Array.isArray(d.buy)) d.buy = [];
    d.buy = d.buy.filter(function (x) { return typeof x === 'string' && x.trim(); });
    // R-131 다시 권하지 않을 요일 규칙 제안: 배열이 아니면 [], '1~5|이름' 꼴 글만 남긴다
    if (!Array.isArray(d.ruleNo)) d.ruleNo = [];
    d.ruleNo = d.ruleNo.filter(function (x) { return typeof x === 'string' && /^[1-5]\|\S/.test(x); });
    // R-134 기한 알림장: until 이 있는 날(validKey)이 아니거나 가져갈 날(date)보다 앞이면 지운다 → 하루만
    if (Array.isArray(d.notes)) d.notes.forEach(function (n) { fixUntil(n); });
    // R-134 낸 물건: 객체가 아니면 {}. 키는 '아이|알림장 id', 값은 빈 글이 아닌 글만 남긴 배열 (비거나 배열이 아니면 그 키를 지운다)
    var dvIn = d.delivered, dvOut = {};
    if (dvIn && typeof dvIn === 'object' && !Array.isArray(dvIn)) {
      Object.keys(dvIn).forEach(function (k) {
        var v = dvIn[k];
        if (k.indexOf('|') < 1 || !Array.isArray(v)) return;
        v = v.filter(function (x) { return typeof x === 'string' && x.trim(); });
        if (v.length) dvOut[k] = v;
      });
    }
    d.delivered = dvOut;
    // R-95 놓는 곳: 객체가 아니면 {}. 키는 norm·소문자 이름, 값은 norm 한 글(20자 넘으면 자른다). 빈 글·글 아닌 값은 버린다
    var pl = d.places, pOut = {};
    if (pl && typeof pl === 'object' && !Array.isArray(pl)) {
      Object.keys(pl).forEach(function (k) {
        var key = Logic.norm(k).toLowerCase(), v = pl[k];
        if (!key || typeof v !== 'string') return;
        v = Array.from(Logic.norm(v)).slice(0, 20).join('');
        if (v) pOut[key] = v;
      });
    }
    d.places = pOut;
    // R-112 고른 칸 그림: 객체가 아니면 {}. 키는 norm·소문자 이름, 값이 DATA.ICONS 의 id 가 아니면 그 키를 지운다
    var ipIn = d.itemPics, ipOut = {};
    if (ipIn && typeof ipIn === 'object' && !Array.isArray(ipIn)) {
      Object.keys(ipIn).forEach(function (k) {
        var key = Logic.norm(k).toLowerCase(), v = ipIn[k];
        if (key && typeof v === 'string' && Logic.isIconId(v)) ipOut[key] = v;
      });
    }
    d.itemPics = ipOut;
    // 예전 판에 저장한 기본 과목 꾸러미에도 시간표 칸 색과 짧은 이름을 채운다
    // (짧은 이름은 이름을 바꾸지 않은 기본 꾸러미에만. 1~3글자 문자열이 아니면 지워 ui.js shortName 이 앞 3글자를 쓴다)
    d.packs.forEach(function (p) {
      if (!p) return;
      var s = DATA.SUBJECTS.filter(function (x) { return x.id === p.id; })[0];
      if (s && !p.c) p.c = s.c;
      if (p.short !== undefined && !(typeof p.short === 'string' && p.short.trim() && Array.from(p.short).length <= 3)) delete p.short;
      if (s && p.short === undefined && p.name === s.name) p.short = s.short;
      // R-128 보조가방 표시(sub): boolean 이 아니면 지운다 (없으면 책가방)
      if ('sub' in p && typeof p.sub !== 'boolean') delete p.sub;
    });
    if (d.settings.dark !== true && d.settings.dark !== false && d.settings.dark !== 'auto') d.settings.dark = 'auto';
    if (typeof d.settings.vibe !== 'boolean') d.settings.vibe = base.settings.vibe;
    if (typeof d.settings.speak !== 'boolean') d.settings.speak = base.settings.speak;
    if (typeof d.settings.holdTipSeen !== 'boolean') d.settings.holdTipSeen = base.settings.holdTipSeen;
    if (typeof d.settings.tourSeen !== 'boolean') d.settings.tourSeen = base.settings.tourSeen;
    if (typeof d.settings.installAsked !== 'boolean') d.settings.installAsked = false;   // R-90
    if (typeof d.settings.inviteAsked !== 'boolean') d.settings.inviteAsked = false;     // R-96
    if (typeof d.settings.siblingAsked !== 'boolean') d.settings.siblingAsked = false;   // R-102
    if (typeof d.settings.alwaysAsked !== 'boolean') d.settings.alwaysAsked = false;     // R-144
    if (d.settings.bagOrder !== 'group' && d.settings.bagOrder !== 'place') d.settings.bagOrder = 'group';   // R-152
    if (!Array.isArray(d.settings.holidays)) d.settings.holidays = [];
    // 약속 상: n 은 0~60 정수, prize 는 앞뒤 빈칸을 뺀 20자 이하 글, since 는 YYYY-MM-DD 일 때만 남긴다
    var go = d.settings.goal;
    if (!go || typeof go !== 'object' || Array.isArray(go)) go = {};
    var gn = Math.round(+go.n);
    var gz = typeof go.prize === 'string' ? Array.from(go.prize.replace(/\s+/g, ' ').trim()).slice(0, 20).join('') : '';
    d.settings.goal = { n: isFinite(gn) ? Math.max(0, Math.min(60, gn)) : 0, prize: gz };
    if (typeof go.since === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(go.since)) d.settings.goal.since = go.since;
    if (!Array.isArray(d.settings.guardians)) d.settings.guardians = base.settings.guardians.slice();
    if (!/^\d{2}:\d{2}$/.test(d.settings.remindAt)) d.settings.remindAt = '';
    // R-122 마지막 내보내기 날: YYYY-MM-DD 날짜 꼴이 아니면 ''
    if (typeof d.settings.lastExportAt !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d.settings.lastExportAt)) d.settings.lastExportAt = '';
    d.settings.ptimes = Logic.periodTimes(d.settings).map(function (x) { return x.slice(); });
    var gp = d.settings.gradeP;
    if (!gp || typeof gp !== 'object') gp = d.settings.gradeP = {};
    for (var g = 1; g <= 6; g++) if (!(gp[g] >= 4 && gp[g] <= 7)) gp[g] = base.settings.gradeP[g];
    if (typeof d.checks !== 'object' || !d.checks || Array.isArray(d.checks)) d.checks = {};
    if (typeof d.skips !== 'object' || !d.skips || Array.isArray(d.skips)) d.skips = {};
    Object.keys(d.skips).forEach(function (k) { if (!Array.isArray(d.skips[k])) delete d.skips[k]; });
    if (typeof d.outs !== 'object' || !d.outs || Array.isArray(d.outs)) d.outs = {};
    Object.keys(d.outs).forEach(function (k) { if (!Array.isArray(d.outs[k])) delete d.outs[k]; });
    // R-149 하교 때 가져온 것 { Logic.checkKey(아이 id, 날짜): [이름] }: 객체가 아니면 {}, 값이 배열이 아니면 그 키를 지운다
    if (typeof d.homeChecks !== 'object' || !d.homeChecks || Array.isArray(d.homeChecks)) d.homeChecks = {};
    Object.keys(d.homeChecks).forEach(function (k) { if (!Array.isArray(d.homeChecks[k])) delete d.homeChecks[k]; });
    if (typeof d.dayEdits !== 'object' || !d.dayEdits || Array.isArray(d.dayEdits)) d.dayEdits = {};
    Object.keys(d.dayEdits).forEach(function (k) {
      var e = d.dayEdits[k];
      if (!e || typeof e !== 'object' || Array.isArray(e)) { delete d.dayEdits[k]; return; }
      if (!e.p || typeof e.p !== 'object' || Array.isArray(e.p)) e.p = {};
      if (!e.after || typeof e.after !== 'object' || Array.isArray(e.after)) e.after = {};
    });
    d.kids.forEach(function (k) {
      // 아이 얼굴(DATA.STICKERS 번호 0~11): 정수가 아니거나 범위 밖이면 0(반짝 별)
      if (!(typeof k.avatar === 'number' && k.avatar % 1 === 0 && k.avatar >= 0 && k.avatar <= 11)) k.avatar = 0;
      // R-106 가방 색(:root 색 변수 이름 6개 중 하나): 목록 밖이면 '--accent'
      if (BAG_COLORS.indexOf(k.bagColor) < 0) k.bagColor = '--accent';
      if (!k.week) k.week = emptyWeek(k.periods || 6);
      for (var i = 1; i <= 5; i++) {
        if (!k.week[i]) k.week[i] = { p: [], after: [] };
        if (!Array.isArray(k.week[i].p)) k.week[i].p = [];
        if (!Array.isArray(k.week[i].after)) k.week[i].after = [];
        // R-98 방학·쉬는 날에도 가는 방과후(onBreak): boolean 이 아니면 지운다
        k.week[i].after.forEach(function (a) {
          if (a && typeof a === 'object' && 'onBreak' in a && typeof a.onBreak !== 'boolean') delete a.onBreak;
        });
        while (k.week[i].p.length < k.periods) k.week[i].p.push(null);
        fillHome(k.week[i]);
      }
      // R-101 학기별 시간표 미리 넣기: 배열이 아니면 지운다. from 이 없는 날이거나 week 꼴(1~5 요일마다 p·after 배열)이
      // 틀린 항목은 버리고, 남은 것은 교시 칸을 아이 교시 수만큼 채운다. 같은 from 은 앞 것 하나만, from 순으로 둔다
      if ('weeks' in k && !Array.isArray(k.weeks)) delete k.weeks;
      if (Array.isArray(k.weeks)) {
        var seenFrom = {};
        k.weeks = k.weeks.filter(function (e) {
          if (!e || typeof e !== 'object' || typeof e.from !== 'string' || !Logic.validKey(e.from) || seenFrom[e.from]) return false;
          var w = e.week;
          if (!w || typeof w !== 'object' || Array.isArray(w)) return false;
          for (var j = 1; j <= 5; j++) {
            if (!w[j] || typeof w[j] !== 'object' || !Array.isArray(w[j].p) || !Array.isArray(w[j].after)) return false;
          }
          seenFrom[e.from] = true;
          return true;
        });
        k.weeks.forEach(function (e) {
          for (var j = 1; j <= 5; j++) {
            e.week[j].after = e.week[j].after.filter(function (a) { return a && typeof a === 'object'; });
            e.week[j].after.forEach(function (a) { if ('onBreak' in a && typeof a.onBreak !== 'boolean') delete a.onBreak; });
            while (e.week[j].p.length < k.periods) e.week[j].p.push(null);
            fillHome(e.week[j]);
          }
        });
        k.weeks.sort(function (a, b) { return a.from < b.from ? -1 : a.from > b.from ? 1 : 0; });
      }
      // 아이마다 따로 둔 매일·요일 목록: 배열이면 틀린 칸만 거르고, 배열이 아니면(없으면) 지우지 않고 그대로 둔다 → 공용을 쓴다
      if (Array.isArray(k.daily)) k.daily = k.daily.filter(function (x) { return typeof x === 'string' && x.trim(); });
      if (Array.isArray(k.rules)) k.rules = k.rules.filter(function (r) {
        return r && typeof r.item === 'string' && r.item.trim() && r.dow >= 1 && r.dow <= 5;
      });
    });
    // 요일 규칙의 kind('home' = 하교 때 집에 가져올 것)는 그대로 둔다.
    // kind 가 없는 예전 판의 기본 규칙(같은 id·같은 이름)에만 DATA.RULES 의 kind 를 붙인다
    var homeDef = {};
    DATA.RULES.forEach(function (r) { if (r.kind) homeDef[r.id] = r; });
    function markKind(list) {
      if (!Array.isArray(list)) return;
      list.forEach(function (r) {
        var b = r && homeDef[r.id];
        if (b && r.kind === undefined && r.item === b.item) r.kind = b.kind;
      });
    }
    markKind(d.rules);
    d.kids.forEach(function (k) { markKind(k.rules); });
    // R-89 격주 규칙: every 는 1·2 만(아니면 지운다 → 매주), from 은 YYYY-MM-DD 날짜 꼴만(아니면 지운다)
    function fixEvery(list) {
      if (!Array.isArray(list)) return;
      list.forEach(function (r) {
        if (!r || typeof r !== 'object') return;
        if (r.every !== undefined && r.every !== 1 && r.every !== 2) delete r.every;
        if (r.from !== undefined && !(typeof r.from === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.from))) delete r.from;
      });
    }
    fixEvery(d.rules);
    d.kids.forEach(function (k) { fixEvery(k.rules); });
    // R-86 가방 기록의 고른 스티커(stk): 0~11 정수가 아니면 지운다
    if (Array.isArray(d.history)) d.history.forEach(function (h) {
      if (h && typeof h === 'object' && h.stk !== undefined && !validStk(h.stk)) delete h.stk;
      // R-92 아이가 챙긴 날의 어른 확인 대기(pending): boolean 이 아니면 지운다
      if (h && typeof h === 'object' && h.pending !== undefined && typeof h.pending !== 'boolean') delete h.pending;
    });
    return d;
  }

  // R-134 알림장의 until('YYYY-MM-DD'): 있는 날이 아니거나 date 보다 앞이면 지운다
  function fixUntil(n) {
    if (!n || typeof n !== 'object' || !('until' in n)) return;
    if (!(typeof n.until === 'string' && Logic.validKey(n.until) && typeof n.date === 'string' && n.until >= n.date)) delete n.until;
  }

  function validStk(v) {
    return typeof v === 'number' && v % 1 === 0 && v >= 0 && v <= 11;
  }

  function isStrArr(a, max) {
    return Array.isArray(a) && a.every(function (x) { return typeof x === 'string' && x.length <= (max || 60); });
  }

  // 가져오기 전 형식 검사 — 틀린 곳마다 이유를 돌려준다
  function validate(d) {
    var errs = [];
    if (!d || typeof d !== 'object') return { ok: false, errs: ['내일 가방에서 내보낸 글이 아니에요.'] };
    if (d.v !== 1) errs.push('이 앱에서 내보낸 글이 아니거나 다른 판의 글이에요.');
    if (!Array.isArray(d.kids)) errs.push('아이 목록이 없어요.');
    else d.kids.forEach(function (k, i) {
      if (!k || typeof k.name !== 'string' || !k.name.trim()) errs.push((i + 1) + '번째 아이 이름이 비어 있어요.');
      if (k && (typeof k.periods !== 'number' || k.periods < 4 || k.periods > 7)) errs.push((i + 1) + '번째 아이의 교시 수가 4~7이 아니에요.');
    });
    if (!Array.isArray(d.packs)) errs.push('꾸러미 목록이 없어요.');
    else d.packs.forEach(function (p, i) {
      if (!p || typeof p.name !== 'string' || !isStrArr(p.items)) errs.push((i + 1) + '번째 꾸러미의 이름이나 물건 목록이 맞지 않아요.');
    });
    if (d.notes !== undefined && !Array.isArray(d.notes)) errs.push('알림장 목록이 맞지 않아요.');
    else if (Array.isArray(d.notes)) d.notes.forEach(function (n, i) {
      if (!n || !/^\d{4}-\d{2}-\d{2}$/.test(n.date) || !isStrArr(n.items)) errs.push((i + 1) + '번째 알림장의 날짜나 준비물이 맞지 않아요.');
      else fixUntil(n);   // R-134 틀린 기한은 지우고 하루만 가져가는 알림장으로 둔다
    });
    if (d.history !== undefined && !Array.isArray(d.history)) errs.push('가방 달력 기록이 맞지 않아요.');
    else if (Array.isArray(d.history)) d.history.forEach(function (h, i) {
      if (!h || !/^\d{4}-\d{2}-\d{2}$/.test(h.date) || typeof h.total !== 'number' || typeof h.done !== 'number' || !isStrArr(h.missed)) {
        errs.push((i + 1) + '번째 가방 기록의 날짜나 개수가 맞지 않아요.');
      }
      // R-86 고른 스티커 번호(stk)는 0~11 정수일 때만 남긴다 (틀리면 지우고 날짜로 정한 스티커를 쓴다)
      else {
        if (h.stk !== undefined && !validStk(h.stk)) delete h.stk;
        // R-92 어른 확인 대기(pending)는 true/false 일 때만 남긴다
        if (h.pending !== undefined && typeof h.pending !== 'boolean') delete h.pending;
      }
    });
    if (d.checks !== undefined && (typeof d.checks !== 'object' || Array.isArray(d.checks))) errs.push('챙긴 표시가 맞지 않아요.');
    if (d.skips !== undefined && (typeof d.skips !== 'object' || !d.skips || Array.isArray(d.skips))) errs.push('뺀 물건 표시가 맞지 않아요.');
    if (!d.settings || typeof d.settings !== 'object') errs.push('설정이 없어요.');
    return { ok: errs.length === 0, errs: errs.slice(0, 6) };
  }

  function exportText(state) {
    return JSON.stringify(state);
  }

  function parseImport(text) {
    var t = (text || '').trim();
    if (!t) return { ok: false, errs: ['붙여 넣은 글이 없어요.'] };
    var d;
    try { d = JSON.parse(t); } catch (e) { return { ok: false, errs: ['글이 잘렸거나 다른 글이에요. 내보내기 글을 처음부터 끝까지 붙여 넣어 주세요.'] }; }
    var r = validate(d);
    if (!r.ok) return r;
    return { ok: true, data: fill(d) };
  }

  return {
    load: load, save: save, clear: clear, defaults: defaults, emptyWeek: emptyWeek,
    exportText: exportText, parseImport: parseImport, validate: validate, uid: uid, MAX_NAME: MAX_NAME,
    BAG_COLORS: BAG_COLORS
  };
})();
