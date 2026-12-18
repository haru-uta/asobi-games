{
'use strict';
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const NS = 'http://www.w3.org/2000/svg';
const GC = ['', 'var(--g1)', 'var(--g2)', 'var(--g3)', 'var(--g4)', 'var(--g5)', 'var(--g6)', 'var(--g7)', 'var(--g8)'];
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/* ---------- 記録（この端末の中だけ） ---------- */
const KEY = 'kanjiPita.v1';
const fresh = () => ({ set: { grade: 1, range: 'only', n: 5, tm: 'A', sound: true, bgm: true, timer: false, tol: 'easy', voice: true, calm: false, twist: true }, kj: {}, miss: {}, recent: [], days: {}, total: { q: 0, ok: 0 }, byg: {}, bym: {}, stamps: 0, pt: 0, wear: { head: '', face: '', neck: '', back: '' }, stage: -1, bonusDay: '', gkSeen: 0 });
const QNS = [5, 10, 20, 30]; // 1回の もんだい数
const TMS = [['A', 'えらぶ', '2つの もんから 正しい かんじを えらんで、'], ['C', 'よむ', '2つの もんから 正しい よみかたを えらんで、'], ['B', 'かく', 'かんじを かくと もんが ひらく。'], ['M', 'まぜる', 'えらぶ・よむ・かくが まざって 出る。']]; // トロッコの あそびかた
const KYU = g => 11 - g; // 漢字検定の級。10〜5級の対象の漢字は 1〜6年の配当漢字と同じ（80・240・440・642・835・1026字）。4級=7・3級=8 は協会の級別漢字表（2020年2月発表）の313字・284字
const GS = [1, 2, 3, 4, 5, 6, 7, 8], GN = g => g <= 6 ? g + '年' : KYU(g) + '級'; // 学年（7・8 は中学の字）と その短い呼び名
let S = fresh();
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
try {
  const raw = localStorage.getItem(KEY);
  if (raw) {
    const o = JSON.parse(raw), f = fresh();
    if (isObj(o)) {
      for (const k of ['kj', 'miss', 'days', 'byg', 'bym']) if (isObj(o[k])) f[k] = o[k];
      if (Array.isArray(o.recent)) f.recent = o.recent.filter(x => typeof x === 'string');
      if (isObj(o.total) && Number.isFinite(o.total.q) && Number.isFinite(o.total.ok)) f.total = o.total;
      if (Number.isFinite(o.stamps)) f.stamps = o.stamps;
      for (const [c, v] of Object.entries(f.kj)) if (!isObj(v)) delete f.kj[c]; else for (const k of ['a', 'b', 'c', 'bp', 't']) if (k in v && !(Number.isFinite(v[k]) && v[k] >= 0)) delete v[k];
      for (const d of Object.keys(f.days)) if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !Number.isFinite(f.days[d])) delete f.days[d];
      { const q = Math.max(0, Math.floor(f.total.q) || 0); f.total = { q, ok: Math.min(q, Math.max(0, Math.floor(f.total.ok) || 0)) }; }
      const PMAX = 1e7, nn = v => Math.min(PMAX, Math.max(0, Math.floor(v)));
      f.pt = Number.isFinite(o.pt) ? nn(o.pt) : nn(f.total.ok * 10 + (f.total.q - f.total.ok) * 3); // まえの記録にも ポイントを つける
      f.gkSeen = Number.isFinite(o.gkSeen) ? nn(o.gkSeen) : f.pt;
      if (Number.isInteger(o.stage) && o.stage >= -1 && o.stage <= 2) f.stage = o.stage;
      if (typeof o.bonusDay === 'string') f.bonusDay = o.bonusDay;
      if (isObj(o.wear)) for (const k of Object.keys(f.wear)) if (typeof o.wear[k] === 'string') f.wear[k] = o.wear[k];
      if (isObj(o.set)) for (const k of Object.keys(f.set)) if (typeof o.set[k] === typeof f.set[k]) f.set[k] = o.set[k];
      if (!GS.includes(f.set.grade)) f.set.grade = 1;
      if (!QNS.includes(f.set.n)) f.set.n = 5;
      if (!TMS.some(t => t[0] === f.set.tm)) f.set.tm = 'A';
      for (const [w, v] of Object.entries(f.miss)) if (!isObj(v) || !GS.includes(v.g) || !['A', 'B', 'C'].includes(v.m)) delete f.miss[w];
      S = f;
    }
  }
} catch (e) {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };

/* ---------- データ読み込み ---------- */
const D = { kanji: null, words: {}, strokes: {} };
const loading = (on, t) => { $('#loading').classList.toggle('on', on); if (t) $('#loadText').textContent = t; };
const INFL = {};
function getJSON(p) { if (!INFL[p]) INFL[p] = fetch(p).then(r => { if (!r.ok) throw new Error(p); return r.json(); }).catch(e => { delete INFL[p]; throw e; }); return INFL[p]; }
async function need(grades, strokes) {
  const jobs = [];
  if (!D.kanji) jobs.push(['k', 0]);
  for (const g of grades) { if (!D.words[g]) jobs.push(['w', g]); if (strokes && !D.strokes[g]) jobs.push(['s', g]); }
  if (!jobs.length) return;
  let done = 0; loading(true, `じゅんび ちゅう… 0/${jobs.length}`);
  try {
    await Promise.all(jobs.map(async ([t, g]) => {
      if (t === 'k') D.kanji = await getJSON('data/kanji.json');
      if (t === 'w') D.words[g] = await getJSON(`data/words_g${g}.json`);
      if (t === 's') D.strokes[g] = await getJSON(`data/strokes_g${g}.json`);
      done++; $('#loadText').textContent = `じゅんび ちゅう… ${done}/${jobs.length}`;
    }));
  } catch (e) { loading(true, 'よみこみに しっぱいしました。もういちど ひらいてね'); setTimeout(() => loading(false), 2500); throw e; }
  loading(false);
}
const strokesOf = ch => { const k = D.kanji && D.kanji[ch]; if (!k) return null; return (D.strokes[k.g] && D.strokes[k.g][ch]) || null; };

/* ---------- 音 ---------- */
let AC = null;
const audio = () => { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } if (AC && AC.state === 'suspended' && !document.hidden) AC.resume().then(() => BGM.wake()).catch(() => {}); else if (AC) BGM.wake(); return AC; };
let FX = null, NZ = null;
// 効果音と曲の出口。軽い残響（ホールの響き）を足す
function fxBus() {
  if (FX || !AC) return FX;
  const ac = AC, comp = ac.createDynamicsCompressor(); comp.connect(ac.destination);
  const len = Math.floor(ac.sampleRate * 1.8), ir = ac.createBuffer(2, len, ac.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
  const rev = ac.createConvolver(); rev.buffer = ir; const wet = ac.createGain(); wet.gain.value = .28; rev.connect(wet); wet.connect(comp);
  const sfx = ac.createGain(); sfx.connect(comp); const send = ac.createGain(); send.gain.value = .55; sfx.connect(send); send.connect(rev);
  FX = { comp, rev, sfx }; return FX;
}
const sfxOn = () => S.set.sound ? audio() : null;
function tone(seq, type = 'triangle', vol = .18, rate = 1) {
  const ac = sfxOn(); if (!ac) return; const bus = fxBus().sfx;
  let t = ac.currentTime + .01;
  for (const [f0, d] of seq) {
    const f = f0 * rate, parts = type === 'bell' ? [[1, 1], [2.76, .26], [5.4, .08]] : [[1, 1]];
    for (const [m, v] of parts) {
      const o = ac.createOscillator(), g = ac.createGain(), dd = type === 'bell' ? d * (m > 1 ? 1.4 : 3) : d;
      o.type = type === 'bell' ? 'sine' : type; o.frequency.value = f * m; o.connect(g); g.connect(bus);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * v, t + .008); g.gain.exponentialRampToValueAtTime(.001, t + dd);
      o.start(t); o.stop(t + dd + .02);
    }
    t += d * .62;
  }
}
function seqBus() { const b = fxBus(); if (!b.seq) { b.seq = AC.createGain(); b.seq.connect(b.sfx); } return b.seq; }
function cancelSeq() { if (FX && FX.seq) { FX.seq.gain.setTargetAtTime(0, AC.currentTime, .03); FX.seq = null; } }
function nz(t, dur, vol, type, f1, f2, dest) {
  const ac = AC, bus = dest || fxBus().sfx;
  if (!NZ) { NZ = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = NZ.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  src.buffer = NZ; src.loop = true; f.type = type; f.frequency.setValueAtTime(f1, t); if (f2) f.frequency.exponentialRampToValueAtTime(f2, t + dur);
  src.connect(f); f.connect(g); g.connect(bus);
  g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(.02, dur / 3)); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  src.start(t); src.stop(t + dur + .05);
}
function thud(t, vol, dest) {
  const ac = AC, o = ac.createOscillator(), g = ac.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(160, t); o.frequency.exponentialRampToValueAtTime(45, t + .2); o.connect(g); g.connect(dest || fxBus().sfx);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + .3); o.start(t); o.stop(t + .35);
}
const SFX = {
  tap: () => tone([[880, .05]], 'sine', .06),
  ok: (c = 1) => tone([[1047, .09], [1319, .09], [1568, .09], [2093, .3]], 'bell', .12, Math.pow(2, Math.min(Math.max(c, 1) - 1, 5) * 2 / 12)),
  pita: () => { const ac = sfxOn(); if (!ac) return; const t = ac.currentTime + .01; thud(t, .5); nz(t, .1, .1, 'highpass', 3000); },
  ng: () => tone([[440, .12], [349, .2]], 'triangle', .1),
  stroke: () => tone([[1200 + Math.random() * 200, .05]], 'sine', .05),
  whoosh: () => { const ac = sfxOn(); if (!ac) return; nz(ac.currentTime + .01, .32, .05, 'bandpass', 500, 2600); },
  sting: () => { const ac = sfxOn(); if (!ac) return; const t = ac.currentTime + .02; thud(t, .45); nz(t, .9, .06, 'highpass', 5000); for (const f of [523, 659, 784]) tone([[f, .5]], 'square', .04); tone([[1047, .5]], 'bell', .08); },
  roll: d => { const ac = sfxOn(); if (!ac) return; const t0 = ac.currentTime + .02, q = seqBus(); for (let x = 0; x < d; x += .045) nz(t0 + x, .05, .03 + .12 * (x / d) ** 2, 'bandpass', 1800, 0, q); thud(t0 + d, .5, q); nz(t0 + d, 1.2, .09, 'highpass', 4500, 0, q); },
  star: k => tone([[[1319, 1568, 2093][k], .3]], 'bell', .14),
  fan: () => tone([[523, .14], [659, .14], [784, .14], [1047, .4], [988, .14], [1047, .5]], 'bell', .11),
  chirp: () => tone([[1760, .06], [2093, .06], [1760, .05], [2349, .1]], 'sine', .07)
};
// 音で つまずいても 画面の演出は 止めない
for (const k of Object.keys(SFX)) { const f = SFX[k]; SFX[k] = (...a) => { try { f(...a); } catch (e) {} }; }
function say(text) {
  if (!S.set.voice || !('speechSynthesis' in window)) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text); u.lang = 'ja-JP'; u.rate = .85;
    const v = speechSynthesis.getVoices().find(v => /ja/i.test(v.lang)); if (v) u.voice = v;
    u.onstart = () => BGM.duck(true);
    u.onend = u.onerror = () => BGM.duck(cur === 'quiz' && answered);
    speechSynthesis.speak(u);
  } catch (e) {}
}

/* ---------- BGM（その場で鳴らす自作の曲。外のファイルは使わない） ---------- */
const BGM = (() => {
  const mf = n => 440 * Math.pow(2, (n - 69) / 12);
  const CH = { C: [60, 64, 67], Am: [57, 60, 64], F: [57, 60, 65], G: [55, 59, 62], Em: [55, 59, 64], Dm: [57, 62, 65] };
  const RT = { C: 36, Am: 45, F: 41, G: 43, Em: 40, Dm: 38 };
  const _ = null;
  // クイズの曲: テレビのクイズのような、はずむ 8ビート（132）。16小節で1周
  const QUIZ = {
    bpm: 132, swing: 0, bars: ['C', 'Am', 'F', 'G', 'C', 'Am', 'F', 'G', 'F', 'G', 'Em', 'Am', 'F', 'G', 'C', 'C'],
    mel: [
      [72, _, 76, 79, 76, _, 72, _], [69, _, 72, 76, 72, _, 69, _], [65, 69, 72, 77, 76, _, 72, _], [74, _, 71, 67, 71, 74, 79, _],
      [72, _, 76, 79, 84, _, 79, _], [81, _, 79, 76, 72, _, 76, _], [77, _, 76, 72, 69, 72, 77, _], [79, _, _, 74, 79, _, 83, _],
      [77, _, 77, 76, 77, _, 72, _], [79, _, 79, 77, 79, _, 74, _], [76, _, 79, 76, 71, _, 76, _], [72, _, 76, 72, 69, _, _, _],
      [65, _, 69, 72, 77, _, 76, _], [74, _, 77, 79, 83, _, 79, _], [84, _, 79, 76, 72, _, 76, 79], [84, _, _, _, _, _, _, _]
    ],
    drums: true, stab: true, lead: 'square', leadVol: .045, bassVol: .2
  };
  // ホームと結果の曲: ゆったりした分散和音（100）
  const HOME = {
    bpm: 100, bars: ['C', 'G', 'Am', 'F', 'C', 'G', 'F', 'C'],
    mel: [
      [76, _, _, 79, _, _, 77, 76], [74, _, _, 71, _, _, 72, 74], [72, _, _, 76, _, _, 74, 72], [69, _, 72, _, 77, _, 76, _],
      [76, _, _, 79, _, _, 84, _], [83, _, 81, _, 79, _, 74, _], [77, _, 76, _, 74, _, 72, 74], [72, _, _, _, _, _, _, _]
    ],
    drums: false, arp: true, lead: 'triangle', leadVol: .07, bassVol: .14
  };
  const SONGS = { quiz: QUIZ, home: HOME };
  let out = null, noiseBuf = null, iv = null, song = null, want = null, step = 0, nextT = 0, ducked = false, tempo = 1, swT = null;
  const LEVEL = .5;
  function osc(t, f, dur, type, vol, dest = out) {
    const ac = AC, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); o.connect(g); g.connect(dest);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.0005, t + dur);
    o.start(t); o.stop(t + dur + .03); return o;
  }
  function noise(t, dur, vol, hp) {
    const ac = AC;
    if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate * .5, ac.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noiseBuf; f.type = 'highpass'; f.frequency.value = hp; s.connect(f); f.connect(g); g.connect(out);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0005, t + dur); s.start(t); s.stop(t + dur + .02);
  }
  function kick(t) { const o = osc(t, 140, .22, 'sine', .55); o.frequency.exponentialRampToValueAtTime(42, t + .18); }
  function playStep(i, t) {
    const s = song, e = 60 / (s.bpm * tempo) / 2, bar = Math.floor(i / 8) % s.bars.length, k = i % 8, ch = s.bars[bar], r = RT[ch];
    // ベース
    const bp = s.drums ? [0, 12, 7, 12, 0, 12, 7, 12][k] : [0, _, 7, _, 12, _, 7, _][k];
    if (bp !== null) osc(t, mf(r + bp), e * (s.drums ? .9 : 1.8), 'triangle', s.bassVol);
    if (s.drums) {
      if (k === 0 || k === 4 || (k === 7 && bar % 4 === 3)) kick(t);
      if (k === 2 || k === 6) noise(t, .12, .16, 1800);
      noise(t, .035, k % 2 ? .05 : .025, 7000);
      if (bar % 4 === 3 && k >= 6) noise(t, .08, .1, 1200); // 4小節ごとの合いの手
    }
    // 裏拍のコード（はずむ感じ）
    if (s.stab && k % 2 === 1) for (const n of CH[ch]) osc(t, mf(n), e * .5, 'square', .016);
    if (s.arp) { const a = CH[ch]; osc(t, mf([a[0], a[1], a[2], a[1] + 12, a[2], a[1], a[0] + 12, a[2]][k]), e * 1.6, 'sine', .05); }
    // 主旋律
    const m = s.mel[bar] && s.mel[bar][k];
    if (m) { osc(t, mf(m), e * 1.7, s.lead, s.leadVol * .8); osc(t, mf(m) * 1.005, e * 1.7, s.lead, s.leadVol * .35); osc(t, mf(m) * 2.003, e * 1.2, 'sine', s.leadVol * .25); }
  }
  function tick() {
    if (!AC || !song || AC.state !== 'running') return;
    if (nextT < AC.currentTime) nextT = AC.currentTime + .05; // 止まっていた後は今から
    const e = 60 / (song.bpm * tempo) / 2;
    while (nextT < AC.currentTime + .15) { playStep(step, nextT); nextT += e; step = (step + 1) % (song.bars.length * 8); }
  }
  function level() { return !S.set.bgm ? 0 : (ducked ? LEVEL * .35 : LEVEL) * (S.set.calm ? .45 : 1); }
  function start() {
    if (!want || !S.set.bgm || !AC) return;
    if (!out) { const fx = fxBus(); out = AC.createGain(); out.gain.value = 0; out.connect(fx.comp); const snd = AC.createGain(); snd.gain.value = .3; out.connect(snd); snd.connect(fx.rev); }
    if (song !== SONGS[want]) { song = SONGS[want]; step = 0; nextT = AC.currentTime + .08; }
    out.gain.cancelScheduledValues(AC.currentTime); out.gain.setTargetAtTime(level(), AC.currentTime, .15);
    if (!iv) iv = setInterval(tick, 30);
  }
  return {
    play(name) { if (want === name && song === SONGS[name] && iv) return; want = name; ducked = false; tempo = 1; clearTimeout(swT); if (song && song !== SONGS[name] && out && AC) { out.gain.setTargetAtTime(0, AC.currentTime, .05); swT = setTimeout(() => { swT = null; song = null; start(); }, 180); } else start(); },
    duck(on) { ducked = on; if (out && AC) out.gain.setTargetAtTime(level(), AC.currentTime, .12); },
    stop() { clearTimeout(swT); swT = null; if (out && AC) out.gain.setTargetAtTime(0, AC.currentTime, .1); clearInterval(iv); iv = null; song = null; },
    wake() { if (S.set.bgm && want) start(); },
    speed(x) { tempo = x; },
    _render: null
  };
})();
document.addEventListener('visibilitychange', () => { if (!AC) return; if (document.hidden) AC.suspend().catch(() => {}); else AC.resume().catch(() => {}); });

