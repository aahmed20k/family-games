// Sketch It: one person draws, everyone races to guess the word.
const { shuffle, pick, norm, clean } = require('./util');

const WORDS = ['apple', 'banana', 'pizza', 'cake', 'ice cream', 'house', 'tree', 'car', 'bicycle', 'airplane', 'boat', 'train',
  'cat', 'dog', 'fish', 'bird', 'snake', 'elephant', 'giraffe', 'turtle', 'spider', 'butterfly', 'octopus', 'penguin',
  'sun', 'moon', 'star', 'cloud', 'rainbow', 'snowman', 'volcano', 'mountain', 'island', 'beach', 'castle', 'bridge',
  'guitar', 'drum', 'piano', 'phone', 'laptop', 'camera', 'clock', 'glasses', 'hat', 'shoe', 'sock', 'umbrella',
  'key', 'lock', 'door', 'window', 'chair', 'bed', 'lamp', 'toothbrush', 'scissors', 'pencil', 'book', 'backpack',
  'rocket', 'robot', 'alien', 'ghost', 'dragon', 'crown', 'sword', 'treasure', 'pirate', 'mermaid', 'unicorn', 'wizard',
  'soccer ball', 'basketball', 'trophy', 'medal', 'kite', 'balloon', 'gift', 'candle', 'cookie', 'donut', 'burger', 'taco',
  'spaghetti', 'egg', 'carrot', 'watermelon', 'pineapple', 'cheese', 'popcorn', 'coffee', 'tooth', 'eye', 'hand', 'nose',
  'ladder', 'tent', 'campfire', 'fishing rod', 'map', 'compass', 'anchor', 'lighthouse', 'windmill', 'tornado', 'lightning', 'snail'];

const CHOOSE_MS = 15000, DRAW_MS = 80000, END_MS = 5000;

function create(players, options = {}, now) {
  const rounds = Math.min(5, Math.max(1, Number(options.rounds) || 2));
  const s = {
    roster: shuffle(players.map(p => p.id)),
    names: Object.fromEntries(players.map(p => [p.id, p.name])),
    scores: Object.fromEntries(players.map(p => [p.id, 0])),
    rounds,
    turn: -1,
    used: [],
    strokes: [],
    sv: 0,
    chat: [],
  };
  nextTurn(s, now);
  return s;
}

function nextTurn(s, now) {
  s.turn++;
  if (s.turn >= s.rounds * s.roster.length) { s.phase = 'over'; return; }
  s.drawer = s.roster[s.turn % s.roster.length];
  const fresh = WORDS.filter(w => !s.used.includes(w));
  s.choices = shuffle(fresh.length >= 3 ? fresh : [...WORDS]).slice(0, 3);
  s.phase = 'choose';
  s.deadline = now + CHOOSE_MS;
  s.word = null;
  s.strokes = [];
  s.sv++;
  s.guessed = {};
  s.chat = [];
}

function startDraw(s, word, now) {
  s.word = word;
  s.used.push(word);
  s.phase = 'draw';
  s.started = now;
  s.deadline = now + DRAW_MS;
  const letters = word.split('').map((ch, i) => (ch === ' ' ? -1 : i)).filter(i => i >= 0);
  s.hintOrder = shuffle(letters);
}

function endTurn(s, now) {
  s.phase = 'turnend';
  s.deadline = now + END_MS;
}

function guessers(s) { return s.roster.filter(id => id !== s.drawer); }

