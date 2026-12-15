// Draw Phone: write a phrase, the next person draws it, the next describes the drawing...
// At the end, watch each chain go hilariously wrong.
const { pick, clean } = require('./util');

const SUGGEST = ['A cat riding a skateboard', 'Grandma winning a race', 'A pizza with sunglasses', 'Dad stuck in a tree',
  'A shark at the dentist', 'Snowman on vacation', 'A dragon baking cookies', 'Robot walking a dog', 'Burning the toast',
  'A cow on the moon', 'Penguin in a suit', 'The fridge is talking', 'A haunted bathtub', 'Superhero doing laundry',
  'Elephant hiding behind a lamp', 'A very tired banana', 'Pirate on a plane', 'Baby driving a bus'];

const WRITE_MS = 60000, DRAW_MS = 90000;

function create(players, options, now) {
  if (players.length < 3) throw new Error('Draw Phone needs at least 3 players.');
  const roster = players.map(p => p.id);
  const s = {
    roster,
    names: Object.fromEntries(players.map(p => [p.id, p.name])),
    chains: roster.map(id => ({ owner: id, entries: [] })),
    step: -1,
    steps: roster.length,
  };
  nextStep(s, now);
  return s;
}

const stepType = k => (k % 2 === 0 ? 'text' : 'draw');
const chainFor = (s, pid, k = s.step) => (s.roster.indexOf(pid) - k + s.roster.length * 10) % s.roster.length;

function nextStep(s, now) {
  s.step++;
  if (s.step >= s.steps) { s.phase = 'reveal'; s.rc = 0; s.re = 1; return; }
  s.phase = 'step';
  s.deadline = now + (stepType(s.step) === 'draw' ? DRAW_MS : WRITE_MS);
  s.done = {};
}

function submit(s, pid, entry) {
  const ci = chainFor(s, pid);
  s.chains[ci].entries[s.step] = { by: pid, ...entry };
  s.done[pid] = true;
}

function fillMissing(s) {
  for (const pid of s.roster) {
    if (s.done[pid]) continue;
    submit(s, pid, stepType(s.step) === 'draw' ? { type: 'draw', strokes: [] } : { type: 'text', text: s.step === 0 ? pick(SUGGEST) : '(ran out of time)' });
  }
}

function sanitizeStrokes(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 500).map(st => ({
    c: /^#[0-9a-f]{6}$/i.test(st && st.c) ? st.c : '#000000',
    w: Math.max(1, Math.min(40, +(st && st.w) || 4)),
    p: (Array.isArray(st && st.p) ? st.p : []).slice(0, 300).map(q => [Math.round(Math.max(0, Math.min(1, +q[0] || 0)) * 1000) / 1000, Math.round(Math.max(0, Math.min(1, +q[1] || 0)) * 1000) / 1000]),
  })).filter(st => st.p.length);
}

function action(s, pid, a, ctx) {
  switch (a.kind) {
    case 'submit': {
      if (s.phase !== 'step' || !s.roster.includes(pid)) throw new Error('Not now.');
      if (stepType(s.step) === 'draw') submit(s, pid, { type: 'draw', strokes: sanitizeStrokes(a.strokes) });
      else {
        const text = clean(a.text, 80);
        if (!text) throw new Error('Type something.');
        submit(s, pid, { type: 'text', text });
      }
      if (s.roster.every(id => s.done[id])) nextStep(s, ctx.now);
      return;
    }
    case 'advance':
      if (!ctx.isHost) throw new Error('Only the host can do that.');
      if (s.phase === 'step') { fillMissing(s); return nextStep(s, ctx.now); }
      if (s.phase === 'reveal') {
        if (s.re < s.chains[s.rc].entries.length) s.re++;
        else if (s.rc + 1 < s.chains.length) { s.rc++; s.re = 1; }
        else s.phase = 'over';
      }
      return;
  }
  throw new Error('Unknown move.');
}

function tick(s, now) {
  if (s.phase === 'step' && now >= s.deadline) { fillMissing(s); nextStep(s, now); return true; }
  return false;
}

function view(s, pid) {
  const v = { phase: s.phase, step: s.step + 1, steps: s.steps, deadline: s.deadline, roster: s.roster, names: s.names };
  if (s.phase === 'step') {
    v.task = stepType(s.step);
    v.done = !!s.done[pid];
    v.doneIds = Object.keys(s.done);
    if (s.step > 0) v.source = s.chains[chainFor(s, pid)].entries[s.step - 1] || null;
    v.suggestion = s.step === 0 ? pick(SUGGEST) : null;
  }
  if (s.phase === 'reveal') {
    const c = s.chains[s.rc];
    v.chainIndex = s.rc + 1;
    v.chainCount = s.chains.length;
    v.owner = c.owner;
    v.entries = c.entries.slice(0, s.re);
    v.atEnd = s.re >= c.entries.length && s.rc + 1 >= s.chains.length;
  }
  return v;
}

module.exports = {
  minPlayers: 3, maxPlayers: 12, create, action, view, tick,
  info: { name: 'Draw Phone', emoji: '📞', blurb: 'Telephone with drawings. Write, draw, guess, repeat, then laugh. (Humans only.)' },
};
