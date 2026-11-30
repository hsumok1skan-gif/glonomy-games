/*
  밤하늘 자료 만들기 — node make_sky.js  →  sky.js 를 만든다. sky.js 는 손으로 고치지 않는다.

  재료(sky-src/): 별자리 선(constellations.lines.json) · 별 이름(starnames.json) · 이름 있는 별의 밝기(starmags.json)
    출처 d3-celestial (Olaf Frohn, BSD 3-Clause) — 맨 위 폴더 THIRD_PARTY_NOTICES.md 참고
  별자리 이름(한국천문연구원 표기)과 전설 글은 아래 INFO 표에서 고친다.

  별 자리: 별자리마다 가운데를 기준으로 하늘을 평면에 펴서(북쪽이 위, 동쪽이 왼쪽 — 땅에서 올려다본 모양) 0~1 로 맞춘다.
  별이 너무 붙으면 누를 수 없어서 MIN_GAP 만큼만 살짝 벌린다(모양은 그대로).
*/
'use strict';
var fs = require('fs');
var path = require('path');
var SRC = path.join(__dirname, 'sky-src');
var LINES = JSON.parse(fs.readFileSync(path.join(SRC, 'constellations.lines.json'), 'utf8'));
var MESSIER = JSON.parse(fs.readFileSync(path.join(SRC, 'messier.json'), 'utf8'));

var BOX_W = 320, BOX_H_MIN = 130, BOX_H_MAX = 440, MIN_GAP = 40;

