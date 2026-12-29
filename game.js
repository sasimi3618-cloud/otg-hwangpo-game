/* OTG 마계촌: 황포의 밤 — 1스테이지 (8/16-bit arcade platformer, single page, 100% local) */
(function(){
'use strict';

/* ============================================================
   1. CONSTANTS & UTILS
   ============================================================ */
var VW = 480, VH = 270;                // 현재 뷰포트(가상 해상도) — 가로/데스크톱 480×270, 세로 폰은 동적
var PORTRAIT = false;                  // v5: 세로 레이아웃(CSS 풀필) 모드 여부
var FILL = false;                      // v5: 뷰가 270보다 세로로 길게 확장된 상태(viewOY>0) — HUD 좌표 보정용
var viewOY = 0;                        // v6: 설계 270 밴드를 아래로 내리는 오프셋 — 세로: max(0, VH-270-GROUND_LIFT), 가로: 0 (= 위쪽으로 확장된 밤하늘 높이)
var SKY_TOP = 0;                       // v5: 화면 맨 위의 월드 y (= -viewOY)
var GROUND_LIFT = 60;                  // v6: 세로 모바일에서만 월드(땅·주인공·보스·텐트·소나무…)를 위로 올리는 높이(px) — 그 아래 60px가 지하 지층
var LIFT = 0;                          // v6: 실제 적용된 지면 올림(px) = 화면 맨 아래에 드러난 지하 지층 높이 (가로 0, 세로 60)
var GROUND_Y = 238;
var HUD_H = 26;
var WORLD_W = 3300;
var CAM_MAX = WORLD_W - VW;            // 2820 (가로) / 세로에선 3300-VW로 재계산
var GRAV = 0.46;
var JUMP_V = -8.1;
var F_KR = "Galmuri11, 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif";
var F_EN = "'Press Start 2P', monospace";
var STEP_MS = 1000 / 60;
var CROUCH_H = 18;

function clamp(v, a, b){ return v < a ? a : (v > b ? b : v); }
function rand(a, b){ return a + Math.random() * (b - a); }
function hash(n){ var x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); }
function rectsOverlap(a, b){ return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }
function pad6(n){ var s = String(Math.floor(n)); while (s.length < 6) s = '0' + s; return s; }
function fmtTime(ms){ var s = Math.max(0, Math.floor(ms / 1000)); var m = Math.floor(s / 60); var ss = s % 60; return (m < 10 ? '0' : '') + m + ':' + (ss < 10 ? '0' : '') + ss; }

/* ============================================================
   2. DOM / CANVAS
   ============================================================ */
var cv = document.getElementById('cv');
var ctx = cv.getContext('2d');
ctx.imageSmoothingEnabled = false;

var elems = {
  body: document.body,
  btnSound: document.getElementById('btnSound'),
  btnPause: document.getElementById('btnPause'),
  btnPrimary: document.getElementById('btnPrimary'),
  btnSecondary: document.getElementById('btnSecondary'),
  actionBar: document.getElementById('actionBar'),
  btnTouch: document.getElementById('btnTouch')
};

function isWideLayout(){
  return (window.innerWidth >= 900) || (window.innerWidth > window.innerHeight && window.innerHeight < 560);
}
function ovShift(){ return (VH - 270) / 2; }   // v5: 오버레이 세로 중앙 정렬 (가로 480×270에선 0)
function hudCX(){ return FILL ? (VW - 120) / 2 : VW / 2; }   // v5: 우상단 🔊/⏸ 자리를 피한 상단 HUD 중심축
var _lastVW = 0, _lastVH = 0;
function applyLayout(){
  var wide = isWideLayout();
  document.body.classList.toggle('wide', wide);
  PORTRAIT = !wide;
  var stage = document.getElementById('stageWrap');
  var r = stage ? stage.getBoundingClientRect() : null;
  var sw = r && r.width > 0 ? r.width : Math.max(1, window.innerWidth);
  var sh = r && r.height > 0 ? r.height : Math.max(1, window.innerHeight);
  var nvw, nvh;
  if (PORTRAIT){
    // 세로: 캔버스가 컨트롤러 바로 위까지 꽉 채움. 가상 가로폭 = 화면 폭(380~440) → 거의 1:1 픽셀
    nvw = clamp(Math.round(sw), 380, 440);
    nvh = nvw * sh / sw;
    if (nvh < 270){ nvh = 270; nvw = Math.max(320, Math.round(270 * sw / sh)); }
    nvw = Math.round(nvw); nvh = Math.round(nvh);
  } else {
    nvw = 480; nvh = 270;
  }
  VW = nvw; VH = nvh;
  viewOY = wide ? 0 : Math.max(0, VH - 270 - GROUND_LIFT);   // v6: 가로/데스크톱은 0 그대로, 세로는 지면을 60px 올린 만큼 확장 하늘이 줄어듦
  LIFT = Math.max(0, VH - 270 - viewOY);                     // v6: 올라간 지면 높이 = 아래에 드러나는 지하 지층 높이
  FILL = viewOY > 0;
  SKY_TOP = -viewOY;
  CAM_MAX = WORLD_W - VW;
  if (cv.width !== VW) cv.width = VW;
  if (cv.height !== VH) cv.height = VH;
  ctx.imageSmoothingEnabled = false;
  document.documentElement.style.setProperty('--hud-h', (HUD_H * sw / VW).toFixed(1) + 'px');
  if (typeof SKY !== 'undefined' && SKY && SKY.canvas && (VW !== _lastVW || VH !== _lastVH)) buildSky();
  _lastVW = VW; _lastVH = VH;
}
window.addEventListener('resize', applyLayout);
window.addEventListener('orientationchange', function(){ setTimeout(applyLayout, 120); setTimeout(applyLayout, 400); });
if (typeof ResizeObserver !== 'undefined'){
  try {
    var _ro = new ResizeObserver(function(){ applyLayout(); });
    var _sw = document.getElementById('stageWrap');
    if (_sw) _ro.observe(_sw);
  } catch (e){}
}
applyLayout();

/* ============================================================
   3. STORAGE (localStorage — write only when a value changes)
   ============================================================ */
var LS_SCORE = 'otg_gng_high_score';
var LS_TIME = 'otg_gng_best_time_ms';
var LS_CLEARS = 'otg_gng_clears';

function lsGet(k){
  try { var v = localStorage.getItem(k); return v == null ? null : v; } catch (e) { return null; }
}
function lsSet(k, v){
  try { localStorage.setItem(k, String(v)); } catch (e) {}
}
var records = (function(){
  var s = parseInt(lsGet(LS_SCORE), 10); if (isNaN(s) || s < 0) s = 0;
  var t = parseInt(lsGet(LS_TIME), 10); if (isNaN(t) || t <= 0) t = null;
  var c = parseInt(lsGet(LS_CLEARS), 10); if (isNaN(c) || c < 0) c = 0;
  return { score: s, time: t, clears: c };
})();

/* ============================================================
   4. AUDIO (AudioContext checked, unlocked on first gesture)
   ============================================================ */
var AudioSys = (function(){
  var AC = window.AudioContext || window.webkitAudioContext;
  var ac = null, master = null, bgmGain = null;
  var muted = false;
  var bgmNext = 0, bgmStep = 0;
  var STEP_DUR = 60 / 136 / 4;
  var ROOTS = [45, 45, 41, 43, 45, 38, 40, 45]; // Am Am F G Am Dm E Am
  var BASS_OFF = [0, 0, 7, 0, 0, 7, 0, 12];
  var ARP_OFF = [0, 7, 12, 7, 0, 12, 7, 12, 0, 7, 12, 7, 0, 12, 7, 12];
  var LEAD = [
    [76,0,69,0, 72,0,76,0, 74,0,72,0, 71,0,69,0],
    [72,0,69,0, 67,0,69,0, 72,0,74,0, 76,0,0,0],
    [77,0,69,0, 72,0,77,0, 76,0,74,0, 72,0,69,0],
    [74,0,67,0, 71,0,74,0, 76,0,74,0, 71,0,67,0],
    [81,0,76,0, 72,0,69,0, 72,0,76,0, 81,0,0,0],
    [77,0,74,0, 69,0,74,0, 77,0,76,0, 74,0,69,0],
    [76,0,74,0, 71,0,68,0, 64,0,68,0, 71,0,74,0],
    [76,0,72,0, 69,0,0,0, 69,0,72,0, 76,0,81,0]
  ];
  function N(m){ return 440 * Math.pow(2, (m - 69) / 12); }

  function unlock(){
    if (!AC) return;
    try {
      if (!ac){
        ac = new AC();
        master = ac.createGain(); master.gain.value = muted ? 0 : 0.5; master.connect(ac.destination);
        bgmGain = ac.createGain(); bgmGain.gain.value = 0.17; bgmGain.connect(master);
      }
      if (ac.state === 'suspended') ac.resume();
    } catch (e) { ac = null; }
  }
  function tone(o){
    if (!ac || muted) return;
    try {
      var t0 = ac.currentTime + (o.t || 0);
      var osc = ac.createOscillator(), g = ac.createGain();
      osc.type = o.type || 'square';
      osc.frequency.setValueAtTime(o.f, t0);
      if (o.f2) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f2), t0 + o.d);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.001, o.v || 0.2), t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.d);
      osc.connect(g); g.connect(o.bgm ? bgmGain : master);
      osc.start(t0); osc.stop(t0 + o.d + 0.03);
    } catch (e) {}
  }
  function noise(o){
    if (!ac || muted) return;
    try {
      var t0 = ac.currentTime + (o.t || 0), d = o.d || 0.1;
      var len = Math.max(1, Math.floor(ac.sampleRate * d));
      var buf = ac.createBuffer(1, len, ac.sampleRate), data = buf.getChannelData(0);
      for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      var src = ac.createBufferSource(); src.buffer = buf;
      var fl = ac.createBiquadFilter(); fl.type = o.ft || 'lowpass';
      fl.frequency.setValueAtTime(o.f || 1000, t0);
      if (o.f2) fl.frequency.exponentialRampToValueAtTime(Math.max(30, o.f2), t0 + d);
      fl.Q.value = o.q || 0.8;
      var g = ac.createGain(); g.gain.setValueAtTime(Math.max(0.001, o.v || 0.2), t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
      src.connect(fl); fl.connect(g); g.connect(o.bgm ? bgmGain : master);
      src.start(t0); src.stop(t0 + d + 0.03);
    } catch (e) {}
  }
  function scheduleStep(step, t){
    var bar = Math.floor(step / 16) % 8, s = step % 16;
    var root = ROOTS[bar];
    // bass (8ths)
    if (s % 2 === 0){ tone({ type:'triangle', f:N(root + BASS_OFF[s/2]), d:0.13, v:0.24, t:t - ac.currentTime, bgm:true }); }
    // arp (16ths, quiet)
    tone({ type:'square', f:N(root + 24 + ARP_OFF[s]), d:0.055, v:0.035, t:t - ac.currentTime, bgm:true });
    // lead
    var m = LEAD[bar][s];
    if (m > 0){
      tone({ type:'square', f:N(m), d:0.16, v:0.085, t:t - ac.currentTime, bgm:true });
      tone({ type:'square', f:N(m), d:0.10, v:0.028, t:t - ac.currentTime + 0.13, bgm:true });
    }
    // percussion
    if (s === 4 || s === 12){ noise({ d:0.07, v:0.09, ft:'bandpass', f:1800, q:0.9, t:t - ac.currentTime, bgm:true }); }
    if (s % 4 === 2){ noise({ d:0.03, v:0.045, ft:'highpass', f:6000, t:t - ac.currentTime, bgm:true }); }
  }
  function bgmUpdate(stateStr){
    if (!ac || muted) return;
    var on = (stateStr === 'title' || stateStr === 'intro' || stateStr === 'play' || stateStr === 'clear');
    if (!on){ bgmNext = 0; return; }
    if (bgmNext < ac.currentTime) bgmNext = ac.currentTime + 0.06;
    var guard = 0;
    while (bgmNext < ac.currentTime + 0.16 && guard++ < 8){
      scheduleStep(bgmStep, bgmNext);
      bgmStep = (bgmStep + 1) % (16 * 8);
      bgmNext += STEP_DUR;
    }
  }
  var sfx = {
    jump: function(){ tone({type:'square', f:300, f2:640, d:0.09, v:0.18}); },
    peg: function(){ noise({d:0.06, v:0.14, ft:'highpass', f:1600}); tone({type:'square', f:760, f2:420, d:0.07, v:0.12}); },
    hammer: function(){ noise({d:0.16, v:0.16, ft:'lowpass', f:1200, f2:300}); tone({type:'triangle', f:200, f2:90, d:0.16, v:0.22}); },
    torch: function(){ noise({d:0.08, v:0.07, ft:'bandpass', f:900 + Math.random()*500, q:0.7}); },
    hit: function(){ tone({type:'square', f:240, f2:120, d:0.06, v:0.14}); noise({d:0.04, v:0.1, f:2400, ft:'highpass'}); },
    kill: function(){ tone({type:'square', f:520, f2:90, d:0.18, v:0.18}); noise({d:0.12, v:0.16, f:1400, f2:200}); },
    armorBreak: function(){ tone({type:'sawtooth', f:420, f2:70, d:0.42, v:0.26}); noise({d:0.3, v:0.22, f:1600, f2:200}); tone({type:'square', f:880, f2:220, d:0.2, v:0.12, t:0.02}); },
    death: function(){ tone({type:'square', f:340, f2:60, d:0.5, v:0.22}); noise({d:0.3, v:0.14, f:900, f2:120}); },
    pickup: function(){ tone({type:'square', f:660, d:0.07, v:0.14}); tone({type:'square', f:880, d:0.07, v:0.14, t:0.07}); tone({type:'square', f:1320, d:0.1, v:0.14, t:0.14}); },
    powerup: function(){ var seq=[523,659,784,1047]; for(var i=0;i<seq.length;i++) tone({type:'square', f:seq[i], d:0.1, v:0.15, t:i*0.07}); tone({type:'triangle', f:261, d:0.3, v:0.16}); },
    swap: function(){ tone({type:'square', f:880, f2:1100, d:0.05, v:0.1}); },
    crate: function(){ noise({d:0.1, v:0.16, f:900, f2:200, ft:'bandpass'}); tone({type:'square', f:180, f2:90, d:0.08, v:0.14}); },
    gustWarn: function(){ noise({d:0.5, v:0.1, ft:'bandpass', f:500, f2:1400, q:2}); },
    gust: function(){ noise({d:1.0, v:0.2, ft:'bandpass', f:400, f2:1600, q:1.6}); noise({d:0.8, v:0.1, ft:'highpass', f:1800, t:0.1}); },
    fire: function(){ noise({d:0.25, v:0.16, ft:'bandpass', f:700, f2:1600, q:1}); tone({type:'sawtooth', f:220, f2:110, d:0.2, v:0.12}); },
    boltWarn: function(){ tone({type:'sawtooth', f:120, f2:480, d:0.5, v:0.1}); },
    thunder: function(){ noise({d:0.55, v:0.4, ft:'lowpass', f:2600, f2:120}); tone({type:'sine', f:90, f2:34, d:0.5, v:0.4}); },
    bossHit: function(){ tone({type:'square', f:170, f2:110, d:0.06, v:0.14}); noise({d:0.05, v:0.12, f:3000, ft:'highpass'}); },
    bossExplode: function(){ noise({d:0.45, v:0.34, f:1400, f2:80, ft:'lowpass'}); tone({type:'sine', f:110, f2:32, d:0.45, v:0.36}); },
    blade: function(){ noise({d:0.16, v:0.11, ft:'highpass', f:2600, f2:900, q:1.1}); tone({type:'triangle', f:1400, f2:520, d:0.12, v:0.1}); },
    toss: function(){ noise({d:0.18, v:0.12, ft:'bandpass', f:500, f2:1300, q:1.3}); tone({type:'triangle', f:180, f2:320, d:0.14, v:0.1}); },
    thud: function(){ noise({d:0.14, v:0.18, ft:'lowpass', f:700, f2:120}); tone({type:'sine', f:120, f2:48, d:0.14, v:0.22}); },
    roar: function(){ tone({type:'sawtooth', f:150, f2:60, d:0.55, v:0.24}); tone({type:'square', f:75, f2:40, d:0.5, v:0.16}); noise({d:0.4, v:0.16, ft:'lowpass', f:900, f2:180, t:0.05}); },
    suck: function(){ noise({d:0.9, v:0.18, ft:'bandpass', f:1500, f2:280, q:2.2}); tone({type:'triangle', f:380, f2:120, d:0.7, v:0.1}); },
    fanWarn: function(){ noise({d:0.40, v:0.10, ft:'bandpass', f:650, f2:2300, q:1.6}); tone({type:'triangle', f:170, f2:430, d:0.36, v:0.10}); },
    tornado: function(){ noise({d:0.5, v:0.17, ft:'bandpass', f:1200, f2:280, q:1.8}); tone({type:'triangle', f:310, f2:120, d:0.4, v:0.13}); },
    tentWarn: function(){ tone({type:'square', f:220, f2:330, d:0.16, v:0.12}); tone({type:'square', f:220, f2:330, d:0.12, v:0.10, t:0.16}); },
    rageBolt: function(){ noise({d:0.4, v:0.3, ft:'lowpass', f:3200, f2:140}); tone({type:'sawtooth', f:220, f2:60, d:0.3, v:0.12}); },
    fanfare: function(){ var seq=[72,76,79,84,79,84,88,91]; for(var i=0;i<seq.length;i++) tone({type:'square', f:N(seq[i]), d:0.14, v:0.16, t:i*0.11}); tone({type:'triangle', f:220, d:0.9, v:0.16}); },
    gameover: function(){ var seq=[57,53,50,45]; for(var i=0;i<seq.length;i++) tone({type:'triangle', f:N(seq[i]), d:0.26, v:0.22, t:i*0.24}); }
  };
  return {
    unlock: unlock, sfx: sfx, bgmUpdate: bgmUpdate,
    toggleMute: function(){ muted = !muted; if (master) master.gain.value = muted ? 0 : 0.5; return muted; },
    isMuted: function(){ return muted; }
  };
})();
var sfx = AudioSys.sfx;

/* ============================================================
   5. ASSETS
   ============================================================ */
var IMG = {};
var IMG_LIST = ['hero_idle','hero_run','hero_jump','hero_throw','thermal_shock','thermal_panic','thermal_throw','hero_crouch_armor','hero_crouch_thermal',
  'tornado','mosquito','crow','boss_wind_p1','boss_wind_p2','peg','peg_1x','flame_0','flame_1','flame_2','flame_s1','hammer','hammer_1x',
  'crate','armor','armor_1x','ember','leaf'];
var imgLoaded = 0;
for (var ii = 0; ii < IMG_LIST.length; ii++){
  (function(n){
    var im = new Image();
    im.onload = function(){ imgLoaded++; };
    im.onerror = function(){ imgLoaded++; };
    im.src = 'assets/game/' + n + '.png';
    im.__n = n;
    IMG[n] = im;
  })(IMG_LIST[ii]);
}

/* prerender buffers */
var SKY = { canvas: null };
var MOON = { canvas: null };
var GROUND = { canvas: null };
var UG = { canvas: null };             // v6: 지하 지층 타일(480×64) — 흙 타일 아래 60px를 채운다
var FC = document.createElement('canvas'); FC.width = 140; FC.height = 140;
var FX = FC.getContext('2d');
FX.imageSmoothingEnabled = false;

/* v5: 하늘 프리렌더 — 밴드 8색을 화면 맨 위부터 지평선(설계 y 176)까지 균등 배치.
   가로 모드(viewOY=0)는 기존 22px 밴드와 완전히 동일하고, 세로 모드에선 확장된 위쪽 하늘까지
   같은 팔레트의 그라데이션·디더링이 이어진다. */
function buildSky(){
  if (!SKY.canvas) SKY.canvas = document.createElement('canvas');
  var c = SKY.canvas;
  if (c.width !== VW || c.height !== VH){ c.width = VW; c.height = VH; }
  var g = c.getContext('2d');
  g.clearRect(0, 0, VW, VH);
  var bands = ['#060a16','#081022','#0b152c','#0e1b38','#112246','#142955','#173163','#1a396d'];
  var horizon = viewOY + 176;
  var bh = horizon / bands.length;
  for (var i = 0; i < bands.length; i++){
    var y0 = Math.round(i * bh), y1 = Math.round((i + 1) * bh);
    g.fillStyle = bands[i]; g.fillRect(0, y0, VW, y1 - y0);
    if (i < bands.length - 1){
      g.fillStyle = bands[i + 1];
      for (var y = y1 - 6; y < y1; y += 2){
        for (var x = ((y >> 1) & 1) * 2; x < VW; x += 4) g.fillRect(x, y, 2, 2);
      }
    }
  }
  g.fillStyle = bands[bands.length - 1]; g.fillRect(0, Math.round(horizon), VW, VH - Math.round(horizon) + 1);
}
function buildPrerenders(){
  // ---- sky ----
  buildSky();

  // ---- moon ----
  var mc = document.createElement('canvas'); mc.width = 96; mc.height = 96; var mg = mc.getContext('2d');
  var cx = 48, cy = 48, R = 22;
  var craters = [[-7,-6,5],[6,-2,4],[2,8,4],[-8,7,3],[11,-9,2]];
  for (var yy = -46; yy < 46; yy += 2){
    for (var xx = -46; xx < 46; xx += 2){
      var d = Math.sqrt(xx * xx + yy * yy + (xx % 2));
      var col = null;
      if (d <= R){
        var crater = false;
        for (var k = 0; k < craters.length; k++){ if (Math.hypot(xx - craters[k][0], yy - craters[k][1]) < craters[k][2]){ crater = true; break; } }
        col = crater ? '#d8cd92' : (d > R - 3 ? '#e4dba0' : '#f5eebd');
      } else if (d <= R + 3){
        if ((xx + yy) % 4 === 0) col = '#9aa086';
      } else if (d <= R + 11){
        if ((xx + yy) % 4 === 0) col = '#3f5a74';
      } else if (d <= R + 19){
        if ((xx + yy) % 4 === 0) col = '#263f62';
      } else if (d <= R + 26){
        if ((xx + yy) % 4 === 0) col = '#1a3053';
      }
      if (col){ mg.fillStyle = col; mg.fillRect(cx + xx, cy + yy, 2, 2); }
    }
  }
  MOON.canvas = mc;

  // ---- ground tile (480 x 32) ----
  var tc = document.createElement('canvas'); tc.width = 480; tc.height = 32; var tg = tc.getContext('2d');
  tg.fillStyle = '#271e15'; tg.fillRect(0, 0, 480, 32);
  for (var gy = 0; gy < 32; gy += 2){
    for (var gx = 0; gx < 480; gx += 2){
      var h = hash(gx * 0.137 + gy * 0.311 + 7.7);
      if (gy < 4){
        tg.fillStyle = h < 0.22 ? '#2e5c30' : (h < 0.52 ? '#224426' : (h < 0.8 ? '#18321f' : '#3d7438'));
        tg.fillRect(gx, gy, 2, 2);
      } else if (gy < 8){
        tg.fillStyle = h < 0.3 ? '#1d3a20' : (h < 0.55 ? '#3a2c1c' : '#2a2016');
        tg.fillRect(gx, gy, 2, 2);
      } else if (gy < 26){
        if (h < 0.13){ tg.fillStyle = '#3a2c1c'; tg.fillRect(gx, gy, 2, 2); }
        else if (h < 0.22){ tg.fillStyle = '#19130d'; tg.fillRect(gx, gy, 2, 2); }
        else if (h > 0.95){ tg.fillStyle = '#4c3d2c'; tg.fillRect(gx, gy, 2, 2); }
      } else {
        if (h < 0.35){ tg.fillStyle = '#17110b'; tg.fillRect(gx, gy, 2, 2); }
      }
    }
  }
  GROUND.canvas = tc;
  buildUnderground();
}

/* v6: 지하 지층 프리렌더(480×64). 흙 타일 아래(GROUND_Y+32)부터 캔버스 맨 아래까지 깔리는 60px 지층 —
   땅 타일과 같은 480px 주기라 카메라 cam.x에 1:1로 함께 스크롤된다.
   · 윗층(0~26px): 짙은 황토·갈색 흙(#352115~#24150d) + 2px 그리드 픽셀 자갈·돌멩이
   · 경계(26~34px): 8px 블록마다 각지게 층 지는 암반 윗면(빛 받은 흙빛 면 → 그늘진 틈)
   · 아래층(34~58px): 더 어두운 현무암(#21150f~#160f0c) + 2px/4px 각진 도트 바위 실루엣·균열
   · 맨 아래 2px: 컨트롤러 영역과 분리하는 은은한 그림자(#0d0a09) */
