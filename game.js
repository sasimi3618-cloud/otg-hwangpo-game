/* OTG 마계촌: 황포의 밤 — 1스테이지 (8/16-bit arcade platformer, single page, 100% local) */
(function(){
'use strict';

/* ============================================================
   1. CONSTANTS & UTILS
   ============================================================ */
var VW = 480, VH = 270;
var GROUND_Y = 238;
var HUD_H = 26;
var WORLD_W = 3300;
var CAM_MAX = WORLD_W - VW;            // 2820
var GRAV = 0.46;
var JUMP_V = -8.1;
var F_KR = "Galmuri11, 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif";
var F_EN = "'Press Start 2P', monospace";
var STEP_MS = 1000 / 60;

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
function applyLayout(){
  var wide = isWideLayout();
  document.body.classList.toggle('wide', wide);
}
window.addEventListener('resize', applyLayout);
window.addEventListener('orientationchange', function(){ setTimeout(applyLayout, 120); });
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
    var on = (stateStr === 'title' || stateStr === 'play' || stateStr === 'clear');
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
var IMG_LIST = ['hero_idle','hero_run','hero_jump','hero_throw','thermal_shock','thermal_panic','thermal_throw',
  'tornado','mosquito','crow','boss','peg','peg_1x','flame_0','flame_1','flame_2','flame_s1','hammer','hammer_1x',
  'crate','armor','armor_1x','ember','leaf'];
var imgLoaded = 0;
for (var ii = 0; ii < IMG_LIST.length; ii++){
  (function(n){
    var im = new Image();
    im.onload = function(){ imgLoaded++; };
    im.onerror = function(){ imgLoaded++; };
    im.src = 'assets/game/' + n + '.png';
    IMG[n] = im;
  })(IMG_LIST[ii]);
}

/* prerender buffers */
var SKY = { canvas: null };
var MOON = { canvas: null };
var GROUND = { canvas: null };
var FC = document.createElement('canvas'); FC.width = 140; FC.height = 140;
var FX = FC.getContext('2d');
FX.imageSmoothingEnabled = false;

function buildPrerenders(){
  // ---- sky ----
  var c = document.createElement('canvas'); c.width = VW; c.height = VH; var g = c.getContext('2d');
  var bands = ['#060a16','#081022','#0b152c','#0e1b38','#112246','#142955','#173163','#1a396d'];
  for (var i = 0; i < bands.length; i++){
    g.fillStyle = bands[i]; g.fillRect(0, i * 22, VW, 22);
    if (i < bands.length - 1){
      g.fillStyle = bands[i + 1];
      for (var y = i * 22 + 16; y < i * 22 + 22; y += 2){
        for (var x = ((y >> 1) & 1) * 2; x < VW; x += 4) g.fillRect(x, y, 2, 2);
      }
    }
  }
  g.fillStyle = bands[bands.length - 1]; g.fillRect(0, bands.length * 22, VW, VH - bands.length * 22);
  SKY.canvas = c;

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
var state = 'title';            // title | play | pause | gameover | clear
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

function makePlayer(){
  return {
    x: 46, y: GROUND_Y, w: 14, h: 28, vx: 0, vy: 0, facing: 1, onGround: true, coyote: 0,
    ducking: false, armor: 1, iframe: 0, hurtT: 0, dead: false, deathT: 0, deadVx: 0, deadVy: 0, deadX: 0, deadY: 0,
    weapon: 'PEG', weapons: ['PEG'], cool: 0, attackAnim: 0, torchCd: 0, torchAnim: 0, dropT: 0
  };
}

var TITLE_CAM = 20;
function resetWorld(){
  score = 0; killCount = 0; hitstop = 0; shakeT = 0; flashA = 0; warningT = 0;
  gameFrames = 0;
  player = makePlayer();
  enemies = []; projectiles = []; particles = []; floaters = [];
  crates = CRATE_DEFS.map(function(c){ return { x: c.x, item: c.item, opened: false }; });
  boss = null; bossShots = []; bossCols = [];
  wind = { mode: 'calm', t: 0, nextIn: 250, extraT: 0 };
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
  if (state === 'title'){ startGame(); }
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
    if (!e.repeat){ if (state === 'play' || state === 'pause') requestPause(); else if (state !== 'title') secondaryAction(); }
    return;
  }
  if (code === 'KeyM'){ if (!e.repeat) toggleSound(); return; }
  if (state === 'title'){
    if ((code === 'Enter' || code === 'Space' || code === 'KeyZ' || code === 'KeyX') && !e.repeat){ e.preventDefault(); startGame(); }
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
  if (document.hidden && state === 'play') setState('pause');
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
  if (state === 'title'){ startGame(); }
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
  return { x: boss.x - 44, y: GROUND_Y - 110, w: 88, h: 100 };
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

  // duck
  var wantDuck = input.down && p.onGround;
  p.ducking = wantDuck;
  p.h = wantDuck ? 16 : 28;

  // horizontal control
  var dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  var move = p.ducking ? 0 : dir;
  if (dir !== 0 && !p.ducking) p.facing = dir;
  var wp = windPower();
  var windMul = wp > 0 ? 0.72 : 1;
  if (move !== 0){
    p.vx += move * (p.onGround ? 0.5 : 0.34);
    var maxV = 2.3 * windMul;
    if (p.vx > maxV) p.vx = maxV;
    if (p.vx < -maxV) p.vx = -maxV;
  } else {
    var fr = p.onGround ? 0.44 : 0.08;
    if (p.vx > 0) p.vx = Math.max(0, p.vx - fr);
    else if (p.vx < 0) p.vx = Math.min(0, p.vx + fr);
  }
  // wind push
  if (wp > 0){
    if (!p.onGround) p.vx -= 0.034 * wp;
    else p.vx -= 0.012 * wp;
  }

  // jump (coyote + buffer + variable height)
  if (input.jumpBuf > 0) input.jumpBuf--;
  if (input.jumpPress){ input.jumpPress = false; input.jumpBuf = 7; }
  if (input.jumpBuf > 0 && (p.onGround || p.coyote > 0)){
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
  if (p.weapon === 'PEG'){
    p.cool = 16; p.attackAnim = 10;
    projectiles.push({ kind:'peg', x: p.x + f * 10, y: p.y - 19, vx: 5.6 * f, vy: 0, grav: 0, life: 70, dmg: 2, pierce: 0 });
    sfx.peg();
  } else if (p.weapon === 'HAMMER'){
    p.cool = 40; p.attackAnim = 14;
    projectiles.push({ kind:'hammer', x: p.x + f * 10, y: p.y - 22, vx: 3.5 * f, vy: -4.9, grav: 0.26, life: 150, dmg: 4, pierce: 2, rot: 0 });
    sfx.hammer();
  }
}

function torchFire(){
  var p = player, f = p.facing;
  if (p.torchAnim <= 0){
    p.torchAnim = 2;
    particles.push({ kind:'flame', x: p.x + f * 15 + rand(-2, 2), y: p.y - 20 + rand(-5, 4), vx: f * (1.9 + Math.random() * 0.9), vy: rand(-0.3, 0.3), life: 15, max: 15, frame: Math.floor(Math.random() * 3) });
    if (Math.random() < 0.3) particles.push({ kind:'spark', x: p.x + f * 20, y: p.y - 22 + rand(-6, 4), vx: f * (1.6 + Math.random()), vy: rand(-0.8, -0.1), grav: 0.0, life: 12, max: 12, col: Math.random() < 0.5 ? '#ffd23f' : '#ff8a2a', size: 2 });
  }
  p.attackAnim = 6;
  if (p.torchCd <= 0){
    p.torchCd = 5;
    var rx = f > 0 ? p.x + 2 : p.x - 56;
    var r = { x: rx, y: p.y - 34, w: 54, h: 36 };
    for (var i = 0; i < enemies.length; i++){
      var e = enemies[i];
      if (!e.dead && e.hitCd <= 0 && rectsOverlap(r, enemyBox(e))) damageEnemy(e, 1);
    }
    if (bossHittable() && boss.hitCd <= 0 && rectsOverlap(r, bossBox())) hitBoss(1);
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
    particles.push({ kind:'leaf', x: cam.x + VW + 12, y: 36 + Math.random() * 196, vx: -(3.2 + Math.random() * 1.9), vy: rand(-0.35, 0.35), life: 220, t: Math.random() * 100, flip: Math.random() < 0.5 });
  }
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

/* ---------- boss ---------- */
function triggerBoss(){
  if (boss) return;
  boss = { x: CAM_MAX + VW + 80, baseX: CAM_MAX + VW - 136, y: 0, hp: 30, maxhp: 30, flash: 0, hitCd: 0, t: 0,
    mode: 'enter', modeT: 0, patIdx: -1, dashX: 0, dead: false, expAcc: 0 };
  wind.mode = 'calm'; wind.t = 0; wind.extraT = 0;
  sfx.boltWarn();
}
function hitBoss(dmg){
  if (!bossHittable() || !boss) return;
  boss.hp -= dmg; boss.flash = 8; boss.hitCd = 10;
  sfx.bossHit();
  if (boss.hp <= 0){
    boss.hp = 0; boss.mode = 'dying'; boss.modeT = 0; boss.expAcc = 0;
    score += 5000; killCount++;
    floater('+5000', boss.x, GROUND_Y - 140, '#ffd23f', 'en');
    hitstop = 16; shake(12, 40); flashA = 0.5;
    sfx.bossExplode();
  }
}
function easeIO(k){ return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; }

function startBossPattern(idx){
  var b = boss;
  var enraged = b.hp <= b.maxhp * 0.4;
  if (idx === 0){ b.mode = 'fan_wind'; b.modeT = 0; }
  else if (idx === 1){
    b.mode = 'bolt_warn'; b.modeT = 0;
    bossCols = [];
    var n = enraged ? 5 : 4;
    var base = clamp(player.x, cam.x + 22, cam.x + VW - 22);
    for (var i = 0; i < n; i++){
      var x = i === 0 ? base : clamp(base + rand(-96, 96), cam.x + 18, cam.x + VW - 18);
      var tries = 0;
      while (tries++ < 8 && bossCols.some(function(c){ return Math.abs(c.x - x) < 22; })){
        x = clamp(base + rand(-110, 110), cam.x + 18, cam.x + VW - 18);
      }
      bossCols.push({ x: x, hit: false });
    }
    sfx.boltWarn();
  } else {
    b.mode = 'dash_in'; b.modeT = 0;
    b.dashX = cam.x + 150;
    wind.extraT = 150;
    sfx.gust();
  }
}
function fireFan(n){
  var b = boss;
  var ox = b.x - 20, oy = GROUND_Y - 62;
  var enraged = b.hp <= b.maxhp * 0.4;
  for (var i = 0; i < n; i++){
    var a = Math.PI + (i - (n - 1) / 2) * 0.30;
    var sp = (enraged ? 2.35 : 2.05) - Math.abs(i - (n - 1) / 2) * 0.07;
    bossShots.push({ x: ox, y: oy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.45, life: 220 });
  }
  burst(ox, oy, 12, ['#ff9f1c', '#ffd23f', '#e63946', '#fff3b0'], { sp: 1.8, up: 1.6, size: 2 });
  shake(3, 10);
  sfx.fire();
}
function strikeBolt(){
  flashA = 0.55; shake(6, 14);
  sfx.thunder();
  for (var i = 0; i < bossCols.length; i++){
    var c = bossCols[i];
    burst(c.x, GROUND_Y - 4, 10, ['#ffffff', '#7fe7ff', '#ffd23f'], { sp: 2.4, up: 2.6, size: 2 });
  }
}

function updateBoss(){
  if (!boss) return;
  var b = boss;
  b.t++;
  if (b.flash > 0) b.flash--;
  if (b.hitCd > 0) b.hitCd--;
  var enraged = b.hp <= b.maxhp * 0.4;

  if (b.mode === 'enter'){
    b.modeT++;
    var k = Math.min(1, b.modeT / 62);
    b.x = b.baseX + (1 - easeIO(k)) * 190;
    if (k >= 1){ b.x = b.baseX; b.mode = 'warning'; b.modeT = 0; warningT = 112; }
  } else if (b.mode === 'warning'){
    b.modeT++;
    warningT = Math.max(0, 112 - b.modeT);
    if (b.modeT >= 112){ b.mode = 'idle'; b.modeT = 0; b.patIdx = -1; }
  } else if (b.mode === 'idle'){
    b.modeT++;
    if (b.modeT >= (enraged ? 26 : 50)){ b.patIdx = (b.patIdx + 1) % 3; startBossPattern(b.patIdx); }
  } else if (b.mode === 'fan_wind'){
    b.modeT++;
    if (b.modeT >= (enraged ? 38 : 46)){ fireFan(enraged ? 5 : 3); b.mode = 'fan_rec'; b.modeT = 0; }
  } else if (b.mode === 'fan_rec'){
    b.modeT++;
    if (b.modeT >= 28){ b.mode = 'idle'; b.modeT = 0; }
  } else if (b.mode === 'bolt_warn'){
    b.modeT++;
    if (b.modeT >= 54){ strikeBolt(); b.mode = 'bolt_strike'; b.modeT = 0; }
  } else if (b.mode === 'bolt_strike'){
    b.modeT++;
    // damage check
    var pb = playerBox();
    for (var i = 0; i < bossCols.length; i++){
      var c = bossCols[i];
      if (!c.hit && rectsOverlap(pb, { x: c.x - 7, y: 0, w: 14, h: GROUND_Y })){ hurtPlayer(c.x + (player.x < c.x ? 10 : -10)); c.hit = true; }
    }
    if (b.modeT >= 18){ b.mode = 'idle'; b.modeT = 0; }
  } else if (b.mode === 'dash_in'){
    b.modeT++;
    if (b.modeT > 22){
      var kk = Math.min(1, (b.modeT - 22) / 42);
      b.x = b.baseX + (b.dashX - b.baseX) * easeIO(kk);
      if (Math.random() < 0.5) particles.push({ kind:'smoke', x: b.x + rand(20, 50), y: GROUND_Y - rand(10, 90), vx: rand(1, 3), vy: rand(-0.4, 0.4), life: 16, max: 16, size: 6, col: '#8ea7c4' });
      if (kk >= 1){ b.mode = 'dash_hover'; b.modeT = 0; }
    }
  } else if (b.mode === 'dash_hover'){
    b.modeT++;
    if (b.modeT >= 34){ b.mode = 'dash_back'; b.modeT = 0; }
  } else if (b.mode === 'dash_back'){
    b.modeT++;
    var kb = Math.min(1, b.modeT / 46);
    b.x = b.dashX + (b.baseX - b.dashX) * easeIO(kb);
    if (kb >= 1){ b.x = b.baseX; b.mode = 'idle'; b.modeT = 0; }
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
    if (b.modeT >= 112){ finishClear(); }
  }

  // boss shots
  var pbox = playerBox();
  for (var s = bossShots.length - 1; s >= 0; s--){
    var sh = bossShots[s];
    sh.x += sh.vx; sh.y += sh.vy; sh.vy += 0.012; sh.life--;
    if (sh.life <= 0 || sh.x < cam.x - 20 || sh.y > GROUND_Y - 2 || sh.y < -20){
      if (sh.y > GROUND_Y - 6) burst(sh.x, GROUND_Y - 3, 4, ['#ff9f1c', '#ffd23f', '#e63946'], { sp: 1.4, up: 1.2, size: 2 });
      bossShots.splice(s, 1); continue;
    }
    if (!player.dead && rectsOverlap({ x: sh.x - 5, y: sh.y - 5, w: 10, h: 10 }, pbox)){
      hurtPlayer(sh.x); bossShots.splice(s, 1);
    }
  }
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
  bossShots = [];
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
function drawPine(g, x, baseY, h, c1, c2, c3){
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
      g.fillStyle = (t % 2 === 0) ? c1 : c2;
      g.fillRect(x - half, y, half * 2 + 1, 2);
      if (half > 3){ g.fillStyle = c3; g.fillRect(x - half, y, Math.max(2, half >> 1), 2); }
    }
  }
}
function drawBackdrops(camX){
  var g = ctx;
  g.drawImage(SKY.canvas, 0, 0);
  // stars
  for (var i = 0; i < 64; i++){
    var sx = Math.round(hash(i * 3.1 + 1.3) * VW);
    var sy = Math.round(hash(i * 7.7 + 2.1) * 132 + 4);
    var tw = 0.5 + 0.5 * Math.sin(timeF * 0.05 + i * 1.7);
    g.fillStyle = 'rgba(205,228,255,' + (0.22 + 0.55 * tw).toFixed(2) + ')';
    if (i % 6 === 0) g.fillRect(sx, sy, 2, 2); else g.fillRect(sx, sy, 1, 1);
  }
  // moon
  var mx = 372 - camX * 0.045;
  g.drawImage(MOON.canvas, Math.round(mx - 48), Math.round(44 - 48));
  // distant hills
  g.fillStyle = '#0c1a34';
  g.beginPath(); g.moveTo(0, 180);
  for (var x = 0; x <= VW; x += 8){
    var wx = x + camX * 0.18;
    var y = 158 + Math.sin(wx * 0.017) * 6 + Math.sin(wx * 0.007 + 2) * 5;
    g.lineTo(x, y);
  }
  g.lineTo(VW, 180); g.closePath(); g.fill();
  // sea
  g.fillStyle = '#10294c'; g.fillRect(0, 164, VW, 76);
  g.fillStyle = '#24507f'; g.fillRect(0, 164, VW, 2);
  var cols = ['#153a63', '#1a4879', '#20588f', '#2a6ba6', '#337dbd'];
  for (var k = 0; k < 5; k++){
    var baseY = 170 + k * 12;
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
    var ry = 172 + ri * 6;
    var rw = Math.max(4, 26 - ri * 2);
    var rx = mx - rw / 2 + Math.sin(timeF * 0.06 + ri * 1.3) * 4;
    g.fillStyle = (ri + (timeF >> 4)) % 3 === 0 ? 'rgba(200,210,170,0.30)' : 'rgba(180,195,170,0.16)';
    g.fillRect(Math.round(rx), ry, rw, 2);
  }
}

function drawPineLayer(camX, par, list, baseY, hMul, c1, c2, c3){
  for (var i = 0; i < list.length; i++){
    var sx = list[i] - camX * par;
    if (sx < -70 || sx > VW + 70) continue;
    var h = Math.round((84 + hash(list[i] * 0.37) * 52) * hMul);
    drawPine(ctx, sx, baseY, h, c1, c2, c3);
  }
}

function drawTent(g, t){
  var x = t.x, baseY = GROUND_Y;
  // shadow
  g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x - Math.round(t.w * 0.56), baseY - 3, Math.round(t.w * 1.12), 3);
  for (var row = 0; row < t.h; row += 2){
    var f = row / t.h;
    var half = Math.round(t.w * 0.5 * (0.06 + 0.94 * f));
    var y = baseY - t.h + row;
    g.fillStyle = t.a; g.fillRect(x - half, y, half, 2);
    g.fillStyle = t.b; g.fillRect(x, y, half, 2);
  }
  // ridge highlight
  g.fillStyle = '#ffcf8a';
  for (var r2 = 0; r2 < t.h; r2 += 4){
    var f2 = r2 / t.h;
    g.fillRect(x - Math.round(t.w * 0.04 * f2) - 1, baseY - t.h + r2, 2, 2);
  }
  // door
  var dh = Math.round(t.h * 0.58), dw = Math.round(t.w * 0.13);
  for (var row2 = 0; row2 < dh; row2 += 2){
    var f3 = row2 / dh;
    var half2 = Math.round(dw * f3) + 1;
    g.fillStyle = t.d; g.fillRect(x + 6 - half2, baseY - dh + row2, half2 * 2, 2);
  }
  // guy lines
  g.fillStyle = '#2c2116';
  g.fillRect(x - Math.round(t.w * 0.62), baseY - 2, Math.round(t.w * 0.12), 1);
  g.fillRect(x + Math.round(t.w * 0.50), baseY - 2, Math.round(t.w * 0.12), 1);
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

function drawWorld(camX){
  var g = ctx;
  g.save();
  g.translate(-Math.round(camX), 0);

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
  // tents
  for (var t = 0; t < TENTS.length; t++){
    var tn = TENTS[t];
    if (tn.x < camX - 80 || tn.x > camX + VW + 80) continue;
    drawTent(g, tn);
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

  drawLightning(g, camX);
  drawEnemies(g, camX);
  drawBoss(g, camX);
  drawPlayer(g);
  drawProjectiles(g);
  drawBossShots(g);
  drawParticles(g, camX);
  drawFloaters(g);

  g.restore();
}

function drawLightning(g, camX){
  if (!boss) return;
  var b = boss;
  if (b.mode === 'bolt_warn'){
    var k = b.modeT / 54;
    var blink = ((b.modeT >> 2) % 2) === 0;
    for (var i = 0; i < bossCols.length; i++){
      var c = bossCols[i];
      if (c.x < camX - 20 || c.x > camX + VW + 20) continue;
      var cx = Math.round(c.x);
      // thin warning beam (always visible, brightens as strike nears)
      g.fillStyle = 'rgba(130,210,255,' + (0.16 + 0.3 * k).toFixed(2) + ')';
      g.fillRect(cx - 3, 0, 6, GROUND_Y);
      g.fillStyle = 'rgba(200,240,255,' + (0.35 + 0.4 * k).toFixed(2) + ')';
      g.fillRect(cx - 1, 0, 2, GROUND_Y);
      // bright dashed flicker
      if (blink){
        g.fillStyle = 'rgba(235,250,255,0.85)';
        for (var y = 2; y < GROUND_Y; y += 10) g.fillRect(cx - 2, y, 4, 5);
      }
      // ground target marker
      g.fillStyle = blink ? '#bff0ff' : '#4fa8e0';
      g.fillRect(cx - 9, GROUND_Y - 3, 18, 3);
      g.fillStyle = '#ffffff';
      if (blink) g.fillRect(cx - 3, GROUND_Y - 8, 6, 5);
    }
  } else if (b.mode === 'bolt_strike'){
    b.modeT++;
    // damage check
    var pb = playerBox();
    for (var i = 0; i < bossCols.length; i++){
      var c = bossCols[i];
      if (!c.hit && rectsOverlap(pb, { x: c.x - 7, y: 0, w: 14, h: GROUND_Y })){ hurtPlayer(c.x + (player.x < c.x ? 10 : -10)); c.hit = true; }
    }
    if (b.modeT >= 18){ b.mode = 'idle'; b.modeT = 0; }
  } else if (b.mode === 'dash_in'){
    b.modeT++;
    if (b.modeT > 22){
      var kk = Math.min(1, (b.modeT - 22) / 42);
      b.x = b.baseX + (b.dashX - b.baseX) * easeIO(kk);
      if (Math.random() < 0.5) particles.push({ kind:'smoke', x: b.x + rand(20, 50), y: GROUND_Y - rand(10, 90), vx: rand(1, 3), vy: rand(-0.4, 0.4), life: 16, max: 16, size: 6, col: '#8ea7c4' });
      if (kk >= 1){ b.mode = 'dash_hover'; b.modeT = 0; }
    }
  } else if (b.mode === 'dash_hover'){
    b.modeT++;
    if (b.modeT >= 34){ b.mode = 'dash_back'; b.modeT = 0; }
  } else if (b.mode === 'dash_back'){
    b.modeT++;
    var kb = Math.min(1, b.modeT / 46);
    b.x = b.dashX + (b.baseX - b.dashX) * easeIO(kb);
    if (kb >= 1){ b.x = b.baseX; b.mode = 'idle'; b.modeT = 0; }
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
    if (b.modeT >= 112){ finishClear(); }
  }

  // boss shots
  var pbox = playerBox();
  for (var s = bossShots.length - 1; s >= 0; s--){
    var sh = bossShots[s];
    sh.x += sh.vx; sh.y += sh.vy; sh.vy += 0.012; sh.life--;
    if (sh.life <= 0 || sh.x < cam.x - 20 || sh.y > GROUND_Y - 2 || sh.y < -20){
      if (sh.y > GROUND_Y - 6) burst(sh.x, GROUND_Y - 3, 4, ['#ff9f1c', '#ffd23f', '#e63946'], { sp: 1.4, up: 1.2, size: 2 });
      bossShots.splice(s, 1); continue;
    }
    if (!player.dead && rectsOverlap({ x: sh.x - 5, y: sh.y - 5, w: 10, h: 10 }, pbox)){
      hurtPlayer(sh.x); bossShots.splice(s, 1);
    }
  }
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
  bossShots = [];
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
function drawPine(g, x, baseY, h, c1, c2, c3){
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
      g.fillStyle = (t % 2 === 0) ? c1 : c2;
      g.fillRect(x - half, y, half * 2 + 1, 2);
      if (half > 3){ g.fillStyle = c3; g.fillRect(x - half, y, Math.max(2, half >> 1), 2); }
    }
  }
}
function drawBackdrops(camX){
  var g = ctx;
  g.drawImage(SKY.canvas, 0, 0);
  // stars
  for (var i = 0; i < 64; i++){
    var sx = Math.round(hash(i * 3.1 + 1.3) * VW);
    var sy = Math.round(hash(i * 7.7 + 2.1) * 132 + 4);
    var tw = 0.5 + 0.5 * Math.sin(timeF * 0.05 + i * 1.7);
    g.fillStyle = 'rgba(205,228,255,' + (0.22 + 0.55 * tw).toFixed(2) + ')';
    if (i % 6 === 0) g.fillRect(sx, sy, 2, 2); else g.fillRect(sx, sy, 1, 1);
  }
  // moon
  var mx = 372 - camX * 0.045;
  g.drawImage(MOON.canvas, Math.round(mx - 48), Math.round(44 - 48));
  // distant hills
  g.fillStyle = '#0c1a34';
  g.beginPath(); g.moveTo(0, 180);
  for (var x = 0; x <= VW; x += 8){
    var wx = x + camX * 0.18;
    var y = 158 + Math.sin(wx * 0.017) * 6 + Math.sin(wx * 0.007 + 2) * 5;
    g.lineTo(x, y);
  }
  g.lineTo(VW, 180); g.closePath(); g.fill();
  // sea
  g.fillStyle = '#10294c'; g.fillRect(0, 164, VW, 76);
  g.fillStyle = '#24507f'; g.fillRect(0, 164, VW, 2);
  var cols = ['#153a63', '#1a4879', '#20588f', '#2a6ba6', '#337dbd'];
  for (var k = 0; k < 5; k++){
    var baseY = 170 + k * 12;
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
    var ry = 172 + ri * 6;
    var rw = Math.max(4, 26 - ri * 2);
    var rx = mx - rw / 2 + Math.sin(timeF * 0.06 + ri * 1.3) * 4;
    g.fillStyle = (ri + (timeF >> 4)) % 3 === 0 ? 'rgba(200,210,170,0.30)' : 'rgba(180,195,170,0.16)';
    g.fillRect(Math.round(rx), ry, rw, 2);
  }
}

function drawPineLayer(camX, par, list, baseY, hMul, c1, c2, c3){
  for (var i = 0; i < list.length; i++){
    var sx = list[i] - camX * par;
    if (sx < -70 || sx > VW + 70) continue;
    var h = Math.round((84 + hash(list[i] * 0.37) * 52) * hMul);
    drawPine(ctx, sx, baseY, h, c1, c2, c3);
  }
}

function drawTent(g, t){
  var x = t.x, baseY = GROUND_Y;
  // shadow
  g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x - Math.round(t.w * 0.56), baseY - 3, Math.round(t.w * 1.12), 3);
  for (var row = 0; row < t.h; row += 2){
    var f = row / t.h;
    var half = Math.round(t.w * 0.5 * (0.06 + 0.94 * f));
    var y = baseY - t.h + row;
    g.fillStyle = t.a; g.fillRect(x - half, y, half, 2);
    g.fillStyle = t.b; g.fillRect(x, y, half, 2);
  }
  // ridge highlight
  g.fillStyle = '#ffcf8a';
  for (var r2 = 0; r2 < t.h; r2 += 4){
    var f2 = r2 / t.h;
    g.fillRect(x - Math.round(t.w * 0.04 * f2) - 1, baseY - t.h + r2, 2, 2);
  }
  // door
  var dh = Math.round(t.h * 0.58), dw = Math.round(t.w * 0.13);
  for (var row2 = 0; row2 < dh; row2 += 2){
    var f3 = row2 / dh;
    var half2 = Math.round(dw * f3) + 1;
    g.fillStyle = t.d; g.fillRect(x + 6 - half2, baseY - dh + row2, half2 * 2, 2);
  }
  // guy lines
  g.fillStyle = '#2c2116';
  g.fillRect(x - Math.round(t.w * 0.62), baseY - 2, Math.round(t.w * 0.12), 1);
  g.fillRect(x + Math.round(t.w * 0.50), baseY - 2, Math.round(t.w * 0.12), 1);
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

function drawWorld(camX){
  var g = ctx;
  g.save();
  g.translate(-Math.round(camX), 0);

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
  // tents
  for (var t = 0; t < TENTS.length; t++){
    var tn = TENTS[t];
    if (tn.x < camX - 80 || tn.x > camX + VW + 80) continue;
    drawTent(g, tn);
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

  drawLightning(g, camX);
  drawEnemies(g, camX);
  drawBoss(g, camX);
  drawPlayer(g);
  drawProjectiles(g);
  drawBossShots(g);
  drawParticles(g, camX);
  drawFloaters(g);

  g.restore();
}

function drawLightning(g, camX){
  if (!boss) return;
  var b = boss;
  if (b.mode === 'bolt_warn'){
    var k = b.modeT / 54;
    var blink = ((b.modeT >> 2) % 2) === 0;
    for (var i = 0; i < bossCols.length; i++){
      var c = bossCols[i];
      if (c.x < camX - 20 || c.x > camX + VW + 20) continue;
      // ground marker
      g.fillStyle = blink ? '#bfe9ff' : '#4fa8e0';
      g.fillRect(Math.round(c.x) - 8, GROUND_Y - 2, 16, 2);
      g.fillRect(Math.round(c.x) - 2, GROUND_Y - 6, 4, 4);
      // warning beam
      if (blink){
        g.fillStyle = 'rgba(150,220,255,' + (0.25 + 0.5 * k).toFixed(2) + ')';
        for (var y = 0; y < GROUND_Y; y += 8) g.fillRect(Math.round(c.x) - 1, y, 2, 4);
      } else {
        g.fillStyle = 'rgba(120,190,240,0.18)';
        g.fillRect(Math.round(c.x) - 1, 0, 2, GROUND_Y);
      }
    }
  } else if (b.mode === 'bolt_strike'){
    var tt = b.modeT;
    for (var j = 0; j < bossCols.length; j++){
      var cc = bossCols[j];
      var cx = Math.round(cc.x);
      // glow
      g.fillStyle = 'rgba(110,200,255,' + (0.28 + 0.12 * Math.sin(tt + j)).toFixed(2) + ')';
      g.fillRect(cx - 9, 0, 18, GROUND_Y);
      // jagged core
      g.fillStyle = '#ffffff';
      var y2 = 0;
      var seg = 0;
      while (y2 < GROUND_Y){
        var segH = 10 + Math.floor(hash(j * 13.7 + seg * 3.1 + (tt >> 1)) * 10);
        var off = Math.round((hash(j * 5.3 + seg * 7.7 + tt) - 0.5) * 12);
        g.fillRect(cx - 2 + off, y2, 5, Math.min(segH, GROUND_Y - y2));
        g.fillStyle = '#bfe9ff';
        g.fillRect(cx - 5 + off, y2, 11, 2);
        g.fillStyle = '#ffffff';
        y2 += segH; seg++;
      }
      // ground flash
      g.fillStyle = 'rgba(255,255,255,' + (0.7 - tt * 0.03).toFixed(2) + ')';
      g.fillRect(cx - 12, GROUND_Y - 4, 24, 4);
    }
  }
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

function drawBoss(g, camX){
  var b = boss;
  if (!b) return;
  var img = IMG.boss;
  var bob = Math.round(Math.sin(b.t * 0.055) * 3);
  if (b.mode === 'dash_in' || b.mode === 'dash_hover' || b.mode === 'dash_back') bob = -6 + Math.round(Math.sin(b.t * 0.2) * 2);
  if (b.mode === 'warning') { /* stays */ }
  var dx = Math.round(b.x - img.width / 2);
  var dy = Math.round(GROUND_Y - img.height + bob);
  if (b.mode === 'dying'){
    dy += Math.round(Math.abs(Math.sin(b.modeT * 0.45)) * 4);
    if ((b.modeT >> 1) % 2 === 0) drawFlashSprite(g, img, dx, dy, false, 0.75);
    else if (b.modeT % 6 < 4) g.drawImage(img, dx, dy);
  } else if (b.flash > 0 && (b.flash >> 1) % 2 === 0){
    drawFlashSprite(g, img, dx, dy, false, 0.8);
  } else {
    g.drawImage(img, dx, dy);
  }
  // fan windup glow at brazier
  if (b.mode === 'fan_wind'){
    var k = b.modeT / 46;
    var gx = Math.round(b.x - 20), gy = GROUND_Y - 62;
    for (var i = 0; i < 6; i++){
      var a = (timeF * 0.12 + i * 1.05) % 6.283;
      var r = 26 - k * 14 + Math.sin(timeF * 0.3 + i) * 3;
      g.fillStyle = i % 2 ? '#ffb23f' : '#ff6a2a';
      g.fillRect(Math.round(gx + Math.cos(a) * r), Math.round(gy + Math.sin(a) * r * 0.7), 3, 3);
    }
    g.fillStyle = 'rgba(255,150,40,' + (0.25 + 0.45 * k).toFixed(2) + ')';
    g.fillRect(Math.round(gx - 14), Math.round(gy - 10), 28, 20);
  }
}

function drawPlayer(g){
  var p = player;
  if (!p) return;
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

  var img;
  var moving = Math.abs(p.vx) > 0.35;
  if (p.armor > 0){
    if (!p.onGround) img = IMG.hero_jump;
    else if (p.ducking) img = IMG.hero_idle;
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
  var dx = Math.round(p.x - img.width / 2), dy = Math.round(p.y - img.height);
  var flip = p.facing < 0;
  if (flip){
    g.save(); g.translate(dx + img.width, dy); g.scale(-1, 1); g.drawImage(img, 0, 0); g.restore();
  } else {
    g.drawImage(img, dx, dy);
  }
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
    var im = IMG.ember;
    // trail
    g.fillStyle = 'rgba(255,120,40,0.5)';
    g.fillRect(Math.round(s.x - s.vx * 2.5), Math.round(s.y - s.vy * 2.5), 4, 4);
    g.drawImage(im, Math.round(s.x - 7), Math.round(s.y - 7));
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
  var slant = wp > 0 ? 0.85 : 0.26;
  g.strokeStyle = wp > 0 ? 'rgba(190,220,245,0.55)' : 'rgba(150,190,225,0.42)';
  g.lineWidth = 1;
  g.beginPath();
  for (var i = 0; i < rainDrops.length; i++){
    var d = rainDrops[i];
    g.moveTo(d.x, d.y); g.lineTo(d.x - slant * d.len, d.y + d.len);
  }
  g.stroke();
  if (wp > 0){
    // gust streaks
    g.strokeStyle = 'rgba(220,238,255,0.22)';
    g.lineWidth = 1;
    g.beginPath();
    for (var s = 0; s < 12; s++){
      var y = 30 + hash(s * 4.1) * 200;
      var x = VW + 60 - ((timeF * (8 + s % 3) + s * 97) % (VW + 160));
      g.moveTo(x, y); g.lineTo(x + 26, y);
    }
    g.stroke();
  }
}
function drawForeground(){
  var g = ctx;
  g.fillStyle = '#04070e';
  // bottom-left bush/rock silhouette
  for (var i = 0; i < 5; i++){
    var w = 60 - i * 8;
    g.fillRect(0, VH - 10 - i * 4, w, 4);
  }
  for (var j = 0; j < 4; j++){
    var w2 = 54 - j * 9;
    g.fillRect(VW - w2, VH - 8 - j * 4, w2, 4);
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
  g.textAlign = 'right'; g.font = '8px ' + F_EN; g.fillStyle = wcol;
  g.fillText(wn, VW - 6, 13);
  g.textAlign = 'left';
}

function drawBossBar(){
  if (!boss || state !== 'play') return;
  var g = ctx;
  var x0 = VW / 2 - 130, y0 = HUD_H + 3;
  g.fillStyle = 'rgba(4,6,14,0.82)'; g.fillRect(x0, y0, 260, 18);
  g.fillStyle = '#2a3a5c'; g.fillRect(x0, y0, 260, 1); g.fillRect(x0, y0 + 17, 260, 1);
  g.font = '700 10px ' + F_KR; g.textBaseline = 'middle'; g.textAlign = 'left';
  g.fillStyle = '#ffd9a0'; g.fillText('폭풍 화로', x0 + 6, y0 + 9);
  var bx = x0 + 64, bw = 188, by = y0 + 5, bh = 8;
  g.fillStyle = '#1a0f14'; g.fillRect(bx, by, bw, bh);
  var ratio = clamp(boss.hp / boss.maxhp, 0, 1);
  g.fillStyle = boss.flash > 0 ? '#ffffff' : (ratio < 0.4 ? '#ff3d2e' : '#ff7a2a');
  g.fillRect(bx, by, Math.round(bw * ratio), bh);
  g.fillStyle = 'rgba(255,220,120,0.55)';
  g.fillRect(bx, by, Math.round(bw * ratio), 2);
  g.strokeStyle = '#f4f7ff'; g.lineWidth = 1; g.strokeRect(bx - 0.5, by - 0.5, bw + 1, bh + 1);
}

function drawWarning(){
  if (warningT <= 0) return;
  var g = ctx;
  var blink = (warningT >> 3) % 2 === 0;
  g.fillStyle = 'rgba(60,0,6,0.55)'; g.fillRect(0, 96, VW, 62);
  g.fillStyle = '#ff3b4e'; g.fillRect(0, 96, VW, 2); g.fillRect(0, 156, VW, 2);
  if (blink) txt(g, 'WARNING', VW / 2, 114, 14, '#ff4757', '#2a0008', F_EN);
  txt(g, '폭풍 화로', VW / 2, 138, 20, '#ffd23f', '#2a0008', F_KR, 'center', true);
}

function drawTitleOverlay(){
  var g = ctx;
  var grd = g.createLinearGradient(0, 0, 0, VH);
  grd.addColorStop(0, 'rgba(3,5,12,0.82)'); grd.addColorStop(0.45, 'rgba(3,5,12,0.42)');
  grd.addColorStop(0.62, 'rgba(3,5,12,0.0)'); grd.addColorStop(0.72, 'rgba(3,5,12,0.0)'); grd.addColorStop(1, 'rgba(3,5,12,0.55)');
  g.fillStyle = grd; g.fillRect(0, 0, VW, VH);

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
  txt(g, '← → 이동 · ↓ 숙이기 · Z 점프 · X 공격 · C 무기교체', VW / 2, 202, 10, '#cfe2ff', '#000000', F_KR);

  var recStr = 'HI ' + pad6(records.score);
  if (records.time != null) recStr += '  BEST ' + fmtTime(records.time);
  recStr += '  CLEARS ' + (records.clears || 0);
  g.fillStyle = 'rgba(3,5,12,0.7)'; g.fillRect(0, 240, VW, 20);
  g.font = '7px ' + F_EN; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#cfe2ff';
  g.fillText(recStr, VW / 2, 250);
}

function drawPauseOverlay(){
  var g = ctx;
  g.fillStyle = 'rgba(3,5,12,0.74)'; g.fillRect(0, 0, VW, VH);
  txt(g, 'PAUSED', VW / 2, 100, 14, '#ffd23f', '#000', F_EN);
  txt(g, '일시정지', VW / 2, 128, 20, '#f4f7ff', '#000', F_KR, 'center', true);
  txt(g, 'P / Esc / II 버튼 / 화면 탭 → 계속', VW / 2, 160, 11, '#cfe2ff', '#000', F_KR);
}

function drawGameOverOverlay(){
  var g = ctx;
  g.fillStyle = 'rgba(22,3,8,0.76)'; g.fillRect(0, 0, VW, VH);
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
}

function drawClearOverlay(){
  var g = ctx;
  if (!clearInfo) return;
  g.fillStyle = 'rgba(3,6,16,0.8)'; g.fillRect(0, 0, VW, VH);
  txt(g, 'STAGE CLEAR!', VW / 2, 38, 14, '#ffd23f', '#1c0f00', F_EN);
  txt(g, '황포의 밤 · 폭풍 화로 격파', VW / 2, 58, 12, '#cfe2ff', '#000', F_KR);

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
  // pine layers
  drawPineLayer(camX, 0.5, PINES_BACK, 234, 1.0, '#08150f', '#0b1c14', '#123024');
  drawPineLayer(camX, 0.82, PINES_FRONT, 240, 1.15, '#0c2118', '#0f2a1e', '#1c4630');

  if (state === 'title'){
    // decorative hero standing by the tent
    var him = IMG.hero_idle;
    g.drawImage(him, Math.round(84 - camX - him.width / 2), GROUND_Y - him.height);
  }
  drawWorld(camX);
  g.restore();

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
    drawWarning();
    if (state === 'pause') drawPauseOverlay();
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
      px: player ? Math.round(player.x) : 0, py: player ? Math.round(player.y) : 0, camx: Math.round(cam.x),
      enemies: enemies.length, bossHp: boss ? boss.hp : null, bossMode: boss ? boss.mode : null,
      wind: wind.mode, windExtra: wind.extraT, timeF: timeF, gameFrames: gameFrames, proj: projectiles.length,
      overT: overT, weapons: player ? player.weapons.join('/') : '', iframe: player?player.iframe:0, dead: player?player.dead:false, deathT: player?player.deathT:0, hitstop: hitstop };
  },
  step: function(n){ for (var i = 0; i < (n || 1); i++) step(); },
  records: function(){ return records; },
  clearNow: function(){ if (boss){ boss.hp = 1; hitBoss(1); } }
};

})();