// [이름, 전설]
var INFO = {
  And: ['안드로메다자리', '에티오피아의 공주 안드로메다다. 어머니의 자랑 때문에 바다 괴물의 제물로 바위에 묶였고, 영웅 페르세우스가 구해 냈다.'],
  Ant: ['공기펌프자리', '18세기 프랑스 천문학자 라카유가 만든 별자리다. 과학 실험에 쓰던 공기 펌프를 본떴다.'],
  Aps: ['극락조자리', '16세기 말 네덜란드 항해사들이 남쪽 바다에서 본 별로 만든 별자리다. 깃이 화려한 새 극락조를 본떴다.'],
  Aqr: ['물병자리', '신들의 잔에 술을 따르던 소년 가니메데다. 물병을 기울여 물을 쏟는 모습이다.'],
  Aql: ['독수리자리', '제우스의 번개를 나르던 독수리다. 소년 가니메데를 올림포스로 데려간 것도 이 독수리다.'],
  Ara: ['제단자리', '신들이 티탄과 싸우기 전에 함께 맹세를 올린 제단이다.'],
  Ari: ['양자리', '프릭소스와 헬레 남매를 태우고 하늘을 난 황금 양이다. 이 양의 털이 훗날 영웅들이 찾아 나선 황금 양털이다.'],
  Aur: ['마차부자리', '말 네 마리가 끄는 마차를 처음 만든 아테네의 왕 에리크토니오스다.'],
  Boo: ['목동자리', '곰을 쫓는 목동이다. 밤마다 큰곰자리 뒤를 따라 하늘을 돈다.'],
  Cae: ['조각칼자리', '18세기 라카유가 만든 별자리다. 조각가가 쓰는 끌을 본떴다.'],
  Cam: ['기린자리', '17세기 네덜란드의 플란시우스가 만든 별자리다. 북쪽 하늘의 빈자리에 기린을 그려 넣었다.'],
  Cnc: ['게자리', '헤라클레스가 물뱀 히드라와 싸울 때 발을 물었다가 밟혀 죽은 게다. 헤라가 그 수고를 기려 하늘에 올렸다.'],
  CVn: ['사냥개자리', '17세기 폴란드 천문학자 헤벨리우스가 만든 별자리다. 목동이 데리고 다니는 사냥개 두 마리다.'],
  CMa: ['큰개자리', '사냥꾼 오리온을 따르는 개다. 밤하늘에서 가장 밝은 별 시리우스가 여기 있다.'],
  CMi: ['작은개자리', '오리온을 따르는 작은 사냥개다. 밝은 별 프로키온이 여기 있다.'],
  Cap: ['염소자리', '괴물 티폰을 피해 강물에 뛰어든 목신 판이다. 위는 염소, 아래는 물고기인 모습으로 남았다.'],
  Car: ['용골자리', '영웅들이 황금 양털을 찾아 타고 떠난 배 아르고호의 밑바닥이다. 큰 배 별자리를 셋으로 나눈 것 가운데 하나다.'],
  Cas: ['카시오페이아자리', '딸의 아름다움을 자랑하다 바다 신의 노여움을 산 에티오피아의 왕비다. 의자에 앉은 채로 하늘을 돈다.'],
  Cen: ['센타우루스자리', '반은 사람이고 반은 말인 켄타우로스다. 수많은 영웅을 가르친 스승 케이론이라고 전한다.'],
  Cep: ['세페우스자리', '에티오피아의 왕 케페우스다. 카시오페이아의 남편이자 안드로메다의 아버지다.'],
  Cet: ['고래자리', '안드로메다를 삼키려고 바다에서 올라온 괴물이다. 페르세우스에게 쓰러졌다.'],
  Cha: ['카멜레온자리', '16세기 말 네덜란드 항해사들이 남쪽 바다에서 본 별로 만든 별자리다. 카멜레온을 본떴다.'],
  Cir: ['컴퍼스자리', '18세기 라카유가 만든 별자리다. 원을 그리는 제도용 컴퍼스를 본떴다.'],
  Col: ['비둘기자리', '16세기 말 플란시우스가 만든 별자리다. 노아의 방주로 올리브 가지를 물고 돌아온 비둘기다.'],
  Com: ['머리털자리', '이집트의 왕비 베레니케가 남편이 전쟁에서 무사히 돌아오기를 빌며 신전에 바친 머리카락이다.'],
  CrA: ['남쪽왕관자리', '궁수의 발치에 놓인 화관이다. 고대 그리스 때부터 전해 온 별자리다.'],
  CrB: ['북쪽왕관자리', '술의 신 디오니소스가 아리아드네에게 준 왕관이다.'],
  Crv: ['까마귀자리', '아폴론의 심부름을 가다 게으름을 피우고 거짓말까지 해서 벌을 받은 까마귀다.'],
  Crt: ['컵자리', '아폴론의 잔이다. 까마귀가 물을 떠 오라는 심부름에 들고 간 그 잔이다.'],
  Cru: ['남십자자리', '88개 별자리 가운데 가장 작다. 남쪽 바다를 건너던 뱃사람들의 길잡이였다.'],
  Cyg: ['백조자리', '제우스가 스파르타의 왕비 레다를 만나러 갈 때 변신한 백조다.'],
  Del: ['돌고래자리', '바다에 뛰어든 음악가 아리온을 등에 태워 뭍으로 데려다준 돌고래다.'],
  Dor: ['황새치자리', '16세기 말 네덜란드 항해사들이 만든 별자리다. 대마젤란은하가 이 별자리에 걸쳐 있다.'],
  Dra: ['용자리', '황금 사과나무를 지키던 용 라돈이다. 헤라클레스에게 쓰러졌다.'],
  Equ: ['조랑말자리', '날개 달린 말 페가수스의 동생이라고 전한다. 88개 별자리 가운데 두 번째로 작다.'],
  Eri: ['에리다누스자리', '태양 마차를 몰다 길을 잃은 파에톤이 떨어진 강이다.'],
  For: ['화로자리', '18세기 라카유가 만든 별자리다. 화학 실험에 쓰던 화로를 본떴다.'],
  Gem: ['쌍둥이자리', '쌍둥이 형제 카스토르와 폴룩스다. 형이 죽자 죽지 않는 동생이 제 목숨을 나누어 함께 하늘에 올랐다.'],
  Gru: ['두루미자리', '16세기 말 네덜란드 항해사들이 남쪽 바다에서 본 별로 만든 별자리다. 두루미를 본떴다.'],
  Her: ['헤르쿨레스자리', '열두 가지 어려운 일을 해낸 영웅 헤라클레스다.'],
  Hor: ['시계자리', '18세기 라카유가 만든 별자리다. 추가 달린 시계를 본떴다.'],
  Hya: ['바다뱀자리', '헤라클레스가 물리친 머리 아홉 달린 물뱀 히드라다. 88개 별자리 가운데 가장 크다.'],
  Hyi: ['물뱀자리', '16세기 말 네덜란드 항해사들이 만든 별자리다. 남쪽 하늘의 작은 물뱀이다.'],
  Ind: ['인디언자리', '16세기 말 네덜란드 항해사들이 만든 별자리다. 항해 길에 만난 원주민을 본떴다.'],
  Lac: ['도마뱀자리', '17세기 헤벨리우스가 만든 별자리다. 백조와 안드로메다 사이의 빈자리에 도마뱀을 그려 넣었다.'],
  Leo: ['사자자리', '헤라클레스가 첫 번째로 맞선 네메아의 사자다. 어떤 무기도 가죽을 뚫지 못했다.'],
  LMi: ['작은사자자리', '17세기 헤벨리우스가 만든 별자리다. 사자와 큰곰 사이에 있는 작은 사자다.'],
  Lep: ['토끼자리', '오리온의 발밑에 있는 토끼다. 사냥개에게 쫓기고 있다.'],
  Lib: ['천칭자리', '정의의 여신 아스트라이아가 옳고 그름을 달던 저울이다.'],
  Lup: ['이리자리', '센타우루스가 창에 꿰어 든 들짐승이다.'],
  Lyn: ['살쾡이자리', '17세기 헤벨리우스가 만든 별자리다. 별이 어두워 살쾡이처럼 눈이 밝아야 보인다는 뜻으로 이름을 붙였다.'],
  Lyr: ['거문고자리', '음악가 오르페우스가 타던 리라다. 직녀성으로 부르는 밝은 별 베가가 여기 있다.'],
  Men: ['테이블산자리', '18세기 라카유가 만든 별자리다. 그가 별을 관측한 남아프리카의 테이블산을 본떴다.'],
  Mic: ['현미경자리', '18세기 라카유가 만든 별자리다. 현미경을 본떴다.'],
  Mon: ['외뿔소자리', '17세기 플란시우스가 만든 별자리다. 뿔이 하나 달린 전설의 짐승 유니콘이다.'],
  Mus: ['파리자리', '16세기 말 네덜란드 항해사들이 만든 별자리다. 파리를 본떴다.'],
  Nor: ['직각자자리', '18세기 라카유가 만든 별자리다. 목수가 쓰는 직각자를 본떴다.'],
  Oct: ['팔분의자리', '18세기 라카유가 만든 별자리다. 항해에 쓰던 팔분의를 본떴고, 하늘의 남극이 이 안에 있다.'],
  Oph: ['뱀주인자리', '죽은 사람까지 살려 냈다는 의술의 신 아스클레피오스다. 두 손에 뱀을 쥐고 있다.'],
  Ori: ['오리온자리', '거인 사냥꾼 오리온이다. 전갈에 찔려 죽었고, 그래서 전갈자리가 떠오르면 서쪽으로 진다.'],
  Pav: ['공작자리', '16세기 말 네덜란드 항해사들이 남쪽 바다에서 본 별로 만든 별자리다. 공작을 본떴다.'],
  Peg: ['페가수스자리', '메두사의 피에서 태어난 날개 달린 말이다.'],
  Per: ['페르세우스자리', '메두사의 목을 벤 영웅 페르세우스다. 돌아오는 길에 안드로메다를 구했다.'],
  Phe: ['불사조자리', '16세기 말 네덜란드 항해사들이 만든 별자리다. 불에 타도 다시 살아나는 새 불사조다.'],
  Pic: ['화가자리', '18세기 라카유가 만든 별자리다. 화가가 그림을 올려놓는 이젤을 본떴다.'],
  Psc: ['물고기자리', '괴물 티폰을 피해 물고기로 변한 아프로디테와 에로스다. 서로 잃지 않으려고 끈으로 몸을 묶었다.'],
  PsA: ['남쪽물고기자리', '물병자리가 쏟는 물을 받아 마시는 물고기다. 밝은 별 포말하우트가 여기 있다.'],
  Pup: ['고물자리', '아르고호의 배 뒷부분이다. 큰 배 별자리를 셋으로 나눈 것 가운데 하나다.'],
  Pyx: ['나침반자리', '18세기 라카유가 만든 별자리다. 배에서 쓰는 나침반을 본떴다.'],
  Ret: ['그물자리', '18세기 라카유가 만든 별자리다. 망원경 안에 넣어 별 위치를 재던 눈금 그물을 본떴다.'],
  Sge: ['화살자리', '헤라클레스가 쏜 화살이다. 프로메테우스의 간을 쪼던 독수리를 이 화살로 잡았다.'],
  Sgr: ['궁수자리', '활을 겨눈 켄타우로스다. 화살 끝은 전갈의 심장을 향한다.'],
  Sco: ['전갈자리', '사냥꾼 오리온을 찔러 죽인 전갈이다. 붉은 별 안타레스가 심장 자리에 있다.'],
  Scl: ['조각실자리', '18세기 라카유가 만든 별자리다. 조각가의 작업실을 본떴다.'],
  Sct: ['방패자리', '17세기 헤벨리우스가 만든 별자리다. 폴란드의 왕 얀 3세 소비에스키의 방패다.'],
  Ser: ['뱀자리', '뱀주인이 두 손에 쥔 뱀이다. 머리와 꼬리 둘로 나뉜 하나뿐인 별자리다.'],
  Sex: ['육분의자리', '17세기 헤벨리우스가 만든 별자리다. 그가 별을 재는 데 쓰던 육분의를 본떴다.'],
  Tau: ['황소자리', '제우스가 공주 에우로페를 태우려고 변신한 흰 소다.'],
  Tel: ['망원경자리', '18세기 라카유가 만든 별자리다. 망원경을 본떴다.'],
  Tri: ['삼각형자리', '고대 그리스 때부터 전해 온 별자리다. 그리스 글자 델타(Δ)를 닮았다.'],
  TrA: ['남쪽삼각형자리', '16세기 말 네덜란드 항해사들이 만든 별자리다. 남쪽 하늘의 삼각형이다.'],
  Tuc: ['큰부리새자리', '16세기 말 네덜란드 항해사들이 만든 별자리다. 소마젤란은하가 이 별자리에 있다.'],
  UMa: ['큰곰자리', '제우스의 사랑을 받았다가 곰으로 변한 칼리스토다. 북두칠성이 이 곰의 등과 꼬리다.'],
  UMi: ['작은곰자리', '칼리스토의 아들 아르카스다. 꼬리 끝의 별이 북극성이다.'],
  Vel: ['돛자리', '아르고호의 돛이다. 큰 배 별자리를 셋으로 나눈 것 가운데 하나다.'],
  Vir: ['처녀자리', '곡식의 여신 데메테르다. 손에 든 이삭 자리에 밝은 별 스피카가 있다.'],
  Vol: ['날치자리', '16세기 말 네덜란드 항해사들이 만든 별자리다. 물 위로 뛰어오르는 날치를 본떴다.'],
  Vul: ['작은여우자리', '17세기 헤벨리우스가 만든 별자리다. 거위를 입에 문 여우다.']
};

