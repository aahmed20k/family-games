// Gem Market: an engine-building gem trading game for 2-4 players.
const COLORS = ['white', 'blue', 'green', 'red', 'black'];
const ALL = [...COLORS, 'gold'];
const WIN_POINTS = 15;
const MAX_TOKENS = 10;
const MAX_RESERVED = 3;

// Card templates. Cost keys are offsets from the card's own color (0 = same color).
// [cost, points]
const TEMPLATES = {
  1: [
    [{ 1: 1, 2: 1, 3: 1, 4: 1 }, 0],
    [{ 1: 1, 2: 2, 3: 1, 4: 1 }, 0],
    [{ 1: 2, 2: 2, 4: 1 }, 0],
    [{ 0: 1, 1: 3, 3: 1 }, 0],
    [{ 2: 2, 3: 1 }, 0],
    [{ 1: 2, 3: 2 }, 0],
    [{ 2: 3 }, 0],
    [{ 3: 4 }, 1],
  ],
  2: [
    [{ 1: 2, 2: 2, 3: 3 }, 1],
    [{ 0: 2, 2: 3, 4: 3 }, 1],
    [{ 1: 1, 2: 4, 3: 2 }, 2],
    [{ 3: 5 }, 2],
    [{ 4: 5, 1: 3 }, 2],
    [{ 0: 6 }, 3],
  ],
  3: [
    [{ 1: 3, 2: 3, 3: 5, 4: 3 }, 3],
    [{ 2: 7 }, 4],
    [{ 0: 3, 2: 6, 3: 3 }, 4],
    [{ 0: 3, 2: 7 }, 5],
  ],
};

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const zero = (keys = ALL) => Object.fromEntries(keys.map(k => [k, 0]));

function buildDecks() {
  let id = 0;
  const decks = { 1: [], 2: [], 3: [] };
  for (const tier of [1, 2, 3]) {
    COLORS.forEach((color, ci) => {
      for (const [tmpl, points] of TEMPLATES[tier]) {
        const cost = zero(COLORS);
        for (const [off, n] of Object.entries(tmpl)) cost[COLORS[(ci + Number(off)) % 5]] += n;
        decks[tier].push({ id: `c${id++}`, tier, color, points, cost });
      }
    });
    shuffle(decks[tier]);
  }
  return decks;
}

function buildNobles(count) {
  const nobles = [];
  COLORS.forEach((c, i) => {
    nobles.push({ id: `n4-${c}`, points: 3, req: { [c]: 4, [COLORS[(i + 1) % 5]]: 4 } });
    nobles.push({ id: `n3-${c}`, points: 3, req: { [c]: 3, [COLORS[(i + 2) % 5]]: 3, [COLORS[(i + 3) % 5]]: 3 } });
  });
  return shuffle(nobles).slice(0, count);
}

function create(players) {
  if (players.length < 2 || players.length > 4) throw new Error('Gem Market is for 2-4 players.');
  const perColor = { 2: 4, 3: 5, 4: 7 }[players.length];
  const bank = zero();
  COLORS.forEach(c => (bank[c] = perColor));
  bank.gold = 5;
  const decks = buildDecks();
  const market = { 1: [], 2: [], 3: [] };
  for (const t of [1, 2, 3]) market[t] = decks[t].splice(0, 4);
  const order = shuffle(players.map(p => p.id));
  return {
    players: order.map(id => {
      const p = players.find(x => x.id === id);
      return { id, name: p.name, tokens: zero(), bonuses: zero(COLORS), cards: [], reserved: [], nobles: [], points: 0 };
    }),
    bank,
    decks,
    market,
    nobles: buildNobles(players.length + 1),
    turn: 0,
    phase: 'play', // play | discard | noble | over
    finalRound: false,
    pendingNobles: [],
    log: [`Game started. ${order.length} players.`],
    lastAction: null,
    winners: [],
  };
}

const tokenCount = p => ALL.reduce((s, c) => s + p.tokens[c], 0);

function payment(p, card) {
  const pay = zero();
  let goldNeeded = 0;
  for (const c of COLORS) {
    const need = Math.max(0, card.cost[c] - p.bonuses[c]);
    const use = Math.min(need, p.tokens[c]);
    pay[c] = use;
    goldNeeded += need - use;
  }
  if (goldNeeded > p.tokens.gold) return null;
  pay.gold = goldNeeded;
  return pay;
}

function log(s, msg) {
  s.log.push(msg);
  if (s.log.length > 40) s.log.shift();
}

function refill(s, tier, index) {
  const next = s.decks[tier].shift();
  if (next) s.market[tier][index] = next;
  else s.market[tier].splice(index, 1, null);
}

function qualifyingNobles(s, p) {
  return s.nobles.filter(n => Object.entries(n.req).every(([c, k]) => p.bonuses[c] >= k));
}

function giveNoble(s, p, noble) {
  s.nobles = s.nobles.filter(n => n.id !== noble.id);
  p.nobles.push(noble);
  p.points += noble.points;
  log(s, `${p.name} was visited by a noble (+${noble.points}).`);
}