function action(s, pid, a, ctx) {
  switch (a.kind) {
    case 'choose':
      if (s.phase !== 'choose' || pid !== s.drawer) throw new Error('Not your pick.');
      if (!s.choices[a.index]) throw new Error('Pick a word.');
      startDraw(s, s.choices[a.index], ctx.now);
      return;
    case 'stroke': {
      if (s.phase !== 'draw' || pid !== s.drawer) throw new Error('Not drawing.');
      const st = sanitize(a.stroke);
      if (!st || s.strokes.length > 600) return { silent: true };
      s.strokes.push(st);
      return { silent: true, relay: { event: 'stroke', data: { sv: s.sv, stroke: st } } };
    }
    case 'clear':
      if (pid !== s.drawer) throw new Error('Not drawing.');
      s.strokes = []; s.sv++;
      return;
    case 'undo':
      if (pid !== s.drawer) throw new Error('Not drawing.');
      s.strokes.pop(); s.sv++;
      return;
    case 'guess': {
      if (s.phase !== 'draw' || pid === s.drawer || !s.roster.includes(pid)) throw new Error('Not guessing now.');
      if (s.guessed[pid]) throw new Error('You already got it!');
      const text = clean(a.text, 40);
      if (!text) return;
      if (norm(text) === norm(s.word)) {
        const frac = Math.max(0, (s.deadline - ctx.now) / DRAW_MS);
        const order = Object.keys(s.guessed).length;
        const pts = Math.round(100 + 200 * frac) + Math.max(0, 50 - order * 15);
        s.guessed[pid] = pts;
        s.scores[pid] += pts;
        s.scores[s.drawer] += 50;
        s.chat.push({ id: pid, text: 'guessed it!', ok: true });
        if (guessers(s).every(id => s.guessed[id])) endTurn(s, ctx.now);
      } else {
        s.chat.push({ id: pid, text });
      }
      if (s.chat.length > 30) s.chat.shift();
      return;
    }
    case 'skip':
      if (!ctx.isHost) throw new Error('Only the host can skip.');
      if (s.phase === 'choose') startDraw(s, s.choices[0], ctx.now);
      else if (s.phase === 'draw') endTurn(s, ctx.now);
      else if (s.phase === 'turnend') nextTurn(s, ctx.now);
      return;
  }
  throw new Error('Unknown move.');
}

function sanitize(st) {
  if (!st || !Array.isArray(st.p)) return null;
  const p = st.p.slice(0, 400).map(q => [Math.round(Math.max(0, Math.min(1, +q[0] || 0)) * 1000) / 1000, Math.round(Math.max(0, Math.min(1, +q[1] || 0)) * 1000) / 1000]);
  if (!p.length) return null;
  return { c: /^#[0-9a-f]{6}$/i.test(st.c) ? st.c : '#000000', w: Math.max(1, Math.min(40, +st.w || 4)), p };
}

function tick(s, now) {
  if (s.phase === 'choose' && now >= s.deadline) { startDraw(s, pick(s.choices), now); return true; }
  if (s.phase === 'draw' && now >= s.deadline) { endTurn(s, now); return true; }
  if (s.phase === 'turnend' && now >= s.deadline) { nextTurn(s, now); return true; }
  // reveal hint letters at 50% and 75% of the drawing time
  if (s.phase === 'draw') {
    const frac = (now - s.started) / DRAW_MS;
    const want = frac > 0.75 ? 2 : frac > 0.5 ? 1 : 0;
    if (want !== s.hints) { s.hints = want; return true; }
  }
  return false;
}

function hint(s) {
  if (!s.word) return '';
  const show = new Set((s.hintOrder || []).slice(0, Math.min(s.hints || 0, Math.max(0, s.word.replace(/ /g, '').length - 2))));
  return s.word.split('').map((ch, i) => (ch === ' ' ? ' ' : show.has(i) ? ch : '_')).join('');
}

function view(s, pid) {
  const isDrawer = pid === s.drawer;
  const knows = isDrawer || s.guessed[pid] || s.phase === 'turnend';
  return {
    phase: s.phase,
    drawer: s.drawer,
    isDrawer,
    turn: s.turn + 1,
    totalTurns: s.rounds * s.roster.length,
    choices: isDrawer && s.phase === 'choose' ? s.choices : null,
    word: knows ? s.word : null,
    hint: s.phase === 'draw' && !knows ? hint(s) : null,
    deadline: s.deadline,
    sv: s.sv,
    strokeCount: s.strokes.length,
    guessed: s.guessed,
    chat: s.chat.slice(-12),
    roster: s.roster,
    names: s.names,
    scores: s.scores,
  };
}

module.exports = {
  minPlayers: 2, maxPlayers: 12, create, action, view, tick,
  strokes: s => ({ sv: s.sv, list: s.strokes }),
  info: { name: 'Sketch It', emoji: '🎨', blurb: 'One person draws, everyone races to guess. (Humans only.)' },
};