// 별자리 다음: 유명한 별 STARS_PER_GALAXY 개를 켜면 은하 하나, 은하 PER_CLUSTER 개면 은하단, 은하단 PER_SUPER 개면 초은하단
var STARS_PER_GALAXY = 10, PER_CLUSTER = 3, PER_SUPER = 3, SUPERS = 2;
var GALAXIES = ['우리은하', '안드로메다은하', '삼각형자리은하', '대마젤란은하', '소마젤란은하', '소용돌이은하', '솜브레로은하', '바람개비은하', '보데은하',
  '시가은하', '해바라기은하', '검은눈은하', '남쪽바람개비은하', '조각가자리은하', '센타우루스 A', '처녀자리 A', '수레바퀴은하', '올챙이은하'];
var STARNAMES = JSON.parse(fs.readFileSync(path.join(SRC, 'starnames.json'), 'utf8'));
var STARMAGS = JSON.parse(fs.readFileSync(path.join(SRC, 'starmags.json'), 'utf8'));

function vec(ra, dec) {
  var a = ra * Math.PI / 180, d = dec * Math.PI / 180;
  return [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)];
}
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function norm(a) { var l = Math.sqrt(dot(a, a)); return [a[0] / l, a[1] / l, a[2] / l]; }

// 같은 별자리의 조각(뱀자리 머리·꼬리)을 하나로 모은다
var byId = {}, order = [];
LINES.features.forEach(function (f) {
  if (!byId[f.id]) { byId[f.id] = []; order.push(f.id); }
  f.geometry.coordinates.forEach(function (l) { byId[f.id].push(l); });
});

