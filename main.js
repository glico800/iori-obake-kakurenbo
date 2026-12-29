// ===== ここを かえると あそびかたが かわる =====
// レベル。[最初, 最後] の数字は、進むほど 最初 → 最後 に近づく
//   min  = 隠れる時間（分）。0 なら時間制限なし（ハートがなくなるまで続く）
//   sign = お化けが出そうになってから、のぞくまでの秒数（短いほど難しい）
//   look = お化けがのぞいている秒数（どんどん長くなる）
//   gap  = 次のお化けまでの秒数    pt = お化け1回の点数
const LEVELS = {
  easy:   { name: '優しい', min: 0,  sign: [2.0, 1.4],  look: [1.1, 2.4], gap: [1.5, 1.0], pt: 10 },
  normal: { name: '普通',   min: 5,  sign: [1.4, 0.9],  look: [1.2, 3.0], gap: [1.2, 0.7], pt: 20 },
  hard:   { name: '難しい', min: 10, sign: [1.05, 0.65], look: [1.2, 3.6], gap: [0.9, 0.5], pt: 30 },
  oni:    { name: '鬼',     min: 50, sign: [0.8, 0.5],  look: [0.8, 4.2], gap: [0.5, 0.4], pt: 50 },
  akuma:  { name: 'やばい悪魔ハイスコアレベル', min: 0, sign: [0.62, 0.38], look: [0.7, 3.0], gap: [0.4, 0.3], pt: 100 },
};
const HEARTS = 3;              // ハートの数
const HEAL = 10;               // 何回つづけて隠れると、ハートが1つ戻るか
const CAT_RATE = 0.14;         // お化けじゃなくて、ねこが来る割合（0なら来ない）
const AGAIN_RATE = 0.25;       // 帰ったふりをして、すぐまた来る割合（後半だけ）
const HELLO_TIME = 1.25;       // 「ハロー！」の長さ（秒）
const PAINT_TIME = 2.3;        // 失敗したとき、絵の具が飛んでくる秒数
// ひみつ：鬼を始めてすぐ、ギリギリで隠れるのを SECRET 回つづけると、20秒以内でもクリアになる
const SECRET = 5, SECRET_TIME = 20;
const GIRI = 0.3;              // のぞく何秒前からが「ギリギリ」か

// お化け。size = 大きさ、col = 体の色。声は voice.js の hello0〜4
const GHOSTS = [
  { size: 1,    col: '#ffffff' },   // ふつうのお化け
  { size: .95,  col: '#ffd3e4' },   // リボンのお化け
  { size: 1.22, col: '#d9d2ff' },   // ぼうしの大きいお化け
  { size: .72,  col: '#d2f5ff' },   // 赤ちゃんお化け
  { size: 1.05, col: '#fff0b8' },   // めがねのお化け
];
const PLACES = ['window', 'door', 'chest', 'ceiling'];     // お化けが出る場所
const NOISE = { window: 'コンコン', door: 'ギィ…', chest: 'ガタガタ', ceiling: 'ヒュ〜' };

// ================= 便利な道具 =================
const $ = id => document.getElementById(id);
const stage = $('stage'), cv = $('cv'), ctx = cv.getContext('2d');
let g = ctx;                // 絵をかく先（説明書の小さい絵をかくときだけ 変える）
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const INK = '#2a2147', TAU = Math.PI * 2, { sin, cos, abs, min, max, floor, PI } = Math;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a, not) => { const b = a.filter(v => v !== not); return b[floor(Math.random() * b.length)]; };
const mix = (a, b, t) => a + (b - a) * t;
const lim = (v, a = 0, b = 1) => max(a, min(b, v));
const ease = t => { t = lim(t); return t * t * (3 - 2 * t); };
const boing = t => { t = lim(t); return t >= 1 ? 1 : 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2; };   // ちょっと行きすぎて戻る
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const blend = (a, b, t) => { const p = rgb(a), q = rgb(b); return `rgb(${p.map((v, i) => Math.round(mix(v, q[i], lim(t))))})`; };

// ================= 音（声のほかは、ぜんぶその場で合成） =================
let ac, out, noise, mute = false, talking;
const clips = {};
function audioOn() {
  try {
    if (ac) { ac.resume(); return; }
    ac = new (window.AudioContext || window.webkitAudioContext)();
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}  // マナーモードでも鳴るように
    out = ac.createGain(); out.gain.value = mute ? 0 : .7; out.connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // 声（MP3）を 読みこんでおく
    if (typeof VOICE !== 'undefined') for (const k in VOICE) {
      const b = Uint8Array.from(atob(VOICE[k]), c => c.charCodeAt(0));
      ac.decodeAudioData(b.buffer, a => { clips[k] = a; if (k === wanted) voice(k); }, () => {});
    }
  } catch (e) { ac = null; }
}
let wanted = '';      // まだ読みこみ中の声。読みこめたら しゃべる
function voice(k, stop = true) {
  if (!ac) return;
  if (!clips[k]) { wanted = k; return; }
  wanted = '';
  if (stop && talking) try { talking.stop(); } catch (e) {}
  const s = ac.createBufferSource(); s.buffer = clips[k]; s.connect(out); s.start(); talking = s;
}
// 1つの音。f0 から f1 へ高さが変わる。at 秒あとに鳴る
function tone(type, f0, f1, len, vol, at = 0) {
  if (!ac) return;
  const t = ac.currentTime + at, o = ac.createOscillator(), v = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len);
  v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(.001, t + len);
  o.connect(v); v.connect(out); o.start(t); o.stop(t + len);
}
// ザーという音（布、絵の具）
function hiss(freq, len, vol) {
  if (!ac) return;
  const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain();
  s.buffer = noise; f.type = 'bandpass'; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(freq * .35, t + len);
  v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(.001, t + len);
  s.connect(f); f.connect(v); v.connect(out); s.start(t); s.stop(t + len);
}
const sound = {
  window: () => [0, .16].forEach(a => { tone('triangle', 620, 380, .07, .5, a); tone('sine', 240, 150, .09, .5, a); }),
  door: () => { tone('sawtooth', 130, 260, .5, .09); tone('square', 170, 330, .42, .04, .08); },
  chest: () => [0, .1, .2, .3].forEach(a => tone('square', 130, 80, .05, .2, a)),
  ceiling: () => tone('sine', 1300, 420, .6, .22),
  hide: () => { hiss(1500, .14, .5); tone('sine', 620, 240, .12, .3); },
  out: () => tone('sine', 300, 760, .12, .3),
  safe: () => { tone('triangle', 880, 880, .09, .25); tone('triangle', 1320, 1320, .2, .25, .08); },
  found: () => { tone('square', 988, 988, .07, .16); tone('square', 1480, 1480, .22, .16, .08); },
  heart: () => tone('triangle', 520, 130, .35, .3),
  cat: () => { tone('sawtooth', 620, 900, .16, .09); tone('sawtooth', 900, 480, .32, .1, .15); },
  hey: () => { tone('square', 740, 740, .06, .12); tone('square', 990, 990, .1, .12, .07); },
  heal: () => [659, 880, 1175].forEach((f, i) => tone('sine', f, f, .22, .3, i * .08)),
  shot: () => { tone('square', 190, 70, .06, .16); hiss(900, .05, .3); },
  splat: () => { hiss(rnd(500, 900), .16, 1.1); tone('sine', rnd(260, 360), 70, .14, .4); },
  wipe: () => tone('sine', rnd(900, 1100), rnd(1300, 1700), .07, .1),
  tick: () => tone('square', 1100, 1000, .04, .09),
  win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone('triangle', f, f, i > 4 ? .6 : .16, .32, i * .11)),
  lose: () => [392, 370, 349, 262].forEach((f, i) => tone('triangle', f, i > 2 ? f * .8 : f, i > 2 ? .7 : .2, .32, i * .22)),
};
// ぬき足さし足の音楽。お化けがのぞいている間は 止まる
const TUNE = [220, 0, 262, 0, 247, 0, 330, 294, 220, 0, 262, 0, 175, 0, 208, 0];
let beat = 0, beatT = 0;