// Called after the main action; handles discard, nobles, then passes the turn.
function finishTurn(s) {
  const p = s.players[s.turn];
  if (tokenCount(p) > MAX_TOKENS) { s.phase = 'discard'; return; }
  if (s.phase !== 'noble') {
    const q = qualifyingNobles(s, p);
    if (q.length > 1) { s.phase = 'noble'; s.pendingNobles = q.map(n => n.id); return; }
    if (q.length === 1) giveNoble(s, p, q[0]);
  }
  s.phase = 'play';
  s.pendingNobles = [];
  if (p.points >= WIN_POINTS && !s.finalRound) {
    s.finalRound = true;
    log(s, `${p.name} reached ${WIN_POINTS}! Finishing the round.`);
  }
  const next = (s.turn + 1) % s.players.length;
  if (s.finalRound && next === 0) return endGame(s);
  s.turn = next;
}

function endGame(s) {
  s.phase = 'over';
  const best = Math.max(...s.players.map(p => p.points));
  let top = s.players.filter(p => p.points === best);
  const fewest = Math.min(...top.map(p => p.cards.length));
  top = top.filter(p => p.cards.length === fewest);
  s.winners = top.map(p => p.id);
  log(s, `Game over! ${top.map(p => p.name).join(' & ')} wins with ${best} points.`);
}

function action(s, pid, a) {
  if (s.phase === 'over') throw new Error('The game is over.');
  const p = s.players[s.turn];
  if (p.id !== pid) throw new Error("It's not your turn.");

  if (s.phase === 'discard') {
    if (a.kind !== 'discard') throw new Error('You need to discard tokens first.');
    const d = a.tokens || {};
    let total = 0;
    for (const c of ALL) {
      const n = Math.max(0, Math.floor(d[c] || 0));
      if (n > p.tokens[c]) throw new Error('You do not have those tokens.');
      total += n;
    }
    if (tokenCount(p) - total !== MAX_TOKENS) throw new Error(`Discard down to exactly ${MAX_TOKENS}.`);
    for (const c of ALL) {
      const n = Math.max(0, Math.floor(d[c] || 0));
      p.tokens[c] -= n;
      s.bank[c] += n;
    }
    log(s, `${p.name} returned ${total} token${total > 1 ? 's' : ''}.`);
    s.phase = 'play';
    return finishTurn(s);
  }

  if (s.phase === 'noble') {
    if (a.kind !== 'noble') throw new Error('Choose a noble.');
    if (!s.pendingNobles.includes(a.id)) throw new Error('Pick one of the highlighted nobles.');
    giveNoble(s, p, s.nobles.find(n => n.id === a.id));
    return finishTurn(s);
  }

  switch (a.kind) {
    case 'take': {
      const colors = Array.isArray(a.colors) ? a.colors : [];
      if (!colors.length || colors.some(c => !COLORS.includes(c))) throw new Error('Pick gem colors to take.');
      if (colors.length === 2 && colors[0] === colors[1]) {
        if (s.bank[colors[0]] < 4) throw new Error('You can only take 2 of a color when 4 or more are left.');
        s.bank[colors[0]] -= 2;
        p.tokens[colors[0]] += 2;
        log(s, `${p.name} took 2 ${colors[0]}.`);
      } else {
        if (colors.length > 3 || new Set(colors).size !== colors.length) throw new Error('Take up to 3 different colors, or 2 of the same.');
        if (colors.some(c => s.bank[c] < 1)) throw new Error('One of those colors is empty.');
        const avail = COLORS.filter(c => s.bank[c] > 0).length;
        if (colors.length < Math.min(3, avail)) throw new Error(`Take ${Math.min(3, avail)} different colors (or 2 of one color).`);
        colors.forEach(c => { s.bank[c]--; p.tokens[c]++; });
        log(s, `${p.name} took ${colors.join(', ')}.`);
      }
      s.lastAction = { pid, kind: 'take' };
      return finishTurn(s);
    }

    case 'reserve': {
      if (p.reserved.length >= MAX_RESERVED) throw new Error(`You can only hold ${MAX_RESERVED} reserved cards.`);
      const tier = Number(a.tier);
      if (![1, 2, 3].includes(tier)) throw new Error('Bad tier.');
      let card;
      if (a.index === 'deck') {
        card = s.decks[tier].shift();
        if (!card) throw new Error('That deck is empty.');
        card = { ...card, blind: true };
      } else {
        card = s.market[tier][a.index];
        if (!card) throw new Error('No card there.');
        refill(s, tier, a.index);
      }
      p.reserved.push(card);
      if (s.bank.gold > 0) { s.bank.gold--; p.tokens.gold++; }
      log(s, `${p.name} reserved a tier ${tier} card${a.index === 'deck' ? ' from the deck' : ''}.`);
      s.lastAction = { pid, kind: 'reserve' };
      return finishTurn(s);
    }

    case 'buy': {
      let card, take;
      if (a.from === 'reserved') {
        const i = p.reserved.findIndex(c => c.id === a.id);
        if (i < 0) throw new Error('Not in your reserved cards.');
        card = p.reserved[i];
        take = () => p.reserved.splice(i, 1);
      } else {
        const tier = Number(a.tier);
        card = s.market[tier] && s.market[tier][a.index];
        if (!card) throw new Error('No card there.');
        take = () => refill(s, tier, a.index);
      }
      const pay = payment(p, card);
      if (!pay) throw new Error("You can't afford that card.");
      for (const c of ALL) { p.tokens[c] -= pay[c]; s.bank[c] += pay[c]; }
      take();
      const { blind, ...clean } = card;
      p.cards.push(clean);
      p.bonuses[card.color]++;
      p.points += card.points;
      log(s, `${p.name} bought a ${card.color} card${card.points ? ` (+${card.points})` : ''}.`);
      s.lastAction = { pid, kind: 'buy', card: card.id };
      return finishTurn(s);
    }

    default:
      throw new Error('Unknown move.');
  }
}

