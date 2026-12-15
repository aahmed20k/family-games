// Scripted checks for the humans-only games.
const G = require('../games');
const assert = (c, m) => { if (!c) throw new Error(m); };
const P = n => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i }));
let now = 1e6;
const ctx = (id, players) => ({ isHost: id === 'p0', now, players });

// Spy Hunt
{
  const m = G.spyhunt, pl = P(4), s = m.create(pl, {}, now);
  const spy = pl.find(p => m.view(s, p.id).isSpy).id;
  assert(m.view(s, spy).location === null, 'spy sees location');
  assert(pl.filter(p => p.id !== spy).every(p => m.view(s, p.id).location), 'others see location');
  m.action(s, 'p1', { kind: 'callvote' }, ctx('p1'));
  pl.forEach(p => m.action(s, p.id, { kind: 'vote', target: p.id === spy ? pl.find(x => x.id !== spy).id : spy }, ctx(p.id)));
  assert(s.phase === 'spyguess', 'spy caught -> guess');
  m.action(s, spy, { kind: 'spyguess', location: 'Zoo' }, ctx(spy));
  assert(s.phase === 'results', 'results');
  m.action(s, 'p0', { kind: 'advance' }, ctx('p0'));
  assert(s.phase === 'play' && s.round === 2, 'next round');
  now += 9 * 60000; assert(m.tick(s, now) && s.phase === 'vote', 'timer -> vote');
  console.log('ok  spyhunt');
}
// Sketch It
{
  const m = G.sketch, pl = P(3), s = m.create(pl, { rounds: 1 }, now);
  const d = s.drawer;
  m.action(s, d, { kind: 'choose', index: 0 }, ctx(d));
  const word = s.word;
  const r = m.action(s, d, { kind: 'stroke', stroke: { c: '#ff0000', w: 5, p: [[0.1, 0.1], [0.5, 0.5]] } }, ctx(d));
  assert(r.silent && r.relay, 'stroke relayed');
  const others = pl.filter(p => p.id !== d);
  assert(m.view(s, others[0].id).word === null && m.view(s, others[0].id).hint.length === word.length, 'hint hidden');
  m.action(s, others[0].id, { kind: 'guess', text: 'nope' }, ctx(others[0].id));
  m.action(s, others[0].id, { kind: 'guess', text: word.toUpperCase() }, ctx(others[0].id));
  m.action(s, others[1].id, { kind: 'guess', text: word }, ctx(others[1].id));
  assert(s.phase === 'turnend', 'all guessed');
  for (let i = 0; i < 40 && s.phase !== 'over'; i++) { now += 100000; m.tick(s, now); }
  assert(s.phase === 'over', 'sketch ends');
  console.log('ok  sketch', JSON.stringify(s.scores));
}
// Draw Phone
{
  const m = G.drawphone, pl = P(4), s = m.create(pl, {}, now);
  for (let k = 0; k < 4; k++) {
    for (const p of pl) {
      const v = m.view(s, p.id);
      if (k > 0) assert(v.source && v.source.by !== p.id, 'gets someone else\'s entry');
      m.action(s, p.id, v.task === 'draw' ? { kind: 'submit', strokes: [{ c: '#000000', w: 4, p: [[0, 0], [1, 1]] }] } : { kind: 'submit', text: `step${k} by ${p.id}` }, ctx(p.id));
    }
  }
  assert(s.phase === 'reveal', 'reveal');
  // each chain: owner wrote first, all 4 players appear once
  for (const c of s.chains) assert(new Set(c.entries.map(e => e.by)).size === 4 && c.entries[0].by === c.owner, 'chain rotation');
  let n = 0; while (s.phase !== 'over' && n++ < 50) m.action(s, 'p0', { kind: 'advance' }, ctx('p0'));
  assert(s.phase === 'over', 'drawphone ends');
  console.log('ok  drawphone');
}
console.log('HUMAN GAMES OK');