function buildUnderground(){
  var c = document.createElement('canvas'); c.width = 480; c.height = 64;
  var g = c.getContext('2d');
  var H = 60;
  // ---- 1) 황토 흙층 ----
  g.fillStyle = '#2c1a10'; g.fillRect(0, 0, 480, 40);
  for (var y = 0; y < 40; y += 2){
    for (var x = 0; x < 480; x += 2){
      var h = hash(x * 0.113 + y * 0.317 + 41.3);
      if (h < 0.10) g.fillStyle = '#24150d';
      else if (h < 0.19) g.fillStyle = '#352115';
      else if (h > 0.965) g.fillStyle = '#3e2919';
      else continue;
      g.fillRect(x, y, 2, 2);
    }
  }
  g.fillStyle = 'rgba(14,9,6,0.42)'; g.fillRect(0, 0, 480, 2);      // 땅 타일과 맞닿는 윗 2px 이음매 정리

  // ---- 2) 흙 속 자갈·돌멩이 (2px 그리드 · 8px 정렬 → 타일 이음매 안전) ----
  for (var i = 0; i < 26; i++){
    var bx = Math.floor(hash(i * 7.13 + 1.9) * 59) * 8;
    var by = 5 + Math.floor(hash(i * 3.71 + 5.2) * 7) * 2;            // 5..17px
    var kind = hash(i * 9.4 + 2.2);
    var pw = kind < 0.34 ? 4 : (kind < 0.74 ? 6 : 8);
    var ph = kind < 0.50 ? 4 : 6;
    g.fillStyle = '#150e09'; g.fillRect(bx + 1, by + ph, pw, 2);       // 아래 그림자
    g.fillStyle = '#3f2818'; g.fillRect(bx, by + 2, pw, ph - 2);       // 몸체
    g.fillStyle = '#5c3c26'; g.fillRect(bx + 1, by, pw - 2, 2);        // 윗면
    g.fillStyle = '#7a5334'; g.fillRect(bx + 2, by, Math.max(2, pw - 6), 1);   // 하이라이트 도트
    g.fillStyle = '#22150d'; g.fillRect(bx, by + ph - 1, pw, 1);       // 밑면 어두운 면
  }

  // ---- 3) 암반 경계 — 8px 블록마다 26~34px 깊이의 각진 층리 ----
  var edges = [];
  for (var eb = 0; eb < 60; eb++){
    var ev = 29 + Math.round(Math.sin(eb * 0.42 + 1.1) * 3) + (hash(eb * 1.37 + 3.3) < 0.5 ? 0 : 2);
    edges.push(clamp(ev, 26, 34));
  }
  for (var eb2 = 0; eb2 < 60; eb2++){
    var ex = eb2 * 8, e = edges[eb2];
    g.fillStyle = '#1c120e'; g.fillRect(ex, e, 8, 64 - e);            // 현무암 바탕
    g.fillStyle = '#3a271a'; g.fillRect(ex, e, 8, 2);                 // 암반 윗면(빛 받은 흙빛)
    g.fillStyle = '#120c09'; g.fillRect(ex, e + 2, 8, 2);             // 그 아래 그늘진 틈
  }
  // 현무암 결(2px 셀)
  for (var y2 = 24; y2 < 58; y2 += 2){
    for (var x2 = 0; x2 < 480; x2 += 2){
      if (y2 < edges[x2 >> 3] + 3) continue;
      var h2 = hash(x2 * 0.131 + y2 * 0.293 + 77.7);
      if (h2 < 0.10) g.fillStyle = '#241710';
      else if (h2 < 0.19) g.fillStyle = '#150e0b';
      else if (h2 > 0.97) g.fillStyle = '#2a1c15';
      else continue;
      g.fillRect(x2, y2, 2, 2);
    }
  }

  // ---- 4) 간헐적인 각진 도트 바위 실루엣 (계단형 · 8/12/16px) ----
  for (var r = 0; r < 8; r++){
    var rx = Math.floor(hash(r * 5.71 + 9.3) * 118) * 4;
    var rw = 8 + Math.floor(hash(r * 2.93 + 4.4) * 3) * 4;            // 8/12/16
    var rh = 4 + Math.floor(hash(r * 6.17 + 1.2) * 3) * 2;            // 4/6/8
    if (rx + rw > 480) rx = 480 - rw;
    var ry = 36 + Math.floor(hash(r * 8.41 + 6.6) * ((54 - rh - 36) / 2 + 1)) * 2;
    if (ry < edges[rx >> 3] + 4) ry = edges[rx >> 3] + 4;
    var rows = rh / 2;
    for (var ri = 0; ri < rows; ri++){                                 // ri=0 바닥 → 위로 계단처럼 좁아짐
      var inset = Math.min(rw / 2 - 2, ri * 2);
      var rw2 = rw - inset * 2;
      var ry2 = ry + rh - 2 - ri * 2;
      if (ri === rows - 1){ g.fillStyle = '#4a3425'; g.fillRect(rx + inset, ry2, rw2, 2); g.fillStyle = '#6b4a31'; g.fillRect(rx + inset + 1, ry2, rw2 - 2, 1); }
      else if (ri === 0){ g.fillStyle = '#100b08'; g.fillRect(rx, ry2, rw, 2); g.fillRect(rx + 4, ry2 + 2, rw - 8, 1); }
      else { g.fillStyle = '#30221a'; g.fillRect(rx + inset, ry2, rw2, 2); g.fillStyle = '#44301f'; g.fillRect(rx + inset, ry2, rw2, 1); }
    }
  }
  // 2px/4px 각진 도트 (암반 속 밝은·어두운 자갈)
  for (var d2 = 0; d2 < 34; d2++){
    var dx2 = Math.floor(hash(d2 * 3.31 + 8.8) * 238) * 2;
    var dy2 = 36 + Math.floor(hash(d2 * 6.63 + 2.4) * 10) * 2;
    g.fillStyle = hash(d2 * 9.1 + 0.7) < 0.55 ? '#2c1e16' : '#0f0a08';
    g.fillRect(dx2, dy2, 2, 2);
    if (hash(d2 * 4.4 + 1.1) < 0.4) g.fillRect(dx2 + 2, dy2, 2, 2);
  }
  // 균열 (2px 폭 지그재그)
  for (var k2 = 0; k2 < 9; k2++){
    var cx2 = Math.floor(hash(k2 * 4.13 + 2.7) * 118) * 4 + 2;
    var cy2 = 36 + Math.floor(hash(k2 * 7.77 + 5.1) * 7) * 2;
    var cl = 3 + Math.floor(hash(k2 * 1.7 + 0.4) * 3);
    g.fillStyle = '#0f0a08';
    for (var s2 = 0; s2 < cl; s2++) g.fillRect(cx2 + ((s2 & 1) ? 2 : 0), cy2 + s2 * 2, 2, 2);
  }

  // ---- 5) 맨 아래 컨트롤러 경계 — 은은한 2px 그림자 ----
  g.fillStyle = '#17100c'; g.fillRect(0, 56, 480, 2);
  g.fillStyle = '#0d0a09'; g.fillRect(0, 58, 480, 6);
  UG.canvas = c;
}

/* ============================================================
   6. WORLD DATA
   ============================================================ */
var PLATFORMS = [
  { x: 430, y: 204, w: 64 }, { x: 748, y: 196, w: 56 }, { x: 1020, y: 200, w: 70 },
  { x: 1260, y: 188, w: 52 }, { x: 1550, y: 196, w: 64 }, { x: 1830, y: 184, w: 60 },
  { x: 2060, y: 196, w: 56 }, { x: 2340, y: 188, w: 64 }, { x: 2540, y: 200, w: 56 },
  { x: 2720, y: 192, w: 52 }
];
var CRATE_DEFS = [
  { x: 560, item: 'TORCH' }, { x: 1100, item: 'ARMOR' }, { x: 1700, item: 'HAMMER' },
  { x: 2280, item: 'ARMOR' }, { x: 2660, item: 'ARMOR' }
];
var SPAWNS = [
  { x: 450, type: 'tornado' },
  { x: 640, type: 'tornado' },
  { x: 760, type: 'mosquito', y: 150 },
  { x: 900, type: 'tornado' },
  { x: 960, type: 'crow', y: 70 },
  { x: 1120, type: 'mosquito', y: 140 },
  { x: 1240, type: 'tornado' },
  { x: 1380, type: 'tornado' },
  { x: 1460, type: 'crow', y: 62 },
  { x: 1560, type: 'mosquito', y: 132 },
  { x: 1780, type: 'tornado' },
  { x: 1900, type: 'mosquito', y: 150 },
  { x: 2020, type: 'crow', y: 70 },
  { x: 2150, type: 'tornado' },
  { x: 2240, type: 'tornado' },
  { x: 2330, type: 'mosquito', y: 122 },
  { x: 2470, type: 'crow', y: 62 },
  { x: 2570, type: 'mosquito', y: 148 },
  { x: 2690, type: 'tornado' },
  { x: 2760, type: 'crow', y: 80 }
];
var TENTS = [
  { x: 150, w: 88, h: 54, a: '#e07a1f', b: '#a85016', d: '#2c1408' },
  { x: 1930, w: 80, h: 50, a: '#8a9a33', b: '#5c6b1f', d: '#1c220c' },
  { x: 2500, w: 84, h: 52, a: '#d9701c', b: '#9c4a14', d: '#2a1206' }
];
var FIRES = [ { x: 262, s: 26 }, { x: 900, s: 22 }, { x: 1760, s: 24 }, { x: 2430, s: 24 }, { x: 3080, s: 20 } ];
var FENCES = [ [30, 118], [636, 724], [1350, 1436], [2160, 2250], [2850, 2930], [3250, 3310] ];
var BOULDERS = [
  { x: 368, w: 56, h: 34 }, { x: 704, w: 70, h: 44 }, { x: 1160, w: 52, h: 30 },
  { x: 1650, w: 64, h: 40 }, { x: 2008, w: 50, h: 28 }, { x: 2236, w: 44, h: 26 },
  { x: 2626, w: 48, h: 26 }, { x: 2798, w: 70, h: 66 }, { x: 3272, w: 76, h: 74 }
];
var PINES_BACK = [0, 38, 78, 112, 760, 798, 836, 872, 1560, 1598, 1636, 1674, 2360, 2398, 2436, 2474, 3100, 3140, 3180];
var PINES_FRONT = [30, 74, 120, 820, 864, 908, 1620, 1664, 1708, 2420, 2464, 2508, 3120, 3164, 3208];

/* ============================================================
   7. GAME STATE
   ============================================================ */
var state = 'title';            // title | intro | play | pause | gameover | clear
var timeF = 0;                  // global frame counter (animations)
var worldT = 0;                 // advances in title/play
var gameFrames = 0;             // frames of active play (for clear time)
var score = 0;
var killCount = 0;
var hitstop = 0;
var shakeT = 0, shakeMag = 0;
var flashA = 0;

var cam = { x: 60 };
var player = null;
var enemies = [];
var projectiles = [];
var particles = [];
var floaters = [];
var crates = [];
var boss = null;
var bossShots = [];
var bossCols = [];
var warningT = 0;
var wind = { mode: 'calm', t: 0, nextIn: 260, extraT: 0 };
var spawnFlags = [];
var clearInfo = null;
var newRecordAtDeath = false;
var overT = 0;                  // frames since gameover/clear screen shown
var rainDrops = [];
var fireEmberAcc = 0;
var windDebris = [];             // 강풍에 날아가는 텐트·소나무
var pineUpB = [], pineUpF = [];  // 뽑혀 나간 소나무 인덱스별 숨김 카운트다운
var gustPrev = false, gustFrame = 0;
var introT = 0;                  // 오프닝 컷씬 경과 프레임
var introFlags = { launched: false, popped: false };
var bossDebris = [];             // 보스가 던지는 텐트·소나무 (피격 판정 있음)
var INTRO_T = { SHAKE: 54, LAUNCH: 90, POP: 138, END: 180 };
var BOSS_AX = 95;                // v4: 좌우 반전 보스 스프라이트 몸통 중심 x (147 - 52)
var BOSS_HP = 80;                // v4: 묵직한 보스전 (분노 경계 50% = HP 40)
var crowdPrevDir = 0, crowdFrame = 0;   // v4: 강풍에 날아가는 캠퍼·강아지 스폰 타이머
var TENT_COLS = [
  ['#e07a1f', '#a85016', '#2c1408'], ['#8a9a33', '#5c6b1f', '#1c220c'],
  ['#d9432a', '#9c2a18', '#2a0c06'], ['#3d7fbf', '#255a8f', '#0c1c30'],
  ['#d9a41c', '#a07412', '#2a1a04'], ['#7b5ea8', '#553f79', '#1a1028']
];

function makePlayer(){
  return {
    x: 46, y: GROUND_Y, w: 14, h: 28, vx: 0, vy: 0, facing: 1, onGround: true, coyote: 0,
    ducking: false, armor: 1, iframe: 0, hurtT: 0, dead: false, deathT: 0, deadVx: 0, deadVy: 0, deadX: 0, deadY: 0,
    weapon: 'PEG', weapons: ['PEG'], cool: 0, attackAnim: 0, torchCd: 0, torchAnim: 0, dropT: 0,
    crouch: false, braceShown: false, introShock: 0
  };
}

var TITLE_CAM = 20;
function resetWorld(){
  score = 0; killCount = 0; hitstop = 0; shakeT = 0; flashA = 0; warningT = 0;
  gameFrames = 0;
  player = makePlayer();
  enemies = []; projectiles = []; particles = []; floaters = [];
  crates = CRATE_DEFS.map(function(c){ return { x: c.x, item: c.item, opened: false }; });
  boss = null; bossShots = []; bossCols = []; bossDebris = [];
  introT = 0; introFlags = { launched: false, popped: false };
  wind = { mode: 'calm', t: 0, nextIn: 250, extraT: 0 };
  windDebris = []; gustPrev = false; gustFrame = 0; crowdPrevDir = 0; crowdFrame = 0;
  pineUpB = PINES_BACK.map(function(){ return 0; }); pineUpF = PINES_FRONT.map(function(){ return 0; });
  for (var ti = 0; ti < TENTS.length; ti++){ TENTS[ti].away = false; TENTS[ti].respawnT = 0; }
  spawnFlags = SPAWNS.map(function(){ return false; });
  cam.x = 0;
  clearInfo = null; newRecordAtDeath = false; overT = 0;
}
for (var ri = 0; ri < 70; ri++){
  rainDrops.push({ x: hash(ri * 3.7 + 0.3) * (VW + 90), y: hash(ri * 9.1 + 1.7) * VH, len: 6 + Math.floor(hash(ri * 1.3) * 6), sp: 4.2 + hash(ri * 5.7) * 3.2 });
}

resetWorld();
cam.x = TITLE_CAM;

/* ============================================================
   8. INPUT
   ============================================================ */
var input = { left: false, right: false, down: false, jump: false, atk: false,
  jumpPress: false, swapPress: false, atkPress: false, jumpBuf: 0 };

function setState(s){
  state = s;
  document.body.setAttribute('data-state', s);
  if (elems.btnPause) elems.btnPause.textContent = (s === 'pause') ? '▶' : 'II';
  syncActionBar();
}
function syncActionBar(){
  var p = elems.btnPrimary, s = elems.btnSecondary, h = document.getElementById('actionHint');
  if (h) h.style.display = (state === 'title') ? '' : 'none';
  if (state === 'title'){ p.textContent = '▶ START'; s.style.display = 'none'; }
  else if (state === 'pause'){ p.textContent = '▶ 계속하기'; s.style.display = ''; s.textContent = '타이틀로'; }
  else if (state === 'gameover'){ p.textContent = '↻ RETRY'; s.style.display = ''; s.textContent = '타이틀로'; }
  else if (state === 'clear'){ p.textContent = '↻ 다시 도전'; s.style.display = ''; s.textContent = '타이틀로'; }
}

function firstGesture(){
  AudioSys.unlock();
}
window.addEventListener('pointerdown', firstGesture, { passive: true });
window.addEventListener('keydown', firstGesture, { passive: true });

function startGame(){
  resetWorld();
  setState('play');
  if (elems.btnPause) elems.btnPause.textContent = 'II';
}
/* ---- 오프닝 컷씬: 텐트 안에서 자다가 돌풍에 텐트가 날아가는 3초 (타이틀 START 에서만) ---- */
function startIntro(){
  resetWorld();
  introT = 0;
  introFlags = { launched: false, popped: false };
  setState('intro');
  if (elems.btnPause) elems.btnPause.textContent = 'II';
}
function finishIntro(skipped){
  if (state !== 'intro') return;
  var tn = TENTS[0];
  if (!skipped && !introFlags.launched && tn){ tn.away = true; tn.respawnT = 0; }
  if (player){
    player.x = tn ? tn.x : 150; player.y = GROUND_Y; player.vx = 0; player.vy = 0; player.onGround = true;
    player.crouch = false; player.ducking = false; player.h = 28; player.introShock = 0; player.facing = 1;
  }
  cam.x = 0;
  wind.mode = 'calm'; wind.t = 0; wind.nextIn = 250; wind.extraT = 0;
  input.left = input.right = input.down = input.jump = input.atk = false;
  input.jumpPress = false; input.atkPress = false; input.swapPress = false; input.jumpBuf = 0;
  setState('play');
  if (elems.btnPause) elems.btnPause.textContent = 'II';
}
function skipIntro(){ finishIntro(true); }
function goTitle(){
  resetWorld();
  cam.x = TITLE_CAM;
  setState('title');
}
function requestPause(){
  if (state === 'play'){ setState('pause'); }
  else if (state === 'pause'){ setState('play'); }
}
function primaryAction(){
  if (state === 'title'){ startIntro(); }
  else if (state === 'intro'){ skipIntro(); }
  else if (state === 'gameover' || state === 'clear'){ startGame(); }
  else if (state === 'pause'){ setState('play'); }
}
function secondaryAction(){
  if (state === 'pause' || state === 'gameover' || state === 'clear'){ goTitle(); }
}

/* keyboard */
var KEYMAP = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowDown: 'down', KeyS: 'down',
  KeyZ: 'jump', Space: 'jump', ArrowUp: 'jump', KeyW: 'jump',
  KeyX: 'atk', KeyJ: 'atk', Enter: 'atk',
  KeyC: 'swap', KeyK: 'swap'
};
window.addEventListener('keydown', function(e){
  var code = e.code;
  if (code === 'KeyP' || code === 'Escape'){
    e.preventDefault();
    if (!e.repeat){
      if (state === 'play' || state === 'pause') requestPause();
      else if (state === 'intro') skipIntro();
      else if (state !== 'title') secondaryAction();
    }
    return;
  }
  if (code === 'KeyM'){ if (!e.repeat) toggleSound(); return; }
  if (state === 'title'){
    if ((code === 'Enter' || code === 'Space' || code === 'KeyZ' || code === 'KeyX') && !e.repeat){ e.preventDefault(); startIntro(); }
    return;
  }
  if (state === 'intro'){
    if (!e.repeat){ e.preventDefault(); skipIntro(); }
    return;
  }
  if (state === 'gameover' || state === 'clear'){
    if ((code === 'Enter' || code === 'KeyX' || code === 'KeyZ' || code === 'KeyR') && !e.repeat){ e.preventDefault(); if (overT > 20) startGame(); }
    return;
  }
  if (state === 'pause'){
    if ((code === 'Enter' || code === 'Space' || code === 'KeyZ' || code === 'KeyX') && !e.repeat){ e.preventDefault(); setState('play'); }
    return;
  }
  var act = KEYMAP[code];
  if (!act) return;
  e.preventDefault();
  if (act === 'left') input.left = true;
  else if (act === 'right') input.right = true;
  else if (act === 'down') input.down = true;
  else if (act === 'jump'){ if (!input.jump && !e.repeat){ input.jumpPress = true; } input.jump = true; }
  else if (act === 'atk'){ if (!e.repeat) input.atkPress = true; input.atk = true; }
  else if (act === 'swap'){ if (!e.repeat) input.swapPress = true; }
}, { passive: false });

window.addEventListener('keyup', function(e){
  var act = KEYMAP[e.code];
  if (!act) return;
  if (act === 'left') input.left = false;
  else if (act === 'right') input.right = false;
  else if (act === 'down') input.down = false;
  else if (act === 'jump') input.jump = false;
  else if (act === 'atk') input.atk = false;
});
window.addEventListener('blur', function(){
  input.left = input.right = input.down = input.jump = input.atk = false;
  if (state === 'play') setState('pause');
});
document.addEventListener('visibilitychange', function(){
  if (!document.hidden) return;
  if (state === 'play') setState('pause');
  else if (state === 'intro') skipIntro();
});

/* touch buttons */
var touchBtns = document.querySelectorAll('.tbtn');
Array.prototype.forEach.call(touchBtns, function(btn){
  var act = btn.getAttribute('data-act');
  function down(ev){
    ev.preventDefault();
    AudioSys.unlock();
    try { btn.setPointerCapture(ev.pointerId); } catch (err) {}
    btn.classList.add('on');
    if (state === 'intro'){ skipIntro(); return; }
    if (act === 'left') input.left = true;
    else if (act === 'right') input.right = true;
    else if (act === 'down') input.down = true;
    else if (act === 'jump'){ if (!input.jump) input.jumpPress = true; input.jump = true; }
    else if (act === 'atk'){ input.atkPress = true; input.atk = true; }
    else if (act === 'swap'){ input.swapPress = true; }
  }
  function up(ev){
    if (ev) ev.preventDefault();
    btn.classList.remove('on');
    if (act === 'left') input.left = false;
    else if (act === 'right') input.right = false;
    else if (act === 'down') input.down = false;
    else if (act === 'jump') input.jump = false;
    else if (act === 'atk') input.atk = false;
  }
  btn.addEventListener('pointerdown', down);
  btn.addEventListener('pointerup', up);
  btn.addEventListener('pointercancel', up);
  btn.addEventListener('lostpointercapture', up);
  btn.addEventListener('contextmenu', function(e){ e.preventDefault(); });
});

cv.addEventListener('pointerdown', function(e){
  e.preventDefault();
  AudioSys.unlock();
  if (state === 'title'){ startIntro(); }
  else if (state === 'intro'){ skipIntro(); }
  else if (state === 'pause'){ setState('play'); }
  else if ((state === 'gameover' || state === 'clear') && overT > 20){ startGame(); }
});

elems.btnPrimary.addEventListener('click', function(){ AudioSys.unlock(); primaryAction(); });
elems.btnSecondary.addEventListener('click', function(){ secondaryAction(); });
elems.btnPause.addEventListener('click', function(){ requestPause(); });
elems.btnSound.addEventListener('click', function(){ toggleSound(); });
elems.btnTouch.addEventListener('click', function(){
  document.body.classList.toggle('touchOn');
  elems.btnTouch.classList.toggle('on');
});
function toggleSound(){
  var m = AudioSys.toggleMute();
  elems.btnSound.textContent = m ? '🔇' : '🔊';
}

/* ============================================================
   9. GAMEPLAY — UPDATE
   ============================================================ */
function playerBox(){
  return { x: player.x - 6, y: player.y - player.h, w: 12, h: player.h };
}
function bossHittable(){
  return !!boss && boss.mode !== 'enter' && boss.mode !== 'warning' && boss.mode !== 'dying' && boss.mode !== 'dead';
}
function bossBox(){
  return { x: boss.x - 46, y: GROUND_Y - 114, w: 92, h: 106 };
}
function enemyBox(e){
  if (e.type === 'tornado') return { x: e.x - 8, y: e.y - 28, w: 16, h: 28 };
  if (e.type === 'mosquito') return { x: e.x - 10, y: e.y - 8, w: 20, h: 16 };
  return { x: e.x - 9, y: e.y - 6, w: 18, h: 12 };
}
function shake(mag, t){ shakeMag = Math.max(shakeMag, mag); shakeT = Math.max(shakeT, t); }
function floater(text, x, y, col, font){
  floaters.push({ x: x, y: y, text: text, col: col || '#ffd23f', font: font || 'en', life: 56, max: 56 });
}
function burst(x, y, n, cols, opts){
  opts = opts || {};
  for (var i = 0; i < n; i++){
    particles.push({
      kind: 'spark', x: x + rand(-3, 3), y: y + rand(-3, 3),
      vx: rand(-(opts.sp || 2.2), opts.sp || 2.2), vy: rand(-(opts.up || 2.6), 0.4),
      grav: opts.grav == null ? 0.09 : opts.grav, life: 14 + rand(0, opts.life || 14), max: 30,
      col: cols[Math.floor(Math.random() * cols.length)], size: opts.size || 2
    });
  }
}

