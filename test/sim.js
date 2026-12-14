// Simulated players: plays full Gem Market games and Imposter rounds against a running server.
const { spawn } = require('child_process');
const { io } = require('socket.io-client');
const path = require('path');

const PORT = 3999;
const URL = `http://localhost:${PORT}`;
const COLORS = ['white', 'blue', 'green', 'red', 'black'];
const ALL = [...COLORS, 'gold'];
const sleep = ms => new Promise(r => setTimeout(r, ms));

function client(name) {
  const s = io(URL, { forceNew: true, transports: ['websocket'] });
  const c = { s, name, state: null };
  s.on('state', st => (c.state = st));
  c.emit = (ev, d) => new Promise(r => s.emit(ev, d, r));
  return c;
}

async function waitFor(fn, ms = 3000) {
  const t = Date.now();
  while (Date.now() - t < ms) { const v = fn(); if (v) return v; await sleep(10); }
  throw new Error('timeout waiting');
}

function affordable(p, card) {
  let gold = 0;
  for (const c of COLORS) gold += Math.max(0, card.cost[c] - p.bonuses[c] - p.tokens[c]);
  return gold <= p.tokens.gold;
}

function chooseGemMove(g, me) {
  if (g.phase === 'discard') {
    const d = {}; let over = me.tokenCount - 10;
    for (const c of ALL) { const n = Math.min(over, me.tokens[c]); if (n) { d[c] = n; over -= n; } }
    return { kind: 'discard', tokens: d };
  }
  if (g.phase === 'noble') return { kind: 'noble', id: g.pendingNobles[0] };
  // buy best affordable
  const opts = [];
  for (const t of [1, 2, 3]) g.market[t].forEach((c, i) => c && affordable(me, c) && opts.push([c.points + Math.random(), { kind: 'buy', from: 'market', tier: t, index: i }]));
  me.reserved.forEach(c => !c.hidden && affordable(me, c) && opts.push([c.points + 0.5 + Math.random(), { kind: 'buy', from: 'reserved', id: c.id }]));
  if (opts.length) return opts.sort((a, b) => b[0] - a[0])[0][1];
  const avail = COLORS.filter(c => g.bank[c] > 0);
  if (avail.length >= 3 && Math.random() < 0.8) return { kind: 'take', colors: avail.sort(() => Math.random() - 0.5).slice(0, 3) };
  const two = COLORS.find(c => g.bank[c] >= 4);
  if (two && Math.random() < 0.5) return { kind: 'take', colors: [two, two] };
  if (me.reserved.length < 3) {
    const t = 1 + Math.floor(Math.random() * 3);
    if (Math.random() < 0.2 && g.deckCounts[t]) return { kind: 'reserve', tier: t, index: 'deck' };
    const i = g.market[t].findIndex(Boolean);
    if (i >= 0) return { kind: 'reserve', tier: t, index: i };
  }
  if (avail.length) return { kind: 'take', colors: avail.slice(0, Math.min(3, avail.length)) };
  return null;
}

async function playGems(players) {
  const host = players[0];
  let r = await host.emit('start_game', { type: 'gems' });
  if (!r.ok) throw new Error(r.error);
  await waitFor(() => players.every(p => p.state.game?.type === 'gems'));
  let moves = 0, stuck = 0;
  while (true) {
    await sleep(2);
    const g = host.state.game;
    if (g.phase === 'over') break;
    const cur = players.find(p => p.state.you === g.currentId);
    const me = cur.state.game.players.find(p => p.id === cur.state.you);
    const mv = chooseGemMove(cur.state.game, me);
    if (!mv) { stuck++; if (stuck > 50) throw new Error('stuck'); continue; }
    const before = JSON.stringify(host.state.game.log);
    r = await cur.emit('action', mv);
    if (!r.ok) throw new Error(`Rejected ${JSON.stringify(mv)}: ${r.error}`);
    await waitFor(() => JSON.stringify(host.state.game.log) !== before || host.state.game.phase !== g.phase || host.state.game.turn !== g.turn);
    moves++;
    if (moves > 2000) throw new Error('game too long');
    // invariants
    const gg = host.state.game;
    for (const c of ALL) {
      const total = gg.bank[c] + gg.players.reduce((s, p) => s + p.tokens[c], 0);
      const expect = c === 'gold' ? 5 : { 2: 4, 3: 5, 4: 7 }[gg.players.length];
      if (total !== expect) throw new Error(`token leak ${c}: ${total} vs ${expect}`);
    }
    if (gg.phase === 'play' && gg.players.some(p => p.tokenCount > 10)) throw new Error('over 10 tokens');
  }
  const g = host.state.game;
  // privacy check: opponents' blind reserves are hidden
  for (const p of players) for (const op of p.state.game.players) if (op.id !== p.state.you) for (const c of op.reserved) if (c.cost && c.blind) throw new Error('blind reserve leaked');
  console.log(`  gems ${players.length}p: ${moves} moves, winner ${g.winners.map(id => g.players.find(p => p.id === id).name)} with ${Math.max(...g.players.map(p => p.points))} pts`);
  await host.emit('end_game');
}

