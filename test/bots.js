// In-process test: bots play every bot-capable game to the end (no network).
const GAMES = require('../games');

function run(type, n, options = {}, maxSteps = 20000) {
  const mod = GAMES[type];
  const players = Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'Bot' + i, bot: true }));
  let now = 1_000_000;
  const s = mod.create(players, options, now);
  const ctx = id => ({ isHost: id === 'p0', now, players });
  let steps = 0, idle = 0, hostAdv = 0, streak = 0;
  const realNow = Date.now;
  Date.now = () => now; // tricks.js pause uses Date.now
  try {
    while (steps++ < maxSteps) {
      const v = mod.view(s, 'p0');
      if (v.phase === 'over') break;
      if (type === 'imposter' && s.round > 4) break;
      let acted = false;
      for (const p of players) {
        const a = mod.botMove(s, p.id, now);
        if (!a) continue;
        mod.action(s, p.id, a, ctx(p.id));
        acted = true;
        break;
      }
      now += 700;
      if (mod.tick && mod.tick(s, now, ctx('p0'))) acted = true;
      if (acted) { streak = 0; continue; }
      if (++streak < 4) { now += 3000; continue; }
      streak = 0;
      {
        idle++;
        // host advances things that wait on a host tap (reveal screens, next hand...)
        const nextKinds = ['advance', 'nextround', 'nexthand', 'begin', 'next_round'];
        let ok = false;
        for (const k of nextKinds) {
          try { mod.action(s, 'p0', { kind: k }, ctx('p0')); ok = true; hostAdv++; break; } catch (e) {}
        }
        if (!ok) now += 5000;
        if (idle > 3000) throw new Error('stuck in phase ' + v.phase);
         // imposter has no end; 4 rounds is plenty
        if ((type === 'colorclash' || type === 'crazy8') && v.round > 3) break;
      }
    }
  } finally { Date.now = realNow; }
  if (steps >= maxSteps) throw new Error('too many steps');
  const v = mod.view(s, 'p0');
  return { steps, phase: v.phase, scores: v.scores };
}

const plan = [
  ['imposter', 5, { mode: 'typed' }], ['wyr', 4], ['likely', 4], ['trivia', 3], ['bluff', 4], ['samepage', 4],
  ['wordspies', 4], ['wordspies', 6], ['colorclash', 2], ['colorclash', 5], ['crazy8', 4], ['hearts', 4], ['spades', 4],
  ['gems', 2], ['gems', 4],
  ['ludo', 2], ['ludo', 4], ['mafia', 5], ['mafia', 9], ['holdem', 2], ['holdem', 6],
];
let fail = 0;
for (const [t, n, o] of plan) {
  for (let k = 0; k < 5; k++) {
    try {
      const r = run(t, n, o);
      if (k === 0) console.log(`ok  ${t} ${n}p  ${r.steps} steps  ${r.phase}  ${JSON.stringify(r.scores)}`);
    } catch (e) { fail++; console.log(`FAIL ${t} ${n}p: ${e.stack.split('\n').slice(0, 3).join(' | ')}`); break; }
  }
}
console.log(fail ? `${fail} FAILED` : 'ALL BOT GAMES OK');
process.exitCode = fail ? 1 : 0;
