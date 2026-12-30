'use strict';
// Meow Hotel: two cats take turns. Every turn opens one more letter, and the first right answer wins the hearts and the spin.
// Each of them has six powers: three for a question, three for the wheel, and a power is only on the screen while it can be played.
// Three right answers in a row are a streak: before the wheel is spun, its owner takes back two powers that have been used.
// The questions are in questions.js, folded up so that nobody reads an answer by accident, their photos in img/q, and credits.html says who made those. The introduction is in tour.js.

/* ---------- small helpers ---------- */
function slug(s) { return s.toLowerCase().replace(/’/g, '').replace(/ /g, '-'); }
function plain(s) { return s.toLowerCase().replace(/[’`]/g, "'").replace(/[^a-z0-9'* ]/g, ' ').replace(/\s+/g, ' ').trim(); }
const $ = (q, el = document) => el.querySelector(q), $$ = (q, el = document) => [...el.querySelectorAll(q)];
const app = $('#app'), src = n => `img/${n}.webp`, wait = ms => new Promise(r => setTimeout(r, ms));
const any = list => list[Math.floor(Math.random() * list.length)], shuffle = list => list.map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
const store = { // the keys still say “maybe”, the first name of the game: nights and questions that were kept under it stay readable
  get(k) { try { return localStorage.getItem('maybe-' + k); } catch { return null; } }, set(k, v) { try { localStorage.setItem('maybe-' + k, v); } catch { /* private window */ } },
  read(k) { try { return JSON.parse(store.get(k)); } catch { return null; } },
};

/* ---------- what is in the game ---------- */
const SPOTS = [['Lips', 'Lips'], ['Neck', 'Adam’s apple'], ['Ears', 'Ears'], ['Chest', 'Chest'], ['Tummy', 'Abs'], ['Lower back', 'Biceps'], ['Hips', 'Belt line'], ['Bum', 'Bum'], ['Inner thigh', 'Inner thigh'], ['You pick', 'You pick']]; // the outer ring: hers, his. The wheel shows the body of whoever is being touched, and a Swap stays on the same row
const PARTS = [0, 1].map(i => SPOTS.map(row => { const name = row[i], free = name === 'You pick'; return { name, own: free ? '' : name[0] === 'A' && name.includes(' ') ? name : name.toLowerCase(), img: `part-${slug(name)}${i && !free ? '-s' : ''}` }; }));
const ACTS = [['Kiss', 'kisses', 'kissed'], ['Stroke', 'strokes', 'stroked'], ['Lick', 'licks', 'licked'], ['Squeeze', 'squeezes', 'squeezed'], ['Nibble', 'nibbles', 'nibbled'], ['Massage', 'massages', 'massaged'], ['Blow on', 'blows on', 'blew on'], ['Tickle', 'tickles', 'tickled']].map(([name, now, past]) => ({ name, now, past, img: 'act-' + slug(name) }));
const POWERS = { // when: on your turn, or once the wheel has stopped, for the one who won or the one who lost (m plays it, o is the other cat)
  double: { name: 'Double', when: 'turn', does: () => 'hearts count twice', brief: () => 'hearts ×2', told: () => 'Right in this turn, and the hearts count twice.' },
  freeze: { name: 'Freeze', when: 'turn', does: (m, o) => `${o} misses a turn`, brief: (m, o) => `skip ${o}`, told: (m, o) => `${o} misses the next turn.` },
  peek: { name: 'Peek', when: 'turn', does: () => hidden() > 1 ? 'two more letters' : 'one more letter', brief: () => hidden() > 1 ? '+2 letters' : '+1 letter', told: () => hidden() > 1 ? 'Two letters for free.' : 'One letter for free.' },
  late: { name: 'Two minutes', when: 'win', does: () => 'twice as long', told: () => 'One minute is not enough. Take two.' },
  pick: { name: 'My choice', when: 'win', does: () => 'pick the spot and the touch', brief: () => 'spot and touch', told: m => `${m} picks the spot and the touch.` },
  swap: { name: 'Swap', when: 'lose', does: (m, o) => `now ${m} does it to ${o}`, brief: m => `now ${m} does it`, told: (m, o) => `Now ${m} does it to ${o}.` },
};
const ALL = Object.keys(POWERS), ASK = ALL.filter(k => POWERS[k].when === 'turn'); // ASK is full again on every floor, the other three are there once a night
const STREAK = 3, BACK = 2; // so many right answers in a row bring back so many used powers
const NIGHT = 20, TOP = 15; // rooms count from 0; from TOP on, hearts count twice
const TIME = { turn: 30, read: 3, photo: 5, late: .9, talk: 2.5, show: 1.9, minute: 60, quiet: .9, breath: 1, again: .8, over: .7 }; // seconds: a turn, reading time before the first one, how long the curtain waits for a photo (the clock waits twice as long), patience for words still on their way, a power held up for both to see, the minute, and for the ears: the silence that makes a command, the one between two sentences, how long the same command is only a correction of itself, and how long after a turn a command still belongs to the last one
const CAT = [{ name: 'Cotton', k: 'c' }, { name: 'Smoky', k: 's' }];
const KINDS = ['see', 'true', 'flirt', 'dirty']; // every floor asks in its own way: two photos that add up to one word, a true story with a hole in it, a cat with a line, and a riddle that only sounds dirty
const SEE = 'Say what you see.'; // the first floor starts with the photos alone, its clue comes one turn later
function ask([word, clue, quip, hear = [], more], no) { // a line of the bank. word: a + shows where the two photos meet. more: 1 for a second photo that would give the answer away, so it only comes with it, or where a close-up starts
  const answer = word.replace('+', ''), floor = Math.floor(no / 50), kind = KINDS[floor], name = `${floor + 1}${String(no % 50).padStart(2, '0')}`;
  return { answer, clue, quip, no, floor, kind, more, parts: word.split(/[+ ]/), pics: kind === 'see' || more === 1 ? [name + 'a', name + 'b'] : [name + 'a'], read: plain([kind === 'see' ? SEE : '', clue].flat().join(' ').replace('____', ' ')), goals: [answer, ...hear].map(g => plain(g).replace(/'/g, '').split(' ')) };
}
const QUIZ = new Map(BANK.flat().map((line, no) => { const q = ask(line, no); return [q.answer, q]; }));

/* ---------- the state of the night, all of it plain data ---------- */
// own: the powers each cat still has, ice: the frozen cat, again: its turn has just been skipped, bet: Double is on in this turn, hot: right answers in a row, was: the same before this question
const fresh = () => ({ v: 3, screen: 'lobby', step: '', room: 0, q: '', score: [0, 0], own: [[...ALL], [...ALL]], first: Math.random() < .5 ? 0 : 1, who: 0, turn: 0, order: [], open: 0, pics: 0, stuck: 0, ice: -1, again: false, bet: false, hot: [0, 0], was: [0, 0], winner: null, giver: 0, part: 0, act: 0, past: [], minutes: 1, gain: 0, note: '', tale: [], log: [], a: 0, b: 0 });
let S = fresh(), shown = [0, 0], kept = 0, busy = false, picking = null, page = -1, moved = 0; // shown: the hearts on the plates, which follow the score when the flying hearts land. kept: letters of a Peek that turn over once the power has been shown. page: of the introduction, while it is open. moved: when the buttons last changed
const Q = () => QUIZ.get(S.q), calm = () => app.dataset.motion === 'calm', lose = () => 1 - S.winner, topFloor = () => S.room >= TOP;
const resting = () => !!picking || page >= 0; // a sheet lies on the table: clocks and commands wait
function sheets() { $('#stage').inert = $('.bar').inert = resting(); $('#chooser').hidden = !picking; $('#tour').hidden = page < 0; }
const floorOf = r => Math.min(3, Math.floor(r / 5)), roomNo = r => r < NIGHT ? `Room ${(floorOf(r) + 1) * 100 + r % 5 + 1}` : 'The roof';
const worth = () => Math.max(1, Math.min(5, 6 - S.turn)); // five hearts on the first turn, one less every turn
const most = () => { const n = S.order.length; return n - (n < 7 ? 1 : 2); }; // the last letter or two never open by themselves
const hidden = () => most() - S.open; // letters that can still open
const poss = n => n + (n.endsWith('s') ? '’' : '’s'), cap = s => s[0].toUpperCase() + s.slice(1);
const actPic = i => `${ACTS[i].img}-${CAT[S.giver].k}`; // the right cat doing it
const body = () => PARTS[1 - S.giver], spot = () => body()[S.part]; // of the one who is being touched
const kind = (part, act) => part !== 1 || (act !== 3 && act !== 5); // no squeezing and no pressing on a throat
const sentence = past => { const g = CAT[S.giver].name, t = CAT[1 - S.giver].name, a = ACTS[S.act], p = spot(); return p.own ? `${g} ${past ? a.past : a.now} ${poss(t)} ${p.own}` : `${g} ${past ? a.past : a.now} ${t} wherever they like`; };
const nextLabel = () => S.room < NIGHT - 1 ? 'Next room' : S.room === NIGHT - 1 && S.score[0] === S.score[1] ? 'One more room' : 'Check out';

/* ---------- size: one stage, two shapes ---------- */
function fit() {
  const w = innerWidth, h = innerHeight, kw = Math.min(w / 1280, h / 720), kt = Math.min(w / 400, h / 780), tall = w < h * 1.05 || (kw < .79 && kt * .88 > kw); // the shape that keeps words readable
  const k = tall ? kt : kw, up = Math.max(0, h / k - (tall ? 780 : 720)), put = (n, v) => document.documentElement.style.setProperty(n, v);
  app.dataset.fit = tall ? 'tall' : 'wide'; put('--k', k); put('--up', up.toFixed(1) + 'px'); put('--grow', 1 + Math.min(.1, up / 2400)); // --up: height to spare above the stage
}
const underWord = () => { const w = $('#word'); $('.guess').style.setProperty('--uy', w.offsetTop + w.offsetHeight); };
addEventListener('resize', () => { fit(); underWord(); refit(); }); fit();

/* ---------- sound, all made on the spot ---------- */
const snd = { on: store.get('sound') !== 'off', ctx: null };
function audio() { if (!snd.on) return null; try { snd.ctx = snd.ctx || new (window.AudioContext || window.webkitAudioContext)(); if (snd.ctx.state === 'suspended') snd.ctx.resume(); return snd.ctx; } catch { return null; } }
function tone(f0, f1, t, { type = 'sine', g = .14, at = 0 } = {}) {
  const c = audio(); if (!c) return;
  const o = c.createOscillator(), v = c.createGain(), n = c.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(f0, n); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), n + t);
  v.gain.setValueAtTime(.0001, n); v.gain.exponentialRampToValueAtTime(g, n + .012); v.gain.exponentialRampToValueAtTime(.0001, n + t);
  o.connect(v).connect(c.destination); o.start(n); o.stop(n + t + .02);
}
const sfx = {
  tick: () => tone(1500, 900, .045, { type: 'triangle', g: .1 }),
  pop: () => tone(420, 980, .1, { g: .16 }),
  ding: () => { tone(1318, 1312, 1.1, { g: .16 }); tone(2637, 2620, .7, { g: .05 }); },
  thump: () => { tone(78, 44, .17, { g: .5 }); tone(66, 40, .2, { g: .36, at: .2 }); },
  slip: () => tone(260, 880, .3, { type: 'triangle', g: .15 }),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, .22, { type: 'triangle', g: .13, at: i * .09 })),
  down: () => [392, 330, 262].forEach((f, i) => tone(f, f * .97, .24, { type: 'triangle', g: .11, at: i * .13 })),
  mew(i) { // a tiny voice: a buzz through a moving mouth
    const c = audio(); if (!c) return;
    const o = c.createOscillator(), b = c.createBiquadFilter(), v = c.createGain(), n = c.currentTime, p = i ? 430 : 640;
    o.type = 'sawtooth'; o.frequency.setValueAtTime(p, n); o.frequency.linearRampToValueAtTime(p * 1.45, n + .12); o.frequency.linearRampToValueAtTime(p * .86, n + .4);
    b.type = 'bandpass'; b.Q.value = 2.6; b.frequency.setValueAtTime(900, n); b.frequency.linearRampToValueAtTime(2500, n + .14); b.frequency.linearRampToValueAtTime(1000, n + .4);
    v.gain.setValueAtTime(.0001, n); v.gain.exponentialRampToValueAtTime(.3, n + .05); v.gain.exponentialRampToValueAtTime(.0001, n + .42);
    o.connect(b).connect(v).connect(c.destination); o.start(n); o.stop(n + .45);
  },
};

/* ---------- the couple ---------- */
const cats = CAT.map(({ k, name }) => {
  const el = $('.cat.' + k);
  el.innerHTML = `<span class="hop"><img class="tail" src="${src(k + '-tail')}" alt=""><img class="body" src="${src(k + '-body-rest')}" alt=""><span class="hd"><img class="face" src="${src(k + '-head-calm')}" alt=""><img class="crown" src="${src('crown')}" alt=""></span><img class="flake" src="${src('flake')}" alt=""><img class="arms" alt="" hidden><img class="roll" src="${src(k + '-roll-shy')}" alt=""></span><span class="name">${name}</span>`;
  return { el, k, mood: 'calm', hop: $('.hop', el), body: $('.body', el), face: $('.face', el), arms: $('.arms', el), roll: $('.roll', el) };
});
$$('.cat img, #wheel img, .pics img, .mini').forEach(m => { m.decoding = 'sync'; });
function pose(i, mood, body = 'rest') { // body: rest, cheer, wave, cheeks, peek
  const c = cats[i], over = body === 'cheeks' || body === 'peek';
  c.mood = mood; c.face.src = src(`${c.k}-head-${mood}`); c.body.src = src(`${c.k}-body-${over ? 'up' : body}`);
  c.arms.hidden = !over; if (over) c.arms.src = src(`${c.k}-arms-${body}`);
  c.el.classList.remove('rolled', 'scared');
}
function rollUp(i, mood = 'shy', scared = false) { const c = cats[i]; c.mood = mood; c.roll.src = src(`${c.k}-roll-${mood}`); c.el.classList.add('rolled'); c.el.classList.toggle('scared', scared); }
function hop(i, high = 16, times = 1) {
  const k = calm() ? 0 : high;
  cats[i].hop.animate([{ transform: 'none' }, { transform: 'scale(1.07,.9)', offset: .2 }, { transform: `translateY(-${k}%) scale(.95,1.06)`, offset: .5 }, { transform: 'scale(1.06,.92)', offset: .82 }, { transform: 'none' }], { duration: 520, iterations: times, easing: 'ease-in-out' });
}
(function blink(i) {
  setTimeout(() => {
    const c = cats[i];
    if (['calm', 'happy'].includes(c.mood) && !c.el.classList.contains('rolled')) { const m = c.mood; c.face.src = src(c.k + '-head-shut'); setTimeout(() => { if (c.mood === m) c.face.src = src(`${c.k}-head-${m}`); }, 140); }
    blink(1 - i);
  }, 1300 + Math.random() * 1900);
})(0);

/* ---------- hearts in the air ---------- */
const fx = $('#fx'), BITS = ['heart', 'heart', 'heart-gold', 'heart-mint', 'spark'];
function bit(x, y, size, name) { const m = new Image(); m.src = src(name); m.alt = ''; m.style.cssText = `width:${size}px;margin:${-size / 2}px 0 0 ${-size / 2}px`; m.style.transform = `translate(${x}px,${y}px)`; fx.append(m); return m; }
const mid = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
function burst(x, y, n = 18, far = 260) {
  if (calm()) n = 3;
  for (let i = 0; i < n; i++) {
    const a = calm() ? 0 : Math.random() * 6.28, d = calm() ? 0 : far * (.35 + Math.random() * .75), m = bit(x + (calm() ? (i - 1) * 50 : 0), y, 22 + Math.random() * 30, BITS[i % BITS.length]);
    const X = x + (calm() ? (i - 1) * 50 : Math.cos(a) * d), Y = y + Math.sin(a) * d * .8, r = Math.random() * 90 - 45;
    m.animate(calm() ? [{ opacity: 0 }, { opacity: 1 }, { opacity: 0 }] : [{ transform: `translate(${x}px,${y}px) scale(.2)`, opacity: 1 }, { transform: `translate(${X}px,${Y - 40}px) scale(1.1) rotate(${r}deg)`, opacity: 1, offset: .55, easing: 'ease-in' }, { transform: `translate(${X}px,${Y + 110}px) scale(.7) rotate(${r * 1.6}deg)`, opacity: 0 }], { duration: 1100 + Math.random() * 700, easing: 'cubic-bezier(.1,.7,.3,1)', fill: 'forwards' }).onfinish = () => m.remove();
  }
}
function fly(from, to, n, land) {
  if (calm()) { land(); return; }
  const [x, y] = mid(from), [X, Y] = mid(to);
  for (let i = 0; i < n; i++) {
    const m = bit(x, y, 46, 'heart');
    m.animate([{ transform: `translate(${x}px,${y}px) scale(.3)` }, { transform: `translate(${(x + X) / 2 + (i - 1) * 40}px,${Math.min(y, Y) - 90}px) scale(1.4) rotate(-14deg)`, offset: .5 }, { transform: `translate(${X}px,${Y}px) scale(.7)` }], { duration: 800, delay: i * 150, easing: 'ease-in-out', fill: 'both' }).onfinish = () => { m.remove(); sfx.pop(); if (i === n - 1) land(); };
  }
}

/* ---------- drawing the state ---------- */
const called = i => CAT[i].name, plate = i => $$('.plate')[i];
const PROMPT = {
  lobby: on => on ? `Say <q>${half ? 'back to room' : 'check in'}</q>` : ear.mute ? 'Tap the buttons, or tap the mic to talk.' : ear.own || SR ? `${half ? 'Come in' : 'Check in'}, then just talk.<br>The mic stays on.` : 'Tap the buttons to play.',
  before: () => 'Ready? Here comes the question.',
  guess: on => on ? `Say the word${powers(S.who).length ? ', a power,' : ''} or <q>pass</q>` : 'No mic? Tap the pillows and type the word.',
  won: () => S.note,
  ready: on => on ? 'Say <q>spin</q>' : 'Tap the bed, or tap the mic and say <q>spin</q>',
  spin: () => '', verdict: on => powers(0).length + powers(1).length ? on ? 'Say <q>start</q>, or a power first' : 'Play a power first, or just start.' : on ? 'Say <q>start</q>' : 'Paws warm? Then start.',
  run: () => 'Say <q>pineapple</q> and it stops', done: on => on ? `Say <q>${nextLabel().toLowerCase()}</q>` : 'Cuddle break. Move on when you like.',
  bill: () => '',
};
const PLACE = { lobby: 'dusk', guess: 'wall', bed: 'room', minute: 'blush', bill: 'morning' };
function show(screen) { // screens that are away leave the page, so nothing old can stick to them
  for (const k in PLACE) for (const el of [$('#stage > .' + k), $('.' + PLACE[k])]) {
    clearTimeout(el.off);
    if (k === screen) { if (el.hidden) { el.hidden = false; void el.offsetWidth; } } else if (!el.hidden) el.off = setTimeout(() => { el.hidden = true; }, 600);
  }
}
function go(screen, step = '') { S.screen = screen; S.step = step; ear.n = ear.len; if (step !== 'won') earText(''); paint(); } // words said before a step do not count in it
function talk() { $('#say').innerHTML = PROMPT[S.step || S.screen](ear.on); }
function paint() {
  moved = performance.now(); show(S.screen); app.dataset.screen = S.screen; app.dataset.step = S.step; const live = S.step === 'guess';
  cats.forEach((c, i) => {
    c.el.classList.toggle('win', S.winner === i); c.el.classList.toggle('lose', S.winner !== null && S.winner !== i);
    c.el.classList.toggle('off', live && S.who !== i); c.el.classList.toggle('ice', live && S.ice === i); c.el.classList.toggle('king', S.screen === 'bill' && S.score[i] >= S.score[1 - i]);
    c.el.setAttribute('aria-label', called(i));
  });
  $('#keys').innerHTML = `<img src="${src('heart-gold')}" alt=""><b>${S.room < NIGHT ? `${S.room + 1} / ${NIGHT}` : 'Extra'}</b>`; $('#keys').setAttribute('aria-label', `Room ${S.room + 1} of ${NIGHT}`);
  paintPlates();
  if (S.screen === 'lobby') paintLobby();
  if (S.screen === 'guess') paintGuess();
  if (S.screen === 'bed') paintBed();
  if (S.screen === 'minute') paintMinute();
  if (S.screen === 'bill') paintBill();
  talk(); if (S.screen !== 'lobby') store.set('game', S.screen === 'bill' ? '' : JSON.stringify(S));
}
function hanger(i, k) { const p = POWERS[k], say = f => f(called(i), called(1 - i)); return `<button class="power" data-i="${i}" data-k="${k}"><img src="${src('tag-' + k)}" alt=""><span><b>${p.name}</b><i>${say(p.does)}</i><i class="brief">${say(p.brief || p.does)}</i></span></button>`; }
const flames = n => Array.from({ length: STREAK }, (_, k) => `<img src="${src(k < n ? 'flame' : 'flame-off')}" alt="">`).join('');
function paintPlates() { // whoever has the turn holds up the powers that can be played now
  $$('.plate').forEach((p, i) => {
    const own = S.step === 'guess' ? powers(i) : []; p.classList.toggle('off', S.step === 'guess' && S.who !== i); p.classList.toggle('open', own.length > 0);
    p.innerHTML = `<div class="who">${called(i)}</div>${S.hot[i] ? `<div class="heat" role="img" aria-label="${S.hot[i]} in a row">${flames(S.hot[i])}</div>` : ''}<div class="pts"><img src="${src('heart')}" alt="Hearts"><span>${shown[i]}</span></div>${own.length ? `<div class="hand has${own.length}">${own.map(k => hanger(i, k)).join('')}</div>` : ''}`;
  });
}
function paintLobby() { half = left(); $('#doorTxt').textContent = half ? `Back to ${roomNo(half.room).toLowerCase()}` : 'Check in'; $('#fresh').hidden = !half; }
let shots = { q: '', list: [] }; // the photos of this question, on their way since it was dealt
function photo(name) { // it is asked for twice more before it counts as lost
  const m = new Image(); let tries = 0; m.born = performance.now(); m.alt = 'A photo'; m.decoding = 'sync'; m.draggable = false; m.state = '';
  m.here = new Promise(done => { m.onload = () => { m.state = 'in'; done(); }; m.onerror = () => { if (++tries < 3) return setTimeout(() => { m.src = `img/q/${name}.webp?${tries}`; }, 600 * tries); m.state = 'lost'; m.alt = 'This photo got lost'; done(); if (S.screen === 'guess') paintGuess(); }; });
  m.src = `img/q/${name}.webp`; return m;
}
function shoot(q) { if (shots.q !== q.answer) shots = { q: q.answer, list: q.pics.map(photo) }; return shots.list; }
const late = () => shoot(Q()).some(m => !m.state && performance.now() - m.born < TIME.photo * 2000); // a photo is still missing, and there is hope
const hole = (text, word) => text.replace(/(\S*)____(\S*)/, (_, a, b) => `<span>${a}<u${word ? '' : ' class="gap"'}>${word || '<i class="sr">blank</i>'}</u>${b}</span>`); // the missing word, which never breaks away from its full stop
function squeeze(el) { // the largest letters that fit into the box
  const box = el.firstElementChild; if (!box || !el.clientHeight) return; let n = 1; do el.style.setProperty('--size', n); while ((box.offsetHeight > el.clientHeight || box.scrollWidth > el.clientWidth) && (n -= .03) > .5);
}
const refit = () => $$('#clue, .ln').forEach(squeeze); document.fonts?.addEventListener?.('loadingdone', refit);
function paintGuess() {
  const q = Q(), won = S.step === 'won', live = S.step === 'guess', word = $('#word'), hints = $('#hints'), key = S.room + '-' + q.no, text = q.answer.replace(/ /g, '');
  if (word.dataset.key !== key) { // a new question is built once, after that only what is new moves
    const parts = q.answer.split(' '); word.dataset.key = key; word.style.cssText = `--all:${text.length};--words:${parts.length};--long:${Math.max(...parts.map(w => w.length))}`;
    word.innerHTML = parts.map(w => `<span>${[...w].map((_, i) => `<b style="--n:${i}"></b>`).join('')}</span>`).join('');
    $('.hole').dataset.kind = q.kind; $('#clue').textContent = $('#clue').now = ''; hints.innerHTML = q.kind === 'dirty' ? q.clue.map(() => `<p class="ln"><img src="${src('heart')}" alt="A line, still closed"></p>`).join('') : q.kind === 'see' ? '<b class="add">+</b>' : '';
    const frames = shoot(q).map((m, i) => { const f = document.createElement('div'); f.className = 'ph'; f.append(document.createElement('i')); if (q.more === 1 && i) return f; f.firstChild.append(m); hints.append(f); return f; }); if (q.more === 1) frames[0].firstChild.append(shoot(q)[1]);
    if (q.kind === 'dirty') { const [x, y, z] = q.more; frames[0].style.cssText = `--x:${x}%;--y:${y}%;--z1:${z};--z2:${(z ** .55).toFixed(2)};--z3:${(z ** .25).toFixed(2)}`; }
  }
  const far = won ? 3 : S.pics, lost = shoot(q).some(m => m.state === 'lost'); hints.dataset.far = far; // far: how many hints have followed the first one
  $$('.ph', hints).forEach(f => f.classList.toggle('lost', $('img', f).state === 'lost'));
  if (q.kind === 'dirty') $$('.ln', hints).forEach((l, i) => { if (far >= i && !l.classList.contains('on')) { l.innerHTML = `<span>${q.clue[i]}</span>`; l.classList.add('on'); squeeze(l); } });
  else { const html = `<span>${q.kind === 'see' ? far || lost ? q.clue : SEE : hole(q.clue, won && q.answer)}</span>`, c = $('#clue'); if (c.now !== html) { const old = c.textContent; c.innerHTML = c.now = html; squeeze(c); if (old && !won) c.animate([{ opacity: 0 }, { opacity: 1 }], 400); } }
  const open = new Set(won ? S.order : S.order.slice(0, Math.max(0, S.open - kept))), tiles = $$('b', word);
  tiles.forEach((b, i) => { if (open.has(i) && !b.classList.contains('on')) { b.textContent = text[i].toUpperCase(); b.classList.add('on'); b.classList.remove('my'); } });
  const at = [key, S.turn, S.step].join(); if (at !== spelt) { spelt = at; $('#type').value = ''; } spell();
  word.setAttribute('aria-label', won ? q.answer : `${q.answer.split(' ').map(w => w.length).join(' and ')} letters: ${tiles.map(b => b.classList.contains('on') ? b.textContent : 'blank').join(' ')}`);
  $('#roomNo').textContent = roomNo(S.room);
  const x = times(S.winner ?? S.who); $('#worth').innerHTML = [1, 2, 3, 4, 5].map(i => `<span class="${i > worth() ? 'off' : ''}"><i></i></span>`).join('') + (x > 1 ? `<em>×${x}</em>` : ''); $('#worth').classList.toggle('gold', S.bet); $('#worth').setAttribute('aria-label', `Worth ${worth()} hearts${x > 1 ? ', times ' + x : ''}`);
  $('#flag').classList.toggle('s', S.who === 1); $('#flagTxt').textContent = S.again ? `${called(S.who)} again!` : `${poss(called(S.who))} turn`;
  $('#plus').textContent = won && S.winner !== null ? '+' + S.gain : ''; $('#plus').classList.toggle('s', S.winner === 1);
  $('#ask').innerHTML = live ? '<button class="pill cream" data-do="pass">Pass</button>' : '';
  $('#toBed').textContent = S.winner === null ? nextLabel() : 'To the bed'; $('#flip').hidden = S.winner === null; if (S.winner !== null) $('#flip').textContent = `Not right? Give it to ${called(lose())}`; underWord();
}
// Typing is there for when the mic cannot hear, and nothing on the screen says so: any letter key starts it, and so does a tap on the pillows.
let spelt = ''; // the turn the typed letters belong to
function spell(how = 0) { // they land on the pillows that are still closed: the whole word, or only the letters that are missing. 0: just draw them, 1: judge a full word, 2: judge what is there, 3: nothing more is typed, so a shorter right word counts too
  if (S.step !== 'guess') return; const q = Q(), all = q.answer.replace(/ /g, ''), tiles = $$('#word b'), shut = [...tiles.keys()].filter(i => !tiles[i].classList.contains('on')), t = plain($('#type').value).replace(/[^a-z]/g, '');
  const spots = t[0] === all[0] ? [...tiles.keys()] : shut, full = t.length >= spots.length, right = [all, shut.map(i => all[i]).join('')].includes(t) || (how > 1 || full) && q.goals.some(g => g.join('') === t), over = [1, 2].includes(how) && t && !right && (how > 1 || full);
  shut.forEach(i => { const c = !over && t[spots.indexOf(i)] || ''; tiles[i].textContent = c.toUpperCase(); tiles[i].classList.toggle('my', !!c); });
  if (how && right && !resting()) return award(S.who); if (!over) return;
  $('#type').value = ''; sfx.down(); earText(`“${t}”? Not this time.`); if (!calm()) $('#word').animate([0, -9, 8, -6, 4, 0].map(x => ({ transform: `translateX(${x}px)` })), 380);
}
const HIDE = ['is hiding. It will not help.', 'has turned into a burrito.', 'is thinking about a new life abroad.', 'says it was a lucky guess.', 'is suddenly very ticklish.', 'would like to speak to a lawyer.', 'forgot how to breathe.'];
function paintBed() {
  if (S.winner === null) return;
  $('#bedTitle').textContent = `${called(S.winner)} gets to touch ${called(lose())}`; $('#bedSub').textContent = `${called(lose())} ${HIDE[S.room % HIDE.length]}`;
  const dress = (el, n) => { if (el.getAttribute('src') !== src(n)) el.src = src(n); }; dress($('#outer'), S.giver ? 'bed-outer' : 'bed-outer-s'); dress($('#inner'), 'bed-inner-' + CAT[S.giver].k); $('#outer').alt = `Outer ring, ${poss(called(1 - S.giver))} body: ${body().map(p => p.name).join(', ')}`;
  $('#outer').style.transform = `rotate(${S.a}deg)`; $('#inner').style.transform = `rotate(${S.b}deg)`;
  $('#vAct').src = src(actPic(S.act)); $('#vPart').src = src(spot().img); $('#vLine').textContent = sentence(); $('#vLine').classList.toggle('long', sentence().length > 29);
  $('#vMins').textContent = S.minutes > 1 ? 'two whole minutes' : 'for one minute'; $('#start').textContent = S.minutes > 1 ? 'Start two minutes' : 'Start the minute';
  const sides = [S.winner, lose()].filter(i => powers(i).length); $('.bed').classList.toggle('bare', !sides.length);
  $('#powers').innerHTML = sides.map(i => `<div><p>${called(i)} can</p>${powers(i).map(k => hanger(i, k)).join('')}</div>`).join('');
}
function paintMinute() { $('#mLine').textContent = S.step === 'done' ? S.note : sentence(); $('#mAct').src = src(actPic(S.act)); $('#mPart').src = src(spot().img); $('#next').textContent = nextLabel(); }
function paintBill() {
  const [a, b] = S.score, w = a === b ? null : a > b ? 0 : 1, rest = [...QUIZ.keys()].filter(id => !seen.ids.includes(id)).length;
  $('#billTitle').textContent = w === null ? 'A perfect tie' : `${called(w)} wins the night`;
  $('#billSub').textContent = w === null ? 'You owe each other one wish before sunrise.' : `${called(1 - w)} owes ${called(w)} one wish before sunrise.`;
  $('#lines').innerHTML = S.log.map(l => `<li><img src="${src(l.img)}" alt=""><b>${l.no} ${cap(l.answer)}</b><i>${l.who === null ? '' : `${l.hearts}<img src="${src('heart')}" alt="hearts for ${called(l.who)}"><img src="${src(CAT[l.who].k + '-head-happy')}" alt="" style="width:36px">`}</i><span>${l.text}</span></li>`).join('');
  $('#sum').innerHTML = CAT.map((c, i) => `<div><span>${c.name}</span><span>${S.score[i]} hearts</span></div>`).join('') + (rest ? `<p>${rest} new questions are still waiting.</p>` : '');
}

/* ---------- moving between places ---------- */
async function wipe(turn) {
  if (busy) return; busy = true;
  const w = $('#wipe'), [l, r] = $$('img', w);
  if (calm()) { turn(); await wait(350); busy = false; return; }
  w.hidden = false;
  const o = { duration: 620, easing: 'cubic-bezier(.6,0,.3,1)', fill: 'both' };
  l.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], o); r.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(-1)' }], o);
  await wait(660); turn(); await wait(260);
  l.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], o); r.animate([{ transform: 'scaleX(-1)' }, { transform: 'scaleX(0)' }], o);
  await wait(640); w.hidden = true; busy = false;
}
async function ride(text, turn, more = '') { // the bellhop's cart takes the couple to the next door
  if (busy) return; busy = true;
  const box = $('#ride'), t = calm() ? 1300 : 2300; $('#rideTxt').textContent = text; $('#rideMore').textContent = more; box.hidden = false;
  box.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220 });
  if (!calm()) {
    $('.cart', box).animate([{ transform: 'translateX(-190%) rotate(-3deg)' }, { transform: 'translateX(-56%) rotate(1deg)', offset: .3 }, { transform: 'translateX(-44%) rotate(-1deg)', offset: .72 }, { transform: 'translateX(110%) rotate(3deg)' }], { duration: t, easing: 'ease-in-out', fill: 'both' });
    $('.hall', box).animate([{ transform: 'translateX(12%)' }, { transform: 'translateX(-22%)' }], { duration: t, easing: 'ease-in-out', fill: 'both' });
    [0, 400, 800, 1200, 1600].forEach(ms => setTimeout(sfx.tick, ms));
  } else $('.cart', box).style.transform = 'translateX(-50%)';
  await wait(t * .6); turn(); await wait(t * .32);
  await box.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, fill: 'forwards' }).finished.catch(() => {});
  box.getAnimations().forEach(a => a.cancel()); box.hidden = true; busy = false;
}

/* ---------- questions that have been played ---------- */
// The list lives on this device, and also in the artifact's own storage where the page is offered it: private to the person, the same on every device.
const seen = { ids: (store.read('played') || []).filter(id => typeof id === 'string'), doc: null, busy: false, again: false };
function remember(id) { seen.ids = [...seen.ids.filter(x => x !== id), id]; store.set('played', JSON.stringify(seen.ids)); keepSeen(); }
async function keepSeen() { // one write at a time, and none before the stored list has been read
  if (!seen.doc) return; if (seen.busy) { seen.again = true; return; }
  seen.busy = true; seen.again = false; try { await seen.doc.set({ ids: seen.ids }); } catch { /* the list on this device still works */ }
  seen.busy = false; if (seen.again) keepSeen();
}
async function recall() { // asked once, when somebody checks in
  if (seen.asked) return; seen.asked = true;
  try {
    const [db, user] = await Promise.all([window.claude?.use?.('db'), window.claude?.use?.('user')]), id = db && await user?.id?.(); if (!id) return;
    const doc = db.doc(`data/users/${id}/played`); let off = null;
    off = doc.onSnapshot(snap => {
      if (snap.metadata.fromCache || seen.doc) return; seen.doc = doc; setTimeout(() => off?.(), 0);
      const stored = snap.exists ? snap.data().ids : [], old = Array.isArray(stored) ? stored.filter(x => typeof x === 'string') : [], extra = seen.ids.some(x => !old.includes(x));
      seen.ids = [...old.filter(x => !seen.ids.includes(x)), ...seen.ids]; store.set('played', JSON.stringify(seen.ids)); if (extra) keepSeen();
      if (S.step === 'before' && old.includes(S.q)) { deal(); paint(); } // the next question was played on another device
    }, () => {});
  } catch { /* no storage in this view */ }
}
function draw() { // a question nobody has seen; once a floor is used up, the ones played longest ago come back
  const all = f => [...QUIZ.values()].filter(q => q.floor === f).map(q => q.answer), rest = f => all(f).filter(id => !seen.ids.includes(id)), f = S.room < NIGHT ? floorOf(S.room) : [3, 2, 1, 0].sort((a, b) => rest(b).length - rest(a).length)[0], list = rest(f);
  if (list.length) return any(list);
  return any(seen.ids.filter(id => QUIZ.get(id)?.floor === f && !S.log.some(l => l.answer === id)).slice(0, 10)) || any(all(f));
}
function deal() { // picks the question and the order in which its letters open: first letters of the words, or of what the two photos show, then the rest
  S.q = draw(); const q = Q(), starts = [], others = []; let n = 0; for (const w of q.parts) { [...w].forEach((_, i) => (i ? others : starts).push(n + i)); n += w.length; }
  S.order = [starts[0], ...shuffle(starts.slice(1)), ...shuffle(others)]; shoot(q);
}

/* ---------- a round ---------- */
const FLOORS = ['First floor: say what you see', 'Second floor: crazy but true', 'Third floor: cats that flirt', 'Top floor: dirty minds'];
const sign = r => r === NIGHT ? 'A tie! One more, on the roof' : r === NIGHT - 1 ? 'Last room!' : r % 5 === 0 ? FLOORS[r / 5] : roomNo(r);
const refill = r => !r || r % 5 ? '' : r === NIGHT ? 'Freeze and Peek are back' : (r === TOP ? 'Hearts count twice. ' : '') + 'Double, Freeze and Peek are back'; // on the roof nobody is behind
const almost = () => { const i = S.hot.indexOf(STREAK - 1); return i < 0 ? '' : `${called(i)} is one away from ${STREAK} in a row!`; };
let half = null; // a night that was left half way
const good = s => s?.v === 3 && ['guess', 'bed', 'minute'].includes(s.screen); // a night that can be picked up. Its question may be gone since the bank was written anew, see restore()
function left() { const s = store.read('game'); return good(s) ? s : null; }
function enter() { // back into the night that was left, or a new one
  if (S.screen !== 'lobby' || busy) return; if (!half) return newNight();
  const s = half; sfx.ding(); recall(); ride(roomNo(s.room), () => restore(s)).then(reward);
}
function newNight() { if (toured) checkIn(); else if (S.screen === 'lobby') tour(true); } // the introduction comes before the first night of every visit
function checkIn() { if (S.screen !== 'lobby' || busy) return; sfx.ding(); recall(); const night = fresh(); ride(sign(0), () => { S = night; shown = [0, 0]; openRoom(); }); }
function openRoom() {
  if (refill(S.room)) S.own = S.own.map(own => ALL.filter(k => ASK.includes(k) || own.includes(k)));
  Object.assign(S, { who: S.first, turn: 0, open: 0, pics: 0, stuck: 0, ice: -1, again: false, bet: false, winner: null, minutes: 1, gain: 0, note: '', tale: [] }); deal();
  pose(0, 'calm'); pose(1, 'happy'); shown = [...S.score]; $('.window').classList.remove('open'); go('guess', 'before'); curtain();
}
async function curtain() { const room = S.room; while (busy) await wait(50); await Promise.all([wait(calm() ? 250 : 600), Promise.race([Promise.all(shoot(Q()).map(m => m.here)), wait(TIME.photo * 1000)])]); if (S.room === room) lift(); } // shut for a breath and until the photos are there, then it opens by itself
function lift() {
  if (S.step !== 'before' || busy || resting()) return;
  remember(S.q); S.turn = 1; S.open = 1; S.who = S.first; $('.window').classList.add('open'); sfx.slip(); go('guess', 'guess'); if (ear.on) earText('Listening.'); faces(); startTurn(TIME.read);
}
function faces() { // the one whose turn it is looks, the other one waits
  const t = S.turn, r = S.room; pose(S.who, 'look'); pose(1 - S.who, S.ice < 0 ? 'shut' : 'shock'); hop(S.who, 9);
  setTimeout(() => { if (S.step === 'guess' && S.turn === t && S.room === r) pose(S.who, S.who ? 'happy' : 'calm'); }, 1700);
}
let run = null, ticking = 0;
function startTurn(hold = .5) { clearInterval(ticking); run = { left: TIME.turn, hold, at: performance.now(), seen: TIME.turn }; $('#left').textContent = TIME.turn; $('#flag').classList.remove('hot', 'out'); $('#flag').animate([{ scale: .5, opacity: 0 }, { scale: 1.08, opacity: 1, offset: .7 }, { scale: 1 }], { duration: 380, easing: 'ease-out' }); ticking = setInterval(beat, 100); }
function stopTurn() { clearInterval(ticking); run = null; $('#flag').classList.remove('hot', 'out'); }
function beat() { // counts only time in which somebody could really answer
  if (S.step !== 'guess' || !run) return stopTurn();
  const now = performance.now(), dt = Math.min(.25, (now - run.at) / 1000); run.at = now;
  if (document.hidden || ear.asking || resting() || late()) return;
  if (run.hold > 0) { run.hold -= dt; return; }
  run.left -= dt; const n = Math.max(0, Math.ceil(run.left));
  if (n !== run.seen) { run.seen = n; $('#left').textContent = n; $('#flag').classList.toggle('hot', n > 0 && n <= 5); if (n > 0 && n <= 5) sfx.thump(); if (!n) { $('#flag').classList.add('out'); $('#flagTxt').textContent = 'Time!'; sfx.down(); } }
  if (run.left <= -(ear.on && now - ear.last < 1200 ? TIME.talk : TIME.late)) nextTurn();
}
function pass() { if (S.step === 'guess' && !resting()) { sfx.slip(); nextTurn(); } }
function nextTurn() {
  const all = !hidden(); if (all && ++S.stuck > 1) return nobody();
  const skip = S.ice === 1 - S.who && !S.again, lost = S.bet; if (!skip) { S.who = 1 - S.who; S.ice = -1; } S.again = skip; S.bet = false; // a frozen cat misses one turn
  ear.n = ear.len; ear.open = performance.now() + TIME.over * 1000; S.turn++; S.open = Math.min(most(), S.open + (S.turn > 4 ? 2 : 1)); S.pics = Math.min(3, S.pics + 1); sfx.pop(); paint(); faces(); startTurn();
  earText(skip ? `${called(S.ice)} is frozen, so ${called(S.who)} goes again.` : all ? 'No more letters. Last chance!' : lost ? 'The Double is gone.' : S.turn === 2 && S.room < 2 ? 'One more letter, one heart less.' : '');
}
const times = i => (topFloor() ? 2 : 1) * (S.bet && i === S.who ? 2 : 1), prize = i => worth() * times(i);
function heat(i) { S.hot = [0, 0]; S.hot[i] = Math.min(STREAK, S.was[i] + 1); } // only a right answer of the other cat puts the flames out
function award(i) {
  if (S.step !== 'guess') return;
  stopTurn(); S.winner = S.giver = i; S.gain = prize(i); S.score[i] += S.gain; S.first = 1 - i; S.was = [...S.hot]; heat(i); S.note = `<b>${called(i)}${S.hot[i] < STREAK ? ' got it!' : `: ${STREAK} in a row!`}</b> ${Q().quip}`;
  go('guess', 'won'); if (!calm()) $$('.heat img', plate(i))[S.hot[i] - 1].animate([{ transform: 'scale(0) rotate(-50deg)' }, { transform: 'scale(1.7) rotate(12deg)', offset: .55 }, { transform: 'none' }], { duration: 560, easing: 'ease-out' }); sfx.win(); sfx.mew(i); pose(i, 'joy', 'cheer'); hop(i, 16, 2); pose(1 - i, 'shock');
  setTimeout(() => { if (S.step === 'won' && S.winner === i) pose(1 - i, 'shy', 'cheeks'); }, 1100);
  burst(...mid($('.hole')), 16); fly($('#worth'), plate(i), Math.min(5, worth()), landed);
}
function landed() { shown = [...S.score]; paintPlates(); if (S.winner !== null) plate(S.winner).animate([{ transform: 'none' }, { transform: 'scale(1.08) rotate(-1.5deg)' }, { transform: 'none' }], { duration: 380 }); }
function flip() { // the answer was not what had been said
  if (S.step !== 'won' || S.winner === null || busy) return; const was = S.winner, i = 1 - was;
  S.score[was] -= S.gain; S.winner = S.giver = i; S.gain = prize(i); S.score[i] += S.gain; S.first = was; heat(i); S.note = `<b>Then ${called(i)} takes it!</b> ${Q().quip}`;
  shown = [...S.score]; sfx.slip(); paint(); pose(i, 'joy', 'cheer'); hop(i); pose(was, 'tear');
}
function nobody() {
  stopTurn(); S.winner = null; S.gain = 0; S.bet = false; S.first = 1 - S.first; S.note = `<b>Nobody?</b> ${Q().quip}`; log('Nobody got it', 'heart-empty', null); pose(0, 'tear'); pose(1, 'dizzy'); sfx.down(); go('guess', 'won');
}
function log(text, img, who) { S.log.push({ no: S.room < NIGHT ? roomNo(S.room).slice(5) : 'Roof', answer: S.q, text: [text, ...S.tale, ...(S.bet && who === S.who ? ['Double by ' + called(who)] : [])].join('. '), img, who, hearts: who === null ? 0 : S.gain }); }
function toBed() {
  if (S.step !== 'won' || busy) return;
  if (S.winner === null) return leave();
  shown = [...S.score]; wipe(() => { S.note = ''; $('#hub').src = src('hub-sleep'); $('#beam').className = ''; ding('back'); go('bed', 'ready'); pose(S.winner, 'smug'); rollUp(lose(), 'shy'); }).then(reward);
}
function reward() { // three in a row: before the wheel is spun, the winner takes two used powers back
  const W = S.winner; if (S.step !== 'ready' || S.hot[W] < STREAK) return;
  const last = nextLabel() === 'Check out', live = { win: true, lose: !last, turn: !last && S.room % 5 < 4 }; // only what can still be played: there is no spin after the last one, and the next floor brings the question powers back anyway
  const gone = ALL.filter(k => !S.own[W].includes(k) && live[POWERS[k].when]), title = `${STREAK} in a row!`;
  const take = list => { S.own[W] = ALL.filter(k => S.own[W].includes(k) || list.includes(k)); S.hot = [0, 0]; paint(); sfx.win(); hop(W, 16, 2); holdUp(W, list.map(k => 'tag-' + k), title, `${list.map(k => POWERS[k].name).join(' and ')} ${list.length > 1 ? 'are' : 'is'} back.`, 3); };
  if (gone.length && gone.length <= BACK) return take(gone); // nothing to choose
  [0, 170, 340].forEach(ms => setTimeout(sfx.pop, ms));
  if (gone.length) choose(`${called(W)}, ${title}`, gone.map(k => ({ n: k, name: POWERS[k].name, img: 'tag-' + k })), take, false, true); else holdUp(W, Array(STREAK).fill('flame'), title, 'Nothing to take back yet, so the flames stay on.', 3);
}
function leave() {
  if (busy) return; if (nextLabel() === 'Check out') return wipe(checkOut);
  const r = S.room + 1; ride(sign(r), () => { S.room = r; openRoom(); }, refill(r) || almost());
}

/* ---------- the spin ---------- */
function ding(m) { $('#ding').src = src('ding-' + m); $('#wings').style.opacity = m === 'back' ? 1 : 0; }
function shout(t) { const s = $('#shout'); s.textContent = t; s.classList.remove('on'); void s.offsetWidth; if (t) s.classList.add('on'); }
const turnOf = el => { const m = new DOMMatrix(getComputedStyle(el).transform); return Math.atan2(m.b, m.a) * 180 / Math.PI; };
async function spin() {
  if (S.step !== 'ready' || busy || resting()) return; busy = true; $('#flash').getAnimations().forEach(a => a.finish());
  const quiet = calm(), W = S.winner, L = lose(), outer = $('#outer'), inner = $('#inner'), cam = $('#cam'), tall = app.dataset.fit === 'tall';
  const other = (n, at, ok = () => true) => any([...Array(n).keys()].filter(i => ok(i) && !S.past.some(p => p[at] === i))); // not the same as in the last two rooms
  S.part = other(10, 0); S.act = other(8, 1, a => kind(S.part, a)); S.past = [...S.past, [S.part, S.act]].slice(-2); S.giver = W; S.minutes = 1;
  const mod = (v, n) => ((v % n) + n) % n, a0 = S.a, b0 = S.b;
  const A = a0 + 360 * (quiet ? 1 : 6) + mod(-S.part * 36 - a0, 360), B = b0 - 360 * (quiet ? 1 : 8) - mod(b0 + S.act * 45, 360);
  const T = { stop: 5400, slip: 6500, land: 6950, lock: 9200, back: 10700, end: 11900 }, near = A - 36 * .57;
  go('bed', 'spin'); shout(''); $('#beam').className = ''; $('#hub').src = src('hub-dizzy'); pose(W, 'love', 'cheeks'); rollUp(L, 'look', true); sfx.ding();
  const o1 = outer.animate([{ transform: `rotate(${a0}deg)`, easing: 'cubic-bezier(.14,.66,.12,1)' }, { transform: `rotate(${near}deg)`, offset: T.stop / T.lock, easing: 'ease-in-out' }, { transform: `rotate(${near - 1.6}deg)`, offset: (T.stop + 500) / T.lock, easing: 'ease-in-out' }, { transform: `rotate(${near + .6}deg)`, offset: T.slip / T.lock, easing: 'cubic-bezier(.5,0,.4,1.5)' }, { transform: `rotate(${A}deg)`, offset: T.land / T.lock }, { transform: `rotate(${A}deg)` }], { duration: T.lock, fill: 'forwards' });
  const o2 = inner.animate([{ transform: `rotate(${b0}deg)` }, { transform: `rotate(${B}deg)` }], { duration: T.lock, easing: 'cubic-bezier(.16,.6,.2,1)', fill: 'forwards' });
  const to = tall ? ['translate(0,20px) scale(1)', 'translate(0,70px) scale(1.62)'] : ['translate(272px,0) scale(1)', 'translate(272px,70px) scale(1.72)'];
  const o3 = quiet ? null : cam.animate([{ transform: 'none', easing: 'ease-in-out' }, { transform: to[0], offset: 1000 / T.end, easing: 'linear' }, { transform: to[0], offset: 2600 / T.end, easing: 'cubic-bezier(.4,0,.2,1)' }, { transform: to[1], offset: 5300 / T.end }, { transform: to[1], offset: T.back / T.end, easing: 'cubic-bezier(.4,0,.2,1)' }, { transform: 'none' }], { duration: T.end, fill: 'forwards' });
  // a click for every seam that passes under the heart
  let run = true, seen = null;
  (function click() { if (!run) return; const s = Math.floor(mod(turnOf(outer) + 18, 360) / 36); if (s !== seen) { if (seen !== null) { sfx.tick(); $('#pointer').animate([{ transform: 'rotate(0)' }, { transform: 'rotate(-13deg)' }, { transform: 'rotate(0)' }], 130); } seen = s; } requestAnimationFrame(click); })();
  const beats = [3300, 4100, 4800, 5450, 5900, 6300].map(t => setTimeout(sfx.thump, t));
  await wait(T.stop); $('#hub').src = src('hub-wow'); ding('hide'); shout(body()[mod(S.part + 1, 10)].name + '?'); pose(W, 'look', 'cheeks');
  await wait(T.slip - T.stop); sfx.slip();
  await wait(T.land - T.slip); shout(spot().name + '!'); $('#beam').className = 'one'; sfx.win(); ding('cheer'); $('#hub').src = src('hub-love'); pose(W, 'smug', 'cheer'); hop(W); pose(L, 'shock', 'cheeks'); hop(L, 10); burst(...mid($('#pointer')), 14, 220);
  await wait(T.lock - T.land); run = false; shout(ACTS[S.act].name + '!'); $('#beam').className = 'one two'; sfx.ding(); sfx.mew(L); pose(L, 'shy', 'peek'); burst(...mid($('#pointer')), 22, 320);
  await wait(T.end - T.lock);
  beats.forEach(clearTimeout); shout(''); S.a = mod(A, 360); S.b = mod(B, 360); busy = false; ding('back'); $('#hub').src = src('hub-joy');
  go('bed', 'verdict'); [o1, o2, o3].forEach(o => o && o.cancel()); pose(W, 'smug', 'wave'); pose(L, 'shy', 'cheeks');
  pickSpot();
}
const spots = ok => body().map((p, n) => ({ ...p, n })).filter(p => p.own && ok(p.n)), touches = ok => ACTS.map((a, n) => ({ ...a, n, img: actPic(n) })).filter(a => ok(a.n));
function pickSpot() { if (!spot().own) choose(`${called(S.winner)}, pick a spot`, spots(p => kind(p, S.act)), p => { S.part = p; paint(); }); }

/* ---------- the powers ---------- */
function can(i, k) { // only at its own moment, and only if it would change something
  if (!S.own[i].includes(k)) return false;
  if (S.step === 'guess') return S.who === i && (k === 'double' ? !S.bet && S.score[i] < S.score[1 - i] : k === 'freeze' ? S.ice < 0 && !S.stuck : k === 'peek' && hidden() > 0); // stuck: this is the last turn, so there is none left to miss
  return S.step === 'verdict' && !ASK.includes(k) && (i === S.winner) === (POWERS[k].when === 'win');
}
function powers(i) { return ALL.filter(k => can(i, k)); }
function use(i, k) {
  if (!can(i, k) || busy || resting()) return false;
  const o = 1 - i, play = () => { S.own[i] = S.own[i].filter(x => x !== k); sfx.win(); hop(i); flash(k, i); };
  if (k === 'pick') {
    choose(`${called(i)}, where?`, spots(() => true), p => choose('And how?', touches(a => kind(p, a)), a => { play(); S.part = p; S.act = a; pose(i, 'love', 'cheeks'); paint(); cheer(); }, true), true);
    return true;
  }
  play();
  if (k === 'double') { S.bet = true; pose(i, 'smug', 'cheer'); }
  if (k === 'freeze') { S.ice = o; S.tale.push(`Freeze by ${called(i)}`); pose(o, 'shock'); }
  if (k === 'peek') { kept = Math.min(2, hidden()); S.open += kept; pose(i, 'look'); setTimeout(() => { if (kept) { kept = 0; sfx.pop(); if (S.screen === 'guess') paintGuess(); } }, TIME.show * 950); }
  if (k === 'late') { S.minutes = 2; pose(i, 'tease', 'cheer'); }
  if (k === 'swap') { S.giver = 1 - S.giver; S.tale.push(`Swap by ${called(i)}`); pose(i, 'smug', 'cheer'); pose(o, 'shock'); }
  if (run) run.hold = Math.max(run.hold, TIME.show); // the clock waits while the power is shown
  paint(); cheer();
  if (k === 'swap') $('#wheel').animate(calm() ? [{ opacity: .2 }, { opacity: 1 }] : [{ transform: 'scaleX(0) rotate(-4deg)' }, { transform: 'scaleX(1.05) rotate(1deg)', offset: .7 }, { transform: 'none' }], { duration: 620, easing: 'ease-out' }); // the wheel turns over: now it is the other body
  return true;
}
function cheer() { setTimeout(() => { if (S.step !== 'verdict') return; const box = $('.verdict'); box.animate([{ transform: 'none' }, { transform: calm() ? 'scale(1.02)' : 'scale(1.05) rotate(-1.5deg)' }, { transform: 'none' }], { duration: 420 }); burst(...mid(box), 12); }, TIME.show * 950); }
function flash(k, i) { const p = POWERS[k]; holdUp(i, ['tag-' + k], p.name + '!', p.told(called(i), called(1 - i))); }
function holdUp(i, pics, title, text, secs = TIME.show) { // for both to see
  const f = $('#flash'); f.getAnimations().forEach(a => a.cancel()); f.className = 'flash n' + pics.length; f.hidden = false;
  f.innerHTML = `<div>${pics.map(n => `<img src="${src(n)}" alt="">`).join('')}</div><p><b>${called(i)}: ${title}</b>${text}</p>`;
  f.animate(calm() ? [{ opacity: 0 }, { opacity: 1, offset: .12 }, { opacity: 1, offset: .88 }, { opacity: 0 }] : [{ transform: 'translateY(60px) scale(.3) rotate(-24deg)', opacity: 0 }, { transform: 'scale(1.08) rotate(4deg)', opacity: 1, offset: .16 }, { transform: 'none', opacity: 1, offset: .24 }, { transform: 'none', opacity: 1, offset: .86 }, { transform: 'translateY(-30px) scale(.8)', opacity: 0 }], { duration: secs * 1000, easing: 'ease-out' }).onfinish = () => { f.hidden = true; };
}
function choose(title, items, done, leave = false, two = false) { // a sheet of pictures; leave: it may be closed without choosing, two: two of them are chosen, for a streak
  picking = { items, done, leave, got: two ? [] : null, at: 0 }; moved = performance.now(); $('#chTitle').textContent = title; $('#chGrid').className = 'grid ' + (two ? 'tags n' + items.length : { 6: 'three', 8: 'four' }[items.length] || ''); $('#chClose').hidden = !leave; $('#chHeat').hidden = $('#chSub').hidden = !two;
  $('#chGrid').innerHTML = items.map((p, i) => `<button data-i="${i}"><img src="${src(p.img)}" alt=""><b>${p.name}</b></button>`).join(''); if (two) { $('#chHeat').innerHTML = flames(STREAK); marks(); } sheets(); $('#chGrid').scrollTop = 0; $('#chGrid button').focus({ preventScroll: true });
}
function marks() { const { items, got } = picking; $('#chSub').textContent = got.length ? 'And one more.' : `Take back ${BACK} used powers.`; $$('#chGrid button').forEach((b, i) => b.setAttribute('aria-pressed', got.includes(items[i].n))); }
function picked(i) {
  const p = picking, n = p?.items[i]?.n; if (n === undefined) return;
  if (p.got) { // another tap puts it down again, but not the second half of a double tap
    const had = p.got.includes(n); if (had && performance.now() - p.at < 400) return;
    p.at = performance.now(); p.got = had ? p.got.filter(x => x !== n) : [...p.got, n]; if (p.got.length < BACK) { marks(); return sfx.pop(); }
  }
  picking = null; sheets(); sfx.pop(); p.done(p.got || n);
}
function unpick() { if (!picking?.leave) return; picking = null; sheets(); sfx.pop(); }

/* ---------- the introduction ---------- */
let toured = false, arriving = false; // toured: in this visit they have been through it, or are in the middle of a night. arriving: they have just checked in, so the first room comes next
function tour(first = false) { if (busy || resting()) return; arriving = first; turnTo(0); sheets(); $('#tourNext').focus({ preventScroll: true }); }
function turnTo(n) {
  if (n >= TOUR.length) return endTour(true); const { title, sub, faces, three, six, streak, foot = '' } = TOUR[page = n], end = n === TOUR.length - 1, lobby = S.screen === 'lobby';
  moved = performance.now(); ear.n = ear.len; sfx.pop(); $('#tourTitle').textContent = title; $('#tourSub').innerHTML = sub.replace(/[^.]+\./g, m => `<span>${m.trim()}</span> `); $('#tourFoot').innerHTML = foot; $('#tourC').src = src('c-head-' + faces[0]); $('#tourS').src = src('s-head-' + faces[1]);
  const card = ([pic, name, text]) => `<div>${pic}<div><b>${name}</b><span>${text.replace(/(\d) /g, '$1\u00a0')}</span></div></div>`; $('#tourThree').className = six ? 'six' : 'three'; $('#tourThree').scrollTop = 0;
  $('#tourThree').innerHTML = three ? three.map(card).join('') : six.map(([when, often, list]) => `<section><h3>${when} <small>${often}</small></h3><div>${list.map(card).join('')}</div></section>`).join('') + `<section class="streak"><div class="heat">${streak[0]}</div><p><b>${streak[1]}</b>${streak[2]}</p></section>`;
  $('#tourDots').innerHTML = TOUR.map((_, i) => `<button data-p="${i}" aria-label="Page ${i + 1}"${i === n ? ' aria-current="step"' : ''}><i></i></button>`).join('');
  $('#tourSkip').textContent = arriving ? 'Skip' : 'Close'; $('#tour .foot').classList.toggle('last', end); $('#tourNext').textContent = !end ? 'Next' : lobby ? 'Let’s play!' : 'Keep playing'; $('#tourEar').hidden = !ear.on; $('#tourEar').textContent = `Or just say ${end ? 'it' : `“next” or “${arriving ? 'skip' : 'close'}”`}.`;
}
function endTour(all = false) { // all: they have read it to the end
  if (page < 0) return; page = -1; sheets(); sfx.pop(); if (all || arriving) toured = true;
  if (S.screen === 'lobby') { if (arriving) checkIn(); else if (all) enter(); } else if (S.step === 'before') curtain();
}

/* ---------- the minute ---------- */
let clock = 0; const SAFE = ['ready', 'spin', 'verdict', 'run'];
function startMinute() {
  if (S.step !== 'verdict' || busy || resting()) return;
  log(sentence(true) + (S.minutes > 1 ? ', twice as long' : ''), actPic(S.act), S.winner);
  wipe(() => { go('minute', 'run'); runClock(S.minutes * TIME.minute); });
}
function runClock(total) {
  const g = S.giver, t = 1 - g, G = [['smug', 'rest'], ['kiss', 'rest'], ['tease', 'wave'], ['love', 'cheeks']], R = [['shy', 'cheeks'], ['joy', 'rest'], ['shy', 'peek'], ['love', 'cheeks'], ['shut', 'rest']];
  const t0 = performance.now(); let last = total + 1;
  pose(g, ...G[0]); pose(t, ...R[0]);
  const step = () => {
    const left = Math.max(0, total - (performance.now() - t0) / 1000), n = Math.ceil(left);
    $('#ringLeft').style.strokeDasharray = `${left / total * 100} 100`;
    if (n !== last) {
      last = n; $('#secs').textContent = n > 99 ? `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}` : n;
      if (n % 6 === 0 && n < total && n > 0) { const j = n / 6; pose(g, ...G[j % 4]); pose(t, ...R[j % 5]); hop(j % 2 ? g : t, 6); }
      if (n <= 10 && n > 0) sfx.thump(); $('.clock').classList.toggle('beat', n <= 10 && n > 0);
      if (!calm() && n % 2 === 0) { const [x, y] = mid(cats[t].el); burst(x, y, 3, 130); }
    }
    if (left <= 0) stopClock('Time is up. Paws off.', 'joy');
  };
  clearInterval(clock); clock = setInterval(step, 100); step();
}
function stopClock(text, mood) {
  if (S.step !== 'run') return; clearInterval(clock); $('.clock').classList.remove('beat');
  S.note = text; sfx.ding(); navigator.vibrate?.(80); pose(0, mood); pose(1, mood); go('minute', 'done');
  if (mood === 'joy') { $('#secs').textContent = 0; burst(innerWidth / 2, innerHeight * .4, 30, 420); hop(0); hop(1); }
}
function pineapple() { // the safe word: it ends the minute, and before the minute it skips it
  if (!SAFE.includes(S.step)) return; if (S.step !== 'run' && busy) { setTimeout(pineapple, 100); return; } // said while the wheel turns or the curtain moves: as soon as that is over
  if (page >= 0) endTour();
  if (S.step === 'run') { S.log[S.log.length - 1].text += ', until pineapple'; return stopClock('Pineapple! All paws off.', 'happy'); }
  picking = null; sheets(); sfx.ding(); log('Pineapple, so paws off', 'heart-empty', S.winner); leave();
}
function checkOut() {
  const [a, b] = S.score, w = a >= b ? 0 : 1; S.winner = w; go('bill'); pose(w, 'joy', 'cheer'); pose(1 - w, a === b ? 'joy' : 'love', a === b ? 'cheer' : 'cheeks'); sfx.win(); $('#lines').scrollTop = 0;
  setTimeout(() => { if (S.screen !== 'bill') return; hop(w, 14, 3); burst(...mid(cats[w].el), 30, 380); }, 700);
}
function restore(s) { // picks the night up at the same moment
  S = { ...fresh(), ...s }; shown = [...S.score]; half = null; toured = true; const W = S.winner, L = 1 - W, st = S.step;
  if (S.screen === 'guess' && !QUIZ.has(S.q)) { if (st === 'won' && W !== null) { S.screen = 'bed'; S.step = 'ready'; S.note = ''; } else { if (st === 'won') S.log.pop(); return openRoom(); } } // the question is gone: the same room asks a new one
  if (st === 'spin') S.step = 'ready'; if (st === 'run') { S.screen = 'bed'; S.step = 'verdict'; S.log.pop(); }
  $('.window').classList.toggle('open', st === 'guess' || st === 'won'); pose(0, 'calm'); pose(1, 'happy');
  if (S.step === 'won' && W !== null) { pose(W, 'joy', 'cheer'); pose(L, 'shy', 'cheeks'); }
  if (S.step === 'ready') { pose(W, 'smug'); rollUp(L); }
  if (S.step === 'verdict') { pose(W, 'smug', 'wave'); pose(L, 'shy', 'cheeks'); $('#beam').className = 'one two'; $('#hub').src = src('hub-joy'); }
  if (S.screen === 'bill') { pose(W, 'joy', 'cheer'); pose(L, 'love', 'cheeks'); }
  paint(); if (S.step === 'before') curtain(); if (S.step === 'guess') { faces(); startTurn(TIME.read); } if (S.step === 'verdict') pickSpot();
}

/* ---------- ears ---------- */
// Two ways to listen: Claude's own dictation where the page is offered it, else the browser's speech recognition. Taps always work too.
// Only a tap may open a mic. The one that checks in does, the mic stays on all night, and any tap wakes one that has dozed off. A tap on the mic itself turns it off, until it is tapped again.
const SR = window.SpeechRecognition || window.webkitSpeechRecognition, ear = {
  on: false, want: false, mute: false, own: null, rec: null, since: 0, tries: 0, // mute: turned off by hand, or not allowed
  old: [], fresh: true, len: 0, from: 0, n: 0, last: 0, open: 0, did: { at: 0 }, // the sentence that is being said, see take()
  get asking() { return this.want && !this.on && performance.now() - this.since < 15000; },
};
const SLEEPY = 'The mic dozed off. Any tap wakes it.', TAP = 'Tap and type instead.';
const WHY = { viewer_stopped: '', hidden: SLEEPY, time_limit: SLEEPY, dismissed: 'No mic yet. Tap it again when you are ready.', not_granted: 'The mic is off for this page. ' + TAP, unavailable: 'No mic in this window. ' + TAP, rate_limited: 'The mic is busy. Tap it again in a moment.' };
function speakUp(more) { earText(more ? `Say it again, ${called(S.who)}!` : `Say it out loud, ${called(S.who)}!`); }
function say(k) { const i = [0, 1].find(x => can(x, k)); if (i === undefined) earText(`No ${POWERS[k].name} right now.`); else use(i, k); }
const SAY = { // what a microphone makes of the names on the sheets
  Lips: /\b(lips?|leaps)\b/, Neck: /\b(neck|nick)\b/, 'Adam’s apple': /\badam|\bapple/, Ears: /\b[hy]?ears?\b/, Chest: /\bche(st|ss)/, Tummy: /\bt[uo]mm?[yi]|\bbelly/, Abs: /\b(abs?|apps?)\b/, 'Lower back': /\blower|\bback\b/, Biceps: /\b(bi|by|buy) ?[cs]ep/, Hips: /\b(hips?|heaps)\b/, 'Belt line': /\bbelt/, Bum: /\b(bums?|bump|bomb|butt)\b/, 'Inner thigh': /\binner|\bthigh/, 'Blow on': /\bblow/,
  Freeze: /\bfr(ee|ie)[zs]/, Peek: /\bp(ee|ea|i|e)(k|que)/, 'Two minutes': /\bminutes?\b/, 'My choice': /\bchoice/, Swap: /\bswa[pbm]|\bswitch/,
}, named = (t, p) => SAY[p.name] ? SAY[p.name].test(t) : t.includes(plain(p.name)), nearly = (t, p) => t.split(' ').some(w => alike(w, plain(p.name), true));
// Whatever a button says can be said. It counts when a short silence follows and nothing but small words stand around it: “okay, next room please”, but not “they can hear us in the next room”.
// Words that small talk hardly ever ends with may also close a longer sentence, unless it is a question, a no, or about the other one: “is it a teapot? no idea, pass”, but not “you should pass”.
const UM = "okay|ok|alright|all right|come on|well|so|and|then|now|just|um+|uh+m*|hm+|mm+|er|ah|oh|yes|yeah|no|please", LEAD = UM + "|come|i|i'?ll|i will|i'?d like|i want|i wanna|we|let me|let'?s|let us|can i|can we|to|go|use|play|take|give me|make it|it'?s", TAIL = 'please|now|then|okay|ok|already|baby|babe|honey';
const NO = "don'?t|do not|didn'?t|not|never|can'?t|cannot|won'?t|what|who|why|when|where|how|did|does|should|could|would|might|maybe|if|or|says?", TALK = new RegExp(`\\b(?:${NO})\\b`), YOURS = new RegExp(`\\b(?:${NO}|you|your)\\b`);
const DUNNO = /\b(?:don'?t|do not|didn'?t|can'?t|cannot) (?:know|think|guess|get|remember)\b|\bnot sure\b|\bwhat (?:it|this|that) is\b|\bwould like\b/g; // “I don’t know, pass” is not a no
const only = (small, words) => new RegExp(`^(?:(?:${small}) )*(?:${words})(?: (?:${words}|${TAIL}))*$`), just = words => only(UM, words), asks = words => only(LEAD, words);
const ends = words => { const all = new RegExp(`^(.*?)\\b(?:${words})(?: (?:${TAIL}))*$`); return { test: t => { const m = all.exec(t); return !!m && !YOURS.test(m[1].replace(DUNNO, '')); } }; };
const HOW = [() => tour(), asks('how to play')], ROOM = "(?:the )?next(?: (?:room|one|question))?|one more room|check ?out", GO = "go|go on|let'?s go|here we go|ready(?: set)? go";
const CALLS = { // at every step: what a button does, and the ways to say it. The last ones are what a microphone may make of a mumble
  guide: [
    [() => turnTo(Math.max(0, page - 1)), just('(?:go )?back|previous(?: page)?')], [() => endTour(), just("(?:let'?s )?(?:skip|close)(?: (?:it|this|that))?")],
    [() => turnTo(page + 1), just("next(?: page)?|continue|go on|(?:let'?s |keep )?play(?:ing)?|(?:let'?s )?start|let'?s go|neck|nex|text")],
  ],
  lobby: [HOW, [() => newNight(), asks('(?:a )?new night|start over')], [() => enter(), asks('check ?in|continue|back(?: to (?:the )?room.*)?'), just("(?:let'?s )?(?:start|play|go)|checking(?: in)?|chicken")]],
  guess: [
    [() => pass(), ends('pass(?: on (?:it|this|that)(?: one)?| (?:it )?to (?:him|her|you|smok\\w+|cotton)| my turn)?|skip(?: (?:it|this|that)(?: one)?)?'), just('(?:i )?(?:pas|past|passed|pat|pa|pah|paz|parse|passer)')],
    [() => say('peek'), ends('peeks?|peaks?|pique|peke'), just('pick|pic')],
    [() => say('freeze'), ends('(?:freezes?|frieze|frees)(?: (?:him|her|it|you|smok\\w+|cotton))?'), just('free|freet|freed|friz')],
    [() => say('double'), ends('doubles?(?: (?:it|this|that|up|the (?:hearts|points)))?'), just('dabo|dubble|dobble|dubbo|dabble|doubled')],
    [() => speakUp(true), just("(?:i |i'?ve )?(?:just |already )?said (?:it|that)|i (?:say|set|sad|sat) (?:it|eat|id)|i said (?:eat|id)")],
    [() => speakUp(), just("(?:i |we |i'?ve )?(?:got|get) (?:it|this|that)|i know(?: (?:it|this|that))?")], HOW, // nothing opens the answer but the word itself
  ],
  won: [
    [t => { if ((/\b(?:him|sm\w+)\b/.test(t) ? 1 : 0) !== S.winner) flip(); }, asks('(?:(?:that |it )?(?:is )?not right )?give (?:it|that|this|the (?:hearts?|points?))(?: back)? to (?:him|her|sm\\w+|cott\\w+|cart\\w+)')],
    [() => toBed(), asks('(?:(?:me|us|him|her|smoky|cotton) )?(?:to )?(?:the )?bed|' + ROOM), just(GO + '|bet|beds')], HOW,
  ],
  ready: [[() => spin(), ends('spin(?: (?:it|this|that|(?:the |this )?(?:bed|wheel)))?'), just('spins|spinning|spain|span|spine|sping|spring|serpin|speen|pin')], HOW],
  verdict: [
    [() => say('swap'), ends('swaps?(?: (?:it|us|places|sides|roles))?'), just('switch(?: (?:it|us|places|sides|roles))?|swab|swamp|sop|swop|swat|swapped')],
    [() => say('pick'), asks('(?:my )?(?:choice|pick)|choose'), just('my (?:choices|choi|choy|joyce|joy|toys|chose)')],
    [() => S.minutes > 1 ? startMinute() : say('late'), asks('(?:start )?(?:the )?(?:two|2) min\\w*'), just('(?:to|too|do|tu) min\\w*')],
    [() => startMinute(), asks('start(?: (?:it|the (?:minute|clock|timer)|(?:a|one) minute))?'), just(GO + '|star|stat|starts|started|stark|tart')], HOW,
  ],
  done: [[() => leave(), asks(ROOM), just(GO + '|(?:neck|nex|net|nest|text)(?: (?:room|rum))?|next (?:rum|rooms|loom)')], HOW],
  bill: [[() => again(), asks('(?:stay )?(?:another|one more) night|play again|stay(?: again)?'), just('again')], HOW],
};
function near(a, b, max) { // how many letters differ, given up as soon as it is too many
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let row = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1])); if (Math.min(...next) > max) return max + 1; row = next; }
  return row[b.length];
}
const bones = s => s.replace(/x/g, 'ks').replace(/ph/g, 'f').replace(/t?ch|sh|[jzs]/g, 's').replace(/[ckqg]/g, 'k').replace(/[bp]/g, 'b').replace(/[dt]/g, 'd').replace(/[fv]/g, 'f').replace(/[^sbkdfmnl]/g, '').replace(/(.)\1+/g, '$1'); // what is left of a word after an accent and a bad microphone
const spare = n => n < 5 ? 0 : n < 8 ? 1 : n < 12 ? 2 : 3; // letters that may be wrong in a word of n letters
function alike(word, goal, alone) { // one word, give or take a mumble
  if (word === goal || word === goal + 's' || word + 's' === goal) return true;
  const n = goal.length, b = bones(goal); if (near(word, goal, spare(n)) <= spare(n)) return true;
  return b.length > (alone ? 2 : 0) && b === bones(word) && (alone || word[0] === goal[0]) && near(word, goal, Math.floor(n * .4)) <= n * .4;
}
// Who may open an answer: nobody but the word itself. The mic hears the whole evening, so a word that people use all the time (LAZY) has to be said like an answer, and so has a mumble:
// with nothing but small words around it, and a short silence after it. “Is it a teapot?” is an answer, “where is my teapot?” is not.
function hit(words, goal, how = 0) { // how: 0 the word itself, but no everyday word, 1 the word itself, 2 a mumble will do
  const s = words.join(''), g = goal.join(''), usual = LAZY.has(words.join(' ')); if (s === g || s === g + 's' || s + 's' === g) return how > 0 || !usual && !LAZY.has(goal.join(' '));
  if (how < 2 || usual) return false; // an everyday word is not a mumbled answer
  if (words.length === goal.length) return goal.every((w, i) => alike(words[i], w, goal.length === 1));
  const most = g.length < 8 ? 0 : g.length < 12 ? 1 : 2; return most > 0 && near(s, g, most) <= most; // heard in two pieces, or two words as one
}
const wordsOf = t => plain(t).replace(/'/g, '').split(' ').filter(Boolean), starts = (w, how) => [1, 2, 3, 4, 5].filter(n => n <= w.length && Q().goals.some(g => hit(w.slice(0, n), g, how))); // how many of these words, from the first one on, make the answer
const guessed = t => wordsOf(t).some((_, i, w) => starts(w.slice(i), 0).length > 0); // is the answer somewhere in there?
const SMALL = /^(?:the answer is|my answer is|(?:it |they )?(?:must|could|can|might) be|(?:could|can) it be|its|it is|is it|isnt it|thats|that is|is that|this is|is this|theyre|they are|are they|th[eo]se are|are th[eo]se|i think|i guess|i say|i know|i got it|what about|how about|um+|uh+m*|hm+|mm+|er|ah+|oh+|ooh+|okay|ok|alright|yes|yeah|yep|no+|nope|so|and|or|well|maybe|perhaps|probably|definitely|answer|please|again|an?|the|some)(?= |$)/;
function meant(t, how) { // is it said like an answer?
  const all = (w, got) => !w.length ? got : starts(w, how).some(n => all(w.slice(n), true)) || SMALL.test(w.join(' ')) && all(w.slice(SMALL.exec(w.join(' '))[0].split(' ').length), got);
  return all(wordsOf(t), false);
}
const here = () => [S.step, S.screen, S.room, S.turn, page, !!picking, picking?.got?.length].join();
const answers = () => award(S.who);
function wish(t) { // what this sentence asks for, if it asks for anything
  if (page < 0 && picking) { // one of the pictures on the sheet, or two of them for a streak
    if (picking.leave && /\bnever ?mind\b|\bcancel\b/.test(t)) return () => unpick();
    const { items, got } = picking, by = same => items.map((_, i) => i).filter(i => !got?.includes(items[i].n) && same(t, items[i])); let hits = by(named); if (!hits.length) hits = by(nearly).slice(0, 1);
    return TALK.test(t) || t.split(' ').length > 7 || !hits.length || hits.length > (got ? BACK : 1) ? null : () => hits.forEach(i => picked(i));
  }
  if (page < 0 && S.step === 'guess' && t.includes(' ') && Q().read.includes(t)) return null; // somebody is reading the clue out loud
  return CALLS[page >= 0 ? 'guide' : S.step || S.screen]?.find(([, ...ways]) => ways.some(w => w.test(t)))?.[0] ?? (page < 0 && S.step === 'guess' && meant(t, 2) ? answers : null);
}
const PINE = /\b(?:pine|fine|pin|pie|pain) ?app(?:le|el)/, GOON = /\b(?:don'?t|do not|never|can'?t|cannot|won'?t|not)(?: ever)? stop\b/g;
let soon = null; // the button that will be pressed if nothing more is said
function hear(all, line) { // all: the words that have not done anything yet, line: those of the last sentence. True if they are used up
  if (SAFE.includes(S.step) && PINE.test(all) || S.step === 'run' && /\bstop\b|\bpine\b/.test(all.replace(GOON, ''))) { pineapple(); return true; } // whatever else is open, and without waiting
  if (S.step === 'guess' && !resting() && guessed(all)) { award(S.who); return true; }
  const act = wish(line), at = here(), now = performance.now(), show = S.step !== 'guess' && CALLS[S.step || S.screen]; if (soon?.line === line && soon.at === at) return false;
  if (soon) { clearTimeout(soon.id); if (show && soon.act) earText(''); soon = null; } // the sentence goes on, so it was not a command
  if (act && act !== answers && now < ear.open) return true; // it was said before the turn changed, or tapped as well
  if (act ? act === ear.did.act && now - ear.did.at < TIME.again * 1000 : !show || line.split(' ').length > 4) return false; // the same command, corrected a moment later, or talk that is nobody's business
  if (act && show) heard(line); // a command is shown at once, and four words or less that no button understands once they are over, so that they can be said better
  const press = () => { soon = null; if (at !== here()) return false; if (!act) { heard(line); return false; } ear.n = ear.len; ear.did = { act, at: performance.now() }; act(line); return true; }, left = TIME.quiet * 1000 - (now - ear.last);
  if (left <= 0) return press(); soon = { line, at, act, id: setTimeout(press, left) }; return false;
}
function earText(t) { $('#heard').textContent = t; $('.bubble').classList.toggle('long', t.length > 35); } // a long message takes the place of the prompt
function heard(t) { earText(`Heard “${t.length > 27 ? '…' + t.slice(-26).replace(/^\S* /, '') : t}”`); }
// Speech comes in pieces, and a piece changes while it grows. old: the finished pieces of what is being said, fresh: the next one is new, len: all the words so far, from: the first one after a breath, n: how many have done something and are used up.
function clean() { ear.old = []; ear.fresh = true; ear.len = ear.from = ear.n = 0; }
function take(text, others = [], done = false) { // done: this piece will not change any more
  const w = plain(text).split(' ').filter(Boolean), now = performance.now(), breath = now - ear.last > TIME.breath * 1000; if (!w.length) return;
  if (breath && ear.fresh) clean(); const old = ear.old, words = [...old, ...w]; ear.fresh = done; if (done) ear.old = words;
  if (words.length < ear.n) ear.n = now - ear.last < 2000 ? words.length : 0; // fewer than before: a correction, or a new start
  if (words.length < ear.from) ear.from = 0; else if (breath && !done && words.length > ear.len) ear.from = ear.len;
  if (words.length !== ear.len) { ear.len = words.length; ear.last = now; }
  const all = words.slice(ear.n).join(' '); if (!all) return;
  if (S.step === 'guess') heard(all);
  if (hear(all, words.slice(Math.max(ear.n, ear.from)).join(' '))) ear.n = ear.len;
  else if (done && S.step === 'guess' && !resting()) { const alt = others.find(o => meant(o, 1)); if (alt) { heard(plain(alt)); award(S.who); } } // once it is over: what else it may have been
}
function off(text, mute = true) { ear.on = ear.want = false; ear.mute = mute; earText(text); micLook(); }
function deaf(code) { // Claude's dictation has ended. “stopped” was the page itself, or it comes with a better reason
  if (code === 'stopped') { ear.on = ear.want = false; return micLook(); }
  if (code === 'unavailable') ear.own = null; off(WHY[code] ?? 'The mic stopped. Tap it to try again.', WHY[code] !== SLEEPY);
}
window.claude?.use?.('dictation')?.then(d => {
  if (!d) return; ear.own = d; ear.mute = false; talk();
  d.onPartial(e => take(e.text)); d.onFinal(e => take(e.text, [], true));
  d.onState(({ state, reason }) => { if (state === 'idle') return deaf(reason); const was = ear.on; ear.on = state === 'listening'; if (ear.on && !was) { clean(); earText('Listening.'); } micLook(); });
}).catch(() => {});
function listen() { // must be called straight from a tap
  clean(); ear.want = true; ear.mute = false; ear.since = performance.now();
  if (ear.own) { ear.own.start({ language: 'en' }).catch(e => deaf(e?.code)); return micLook(); }
  if (!SR) return off('This browser cannot listen. ' + TAP);
  const r = ear.rec = new SR(); r.lang = 'en-US'; r.continuous = true; r.interimResults = true; r.maxAlternatives = 4;
  r.onstart = () => { const was = ear.on; ear.on = true; clean(); micLook(); if (!was && !$('#heard').textContent) earText('Listening.'); };
  r.onresult = e => { // what is still being said comes in several pieces, the surer ones first
    ear.tries = 0; const live = []; for (let i = 0; i < e.results.length; i++) { const p = e.results[i]; if (!p.isFinal) live.push(p); else if (i >= e.resultIndex) take(p[0].transcript, [...p].slice(1).map(a => a.transcript), true); }
    if (live.length) take(live.map(p => p[0].transcript).join(' '), live.length > 1 ? [] : [...live[0]].slice(1).map(a => a.transcript));
  };
  r.onerror = e => { if (e.error === 'audio-capture') off('No microphone found. ' + TAP); else if (['not-allowed', 'service-not-allowed'].includes(e.error)) off('No mic yet. If you just allowed it, tap it once more. Tapping and typing work too.'); else if (e.error === 'network') ear.tries++; };
  r.onend = () => { ear.on = false; ear.since = 0; if (ear.want && ear.tries > 4) return off('The mic has no connection. ' + TAP); if (ear.want) setTimeout(() => { if (ear.want) try { r.start(); } catch { ear.want = false; micLook(); } }, 250); micLook(); };
  try { r.start(); } catch { return off('The mic would not start. ' + TAP); }
  micLook();
}
addEventListener('visibilitychange', () => { if (document.hidden && ear.rec && ear.want) { off(SLEEPY, false); ear.rec.stop(); } }); // Claude's dictation does this by itself
function hush() { off(''); if (ear.own?.active()) ear.own.stop().catch(() => {}); ear.rec?.stop(); }
function micLook() { const on = ear.on || ear.want; $('#mic').setAttribute('aria-pressed', on); $('#mic img').src = src(on ? 'mic-on' : 'mic-off'); $('#tourEar').hidden = !ear.on; talk(); }

/* ---------- buttons ---------- */
const icon = { move: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 17c3-9 6-9 8-3s5 6 8-6M4 7h4M16 19h4"/></svg>', loud: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10v4h3l5 4V6l-5 4ZM16 9.500c1.200 1.500 1.200 3.500 0 5M18.500 7c2.600 3 2.600 7 0 10"/></svg>', off: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 10v4h3l5 4V6l-5 4ZM16.500 9.500l5 5M21.500 9.500l-5 5"/></svg>' };
function setMotion(m, keep) { app.dataset.motion = m; const b = $('#motion'), ask = m === 'calm' && !keep && !store.get('motion'); b.innerHTML = `${icon.move}<span>${ask ? 'Full motion?' : m === 'calm' ? 'Calm motion' : 'Full motion'}</span>`; b.classList.toggle('offer', ask); b.setAttribute('aria-pressed', m === 'full'); if (keep) store.set('motion', m); }
function setSound(on, keep) { snd.on = on; const b = $('#sound'); b.innerHTML = `${on ? icon.loud : icon.off}<span>Sound</span>`; b.setAttribute('aria-pressed', on); if (keep) store.set('sound', on ? 'on' : 'off'); }
function again() { if (busy) return; wipe(() => { S = fresh(); shown = [0, 0]; pose(0, 'shut'); pose(1, 'happy'); go('lobby'); }); }
const on = (id, fn) => $(id).addEventListener('click', fn), tap = (el, fn) => el.addEventListener('click', e => { if (performance.now() - moved > 400) fn(e); }); // the second half of a double tap must not hit what has just come up under the finger
const pressed = (el, fn) => tap(el, e => { const b = e.target.closest('button'); if (b) fn(b.dataset); }), hold = d => { if (d.k) use(+d.i, d.k); };
for (const [id, fn] of Object.entries({ checkin: enter, fresh: newNight, toBed, flip, spin, wheel: spin, start: startMinute, pine: pineapple, next: leave, again, chClose: unpick, tourSkip: () => endTour(), tourNext: () => turnTo(page + 1) })) tap($('#' + id), () => fn());
on('#mic', () => ear.on || ear.want ? hush() : listen());
addEventListener('click', e => { if (!ear.on && !ear.want && !ear.mute && !e.target.closest('#mic') && (S.screen !== 'lobby' || busy || page >= 0 && arriving)) listen(); });
on('#help', () => tour());
on('#motion', () => { setMotion(calm() ? 'full' : 'calm', true); sfx.pop(); });
on('#sound', () => { setSound(!snd.on, true); sfx.pop(); });
pressed($('#ask'), () => pass()); pressed($('#powers'), hold); $$('.plate').forEach(p => pressed(p, hold));
pressed($('#chGrid'), d => picked(+d.i)); pressed($('#tourDots'), d => turnTo(+d.p));
addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (page >= 0) endTour(); else unpick(); }
  if (S.step === 'guess' && !resting() && !e.ctrlKey && !e.metaKey && !e.altKey && /^[a-z]$/i.test(e.key)) $('#type').focus({ preventScroll: true }); // the letter itself then goes into the field
});
let typing = 0; $('#type').addEventListener('input', () => { spell(1); clearTimeout(typing); typing = setTimeout(() => spell(3), TIME.quiet * 1000); }); $('#type').addEventListener('keydown', e => { if (e.key === 'Enter') spell(2); });
cats.forEach((c, i) => tap(c.el, () => {
  if (S.step === 'guess') { hop(i, 8); sfx.mew(i); return S.who === i ? speakUp() : earText(S.ice === i ? `${called(i)} is frozen.` : `Wait for your turn, ${called(i)}.`); }
  sfx.mew(i); hop(i, 8); if (S.screen === 'lobby') { pose(i, any(['joy', 'love', 'tease', 'kiss', 'smug'])); burst(...mid(c.el), 6, 150); setTimeout(() => { if (S.screen === 'lobby') pose(i, i ? 'happy' : 'shut'); }, 1500); }
}));

/* ---------- open the doors ---------- */
const keep = [];
setTimeout(() => {
  const n = ['heart', 'heart-gold', 'heart-mint', 'heart-empty', 'flame', 'flame-off', 'spark', 'mic-on', 'bg-wall', 'bg-room', 'bg-dream', 'ledge', 'drape', 'cart-back', 'cart-front', 'tile-open', 'paper-verdict', 'paper-sheet', 'paper-hand', 'flake', 'pill-mint-wide', 'pill-pink-wide', 'pill-butter', ...['back', 'hide', 'cheer'].map(m => 'ding-' + m), ...['sleep', 'joy', 'dizzy', 'wow', 'love'].map(m => 'hub-' + m), ...ALL.map(k => 'tag-' + k), 'bed-outer', 'bed-outer-s', 'bed-inner-c', 'bed-inner-s', ...PARTS.flat().map(p => p.img), ...ACTS.flatMap(a => [a.img + '-c', a.img + '-s'])];
  for (const k of ['c', 's']) n.push(...['calm', 'happy', 'joy', 'smug', 'shut', 'shy', 'love', 'dizzy', 'shock', 'kiss', 'tear', 'look', 'tease'].map(m => `${k}-head-${m}`), ...['rest', 'cheer', 'wave', 'up'].map(m => `${k}-body-${m}`), `${k}-arms-cheeks`, `${k}-arms-peek`, `${k}-roll-shy`, `${k}-roll-look`);
  n.forEach(x => { const m = new Image(); m.src = src(x); keep.push(m); });
}, 400);
function boot(saved) {
  const less = matchMedia('(prefers-reduced-motion: reduce)').matches, chosen = store.get('motion');
  setMotion(chosen || (less ? 'calm' : 'full')); setSound(snd.on); pose(0, 'shut'); pose(1, 'happy');
  if (good(saved) || saved?.v === 3 && saved.screen === 'bill') { restore(saved); reward(); recall(); } else paint();
}
window.claude?.hot?.snapshot?.(() => S);
if (window.claude?.hot?.ready) window.claude.hot.ready(boot); else boot(window.claude?.hot?.data);
