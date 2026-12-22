/* 내일 가방 — 상태와 동작 */
(function () {
  var $ = UI.$;
  var S = null;                 // 저장되는 데이터
  var V = {                     // 화면 상태 (저장하지 않음)
    screen: 'bag', offset: 0, pg: {}, kidMode: false, cal: null,
    kidOne: false,                                         // R-143 아이가 챙겨요에서 물건을 하나씩 크게 볼지 ('하나씩' 칩)
    term: '',                                              // R-104 시간표 탭에서 고른 학기 시간표 시작 날 ('' = 지금)
    noteQ: '', noteCat: 'all', noteSort: 'base',          // 알림장 준비물 찾기·거르기·순서
    noteMore: false,                                       // 알림장 '더 찾기' 펼침 (열 때마다 접힘)
    cell: null, after: null, day: null, note: null, pack: null, eventPick: null, eventKids: [], kidEdit: null, teach: null,
    edit: null,                                            // 이날만 바꾸기 시트 { k: 날짜, off: {방과후 id: true} }
    kidStep: 1,                                            // 아이 넣기 시트의 걸음 (1 이름·학년·기본 시간표, 2 방과후, 3 오늘 알림장)
    kidAfter: null,                                        // 아이 넣기 시트의 방과후 고르기 { pack, days, who, list: 넣어 둔 것 }
    tplCell: null, tplEdits: {},                           // 아이 넣기 1단계 미리 보기: 고르는 중인 칸 {d, i}, 고친 칸 {'d-i': 꾸러미 id | null}
    kidNote: null,                                         // 아이 넣기 3단계 오늘 알림장에서 칩으로 고른 준비물 [이름] (새 아이일 때만, 글은 저장할 때 읽는다)
    times: null, help: null,                               // 교시 시간 시트, 도움말 (쪽 번호와 찍어 둔 화면)
    family: null,                                          // 가족 링크 시트 { name, link }
    firstBag: false,                                       // 기본 시간표로 아이를 막 넣었다 → 가방 화면에 처음 가방 카드
    invite: null,                                          // R-96 처음 넣은 내 아이 id → 처음 가방 카드·처음 설정 카드 맨 아래에 '다른 보호자 폰에도 넣기'
    tour: null,                                            // 첫 둘러보기 걸음 (0~3, 안 하는 중이면 null)
    welcomeTry: [],                                        // R-132 처음 안내 눌러 보기에서 가방에 넣은 그림 id (저장하지 않음)
    dscope: null                                           // 매일 · 요일 시트에서 고르는 목록: null 모든 아이 공용, 아이 id 면 그 아이 목록
  };
  var undoSnap = null;
  var confirmFn = null;

  // ---- 저장 ----
  function save() {
    var ok = Store.save(S);
    $('store-warn').classList.toggle('on', !ok);
    return ok;
  }
  function rememberUndo() { undoSnap = JSON.stringify(S); }
  function doUndo() {
    if (!undoSnap) return;
    S = JSON.parse(undoSnap);
    undoSnap = null;
    if (V.tour !== null) { V.tour = null; UI.hideTour(); S.settings.tourSeen = true; }   // 예시를 되돌리면 둘러보기도 끝낸다
    save();
    UI.hideToast();
    renderAll();
    UI.toast('되돌렸어요');
  }

  function now() { return new Date(); }
  function todayKey() { return Logic.toKey(now()); }
  function curKid() {
    for (var i = 0; i < S.kids.length; i++) if (S.kids[i].id === S.cur) return S.kids[i];
    return S.kids[0] || null;
  }
  function bagKey() {
    // R-98 쉬는 날에도 가는 방과후가 있는 날도 가방 날로 넘긴다 (아이가 없으면 학교 가는 날)
    var kid = curKid();
    var k = Logic.bagDate(now(), S.settings, S, kid);
    var n = V.offset;
    while (n > 0) { k = Logic.nextBagDay(S, kid, k); n--; }
    while (n < 0) { k = Logic.prevBagDay(S, kid, k); n++; }
    return k;
  }
  function relWord(k) {
    var r = Logic.relLabel(k, todayKey());
    return (r === '오늘' || r === '내일') ? r : '이날';
  }

  // ---- 그리기 ----
  // 기기 어두운 화면 설정 (matchMedia 가 없는 브라우저는 null → 밝게)
  var darkMQ = null;
  try { darkMQ = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null; } catch (e) { darkMQ = null; }
  function isDark() {
    var d = S.settings.dark;
    if (d === 'auto') return !!(darkMQ && darkMQ.matches);
    return d === true;
  }
  function applySettings() {
    document.body.classList.toggle('dark', isDark());
    document.body.classList.toggle('reduce', !!S.settings.reduce);
    document.documentElement.style.setProperty('--k', String(S.settings.font || 1));
    // R-118 글자 크기가 바뀌면 탭 넓이·자리도 바뀔 수 있어 고른 탭 알약을 다시 맞춘다 (한 박자 뒤에도 한 번 더)
    UI.placeTabInd();
    if (window.requestAnimationFrame) window.requestAnimationFrame(function () { UI.placeTabInd(); });
  }
  function renderAll() {
    var kid = curKid();
    if (kid) S.cur = kid.id;
    // 처음 설정 3단계를 다 끝내면 안내 카드를 다시 띄우지 않는다 (예시 아이로는 끝내지 않는다)
    if (kid && !kid.sample && !S.settings.setupDone && Logic.setupSteps(S, kid).all) {
      S.settings.setupDone = true;
      save();
    }
    applySettings();
    UI.renderKids(S);
    var t = todayKey();
    UI.renderBag(S, V, kid, bagKey(), t);
    UI.renderWeek(S, V, kid, t);
    UI.renderPacks(S, V);
    UI.renderMore(S, kid);
    // 가방 탭 배지: 지금 아이의 오늘 밤 가방에 남은 물건 수 (밤 물건을 다 챙겼으면 0)
    var left = 0;
    if (kid) {
      var tbag = Logic.buildBag(S, kid, Logic.bagDate(new Date(), S.settings, S, kid));
      var tpr = Logic.progress(S, kid, tbag);
      left = Logic.nightDone(S, kid, tbag) ? 0 : tpr.total - tpr.done;
    }
    UI.setTabBadge(left);
    if (kid && UI.isOpen('sheet-upcoming')) UI.renderUpcoming(S, kid, bagKey(), t);
    if (kid && UI.isOpen('sheet-weekbag')) UI.renderWeekBag(S, kid, Logic.bagDate(now(), S.settings), t);
    // 열려 있는 시트도 새 데이터로
    if (UI.isOpen('sheet-bag')) {
      if (kid) UI.renderBagSheet(S, V, kid, Logic.buildBag(S, kid, bagKey()));
      else UI.closeSheet('sheet-bag');
    }
    if (UI.isOpen('sheet-kids')) UI.renderKidsSheet(S);
    if (UI.isOpen('sheet-guard')) UI.renderGuards(S);
    // R-113 하교 사람 시트: 그 위에서 사람을 넣거나 빼면 칩을 다시 그린다
    if (UI.isOpen('sheet-homewho')) {
      if (kid && V.homeWho) UI.renderHomeWho(S, kid, V.homeWho.k, V.homeWho.d);
      else UI.closeSheet('sheet-homewho');
    }
    if (UI.isOpen('sheet-days')) UI.renderDays(S, t);
    if (UI.isOpen('sheet-daily')) UI.renderDaily(S, dScopeKid() ? V.dscope : null);
    if (UI.isOpen('sheet-day') && kid && V.day) UI.renderDay(S, kid, V.day, viewWeek(kid));
    if (UI.isOpen('sheet-cal') && V.cal) UI.renderCal(S, kid, V.cal);
    if (UI.isOpen('sheet-look')) UI.renderLook(S);
  }

  function go(name) {
    if (['bag', 'week', 'packs', 'more'].indexOf(name) < 0) name = 'bag';
    V.screen = name;
    UI.show(name);
  }

  function openSheet(id) { UI.openSheet(id); }
  // 닫아도 되는 창인지 (처음 안내, 아이가 챙겨요 중인 가방 시트는 닫히지 않는다)
  function canClose(el) {
    if (!el || el.id === 'ov-welcome') return false;
    if (el.id === 'sheet-bag' && V.kidMode) return false;   // 아이가 챙겨요: 어른이 끄기 전에는 닫히지 않는다
    return true;
  }
  // R-93 popClosing: 뒤로가기(popstate)로 닫는 중이면 기록이 이미 한 칸 빠졌으니 다시 back 하지 않는다
  var popClosing = false, popSkip = 0;
  function closeEl(el) {
    if (el.id === 'sheet-kid' && !V.kidEdit) saveKidDraft();   // R-114 ✕·바깥·Esc·끌어내리기·뒤로가기로 닫아도 다음에 이어서
    UI.closeSheet(el.id);
    if (el.id === 'ov-confirm') confirmFn = null;
    if (el.id === 'sheet-bag') { UI.hideBubble(); UI.showBsMenu(false); }
    // ✕·바깥 누르기·Esc·끌어내리기로 닫으면 이 시트가 쌓은 기록 한 칸을 지운다 (맨 위 기록이 이 시트일 때만)
    if (!popClosing) {
      try {
        var st = history.state;
        if (st && st.sheet === el.id) { popSkip++; history.back(); }   // 이 back 이 부르는 popstate 는 onPop 이 버린다
      } catch (e) { /* file:// 등 기록을 못 쓰는 곳이면 그냥 닫는다 */ }
    }
  }
  function closeTop() {
    if (V.tour !== null) { endTour(); return true; }   // 예시 둘러보기가 맨 위 (Esc 로도 끝내고 다시 띄우지 않는다)
    var on = UI.openSheets();
    if (!on.length) return false;
    var el = on[on.length - 1];
    if (!canClose(el)) return false;
    closeEl(el);
    return true;
  }

  // R-93 휴대폰 뒤로가기: 열린 시트가 있으면 closeTop() 과 같은 규칙으로 맨 위 시트만 닫는다.
  // 닫으면 안 되는 창(처음 안내, 아이가 챙겨요 중 가방 시트)이면 기록을 다시 넣어 앱을 떠나지 않게 막는다.
  var popHash = '';
  function onPop(e) {
    var h = location.hash || '';
    if (popSkip > 0) { popSkip--; popHash = h; return; }   // closeEl 이 스스로 부른 history.back()
    if (h !== popHash) { popHash = h; return; }   // 가족·선생님 링크(#f= #t=)·clearHash 로 주소가 바뀐 것은 hashchange 가 맡는다
    if (UI.bubbleOpen()) UI.hideBubble();
    var on = UI.openSheets();
    if (V.tour === null && !on.length) {
      // 열린 시트가 없는데 버튼으로 닫은 시트의 옛 기록이면 건너뛰어, 뒤로가기를 여러 번 눌러야 하지 않게 한다
      if (e && e.state && e.state.sheet) { try { history.back(); } catch (x) { /* 그대로 */ } }
      return;
    }
    if (!V.kidEdit && UI.isOpen('sheet-kid')) saveKidDraft();   // R-114 뒤로가기로 아이 넣기 시트를 닫기 전에 남긴다
    popClosing = true;
    var shut = false;
    try { shut = closeTop(); } finally { popClosing = false; }
    if (shut) return;
    var top = on[on.length - 1];
    try { history.pushState({ sheet: top ? top.id : 'sheet' }, ''); } catch (x) { /* 그대로 */ }
  }

  // 지우기·바꾸기 전에 한 번 더 묻기
  function askConfirm(msg, yesLabel, fn) {
    $('confirm-msg').textContent = msg;
    $('confirm-yes').textContent = yesLabel || '네';
    confirmFn = fn;
    UI.openSheet('ov-confirm');
  }

  // ---- 소리: Web Audio 로 짧게, 누른 뒤에만 켠다 ----
  var actx = null;
  function audio() {
    if (S.settings.mute) return null;
    try {
      if (!actx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        actx = new AC();
      }
      if (actx.state === 'suspended' && actx.resume) actx.resume();
    } catch (e) { return null; }
    return actx;
  }
  function tone(f1, f2, at, dur, type, vol) {
    var a = audio();
    if (!a) return;
    try {
      var o = a.createOscillator(), g = a.createGain(), t = a.currentTime + (at || 0);
      o.type = type || 'sine';
      o.frequency.setValueAtTime(f1, t);
      o.frequency.exponentialRampToValueAtTime(f2, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol || 0.18, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(a.destination);
      o.start(t); o.stop(t + dur + 0.03);
    } catch (e) { /* 소리가 안 나도 앱은 돈다 */ }
  }
  var SFX = {
    in: function () { tone(520, 1150, 0, 0.09, 'sine', 0.2); tone(1400, 900, 0.07, 0.06, 'triangle', 0.08); },          // 쏙
    inKid: function () { tone(600, 1300, 0, 0.09, 'sine', 0.22); tone(900, 1800, 0.08, 0.1, 'triangle', 0.14); tone(1800, 2400, 0.17, 0.07, 'sine', 0.08); },
    out: function () { tone(700, 380, 0, 0.1, 'sine', 0.12); },
    page: function () { tone(300, 420, 0, 0.05, 'sine', 0.05); },
    done: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, f * 1.01, i * 0.11, 0.24, 'triangle', 0.16); }); },
    stick: function () { tone(900, 300, 0, 0.12, 'sine', 0.18); tone(220, 160, 0.42, 0.08, 'triangle', 0.22); }   // 휙 날아가 탁 붙는 소리
  };

  // ---- 읽어 주기: 아이가 챙겨요에서 넣은 물건 이름을 기기 음성으로 (설정 → 화면 색 → 읽어 주기) ----
  // 기기 안의 음성만 쓴다. 소리를 껐거나 읽어 주기를 껐거나 음성이 없는 브라우저면 말하지 않는다
  function speak(text) {
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
    if (S.settings.mute !== false || S.settings.speak !== true) return;
    try {
      window.speechSynthesis.cancel();   // 앞 말이 남아 있으면 끊고 새로 말한다 (빨리 여러 칸을 눌러도 밀리지 않게)
      var u = new window.SpeechSynthesisUtterance(String(text || ''));
      u.lang = 'ko-KR';
      u.rate = 0.9;
      window.speechSynthesis.speak(u);
    } catch (e) { /* 읽어 주지 못해도 앱은 돈다 */ }
  }
  UI.setSpeak(speak);   // R-143 하나씩 모드에서 새 물건 이름을 읽어 준다

  // ---- 진동: 진동이 되는 기기에서만 짧게 (설정 → 화면 색 → 진동) ----
  function haptic(ms) {
    if (!S.settings.vibe || !navigator.vibrate) return;
    try { navigator.vibrate(ms); } catch (e) { /* 진동이 안 돼도 앱은 돈다 */ }
  }

  // ---- 아이 ----
  function openKid(id) {
    V.kidEdit = id || null;
    var k = null;
    S.kids.forEach(function (x) { if (x.id === id) k = x; });
    $('kid-name').value = k ? k.name : '';
    V.kidGrade = k && k.grade >= 1 && k.grade <= 6 ? +k.grade : 1;   // 학년 칩 (R-99)
    UI.renderKidGrades(V.kidGrade);
    // 얼굴: 고치기는 그 아이 것, 새 아이는 다른 아이가 아직 안 쓴 첫 얼굴
    if (k) V.kidAva = k.avatar >= 0 && k.avatar <= 11 ? k.avatar : 0;
    else {
      var used = S.kids.map(function (x) { return x.avatar; });
      V.kidAva = 0;
      for (var ai = 0; ai < DATA.STICKERS.length; ai++) if (used.indexOf(ai) < 0) { V.kidAva = ai; break; }
    }
    UI.renderKidAvatars(V.kidAva);
    // R-106 가방 색: 고치기는 그 아이 색, 새 아이는 다른 아이가 아직 안 쓴 첫 색(다 쓰면 '--accent')
    if (k) V.kidBag = Store.BAG_COLORS.indexOf(k.bagColor) >= 0 ? k.bagColor : '--accent';
    else {
      var usedC = S.kids.filter(function (x) { return !x.sample; }).map(function (x) { return x.bagColor; });
      V.kidBag = '--accent';
      for (var ci = 0; ci < Store.BAG_COLORS.length; ci++) if (usedC.indexOf(Store.BAG_COLORS[ci]) < 0) { V.kidBag = Store.BAG_COLORS[ci]; break; }
    }
    UI.renderKidBagColors(V.kidBag);
    // R-111: 새 아이는 이름 한 가지만 묻는다 — 얼굴·가방 색은 접어 두고 위 기본값으로 저장. 고치기는 펼친다
    $('kid-look').open = !!k;
    $('kid-del').style.display = k ? '' : 'none';
    $('kid-template').checked = !k;
    $('kid-template-row').style.display = k ? 'none' : '';   // 고치기 모드에서는 이미 채운 칸을 건드리지 않는다
    V.tplEdits = {};                                          // 미리 보기에서 고친 칸은 열 때마다 비운다
    V.tplCell = null;
    V.tplPaste = false;                                       // R-105 글 칸은 닫고 비워서 연다
    $('kid-tpl-paste').value = '';
    UI.clearErr('kid-tpl-paste', 'kid-tpl-paste-err');
    renderTpl();                                              // 새 아이면 채워질 표를 미리 보여 준다
    // 방과후 고르기도 새 아이일 때만 (고치기는 시간표 탭의 방과후 칸에서)
    V.kidAfter = k ? null : { pack: null, days: [], who: '', list: [] };
    $('kid-after-time').value = '15:00';
    $('kid-after-new').value = '';
    $('kid-after-who-new').value = '';
    UI.clearErr('kid-after-new', '');
    UI.clearErr('kid-after-who-new', '');
    UI.clearErr('kid-after-time', 'kid-after-err');
    if (k) $('kid-after').style.display = 'none';
    else UI.renderKidAfter(S, V.kidAfter);
    // 오늘 알림장도 새 아이일 때만 (고치기는 가방 화면의 '+ 알림장')
    V.kidNote = k ? null : [];
    $('kid-note-paste').value = '';
    $('kid-note-found').textContent = '';
    UI.clearErr('kid-note-paste', 'kid-note-err');
    if (!k) UI.renderKidNote(V.kidNote, S);
    UI.clearErr('kid-name', 'kid-err');
    // R-114 새 아이: 닫기 전에 넣던 것이 남아 있으면 그 값과 단계로 이어서 연다
    var dr = k ? null : loadKidDraft();
    var step = 1;
    if (dr) step = applyKidDraft(dr);
    // 새 아이는 이름을 넣기 전까지 '다음' 을 흐리게 막아 둔다 (빈 칸 오류를 먼저 띄우지 않는다)
    $('kid-next').disabled = !k && !Logic.norm($('kid-name').value);
    showKidStep(step);
    openSheet('sheet-kid');
    if (dr) {
      if (step === 1) $('kid-name').focus(); else $('kid-title').focus();
      UI.toast('넣던 내용을 이어서 보여 줘요', 'draft');   // '처음부터'(kid-draft-clear) 버튼
    }
    else if (!k) $('kid-name').focus();
  }

  // ---- R-114 아이 넣기 중 닫아도 이어서: 새 아이 시트의 값을 기기 안(localStorage)에만 잠시 둔다 ----
  var KID_DRAFT_KEY = 'tomorrowbag.kidDraft';
  var KID_DRAFT_MS = 24 * 3600 * 1000;   // 24시간보다 오래된 것은 버린다
  // 새 아이 시트가 열려 있을 때만 쓴다. 넣은 것이 하나도 없으면 지운다
  function saveKidDraft() {
    if (V.kidEdit || !V.kidAfter || !UI.isOpen('sheet-kid')) return false;
    var ka = V.kidAfter;
    var d = {
      name: String($('kid-name').value || '').slice(0, 60),
      grade: V.kidGrade || 1,
      ava: V.kidAva || 0,
      bag: V.kidBag || '--accent',
      step: V.kidStep || 1,
      tplEdits: V.tplEdits || {},
      kidAfter: { pack: ka.pack || null, days: (ka.days || []).slice(), who: ka.who || '', time: $('kid-after-time').value || '15:00', list: (ka.list || []).slice(0, 40) },
      kidNote: (V.kidNote || []).slice(0, 30),
      notePaste: String($('kid-note-paste').value || '').slice(0, 1000),
      at: Date.now()
    };
    var some = Logic.norm(d.name) || Object.keys(d.tplEdits).length || d.kidAfter.pack || d.kidAfter.list.length || d.kidNote.length || Logic.norm(d.notePaste);
    if (!some) { clearKidDraft(); return false; }
    try { localStorage.setItem(KID_DRAFT_KEY, JSON.stringify(d)); return true; }
    catch (e) { return false; }   // 저장소가 없거나 가득 차도 시트는 그대로 돈다
  }
  // 읽어서 모양을 검사한다. 오래됐거나 깨졌으면 지우고 null
  function loadKidDraft() {
    var d = null;
    try { d = JSON.parse(localStorage.getItem(KID_DRAFT_KEY) || 'null'); } catch (e) { d = null; }
    if (!d || typeof d !== 'object' || typeof d.at !== 'number' || Date.now() - d.at > KID_DRAFT_MS) {
      if (d) clearKidDraft();
      return null;
    }
    return d;
  }
  function clearKidDraft() {
    try { localStorage.removeItem(KID_DRAFT_KEY); } catch (e) { /* 저장소가 없어도 앱은 돈다 */ }
  }
  // 읽은 것을 시트 칸에 넣는다. 지금 없는 꾸러미·사람은 버린다. 돌아갈 단계를 돌려준다
  function applyKidDraft(d) {
    $('kid-name').value = String(d.name || '').slice(0, 60);
    var g = +d.grade;
    V.kidGrade = g >= 1 && g <= 6 && g % 1 === 0 ? g : 1;
    UI.renderKidGrades(V.kidGrade);
    var a = +d.ava;
    if (a >= 0 && a <= 11 && a % 1 === 0) { V.kidAva = a; UI.renderKidAvatars(a); }
    if (Store.BAG_COLORS.indexOf(d.bag) >= 0) { V.kidBag = d.bag; UI.renderKidBagColors(d.bag); }
    var np = S.settings.gradeP[V.kidGrade] || 6, te = {};
    if (d.tplEdits && typeof d.tplEdits === 'object') Object.keys(d.tplEdits).forEach(function (key) {
      var m = /^([1-5])-(\d+)$/.exec(key);
      if (!m || +m[2] >= np) return;
      var id = d.tplEdits[key];
      te[key] = id && Logic.findPack(S.packs, id) ? id : null;
    });
    V.tplEdits = te;
    renderTpl();
    var src = d.kidAfter && typeof d.kidAfter === 'object' ? d.kidAfter : {};
    var okDays = function (ds) { return Array.isArray(ds) ? ds.filter(function (x) { return x >= 0 && x <= 6 && x % 1 === 0; }) : []; };
    var okWho = function (w) { return typeof w === 'string' && S.settings.guardians.indexOf(w) >= 0 ? w : ''; };
    var okTime = function (t) { return typeof t === 'string' && /^\d{2}:\d{2}$/.test(t) ? t : '15:00'; };
    var isAcad = function (id) { var p = id && Logic.findPack(S.packs, id); return !!(p && p.kind === 'acad'); };
    var list = Array.isArray(src.list) ? src.list.filter(function (x) { return x && isAcad(x.pack) && okDays(x.days).length; })
      .map(function (x) { return { pack: x.pack, days: okDays(x.days), time: okTime(x.time), who: okWho(x.who) }; }) : [];
    var pk = isAcad(src.pack) ? src.pack : null;
    V.kidAfter = { pack: pk, days: pk ? okDays(src.days) : [], who: pk ? okWho(src.who) : '', list: list };
    $('kid-after-time').value = okTime(src.time);
    UI.renderKidAfter(S, V.kidAfter);
    V.kidNote = Array.isArray(d.kidNote) ? d.kidNote.filter(function (x) { return typeof x === 'string' && Logic.norm(x); }).slice(0, 30) : [];
    $('kid-note-paste').value = String(d.notePaste || '').slice(0, 1000);
    UI.renderKidNote(V.kidNote, S);
    kidNotePaste();
    var st = +d.step;
    if (!Logic.norm($('kid-name').value) || !(st >= 2 && st <= 3)) return 1;
    if (st === 2 && !hasAcad()) return 3;
    return st;
  }
  // 걸음에 따라 한 단계만 보인다. 고치기는 1단계 칸과 저장 버튼만 (진행 점 없음, 2·3단계 없음)
  function showKidStep(n) {
    var edit = !!V.kidEdit;
    if (edit || n < 1 || n > 3) n = 1;
    V.kidStep = n;
    var dots = $('kid-steps');
    for (var i = 1; i <= 3; i++) {
      $('kid-step-' + i).style.display = i === n ? '' : 'none';
      if (dots.children[i - 1]) dots.children[i - 1].classList.toggle('on', i === n);
    }
    dots.style.display = edit ? 'none' : '';
    dots.setAttribute('aria-label', '3단계 중 ' + n + '단계');
    $('kid-title').textContent = edit ? '아이 고치기' : (n === 3 ? '오늘 알림장에 준비물이 있나요?' : n === 2 ? '방과후가 있나요?' : '아이 이름을 알려 주세요');
    $('kid-next').style.display = !edit && n === 1 ? '' : 'none';
    $('kid-back').style.display = n > 1 ? '' : 'none';
    $('kid-skip').style.display = n > 1 ? '' : 'none';
    $('kid-save').style.display = edit || n > 1 ? '' : 'none';
    $('kid-save').textContent = n === 2 ? '다음' : '저장';   // 2단계의 저장은 3단계로 넘어간다
    if (n === 2 && V.kidAfter) UI.renderKidAfter(S, V.kidAfter);   // 건너뛰기 막힘(고른 것이 있을 때)을 다시 맞춘다
    if (n === 3) { $('kid-skip').disabled = false; if (V.kidNote) UI.renderKidNote(V.kidNote, S); }
  }
  function hasAcad() { return S.packs.some(function (p) { return p.kind === 'acad'; }); }
  // 2단계 저장: 고르는 중인 방과후를 검사해 넣어 두고 3단계로
  function kidAfterDone() {
    if (!checkKidName()) return showKidStep(1);
    var ka = V.kidAfter;
    if (ka && ka.pack) {
      if (!checkKidAfter()) return;
      keepKidAfter();
      UI.renderKidAfter(S, ka);
    }
    showKidStep(3);
    $('kid-title').focus();
  }
  // 2단계 건너뛰기는 3단계로, 3단계 건너뛰기는 알림장 없이 저장
  function kidSkip() {
    if (V.kidEdit) return;
    if (V.kidStep === 2) { showKidStep(3); $('kid-title').focus(); return; }
    if (V.kidStep === 3) {
      V.kidNote = [];
      $('kid-note-paste').value = '';
      $('kid-note-found').textContent = '';
      UI.clearErr('kid-note-paste', 'kid-note-err');
      submitKid();
    }
  }
  function kidBack() {
    if (V.kidStep === 3 && hasAcad()) { showKidStep(2); $('kid-title').focus(); return; }
    showKidStep(1);
    $('kid-name').focus();
  }
  // 3단계 칩: 누르면 V.kidNote 에 넣고, 다시 누르면 뺀다
  function kidNoteSupply(name) {
    if (!V.kidNote || !name) return;
    var i = V.kidNote.indexOf(name);
    if (i >= 0) V.kidNote.splice(i, 1);
    else V.kidNote.push(name);
    UI.renderKidNote(V.kidNote, S);
  }
  // 3단계 오늘 알림장: 칩으로 고른 것 + 글(#kid-note-paste)에서 찾은 것, 중복 없이 30개까지. 날짜는 글에서 찾았으면 그 날, 아니면 다음 가방 날
  function kidNoteResult() {
    var r = Logic.parseNoteText(String($('kid-note-paste').value || '').slice(0, 1000), todayKey());
    var items = [], seen = {};
    (V.kidNote || []).concat(r.items).forEach(function (x) {
      var t = Logic.norm(x), key = t.toLowerCase();
      if (!t || t.length > 40 || seen[key]) return;
      seen[key] = true;
      items.push(t);
    });
    var d = r.date && Logic.validKey(r.date) ? r.date : Logic.bagDate(new Date(), S.settings);
    return { date: d, items: items.slice(0, 30) };
  }
  // 글을 칠 때마다 찾은 준비물 수만 알려 준다 (넣는 것은 저장할 때)
  function kidNotePaste() {
    if (!V.kidNote) return;
    var txt = String($('kid-note-paste').value || '');
    var r = Logic.parseNoteText(txt.slice(0, 1000), todayKey());
    $('kid-note-found').textContent = !Logic.norm(txt) ? '' :
      (r.items.length ? (r.date ? Logic.shortLabel(r.date) + ' · ' : '') + '글에서 준비물 ' + r.items.length + '개를 찾았어요. 저장하면 함께 넣어요.' : '글에서 준비물을 아직 찾지 못했어요. 칩을 눌러 골라도 돼요.');
  }
  // 이름 검사: 통과하면 다듬은 이름, 아니면 오류를 띄우고 null
  function checkKidName() {
    var name = Logic.norm($('kid-name').value);
    if (!name) { UI.fieldErr('kid-name', 'kid-err', '이름을 넣어 주세요.'); return null; }
    if (name.length > Store.MAX_NAME) { UI.fieldErr('kid-name', 'kid-err', '이름은 ' + Store.MAX_NAME + '자 안으로 넣어 주세요.'); return null; }
    var dup = S.kids.some(function (x) { return x.name === name && x.id !== V.kidEdit; });
    if (dup) { UI.fieldErr('kid-name', 'kid-err', '같은 이름의 아이가 있어요. 다른 이름으로 불러 주세요.'); return null; }
    return name;
  }
  function kidNext() {
    if (!checkKidName()) return;
    UI.clearErr('kid-name', 'kid-err');
    // 고를 방과후 꾸러미가 없으면 2단계가 비어 있으니 바로 3단계(오늘 알림장)로
    showKidStep(hasAcad() ? 2 : 3);
    $('kid-title').focus();   // 숨은 칸에 남은 포커스를 옮기고 휴대폰 글자판을 닫는다
  }
  // 1단계의 엔터(폼 제출)는 다음 걸음으로, 2단계 저장은 3단계로, 3단계·고치기는 저장으로
  function kidSubmit() {
    if (!V.kidEdit && V.kidStep === 1) {
      if (!Logic.norm($('kid-name').value)) return;   // 빈 이름의 엔터는 오류 없이 넘긴다 ('다음' 이 막혀 있다)
      kidNext();
    }
    else if (!V.kidEdit && V.kidStep === 2) kidAfterDone();
    else submitKid();
  }
  // 고르는 중인 방과후 검사: 요일 하나 이상, 시각은 8시~22시, 넣어 둔 것과 시각이 겹치지 않고 한 요일 6개까지 (submitAfter 와 같은 규칙)
  function checkKidAfter() {
    var ka = V.kidAfter, t = $('kid-after-time').value;
    if (!ka.days.length) { $('kid-after-err').textContent = '방과후에 가는 요일을 골라 주세요.'; UI.flash($('kid-after-days')); return false; }
    if (!/^\d{2}:\d{2}$/.test(t) || t < '08:00' || t > '22:00') { UI.fieldErr('kid-after-time', 'kid-after-err', '오전 8시에서 밤 10시 사이로 넣어 주세요.'); return false; }
    var same = ka.list.filter(function (a) { return a.time === t; }).some(function (a) { return a.days.some(function (d) { return ka.days.indexOf(d) >= 0; }); });
    if (same) { UI.fieldErr('kid-after-time', 'kid-after-err', '같은 시각에 이미 다른 방과후가 있어요.'); return false; }
    var full = ka.days.some(function (d) { return ka.list.filter(function (a) { return a.days.indexOf(d) >= 0; }).length >= 6; });
    if (full) { $('kid-after-err').textContent = '한 요일에 방과후는 6개까지 넣을 수 있어요.'; return false; }
    return true;
  }
  // 고른 방과후를 넣어 둔 목록으로 옮기고 다음 곳을 고를 수 있게 비운다
  function keepKidAfter() {
    var ka = V.kidAfter;
    ka.list.push({ pack: ka.pack, days: ka.days, time: $('kid-after-time').value, who: ka.who });
    ka.pack = null; ka.days = []; ka.who = '';
    $('kid-after-time').value = '15:00';
    UI.clearErr('kid-after-time', 'kid-after-err');
  }
  // 목록에 없는 학원: 이름만으로 방과후 꾸러미를 만들고 바로 고른 것으로 둔다 (챙길 물건은 꾸러미 탭에서 넣는다)
  function kidAfterNewAdd() {
    var ka = V.kidAfter, name = Logic.norm($('kid-after-new').value);
    if (!name) return UI.fieldErr('kid-after-new', 'kid-after-err', '학원 이름을 넣어 주세요.');
    if (name.length > 40) return UI.fieldErr('kid-after-new', 'kid-after-err', '40자 안으로 넣어 주세요.');
    var dup = S.packs.some(function (p) { return p.kind === 'acad' && p.name === name; });
    if (dup) return UI.fieldErr('kid-after-new', 'kid-after-err', '같은 이름의 방과후가 있어요. 위 칩에서 골라 주세요.');
    var p = { id: Store.uid('p'), kind: 'acad', name: name, icon: '🎒', pic: Logic.iconFor(name).id, items: [] };
    S.packs.push(p);
    save();
    ka.pack = p.id; ka.days = []; ka.who = ''; ka.custom = false;
    $('kid-after-new').value = '';
    UI.clearErr('kid-after-new', '');
    UI.clearErr('kid-after-time', 'kid-after-err');
    UI.renderKidAfter(S, ka);
    UI.toast('"' + name + '" 꾸러미를 만들었어요. 요일을 골라 주세요');
  }
  // 목록에 없는 데리러 갈 사람: 첫 시트에서 바로 넣고 그 사람을 고른 것으로 둔다 (설정 → 데리러 갈 사람과 같은 목록, 같은 규칙)
  function kidAfterWhoAdd() {
    var ka = V.kidAfter;
    if (!ka || !ka.pack) return;
    var t = Logic.norm($('kid-after-who-new').value), gs = S.settings.guardians;
    if (!t) return UI.fieldErr('kid-after-who-new', 'kid-after-err', '이름을 넣어 주세요.');
    if (t.length > 12) return UI.fieldErr('kid-after-who-new', 'kid-after-err', '12자 안으로 넣어 주세요.');
    if (gs.indexOf(t) >= 0) return UI.fieldErr('kid-after-who-new', 'kid-after-err', '이미 있어요. 위 칩에서 골라 주세요.');
    if (gs.length >= 8) return UI.fieldErr('kid-after-who-new', 'kid-after-err', '8명까지 넣을 수 있어요.');
    gs.push(t);
    save();
    ka.who = t; ka.whoCustom = false;
    $('kid-after-who-new').value = '';
    UI.clearErr('kid-after-who-new', 'kid-after-err');
    UI.renderKidAfter(S, ka);
    UI.toast('"' + t + '"을(를) 데리러 갈 사람에 넣었어요');
  }
  // 아이 넣기 1단계 미리 보기와 그 아래 고르기 줄을 지금 학년·체크·고친 칸으로 다시 그린다
  function tplOn() { return !V.kidEdit && $('kid-template').checked; }
  // 학년 칩 고르기 (R-99). 학년이 바뀌면 고친 칸은 새 학년 표와 맞지 않아 비우고 미리 보기를 다시 그린다
  function pickKidGrade(g) {
    if (!(g >= 1 && g <= 6 && g % 1 === 0)) return;
    if (g !== V.kidGrade) { V.tplEdits = {}; V.tplCell = null; }   // 같은 칩을 다시 누르면 고친 칸은 그대로
    V.kidGrade = g;
    UI.renderKidGrades(g);
    renderTpl();
    var nb = document.querySelector('#kid-grades [data-g="' + g + '"]');
    if (nb) nb.focus();
  }
  // 가방 색 칩 고르기 (R-106). 목록 밖 값은 받지 않는다
  function pickKidBag(c) {
    if (Store.BAG_COLORS.indexOf(c) < 0) return;
    V.kidBag = c;
    UI.renderKidBagColors(c);
    var nb = document.querySelector('#kid-bagcolors [data-c="' + c + '"]');
    if (nb) nb.focus();
  }
  function renderTpl() {
    var grade = V.kidGrade || 1;
    if (!tplOn()) V.tplCell = null;
    UI.renderTplPreview(S, grade, tplOn(), V.tplEdits, V.tplCell);
    UI.renderTplPick(S, grade, V.tplEdits, V.tplCell);
    // R-105 받은 시간표 글 붙이기: 체크가 꺼졌거나 고치기 모드면 버튼·글 칸을 모두 숨긴다
    var on = tplOn();
    if (!on) V.tplPaste = false;
    var ob = $('kid-tpl-paste-open');
    ob.hidden = !on;
    ob.setAttribute('aria-expanded', String(!!(on && V.tplPaste)));
    $('kid-tpl-paste-row').hidden = !(on && V.tplPaste);
  }
  // R-105 '받은 시간표 글로 채우기' 버튼: 글 칸을 열고 닫는다 (열 때 글 칸에 포커스)
  function tplPasteOpen() {
    if (!tplOn()) return;
    V.tplPaste = !V.tplPaste;
    UI.clearErr('kid-tpl-paste', 'kid-tpl-paste-err');
    renderTpl();
    if (V.tplPaste) $('kid-tpl-paste').focus();
  }
  // R-105 글을 Logic.parseWeekText 로 읽어, 글에 있는 요일 칸을 미리 보기의 고친 칸(V.tplEdits)으로 덮는다
  // 그 요일은 학년 교시 수만큼 채우고 글보다 남는 교시는 빈 칸. 글에 없는 요일은 기본 시간표 그대로. 저장할 때 submitKid 가 덮는다
  function tplPaste() {
    if (!tplOn()) return;
    var txt = String($('kid-tpl-paste').value || '').slice(0, 2000);
    var w = Logic.parseWeekText(txt, S.packs);
    if (!w) return UI.fieldErr('kid-tpl-paste', 'kid-tpl-paste-err', '요일 줄(예: 월: 국어, 수학)에서 과목을 찾지 못했어요.');
    UI.clearErr('kid-tpl-paste', 'kid-tpl-paste-err');
    var np = S.settings.gradeP[V.kidGrade || 1] || 6, days = [], filled = 0;
    if (!V.tplEdits) V.tplEdits = {};
    for (var d = 1; d <= 5; d++) {
      if (!w[d].length) continue;
      days.push(DATA.DOW[d]);
      for (var i = 0; i < np; i++) {
        var id = i < w[d].length ? w[d][i] : null;
        if (id && !Logic.findPack(S.packs, id)) id = null;
        if (id) filled++;
        V.tplEdits[d + '-' + i] = id;
      }
    }
    V.tplCell = null;
    V.tplPaste = false;
    $('kid-tpl-paste').value = '';
    renderTpl();
    $('kid-tpl-paste-open').focus();
    UI.toast(days.join('·') + '요일 ' + filled + '칸을 글대로 채웠어요. 칸을 눌러 더 고칠 수 있어요');
  }
  function tplFocus(c) {
    var b = c && document.querySelector('#kid-tpl-preview [data-d="' + c.d + '"][data-i="' + c.i + '"]');
    if (b) b.focus();
  }
  function tplCell(b) {
    if (!tplOn()) return;
    var d = +b.getAttribute('data-d'), i = +b.getAttribute('data-i');
    if (!(d >= 1 && d <= 5 && i >= 0)) return;
    var same = V.tplCell && V.tplCell.d === d && V.tplCell.i === i;
    V.tplCell = same ? null : { d: d, i: i };   // 같은 칸을 다시 누르면 고르기 줄을 닫는다
    renderTpl();
    tplFocus({ d: d, i: i });
  }
  function tplSet(b) {
    var c = V.tplCell;
    if (!c || !tplOn()) return;
    var id = b.getAttribute('data-id') || null;
    if (id && !Logic.findPack(S.packs, id)) return;
    V.tplEdits[c.d + '-' + c.i] = id;
    V.tplCell = null;
    renderTpl();
    tplFocus(c);
    var pk = id ? Logic.findPack(S.packs, id) : null;
    UI.toast(DATA.DOW[c.d] + ' ' + (c.i + 1) + '교시 → ' + (pk ? pk.name : '빈 칸'));
  }
  function submitKid() {
    var name = checkKidName();
    if (!name) return;
    var grade = V.kidGrade >= 1 && V.kidGrade <= 6 ? V.kidGrade : 1;
    // 새 아이의 방과후: 고르는 중인 것이 있으면 검사해서 넣어 둔 목록에 더한다
    var ka = !V.kidEdit && V.kidAfter ? V.kidAfter : null;
    if (ka && ka.pack) {
      if (!checkKidAfter()) return;
      keepKidAfter();
    }
    var kaList = ka ? ka.list.filter(function (a) { return Logic.findPack(S.packs, a.pack); }) : [];
    rememberUndo();
    var k = null;
    S.kids.forEach(function (x) { if (x.id === V.kidEdit) k = x; });
    var filled = false;
    var ava = V.kidAva >= 0 && V.kidAva <= 11 && V.kidAva % 1 === 0 ? V.kidAva : 0;
    var bagC = Store.BAG_COLORS.indexOf(V.kidBag) >= 0 ? V.kidBag : '--accent';   // R-106
    if (k) { k.name = name; k.grade = grade; k.avatar = ava; k.bagColor = bagC; }
    else {
      var np = S.settings.gradeP[grade] || 6;   // 학년별 교시 수 (설정 → 교시 시간)
      k = { id: Store.uid('k'), name: name, grade: grade, periods: np, week: Store.emptyWeek(np), avatar: ava, bagColor: bagC };
      var tw = $('kid-template').checked ? Logic.gradeWeek(DATA.TIMETABLES, S.packs, grade, k.periods) : null;
      // 미리 보기에서 눌러 고친 칸을 기본 시간표 위에 덮는다 (교시 수 밖·지운 꾸러미는 버림)
      if (tw) Object.keys(V.tplEdits || {}).forEach(function (key) {
        var m = /^([1-5])-(\d+)$/.exec(key);
        if (!m || +m[2] >= k.periods) return;
        var id = V.tplEdits[key];
        tw[+m[1]][+m[2]] = id && Logic.findPack(S.packs, id) ? id : null;
      });
      if (tw) for (var d = 1; d <= 5; d++) { k.week[d].p = tw[d]; if (tw[d].some(Boolean)) filled = true; }
      kaList.forEach(function (a) {
        a.days.forEach(function (w) { k.week[w].after.push({ id: Store.uid('a'), packId: a.pack, time: a.time, who: a.who }); });
      });
      S.kids.push(k);
      // 3단계 오늘 알림장: 고른 준비물을 글에서 찾은 날(없으면 다음 가방 날) 알림장으로 넣는다
      var kn = V.kidNote ? kidNoteResult() : null;
      var nItems = kn ? kn.items : [];
      if (nItems.length) S.notes.push({ id: Store.uid('n'), kid: k.id, date: kn.date, title: '알림장', items: nItems });
      clearKidDraft();   // R-114 다 넣었으니 이어서 할 것을 지운다
    }
    S.cur = k.id;
    V.offset = 0;
    // R-96 새 아이가 이 폰의 유일한 내 아이(예시 빼고)이고 아직 가족 링크를 열어 본 적 없으면,
    // filled 든 아니든(go('bag')·go('week') 두 갈래 모두) 알림 대신 처음 가방 카드·#setup-steps 카드 맨 아래에 초대 버튼을 그린다
    if (!V.kidEdit) {
      var own = S.kids.filter(function (x) { return !x.sample; });
      V.invite = (own.length === 1 && own[0].id === k.id && S.settings.inviteAsked === false) ? k.id : null;
    }
    save();
    UI.closeSheet('sheet-kid');
    renderAll();
    if (!V.kidEdit && pendingTeach) return applyTeach();   // 선생님 링크로 받아 둔 준비물을 이 아이 가방에
    if (!V.kidEdit && V.pendingShare) return applyShare();   // R-117 공유로 받아 둔 알림장 글을 이 아이 알림장에
    var kaMsg = kaList.length > 1 ? ' · 방과후 ' + kaList.length + '곳 넣었어요' : (kaList.length ? ' · 방과후 ' + kaList[0].days.length + '일 넣었어요' : '');
    if (!V.kidEdit && nItems && nItems.length) kaMsg += ' · 알림장 ' + nItems.length + '개';
    UI.toast(V.kidEdit ? '고쳤어요' : (filled ? grade + '학년 기본 시간표로 채웠어요' : Logic.nameI(name) + ' 시간표를 채워 볼까요?') + kaMsg, !!V.kidEdit);
    if (!V.kidEdit) {
      UI.closeSheet('sheet-kids');
      // 기본 시간표로 칸을 채웠으면 그 시간표가 만든 내일 가방을 바로 보여 준다
      if (filled) {
        // 처음 한 번: '시작하기'로 넣은 내 아이 가방에서도 네 곳을 차례로 짚어 준다 (R-78)
        // R-126 둘러보기를 할 것이면 가방을 그리기 전에 V.tour 를 둔다 (초대 줄·형제 줄·'교과서는 학교에 둬요' 를 둘러보기 중에는 그리지 않게)
        var tourOn = S.settings.tourSeen === false;
        if (tourOn) V.tour = 0;
        V.offset = 0; V.firstBag = true; renderAll(); go('bag');
        if (tourOn) { if (!tourSync(UI.showTour(0))) endTour(); else setTimeout(placeTour, 300); }
      }
      else go('week');
    }
  }
  // 처음 가방 카드를 닫는다 (한 번 보면 다시 띄우지 않는다)
  function seeFirstBag() {
    V.firstBag = false;
    if (S.settings.firstBagSeen) return;
    S.settings.firstBagSeen = true;
    save();
  }
  function deleteKid() {
    var id = V.kidEdit;
    var k = S.kids.filter(function (x) { return x.id === id; })[0];
    if (!k) return;
    askConfirm(k.name + '의 시간표·알림장·가방 달력을 모두 지울까요?', '지우기', function () {
      rememberUndo();
      removeKid(id);
      save();
      UI.closeSheet('sheet-kid');
      renderAll();
      UI.toast('지웠어요', true);
    });
  }
  function removeKid(id) {
    S.kids = S.kids.filter(function (x) { return x.id !== id; });
    S.notes = S.notes.filter(function (n) { return n.kid !== id; });
    S.history = S.history.filter(function (h) { return h.kid !== id; });
    Object.keys(S.checks).forEach(function (ck) { if (ck.indexOf(id + '|') === 0) delete S.checks[ck]; });
    Object.keys(S.skips).forEach(function (ck) { if (ck.indexOf(id + '|') === 0) delete S.skips[ck]; });
    Object.keys(S.outs).forEach(function (ck) { if (ck.indexOf(id + '|') === 0) delete S.outs[ck]; });
    Object.keys(S.dayEdits).forEach(function (ck) { if (ck.indexOf(id + '|') === 0) delete S.dayEdits[ck]; });
    if (S.cur === id) S.cur = S.kids[0] ? S.kids[0].id : null;
  }

  // ---- 가방 시트: 칸을 누르면 쏙, 다 챙기면 닫히며 칭찬 스티커 ----
  function openBag() {
    var kid = curKid();
    if (!kid) return UI.toast('아이를 먼저 알려 주세요');
    var bag = Logic.buildBag(S, kid, bagKey());
    if (!bag.items.length) return UI.toast('이날 챙길 물건이 아직 없어요');
    V.pg.bag = 0;
    UI.showBagAdd(false);
    UI.renderBagSheet(S, V, kid, bag);
    // 알림장 쪽이 없어 맨 앞이 '+ 물건' 칸만 있는 쪽이면, 열 때는 물건이 있는 다음 쪽부터 보여 준다
    var pg0 = document.querySelector('#bs-pages .pg');
    if (pg0 && !pg0.querySelector('.check:not(.add-cell)')) { V.pg.bag = 1; UI.renderBagSheet(S, V, kid, bag); }
    openSheet('sheet-bag');
    zipOpenBag();
  }
  // 여는 순간 지퍼 열림: 'opening' 을 붙이면 CSS 가 입구(zipOpen)와 칸(cellIn, 차례로)을 움직인다.
  // 마지막 칸 애니메이션은 0.33s 지연 + 0.28s 라 약 700ms 뒤 뗀다(움직임 줄이기면 애니메이션이 없어 타이머로만).
  var zipTimer = 0;
  function zipOpenBag() {
    var sh = document.querySelector('#sheet-bag .bag-sheet');
    if (!sh) return;
    clearTimeout(zipTimer);
    sh.classList.remove('opening');
    void sh.offsetWidth;
    sh.classList.add('opening');
    zipTimer = setTimeout(function () { sh.classList.remove('opening'); }, 700);
  }
  // 가방 시트 '+ 물건': 그날 가방에 물건을 바로 하나 더 넣는다. 그 아이·그날의 '가방에서 넣음' 알림장에 이어 붙인다 (없으면 새로)
  var BAG_ADD_TITLE = '가방에서 넣음';
  function bagAdd() {
    var kid = curKid();
    if (!kid) return;
    var t = Logic.norm($('bag-add').value);
    if (!t) return UI.fieldErr('bag-add', 'bag-add-err', '물건 이름을 넣어 주세요.');
    if (t.length > 40) return UI.fieldErr('bag-add', 'bag-add-err', '40자 안으로 넣어 주세요.');
    var k = bagKey();
    var key = t.toLowerCase();
    var have = Logic.buildBag(S, kid, k).items.some(function (it) { return Logic.norm(it.name).toLowerCase() === key; });
    if (have) return UI.fieldErr('bag-add', 'bag-add-err', '이날 가방에 이미 있어요.');
    var n = S.notes.filter(function (x) { return x.kid === kid.id && x.date === k && x.title === BAG_ADD_TITLE; })[0];
    if (n && n.items.length >= 30) return UI.fieldErr('bag-add', 'bag-add-err', '한 번에 30개까지 넣을 수 있어요.');
    rememberUndo();
    if (n) n.items.push(t);
    else S.notes.push({ id: Store.uid('n'), kid: kid.id, date: k, title: BAG_ADD_TITLE, items: [t] });
    refreshHistory(kid, k);
    save();
    $('bag-add').value = '';
    UI.clearErr('bag-add', 'bag-add-err');
    UI.renderBagSheet(S, V, kid, Logic.buildBag(S, kid, k));
    var pg = UI.pageOfCell(t);
    if (pg >= 0) V.pg.bag = pg;
    renderAll();
    UI.flash(UI.cellByName(t));
    SFX.page();
    UI.toast(t + ' 넣었어요', true);
  }
  // 그날 가방 기록이 이미 있으면 지금 챙긴 것으로 다시 쓴다 (가방 달력 스티커가 맞게)
  function refreshHistory(kid, k) {
    for (var j = 0; j < S.history.length; j++) {
      var h = S.history[j];
      if (h.kid === kid.id && h.date === k) {
        var s = Logic.snapshot(S, kid, k);
        if (h.auto) s.auto = true;
        if (h.sample) s.sample = true;
        if (Logic.validStk(h.stk)) s.stk = h.stk;   // R-86 아이가 고른 스티커는 남긴다
        if (h.pending === true) s.pending = true;   // R-92 어른 확인 대기는 확인할 때까지 남긴다
        S.history[j] = s;
        return;
      }
    }
  }
  // 지금 쪽을 다 챙겼으면 도장과 쏙이 끝난 뒤 다음 쪽으로 넘긴다. 그 사이 다시 누르거나, 쪽을 옮기거나, 시트를 닫았으면 그대로 둔다
  var PAGE_NEXT_MS = 400, pageTimer = null;
  function autoNextPage() {
    if (!UI.isOpen('sheet-bag') || UI.nextBagPage() < 0) return;
    var from = V.pg.bag || 0;
    pageTimer = setTimeout(function () {
      if (!UI.isOpen('sheet-bag') || swipe || (V.pg.bag || 0) !== from) return;
      var n = UI.nextBagPage();
      if (n < 0) return;
      V.pg.bag = UI.setPage('bag', n);
      UI.focusBagPage(n);
      UI.hideBubble();
      SFX.page();
    }, PAGE_NEXT_MS);
  }
  // 챙긴 칸은 도장이 찍힌 뒤 같은 쪽 뒤로 가라앉는다(R-70). 그 사이 다시 누르거나 쪽을 옮기거나 시트를 닫으면 취소
  var SINK_DELAY_MS = 500, sinkTimer = null;
  function sinkLater(name) {
    clearTimeout(sinkTimer);
    var from = V.pg.bag || 0;
    sinkTimer = setTimeout(function () {
      sinkTimer = null;
      if (!UI.isOpen('sheet-bag') || swipe || (V.pg.bag || 0) !== from) return;
      var c = UI.cellByName(name);
      if (c) UI.sinkCell(c);
    }, SINK_DELAY_MS);
  }
  function toggleCheck(btn) {
    var kid = curKid();
    if (!kid) return;
    clearTimeout(pageTimer);
    clearTimeout(sinkTimer);
    var k = bagKey(), name = btn.getAttribute('data-name');
    // R-140 늘 가방에 있는 물건은 이미 챙긴 것: 눌러도 빼지 않고 길게 눌러 바꾸라고만 알린다
    if (Logic.isAlways(S, name)) {
      UI.toast(V.kidMode ? name + '은(는) 늘 가방에 있어요' : name + '은(는) 늘 가방에 있어요. 길게 누르면 바꿀 수 있어요');
      haptic(6);
      return;
    }
    var ck = Logic.checkKey(kid.id, k);
    var list = S.checks[ck] || (S.checks[ck] = []);
    var wasNight = Logic.nightDone(S, kid, Logic.buildBag(S, kid, k));
    var i = list.indexOf(name);
    if (i >= 0) list.splice(i, 1); else list.push(name);
    // 처음 한 칸을 눌렀으면 누르기 안내를 끈다 (다시 띄우지 않는다)
    if (!S.settings.coachSeen) {
      S.settings.coachSeen = true;
      var co = document.querySelectorAll('#sheet-bag .check.coach');
      for (var c = 0; c < co.length; c++) co[c].classList.remove('coach');
    }
    refreshHistory(kid, k);
    save();
    var bag = Logic.buildBag(S, kid, k);
    var pr = Logic.progress(S, kid, bag);
    // 하나만 바꾸면 그 자리만 고친다 (가방 그림과 고리가 차오르게). 처음 설정 카드가 떠 있으면 다시 그린다
    if ($('setup-steps') || !UI.updateBag(S, kid, bag, name)) renderAll();
    // 다시 그리지 않은 경우에도 가방 탭 배지를 맞춘다 (오늘 밤 가방일 때만)
    else if (k === Logic.bagDate(now(), S.settings, S, kid)) UI.setTabBadge(Logic.nightDone(S, kid, bag) ? 0 : pr.total - pr.done);
    var cell = UI.cellByName(name);
    // R-143 하나씩 모드는 칸 격자가 숨어 있으니 큰 그림(#kid-one)에서 가방 입구로 날린다
    var one = V.kidMode && V.kidOne && i < 0 ? $('kid-one') : null;
    if (i < 0) {
      UI.stamp(one ? $('kid-one-pic') : cell);
      UI.fly(one || cell, V.kidMode);
      UI.avaCheer('hop');   // 시트 제목의 아이 얼굴이 폴짝 뛴다
      (V.kidMode ? SFX.inKid : SFX.in)();
      // 하나씩에서는 '쏙' 대신 다음 물건 이름을 읽어 준다 (speak 가 앞 말을 끊으므로 둘 중 하나만)
      if (V.kidMode && !one) speak(name + ' 쏙');   // 글자를 아직 잘 못 읽는 아이도 무엇을 넣었는지 듣는다
      haptic(V.kidMode ? [12, 40, 12] : 12);
      if (one) UI.renderKidOne(S, V, kid, bag);   // 날아간 뒤 다음 물건 (남은 것이 없으면 아래 completeBag)
      // 아침에 넣을 물건만 남아도 밤에는 다 챙긴 것으로 친다. 아침 물건을 하나씩 넣을 때는(가방 화면 아침 줄) 다 넣었을 때만 다시 띄운다
      if ((pr.total && pr.done === pr.total) || (!wasNight && Logic.nightDone(S, kid, bag))) completeBag(kid, k);
      // 처음 챙긴 뒤 한 번만 길게 누르기를 알려 준다 ('알겠어요'를 누르면 다음 쪽으로)
      else if (!V.kidMode && !S.settings.holdTipSeen && UI.showHoldTip(cell)) seeHoldTip();   // 말풍선이 그 칸을 가리키는 동안은 옮기지 않는다
      else if (!one) { autoNextPage(); if (cell) sinkLater(name); }
    } else {
      SFX.out(); haptic(6);
      if (cell) sinkLater(name);   // 다시 뺀 칸은 안 챙긴 칸 맨 뒤로 돌아온다
    }
  }
  // 길게 누르기 말풍선을 봤다 (다시 띄우지 않는다)
  function seeHoldTip() {
    if (S.settings.holdTipSeen) return;
    S.settings.holdTipSeen = true;
    save();
  }
  // '꺼낼 것' 칸: 어제 가방에서 꺼냈다고 표시만 한다 (챙김 수·기록·다 챙김에는 넣지 않는다)
  function toggleOut(btn) {
    var kid = curKid();
    if (!kid) return;
    var ck = Logic.checkKey(kid.id, bagKey()), name = btn.getAttribute('data-name');
    var list = S.outs[ck] || (S.outs[ck] = []);
    var i = list.indexOf(name);
    if (i >= 0) list.splice(i, 1); else list.push(name);
    save();
    UI.updateOut(btn, i < 0);
    if (i < 0) { UI.stamp(btn); SFX.out(); } else SFX.page();
  }
  // R-86 그날 기록에 고른 스티커가 있으면 새로 만든 기록 줄(snap)로 옮긴다
  function keepStk(snap, kid, k) {
    for (var j = 0; j < S.history.length; j++) {
      var h = S.history[j];
      if (h.kid === kid.id && h.date === k && Logic.validStk(h.stk)) { snap.stk = h.stk; return; }
    }
  }
  // R-86 다 챙겼어요 창에서 스티커 셋 중 하나를 고르면 그날 기록에 stk 로 저장한다 (붙이기 전까지 바꿀 수 있다)
  function pickSticker(b) {
    var wrap = $('done-pick');
    var kidId = wrap && wrap.getAttribute('data-kid'), k = wrap && wrap.getAttribute('data-date');
    var n = +b.getAttribute('data-i');
    var kid = null;
    S.kids.forEach(function (x) { if (x.id === kidId) kid = x; });
    if (!kid || !k || !Logic.validStk(n) || b.disabled) return;
    if (Logic.stickerChoices(S.history, kid.id, k).indexOf(n) < 0) return;
    var h = null;
    S.history.forEach(function (x) { if (x.kid === kid.id && x.date === k && x.total > 0 && x.done === x.total) h = x; });
    if (!h) return;
    if (h.stk === n) return;
    h.stk = n;
    save();
    UI.renderDone(S, kid, k, V.kidMode);
    var on = document.querySelector('#done-pick [data-i="' + n + '"]');
    if (on) on.focus();
    SFX.page();
    haptic(10);
    if (V.kidMode) speak(DATA.STICKERS[n].name + ' 스티커');
    renderAll();
  }
  // R-92 어른 확인: #done-confirm 을 900ms 길게 누르면 그날 기록의 pending 을 지우고 저장한 뒤 다 챙겼어요 창을 다시 그린다
  var CONFIRM_HOLD_MS = 900;
  function adultConfirm(b) {
    var kidId = b && b.getAttribute('data-kid'), k = b && b.getAttribute('data-date');
    var kid = null;
    S.kids.forEach(function (x) { if (x.id === kidId) kid = x; });
    if (!kid || !k) return false;
    var h = null;
    S.history.forEach(function (x) { if (x.kid === kid.id && x.date === k && x.pending === true) h = x; });
    if (!h) return false;
    delete h.pending;
    save();
    UI.renderDone(S, kid, k, V.kidMode);
    renderAll();
    SFX.done();
    haptic([20, 60, 30]);
    UI.toast('어른이 확인했어요. 스티커가 모음판에 들어갔어요');
    var st = document.querySelector('#done-sticker [data-act="sticker-stick"]');
    if (st) st.focus();
    return true;
  }
  // 짧게 누르면(또는 키보드로 누르면) 길게 누르라고만 알린다
  function adultConfirmTap() {
    UI.toast('어른이 버튼을 길게 눌러 확인해요');
    haptic(8);
  }
  function completeBag(kid, k) {
    var snap = Logic.snapshot(S, kid, k);
    if (!snap.total || snap.done !== snap.total) return;
    keepStk(snap, kid, k);   // R-86 그날 이미 고른 스티커(stk 0~11)가 있으면 새 기록에도 담는다
    // R-92 아이가 챙겨요로 다 챙긴 날은 어른이 확인할 때까지 대기(pending). 어른이 챙기면 바로 확정
    if (V.kidMode) snap.pending = true;
    S.history = S.history.filter(function (h) { return !(h.kid === kid.id && h.date === k); });
    S.history.push(snap);
    save();
    var sh =document.querySelector('#sheet-bag .bag-sheet');
    if (sh) sh.classList.add('closed');
    SFX.done();
    var wait =document.body.classList.contains('reduce') ? 0 : 650;
    setTimeout(function () {
      var bag = Logic.buildBag(S, kid, k), pr = Logic.progress(S, kid, bag);
      if ((!pr.total || pr.done !== pr.total) && !Logic.nightDone(S, kid, bag)) return;   // 그 사이 다시 뺐으면 그대로
      UI.hideBubble();
      UI.closeSheet('sheet-bag');
      UI.renderDone(S, kid, k, V.kidMode);
      openSheet('ov-done');
      UI.avaCheer('party');   // 다 챙겼어요 창의 아이 얼굴이 빙글 춤춘다
      if (V.kidMode) speak('가방 다 챙겼어요');
      haptic([20, 60, 20, 60, 40]);
      UI.confetti($('ov-done'));
      renderAll();
    }, wait);
  }
  function checkAll() {
    var kid = curKid();
    if (!kid) return;
    var k = bagKey();
    var bag = Logic.buildBag(S, kid, k);
    if (!bag.items.length) return;
    rememberUndo();
    S.checks[Logic.checkKey(kid.id, k)] = bag.items.map(function (it) { return it.name; });
    save();
    UI.renderBagSheet(S, V, kid, bag);
    renderAll();
    SFX.in();
    completeBag(kid, k);
  }
  // '어제 넣은 것 그대로': 앞 학교 가는 날 챙겼고 오늘 가방에도 있는 물건(아침 물건 빼고)을 한 번에 챙김으로
  function carryCheck() {
    var kid = curKid();
    if (!kid || V.kidMode) return;
    var k = bagKey();
    var ck = Logic.checkKey(kid.id, k);
    var done = S.checks[ck] || [];
    var add = Logic.carryOver(S, kid, k).filter(function (x) { return done.indexOf(x) < 0; });
    if (!add.length) return;
    rememberUndo();
    S.checks[ck] = done.concat(add);
    if (!S.settings.coachSeen) S.settings.coachSeen = true;
    refreshHistory(kid, k);
    save();
    var bag = Logic.buildBag(S, kid, k);
    UI.renderBagSheet(S, V, kid, bag);
    renderAll();
    SFX.in();
    haptic(12);
    var pr = Logic.progress(S, kid, bag);
    UI.toast('어제 넣은 것 ' + add.length + '개를 그대로 챙겼어요', true);
    // 다 챙기게 되면 '모두 ✓' 와 같이 다 챙김으로 (되돌리기는 칭찬 창 뒤에도 알림에 남는다)
    if ((pr.total && pr.done === pr.total) || Logic.nightDone(S, kid, bag)) completeBag(kid, k);
  }
  // 아직 남은 물건이 있을 때 저장: '오늘은 여기까지 챙겼어요'
  function bagDone() {
    var kid = curKid();
    if (!kid) return;
    var k = bagKey();
    var snap = Logic.snapshot(S, kid, k);
    if (!snap.total) return UI.toast('이날 챙길 물건이 아직 없어요');
    if (snap.done === snap.total) return completeBag(kid, k);
    rememberUndo();
    keepStk(snap, kid, k);
    S.history = S.history.filter(function (h) { return !(h.kid === kid.id && h.date === k); });
    S.history.push(snap);
    save();
    UI.closeSheet('sheet-bag');
    renderAll();
    UI.toast('오늘은 여기까지 챙겼어요', true);
  }
  // 길게 누른 칸의 '내일은 빼기': 그날 가방에서만 뺀다
  function skipItem(name) {
    var kid = curKid();
    if (!kid || V.kidMode) return;
    var k = bagKey(), ck = Logic.checkKey(kid.id, k);
    rememberUndo();
    var sk = S.skips[ck] || (S.skips[ck] = []);
    if (sk.indexOf(name) < 0) sk.push(name);
    if (S.checks[ck]) S.checks[ck] = S.checks[ck].filter(function (x) { return x !== name; });
    refreshHistory(kid, k);
    save();
    UI.hideBubble();
    var bag = Logic.buildBag(S, kid, k);
    if (!bag.items.length) UI.closeSheet('sheet-bag');
    renderAll();
    UI.toast(name + '은(는) ' + relWord(k) + ' 가방에서 뺐어요', true);
    var pr = Logic.progress(S, kid, bag);
    if ((pr.total && pr.done === pr.total) || Logic.nightDone(S, kid, bag)) completeBag(kid, k);
  }
  // R-134 기한 알림장 물건의 '냈어요': S.delivered['아이|알림장 id'] 에 이름을 넣어 기한까지 남은 날 가방에서도 뺀다 (되돌리기 있음)
  function noteDelivered(name, ids) {
    var kid = curKid();
    if (!kid || !name) return;
    var key = Logic.norm(name).toLowerCase();
    var ns = S.notes.filter(function (n) { return n && n.kid === kid.id && n.until && ids.indexOf(n.id) >= 0; });
    if (!ns.length) return;
    rememberUndo();
    if (!S.delivered || typeof S.delivered !== 'object' || Array.isArray(S.delivered)) S.delivered = {};
    ns.forEach(function (n) {
      var dk = kid.id + '|' + n.id;
      var arr = S.delivered[dk] || (S.delivered[dk] = []);
      if (!arr.some(function (x) { return Logic.norm(x).toLowerCase() === key; })) arr.push(Logic.norm(name));
    });
    var k = bagKey(), ck = Logic.checkKey(kid.id, k);
    if (S.checks[ck]) S.checks[ck] = S.checks[ck].filter(function (x) { return x !== name; });
    refreshHistory(kid, k);
    save();
    UI.hideBubble();
    var bag = Logic.buildBag(S, kid, k);
    if (!bag.items.length) UI.closeSheet('sheet-bag');
    renderAll();
    UI.toast(name + '은(는) 냈어요. 이제 가방에 넣지 않아요', true);
    var pr = Logic.progress(S, kid, bag);
    if (pr.total && pr.done === pr.total) completeBag(kid, k);
  }
  // 길게 누른 칸의 '아침에 넣기'/'밤에 넣기': 그 물건을 아침 물건 목록(S.morning)에 넣거나 뺀다 (모든 날에)
  function morningToggle(name) {
    var kid = curKid();
    if (!kid || V.kidMode) return;
    var key = Logic.norm(name).toLowerCase();
    var before = S.morning.length;
    S.morning = S.morning.filter(function (m) { return Logic.norm(m).toLowerCase() !== key; });
    var on = S.morning.length === before;
    if (on) S.morning.push(Logic.norm(name));
    var k = bagKey();
    refreshHistory(kid, k);
    save();
    UI.hideBubble();
    var bag = Logic.buildBag(S, kid, k);
    UI.renderBagSheet(S, V, kid, bag);
    renderAll();
    UI.toast(on ? name + '은(는) 아침에 넣어요' : name + '은(는) 밤에 넣어요');
    var pr = Logic.progress(S, kid, bag);
    if (on && ((pr.total && pr.done === pr.total) || Logic.nightDone(S, kid, bag))) completeBag(kid, k);
  }
  // 길게 누른 칸의 '입고 가요'/'가방에 넣어요': 그 물건을 입고 갈 것 목록(S.wear)에 넣거나 뺀다 (모든 날에).
  // 입고 갈 것은 가방 시트 '입고 가요' 쪽으로 따로 모이고, 챙김 수(progress)에는 그대로 든다
  function wearToggle(name) {
    var kid = curKid();
    if (!kid || V.kidMode) return;
    if (!Array.isArray(S.wear)) S.wear = [];
    var key = Logic.norm(name).toLowerCase();
    var before = S.wear.length;
    S.wear = S.wear.filter(function (m) { return Logic.norm(m).toLowerCase() !== key; });
    var on = S.wear.length === before;
    if (on) S.wear.push(Logic.norm(name));
    save();
    UI.hideBubble();
    var bag = Logic.buildBag(S, kid, bagKey());
    UI.renderBagSheet(S, V, kid, bag);
    renderAll();
    UI.toast(on ? name + '은(는) 입고 가요. 밤에 꺼내 두세요' : name + '은(는) 가방에 넣어요');
  }
  // 늘 학교에 두는 물건(S.stay)을 바꾼 뒤: 빠진 물건의 챙김 표시를 지우고, 빠져서 다 챙긴 것이 되면 skipItem 처럼 닫는다
  function changeStay(change, msg) {
    var kid = curKid(), k = bagKey();
    var before = kid ? Logic.buildBag(S, kid, k).items.length : 0;
    rememberUndo();
    change();
    UI.hideBubble();
    var bag = kid ? Logic.buildBag(S, kid, k) : null;
    if (kid) {
      var ck = Logic.checkKey(kid.id, k);
      var names = bag.items.map(function (it) { return it.name; });
      if (S.checks[ck]) S.checks[ck] = S.checks[ck].filter(function (x) { return names.indexOf(x) >= 0 || !Logic.isStay(S, x); });
      refreshHistory(kid, k);
    }
    save();
    if (kid && !bag.items.length) UI.closeSheet('sheet-bag');
    renderAll();
    UI.toast(msg, true);
    if (!kid || bag.items.length >= before) return;
    var pr = Logic.progress(S, kid, bag);
    if ((pr.total && pr.done === pr.total) || Logic.nightDone(S, kid, bag)) completeBag(kid, k);
  }
  // 길게 누른 칸의 '늘 학교에 둬요': 모든 날 가방에서 뺀다. 알림장에 적힌 날에는 남는다
  function stayToggle(name) {
    if (!curKid() || V.kidMode) return;
    var n = Logic.norm(name), key = n.toLowerCase();
    if (Logic.isStay(S, n)) {
      return changeStay(function () {
        S.stay = S.stay.filter(function (x) { return Logic.norm(x).toLowerCase() !== key; });
      }, n + '은(는) 학교에 두지 않아요');
    }
    var it = Logic.buildBag(S, curKid(), bagKey()).items.filter(function (x) { return x.name === name; })[0];
    changeStay(function () { S.stay.push(n); },
      n + (it && it.group === 'note' ? '은(는) 늘 학교에 둬요. 이날은 알림장에 있어 남아요' : '은(는) 늘 학교에 둬요'));
  }
  // R-140 길게 누른 칸의 '늘 가방에 있어요'/'매일 확인할래요': 그 물건을 늘 가방 목록(S.always)에 넣거나 뺀다 (모든 날에).
  // 늘 가방 물건은 누르지 않아도 챙긴 것으로 센다(Logic.progress·nightDone·snapshot). 그래서 다 챙기게 되면 completeBag
  function alwaysToggle(name) {
    var kid = curKid();
    if (!kid || V.kidMode || !name) return;
    rememberUndo();
    if (!Array.isArray(S.always)) S.always = [];
    var n = Logic.norm(name), key = n.toLowerCase();
    var before = S.always.length;
    S.always = S.always.filter(function (m) { return Logic.norm(m).toLowerCase() !== key; });
    var on = S.always.length === before;
    if (on) S.always.push(n);
    var k = bagKey();
    refreshHistory(kid, k);
    save();
    UI.hideBubble();
    var bag = Logic.buildBag(S, kid, k);
    if (UI.isOpen('sheet-bag')) UI.renderBagSheet(S, V, kid, bag);
    renderAll();
    UI.toast(on ? n + '은(는) 늘 가방에 있어요. 누르지 않아도 챙긴 것으로 세요' : n + '은(는) 매일 확인해요', true);
    var pr = Logic.progress(S, kid, bag);
    if (on && ((pr.total && pr.done === pr.total) || Logic.nightDone(S, kid, bag))) completeBag(kid, k);
  }
  // R-144 첫 가방 시트의 '늘 넣어 두는 것' 줄: 칩을 누르면 그 물건을 S.always 에 넣거나 뺀다(norm·소문자 비교).
  // 줄에서 여러 개를 연달아 고르므로 알림·다 챙김 창은 띄우지 않고 시트만 다시 그린다(다 챙김은 '다 골랐어요' 뒤에)
  function alwaysPick(name) {
    var kid = curKid();
    if (!kid || V.kidMode || !name) return;
    if (!Array.isArray(S.always)) S.always = [];
    var n = Logic.norm(name), key = n.toLowerCase();
    var before = S.always.length;
    S.always = S.always.filter(function (m) { return Logic.norm(m).toLowerCase() !== key; });
    var on = S.always.length === before;
    if (on) S.always.push(n);
    var k = bagKey();
    refreshHistory(kid, k);
    save();
    var bag = Logic.buildBag(S, kid, k);
    if (UI.isOpen('sheet-bag')) UI.renderBagSheet(S, V, kid, bag);
    renderAll();
    SFX.page();
  }
  // R-144 '다 골랐어요': 다시 묻지 않게 alwaysAsked=true 로 저장하고 줄을 지운다. 되돌리기 토스트로 줄을 다시 열 수 있다
  function alwaysAskDone() {
    var kid = curKid();
    if (!kid || V.kidMode) return;
    rememberUndo();
    S.settings.alwaysAsked = true;
    save();
    var box = document.getElementById('always-ask');
    if (box && box.parentNode) box.parentNode.removeChild(box);
    var bag = Logic.buildBag(S, kid, bagKey());
    var pr = Logic.progress(S, kid, bag);
    var n = (S.always || []).length;
    UI.toast(n ? '늘 넣어 두는 것 ' + n + '개는 누르지 않아도 챙긴 것으로 세요' : '이제 묻지 않아요. 칸을 길게 누르면 언제든 고를 수 있어요', true);
    if (pr.total && pr.done === pr.total) completeBag(kid, bagKey());
  }
  // R-149 하교 줄 칩: 앞 학교 가는 날(Logic.prevSchoolDay(bagKey()))의 하교 물건(homeItems)을 가져왔다고 표시하거나 지운다.
  // S.homeChecks[Logic.checkKey(kid.id, 그날)] 배열에 이름을 넣고 뺀다(norm·소문자 비교). 되돌리기 토스트
  function homeCheck(name) {
    var kid = curKid();
    if (!kid || !name) return;
    var hk = Logic.prevSchoolDay(bagKey(), (S.settings && S.settings.holidays) || []);
    var n = Logic.norm(name), key = n.toLowerCase();
    var ok = Logic.homeItems(S, kid, hk).some(function (h) { return Logic.norm(h.name).toLowerCase() === key; });
    if (!ok) return;
    rememberUndo();
    if (typeof S.homeChecks !== 'object' || !S.homeChecks || Array.isArray(S.homeChecks)) S.homeChecks = {};
    var ck = Logic.checkKey(kid.id, hk);
    var arr = Array.isArray(S.homeChecks[ck]) ? S.homeChecks[ck] : [];
    var before = arr.length;
    arr = arr.filter(function (x) { return Logic.norm(x).toLowerCase() !== key; });
    var on = arr.length === before;
    if (on) arr.push(n);
    if (arr.length) S.homeChecks[ck] = arr; else delete S.homeChecks[ck];
    save();
    renderAll();
    var left = Logic.homeLeft(S, kid, hk).length;
    if (on) SFX.page();
    UI.toast(on ? n + ' 가져왔어요' + (left ? ' · 남은 것 ' + left + '개' : ' · 하교 물건 다 가져왔어요') : n + ' 가져옴 표시를 지웠어요', true);
  }
  // R-110 길게 누른 칸의 '꾸러미에서 빼기': 그날 그 물건을 넣은 수업·방과후 꾸러미(buildBag 의 sources 에 이름이 든 것)에서
  // 그 물건을 아예 지운다. 다음 날부터 그 꾸러미 날에도 나오지 않는다. 묻고 나서 하고, 되돌리기 토스트를 띄운다
  function packItemOut(name) {
    var kid = curKid();
    if (!kid || V.kidMode || !name) return;
    var k = bagKey();
    var packs = Logic.itemPacks(S, kid, k, name);
    UI.hideBubble();
    if (!packs.length) return UI.toast('이 물건이 든 꾸러미를 찾지 못했어요');
    var names = packs.map(function (p) { return p.name; }).join(' · ');
    var ids = packs.map(function (p) { return p.id; });
    askConfirm(names + ' 꾸러미에서 ' + name + '을(를) 뺄까요? 다음부터 그 꾸러미 날에도 나오지 않아요', '꾸러미에서 빼기', function () {
      if (curKid() !== kid) return;
      rememberUndo();
      Logic.packItemOut(S.packs.filter(function (p) { return ids.indexOf(p.id) >= 0; }), name);
      var ck = Logic.checkKey(kid.id, k);
      var bag = Logic.buildBag(S, kid, k);
      // 알림장·매일 등 다른 곳에서도 나오지 않게 되면 그 칸의 챙김 표시를 지운다
      var still = bag.items.some(function (x) { return x.name === name; });
      if (!still && S.checks[ck]) S.checks[ck] = S.checks[ck].filter(function (x) { return x !== name; });
      refreshHistory(kid, k);
      save();
      UI.hideBubble();
      if (!bag.items.length) UI.closeSheet('sheet-bag');
      else if (UI.isOpen('sheet-bag')) UI.renderBagSheet(S, V, kid, bag);
      renderAll();
      UI.toast(names + ' 꾸러미에서 ' + name + '을(를) 뺐어요', true);
      var pr = Logic.progress(S, kid, bag);
      if (!still && ((pr.total && pr.done === pr.total) || Logic.nightDone(S, kid, bag))) completeBag(kid, k);
    });
  }
  // 꾸러미 물건 가운데 이름에 '교과서'가 든 것을 모두 학교에 둔다
  function stayTextbooks() {
    var names = [];
    S.packs.forEach(function (p) {
      p.items.forEach(function (x) {
        var n = Logic.norm(x);
        if (n.indexOf('교과서') >= 0 && !Logic.isStay(S, n) && names.indexOf(n) < 0) names.push(n);
      });
    });
    if (!names.length) return UI.toast('더 둘 교과서가 없어요');
    changeStay(function () { S.stay = S.stay.concat(names); }, '교과서 ' + names.length + '가지를 늘 학교에 둬요');
  }
  // R-95 물건마다 집 안 놓는 곳 (S.places, 키는 norm·소문자 이름, 값 20자 이하)
  function placeOf(name) { return Logic.placeOf(S, name); }
  // 읽어 줄 때 '은'/'는' (마지막 글자에 받침이 있으면 '은', 한글이 아니면 '는')
  function topicJosa(name) {
    var c = String(name || '').trim().slice(-1).charCodeAt(0);
    return c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 ? '은' : '는';
  }
  function placeEdit(name) {
    if (!curKid() || V.kidMode || !name) return;
    UI.showPlaceEdit(name, placeOf(name));
  }
  function placeSave(name) {
    if (!curKid() || V.kidMode || !name) return;
    var inp = $('place-input');
    if (!inp) return;
    if (!S.places || typeof S.places !== 'object' || Array.isArray(S.places)) S.places = {};
    var key = Logic.norm(name).toLowerCase();
    var v = Array.from(Logic.norm(inp.value)).slice(0, 20).join('');
    var had = !!S.places[key];
    rememberUndo();
    if (v) S.places[key] = v; else delete S.places[key];
    save();
    UI.hideBubble();   // 칸의 📍 줄은 아이가 챙겨요에서만 그리므로 지금 칸을 다시 그릴 필요는 없다
    UI.toast(v ? name + topicJosa(name) + ' ' + v + '에 둬요' : (had ? name + '의 놓는 곳을 지웠어요' : '놓는 곳을 비워 두었어요'), !!(v || had));
  }
  // R-112 물건 칸 그림 직접 고르기: 말풍선을 그림 칩 고르기로 바꾼다 (지금 그림이 눌린 칩)
  function picEdit(name) {
    if (!curKid() || V.kidMode || !name) return;
    UI.showPicEdit(name, Logic.picFor(S, name));
  }
  // 고른 그림을 S.itemPics['norm·소문자 이름'] 에 넣는다. 'bag'(가방 그림)을 고르면 키를 지워 이름으로 찾은 그림으로 돌아간다
  function picSet(name, id) {
    var kid = curKid();
    if (!kid || V.kidMode || !name || !Logic.isIconId(id)) return;
    if (!S.itemPics || typeof S.itemPics !== 'object' || Array.isArray(S.itemPics)) S.itemPics = {};
    var key = Logic.picKey(name);
    rememberUndo();
    if (id === 'bag') delete S.itemPics[key]; else S.itemPics[key] = id;
    save();
    UI.hideBubble();
    if (UI.isOpen('sheet-bag')) UI.renderBagSheet(S, V, kid, Logic.buildBag(S, kid, bagKey()));
    renderAll();
    var ic = DATA.ICONS.filter(function (x) { return x.id === Logic.picFor(S, name); })[0];
    UI.toast(id === 'bag' ? name + '의 그림을 처음대로 돌렸어요' : name + ' 칸에 ' + (ic ? ic.name : '') + ' 그림을 그려요', true);
  }
  function showWhy(btn) {
    var kid = curKid();
    if (!kid || !btn) return;
    var k = bagKey(), name = btn.getAttribute('data-name');
    var it = Logic.buildBag(S, kid, k).items.filter(function (x) { return x.name === name; })[0];
    if (!it) return;
    var where = placeOf(it.name);
    UI.showBubble(btn, it, relWord(k), V.kidMode, where, buyIndex(it.name) >= 0);
    if (!V.kidMode) seeHoldTip();   // 직접 길게 눌러 봤으면 알려 줄 필요가 없다
    else if (where) speak(it.name + topicJosa(it.name) + ' ' + where + '에 있어요');   // R-95 '리코더는 거실 서랍에 있어요' — 아이가 혼자 찾아 꺼내게
  }
  function toggleKidMode() {
    // 켜기는 한 번 누르기, 끄기는 어른이 길게 누르기 (아이 혼자서는 다른 설정을 바꿀 수 없게)
    if (V.kidMode) return UI.toast('어른이 이 버튼을 길게 누르면 꺼져요');
    V.kidMode = true;
    V.pg.bag = 0;
    var kid = curKid();
    if (kid) UI.renderBagSheet(S, V, kid, Logic.buildBag(S, kid, bagKey()));
    SFX.inKid();
    UI.toast('아이가 챙겨요! 칸을 눌러 가방에 쏙 넣어요');
  }
  // R-143 '하나씩'/'모두 보기' 칩: 아이가 챙겨요 안에서만 바꾼다
  function kidOneToggle() {
    var kid = curKid();
    if (!kid || !V.kidMode) return;
    V.kidOne = !V.kidOne;
    UI.renderBagSheet(S, V, kid, Logic.buildBag(S, kid, bagKey()));
    SFX.page();
    haptic(8);
    var t = V.kidOne ? $('kid-one') && $('kid-one').querySelector('[data-act="kid-one-in"]') : $('kid-one-toggle');
    if (t && !t.disabled) { try { t.focus({ preventScroll: true }); } catch (e) { /* 포커스 못 해도 된다 */ } }
  }
  // R-152 가방 시트 '쪽별'/'자리별' 칩: 쪽을 알림장·수업… 쪽 차례와 집 안 놓는 곳 차례 사이로 바꾼다 (첫 쪽부터 다시)
  function bsOrder() {
    var kid = curKid();
    if (!kid) return;
    S.settings.bagOrder = S.settings.bagOrder === 'place' ? 'group' : 'place';
    save();
    clearTimeout(sinkTimer);
    clearTimeout(pageTimer);
    V.pg.bag = 0;
    if (UI.isOpen('sheet-bag')) UI.renderBagSheet(S, V, kid, Logic.buildBag(S, kid, bagKey()));
    SFX.page();
    haptic(8);
    var place = S.settings.bagOrder === 'place';
    var none = place && !Object.keys(S.places || {}).length;
    UI.toast(place ? (none ? '놓는 곳을 정하면 자리마다 모여요 (칸을 길게 눌러 놓는 곳)' : '집 안 자리 순서로 챙겨요') : '알림장·수업 쪽별로 챙겨요');
  }
  // R-143 '넣었어요': 그 물건 이름으로 칸 누르기(toggleCheck)와 같은 흐름 — 날기·소리·스티커·다 챙김까지 그대로
  function kidOneIn(b) {
    var kid = curKid(), name = b && b.getAttribute('data-name');
    if (!kid || !V.kidMode || !V.kidOne || !name || b.disabled) return;
    var done = S.checks[Logic.checkKey(kid.id, bagKey())] || [];
    if (done.indexOf(name) >= 0) { UI.renderKidOne(S, V, kid, Logic.buildBag(S, kid, bagKey())); return; }   // 빨리 두 번 눌러도 다시 빼지 않는다
    toggleCheck(b);
  }
  function kidModeOff() {
    V.kidMode = false;
    V.pg.bag = 0;
    var kid = curKid();
    if (kid && UI.isOpen('sheet-bag')) UI.renderBagSheet(S, V, kid, Logic.buildBag(S, kid, bagKey()));
    UI.toast('어른 화면으로 돌아왔어요');
  }

  // ---- 복사 ----
  function copyText(t, okMsg) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = t;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      UI.toast(ok ? okMsg : '복사하지 못했어요. 글을 길게 눌러 직접 복사해 주세요');
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(t).then(function () { UI.toast(okMsg); }, fallback);
        return;
      }
    } catch (e) { /* 아래로 */ }
    fallback();
  }
  // 가족에게 보낼 글: '하윤이 11월 2일(월) 가방 다 챙겼어요 🎒' + 데리러 갈 사람 한 줄
  function share() {
    var kid = curKid();
    if (!kid) return UI.toast('아이를 먼저 알려 주세요');
    copyText(Logic.shareText(S, kid, Logic.buildBag(S, kid, bagKey())), '가족에게 보낼 글을 복사했어요');
  }
  function doneCopy() {
    var kid = curKid();
    if (!kid) return UI.toast('아이를 먼저 알려 주세요');
    var t = Logic.doneText(S, kid, Logic.buildBag(S, kid, bagKey()));
    if (!t) return UI.toast('다 챙기면 보낼 수 있어요');
    copyText(t, '가족에게 보낼 글을 복사했어요');
  }

  // ---- 며칠 뒤 준비물·가방 달력 ----
  function openUpcoming() {
    var kid = curKid();
    if (!kid) return;
    UI.renderUpcoming(S, kid, bagKey(), todayKey());
    openSheet('sheet-upcoming');
  }
  // 이번 주 가방: 지금 챙길 가방 날부터 학교 가는 날 5일
  function openWeekBag() {
    var kid = curKid();
    if (!kid) return;
    UI.renderWeekBag(S, kid, Logic.bagDate(now(), S.settings), todayKey());
    openSheet('sheet-weekbag');
  }
  // R-113 가방 화면 하교 칩: 그 요일(data-d, 지금 보는 가방 날의 요일) 하교 데리러 갈 사람 고르기 시트
  function homeWhoOpen(b) {
    var kid = curKid();
    if (!kid) return;
    var k = bagKey(), d = +b.getAttribute('data-d');
    if (!(d >= 1 && d <= 5) || Logic.dow(k) !== d) return;
    V.homeWho = { d: d, k: k };
    UI.renderHomeWho(S, kid, k, d);
    openSheet('sheet-homewho');
  }
  // 고르면 그날 쓰는 시간표(Logic.weekFor — 학기 시간표면 그 학기)의 week[d].home = { who } 로 매주 같은 요일에 둔다.
  // '정하지 않음'이면 home 을 지운다. 이름은 12자까지(store.js fill 과 같은 한도)
  function homeWhoSet(b) {
    var kid = curKid(), hw = V.homeWho;
    if (!kid || !hw) return;
    var wk = Logic.weekFor(kid, hw.k);
    if (!wk || !wk[hw.d]) return;
    var who = Array.from(Logic.norm(b.getAttribute('data-who') || '')).slice(0, 12).join('');
    var before = (wk[hw.d].home && wk[hw.d].home.who) || '';
    UI.closeSheet('sheet-homewho');
    V.homeWho = null;
    if (who === before) return;
    rememberUndo();
    if (who) wk[hw.d].home = { who: who }; else delete wk[hw.d].home;
    save();
    renderAll();
    var day = DATA.DOW[hw.d] + '요일';
    UI.toast(who ? '매주 ' + day + ' 하교 → ' + who : '매주 ' + day + ' 하교 데리러 갈 사람을 비웠어요', true);
  }
  // 줄을 누르면 그날 가방으로
  function weekBagDay(b) {
    var d = b.getAttribute('data-date');
    if (!Logic.validKey(d || '')) return;
    V.offset = offsetTo(d);
    UI.closeSheet('sheet-weekbag');
    renderAll();
    go('bag');
  }
  // 살 것: 며칠 뒤 준비물 칩을 눌러 모으고, 한 번에 복사해 장 보러 간다
  function buyToggle(name) {
    var t = Logic.norm(name);
    if (!t) return;
    var low = t.toLowerCase();
    var i = -1;
    S.buy.forEach(function (x, j) { if (i < 0 && Logic.norm(x).toLowerCase() === low) i = j; });
    if (i >= 0) S.buy.splice(i, 1);
    else S.buy.push(t);
    save();
    renderAll();   // 시트의 칩과 가방 화면의 '사 둘 것 n개' 칩을 함께 맞춘다
  }
  // R-107 살 것에서 그 이름의 자리 (norm·소문자로 비교, 없으면 -1)
  function buyIndex(name) {
    var low = Logic.norm(name).toLowerCase();
    var i = -1;
    if (!low || !Array.isArray(S.buy)) return -1;
    S.buy.forEach(function (x, j) { if (i < 0 && Logic.norm(x).toLowerCase() === low) i = j; });
    return i;
  }
  // R-107 가방 칸을 길게 눌러 '다 떨어졌어요': 살 것에 넣는다 (이미 있으면 뺀다). 되돌리기 토스트
  function buyMark(name) {
    if (!curKid() || V.kidMode) return;
    var t = Logic.norm(name);
    if (!t) return;
    if (!Array.isArray(S.buy)) S.buy = [];
    rememberUndo();
    var i = buyIndex(t);
    if (i >= 0) S.buy.splice(i, 1);
    else S.buy.push(t);
    save();
    UI.hideBubble();
    renderAll();
    UI.toast(i >= 0 ? t + topicJosa(t) + ' 살 것에서 뺐어요' : t + topicJosa(t) + ' 살 것에 담았어요 (사 둘 것 ' + S.buy.length + '개)', true);
  }
  // R-116 며칠 뒤 준비물을 미리 가방에 넣어 두었다고 표시한다: 그 날짜 checks 에 넣고 뺀다 (그날 가방에서 이미 챙긴 칸이 된다). 되돌리기 토스트
  function preCheck(date, name) {
    var kid = curKid();
    if (!kid || !date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    var t = Logic.norm(name);
    if (!t) return;
    rememberUndo();
    var ck = Logic.checkKey(kid.id, date);
    var list = S.checks[ck] || (S.checks[ck] = []);
    var i = list.indexOf(t);
    if (i >= 0) list.splice(i, 1); else list.push(t);
    if (!list.length) delete S.checks[ck];
    save();
    renderAll();
    if (i < 0) haptic(12);
    UI.toast(i >= 0 ? t + topicJosa(t) + ' 미리 챙김에서 뺐어요' : t + topicJosa(t) + ' 미리 챙겼어요 (' + Logic.shortLabel(date) + ' 가방에 챙김으로 보여요)', true);
  }
  // R-107 가방 화면의 '사 둘 것 n개' 칩: 며칠 뒤 준비물 시트를 열어 살 것 줄·복사 버튼을 보인다
  function buyOpen() {
    openUpcoming();
    var row = $('up-buy-now');
    if (row && row.scrollIntoView) { try { row.scrollIntoView({ block: 'nearest' }); } catch (e) { /* 못 굴려도 보인다 */ } }
  }
  function buyCopy() {
    if (!S.buy.length) return UI.toast('살 것을 먼저 눌러 골라 주세요');
    copyText(Logic.buyText(S.buy), '살 것 ' + S.buy.length + '개를 복사했어요');
  }
  function buyClear() {
    if (!S.buy.length) return;
    rememberUndo();
    S.buy = [];
    save();
    renderAll();
    UI.toast('살 것을 비웠어요', true);
  }
  function openCal() {
    V.cal = bagKey().slice(0, 7);
    if (V.cal > todayKey().slice(0, 7)) V.cal = todayKey().slice(0, 7);
    UI.closeSheet('ov-done');
    UI.renderCal(S, curKid(), V.cal);
    openSheet('sheet-cal');
  }
  // 약속 상 저장: 수·상이 바뀌면 오늘(가방 날짜)부터 새로 센다. 약속 없음이면 상도 비운다
  function goalSave() {
    var n = +$('goal-n').value || 0;
    var prize = Array.from(($('goal-prize').value || '').replace(/\s+/g, ' ').trim()).slice(0, 20).join('');
    if (n && !prize) { $('goal-err').textContent = '모으면 받을 상을 적어 주세요'; $('goal-prize').focus(); return; }
    var old = S.settings.goal || { n: 0, prize: '' };
    if (old.n === n && (old.prize || '') === (n ? prize : '')) return UI.toast('이미 이 약속이에요');
    rememberUndo();
    S.settings.goal = n ? { n: Math.max(0, Math.min(60, n)), prize: prize, since: todayKey() } : { n: 0, prize: '' };
    save();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    UI.renderCal(S, curKid(), V.cal || bagKey().slice(0, 7));
    UI.toast(n ? '스티커 ' + n + '장 모으면 "' + prize + '" — 약속했어요' : '약속을 지웠어요', true);
  }
  function calStep(n) {
    if (!V.cal) return;
    var p = V.cal.split('-'), y = +p[0], m = +p[1] + n;
    if (m < 1) { m = 12; y--; } else if (m > 12) { m = 1; y++; }
    V.cal = y + '-' + (m < 10 ? '0' : '') + m;
    UI.renderCal(S, curKid(), V.cal);
  }

  // ---- 알림장 ----
  function openNote(id, dateKey) {
    var kid = curKid();
    if (!kid) return UI.toast('아이를 먼저 알려 주세요');
    var n = id ? S.notes.filter(function (x) { return x.id === id; })[0] : null;
    // R-119 V.note.kids: 넣을 아이들. 새 알림장은 지금 아이만 눌린 채로 시작, 고치는 알림장에서는 칩 줄을 숨긴다
    V.note = { id: n ? n.id : null, items: n ? n.items.slice() : [], kids: [n ? n.kid : kid.id] };
    UI.renderKidPick(S, 'note-kids', 'note-kid', V.note.kids, !!n);
    UI.clearErr('note-kids', null);
    V.noteQ = ''; V.noteCat = 'all'; V.pg.sup = 0;
    setNoteMore(false);
    $('note-head').textContent = Logic.nameI(kid.name) + ' 알림장';
    $('note-date').value = n ? n.date : (dateKey || bagKey());
    $('note-title').value = n ? (n.title || '') : '';
    $('note-until').value = n && n.until ? n.until : '';   // R-134 비우면 하루만
    UI.clearErr('note-until', null);
    $('note-add').value = '';
    $('note-paste').value = '';
    $('note-q').value = '';
    $('note-sort').value = V.noteSort;
    $('note-del').style.display = n ? '' : 'none';
    UI.clearErr('note-add', 'note-err');
    UI.clearErr('note-date', null);
    UI.clearErr('note-paste', null);
    UI.renderNoteItems(V.note.items);
    UI.renderSupplies(S, V, V.note.items);
    UI.closeSheet('sheet-upcoming');
    openSheet('sheet-note');
  }
  // 알림장 '더 찾기': 찾기·순서·갈래 칸(#note-more-box)을 펼치거나 접는다
  function setNoteMore(on) {
    V.noteMore = !!on;
    $('note-more-box').hidden = !V.noteMore;
    $('note-more').setAttribute('aria-expanded', String(V.noteMore));
  }
  function noteAddItem(name) {
    var t = Logic.norm(name);
    if (!t) return UI.fieldErr('note-add', 'note-err', '준비물 이름을 넣어 주세요.');
    if (t.length > 40) return UI.fieldErr('note-add', 'note-err', '40자 안으로 넣어 주세요.');
    if (V.note.items.indexOf(t) >= 0) return UI.fieldErr('note-add', 'note-err', '이미 넣은 준비물이에요.');
    if (V.note.items.length >= 30) return UI.fieldErr('note-add', 'note-err', '한 번에 30개까지 넣을 수 있어요.');
    UI.clearErr('note-add', 'note-err');
    V.note.items.push(t);
    UI.renderNoteItems(V.note.items);
    UI.renderSupplies(S, V, V.note.items);
    return true;
  }
  function noteSupply(name) {
    var i = V.note.items.indexOf(name);
    if (i >= 0) V.note.items.splice(i, 1);
    else noteAddItem(name);
    UI.renderNoteItems(V.note.items);
    UI.renderSupplies(S, V, V.note.items);
  }
  // 알림장 글 붙여 넣기 → 가져갈 날과 준비물을 뽑아 넣는다 (이미 넣은 것은 그대로, 30개까지)
  function noteParse() {
    var r = Logic.parseNoteText($('note-paste').value, Logic.toKey(new Date()));
    var add = 0;
    r.items.forEach(function (x) {
      var have = V.note.items.some(function (y) { return y.toLowerCase() === x.toLowerCase(); });
      if (!have && V.note.items.length < 30) { V.note.items.push(x); add++; }
    });
    if (r.date) { $('note-date').value = r.date; UI.clearErr('note-date', null); }
    if (!add && !r.date) return UI.fieldErr('note-paste', 'note-err', '글에서 준비물을 찾지 못했어요.');
    UI.clearErr('note-paste', 'note-err');
    $('note-paste').value = '';
    UI.renderNoteItems(V.note.items);
    UI.renderSupplies(S, V, V.note.items);
    UI.toast((r.date ? Logic.shortLabel(r.date) + ' · ' : '') + '준비물 ' + add + '개 넣었어요');
  }
  function submitNote() {
    var kid = curKid();
    var d = $('note-date').value;
    if (!d || !Logic.validKey(d)) return UI.fieldErr('note-date', 'note-err', '가져갈 날을 골라 주세요.');
    var pending = Logic.norm($('note-add').value);
    if (pending && V.note.items.indexOf(pending) < 0) { if (noteAddItem(pending) !== true) return; $('note-add').value = ''; }
    if (!V.note.items.length) return UI.fieldErr('note-add', 'note-err', '준비물을 하나 이상 넣어 주세요.');
    var title = Logic.norm($('note-title').value);
    if (title.length > 40) return UI.fieldErr('note-title', 'note-err', '40자 안으로 넣어 주세요.');
    // R-134 언제까지: 비우면 하루만, 있으면 가져갈 날과 같거나 뒤여야 한다
    var until = $('note-until').value || '';
    if (until && (!Logic.validKey(until) || until < d)) return UI.fieldErr('note-until', 'note-err', '가져갈 날과 같거나 뒤 날을 골라 주세요.');
    var n = V.note.id ? S.notes.filter(function (x) { return x.id === V.note.id; })[0] : null;
    var kids = n ? [] : pickedKids(V.note.kids, kid);
    if (!n && !kids.length) return UI.fieldErr('note-kids', 'note-err', '넣을 아이를 한 명 이상 골라 주세요.');
    rememberUndo();
    if (n) { n.date = d; n.title = title; n.items = V.note.items.slice(); if (until) n.until = until; else delete n.until; }
    // R-119 새 알림장은 고른 아이마다 하나씩 (같은 준비물, 따로 지우고 고칠 수 있게 id 는 따로)
    else Logic.notesForKids(kids.map(function (k) { return k.id; }), d, title, V.note.items, function () { return Store.uid('n'); })
      .forEach(function (x) { if (until) x.until = until; S.notes.push(x); });
    save();
    UI.closeSheet('sheet-note');
    renderAll();
    var school = Logic.isSchoolDay(d, S.settings.holidays);
    UI.toast(Logic.shortLabel(d) + (until && until !== d ? '~' + Logic.shortLabel(until) + ' 날마다 ' : ' ') + kidsLabel(kids) + '가방에 ' + V.note.items.length + '개 넣었어요' + (school ? '' : ' (쉬는 날이에요)'), true);
  }
  function deleteNote() {
    var id = V.note && V.note.id;
    if (!id) return;
    askConfirm('이 알림장 준비물을 지울까요?', '지우기', function () {
      rememberUndo();
      S.notes = S.notes.filter(function (x) { return x.id !== id; });
      save();
      UI.closeSheet('sheet-note');
      renderAll();
      UI.toast('지웠어요', true);
    });
  }

  // ---- 행사 꾸러미 ----
  function openEvent() {
    if (!curKid()) return UI.toast('아이를 먼저 알려 주세요');
    V.eventPick = null;
    // R-119 V.eventKids: 행사 꾸러미를 넣을 아이들. 알림장에서 넘어오면 거기서 고른 아이들, 아니면 지금 아이만
    V.eventKids = UI.isOpen('sheet-note') && V.note && !V.note.id && V.note.kids && V.note.kids.length ? V.note.kids.slice() : [curKid().id];
    UI.renderKidPick(S, 'event-kids', 'event-kid', V.eventKids, false);
    UI.clearErr('event-kids', null);
    $('event-date').value = UI.isOpen('sheet-note') && $('note-date').value ? $('note-date').value : bagKey();
    UI.clearErr('event-date', 'event-err');
    UI.renderEvents(null);
    UI.closeSheet('sheet-note');
    openSheet('sheet-event');
  }
  function submitEvent() {
    var ev = DATA.EVENTS.filter(function (e) { return e.id === V.eventPick; })[0];
    if (!ev) { $('event-err').textContent = '행사를 골라 주세요.'; UI.flash($('event-list')); return; }
    var d = $('event-date').value;
    if (!d || !Logic.validKey(d)) return UI.fieldErr('event-date', 'event-err', '행사 날을 골라 주세요.');
    var kids = pickedKids(V.eventKids || [], curKid());
    if (!kids.length) return UI.fieldErr('event-kids', 'event-err', '넣을 아이를 한 명 이상 골라 주세요.');
    rememberUndo();
    // R-119 고른 아이마다 하나씩
    Logic.notesForKids(kids.map(function (k) { return k.id; }), d, ev.name, ev.items, function () { return Store.uid('n'); })
      .forEach(function (x) { S.notes.push(x); });
    save();
    UI.closeSheet('sheet-event');
    renderAll();
    UI.toast(Logic.shortLabel(d) + ' ' + kidsLabel(kids) + '가방에 ' + ev.name + ' 준비물을 넣었어요', true);
  }
  // R-119 고른 아이 id 들 → 있는 아이들 (아이가 1명뿐이면 칩 줄이 없으니 지금 아이)
  function pickedKids(ids, cur) {
    if (S.kids.length < 2) return cur ? [cur] : [];
    return S.kids.filter(function (k) { return ids.indexOf(k.id) >= 0; });
  }
  // 둘 이상이면 토스트 앞에 '2명 ' 을 붙인다 ('… 2명 가방에 넣었어요')
  function kidsLabel(kids) {
    return kids.length >= 2 ? kids.length + '명 ' : '';
  }
  // R-119 칩 누르기: 넣고 빼기 (0명이 되면 저장할 때 막는다)
  function toggleKidPick(list, id, boxId, act, errId) {
    var i = list.indexOf(id);
    if (i >= 0) list.splice(i, 1);
    else list.push(id);
    UI.clearErr(boxId, errId);
    UI.renderKidPick(S, boxId, act, list, false);
  }

  // ---- 시간표 ----
  function openCell(d, i) {
    V.cell = { d: d, i: i };
    UI.renderCellSheet(S, V, curKid());
    openSheet('sheet-cell');
  }
  // 다음 칸으로 넘어가 연달아 넣을 수 있게: 마지막 교시면 다음 요일 첫 칸, 금요일 마지막 교시에서만 닫는다
  function nextCell(kid) {
    var c = V.cell;
    if (c.i + 1 < kid.periods) c.i++;
    else if (c.d < 5) { c.d++; c.i = 0; }
    else { UI.closeSheet('sheet-cell'); return; }
    UI.renderCellSheet(S, V, kid);
  }
  // 가방 화면 수업 줄의 교시 칩: 보고 있는 가방 날의 요일 d·교시 i 칸을 연다. 처음엔 '매주', 이날만 바꾼 칸이면 '이날만'
  function openPeriodFix(i) {
    var kid = curKid();
    if (!kid) return UI.toast('아이를 먼저 알려 주세요');
    var k = bagKey(), d = Logic.dow(k), wk = Logic.weekFor(kid, k);   // R-101 그날 쓰는 학기 시간표
    if (d < 1 || d > 5 || !wk[d] || !(i >= 0) || i >= wk[d].p.length) return;
    var e = S.dayEdits[Logic.checkKey(kid.id, k)];
    var dayOver = !!(e && e.p && Object.prototype.hasOwnProperty.call(e.p, i + 1));
    V.cell = { d: d, i: i, k: k, bag: true, scope: dayOver ? 'day' : 'week' };
    UI.renderCellSheet(S, V, kid);
    openSheet('sheet-cell');
  }
  function setCellScope(v) {
    if (!V.cell || !V.cell.bag) return;
    V.cell.scope = v === 'day' ? 'day' : 'week';
    UI.renderCellSheet(S, V, curKid());
  }
  // 가방 화면에서 연 칸에 넣기: 매주면 시간표(kid.week), 이날만이면 S.dayEdits[...].p[교시번호]. 넣고 나면 시트를 닫는다
  function setCellFromBag(kid, packId) {
    var c = V.cell, k = c.k, ck = Logic.checkKey(kid.id, k), n = c.i + 1;
    packId = packId || null;
    var wasDone = bagIsDone(kid, k);
    rememberUndo();
    var e = S.dayEdits[ck] || { p: {}, after: {} };
    e.p = e.p || {}; e.after = e.after || {};
    var msg, wk = Logic.weekFor(kid, k);   // R-101 매주로 고치면 그날 쓰는 학기 시간표를 고친다
    if (c.scope === 'day') {
      if (packId === (wk[c.d].p[c.i] || null)) delete e.p[n];
      else e.p[n] = packId;
      msg = Logic.shortLabel(k) + ' ' + n + '교시만 ' + (packId ? '바꿨어요' : '빈 칸으로 했어요');
    } else {
      wk[c.d].p[c.i] = packId;
      delete e.p[n];   // 매주로 고치면 이 날 같은 칸의 이날만 바꾸기는 지워 고친 과목이 바로 보이게
      msg = '매주 ' + DATA.DOW[c.d] + '요일 ' + n + '교시를 ' + (packId ? '바꿨어요' : '빈 칸으로 했어요');
    }
    if (!Object.keys(e.p).length && !Object.keys(e.after).length) delete S.dayEdits[ck];
    else S.dayEdits[ck] = e;
    refreshHistory(kid, k);
    save();
    UI.closeSheet('sheet-cell');
    renderAll();
    UI.toast(msg, true);
    if (!wasDone && bagIsDone(kid, k)) completeBag(kid, k);
  }
  function setCell(packId) {
    var kid = curKid();
    if (V.cell && V.cell.bag) return setCellFromBag(kid, packId);
    rememberUndo();
    viewWeek(kid)[V.cell.d].p[V.cell.i] = packId;   // R-104 고르고 있는 학기 시간표
    save();
    var d = V.cell.d, i = V.cell.i;
    nextCell(kid);
    renderAll();
    var el = $('cell-' + d + '-' + i);
    if (el) el.classList.add('flash');
    UI.toast(packId ? DATA.DOW[d] + '요일 ' + (i + 1) + '교시에 넣었어요' : '빈 칸으로 바꿨어요', true);
  }
  function copyDay(to) {
    var kid = curKid();
    var from = V.cell.d;
    askConfirm(DATA.DOW[from] + '요일 시간표를 ' + DATA.DOW[to] + '요일에 덮어쓸까요? (방과후는 그대로예요)', '덮어쓰기', function () {
      rememberUndo();
      var wk = viewWeek(kid);
      wk[to].p = wk[from].p.slice();
      save();
      UI.closeSheet('sheet-cell');
      renderAll();
      UI.toast(DATA.DOW[to] + '요일에 복사했어요', true);
    });
  }
  // ---- R-104 바뀌는 시간표: kid.weeks 에 { from, week } 를 미리 넣고, 시간표 탭에서 칩으로 골라 고친다 ----
  // 시간표 탭에서 보고 고치는 시간표 (V.term = 고른 시작 날, '' 이면 지금 kid.week)
  function viewWeek(kid) { return Logic.termWeek(kid, V.term); }
  function openTerm() {
    var kid = curKid();
    if (!kid) return UI.toast('아이를 먼저 알려 주세요');
    V.term = Logic.termWeek(kid, V.term) === kid.week ? '' : V.term;
    V.termNew = true;
    var inp = $('term-from');
    inp.min = Logic.addDays(todayKey(), 1);   // 오늘 뒤만
    inp.value = '';
    $('term-base').textContent = (V.term ? Logic.shortLabel(V.term) + '부터 쓰는' : '지금') + ' 시간표를 그대로 본떠 만들어요. 만든 뒤 바뀐 칸만 고치세요.';
    UI.clearErr('term-from', 'term-err');
    openSheet('sheet-term');
  }
  function submitTerm() {
    var kid = curKid();
    if (!kid) return;
    var from = $('term-from').value;
    if (!from || !Logic.validKey(from)) return UI.fieldErr('term-from', 'term-err', '새 시간표를 쓰기 시작할 날을 골라 주세요.');
    if (from <= todayKey()) return UI.fieldErr('term-from', 'term-err', '내일부터 고를 수 있어요. 오늘 바뀌면 지금 시간표를 고치세요.');
    var has = Array.isArray(kid.weeks) && kid.weeks.some(function (e) { return e && e.from === from; });
    if (has) return UI.fieldErr('term-from', 'term-err', Logic.shortLabel(from) + '부터 쓰는 시간표가 이미 있어요. 위 칩에서 골라 고치세요.');
    rememberUndo();
    var copy = JSON.parse(JSON.stringify(viewWeek(kid)));   // 지금 보는 시간표의 깊은 복사
    if (!Array.isArray(kid.weeks)) kid.weeks = [];
    kid.weeks.push({ from: from, week: copy });
    kid.weeks.sort(function (a, b) { return a.from < b.from ? -1 : a.from > b.from ? 1 : 0; });
    V.term = from;
    save();
    UI.closeSheet('sheet-term');
    renderAll();
    go('week');
    UI.toast(Logic.shortLabel(from) + '부터 쓸 시간표를 만들었어요. 바뀐 칸을 눌러 고치세요', true);
  }
  function pickTerm(b) {
    var kid = curKid();
    if (!kid) return;
    var from = b.getAttribute('data-from') || '';
    V.term = from && Logic.termWeek(kid, from) !== kid.week ? from : '';
    renderAll();
  }
  function deleteTerm(b) {
    var kid = curKid();
    var from = b.getAttribute('data-from') || '';
    if (!kid || !from || !Array.isArray(kid.weeks)) return;
    askConfirm(Logic.shortLabel(from) + '부터 쓰는 시간표를 지울까요? 그날부터도 지금 시간표로 가방을 챙겨요.', '지우기', function () {
      rememberUndo();
      kid.weeks = kid.weeks.filter(function (e) { return e.from !== from; });
      if (!kid.weeks.length) delete kid.weeks;
      V.term = '';
      save();
      renderAll();
      UI.toast('지웠어요', true);
    });
  }

  // ---- 받은 시간표 글 붙여 넣기: 글에 있는 요일만 바꾸고 방과후는 그대로. 칸은 kid.periods 길이로 자르고 모자라면 빈 칸 ----
  function openWeekPaste() {
    if (!curKid()) return UI.toast('아이를 먼저 알려 주세요');
    V.weekPaste = true;
    $('week-paste').value = '';
    UI.clearErr('week-paste', 'week-paste-err');
    UI.closeSheet('sheet-cell');
    openSheet('sheet-weekpaste');
  }
  function weekParse() {
    var kid = curKid();
    if (!kid) return;
    var w = Logic.parseWeekText($('week-paste').value, S.packs);
    if (!w) return UI.fieldErr('week-paste', 'week-paste-err', '요일 줄(예: 월: 국어, 수학)에서 과목을 찾지 못했어요.');
    UI.clearErr('week-paste', 'week-paste-err');
    var days = [];
    for (var d = 1; d <= 5; d++) if (w[d].length) days.push(DATA.DOW[d]);
    askConfirm(Logic.nameI(kid.name) + ' 시간표의 ' + days.join('·') + '요일을 이 글대로 바꿀까요? (방과후는 그대로예요)', '바꾸기', function () {
      rememberUndo();
      var filled = 0, wk = viewWeek(kid);   // R-104 고르고 있는 학기 시간표를 채운다
      for (var e = 1; e <= 5; e++) {
        if (!w[e].length) continue;
        var p = [];
        for (var i = 0; i < kid.periods; i++) {
          var id = i < w[e].length ? w[e][i] : null;
          if (id && !Logic.findPack(S.packs, id)) id = null;
          if (id) filled++;
          p.push(id || null);
        }
        wk[e].p = p;
      }
      save();
      UI.closeSheet('sheet-weekpaste');
      renderAll();
      go('week');
      UI.toast(days.join('·') + '요일 ' + filled + '칸을 채웠어요', true);
    });
  }

  // ---- 교시 시간: 교시마다 시작·끝 시각과 학년별 교시 수 (설정 → 교시 시간) ----
  // R-104 아이의 모든 시간표 (지금 + 미리 넣어 둔 학기 시간표)
  function allWeeks(kid) {
    var list = [kid.week];
    if (Array.isArray(kid.weeks)) kid.weeks.forEach(function (e) { if (e && e.week) list.push(e.week); });
    return list;
  }
  function lostCells(kid, n) {
    var lost = 0;
    allWeeks(kid).forEach(function (wk) {
      for (var d = 1; d <= 5; d++) wk[d].p.slice(n).forEach(function (x) { if (x) lost++; });
    });
    return lost;
  }
  function resizeKid(kid, n) {
    allWeeks(kid).forEach(function (wk) {
      for (var e = 1; e <= 5; e++) {
        var p = wk[e].p;
        while (p.length < n) p.push(null);
        wk[e].p = p.slice(0, n);
      }
    });
    kid.periods = n;
  }
  // 학년마다 지금 교시 수: 그 학년 아이가 있으면 그 아이의 교시 수, 없으면 설정 값
  function gradeNow() {
    var gp = {};
    for (var g = 1; g <= 6; g++) {
      var k = S.kids.filter(function (x) { return x.grade === g; })[0];
      gp[g] = k ? k.periods : (S.settings.gradeP[g] || 6);
    }
    return gp;
  }
  function openTimes() {
    V.times = true;
    UI.renderTimes(Logic.periodTimes(S.settings), gradeNow());
    UI.clearErr(null, 'times-err');
    openSheet('sheet-times');
  }
  function readTimes() {
    var list = [];
    for (var i = 0; i < Logic.MAX_P; i++) list.push([$('pt-s-' + i).value, $('pt-e-' + i).value]);
    return list;
  }
  function submitTimes() {
    var list = readTimes();
    var bad = Logic.checkTimes(list);
    if (bad) return UI.fieldErr('pt-' + (bad.end ? 'e' : 's') + '-' + bad.i, 'times-err', bad.msg);
    UI.clearErr(null, 'times-err');
    var gp = {};
    for (var g = 1; g <= 6; g++) gp[g] = +$('gp-' + g).value;
    var change = S.kids.filter(function (k) { return gp[k.grade] && gp[k.grade] !== k.periods; });
    var lost = 0;
    change.forEach(function (k) { lost += lostCells(k, gp[k.grade]); });
    function apply() {
      rememberUndo();
      S.settings.ptimes = list;
      S.settings.gradeP = gp;
      change.forEach(function (k) { resizeKid(k, gp[k.grade]); });
      save();
      UI.closeSheet('sheet-times');
      renderAll();
      UI.toast('교시 시간을 저장했어요', true);
    }
    if (lost) askConfirm('교시 수가 줄어 채운 칸 ' + lost + '개가 지워져요. 바꿀까요?', '바꾸기', apply);
    else apply();
  }
  function timesDefault() {
    Logic.defaultTimes().forEach(function (t, i) { $('pt-s-' + i).value = t[0]; $('pt-e-' + i).value = t[1]; });
    UI.clearErr(null, 'times-err');
  }

  // ---- 밤 알림: 고른 시각의 달력 파일을 내려받는다 (앱이 울리지 않고 기기 달력이 울린다) ----
  function openRemind() {
    $('remind-time').value = S.settings.remindAt || '21:00';
    UI.clearErr('remind-time', 'remind-err');
    if (!S.settings.remindAsked) { S.settings.remindAsked = true; save(); }
    var asked = $('done-remind');   // 다 챙김 창에서 열었으면 돌아왔을 때 다시 보이지 않게
    if (asked) asked.parentNode.removeChild(asked);
    openSheet('sheet-remind');
  }
  // ---- R-90 홈 화면에 앱 넣기: 브라우저가 준 설치 창(installEvt)이 있으면 띄우고, 없으면(iOS 사파리 등) 방법을 알려 준다 ----
  var installEvt = null;
  function installApp() {
    var ev = installEvt;
    if (ev && typeof ev.prompt === 'function') {
      installEvt = null;   // 설치 창은 한 번만 띄울 수 있다
      try {
        var p = ev.prompt();
        if (p && typeof p.catch === 'function') p.catch(function () { /* 닫아도 앱은 돈다 */ });
      } catch (e) { UI.toast('브라우저 메뉴에서 "홈 화면에 추가"를 눌러 주세요'); }
    } else {
      UI.toast('공유 → "홈 화면에 추가"를 누르면 아이콘으로 바로 열려요');
    }
    if (S.settings.installAsked !== true) { S.settings.installAsked = true; save(); }
    var b = $('done-install');   // 다 챙김 창에서 눌렀으면 다시 보이지 않게
    if (b) b.parentNode.removeChild(b);
  }
  function submitRemind() {
    var t = $('remind-time').value;
    if (!/^\d{2}:\d{2}$/.test(t)) return UI.fieldErr('remind-time', 'remind-err', '시각을 골라 주세요.');
    UI.clearErr('remind-time', 'remind-err');
    try {
      var url = URL.createObjectURL(new Blob([Logic.remindIcs(t, todayKey())], { type: 'text/calendar' }));
      var a = document.createElement('a');
      a.href = url;
      a.setAttribute('download', '내일가방-알림.ics');
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
    } catch (e) {
      return UI.toast('달력 파일을 만들지 못했어요. 다시 눌러 주세요');
    }
    S.settings.remindAt = t;
    save();
    UI.closeSheet('sheet-remind');
    renderAll();
    UI.toast('달력 파일을 받았어요. 파일을 열면 달력에 들어가요');
  }

  // ---- 도움말: 예시 데이터를 넣은 화면을 그려 찍고(UI.makeShot) 바로 원래 화면으로 돌린다 ----
  function captureShots() {
    var realS = S, keep = { screen: V.screen, offset: V.offset, kidMode: V.kidMode, pg: V.pg };
    var shots = [];
    try {
      S = Store.defaults();
      S.settings.welcomed = true;
      S.settings.dark = realS.settings.dark;
      S.settings.font = realS.settings.font;
      S.settings.reduce = realS.settings.reduce;
      fillSample(S);
      V.offset = 0; V.kidMode = false; V.pg = { bag: 1 };
      var kid = curKid(), k = bagKey();
      var bag = Logic.buildBag(S, kid, k);
      // 반쯤 챙긴 모습 (가방 그림이 차오르고 칸에 ✓ 도장)
      S.checks[Logic.checkKey(kid.id, k)] = bag.items.filter(function (it, i) { return i % 2 === 0; }).map(function (it) { return it.name; });
      renderAll();
      ['bag', 'sheet', 'week', 'packs', 'more'].forEach(function (n) {
        if (n === 'sheet') {
          var sb = Logic.buildBag(S, kid, k);
          UI.renderBagSheet(S, V, kid, sb);
          // R-127 가방 시트는 물건 칸('+ 물건' 칸 빼고)이 가장 많은 쪽을 찍는다: 칸이 2개뿐인 알림장 쪽처럼 격자가 텅 비어 보이지 않게
          var best = UI.fullestBagPage();
          if (best !== (V.pg.bag || 0)) { V.pg.bag = best; UI.renderBagSheet(S, V, kid, sb); }
          shots.push(UI.makeShot(document.querySelector('#sheet-bag .bag-sheet'), true));
          return;
        }
        UI.show(n);
        shots.push(UI.makeShot($('app'), false));
      });
    } catch (e) { shots = []; }
    S = realS;
    V.offset = keep.offset; V.kidMode = keep.kidMode; V.pg = keep.pg;
    renderAll();
    UI.show(keep.screen);
    V.screen = keep.screen;
    var kd = curKid();
    if (kd) UI.renderBagSheet(S, V, kd, Logic.buildBag(S, kd, bagKey()));
    return shots;
  }
  // ---- 처음 안내: 예시로 찍은 가방·가방 시트·시간표 3장을 보여 주고, 움직임 줄이기가 아니면 3초마다 넘긴다 ----
  var WELCOME_MS = 3000, welcomeTimer = null;
  function openWelcome() {
    var shots = captureShots();
    // R-132 눌러 보기: 가방 그림 타이머는 돌리지 않고(멈추고 비움) 빈 가방 + 물건 칸 3개를 그린다. 미리보기 창 높이를 맞추기 전에 그린다
    UI.welcomeDemo(false);
    V.welcomeTry = [];
    UI.renderWelcomeTry(V.welcomeTry);
    var wsBtn = document.querySelector('[data-act="welcome-start"]');
    if (wsBtn) wsBtn.classList.remove('nudge');   // R-135 다시 열면 눌러 보기가 비었으니 nudge 도 거둔다
    // captureShots 차례: 가방 · 가방 시트 · 시간표 · 꾸러미 ·더보기 → 앞 3장
    // 쪽마다 볼 곳: 가방 그림 · 가방 시트 칸 · 시간표 (UI.renderWelcomeShots 가 그 부분을 창 가운데 둔다)
    var n = UI.renderWelcomeShots(shots.slice(0, 3), ['.bag-stage', '#bs-pages, .grid', '.week']);
    V.pg.welcome = 0;
    UI.openSheet('ov-welcome');
    UI.fitWelcomeShots();
    clearTimeout(welcomeTimer);
    welcomeTimer = null;
    if (n > 1 && !document.body.classList.contains('reduce')) welcomeTimer = setTimeout(welcomeTick, WELCOME_MS);
  }
  function welcomeTick() {
    welcomeTimer = null;
    if (!UI.isOpen('ov-welcome')) return;
    var pager = document.querySelector('.pager[data-pg="welcome"]');
    if (!pager) return;
    var n = +pager.getAttribute('data-n') || 1, cur = +pager.getAttribute('data-cur') || 0;
    // 손가락으로 미는 중에는 그 쪽을 건드리지 않는다
    if (!(swipe && swipe.drag && swipe.el === pager)) V.pg.welcome = UI.setPage('welcome', (cur + 1) % n);
    welcomeTimer = setTimeout(welcomeTick, WELCOME_MS);
  }
  function stopWelcome() { clearTimeout(welcomeTimer); welcomeTimer = null; }
  // R-132 처음 안내 눌러 보기: S·localStorage 는 건드리지 않고 V.welcomeTry 만 바꾼다.
  // 누르면 칸에 ✓ 도장·쏙 소리·진동, 그림이 옆 가방으로 날아가 들어가고(setBagItems), 셋 다 넣으면 덮개가 닫히며(setArt s4) 색종이
  function welcomeTry(b) {
    var id = b.getAttribute('data-pic');
    if (!id || UI.TRY_PICS.indexOf(id) < 0) return;
    var sel = V.welcomeTry = (V.welcomeTry || []).filter(function (x) { return UI.TRY_PICS.indexOf(x) >= 0; });
    var i = sel.indexOf(id), on = i < 0;
    if (on) sel.push(id); else sel.splice(i, 1);
    b.classList.toggle('done', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    var demo = $('welcome-demo'), art = demo && demo.querySelector('.bag-art');
    if (!art) { UI.renderWelcomeTry(sel); art = demo && demo.querySelector('.bag-art'); }
    if (on) { UI.stamp(b); UI.fly(b, false, demo); SFX.in(); haptic(10); } else { SFX.out(); haptic(6); }
    if (!art) return;
    var pr = UI.tryProgress(sel);
    UI.setBagItems(art, sel);
    UI.setArt(art, pr);   // 셋 다 넣으면 s4(덮개 닫힘)
    if (on && pr.done >= pr.total) { SFX.done(); UI.confetti('ov-welcome'); }
    // R-135 셋 다 넣은 순간 '시작하기' 에 nudge (하나라도 빼면 거둔다)
    var startBtn = document.querySelector('[data-act="welcome-start"]');
    if (startBtn) {
      var full = pr.done >= pr.total;
      startBtn.classList.toggle('nudge', full);
      if (full && on) { try { startBtn.focus({ preventScroll: false }); } catch (e) { startBtn.focus(); } }
    }
  }
  function openHelp() {
    V.help = { i: 0, shots: captureShots() };
    UI.renderHelpPage(0, V.help.shots, V);
    openSheet('sheet-help');
  }
  function helpStep(d) {
    var i = V.help.i + d;
    if (i >= UI.HELP_N) return UI.closeSheet('sheet-help');
    V.help.i = Math.max(0, i);
    UI.renderHelpPage(V.help.i, V.help.shots, V);
  }

  function openDay(d) {
    var kid = curKid();
    if (!kid) return;
    V.day = d;
    UI.renderDay(S, kid, d, viewWeek(kid));
    openSheet('sheet-day');
  }

  function fillWho(sel, cur) {
    var h = '<option value="">정하지 않음</option>';
    S.settings.guardians.forEach(function (g) { h += '<option' + (g === cur ? ' selected' : '') + '>' + UI.esc(g) + '</option>'; });
    sel.innerHTML = h;
  }
  function openAfter(d, id) {
    var kid = curKid();
    if (!kid) return UI.toast('아이를 먼저 알려 주세요');
    var a = id ? viewWeek(kid)[d].after.filter(function (x) { return x.id === id; })[0] : null;
    V.after = { d: d, id: a ? a.id : null };
    $('after-title').textContent = DATA.DOW[d] + '요일 방과후 ' + (a ? '고치기' : '넣기');
    var h = '';
    S.packs.filter(function (p) { return p.kind === 'acad'; }).forEach(function (p) {
      h += '<option value="' + p.id + '"' + (a && a.packId === p.id ? ' selected' : '') + '>' + UI.esc(p.name) + '</option>';
    });
    $('after-pack').innerHTML = h;
    $('after-time').value = a ? a.time : '15:00';
    fillWho($('after-who'), a ? a.who : '');
    $('after-break').checked = !!(a && a.onBreak === true);
    $('after-del').style.display = a ? '' : 'none';
    UI.clearErr('after-time', 'after-err');
    openSheet('sheet-after');
  }
  function submitAfter() {
    var kid = curKid();
    var packId = $('after-pack').value;
    if (!packId) return UI.fieldErr('after-pack', 'after-err', '꾸러미 탭에서 방과후·학원 꾸러미를 먼저 만들어 주세요.');
    var t = $('after-time').value;
    if (!/^\d{2}:\d{2}$/.test(t)) return UI.fieldErr('after-time', 'after-err', '시작 시각을 넣어 주세요.');
    if (t < '08:00' || t > '22:00') return UI.fieldErr('after-time', 'after-err', '오전 8시에서 밤 10시 사이로 넣어 주세요.');
    var list = viewWeek(kid)[V.after.d].after;   // R-104 고르고 있는 학기 시간표
    var clash = list.some(function (x) { return x.time === t && x.id !== V.after.id; });
    if (clash) return UI.fieldErr('after-time', 'after-err', '같은 시각에 이미 다른 방과후가 있어요.');
    if (!V.after.id && list.length >= 6) return UI.fieldErr('after-pack', 'after-err', '한 요일에 방과후는 6개까지 넣을 수 있어요.');
    rememberUndo();
    var a = V.after.id ? list.filter(function (x) { return x.id === V.after.id; })[0] : null;
    var brk = !!$('after-break').checked;
    if (a) { a.packId = packId; a.time = t; a.who = $('after-who').value; if (brk) a.onBreak = true; else delete a.onBreak; }
    else {
      var na = { id: Store.uid('a'), packId: packId, time: t, who: $('after-who').value };
      if (brk) na.onBreak = true;
      list.push(na);
    }
    save();
    UI.closeSheet('sheet-after');
    renderAll();
    UI.toast('방과후를 저장했어요', true);
  }
  function deleteAfter() {
    var kid = curKid();
    var d = V.after.d, id = V.after.id;
    askConfirm('이 방과후 일정을 지울까요?', '지우기', function () {
      rememberUndo();
      var wk = viewWeek(kid);
      wk[d].after = wk[d].after.filter(function (x) { return x.id !== id; });
      save();
      UI.closeSheet('sheet-after');
      renderAll();
      UI.toast('지웠어요', true);
    });
  }

  // ---- 이날만 바꾸기: 시간표는 그대로 두고 그 날짜의 수업·방과후만 바꾼다 (S.dayEdits) ----
  function openEdit() {
    var kid = curKid();
    if (!kid) return UI.toast('아이를 먼저 알려 주세요');
    var k = bagKey(), w = Logic.dow(k);
    if (w < 1 || w > 5) return;
    var e = S.dayEdits[Logic.checkKey(kid.id, k)] || {};
    V.edit = { k: k, off: {} };
    Object.keys(e.after || {}).forEach(function (id) { if (e.after[id] && e.after[id].off) V.edit.off[id] = true; });
    UI.renderEdit(S, kid, k);
    openSheet('sheet-edit');
  }
  // 저장 뒤 공통: 기록을 맞추고, 빠진 물건 때문에 다 챙긴 날이 되면 칭찬 스티커까지
  function afterEdit(kid, k, wasDone, msg) {
    refreshHistory(kid, k);
    save();
    UI.closeSheet('sheet-edit');
    renderAll();
    UI.toast(msg, true);
    if (!wasDone && bagIsDone(kid, k)) completeBag(kid, k);
  }
  function bagIsDone(kid, k) {
    var bag = Logic.buildBag(S, kid, k), pr = Logic.progress(S, kid, bag);
    return (pr.total > 0 && pr.done === pr.total) || Logic.nightDone(S, kid, bag);
  }
  function submitEdit() {
    var kid = curKid(), k = V.edit.k;
    var day = Logic.weekFor(kid, k)[Logic.dow(k)];   // R-101 그날 쓰는 학기 시간표
    var p = {}, after = {};
    Array.prototype.forEach.call($('edit-list').querySelectorAll('select[data-no]'), function (sel) {
      var no = +sel.getAttribute('data-no');
      if ((sel.value || null) !== (day.p[no - 1] || null)) p[no] = sel.value || null;
    });
    Array.prototype.forEach.call($('edit-list').querySelectorAll('select[data-aid]'), function (sel) {
      var id = sel.getAttribute('data-aid');
      var a = day.after.filter(function (x) { return x.id === id; })[0];
      if (!a) return;
      var off = !!V.edit.off[id];
      if (off || sel.value !== (a.who || '')) after[id] = { who: sel.value, off: off };
    });
    var wasDone = bagIsDone(kid, k);
    var same = !Object.keys(p).length && !Object.keys(after).length;
    rememberUndo();
    if (same) delete S.dayEdits[Logic.checkKey(kid.id, k)];
    else S.dayEdits[Logic.checkKey(kid.id, k)] = { p: p, after: after };
    afterEdit(kid, k, wasDone, same ? '시간표대로예요' : Logic.shortLabel(k) + '만 바꿨어요');
  }
  function resetEdit() {
    var kid = curKid(), k = V.edit.k;
    var wasDone = bagIsDone(kid, k);
    rememberUndo();
    delete S.dayEdits[Logic.checkKey(kid.id, k)];
    afterEdit(kid, k, wasDone, Logic.shortLabel(k) + '을(를) 시간표대로 돌렸어요');
  }

  // ---- 꾸러미 ----
  function openPack(id) {
    var p = id ? Logic.findPack(S.packs, id) : null;
    // pic: 고른 선 그림 id. 새 꾸러미는 고르기 전까지 null(저장할 때 이름으로 정한다)
    V.pack = { id: p ? p.id : null, items: p ? p.items.slice() : [], pic: p ? UI.packPicId(p) : null };
    $('pack-title').textContent = p ? p.name + ' 꾸러미' : '새 꾸러미';
    $('pack-name').value = p ? p.name : '';
    UI.renderPackPics(V.pack.pic);
    $('pack-kind').value = p ? p.kind : 'subj';
    $('pack-sub').checked = !!(p && p.sub === true);   // R-128 보조가방 꾸러미
    $('pack-add').value = '';
    $('pack-del').style.display = p ? '' : 'none';
    UI.clearErr('pack-name', 'pack-err');
    UI.clearErr('pack-add', null);
    UI.closeSheet('sheet-cell');
    UI.renderPackItems(V.pack.items, 0);
    openSheet('sheet-pack');
  }
  function packAddItem() {
    var t = Logic.norm($('pack-add').value);
    if (!t) return UI.fieldErr('pack-add', 'pack-err', '물건 이름을 넣어 주세요.');
    if (t.length > 40) return UI.fieldErr('pack-add', 'pack-err', '40자 안으로 넣어 주세요.');
    if (V.pack.items.indexOf(t) >= 0) return UI.fieldErr('pack-add', 'pack-err', '이미 있는 물건이에요.');
    if (V.pack.items.length >= 20) return UI.fieldErr('pack-add', 'pack-err', '꾸러미 하나에 20개까지 넣을 수 있어요.');
    UI.clearErr('pack-add', 'pack-err');
    V.pack.items.push(t);
    $('pack-add').value = '';
    V.pg.pitems = Math.floor((V.pack.items.length - 1) / 12);
    UI.renderPackItems(V.pack.items, V.pg.pitems);
    return true;
  }
  function submitPack() {
    var name = Logic.norm($('pack-name').value);
    if (!name) return UI.fieldErr('pack-name', 'pack-err', '꾸러미 이름을 넣어 주세요.');
    if (name.length > Store.MAX_NAME) return UI.fieldErr('pack-name', 'pack-err', '이름은 ' + Store.MAX_NAME + '자 안으로 넣어 주세요.');
    var kind = $('pack-kind').value;
    var dup = S.packs.some(function (p) { return p.name === name && p.kind === kind && p.id !== V.pack.id; });
    if (dup) return UI.fieldErr('pack-name', 'pack-err', '같은 이름의 꾸러미가 있어요.');
    if (Logic.norm($('pack-add').value) && packAddItem() !== true) return;
    if (!V.pack.items.length) return UI.fieldErr('pack-add', 'pack-err', '늘 챙기는 물건을 하나 이상 넣어 주세요.');
    var pic = V.pack.pic || Logic.iconFor(name).id;
    var sub = !!($('pack-sub') && $('pack-sub').checked);   // R-128 보조가방에 넣는 꾸러미
    rememberUndo();
    var p = V.pack.id ? Logic.findPack(S.packs, V.pack.id) : null;
    if (p) {
      if (p.kind !== kind) detachPack(p.id);
      if (p.name !== name) delete p.short;   // 이름을 바꾸면 기본 짧은 이름은 버리고 새 이름 앞 3글자를 쓴다 (UI.shortName)
      p.name = name; p.pic = pic; p.kind = kind; p.items = V.pack.items.slice();
      p.sub = sub;
    } else S.packs.push({ id: Store.uid('p'), kind: kind, name: name, icon: '🎒', pic: pic, items: V.pack.items.slice(), sub: sub });
    save();
    UI.closeSheet('sheet-pack');
    renderAll();
    UI.toast('꾸러미를 저장했어요', true);
  }
  // 꾸러미를 지우거나 종류를 바꾸면 시간표·방과후에서 뺀다
  function detachPack(id) {
    S.kids.forEach(function (k) {
      allWeeks(k).forEach(function (wk) {   // R-104 미리 넣어 둔 학기 시간표에서도 뺀다
        for (var d = 1; d <= 5; d++) {
          wk[d].p = wk[d].p.map(function (x) { return x === id ? null : x; });
          wk[d].after = wk[d].after.filter(function (a) { return a.packId !== id; });
        }
      });
    });
    // 이날만 바꾼 칸도 빈 칸이 되지 않게, 그 꾸러미로 바꾼 것을 지운다
    Object.keys(S.dayEdits).forEach(function (ck) {
      var ep = S.dayEdits[ck].p || {};
      Object.keys(ep).forEach(function (no) { if (ep[no] === id) delete ep[no]; });
    });
  }
  function deletePack() {
    var id = V.pack && V.pack.id;
    if (!id) return;
    askConfirm('이 꾸러미를 지울까요? 시간표와 방과후에서도 빠져요.', '지우기', function () {
      rememberUndo();
      detachPack(id);
      S.packs = S.packs.filter(function (p) { return p.id !== id; });
      save();
      UI.closeSheet('sheet-pack');
      renderAll();
      UI.toast('지웠어요', true);
    });
  }

  // ---- 매일 · 요일 목록: 모든 아이 공용(S.daily·S.rules) 또는 아이마다 따로(kid.daily·kid.rules) ----
  function dScopeKid() {
    if (!V.dscope) return null;
    for (var i = 0; i < S.kids.length; i++) if (S.kids[i].id === V.dscope) return S.kids[i];
    V.dscope = null;
    return null;
  }
  // which: 'daily' 또는 'rules'. make 이면 고르는 아이에게 따로 목록이 없을 때 공용을 베껴 그 아이 목록을 만든다
  function dList(which, make) {
    var k = dScopeKid();
    if (!k) return S[which];
    if (Array.isArray(k[which])) return k[which];
    if (!make) return S[which];
    k[which] = which === 'rules' ?
      S.rules.map(function (r) { var o = { id: r.id, dow: r.dow, item: r.item, on: r.on }; if (r.kind) o.kind = r.kind; if (r.every === 2) { o.every = 2; if (r.from) o.from = r.from; } return o; }) : S.daily.slice();
    return k[which];
  }
  function dWho() { var k = dScopeKid(); return k ? Logic.nameI(k.name) + ' ' : ''; }

  function addDaily(name) {
    var t = Logic.norm(name);
    var cur = dList('daily', false);
    if (!t) return UI.fieldErr('daily-add', 'daily-err', '물건 이름을 넣어 주세요.');
    if (t.length > 40) return UI.fieldErr('daily-add', 'daily-err', '40자 안으로 넣어 주세요.');
    if (cur.indexOf(t) >= 0) return UI.fieldErr('daily-add', 'daily-err', '이미 있어요.');
    if (cur.length >= 12) return UI.fieldErr('daily-add', 'daily-err', '매일 챙길 것은 12개까지 넣을 수 있어요.');
    UI.clearErr('daily-add', 'daily-err');
    rememberUndo();
    dList('daily', true).push(t);
    $('daily-add').value = '';
    save();
    renderAll();
    UI.toast(dWho() + t + '을(를) 매일 챙길 것에 넣었어요', true);
  }

  function addRule() {
    var dow = +$('rule-dow').value;
    var t = Logic.norm($('rule-add').value);
    if (!(dow >= 1 && dow <= 5)) return UI.fieldErr('rule-dow', 'rule-err', '요일을 골라 주세요.');
    if (!t) return UI.fieldErr('rule-add', 'rule-err', '물건 이름을 넣어 주세요.');
    if (t.length > 40) return UI.fieldErr('rule-add', 'rule-err', '40자 안으로 넣어 주세요.');
    var cur = dList('rules', false);
    var dup = cur.some(function (r) { return r.dow === dow && Logic.norm(r.item).toLowerCase() === t.toLowerCase(); });
    if (dup) return UI.fieldErr('rule-add', 'rule-err', DATA.DOW[dow] + '요일에 이미 있어요.');
    if (cur.length >= 20) return UI.fieldErr('rule-add', 'rule-err', '요일마다 챙길 것은 20개까지 넣을 수 있어요.');
    UI.clearErr('rule-add', 'rule-err');
    rememberUndo();
    // R-89 격주: 지금 가방 날짜(bagKey)가 든 주를 기준 주로 둔다 → 이번 주(가방 날의 주)부터 2주마다
    var every = $('rule-every') && +$('rule-every').value === 2 ? 2 : 1;
    var rule = { id: Store.uid('r'), dow: dow, item: t, on: true };
    if (every === 2) { rule.every = 2; rule.from = bagKey(); }
    dList('rules', true).push(rule);
    $('rule-add').value = '';
    if ($('rule-every')) $('rule-every').value = '1';
    save();
    renderAll();
    UI.toast(dWho() + (every === 2 ? '2주마다 ' : '') + DATA.DOW[dow] + '요일' + (every === 2 ? '에 ' : '마다 ') + t + '을(를) 챙겨요', true);
  }

  // R-131 며칠 뒤 준비물 시트의 '알림장에 자주 와요' → 매주 넣기: 지금 아이에 따로 둔 요일 목록이 있으면 거기, 없으면 공용 S.rules 에
  // (가방 목록 buildBag 이 보는 곳과 같다)
  //  dList 는 V.dscope 로 아이를 고르므로, 지금 아이가 따로 둔 목록이 있을 때만 그 아이로 잠깐 두고 부른 뒤 되돌린다
  function ruleSuggestAdd(dow, name) {
    var kid = curKid();
    var t = Logic.norm(name);
    if (!kid || !(dow >= 1 && dow <= 5) || !t || t.length > 40) return;
    var own = Array.isArray(kid.rules), keep = V.dscope;
    V.dscope = own ? kid.id : null;
    var cur = dList('rules', false);
    var dup = cur.some(function (r) { return r.dow === dow && Logic.norm(r.item).toLowerCase() === t.toLowerCase(); });
    if (dup) { V.dscope = keep; UI.toast(DATA.DOW[dow] + '요일에 이미 있어요'); return renderAll(); }
    if (cur.length >= 20) { V.dscope = keep; return UI.toast('요일마다 챙길 것은 20개까지 넣을 수 있어요'); }
    rememberUndo();
    dList('rules', true).push({ id: Store.uid('r'), dow: dow, item: t, on: true });
    V.dscope = keep;
    save();
    renderAll();
    UI.toast((own ? Logic.nameI(kid.name) + ' ' : '') + '매주 ' + DATA.DOW[dow] + '요일마다 ' + t + '을(를) 챙겨요', true);
  }
  // '괜찮아요': S.ruleNo 에 '요일|norm·소문자 이름' 을 넣어 다시 권하지 않는다 (되돌리기 가능)
  function ruleSuggestNo(dow, name) {
    var t = Logic.norm(name).toLowerCase();
    if (!(dow >= 1 && dow <= 5) || !t) return;
    var key = dow + '|' + t;
    if (!Array.isArray(S.ruleNo)) S.ruleNo = [];
    if (S.ruleNo.indexOf(key) < 0) {
      rememberUndo();
      S.ruleNo.push(key);
      if (S.ruleNo.length > 100) S.ruleNo = S.ruleNo.slice(-100);
      save();
    }
    renderAll();
    UI.toast('다시 권하지 않을게요', true);
  }

  // ---- 설정 ----
  function addGuardian() {
    var t = Logic.norm($('guard-add').value);
    if (!t) return UI.fieldErr('guard-add', 'guard-err', '이름을 넣어 주세요.');
    if (t.length > 12) return UI.fieldErr('guard-add', 'guard-err', '12자 안으로 넣어 주세요.');
    if (S.settings.guardians.indexOf(t) >= 0) return UI.fieldErr('guard-add', 'guard-err', '이미 있어요.');
    if (S.settings.guardians.length >= 8) return UI.fieldErr('guard-add', 'guard-err', '8명까지 넣을 수 있어요.');
    UI.clearErr('guard-add', 'guard-err');
    rememberUndo();
    S.settings.guardians.push(t);
    $('guard-add').value = '';
    save(); renderAll();
    UI.toast('넣었어요', true);
  }
  function addHoliday() {
    var d = $('holiday-add').value, e = $('holiday-end').value;
    UI.clearErr('holiday-end', 'holiday-err');
    if (!d || !Logic.validKey(d)) return UI.fieldErr('holiday-add', 'holiday-err', '날짜를 골라 주세요.');
    // 끝을 비우거나 시작과 같으면 하루만 (예전과 같은 안내)
    if (!e || e === d) {
      if (S.settings.holidays.indexOf(d) >= 0) return UI.fieldErr('holiday-add', 'holiday-err', '이미 넣은 날이에요.');
      var w = Logic.dow(d);
      if (w === 0 || w === 6) return UI.fieldErr('holiday-add', 'holiday-err', '주말은 넣지 않아도 저절로 건너뛰어요.');
      UI.clearErr('holiday-add', 'holiday-err');
      rememberUndo();
      S.settings.holidays.push(d);
      $('holiday-add').value = ''; $('holiday-end').value = '';
      V.offset = 0;
      save(); renderAll();
      UI.toast(Logic.shortLabel(d) + '을(를) 쉬는 날로 넣었어요', true);
      return;
    }
    // 방학처럼 긴 쉬는 날: 시작~끝 사이 주말이 아닌 날을 한 번에
    if (!Logic.validKey(e)) return UI.fieldErr('holiday-end', 'holiday-err', '끝 날짜를 골라 주세요.');
    if (e < d) return UI.fieldErr('holiday-end', 'holiday-err', '끝 날짜는 시작 날짜와 같거나 뒤여야 해요.');
    if (Logic.spanDays(d, e) > Logic.HOLIDAY_MAX_DAYS) return UI.fieldErr('holiday-end', 'holiday-err', '한 번에 ' + Logic.HOLIDAY_MAX_DAYS + '일까지 넣을 수 있어요.');
    var hs = S.settings.holidays;
    var add = Logic.holidayRange(d, e).filter(function (k) { return hs.indexOf(k) < 0; });
    if (!add.length) return UI.fieldErr('holiday-end', 'holiday-err', '그 사이 평일은 이미 모두 쉬는 날이에요.');
    UI.clearErr('holiday-add', 'holiday-err');
    rememberUndo();
    add.forEach(function (k) { S.settings.holidays.push(k); });
    $('holiday-add').value = ''; $('holiday-end').value = '';
    V.offset = 0;
    save(); renderAll();
    UI.toast(add.length + '일을 쉬는 날로 넣었어요', true);
  }

  // R-137 학사일정 글 → 쉬는 날(평일만, 이미 있는 날 빼고) + 행사 꾸러미(지금 아이, 같은 날 같은 행사는 빼고)
  function applySchedule() {
    var txt = String($('sched-paste').value || '');
    if (!Logic.norm(txt)) return UI.fieldErr('sched-paste', 'sched-err', '학교에서 받은 학사일정 글을 붙여 넣어 주세요.');
    var r = Logic.parseScheduleText(txt.slice(0, 3000), todayKey());
    var hs = S.settings.holidays;
    var addH = r.holidays.filter(function (k) { return hs.indexOf(k) < 0; });
    var kid = curKid(), addE = [];
    if (kid) {
      r.events.forEach(function (e) {
        var ev = DATA.EVENTS.filter(function (x) { return x.id === e.id; })[0];
        if (!ev) return;
        var dup = S.notes.some(function (n) { return n && n.kid === kid.id && n.date === e.date && n.title === ev.name; });
        if (!dup) addE.push({ ev: ev, date: e.date });
      });
    }
    if (!r.holidays.length && !r.events.length) return UI.fieldErr('sched-paste', 'sched-err', '날짜(예: 10/9, 12월 24일)와 방학·휴업·행사 이름이 든 줄을 찾지 못했어요.');
    if (!addH.length && !addE.length) return UI.fieldErr('sched-paste', 'sched-err', kid || !r.events.length ? '글에 있는 쉬는 날·행사는 이미 모두 들어 있어요.' : '행사는 아이를 먼저 알려 주면 넣을 수 있어요.');
    UI.clearErr('sched-paste', 'sched-err');
    rememberUndo();
    addH.forEach(function (k) { S.settings.holidays.push(k); });
    addE.forEach(function (x) {
      Logic.notesForKids([kid.id], x.date, x.ev.name, x.ev.items, function () { return Store.uid('n'); })
        .forEach(function (n) { S.notes.push(n); });
    });
    $('sched-paste').value = '';
    V.offset = 0;
    save(); renderAll();
    UI.renderDays(S, todayKey());
    var msg = [];
    if (addH.length) msg.push('쉬는 날 ' + addH.length + '일');
    if (addE.length) msg.push('행사 ' + addE.length + '개');
    UI.toast('학사일정에서 ' + msg.join(', ') + ' 넣었어요', true);
  }

  // ---- 선생님 모드: 반 준비물을 링크 주소(#t=…) 안에 담고 QR코드로 그린다. 서버 없음 ----
  function openTeacher() {
    if (!S.settings.teacher) return UI.toast('설정에서 선생님 모드를 먼저 켜 주세요');
    V.teach = { items: [] };
    $('teach-date').value = Logic.bagDate(now(), S.settings);
    $('teach-add').value = '';
    $('teach-memo').value = '';
    UI.clearErr('teach-class', 'teach-err');
    UI.clearErr('teach-add', null);
    UI.clearErr('teach-date', null);
    UI.clearErr('teach-memo', null);
    UI.renderTeachItems(V.teach.items);
    UI.renderTeachOut(null);
    openSheet('sheet-teacher');
  }
  function teachAddItem() {
    var t = Logic.norm($('teach-add').value);
    if (!t) return UI.fieldErr('teach-add', 'teach-err', '준비물 이름을 넣어 주세요.');
    if (t.length > 40) return UI.fieldErr('teach-add', 'teach-err', '40자 안으로 넣어 주세요.');
    if (V.teach.items.indexOf(t) >= 0) return UI.fieldErr('teach-add', 'teach-err', '이미 넣은 준비물이에요.');
    if (V.teach.items.length >= 15) return UI.fieldErr('teach-add', 'teach-err', '한 번에 15개까지 넣을 수 있어요.');
    UI.clearErr('teach-add', 'teach-err');
    V.teach.items.push(t);
    $('teach-add').value = '';
    UI.renderTeachItems(V.teach.items);
    return true;
  }
  function teacherBase() { return location.href.split('#')[0]; }
  function submitTeacher() {
    var cls = Logic.norm($('teach-class').value);
    if (!cls) return UI.fieldErr('teach-class', 'teach-err', '반 이름을 넣어 주세요.');
    if (cls.length > 20) return UI.fieldErr('teach-class', 'teach-err', '반 이름은 20자 안으로 넣어 주세요.');
    var d = $('teach-date').value;
    if (!d || !Logic.validKey(d)) return UI.fieldErr('teach-date', 'teach-err', '가져올 날을 골라 주세요.');
    if (Logic.norm($('teach-add').value) && teachAddItem() !== true) return;
    if (!V.teach.items.length) return UI.fieldErr('teach-add', 'teach-err', '준비물을 하나 이상 넣어 주세요.');
    var memo = Logic.norm($('teach-memo').value);
    if (memo.length > 100) return UI.fieldErr('teach-memo', 'teach-err', '메모는 100자 안으로 넣어 주세요.');
    var link = teacherBase() + '#t=' + Logic.teacherPack({ c: cls, d: d, i: V.teach.items, m: memo });
    var qr = QR.svg(link, cls + ' 준비물 링크 QR코드');
    if (!qr) return UI.fieldErr('teach-memo', 'teach-err', '내용이 길어 QR코드에 다 담기지 않아요. 준비물이나 메모를 줄여 주세요.');
    UI.clearErr('teach-class', 'teach-err');
    V.teach.out = { cls: cls, d: d, n: V.teach.items.length, link: link };
    var local = !/^https?:$/.test(location.protocol);
    UI.renderTeachOut({ cls: cls, d: d, n: V.teach.items.length, link: link, qr: qr });
    // 이 기기 파일로 열었으면 다른 기기에서는 링크가 열리지 않는다 (화면에 글을 두지 않고 알림으로만)
    UI.toast(local ? '링크를 만들었어요. 이 기기 파일로 열려 있어 다른 기기에서는 열리지 않아요' : '링크와 QR코드를 만들었어요');
  }
  // 지금 화면에 보이는 링크만 보낸다 (내용을 고치러 가면 링크를 치운다)
  function teachOut() {
    var o = V.teach && V.teach.out;
    if (!o || !$('teach-link') || $('teach-link').value !== o.link) return null;
    return o;
  }
  function teachMsg(o) {
    return o.cls + ' ' + Logic.dayLabel(o.d) + ' 준비물 ' + o.n + '개예요. 링크를 열면 내일 가방에 들어가요.';
  }
  function teachCopy() {
    var o = teachOut();
    if (!o) return UI.toast('먼저 링크 만들기를 눌러 주세요');
    copyText(teachMsg(o) + '\n' + o.link, '링크를 복사했어요. 카톡·문자 대화방에 붙여 넣어 주세요');
  }
  function teachShare() {
    var o = teachOut();
    if (!o) return UI.toast('먼저 링크 만들기를 눌러 주세요');
    shareLink(o.cls + ' 준비물', teachMsg(o), o.link);
  }
  // 공유 창으로 보내고, 안 되면 링크를 복사한다
  function shareLink(title, msg, link) {
    var data = { title: title, text: msg, url: link };
    var can = false;
    try { can = !!navigator.share && (!navigator.canShare || navigator.canShare(data)); } catch (e) { can = false; }
    if (!can) {
      copyText(msg + '\n' + link, '이 브라우저는 바로 보내기가 안 돼서 링크를 복사했어요. 대화방에 붙여 넣어 주세요');
      return;
    }
    try {
      navigator.share(data).then(function () { UI.toast('보낼 곳으로 넘겼어요'); }, function (err) {
        if (err && err.name === 'AbortError') return;   // 사람이 고르기 창을 닫음
        copyText(msg + '\n' + link, '바로 보내지 못해서 링크를 복사했어요. 대화방에 붙여 넣어 주세요');
      });
    } catch (e) {
      copyText(msg + '\n' + link, '바로 보내지 못해서 링크를 복사했어요. 대화방에 붙여 넣어 주세요');
    }
  }

  // ---- 가족 링크: 아이 하나의 시간표를 링크 주소(#f=…) 안에 담아 다른 보호자 폰으로 넘긴다. 서버 없음 ----
  function openFamily(id) {
    var k = S.kids.filter(function (x) { return x.id === id; })[0];
    if (!k) return;
    var pack = Logic.familyPack(S, k);
    var f = Logic.familyUnpack(pack);
    if (!f) return UI.toast('가족 링크를 만들지 못했어요');
    var link = teacherBase() + '#f=' + pack;
    var qr = QR.svg(link, k.name + ' 가족 링크 QR코드');
    var after = 0;
    for (var d = 1; d <= 5; d++) after += f.week[d].after.length;
    V.family = { name: k.name, link: link };
    // R-96 가족 링크를 한 번 열면 처음 가방 카드·처음 설정 카드의 초대 버튼을 다시 그리지 않는다
    var hadInvite = V.invite !== null || S.settings.inviteAsked !== true;
    V.invite = null;
    if (S.settings.inviteAsked !== true) { S.settings.inviteAsked = true; save(); }
    var ir = $('invite-row');
    if (ir) ir.parentNode.removeChild(ir);
    if (hadInvite) renderAll();   // R-126 초대 줄이 빠진 자리에 형제 줄이 이어서 나타난다
    UI.renderFamily({ name: f.name, grade: f.grade, periods: f.periods, after: after, packs: f.packs.length, notes: f.notes.length, link: link, qr: qr });
    openSheet('sheet-family');
    // 화면에 글을 두지 않고 알림으로만 (선생님 링크와 같다)
    if (!qr) UI.toast('내용이 길어 QR코드에 다 담기지 않아요. 링크로 보내 주세요');
    else if (!/^https?:$/.test(location.protocol)) UI.toast('이 기기 파일로 열려 있어 다른 기기에서는 링크가 열리지 않아요');
  }
  function familyMsg(o) {
    return Logic.nameI(o.name) + ' 시간표예요. 링크를 열면 내일 가방에 들어가요.';
  }
  // 받는 쪽: 링크를 열면 한 번 묻고 넣는다. 다른 아이와 기록은 그대로 둔다 (Logic.mergeFamily)
  function readFamilyHash() {
    var h = location.hash || '';
    if (h.indexOf('#f=') !== 0) return;
    var f = Logic.familyUnpack(h.slice(3));
    clearHash();
    if (!f) return UI.toast('가족 링크를 읽지 못했어요. 링크를 다시 받아 주세요');
    var has = S.kids.some(function (x) { return !x.sample && x.name === f.name; });
    var who = Logic.nameI(f.name);
    askConfirm(has ? who + ' 시간표를 받은 것으로 바꿀까요?' : who + ' 시간표를 이 폰에 넣을까요?', has ? '바꾸기' : '넣기', function () { applyFamily(f); });
  }
  function applyFamily(f) {
    S.settings.welcomed = true;
    UI.closeSheet('ov-welcome'); UI.welcomeDemo(false); stopWelcome();
    rememberUndo();
    var r = Logic.mergeFamily(S, f, Store.uid);
    S.cur = r.kid.id;
    V.offset = 0;
    save();
    renderAll();
    go('bag');
    UI.toast(Logic.nameI(f.name) + (r.isNew ? ' 시간표를 넣었어요' : ' 시간표를 바꿨어요'), true);
  }
  // ---- R-125 이어서 챙기기 링크: 그날 가방에서 챙긴 표시를 링크 주소(#b=…) 안에 담아 다른 보호자 폰으로 넘긴다. 서버 없음 ----
  function bagHandoff() {
    var kid = curKid();
    if (!kid || V.kidMode) return;
    var k = bagKey();
    var link = location.href.split('#')[0] + '#b=' + Logic.bagStatePack(S, kid, k);
    var pr = Logic.progress(S, kid, Logic.buildBag(S, kid, k));
    var msg = Logic.nameI(kid.name) + ' ' + Logic.dayLabel(k) + ' 가방을 ' + pr.done + '/' + pr.total + '개까지 챙겼어요. 링크를 열면 이어서 챙길 수 있어요.';
    shareLink(kid.name + ' 가방 이어서 챙기기', msg, link);
  }
  // 받는 쪽: 같은 이름의 내 아이(예시 아님)가 있어야 한다. 없으면 null
  function bagKidFor(b) {
    return S.kids.filter(function (x) { return !x.sample && Logic.norm(x.name) === b.n; })[0] || null;
  }
  // 그 아이의 그날 가방에 챙긴 표시를 합치고 가방 시트를 연다 (Logic.mergeBagState). 시간표·알림장·다른 아이는 건드리지 않는다
  function applyBagState(b) {
    var kid = bagKidFor(b);
    if (!kid) return UI.toast('먼저 가족 링크로 시간표를 받아 주세요');
    if (UI.isOpen('ov-welcome')) { S.settings.welcomed = true; UI.closeSheet('ov-welcome'); UI.welcomeDemo(false); stopWelcome(); }
    rememberUndo();
    var r = Logic.mergeBagState(S, kid, b);
    S.cur = kid.id;
    save();
    V.offset = offsetTo(b.d);
    renderAll();
    go('bag');
    openBag();
    if (!r.added && !r.skipped) {
      undoSnap = null;
      return UI.toast(Logic.shortLabel(b.d) + ' 가방에 받은 챙긴 표시가 이미 다 들어 있어요');
    }
    UI.toast(Logic.shortLabel(b.d) + ' 가방에 ' + r.added + '개가 이미 챙겨져 있어요' + (r.skipped ? ' · 이날 뺀 ' + r.skipped + '개도 맞췄어요' : ''), true);
  }
  function readBagHash() {
    var h = location.hash || '';
    if (h.indexOf('#b=') !== 0) return;
    var b = Logic.bagStateUnpack(h.slice(3));
    clearHash();
    if (!b) return UI.toast('이어서 챙기기 링크를 읽지 못했어요. 링크를 다시 받아 주세요');
    applyBagState(b);
  }
  // ---- 받은 링크·내보내기 글로 시작 (처음 안내): 대화방에서 복사한 글을 붙여 넣으면 링크를 연 것과 같게 넣고, 내보내기 글이면 통째로 옮겨 온다 ----
  // 링크를 다른 브라우저(대화앱 안 창 등)에서 열어 이 폰의 앱에 안 들어가는 경우를 위한 길이다
  function openJoin() {
    $('join-text').value = '';
    UI.clearErr('join-text', 'join-err');
    openSheet('sheet-join');
  }
  // 글 안에서 표시(#f=, #t=) 뒤의 링크 조각만 꺼낸다 (b64url 글자: 영문·숫자·-·_·=)
  function linkPart(text, mark) {
    var at = text.indexOf(mark);
    if (at < 0) return null;
    var m = /^[A-Za-z0-9_\-=]+/.exec(text.slice(at + mark.length));
    return m ? m[0] : '';
  }
  function joinGo() {
    var text = String($('join-text').value || '');
    UI.clearErr('join-text', 'join-err');
    if (!text.trim()) return UI.fieldErr('join-text', 'join-err', '받은 링크나 내보내기 글을 붙여 넣어 주세요.');
    // 0) R-123 내보내기 글({ 로 시작): 휴대폰을 바꾼 사람이 처음 안내에서 바로 옮겨 온다 (설정 → 가져오기의 restore 와 같은 검사)
    if (text.trim().charAt(0) === '{') {
      var r = Store.parseImport(text);
      if (!r.ok) return UI.fieldErr('join-text', 'join-err', r.errs.join(' '));
      askConfirm('지금 내용을 내보내기 글의 내용(아이 ' + r.data.kids.length + '명)으로 바꿀까요?', '바꾸기', function () {
        rememberUndo();
        S = r.data;
        S.settings.welcomed = true;
        V.offset = 0;
        save();
        UI.closeSheet('sheet-join');
        UI.closeSheet('ov-welcome'); UI.welcomeDemo(false); stopWelcome();
        renderAll();
        go('bag');
        UI.toast('내보내기 글에서 옮겨 왔어요', true);
      });
      return;
    }
    // 1) 가족 링크
    var fp = linkPart(text, '#f=');
    if (fp !== null) {
      var f = Logic.familyUnpack(fp);
      if (!f) return UI.fieldErr('join-text', 'join-err', '가족 링크가 잘렸거나 바뀌었어요. 링크 전체를 다시 복사해 주세요.');
      var has = S.kids.some(function (x) { return !x.sample && x.name === f.name; });
      var who = Logic.nameI(f.name);
      askConfirm(has ? who + ' 시간표를 받은 것으로 바꿀까요?' : who + ' 시간표를 이 폰에 넣을까요?', has ? '바꾸기' : '넣기', function () {
        UI.closeSheet('sheet-join');
        applyFamily(f);
      });
      return;
    }
    // 2) 선생님 준비물 링크
    var tp = linkPart(text, '#t=');
    if (tp !== null) {
      var t = Logic.teacherUnpack(tp);
      if (!t) return UI.fieldErr('join-text', 'join-err', '선생님 링크가 잘렸거나 바뀌었어요. 링크 전체를 다시 복사해 주세요.');
      UI.closeSheet('sheet-join');
      if (UI.isOpen('ov-welcome')) { S.settings.welcomed = true; save(); UI.closeSheet('ov-welcome'); UI.welcomeDemo(false); stopWelcome(); }
      pendingTeach = t;
      applyTeach();
      return;
    }
    // 2-2) R-125 이어서 챙기기 링크(#b=): 링크를 연 것과 같은 길(applyBagState)로 넣는다
    var bp = linkPart(text, '#b=');
    if (bp !== null) {
      var bs = Logic.bagStateUnpack(bp);
      if (!bs) return UI.fieldErr('join-text', 'join-err', '이어서 챙기기 링크가 잘렸거나 바뀌었어요. 링크 전체를 다시 복사해 주세요.');
      if (!bagKidFor(bs)) return UI.fieldErr('join-text', 'join-err', '먼저 가족 링크로 시간표를 받아 주세요.');
      UI.closeSheet('sheet-join');
      applyBagState(bs);
      return;
    }
    // 3) 링크도 내보내기 글도 아닌 글
    UI.fieldErr('join-text', 'join-err', '받은 링크를 찾지 못했어요. 주소에 #f= 나 #t= 가 든 링크나, 쓰던 휴대폰의 내보내기 글({ 로 시작)을 처음부터 끝까지 붙여 넣어 주세요.');
  }

  // ---- 부모 쪽: 선생님 링크(#t=…)를 열면 준비물을 지금 아이의 그날 알림장에 넣는다 ----
  var pendingTeach = null;   // 아이가 아직 없을 때 받아 둔 링크
  function clearHash() {
    try {
      if (/^https?:$/.test(location.protocol)) history.replaceState(null, '', location.href.split('#')[0]);
      else location.hash = '';
    } catch (e) { /* 주소를 못 지워도 같은 링크는 다시 넣지 않는다 (mergeTeacher) */ }
  }
  function readTeachHash() {
    var h = location.hash || '';
    if (h.indexOf('#t=') !== 0) return;
    var t = Logic.teacherUnpack(h.slice(3));
    clearHash();
    if (!t) return UI.toast('선생님 링크를 읽지 못했어요. 링크를 다시 받아 주세요');
    pendingTeach = t;
    applyTeach();
  }
  // ---- R-117 다른 앱의 공유 창으로 받은 글(manifest share_target, GET ?title=&text=&url=) → 알림장 글 뽑기 ----
  var SHARE_MAX = 1000;
  function readShareParams() {
    var q = location.search || '';
    if (!q || q === '?') return;   // file:// 나 그냥 연 주소면 아무 일도 없다
    var p;
    try { p = new URLSearchParams(q); } catch (e) { return; }
    var parts = [];
    ['title', 'text', 'url'].forEach(function (k) {
      var v = p.get(k);
      v = v ? String(v).trim() : '';
      if (v && parts.indexOf(v) < 0) parts.push(v);
    });
    var txt = Array.from(parts.join('\n')).slice(0, SHARE_MAX).join('');
    if (!txt) return;
    // 새로 고침해도 같은 글을 두 번 넣지 않게 주소의 ?… 를 지운다
    try { history.replaceState(null, '', location.href.split('?')[0].split('#')[0] + (location.hash || '')); } catch (e) { /* 그대로 */ }
    V.pendingShare = txt;
    applyShare();
  }
  function applyShare() {
    var txt = V.pendingShare;
    if (!txt) return;
    if (UI.isOpen('ov-welcome') || !S.settings.welcomed) {
      S.settings.welcomed = true; save();
      UI.closeSheet('ov-welcome'); UI.welcomeDemo(false); stopWelcome();
    }
    if (!curKid()) {
      // 아이를 넣으면 바로 알림장으로 들어간다 (submitKid)
      openKid(null);
      UI.toast('받은 알림장 글을 두었어요. 아이를 알려 주면 바로 준비물을 뽑아요');
      return;
    }
    V.pendingShare = null;
    openNote(null);
    $('note-paste').value = txt;
    noteParse();
  }
  // 학교 가는 날 몇 칸 앞뒤인지 세어 가방 화면을 그날로 (그날이 학교 가는 날이 아니면 지금 가방)
  function offsetTo(d) {
    var base = Logic.bagDate(now(), S.settings), hs = S.settings.holidays, n = 0, k = base;
    if (d < base) { while (k > d && n > -400) { k = Logic.prevSchoolDay(k, hs); n--; } }
    else { while (k < d && n < 400) { k = Logic.nextSchoolDay(k, hs); n++; } }
    return k === d ? n : 0;
  }
  function applyTeach() {
    var t = pendingTeach;
    if (!t) return;
    var kid = curKid();
    if (!kid) {
      // 아이를 넣으면 바로 들어간다 (submitKid)
      S.settings.welcomed = true;
      save();
      UI.closeSheet('ov-welcome'); UI.welcomeDemo(false); stopWelcome();
      openKid(null);
      UI.toast(t.c + ' 준비물 링크를 받았어요. 아이를 알려 주면 바로 들어가요');
      return;
    }
    pendingTeach = null;
    rememberUndo();
    var r = Logic.mergeTeacher(S, kid, t, Store.uid('n'));
    save();
    V.offset = offsetTo(r.date);
    renderAll();
    go('bag');
    if (!r.added.length) {
      undoSnap = null;
      return UI.toast(Logic.shortLabel(r.date) + ' 가방에 ' + r.cls + ' 준비물이 이미 다 들어 있어요');
    }
    UI.flash($('bag-ring'));
    UI.toast(Logic.shortLabel(r.date) + ' 가방에 ' + r.cls + ' 준비물 ' + r.added.length + '개를 넣었어요' +
      (r.merged.length ? ' · 이미 있던 ' + r.merged.length + '개는 하나로 합쳤어요' : ''), true);
  }

  // ---- 내보내기·가져오기 ----
  // R-122 내보내기 시트의 '마지막 보관' 한 줄
  function showExportLast() {
    var el = $('export-last');
    if (!el) return;
    var age = Logic.exportAge(S, todayKey());
    el.textContent = age < 0 ? '아직 보관한 적이 없어요. 파일로 저장하거나 글을 복사해 두세요.' :
      '마지막 보관: ' + (age === 0 ? '오늘' : age + '일 전') + (Logic.backupDue(S, todayKey()) ? ' · 다시 보관할 때예요' : '');
  }
  function openExport() {
    $('export-text').value = Store.exportText(S);
    showExportLast();
    openSheet('sheet-export');
  }
  // R-122 내보낸 날을 남긴다 (글 복사·파일로 저장 둘 다). 설정의 내보내기 줄과 시트의 한 줄을 다시 그린다
  function markExported() {
    S.settings.lastExportAt = todayKey();
    save();
    renderAll();
    showExportLast();
  }
  // R-122 내보내기 글을 파일 하나(내일가방-YYYY-MM-DD.json)로 내려받는다. 기기 안에서만 만들고 밖으로 보내지 않는다
  function exportFile() {
    try {
      var url = URL.createObjectURL(new Blob([Store.exportText(S)], { type: 'application/json' }));
      var a = document.createElement('a');
      a.href = url;
      a.setAttribute('download', '내일가방-' + todayKey() + '.json');
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
    } catch (e) {
      return UI.toast('파일을 만들지 못했어요. 글 복사로 보관해 주세요');
    }
    markExported();
    UI.toast('파일로 저장했어요. 내려받은 파일을 잘 보관해 두세요');
  }
  function openBackup() {
    $('restore-text').value = '';
    UI.clearErr('restore-text', 'restore-err');
    var hasSample = S.kids.some(function (k) { return k.sample; });
    $('bk-sample-add').style.display = hasSample ? 'none' : '';
    $('bk-sample-del').style.display = hasSample ? '' : 'none';
    openSheet('sheet-backup');
  }
  function restore() {
    var r = Store.parseImport($('restore-text').value);
    if (!r.ok) return UI.fieldErr('restore-text', 'restore-err', r.errs.join(' '));
    askConfirm('지금 내용을 가져온 내용(아이 ' + r.data.kids.length + '명)으로 바꿀까요?', '바꾸기', function () {
      rememberUndo();
      S = r.data;
      S.settings.welcomed = true;
      V.offset = 0;
      save();
      UI.closeSheet('sheet-backup');
      renderAll();
      UI.toast('가져왔어요', true);
    });
  }

  // ---- 예시: 하윤이(2학년) 시간표·방과후·알림장, 지난 학교 가는 날 기록 ----
  // R-141 quiet: 알림을 띄우지 않고 띄울 알림 글을 돌려준다. 부른 쪽이 가방 시트·둘러보기를 연 뒤에 sampleToast 로 띄워
  // 알림이 막 열린 시트의 '모두 ✓'·쪽 점을 가리지 않게 한다(ui.js toast 가 열린 시트 위로 비켜 선다)
  function addSample(quiet) {
    if (S.kids.some(function (k) { return k.sample; })) {
      if (quiet) return '예시가 이미 들어 있어요';
      return UI.toast('예시가 이미 들어 있어요');
    }
    rememberUndo();
    fillSample(S);
    S.settings.welcomed = true;
    V.offset = 0;
    save();
    renderAll();
    go('bag');
    UI.closeSheet('sheet-backup');
    if (quiet) return 'added';
    UI.toast('예시를 넣었어요', true);
  }
  function sampleToast(r) {
    if (r === 'added') UI.toast('예시를 넣었어요', true);
    else if (r) UI.toast(r);
  }
  // ---- 첫 둘러보기 (처음 안내의 '예시로 둘러보기' 뒤, 또는 '시작하기'로 넣은 아이의 첫 가방에서 한 번, 4걸음) ----
  // 건너뛰기·마지막 걸음·Esc 모두 tourSeen 을 저장해 다시 띄우지 않는다
  function endTour() {
    V.tour = null;
    UI.hideTour();
    if (S.settings.tourSeen !== true) { S.settings.tourSeen = true; save(); }
    renderAll();   // R-126 둘러보기가 끝난 직후 초대 줄(없으면 형제 줄)과 '교과서는 학교에 둬요' 가 나타난다
  }
  function tourNext() {
    if (V.tour === null) return;
    if (V.tour >= UI.TOUR_N - 1) { endTour(); openBag(); return; }   // 마지막 '가방 챙기기'
    V.tour++;
    if (!tourSync(UI.showTour(V.tour))) endTour();
  }
  // showTour 는 없는 걸음을 건너뛰고 실제로 보인 걸음 번호 + 1 을 돌려준다 → V.tour 를 그 걸음에 맞춘다
  function tourSync(r) { if (r && V.tour !== null) V.tour = r - 1; return r; }
  // 화면 전환이 끝났거나 창 크기가 바뀌면 밝힐 자리를 다시 잡는다
  function placeTour() { if (V.tour !== null && !tourSync(UI.showTour(V.tour))) endTour(); }

  // 받은 상태(S)에 예시 아이를 넣는다 (도움말 화면 찍기도 이것을 쓴다)
  function fillSample(S) {
    var id = Store.uid('k');
    var w = Store.emptyWeek(6);
    var T = {
      1: ['s-kor', 's-math', 's-int', 's-int', 's-pe', null],
      2: ['s-read', 's-kor', 's-math', 's-mus', 's-int', null],
      3: ['s-kor', 's-dict', 's-int', 's-int', 's-mus', null],   // R-127 5교시 음악: 수요일 가방도 수업 쪽 칸이 8개 넘게 (미리보기 '가방 챙기기' 장이 비어 보이지 않게)
      4: ['s-math', 's-kor', 's-pe', 's-art', 's-art', null],
      5: ['s-kor', 's-safe', 's-int', 's-cre', 's-math', null]
    };
    for (var d = 1; d <= 5; d++) w[d].p = T[d].map(function (x) { return x && Logic.findPack(S.packs, x) ? x : null; });
    function af(d, pid, t, who) { if (Logic.findPack(S.packs, pid)) w[d].after.push({ id: Store.uid('a'), packId: pid, time: t, who: who }); }
    var g = S.settings.guardians;
    af(1, 'a-tkd', '14:30', g[1] || ''); af(3, 'a-tkd', '14:30', g[1] || '');
    af(2, 'a-swim', '16:00', g[0] || ''); af(4, 'a-piano', '15:00', g[0] || ''); af(5, 'a-care', '13:30', '');
    // R-129 하교 데리러 갈 사람: 요일마다 엄마·아빠 번갈아 (월·수·금 g[0], 화·목 g[1]) — 예시 가방 하교 칩이 '정하기'로 비어 보이지 않게
    // 같은 사람의 방과후와 40분 넘게 떨어져 겹침 경고도 나오지 않는다 (하교 13:40, 태권도 14:30·피아노 15:00)
    for (var hd = 1; hd <= 5; hd++) {
      var hw = (hd % 2 ? g[0] : g[1]) || g[0] || '';
      if (hw) w[hd].home = { who: hw };
    }
    var name = S.kids.some(function (k) { return k.name === '하윤'; }) ? '예시 하윤' : '하윤';
    S.kids.push({ id: id, name: name, grade: 2, periods: 6, week: w, sample: true, avatar: 10, bagColor: '--accent' });
    S.cur = id;
    var hs = S.settings.holidays;
    var next = Logic.bagDate(now(), S.settings);
    S.notes.push({ id: Store.uid('n'), kid: id, date: next, title: '미술 만들기', items: ['휴지 심 2개', '색종이'] });
    // 며칠 뒤 준비물 알약이 보이게, 학교 가는 날 3번 뒤 알림장 하나
    var later = Logic.nextSchoolDay(Logic.nextSchoolDay(Logic.nextSchoolDay(next, hs), hs), hs);
    if (Logic.addDays(next, 7) >= later) S.notes.push({ id: Store.uid('n'), kid: id, date: later, title: '현장체험', items: ['돗자리', '물병', '모자'] });
    // 지난 학교 가는 날 8일 기록 (가방 달력에 스티커가 섞여 보이게, 다 챙긴 날 5일)
    // R-153 가방 날(next)부터 거슬러 쌓아 앞 학교 가는 날(prevSchoolDay(next))에 늘 기록이 있게 — 예시 가방에 '새로' 표가 보인다
    var k = next > Logic.toKey(now()) ? next : Logic.toKey(now());
    var part = [false, true, false, true, false, false, true, false];
    for (var i = 0; i < 8; i++) {
      k = Logic.prevSchoolDay(k, hs);
      var kid = S.kids[S.kids.length - 1];
      var names = Logic.buildBag(S, kid, k).items.map(function (it) { return it.name; });
      var m = part[i] && names.length ? [names[names.length - 1]] : [];
      S.history.push({ kid: id, date: k, total: names.length, done: names.length - m.length, missed: m, sample: true });
    }
  }
  function removeSample() {
    var ids = S.kids.filter(function (k) { return k.sample; }).map(function (k) { return k.id; });
    if (!ids.length) return UI.toast('들어 있는 예시가 없어요');
    askConfirm('예시 아이와 그 기록을 뺄까요?', '빼기', function () {
      rememberUndo();
      ids.forEach(removeKid);
      save();
      UI.closeSheet('sheet-backup');
      renderAll();
      UI.toast('예시를 뺐어요', true);
    });
  }
  // 가방 화면 맨 위 '내 아이로 시작': 예시를 빼고, 진짜 아이가 없으면 아이 넣기 시트를 연다
  function sampleStart() {
    var ids = S.kids.filter(function (k) { return k.sample; }).map(function (k) { return k.id; });
    if (!ids.length) return;
    askConfirm('예시를 빼고 우리 아이로 시작할까요?', '시작하기', function () {
      rememberUndo();
      ids.forEach(removeKid);
      var real = S.kids[0];
      if (real) S.cur = real.id;
      V.offset = 0;
      save();
      renderAll();
      go('bag');
      if (real) UI.toast('예시를 뺐어요 · ' + Logic.nameI(real.name) + ' 가방이에요', true);
      else openKid(null);
    });
  }

  function runSelfTest() {
    UI.closeSheet('sheet-help');   // 도움말 마지막 쪽에서 연다 (도움말 시트가 위에 있어서)
    UI.renderSelfTest(Logic.selfTest());
    openSheet('sheet-selftest');
  }

  // ---- 눌림 처리 ----
  var ACTIONS = {
    'go': function (b) { go(b.getAttribute('data-to')); },
    'setup-skip': function () { S.settings.setupDone = true; save(); renderAll(); },
    'help': openHelp,
    'help-step': function (b) { helpStep(+b.getAttribute('data-d')); },
    'times-open': openTimes,
    'times-default': timesDefault,
    'remind-open': openRemind,
    'install-app': installApp,
    'look-open': function () { UI.renderLook(S); openSheet('sheet-look'); },
    'privacy-open': function () { openSheet('sheet-privacy'); },
    // 시간표 방과후 칸: 비었으면 바로 넣기, 있으면 그 요일 방과후 목록
    'after-cell': function (b) {
      var kid = curKid(), d = +b.getAttribute('data-d');
      if (!kid) return;
      if (viewWeek(kid)[d].after.length) openDay(d); else openAfter(d, null);
    },
    // R-85 다 챙겼어요 창의 큰 스티커를 눌러 이번 주 달력 그날 칸에 직접 붙인다 (한 번만)
    'sticker-stick': function () {
      if (!UI.stickSticker()) return;
      SFX.stick();
      haptic([15, 420, 35]);
    },
    // R-86 다 챙겼어요 창: 스티커 셋 중 하나 고르기
    'sticker-pick': function (b) { pickSticker(b); },
    'adult-confirm': adultConfirmTap,   // R-92 짧게 누르면 안내만. 확인은 onDown 의 900ms 길게 누르기
    'kid-pick': function (b) { S.cur = b.getAttribute('data-id'); V.offset = 0; V.term = ''; save(); renderAll(); },
    // 다 챙겼어요 창에서 동생(형) 가방으로 바로: 창을 닫고 그 아이로 바꿔 챙길 날 가방을 연다
    'next-kid-bag': function (b) {
      var id = b.getAttribute('data-id');
      if (!S.kids.some(function (x) { return x.id === id; })) return;
      UI.closeSheet('ov-done');
      S.cur = id; V.offset = 0;
      save(); renderAll();
      openBag();
    },
    // 가방 시트 위 아이 칩: 시트를 닫지 않고 그 아이의 같은 날 가방으로 바꾼다
    'bs-kid': function (b) {
      var id = b.getAttribute('data-id');
      if (V.kidMode || id === S.cur || !S.kids.some(function (x) { return x.id === id; })) return;
      S.cur = id;
      save(); renderAll();
      var kid = curKid(), bag = Logic.buildBag(S, kid, bagKey());
      if (!bag.items.length) { UI.closeSheet('sheet-bag'); return UI.toast('이날 챙길 물건이 아직 없어요'); }
      UI.hideBubble();
      V.pg.bag = 0;
      UI.showBagAdd(false);
      UI.renderBagSheet(S, V, kid, bag);
      var pg0 = document.querySelector('#bs-pages .pg');
      if (pg0 && !pg0.querySelector('.check:not(.add-cell)')) { V.pg.bag = 1; UI.renderBagSheet(S, V, kid, bag); }
      zipOpenBag();
    },
    'kid-new': function () { openKid(null); },
    // R-114 이어서 연 아이 넣기 토스트의 '처음부터': 남겨 둔 것을 지우고 빈 시트로 다시 연다
    'kid-draft-clear': function () {
      clearKidDraft();
      UI.hideToast();
      if (UI.isOpen('sheet-kid') && !V.kidEdit) openKid(null);
    },
    // R-102 첫 아이 뒤 형제 넣기 권하기: 둘 중 하나를 누르면 다시 묻지 않는다 (siblingAsked)
    'sibling-add': function () { S.settings.siblingAsked = true; save(); renderAll(); openKid(null); },
    'sibling-no': function () { S.settings.siblingAsked = true; save(); renderAll(); UI.toast('알겠어요. 나중에 이름 옆 + 로 넣을 수 있어요'); },
    'kid-edit': function (b) { openKid(b.getAttribute('data-id')); },
    // 아이 얼굴 고르기 (저장은 submitKid 가 k.avatar 로)
    'kid-avatar': function (b) {
      var i = +b.getAttribute('data-i');
      if (!(i >= 0 && i <= 11)) return;
      V.kidAva = i;
      UI.renderKidAvatars(i);
      var nb = document.querySelector('#kid-avatars [data-i="' + i + '"]');
      if (nb) nb.focus();
    },
    // 학년 칩 (R-99): 한 번 누르면 고르고 바로 아래 기본 시간표 미리 보기를 새 학년으로 다시 그린다
    // NEED 에 넣지 않는다: 고치기 모드는 V.kidAfter 가 null 이라 'kidAfter' 로 막으면 학년을 못 바꾼다. 아이 시트가 열려 있을 때만 받는다
    'kid-grade': function (b) { if (b.closest('#form-kid')) pickKidGrade(+b.getAttribute('data-g')); },
    // 가방 색 칩 (R-106): 고른 값은 V.kidBag, 저장은 submitKid 가 k.bagColor 로 (새 아이·고치기 모두)
    'kid-bagcolor': function (b) { if (b.closest('#form-kid')) pickKidBag(b.getAttribute('data-c')); },
    'kid-del': deleteKid,
    'kid-next': kidNext,
    'kid-back': kidBack,
    'kid-skip': kidSkip,   // 2단계는 고른 것이 없을 때만 눌린다 (renderKidAfter) → 3단계로, 3단계는 알림장 없이 저장
    'kid-note-supply': function (b) { kidNoteSupply(b.getAttribute('data-name')); },
    'kid-after-add': function () {
      if (!V.kidAfter.pack || !checkKidAfter()) return;
      keepKidAfter();
      UI.renderKidAfter(S, V.kidAfter);
    },
    'kid-after-custom': function () {
      V.kidAfter.custom = !V.kidAfter.custom;
      UI.clearErr('kid-after-new', '');
      UI.clearErr('kid-after-time', 'kid-after-err');
      UI.renderKidAfter(S, V.kidAfter);
      if (V.kidAfter.custom) $('kid-after-new').focus();
    },
    'kid-after-new-add': kidAfterNewAdd,
    'kid-after-remove': function (b) {
      V.kidAfter.list.splice(+b.getAttribute('data-i'), 1);
      UI.renderKidAfter(S, V.kidAfter);
    },
    // 한 곳씩 고른다: 방과후 꾸러미는 하나만 (다시 누르면 빼기), 요일은 여러 개, 데리러 갈 사람은 하나만
    'kid-after-pack': function (b) {
      var id = b.getAttribute('data-id');
      V.kidAfter.pack = V.kidAfter.pack === id ? null : id;
      if (!V.kidAfter.pack) { V.kidAfter.days = []; V.kidAfter.who = ''; V.kidAfter.whoCustom = false; }
      UI.clearErr('kid-after-time', 'kid-after-err');
      UI.renderKidAfter(S, V.kidAfter);
    },
    'kid-after-day': function (b) {
      var d = +b.getAttribute('data-d'), ds = V.kidAfter.days, i = ds.indexOf(d);
      if (i >= 0) ds.splice(i, 1); else { ds.push(d); ds.sort(); }
      UI.clearErr('kid-after-time', 'kid-after-err');
      UI.renderKidAfter(S, V.kidAfter);
    },
    'kid-after-who': function (b) {
      V.kidAfter.who = b.getAttribute('data-who') || '';
      V.kidAfter.whoCustom = false;
      UI.renderKidAfter(S, V.kidAfter);
    },
    'kid-after-who-custom': function () {
      if (!V.kidAfter.pack) return;
      V.kidAfter.whoCustom = !V.kidAfter.whoCustom;
      UI.clearErr('kid-after-who-new', 'kid-after-err');
      UI.renderKidAfter(S, V.kidAfter);
      if (V.kidAfter.whoCustom) $('kid-after-who-new').focus();
    },
    'kid-after-who-add': kidAfterWhoAdd,
    'kids-open': function () { UI.renderKidsSheet(S); openSheet('sheet-kids'); },
    'day-prev': function () { V.offset--; renderAll(); UI.slideDay(-1); },
    'day-next': function () { V.offset++; renderAll(); UI.slideDay(1); },
    'day-now': function () { V.offset = 0; renderAll(); },
    'bag-open': function () { if (UI.isOpen('sheet-cal')) UI.closeSheet('sheet-cal'); if (V.firstBag) { seeFirstBag(); renderAll(); } openBag(); },
    'first-bag-ok': function () { seeFirstBag(); renderAll(); },
    'first-bag-week': function () { seeFirstBag(); renderAll(); go('week'); },
    'check': toggleCheck,
    'hold-tip-ok': function () { seeHoldTip(); UI.hideBubble(); autoNextPage(); },
    'out-check': toggleOut,
    'check-all': checkAll,
    'bag-add': function () { UI.showBagAdd(true); },
    'bag-add-go': bagAdd,
    'bag-add-close': function () { UI.showBagAdd(false); },
    'carry-check': carryCheck,
    'bag-done': bagDone,
    'bag-handoff': bagHandoff,
    'bs-more': function () { UI.showBsMenu(!UI.bsMenuOpen(), true); },   // R-139 가방 시트 아래 줄 ⋯ 메뉴
    'skip-item': function (b) { skipItem(b.getAttribute('data-name')); },
    'bubble-more': function () { UI.toggleBubbleMore(); },   // R-146 말풍선 '더 보기' (나머지 동작 펴고 접기)
    'note-delivered': function (b) { noteDelivered(b.getAttribute('data-name'), (b.getAttribute('data-notes') || '').split(',')); },
    'morning-toggle': function (b) { morningToggle(b.getAttribute('data-name')); },
    'wear-toggle': function (b) { wearToggle(b.getAttribute('data-name')); },
    'tpl-cell': tplCell,
    'tpl-set': tplSet,
    'tpl-paste-open': tplPasteOpen,
    'tpl-paste': tplPaste,
    'stay-toggle': function (b) { stayToggle(b.getAttribute('data-name')); },
    'always-toggle': function (b) { alwaysToggle(b.getAttribute('data-name')); },
    'always-pick': function (b) { alwaysPick(b.getAttribute('data-name')); },
    'always-ask-done': alwaysAskDone,
    'home-check': function (b) { homeCheck(b.getAttribute('data-name')); },
    'place-edit': function (b) { placeEdit(b.getAttribute('data-name')); },
    'place-save': function (b) { placeSave(b.getAttribute('data-name')); },
    'stay-textbooks': stayTextbooks,
    'stay-del': function (b) {
      var i = +b.getAttribute('data-i');
      var name = S.stay[i];
      changeStay(function () { S.stay.splice(i, 1); }, name + '은(는) 다시 가방에 넣어요');
    },
    'kid-mode': toggleKidMode,
    'kid-one-toggle': kidOneToggle,
    'kid-one-in': kidOneIn,
    'bs-order': bsOrder,
    'pg': function (b) {
      var id = b.getAttribute('data-pg');
      if (id === 'bag') clearTimeout(sinkTimer);
      V.pg[id] = UI.setPage(id, +b.getAttribute('data-n'));
      // 처음 안내에서 쪽 이름·점을 눌렀으면 그 쪽을 3초 온전히 보게 자동 넘김을 다시 센다
      if (id === 'welcome' && welcomeTimer) { clearTimeout(welcomeTimer); welcomeTimer = setTimeout(welcomeTick, WELCOME_MS); }
      UI.hideBubble();
    },
    'pg-step': function (b) {
      var id = b.getAttribute('data-pg');
      if (id === 'bag') clearTimeout(sinkTimer);
      V.pg[id]= UI.setPage(id, (V.pg[id] || 0) + (+b.getAttribute('data-d')));
    },
    'share': share,
    'done-copy': doneCopy,
    'upcoming': openUpcoming,
    'weekbag-open': openWeekBag,
    'home-who': homeWhoOpen,
    'home-who-set': homeWhoSet,
    'weekbag-day': weekBagDay,
    'rule-suggest-add': function (b) { ruleSuggestAdd(+b.getAttribute('data-dow'), b.getAttribute('data-item')); },
    'rule-suggest-no': function (b) { ruleSuggestNo(+b.getAttribute('data-dow'), b.getAttribute('data-item')); },
    'buy-toggle': function (b) { buyToggle(b.getAttribute('data-name')); },
    'pre-check': function (b) { preCheck(b.getAttribute('data-date'), b.getAttribute('data-name')); },
    'buy-mark': function (b) { buyMark(b.getAttribute('data-name')); },
    'pack-item-out': function (b) { packItemOut(b.getAttribute('data-name')); },
    // R-112 말풍선 안에 그림 칩(data-act="pic-set" data-pic)을 그린다 → 고르면 S.itemPics 에 넣는다
    'pic-edit': function (b) { picEdit(b.getAttribute('data-name')); },
    'pic-set': function (b) { picSet(b.getAttribute('data-name'), b.getAttribute('data-pic')); },
    'buy-open': buyOpen,
    'buy-copy': buyCopy,
    'buy-clear': buyClear,
    'cal-open': openCal,
    // 가방 달력 빈 상태 버튼: 달력을 닫고 그 일을 연다 (달력 시트가 다른 시트 위에 있어서)
    'cal-kid': function () { UI.closeSheet('sheet-cal'); openKid(null); },
    'cal-prev': function () { calStep(-1); },
    'cal-next': function () { calStep(1); },
    'goal-save': goalSave,
    'note-new': function () { openNote(null); },
    'note-edit': function (b) { openNote(b.getAttribute('data-id')); },
    'note-add': function () { if (noteAddItem($('note-add').value) === true) $('note-add').value = ''; },
    'note-item-del': function (b) { V.note.items.splice(+b.getAttribute('data-i'), 1); UI.renderNoteItems(V.note.items); UI.renderSupplies(S, V, V.note.items); },
    'note-supply': function (b) { noteSupply(b.getAttribute('data-name')); },
    'note-cat': function (b) { V.noteCat = b.getAttribute('data-v'); V.pg.sup = 0; UI.renderSupplies(S, V, V.note.items); },
    'note-q-clear': function () { V.noteQ = ''; V.noteCat = 'all'; V.pg.sup = 0; $('note-q').value = ''; UI.renderSupplies(S, V, V.note.items); },
    'note-more': function () {
      setNoteMore(!V.noteMore); V.pg.sup = 0;
      UI.renderSupplies(S, V, V.note.items);
      if (V.noteMore) $('note-q').focus();
    },
    'note-del': deleteNote,
    'note-parse': noteParse,
    'event-new': openEvent,
    'note-kid': function (b) { if (!V.note.id) toggleKidPick(V.note.kids, b.getAttribute('data-id'), 'note-kids', 'note-kid', 'note-err'); },
    'event-kid': function (b) { if (!V.eventKids) V.eventKids = []; toggleKidPick(V.eventKids, b.getAttribute('data-id'), 'event-kids', 'event-kid', 'event-err'); },
    'event-pick': function (b) { V.eventPick = b.getAttribute('data-id'); $('event-err').textContent = ''; UI.renderEvents(V.eventPick); },
    'cell': function (b) { openCell(+b.getAttribute('data-d'), +b.getAttribute('data-i')); },
    'cell-set': function (b) { setCell(b.getAttribute('data-id')); },
    'cell-clear': function () { setCell(null); },
    'cell-skip': function () { if (!V.cell.bag) nextCell(curKid()); },
    'cell-scope': function (b) { setCellScope(b.getAttribute('data-v')); },
    'period-fix': function (b) { openPeriodFix(+b.getAttribute('data-i')); },
    'cell-copy': function () { UI.renderCopyRow(V.cell.d); },
    'cell-copy-to': function (b) { copyDay(+b.getAttribute('data-d')); },
    'week-paste-open': openWeekPaste,
    'week-new-term': openTerm,
    'week-term': pickTerm,
    'week-term-del': deleteTerm,
    'week-parse': weekParse,
    'after-new': function (b) { openAfter(+b.getAttribute('data-d') || 1, null); },
    'after-edit': function (b) { openAfter(+b.getAttribute('data-d'), b.getAttribute('data-id')); },
    'after-del': deleteAfter,
    'edit-open': openEdit,
    'edit-reset': resetEdit,
    'edit-off': function (b) {
      var id = b.getAttribute('data-id'), on = !V.edit.off[id];
      if (on) V.edit.off[id] = true; else delete V.edit.off[id];
      UI.setEditOff(b, on);
    },
    'pack-new': function () { openPack(null); },
    'pack-edit': function (b) { openPack(b.getAttribute('data-id')); },
    'pack-add': packAddItem,
    'pack-pic': function (b) { V.pack.pic = b.getAttribute('data-pic'); UI.renderPackPics(V.pack.pic); },
    'pack-item-del': function (b) {
      V.pack.items.splice(+b.getAttribute('data-i'), 1);
      UI.renderPackItems(V.pack.items, Math.min(V.pg.pitems || 0, Math.max(0, Math.floor((V.pack.items.length - 1) / 12))));
    },
    'pack-del': deletePack,
    'daily-open': function () { V.dscope = null; UI.renderDaily(S, null); UI.clearErr('daily-add', 'daily-err'); UI.clearErr('rule-add', 'rule-err'); openSheet('sheet-daily'); },
    // 누구 목록을 볼지 고른다: '모든 아이'(공용) 또는 아이 하나
    'daily-scope': function (b) {
      V.dscope = b.getAttribute('data-id') || null;
      dScopeKid();
      UI.clearErr('daily-add', 'daily-err'); UI.clearErr('rule-add', 'rule-err');
      UI.renderDaily(S, V.dscope);
    },
    // 그 아이 따로 목록을 지우고 다시 모든 아이 공용을 쓴다
    'daily-scope-reset': function () {
      var k = dScopeKid();
      if (!k) return;
      askConfirm(Logic.nameI(k.name) + ' 따로 목록을 지우고 모든 아이와 같게 할까요?', '같게 하기', function () {
        rememberUndo(); delete k.daily; delete k.rules; save(); renderAll(); UI.toast('모든 아이와 같게 했어요', true);
      });
    },
    'daily-del': function (b) {
      var i = +b.getAttribute('data-i');
      var name = dList('daily', false)[i];
      if (name === undefined) return;
      askConfirm(dWho() + name + '을(를) 매일 챙길 것에서 뺄까요?', '빼기', function () {
        rememberUndo(); dList('daily', true).splice(i, 1); save(); renderAll(); UI.toast('뺐어요', true);
      });
    },
    'daily-default': function () {
      rememberUndo();
      var k = dScopeKid();
      if (k) k.daily = DATA.DAILY.slice(); else S.daily = DATA.DAILY.slice();
      save(); renderAll(); UI.toast('기본 다섯 가지를 넣었어요', true);
    },
    'rules-default': function () {
      rememberUndo();
      var list = DATA.RULES.map(function (r) { var o = { id: r.id, dow: r.dow, item: r.item, on: true }; if (r.kind) o.kind = r.kind; return o; });
      var k = dScopeKid();
      if (k) k.rules = list; else S.rules = list;
      save(); renderAll(); UI.toast('기본 규칙을 넣었어요', true);
    },
    // 빈 목록의 시작 버튼: 그 목록을 채우는 입력란으로
    'focus': function (b) {
      var el = $(b.getAttribute('data-target'));
      if (el) { try { el.focus(); if (el.type === 'date' && el.showPicker) el.showPicker(); } catch (e) { /* 날짜 고르개를 못 열어도 포커스는 됐다 */ } }
    },
    'rule-toggle': function (b) {
      var id = b.getAttribute('data-id');
      dList('rules', true).forEach(function (r) { if (r.id === id) r.on = !r.on; });
      save(); renderAll(); UI.toast('바꿨어요');
    },
    'rule-del': function (b) {
      var id = b.getAttribute('data-id');
      var r = dList('rules', false).filter(function (x) { return x.id === id; })[0];
      if (!r) return;
      askConfirm(dWho() + DATA.DOW[r.dow] + '요일 ' + r.item + '을(를) 뺄까요?', '빼기', function () {
        rememberUndo();
        var k = dScopeKid();
        var left = dList('rules', true).filter(function (x) { return x.id !== id; });
        if (k) k.rules = left; else S.rules = left;
        save(); renderAll(); UI.toast('뺐어요', true);
      });
    },
    'guard-open': function () { UI.renderGuards(S); UI.clearErr('guard-add', 'guard-err'); openSheet('sheet-guard'); },
    'guard-del': function (b) {
      var i = +b.getAttribute('data-i');
      askConfirm(S.settings.guardians[i] + '을(를) 뺄까요?', '빼기', function () {
        rememberUndo(); S.settings.guardians.splice(i, 1); save(); renderAll(); UI.toast('뺐어요', true);
      });
    },
    'guard-week-copy': function (b) {
      var w = b.getAttribute('data-who') || '';
      var wk = Logic.pickupWeek(S, Logic.bagDate(now(), S.settings));
      copyText(Logic.pickupWeekText(w, wk[w] || []), w === Logic.NO_WHO ? '정하지 않은 날을 복사했어요' : w + ' 이번 주 데리러 갈 날을 복사했어요');
    },
    'days-open': function () { UI.renderDays(S, todayKey()); UI.clearErr('holiday-add', 'holiday-err'); UI.clearErr('holiday-end'); UI.clearErr('sched-paste', 'sched-err'); openSheet('sheet-days'); },
    'holiday-del': function (b) {
      var d = b.getAttribute('data-date');
      askConfirm(Logic.shortLabel(d) + '을(를) 쉬는 날에서 뺄까요?', '빼기', function () {
        rememberUndo();
        S.settings.holidays = S.settings.holidays.filter(function (x) { return x !== d; });
        V.offset = 0;
        save(); renderAll(); UI.toast('뺐어요', true);
      });
    },
    'sched-apply': applySchedule,
    // 방학처럼 이어진 쉬는 날 묶음을 한 번에 빼기 (data-from~data-to 사이 쉬는 날 모두)
    'holiday-range-del': function (b) {
      var f = b.getAttribute('data-from'), t = b.getAttribute('data-to');
      if (!Logic.validKey(f) || !Logic.validKey(t)) return;
      var n = S.settings.holidays.filter(function (x) { return x >= f && x <= t; }).length;
      askConfirm(Logic.shortLabel(f) + '~' + Logic.shortLabel(t) + ' 쉬는 날 ' + n + '일을 모두 뺄까요?', '빼기', function () {
        rememberUndo();
        S.settings.holidays = S.settings.holidays.filter(function (x) { return x < f || x > t; });
        V.offset = 0;
        save(); renderAll(); UI.toast(n + '일을 뺐어요', true);
      });
    },
    'font': function () {
      var f = S.settings.font || 1;
      S.settings.font = f >= 1.3 ? 1 : (f >= 1.15 ? 1.3 : 1.15);
      save(); renderAll();
    },
    // 화면 색: 기기 따라 → 밝게 → 어둡게 → 기기 따라
    'look-dark': function () {
      var d = S.settings.dark;
      S.settings.dark = d === 'auto' ? false : (d === false ? true : 'auto');
      save(); renderAll();
    },
    'toggle-set': function (b) { var k = b.getAttribute('data-k'); S.settings[k] = !S.settings[k]; save(); renderAll(); },
    'teacher-open': openTeacher,
    'teach-add': teachAddItem,
    'teach-share': teachShare,
    'teach-copy': teachCopy,
    'teach-edit': function () { V.teach.out = null; UI.renderTeachOut(null); },
    'teach-item-del': function (b) { V.teach.items.splice(+b.getAttribute('data-i'), 1); UI.renderTeachItems(V.teach.items); },
    'family-link': function (b) { openFamily(b.getAttribute('data-id')); },
    'family-share': function () { shareLink(V.family.name + ' 시간표', familyMsg(V.family), V.family.link); },
    'family-copy': function () { copyText(familyMsg(V.family) + '\n' + V.family.link, '링크를 복사했어요. 카톡·문자 대화방에 붙여 넣어 주세요'); },
    'export-open': openExport,
    'backup': openBackup,
    'copy-export': function () { copyText($('export-text').value, '내보내기 글을 복사했어요'); markExported(); },
    'export-file': exportFile,
    'print': function () { go('bag'); try { window.print(); } catch (e) { UI.toast('인쇄할 수 없는 브라우저예요'); } },
    'sample-add': function () { UI.closeSheet('ov-welcome'); UI.welcomeDemo(false); stopWelcome(); addSample(); },
    'sample-del': removeSample,
    'sample-start': sampleStart,
    'clear-all': function () {
      askConfirm('모든 아이·시간표·꾸러미·가방 달력을 지울까요? 되돌릴 수 없으니 먼저 내보내기를 해 두세요.', '전체 지우기', function () {
        Store.clear();
        clearKidDraft();   // R-114 넣던 아이도 함께 지운다
        S = Store.defaults();
        S.settings.welcomed = true;
        undoSnap = null;
        V.offset = 0;
        UI.closeSheet('sheet-backup');
        save(); renderAll(); go('bag');
        UI.toast('모두 지웠어요');
      });
    },
    'selftest-open': runSelfTest,
    'close': function () { closeTop(); },
    'confirm-yes': function () { var f = confirmFn; confirmFn = null; UI.closeSheet('ov-confirm'); if (f) f(); },
    'confirm-no': function () { confirmFn = null; UI.closeSheet('ov-confirm'); },
    'undo': doUndo,
    'welcome-start': function () { S.settings.welcomed = true; save(); UI.closeSheet('ov-welcome'); UI.welcomeDemo(false); stopWelcome(); openKid(null); },
    'welcome-sample': function () {
      S.settings.welcomed = true; UI.closeSheet('ov-welcome'); UI.welcomeDemo(false); stopWelcome();
      var r = addSample(true);
      // 처음 한 번: 하윤이 가방 화면의 네 곳을 차례로 짚어 준다
      if (S.settings.tourSeen === false) { V.tour = 0; if (!tourSync(UI.showTour(0))) endTour(); else setTimeout(placeTour, 300); }
      sampleToast(r);   // R-141 둘러보기를 시작한 뒤에 알림
    },
    // R-138 처음 안내 미리보기 장을 누르면 예시로 그 화면을 연다: 0 가방 · 1 가방 챙기기(가방 시트) · 2 시간표
    'welcome-shot': function (b) {
      var n = +b.getAttribute('data-n') || 0;
      stopWelcome(); UI.closeSheet('ov-welcome'); UI.welcomeDemo(false);
      S.settings.welcomed = true;
      var sk = S.kids.filter(function (k) { return k.sample; })[0];
      var r = null;
      if (sk) { S.cur = sk.id; V.offset = 0; save(); renderAll(); }   // 예시 아이가 이미 있으면 그 아이로 바꾼다
      else r = addSample(true);
      if (n === 2) go('week');
      else {
        go('bag');
        if (n === 1) openBag();
        else if (S.settings.tourSeen === false) { V.tour = 0; if (!tourSync(UI.showTour(0))) endTour(); else setTimeout(placeTour, 300); }
      }
      sampleToast(r);   // R-141 가방 시트·둘러보기를 연 뒤에 알림 (열린 시트가 있으면 그 '모두 ✓' 줄 위로)
    },
    'welcome-join': openJoin,
    'welcome-try': welcomeTry,
    'join-go': joinGo,
    'tour-next': tourNext,
    'tour-skip': function () { endTour(); }
  };

  // 시트 안 동작은 그 시트를 연 뒤에만 (열린 적 없는 시트의 버튼이 눌려도 아무 일 없게)
  var NEED = {
    'cell-set': 'cell', 'cell-clear': 'cell', 'cell-skip': 'cell', 'cell-copy': 'cell', 'cell-copy-to': 'cell', 'cell-scope': 'cell',
    'note-add': 'note', 'note-item-del': 'note', 'note-supply': 'note', 'note-cat': 'note', 'note-q-clear': 'note', 'note-more': 'note', 'note-del': 'note', 'note-parse': 'note', 'note-kid': 'note', 'event-kid': 'kid',
    'pack-add': 'pack', 'pack-pic': 'pack', 'pack-item-del': 'pack', 'pack-del': 'pack', 'after-del': 'after',
    'edit-off': 'edit', 'edit-reset': 'edit', 'form-edit': 'edit',
    'form-note': 'note', 'form-pack': 'pack', 'week-parse': 'weekPaste', 'form-term': 'termNew', 'week-term': 'kid', 'week-term-del': 'kid', 'form-after': 'after', 'form-event': 'kid',
    'check': 'kid', 'kid-one-in': 'kid', 'kid-one-toggle': 'kid', 'bs-order': 'kid', 'always-pick': 'kid', 'always-ask-done': 'kid', 'out-check': 'kid', 'check-all': 'kid', 'bag-add': 'kid', 'bag-add-go': 'kid', 'carry-check': 'kid', 'bag-done': 'kid', 'bag-handoff': 'kid', 'skip-item': 'kid', 'morning-toggle': 'kid', 'wear-toggle': 'kid', 'stay-toggle': 'kid', 'always-toggle': 'kid', 'place-edit': 'kid', 'place-save': 'kid', 'buy-mark': 'kid', 'pre-check': 'kid','pack-item-out': 'kid', 'pic-edit': 'kid', 'pic-set': 'kid', 'home-who': 'kid', 'home-check': 'kid', 'home-who-set': 'homeWho', 'rule-suggest-add': 'kid', 'rule-suggest-no': 'kid',
    'teach-add': 'teach', 'teach-item-del': 'teach', 'form-teacher': 'teach', 'teach-share': 'teach', 'teach-copy': 'teach', 'teach-edit': 'teach', 'family-share': 'family', 'family-copy': 'family',
    'times-default': 'times', 'form-times': 'times', 'help-step': 'help', 'kid-after-pack': 'kidAfter', 'kid-after-day': 'kidAfter', 'kid-after-who': 'kidAfter',
    'kid-next': 'kidAfter', 'kid-back': 'kidAfter', 'kid-skip': 'kidAfter', 'kid-after-add': 'kidAfter', 'kid-after-remove': 'kidAfter',
    'kid-after-custom': 'kidAfter', 'kid-after-new-add': 'kidAfter', 'kid-note-supply': 'kidAfter',
    'kid-after-who-custom': 'kidAfter', 'kid-after-who-add': 'kidAfter',
    'tpl-cell': 'kidAfter', 'tpl-set': 'kidAfter', 'tpl-paste-open': 'kidAfter', 'tpl-paste': 'kidAfter'
  };
  function ready(name) {
    var need = NEED[name];
    if (!need) return true;
    if (need === 'kid') return !!curKid();
    if (!V[need]) return false;
    return need === 'pack' || need === 'teach' || need === 'times' || need === 'help' || need === 'kidAfter' || !!curKid();
  }

  // ---- 길게 누르기(칸의 이유·내일은 빼기, 아이가 챙겨요 끄기)와 옆으로 밀기(쪽·날짜) ----
  var press = null, swipe = null, eatClick = false;
  // 길게 누르기를 그만둔다 (타이머를 멈추고, 어른 확인 버튼이 차오르던 것도 되돌린다)
  function dropPress() {
    if (!press) return;
    clearTimeout(press.timer);
    if (press.el && press.el.classList) press.el.classList.remove('holding');
    press = null;
  }
  // ---- 시트를 아래로 끌어 닫기: 손잡이(.grab)·머리(.sheet-head, 버튼 밖)·가방 입구(.bag-top)를 잡고 끈다 ----
  var sdrag = null;
  var SHEET_CLOSE = 80, SHEET_UP_PULL = 0.3;   // 80px 넘게 끌어내리면 닫힘, 위로 끌면 손가락의 0.3 만큼만 따라옴
  function sheetDragStart(e) {
    if (sdrag && sdrag.moved) return true;   // 끄는 중에 닿은 다른 손가락은 무시
    sdrag = null;   // 움직이지 않고 창 밖에서 놓아 남은 상태는 버린다
    var t = e.target;
    if (!t.closest('.sheet .grab, .sheet .sheet-head, .sheet .bag-top')) return false;
    if (t.closest('button, a, input, select, textarea, label, [data-act]')) return false;
    var sheet = t.closest('.sheet'), dim = sheet && sheet.closest('.dim.on');
    if (!dim || !canClose(dim) || dim.id === 'ov-confirm') return false;   // 확인 창은 끌어서 지나치지 않게 버튼으로만
    var on = UI.openSheets();
    if (on[on.length - 1] !== dim) return false;   // 맨 위 창만
    sdrag = { sheet: sheet, dim: dim, x: e.clientX, y: e.clientY, pid: e.pointerId, moved: false };
    return true;
  }
  function sheetDragMove(e) {
    var d = sdrag;
    if (!d || e.pointerId !== d.pid) return false;
    var dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved) {
      if (Math.abs(dx) >= 6 && Math.abs(dx) >= Math.abs(dy)) { sdrag = null; return true; }   // 가로가 더 크면 세로 끌기를 시작하지 않는다
      if (Math.abs(dy) < 6) return true;
      d.moved = true;
      d.sheet.classList.add('dragging');
      try { d.sheet.setPointerCapture(e.pointerId); } catch (err) { /* 못 잡아도 창 안에서는 그대로 돈다 */ }
      UI.hideBubble();
    }
    var y = dy > 0 ? dy : dy * SHEET_UP_PULL;
    d.sheet.style.transform = 'translateY(' + Math.round(y) + 'px)';
    return true;
  }
  function sheetDragEnd(e, cancel) {
    var d = sdrag;
    if (!d || e.pointerId !== d.pid) return false;
    sdrag = null;
    if (!d.moved) return true;
    eatClick = true;   // 끈 뒤 따라오는 누름은 버린다
    var dy = e.clientY - d.y;
    d.sheet.classList.remove('dragging');
    if (!cancel && dy >= SHEET_CLOSE && canClose(d.dim)) {
      // 손가락이 놓은 자리에서 아래로 마저 내려가며 닫힌다
      d.sheet.style.transform = 'translateY(100%)';
      closeEl(d.dim);
      setTimeout(function () { d.sheet.style.transform = ''; }, 320);   // 다 닫힌 뒤 손 위치를 지워 다음에 열 때 제자리에서 시작
    } else {
      d.sheet.style.transform = '';   // 제자리로 돌아온다 (CSS 전환)
    }
    return true;
  }
  // ---- 칸을 위로 튕겨 가방에 넣기 (R-82): 칸 그림을 잡고 위로 끌면 손가락을 따라오고, 60px 넘게 올리거나 입구(#bag-mouth)에 놓으면 넣는다 ----
  var cdrag = null;
  var CELL_FLICK = 60, CELL_LIFT_START = 8;
  function cellDragMove(e) {
    var c = cdrag;
    if (!c || e.pointerId !== c.pid) return false;
    var dx = e.clientX - c.x, dy = e.clientY - c.y;
    if (!c.lift) {
      if (c.done || !c.ic) return false;   // 이미 챙긴 칸은 위로 끌어도 아무 일도 없다
      if (dy < 0 && Math.abs(dy) > Math.abs(dx) && -dy >= CELL_LIFT_START) {
        if (swipe && swipe.drag) { cdrag = null; return false; }   // 이미 옆으로 미는 중이면 쪽 밀기가 먼저
        c.lift = true;
        if (press) dropPress();   // 길게 누르기 취소
        swipe = null;   // 쪽 밀기 취소
        c.ic.classList.add('lift');
        c.el.classList.add('lifting');
        var pg = c.el.closest('.pager');
        if (pg) { pg.classList.add('lifting'); c.pager = pg; }
        try { c.el.setPointerCapture(e.pointerId); } catch (err) { /* 못 잡아도 칸 안에서는 그대로 돈다 */ }
        UI.hideBubble();
      } else if (Math.abs(dx) > 10 || dy > 10) { cdrag = null; return false; }   // 옆이나 아래로 움직이면 끌어 올리기가 아니다
      else return false;
    }
    c.ic.style.transform = 'translate(' + Math.round(dx) + 'px, ' + Math.round(dy) + 'px)';
    return true;
  }
  function cellDragUnlift(c) {
    c.el.classList.remove('lifting');
    if (c.pager) c.pager.classList.remove('lifting');
  }
  function cellDragEnd(e, cancel) {
    var c = cdrag;
    if (!c || e.pointerId !== c.pid) return false;
    cdrag = null;
    if (!c.lift) return false;
    eatClick = true;   // 끈 뒤 따라오는 누름은 버린다 (넣었든 돌아왔든)
    var dy = e.clientY - c.y;
    var m = $('bag-mouth'), r = m && m.getBoundingClientRect();
    var inMouth = !!(r && r.width && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom);
    if (!cancel && (dy <= -CELL_FLICK || inMouth) && !c.el.classList.contains('done')) {
      // 손가락이 놓은 자리에서 물건이 입구로 날아간다 (UI.fly 가 지금 그림 자리를 잰다)
      toggleCheck(c.el);
      c.ic.style.transform = '';   // lift 가 붙은 채 지워서 칸 안 그림은 돌아오는 움직임 없이 제자리
      void c.ic.offsetWidth;
      c.ic.classList.remove('lift');
      cellDragUnlift(c);
    } else {
      c.ic.classList.remove('lift');   // 전환을 다시 켜고 제자리로 돌아온다
      c.ic.style.transform = '';
      cellDragUnlift(c);
    }
    return true;
  }
  function onDown(e) {
    eatClick = false;
    if (!e.target.closest) return;
    if (sheetDragStart(e)) { swipe = null; return; }
    var cell = e.target.closest('#sheet-bag .check:not(.out-cell):not(.add-cell)');   // '꺼낼 것'·'+ 물건' 칸은 길게 눌러도 그냥 누름
    if (cell && !(cdrag && cdrag.lift)) cdrag = { el: cell, ic: cell.querySelector('.it-ic'), x: e.clientX, y: e.clientY, pid: e.pointerId, done: cell.classList.contains('done'), lift: false };
    else if (!cell && !(cdrag && cdrag.lift)) cdrag = null;
    var kidBtn = e.target.closest('#kid-mode');
    // R-92 어른 확인 버튼: 900ms 길게 누르면 확인 (누르는 동안 'holding' 으로 버튼이 차오른다)
    var cfBtn = e.target.closest('#done-confirm');
    if (cfBtn && cfBtn.disabled) cfBtn = null;
    if (cell || (kidBtn && V.kidMode) || cfBtn) {
      var el = cfBtn || cell || kidBtn;
      if (press) dropPress();
      press = { el: el, x: e.clientX, y: e.clientY };
      if (cfBtn) cfBtn.classList.add('holding');
      press.timer = setTimeout(function () {
        if (!press) return;
        eatClick = true;
        var pe = press.el;
        press = null;
        if (pe.id === 'done-confirm') { pe.classList.remove('holding'); adultConfirm(pe); }
        else if (pe.id === 'kid-mode') kidModeOff(); else showWhy(pe);
      }, cell ? 520 : cfBtn ? CONFIRM_HOLD_MS : 900);
    }
    if (swipe && swipe.drag) return;   // 미는 중에 닿은 다른 손가락은 쪽을 건드리지 않는다
    var sw = e.target.closest('.pager, [data-swipe]');
    swipe = sw ? { el: sw, x: e.clientX, y: e.clientY, pid: e.pointerId, day: sw.getAttribute('data-swipe') === 'day', cur: +sw.getAttribute('data-cur') || 0, drag: null } : null;
  }
  var EDGE_PULL = 0.35, DAY_PULL = 0.5;   // 첫 쪽·끝 쪽 바깥으로 밀 때, 날짜 카드를 밀 때 손가락을 따라오는 비율
  function onMove(e) {
    if (sheetDragMove(e)) return;
    if (cellDragMove(e)) return;
    if (press &&(Math.abs(e.clientX - press.x) > 10 || Math.abs(e.clientY - press.y) > 10)) dropPress();
    var s = swipe;
    if (!s || e.pointerId !== s.pid) return;
    var dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (!s.drag) {
      if (Math.abs(dx) < 6 || Math.abs(dx) <= Math.abs(dy)) return;
      s.drag = s.day ? s.el : s.el.querySelector('.track');
      s.drag.classList.add('dragging');
      // 창 밖에서 놓아도 pointerup 을 받는다
      try { s.el.setPointerCapture(e.pointerId); } catch (err) { /* 못 잡아도 창 안에서는 그대로 돈다 */ }
      if (press) dropPress();
      UI.hideBubble();
    }
    if (s.day) { s.drag.style.transform = 'translateX(' + Math.round(dx * DAY_PULL) + 'px)'; return; }
    // R-124 처음 안내 미리보기는 쪽이 겹쳐 흐려지며 바뀐다: 미는 동안 track 을 옮기지 않고, 놓을 때 settle 이 쪽만 바꾼다
    if (s.el.getAttribute('data-pg') === 'welcome') return;
    var max = (+s.el.getAttribute('data-n') || 1) - 1;
    var outside = (s.cur <= 0 && dx > 0) || (s.cur >= max && dx < 0);
    s.drag.style.transform = 'translateX(calc(' + (-s.cur * 100) + '% + ' + Math.round(outside ? dx * EDGE_PULL : dx) + 'px))';
  }
  // 미는 것을 끝낸다: 쪽은 step 만큼 옮겨 붙이고(0 이면 제자리), 날짜 카드는 제자리로 돌아온 뒤 날을 바꾼다
  function settle(s, step) {
    if (s.drag) s.drag.classList.remove('dragging');
    if (s.day) {
      if (s.drag) s.drag.style.transform = '';
      if (step) { V.offset += step; renderAll(); UI.slideDay(step > 0 ? 1 : -1); }
      return;
    }
    var id = s.el.getAttribute('data-pg');
    V.pg[id] = UI.setPage(id, s.cur + step);
    if (V.pg[id] !== s.cur) SFX.page();
    UI.hideBubble();
  }
  function onUp(e) {
    if (sheetDragEnd(e, false)) return;
    if (cellDragEnd(e, false)) return;
    if (press) dropPress();
    var s = swipe;
    if (!s || e.pointerId !== s.pid) return;
    swipe = null;
    var dx = e.clientX - s.x, dy = e.clientY - s.y;
    var far = Math.abs(dx) >= 48 && Math.abs(dx) >= Math.abs(dy) * 1.2;
    if (!far && !s.drag) return;
    eatClick = true;   // 쪽이 움직였으면 짧게 밀었어도 칸을 누른 것으로 치지 않는다
    settle(s, far ? (dx < 0 ? 1 : -1) : 0);
  }
  function onCancel(e) {
    if (sheetDragEnd(e, true)) return;
    if (cellDragEnd(e, true)) return;
    if (press) dropPress();
    var s = swipe;
    if (!s || e.pointerId !== s.pid) return;
    swipe = null;
    if (s.drag) settle(s, 0);
  }

  function onClick(e) {
    // 길게 누른 뒤나 옆으로 민 뒤 따라오는 누름은 버린다 (키보드 누름은 detail 이 0 이라 그대로)
    if (eatClick) {
      eatClick = false;
      if (e.detail !== 0) { e.preventDefault(); return; }
    }
    // R-139 ⋯ 메뉴가 열려 있으면: 메뉴 칸은 메뉴를 닫고 그 동작을, ⋯ 는 아래 bs-more 가 닫고, 바깥 누름은 메뉴만 닫는다
    if (UI.bsMenuOpen() && e.target.closest) {
      if (e.target.closest('#bs-menu')) UI.showBsMenu(false);
      else if (!e.target.closest('[data-act="bs-more"]')) { UI.showBsMenu(false); e.preventDefault(); return; }
    }
    // 말풍선이 떠 있으면 바깥 누름은 말풍선만 닫는다
    if (UI.bubbleOpen() && !(e.target.closest && e.target.closest('#bubble'))) {
      UI.hideBubble();
      if (e.target.closest && e.target.closest('#sheet-bag .check')) return;
    }
    var b = e.target.closest && e.target.closest('[data-act]');
    if (b) {
      if (b.disabled) return;
      var name = b.getAttribute('data-act');
      var f = ACTIONS[name];
      if (f) {
        e.preventDefault();
        if (ready(name)) f(b);
        if (/^(kid-|tpl-)/.test(name) && !V.kidEdit) saveKidDraft();   // R-114 아이 넣기 동작 뒤에 남긴다 (시트가 열려 있을 때만)
      }
      return;
    }
    // 시트 바깥(어두운 배경)을 누르면 닫기 (처음 안내, 아이가 챙겨요 중인 가방 시트는 빼고)
    if (e.target.classList && e.target.classList.contains('dim') && e.target.id !== 'ov-welcome') {
      if (e.target.id === 'sheet-bag' && V.kidMode) return;
      closeEl(e.target);   // R-93 closeEl 이 쌓인 기록 한 칸도 지운다
    }
  }

  var FORMS = {
    'form-kid': kidSubmit, 'form-after': submitAfter, 'form-note': submitNote, 'form-pack': submitPack,
    'form-event': submitEvent, 'form-backup': restore, 'form-term': submitTerm,
    'form-daily': function () { addDaily($('daily-add').value); },
    'form-rule': addRule,
    'form-guard': addGuardian, 'form-holiday': addHoliday, 'form-teacher': submitTeacher, 'form-times': submitTimes, 'form-edit': submitEdit, 'form-remind': submitRemind
  };
  function onSubmit(e) {
    var f = FORMS[e.target.id];
    if (f) { e.preventDefault(); if (ready(e.target.id)) f(); }
    if (e.target.id === 'form-kid' && !V.kidEdit) saveKidDraft();   // R-114 다음 단계로 넘어간 것도 남긴다 (저장해 닫혔으면 아무것도 안 함)
  }

  function onKey(e) {
    // R-139 ⋯ 메뉴: Esc 는 메뉴만 닫고 ⋯ 로, 위·아래·Home·End 로 칸 옮기기, Tab 은 닫고 그대로 넘어간다
    if (UI.bsMenuOpen()) {
      if (e.key === 'Escape') { UI.showBsMenu(false, true); e.preventDefault(); return; }
      var mk = { ArrowDown: 1, ArrowUp: -1, Home: 'home', End: 'end' }[e.key];
      if (mk) { e.preventDefault(); UI.stepBsMenu(mk); return; }
      if (e.key === 'Tab') UI.showBsMenu(false);
    }
    if (e.key === 'Escape') { if (UI.bubbleOpen()) { UI.hideBubble(); e.preventDefault(); return; } if (closeTop()) e.preventDefault(); return; }
    // 학년 칩 묶음(radiogroup): 방향 키로 옆 학년 고르기 (R-99)
    if (e.target && e.target.getAttribute && e.target.getAttribute('data-act') === 'kid-grade') {
      var gd = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
      if (gd) { e.preventDefault(); pickKidGrade(((V.kidGrade || 1) + gd + 5) % 6 + 1); return; }
    }
    // 가방 색 칩 묶음(radiogroup): 방향 키로 옆 색 (R-106)
    if (e.target && e.target.getAttribute && e.target.getAttribute('data-act') === 'kid-bagcolor') {
      var cd = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
      if (cd) {
        e.preventDefault();
        var cn = Store.BAG_COLORS.length, ci = Math.max(0, Store.BAG_COLORS.indexOf(V.kidBag));
        pickKidBag(Store.BAG_COLORS[(ci + cd + cn) % cn]);
        return;
      }
    }
    if (e.key === 'Enter' && e.target && e.target.id === 'note-add' && V.note) {
      e.preventDefault();
      if (noteAddItem(e.target.value) === true) e.target.value = '';
    } else if (e.key === 'Enter' && e.target && e.target.id === 'goal-prize') {
      e.preventDefault();   // 약속 상: 엔터로도 저장
      goalSave();
    } else if (e.key === 'Enter' && e.target && e.target.id === 'place-input') {
      e.preventDefault();   // R-95 놓는 곳: 엔터로도 저장
      var ps = document.querySelector('#bubble [data-act="place-save"]');
      if (ps && ready('place-save')) placeSave(ps.getAttribute('data-name'));
    } else if (e.key === 'Enter' && e.target && e.target.id === 'bag-add') {
      e.preventDefault();   // 가방 시트 물건 넣기: 엔터로도 넣는다
      if (ready('bag-add-go')) bagAdd();
    } else if (e.key === 'Enter' && e.target && e.target.id === 'pack-add' && V.pack) {
      e.preventDefault();
      packAddItem();
    } else if (e.key === 'Enter' && e.target && e.target.id === 'kid-after-new' && V.kidAfter) {
      e.preventDefault();   // 아이 넣기 폼의 저장으로 가지 않고 꾸러미만 만든다
      kidAfterNewAdd();
    } else if (e.key === 'Enter' && e.target && e.target.id === 'kid-after-who-new' && V.kidAfter) {
      e.preventDefault();   // 아이 넣기 폼의 저장으로 가지 않고 사람만 넣는다
      kidAfterWhoAdd();
    } else if (e.key === 'Enter' && e.target && e.target.id === 'teach-add' && V.teach) {
      e.preventDefault();
      teachAddItem();
    } else if (e.key === 'Enter' && e.target && e.target.id === 'note-q') {
      e.preventDefault();
    } else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && UI.isOpen('sheet-bag') && !(e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))) {
      // 키보드로 가방 시트 쪽 넘기기
      e.preventDefault();
      clearTimeout(sinkTimer);
      V.pg.bag = UI.setPage('bag', (V.pg.bag || 0) + (e.key === 'ArrowRight' ? 1 : -1));
    }
  }

  function onChange(e) {
    var t = e.target;
    if (t.id === 'kid-template') renderTpl();   // 학년은 칩 (R-99, 'kid-grade' → pickKidGrade)
    if (t.closest && t.closest('#form-kid') && !V.kidEdit) saveKidDraft();   // R-114 방과후 시각 등 바꾼 값도 남긴다
    if (t.id === 'note-sort' && V.note) { V.noteSort = t.value; V.pg.sup = 0; UI.renderSupplies(S, V, V.note.items); }
    if (t.getAttribute && t.getAttribute('data-set') === 'switchHour') {
      S.settings.switchHour = +t.value;
      V.offset = 0;
      save(); renderAll();
      UI.toast('바꿨어요');
    }
    if (t.getAttribute && t.hasAttribute('data-base') && t.closest('.ed-cell')) t.closest('.ed-cell').classList.toggle('changed', t.value !== t.getAttribute('data-base'));
    if (t.classList && t.classList.contains('bad')) t.classList.remove('bad');
  }

  // 찾는 말: 칠 때마다 준비물 격자만 다시 그린다 (입력란 포커스가 그대로)
  function onInput(e) {
    var t = e.target;
    if (t.id === 'kid-name') {   // 이름을 넣으면 '다음' 이 열리고, 남아 있던 오류는 치운다
      $('kid-next').disabled = !Logic.norm(t.value);
      UI.clearErr('kid-name', 'kid-err');
    }
    else if (t.id === 'kid-note-paste' && V.kidNote) kidNotePaste();
    if (t.closest && t.closest('#form-kid') && !V.kidEdit) { saveKidDraft(); return; }   // R-114 칠 때마다 남긴다
    if (t.id === 'note-q' && V.note) { V.noteQ = t.value; V.pg.sup = 0; UI.renderSupplies(S, V, V.note.items); }
    else if ((t.id === 'teach-class' || t.id === 'teach-memo' || t.id === 'teach-date') && V.teach) { V.teach.out = null; UI.renderTeachOut(null); } // 내용이 바뀌면 옛 링크를 치운다
  }

  // 날짜가 바뀌면(자정 넘김, 오래 켜 둔 화면) 다시 계산
  var lastDay = null;
  function tick() {
    var t = todayKey();
    if (lastDay && t !== lastDay) {
      Logic.closePast(S, t);
      V.offset = 0;
      save();
      renderAll();
    } else if (V.screen === 'week' && !document.hidden && !(document.activeElement && document.activeElement.closest && document.activeElement.closest('#week-root'))) {
      // 키보드로 칸을 고르는 중이면 초점이 날아가지 않게 그 분은 건너뛴다
      UI.renderWeek(S, V, curKid(), t);   // R-103 시간표가 열려 있으면 지금 교시 표시를 옮긴다
    }
    lastDay = t;
  }

  function init() {
    var ml = $('manifest-link');  // 홈 화면 추가 (웹 주소로 열었을 때만)
    if (ml && /^https?:$/.test(location.protocol)) ml.setAttribute('href', ml.getAttribute('data-href'));
    // R-90 브라우저가 바로 띄우는 설치 창을 막아 두고, 다 챙긴 뒤 '홈 화면에 내일 가방 넣기' 버튼에서 띄운다
    window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); installEvt = e; });
    window.addEventListener('appinstalled', function () { installEvt = null; });
    // 홈 화면에 넣지 않은 웹 앱의 저장 데이터가 지워지지 않게 한 번 부탁한다 (안 되는 브라우저면 그냥 넘어간다)
    if (navigator.storage && navigator.storage.persist) {
      try { var pp = navigator.storage.persist(); if (pp && typeof pp.catch === 'function') pp.catch(function () {}); } catch (e) { /* 그대로 */ }
    }
    var r = Store.load();
    S = r.data;
    if (!r.ok) $('store-warn').classList.add('on');
    Logic.closePast(S, todayKey());
    lastDay = todayKey();
    renderAll();
    document.addEventListener('click', onClick);
    document.addEventListener('submit', onSubmit);
    document.addEventListener('keydown', onKey);
    document.addEventListener('change', onChange);
    document.addEventListener('input', onInput);
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', onCancel);
    document.addEventListener('contextmenu', function (e) { if (e.target.closest && e.target.closest('#sheet-bag .check, #kid-mode')) e.preventDefault(); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden) tick(); else if (!V.kidEdit) saveKidDraft(); });   // R-114 앱을 내려도 남긴다
    // 기기에서 어두운 화면을 켜고 끄면 '기기 따라' 일 때 바로 따라간다
    if (darkMQ) {
      if (darkMQ.addEventListener) darkMQ.addEventListener('change', applySettings);
      else if (darkMQ.addListener) darkMQ.addListener(applySettings);
    }
    // R-108 휴대폰 글자판이 열리면 보이는 높이(visualViewport)가 줄어든다. 그 높이를 --vvh 로 넘겨 시트가 글자판 위까지만 서게 한다
    var vv = window.visualViewport;
    if (vv) {
      var setVvh = function () { document.documentElement.style.setProperty('--vvh', vv.height + 'px'); };
      vv.addEventListener('resize', setVvh);
      vv.addEventListener('scroll', setVvh);
      setVvh();
    }
    // R-108 시트 안 글 칸(#kid-name·#note-add 등)에 들어가면 그 칸이 시트 안에서 보이게 민다
    document.addEventListener('focusin', function (e) {
      var el = e.target;
      if (!el || !el.closest || !el.matches || !el.matches('input, textarea, select') || !el.closest('.sheet')) return;
      if (el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
    });
    window.addEventListener('resize', placeTour);
    window.addEventListener('resize', function () { if (UI.isOpen('ov-welcome')) UI.fitWelcomeShots(); });
    window.addEventListener('hashchange', readTeachHash);
    window.addEventListener('hashchange', readFamilyHash);
    window.addEventListener('hashchange', readBagHash);   // R-125 이어서 챙기기 링크(#b=)
    popHash = location.hash || '';
    // 새로 고침으로 다시 열면 시트는 닫혀 있는데 기록에 옛 sheet 표시가 남아 있을 수 있어 지운다
    try { if (history.state && history.state.sheet) history.replaceState(null, ''); } catch (x) { /* 그대로 */ }
    window.addEventListener('hashchange', function () { popHash = location.hash || ''; });
    window.addEventListener('popstate', onPop);   // R-93 휴대폰 뒤로가기로 맨 위 시트 닫기
    setInterval(tick, 60000);
    if (!S.settings.welcomed && !/^#t=/.test(location.hash || '')) openWelcome();
    readTeachHash();
    readFamilyHash();
    readBagHash();
    readShareParams();   // R-117 다른 앱에서 공유로 받은 알림장 글
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