// ================= 絵の道具 =================
let W = 0, H = 0, U = 1, dpr = 1, time = 0;
const oval = (x, y, a, b, c, line, r = 0) => { g.beginPath(); g.ellipse(x, y, max(0, a), max(0, b), r, 0, TAU); if (c) { g.fillStyle = c; g.fill(); } if (line) g.stroke(); };
const box = (x, y, w, h, r, c, line) => { g.beginPath(); g.roundRect(x, y, w, h, r); if (c) { g.fillStyle = c; g.fill(); } if (line) g.stroke(); };
const poly = (c, line, ...p) => { g.beginPath(); p.forEach(([x, y]) => g.lineTo(x, y)); g.closePath(); if (c) { g.fillStyle = c; g.fill(); } if (line) g.stroke(); };
const seg = (...p) => { g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); };
// (x, y) を中心に、大きさ s で描く。線の太さは いつも同じくらい
const at = (x, y, s, f, rot = 0, sx = 1, sy = 1) => { g.save(); g.translate(x, y); g.rotate(rot); g.scale(s * sx, s * sy); g.lineJoin = g.lineCap = 'round'; g.strokeStyle = INK; g.lineWidth = U * .0125 / s; f(); g.restore(); };
const smile = (x, y, r) => { g.beginPath(); g.arc(x, y, r, .15 * PI, .85 * PI); g.stroke(); };
const words = (t, x, y, size, col, edge = INK) => { g.font = `${size}px "Mochiy Pop One","Hiragino Maru Gothic ProN",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = size * .24; g.strokeStyle = edge; g.strokeText(t, x, y); g.fillStyle = col; g.fillText(t, x, y); };

// ----- お化け。足もとが (0,0)、高さ1。mood: look / hello / huh / smile -----
function ghost(k, mood, ph = 0, wave = 0) {
  const c = GHOSTS[k].col, f = sin(ph * 5) * .02;
  // 手
  for (const d of [-1, 1]) {
    g.save(); g.translate(d * .33, -.42);
    g.rotate(-d * (mood === 'hello' && (d > 0 || wave > 1) ? 2.3 + sin(ph * 15) * .45 : .75 + f * 4));
    oval(0, .1, .075, .15, c, true); g.restore();
  }
  // 体（すそは ひらひら）
  g.beginPath(); g.moveTo(-.36, -.04); g.lineTo(-.36, -.62);
  g.bezierCurveTo(-.36, -1.1, .36, -1.1, .36, -.62); g.lineTo(.36, -.04);
  for (let i = 0; i < 4; i++) { const x = .36 - i * .18; g.quadraticCurveTo(x - .045, .07 + f * (i % 2 ? 2 : -2), x - .09, -.03); g.quadraticCurveTo(x - .135, -.11, x - .18, -.04); }
  g.closePath(); g.fillStyle = c; g.fill(); g.stroke();
  oval(-.23, -.79, .035, .09, 'rgba(255,255,255,.75)', false, .5);
  // 目
  const ex = mood === 'look' ? sin(ph * 4.2) * .045 : 0;
  for (const d of [-1, 1]) {
    const x = d * .135;
    if (mood === 'hello') { g.beginPath(); g.arc(x, -.61, .055, PI * 1.08, PI * 1.92); g.stroke(); }
    else { oval(x, -.63, .085, .1, '#fff', true); oval(x + ex, -.62, .042, .055, INK); oval(x + ex + .014, -.645, .014, .016, '#fff'); }
    oval(d * .245, -.49, .06, .037, 'rgba(255,95,125,.5)');
  }
  // 口と、ベーって出したベロ
  const tongue = (y, w, h) => { const q = sin(ph * 6) * .02; g.beginPath(); g.moveTo(-w, y); g.bezierCurveTo(-w * 1.15 + q, y + h * 1.25, w * 1.15 + q, y + h * 1.25, w, y); g.closePath(); g.fillStyle = '#ff6b86'; g.fill(); g.stroke(); seg([0, y + .03], [q * .6, y + h * .6]); };
  if (mood === 'hello') { g.beginPath(); g.moveTo(-.15, -.51); g.quadraticCurveTo(0, -.55, .15, -.51); g.quadraticCurveTo(.13, -.34, 0, -.34); g.quadraticCurveTo(-.13, -.34, -.15, -.51); g.closePath(); g.fillStyle = '#8e1f42'; g.fill(); g.stroke(); tongue(-.42, .08, .26); }
  else { tongue(-.485, .065, mood === 'huh' ? .13 : .2); g.beginPath(); g.moveTo(-.11, -.51); g.quadraticCurveTo(0, -.45, .11, -.51); g.stroke(); }
  // 悪魔レベルでは、つのが生える
  if (level === 'akuma' && mode === 'play') for (const d of [-1, 1]) poly('#e8433f', true, [d * .3, -.8], [d * .36, -1.06], [d * .15, -.94]);
  // かざり
  if (k === 1) { poly('#e8433f', true, [.12, -.95], [-.03, -1.06], [-.03, -.86]); poly('#e8433f', true, [.12, -.95], [.27, -1.04], [.27, -.84]); oval(.12, -.95, .04, .04, '#ffd23f', true); }
  if (k === 2) { box(-.19, -1.22, .38, .28, .05, '#3a3560', true); box(-.19, -1.02, .38, .07, 0, '#e8433f', true); box(-.3, -.97, .6, .06, .03, '#3a3560', true); }
  if (k === 3) { g.beginPath(); g.moveTo(0, -.96); g.bezierCurveTo(-.02, -1.12, .14, -1.12, .09, -1.02); g.stroke(); }
  if (k === 4) { for (const d of [-1, 1]) { g.beginPath(); g.arc(d * .135, -.62, .118, 0, TAU); g.stroke(); } seg([-.02, -.63], [.02, -.63]); poly('#1f7fd0', true, [0, -.19], [-.13, -.25], [-.13, -.12]); poly('#1f7fd0', true, [0, -.19], [.13, -.25], [.13, -.12]); }
}

// ----- ねこ（お化けだと思ったら、ねこ） -----
function cat(ph) {
  const c = '#f2a24b';
  g.save(); g.translate(.24, -.2); g.rotate(sin(ph * 6) * .25); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(.3, -.05, .22, -.4); g.lineWidth *= 6; g.stroke(); g.strokeStyle = c; g.lineWidth *= .62; g.stroke(); g.restore();
  oval(0, -.2, .29, .27, c, true); oval(0, -.12, .16, .17, '#fff3dc');
  for (const d of [-1, 1]) poly(c, true, [d * .31, -.62], [d * .27, -.95], [d * .08, -.79]);
  oval(0, -.56, .33, .27, c, true);
  for (const x of [-.09, 0, .09]) seg([x, -.8], [x, -.71]);
  for (const d of [-1, 1]) { oval(d * .13, -.57, .035, .052, INK); seg([d * .22, -.5], [d * .42, -.53]); seg([d * .22, -.46], [d * .41, -.43]); smile(d * .04, -.47, .04); }
  oval(0, -.5, .032, .022, '#e8433f');
}

// ----- 隠れる子。足もとが (0,0)、高さ1。mood: ok / wow / fun / dizzy -----
function kid(mood = 'ok', ph = 0, arms = 0) {
  const skin = '#ffdcbc', pj = '#4aa8ff', sw = sin(ph * 6) * .05;
  for (const d of [-1, 1]) { box(d * .1 - .07, -.17, .14, .15, .04, pj, true); oval(d * .115, -.025, .1, .045, '#ffd23f', true); }
  for (const d of [-1, 1]) { g.save(); g.translate(d * .18, -.4); g.rotate(-d * mix(.45, 2.6, arms) + sw); oval(0, .12, .065, .14, pj, true); oval(0, .25, .052, .052, skin, true); g.restore(); }
  box(-.21, -.48, .42, .36, .12, pj, true);
  for (const y of [-.38, -.28, -.18]) oval(0, y, .02, .02, '#fff');
  oval(-.12, -.27, .025, .025, '#fff7a8'); oval(.12, -.33, .025, .025, '#fff7a8');
  // 頭と、ねむる時のぼうし
  for (const d of [-1, 1]) oval(d * .275, -.66, .05, .06, skin, true);
  oval(0, -.68, .28, .245, skin, true);
  g.beginPath(); g.moveTo(-.28, -.74); g.quadraticCurveTo(-.2, -1.08, .1, -1.02); g.quadraticCurveTo(.36, -1, .4 + sw, -.7); g.quadraticCurveTo(.28, -.86, .28, -.74); g.quadraticCurveTo(0, -.86, -.28, -.74); g.closePath(); g.fillStyle = '#e8433f'; g.fill(); g.stroke();
  oval(.4 + sw, -.68, .055, .055, '#fff', true);
  g.beginPath(); g.moveTo(-.29, -.75); g.quadraticCurveTo(0, -.88, .29, -.75); g.lineWidth *= 5; g.stroke(); g.strokeStyle = '#fff'; g.lineWidth *= .6; g.stroke();
  g.strokeStyle = INK; g.lineWidth /= 3;
  // 顔
  for (const d of [-1, 1]) {
    const x = d * .11, y = -.66;
    if (mood === 'fun') { g.beginPath(); g.arc(x, y + .01, .042, PI, 0); g.stroke(); }
    else if (mood === 'dizzy') { g.beginPath(); for (let a = 0; a < 11; a += .4) g.lineTo(x + cos(a + ph * 4) * a * .006, y + sin(a + ph * 4) * a * .006); g.stroke(); }
    else { const w = mood === 'wow'; if (w) oval(x, y, .06, .07, '#fff', true); oval(x, y, w ? .022 : .03, w ? .026 : .044, INK); }
    oval(d * .195, -.58, .05, .032, 'rgba(255,95,110,.45)');
  }
  if (mood === 'ok') smile(0, -.6, .05);
  else if (mood === 'dizzy') { g.beginPath(); for (let i = 0; i <= 8; i++) g.lineTo(-.08 + i * .02, -.545 + (i % 2 ? .015 : -.015)); g.stroke(); }
  else oval(0, -.54, .055, .06, '#a5264a', true);
}

// ----- 隠れる壁。足もとが (0,0)、高さ1 -----
function wallArt(c = '#ee9a5b') {
  box(-.36, -1, .72, 1, .03, c, true);
  g.save(); g.beginPath(); g.rect(-.36, -1, .72, 1); g.clip(); g.fillStyle = 'rgba(255,255,255,.22)';
  for (const [x, y] of [[-.3, -.82], [.05, -.6], [-.2, -.33]]) { g.beginPath(); g.roundRect(x, y, .2, .09, .02); g.fill(); }
  g.strokeStyle = 'rgba(42,33,71,.45)'; g.lineWidth *= .8;
  for (let i = 1; i < 7; i++) { const y = -1 + i * .143; seg([-.4, y], [.4, y]); for (let x = -.4 + (i % 2) * .15; x < .4; x += .3) seg([x, y], [x, y + .143]); }
  g.restore(); box(-.41, -1.07, .82, .12, .03, '#ffe2b0', true);
}

// ================= 部屋 =================
let R = {};   // 部屋の中の、物の場所
function resize() {
  dpr = min(2, window.devicePixelRatio || 1); W = stage.clientWidth; H = stage.clientHeight;
  cv.width = W * dpr; cv.height = H * dpr;
  const wide = W > H * 1.1;
  U = min(W, H * (wide ? .62 : .47));
  const fy = H * (wide ? .62 : .565), cx = W / 2, sp = min(W * .265, U * .8);
  R = { fy, cx, sp, wide,
    win: { x: cx - sp, y: fy - U * .57, w: U * .37, h: U * .36 },         // 窓（中心）
    door: { x: cx + sp, w: U * .37, h: U * .76 },                         // ドア（下は床）
    chest: { x: cx - U * .02, y: fy + U * .04, w: U * .33, h: U * .19 },   // おもちゃ箱（下の真ん中）
    ky: wide ? H * .9 : min(fy + (H - fy) * .42, H - 150),               // 子が立つ高さ
    kx: cx, wx: min(W / 2 - U * .17, U * .7), ks: U * .4 };                // wx = 真ん中から、隠れる壁まで
  paintSize();
}

// かべ紙。1分ごとに色が変わる。悪魔レベルは、まっ赤
const PAPERS = [['#3a3d88', '#444899'], ['#5a3a86', '#664596'], ['#1f5a78', '#286887'], ['#7a3566', '#884274'], ['#2f5f56', '#3a6e64']];
const paper = () => mode !== 'play' ? PAPERS[0] : level === 'akuma' ? ['#5c1230', '#74183c'] : PAPERS[floor(el / 60) % PAPERS.length];

// 部屋を描く。peeks = 今のぞいているもの [{place, p, draw(下が原点の絵), size}]、dawn = 朝の明るさ 0〜1
function room(dawn, peeks, shakePlace, sh) {
  const { fy, cx, win, door, chest } = R, peek = n => peeks.find(k => k.place === n), rock = n => shakePlace === n && !calm ? sin(time * 55) * U * .008 * sh : 0;
  // かべ
  const [c1, c2] = paper(), wall = blend(c1, '#ffc98a', dawn * .9); g.fillStyle = wall; g.fillRect(0, 0, W, H);
  g.fillStyle = blend(c2, '#ffd6a0', dawn * .9);
  for (let x = cx % (U * .2) - U * .2; x < W + U * .2; x += U * .2) g.fillRect(x, 0, U * .1, fy);
  // 床
  g.fillStyle = blend('#7a4a5c', '#c98452', dawn); g.fillRect(0, fy, W, H - fy);
  g.strokeStyle = 'rgba(42,33,71,.28)'; g.lineWidth = U * .008;
  for (let i = 0, y = fy; y < H; i++) { y += U * (.05 + i * .022); seg([0, y], [W, y]); for (let x = (i % 2) * U * .25; x < W; x += U * .5) seg([x, y], [x, y + U * (.05 + (i + 1) * .022)]); }
  g.fillStyle = blend('#ece2ff', '#fff6e2', dawn); g.fillRect(0, fy - U * .035, W, U * .035); g.strokeStyle = INK; g.lineWidth = U * .0125; seg([0, fy], [W, fy]); seg([0, fy - U * .035], [W, fy - U * .035]);
  // ラグ
  at(cx, R.ky - U * .015, U, () => { oval(0, 0, .56, .15, '#f7b733', true); oval(0, 0, .46, .115, '#e8643f'); oval(0, 0, .33, .08, '#f7d68a'); });

  // ----- 窓 -----
  g.save(); g.translate(win.x + rock('window'), win.y); g.strokeStyle = INK; g.lineWidth = U * .0125; g.lineJoin = 'round';
  const a = win.w / 2, b = win.h / 2;
  g.save(); g.beginPath(); g.rect(-a, -b, a * 2, b * 2); g.clip();
  const sky = g.createLinearGradient(0, -b, 0, b); sky.addColorStop(0, blend('#10123f', '#5cb8f2', dawn)); sky.addColorStop(1, blend('#3b3a8c', '#ffd49a', dawn)); g.fillStyle = sky; g.fillRect(-a, -b, a * 2, b * 2);
  g.globalAlpha = 1 - dawn; for (const [x, y] of [[-.7, -.6], [-.2, -.75], [-.5, .1], [.25, .2], [.75, .45], [-.8, .6]]) oval(x * a, y * b, U * .006, U * .006, '#fff'); oval(a * .45, mix(-b * .4, b, dawn), U * .055, U * .055, '#ffe9a8'); oval(a * .32, mix(-b * .48, b, dawn), U * .045, U * .045, '#17184d'); g.globalAlpha = 1;
  if (dawn > 0) oval(-a * .3, mix(b * 2.2, -b * .1, dawn), U * .07, U * .07, '#ff8a3d');
  if (peek('window')) drawPeek(peek('window'));
  g.restore();
  seg([0, -b], [0, b]); seg([-a, 0], [a, 0]);
  g.lineWidth = U * .05; g.strokeRect(-a, -b, a * 2, b * 2); g.strokeStyle = '#fff1d6'; g.lineWidth = U * .026; g.strokeRect(-a, -b, a * 2, b * 2);
  g.strokeStyle = INK; g.lineWidth = U * .0125; box(-a * 1.2, b, a * 2.4, U * .035, U * .01, '#fff1d6', true);
  // カーテン
  for (const d of [-1, 1]) { g.beginPath(); g.moveTo(d * a * 1.2, -b * 1.18); g.lineTo(d * a * .5, -b * 1.18); g.quadraticCurveTo(d * a * .62, b * .1, d * a * 1.05, b * .5); g.lineTo(d * a * 1.24, b * .9); g.closePath(); g.fillStyle = '#e8433f'; g.fill(); g.stroke(); seg([d * a * .9, -b * 1.1], [d * a * 1.06, b * .3]); }
  box(-a * 1.32, -b * 1.28, a * 2.64, U * .03, U * .015, '#ffd23f', true); g.restore();

  // ----- ドア -----
  const dp = peek('door'), open = dp ? min(1, dp.p * 1.5) : shakePlace === 'door' ? .1 + sh * .12 : 0, dw = door.w, dh = door.h;
  g.save(); g.translate(door.x, fy); g.strokeStyle = INK; g.lineWidth = U * .0125; g.lineJoin = 'round';
  box(-dw / 2 - U * .035, -dh - U * .035, dw + U * .07, dh + U * .035, U * .012, '#fff1d6', true);
  g.save(); g.beginPath(); g.rect(-dw / 2, -dh, dw, dh); g.clip(); g.fillStyle = '#191538'; g.fillRect(-dw / 2, -dh, dw, dh); if (dp) drawPeek(dp); g.restore(); g.strokeRect(-dw / 2, -dh, dw, dh);
  const k = 1 - open * .82, e = open * U * .05;   // 開くほど、ドアの板が せまくなる
  const R0 = dw / 2, L0 = R0 - dw * k;
  g.beginPath(); g.moveTo(R0, -dh); g.lineTo(L0, -dh - e); g.lineTo(L0, e); g.lineTo(R0, 0); g.closePath(); g.fillStyle = '#35a08f'; g.fill(); g.stroke();
  for (const [y, h] of [[.9, .36], [.46, .36]]) { g.fillStyle = '#2b8577'; g.beginPath(); g.roundRect(L0 + dw * k * .16, -dh * y, dw * k * .68, dh * h, U * .012); g.fill(); g.stroke(); }
  oval(L0 + dw * k * .1, -dh * .49, U * .018 * max(.5, k), U * .018, '#ffd23f', true); g.restore();

  // ----- おもちゃ箱 -----
  const cp = peek('chest'), lid = cp ? min(1, cp.p * 1.6) : shakePlace === 'chest' ? abs(sin(time * 18)) * .16 * sh : 0;
  g.save(); g.translate(chest.x + rock('chest'), chest.y); g.strokeStyle = INK; g.lineWidth = U * .0125; g.lineJoin = 'round';
  const w = chest.w, h = chest.h;
  if (lid) { g.fillStyle = '#c8812f'; g.beginPath(); g.roundRect(-w / 2, -h - h * .5 * lid, w, h * .5 * lid + 2, U * .015); g.fill(); g.stroke(); }
  if (cp) { g.save(); g.beginPath(); g.rect(-w, -h - U, w * 2, U + h * .1); g.clip(); g.translate(0, -h); drawPeek(cp); g.restore(); }
  box(-w / 2, -h, w, h, U * .015, '#f5a83c', true); if (!lid) box(-w / 2 - U * .01, -h - U * .035, w + U * .02, U * .06, U * .015, '#ffc25c', true);
  at(0, -h * .45, U * .055, () => { g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? .45 : 1, q = -PI / 2 + i * PI / 5; g.lineTo(cos(q) * r, sin(q) * r); } g.closePath(); g.fillStyle = '#fff6c9'; g.fill(); g.stroke(); }); g.restore();

  // ----- 天じょう -----
  const up = peek('ceiling');
  if (up) { g.save(); g.translate(R.cx, 0); g.rotate(PI); drawPeek(up); g.restore(); }
}
// のぞいているもの1つ。今の原点に合わせて描く
function peekPos(k) {
  const s = k.size * U, p = boing(k.p);
  if (k.place === 'window') return { x: 0, y: R.win.h / 2 + mix(s * 1.1, s * .2, p), s };
  if (k.place === 'door') return { x: mix(-R.door.w * 1.1, -R.door.w * .1, p), y: -U * .02, s };
  if (k.place === 'chest') return { x: 0, y: mix(s * 1.1, s * .22, p), s };
  return { x: 0, y: -mix(-s * .1, R.wide ? U * .75 : R.fy - U * .1, p) + s, s };   // 天じょう（さかさま）
}
const SIZE = { window: .3, door: .46, chest: .33, ceiling: .42 };
function drawPeek(k) { const q = peekPos(k); at(q.x, q.y + sin(time * 5) * U * .006, q.s, k.draw); }
// 部屋の中での 本当の場所（近寄ってくるときの、スタート地点）
function startPos(k) {
  const q = peekPos(k), o = { window: [R.win.x, R.win.y], door: [R.door.x, R.fy], chest: [R.chest.x, R.chest.y - R.chest.h] }[k.place];
  return o ? { x: o[0] + q.x, y: o[1] + q.y, s: q.s, r: 0 } : { x: R.cx, y: -q.y, s: q.s, r: PI };
}

// ふきだし
function bubble(t, x, y, size, p = 1) {
  if (p <= 0) return;
  g.save(); g.translate(x, y); g.scale(boing(p), boing(p)); g.rotate(-.05); g.font = `${size}px "Mochiy Pop One",sans-serif`;
  const w = g.measureText(t).width / 2 + size * .55, h = size * .85; g.strokeStyle = INK; g.lineJoin = 'round'; g.lineWidth = U * .015;
  poly('#fff', true, [-size * .25, h * .8], [size * .05, h + size * .55], [size * .4, h * .8]); box(-w, -h, w * 2, h * 2, h, '#fff', true); poly('#fff', false, [-size * .2, h * .7], [size * .05, h + size * .4], [size * .34, h * .7]);
  g.fillStyle = '#e8433f'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 0, size * .04); g.restore();
}

// ================= 記録（この端末だけに残る） =================
const KEY = 'iori-obake';
let data = { best: {}, open: {}, save: {} };     // best = ハイスコア、open = 出たレベル、save = 途中のつづき
try { data = Object.assign(data, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {} };

// ================= ゲーム =================
let mode = 'title', level = 'normal', L = LEVELS.normal, total = 0, el = 0, left = 0, hearts = HEARTS, score = 0, streak = 0, giri = 0, isGiri = false, modeT = 0;
let hiding = false, hideP = 0, side = 1, fresh = false;   // hideP: 0 = 外、1 = 隠れた。side: -1 = 左の壁、1 = 右の壁。fresh = 前のお化けのあとで、隠れなおした
let gh = null, count = 0, lastSec = -1, bits = [], asked = '', sayT = 0;
const k01 = () => total ? 1 - left / total : min(1, el / 150);     // どれくらい進んだか 0〜1（時間制限なしは 2分半で最後の難しさ）
const now = a => mix(a[0], a[1], k01());
const mmss = s => `${floor(s / 60)}:${String(floor(s % 60)).padStart(2, '0')}`;

function show(m) { mode = m; modeT = 0; stage.className = m; $('say').innerHTML = ''; }
function say(t, sec = 1) { $('say').innerHTML = t ? `<span>${t}</span>` : ''; sayT = sec; }
function drawHearts() {
  $('hearts').innerHTML = Array.from({ length: HEARTS }, (_, i) => `<svg viewBox="0 0 24 24"${i < hearts ? '' : ' class="gone"'}><path d="M12 21C4 15 2 11 2 7.6 2 4.4 4.4 2.6 7 2.6c2.2 0 4 1.2 5 3.2 1-2 2.8-3.2 5-3.2 2.6 0 5 1.8 5 5C22 11 20 15 12 21z"/></svg>`).join('');
  $('hearts').setAttribute('aria-label', `ハート${hearts}個`);
}
function hud() {
  $('pre').textContent = total ? 'あと' : ''; $('sec').textContent = mmss(total ? Math.ceil(left) : el); $('pts').textContent = score + '点';
  $('clock').className = total && left <= 10 ? 'hurry' : '';
}

// ----- レベルをえらぶ -----
function drawLevels() {
  const locked = k => k === 'oni' && !data.open.oni;
  $('levels').innerHTML = Object.keys(LEVELS).filter(k => k !== 'akuma' || data.open.akuma).map(k => {
    const v = LEVELS[k], sv = data.save[k], b = data.best[k];
    const sub = locked(k) ? '難しいをクリアすると出る' : sv ? `続き ${v.min ? 'あと' : ''}${mmss(v.min ? sv.left : sv.el)}` : v.min ? v.min + '分' : '時間制限なし';
    return `<button type="button" data-lv="${k}" class="${k}"${locked(k) ? ' disabled' : ''}><b>${v.name}</b><span>${sub}</span>${b && !locked(k) ? `<i>最高 ${b}点</i>` : ''}</button>`;
  }).join('');
}
function choose(k) {
  audioOn(); if (!data.save[k]) return start(k);
  asked = k; const sv = data.save[k], v = LEVELS[k]; $('askname').textContent = v.name; $('cont').innerHTML = `続きから <span>${v.min ? 'あと' : ''}${mmss(v.min ? sv.left : sv.el)}</span>`; show('ask');
}
function start(k, cont) {
  audioOn(); level = k; L = LEVELS[k]; total = L.min * 60; left = total; el = 0; hearts = HEARTS; score = streak = giri = 0;
  const sv = cont && data.save[k]; if (sv) ({ left, el, hearts, score, streak } = sv); else { delete data.save[k]; keep(); }
  if (sv) giri = -1;                                   // ひみつは、最初から始めたときだけ
  hiding = false; fresh = false; hideP = count = 0; lastSec = -1; paintClear(); gh = { st: 'wait', t: 0, len: 1.3 };
  drawHearts(); hud(); show('play'); pads(); say(L.name, 1.2); voice('go');
}
function save() { data.save[level] = { left, el, hearts, score, streak }; keep(); }
function title() { if (mode === 'play' && hearts > 0 && el > 3) save(); if (talking) try { talking.stop(); } catch (e) {} wanted = ''; paintClear(); drawLevels(); show('title'); }
function pads() { $('hide').classList.toggle('off', hiding); $('out').classList.toggle('off', !hiding); }

// 「隠れる」と「戻る」
const caught = () => gh && ['alert', 'come', 'hello', 'back'].includes(gh.st);
function doHide() {
  if (mode !== 'play' || hiding || caught()) return;
  hiding = fresh = true; sound.hide(); pads();
  // お化けと反対の壁へ行く。まだ途中なら、近いほうの壁のまま
  if (hideP < .1) side = ['sign', 'in', 'look'].includes(gh.st) && gh.place === 'window' ? 1 : ['sign', 'in', 'look'].includes(gh.st) && gh.place === 'door' ? -1 : pick([-1, 1]);
  isGiri = !gh.cat && (gh.st === 'in' || gh.st === 'look' || (gh.st === 'sign' && gh.t > gh.len - GIRI));
}
function doOut() { if (mode !== 'play' || !hiding || caught()) return; hiding = false; isGiri = false; sound.out(); pads(); }

// 次のお化けを決める
function next(again) {
  count++;
  const quick = level === 'oni' && giri >= 0 && el < SECRET_TIME;      // ひみつのチャンス中は、ねこも来ない
  const catNow = !again && !quick && count > 2 && Math.random() < CAT_RATE;
  const place = again ? gh.place : pick(PLACES, gh.place), kind = again ? gh.kind : pick([0, 1, 2, 3, 4], gh.kind);
  gh = { st: 'sign', t: 0, len: again ? max(.5, now(L.sign) * .7) : now(L.sign), place, kind, cat: catNow, again }; sound[place]();
  if (!catNow) { say('お化けだ！隠れろ！', gh.len + .2); sound.hey(); voice('kakure' + count % 2); }
}
function peekOf(o, p, mood) {
  return { place: o.place, p, size: SIZE[o.place] * (o.cat ? .85 : GHOSTS[o.kind].size), draw: () => o.cat ? cat(time) : ghost(o.kind, mood, time) };
}

function stepPlay(dt) {
  // ----- 時間 -----
  if (!caught()) {
    const m = floor(el / 60); el += dt; if (total) left = max(0, left - dt);
    const s = total ? Math.ceil(left) : floor(el);
    if (s !== lastSec) {
      lastSec = s; hud(); if (el > 3 && s % 5 === 0) save();
      if (total && s === 10) voice('last'); if (total && s < 10 && s > 0) sound.tick();
      if (floor(el / 60) > m) say(`${m + 1}分たった！`, 1.2);
    }
    if (total && left <= 0) return win();
  }
  // ----- 隠れる子 -----
  hideP = lim(hideP + (hiding ? 1 : -1) * dt / .16);
  // ----- お化け -----
  gh.t += dt;
  const go = (st, len) => { gh.st = st; gh.t = 0; gh.len = len; };
  $('hide').classList.toggle('now', !hiding && !gh.cat && (gh.st === 'sign' || gh.st === 'in'));
  if (gh.st === 'look' && !gh.cat && gh.t > .14 && hideP < .6) return found();
  if (gh.t < gh.len) return;
  if (gh.st === 'wait') next(gh.again);
  else if (gh.st === 'sign') { go('in', .2); if (gh.cat) sound.cat(); }
  else if (gh.st === 'in') { go('look', gh.cat ? .8 : now(L.look) * rnd(.85, 1.15)); if (gh.cat) say('ねこだった！'); }
  else if (gh.st === 'look') { if (!gh.cat) if (safe()) return; go('leave', .22); }
  else if (gh.st === 'leave') {
    const again = !gh.cat && !gh.again && k01() > .35 && Math.random() < AGAIN_RATE;
    go('wait', again ? .3 : now(L.gap)); gh.again = again;
  } else if (gh.st === 'alert') go('come', .4);
  else if (gh.st === 'come') { go('hello', HELLO_TIME); voice('hello' + gh.kind); }
  else if (gh.st === 'hello') { hearts--; drawHearts(); sound.heart(); go('back', .35); }
  else if (gh.st === 'back') { if (hearts <= 0) return lose(); go('wait', now(L.gap)); gh.again = false; }
}
// 見つからずに、お化けが帰った。ひみつでクリアしたら true
function safe() {
  if (!fresh) { say('セーフ！'); voice('inai' + floor(rnd(0, 3))); return; }   // 隠れたままだと、点は入らない
  fresh = false;
  streak++; score += L.pt * (isGiri ? 3 : 1); sound.safe();
  if (isGiri) { if (giri >= 0) giri++; say(`ギリギリ！ +${L.pt * 3}点`); voice('giri'); } else { giri = -1; say(`セーフ！ +${L.pt}点`); voice('inai' + floor(rnd(0, 3))); }
  isGiri = false;
  if (streak % HEAL === 0 && hearts < HEARTS) { hearts++; drawHearts(); say('ハートが戻った！', 1.3); sound.heal(); voice('heal'); }
  hud();
  if (level === 'oni' && giri >= SECRET && el <= SECRET_TIME) { win(true); return true; }
}
function found() {
  gh.from = startPos(peekOf(gh, 1, 'look')); gh.st = 'alert'; gh.t = 0; gh.len = .35; streak = 0; giri = -1; hiding = false; pads();
  $('hide').classList.remove('now'); if (talking) try { talking.stop(); } catch (e) {} say(''); sound.found();
}

// ----- 終わり -----
function finish(m, word) {
  const old = data.best[level] || 0, rec = score > old; if (rec) data.best[level] = score;
  delete data.save[level]; show(m); $('word').textContent = word; $('note').textContent = '';
  $('result').innerHTML = `<b>${score}点</b>${rec ? 'ハイスコア！' : `最高 ${old}点`}`; $('board').innerHTML = '';
  return rec;
}
function win(secret) {
  score += total ? L.pt * 100 : 0; const rec = finish('win', secret ? '伝説の早業！' : '隠れきった！');
  let v = 'win', n = '';
  if (level === 'hard' && !data.open.oni) { data.open.oni = 1; n = '鬼レベルが出た！'; v = 'oni'; }
  if (level === 'oni') {
    if (secret && !data.open.akuma) { data.open.akuma = 1; n = 'やばい悪魔ハイスコアレベルが出た！'; v = 'akuma'; }
    // 鬼をクリアすると、ぜんぶのハイスコアが出る
    $('result').innerHTML = ''; $('board').innerHTML = `<caption>ハイスコア</caption>` + Object.keys(LEVELS).filter(k => k !== 'akuma' || data.open.akuma).map(k => `<tr${k === level && rec ? ' class="new"' : ''}><th>${k === 'akuma' ? '悪魔' : LEVELS[k].name}</th><td>${data.best[k] ? data.best[k] + '点' : 'まだ'}</td></tr>`).join('');
  }
  $('note').textContent = n; keep(); sound.win(); voice(v);
  bits = Array.from({ length: calm ? 0 : 90 }, () => ({ x: rnd(0, 1), y: rnd(-1, 0), v: rnd(.25, .55), r: rnd(0, 6), c: pick(['#e8433f', '#ffd23f', '#1f7fd0', '#35a08f', '#ff8fb8']) }));
}
function lose() { finish('lose', '失敗'); keep(); paintClear(); voice('becha'); }

// ================= 絵の具ガトリング =================
// 絵の具は、画面のいちばん手前の canvas（#paint）に くっつく。指でこすると ふける
const pc = $('paint'), px = pc.getContext('2d'), COLORS = ['#ff3b5c', '#ffc400', '#19b5ff', '#2ecc5b', '#ff7a1a', '#a04dff', '#ff6fc1'];
let shots = [], drips = [], shotT = 0, shake = 0, wipeP = null, wipeT = 0, spin = 0, splats = 0;
function paintSize() { if (pc.width !== W * dpr || pc.height !== H * dpr) { pc.width = W * dpr; pc.height = H * dpr; } }
function paintClear() { px.setTransform(1, 0, 0, 1, 0, 0); px.clearRect(0, 0, pc.width, pc.height); shots = []; drips = []; shotT = splats = shake = 0; }
const muzzle = () => ({ x: R.cx, y: loseY() - U * .13 });
const loseY = () => H * (R.wide ? .8 : .66);
function stepPaint(dt) {
  shake = max(0, shake - dt * 5);
  if (modeT > .35 && modeT < PAINT_TIME) {
    spin += dt * 14; shotT -= dt;
    // 画面をマス目に分けて、まんべんなく飛ばす
    if (shotT <= 0) { shotT = .075; const n = splats++, c = R.wide ? 7 : 4, r = R.wide ? 4 : 7, q = (n * 11) % (c * r); shots.push({ x: (q % c + rnd(.1, .9)) / c * W, y: (floor(q / c) + rnd(.1, .9)) / r * H, t: 0, c: COLORS[n % COLORS.length], r: rnd(.075, .15) * max(U, min(W, H) * .8) }); sound.shot(); }
  } else spin += dt * max(0, 14 - (modeT - PAINT_TIME) * 12) * (modeT > .35 ? 1 : 0);
  for (const s of shots) if ((s.t += dt / .2) >= 1) splat(s); shots = shots.filter(s => s.t < 1);
  // たれる絵の具
  px.setTransform(dpr, 0, 0, dpr, 0, 0);
  for (const d of drips) {
    if ((d.wait -= dt) > 0) continue; const v = d.v * dt * lim(d.len / 60, .15, 1), y0 = d.y; d.y += v; d.len -= v;
    px.lineCap = 'round'; px.lineWidth = d.r * 2; px.strokeStyle = d.c; px.beginPath(); px.moveTo(d.x, y0); px.lineTo(d.x, d.y); px.stroke();
    px.beginPath(); px.arc(d.x, d.y, d.r * 1.18, 0, TAU); px.fillStyle = d.c; px.fill();
    px.lineWidth = d.r * .4; px.strokeStyle = 'rgba(255,255,255,.55)'; px.beginPath(); px.moveTo(d.x - d.r * .45, y0 - d.r * .4); px.lineTo(d.x - d.r * .45, d.y - d.r * .2); px.stroke();
  }
  drips = drips.filter(d => d.len > 1 && d.y < H + 20);
}
// べちゃ！ 1つ分
function splat({ x, y, c, r }) {
  sound.splat(); shake = 1; px.setTransform(dpr, 0, 0, dpr, 0, 0);
  const n = floor(rnd(9, 14)), arms = Array.from({ length: n }, (_, i) => ({ a: (i + rnd(-.3, .3)) / n * TAU, l: rnd(1.05, 1.75) * r, w: rnd(.1, .2) * r }));
  const blob = (dx, dy, col) => {
    px.fillStyle = px.strokeStyle = col; px.lineCap = 'round'; px.beginPath(); px.arc(x + dx, y + dy, r * .92, 0, TAU); px.fill();
    for (const q of arms) { const ex = x + dx + cos(q.a) * q.l, ey = y + dy + sin(q.a) * q.l; px.beginPath(); px.moveTo(x + dx + cos(q.a - .3) * r * .85, y + dy + sin(q.a - .3) * r * .85); px.quadraticCurveTo(x + dx + cos(q.a) * r * 1.02, y + dy + sin(q.a) * r * 1.02, ex, ey); px.quadraticCurveTo(x + dx + cos(q.a) * r * 1.02, y + dy + sin(q.a) * r * 1.02, x + dx + cos(q.a + .3) * r * .85, y + dy + sin(q.a + .3) * r * .85); px.fill(); px.beginPath(); px.arc(ex, ey, q.w, 0, TAU); px.fill(); }
  };
  px.save(); px.shadowColor = 'rgba(20,10,40,.5)'; px.shadowBlur = r * .25 * dpr; px.shadowOffsetY = r * .1 * dpr; blob(0, 0, c); px.restore();
  blob(0, r * .05, mixDark(c)); blob(0, -r * .02, c);                         // 下のふちを暗くして、もり上がって見せる
  for (let i = 0; i < 7; i++) { const a = rnd(0, TAU), l = rnd(1.6, 2.5) * r, q = rnd(.03, .1) * r; px.fillStyle = c; px.beginPath(); px.arc(x + cos(a) * l, y + sin(a) * l, q, 0, TAU); px.fill(); }
  // ぬれたつや
  px.strokeStyle = 'rgba(255,255,255,.8)'; px.lineWidth = r * .11; px.beginPath(); px.arc(x, y, r * .68, PI * 1.08, PI * 1.42); px.stroke();
  px.fillStyle = 'rgba(255,255,255,.85)'; px.beginPath(); px.arc(x - r * .02, y - r * .7, r * .055, 0, TAU); px.fill();
  px.fillStyle = 'rgba(255,255,255,.14)'; px.beginPath(); px.ellipse(x + r * .15, y + r * .3, r * .5, r * .3, .3, 0, TAU); px.fill();
  for (let i = 0; i < 2; i++) drips.push({ x: x + rnd(-.6, .6) * r, y: y + r * .6, r: rnd(.07, .14) * r, len: rnd(.8, 3.4) * r, v: rnd(40, 130), c, wait: rnd(.1, .5) });
}
const mixDark = c => blend(c, '#2a2147', .32);
// 指でこすって、ふく
function wipe(e) {
  const b = stage.getBoundingClientRect(), p = { x: e.clientX - b.left, y: e.clientY - b.top }, q = wipeP || p;
  px.setTransform(dpr, 0, 0, dpr, 0, 0); px.save(); px.globalCompositeOperation = 'destination-out'; px.strokeStyle = '#000'; px.lineCap = 'round'; px.lineWidth = 58; px.beginPath(); px.moveTo(q.x, q.y); px.lineTo(p.x + .1, p.y); px.stroke(); px.restore();
  drips = drips.filter(d => abs(d.x - p.x) > 34 || abs(d.y - p.y) > 40); wipeP = p; if (time - wipeT > .12) { wipeT = time; sound.wipe(); }
}

function music(dt) {
  if (mode !== 'play' || gh.st === 'look' || caught()) return;
  beatT -= dt; if (beatT > 0) return;
  beatT = mix(.24, .16, k01()); const f = TUNE[beat++ % TUNE.length]; if (f) { tone('triangle', f, f * .98, .14, .13); tone('sine', f / 2, f / 2, .12, .16); }
}

// ================= 画面を描く =================
// 左右の壁と、隠れている子。inside = 隠れている側（-1 左、1 右、0 いない）
function walls(inside) {
  const hid = R.ks * 1.05;
  if (inside) at(R.cx + inside * (R.wx - U * .115), R.ky - R.ks * .02, R.ks * .92, () => kid('ok', time, 0), inside * -.1);
  for (const d of [-1, 1]) at(R.cx + d * R.wx, R.ky + U * .015, hid, () => wallArt(level === 'akuma' && mode === 'play' ? '#b03a5c' : '#ee9a5b'));
}
function drawPlay() {
  const o = gh, seen = caught(), pk = [];
  if (o.st === 'in' || o.st === 'look' || o.st === 'leave') pk.push(peekOf(o, o.st === 'in' ? o.t / o.len : o.st === 'leave' ? 1 - o.t / o.len : 1, o.st === 'leave' ? 'huh' : 'look'));
  else if (o.st === 'alert') pk.push(peekOf(o, 1, 'hello'));
  room(total ? ease((k01() - .8) / .2) * .5 : 0, pk, o.st === 'sign' ? o.place : '', o.st === 'sign' ? .5 + .5 * o.t / o.len : 0);
  // ガタガタの文字
  if (o.st === 'sign') {
    const p = { window: [R.win.x, R.win.y - R.win.h * .1], door: [R.door.x, R.fy - R.door.h * .55], chest: [R.chest.x, R.chest.y - R.chest.h * 1.6], ceiling: [R.cx, R.wide ? U * .62 : R.fy - U * .58] }[o.place], q = calm ? 0 : sin(time * 40) * U * .008;
    words(NOISE[o.place], p[0] + q, p[1], U * .085, '#ffd23f');
  }
  walls(hideP >= .75 ? side : 0);
  // 見つかった！ → 近寄ってくる → ハロー！
  if (o.st === 'come' || o.st === 'hello' || o.st === 'back') {
    const p = o.st === 'come' ? ease(o.t / o.len) : 1, big = U * .86 * mix(1, GHOSTS[o.kind].size, .5), f = o.from, end = { x: R.cx + U * .1, y: R.ky + U * .02 }, bk = o.st === 'back' ? ease(o.t / o.len) : 0;
    g.fillStyle = `rgba(20,14,50,${.45 * p * (1 - bk)})`; g.fillRect(0, 0, W, H);
    at(mix(f.x, end.x, p) + bk * W, mix(f.y, end.y, p) + sin(time * 6) * U * .012, mix(f.s, big, p), () => ghost(o.kind, 'hello', time), mix(f.r, 0, p));
    if (o.st === 'hello') bubble('ハロー！', lim(R.cx - U * .02, U * .4, W - U * .4), max(R.ky - big * 1.3, U * .12 + 74), U * .15, o.t / .18);
  }
  // 外にいる子。隠れるときは、左か右の壁へ走る
  if (hideP < .75) {
    const e = ease(hideP / .75), x = seen && o.st !== 'alert' ? mix(R.kx, R.kx - U * .24, o.st === 'come' ? ease(o.t / o.len) : o.st === 'back' ? 1 - ease(o.t / o.len) : 1) : R.kx;
    const jump = o.st === 'alert' ? abs(sin(o.t * 14)) * R.ks * .2 : abs(sin(e * PI * 2)) * R.ks * .1;
    const mood = seen || (!o.cat && (o.st === 'sign' || o.st === 'in')) ? 'wow' : 'ok';
    at(mix(x, R.cx + side * R.wx, e), R.ky - jump, R.ks, () => kid(mood, time, seen ? 1 : 0), side * e * .25);
    if (o.st === 'alert') words('！', R.kx, R.ky - R.ks * 1.35, U * .16, '#ffd23f');
  }
}

function drawTitle() {
  const t = time, p = o => lim(sin(t * 1.3 + o) * 1.6 + .55);
  room(0, [
    { place: 'window', p: p(0), size: SIZE.window, draw: () => ghost(1, 'look', t) },
    { place: 'door', p: p(2.1), size: SIZE.door, draw: () => ghost(0, 'look', t + 1) },
    { place: 'chest', p: p(4.2), size: SIZE.chest, draw: () => ghost(3, 'look', t + 2) }], '', 0);
  walls(-1);
}

// 絵の具のガトリング（正面から見たところ）。中心が (0,0)
function gatling() {
  for (const [i, x] of [-.62, 0, .62].entries()) { box(x - .2, -1.62, .4, .75, .1, '#e9f6ff', true); box(x - .2, -1.35, .4, .48, .1, COLORS[(i * 2) % 7], true); box(x - .13, -1.74, .26, .14, .04, '#ffd23f', true); }   // 絵の具のびん
  box(-.95, -.95, 1.9, .3, .1, '#8a86b8', true); oval(0, 0, .98, .98, '#5d5990', true); oval(0, 0, .82, .82, '#8a86b8', true);
  for (let i = 0; i < 6; i++) { const a = spin + i * TAU / 6, x = cos(a) * .52, y = sin(a) * .52; oval(x, y, .23, .23, COLORS[i], true); oval(x, y, .13, .13, '#1b1530', true); }
  oval(0, 0, .15, .15, '#ffd23f', true);
}
// 失敗の絵。お化けがガトリングで、絵の具をべちゃべちゃべちゃ！
function drawLose() {
  const t = modeT, cy = loseY(), firing = t > .35 && t < PAINT_TIME, z = firing && !calm ? 1 : 0;
  g.save(); g.translate(sin(time * 70) * shake * 5 * z, cos(time * 60) * shake * 5 * z);
  g.fillStyle = '#2c2760'; g.fillRect(-20, -20, W + 40, H + 40);
  g.save(); g.translate(R.cx, cy - U * .35); g.rotate(calm ? 0 : time * .12); g.fillStyle = '#3a3480'; for (let i = 0; i < 12; i++) { g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, W + H, i * TAU / 12, (i + .5) * TAU / 12); g.fill(); } g.restore();
  oval(R.cx, cy, U * .62, U * .13, '#f7b733');
  for (const [k, x, d] of [[1, -1, 0], [4, 1, .1], [3, -.56, .2], [2, .56, .15]]) { const p = boing((t - d) / .25), far = abs(x) === 1; at(R.cx + x * U * .4, cy + (far ? -U * .02 : -U * .16) + (1 - p) * U * .6 - abs(sin(time * 6 + k)) * U * .03, U * (far ? .4 : .5) * GHOSTS[k].size, () => ghost(k, 'hello', time + k, 2)); }
  const back = firing ? sin(time * 60) * .012 * U : 0;
  at(R.cx, cy + U * .03 + back, U * .78 * boing(t / .25), () => ghost(0, 'hello', time));
  const m = muzzle(); at(m.x, m.y + back * 1.5, U * .135 * boing((t - .1) / .25), gatling);
  // 飛んでくる絵の具。手前に来るほど大きい
  for (const s of shots) { const p = s.t * s.t; oval(mix(m.x, s.x, p), mix(m.y, s.y, p), mix(.12, .8, p) * s.r, mix(.12, .8, p) * s.r, s.c, true); }
  g.restore();
}

// ================= 説明書 =================
// ゲームと同じ絵を、小さい canvas にかく
const BOOK = [
  ['お化けが出たら<b class="r">隠れる</b>。左か右の壁へ走るよ', () => { at(.34, .93, .62, () => kid('wow', 0, 1)); at(1.18, .97, .72, () => wallArt()); at(.78, .45, .4, () => ghost(1, 'look', .3)); }],
  ['帰ったら<b class="b">戻る</b>。隠れたままだと、点は入らないよ', () => { at(1.18, .97, .72, () => wallArt()); at(.62, .95, .7, () => kid('fun', 0, 1)); }],
  ['見つかると「ハロー！」。ハートが1つ減る', () => { at(.98, 1, .86, () => ghost(0, 'hello', .2)); at(.36, .96, .55, () => kid('wow', 0, 1)); }],
  ['ハートが0で失敗。絵の具は指でふけるよ', () => { at(.75, 1.05, .95, () => ghost(4, 'hello', .2)); at(.75, .78, .2, gatling); for (const [x, y, c] of [[.2, .3, 0], [1.3, .25, 2], [1.28, .8, 3], [.2, .8, 1]]) oval(x, y, .13, .12, COLORS[c], true); }],
  [`${HEAL}回つづけて隠れると、ハートが1つ戻る`, () => { at(.75, .5, .036, () => { g.translate(-12, -12); const h = new Path2D('M12 21C4 15 2 11 2 7.6 2 4.4 4.4 2.6 7 2.6c2.2 0 4 1.2 5 3.2 1-2 2.8-3.2 5-3.2 2.6 0 5 1.8 5 5C22 11 20 15 12 21z'); g.fillStyle = '#e8433f'; g.fill(h); g.stroke(h); }); }],
  ['ギリギリで隠れると3倍の点。鬼には、すぐクリアできるひみつがあるらしい…', () => { words('？', .75, .54, .8, '#ffd23f'); }],
];
function drawBook() {
  $('pages').innerHTML = BOOK.map(([t]) => `<li><canvas width="300" height="200"></canvas><p>${t}</p></li>`).join('');
  const u = U; U = 1.3;
  $('pages').querySelectorAll('canvas').forEach((c, i) => { g = c.getContext('2d'); g.setTransform(200, 0, 0, 200, 0, 0); g.strokeStyle = INK; g.lineWidth = .016; g.fillStyle = '#4a4fa5'; g.fillRect(0, 0, 1.5, 1); g.fillStyle = '#8a5566'; g.fillRect(0, .78, 1.5, .22); BOOK[i][1](); });
  U = u; g = ctx;
}
function drawWin() {
  const t = modeT; room(ease(t / .8), [], '', 0);
  GHOSTS.forEach((o, i) => at(R.cx + (i - 2) * min(W * .2, U * .42), R.fy + U * .08 - abs(sin(time * 3 + i)) * U * .03, U * .29 * o.size, () => ghost(i, 'hello', time + i * .4)));
  at(R.cx, R.ky + U * .05 - abs(sin(time * 7)) * U * .09, R.ks * 1.2, () => kid('fun', time, 1));
  for (const b of bits) { b.y += b.v / 60; if (b.y > 1.05) b.y = -.05; g.save(); g.translate(b.x * W + sin(time * 2 + b.r) * 12, b.y * H); g.rotate(b.r + time * 3); g.fillStyle = b.c; g.fillRect(-6, -4, 12, 8); g.restore(); }
}

function step(dt) {
  time += dt; modeT += dt;
  if (sayT > 0 && (sayT -= dt) <= 0) $('say').innerHTML = '';
  if (mode === 'play') { stepPlay(dt); music(dt); }
  if (mode === 'lose') stepPaint(dt);
}
function draw() { g = ctx; g.setTransform(dpr, 0, 0, dpr, 0, 0); ({ title: drawTitle, ask: drawTitle, book: drawTitle, play: drawPlay, lose: drawLose, win: drawWin })[mode](); }
let last = 0;
function loop(now) { const dt = min(.05, (now - last) / 1000 || 0); last = now; step(dt); draw(); requestAnimationFrame(loop); }

// ================= ボタン =================
$('hide').addEventListener('pointerdown', doHide); $('out').addEventListener('pointerdown', doOut);
$('hide').addEventListener('click', doHide); $('out').addEventListener('click', doOut);     // キーボードで押したとき
$('again').addEventListener('click', () => start(level));
$('levels').addEventListener('click', e => { const b = e.target.closest('button'); if (b && !b.disabled) choose(b.dataset.lv); });
$('cont').addEventListener('click', () => start(asked, true)); $('fresh').addEventListener('click', () => start(asked));
$('home').addEventListener('click', title); $('home2').addEventListener('click', title);
$('how').addEventListener('click', () => { audioOn(); sound.out(); show('book'); drawBook(); }); $('close').addEventListener('click', title); $('noask').addEventListener('click', title);
stage.addEventListener('pointermove', e => { if (mode === 'lose' && (e.buttons || e.pointerType === 'touch')) wipe(e); }); stage.addEventListener('pointerdown', e => { if (mode === 'lose') { wipeP = null; wipe(e); } });
$('mute').addEventListener('click', () => { mute = !mute; if (out) out.gain.value = mute ? 0 : .7; $('mute').setAttribute('aria-pressed', mute); $('mute').setAttribute('aria-label', mute ? '音を出す' : '音を消す'); });
addEventListener('keydown', e => { if (mode !== 'play' || e.repeat) return; if (e.key === 'ArrowDown') doHide(); if (e.key === 'ArrowUp') doOut(); });   // パソコンなら ↓ で隠れる、↑ で戻る
addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('visibilitychange', () => { if (ac) document.hidden ? ac.suspend() : ac.resume(); });
new ResizeObserver(resize).observe(stage); resize(); drawHearts(); title();
if (document.fonts) document.fonts.load('20px "Mochiy Pop One"', 'ハロー！').catch(() => {});
 requestAnimationFrame(loop);