function build(id) {
  var keyOf = function (p) { return p[0] + ',' + p[1]; };
  var idx = {}, pts = [], lines = [], seen = {};
  byId[id].forEach(function (line) {
    for (var i = 0; i < line.length; i++) {
      var k = keyOf(line[i]);
      if (idx[k] == null) { idx[k] = pts.length; pts.push(line[i]); }
      if (i) {
        var a = idx[keyOf(line[i - 1])], b = idx[k];
        var lk = Math.min(a, b) + '-' + Math.max(a, b);
        if (a !== b && !seen[lk]) { seen[lk] = 1; lines.push([a, b]); }
      }
    }
  });
  var vs = pts.map(function (p) { return vec(p[0], p[1]); });
  var c = norm(vs.reduce(function (s, v) { return [s[0] + v[0], s[1] + v[1], s[2] + v[2]]; }, [0, 0, 0]));
  var z = [0, 0, 1];
  var north = norm([z[0] - dot(z, c) * c[0], z[1] - dot(z, c) * c[1], z[2] - dot(z, c) * c[2]]);
  var east = cross(north, c);
  var xy = vs.map(function (v) { var d = dot(v, c); return [-dot(v, east) / d, -dot(v, north) / d]; });
  var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  xy.forEach(function (p) { minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); });
  var sx = Math.max(maxX - minX, 1e-6), sy = Math.max(maxY - minY, 1e-6);
  var scale = Math.min(BOX_W / sx, BOX_H_MAX / sy);
  // 별이 둘셋뿐인 작은 별자리는 너무 크게 벌어지지 않게 한다
  if (pts.length <= 4) scale = Math.min(scale, 190 / Math.max(sx, sy));
  var h = Math.max(BOX_H_MIN, Math.min(BOX_H_MAX, sy * scale));
  var px = xy.map(function (p) {
    return [(p[0] - minX) * scale + (BOX_W - sx * scale) / 2, (p[1] - minY) * scale + (h - sy * scale) / 2];
  });
  // 너무 붙은 별을 살짝 벌린다
  for (var it = 0; it < 200; it++) {
    var moved = false;
    for (var i = 0; i < px.length; i++) for (var j = i + 1; j < px.length; j++) {
      var dx = px[j][0] - px[i][0], dy = px[j][1] - px[i][1], d = Math.sqrt(dx * dx + dy * dy) || 0.01;
      if (d < MIN_GAP) {
        var push = (MIN_GAP - d) / 2 + 0.2, ux = dx / d, uy = dy / d;
        px[i][0] -= ux * push; px[i][1] -= uy * push; px[j][0] += ux * push; px[j][1] += uy * push;
        moved = true;
      }
    }
    if (!moved) break;
  }
  // 벌리다 상자 밖으로 나간 만큼 상자를 다시 잡는다
  var x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  px.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
  var w = Math.max(BOX_W, x1 - x0), hh = Math.max(h, y1 - y0);
  var ox = (w - (x1 - x0)) / 2 - x0, oy = (hh - (y1 - y0)) / 2 - y0;
  var info = INFO[id];
  if (!info) throw new Error('이름·전설이 없는 별자리: ' + id);
  return {
    id: id, name: info[0], legend: info[1], w: Math.round(w), h: Math.round(hh),
    stars: px.map(function (p) { return [Math.round(p[0] + ox), Math.round(p[1] + oy)]; }),
    lines: lines
  };
}