function updatePlayer(){
  var p = player;
  if (p.cool > 0) p.cool--;
  if (p.iframe > 0) p.iframe--;
  if (p.hurtT > 0) p.hurtT--;
  if (p.attackAnim > 0) p.attackAnim--;
  if (p.dropT > 0) p.dropT--;
  if (p.torchCd > 0) p.torchCd--;
  if (p.torchAnim > 0) p.torchAnim--;

  if (p.dead){
    p.deathT++;
    p.deadVy += GRAV * 0.8;
    p.deadX += p.deadVx; p.deadY += p.deadVy;
    if (p.deadX < 10){ p.deadX = 10; p.deadVx = 0; }
    if (p.deadY >= GROUND_Y){ p.deadY = GROUND_Y; p.deadVy = 0; p.deadVx *= 0.7; if (Math.abs(p.deadVx) < 0.1) p.deadVx = 0; }
    if (p.deathT >= 86){ triggerGameOver(); }
    return;
  }

  // ---- 앉기(crouch): 지상에서 ▼/↓/S 를 누르면 웅크려 앉음 ----
  var wasCrouch = p.crouch;
  var wantCrouch = input.down && p.onGround;
  if (wantCrouch && !wasCrouch){
    for (var cd = 0; cd < 5; cd++){
      particles.push({ kind:'smoke', x: p.x + rand(-7, 7), y: p.y - 1, vx: rand(-0.7, 0.7), vy: rand(-0.4, -0.08), life: 13, max: 13, size: 3, col: '#9fb0c8' });
    }
  }
  p.crouch = wantCrouch;
  p.ducking = wantCrouch;                 // 기존 이름 호환
  p.h = wantCrouch ? CROUCH_H : 28;

  var wp = windPower();
  var gustOn = wp > 0;

  // horizontal control
  var dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  var move = p.crouch ? 0 : dir;
  if (dir !== 0 && !p.crouch) p.facing = dir;
  if (p.crouch){
    p.vx = 0;                             // 앉아서는 제자리 버티기
    if (input.jumpPress) input.jumpPress = false;
    input.jumpBuf = 0;                    // 앉은 채로는 점프 불가
  }
  // 강풍: 맞바람(오른쪽으로)은 크게 느려지고, 순풍(왼쪽)은 살짝 도움
  var against = gustOn && move > 0;
  var withWind = gustOn && move < 0;
  var maxV = 2.3;
  var accel = p.onGround ? 0.5 : 0.34;
  if (gustOn){
    if (against){
      maxV = 2.3 * clamp(1 / (1 + 1.28 * wp), 0.30, 0.46);   // 지상 역풍 약 44%
      accel *= p.onGround ? 0.55 : 0.40;
    } else if (withWind){
      maxV = 2.3 * (1 + 0.05 * wp);
    }
  }
  if (move !== 0){
    p.vx += move * accel;
    if (p.vx > maxV) p.vx = maxV;
    if (p.vx < -maxV) p.vx = -maxV;
  } else {
    var fr = p.onGround ? 0.44 : 0.08;
    if (p.vx > 0) p.vx = Math.max(0, p.vx - fr);
    else if (p.vx < 0) p.vx = Math.min(0, p.vx + fr);
  }
  // 강풍 밀림: 앉아 있으면(crouch) 전혀 밀리지 않고 그 자리에 버팀!
  if (gustOn && !p.crouch){
    if (!p.onGround){
      p.x -= 0.40 * wp;                   // 점프 중엔 더 크게 밀림(지상 0.30보다 강함)
      p.vx -= 0.04 * wp;
      if (p.vx < -maxV) p.vx = -maxV;
    } else if (move === 0){
      p.x -= 0.30 * wp;                   // 서 있으면 스르르 뒤로 밀림
    } else if (against){
      p.vx -= 0.05 * wp;                  // 맞바람: 한 걸음도 힘겹게
    }
  }
  // 앉아서 강풍 버티기 피드백
  if (p.crouch && gustOn && p.onGround){
    if (!p.braceShown){
      p.braceShown = true;
      floater('버티기!', p.x, p.y - 32, '#7fe7ff', 'kr');
    }
    if ((timeF % 4) === 0){
      var side = Math.random() < 0.5 ? 1 : -1;
      particles.push({ kind:'spark', x: p.x + side * rand(6, 11), y: p.y - rand(1, 5), vx: -side * rand(0.7, 1.7) - 0.9, vy: rand(-0.5, -0.05), grav: -0.005, life: 10 + Math.floor(Math.random() * 6), max: 16, col: Math.random() < 0.5 ? '#cfe9ff' : '#ffffff', size: 1 });
      if ((timeF % 8) === 0) particles.push({ kind:'smoke', x: p.x + rand(-6, 6), y: p.y - 1, vx: -0.6, vy: -0.1, life: 10, max: 10, size: 3, col: '#8fa6c4' });
    }
  } else {
    p.braceShown = false;
  }

  // jump (coyote + buffer + variable height)
  if (input.jumpBuf > 0) input.jumpBuf--;
  if (input.jumpPress){ input.jumpPress = false; input.jumpBuf = 7; }
  if (input.jumpBuf > 0 && !p.crouch && (p.onGround || p.coyote > 0)){
    p.vy = JUMP_V; p.onGround = false; p.coyote = 0; input.jumpBuf = 0;
    sfx.jump();
    for (var i = 0; i < 4; i++){
      particles.push({ kind:'smoke', x: p.x + rand(-6, 6), y: GROUND_Y - 2, vx: rand(-0.5, 0.5), vy: rand(-0.4, -0.1), life: 14, max: 14, size: 3, col: '#b9c8dc' });
    }
  }
  if (!input.jump && p.vy < -3.2) p.vy = -3.2;

  // gravity & vertical move
  p.vy += GRAV;
  if (p.vy > 9) p.vy = 9;
  p.x += p.vx;
  if (p.x < 10){ p.x = 10; p.vx = 0; }
  if (p.x > WORLD_W - 12){ p.x = WORLD_W - 12; p.vx = 0; }
  // v5: 보스전 카메라 고정 시 화면 밖 왼쪽으로 걸어나갈 수 없게 아레나 왼쪽 경계 고정
  if (boss && p.x < cam.x + 16){ p.x = cam.x + 16; if (p.vx < 0) p.vx = 0; }
  var prevY = p.y;
  p.y += p.vy;
  var wasGround = p.onGround;
  var landVy = p.vy;
  p.onGround = false;

  if (p.y >= GROUND_Y){
    p.y = GROUND_Y; if (p.vy > 0) p.vy = 0; p.onGround = true;
  } else if (p.vy >= 0){
    for (var k = 0; k < PLATFORMS.length; k++){
      var pl = PLATFORMS[k];
      if (p.x + 5 > pl.x && p.x - 5 < pl.x + pl.w && prevY <= pl.y + 0.5 && p.y >= pl.y){
        p.y = pl.y; p.vy = 0; p.onGround = true; break;
      }
    }
  }
  if (p.onGround){
    p.coyote = 6;
    if (!wasGround && landVy > 4){
      for (var j = 0; j < 3; j++) particles.push({ kind:'smoke', x: p.x + rand(-5, 5), y: p.y - 1, vx: rand(-0.6, 0.6), vy: rand(-0.3, 0), life: 12, max: 12, size: 3, col: '#b9c8dc' });
    }
  } else {
    p.coyote = Math.max(0, p.coyote - 1);
  }

  // dust while running
  if (p.onGround && Math.abs(p.vx) > 1 && (timeF % 14) === 0 && !p.ducking){
    particles.push({ kind:'smoke', x: p.x - p.facing * 6, y: p.y - 1, vx: -p.facing * 0.3, vy: -0.2, life: 10, max: 10, size: 2, col: '#9fb0c8' });
  }

  // weapons
  if (input.swapPress){ input.swapPress = false; cycleWeapon(); }
  var wantAtk = input.atk || input.atkPress;
  if (wantAtk){
    if (p.weapon === 'TORCH') torchFire();
    else if (p.cool <= 0){ fireWeapon(); }
  } else {
    p.torchCd = 0; p.torchAnim = 0;
  }
  input.atkPress = false;

  // enemy contact
  var pb = playerBox();
  for (var e = 0; e < enemies.length; e++){
    var en = enemies[e];
    if (!en.dead && rectsOverlap(pb, enemyBox(en))){ hurtPlayer(en.x); break; }
  }
  // boss contact
  if (boss && bossHittable() && boss.mode !== 'idle'){ if (rectsOverlap(pb, bossBox())) hurtPlayer(boss.x); }
  else if (boss && boss.mode === 'idle' && rectsOverlap(pb, bossBox())) hurtPlayer(boss.x);
}

function cycleWeapon(){
  if (player.weapons.length < 2) return;
  var idx = player.weapons.indexOf(player.weapon);
  player.weapon = player.weapons[(idx + 1) % player.weapons.length];
  player.cool = 0; player.torchCd = 0;
  sfx.swap();
  floater(player.weapon, player.x, player.y - 44, '#ffd23f', 'en');
}

function fireWeapon(){
  var p = player, f = p.facing;
  var low = p.crouch ? 8 : 0;     // 앉은 자세에선 낮게 발사
  if (p.weapon === 'PEG'){
    p.cool = 16; p.attackAnim = 10;
    projectiles.push({ kind:'peg', x: p.x + f * 10, y: p.y - 19 + low, vx: 5.6 * f, vy: 0, grav: 0, life: 70, dmg: 2, pierce: 0 });
    sfx.peg();
  } else if (p.weapon === 'HAMMER'){
    p.cool = 40; p.attackAnim = 14;
    projectiles.push({ kind:'hammer', x: p.x + f * 10, y: p.y - 22 + low, vx: 3.5 * f, vy: -4.9, grav: 0.26, life: 150, dmg: 4, pierce: 2, rot: 0 });
    sfx.hammer();
  }
}

function torchFire(){
  var p = player, f = p.facing;
  var low = p.crouch ? 8 : 0;     // 앉은 자세에선 낮게 발사
  if (p.torchAnim <= 0){
    p.torchAnim = 2;
    particles.push({ kind:'flame', x: p.x + f * 15 + rand(-2, 2), y: p.y - 20 + low + rand(-5, 4), vx: f * (1.9 + Math.random() * 0.9), vy: rand(-0.3, 0.3), life: 15, max: 15, frame: Math.floor(Math.random() * 3) });
    if (Math.random() < 0.3) particles.push({ kind:'spark', x: p.x + f * 20, y: p.y - 22 + low + rand(-6, 4), vx: f * (1.6 + Math.random()), vy: rand(-0.8, -0.1), grav: 0.0, life: 12, max: 12, col: Math.random() < 0.5 ? '#ffd23f' : '#ff8a2a', size: 2 });
  }
  p.attackAnim = 6;
  if (p.torchCd <= 0){
    p.torchCd = 5;
    var rx = f > 0 ? p.x + 2 : p.x - 56;
    var r = { x: rx, y: p.y - 34 + low, w: 54, h: 36 };
    for (var i = 0; i < enemies.length; i++){
      var e = enemies[i];
      if (!e.dead && e.hitCd <= 0 && rectsOverlap(r, enemyBox(e))) damageEnemy(e, 1);
    }
    if (bossHittable() && boss.hitCd <= 0 && rectsOverlap(r, bossBox())) hitBoss(1);
    // v4: 토치 불길도 회오리를 태운다
    for (var ts = 0; ts < bossShots.length; ts++){
      var tsh = bossShots[ts];
      if (tsh.kind !== 'tornado') continue;
      if (rectsOverlap(r, { x: tsh.x - 14, y: GROUND_Y - tsh.sz, w: 28, h: tsh.sz })){ tsh.hp -= 1; tsh.flash = 6; if (tsh.hp <= 0) tsh.dead = true; }
    }
    if ((timeF % 12) < 5) sfx.torch();
  }
}

function hurtPlayer(srcX){
  var p = player;
  if (p.dead || p.iframe > 0 || state !== 'play') return;
  if (p.armor > 0){
    p.armor = 0; p.iframe = 100; p.hurtT = 44;
    hitstop = 10; shake(8, 20);
    sfx.armorBreak();
    var cols = ['#2979ff', '#1f5fd6', '#4f94ff', '#7cb342', '#a1662f', '#c9d3dc', '#f4f7f0'];
    for (var i = 0; i < 20; i++){
      particles.push({ kind:'debris', x: p.x + rand(-8, 8), y: p.y - 20 + rand(-8, 8), vx: rand(-2.6, 2.6), vy: rand(-4.2, -1.0), rot: rand(0, 6), vr: rand(-0.3, 0.3), life: 70, max: 70, col: cols[Math.floor(Math.random() * cols.length)], size: Math.random() < 0.4 ? 4 : 3 });
    }
    particles.push({ kind:'smoke', x: p.x, y: p.y - 20, vx: 0, vy: -0.4, life: 20, max: 20, size: 12, col: '#dfe8f5' });
    p.vy = -2.4; p.vx = (srcX != null ? Math.sign(p.x - srcX) : -p.facing) * 1.9; p.onGround = false;
    floater('패딩 파괴!', p.x, p.y - 48, '#ffd23f', 'kr');
  } else {
    p.dead = true; p.deathT = 0; p.iframe = 9999;
    p.deadX = p.x; p.deadY = p.y; p.deadVy = -5.4; p.deadVx = (srcX != null ? Math.sign(p.x - srcX) : -p.facing) * 2.4;
    hitstop = 14; shake(10, 28);
    sfx.death();
    burst(p.x, p.y - 20, 12, ['#f4f7f0', '#7fe7ff', '#ffd23f'], { sp: 2.6, up: 3.4 });
  }
}

function triggerGameOver(){
  if (state !== 'play') return;
  var prev = records.score;
  var isNew = score > prev;
  if (isNew){ records.score = score; lsSet(LS_SCORE, score); }
  newRecordAtDeath = isNew;
  overT = 0;
  setState('gameover');
  sfx.gameover();
}

/* ---------- camera / wind / spawn ---------- */
function updateCamera(){
  var target = boss ? CAM_MAX : clamp(player.x - 150, 0, CAM_MAX);
  cam.x += (target - cam.x) * 0.14;
  if (Math.abs(target - cam.x) < 0.4) cam.x = target;
}

function windPower(){
  if (wind.mode === 'gust') return 1;
  if (wind.extraT > 0) return 1.25;
  return 0;
}
function updateWind(){
  if (wind.extraT > 0) wind.extraT--;
  if (boss){ wind.mode = 'calm'; wind.t = 0; wind.nextIn = 380; }
  else if (wind.mode === 'calm'){
    wind.nextIn--;
    if (wind.nextIn <= 0){ wind.mode = 'warn'; wind.t = 68; sfx.gustWarn(); }
  } else if (wind.mode === 'warn'){
    wind.t--;
    if (wind.t <= 0){ wind.mode = 'gust'; wind.t = 156; sfx.gust(); }
  } else if (wind.mode === 'gust'){
    wind.t--;
    if (wind.t <= 0){ wind.mode = 'calm'; wind.nextIn = 280 + Math.floor(Math.random() * 190); }
  }
  if (windPower() > 0 && timeF % 3 === 0){
    particles.push({ kind:'leaf', x: cam.x + VW + 12, y: SKY_TOP + 36 + Math.random() * (GROUND_Y - 42 - SKY_TOP), vx: -(3.4 + Math.random() * 2.0), vy: rand(-0.35, 0.35), life: 220, t: Math.random() * 100, flip: Math.random() < 0.5 });
  }
}

/* ---------- 강풍 소품: 텐트·소나무 날아감 ---------- */
function updateWindProps(){
  var wp = windPower();
  var gustOn = wp > 0;
  var warnOn = wind.mode === 'warn';
  var stormDir = windDirNow();     // v4: 일반 돌풍(-1) + 보스 돌풍/흡입(±1)

  // 뽑힌 나무 숨김 카운트다운
  for (var i = 0; i < pineUpB.length; i++) if (pineUpB[i] > 0) pineUpB[i]--;
  for (var j = 0; j < pineUpF.length; j++) if (pineUpF[j] > 0) pineUpF[j]--;

  // 날아가는 소품 업데이트 (텐트·소나무 + v4 캠퍼·강아지)
  for (var k = windDebris.length - 1; k >= 0; k--){
    var o = windDebris[k];
    o.t++;
    if (o.kind === 'camper' || o.kind === 'dog'){
      // v4: 사람·강아지 — 바람 방향으로 허우적대며 날아간다 (피격 판정 없음, 배경 연출)
      o.x += o.vx; o.y += o.vy;
      if (o.dir > 0){
        // 보스 흡입: 오른쪽(보스)으로 점점 빨라지며 끌려감
        o.vx = Math.min(o.vxMax, o.vx + 0.045);
        o.vy = o.vy * 0.86 + ((o.baseY + Math.sin(o.t * 0.26 + o.ph) * 10) - o.y) * 0.035;
      } else {
        // 일반 돌풍·보스 돌풍: 왼쪽으로 날아가며 바닥 근처에서 통통 튄다
        o.vy += 0.014; if (o.vy > 0.75) o.vy = 0.75;
        o.vx -= 0.008; if (o.vx < -4.4) o.vx = -4.4;
        if (o.y > o.floorY){ o.y = o.floorY; o.vy = -rand(0.35, 0.9); }
      }
      o.rot += o.vr + Math.sin(o.t * 0.21 + o.ph) * 0.012;
      if ((o.t % 6) === 0){
        particles.push({ kind:'spark', x: o.x + rand(-6, 6), y: o.y + rand(-6, 6), vx: o.dir > 0 ? rand(1.5, 3.0) : -rand(1.5, 3.0), vy: rand(-0.4, 0.4), grav: 0, life: 12 + Math.floor(Math.random() * 8), max: 20, col: Math.random() < 0.5 ? '#cfe9ff' : '#ffffff', size: 1 });
      }
      if (o.x < cam.x - 220 || o.x > cam.x + VW + 240 || o.y > GROUND_Y + 70 || o.t > 320){ windDebris.splice(k, 1); }
      continue;
    }
    o.x += o.vx; o.y += o.vy;
    o.vy += 0.016; if (o.vy > 0.9) o.vy = 0.9;
    if (o.kind === 'tent') o.vx -= 0.012;
    if (o.vx < -4.6) o.vx = -4.6;
    o.rot += o.vr + (o.kind === 'tent' ? Math.sin(o.t * 0.18) * 0.004 : 0);
    if (o.x < cam.x - 200 || o.y > GROUND_Y + 70 || o.t > 340){ windDebris.splice(k, 1); }
  }

  // 날아간 텐트: 바람이 멎고 잠시 뒤 다시 세워짐
  for (var t = 0; t < TENTS.length; t++){
    var tn = TENTS[t];
    if (!tn.away) continue;
    if (!gustOn){
      tn.respawnT++;
      if (tn.respawnT > 84){
        tn.away = false; tn.respawnT = 0;
        if (tn.x > cam.x - 60 && tn.x < cam.x + VW + 60){
          for (var q = 0; q < 7; q++) particles.push({ kind:'smoke', x: tn.x + rand(-tn.w * 0.5, tn.w * 0.5), y: GROUND_Y - rand(2, tn.h), vx: rand(-0.6, 0.6), vy: rand(-0.6, -0.1), life: 18, max: 18, size: 4, col: '#b9c8dc' });
          burst(tn.x, GROUND_Y - 4, 6, ['#ffd23f', '#ffffff', '#c98a4a'], { sp: 1.8, up: 1.8, size: 2 });
        }
      }
    }
  }

  // 돌풍 시작: 텐트·소나무 날리기
  if (gustOn && !gustPrev){
    gustPrev = true; gustFrame = 1;
    var launched = 0;
    for (var t2 = 0; t2 < TENTS.length; t2++){
      var tn2 = TENTS[t2];
      if (tn2.away) continue;
      if (tn2.x > cam.x - 40 && tn2.x < cam.x + VW + 70 && (launched === 0 || Math.random() < 0.5)){ launchTent(tn2); launched++; }
    }
    if (launched === 0) spawnFlyingTent(false);
    tryUprootPine();
    if (Math.random() < 0.5) tryUprootPine();
  } else if (gustOn){
    gustPrev = true; gustFrame++;
    if (gustFrame === 44) spawnFlyingTent(true);
    if (gustFrame === 80) tryUprootPine();
    if (gustFrame === 118 && Math.random() < 0.6) spawnFlyingTent(false);
  } else {
    gustPrev = false;
  }

  // v4: 돌풍(일반 19M/S·보스 돌풍/흡입 포함)에 캠퍼·강아지 날리기 — 피격 판정 없는 배경 연출
  if (stormDir !== 0){
    if (stormDir !== crowdPrevDir){
      crowdPrevDir = stormDir; crowdFrame = 1;
      spawnCrowd(stormDir, true);
      spawnCrowd(stormDir, false);
    } else {
      crowdFrame++;
      if (crowdFrame === 24 || crowdFrame === 48 || crowdFrame === 76 || crowdFrame === 100 || crowdFrame === 126) spawnCrowd(stormDir, false);
    }
  } else {
    crowdPrevDir = 0;
  }

  // 돌풍 중 흙·잎 파티클 + 소나무 잎 흩날림
  if (gustOn && (timeF % 4) === 0){
    particles.push({ kind:'debris', x: cam.x + VW + rand(-20, 30), y: GROUND_Y - rand(0, 6), vx: -(2.6 + Math.random() * 2.2), vy: -rand(0.8, 2.2), rot: rand(0, 6), vr: rand(-0.3, 0.3), life: 44, max: 44, col: Math.random() < 0.5 ? '#5a4630' : '#3a2c1c', size: Math.random() < 0.5 ? 3 : 2 });
  }
  if ((warnOn || gustOn) && (timeF % (gustOn ? 5 : 8)) === 0){
    var front = Math.random() < 0.5;
    var plist = front ? PINES_FRONT : PINES_BACK;
    var par = front ? 0.82 : 0.5;
    var idx = Math.floor(Math.random() * plist.length);
    var sx = plist[idx] - cam.x * par;
    if (sx > -10 && sx < VW + 10){
      var hh = (84 + hash(plist[idx] * 0.37) * 52) * (front ? 1.15 : 1.0);
      var topY = (front ? 240 : 234) - hh * 0.82;
      particles.push({ kind:'leaf', x: cam.x + sx + rand(-12, 12), y: topY + rand(-4, 26), vx: -(2.4 + Math.random() * 2.4), vy: rand(-0.5, 0.6), life: 170, t: Math.random() * 100, flip: Math.random() < 0.5 });
    }
  }
}
/* v4: 지금 바람이 부는 방향 — 0 없음 / -1 왼쪽 / +1 오른쪽(보스 흡입) */
function windDirNow(){
  if (windPower() > 0) return -1;
  if (boss && (boss.mode === 'gust_push' || boss.mode === 'gust_pull')){
    var tele = boss.enraged ? GUST_TELE_P2 : GUST_TELE;
    if (boss.modeT > tele && boss.modeT <= tele + GUST_ACTIVE) return boss.mode === 'gust_pull' ? 1 : -1;
  }
  return 0;
}
function spawnCrowd(dir, first){
  var crowd = 0;
  for (var i = 0; i < windDebris.length; i++){ if (windDebris[i].kind === 'camper' || windDebris[i].kind === 'dog') crowd++; }
  if (crowd >= 6) return;
  var isDog = Math.random() < 0.42;
  var style = Math.floor(Math.random() * 3);
  var o;
  if (dir > 0){
    // 보스 흡입: 왼쪽에서 나타나 오른쪽 보스 쪽으로 빨려 들어감
    o = { kind: isDog ? 'dog' : 'camper', style: style, dir: 1,
      x: cam.x - rand(10, 70) - (first ? 0 : rand(0, 120)), y: GROUND_Y - rand(26, 96),
      vx: rand(1.4, 2.1), vy: rand(-0.3, 0.3), vxMax: rand(4.4, 5.6), baseY: 0,
      vr: (Math.random() < 0.5 ? -1 : 1) * rand(0.05, 0.10), rot: rand(-0.3, 0.3), t: 0, ph: rand(0, 6.28) };
    o.baseY = o.y;
  } else {
    o = { kind: isDog ? 'dog' : 'camper', style: style, dir: -1,
      x: cam.x + VW + rand(30, 90) + (first ? 0 : rand(0, 100)), y: GROUND_Y - rand(34, 110),
      vx: -rand(2.6, 3.6), vy: -rand(0.4, 1.2), floorY: GROUND_Y - rand(18, 66),
      vr: (Math.random() < 0.5 ? -1 : 1) * rand(0.07, 0.14), rot: rand(-0.4, 0.4), t: 0, ph: rand(0, 6.28) };
    o.floorY = Math.min(o.floorY, o.y + 30);
  }
  windDebris.push(o);
}
function launchTent(tn){
  tn.away = true; tn.respawnT = 0;
  windDebris.push({ kind:'tent', x: tn.x, y: GROUND_Y - tn.h / 2 - 4, w: tn.w, h: tn.h, a: tn.a, b: tn.b, d: tn.d,
    vx: -rand(2.4, 3.2), vy: -rand(2.4, 3.4), vr: (Math.random() < 0.5 ? -1 : 1) * rand(0.09, 0.17), rot: rand(-0.12, 0.12), t: 0 });
  burst(tn.x - tn.w * 0.3, GROUND_Y - 2, 6, ['#ffe27a', '#ffffff', '#c9b48a'], { sp: 2.6, up: 2.2, size: 2 });
  burst(tn.x + tn.w * 0.3, GROUND_Y - 2, 6, ['#ffe27a', '#ffffff', '#c9b48a'], { sp: 2.6, up: 2.2, size: 2 });
  floater('텐트가 날아간다!', tn.x, GROUND_Y - tn.h - 12, '#ffd23f', 'kr');
}
function propDebrisCount(){
  var n = 0;
  for (var i = 0; i < windDebris.length; i++){ if (windDebris[i].kind !== 'camper' && windDebris[i].kind !== 'dog') n++; }
  return n;
}
function spawnFlyingTent(high){
  if (propDebrisCount() >= 4) return;
  var c = TENT_COLS[Math.floor(Math.random() * TENT_COLS.length)];
  var w = 72 + Math.random() * 16, h = 44 + Math.random() * 10;
  windDebris.push({ kind:'tent', x: cam.x + VW + 50 + rand(0, 30), y: GROUND_Y - rand(10, high ? 92 : 34), w: w, h: h, a: c[0], b: c[1], d: c[2],
    vx: -rand(2.8, 3.8), vy: -rand(1.6, 2.8), vr: (Math.random() < 0.5 ? -1 : 1) * rand(0.08, 0.16), rot: rand(-0.3, 0.3), t: 0 });
  burst(cam.x + VW + 30, GROUND_Y - 8, 6, ['#ffe27a', '#ffffff', '#c98a4a'], { sp: 2.0, up: 2.2, size: 2 });
}
function tryUprootPine(){
  if (propDebrisCount() >= 4) return false;
  var lists = [
    { list: PINES_FRONT, par: 0.82, baseY: 240, hMul: 1.15, a: '#0c2118', b: '#0f2a1e', c: '#1c4630', up: pineUpF },
    { list: PINES_BACK, par: 0.5, baseY: 234, hMul: 1.0, a: '#08150f', b: '#0b1c14', c: '#123024', up: pineUpB }
  ];
  var cands = [];
  for (var L = 0; L < lists.length; L++){
    var o = lists[L];
    for (var i = 0; i < o.list.length; i++){
      if (o.up[i] > 0) continue;
      var sx = o.list[i] - cam.x * o.par;
      if (sx > 40 && sx < VW - 40) cands.push({ i: i, sx: sx, o: o });
    }
  }
  if (!cands.length) return false;
  var pick = cands[Math.floor(Math.random() * cands.length)];
  var h = Math.round((84 + hash(pick.o.list[pick.i] * 0.37) * 52) * pick.o.hMul);
  pick.o.up[pick.i] = 280;
  windDebris.push({ kind:'pine', x: cam.x + pick.sx, y: pick.o.baseY - h * 0.42, h: h, c1: pick.o.a, c2: pick.o.b, c3: pick.o.c,
    vx: -rand(2.0, 3.0), vy: -rand(1.2, 2.2), vr: (Math.random() < 0.5 ? -1 : 1) * rand(0.06, 0.12), rot: rand(-0.12, 0.12), t: 0 });
  burst(cam.x + pick.sx, pick.o.baseY - 2, 10, ['#4a3524', '#2c1f14', '#6b4a2c', '#2e5c30'], { sp: 2.8, up: 2.8, size: 2, grav: 0.12 });
  return true;
}
function drawRootClump(g, x, baseY){
  var b = Math.round(baseY);
  g.fillStyle = '#2c1f14'; g.fillRect(x - 14, b - 1, 28, 5);
  g.fillStyle = '#4a3524'; g.fillRect(x - 11, b + 4, 22, 4);
  g.fillStyle = '#6b4a2c'; g.fillRect(x - 8, b + 8, 5, 3); g.fillRect(x + 4, b + 8, 4, 3);
  g.fillStyle = '#2e5c30'; g.fillRect(x - 14, b - 2, 28, 2);
  g.fillStyle = '#8a6338'; g.fillRect(x - 10, b + 5, 2, 6); g.fillRect(x + 7, b + 6, 2, 5);
}
function drawWindDebris(g){
  for (var i = 0; i < windDebris.length; i++){
    var o = windDebris[i];
    if (o.x < cam.x - 240 || o.x > cam.x + VW + 240) continue;
    g.save();
    g.translate(Math.round(o.x), Math.round(o.y));
    g.rotate(o.rot);
    if (o.kind === 'tent'){
      drawTentShape(g, 0, o.h * 0.5, o.w, o.h, o.a, o.b, o.d, 0, 0.35 + 0.2 * Math.sin(o.t * 0.5));
      g.fillStyle = '#2c2116';
      var fl = Math.round(Math.sin(o.t * 0.7) * 3);
      g.fillRect(Math.round(o.w * 0.5), Math.round(o.h * 0.5) - 2, 10 + fl, 1);
      g.fillRect(-Math.round(o.w * 0.5) - 9, Math.round(o.h * 0.5) - 2, 9, 1);
    } else if (o.kind === 'swirl'){
      // 하늘로 솟는 거대 소용돌이
      var r = o.r || 16;
      for (var si = 0; si < 3; si++){
        var rr = r * (1 - si * 0.26);
        var a0 = o.t * 0.30 + si * 1.3;
        g.fillStyle = si === 0 ? '#58d6ff' : (si === 1 ? '#bff6ff' : '#ffffff');
        for (var k = 0; k < 9; k++){
          var aa = a0 + k * 0.62;
          var f = 1 - k * 0.06;
          g.fillRect(Math.round(Math.cos(aa) * rr * f), Math.round(Math.sin(aa) * rr * 0.55 * f) + si * 3, 3, 2);
        }
      }
    } else if (o.kind === 'camper'){
      if (o.vx < 0) g.scale(-1, 1);
      drawCamperShape(g, o);
    } else if (o.kind === 'dog'){
      if (o.vx < 0) g.scale(-1, 1);
      drawDogShape(g, o);
    } else {
      drawPine(g, 0, o.h * 0.40, o.h, o.c1, o.c2, o.c3, 0);
      drawRootClump(g, 0, o.h * 0.40);
    }
    g.restore();
  }
}