async function playImposter(players, mode) {
  const host = players[0];
  let r = await host.emit('start_game', { type: 'imposter', options: { mode, category: 'Random' } });
  if (!r.ok) throw new Error(r.error);
  await waitFor(() => players.every(p => p.state.game?.type === 'imposter'));
  for (let round = 0; round < 3; round++) {
    const views = players.map(p => p.state.game.you);
    const imps = views.filter(v => v.imposter).length;
    if (imps !== 1) throw new Error('expected 1 imposter');
    const words = new Set(views.filter(v => !v.imposter).map(v => v.word));
    if (words.size !== 1) throw new Error('non-imposters disagree on word');
    if (views.find(v => v.imposter).word) throw new Error('imposter can see word');
    for (const p of players) await p.emit('action', { kind: 'seen' });
    await waitFor(() => host.state.game.phase === 'clues');
    if (mode === 'typed') {
      for (let i = 0; i < players.length; i++) {
        const turn = host.state.game.clueTurnId;
        const p = players.find(x => x.state.you === turn);
        r = await p.emit('action', { kind: 'clue', text: 'hmm' + i });
        if (!r.ok) throw new Error(r.error);
        await waitFor(() => host.state.game.clues.length === i + 1);
      }
    }
    await host.emit('action', { kind: 'advance' });
    await waitFor(() => host.state.game.phase === 'vote');
    const impId = players.find(p => p.state.game.you.imposter).state.you;
    for (const p of players) {
      const target = p.state.you === impId ? players.find(x => x.state.you !== impId).state.you : impId;
      await p.emit('action', { kind: 'vote', target });
    }
    await waitFor(() => ['guess', 'results'].includes(host.state.game.phase));
    if (host.state.game.phase === 'guess') {
      const imp = players.find(p => p.state.you === impId);
      await imp.emit('action', { kind: 'guess', text: 'banana' });
    }
    await waitFor(() => host.state.game.phase === 'results');
    const rev = host.state.game.reveal;
    if (!rev.caught) throw new Error('imposter should be caught');
    console.log(`  imposter ${mode} round ${round + 1}: word "${rev.word}", caught=${rev.caught}, scores ${JSON.stringify(Object.values(host.state.game.scores))}`);
    const prevRound = host.state.game.round;
    await host.emit('action', { kind: 'next_round' });
    await waitFor(() => host.state.game.round === prevRound + 1 && players.every(p => p.state.game.round === prevRound + 1));
  }
  await host.emit('end_game');
}

(async () => {
  const srv = spawn('node', [path.join(__dirname, '..', 'server.js')], { env: { ...process.env, PORT }, stdio: 'inherit' });
  await sleep(700);
  try {
    // room + join + reconnect
    const a = client('Ibrahim');
    let r = await a.emit('create_room', { name: 'Ibrahim' });
    const code = r.code;
    const others = ['Mom', 'Dad', 'Hamza', 'Yusuf'].map(client);
    for (const o of others) { r = await o.emit('join_room', { code, name: o.name }); o.token = r.token; }
    await waitFor(() => a.state && a.state.players.length === 5);
    console.log(`  room ${code} with ${a.state.players.length} players`);

    // reconnect test
    const yusuf = others[3];
    yusuf.s.disconnect();
    await waitFor(() => a.state.players.find(p => p.name === 'Yusuf').connected === false);
    const y2 = client('Yusuf');
    r = await y2.emit('join_room', { code, token: yusuf.token });
    await waitFor(() => a.state.players.find(p => p.name === 'Yusuf').connected && a.state.players.length === 5);
    console.log('  reconnect with token: ok');
    others[3] = y2;

    const all = [a, ...others];
    await playImposter(all, 'typed');
    await playImposter(all, 'spoken');

    // gems needs 2-4 connected: drop extras
    r = await a.emit('start_game', { type: 'gems' });
    if (r.ok) throw new Error('gems should reject 5 players');
    for (const n of [2, 3, 4]) {
      const extra = all.slice(n);
      for (const e of extra) await e.emit('leave_room');
      await waitFor(() => a.state.players.length === n);
      await playGems(all.slice(0, n));
      for (const e of extra) { const rr = await e.emit('join_room', { code, name: e.name }); }
      await waitFor(() => a.state.players.length === 5);
    }
    console.log('ALL TESTS PASSED');
  } catch (e) {
    console.error('TEST FAILED:', e);
    process.exitCode = 1;
  } finally {
    srv.kill();
    process.exit();
  }
})();