var cons = order.map(build);
// 별이 적은 별자리부터. 같으면 이름순
cons.sort(function (a, b) { return a.stars.length - b.stars.length || (a.name < b.name ? -1 : 1); });

// 유명한 별: 이름이 있는 별을 밝은 순서로. 한국어 이름이 있는 것만 쓴다
var famous = Object.keys(STARMAGS).filter(function (k) { return STARNAMES[k] && STARNAMES[k].ko; })
  .sort(function (x, y) { return STARMAGS[x] - STARMAGS[y]; })
  .map(function (k) { return STARNAMES[k].ko; })
  .filter(function (n, i, arr) { return arr.indexOf(n) === i; });
// 은하 안의 별 자리: 두 갈래 나선
var GAL_W = 320, GAL_H = 300;
var spiral = [];
for (var k = 0; k < STARS_PER_GALAXY; k++) {
  var arm = k % 2, t = Math.floor(k / 2), th = t * 0.72 + 0.5 + arm * Math.PI, r = 46 + t * 25;
  spiral.push([Math.round(GAL_W / 2 + Math.cos(th) * r), Math.round(GAL_H / 2 + Math.sin(th) * r * 0.86)]);
}
var galCount = PER_CLUSTER * PER_SUPER * SUPERS;
if (GALAXIES.length < galCount) throw new Error('은하 이름이 모자람');
if (famous.length < galCount * STARS_PER_GALAXY) throw new Error('유명한 별이 모자람: ' + famous.length);
var gals = [];
for (var g = 0; g < galCount; g++) {
  gals.push({ name: GALAXIES[g], w: GAL_W, h: GAL_H, stars: spiral, labels: famous.slice(g * STARS_PER_GALAXY, (g + 1) * STARS_PER_GALAXY) });
}

var starTotal = cons.reduce(function (s, c) { return s + c.stars.length; }, 0);
var dsoTotal = galCount * STARS_PER_GALAXY;
var out = '// 이 파일은 make_sky.js 가 만든다. 손으로 고치지 않는다.\n' +
  '// 별자리 ' + cons.length + '개 · 별 ' + starTotal + '개 · 성단·성운·은하 ' + dsoTotal + '개\n' +
  '// 별자리 하나: id, name 이름, legend 전설, w·h 그림 크기, stars 별 자리[x, y], lines 잇는 선[별 번호, 별 번호]\n' +
  'window.SKY = ' + JSON.stringify({ cons: cons, gals: gals, perCluster: PER_CLUSTER, perSuper: PER_SUPER }) + ';\n';
fs.writeFileSync(path.join(__dirname, 'sky.js'), out);
console.log('별자리', cons.length, '· 별', starTotal, '· 은하의 별', dsoTotal, '· 합계', starTotal + dsoTotal);
console.log('가장 큰 그림', Math.max.apply(null, cons.map(function (c) { return c.w; })), 'x', Math.max.apply(null, cons.map(function (c) { return c.h; })));