/* v4: 바람에 날아가는 캠퍼(사람)·강아지 8비트 도트 드로잉 — 피격 판정 없는 배경 연출 */
var CAMPER_STYLES = [
  { coat: '#d9432a', coatD: '#9b2a1a', hat: '#f2c230', hatD: '#c4901a', pants: '#2c3448' },
  { coat: '#e0a81e', coatD: '#a47410', hat: '#3a6fb0', hatD: '#27497a', pants: '#2a2f42' },
  { coat: '#4f9a3c', coatD: '#2f6a24', hat: '#d9432a', hatD: '#9b2a1a', pants: '#33302c' }
];
var DOG_STYLES = [
  { fur: '#b07a45', furD: '#7a5128', belly: '#e6c9a0', ear: '#7a5128' },
  { fur: '#e8e2d0', furD: '#b9b09a', belly: '#ffffff', ear: '#c9bfa6' },
  { fur: '#c98f4a', furD: '#8a5a26', belly: '#f3e0c0', ear: '#6b451f', spot: '#6b451f' }
];
function drawCamperShape(g, o){
  var st = CAMPER_STYLES[o.style || 0];
  var t = o.t, ph = o.ph || 0;
  function R(x, y, w, h, col){ g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), w, h); }
  // 다리(허우적) — 좌우 번갈아 펄럭
  var l1 = Math.round(Math.sin(t * 0.55 + ph) * 3), l2 = -l1;
  R(-1, 8, 6, 5, st.pants);
  R(-5, 10 + l1, 3, 5, st.pants); R(-6, 15 + l1, 4, 2, '#6b4a2c');
  R(2, 10 + l2, 3, 5, st.pants); R(1, 15 + l2, 4, 2, '#6b4a2c');
  // 몸통(패딩 점퍼) + 가로 퀼팅
  R(-7, -3, 14, 12, '#1a1622');
  R(-6, -2, 12, 10, st.coat);
  R(-6, 0, 12, 1, st.coatD); R(-6, 3, 12, 1, st.coatD); R(-6, 6, 12, 1, st.coatD);
  // 팔(허우적) — 양팔 번갈아 위로
  var a1 = Math.round(Math.sin(t * 0.6 + ph) * 3), a2 = Math.round(Math.sin(t * 0.6 + ph + 3.14) * 3);
  R(-10, -3 + a1, 3, 7, st.coat); R(-11, -6 + a1, 3, 3, '#f1ae7a');
  R(7, -3 + a2, 3, 7, st.coat); R(8, -6 + a2, 3, 3, '#f1ae7a');
  // 머리 + 비니 모자 + 겁먹은 얼굴
  R(-5, -13, 10, 10, '#1a1622');
  R(-4, -12, 8, 9, '#f1ae7a');
  R(-4, -11, 8, 3, st.hat); R(-5, -8, 10, 1, st.hatD); R(-2, -13, 5, 2, st.hat);
  R(-2, -7, 2, 2, '#1a1622'); R(2, -7, 2, 2, '#1a1622');
  R(-1, -4, 3, 2, '#7a1f1f');
}
function drawDogShape(g, o){
  var st = DOG_STYLES[o.style || 0];
  var t = o.t, ph = o.ph || 0;
  function R(x, y, w, h, col){ g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), w, h); }
  // 꼬리(펄럭) — 뒤쪽(왼쪽)
  var wag = Math.round(Math.sin(t * 0.9 + ph) * 2.2);
  R(-9, -2 + wag, 3, 2, st.fur); R(-11, -4 + wag * 2, 2, 3, st.furD);
  // 다리 네 개(허우적)
  var p1 = Math.round(Math.sin(t * 0.8 + ph) * 2), p2 = Math.round(Math.sin(t * 0.8 + ph + 2.1) * 2);
  R(-6, 3 + p1, 2, 4, st.furD); R(-2, 3 - p1, 2, 4, st.fur); R(2, 3 + p2, 2, 4, st.furD); R(5, 3 - p2, 2, 4, st.fur);
  // 몸통 + 배 + 점박이
  R(-8, -4, 15, 8, st.fur);
  R(-6, 1, 10, 3, st.belly);
  if (st.spot){ R(-4, -3, 3, 3, st.spot); R(2, 0, 2, 2, st.spot); }
  // 머리 + 펄럭이는 귀 + 주둥이 + 눈 + 코 + 목줄
  R(4, -8, 8, 7, st.fur);
  var ear = Math.round(Math.sin(t * 0.75 + ph) * 2);
  R(4, -11 + ear, 3, 4, st.ear);
  R(10, -4, 4, 3, st.belly);
  R(13, -4, 2, 2, '#1a1622');
  R(7, -6, 2, 2, '#ffffff'); R(8, -6, 1, 1, '#1a1622');
  R(3, -2, 2, 1, '#d9432a');
}

function updateSpawns(){
  for (var i = 0; i < SPAWNS.length; i++){
    if (spawnFlags[i]) continue;
    var sp = SPAWNS[i];
    if (sp.x < cam.x + VW + 26 && sp.x > cam.x - 30){
      spawnFlags[i] = true;
      if (enemies.length < 7) spawnEnemy(sp);
    }
  }
}
function spawnEnemy(sp){
  if (sp.type === 'tornado'){
    enemies.push({ type:'tornado', x: sp.x, y: GROUND_Y, w: 16, h: 26, vx: -0.6, vy: 0, hp: 3, maxhp: 3, t: hash(sp.x) * 100, flash: 0, hitCd: 0, score: 150, onGround: true, dead: false });
  } else if (sp.type === 'mosquito'){
    enemies.push({ type:'mosquito', x: cam.x + VW + 30, y: sp.y, baseY: sp.y, w: 20, h: 14, vx: -0.9, vy: 0, hp: 2, maxhp: 2, t: Math.random() * 60, flash: 0, hitCd: 0, score: 150, dead: false });
  } else {
    enemies.push({ type:'crow', x: cam.x + VW + 30, y: sp.y, baseY: sp.y, w: 18, h: 12, vx: -1.6, vy: 0, hp: 2, maxhp: 2, t: 0, flash: 0, hitCd: 0, score: 200, mode: 'glide', modeT: 0, dead: false, angle: 0 });
  }
}

function updateEnemies(){
  for (var i = enemies.length - 1; i >= 0; i--){
    var e = enemies[i];
    if (e.dead){ enemies.splice(i, 1); continue; }
    e.t++;
    if (e.flash > 0) e.flash--;
    if (e.hitCd > 0) e.hitCd--;

    if (e.type === 'tornado'){
      var d = Math.sign(player.x - e.x) || 1;
      if (e.onGround){ e.vx = d * (0.85 + Math.random() * 0.25); e.vy = -3.6; e.onGround = false; }
      e.vy += 0.30; e.x += e.vx; e.y += e.vy;
      if (e.y >= GROUND_Y){
        e.y = GROUND_Y; e.onGround = true; e.vy = 0;
        particles.push({ kind:'smoke', x: e.x + rand(-5, 5), y: GROUND_Y - 2, vx: rand(-0.4, 0.4), vy: -0.2, life: 10, max: 10, size: 3, col: '#6f8aa8' });
      }
    } else if (e.type === 'mosquito'){
      var tx = player.x - 26 * Math.cos(e.t * 0.03) ;
      e.x += clamp((tx - e.x) * 0.03, -1.05, 1.05);
      var ty = clamp(player.y - 36, 88, GROUND_Y - 46);
      e.baseY += (ty - e.baseY) * 0.02;
      e.y = e.baseY + Math.sin(e.t * 0.13) * 16;
    } else {
      // crow
      if (e.mode === 'glide'){
        e.x += e.vx; e.y = e.baseY + Math.sin(e.t * 0.08) * 6; e.angle = 0;
        if (e.t > 60 && e.x < player.x + 110 && e.x > player.x - 10){
          var dx = player.x - e.x, dy = (player.y - 18) - e.y;
          var len = Math.sqrt(dx * dx + dy * dy) || 1;
          e.vx = dx / len * 2.7; e.vy = dy / len * 2.7 + 0.4;
          e.angle = Math.atan2(e.vy, e.vx);
          e.mode = 'dive'; e.modeT = 0;
        }
      } else if (e.mode === 'dive'){
        e.modeT++; e.x += e.vx; e.y += e.vy; e.vy += 0.02;
        if (e.modeT > 52 || e.y > GROUND_Y - 18 || e.x < player.x - 70){
          e.mode = 'rise'; e.modeT = 0; e.vy = -2.3; e.vx = -0.7;
        }
      } else {
        e.modeT++; e.x += e.vx; e.y += e.vy; e.vy *= 0.985;
        if (e.y < e.baseY || e.modeT > 80){
          e.mode = 'glide'; e.baseY = Math.min(e.baseY, 70); e.vx = -1.6; e.vy = 0; e.t = 30; e.angle = 0;
        }
      }
    }
    if (e.x < cam.x - 80 || e.x > cam.x + VW + 220){ enemies.splice(i, 1); }
  }
}

function damageEnemy(e, dmg){
  if (e.dead) return;
  e.hp -= dmg; e.flash = 8; e.hitCd = 10;
  if (e.hp <= 0){
    e.dead = true;
    score += e.score; killCount++;
    floater('+' + e.score, e.x, e.y - (e.type === 'tornado' ? 34 : 16), '#ffd23f', 'en');
    sfx.kill();
    burst(e.x, e.y - 12, 12, ['#ffd23f', '#ff9f1c', '#ffffff', '#7fe7ff'], { sp: 2.2, up: 2.4, size: 2 });
    particles.push({ kind:'smoke', x: e.x, y: e.y - 12, vx: 0, vy: -0.3, life: 22, max: 22, size: 8, col: '#9fb6d0' });
  } else {
    sfx.hit();
  }
}

/* ---------- projectiles ---------- */
function updateProjectiles(){
  for (var i = projectiles.length - 1; i >= 0; i--){
    var p = projectiles[i];
    p.x += p.vx; p.y += p.vy;
    if (p.grav) p.vy += p.grav;
    p.life--;
    if (p.kind === 'hammer') p.rot += 0.24 * (p.vx > 0 ? 1 : -1);
    if (p.life <= 0 || p.x < cam.x - 30 || p.x > cam.x + VW + 30 || p.y > GROUND_Y + 4){
      if (p.kind === 'hammer' && p.y > GROUND_Y - 4){ burst(p.x, GROUND_Y - 2, 5, ['#c9d3dc', '#8a97a8', '#ffffff'], { sp: 1.6, up: 1.4, size: 2 }); }
      projectiles.splice(i, 1); continue;
    }
    var box = { x: p.x - 6, y: p.y - 3, w: 12, h: 6 };
    var dead = false;
    for (var e = 0; e < enemies.length; e++){
      var en = enemies[e];
      if (en.dead) continue;
      if (rectsOverlap(box, enemyBox(en))){
        damageEnemy(en, p.dmg);
        burst(p.x, p.y, 5, ['#ffffff', '#ffd23f', '#7fe7ff'], { sp: 1.8, up: 1.6, size: 2 });
        if (p.kind === 'hammer'){ p.pierce--; if (p.pierce <= 0) dead = true; } else dead = true;
        break;
      }
    }
    // v4: 팩·해머를 회오리에 쏘면 부서지거나, 해머는 튕겨 밀어낸다
    if (!dead && bossShots.length){
      for (var ts = bossShots.length - 1; ts >= 0; ts--){
        var tsh = bossShots[ts];
        if (tsh.kind !== 'tornado') continue;
        if (rectsOverlap(box, { x: tsh.x - 14, y: GROUND_Y - tsh.sz, w: 28, h: tsh.sz })){
          tsh.hp -= (p.kind === 'hammer' ? 2 : p.dmg); tsh.flash = 8;
          burst(p.x, p.y, 8, ['#bff6ff', '#ffffff', '#58d6ff'], { sp: 2.2, up: 1.8, size: 2 });
          if (p.kind === 'hammer'){ tsh.vx = Math.abs(tsh.vx) * 1.6; }   // 해머: 튕겨 오른쪽으로 밀어낸다
          else tsh.vx *= 0.6;                                             // 팩: 회오리를 붙잡아 느리게
          if (tsh.hp <= 0){ tsh.dead = true; floater('회오리 격파!', tsh.x, GROUND_Y - tsh.sz - 8, '#ffd23f', 'kr'); score += 50; sfx.kill(); }
          else sfx.hit();
          dead = true;                                                    // 투사체는 회오리에 맞고 소모
          break;
        }
      }
    }
    if (!dead && bossHittable() && rectsOverlap(box, bossBox())){
      hitBoss(p.dmg);
      burst(p.x, p.y, 6, ['#ffffff', '#ffd23f', '#ff8a2a'], { sp: 2.0, up: 1.8, size: 2 });
      if (p.kind === 'hammer'){ p.pierce--; if (p.pierce <= 0) dead = true; } else dead = true;
    }
    if (dead) projectiles.splice(i, 1);
  }
}

/* ---------- crates ---------- */
function crateBox(c){ return { x: c.x - 13, y: GROUND_Y - 26, w: 26, h: 26 }; }
function updateCrates(){
  var pb = playerBox();
  for (var i = 0; i < crates.length; i++){
    var c = crates[i];
    if (c.opened) continue;
    if (!player.dead && rectsOverlap(pb, crateBox(c))) openCrate(c);
  }
}
function openCrate(c){
  c.opened = true;
  sfx.crate();
  var wood = ['#a1662f', '#6b4226', '#c98a4a', '#4a2e17'];
  for (var i = 0; i < 10; i++){
    particles.push({ kind:'debris', x: c.x + rand(-10, 10), y: GROUND_Y - 14 + rand(-10, 10), vx: rand(-2.4, 2.4), vy: rand(-4, -1.2), rot: rand(0, 6), vr: rand(-0.3, 0.3), life: 46, max: 46, col: wood[Math.floor(Math.random() * wood.length)], size: Math.random() < 0.5 ? 4 : 3 });
  }
  burst(c.x, GROUND_Y - 16, 10, ['#ffd23f', '#fff3b0', '#7fe7ff'], { sp: 2.0, up: 2.4, size: 2 });
  if (c.item === 'TORCH' || c.item === 'HAMMER'){
    var nm = c.item === 'TORCH' ? '토치' : '해머';
    if (player.weapons.indexOf(c.item) < 0){
      player.weapons.push(c.item); player.weapon = c.item; player.cool = 0;
      floater(nm + ' 획득!', c.x, GROUND_Y - 46, '#ffd23f', 'kr');
      sfx.powerup();
    } else { score += 300; floater('+300', c.x, GROUND_Y - 46, '#ffd23f', 'en'); sfx.pickup(); }
  } else {
    if (player.armor === 0 && !player.dead){
      player.armor = 1; player.iframe = Math.max(player.iframe, 80); player.hurtT = 0;
      floater('패딩 회복!', c.x, GROUND_Y - 46, '#7fe7ff', 'kr');
      sfx.powerup();
    } else { score += 300; floater('+300', c.x, GROUND_Y - 46, '#ffd23f', 'en'); sfx.pickup(); }
  }
}

/* ---------- 오프닝 컷씬 (intro) ---------- */
function updateIntro(){
  introT++;
  worldT++;
  if (shakeT > 0) shakeT--;
  if (flashA > 0) flashA = Math.max(0, flashA - 0.04);
  if (introT === INTRO_T.SHAKE){
    // 0.9초: 갑자기 돌풍 — HUD 19M/S 경고, 텐트가 미친 듯이 흔들리기 시작
    wind.mode = 'gust'; wind.t = 118; wind.nextIn = 99999; wind.extraT = 0;
    sfx.gust(); shake(6, 24);
  }
  updateWind();
  updateIntroProps();
  updateParticles();
  updateRain();
  ambientUpdate();
}
function updateIntroProps(){
  var tn = TENTS[0];
  // 0.0~0.9초: 텐트 안 랜턴 불빛 + Zzz
  if (introT < INTRO_T.SHAKE && (introT % 18) === 8){
    floaters.push({ x: tn.x + 12 + rand(-12, 12), y: GROUND_Y - tn.h - 4, text: 'Zzz', col: '#cfe2ff', font: 'en', life: 44, max: 44 });
  }
  // 0.9~1.5초: 텐트 흔들림 — 팩이 뽑히는 스파크·흙먼지
  if (introT >= INTRO_T.SHAKE && introT < INTRO_T.LAUNCH){
    if ((introT % 3) === 0){
      var side = ((introT % 6) === 0) ? -1 : 1;
      particles.push({ kind:'spark', x: tn.x + side * rand(tn.w * 0.45, tn.w * 0.62), y: GROUND_Y - rand(1, 5), vx: side * rand(0.6, 1.8), vy: -rand(0.6, 1.8), grav: 0.08, life: 12 + Math.floor(Math.random() * 8), max: 20, col: Math.random() < 0.5 ? '#ffe27a' : '#ffffff', size: 2 });
      particles.push({ kind:'debris', x: tn.x + side * tn.w * 0.55, y: GROUND_Y - 2, vx: side * rand(0.5, 1.4), vy: -rand(1.0, 2.0), rot: rand(0, 6), vr: rand(-0.3, 0.3), life: 30, max: 30, col: Math.random() < 0.5 ? '#6b4a2c' : '#3a2c1c', size: 2 });
    }
    if ((introT % 12) === 0) sfx.hit();
  }
  // 1.5초: 주황 텐트가 빙글빙글 돌며 왼쪽 위 하늘로 날아간다
  if (introT === INTRO_T.LAUNCH && !introFlags.launched){
    introFlags.launched = true;
    tn.away = true; tn.respawnT = -480;     // 오프닝에서 날아간 텐트는 한참 뒤에 다시 세워짐
    windDebris.push({ kind:'tent', x: tn.x, y: GROUND_Y - tn.h / 2 - 6, w: tn.w, h: tn.h, a: tn.a, b: tn.b, d: tn.d,
      vx: -3.3, vy: -3.6, vr: 0.21, rot: -0.05, t: 0 });
    burst(tn.x - tn.w * 0.3, GROUND_Y - 2, 8, ['#ffe27a', '#ffffff', '#c9b48a'], { sp: 3.0, up: 2.6, size: 2 });
    burst(tn.x + tn.w * 0.3, GROUND_Y - 2, 8, ['#ffe27a', '#ffffff', '#c9b48a'], { sp: 3.0, up: 2.6, size: 2 });
    sfx.gust(); shake(8, 26);
  }
  // 날아가는 텐트 (intro 전용 물리)
  for (var k = windDebris.length - 1; k >= 0; k--){
    var o = windDebris[k];
    o.t++; o.x += o.vx; o.y += o.vy;
    o.vy += 0.016; if (o.vy > 0.9) o.vy = 0.9;
    o.vx -= 0.012; if (o.vx < -4.6) o.vx = -4.6;
    o.rot += o.vr + Math.sin(o.t * 0.18) * 0.006;
    if (o.x < -260 || o.y > GROUND_Y + 70 || o.t > 340) windDebris.splice(k, 1);
  }
  // 2.3초: 놀란 주인공 펄쩍 튀어나오기
  if (introT === INTRO_T.POP && !introFlags.popped){
    introFlags.popped = true;
    player.x = tn.x; player.y = GROUND_Y; player.vx = 0; player.vy = -6.6; player.onGround = false; player.facing = 1;
    player.introShock = 40;
    sfx.jump();
    floater('내 텐트!!', player.x + 48, GROUND_Y - 62, '#ffd23f', 'kr');
    for (var s = 0; s < 8; s++) particles.push({ kind:'smoke', x: player.x + rand(-9, 9), y: GROUND_Y - 2, vx: rand(-1.0, 1.0), vy: rand(-0.5, -0.1), life: 16, max: 16, size: 4, col: '#b9c8dc' });
  }
  // 튀어나온 뒤: 점프 물리만 (입력·바람 밀림 없음)
  if (introFlags.popped && player){
    if (!player.onGround){
      player.vy += GRAV; player.y += player.vy;
      if (player.y >= GROUND_Y){
        player.y = GROUND_Y; player.vy = 0; player.onGround = true; player.introShock = 0;
        for (var j = 0; j < 6; j++) particles.push({ kind:'smoke', x: player.x + rand(-8, 8), y: GROUND_Y - 1, vx: rand(-0.8, 0.8), vy: rand(-0.4, 0), life: 14, max: 14, size: 3, col: '#b9c8dc' });
      }
    }
  }
  if (introT >= INTRO_T.END){ finishIntro(false); }
}