/* ---------- 花びら ---------- */
let preMute = null; // 消す前の おとの設定（もどす時に そのまま もどす）
$('#qSnd').addEventListener('click', () => { const on = !(S.set.sound || S.set.bgm), k3 = ['sound', 'bgm', 'voice']; if (on) Object.assign(S.set, preMute && (preMute.sound || preMute.bgm) ? preMute : { sound: true, bgm: true, voice: true }); else { preMute = Object.fromEntries(k3.map(k => [k, S.set[k]])); k3.forEach(k => { S.set[k] = false; }); try { speechSynthesis.cancel(); } catch (e) {} } save(); if (on) { audio(); BGM.play('quiz'); BGM.wake(); SFX.tap(); } else { cancelSeq(); BGM.stop(); } sndBtn(); });
function sndBtn() { const on = S.set.sound || S.set.bgm, b = $('#qSnd'); b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', on ? 'おとを けす' : 'おとを だす'); b.classList.toggle('off', !on); }
const reduced = () => S.set.calm || matchMedia('(prefers-reduced-motion: reduce)').matches; // 設定の「しずか モード」も 同じあつかい
const mkLayer = cv => ({ cv, c: cv.getContext('2d'), ps: [], run: false });
const LP = mkLayer($('#petals')), LF = mkLayer($('#fx'));
function runLayer(L) {
  const w = Math.round(L.cv.clientWidth * devicePixelRatio), h = Math.round(L.cv.clientHeight * devicePixelRatio);
  if (L.cv.width !== w || L.cv.height !== h) { L.cv.width = w; L.cv.height = h; }
  if (!L.run) { L.run = true; requestAnimationFrame(() => stepLayer(L)); }
}
function stepLayer(L) {
  const c = L.c; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, L.cv.width, L.cv.height); c.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  L.ps = L.ps.filter(p => p.life < p.max && p.y < L.cv.clientHeight + 30);
  for (const p of L.ps) {
    p.life++; p.vy += p.g; p.vx *= .985; p.vy *= .985; p.x += p.vx + (p.st ? 0 : Math.sin(p.life / 9) * .8); p.y += p.vy; p.r += p.vr;
    c.save(); c.translate(p.x, p.y); c.rotate(p.r); const k = Math.max(0, Math.min(1, (p.max - p.life) / (p.st ? 22 : 40))); c.globalAlpha = p.st ? k : Math.min(1, .35 + k); c.fillStyle = p.c; c.beginPath();
    const z = p.s * (p.st ? 1 : .3 + .7 * k);
    if (p.st) { c.moveTo(0, -z); c.quadraticCurveTo(0, 0, z, 0); c.quadraticCurveTo(0, 0, 0, z); c.quadraticCurveTo(0, 0, -z, 0); c.quadraticCurveTo(0, 0, 0, -z); }
    else { c.moveTo(0, -z); c.bezierCurveTo(z * .8, -z, z, -z * .2, 0, z); c.bezierCurveTo(-z, -z * .2, -z * .8, -z, 0, -z); }
    c.fill(); c.restore();
  }
  if (L.ps.length) requestAnimationFrame(() => stepLayer(L)); else { L.run = false; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, L.cv.width, L.cv.height); }
}
function burst(n = 46) {
  if (reduced()) return;
  const cols = ['#f2b544', '#ffe3a0', '#ffffff', '#9fc0ff', '#ffd27a'];
  for (let i = 0; i < n; i++) { const l = Math.random() < .5; LP.ps.push({ x: LP.cv.clientWidth * (l ? .06 : .94), y: LP.cv.clientHeight * .2, vx: (l ? 1 : -1) * (2 + Math.random() * 3), vy: -Math.random() * 7 - 2, r: Math.random() * Math.PI, vr: (Math.random() - .5) * .3, s: 6 + Math.random() * 7, c: cols[i % cols.length], life: 0, max: 150, g: .22 }); }
  runLayer(LP);
}
function sparkle(el, n = 26) {
  if (reduced() || !el) return;
  const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
  const cols = ['#f2b544', '#ffffff', '#ffe3a0', '#9fc0ff', '#7fe0b0'];
  for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = 3 + Math.random() * 7; LF.ps.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1.5, r: Math.random() * 3, vr: (Math.random() - .5) * .4, s: 5 + Math.random() * 7, c: cols[i % cols.length], life: 0, max: 50 + Math.random() * 15, g: .12, st: 1 }); }
  runLayer(LF);
}
function banner(text, cls = '') {
  if (reduced()) return;
  const b = document.createElement('div'); b.className = 'banner ' + cls; b.innerHTML = `<b>${esc(text)}</b>`;
  document.body.appendChild(b); setTimeout(() => b.remove(), 1100);
}
function stampText(host, text) {
  if (reduced()) return;
  const d = document.createElement('div'); d.className = 'stamp'; d.textContent = text; host.appendChild(d); setTimeout(() => d.remove(), 1200);
}
function restartAnim(el, cls) { el.classList.remove('enter', 'thump'); void el.offsetWidth; el.classList.add(cls); }

/* ---------- 書き順アニメ ---------- */
const measure = $('#measure');
const SAMP = new Map();
function sampled(d) {
  if (SAMP.has(d)) return SAMP.get(d);
  const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); measure.appendChild(p);
  const L = p.getTotalLength(), pts = [];
  for (let i = 0; i < 24; i++) { const q = p.getPointAtLength(L * i / 23); pts.push([q.x, q.y]); }
  p.remove(); const r = { L, pts }; SAMP.set(d, r); return r;
}
const GRID = '<rect x="2" y="2" width="105" height="105" rx="8" fill="none" stroke="#e7d9b8" stroke-width="1.4"/><path d="M54.5 4V105M4 54.5H105" stroke="#e7d9b8" stroke-width="1" stroke-dasharray="3 3"/>';
let animTok = 0;
function animate(svg, strokes, { grid = true, color = '#1f3150', speed = 1, width = 5.5, faint = false } = {}) {
  const tok = ++animTok; svg.dataset.tok = tok;
  svg.innerHTML = (grid ? GRID : '') + (faint ? '' : strokes.map(d => `<path d="${d}" fill="none" stroke="#d9dee8" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`).join(''));
  if (!strokes) return;
  let delay = 120;
  strokes.forEach((d, i) => {
    const p = document.createElementNS(NS, 'path'); const L = sampled(d).L;
    p.setAttribute('d', d); p.setAttribute('fill', 'none'); p.setAttribute('stroke', color); p.setAttribute('stroke-width', width);
    p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round');
    p.style.strokeDasharray = L + 1; p.style.strokeDashoffset = L + 1;
    svg.appendChild(p);
    const dur = Math.max(260, L * 11) / speed, at = delay;
    setTimeout(() => { if (svg.dataset.tok != tok) return; p.style.transition = `stroke-dashoffset ${dur}ms linear`; p.style.strokeDashoffset = 0; }, at);
    delay += dur + 110 / speed;
  });
  return delay;
}

/* ---------- 画面切り替え ---------- */
let cur = 'home';
let qTok = 0; // 問題ごとの番号。予約した処理はこれが変わったら何もしない
let rTok = 0; // 結果の演出の番号
var adult = false; // おとなの ページを ひらいているか
function show(id) { adult = false; if (id !== 'trolley') TR.close(); if (id !== 'quiz' && cur === 'quiz') { qTok++; clearTimeout(tmr); } if (id !== 'result' && cur === 'result') { rTok++; cancelSeq(); BGM.duck(false); } cur = id; if (id === 'trolley') BGM.stop(); else BGM.play(id === 'quiz' ? 'quiz' : 'home'); $$('.screen').forEach(s => s.classList.toggle('on', s.id === id)); document.body.dataset.scr = id; if (id !== 'result') $('#rankup').classList.remove('on', 'play'); if (id === 'gakuya') PG.renderGakuya(); if (id === 'home') renderHome(); if (id === 'pick') renderPick(); }
$$('[data-back]').forEach(b => b.addEventListener('click', () => { SFX.tap(); show(b.dataset.back); }));
function ask(text, o = {}) { return new Promise(res => { $('#cText').textContent = text;
  const y = $('#cYes'), n = $('#cNo'); y.textContent = o.yes || 'はい'; n.textContent = o.no || 'やめる';
  // 消える・終わる側は白、つづける側を目立たせる
  y.className = 'btn ' + (o.danger ? 'sub' : 'main'); n.className = 'btn ' + (o.danger ? 'main' : 'sub'); y.style.order = o.danger ? -1 : ''; $('#confirm').classList.add('on'); const done = v => { $('#confirm').classList.remove('on'); $('#cYes').onclick = $('#cNo').onclick = null; res(v); }; $('#cYes').onclick = () => done(true); $('#cNo').onclick = () => done(false); }); }

/* ---------- ホーム ---------- */
function collected() { return Object.entries(S.kj).filter(([c, v]) => !NOQ.includes(c) && (v.a || 0) + (v.c || 0) + (v.b || 0) > 0).length; }
/* トロッコ（2択）だけで せいかいした字は「あつめた」に入れず、「であった かんじ」として 別に見せる */
const isMet = ([c, v]) => !NOQ.includes(c) && (v.t || 0) > 0 && !((v.a || 0) + (v.c || 0) + (v.b || 0));
const metAll = () => Object.entries(S.kj).filter(isMet).length;
const metInGrade = g => D.kanji ? Object.entries(S.kj).filter(e => D.kanji[e[0]] && D.kanji[e[0]].g === g && isMet(e)).length : 0;
function renderHome() {
  const n = collected(), t = metAll();
  $('#homeStamp').innerHTML = n || t || S.total.q > 0 ? `<svg width="26" height="26" fill="#ffd94a"><use href="#star"/></svg>${[n || !t ? `あつめた かんじ ${n}こ` : '', t ? `であった かんじ ${t}こ` : ''].filter(Boolean).join(' ／ ')} ／ あそんだ日 ${Object.keys(S.days).length}日` : 'まずは「あそぶ」を おしてみよう';
  PG.hud();
}
const LINES = ['いっしょに がんばろう！', 'きょうも あそぼう！', 'かんじ だいすき！', 'ゆっくりで だいじょうぶ'];
$('#homeBird').addEventListener('click', () => {
  audio(); SFX.chirp(); const b = $('#homeBird'); b.classList.add('happy');
  $('#homeStamp').textContent = LINES[Math.floor(Math.random() * LINES.length)];
  clearTimeout(b._t); b._t = setTimeout(() => { b.classList.remove('happy'); if (cur === 'home') renderHome(); }, 1600);
});
$('#goPlay').addEventListener('click', () => { audio(); SFX.tap(); show('pick'); });
$('#goZukan').addEventListener('click', async () => { audio(); SFX.tap(); try { await need([], false); } catch (e) { return; } zGrade = S.set.grade; renderZukan(); show('zukan'); });
$('#goCard').addEventListener('click', async () => { audio(); SFX.tap(); try { await need([], false); } catch (e) { return; } calMonth = new Date(); renderCard(); show('card'); });
$('#goSet').addEventListener('click', async () => { audio(); SFX.tap(); renderSettings(); show('settings'); });