function view(s, pid) {
  return {
    phase: s.phase,
    turn: s.turn,
    currentId: s.players[s.turn].id,
    finalRound: s.finalRound,
    bank: s.bank,
    market: s.market,
    deckCounts: { 1: s.decks[1].length, 2: s.decks[2].length, 3: s.decks[3].length },
    nobles: s.nobles,
    pendingNobles: s.phase === 'noble' && s.players[s.turn].id === pid ? s.pendingNobles : [],
    winners: s.winners,
    log: s.log.slice(-8),
    players: s.players.map(p => ({
      id: p.id,
      name: p.name,
      tokens: p.tokens,
      tokenCount: tokenCount(p),
      bonuses: p.bonuses,
      cardCount: p.cards.length,
      cards: p.cards.map(c => ({ id: c.id, color: c.color, points: c.points, tier: c.tier })),
      nobles: p.nobles,
      points: p.points,
      reserved: p.reserved.map(c =>
        p.id === pid || !c.blind ? c : { id: c.id, tier: c.tier, hidden: true }
      ),
    })),
  };
}

// Simple greedy bot: buy the best affordable card, else gather gems toward the cheapest target, else reserve.
function botMove(s, pid) {
  if (s.phase === 'over') return null;
  const p = s.players[s.turn];
  if (p.id !== pid) return null;
  if (s.phase === 'discard') {
    const d = {};
    let over = tokenCount(p) - MAX_TOKENS;
    const order = [...COLORS].sort((a, b) => p.tokens[b] - p.tokens[a]);
    for (const c of order) { const n = Math.min(over, p.tokens[c]); if (n) { d[c] = n; over -= n; } }
    return { kind: 'discard', tokens: d };
  }
  if (s.phase === 'noble') return { kind: 'noble', id: s.pendingNobles[0] };
  const buys = [];
  for (const t of [1, 2, 3]) s.market[t].forEach((c, i) => c && payment(p, c) && buys.push({ c, a: { kind: 'buy', from: 'market', tier: t, index: i } }));
  p.reserved.forEach(c => payment(p, c) && buys.push({ c, a: { kind: 'buy', from: 'reserved', id: c.id }, bonus: 0.5 }));
  if (buys.length) {
    const val = b => b.c.points * 3 + (b.bonus || 0) - Object.values(b.c.cost).reduce((x, y) => x + y, 0) * 0.1 + Math.random() * 0.3;
    return buys.sort((x, y) => val(y) - val(x))[0].a;
  }
  // target the cheapest-to-finish visible card
  const cards = [...s.market[1], ...s.market[2], ...s.market[3], ...p.reserved].filter(Boolean);
  const short = c => COLORS.reduce((n, k) => n + Math.max(0, c.cost[k] - p.bonuses[k] - p.tokens[k]), 0);
  const target = cards.sort((a, b) => short(a) - b.points * 0.5 - (short(b) - a.points * 0.5))[0];
  const need = target ? COLORS.filter(k => target.cost[k] - p.bonuses[k] - p.tokens[k] > 0 && s.bank[k] > 0) : [];
  const avail = COLORS.filter(k => s.bank[k] > 0);
  if (tokenCount(p) <= 8 || avail.length) {
    const picks = [...need, ...avail.filter(k => !need.includes(k)).sort(() => Math.random() - 0.5)].slice(0, Math.min(3, avail.length));
    if (picks.length >= Math.min(3, avail.length) && picks.length) return { kind: 'take', colors: picks };
  }
  if (p.reserved.length < MAX_RESERVED && target && s.market[target.tier] && s.market[target.tier].includes(target)) {
    return { kind: 'reserve', tier: target.tier, index: s.market[target.tier].indexOf(target) };
  }
  if (p.reserved.length < MAX_RESERVED && s.decks[1].length) return { kind: 'reserve', tier: 1, index: 'deck' };
  if (avail.length) return { kind: 'take', colors: avail.slice(0, Math.min(3, avail.length)) };
  return null;
}

module.exports = {
  minPlayers: 2, maxPlayers: 4, create, action, view, botMove, _payment: payment,
  info: { name: 'Gem Market', emoji: '💎', blurb: 'Collect gems, buy cards, attract nobles. First to 15 points.' },
};