/* ---------- boss: 1스테이지 최종보스 「바람의 괴물」 (v4: HP 80 · 낙뢰 제거 · 부채 회오리/텐트 투척/강력 흡입/돌풍) ---------- */
function triggerBoss(){
  if (boss) return;
  boss = { x: CAM_MAX + VW + 80, baseX: CAM_MAX + VW - 136, y: 0, hp: BOSS_HP, maxhp: BOSS_HP, flash: 0, hitCd: 0, t: 0,
    mode: 'enter', modeT: 0, patIdx: -1, dead: false, expAcc: 0, enraged: false, gustBrace: false, tossCount: 0, swirlAcc: 0,
    idleDur: 28, torCount: 0, torSecond: false };
  wind.mode = 'calm'; wind.t = 0; wind.extraT = 0;
  bossDebris = [];
  sfx.gustWarn();
}
function hitBoss(dmg){
  if (!bossHittable() || !boss) return;
  boss.hp -= dmg; boss.flash = 8; boss.hitCd = 10;
  sfx.bossHit();
  if (boss.hp <= 0){
    boss.hp = 0; boss.mode = 'dying'; boss.modeT = 0; boss.expAcc = 0; boss.swirlAcc = 0;
    bossShots = []; bossDebris = [];
    score += 5000; killCount++;
    floater('+5000', boss.x, GROUND_Y - 140, '#ffd23f', 'en');
    hitstop = 16; shake(12, 40); flashA = 0.5;
    sfx.bossExplode();
    return;
  }
  // 분노 2페이즈: HP ≤ 40 (50%)
  if (!boss.enraged && boss.hp <= BOSS_RAGE_HP){ enterRage(); }
}
function enterRage(){
  var b = boss;
  b.enraged = true; b.mode = 'rage'; b.modeT = 0; b.patIdx = -1; b.gustBrace = false;
  bossShots = []; bossDebris = [];
  hitstop = 18; shake(12, 36); flashA = 0.62;
  floater('분노!', b.x - 10, GROUND_Y - 152, '#ff5d5d', 'kr');
  sfx.roar(); sfx.gust();
  // 분노 폭발: 보라 바람 파동 (낙뢰 없음 — 순수 바람의 괴물)
  for (var i = 0; i < 30; i++){
    var a = (i / 30) * 6.283;
    particles.push({ kind:'spark', x: b.x + Math.cos(a) * 30, y: GROUND_Y - 70 + Math.sin(a) * 30, vx: Math.cos(a) * rand(2.4, 4.2), vy: Math.sin(a) * rand(2.0, 3.6), grav: 0, life: 24 + Math.floor(Math.random() * 10), max: 34, col: (i % 3 === 0) ? '#ffffff' : ((i % 3 === 1) ? '#c9a8ff' : '#9b5bff'), size: 2 });
  }
  for (var q = 0; q < 10; q++){
    particles.push({ kind:'smoke', x: b.x + rand(-40, 30), y: GROUND_Y - rand(10, 110), vx: rand(-1.4, 1.4), vy: rand(-0.8, 0.2), life: 26, max: 26, size: 8, col: '#8a6bd6' });
  }
}
function easeIO(k){ return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; }

var BOSS_P1_SEQ = ['fan_tornado', 'tent_barrage', 'gust_pull', 'fan_tornado', 'gust_push', 'tent_barrage'];
var BOSS_P2_SEQ = ['fan_tornado', 'gust_pull', 'tent_barrage', 'fan_tornado', 'gust_push', 'tent_barrage'];
var GUST_TELE = 54, GUST_TELE_P2 = 44, GUST_ACTIVE = 116;
var FAN_WIND = 34, FAN_GAP = 22, FAN_GAP_P2 = 16;
var TOSS_WIND = 30, TOSS_GAP = 22, TOSS_GAP_P2 = 15;
var RAGE_SPEED = 1.25;
var BOSS_RAGE_HP = 40;

function gustTeleNow(){
  if (!boss) return GUST_TELE;
  return boss.enraged ? GUST_TELE_P2 : GUST_TELE;
}

function startBossPattern(name){
  var b = boss;
  b.modeT = 0; b.gustBrace = false;
  if (name === 'gust_push' || name === 'gust_pull'){
    b.mode = name;
    sfx.gustWarn();
    if (name === 'gust_push') floater('<< 30M/S 돌풍!', b.x - 34, GROUND_Y - 126, '#ff8a5c', 'kr');
    else floater('흡입 >>!', b.x - 34, GROUND_Y - 126, '#7fe7ff', 'kr');
  } else if (name === 'fan_tornado'){
    b.mode = 'fan_tornado'; b.torCount = 0; b.torSecond = Math.random() < 0.6;
    sfx.fanWarn();
    floater('부채 회오리!', b.x - 34, GROUND_Y - 126, '#7fe7ff', 'kr');
  } else if (name === 'tent_barrage'){
    b.mode = 'tent_barrage'; b.tossCount = 0;
    sfx.tentWarn();
    floater('텐트 투척!', b.x - 34, GROUND_Y - 126, '#ffd23f', 'kr');
  }
}
function spawnFanTornado(enraged, idx){
  var b = boss;
  var sz = enraged ? 62 : 48;
  var sp = enraged ? 2.9 : 2.35;
  var ox = b.x - 92 - idx * 10;                 // 반전된 부채(왼쪽) 앞에서 회오리가 만들어진다
  bossShots.push({ kind:'tornado', x: ox, y: GROUND_Y, vx: -sp, vy: 0, sz: sz, hp: enraged ? 4 : 3, maxhp: enraged ? 4 : 3, t: 0, dead: false, flash: 0, ph: Math.random() * 6.28 });
  burst(ox, GROUND_Y - 36, 14, ['#bff6ff', '#ffffff', '#58d6ff'], { sp: 2.4, up: 1.9, size: 2 });
  for (var q = 0; q < 4; q++) particles.push({ kind:'smoke', x: ox + rand(-10, 10), y: GROUND_Y - rand(1, 5), vx: -rand(0.6, 1.6), vy: -rand(0.2, 0.5), life: 18, max: 18, size: 4, col: '#9fb0c8' });
  shake(4, 12);
  sfx.tornado();
}
function tossTentBarrage(idx, forceLane, forceTx){
  var b = boss;
  var high = forceLane ? (forceLane === 'high') : ((idx % 2) === 1);
  var c = TENT_COLS[Math.floor(Math.random() * TENT_COLS.length)];
  var x0 = b.x - 46, y0 = GROUND_Y - 100;
  var w = 40, h = 28;
  var tx = forceTx != null ? forceTx : clamp((player ? player.x : cam.x + 120) + rand(-24, 24), cam.x + 30, b.x - 84);
  if (high){
    // 머리 높이로 낮게 나는 텐트 — 서 있으면 맞고, 앉으면(머리 움켜쥐고) 지나간다
    var T = b.enraged ? 52 : 64;
    var vx = (tx - x0) / T;
    bossDebris.push({ kind:'tent', lane:'high', x: x0, y: y0, vx: vx, vy: 0, w: w, h: h, a: c[0], b: c[1], d: c[2], rot: rand(-0.2, 0.2), vr: rand(0.05, 0.10), t: 0, bounced: false, hitDone: false, grav: 0 });
  } else {
    // 바닥으로 낮게 포물선 — 점프로 넘고, 떨어지면 데굴데굴 굴러간다
    var T2 = b.enraged ? 46 : 58;
    var gy = GROUND_Y - 12, g = 0.16;
    var vy0 = (gy - y0 - 0.5 * g * T2 * T2) / T2;
    var vx2 = (tx - x0) / T2;
    bossDebris.push({ kind:'tent', lane:'low', x: x0, y: y0, vx: vx2, vy: vy0, w: w, h: h, a: c[0], b: c[1], d: c[2], rot: rand(-0.15, 0.15), vr: rand(0.05, 0.11), t: 0, bounced: false, hitDone: false, grav: g });
  }
  sfx.toss();
  burst(x0, y0, 8, ['#cfe9ff', '#ffffff', '#8fa6c4'], { sp: 2.0, up: 1.8, size: 2 });
}
function updateBossDebris(){
  var pb = playerBox();
  for (var i = bossDebris.length - 1; i >= 0; i--){
    var o = bossDebris[i];
    o.t++;
    if (o.lane === 'high'){
      // 살짝 높게 나는 텐트: 내려와서 머리 높이로 직진 (앉으면 통과, 서 있으면 피격)
      o.x += o.vx; o.rot += o.vr;
      var kk = clamp(o.t / 28, 0, 1);
      var by = GROUND_Y - 34 + Math.sin(o.t * 0.24) * 2;
      o.y = (GROUND_Y - 100) + (by - (GROUND_Y - 100)) * kk;
      if ((o.t % 6) === 0) particles.push({ kind:'spark', x: o.x + rand(-8, 8), y: o.y + rand(-8, 8), vx: rand(-2.2, -1.0), vy: rand(-0.4, 0.4), grav: 0, life: 14, max: 14, col: Math.random() < 0.5 ? '#cfe9ff' : '#ffffff', size: 1 });
      if (!o.hitDone && player && !player.dead && rectsOverlap({ x: o.x - 15, y: o.y - 11, w: 30, h: 22 }, pb)){
        o.hitDone = true; hurtPlayer(o.x);
      }
      if (o.x < cam.x - 70 || o.t > 240) bossDebris.splice(i, 1);
      continue;
    }
    o.vy += o.grav; o.x += o.vx; o.y += o.vy; o.rot += o.vr;
    var gy = GROUND_Y - (o.kind === 'tent' ? 8 : 6);
    if (o.y >= gy){
      o.y = gy;
      if (!o.bounced){
        o.bounced = true; o.vy = -Math.abs(o.vy) * 0.34; o.vx *= 0.6; o.vr *= 0.5;
        sfx.thud(); shake(3, 8);
        burst(o.x, GROUND_Y - 2, 8, ['#c9b48a', '#8fa6c4', '#ffffff'], { sp: 2.0, up: 1.6, size: 2 });
        for (var q = 0; q < 4; q++) particles.push({ kind:'smoke', x: o.x + rand(-10, 10), y: GROUND_Y - 2, vx: rand(-0.8, 0.8), vy: rand(-0.4, -0.1), life: 16, max: 16, size: 4, col: '#9fb0c8' });
      } else {
        // 한 번 튀고 나서 바닥을 데굴데굴 굴러간다
        o.vy = Math.abs(o.vy) > 0.8 ? -Math.abs(o.vy) * 0.3 : 0;
        o.vx *= 0.972;
        if (Math.abs(o.vx) < 0.3 || o.t > 190){
          burst(o.x, o.y - 4, 10, ['#c9b48a', '#8fa6c4', '#e07a1f', '#ffffff'], { sp: 2.2, up: 2.0, size: 2 });
          bossDebris.splice(i, 1); continue;
        }
      }
    }
    if (!o.hitDone && player && !player.dead){
      var hw = o.kind === 'tent' ? 16 : 8, hh = o.kind === 'tent' ? 11 : 18;
      if (rectsOverlap({ x: o.x - hw, y: o.y - hh, w: hw * 2, h: hh * 2 }, pb)){
        o.hitDone = true;
        hurtPlayer(o.x);
      }
    }
    if (o.x < cam.x - 60 || o.t > 220){ bossDebris.splice(i, 1); }
  }
}

function updateBoss(){
  if (!boss) return;
  var b = boss;
  b.t++;
  if (b.flash > 0) b.flash--;
  if (b.hitCd > 0) b.hitCd--;
  var enraged = b.enraged;

  if (b.mode === 'enter'){
    b.modeT++;
    var k = Math.min(1, b.modeT / 62);
    b.x = b.baseX + (1 - easeIO(k)) * 190;
    if (k >= 1){ b.x = b.baseX; b.mode = 'warning'; b.modeT = 0; warningT = 112; }
  } else if (b.mode === 'warning'){
    b.modeT++;
    warningT = Math.max(0, 112 - b.modeT);
    if (b.modeT >= 112){ b.mode = 'idle'; b.modeT = 0; b.patIdx = -1; b.idleDur = 28; }   // WARNING 끝 → 0.47초 뒤 곧바로 첫 공격(부채 회오리)
  } else if (b.mode === 'idle'){
    b.modeT++;
    if (b.modeT >= b.idleDur){
      var seq = enraged ? BOSS_P2_SEQ : BOSS_P1_SEQ;
      b.patIdx = (b.patIdx + 1) % seq.length;
      startBossPattern(seq[b.patIdx]);
    }
  } else if (b.mode === 'gust_push' || b.mode === 'gust_pull'){
    b.modeT++;
    var push = (b.mode === 'gust_push');
    var tele = enraged ? GUST_TELE_P2 : GUST_TELE;
    if (b.modeT === tele){
      if (push) sfx.gust(); else sfx.suck();
      shake(5, 20);
    }
    if (b.modeT > tele && b.modeT <= tele + GUST_ACTIVE && player && !player.dead){
      if (player.crouch && player.onGround){
        if (!b.gustBrace){ b.gustBrace = true; floater('버티기!', Math.max(cam.x + 40, player.x), player.y - 32, '#7fe7ff', 'kr'); }
        if ((timeF % 4) === 0){
          var side = Math.random() < 0.5 ? 1 : -1;
          particles.push({ kind:'spark', x: player.x + side * rand(6, 11), y: player.y - rand(1, 5), vx: (push ? -1 : 1) * rand(0.7, 1.7) + (push ? -0.9 : 0.9), vy: rand(-0.5, -0.05), grav: -0.005, life: 10 + Math.floor(Math.random() * 6), max: 16, col: Math.random() < 0.5 ? '#cfe9ff' : '#ffffff', size: 1 });
          if ((timeF % 8) === 0) particles.push({ kind:'smoke', x: player.x + rand(-6, 6), y: player.y - 1, vx: push ? -0.6 : 0.6, vy: -0.1, life: 10, max: 10, size: 3, col: '#8fa6c4' });
        }
      } else {
        // 서 있거나 점프 중이면 강하게 밀리거나(돌풍) 보스 쪽으로 빨려 들어간다(흡입 +1.6px/f) — 앉으면 완전 고정(delta 0)
        var kPow = enraged ? RAGE_SPEED : 1.0;
        var mag = (push ? 1.0 : 1.6) * kPow * (player.onGround ? 1 : 1.35);
        if (push) player.x = Math.max(cam.x + 22, player.x - mag);
        else player.x = Math.min(WORLD_W - 12, player.x + mag);
      }
    }
    if (b.modeT > tele && (timeF % 2) === 0){
      if (push){
        particles.push({ kind:'spark', x: b.x - 70 + rand(-12, 12), y: GROUND_Y - 90 + rand(-28, 28), vx: -rand(4.5, 7.0), vy: rand(-0.3, 0.3), grav: 0, life: 32, max: 34, col: Math.random() < 0.5 ? '#bff6ff' : '#ffffff', size: 1 });
      } else {
        particles.push({ kind:'spark', x: b.x - 150 + rand(-30, 20), y: GROUND_Y - 90 + rand(-28, 28), vx: rand(3.0, 5.5), vy: rand(-0.3, 0.3), grav: 0, life: 26, max: 34, col: Math.random() < 0.5 ? '#bff6ff' : '#ffffff', size: 1 });
      }
      if (Math.random() < 0.6) particles.push({ kind:'leaf', x: cam.x + (push ? VW + 8 : -8), y: SKY_TOP + 40 + Math.random() * (GROUND_Y - 58 - SKY_TOP), vx: (push ? -1 : 1) * (3.0 + Math.random() * 1.5), vy: rand(-0.3, 0.3), life: 110, t: Math.random() * 100, flip: Math.random() < 0.5 });
    }
    if (b.modeT >= tele + GUST_ACTIVE){ b.mode = 'idle'; b.modeT = 0; b.idleDur = 28 + Math.floor(Math.random() * 15); }
  } else if (b.mode === 'fan_tornado'){
    b.modeT++;
    var wT = Math.round(FAN_WIND / (enraged ? RAGE_SPEED : 1));      // 34f / 27f 부채 모으기
    var gap = enraged ? FAN_GAP_P2 : FAN_GAP;
    var total = enraged ? 3 : (b.torSecond ? 2 : 1);
    if (b.modeT >= wT && b.modeT <= wT + gap * (total - 1) && ((b.modeT - wT) % gap) === 0){
      spawnFanTornado(enraged, b.torCount); b.torCount++;
    }
    if (b.modeT >= wT + gap * (total - 1) + (enraged ? 30 : 34)){ b.mode = 'idle'; b.modeT = 0; b.idleDur = 28 + Math.floor(Math.random() * 15); }
  } else if (b.mode === 'tent_barrage'){
    b.modeT++;
    var wT2 = Math.round(TOSS_WIND / (enraged ? RAGE_SPEED : 1));   // 30f / 24f
    var gap2 = enraged ? TOSS_GAP_P2 : TOSS_GAP;
    var total2 = enraged ? 3 : 2;
    if (b.modeT >= wT2 && b.modeT <= wT2 + gap2 * (total2 - 1) && ((b.modeT - wT2) % gap2) === 0){
      tossTentBarrage(b.tossCount); b.tossCount++;
    }
    if (b.modeT >= wT2 + gap2 * (total2 - 1) + (enraged ? 26 : 34)){ b.mode = 'idle'; b.modeT = 0; b.idleDur = 28 + Math.floor(Math.random() * 15); }
  } else if (b.mode === 'rage'){
    b.modeT++;
    if ((b.modeT % 16) === 1 && b.modeT < 70){ flashA = Math.max(flashA, 0.34); shake(5, 12); sfx.rageBolt(); }
    if (b.modeT >= 84){ b.mode = 'idle'; b.modeT = 0; b.patIdx = -1; b.idleDur = 26; }
  } else if (b.mode === 'dying'){
    b.modeT++;
    b.expAcc++;
    if (b.expAcc >= 5){
      b.expAcc = 0;
      var ex = b.x + rand(-44, 44), ey = GROUND_Y - 110 + rand(0, 104);
      burst(ex, ey, 14, ['#ffffff', '#ffd23f', '#ff9f1c', '#e63946', '#7fe7ff'], { sp: 3.2, up: 3.0, size: 3, life: 22 });
      particles.push({ kind:'smoke', x: ex, y: ey, vx: rand(-0.6, 0.6), vy: rand(-1.2, -0.4), life: 30, max: 30, size: 12, col: '#c9d3dc' });
      flashA = Math.max(flashA, 0.28); shake(7, 14);
      sfx.bossExplode();
    }
    // 하늘로 날아가는 거대 소용돌이 / 텐트 조각 폭죽
    b.swirlAcc++;
    if (b.swirlAcc >= 13 && b.modeT < 100){
      b.swirlAcc = 0;
      if (((b.modeT / 13) | 0) % 2 === 0){
        windDebris.push({ kind: 'swirl', x: b.x + rand(-26, 26), y: GROUND_Y - rand(44, 100), r: 14 + Math.random() * 10, vx: rand(-1.4, 1.4), vy: -rand(4.2, 6.0), vr: (Math.random() < 0.5 ? -1 : 1) * rand(0.08, 0.16), rot: rand(0, 6), t: 0 });
      } else {
        var cc = TENT_COLS[Math.floor(Math.random() * TENT_COLS.length)];
        windDebris.push({ kind: 'tent', x: b.x + rand(-30, 30), y: GROUND_Y - rand(30, 100), w: 56 + Math.random() * 18, h: 36 + Math.random() * 8, a: cc[0], b: cc[1], d: cc[2], vx: rand(-2.2, 2.2), vy: -rand(4.0, 5.6), vr: (Math.random() < 0.5 ? -1 : 1) * rand(0.10, 0.20), rot: rand(-0.6, 0.6), t: 0 });
      }
    }
    if (b.modeT >= 118){ finishClear(); }
  }

  // 보스 주변 도트 바람 스파크 (부채 쪽 = 왼쪽)
  if (b.mode !== 'dying' && b.mode !== 'dead' && (timeF % 6) === 0){
    particles.push({ kind:'spark', x: b.x - 70 + rand(-16, 16), y: GROUND_Y - 96 + rand(-40, 24), vx: -rand(0.8, 2.2), vy: rand(-0.5, 0.5), grav: 0, life: 14 + Math.floor(Math.random() * 10), max: 24, col: Math.random() < 0.5 ? '#bff6ff' : '#ffffff', size: 1 });
  }

  // boss shots: 부채 회오리 투사체
  var pbox = playerBox();
  for (var s = bossShots.length - 1; s >= 0; s--){
    var sh = bossShots[s];
    if (sh.kind !== 'tornado') continue;
    sh.t++;
    if (sh.flash > 0) sh.flash--;
    sh.x += sh.vx;
    // 바닥을 데굴데굴 — 먼지·바람 파편
    if ((sh.t % 3) === 0) particles.push({ kind:'debris', x: sh.x + rand(-10, 10), y: GROUND_Y - rand(0, 5), vx: sh.vx * 0.5 + rand(-0.8, 0.8), vy: -rand(0.8, 2.0), rot: rand(0, 6), vr: rand(-0.3, 0.3), life: 26, max: 26, col: Math.random() < 0.5 ? '#9fb0c8' : '#cfe9ff', size: 2 });
    if ((sh.t % 4) === 0) particles.push({ kind:'spark', x: sh.x + rand(-10, 10), y: GROUND_Y - rand(6, sh.sz), vx: sh.vx * 0.8 + rand(-1.2, 1.2), vy: rand(-0.6, 0.6), grav: 0, life: 14 + Math.floor(Math.random() * 8), max: 22, col: Math.random() < 0.5 ? '#bff6ff' : '#ffffff', size: 1 });
    if (sh.dead || sh.hp <= 0){
      burst(sh.x, GROUND_Y - sh.sz * 0.5, 16, ['#bff6ff', '#ffffff', '#58d6ff'], { sp: 2.6, up: 2.4, size: 2 });
      shake(3, 10);
      bossShots.splice(s, 1); continue;
    }
    if (!player.dead && rectsOverlap({ x: sh.x - 14, y: GROUND_Y - sh.sz, w: 28, h: sh.sz }, pbox)){
      hurtPlayer(sh.x);
      bossShots.splice(s, 1); continue;
    }
    if (sh.x < cam.x - 60 || sh.x > cam.x + VW + 80){ bossShots.splice(s, 1); continue; }
  }
  updateBossDebris();
}

function finishClear(){
  if (state !== 'play') return;
  var armorKept = player.armor === 1 && !player.dead;
  if (armorKept) score += 1000;
  var timeMs = Math.round(gameFrames * STEP_MS);
  var prevScore = records.score, prevTime = records.time;
  var newScore = score > prevScore;
  var newTime = (prevTime == null) || (timeMs < prevTime);
  if (newScore){ records.score = score; lsSet(LS_SCORE, score); }
  if (newTime){ records.time = timeMs; lsSet(LS_TIME, timeMs); }
  records.clears = (records.clears || 0) + 1; lsSet(LS_CLEARS, records.clears);
  clearInfo = { score: score, timeMs: timeMs, armorKept: armorKept, newScore: newScore, newTime: newTime, clears: records.clears };
  overT = 0;
  if (boss) boss.mode = 'dead';
  bossShots = []; bossDebris = [];
  setState('clear');
  sfx.fanfare();
}

function updateBossCols(){ /* damage handled in updateBoss */ }

/* ---------- particles / rain ---------- */
function updateParticles(){
  for (var i = particles.length - 1; i >= 0; i--){
    var q = particles[i];
    q.life--;
    if (q.life <= 0){ particles.splice(i, 1); continue; }
    if (q.kind === 'debris'){
      q.vy += 0.26; q.x += q.vx; q.y += q.vy; q.rot += q.vr;
      if (q.y > GROUND_Y){ q.y = GROUND_Y; q.vy *= -0.42; q.vx *= 0.6; if (Math.abs(q.vy) < 0.9) q.vy = 0; }
    } else if (q.kind === 'spark'){
      q.vy += q.grav || 0; q.x += q.vx; q.y += q.vy;
    } else if (q.kind === 'flame'){
      q.x += q.vx; q.y += q.vy; q.vy -= 0.01;
    } else if (q.kind === 'smoke'){
      q.x += q.vx; q.y += q.vy; q.vy *= 0.97; q.size += 0.22;
    } else if (q.kind === 'leaf'){
      q.t = (q.t || 0) + 1; q.x += q.vx + Math.sin(q.t * 0.15) * 0.6; q.y += q.vy + Math.cos(q.t * 0.11) * 0.5;
    }
  }
  for (var f = floaters.length - 1; f >= 0; f--){
    var fl = floaters[f];
    fl.life--; fl.y -= 0.45;
    if (fl.life <= 0) floaters.splice(f, 1);
  }
}
function updateRain(){
  var wp = windPower();
  var slant = wp > 0 ? 0.85 : 0.26;
  for (var i = 0; i < rainDrops.length; i++){
    var d = rainDrops[i];
    d.y += d.sp; d.x -= d.sp * slant * 0.55;
    if (d.y > VH + 8){ d.y = -8 - Math.random() * 20; d.x = Math.random() * (VW + 90); }
    if (d.x < -12) d.x += VW + 90;
  }
}
function ambientUpdate(){
  // campfire embers
  for (var i = 0; i < FIRES.length; i++){
    var f = FIRES[i];
    if (f.x < cam.x - 30 || f.x > cam.x + VW + 30) continue;
    if (hash(worldT * 0.17 + i * 7.3) > 0.90){
      particles.push({ kind:'spark', x: f.x + rand(-5, 5), y: GROUND_Y - 14 - rand(0, 20), vx: rand(-0.35, 0.35), vy: -rand(0.5, 1.3), grav: -0.006, life: 26 + Math.floor(rand(0, 22)), max: 48, col: Math.random() < 0.5 ? '#ffd23f' : '#ff8a2a', size: 2 });
    }
  }
}