/* ---------- 学年と遊び方 ---------- */
/* 意味が重い字などで、問題に出さない字。図鑑には のせるが、あつめた数・トロフィーの合計には入れない（学年の字数 80・160・200・202・193・191 から引いてある） */
const NOQ = '死酒兵墓殺犯罪貧亡', GTOT = [0, 80, 160, 198, 201, 188, 190, 294, 253]; // 7・8 は言葉に出る字だけ（q:0 の字は数えない。check_data.py が照合）
function gotInGrade(g) { if (!D.kanji) return 0; let n = 0; for (const [c, v] of Object.entries(S.kj)) if (D.kanji[c] && D.kanji[c].g === g && !NOQ.includes(c) && (v.a || 0) + (v.c || 0) + (v.b || 0) > 0) n++; return n; }
async function renderPick() {
  await need([], false).catch(() => {});
  $('#grades').innerHTML = GS.map(g => { const got = gotInGrade(g), t = metInGrade(g); return `<button class="gcard${S.set.grade === g ? ' sel' : ''}" data-g="${g}"><span class="num" style="background:${GC[g]}">${KYU(g)}</span><span class="nm">${KYU(g)}級</span><span class="gn">${g <= 6 ? g + '年生の' : 'ちゅうがくの'} かんじ</span><span class="meter"><i style="width:${got / GTOT[g] * 100}%;background:${GC[g]}"></i>${t ? `<i class="mt" style="width:${(got + t) / GTOT[g] * 100}%;background:${GC[g]}"></i>` : ''}</span><span class="cnt">${got} / ${GTOT[g]}字${t ? `<br>であった ${t}字` : ''}</span></button>`; }).join('');
  PG.pickTrophies();
  $$('#rangeSeg button').forEach(b => b.classList.toggle('on', b.dataset.v === S.set.range));
  $('#rangeSeg').style.display = $('#rangeLbl').style.display = S.set.grade === 1 ? 'none' : '';
  $('#upto').textContent = S.set.grade === 1 ? '' : `10級から ${KYU(S.set.grade)}級まで`;
  $('#nSeg').innerHTML = QNS.map(n => `<button data-n="${n}" class="${S.set.n === n ? 'on' : ''}" aria-pressed="${S.set.n === n}">${n}もん</button>`).join('');
  $('#tSeg').innerHTML = TMS.map(([k, t]) => `<button data-k="${k}" class="${S.set.tm === k ? 'on' : ''}" aria-pressed="${S.set.tm === k}">${t}</button>`).join('');
  $('#tInfo').textContent = TMS.find(t => t[0] === S.set.tm)[2] + 'たからものを めざす（いつも 5もん）';
  const nm = Object.keys(S.miss).length;
  $('#rInfo').textContent = nm ? `まちがえた ことばが ${nm}こ あるよ` : 'まちがえた ことばは まだ ないよ';
  $('#modeR').disabled = !nm;
}
$('#grades').addEventListener('click', e => { const b = e.target.closest('.gcard'); if (!b) return; SFX.tap(); S.set.grade = +b.dataset.g; save(); renderPick(); });
$('#rangeSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; SFX.tap(); S.set.range = b.dataset.v; save(); renderPick(); });
$('#nSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; SFX.tap(); S.set.n = +b.dataset.n; save(); renderPick(); });
$('#tSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; SFX.tap(); S.set.tm = b.dataset.k; save(); renderPick(); });
let starting = false;
$$('.mode').forEach(b => b.addEventListener('click', async () => { if (starting) return; starting = true; SFX.tap(); try { await start(b.dataset.mode); } catch (e) {} finally { starting = false; } }));

/* ---------- 出題 ---------- */
let R = null; // いまの回
const kanjiG = ch => D.kanji[ch].g;
function blankPos(w, mode) {
  let ps = w.k.split('').map((c, i) => i);
  if (mode === 'A') ps = ps.filter(i => w.a && w.a[i]);
  if (mode === 'B') ps = ps.filter(i => strokesOf(w.k[i]));
  const fresh = ps.filter(i => kanjiG(w.k[i]) === w.g);
  const pool = fresh.length ? fresh : ps;
  return pool.length ? pool[Math.floor(Math.random() * pool.length)] : -1;
}
const twinPos = w => Object.keys(w.a || {}).filter(i => w.z && w.z[i] > 0).map(Number); // まぎらわしい字がある所（w.z: 頭から何個が まぎらわしいか）
function okFor(w, mode) { if (mode === 'T') return !!w.a && twinPos(w).length > 0; if (mode === 'A') return w.a && Object.keys(w.a).length > 0; if (mode === 'C') return !!(w.c && w.c.length === 3 && !w.amb); return true; }
function pickWords(mode, n) {
  const G = S.set.grade, gs = S.set.range === 'upto' && G > 1 ? GS.filter(g => g <= G) : [G];
  const recent = new Set(S.recent.slice(-60));
  const cand = [];
  for (const g of gs) for (const w of D.words[g]) {
    if (!okFor(w, mode)) continue;
    let wt = w.lv === 1 ? 3 : w.lv === 3 ? .3 : 1.5; // 3 は その学年には 遠い言葉（めったに 出さない）
    if (g === G) wt *= gs.length > 1 ? 2 : 1;
    if (S.miss[w.w]) wt *= 3;
    if (recent.has(w.w)) wt *= .04;
    cand.push([w, wt]);
  }
  const out = [], used = new Set();
  while (out.length < n && cand.length) {
    let sum = cand.reduce((s, c) => s + c[1], 0), x = Math.random() * sum, i = 0;
    for (; i < cand.length - 1; i++) { x -= cand[i][1]; if (x <= 0) break; }
    const [w] = cand.splice(i, 1)[0];
    if (used.has(w.k)) continue; used.add(w.k); out.push({ w, mode });
  }
  return out;
}
async function start(mode) {
  if (mode === 'T') return TR.start();
  const G = S.set.grade, n = S.set.n;
  let qs;
  if (mode === 'R') {
    const items = shuffle(Object.entries(S.miss));
    const gs = [...new Set(items.map(([, v]) => v.g))];
    await need(gs, items.some(([, v]) => v.m === 'B'));
    qs = [];
    for (const [w, v] of items) {
      const word = (D.words[v.g] || []).find(x => x.w === w);
      if (!word || !okFor(word, v.m)) { delete S.miss[w]; continue; } // いまのデータにない言葉だけ消す
      if (qs.length < n) qs.push({ w: word, mode: v.m });
    }
    save();
  } else {
    const gs = S.set.range === 'upto' && G > 1 ? GS.filter(g => g <= G) : [G];
    await need(gs, mode === 'B');
    qs = pickWords(mode, n);
  }
  for (const q of qs) {
    if (q.mode !== 'C') q.pos = blankPos(q.w, q.mode);
  }
  qs = qs.filter(q => q.mode === 'C' || q.pos >= 0);
  if (!qs.length) { show('pick'); return; }
  for (const q of qs) {
    if (q.mode === 'A') q.choices = shuffle([q.w.k[q.pos], ...q.w.a[q.pos]]);
    if (q.mode === 'C') q.choices = shuffle([q.w.r, ...q.w.c]);
  }
  R = { mode, qs, i: 0, res: [], combo: 0 };
  // まちがえた字の「これは○○の字」を言えるように、ほかの学年の言葉も 裏で読んでおく（待たせない。読めなくても遊べる）
  for (const g of new Set(qs.flatMap(q => q.mode === 'A' ? q.choices.map(c => D.kanji[c] && D.kanji[c].g) : []))) if (g && !D.words[g]) getJSON(`data/words_g${g}.json`).then(d => { D.words[g] = d; }).catch(() => {});
  PG.begin();
  show('quiz'); renderQ(); SFX.sting();
}

const LBL = { A: ['えらんで ピタッ', 'var(--coral)', 'あいている ところに 入る かんじは？'], B: ['かいて ピタッ', 'var(--blue)', 'あいている ところの かんじを かこう'], C: ['よみかた ピタッ', 'var(--leaf)', 'この ことばの よみかたは？'] };
let tries = 0, answered = false, tmr = null;
// 答えの後の説明の札の高さだけ 場所を あける（選択肢に かさねない）。れんぞくの表示が 足されたとき・画面を 回したときも 測り直す
const fitFb = () => { const h = $('#fb').offsetHeight; if (h) $('#quiz').style.setProperty('--fb', h + 'px'); };
if (window.ResizeObserver) new ResizeObserver(fitFb).observe($('#fb'));
/* 漢字1字の 読みと ことば（同じ読みの ことばを先に。not の字が入る ことばは 出さない） */
function about(c, not, p) {
  let best = null, bs = 1e9; const top = Math.max(kanjiG(not) || 1, S.set.grade); // やさしい言葉・その学年までの言葉を先に
  for (const ws of Object.values(D.words)) for (const w of ws) { const i = w.k.indexOf(c); if (i < 0 || !w.p[i] || w.w.includes(not)) continue; const s = (w.g > top ? 1000 : 0) + (w.lv - 1) * 100 + (w.k.length - 1) * 12 + (w.o ? 3 : 0) + w.r.length - (w.p[i] === p ? 18 : 0); if (s < bs) { bs = s; best = { w, p: w.p[i] }; } }
  return best;
}
const isFor = (c, b) => `「${esc(c)}」は「${b.w.w === c ? esc(b.w.r) : `${esc(b.w.w)}（${esc(b.w.r)}）`}」の かんじ`;
/* 同じ漢字の ほかの ことば（せいかいの あとに 見せる。えらんだ学年より上の言葉は 出さない） */
function cousin(c, w) {
  const top = Math.max(w.g, S.set.grade), xs = [];
  for (const [g, ws] of Object.entries(D.words)) if (+g <= top) for (const x of ws) if (x.k !== w.k && x.w !== c && x.lv < 3 && x.k.includes(c) && (w.w.length < 2 || !x.w.includes(w.w))) xs.push(x);
  const e = xs.filter(x => x.lv === 1), ys = e.length ? e : xs; // やさしい言葉を先に
  const a = ys[Math.floor(Math.random() * ys.length)]; if (!a) return [];
  const i = a.k.indexOf(c), zs = xs.filter(x => x !== a && x.k !== a.k), d = zs.filter(x => x.p[x.k.indexOf(c)] !== a.p[i]), b = (d.length ? d : zs)[Math.floor(Math.random() * (d.length || zs.length))]; // 2つ目は 読みの ちがうものを先に
  return b ? [a, b] : [a];
}
const cousins = (c, w) => cousin(c, w).map(x => `<span>「${esc(x.w)}（${esc(x.r)}）」</span>`).join('');
/* 手書きの わく: 下が切れないように、のこりの高さに 合わせる */
function fitPad() {
  const pd = $('#pad'), pa = $('#padArea'); if (!pd || cur !== 'quiz') return;
  pd.style.transition = 'none'; pd.style.width = '';
  if (!answered && pa.style.display !== 'none') {
    const qc = $('.qcard'), side = Math.abs(pa.offsetLeft - qc.offsetLeft) > 80, el = side ? $('#quiz .qtop') : qc;
    const over = pa.offsetHeight - (innerHeight - 16 - el.offsetTop - el.offsetHeight - 14);
    if (over > 0) pd.style.width = Math.max(190, pd.offsetWidth - over) + 'px';
  }
  void pd.offsetWidth; pd.style.transition = '';
}
addEventListener('resize', fitPad);
function renderQ() {
  const q = R.qs[R.i], w = q.w, m = q.mode;
  tries = 0; answered = false; qTok++; BGM.duck(false); sndBtn();
  $('#dots').innerHTML = R.qs.length > 10 ? `<b>${R.i + 1} / ${R.qs.length}もん</b><span class="dbar"><i style="width:${(R.i + 1) / R.qs.length * 100}%"></i></span>` : R.qs.map((_, i) => `<i class="${i < R.i ? (R.res[i].ok ? 'ok' : 'ng') : i === R.i ? 'now' : ''}"></i>`).join('');
  $('#qlabel').innerHTML = `<span class="chip" style="background:${LBL[m][1]}">${KYU(w.g)}級</span>${LBL[m][2]}`;
  const cells = w.k.split('').map((c, i) => {
    const blank = m !== 'C' && i === q.pos;
    return `<div class="cell"><span class="rt">${m === 'C' ? '' : esc(w.p[i])}</span><div class="k${blank ? ' blank' : ''}" ${blank ? 'id="blank"' : ''}>${blank ? '？' : esc(c)}</div></div>`;
  });
  if (w.o) cells.push(`<div class="cell"><span class="rt"></span><div class="k oku">${esc(w.o)}</div></div>`);
  const len = w.k.length + (w.o ? 1 : 0);
  $('#word').className = 'word' + (len >= 4 ? ' l4' : len === 3 ? ' l3' : '');
  $('#word').innerHTML = cells.join('');
  // 例文は はじめから出す（画面が小さく、手書きの場所が足りないときだけ「ヒント」で出す）
  const tight = m === 'B' && innerHeight < 800 && innerWidth < 900;
  $('#hint').classList.toggle('on', !tight);
  $('#hint').innerHTML = hintHTML(w, m);
  $('#hintBtn').style.display = m === 'B' && !tight ? 'none' : ''; $('#hintBtn').disabled = false; $('#hintTx').textContent = m === 'B' ? 'ヒント' : 'ヒント（1つ けす）'; document.body.dataset.q = R.mode === 'R' ? 'R' : m; $('#quiz').dataset.m = m;
  $('#sayBtn').style.display = m === 'C' ? 'none' : '';
  $('#fb').classList.remove('on'); $('#quiz').classList.remove('answered');
  $('#choices').style.display = m === 'B' ? 'none' : '';
  $('#padArea').style.display = m === 'B' ? '' : 'none';
  if (m === 'B') { setupPad(w.k[q.pos]); fitPad(); }
  else $('#choices').innerHTML = q.choices.map((c, i) => `<button class="choice${m === 'C' ? ' yomi' : ''}" data-i="${i}">${esc(c)}</button>`).join('');
  startTimer(m === 'B' ? 60 : 20);
  // 出だしの演出
  $('#fbCombo').classList.remove('on'); $('#fb').classList.remove('good'); $('#qBird').classList.remove('happy');
  restartAnim($('.qcard'), 'enter');
  $$('#word .cell').forEach((c, i) => { c.style.animationDelay = (120 + i * 70) + 'ms'; c.classList.add('cin'); });
  $$('#choices .choice').forEach((c, i) => { c.style.animationDelay = (220 + i * 60) + 'ms'; c.classList.add('cin'); });
  const last = R.i === R.qs.length - 1 && R.qs.length > 1;
  BGM.speed(last ? 1.08 : 1);
  if (R.i === 0) banner('スタート！'); else { SFX.whoosh(); if (last) banner('さいごの もんだい！', 'last'); }
}
function hintHTML(w, m) {
  const parts = w.h.split(/【|】/);
  if (parts.length !== 3) return esc(w.h);
  const mid = m === 'C' ? w.w : parts[1];
  return `${esc(parts[0])}<mark>${esc(mid)}</mark>${esc(parts[2])}`;
}
function startTimer(sec) {
  clearTimeout(tmr); const bar = $('#timer'), i = bar.firstElementChild;
  bar.style.display = S.set.timer ? 'block' : 'none';
  if (!S.set.timer) return;
  i.style.transition = 'none'; i.style.transform = 'scaleX(1)';
  const tk = qTok;
  requestAnimationFrame(() => requestAnimationFrame(() => { if (tk !== qTok || answered) return; i.style.transition = `transform ${sec}s linear`; i.style.transform = 'scaleX(0)'; }));
  tmr = setTimeout(() => { if (tk === qTok && !answered && cur === 'quiz' && !$('#confirm').classList.contains('on')) finish(false, 'time'); }, sec * 1000);
}
const stopTimer = () => { clearTimeout(tmr); const i = $('#timer').firstElementChild; const t = getComputedStyle(i).transform; i.style.transition = 'none'; i.style.transform = t; };
$('#hintBtn').addEventListener('click', () => {
  if (!R || answered) return; const q = R.qs[R.i]; SFX.tap();
  if (q.mode === 'B') { $('#hint').classList.toggle('on'); return; }
  const ans = q.mode === 'A' ? q.w.k[q.pos] : q.w.r, xs = $$('#choices .choice').filter(x => !x.disabled && !x.classList.contains('wrong') && q.choices[+x.dataset.i] !== ans);
  $('#hintBtn').disabled = true; q.hinted = true; if (xs.length < 2) return; // さいごの1つは のこす（こたえが わかってしまうため）
  const x = xs[Math.floor(Math.random() * xs.length)]; x.classList.add('out'); x.disabled = true;
});
$('#sayBtn').addEventListener('click', () => { const q = R.qs[R.i]; say(q.w.r); });
$('#choices').addEventListener('click', e => {
  const b = e.target.closest('.choice'); if (!b || answered || b.classList.contains('wrong')) return;
  const q = R.qs[R.i], val = q.choices[+b.dataset.i], ans = q.mode === 'A' ? q.w.k[q.pos] : q.w.r;
  if (val === ans) { b.classList.add('right'); finish(tries === 0); }
  else {
    tries++; b.classList.add('wrong'); SFX.ng(); if (q.mode === 'A') q.no = val;
    if (tries >= 2) { $$('.choice').forEach(x => { if (q.choices[+x.dataset.i] === ans) x.classList.add('right'); }); finish(false); }
    else { // 1回目の まちがいは、その字が何の字かを 教えて もういちど。よみかたは 1字目の よみだけ 見せる
      let t = 'もういちど えらんで みよう';
      if (q.mode === 'A') { const b = about(val, ans, q.w.p[q.pos]); if (b) t = isFor(val, b) + '。もういちど！'; }
      else if (q.w.k.length > 1) { const r = $('#word .rt'); r.textContent = q.w.p[0]; r.classList.add('tell'); t = `「${esc(q.w.k[0])}」は「${esc(q.w.p[0])}」と よむよ。もういちど！`; }
      $('#qlabel').innerHTML = `<span class="chip" style="background:var(--sun);color:#1f3150">おしい</span><span class="why">${t}</span>`;
    }
  }
});
$('#quit').addEventListener('click', async () => { SFX.tap(); clearTimeout(tmr); if (await ask('とちゅうで おわりにする？', { yes: 'おわる', no: 'つづける', danger: true })) show('pick'); else if (!answered && S.set.timer) startTimer(10); });

const MSG_OK = ['ピタッ！', 'すごい！', 'やったね！', 'かんぺき！', 'いいね！'];
/* 1もん分を 記録する（えらぶ・かく・よむ・トロッコ 共通） */
function record(q, ok) {
  const w = q.w, m = q.mode, two = R.mode === 'T' && m !== 'B'; // two: トロッコの 2つから えらぶ もんだい。トロッコで「かく」のは ふつうの手書きと同じに数える
  R.res.push({ q, ok }); R.combo = ok ? (R.combo || 0) + 1 : 0;
  // 記録
  const d = today(); S.days[d] = (S.days[d] || 0) + 1; const tally = k => { const o = S.bym[k] = S.bym[k] || { q: 0, ok: 0 }; o.q++; };
  if (q.traced) tally('N'); else { // なぞって書けた分（N）は 正答率に 入れない
  if (ok && q.hinted) tally('H'); // ヒントを つかった せいかい
  S.total.q++; if (ok) S.total.ok++;
  const bg = S.byg[w.g] = S.byg[w.g] || { q: 0, ok: 0 }; bg.q++; if (ok) bg.ok++;
  const bk = two ? 'D' : m, bm = S.bym[bk] = S.bym[bk] || { q: 0, ok: 0 }; // D: トロッコの 2つから えらぶ もんだい（T は 乗った回数）
  bm.q++; if (ok) bm.ok++; }
  S.recent.push(w.w); if (S.recent.length > 120) S.recent = S.recent.slice(-120);
  const credit = m === 'C' ? w.k.split('') : [w.k[q.pos]];
  if (ok) for (const c of credit) { const r = S.kj[c] = S.kj[c] || {}; const f = two ? 't' : m === 'A' ? 'a' : m === 'B' ? 'b' : 'c'; r[f] = (r[f] || 0) + 1; if (m === 'B' && q.perfect) r.bp = (r.bp || 0) + 1; }
  if (q.traced) { if (S.miss[w.w] && S.miss[w.w].m === 'B') S.miss[w.w].streak = 0; } // てほんを 見て 書けた: にがてには 入れない
  else if (ok) { if (!two && S.miss[w.w] && S.miss[w.w].m === m) { S.miss[w.w].streak = (S.miss[w.w].streak || 0) + 1; if (S.miss[w.w].streak >= 2 || R.mode === 'R') { delete S.miss[w.w]; (R.beat = R.beat || []).push(w.w); } } }
  else S.miss[w.w] = { g: w.g, m, streak: 0 };
  PG.answer(ok, m, !!q.perfect, !!q.traced);
  save();
}
function finish(ok, why) {
  if (answered || cur !== 'quiz' || !R) return; answered = true; stopTimer();
  $$('.choice').forEach(x => { x.disabled = true; }); BGM.duck(true);
  const q = R.qs[R.i], w = q.w, m = q.mode;
  record(q, ok);
  // 見た目
  $('#qlabel').innerHTML = `<span class="chip" style="background:${ok ? '#128c52' : 'var(--sun)'};color:${ok ? '#fff' : '#1f3150'}">${KYU(w.g)}級</span>${ok ? 'せいかい！' : q.traced ? 'てほんを みて かけたよ' : 'こたえを たしかめよう'}`;
  if (m !== 'C') { const b = $('#blank'); b.textContent = w.k[q.pos]; b.classList.add('fill'); if (ok) b.classList.add('boom'); }
  if (m === 'C') $$('#word .rt').forEach((e, i) => { if (w.p[i]) e.textContent = w.p[i]; }); // 字ごとの よみ
  fitPad();
  $('#hint').innerHTML = hintHTML(w, 'C'); $('#hint').classList.add('on');
  $('#sayBtn').style.display = '';
  const bird = $('#fbBird'); bird.classList.toggle('happy', ok); $('#qBird').classList.toggle('happy', ok);
  $('#fbTitle').textContent = ok ? (m === 'B' && q.perfect ? 'はなまる！' : MSG_OK[Math.floor(Math.random() * MSG_OK.length)]) : why === 'time' ? 'じかん ぎれ' : q.traced ? 'さいごまで かけたね！' : 'だいじょうぶ！';
  $('#fbTitle').style.color = ok || q.traced ? '#0e8a4e' : '#1479d6';
  $('#fb').classList.toggle('good', ok); $('#fb').classList.add('on'); $('#quiz').classList.add('answered');
  const ch = m === 'C' ? w.k.split('').find(c => kanjiG(c) === w.g) || w.k[0] : w.k[q.pos];
  { // せいかい→同じ字の ほかの ことば／まちがい→えらんだ字との ちがい
    const c = ok ? cousins(ch, w) : '', b = !ok && q.no ? about(q.no, ch, w.p[q.pos]) : null;
    const mi = w.m ? `<i>いみ: ${esc(w.m)}</i>` : '';
    $('#fbText').innerHTML = ok ? `${esc(w.w)}（${esc(w.r)}）` + mi + (c ? `<em>「${esc(ch)}」は ${c}にも つかうよ</em>` : '')
      : q.traced ? `${esc(w.w)}（${esc(w.r)}）${mi}<em>つぎは てほんなしで かいてみよう</em>` : `こたえは「${esc(w.w)}」（${esc(w.r)}）` + mi + (b ? `<em>${isFor(q.no, b)}</em>` : '');
  }
  const st = strokesOf(ch);
  const ab = $('#fbAnim'); ab.style.display = st ? '' : 'none';
  fitFb();
  if (st) animate(ab, st, { speed: 1.6 });
  else { const tk = qTok; need([kanjiG(ch)], true).then(() => { const s2 = strokesOf(ch); if (s2 && answered && tk === qTok && cur === 'quiz') { ab.style.display = ''; fitFb(); animate(ab, s2, { speed: 1.6 }); } }).catch(() => {}); }
  const cb = $('#fbCombo');
  if (ok) {
    const c = R.combo, perfect = m === 'B' && q.perfect, tk = qTok;
    SFX.pita(); setTimeout(() => { if (tk === qTok && cur === 'quiz') SFX.ok(c); }, 80);
    const qc = $('.qcard'); restartAnim(qc, 'thump');
    if (perfect) hanamaru(); else stampText(qc, 'ピタッ！');
    sparkle(m === 'C' ? $('#word') : $('#blank'), perfect ? 40 : 26);
    burst(perfect ? 40 : c >= 3 ? 30 : 16);
    if (c >= 2) { cb.textContent = `${c} れんぞく！`; cb.classList.remove('on'); void cb.offsetWidth; cb.classList.add('on'); } else cb.classList.remove('on');
  } else { cb.classList.remove('on'); if (why === 'time') SFX.ng(); }
  { const tk = qTok; setTimeout(() => { if (tk === qTok && cur === 'quiz') say(w.r); }, 350); }
}
$('#next').addEventListener('click', () => { if (!R || !answered || cur !== 'quiz') return; SFX.tap(); R.i++; if (R.i >= R.qs.length) showResult(); else renderQ(); });

/* ---------- トロッコ大ぼうけん（立体の画面は べつの わくの中で動かす。とじれば メモリも空く） ---------- */
const TR = (() => {
  const N5 = 5; let calmRide = false; /* 同じ子が つづけて のる間は おぼえておく。ひとを かえると ページごと 開きなおすので 消える */ let frame = null, tok = 0, wait = 0, talk = 0, pen = null, seen = null;
  /* かく もんだい: いつもの 手書きの わくを トロッコの画面の上に 出し、終わったら もとの場所へ もどす */
  const pa = $('#padArea'), home = [pa.parentNode, pa.nextSibling];
  function openPen(q, then) {
    const w = q.w, len = w.k.length + (w.o ? 1 : 0); qTok++; pen = { q, then };
    $('#trWord').className = 'word' + (len >= 4 ? ' l4' : len === 3 ? ' l3' : '');
    $('#trWord').innerHTML = [...w.k].map((c, i) => `<div class="cell"><span class="rt">${esc(w.p[i])}</span><div class="k${i === q.pos ? ' blank' : ''}">${i === q.pos ? '？' : esc(c)}</div></div>`).join('') + (w.o ? `<div class="cell"><span class="rt"></span><div class="k oku">${esc(w.o)}</div></div>` : '');
    $('#trHint').innerHTML = hintHTML(w, 'B'); $('#trPad').append(pa); pa.style.display = ''; pad.style.width = ''; $('#trw').classList.remove('done'); $('#trw').classList.add('on'); setupPad(w.k[q.pos]);
  }
  function shutPen() { if (!pen) return; pen = null; qTok++; P = null; $('#trw').classList.remove('on', 'done'); home[0].insertBefore(pa, home[1]); pa.style.display = 'none'; }
  function wrote(ok) { // 手書きが おわった（completePad から）
    const { q, then } = pen, tk = qTok, b = $('#trWord .blank'); record(q, ok); $('#trw').classList.add('done'); b.textContent = q.w.k[q.pos]; b.classList.add('fill');
    info(ok ? (q.perfect ? 'はなまる！' : 'ピタッ！') : q.traced ? 'さいごまで かけたね！' : 'かけたね！'); SFX.pita(); if (ok && q.perfect) hanamaru();
    setTimeout(() => { if (tk !== qTok || !pen) return; shutPen(); then(); }, ok && q.perfect ? 1500 : 1000);
  }
  const close = () => { tok++; clearTimeout(wait); clearTimeout(talk); shutPen(); if (!frame) return; try { speechSynthesis.cancel(); } catch (e) {} const f = frame; frame = null; try { if (f.contentWindow.__bye) f.contentWindow.__bye(); } catch (e) {} f.remove(); delete window.__trolley; };
  function make(q, n) {
    const w = q.w, m = q.mode;
    if (m !== 'A') { // よむ・かく
      const c = w.k[q.pos], hp = w.h.split(/【|】/), cz = cousins(c, w), side = Math.random() < .5 ? 0 : 1, mid = m === 'C' ? w.w : hp[1];
      return { m, w: w.k + (w.o || ''), r: [...w.p, ...[...(w.o || '')].map(() => '')], i: q.pos, kk: [c, c], side, a: m === 'C' ? w.r : c, o: m === 'C' ? [...q.choices] : ['？', '？'], y: ['えらんだ よみ', 'えらんだ よみ'],
        more: w.m ? `いみ: ${esc(w.m).split(' ').map(t => `<span>${t}</span>`).join(' ')}` : cz ? `「${c}」は ${cz}にも つかうよ` : '', h: hp.length === 3 ? `${esc(hp[0])}<b>${esc(mid)}</b>${esc(hp[2])}` : esc(w.h), no: m === 'C' ? `「<em>${esc(w.w)}</em>」は「<em>${esc(w.r)}</em>」と よむよ。` : '' };
    }
    const ans = w.k[q.pos], o = q.choices, hp = w.h.split(/【|】/), p = w.p[q.pos];
    const cz = cousins(ans, w); const no = {}, y = o.map(c => { if (c === ans) return p; const b = about(c, ans, p); no.b = b; return b ? b.p : ''; });
    return {
      m, w: w.k + (w.o || ''), r: [...w.p, ...[...(w.o || '')].map(() => '')], i: q.pos, o, y, more: w.m ? `いみ: ${esc(w.m).split(' ').map(t => `<span>${t}</span>`).join(' ')}` : cz ? `「${ans}」は ${cz}にも つかうよ` : '',
      h: hp.length === 3 ? `${esc(hp[0])}<b>${esc(hp[1])}</b>${esc(hp[2])}` : esc(w.h),
      no: (no.b ? `${no.b.p === p ? 'おなじ よみでも、' : ''}これは「<ruby>${esc(no.b.w.w)}<rt>${esc(no.b.w.r)}</rt></ruby>」の かんじ。<br>` : '') + (p === w.r ? `さがすのは「<em>${esc(w.r)}</em>」の かんじだよ。` : /っ$|^[ぱぴぷぺぽ]/.test(p) ? `さがすのは「${esc(w.r)}」の <em>${q.pos + 1}ばんめ</em>の かんじだよ。` : `さがすのは「${esc(w.r)}」の「<em>${esc(p)}</em>」だよ。`)
    };
  }
  async function start() {
    const my = ++tok, late = () => my !== tok; // 読みこみ中に ほかの画面へ うつったら、ここから先は 何もしない
    const G = S.set.grade, gs = S.set.range === 'upto' && G > 1 ? GS.filter(g => g <= G) : [G];
    getJSON('data/trolley.json').catch(() => {}); for (const g of gs) getJSON(`data/strokes_g${g}.json`).catch(() => {}); // 立体の画面と 書き順は 待たずに 先に取りはじめる
    const tm = S.set.tm, kinds = tm === 'M' ? shuffle(['A', 'A', 'C', 'C']) : Array(N5).fill(tm); if (tm === 'M') kinds.splice(1 + Math.floor(Math.random() * 4), 0, 'B'); // まぜる: えらぶ2・よむ2・かく1（かくは 2〜5もん目）
    await need(gs, kinds.includes('B')); if (late()) return;
    const has = k => kinds.includes(k), many = has('A') ? pickWords('T', 20) : []; for (const q of many) q.mode = 'A';
    const yo = has('C') ? pickWords('C', 20) : [], ka = has('B') ? pickWords('B', 20) : [];
    for (const q of yo) { q.pos = blankPos(q.w, 'C'); q.choices = shuffle([q.w.r, q.w.c[Math.floor(Math.random() * q.w.c.length)]]); }
    for (const q of ka) { q.pos = blankPos(q.w, 'B'); q.choices = []; }
    for (const q of many) {
      const tp = twinPos(q.w), fp = tp.filter(i => kanjiG(q.w.k[i]) === q.w.g), ps = fp.length ? fp : tp; q.pos = ps[Math.floor(Math.random() * ps.length)]; const a = q.w.a[q.pos].slice(0, q.w.z[q.pos]).filter(c => D.kanji[c]); // まちがいの字は、読みを説明できる・いま読みこんだ学年の字を先に
      const good = a.filter(c => gs.includes(kanjiG(c)) && about(c, q.w.k[q.pos], q.w.p[q.pos])), pool = (good.length ? good : a).slice(0, 2);
      q.choices = pool.length ? shuffle([q.w.k[q.pos], pool[Math.floor(Math.random() * pool.length)]]) : null;
    }
    // 1回の中で 同じ字が 2度 出ないように えらぶ（前の問題の もんの字が、つぎの ヒントに ならないように）。足りなければ 出た順に 足す
    const ready = [...many, ...yo, ...ka].filter(q => q.pos >= 0 && q.choices), ji = ready.map(q => [...new Set([...(q.mode === 'A' ? q.choices : []), ...q.w.k])]);
    let left = 60000; // さがす回数の上限
    const find = (got, used, from) => { const k = kinds[got.length]; if (!k) return got; for (let i = from[k]; i < ready.length && left-- > 0; i++) { if (ready[i].mode !== k || ji[i].some(c => used.includes(c))) continue; const r = find([...got, ready[i]], [...used, ...ji[i]], { ...from, [k]: i + 1 }); if (r) return r; } return null; }; // 先に えらんだ分で つまったら もどって さがす
    const qs = find([], [], { A: 0, B: 0, C: 0 }) || [];
    if (!qs.length) for (const k of kinds) { const q = ready.find(q => q.mode === k && !qs.includes(q)); if (q) qs.push(q); }
    if (qs.length < N5) return plain();
    const cs = [...new Set(qs.flatMap(q => q.mode === 'A' ? q.choices : [q.w.k[q.pos]]))];
    await need([...new Set(cs.map(kanjiG))], true);
    if (late()) return; if (cs.some(c => !strokesOf(c))) return plain();
    let page; loading(true, 'トロッコを じゅんび ちゅう…');
    try {
      const src = await getJSON('data/trolley.json'), bin = atob(src.b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      page = new TextDecoder().decode(u); if (window.KPCloud && KPCloud.parts) { const p0 = page; page = await Promise.race([KPCloud.parts(p0).catch(() => p0), new Promise(r => setTimeout(() => r(p0), 10000))]); } // 立体の部品は 端末に覚えたものを使う
    } catch (e) { loading(true, 'よみこみに しっぱいしました。もういちど ひらいてね'); setTimeout(() => loading(false), 2500); throw e; }
    // うごかなかった時に「どこで止まったか」を知らせに出すため、トロッコの画面の中の失敗を書きとめる（名前・記録は扱わない）
    page = page.replace('<head>', () => '<head><script>window.__kpe=[];addEventListener("error",function(e){var t=e.target;__kpe.push(t&&t.src?"よめない:"+String(t.src).split("/").pop():String(e.message||"?").slice(0,80))},true);addEventListener("unhandledrejection",function(e){var r=e.reason;__kpe.push("R:"+String(r&&r.message||r).slice(0,80))})<\/script>');
    loading(false); if (late()) return;
    R = { mode: 'T', qs, i: 0, res: [], combo: 0 }; PG.begin(); show('trolley');
    const on = () => my === tok && cur === 'trolley', strokes = {}; for (const c of cs) strokes[c] = strokesOf(c);
    const broken = () => { if (!on()) return; if (R.res.length === N5) { showResult(); return; } // 5もん こたえ終わっていれば 結果へ
      const why = (() => { try { // しるし: 何秒で・じゅんびが何%で・立体の表示(GL)が使えるか・外から読む部品がいくつ残ったか・最初の失敗
        const w = frame && frame.contentWindow, e = (w && w.__kpe) || [], s = Math.round((Date.now() - opened) / 1000), ext = (page.match(/<script src="https/g) || []).length;
        let gl = '?'; try { const c = document.createElement('canvas'); gl = c.getContext('webgl2') ? '2' : c.getContext('webgl') ? '1' : '0'; } catch (x) { gl = 'x'; }
        return `（しるし：${s}びょう・${(w && w.__np) || 0}%・GL${gl}・そと${ext}${e.length ? '・' + e[0] : ''}）`; } catch (x) { return ''; } })();
      show('pick'); ask(`この きかいでは トロッコが うごきません。「${LBL[PL[S.set.tm] || 'A'][0]}」で あそぶ？${why}`, { yes: 'あそぶ', no: 'もどる' }).then(y => { if (y) plain(); }); };
    clearTimeout(wait); wait = setTimeout(broken, 45000); const opened = Date.now();
    window.__trolley = {
      tm, qs: qs.map(make), strokes,
      write: (i, cb) => { if (on() && R.mode === 'T' && R.res.length === i && qs[i].mode === 'B' && !pen) openPen(qs[i], cb); },
      perf: p => { seen = p; },
      sound: S.set.sound, bgm: S.set.bgm, calm: S.set.calm || calmRide, lock: !!S.set.calm, twist: S.set.twist !== false && PG.rides() > 0, timer: !!S.set.timer, first: !PG.rides(), prize: PG.prize(), setCalm: v => { if (on()) calmRide = !!v; }, // 設定の「しずか モード」は 書きかえない
      ready: () => { clearTimeout(wait); wait = 0; },
      busy: () => { if (on() && wait && Date.now() - opened < 75000) { clearTimeout(wait); wait = setTimeout(broken, 45000); } }, // じゅんびが 進んでいる間は 見切りを のばす（長くても 2分まで）
      fail: () => { clearTimeout(wait); setTimeout(broken, 0); },
      answer: (i, ok) => { if (on() && R.mode === 'T' && R.res.length === i) record(qs[i], !!ok); },
      goal: () => { if (on() && R.mode === 'T' && R.res.length === N5 && !R.got) { R.got = PG.ride(R.res.every(r => r.ok)); save(); } }, // 宝物の部屋に ついた（1回だけ 数える）
      say: i => { clearTimeout(talk); if (on()) talk = setTimeout(() => { if (on()) say(qs[i].w.r); }, 900); },
      done: () => { if (on() && R.res.length === N5) setTimeout(() => { if (on()) showResult(); }, 0); },
      back: () => { clearTimeout(wait); if (on()) { SFX.tap(); setTimeout(() => show('pick'), 0); } },
      quit: async () => { if (!on()) return true; const y = await ask('とちゅうで おわりにする？', { yes: 'おわる', no: 'つづける', danger: true }); if (y && on()) show('pick'); return y; },
      away: () => { const g = $('#kpGate'); return !!(g && g.classList.contains('on')); },
      touch: () => { document.dispatchEvent(new Event('pointerdown', { cancelable: true })); }
    };
    frame = document.createElement('iframe'); frame.title = 'トロッコ大ぼうけん'; frame.allow = 'autoplay';
    frame.srcdoc = page; $('#trolley').append(frame);
  }
  const PL = { C: 'C', B: 'B' }, plain = () => start0(PL[S.set.tm] || 'A');
  $('#trQuit').addEventListener('click', () => { const b = frame && frame.contentDocument.querySelector('#quit'); if (b) b.click(); });
  return { start, close, wrote, pen: () => pen && pen.q, seen: () => seen, _f: () => frame };
})();
const start0 = m => start(m);

/* ---------- 手書き ---------- */
const pad = $('#pad'), cv = $('#padCanvas'), cx = cv.getContext('2d'), guide = $('#padGuide'), ink = $('#padInk');
let P = null;
const TOL = { easy: 1.4, normal: 1.1, hard: .85 };
function setupPad(ch) {
  const strokes = strokesOf(ch);
  P = { ch, strokes, T: strokes.map(sampled), i: 0, miss: 0, mistakes: 0, hint: false, gave: false, trace: false, pts: null, done: false };
  guide.innerHTML = GRID; ink.innerHTML = ''; pad.querySelectorAll('.hana').forEach(e => e.remove()); $('#padTrace').classList.remove('osu');
  sizeCanvas(); info();
}
function sizeCanvas() { const r = pad.getBoundingClientRect(); cv.width = r.width * devicePixelRatio; cv.height = r.height * devicePixelRatio; cx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0); }
function info(msg) { if (!P) return; $('#strokeInfo').textContent = msg || (P.done ? '' : `${P.i + 1}かく目 ／ ぜんぶで ${P.strokes.length}かく`); }
function toUnit(e) { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 109, (e.clientY - r.top) / r.height * 109]; }
function drawLive() {
  const r = cv.getBoundingClientRect(), k = r.width / 109; cx.clearRect(0, 0, r.width, r.height);
  if (!P.pts || P.pts.length < 2) return;
  cx.strokeStyle = P.bad ? '#f5a524' : '#1f3150'; cx.lineWidth = 5.5 * k; cx.lineCap = cx.lineJoin = 'round';
  cx.beginPath(); P.pts.forEach(([x, y], i) => i ? cx.lineTo(x * k, y * k) : cx.moveTo(x * k, y * k)); cx.stroke();
}
cv.addEventListener('pointerdown', e => { if (!P || P.done) return; e.preventDefault(); cv.setPointerCapture(e.pointerId); audio(); P.bad = false; P.pts = [toUnit(e)]; drawLive(); });
cv.addEventListener('pointermove', e => { if (!P || !P.pts) return; const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e]; for (const ev of evs) P.pts.push(toUnit(ev)); drawLive(); });
const endStroke = () => { if (!P || !P.pts) return; const pts = P.pts; P.pts = null; judgeStroke(pts); };
cv.addEventListener('pointerup', endStroke); cv.addEventListener('pointercancel', () => { if (P) { P.pts = null; drawLive(); } });
const hyp = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function plen(p) { let s = 0; for (let i = 1; i < p.length; i++) s += hyp(p[i - 1], p[i]); return s; }
function resample(p, n) {
  const L = plen(p); if (!L) return Array(n).fill(p[0]);
  const step = L / (n - 1), out = [p[0]]; let acc = 0, prev = p[0];
  for (let i = 1; i < p.length && out.length < n; i++) {
    let cur = p[i], d = hyp(prev, cur);
    while (acc + d >= step && out.length < n) { const t = (step - acc) / d; const q = [prev[0] + t * (cur[0] - prev[0]), prev[1] + t * (cur[1] - prev[1])]; out.push(q); prev = q; d = hyp(prev, cur); acc = 0; }
    acc += d; prev = cur;
  }
  while (out.length < n) out.push(p[p.length - 1]);
  return out;
}
const mdist = (a, b) => a.reduce((s, p, i) => s + hyp(p, b[i]), 0) / a.length;
function testStroke(u, ul, t) {
  const tol = TOL[S.set.tol] || 1.4, short = t.L < 16;
  if (short) {
    const c1 = u[12], c2 = t.pts[12], lim = 15 * tol, near = hyp(c1, c2) < lim && ul < 45;
    const dot = (u[23][0] - u[0][0]) * (t.pts[23][0] - t.pts[0][0]) + (u[23][1] - u[0][1]) * (t.pts[23][1] - t.pts[0][1]);
    const rev = near && ul > 5 && dot < 0;
    return { ok: near && !rev, rev, d: hyp(c1, c2) };
  }
  const lim = (12 + t.L * .06) * tol;
  const d = mdist(u, t.pts), rv = [...t.pts].reverse(), dr = mdist(u, rv), ratio = ul / t.L;
  const ok = d < lim && d < dr && hyp(u[0], t.pts[0]) < hyp(u[0], t.pts[23]) && hyp(u[0], t.pts[0]) < lim * 1.6 && hyp(u[23], t.pts[23]) < lim * 1.6 && ratio > .38 && ratio < 2.3;
  const rev = !ok && dr < lim && ratio > .38 && ratio < 2.3;
  return { ok, rev, d };
}
// いまの線として受け取るか。後の線のほうがはっきり近いときは書き順ちがいとみる
function matchAt(u, ul, T, i) {
  const r = testStroke(u, ul, T[i]);
  if (r.ok) { for (let j = i + 1; j < T.length; j++) { const o = testStroke(u, ul, T[j]); if (o.ok && o.d < r.d * .6) return { ok: false, why: 'order' }; } return { ok: true }; }
  if (r.rev) return { ok: false, why: 'rev' };
  for (let j = i + 1; j < T.length; j++) if (testStroke(u, ul, T[j]).ok) return { ok: false, why: 'order' };
  return { ok: false, why: 'ng' };
}
function judgeStroke(pts) {
  const ul = plen(pts);
  if (pts.length < 2 || ul < 3) { drawLive(); return; }
  const u = resample(pts, 24);
  const r = matchAt(u, ul, P.T, P.i);
  if (r.ok) { acceptStroke(); return; }
  const why = r.why;
  P.miss++; P.mistakes++; P.bad = true; P.pts = pts; drawLive(); P.pts = null;
  setTimeout(() => { if (P && !P.pts) { const r2 = cv.getBoundingClientRect(); cx.clearRect(0, 0, r2.width, r2.height); } }, 420);
  SFX.ng();
  info(why === 'rev' ? 'かく むきが はんたいだよ' : why === 'order' ? 'かきじゅんを たしかめよう' : P.miss >= 2 ? 'うすい せんを なぞってね' : 'もういちど かいてみよう');
  if (P.miss >= 2) showStrokeHint();
}
function showStrokeHint() {
  guide.querySelectorAll('.sh').forEach(e => e.remove());
  const t = P.T[P.i], d = P.strokes[P.i];
  guide.insertAdjacentHTML('beforeend', `<path class="sh" d="${d}" fill="none" stroke="#ffb3cb" stroke-width="6" stroke-linecap="round" opacity=".8"/><circle class="sh" cx="${t.pts[0][0]}" cy="${t.pts[0][1]}" r="4" fill="#ff6b6b"><animate attributeName="r" values="3;6;3" dur="1s" repeatCount="indefinite"/></circle>`);
}
function acceptStroke() {
  const d = P.strokes[P.i], L = P.T[P.i].L;
  const r = cv.getBoundingClientRect(); cx.clearRect(0, 0, r.width, r.height);
  ink.insertAdjacentHTML('beforeend', `<path d="${d}" fill="none" stroke="#1f3150" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round" style="stroke-dasharray:${L + 1};stroke-dashoffset:${L + 1};transition:stroke-dashoffset .18s linear"/>`);
  const p = ink.lastElementChild; requestAnimationFrame(() => requestAnimationFrame(() => { p.style.strokeDashoffset = 0; }));
  guide.querySelectorAll('.sh').forEach(e => e.remove());
  SFX.stroke(); P.i++; P.miss = 0;
  if (P.i >= P.strokes.length) completePad(); else info();
}
const HANA = (() => {
  const N = 10, R0 = 40, c = 50, rr = (R0 * Math.sin(Math.PI / N) * 1.08).toFixed(1); let d = '';
  for (let i = 0; i <= N; i++) { const a = -Math.PI / 2 + i * 2 * Math.PI / N, x = (c + R0 * Math.cos(a)).toFixed(1), y = (c + R0 * Math.sin(a)).toFixed(1); d += i ? ` A${rr} ${rr} 0 0 1 ${x} ${y}` : `M${x} ${y}`; }
  return d + ' M74 50A24 24 0 0 0 26 50A22 22 0 0 0 70 50A19 19 0 0 0 32 50A16 16 0 0 0 64 50';
})();
function hanamaru() {
  pad.querySelectorAll('.hana').forEach(e => e.remove());
  pad.insertAdjacentHTML('beforeend', `<svg class="hana" viewBox="0 0 100 100"><path d="${HANA}" fill="none" stroke="#ff4f6d" stroke-width="3.4" opacity=".92" stroke-linecap="round" stroke-linejoin="round"/></svg>`);
  const p = pad.querySelector('.hana path'), L = p.getTotalLength();
  p.style.strokeDasharray = L; p.style.strokeDashoffset = L;
  requestAnimationFrame(() => requestAnimationFrame(() => { p.style.transition = 'stroke-dashoffset 1.1s ease-out'; p.style.strokeDashoffset = 0; }));
}
function completePad() {
  P.done = true; stopTimer(); info(' '); // 書きおわってから 判定までの間に 時間ぎれに しない
  const tq = TR.pen(), q = tq || R.qs[R.i];
  q.perfect = !P.hint && !P.gave && P.mistakes === 0;
  const ok = !P.gave && P.mistakes <= 3 && !P.hint; q.traced = !ok && !P.gave && P.hint;
  ink.querySelectorAll('path').forEach(p => p.setAttribute('stroke', ok || q.traced ? '#158a50' : '#1f3150'));
  const tk = qTok; setTimeout(() => { if (tk !== qTok) return; if (tq) TR.wrote(ok); else finish(ok); }, 380);
}
$('#padUndo').addEventListener('click', () => { if (!P || P.done || !P.i) return; SFX.tap(); P.i--; ink.lastElementChild && ink.lastElementChild.remove(); P.miss = 0; guide.querySelectorAll('.sh').forEach(e => e.remove()); info(); });
$('#padShow').addEventListener('click', () => {
  if (!P || P.done) return; SFX.tap(); P.hint = true;
  const tmp = document.createElementNS(NS, 'g'); guide.appendChild(tmp);
  const holder = document.createElementNS(NS, 'svg'); holder.setAttribute('viewBox', '0 0 109 109'); holder.setAttribute('class', 'demo');
  guide.querySelectorAll('.demo').forEach(e => e.remove()); tmp.remove();
  guide.appendChild(holder);
  const t = animate(holder, P.strokes, { grid: false, color: '#ff8fb1', speed: 1.4, faint: true });
  setTimeout(() => holder.remove(), t + 900);
  info('おてほんを みてから かこう');
});
$('#padTrace').addEventListener('click', () => {
  if (!P || P.done) return; SFX.tap(); P.trace = !P.trace; P.hint = true;
  guide.querySelectorAll('.tr').forEach(e => e.remove());
  if (P.trace) guide.insertAdjacentHTML('afterbegin', P.strokes.map(d => `<path class="tr" d="${d}" fill="none" stroke="#e6e9f0" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`).join(''));
  $('#padTrace').classList.toggle('osu', !!P.trace);
});
$('#padGive').addEventListener('click', async () => {
  if (!P || P.done) return; SFX.tap();
  const tk = qTok;
  if (!(await ask('こたえを みる？', { yes: 'みる', no: 'もどる' })) || tk !== qTok || answered || !P || P.done) return;
  P.gave = true; P.done = true; ink.innerHTML = ''; guide.innerHTML = GRID;
  const t = animate(ink, P.strokes, { grid: false, color: '#1f3150', speed: 1.3, faint: true });
  info('かきじゅんを よく みてね');
  setTimeout(() => { if (tk === qTok && P && P.gave) finish(false); }, Math.min(t, 6000));
});
$('#padTrace').style.transition = 'background .2s';
const roPad = new ResizeObserver(() => { if (P) sizeCanvas(); }); roPad.observe(pad);

/* ---------- 結果 ---------- */
function showResult() {
  const n = R.res.length, ok = R.res.filter(r => r.ok).length, rate = ok / n;
  const stars = rate === 1 ? 3 : (ok + R.res.filter(r => r.q.traced).length) / n >= .6 ? 2 : 1;
  S.stamps += stars; save();
  const PR = PG.round();
  $('#stars').innerHTML = [1, 2, 3].map(i => `<svg class="st off" viewBox="0 0 24 24" fill="${i <= stars ? '#ffc93c' : 'none'}" stroke="${i <= stars ? '#e8a400' : 'var(--sub)'}" stroke-width="1.2" ${i <= stars ? '' : 'stroke-dasharray="2 2"'}><use href="#star"/></svg>`).join('');
  $('#rScore').textContent = `${n}もん中 0もん`;
  $('#rMsg').textContent = stars === 3 ? 'ぜんぶ ピタッ！ すばらしい！' : stars === 2 ? 'よく がんばったね！' : 'チャレンジ できて えらい！ つぎも いっしょに やろう';
  $('#rList').innerHTML = R.res.map(({ q, ok }) => `<div class="ritem"><span class="kw">${esc(q.w.w)}</span><span class="rd">${esc(q.w.r)}${ok ? '' : q.traced ? '<small>てほんを みて かけた</small>' : '<small>また でるよ</small>'}</span><span class="mark" style="background:${ok ? '#128c52' : q.traced ? '#2f6fd0' : 'var(--sun)'};color:${ok || q.traced ? '#fff' : '#1f3150'}">${ok || q.traced ? '○' : '△'}</span></div>`).join('');
  $('#rPt').innerHTML = PG.resultHTML(PR);
  $$('#result .rv').forEach(e => e.classList.remove('show'));
  show('result'); BGM.duck(true);
  const my = ++rTok, T = (f, ms) => setTimeout(() => { if (my === rTok && cur === 'result') f(); }, ms), t0 = 1150;
  SFX.roll(1.1);
  [0, 1, 2].forEach(k => T(() => { $$('#stars .st')[k].classList.remove('off'); if (k < stars) SFX.star(k); else SFX.tap(); }, t0 + k * 300));
  T(() => {
    $$('#result .rv').forEach(e => e.classList.add('show'));
    let k = 0; const up = () => { if (my !== rTok || cur !== 'result') return; $('#rScore').textContent = `${n}もん中 ${k}もん`; if (k++ < ok) setTimeout(up, 70); }; up();
    if (stars >= 2) { SFX.fan(); burst(50); } else SFX.ok(1);
    BGM.duck(false);
  }, t0 + 950);
  PG.reveal(PR, T, t0 + 950);
}

$('#rHome').addEventListener('click', () => { SFX.tap(); show('home'); });
$('#rAgain').addEventListener('click', async () => { if (starting) return; starting = true; cancelSeq(); SFX.tap(); try { await start(R.mode); } catch (e) {} finally { starting = false; } });

/* ---------- 図鑑 ---------- */
let zGrade = 1, zTok = 0;
const starsOf = c => { const v = S.kj[c]; if (!v) return 0; return ((v.a || 0) + (v.c || 0) > 0 ? 1 : 0) + ((v.b || 0) > 0 ? 1 : 0) + ((v.bp || 0) > 0 ? 1 : 0); };
function renderZukan() {
  zTok++;
  $('#zSeg').innerHTML = GS.map(g => `<button data-g="${g}" class="${g === zGrade ? 'on' : ''}">${GN(g)}</button>`).join('');
  const list = Object.entries(D.kanji).filter(([, v]) => v.g === zGrade && v.q !== 0).map(([c]) => c); // q:0＝どの言葉にも出ない字（4級・3級）
  const all = list.filter(c => !NOQ.includes(c)).length, got = gotInGrade(zGrade), met = metInGrade(zGrade);
  $('#zInfo').innerHTML = `もんだいに でる ${zGrade <= 6 ? zGrade + '年生' : KYU(zGrade) + '級'}の ${all}字のうち <b>${got}字</b> あつめたよ${met ? `（ほかに トロッコで <b>${met}字</b> であったよ）` : ''}<span class="meter" style="display:block;height:8px;border-radius:9px;background:var(--card2);overflow:hidden;margin-top:6px"><i style="display:block;height:100%;width:${got / all * 100}%;background:${GC[zGrade]}"></i></span>`;
  $('#zGrid').innerHTML = list.map(c => { const s = starsOf(c); return `<button class="z s${s}${!s && S.kj[c] && S.kj[c].t ? ' met' : ''}" data-c="${esc(c)}">${esc(c)}<i>${'★'.repeat(s)}</i></button>`; }).join('');
}
$('#zSeg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; SFX.tap(); zGrade = +b.dataset.g; renderZukan(); });
$('#zGrid').addEventListener('click', async e => {
  const b = e.target.closest('.z'); if (!b) return; SFX.tap();
  const c = b.dataset.c, g = D.kanji[c].g, my = ++zTok;
  try { await need([g], true); } catch (err) { return; }
  let full = false; const rest = Promise.all(GS.map(h => D.words[h] || getJSON(`data/words_g${h}.json`).then(v => { D.words[h] = v; }, () => 1))).then(a => { full = !a.includes(1); });
  await Promise.race([rest, new Promise(r => setTimeout(r, 2500))]);
  if (my !== zTok || cur !== 'zukan') return;
  const late = !full; zCard(c, g, full); if (late) rest.then(() => { if (full && my === zTok && cur === 'zukan' && $('#zModal').classList.contains('on')) zCard(c, g, true); }); // おくれて とどいたら 書きたす
});
function zCard(c, g, full) {
  // 全学年の言葉から: その学年までの やさしい言葉を先に、読みが ちがうものを 交ぜて見せる
  const all = Object.values(D.words).flat().filter(w => w.k.includes(c)).sort((a, b) => (Math.max(a.g, g) - Math.max(b.g, g)) * 10 + a.lv - b.lv || a.r.length - b.r.length);
  const yo = new Map(); for (const w of all) { const i = w.k.indexOf(c), p = w.p && w.p[i]; if (!p) continue; const y = yo.get(p) || { l: [], o: [], top: false }; yo.set(p, y); y.l.push(w); if (!i) y.top = true; if (w.k.length === 1 && w.o && !y.o.includes(w.o)) y.o.push(w.o); }
  const ws = []; for (let i = 0; ws.length < 12 && i < 12; i++) for (const { l } of yo.values()) if (l[i] && ws.length < 12) ws.push(l[i]);
  // 読みの一覧: つまる音（がっ）・言葉の あとの ほうでだけ にごる形（取引の「び」）は、もとの読みがあれば 出さない。送りがなは「ひ（く）」と分ける
  const sei = s => s.normalize('NFD').replace(/[\u3099\u309a]/g, ''), ks = [...yo.keys()];
  const okuri = o => { const v = o.filter(x => !/^(にち|ごろ|ども|づく|かけ|さじ|びら|すり|まか|ねぎ|ほど|んぼ|っぽ|から|ぶれ|くじ|しぶり|に)$/.test(x) && !o.some(y => y !== x && (y === x + 'る' || (y.length === x.length && y.slice(0, -1) === x.slice(0, -1) && /[るうくすつぬむぐぶ]$/.test(y) && !/[るうくすつぬむぐぶ]$/.test(x))))); return v.slice(0, 2); }; // さ（げる）・さ（がる）。「のぼり」は「のぼ（る）」があれば 出さない
  const yomi = ks.filter(k => !(/っ$/.test(k) && ks.some(q => q !== k && q[0] === k[0])) && !(sei(k) !== k && !yo.get(k).top && ks.includes(sei(k)))).flatMap(k => { const o = yo.get(k).o; const v = okuri(o); return v.length ? v.map(x => `${k}（${x}）`) : [k]; });
  const v = S.kj[c] || {}, cnt = [['えらぶ', v.a], ['よむ', v.c], ['かく', v.b], ['トロッコ', v.t]].filter(x => x[1]).map(x => `${x[0]} ${x[1]}かい`).join('・');
  const s = starsOf(c);
  $('#zBody').innerHTML = `<div class="zbig"><svg class="anim" id="zAnim" viewBox="0 0 109 109"></svg><div><div style="font-weight:800;font-size:18px">${g <= 6 ? g + '年生' : 'ちゅうがく'}で ならう（${KYU(g)}級）</div><div class="muted">${D.kanji[c].s}かく</div>${yomi.length ? `<div style="font-weight:800;font-size:17px;margin:4px 0">よみ: ${yomi.slice(0, 6).map(esc).join('・')}</div>` : ''}${cnt ? `<div class="muted" style="font-size:15px">せいかい: ${cnt}</div>` : ''}<div class="muted" style="font-size:13px">★は えらぶ・よむ／かく／はなまる で ふえるよ</div><div style="color:#ffc93c;font-size:26px;letter-spacing:2px">${'★'.repeat(s)}<span style="color:var(--line)">${'★'.repeat(3 - s)}</span></div></div></div>
  <div class="wl">${ws.map(w => `<span${w.m ? ' class="m"' : ''}><b>${esc(w.w)}</b>${esc(w.r)}${w.m ? `<i>${esc(w.m)}</i>` : ''}</span>`).join('') || `<span class="muted">${full ? 'この かんじは、もんだいには でないよ' : 'ことばを よみこんで いるよ…'}</span>`}</div>
  <div class="row" style="margin-top:16px"><button class="btn sub" id="zAgain">かきじゅん</button><button class="btn main" id="zClose">とじる</button></div>`;
  $('#zModal').classList.add('on');
  const run = () => { const st = strokesOf(c); if (st) animate($('#zAnim'), st, { speed: 1 }); };
  run(); $('#zAgain').onclick = () => { SFX.tap(); run(); };
  $('#zClose').onclick = () => { SFX.tap(); $('#zModal').classList.remove('on'); };
}
$('#zModal').addEventListener('click', e => { if (e.target.id === 'zModal') $('#zModal').classList.remove('on'); });

/* ---------- がんばりカード ---------- */
let calMonth = new Date();
function renderCard() {
  PG.cardTrophies();
  const days = Object.keys(S.days).length, acc = S.total.q ? Math.round(S.total.ok / S.total.q * 100) : 0;
  $('#figs').innerHTML = `<div><b style="color:var(--coral)">${days}</b><span>あそんだ日</span></div><div><b style="color:var(--blue)">${S.total.q + ((S.bym.N || {}).q || 0)}</b><span>こたえた かず</span></div><div><b style="color:var(--leaf)">${collected()}</b><span>あつめた かんじ</span></div>`;
  const y = calMonth.getFullYear(), m = calMonth.getMonth();
  $('#calTitle').textContent = `${y}年 ${m + 1}月`;
  const first = new Date(y, m, 1).getDay(), last = new Date(y, m + 1, 0).getDate(), td = today();
  let h = ['日', '月', '火', '水', '木', '金', '土'].map(d => `<b>${d}</b>`).join('') + '<i></i>'.repeat(first);
  for (let d = 1; d <= last; d++) { const k = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`; h += `<span class="${S.days[k] ? 'on' : ''}${k === td ? ' today' : ''}">${d}</span>`; }
  $('#cal').innerHTML = h;
  $('#gBars').innerHTML = GS.map(g => { const got = gotInGrade(g); return `<div class="b"><span>${GN(g)}</span><span class="t"><i style="width:${got / GTOT[g] * 100}%;background:${GC[g]}"></i></span><span>${got}字</span></div>`; }).join('');
}
$('#calPrev').addEventListener('click', () => { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1); renderCard(); });
$('#calNext').addEventListener('click', () => { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1); renderCard(); });

/* ---------- 設定 ---------- */
const SETS = [
  ['n', '1回の もんだい数', QNS.map(n => [n, n + 'もん'])],
  ['tol', 'てがきの はんてい', [['easy', 'ゆったり'], ['normal', 'ふつう'], ['hard', 'しっかり']]],
  ['timer', 'じかん せいげん', [[false, 'なし'], [true, 'あり']]],
  ['bgm', 'おんがく（BGM）', [[true, 'あり'], [false, 'なし']]],
  ['sound', 'こうかおん', [[true, 'あり'], [false, 'なし']]],
  ['voice', 'よみあげ', [[true, 'あり'], [false, 'なし']]],
  ['calm', 'しずか モード（うごき・ひかり・おんがくを ひかえめに）', [[false, 'なし'], [true, 'あり']]],
  ['twist', 'トロッコの どんでんがえし（「あれ…？」と じらす えんしゅつ）', [[true, 'あり'], [false, 'なし']]]
];
function renderSettings() {
  $('#adult').hidden = !adult; $('#adultBtn').hidden = adult;
  $('#setList').innerHTML = SETS.map(([k, l, opts]) => `<div class="set"><span>${l}</span><div class="seg" data-k="${k}">${opts.map(([v, t], i) => `<button data-i="${i}" class="${S.set[k] === v ? 'on' : ''}">${t}</button>`).join('')}</div></div>`).join('');
  const pct = o => o && o.q ? Math.round(o.ok / o.q * 100) : null;
  const bar = (l, o, c) => { const p = pct(o); return `<div class="b"><span>${l}</span><span class="t"><i style="width:${p || 0}%;background:${c}"></i></span><span>${p === null ? '－' : p + '%'}</span></div>`; };
  const misses = Object.keys(S.miss).slice(-12);
  const dates = Object.keys(S.days).sort();
  $('#report').innerHTML = `<p class="muted" style="margin:0 0 8px;line-height:1.8">最後に遊んだ日：${dates.length ? dates[dates.length - 1].replace(/-/g, '/') : 'まだありません'}<br>遊んだ日数：${dates.length}日<br>解いた問題：${S.total.q}問（1回目で正解 ${pct(S.total) ?? '－'}${pct(S.total) === null ? '' : '%'}）</p>
  <b style="font-size:15px">遊び方ごとの正答率（1回目で正解）</b><div class="bars" style="margin:6px 0 12px">${bar('選ぶ（4択）', S.bym.A, 'var(--coral)')}${bar('トロッコ（2択）', S.bym.D, '#d9822b')}${bar('書く', S.bym.B, 'var(--blue)')}${bar('読む', S.bym.C, 'var(--leaf)')}</div>
  <p class="muted" style="margin:0 0 12px;line-height:1.7">なぞって・おてほんを見て書けた：${(S.bym.N || {}).q || 0}回（正答率には入れません）<br>ヒントを使って正解：${(S.bym.H || {}).q || 0}回（正解に入れています）${TR.seen() ? `<br>さいごに のった トロッコの うごき：1秒に ${TR.seen().fps}コマ・おくれ ${TR.seen().late}%・軽くした回数 ${TR.seen().eased}${TR.seen().half ? '（30コマに固定）' : ''}・画面 ${TR.seen().w}×${TR.seen().h}` : ''}</p>
  <b style="font-size:15px">学年ごとの正答率</b><div class="bars" style="margin:6px 0 12px">${GS.map(g => bar(GN(g), S.byg[g], GC[g])).join('')}</div>
  <b style="font-size:15px">復習待ちの言葉（${Object.keys(S.miss).length}語）</b><div class="wl">${misses.map(w => `<span>${esc(w)}</span>`).join('') || '<span class="muted">ありません</span>'}</div>`;
}
$('#setList').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const k = b.closest('.seg').dataset.k, o = SETS.find(s => s[0] === k)[2][+b.dataset.i]; S.set[k] = o[0]; save(); SFX.tap(); if (k === 'bgm') { if (o[0]) { audio(); BGM.play('home'); BGM.wake(); } else BGM.stop(); } renderSettings(); });
/* 子どもが 続けて2回 押しても 消えないように、3秒 おしつづけてから たずねる */
function hold3(b, then) { let t = 0;
  const off = () => { clearTimeout(t); t = 0; b.classList.remove('hold'); };
  b.addEventListener('pointerdown', e => { if (e.button) return; off(); b.classList.add('hold'); t = setTimeout(() => { off(); if (cur === 'settings') then(); }, 3000); });
  for (const n of ['pointerup', 'pointercancel', 'pointerleave', 'blur']) b.addEventListener(n, off);
  b.addEventListener('pointermove', e => { if (!t) return; const r = b.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) off(); }); // iPad では 指がボタンの外へ出ても leave が来ないことがある
  addEventListener('pointerup', off, true); document.addEventListener('visibilitychange', off); addEventListener('pagehide', off);
  b.addEventListener('contextmenu', e => e.preventDefault()); }
hold3($('#resetBtn'), () => wipe());
hold3($('#adultBtn'), () => { SFX.tap(); adult = true; renderSettings(); $('#adult').scrollIntoView({ block: 'nearest' }); });
async function wipe() { if (await ask('がくしゅうの きろくを ぜんぶ けしますか？（もとに もどせません）', { yes: 'けす', no: 'やめる', danger: true })) { const keep = S.set; S = fresh(); S.set = keep; save(); PG.apply(); renderSettings(); } }

/* ---------- ピタッポイント・ランク・きせかえ・スタジオ・トロフィー（スタジオ版） ----------
   きまり: ポイントは へらない／毎日つづけなくても損をしない／人と くらべない／くじ引きにしない。
   学んだ量で ふえる（かく問題・はなまるは多め）。 */
const PG = (() => {
  const RANKS = [{ n: 'みならい', p: 0 }, { n: 'たんけんか', p: 300 }, { n: '大たんけんか', p: 1000 }, { n: 'たからハンター', p: 2500 }, { n: 'かんじ名人', p: 5000 }];
  const CATS = [['head', 'あたま'], ['face', 'かお'], ['neck', 'くび'], ['back', 'せなか']];
  const ITEMS = [
    { id: 'hachi', n: 'はちまき', c: 'head', p: 50, vb: '18 12 94 36' },
    { id: 'tie', n: 'ちょうネクタイ', c: 'neck', p: 150, vb: '42 56 44 32' },
    { id: 'glass', n: 'まるめがね', c: 'face', p: 300, vb: '24 32 76 32' },
    { id: 'phone', n: 'ヘッドホン', c: 'head', p: 600, vb: '6 6 108 70' },
    { id: 'cape', n: 'あかい マント', c: 'back', p: 1000, vb: '2 56 116 62' },
    { id: 'star', n: 'スターめがね', c: 'face', p: 1500, vb: '30 28 66 36' },
    { id: 'medal', n: 'きんメダル', c: 'neck', p: 2000, vb: '42 58 36 42' },
    { id: 'crown', n: 'おうかん', c: 'head', p: 2500, vb: '34 -2 52 36' },
    { id: 'gcape', n: 'きんの マント', c: 'back', p: 3500, vb: '2 56 116 62' },
    { id: 'scape', n: 'ほしぞら マント', c: 'back', p: 5000, vb: '2 56 116 62' },
    { id: 'heart', n: 'ハートめがね', c: 'face', p: 6500, vb: '30 28 66 36' },
    { id: 'emer', n: 'エメラルドの くびかざり', c: 'neck', p: 8000, vb: '36 56 48 44' },
    { id: 'moon', n: 'つきの かんむり', c: 'head', p: 10000, vb: '34 -2 52 36' },
    { id: 'rain', n: 'にじの マント', c: 'back', p: 13000, vb: '2 56 116 62' }
  ];
  const STAGES = [{ n: 'みどりの いせき', r: 0 }, { n: 'すいしょうの どうくつ', r: 1 }, { n: '金の たからの ま', r: 3 }];
  const TIERS = ['', 'どう', 'ぎん', 'きん'], TH = [0, .2, .5, 1];
  const P_OK = 10, P_WRITE = 15, P_HANA = 25, P_TRY = 3, P_TRACE = 8, P_DONE = 10, P_DAY = 20;

  const rankOf = p => { let i = 0; RANKS.forEach((r, k) => { if (p >= r.p) i = k; }); return i; };
  const lvOf = p => Math.floor(p / 100) + 1;
  const owned = it => S.pt >= it.p;
  const stageOpen = i => rankOf(S.pt) >= STAGES[i].r;
  const topStage = () => { let t = 0; STAGES.forEach((s, i) => { if (stageOpen(i)) t = i; }); return t; };
  const curStage = () => S.stage >= 0 && S.stage < STAGES.length && stageOpen(S.stage) ? S.stage : topStage();
  const tierOf = g => { const got = gotInGrade(g), t = GTOT[g]; return got >= t ? 3 : got >= Math.ceil(t * TH[2]) ? 2 : got >= Math.ceil(t * TH[1]) ? 1 : 0; };
  const em = (r, cls = '') => `<svg class="em ${cls}" viewBox="0 0 100 100" aria-hidden="true"><use href="#em${r}"/></svg>`;
  const itemSVG = it => `<svg class="it" viewBox="${it.vb}" aria-hidden="true"><use href="#it-${it.id}"/></svg>`;
  const trophySVG = (g, t) => `<svg class="tr t${t}" viewBox="0 0 120 120" aria-hidden="true"><use href="#trophy" style="--trf:url(#trG${t || 2})"/><text x="60" y="109.5" text-anchor="middle" font-size="11" font-weight="900" fill="#ffe3a0">${GN(g)}</text></svg>`;
  const LOCK = '<svg class="lk" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';

  // 記録の中の きせかえ を たしかめる（ない物・カテゴリちがいは はずす）
  for (const [c] of CATS) { const it = ITEMS.find(x => x.id === S.wear[c]); if (!it || it.c !== c) S.wear[c] = ''; }

  function apply() {
    const st = document.documentElement.style;
    for (const it of ITEMS) st.setProperty('--w-' + it.id, S.wear[it.c] === it.id && owned(it) ? 'inline' : 'none');
    const b = document.body.classList; b.remove('stage-0', 'stage-1', 'stage-2'); b.add('stage-' + curStage());
  }
  const isNew = () => ITEMS.some(it => it.p > S.gkSeen && it.p <= S.pt) || STAGES.some(s => RANKS[s.r].p > S.gkSeen && RANKS[s.r].p <= S.pt);

  /* ホーム */
  function hud() {
    apply();
    const p = S.pt, r = rankOf(p);
    $('#rankHud').innerHTML = `${em(r)}<span class="rh"><small>${RANKS[r].n}</small><b>Lv ${lvOf(p)}</b><span class="rhbar"><i style="width:${p % 100}%"></i></span></span>`;
    $('#rankHud').setAttribute('aria-label', `ランク ${RANKS[r].n}、レベル ${lvOf(p)}。ピタの へやを ひらく`);
    $('#gkNew').classList.toggle('on', isNew());
    // しばらく ぶりの日は「おかえり」で むかえる（毎日 つづけることは もとめない）
    const past = Object.keys(S.days).filter(d => d !== today()).sort();
    if (past.length && !S.days[today()]) {
      const gap = (new Date(today()) - new Date(past[past.length - 1])) / 864e5;
      if (gap >= 2) $('#homeStamp').textContent = 'おかえり！ また あえて うれしいな';
    }
  }

  /* 1回の はじめ・1もんごと・おわり */
  function begin() { R.pt0 = S.pt; R.pts = { ok: 0, tr: 0 }; R.tr0 = [0, ...GS].map(g => g ? tierOf(g) : 0); }
  let flT = null;
  function answer(ok, m, perfect, traced) {
    if (!R.pts) begin();
    const p = ok ? (m === 'B' ? (perfect ? P_HANA : P_WRITE) : P_OK) : traced ? P_TRACE : P_TRY;
    if (ok) R.pts.ok += p; else R.pts.tr += p;
    S.pt += p;
    if (ok && !reduced()) { document.body.classList.add('okflash'); clearTimeout(flT); flT = setTimeout(() => document.body.classList.remove('okflash'), 1200); }
  }
  /* トロッコの宝物: さいごまで 乗るたびに 決まった順で1つ もらえる（くじ引きにしない）。数は S.bym.T.q（乗った回数）から出す */
  const rides = () => { const t = S.bym.T; return t && Number.isFinite(t.q) && t.q > 0 ? Math.floor(t.q) : 0; };
  const JEWEL = ['ルビー', '#ff9aa6', '#e8304c', '#8f1028'];
  const g1 = '#ffeaa6', g2 = '#f5b83d', g3 = '#b87312', ol = 'stroke="#4a2c06" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"';
  const gem = (x, y, r, [, h, m, d]) => `<path d="M${x - r * .55} ${y - r * .8}H${x + r * .55}L${x + r} ${y - r * .15}L${x} ${y + r}L${x - r} ${y - r * .15}Z" fill="${m}" ${ol}/><path d="M${x - r * .55} ${y - r * .8}H${x + r * .55}L${x + r * .4} ${y - r * .15}H${x - r * .4}Z" fill="${h}"/><path d="M${x + r * .4} ${y - r * .15}H${x + r}L${x} ${y + r}Z" fill="${d}" opacity=".55"/>`;
  const TREA = [
    ['おうかん', c => `<path d="M14 78L8 32L31 50L50 18L69 50L92 32L86 78Z" fill="${g2}" ${ol}/><path d="M19 72L15 42L33 56L50 28V72Z" fill="${g1}" opacity=".75"/><rect x="13" y="72" width="74" height="13" rx="4" fill="${g3}" ${ol}/>${gem(50, 56, 12, c)}<circle cx="8" cy="30" r="6" fill="${c[2]}" ${ol}/><circle cx="92" cy="30" r="6" fill="${c[2]}" ${ol}/><circle cx="50" cy="16" r="7" fill="${c[2]}" ${ol}/>`],
    ['かぎ', c => `<circle cx="32" cy="34" r="22" fill="${g2}" ${ol}/><circle cx="32" cy="34" r="12" fill="#fffaf0" ${ol}/><path d="M46 50L80 84M66 70L76 60M74 78L84 68" fill="none" stroke="#4a2c06" stroke-width="15" stroke-linecap="round"/><path d="M46 50L80 84M66 70L76 60M74 78L84 68" fill="none" stroke="${g2}" stroke-width="9" stroke-linecap="round"/><path d="M17 28A17 17 0 0 1 32 17" fill="none" stroke="${g1}" stroke-width="5" stroke-linecap="round"/>${gem(32, 34, 10, c)}`],
    ['ゆびわ', c => `<circle cx="50" cy="64" r="26" fill="none" stroke="#4a2c06" stroke-width="15"/><circle cx="50" cy="64" r="26" fill="none" stroke="${g2}" stroke-width="9"/><path d="M28 54A25 25 0 0 0 34 84" fill="none" stroke="${g1}" stroke-width="4" stroke-linecap="round"/>${gem(50, 28, 22, c)}`],
    ['さかずき', c => `<path d="M24 26Q4 26 10 42Q15 54 30 54M76 26Q96 26 90 42Q85 54 70 54" fill="none" stroke="#4a2c06" stroke-width="10"/><path d="M24 26Q4 26 10 42Q15 54 30 54M76 26Q96 26 90 42Q85 54 70 54" fill="none" stroke="${g2}" stroke-width="5"/><path d="M22 14H78Q80 54 56 62V76H70V88H30V76H44V62Q20 54 22 14Z" fill="${g2}" ${ol}/><path d="M29 20H42Q40 46 47 56Q30 48 29 20Z" fill="${g1}"/>${gem(56, 36, 12, c)}`],
    ['くびかざり', c => `<path d="M14 14Q16 62 50 64Q84 62 86 14" fill="none" stroke="#4a2c06" stroke-width="12" stroke-linecap="round"/><path d="M14 14Q16 62 50 64Q84 62 86 14" fill="none" stroke="${g2}" stroke-width="7" stroke-linecap="round" stroke-dasharray=".1 10"/>${gem(50, 72, 20, c)}<circle cx="24" cy="46" r="6" fill="${c[2]}" ${ol}/><circle cx="76" cy="46" r="6" fill="${c[2]}" ${ol}/>`],
    ['たて', c => `<path d="M50 8L88 20V48Q86 78 50 94Q14 78 12 48V20Z" fill="${g2}" ${ol}/><path d="M50 18L79 27V48Q77 71 50 84Q23 71 21 48V27Z" fill="${c[2]}" ${ol}/><path d="M50 18V84Q23 71 21 48V27Z" fill="${c[1]}" opacity=".55"/><path d="M50 30L55.500 43L69 44L58.500 53L62 67L50 59.500L38 67L41.500 53L31 44L44.500 43Z" fill="${g1}" ${ol}/>`],
    ['ランプ', c => `<path d="M72 48Q96 44 88 62Q82 74 66 70" fill="none" stroke="#4a2c06" stroke-width="10"/><path d="M72 48Q96 44 88 62Q82 74 66 70" fill="none" stroke="${g2}" stroke-width="5"/><path d="M4 42Q18 46 28 48H74Q76 76 56 78L62 90H32L38 78Q22 74 4 42Z" fill="${g2}" ${ol}/><path d="M18 50Q32 54 44 54Q40 66 44 72Q28 68 18 50Z" fill="${g1}"/><path d="M34 47Q38 32 51 32Q64 32 68 47Z" fill="${c[2]}" ${ol}/><circle cx="51" cy="27" r="5" fill="${g2}" ${ol}/><path d="M5 34Q0 24 8 14Q16 24 10 34Z" fill="#ffd75a" ${ol}/>`],
    ['りゅうの たまご', c => `<path d="M50 8C72 8 84 42 84 60C84 80 70 92 50 92S16 80 16 60C16 42 28 8 50 8Z" fill="${c[2]}" ${ol}/><path d="M44 16C30 24 23 46 23 60C23 70 27 77 33 82C27 60 32 34 44 16Z" fill="${c[1]}"/><path d="M36 40L44 48L52 40L60 48L68 40M28 60L36 68L44 60L52 68L60 60L68 68L76 60" fill="none" stroke="${g2}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M40 78l7 6l7 -6l7 6" fill="none" stroke="${g2}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`]
  ];
  const TREA2 = [
    ['ぼうけんの コンパス', () => `<circle cx="50" cy="54" r="37" fill="${g2}" ${ol}/><path d="M42 18V9H58V18" fill="${g3}" ${ol}/><circle cx="50" cy="54" r="27" fill="#fffaf0" ${ol}/><path d="M50 32L58 54H42Z" fill="#e8304c" ${ol}/><path d="M50 76L58 54H42Z" fill="#7fa4d8" ${ol}/><circle cx="50" cy="54" r="4" fill="${g3}"/><path d="M20 46A32 32 0 0 1 38 25" fill="none" stroke="${g1}" stroke-width="5" stroke-linecap="round"/>`],
    ['まほうの ほん', () => `<path d="M16 16H74Q84 16 84 26V88H26Q16 88 16 78Z" fill="#6a3fc0" ${ol}/><path d="M26 78H84V88H26Q18 84 26 78Z" fill="#fffaf0" ${ol}/><path d="M26 16V77" stroke="#4a2c8c" stroke-width="4"/><path d="M55 26L60.500 39L74 40L63.500 49L67 62L55 54.500L43 62L46.500 49L36 40L49.500 39Z" fill="${g2}" ${ol}/><path d="M34 70H76" stroke="${g1}" stroke-width="3" stroke-linecap="round"/>`],
    ['たからの ちず', () => `<path d="M12 22L36 14L64 24L88 16V78L64 86L36 76L12 84Z" fill="#ffe9b8" ${ol}/><path d="M36 14V76M64 24V86" stroke="#c99a50" stroke-width="3"/><path d="M22 68Q30 52 42 58T62 42" fill="none" stroke="#a0622a" stroke-width="4" stroke-dasharray="1 8" stroke-linecap="round"/><path d="M68 30L80 42M80 30L68 42" stroke="#e8304c" stroke-width="6" stroke-linecap="round"/><path d="M18 36l6-9l6 9Z" fill="#5fa83a" ${ol}/>`],
    ['きんの すず', () => `<path d="M50 14Q76 18 78 52Q79 66 88 74H12Q21 66 22 52Q24 18 50 14Z" fill="${g2}" ${ol}/><path d="M36 26Q28 38 30 62" fill="none" stroke="${g1}" stroke-width="7" stroke-linecap="round"/><circle cx="50" cy="82" r="8" fill="${g3}" ${ol}/><circle cx="50" cy="12" r="6" fill="none" stroke="#4a2c06" stroke-width="4"/><path d="M36 20L50 26L64 20L62 34L50 27L38 34Z" fill="#e8304c" ${ol}/>`],
    ['すいしょうだま', () => `<circle cx="50" cy="42" r="32" fill="#9a7bff" ${ol}/><circle cx="50" cy="42" r="24" fill="#c9b6ff" opacity=".55"/><path d="M50 28l3.500 9l9.500 .5l-7.500 6l2.500 9.500l-8-5.500l-8 5.500l2.500-9.500l-7.500-6l9.500-.5Z" fill="#fff6c0"/><path d="M28 34Q32 22 43 18" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/><path d="M26 72H74L82 90H18Z" fill="${g2}" ${ol}/><path d="M30 78H60" stroke="${g1}" stroke-width="4" stroke-linecap="round"/>`],
    ['おうごんの りんご', () => `<path d="M50 34Q62 22 78 30Q94 42 84 66Q74 90 60 88Q50 84 40 88Q26 90 16 66Q6 42 22 30Q38 22 50 34Z" fill="${g2}" ${ol}/><path d="M26 38Q16 48 24 66" fill="none" stroke="${g1}" stroke-width="8" stroke-linecap="round"/><path d="M50 34Q48 20 54 10" fill="none" stroke="#4a2c06" stroke-width="6" stroke-linecap="round"/><path d="M55 20Q70 4 84 14Q76 28 55 20Z" fill="#5fb84a" ${ol}/>`],
    ['にじいろの はね', () => `<path d="M16 90Q30 54 46 34Q64 12 88 10Q90 38 70 58Q50 76 26 80Z" fill="#37b6f0" ${ol}/><path d="M46 34Q64 12 88 10Q89 24 82 38Z" fill="#ff8a5c"/><path d="M46 34L82 38Q78 50 70 58L36 49Z" fill="#ffd75a"/><path d="M36 49L70 58Q60 67 48 73L28 63Z" fill="#5fd08a"/><path d="M16 90Q40 50 78 20" fill="none" stroke="#4a2c06" stroke-width="3" stroke-linecap="round"/>`],
    ['うみの しんじゅ', () => `<path d="M50 88Q8 80 10 50L24 58L34 44L50 56L66 44L76 58L90 50Q92 80 50 88Z" fill="#ff9ab8" ${ol}/><path d="M50 50Q10 46 14 18Q26 8 50 8T86 18Q90 46 50 50Z" fill="#ffc2d4" ${ol}/><path d="M50 48V12M36 46L28 15M64 46L72 15" stroke="#e0708f" stroke-width="3" stroke-linecap="round"/><circle cx="50" cy="56" r="14" fill="#fffdf6" ${ol}/><circle cx="45" cy="51" r="4" fill="#ffe3ee"/>`],
    ['まほうの すなどけい', () => `<path d="M26 18H74Q74 40 55 50Q74 60 74 82H26Q26 60 45 50Q26 40 26 18Z" fill="#dff3ff" ${ol}/><path d="M33 30H67Q64 41 50 47Q36 41 33 30Z" fill="#ffc23d"/><path d="M50 47V66" stroke="#ffc23d" stroke-width="3"/><path d="M32 80Q36 64 50 64T68 80Z" fill="#ffc23d"/><rect x="18" y="8" width="64" height="11" rx="5" fill="${g3}" ${ol}/><rect x="18" y="81" width="64" height="11" rx="5" fill="${g3}" ${ol}/>`],
    ['たいようの メダル', () => `<path d="M34 6H48L54 36H40Z" fill="#2f7bff" ${ol}/><path d="M66 6H52L46 36H60Z" fill="#e8304c" ${ol}/><path d="M50 28L57 38L69 34L70 46L82 49L76 60L84 69L73 74L74 86L62 85L56 95L48 87L37 93L34 81L22 80L26 69L16 62L26 55L22 44L34 43L37 32Z" fill="${g2}" ${ol}/><circle cx="50" cy="62" r="19" fill="${g1}" ${ol}/><path d="M43 59v3M57 59v3M43 68Q50 75 57 68" fill="none" stroke="#4a2c06" stroke-width="4" stroke-linecap="round"/>`],
    ['にじの クリスタル', () => `<path d="M50 6L70 34L58 90H42L30 34Z" fill="#7fe0ff" ${ol}/><path d="M50 6L56 36L50 90L42 90L30 34Z" fill="#b9f0ff"/><path d="M26 42L36 62L34 90H22L12 60Z" fill="#c58bff" ${ol}/><path d="M74 42L88 60L78 90H66L64 62Z" fill="#ff9ad0" ${ol}/><path d="M42 24L38 36" stroke="#fff" stroke-width="5" stroke-linecap="round"/><path d="M10 90H90" stroke="#4a2c06" stroke-width="5" stroke-linecap="round"/>`],
    ['ほしの つえ', () => `<path d="M46 44L22 92" stroke="#4a2c06" stroke-width="13" stroke-linecap="round"/><path d="M46 44L22 92" stroke="#b06ad8" stroke-width="7" stroke-linecap="round"/><path d="M58 6L66.500 24L86 26L71.500 39.500L76 59L58 49L40 59L44.500 39.500L30 26L49.500 24Z" fill="${g2}" ${ol}/><path d="M52 26L58 15" stroke="${g1}" stroke-width="5" stroke-linecap="round"/><circle cx="86" cy="70" r="4" fill="#ffd75a"/><circle cx="72" cy="82" r="3" fill="#7fe0ff"/><circle cx="16" cy="40" r="4" fill="#ff9ad0"/>`],
    ['つきの ブローチ', () => `<circle cx="50" cy="50" r="41" fill="${g2}" ${ol}/><circle cx="50" cy="50" r="32" fill="#1c2f6b" ${ol}/><path d="M58 24A27 27 0 1 0 74 62A23 23 0 0 1 58 24Z" fill="#fff0a8" ${ol}/><path d="M68 34l2 5l5 .5l-4 3.500l1.500 5l-4.500-3l-4.500 3l1.500-5l-4-3.500l5-.5Z" fill="#fff"/><path d="M17 40A34 34 0 0 1 34 20" fill="none" stroke="${g1}" stroke-width="4" stroke-linecap="round"/>`],
    ['ほしの こびん', () => `<rect x="38" y="6" width="24" height="14" rx="4" fill="#b8783c" ${ol}/><path d="M36 20H64V32Q82 40 82 62Q82 92 50 92T18 62Q18 40 36 32Z" fill="#cdeeff" ${ol}/><path d="M22 62Q34 54 50 62T78 62Q78 88 50 88T22 62Z" fill="#5a7bff"/><path d="M38 66l2.500 6l6.500 .5l-5 4l1.500 6.500l-5.500-3.500l-5.500 3.500l1.500-6.500l-5-4l6.500-.5Z" fill="#fff0a8"/><path d="M62 70l2 4.500l5 .5l-4 3l1 5l-4-2.500l-4 2.500l1-5l-4-3l5-.5Z" fill="#ffd75a"/><circle cx="58" cy="50" r="4" fill="#ffd75a"/><path d="M28 48Q30 42 36 39" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none"/>`],
    ['おうこくの つぼ', () => `<path d="M30 26Q8 28 14 50Q18 58 26 56M70 26Q92 28 86 50Q82 58 74 56" fill="none" stroke="#4a2c06" stroke-width="10"/><path d="M30 26Q8 28 14 50Q18 58 26 56M70 26Q92 28 86 50Q82 58 74 56" fill="none" stroke="${g2}" stroke-width="5"/><path d="M34 10H66L62 26Q84 40 80 62Q76 80 64 92H36Q24 80 20 62Q16 40 38 26Z" fill="#1fa58a" ${ol}/><path d="M21 54H79M24 72H76" stroke="${g2}" stroke-width="6"/><path d="M28 63l6-5l6 5l6-5l6 5l6-5l6 5l6-5" fill="none" stroke="${g1}" stroke-width="4" stroke-linejoin="round"/><rect x="31" y="6" width="38" height="9" rx="4" fill="${g3}" ${ol}/>`],
    ['ピタの きんの ぞう', () => `<rect x="22" y="80" width="56" height="13" rx="4" fill="${g3}" ${ol}/><path d="M50 12L45 24H55Z" fill="${g3}" ${ol}/><ellipse cx="50" cy="53" rx="32" ry="30" fill="${g2}" ${ol}/><ellipse cx="50" cy="65" rx="19" ry="16" fill="${g1}"/><path d="M19 50Q6 56 12 70Q22 70 25 62M81 50Q94 56 88 70Q78 70 75 62" fill="${g2}" ${ol}/><circle cx="39" cy="46" r="4.500" fill="#4a2c06"/><circle cx="61" cy="46" r="4.500" fill="#4a2c06"/><path d="M44 52H56L50 60Z" fill="#ff9a3c" ${ol}/><path d="M30 34Q36 27 44 26" fill="none" stroke="#fffbe0" stroke-width="5" stroke-linecap="round"/>`]
  ];
  const TN = 24; // はじめの8つは ルビーつき。9こ目からは ぜんぶ ちがう形
  const trea = i => { const t = i < 8 ? TREA[i] : TREA2[i - 8], c = JEWEL; return { name: i < 8 ? `${c[0]}の ${t[0]}` : t[0], svg: `<svg class="ts" viewBox="0 0 100 100" aria-hidden="true">${t[1](c)}</svg>` }; };
  const prize = () => { const q = rides(), x = trea(q % TN); return { svg: x.svg, name: x.name, no: q < TN ? `${q + 1}こ目の たからもの（ぜんぶで ${TN}こ）` : `${Math.floor(q / TN) + 1}しゅう目の たからもの` }; };
  function ride(all) { const x = prize(), q = rides(), ok = q && Number.isFinite(S.bym.T.ok) ? Math.max(0, Math.floor(S.bym.T.ok)) : 0; S.bym.T = { q: q + 1, ok: ok + (all ? 1 : 0) }; return x; }
  function round() {
    if (!R.pts) begin(); const got = R.got || null;
    const parts = [];
    if (R.pts.ok) parts.push(['せいかい', R.pts.ok]);
    if (R.pts.tr) parts.push(['チャレンジ', R.pts.tr]);
    S.pt += P_DONE; parts.push(['さいごまで', P_DONE]);
    if (S.bonusDay !== today()) { S.bonusDay = today(); S.pt += P_DAY; parts.push(['きょうも きてくれて ありがとう', P_DAY]); }
    const from = R.pt0, to = S.pt;
    const items = ITEMS.filter(it => it.p > from && it.p <= to);
    for (const it of items) if (!S.wear[it.c]) S.wear[it.c] = it.id; // あいている ところは すぐ つけてみせる
    const r0 = rankOf(from), r1 = rankOf(to);
    const stages = STAGES.map((s, i) => i).filter(i => STAGES[i].r > r0 && STAGES[i].r <= r1);
    const trophies = GS.filter(g => tierOf(g) > R.tr0[g]).map(g => [g, tierOf(g)]);
    save();
    if (r1 === r0) apply();
    return { from, to, parts, items, r0, r1, stages, trophies, got };
  }
  function nextText(p) {
    const r = rankOf(p), nx = RANKS[r + 1];
    return `つぎの レベルまで あと <b>${100 - p % 100}</b>` + (nx ? `　／　「${nx.n}」まで あと <b>${nx.p - p}</b>` : '');
  }
  function resultHTML(o) {
    return `<div class="pthead"><span>ピタッポイント</span><b>+${o.to - o.from}</b></div>
<div class="ptparts">${o.parts.map(([l, v]) => `<span>${l}<b>+${v}</b></span>`).join('')}</div>
<div class="ptlv">${em(o.r0, 'sm')}<b class="ptlvn">Lv ${lvOf(o.from)}</b><span class="ptbar"><i style="width:${o.from % 100}%"></i></span></div>
<p class="ptnext">${nextText(o.from)}</p><div class="ptnew"></div>`;
  }
  function reveal(o, T, t) {
    const lv0 = lvOf(o.from), lv1 = lvOf(o.to), bar = () => $('#rPt .ptbar i');
    T(() => { bar().style.width = (lv1 > lv0 ? 100 : o.to % 100) + '%'; SFX.tap(); }, t + 450);
    if (lv1 > lv0) T(() => {
      const b = bar(); b.style.transition = 'none'; b.style.width = '0%'; void b.offsetWidth; b.style.transition = ''; b.style.width = (o.to % 100) + '%';
      $('#rPt .ptlvn').textContent = 'Lv ' + lv1; $('#rPt .ptlv').classList.add('up'); SFX.star(2);
    }, t + 1250);
    T(() => {
      $('#rPt .ptnext').innerHTML = nextText(o.to);
      const nw = [];
      if (lv1 > lv0) nw.push(`<span class="nw lvup"><i>UP</i>レベルアップ！ Lv ${lv1}</span>`);
      for (const b of (R.beat || []).slice(0, 3)) nw.push(`<span class="nw"><svg viewBox="0 0 24 24" fill="#ffc93c" stroke="#e8a400"><use href="#star"/></svg>にがてだった「${esc(b)}」を こくふく！</span>`);
      if (o.got) nw.push(`<span class="nw">${o.got.svg}${o.got.no}<br>「${o.got.name}」</span>`);
      for (const it of o.items) nw.push(`<span class="nw">${itemSVG(it)}あたらしい きせかえ「${it.n}」</span>`);
      for (const [g, tt] of o.trophies) nw.push(`<span class="nw">${trophySVG(g, tt)}${GN(g)}の ${TIERS[tt]}トロフィー！</span>`);
      $('#rPt .ptnew').innerHTML = nw.join('');
      if (o.items.length || o.trophies.length) { SFX.chirp(); burst(24); }
    }, t + 1500);
    if (o.r1 > o.r0) T(() => rankUp(o), t + 2400);
  }
  function rankUp(o) {
    const r = o.r1;
    $('#ruSeal').innerHTML = `<use href="#em${r}"/>`;
    $('#ruName').textContent = RANKS[r].n;
    $('#ruGift').innerHTML = o.stages.map(i => `あたらしい ばしょ「${STAGES[i].n}」が ひらいたよ`).join('<br>') || 'ピタも おおよろこび！';
    apply();
    const m = $('#rankup'); m.classList.remove('play'); void m.offsetWidth; m.classList.add('on', 'play');
    SFX.fan(); burst(70);
  }
  $('#ruOk').addEventListener('click', () => { SFX.tap(); $('#rankup').classList.remove('on', 'play'); });

  /* がくや */
  let tab = 'wear';
  function renderGakuya() {
    S.gkSeen = S.pt; save(); apply();
    const p = S.pt, r = rankOf(p), nx = RANKS[r + 1];
    $('#gkRank').innerHTML = `${em(r, 'lg')}<div><small>いまの ランク</small><b>${RANKS[r].n}</b><span>Lv ${lvOf(p)}　<i>${p} ポイント</i></span></div>`;
    $('#gkBar').style.width = (nx ? (p - RANKS[r].p) / (nx.p - RANKS[r].p) * 100 : 100) + '%';
    $('#gkNext').innerHTML = nx ? `つぎの ランク「${nx.n}」まで あと <b>${nx.p - p}</b> ポイント` : 'いちばん 上の ランク！ ほんとうに すごい！';
    $$('#gkTabs button').forEach(b => b.classList.toggle('on', b.dataset.t === tab));
    let h = '';
    if (tab === 'wear') {
      h = CATS.map(([c, l]) => `<p class="label">${l}</p><div class="items">${ITEMS.filter(it => it.c === c).map(it => {
        const o = owned(it), on = S.wear[c] === it.id;
        return `<button class="item${o ? '' : ' lock'}${on ? ' on' : ''}" data-id="${it.id}">${itemSVG(it)}<b>${it.n}</b><small>${on ? 'つけてる' : o ? 'つける' : `${LOCK}あと ${it.p - p}`}</small></button>`;
      }).join('')}</div>`).join('') + '<p class="gknote">ポイントは へらないよ。「かいて ピタッ」と はなまるは たくさん もらえるよ。</p>';
    } else if (tab === 'stage') {
      const cs = curStage();
      h = '<div class="stgs">' + STAGES.map((s, i) => { const o = stageOpen(i); return `<button class="stg s${i}${o ? '' : ' lock'}${cs === i ? ' on' : ''}" data-i="${i}"><span class="thumb"><i></i></span><b>${s.n}</b><small>${cs === i ? 'いま ここ' : o ? 'ここに する' : `${LOCK}「${RANKS[s.r].n}」で ひらく`}</small></button>`; }).join('') + '</div><p class="gknote">ランクが 上がると、あたらしい ばしょが ひらくよ。</p>';
    } else if (tab === 'trea') {
      const q = rides();
      h = `<p class="gknote">トロッコで さいごまで いくたびに、じゅんばんに 1つ もらえるよ（いま ${Math.min(q, TN)} / ${TN}こ）。</p><div class="treas">` + Array.from({ length: TN }, (_, i) => { const x = trea(i), o = i < q; return `<div class="trea${o ? '' : ' lock'}${i === q ? ' next' : ''}">${x.svg}<b>${o ? x.name : i === q ? 'つぎは これ' : '？'}</b></div>`; }).join('') + '</div>';
    } else {
      h = '<div class="trs">' + GS.map(g => {
        const t = tierOf(g), got = gotInGrade(g), need = t < 3 ? Math.ceil(GTOT[g] * TH[t + 1]) - got : 0;
        return `<div class="trc t${t}">${trophySVG(g, t)}<b>${t ? TIERS[t] + 'トロフィー' : 'まだ ないよ'}</b><small>${got} / ${GTOT[g]}字</small><small class="nx">${t < 3 ? `あと ${need}字で ${TIERS[t + 1]}` : 'ぜんぶ あつめた！'}</small></div>`;
      }).join('') + '</div><p class="gknote">その学年の かんじを あつめると もらえるよ（どう 2わり・ぎん 5わり・きん ぜんぶ）。</p>';
    }
    $('#gkBody').innerHTML = h;
  }
  $('#gkTabs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; SFX.tap(); tab = b.dataset.t; renderGakuya(); });
  $('#gkBody').addEventListener('click', e => {
    const it = e.target.closest('.item'), sg = e.target.closest('.stg');
    if (it) {
      const x = ITEMS.find(v => v.id === it.dataset.id);
      if (!owned(x)) { SFX.tap(); restartAnim(it, 'nope'); return; }
      S.wear[x.c] = S.wear[x.c] === x.id ? '' : x.id; save(); SFX.chirp();
    } else if (sg) {
      const i = +sg.dataset.i; if (!stageOpen(i)) { SFX.tap(); restartAnim(sg, 'nope'); return; }
      S.stage = i; save(); SFX.ok(1);
    } else return;
    renderGakuya();
    const bd = $('#gkBird'); bd.classList.add('happy'); clearTimeout(bd._t); bd._t = setTimeout(() => bd.classList.remove('happy'), 1100);
  });
  const openGakuya = async () => { audio(); SFX.tap(); try { await need([], false); } catch (e) { return; } tab = 'wear'; show('gakuya'); };
  $('#goGakuya').addEventListener('click', openGakuya);
  $('#rankHud').addEventListener('click', openGakuya);

  /* 学年えらび・がんばりカード の トロフィー */
  function pickTrophies() { $$('#grades .gcard').forEach(b => { const t = tierOf(+b.dataset.g); if (t) b.insertAdjacentHTML('beforeend', `<span class="gtr">${trophySVG(+b.dataset.g, t)}</span>`); }); }
  function cardTrophies() { $('#cTrophy').innerHTML = GS.map(g => { const t = tierOf(g); return `<div class="trc t${t}">${trophySVG(g, t)}<small>${t ? TIERS[t] : 'まだ'}</small></div>`; }).join(''); }

  apply();
  return { apply, hud, begin, answer, round, resultHTML, reveal, renderGakuya, pickTrophies, cardTrophies, prize, ride, rides };
})();


/* ---------- 背景と遊び方の絵（トロッコの立体の場面から作った絵。読めなくても 遊べる） ---------- */
const loadArt = () => getJSON('data/art.json').then(o => { const st = document.documentElement.style; for (const [k, v] of Object.entries(o)) if (/^data:image\/webp;base64,[\w+/=]+$/.test(v)) st.setProperty('--art-' + k, `url("${v}")`); document.body.classList.add('art'); }).catch(() => {});

/* ---------- 起動 ---------- */
const boot = data => {
  if (data && ['pick', 'zukan', 'card', 'settings'].includes(data.scr)) { if (data.scr === 'pick') show('pick'); else show('home'); } else show('home');
  need([], false).catch(() => {}); loadArt();
};
window.claude?.hot?.snapshot?.(() => ({ scr: cur }));
window.claude?.hot?.ready ? window.claude.hot.ready(boot) : boot(window.claude?.hot?.data ?? {});
addEventListener('keydown', e => {
  if (cur !== 'quiz') return;
  if (answered && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); $('#next').click(); return; }
  const n = +e.key; if (n >= 1 && n <= 4) { const b = $$('.choice')[n - 1]; if (b) b.click(); }
});
}