/* ============================================================
   10. STEP
   ============================================================ */
function step(){
  timeF++;
  if (state === 'pause'){ return; }
  if (state === 'title'){
    worldT++;
    updateParticles(); updateRain(); ambientUpdate();
    return;
  }
  if (state === 'intro'){
    updateIntro();
    return;
  }
  if (state === 'gameover' || state === 'clear'){
    overT++; worldT++;
    updateParticles(); updateRain();
    if (flashA > 0) flashA = Math.max(0, flashA - 0.03);
    if (shakeT > 0) shakeT--;
    return;
  }
  // ---- play ----
  if (hitstop > 0){ hitstop--; if (shakeT > 0) shakeT--; return; }
  worldT++; gameFrames++;
  if (shakeT > 0) shakeT--;
  if (flashA > 0) flashA = Math.max(0, flashA - 0.04);

  updatePlayer();
  updateCamera();
  updateWind();
  updateWindProps();
  updateSpawns();
  updateEnemies();
  updateProjectiles();
  updateCrates();
  updateBoss();
  updateParticles();
  updateRain();
  ambientUpdate();

  if (!boss && player.x > CAM_MAX + 28) triggerBoss();
}

/* ============================================================
   11. RENDER HELPERS
   ============================================================ */
function txt(g, s, x, y, size, color, outline, font, align, bold){
  g.font = (bold ? '700 ' : '') + size + 'px ' + font;
  g.textAlign = align || 'center';
  g.textBaseline = 'middle';
  if (outline){
    g.fillStyle = outline;
    var o = Math.max(1, Math.round(size / 12));
    for (var dx = -o; dx <= o; dx++) for (var dy = -o; dy <= o; dy++){ if (dx || dy) g.fillText(s, x + dx, y + dy); }
  }
  g.fillStyle = color;
  g.fillText(s, x, y);
}
function rrect(g, x, y, w, h, r){
  g.beginPath();
  g.moveTo(x + r, y);
  g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y);
  g.closePath();
}
function drawFlashSprite(g, img, dx, dy, flip, alpha, w, h){
  var iw = img.width, ih = img.height;
  if (w == null) w = iw;
  if (h == null) h = ih;
  if (iw > FC.width || ih > FC.height){ FC.width = Math.max(FC.width, iw); FC.height = Math.max(FC.height, ih); }
  FX.globalCompositeOperation = 'source-over';
  FX.clearRect(0, 0, iw, ih);
  FX.drawImage(img, 0, 0);
  FX.globalCompositeOperation = 'source-atop';
  FX.fillStyle = 'rgba(255,255,255,' + alpha + ')';
  FX.fillRect(0, 0, iw, ih);
  FX.globalCompositeOperation = 'source-over';
  if (flip){
    g.save(); g.translate(dx + w, dy); g.scale(-1, 1); g.drawImage(FC, 0, 0, iw, ih, 0, 0, w, h); g.restore();
  } else {
    g.drawImage(FC, 0, 0, iw, ih, dx, dy, w, h);
  }
}

/* ============================================================
   12. RENDER — BACKGROUND & WORLD
   ============================================================ */
function drawPine(g, x, baseY, h, c1, c2, c3, sway){
  sway = sway || 0;
  x = Math.round(x);
  var trunkH = Math.round(h * 0.16);
  g.fillStyle = '#0a0d14'; g.fillRect(x - 2, baseY - trunkH - 4, 4, trunkH + 4);
  g.fillStyle = c1; g.fillRect(x + 1, baseY - trunkH - 4, 1, trunkH + 4);
  var topY = baseY - h;
  var tiers = 4;
  var tierH = Math.round((h - trunkH - 4) / tiers);
  for (var t = 0; t < tiers; t++){
    var ty0 = topY + t * tierH * 0.84;
    var th = tierH * 1.36;
    var maxHalf = (h * 0.30) * (0.42 + t * 0.24);
    for (var yy = 0; yy < th; yy += 2){
      var f = yy / th;
      var half = Math.round(maxHalf * f);
      var y = Math.round(ty0 + yy);
      var lean = Math.round(sway * clamp((baseY - y) / h, 0, 1));
      g.fillStyle = (t % 2 === 0) ? c1 : c2;
      g.fillRect(x - half + lean, y, half * 2 + 1, 2);
      if (half > 3){ g.fillStyle = c3; g.fillRect(x - half + lean, y, Math.max(2, half >> 1), 2); }
    }
  }
}
function drawNightSkyExtras(camX){
  // v5: 세로 확장 하늘 전용 — 옅은 야간 구름 띠(패럴랙스)·가끔 떨어지는 별. 가로 모드(viewOY=0)에선 안 그림.
  var g = ctx, oy = viewOY;
  if (oy < 60) return;
  var layers = [
    { yf: 0.16, par: 0.05, n: 4, col: '#0e1a33', hi: '#16274a', sp: 0.05 },
    { yf: 0.36, par: 0.08, n: 4, col: '#101e3a', hi: '#1a2d54', sp: 0.07 },
    { yf: 0.60, par: 0.12, n: 3, col: '#122444', hi: '#1d345e', sp: 0.10 },
    { yf: 0.82, par: 0.16, n: 3, col: '#152a4e', hi: '#223f6e', sp: 0.13 }
  ];
  for (var L = 0; L < layers.length; L++){
    var ly = layers[L];
    var cy = Math.round(oy * ly.yf);
    for (var k = 0; k < ly.n; k++){
      var seed = L * 17.3 + k * 5.9;
      var w = Math.round(70 + hash(seed) * 90);
      var span = VW + 260;
      var x = (hash(seed + 3.1) * span - camX * ly.par - timeF * ly.sp) % span;
      if (x < 0) x += span;
      x = Math.round(x - 130);
      if (x < -w || x > VW + w) continue;
      var cy2 = cy + Math.round(hash(seed + 7.7) * 14) - 7;
      g.fillStyle = ly.col;
      g.fillRect(x - Math.round(w * 0.50), cy2, w, 4);
      g.fillRect(x - Math.round(w * 0.36), cy2 - 4, Math.round(w * 0.74), 4);
      g.fillRect(x - Math.round(w * 0.20), cy2 - 8, Math.round(w * 0.46), 4);
      g.fillStyle = ly.hi;
      g.fillRect(x - Math.round(w * 0.18), cy2 - 8, Math.round(w * 0.40), 1);
      g.fillRect(x - Math.round(w * 0.33), cy2 - 4, Math.round(w * 0.62), 1);
      g.fillRect(x - Math.round(w * 0.46), cy2, Math.round(w * 0.84), 1);
    }
  }
  // 슈팅스타 (약 9초마다 한 번)
  var per = 540, t = timeF % per, seg = Math.floor(timeF / per);
  if (t < 16){
    var sx0 = Math.round(hash(seg * 3.7 + 0.9) * VW * 0.65 + VW * 0.18);
    var sy0 = Math.round(oy * (0.10 + hash(seg * 9.1 + 2.3) * 0.36));
    var p = t / 16;
    for (var j = 0; j < 8; j++){
      var kk = p - j * 0.045;
      if (kk < 0) continue;
      var a = (1 - j / 8) * (1 - p * 0.7) * 0.8;
      g.fillStyle = 'rgba(225,240,255,' + a.toFixed(2) + ')';
      g.fillRect(Math.round(sx0 - kk * 46), Math.round(sy0 + kk * 26), j === 0 ? 2 : 1, j === 0 ? 2 : 1);
    }
  }
}
function drawBackdrops(camX){
  var g = ctx;
  var oy = viewOY;
  g.drawImage(SKY.canvas, 0, 0);
  // stars — 세로 모드에선 확장 하늘 전체에 (가로 480×270은 기존 64개·배치 그대로)
  var starN = 64 + (oy > 0 ? Math.round(oy * 0.42) : 0);
  var starSpan = 132 + oy;
  for (var i = 0; i < starN; i++){
    var sx = Math.round(hash(i * 3.1 + 1.3) * VW);
    var sy = Math.round(hash(i * 7.7 + 2.1) * starSpan + 4);
    var tw = 0.5 + 0.5 * Math.sin(timeF * 0.05 + i * 1.7);
    g.fillStyle = 'rgba(205,228,255,' + (0.22 + 0.55 * tw).toFixed(2) + ')';
    if (i % 6 === 0) g.fillRect(sx, sy, 2, 2); else g.fillRect(sx, sy, 1, 1);
    if (oy > 0 && i % 11 === 0 && tw > 0.62){
      g.fillRect(sx - 2, sy, 1, 1); g.fillRect(sx + 2, sy, 1, 1); g.fillRect(sx, sy - 2, 1, 1); g.fillRect(sx, sy + 2, 1, 1);
    }
  }
  drawNightSkyExtras(camX);
  // moon — 가로는 기존 위치(372,44), 세로는 확장 하늘 위쪽(oy의 40% 높이, 최소 66px — HUD·보스바·🔊/⏸ 아래로 고정)
  var mx = (oy > 0 ? VW * 0.78 : 372) - camX * 0.045;
  var my = oy > 0 ? Math.max(66, Math.round(oy * 0.40)) : 44;
  g.drawImage(MOON.canvas, Math.round(mx - 48), Math.round(my - 48));
  // distant hills
  g.fillStyle = '#0c1a34';
  g.beginPath(); g.moveTo(0, oy + 180);
  for (var x = 0; x <= VW; x += 8){
    var wx = x + camX * 0.18;
    var y = 158 + Math.sin(wx * 0.017) * 6 + Math.sin(wx * 0.007 + 2) * 5;
    g.lineTo(x, oy + y);
  }
  g.lineTo(VW, oy + 180); g.closePath(); g.fill();
  // sea
  g.fillStyle = '#10294c'; g.fillRect(0, oy + 164, VW, 76);
  g.fillStyle = '#24507f'; g.fillRect(0, oy + 164, VW, 2);
  var cols = ['#153a63', '#1a4879', '#20588f', '#2a6ba6', '#337dbd'];
  for (var k = 0; k < 5; k++){
    var baseY = oy + 170 + k * 12;
    for (var xx = -8; xx < VW + 8; xx += 4){
      var wx2 = xx + camX * (0.3 + k * 0.1);
      var yo = Math.sin(wx2 * 0.05 + timeF * (0.035 + k * 0.012) + k * 1.9) * 2.0 + Math.sin(wx2 * 0.13 - timeF * 0.03) * 1.0;
      g.fillStyle = cols[k];
      g.fillRect(xx, Math.round(baseY + yo), 4, 6);
      if (k >= 2){
        var cap = Math.sin(wx2 * 0.07 + timeF * 0.06 + k * 2.3);
        if (cap > 0.74){ g.fillStyle = '#bfe3f5'; g.fillRect(xx, Math.round(baseY + yo - 1), 4, 2); }
      }
    }
  }
  // moon reflection shimmer on sea
  for (var ri = 0; ri < 12; ri++){
    var ry = oy + 172 + ri * 6;
    var rw = Math.max(4, 26 - ri * 2);
    var rx = mx - rw / 2 + Math.sin(timeF * 0.06 + ri * 1.3) * 4;
    g.fillStyle = (ri + (timeF >> 4)) % 3 === 0 ? 'rgba(200,210,170,0.30)' : 'rgba(180,195,170,0.16)';
    g.fillRect(Math.round(rx), ry, rw, 2);
  }
}

function drawPineLayer(camX, par, list, baseY, hMul, c1, c2, c3, upArr){
  var wp = windPower();
  var warnOn = wind.mode === 'warn' && state === 'play';
  var bGust = (boss && (boss.mode === 'gust_push' || boss.mode === 'gust_pull') && boss.modeT > gustTeleNow()) ? boss.mode : null;
  for (var i = 0; i < list.length; i++){
    var sx = list[i] - camX * par;
    if (sx < -70 || sx > VW + 70) continue;
    if (upArr && upArr[i] > 0) continue;          // 뽑혀 날아간 나무는 숨김
    var h = Math.round((84 + hash(list[i] * 0.37) * 52) * hMul);
    var sway = 0;
    if (bGust){
      sway = (bGust === 'gust_push' ? -1 : 1) * (4 + 3 * Math.sin(worldT * 0.9 + i * 1.3));
    } else if (warnOn){
      var wk = clamp(1 - wind.t / 68, 0, 1);
      sway = Math.sin(worldT * 0.8 + i * 1.7 + par * 5) * (1.5 + 5.5 * wk);
    } else if (wp > 0){
      sway = -(5 + 4 * Math.sin(worldT * 0.9 + i * 1.3));
    }
    drawPine(ctx, sx, baseY, h, c1, c2, c3, sway);
  }
}

function drawTentShape(g, x, baseY, w, h, a, b, d, sway, flap){
  sway = sway || 0; flap = flap || 0;
  var hh = h * (1 - flap * 0.12);          // 강풍에 눌려 낮아짐
  var k = hh / h;
  for (var row = 0; row < h; row += 2){
    var f = row / h;
    var half = Math.round(w * 0.5 * (0.06 + 0.94 * f) * (1 + flap * 0.12 * (f - 0.35)));
    var y = Math.round(baseY - hh + row * k);
    var lean = Math.round(sway * (1 - f));
    g.fillStyle = a; g.fillRect(x - half + lean, y, half, 2);
    g.fillStyle = b; g.fillRect(x + lean, y, half, 2);
  }
  // ridge highlight
  g.fillStyle = '#ffcf8a';
  for (var r2 = 0; r2 < h; r2 += 4){
    var f2 = r2 / h;
    g.fillRect(x - Math.round(w * 0.04 * f2) - 1 + Math.round(sway * (1 - f2)), Math.round(baseY - hh + r2 * k), 2, 2);
  }
  // door
  var dh = Math.round(h * 0.58), dw = Math.round(w * 0.13);
  for (var row2 = 0; row2 < dh; row2 += 2){
    var f3 = row2 / dh;
    var half2 = Math.round(dw * f3) + 1;
    g.fillStyle = d; g.fillRect(x + 6 - half2 + Math.round(sway * (1 - f3) * 0.8), Math.round(baseY - dh * k + row2 * k), half2 * 2, 2);
  }
  // guy lines (팩 줄): 강풍엔 오른쪽 줄이 뽑혀 펄럭
  g.fillStyle = '#2c2116';
  g.fillRect(x - Math.round(w * 0.62), Math.round(baseY) - 2, Math.round(w * 0.12), 1);
  if (flap > 0.05){
    g.fillRect(x + Math.round(w * 0.48), Math.round(baseY) - 3 - Math.round(flap * 5), Math.round(w * 0.12), 1);
  } else {
    g.fillRect(x + Math.round(w * 0.50), Math.round(baseY) - 2, Math.round(w * 0.12), 1);
  }
}
function drawTent(g, t, sway, flap){
  var x = t.x, baseY = GROUND_Y;
  var sh = Math.round((sway || 0) * 0.35);
  g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x - Math.round(t.w * 0.56) + sh, baseY - 3, Math.round(t.w * 1.12), 3);
  drawTentShape(g, x, baseY, t.w, t.h, t.a, t.b, t.d, sway, flap);
}
function drawCampfire(g, x, baseY, size, t, withSmoke){
  // stone ring
  for (var i = -2; i <= 2; i++){
    if (i === 0) continue;
    var sx = x + i * 8;
    g.fillStyle = '#1a2234'; g.fillRect(sx - 4, baseY - 4, 8, 4);
    g.fillStyle = '#2f3c56'; g.fillRect(sx - 4, baseY - 4, 4, 1);
  }
  // logs
  g.fillStyle = '#3f2410'; g.fillRect(x - 11, baseY - 5, 22, 3);
  g.fillStyle = '#6b3d1c'; g.fillRect(x - 9, baseY - 7, 14, 2);
  g.fillStyle = '#8a5226'; g.fillRect(x - 6, baseY - 9, 9, 2);
  // flames
  var cols = ['#d94116', '#ff8a1f', '#ffc933', '#fff2a8'];
  for (var lay = 0; lay < 4; lay++){
    var hh = size * (1 - lay * 0.23);
    var ww = size * 0.40 * (1 - lay * 0.22);
    g.fillStyle = cols[lay];
    for (var row = 0; row < hh; row += 2){
      var f = row / hh;
      var wob = Math.sin(t * 0.45 + row * 0.55 + lay * 1.7) * (0.5 + f * 1.8);
      var half = ww * (1 - f) * (0.82 + 0.18 * Math.sin(t * 0.3 + row));
      var y = baseY - 8 - row;
      var w = Math.max(2, Math.round(half * 2));
      g.fillRect(Math.round(x + wob - half), Math.round(y - 2), w, 2);
    }
  }
}
function drawPlatform(g, p){
  var x = Math.round(p.x), y = Math.round(p.y), w = p.w;
  g.fillStyle = '#080c16'; g.fillRect(x - 3, y + 10, w + 6, 5);
  g.fillStyle = '#121927';
  for (var i = 10; i < w - 8; i += 18){ g.fillRect(x + i, y + 12, 10, 8 + Math.round(hash(p.x + i) * 7)); }
  g.fillStyle = '#1b2438'; g.fillRect(x, y + 2, w, 8);
  g.fillStyle = '#0e1422'; g.fillRect(x, y + 8, w, 4);
  g.fillStyle = '#36435e'; g.fillRect(x, y, w, 2);
  g.fillStyle = '#55688c';
  for (var j = 0; j < w; j += 8){ if (hash(j * 0.3 + p.x) > 0.5) g.fillRect(x + j, y, 5, 2); }
  g.fillStyle = '#232f49';
  for (var m = 6; m < w - 4; m += 14){ g.fillRect(x + m, y + 3, 8, 3); }
  g.fillStyle = '#2a5a34';
  for (var n = 0; n < w; n += 6){ if (hash(n * 1.1 + p.x * 0.1) > 0.55) g.fillRect(x + n, y + 2, 5, 2); }
}
function drawFence(g, x0, x1){
  for (var x = x0; x <= x1; x += 24){
    g.fillStyle = '#3a2817'; g.fillRect(x, GROUND_Y - 22, 4, 22);
    g.fillStyle = '#63452a'; g.fillRect(x, GROUND_Y - 22, 1, 22);
    g.fillStyle = '#2a1c10'; g.fillRect(x - 1, GROUND_Y - 24, 6, 2);
  }
  g.fillStyle = '#4e3620'; g.fillRect(x0, GROUND_Y - 16, x1 - x0 + 4, 2); g.fillRect(x0, GROUND_Y - 9, x1 - x0 + 4, 2);
  g.fillStyle = '#6b4a2c'; g.fillRect(x0, GROUND_Y - 16, x1 - x0 + 4, 1); g.fillRect(x0, GROUND_Y - 9, x1 - x0 + 4, 1);
}
function drawBoulder(g, x, w, h, seed){
  // shadow
  g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(x - Math.round(w * 0.55), GROUND_Y - 3, Math.round(w * 1.1), 3);
  for (var row = 0; row < h; row += 2){
    var f = row / h;
    var half = Math.round(w * 0.5 * Math.pow(Math.sin(Math.PI * clamp(0.12 + f * 0.86, 0, 0.99)), 0.62) * (0.9 + 0.1 * hash(seed + row)));
    var y = GROUND_Y - h + row;
    g.fillStyle = '#1a2338'; g.fillRect(x - half, y, half * 2, 2);
    g.fillStyle = '#33415f'; g.fillRect(x - half, y, Math.max(2, Math.round(half * 0.34)), 2);
    if (f < 0.12) { g.fillStyle = '#3f5170'; g.fillRect(x - half, y, half * 2, 2); }
  }
}
function drawSign(g, x){
  g.fillStyle = '#3a2817'; g.fillRect(x - 2, GROUND_Y - 26, 4, 26);
  g.fillStyle = '#6b4a2c'; g.fillRect(x - 16, GROUND_Y - 34, 32, 14);
  g.fillStyle = '#8a6338'; g.fillRect(x - 16, GROUND_Y - 34, 32, 2);
  g.fillStyle = '#f0d9a8'; g.font = '9px Galmuri11, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('황포', x, GROUND_Y - 26);
}
function drawGroundTile(g, camX){
  var start = Math.floor(camX / 480) * 480;
  for (var gx = start; gx < camX + VW + 480; gx += 480){
    g.drawImage(GROUND.canvas, gx, GROUND_Y);
  }
}
function drawUnderground(g, camX){
  // v6: 흙 타일 밑(GROUND_Y+32)부터 캔버스 맨 아래까지 — 땅과 같은 480px 주기로 카메라와 1:1 스크롤.
  //     가로/데스크톱(LIFT=0)에선 아무것도 그리지 않는다.
  if (LIFT <= 0 || !UG.canvas) return;
  var top = GROUND_Y + 32;
  var uh = Math.min(LIFT, UG.canvas.height);
  var start = Math.floor(camX / 480) * 480;
  for (var gx = start; gx < camX + VW + 480; gx += 480){
    g.drawImage(UG.canvas, 0, 0, 480, uh, gx, top, 480, uh);
  }
}

function drawWorld(camX){
  var g = ctx;
  g.save();
  g.translate(-Math.round(camX), viewOY);   // v6: 월드(땅·주인공·보스·텐트·소나무·파티클…) 전체를 viewOY만큼 아래로 — 물리·좌표는 설계 그대로

  drawUnderground(g, camX);                 // v6: 타일보다 먼저 — 이음매를 흙 타일이 덮는다
  drawGroundTile(g, camX);

  // boulders
  for (var b = 0; b < BOULDERS.length; b++){
    var bo = BOULDERS[b];
    if (bo.x < camX - 90 || bo.x > camX + VW + 90) continue;
    drawBoulder(g, bo.x, bo.w, bo.h, b * 11.3 + bo.x);
  }
  // fences
  for (var f = 0; f < FENCES.length; f++){
    var fn = FENCES[f];
    if (fn[1] < camX - 40 || fn[0] > camX + VW + 40) continue;
    drawFence(g, fn[0], fn[1]);
  }
  // tents (경고 때 펄럭, 돌풍 때 날아감)
  var wNow = windPower();
  var warnNow = wind.mode === 'warn' && state === 'play';
  for (var t = 0; t < TENTS.length; t++){
    var tn = TENTS[t];
    if (tn.away) continue;
    if (tn.x < camX - 80 || tn.x > camX + VW + 80) continue;
    var tSway = 0, tFlap = 0;
    if (state === 'intro' && t === 0){
      // 오프닝: 텐트 0번 — 잔잔 → 흔들림(발사 직전까지)
      if (introT < INTRO_T.SHAKE){
        tSway = Math.sin(worldT * 0.25) * 0.7; tFlap = 0.05;
      } else if (introT < INTRO_T.LAUNCH){
        var sk = clamp((introT - INTRO_T.SHAKE) / (INTRO_T.LAUNCH - INTRO_T.SHAKE), 0, 1);
        tSway = Math.sin(introT * 1.45) * (5 + 7 * sk);
        tFlap = 0.35 + 0.45 * sk + 0.2 * Math.abs(Math.sin(introT * 1.9));
      } else {
        continue;
      }
      drawTent(g, tn, tSway, tFlap);
      drawIntroLanternGlow(g, tn);
      continue;
    }
    if (warnNow){
      var wk = clamp(1 - wind.t / 68, 0, 1);
      tSway = Math.sin(worldT * 0.8 + t * 2.1) * (2 + 5 * wk);
      tFlap = 0.30 + 0.35 * wk + 0.18 * Math.abs(Math.sin(worldT * 0.95 + t));
    } else if (wNow > 0){
      tSway = -4 + Math.sin(worldT * 1.1 + t) * 2.5;
      tFlap = 0.72 + 0.22 * Math.abs(Math.sin(worldT * 1.35 + t));
    }
    drawTent(g, tn, tSway, tFlap);
  }
  // campfires
  for (var fc = 0; fc < FIRES.length; fc++){
    var fr = FIRES[fc];
    if (fr.x < camX - 50 || fr.x > camX + VW + 50) continue;
    drawCampfire(g, fr.x, GROUND_Y, fr.s, timeF, true);
  }
  // signpost
  if (camX > 2700) drawSign(g, 2862);

  // platforms
  for (var p = 0; p < PLATFORMS.length; p++){
    var pl = PLATFORMS[p];
    if (pl.x + pl.w < camX - 20 || pl.x > camX + VW + 20) continue;
    drawPlatform(g, pl);
  }

  // crates
  for (var c = 0; c < crates.length; c++){
    var cr = crates[c];
    if (cr.x < camX - 40 || cr.x > camX + VW + 40) continue;
    if (cr.opened) continue;
    var bob = Math.round(Math.sin(worldT * 0.07 + cr.x) * 1.5);
    g.drawImage(IMG.crate, Math.round(cr.x - 16), GROUND_Y - 28 + bob);
    // item hint above
    var ib = Math.round(Math.sin(worldT * 0.09 + cr.x * 0.7) * 2);
    var icon = cr.item === 'TORCH' ? IMG.flame_s1 : (cr.item === 'ARMOR' ? IMG.armor_1x : IMG.hammer_1x);
    if (icon && icon.width){
      g.fillStyle = 'rgba(6,10,20,0.55)';
      g.fillRect(Math.round(cr.x) - 10, GROUND_Y - 62 + ib, 20, 15);
      g.drawImage(icon, Math.round(cr.x - icon.width / 2), GROUND_Y - 61 + ib);
    }
  }

  drawWindDebris(g);
  drawEnemies(g, camX);
  drawBoss(g, camX);
  drawBossDebris(g);
  drawPlayer(g);
  drawProjectiles(g);
  drawBossShots(g);
  drawParticles(g, camX);
  drawFloaters(g);

  g.restore();
}

function drawEnemies(g, camX){
  for (var i = 0; i < enemies.length; i++){
    var e = enemies[i];
    if (e.x < camX - 50 || e.x > camX + VW + 50) continue;
    if (e.type === 'tornado'){
      var img = IMG.tornado;
      var wob = Math.round(Math.sin(e.t * 0.32) * 2);
      var dx = Math.round(e.x - img.width / 2) + wob, dy = Math.round(e.y - img.height);
      if (e.onGround) { g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(e.x - 8, e.y - 2, 16, 2); }
      if (e.flash > 0 && (e.flash >> 1) % 2 === 0) drawFlashSprite(g, img, dx, dy, e.vx < 0, 0.8);
      else g.drawImage(img, dx, dy);
    } else if (e.type === 'mosquito'){
      var im = IMG.mosquito;
      var flip = e.x > player.x;
      var dy2 = Math.round(e.y - im.height / 2 + Math.sin(e.t * 0.5) * 2);
      if (e.flash > 0 && (e.flash >> 1) % 2 === 0) drawFlashSprite(g, im, Math.round(e.x - im.width / 2), dy2, flip, 0.8);
      else {
        if (flip){ g.save(); g.translate(Math.round(e.x + im.width / 2), dy2); g.scale(-1, 1); g.drawImage(im, 0, 0); g.restore(); }
        else g.drawImage(im, Math.round(e.x - im.width / 2), dy2);
      }
    } else {
      var ic = IMG.crow;
      var fl = Math.cos(e.angle || 0) < 0;
      g.save();
      g.translate(Math.round(e.x), Math.round(e.y));
      if (e.angle) g.rotate(e.angle + (fl ? Math.PI : 0));
      var wobY = e.mode === 'glide' ? Math.round(Math.sin(e.t * 0.5) * 1.5) : 0;
      if (e.flash > 0 && (e.flash >> 1) % 2 === 0) drawFlashSprite(g, ic, -ic.width / 2, -ic.height / 2, !fl && e.angle === 0, 0.8);
      else if (fl) { g.scale(-1, 1); g.drawImage(ic, -ic.width / 2, -ic.height / 2 + wobY); }
      else g.drawImage(ic, -ic.width / 2, -ic.height / 2 + wobY);
      g.restore();
    }
  }
}

function drawBossDebris(g){
  for (var i = 0; i < bossDebris.length; i++){
    var o = bossDebris[i];
    if (o.x < cam.x - 80 || o.x > cam.x + VW + 80) continue;
    g.save();
    g.translate(Math.round(o.x), Math.round(o.y));
    g.rotate(o.rot);
    if (o.kind === 'tent'){
      if (o.lane === 'high'){
        // 머리 높이 비행: 바람 자국 줄무늬
        g.fillStyle = 'rgba(191,246,255,0.45)';
        var trail = (o.vx < 0 ? 1 : -1);
        g.fillRect(Math.round(trail * o.w * 0.5) + (trail > 0 ? 0 : -14), -3, 14, 1);
        g.fillRect(Math.round(trail * o.w * 0.5) + (trail > 0 ? -8 : 0), 4, 10, 1);
      } else {
        g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(-o.w * 0.5, o.h * 0.5, o.w, 2);
      }
      drawTentShape(g, 0, o.h * 0.5, o.w, o.h, o.a, o.b, o.d, 0, 0.25 + 0.15 * Math.sin(o.t * 0.4));
      g.fillStyle = '#2c2116';
      g.fillRect(Math.round(o.w * 0.5), Math.round(o.h * 0.5) - 2, 8, 1);
      g.fillRect(-Math.round(o.w * 0.5) - 7, Math.round(o.h * 0.5) - 2, 7, 1);
    } else {
      drawPine(g, 0, o.h * 0.42, o.h, '#0c2118', '#0f2a1e', '#1c4630', 0);
      drawRootClump(g, 0, o.h * 0.42);
    }
    g.restore();
  }
}
function drawBoss(g, camX){
  var b = boss;
  if (!b) return;
  var img = b.enraged ? IMG.boss_wind_p2 : IMG.boss_wind_p1;
  if (!img || !img.width) return;
  var bob = Math.round(Math.sin(b.t * 0.055) * 3);
  var tilt = Math.sin(b.t * 0.05) * 0.025;
  var enraged = b.enraged;
  var tele = enraged ? GUST_TELE_P2 : GUST_TELE;
  var wT = Math.round(FAN_WIND / (enraged ? RAGE_SPEED : 1));
  if (b.mode === 'enter') tilt = Math.sin(b.modeT * 0.45) * 0.05;
  else if (b.mode === 'warning') tilt = Math.sin(b.t * 0.5) * 0.03;
  else if (b.mode === 'gust_push' || b.mode === 'gust_pull'){
    var te = clamp(b.modeT / tele, 0, 1);
    if (b.modeT <= tele) tilt = (b.mode === 'gust_push' ? 0.10 : -0.08) * te;          // 뒤로 젖혀 부채 모으기
    else tilt = (b.mode === 'gust_push' ? -0.09 : 0.11) + Math.sin(b.t * 0.9) * 0.035;       // 앞으로 부채질
  } else if (b.mode === 'fan_tornado'){
    // 부채 크게 휘두르기: 모으기(좌우로 흔들며) → 앞으로 크게 내젓기
    if (b.modeT <= wT) tilt = Math.sin(b.modeT * 0.62) * 0.11 * (0.35 + 0.65 * b.modeT / wT);
    else tilt = -0.15 + Math.sin((b.modeT - wT) * 0.72) * 0.075;
  } else if (b.mode === 'tent_barrage'){
    var wT2 = Math.round(TOSS_WIND / (enraged ? RAGE_SPEED : 1));
    if (b.modeT <= wT2) tilt = 0.10 * (b.modeT / wT2);
    else tilt = -0.10 + Math.sin((b.modeT - wT2) * 0.85) * 0.09;
  } else if (b.mode === 'rage'){
    tilt = Math.sin(b.modeT * 0.75) * 0.07;
  } else if (b.mode === 'dying'){
    tilt = Math.sin(b.modeT * 1.3) * 0.09;
  }
  var dy = GROUND_Y;
  if (b.mode === 'dying') dy += Math.round(Math.abs(Math.sin(b.modeT * 0.45)) * 4);
  g.save();
  g.translate(Math.round(b.x), Math.round(dy + bob));
  if (tilt) g.rotate(tilt);
  var ox = -BOSS_AX, oy = -img.height;
  if (b.mode === 'dying'){
    if ((b.modeT >> 1) % 2 === 0) drawFlashSprite(g, img, ox, oy, false, 0.75);
    else if (b.modeT % 6 < 4) g.drawImage(img, ox, oy);
  } else if (b.mode === 'rage' && (b.modeT % 10) < 3){
    drawFlashSprite(g, img, ox, oy, false, 0.55);
  } else if (b.flash > 0 && (b.flash >> 1) % 2 === 0){
    drawFlashSprite(g, img, ox, oy, false, 0.8);
  } else {
    g.drawImage(img, ox, oy);
  }
  // 부채 바람 글로우 (좌우 반전 보스: 부채는 왼쪽 = sprite x img.width-118)
  if (b.mode === 'gust_push' || b.mode === 'gust_pull' || b.mode === 'fan_tornado'){
    var gx = ox + (img.width - 118), gy = oy + 40;
    var kk;
    if (b.mode === 'fan_tornado') kk = clamp(b.modeT / wT, 0, 1) * (b.modeT > wT ? Math.max(0.4, 1 - (b.modeT - wT) / 80) : 1);
    else kk = clamp(b.modeT / tele, 0, 1);
    for (var i = 0; i < 6; i++){
      var a = (timeF * 0.12 + i * 1.05) % 6.283;
      var r = 30 - kk * 16 + Math.sin(timeF * 0.3 + i) * 3;
      g.fillStyle = i % 2 ? '#7fe7ff' : '#ffffff';
      g.fillRect(Math.round(gx + Math.cos(a) * r), Math.round(gy + Math.sin(a) * r * 0.8), 3, 3);
    }
    g.fillStyle = 'rgba(127,231,255,' + (0.12 + 0.30 * kk).toFixed(2) + ')';
    g.fillRect(Math.round(gx - 22), Math.round(gy - 32), 44, 44);
    // 부채 회오리: 내저을 때 회전하는 회오리 링
    if (b.mode === 'fan_tornado' && b.modeT > wT){
      for (var r2 = 0; r2 < 3; r2++){
        var rr = 10 + r2 * 7 + ((b.modeT - wT) % 12);
        g.fillStyle = r2 === 0 ? '#ffffff' : (r2 === 1 ? '#bff6ff' : '#58d6ff');
        for (var s2 = 0; s2 < 8; s2++){
          var aa2 = (b.modeT * 0.35) + s2 * 0.785 + r2 * 0.5;
          g.fillRect(Math.round(gx + Math.cos(aa2) * rr), Math.round(gy + Math.sin(aa2) * rr * 0.75), 2, 2);
        }
      }
    }
  }
  g.restore();
}

// 스프라이트별 얼굴(눈) 중심 — 강풍 때 손으로 가릴 위치
var FACE_ANCHOR = {
  hero_idle: [18, 12], hero_run: [23, 11], hero_throw: [23, 11], hero_jump: [24, 10],
  thermal_throw: [23, 11], thermal_panic: [27, 12], thermal_shock: [31, 11]
};
function drawHeroOverlays(g, img, iw, ih, ch, crouched, coverFace, bare){
  function R(x, y, w, h, col){
    g.fillStyle = col;
    g.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
  }
  if (crouched){
    // 땅에 붙은 그림자(발바닥 고정)
    R(2, ch - 2, iw - 4, 2, 'rgba(0,0,0,0.45)');
    // 굽힌 무릎(앞쪽 = 오른쪽) + 앞으로 모은 부츠
    R(iw * 0.565 + 1, ch - 13, 6, 7, '#0b1018');
    R(iw * 0.565, ch - 12, 8, 5, '#0b1018');
    R(iw * 0.565 + 1, ch - 12, 6, 5, '#1c2740');
    R(iw * 0.565 + 1, ch - 12, 6, 1.5, '#2c3f63');
    R(iw * 0.57 + 1.5, ch - 6, 10, 2.5, '#0b1018');
    R(iw * 0.55, ch - 4, 13, 4, '#0b1018');
    R(iw * 0.57 + 2.5, ch - 5.5, 8, 2, '#6b4a2c');
    R(iw * 0.55 + 1, ch - 3.5, 11, 2.5, '#6b4a2c');
    R(iw * 0.57 + 2.5, ch - 5.5, 8, 1, '#8a6338');
    R(iw * 0.55 + 1, ch - 1.5, 11, 1.5, '#3a2414');
  }
  if (coverFace && img.__n && FACE_ANCHOR[img.__n]){
    var fa = FACE_ANCHOR[img.__n];
    var cx = fa[0], cy = fa[1];
    var sleeve = bare ? ['#eef5fd', '#b7d2ec', '#7fa3c4'] : ['#2d85be', '#1b4c87', '#0c1d33'];
    // 아래팔(소매) 대각선: 어깨 → 얼굴 앞 손목
    for (var i = 0; i < 6; i++) R(cx + 5 + i, cy + 3 + i, 4, 4, '#0b1018');
    for (var j = 0; j < 6; j++) R(cx + 5.5 + j, cy + 3.5 + j, 3, 3, (j % 2 === 0) ? sleeve[0] : sleeve[1]);
    // 손(피부)로 얼굴 눈 부분만 가림
    R(cx - 7, cy - 4, 13, 8, '#0b1018');
    R(cx - 6, cy - 3, 11, 6, '#f1ae7a');
    R(cx - 6, cy - 3, 11, 1.5, '#f7c990');
    R(cx - 6, cy + 2, 11, 1.5, '#a37b56');
    R(cx - 2, cy - 2, 1, 5, '#935533');
    R(cx + 1, cy - 2, 1, 5, '#935533');
    // 손목 소매 커프스
    R(cx + 3, cy - 1, 5, 6, '#0b1018');
    R(cx + 3.5, cy - 0.5, 4, 5, sleeve[1]);
    R(cx + 3.5, cy - 0.5, 4, 1.5, sleeve[0]);
  }
}
function drawPlayer(g){
  var p = player;
  if (!p) return;
  if (state === 'intro' && !introFlags.popped) return;      // 텐트 안에 숨어 있음
  if (p.dead){
    var im0 = IMG.thermal_shock;
    var rot = p.deathT * 0.21 * (p.deadVx >= 0 ? 1 : -1);
    g.save();
    g.translate(Math.round(p.deadX), Math.round(p.deadY - 18));
    g.rotate(rot);
    g.drawImage(im0, -Math.round(im0.width / 2), -Math.round(im0.height / 2));
    g.restore();
    return;
  }
  // invulnerability blink
  if (p.iframe > 0 && p.iframe < 9000 && p.hurtT <= 0 && (p.iframe % 8) < 3) return;

  var moving = Math.abs(p.vx) > 0.35;
  var wp = windPower();
  var gustOn = wp > 0 && state === 'play';
  var crouched = !!p.crouch && p.onGround;
  var bare = p.armor <= 0;

  // v4: 전용 앉기 포즈 — 머리 움켜쥐고 쭈그린 자세 (패딩=hero_crouch_armor / 내복=hero_crouch_thermal)
  if (crouched){
    var cimg = bare ? IMG.hero_crouch_thermal : IMG.hero_crouch_armor;
    if (!cimg || !cimg.width) return;
    var ciw = cimg.width, cih = cimg.height;
    var jx = gustOn ? Math.round(Math.sin(timeF * 2.7) * (Math.min(1, wp) + 0.4)) : 0;     // 강풍: 살짝 떨림
    var cang = gustOn ? Math.sin(timeF * 2.4) * 0.028 * wp : 0;
    g.save();
    g.translate(Math.round(p.x) + jx, Math.round(p.y));
    if (cang) g.rotate(cang);
    if (p.facing < 0) g.scale(-1, 1);
    g.drawImage(cimg, Math.round(-ciw / 2), -cih);
    g.restore();
    return;
  }

  var img;
  if (p.armor > 0){
    if (!p.onGround) img = IMG.hero_jump;
    else if (p.attackAnim > 0) img = IMG.hero_throw;
    else if (moving) img = (Math.floor(timeF / 7) % 2 === 0) ? IMG.hero_run : IMG.hero_throw;
    else img = IMG.hero_idle;
  } else {
    if (p.hurtT > 0) img = IMG.thermal_shock;
    else if (!p.onGround) img = IMG.thermal_panic;
    else if (p.attackAnim > 0) img = IMG.thermal_throw;
    else if (moving) img = (Math.floor(timeF / 6) % 2 === 0) ? IMG.thermal_panic : IMG.thermal_throw;
    else img = IMG.thermal_throw;
  }
  if (p.introShock > 0) img = IMG.thermal_shock;            // 오프닝: 놀란 표정으로 튀어나옴
  var flip = p.facing < 0;
  var iw = img.width, ih = img.height;

  // 강풍: 바람을 맞으며 몸을 앞으로 숙이고 버팀
  var ang = 0;
  if (gustOn){
    ang = (p.facing > 0 ? 0.17 : -0.055) * (0.65 + 0.35 * wp) + Math.sin(timeF * 1.9) * 0.025;
  }

  g.save();
  g.translate(Math.round(p.x), Math.round(p.y));      // 발바닥 고정
  if (ang) g.rotate(ang);
  if (flip) g.scale(-1, 1);
  g.drawImage(img, Math.round(-iw / 2), -ih);
  g.save();
  g.translate(Math.round(-iw / 2), -ih);
  drawHeroOverlays(g, img, iw, ih, ih, false, gustOn, bare);
  g.restore();
  g.restore();
}

function drawProjectiles(g){
  for (var i = 0; i < projectiles.length; i++){
    var p = projectiles[i];
    if (p.kind === 'peg'){
      var im = IMG.peg;
      var dx = Math.round(p.x - im.width / 2), dy = Math.round(p.y - im.height / 2);
      if (p.vx < 0){ g.save(); g.translate(dx + im.width, dy); g.scale(-1, 1); g.drawImage(im, 0, 0); g.restore(); }
      else g.drawImage(im, dx, dy);
      // speed trail
      g.fillStyle = 'rgba(200,225,255,0.45)';
      g.fillRect(Math.round(p.x - Math.sign(p.vx) * 20), Math.round(p.y) - 1, 6, 2);
    } else {
      var hm = IMG.hammer;
      g.save();
      g.translate(Math.round(p.x), Math.round(p.y));
      g.rotate(p.rot);
      g.drawImage(hm, -Math.round(hm.width / 2), -Math.round(hm.height / 2));
      g.restore();
    }
  }
}
function drawBossShots(g){
  for (var i = 0; i < bossShots.length; i++){
    var s = bossShots[i];
    if (s.kind !== 'tornado') continue;
    var img = IMG.tornado;
    if (!img || !img.width) continue;
    // 부채 회오리: tornado 스프라이트(31×38)를 s.sz 높이로 키워 굴린다
    var sc = s.sz / img.height;
    var w = Math.round(img.width * sc), h = s.sz;
    var hop = Math.round(Math.abs(Math.sin(s.t * 0.08 + (s.ph || 0))) * 5);
    var dx = Math.round(s.x - w / 2) + Math.round(Math.sin(s.t * 0.32) * 2);
    var dy = Math.round(GROUND_Y - h - hop);
    // 바닥 그림자
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.fillRect(Math.round(s.x - w * 0.36), GROUND_Y - 2, Math.round(w * 0.72), 2);
    // 뒤쪽 회전 바람 점
    g.fillStyle = 'rgba(127,231,255,0.6)';
    for (var k = 0; k < 6; k++){
      var a = s.t * 0.28 + k * 1.047;
      g.fillRect(Math.round(s.x + Math.cos(a) * (w * 0.42)), Math.round(GROUND_Y - h * 0.5 + Math.sin(a) * h * 0.30), 2, 2);
    }
    if (s.flash > 0 && (s.flash >> 1) % 2 === 0){
      drawFlashSprite(g, img, dx, dy, false, 0.8, w, h);
    } else {
      g.drawImage(img, 0, 0, img.width, img.height, dx, dy, w, h);
    }
    // 맞을수록 줄어드는 내구도 표시
    if (s.hp < s.maxhp){
      g.fillStyle = '#ffffff';
      for (var d = 0; d < s.maxhp - s.hp; d++) g.fillRect(Math.round(s.x - (s.maxhp - s.hp) * 2) + d * 4, GROUND_Y - h - 8, 2, 2);
    }
  }
}
function drawParticles(g, camX){
  for (var i = 0; i < particles.length; i++){
    var q = particles[i];
    if (q.x < camX - 30 || q.x > camX + VW + 30) continue;
    var a = clamp(q.life / Math.max(1, q.max * 0.5), 0, 1);
    if (q.kind === 'spark'){
      g.globalAlpha = a;
      g.fillStyle = q.col; g.fillRect(Math.round(q.x), Math.round(q.y), q.size || 2, q.size || 2);
      g.globalAlpha = 1;
    } else if (q.kind === 'debris'){
      g.globalAlpha = a;
      g.save(); g.translate(Math.round(q.x), Math.round(q.y)); g.rotate(q.rot || 0);
      g.fillStyle = q.col; g.fillRect(-q.size / 2, -q.size / 2, q.size, q.size);
      g.restore(); g.globalAlpha = 1;
    } else if (q.kind === 'smoke'){
      g.globalAlpha = a * 0.5;
      g.fillStyle = q.col; g.fillRect(Math.round(q.x - q.size / 2), Math.round(q.y - q.size / 2), Math.round(q.size), Math.round(q.size));
      g.globalAlpha = 1;
    } else if (q.kind === 'flame'){
      var im = q.frame === 0 ? IMG.flame_0 : (q.frame === 1 ? IMG.flame_1 : IMG.flame_2);
      g.globalAlpha = clamp(q.life / 8, 0, 1);
      var dx = Math.round(q.x - im.width / 2), dy = Math.round(q.y - im.height / 2);
      if (player.facing < 0){ g.save(); g.translate(dx + im.width, dy); g.scale(-1, 1); g.drawImage(im, 0, 0); g.restore(); }
      else g.drawImage(im, dx, dy);
      g.globalAlpha = 1;
    } else if (q.kind === 'leaf'){
      var lf = IMG.leaf;
      g.save(); g.translate(Math.round(q.x), Math.round(q.y)); g.rotate(Math.sin((q.t || 0) * 0.2) * 0.6);
      if (q.flip){ g.scale(-1, 1); }
      g.globalAlpha = clamp(q.life / 40, 0, 1);
      g.drawImage(lf, -8, -4);
      g.restore(); g.globalAlpha = 1;
    }
  }
  // smoke from campfires
}
function drawFloaters(g){
  for (var i = 0; i < floaters.length; i++){
    var f = floaters[i];
    var a = clamp(f.life / 16, 0, 1);
    g.globalAlpha = a;
    if (f.font === 'en') txt(g, f.text, Math.round(f.x), Math.round(f.y), 7, f.col, '#1a0d00', F_EN);
    else txt(g, f.text, Math.round(f.x), Math.round(f.y), 12, f.col, '#1a0d00', F_KR, 'center', true);
    g.globalAlpha = 1;
  }
}

function drawWeather(){
  var g = ctx;
  var wp = windPower();
  var bossGustMode = (boss && (boss.mode === 'gust_push' || boss.mode === 'gust_pull') && boss.modeT > gustTeleNow()) ? boss.mode : null;
  var windy = wp > 0 || !!bossGustMode;
  var slant = windy ? 0.85 : 0.26;
  g.strokeStyle = windy ? 'rgba(190,220,245,0.55)' : 'rgba(150,190,225,0.42)';
  g.lineWidth = 1;
  g.beginPath();
  for (var i = 0; i < rainDrops.length; i++){
    var d = rainDrops[i];
    g.moveTo(d.x, d.y); g.lineTo(d.x - slant * d.len, d.y + d.len);
  }
  g.stroke();
  var warnOn2 = wind.mode === 'warn' && state === 'play';
  if (windy || warnOn2){
    // gust streaks: 돌풍 땐 두 겹으로 세차게, 경고 땐 옅게 예고
    var nS = windy ? 26 : 12;
    var spd = windy ? 1.9 : 0.85;
    var dirRight = bossGustMode === 'gust_pull';
    for (var pass = 0; pass < 2; pass++){
      if (!windy && pass === 1) break;
      g.strokeStyle = pass === 0 ? (windy ? 'rgba(220,238,255,0.24)' : 'rgba(200,225,250,0.13)') : 'rgba(255,255,255,0.36)';
      g.lineWidth = 1;
      g.beginPath();
      for (var s = 0; s < nS; s++){
        var y = 28 + hash(s * 4.1 + pass * 9.7) * (VH - 66);
        var len = 18 + hash(s * 7.3) * 22 + (windy ? 12 : 0);
        var trav = (timeF * (8 + (s % 3) * 3) * spd + s * 97 + pass * 41) % (VW + 240);
        if (dirRight){
          var xr = -80 + trav;
          g.moveTo(xr, y); g.lineTo(xr - len, y);
          if (pass === 1) { g.moveTo(xr - 34, y + 3); g.lineTo(xr - 34 - len * 0.6, y + 3); }
        } else {
          var x = VW + 80 - trav;
          g.moveTo(x, y); g.lineTo(x + len, y);
          if (pass === 1) { g.moveTo(x + 34, y + 3); g.lineTo(x + 34 + len * 0.6, y + 3); }
        }
      }
      g.stroke();
    }
  }
}
function drawForeground(){
  var g = ctx;
  g.fillStyle = '#04070e';
  // v6: 월드와 함께 지면 끝(흙 타일 밑변)에 붙는다 — 가로에선 예전 그대로 화면 맨 아래(VH)
  var fb = GROUND_Y + 32 + viewOY;
  // bottom-left bush/rock silhouette
  for (var i = 0; i < 5; i++){
    var w = 60 - i * 8;
    g.fillRect(0, fb - 10 - i * 4, w, 4);
  }
  for (var j = 0; j < 4; j++){
    var w2 = 54 - j * 9;
    g.fillRect(VW - w2, fb - 8 - j * 4, w2, 4);
  }
}

/* ============================================================
   13. RENDER — HUD & OVERLAYS
   ============================================================ */
function drawHUD(){
  var g = ctx;
  g.fillStyle = 'rgba(4,6,14,0.88)'; g.fillRect(0, 0, VW, HUD_H);
  g.fillStyle = '#1c2b4a'; g.fillRect(0, HUD_H - 1, VW, 1);

  g.textBaseline = 'middle'; g.textAlign = 'left';
  g.font = '8px ' + F_EN; g.fillStyle = '#f4f7ff';
  g.fillText('SCORE ' + pad6(score), 6, 13);

  // armor
  g.globalAlpha = player.armor > 0 ? 1 : 0.35;
  g.drawImage(IMG.armor_1x, 146, 6);
  g.globalAlpha = 1;
  g.font = '8px ' + F_EN; g.fillStyle = player.armor > 0 ? '#bfe3ff' : '#ff6b7a';
  g.fillText('x' + player.armor, 165, 13);

  // weapon box
  var bx = 196, by = 2, bs = 22;
  g.fillStyle = 'rgba(20,30,54,0.92)'; g.fillRect(bx, by, bs, bs);
  g.strokeStyle = '#f4f7ff'; g.lineWidth = 1; g.strokeRect(bx + 0.5, by + 0.5, bs - 1, bs - 1);
  if (player.weapon === 'PEG'){
    g.drawImage(IMG.peg_1x, bx + 3, by + 8);
  } else if (player.weapon === 'TORCH'){
    var fr = [IMG.flame_0, IMG.flame_1, IMG.flame_2][Math.floor(timeF / 4) % 3];
    g.drawImage(fr, bx + 2, by + 6);
  } else {
    g.drawImage(IMG.hammer_1x, bx + 4, by + 5);
  }
  g.font = '7px ' + F_EN; g.fillStyle = '#ffd23f';
  g.fillText(player.weapon, bx + bs + 5, 13);

  // wind
  var wp = windPower();
  var wcol = wp > 0 ? '#ff5d5d' : (wind.mode === 'warn' ? (((timeF >> 3) & 1) ? '#ff5d5d' : '#ffc0c0') : '#9fc4dd');
  var wn = (wind.mode === 'calm' && wind.extraT <= 0) ? 'WIND  4M/S' : 'WIND 19M/S';
  if (state === 'intro'){
    if (introT < INTRO_T.SHAKE){ wn = 'WIND  3M/S'; wcol = '#9fc4dd'; }
    else { wn = 'WIND 19M/S'; wcol = (((introT - INTRO_T.SHAKE) >> 2) % 2 === 0) ? '#ffffff' : '#ff5d5d'; }
  } else if (boss && (boss.mode === 'gust_push' || boss.mode === 'gust_pull')){
    wn = 'WIND 30M/S';
    wcol = (boss.modeT < gustTeleNow()) ? (((boss.modeT >> 2) % 2) === 0 ? '#ff5d5d' : '#ffc0c0') : (((boss.modeT % 8) < 4) ? '#ff5d5d' : '#ffffff');
  }
  g.textAlign = 'right'; g.font = '8px ' + F_EN; g.fillStyle = wcol;
  g.fillText(wn, VW - 6, 13);
  g.textAlign = 'left';
}

function drawBossBar(){
  if (!boss || state !== 'play') return;
  var g = ctx;
  var wBar = FILL ? Math.min(260, VW - 130) : 260;   // v5: 좁은 세로 화면에선 우상단 버튼과 겹치지 않게 살짝 줄임
  var x0 = hudCX() - wBar / 2, y0 = HUD_H + 3;
  g.fillStyle = 'rgba(4,6,14,0.82)'; g.fillRect(x0, y0, wBar, 18);
  g.fillStyle = '#2a3a5c'; g.fillRect(x0, y0, wBar, 1); g.fillRect(x0, y0 + 17, wBar, 1);
  g.font = '700 10px ' + F_KR; g.textBaseline = 'middle'; g.textAlign = 'left';
  g.fillStyle = boss.enraged ? '#ffb3b3' : '#d6f2ff';
  g.fillText('바람의 괴물', x0 + 6, y0 + 9);
  var bx = x0 + 70, bw = wBar - 78, by = y0 + 5, bh = 8;
  g.fillStyle = boss.enraged ? '#170f26' : '#0d1a24'; g.fillRect(bx, by, bw, bh);
  var ratio = clamp(boss.hp / boss.maxhp, 0, 1);
  g.fillStyle = boss.flash > 0 ? '#ffffff' : (boss.enraged ? '#9b5bff' : '#35c8e8');
  g.fillRect(bx, by, Math.round(bw * ratio), bh);
  g.fillStyle = boss.enraged ? 'rgba(226,205,255,0.55)' : 'rgba(190,246,255,0.55)';
  g.fillRect(bx, by, Math.round(bw * ratio), 2);
  // 50% 지점(분노 2페이즈 경계) 눈금
  g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(Math.round(bx + bw * 0.5), by - 1, 1, bh + 2);
  g.strokeStyle = '#f4f7ff'; g.lineWidth = 1; g.strokeRect(bx - 0.5, by - 0.5, bw + 1, bh + 1);
}
function drawBossCue(){
  if (!boss || state !== 'play') return;
  var g = ctx;
  var b = boss;
  if (b.mode !== 'gust_push' && b.mode !== 'gust_pull') return;
  var push = (b.mode === 'gust_push');
  var active = b.modeT > gustTeleNow();
  var label = push ? '<< 30M/S 돌풍!' : '흡입 >>!';
  var col = push ? '#ff7a5c' : '#7fe7ff';
  var y = 60;
  var cx = hudCX();
  g.fillStyle = 'rgba(4,6,14,0.64)'; g.fillRect(cx - 94, y - 12, 188, 24);
  g.fillStyle = col; g.fillRect(cx - 94, y - 12, 188, 1); g.fillRect(cx - 94, y + 11, 188, 1);
  var k = (b.modeT >> 2) % 2;
  txt(g, label, cx, y, 12, active ? '#ffffff' : (k ? col : '#ffe9e2'), '#0a0d18', F_KR, 'center', true);
  // 방향 화살표 (진행 방향으로 흐르는 삼각형)
  var ph = (timeF >> 1) % 3;
  for (var i = 0; i < 3; i++){
    var lit = (i === ph);
    var ax = push ? (cx - 82 - i * 4) : (cx + 82 + i * 4);
    var acol = lit ? '#ffffff' : col;
    if (push){
      g.fillStyle = acol;
      g.beginPath(); g.moveTo(ax - 4, y); g.lineTo(ax + 2, y - 4); g.lineTo(ax + 2, y + 4); g.closePath(); g.fill();
    } else {
      g.fillStyle = acol;
      g.beginPath(); g.moveTo(ax + 4, y); g.lineTo(ax - 2, y - 4); g.lineTo(ax - 2, y + 4); g.closePath(); g.fill();
    }
  }
}
function drawWarning(){
  if (warningT <= 0) return;
  var g = ctx;
  var oy = ovShift();
  var blink = (warningT >> 3) % 2 === 0;
  g.fillStyle = 'rgba(60,0,6,0.55)'; g.fillRect(0, 96 + oy, VW, 62);
  g.fillStyle = '#ff3b4e'; g.fillRect(0, 96 + oy, VW, 2); g.fillRect(0, 156 + oy, VW, 2);
  if (blink) txt(g, 'WARNING', VW / 2, 114 + oy, 14, '#ff4757', '#2a0008', F_EN);
  txt(g, '바람의 괴물', VW / 2, 138 + oy, 20, '#ffd23f', '#2a0008', F_KR, 'center', true);
}

function drawTitleOverlay(){
  var g = ctx;
  var sy = ovShift();                       // v5: 세로 확장 화면에선 제목 블록을 화면 중앙으로 (가로 0)
  var grd = g.createLinearGradient(0, 0, 0, VH);
  if (sy > 0){
    // 확장 하늘 위(Y)는 살짝만 어둡게 → 제목 뒤 진하게 → 장면 밴드 위는 투명 → 바닥만 기존처럼 은은하게
    var f = function(y){ return clamp(y / VH, 0, 1); };
    grd.addColorStop(0, 'rgba(3,5,12,0.22)');
    grd.addColorStop(f(sy * 0.60), 'rgba(3,5,12,0.22)');
    grd.addColorStop(f(sy + 8), 'rgba(3,5,12,0.80)');
    grd.addColorStop(f(sy + 121), 'rgba(3,5,12,0.42)');
    grd.addColorStop(f(sy + 167), 'rgba(3,5,12,0.0)');
    grd.addColorStop(f(sy + 194), 'rgba(3,5,12,0.0)');
    grd.addColorStop(f(sy + 270), 'rgba(3,5,12,0.55)');
    grd.addColorStop(1, 'rgba(3,5,12,0.55)');
  } else {
    grd.addColorStop(0, 'rgba(3,5,12,0.82)'); grd.addColorStop(0.45, 'rgba(3,5,12,0.42)');
    grd.addColorStop(0.62, 'rgba(3,5,12,0.0)'); grd.addColorStop(0.72, 'rgba(3,5,12,0.0)'); grd.addColorStop(1, 'rgba(3,5,12,0.55)');
  }
  g.fillStyle = grd; g.fillRect(0, 0, VW, VH);
  g.save(); g.translate(0, sy);

  txt(g, 'OTG 마계촌', VW / 2, 46, 33, '#ffd23f', '#1c0f00', F_KR, 'center', true);
  txt(g, '황포의 밤', VW / 2, 82, 22, '#f4f7ff', '#0a1020', F_KR, 'center', true);
  g.fillStyle = '#ffd23f'; g.fillRect(VW / 2 - 120, 98, 240, 1);
  g.fillStyle = '#3c5688'; g.fillRect(VW / 2 - 90, 102, 180, 1);
  txt(g, "GHOSTS 'N GOBLINS OF HWANGPO BAY", VW / 2, 114, 6, '#8fb8e0', '#05070f', F_EN);

  // start band
  g.fillStyle = 'rgba(3,5,12,0.72)'; g.fillRect(0, 142, VW, 76);
  g.fillStyle = '#2a3f68'; g.fillRect(0, 142, VW, 1); g.fillRect(0, 217, VW, 1);
  if ((timeF >> 4) % 2 === 0) txt(g, 'PRESS START', VW / 2, 160, 11, '#ffffff', '#000000', F_EN);
  txt(g, '화면을 탭하거나 START 버튼', VW / 2, 184, 11, '#ffd23f', '#000000', F_KR);
  txt(g, '← → 이동 · ↓ 앉기(강풍 버티기) · Z 점프 · X 공격 · C 교체', VW / 2, 202, 10, '#cfe2ff', '#000000', F_KR);

  var recStr = 'HI ' + pad6(records.score);
  if (records.time != null) recStr += '  BEST ' + fmtTime(records.time);
  recStr += '  CLEARS ' + (records.clears || 0);
  g.fillStyle = 'rgba(3,5,12,0.7)'; g.fillRect(0, 240, VW, 20);
  g.font = '7px ' + F_EN; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#cfe2ff';
  g.fillText(recStr, VW / 2, 250);
  g.restore();
}

function drawIntroLanternGlow(g, tn){
  // 0.0~0.9초: 텐트 문틈으로 새어 나오는 따뜻한 랜턴 불빛
  if (introT >= INTRO_T.SHAKE) return;
  var baseY = GROUND_Y;
  var pulse = 0.72 + 0.28 * Math.sin(worldT * 0.16);
  var dx = tn.x + 6, dh = Math.round(tn.h * 0.58);
  g.fillStyle = 'rgba(255,186,84,' + (0.55 * pulse).toFixed(2) + ')';
  g.fillRect(dx - 5, baseY - dh + 2, 10, dh - 2);
  g.fillStyle = 'rgba(255,226,150,' + (0.85 * pulse).toFixed(2) + ')';
  g.fillRect(dx - 3, baseY - dh + 6, 6, 8);
  g.fillStyle = 'rgba(255,246,205,' + (0.95 * pulse).toFixed(2) + ')';
  g.fillRect(dx - 1, baseY - dh + 9, 2, 3);
  // 바닥에 비치는 빛 웅덩이
  g.fillStyle = 'rgba(255,176,74,' + (0.16 * pulse).toFixed(2) + ')';
  for (var i = 0; i < 4; i++) g.fillRect(dx - 16 + i * 8, baseY - 2 + i, 40 - i * 8, 2);
}
function drawIntroOverlay(){
  var g = ctx;
  if ((timeF >> 5) % 2 === 0){
    txt(g, '아무 키나 탭 → 건너뛰기', VW - 8, VH - 16, 9, '#cfe2ff', '#000000', F_KR, 'right');
  }
  if (introFlags.popped && introT < INTRO_T.POP + 44 && player && !player.onGround){
    var k = introT - INTRO_T.POP;
    var bobY = Math.round(Math.sin(k * 0.5) * 2);
    txt(g, '!', Math.round(player.x), Math.round(player.y - 72 + bobY + viewOY), 22, '#ffd23f', '#1a0d00', F_EN);
  }
}
function drawPauseOverlay(){
  var g = ctx;
  var sy = ovShift();
  g.fillStyle = 'rgba(3,5,12,0.74)'; g.fillRect(0, 0, VW, VH);
  g.save(); g.translate(0, sy);
  txt(g, 'PAUSED', VW / 2, 100, 14, '#ffd23f', '#000', F_EN);
  txt(g, '일시정지', VW / 2, 128, 20, '#f4f7ff', '#000', F_KR, 'center', true);
  txt(g, 'P / Esc / II 버튼 / 화면 탭 → 계속', VW / 2, 160, 11, '#cfe2ff', '#000', F_KR);
  g.restore();
}

function drawGameOverOverlay(){
  var g = ctx;
  var sy = ovShift();
  g.fillStyle = 'rgba(22,3,8,0.76)'; g.fillRect(0, 0, VW, VH);
  g.save(); g.translate(0, sy);
  txt(g, 'GAME OVER', VW / 2, 90, 16, '#ff5d6c', '#2a0006', F_EN);
  txt(g, '패딩도 내복도 다 털렸다…', VW / 2, 118, 12, '#ffd7d7', '#2a0006', F_KR);
  g.fillStyle = 'rgba(8,12,24,0.85)'; g.fillRect(VW / 2 - 110, 136, 220, 44);
  g.strokeStyle = '#5a2a34'; g.lineWidth = 1; g.strokeRect(VW / 2 - 110 + 0.5, 136 + 0.5, 219, 43);
  g.textBaseline = 'middle'; g.textAlign = 'center';
  g.font = '8px ' + F_EN; g.fillStyle = '#f4f7ff';
  g.fillText('SCORE ' + pad6(score), VW / 2, 150);
  g.fillStyle = '#9fc4dd'; g.fillText('HI-SCORE ' + pad6(records.score), VW / 2, 168);
  if (newRecordAtDeath && (timeF >> 3) % 2 === 0){
    txt(g, 'NEW RECORD!', VW / 2, 196, 9, '#ffd23f', '#000', F_EN);
  }
  txt(g, 'RETRY: 아래 버튼 / X · Enter / 화면 탭', VW / 2, 228, 10, '#cfe2ff', '#000', F_KR);
  g.restore();
}

function drawClearOverlay(){
  var g = ctx;
  if (!clearInfo) return;
  var sy = ovShift();
  g.fillStyle = 'rgba(3,6,16,0.8)'; g.fillRect(0, 0, VW, VH);
  g.save(); g.translate(0, sy);
  txt(g, 'STAGE CLEAR!', VW / 2, 38, 14, '#ffd23f', '#1c0f00', F_EN);
  txt(g, '황포의 밤 · 바람의 괴물 격파', VW / 2, 58, 12, '#cfe2ff', '#000', F_KR);

  var x0 = VW / 2 - 135, y0 = 70, w = 270, h = 138;
  g.fillStyle = 'rgba(8,14,28,0.92)'; g.fillRect(x0, y0, w, h);
  g.strokeStyle = '#3c5688'; g.lineWidth = 1; g.strokeRect(x0 + 0.5, y0 + 0.5, w - 1, h - 1);
  g.fillStyle = '#ffd23f';
  g.fillRect(x0 + 2, y0 + 2, 4, 4); g.fillRect(x0 + w - 6, y0 + 2, 4, 4); g.fillRect(x0 + 2, y0 + h - 6, 4, 4); g.fillRect(x0 + w - 6, y0 + h - 6, 4, 4);

  var rows = [
    ['SCORE', pad6(clearInfo.score), clearInfo.newScore],
    ['CLEAR TIME', fmtTime(clearInfo.timeMs), clearInfo.newTime],
    ['ARMOR BONUS', (clearInfo.armorKept ? '+1000' : '+0'), false],
    ['BEST SCORE', pad6(records.score), false],
    ['BEST TIME', (records.time != null ? fmtTime(records.time) : '--:--'), false],
    ['CLEARS', String(clearInfo.clears), false]
  ];
  for (var i = 0; i < rows.length; i++){
    var y = y0 + 20 + i * 19;
    g.textAlign = 'left'; g.textBaseline = 'middle';
    g.font = '700 11px ' + F_KR; g.fillStyle = '#9fb6dd';
    g.fillText(rows[i][0], x0 + 14, y);
    g.textAlign = 'right'; g.font = '8px ' + F_EN;
    g.fillStyle = (i === 0 || i === 2) ? '#ffd23f' : '#f4f7ff';
    g.fillText(rows[i][1], x0 + w - 14, y);
    if (rows[i][2]){
      g.textAlign = 'left'; g.font = '6px ' + F_EN; g.fillStyle = ((timeF >> 3) % 2 === 0) ? '#ff5d5d' : '#ffb0b0';
      g.fillText('NEW!', x0 + 128, y - 1);
    }
  }
  g.textAlign = 'center';
  txt(g, 'RETRY: 아래 버튼 / X · Enter / 화면 탭', VW / 2, 232, 10, '#cfe2ff', '#000', F_KR);
  g.restore();
}

/* ============================================================
   14. RENDER MAIN
   ============================================================ */
function render(){
  var g = ctx;
  g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, VW, VH);

  var camX = cam.x;
  g.save();
  if (shakeT > 0){
    var m = shakeMag * (shakeT / 26 + 0.3);
    g.translate(Math.round(rand(-m, m)), Math.round(rand(-m, m)));
  }
  drawBackdrops(camX);
  // pine layers (v5: 세로 모드에선 확장 하늘만큼 아래로 — 설계 y + viewOY)
  drawPineLayer(camX, 0.5, PINES_BACK, 234 + viewOY, 1.0, '#08150f', '#0b1c14', '#123024', pineUpB);
  drawPineLayer(camX, 0.82, PINES_FRONT, 240 + viewOY, 1.15, '#0c2118', '#0f2a1e', '#1c4630', pineUpF);

  if (state === 'title'){
    // decorative hero standing by the tent
    var him = IMG.hero_idle;
    g.drawImage(him, Math.round(84 - camX - him.width / 2), GROUND_Y + viewOY - him.height);
  }
  drawWorld(camX);
  g.restore();

  // v6: 흔들림(shake)으로 월드가 몇 px 밀려도 캔버스 맨 아래 컨트롤러 경계 그림자 2px는 화면에 고정으로 보장
  if (LIFT > 0){ g.fillStyle = '#0d0a09'; g.fillRect(0, VH - 2, VW, 2); }

  drawWeather();
  drawForeground();
  if (flashA > 0){
    g.fillStyle = 'rgba(255,255,255,' + flashA.toFixed(2) + ')';
    g.fillRect(0, 0, VW, VH);
  }

  if (state === 'title'){
    drawTitleOverlay();
  } else {
    drawHUD();
    drawBossBar();
    drawBossCue();
    drawWarning();
    if (state === 'intro') drawIntroOverlay();
    else if (state === 'pause') drawPauseOverlay();
    else if (state === 'gameover') drawGameOverOverlay();
    else if (state === 'clear') drawClearOverlay();
  }
}

/* ============================================================
   15. MAIN LOOP & BOOT
   ============================================================ */
buildPrerenders();
setState('title');

var lastT = performance.now();
var acc = 0;
function frame(now){
  requestAnimationFrame(frame);
  var dt = now - lastT;
  lastT = now;
  if (dt > 120) dt = 120;
  acc += dt;
  var guard = 0;
  while (acc >= STEP_MS && guard++ < 5){
    step();
    acc -= STEP_MS;
  }
  if (acc > STEP_MS * 5) acc = 0;
  if (state === 'gameover' || state === 'clear'){ /* overT advanced in step */ }
  render();
  AudioSys.bgmUpdate(state);
}
requestAnimationFrame(frame);

/* debug / test hooks (harmless) */
window.__OTG = {
  start: startGame,
  title: goTitle,
  warp: function(x){ player.x = x; player.y = GROUND_Y; cam.x = clamp(x - 150, 0, CAM_MAX); },
  bossNow: function(){ player.x = CAM_MAX + 60; cam.x = CAM_MAX; triggerBoss(); },
  god: function(on){ player.iframe = on ? 90000 : 0; },
  setArmor: function(v){ player.armor = v; },
  give: function(w){ if (player.weapons.indexOf(w) < 0) player.weapons.push(w); player.weapon = w; },
  hurt: function(){ player.iframe = 0; hurtPlayer(1, player.x + 12); },
  hurtBoss: function(d){ hitBoss(d == null ? 5 : d); },
  snapshot: function(){
    return { state: state, score: score, armor: player ? player.armor : null, weapon: player ? player.weapon : null,
      vw: VW, vh: VH, oy: viewOY, lift: LIFT, groundLift: GROUND_LIFT, portrait: PORTRAIT, fill: FILL, camMax: CAM_MAX, wide: document.body.classList.contains('wide'),
      px: player ? Math.round(player.x) : 0, py: player ? Math.round(player.y) : 0, camx: Math.round(cam.x),
      enemies: enemies.length, bossHp: boss ? boss.hp : null, bossMode: boss ? boss.mode : null,
      wind: wind.mode, windExtra: wind.extraT, timeF: timeF, gameFrames: gameFrames, proj: projectiles.length,
      overT: overT, weapons: player ? player.weapons.join('/') : '', iframe: player?player.iframe:0, dead: player?player.dead:false, deathT: player?player.deathT:0, hitstop: hitstop, shakeT: shakeT,
      introT: introT, launched: introFlags.launched, popped: introFlags.popped, shock: player ? player.introShock : 0, onGround: player ? player.onGround : true,
      bossEnraged: boss ? !!boss.enraged : false, bossMax: boss ? boss.maxhp : null, bossModeT: boss ? boss.modeT : 0, bossDebris: bossDebris.length, bossShots: bossShots.length, tornadoShots: bossShots.filter(function(o){ return o.kind === 'tornado'; }).length, skyBolts: 0, bossPatIdx: boss ? boss.patIdx : -1, idleDur: boss ? boss.idleDur : 0, torSecond: boss ? !!boss.torSecond : false, flashA: Math.round(flashA * 100) / 100,
      crouch: player ? !!player.crouch : false, ph: player ? player.h : 0, vx: player ? Math.round(player.vx * 100) / 100 : 0,
      gust: windPower(), debris: windDebris.length, debrisKinds: windDebris.map(function(o){ return o.kind; }).join(','),
      crowd: windDebris.filter(function(o){ return o.kind === 'camper' || o.kind === 'dog'; }).length,
      crowdInfo: windDebris.filter(function(o){ return o.kind === 'camper' || o.kind === 'dog'; }).map(function(o){ return o.kind + ':' + (o.style) + ':' + Math.round(o.x) + ':' + Math.round(o.y); }).join(','),
      tentsAway: TENTS.filter(function(t){ return !!t.away; }).length,
      pinesUp: pineUpB.filter(function(v){ return v > 0; }).length + pineUpF.filter(function(v){ return v > 0; }).length };
  },
  windGust: function(t){ wind.mode = 'gust'; wind.t = t || 156; wind.nextIn = 99999; },
  windWarn: function(){ wind.mode = 'warn'; wind.t = 68; wind.nextIn = 99999; },
  windCalm: function(){ wind.mode = 'calm'; wind.t = 0; wind.nextIn = 99999; wind.extraT = 0; },
  windExtra: function(t){ wind.extraT = t == null ? 150 : t; },
  setDown: function(on){ input.down = !!on; },
  step: function(n){ for (var i = 0; i < (n || 1); i++) step(); },
  records: function(){ return records; },
  clearNow: function(){ if (boss){ boss.hp = 1; hitBoss(1); } },
  intro: startIntro,
  skipIntro: skipIntro,
  enrage: function(){ if (boss && !boss.enraged){ enterRage(); } },
  bossGust: function(dir){ if (boss){ startBossPattern(dir === 'pull' ? 'gust_pull' : 'gust_push'); } },
  crowdBurst: function(dir){ for (var i = 0; i < 6; i++) spawnCrowd(dir || -1, false); },
  freezeBoss: function(){ if (boss){ boss.mode = 'hold'; boss.modeT = 0; } },
  spawnTornado: function(enraged){ if (boss){ spawnFanTornado(!!enraged, 0); } },
  bossTentOnce: function(lane, tx){ if (boss){ tossTentBarrage(0, lane, tx); } },
  clearEnemies: function(){ enemies.length = 0; },
  projInfo: function(){ return projectiles.map(function(o){ return { kind: o.kind, x: Math.round(o.x), y: Math.round(o.y), vx: Math.round(o.vx * 10) / 10 }; }); },
  killProjectiles: function(){ projectiles.length = 0; },
  bossFan: function(){ if (boss){ startBossPattern('fan_tornado'); } },
  bossTent: function(){ if (boss){ startBossPattern('tent_barrage'); } },
  setBossHp: function(v){ if (boss){ boss.hp = v; } },
  place: function(x){ if (player){ player.x = x; player.y = GROUND_Y; player.vy = 0; player.onGround = true; } },
  bossDebrisInfo: function(){ return bossDebris.map(function(o){ return { kind: o.kind, lane: o.lane || 'low', x: Math.round(o.x), y: Math.round(o.y), hitDone: !!o.hitDone, bounced: !!o.bounced }; }); },
  bossShotsInfo: function(){ return bossShots.map(function(o){ return { kind: o.kind || 'ember', x: Math.round(o.x), y: Math.round(o.y) }; }); },
  floaterTexts: function(){ return floaters.map(function(f){ return f.text; }); }
};

})();
