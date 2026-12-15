// Texas Hold'em with play chips. No-limit, side pots, bots. Last player with chips wins.
const { shuffle } = require('./util');

const SUITS = ['S', 'H', 'D', 'C'];
const RN = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
const CAT_NAMES = ['High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush'];
const RESULT_MS = 6000;

function newDeck() {
  const d = [];
  for (const s of SUITS) for (let r = 2; r <= 14; r++) d.push({ r, s, id: s + r, label: (RN[r] || r) + { S: '♠', H: '♥', D: '♦', C: '♣' }[s] });
  return shuffle(d);
}

// ---- hand evaluation ----
function eval5(cards) {
  const rs = cards.map(c => c.r).sort((a, b) => b - a);
  const flush = cards.every(c => c.s === cards[0].s);
  const uniq = [...new Set(rs)];
  let straightHigh = 0;
  if (uniq.length === 5) {
    if (rs[0] - rs[4] === 4) straightHigh = rs[0];
    else if (rs.join() === '14,5,4,3,2') straightHigh = 5;
  }
  const counts = {};
  rs.forEach(r => (counts[r] = (counts[r] || 0) + 1));
  const groups = Object.entries(counts).map(([r, c]) => [c, +r]).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  const byGroup = groups.map(g => g[1]);
  if (straightHigh && flush) return [8, straightHigh];
  if (groups[0][0] === 4) return [7, ...byGroup];
  if (groups[0][0] === 3 && groups[1][0] === 2) return [6, ...byGroup];
  if (flush) return [5, ...rs];
  if (straightHigh) return [4, straightHigh];
  if (groups[0][0] === 3) return [3, ...byGroup];
  if (groups[0][0] === 2 && groups[1][0] === 2) return [2, ...byGroup];
  if (groups[0][0] === 2) return [1, ...byGroup];
  return [0, ...rs];
}
const cmp = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i++) { const d = (a[i] || 0) - (b[i] || 0); if (d) return d; } return 0; };
function best(cards) {
  let top = null;
  const n = cards.length;
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
    const five = cards.filter((_, i) => i !== a && i !== b);
    if (five.length !== 5) continue;
    const v = eval5(five);
    if (!top || cmp(v, top) > 0) top = v;
  }
  if (n === 5) top = eval5(cards);
  if (n === 6) { for (let a = 0; a < 6; a++) { const v = eval5(cards.filter((_, i) => i !== a)); if (!top || cmp(v, top) > 0) top = v; } }
  return top;
}

// ---- game ----
function create(players, options = {}) {
  if (players.length < 2 || players.length > 9) throw new Error("Hold'em is for 2-9 players.");
  const chips = Math.min(100000, Math.max(100, Number(options.chips) || 1000));
  const bb = Math.max(2, Number(options.bb) || Math.round(chips / 50));
  const s = {
    players: shuffle(players.map(p => ({ id: p.id, name: p.name, chips, bet: 0, total: 0, folded: false, allIn: false, cards: [] }))),
    sb: Math.floor(bb / 2),
    bb,
    dealer: -1,
    hand: 0,
    log: [],
  };
  startHand(s);
  return s;
}

const inHand = s => s.players.filter(p => p.inHand && !p.folded);
const canAct = p => p.inHand && !p.folded && !p.allIn;
function log(s, m) { s.log.push(m); if (s.log.length > 30) s.log.shift(); }

function nextIdx(s, from, pred) {
  const n = s.players.length;
  for (let k = 1; k <= n; k++) { const i = (from + k) % n; if (pred(s.players[i])) return i; }
  return -1;
}

function put(s, p, amt) {
  amt = Math.min(amt, p.chips);
  p.chips -= amt; p.bet += amt; p.total += amt;
  if (p.chips === 0) p.allIn = true;
  return amt;
}

function startHand(s) {
  const live = s.players.filter(p => p.chips > 0);
  if (live.length < 2) { s.phase = 'over'; s.winner = live[0] && live[0].id; return; }
  s.hand++;
  if (s.hand > 1 && (s.hand - 1) % 15 === 0) { s.bb *= 2; s.sb = Math.floor(s.bb / 2); log(s, `Blinds go up to ${s.sb}/${s.bb}.`); }
  s.deck = newDeck();
  s.board = [];
  s.results = null;
  for (const p of s.players) Object.assign(p, { bet: 0, total: 0, folded: false, allIn: false, cards: [], inHand: p.chips > 0, shown: false });
  s.dealer = nextIdx(s, s.dealer, p => p.inHand);
  const headsUp = live.length === 2;
  const sbI = headsUp ? s.dealer : nextIdx(s, s.dealer, p => p.inHand);
  const bbI = nextIdx(s, sbI, p => p.inHand);
  s.sbI = sbI; s.bbI = bbI;
  put(s, s.players[sbI], s.sb);
  put(s, s.players[bbI], s.bb);
  for (const p of s.players) if (p.inHand) p.cards = [s.deck.pop(), s.deck.pop()];
  s.raises = 0;
  s.street = 0; // 0 preflop, 1 flop, 2 turn, 3 river
  s.currentBet = Math.max(s.players[sbI].bet, s.players[bbI].bet);
  s.minRaise = s.bb;
  s.phase = 'bet';
  s.need = new Set(s.players.filter(canAct).map(p => p.id));
  s.cur = nextIdx(s, bbI, p => canAct(p));
  log(s, `Hand ${s.hand}. ${s.players[s.dealer].name} deals. Blinds ${s.sb}/${s.bb}.`);
  if (s.need.size === 0 || (s.need.size === 1 && s.players[s.cur].bet >= s.currentBet)) runOut(s);
}

function afterAction(s) {
  if (inHand(s).length === 1) return awardSingle(s);
  if (s.need.size === 0) return nextStreet(s);
  s.cur = nextIdx(s, s.cur, p => s.need.has(p.id));
}

function nextStreet(s) {
  for (const p of s.players) p.bet = 0;
  s.currentBet = 0;
  s.minRaise = s.bb;
  s.raises = 0;
  if (s.street === 3) return showdown(s);
  s.street++;
  s.deck.pop(); // burn
  if (s.street === 1) s.board.push(s.deck.pop(), s.deck.pop(), s.deck.pop());
  else s.board.push(s.deck.pop());
  const actors = s.players.filter(canAct);
  if (actors.length <= 1) return nextStreet(s);
  s.need = new Set(actors.map(p => p.id));
  s.cur = nextIdx(s, s.dealer, p => s.need.has(p.id));
}

function runOut(s) {
  while (s.street < 3) {
    s.street++;
    s.deck.pop();
    if (s.street === 1) s.board.push(s.deck.pop(), s.deck.pop(), s.deck.pop());
    else s.board.push(s.deck.pop());
  }
  showdown(s);
}

function finish(s, payouts, shown) {
  for (const [id, amt] of Object.entries(payouts)) s.players.find(p => p.id === id).chips += amt;
  s.results = { payouts, shown };
  s.phase = 'result';
  s.resultAt = Date.now();
}

function awardSingle(s) {
  const w = inHand(s)[0];
  const pot = s.players.reduce((n, p) => n + p.total, 0);
  log(s, `${w.name} wins ${pot} (everyone else folded).`);
  finish(s, { [w.id]: pot }, {});
}

function showdown(s) {
  const contenders = inHand(s);
  const shown = {};
  for (const p of contenders) {
    const v = best([...p.cards, ...s.board]);
    shown[p.id] = { rank: v, name: CAT_NAMES[v[0]] };
    p.shown = true;
  }
  const levels = [...new Set(s.players.map(p => p.total).filter(t => t > 0))].sort((a, b) => a - b);
  const payouts = {};
  let prev = 0;
  for (const L of levels) {
    const slice = s.players.reduce((n, p) => n + Math.max(0, Math.min(p.total, L) - prev), 0);
    let elig = contenders.filter(p => p.total >= L);
    if (!elig.length) elig = contenders.filter(p => p.total === Math.max(...contenders.map(x => x.total)));
    const top = elig.reduce((b, p) => (!b || cmp(shown[p.id].rank, b) > 0 ? shown[p.id].rank : b), null);
    const winners = elig.filter(p => cmp(shown[p.id].rank, top) === 0);
    const share = Math.floor(slice / winners.length);
    winners.forEach(w => (payouts[w.id] = (payouts[w.id] || 0) + share));
    const extra = slice - share * winners.length;
    if (extra) {
      const first = s.players[nextIdx(s, s.dealer, p => winners.includes(p))];
      payouts[first.id] += extra;
    }
    prev = L;
  }
  for (const [id, amt] of Object.entries(payouts)) {
    const p = s.players.find(x => x.id === id);
    log(s, `${p.name} wins ${amt} with ${shown[id].name.toLowerCase()}.`);
  }
  finish(s, payouts, shown);
}

function action(s, pid, a, ctx) {
  if (a.kind === 'next') {
    if (!ctx.isHost || s.phase !== 'result') throw new Error('Not now.');
    return startHand(s);
  }
  if (s.phase !== 'bet') throw new Error('Wait for the next hand.');
  const p = s.players[s.cur];
  if (p.id !== pid) throw new Error("It's not your turn.");
  const toCall = s.currentBet - p.bet;
  switch (a.kind) {
    case 'fold':
      p.folded = true;
      log(s, `${p.name} folds.`);
      break;
    case 'check':
      if (toCall > 0) throw new Error(`You need to call ${toCall} or fold.`);
      log(s, `${p.name} checks.`);
      break;
    case 'call': {
      if (toCall <= 0) throw new Error('Nothing to call. Check instead.');
      const amt = put(s, p, toCall);
      log(s, `${p.name} ${p.allIn ? 'calls all-in' : 'calls'} ${amt}.`);
      break;
    }
    case 'raise':
    case 'allin': {
      const max = p.bet + p.chips;
      let to = a.kind === 'allin' ? max : Math.floor(Number(a.to));
      if (!(to > s.currentBet)) throw new Error('Raise higher than the current bet.');
      if (to > max) throw new Error("You don't have that many chips.");
      if (to < s.currentBet + s.minRaise && to < max) throw new Error(`Minimum raise is to ${s.currentBet + s.minRaise}.`);
      put(s, p, to - p.bet);
      if (to - s.currentBet >= s.minRaise) s.minRaise = to - s.currentBet;
      const opened = s.currentBet === 0;
      s.currentBet = to;
      s.raises++;
      s.need = new Set(s.players.filter(x => canAct(x) && x.id !== p.id).map(x => x.id));
      log(s, `${p.name} ${p.allIn ? 'goes all-in for' : opened ? 'bets' : 'raises to'} ${to}.`);
      s.need.delete(p.id);
      return afterAction(s);
    }
    default:
      throw new Error('Unknown move.');
  }
  s.need.delete(p.id);
  afterAction(s);
}

function tick(s, now) {
  if (s.phase === 'result' && now - s.resultAt >= RESULT_MS) { startHand(s); return true; }
  return false;
}

// ---- bots ----
function preflopStrength(c) {
  const [a, b] = c[0].r >= c[1].r ? c : [c[1], c[0]];
  let v = (a.r + b.r) / 28;
  if (a.r === b.r) v = 0.55 + a.r / 30;
  if (a.s === b.s) v += 0.06;
  if (a.r - b.r === 1) v += 0.04;
  if (a.r === 14) v += 0.08;
  return Math.min(1, v);
}
function postStrength(p, board) {
  const v = best([...p.cards, ...board]);
  const boardV = board.length >= 5 ? best(board) : eval5Partial(board);
  if (v[0] >= 4) return 0.9;
  if (v[0] === 3) return 0.8;
  if (v[0] === 2) return boardV[0] >= 2 ? 0.45 : 0.7;
  if (v[0] === 1) {
    if (boardV[0] >= 1) return 0.25;
    const top = Math.max(...board.map(c => c.r));
    return v[1] >= top ? 0.6 : 0.4;
  }
  const flushDraw = SUITS.some(su => [...p.cards, ...board].filter(c => c.s === su).length === 4);
  return flushDraw && board.length < 5 ? 0.35 : 0.12 + Math.max(...p.cards.map(c => c.r)) / 140;
}
function eval5Partial(board) {
  const counts = {};
  board.forEach(c => (counts[c.r] = (counts[c.r] || 0) + 1));
  const m = Math.max(...Object.values(counts));
  return [m >= 3 ? 3 : m === 2 ? 1 : 0];
}

function botMove(s, pid) {
  if (s.phase !== 'bet') return null;
  const p = s.players[s.cur];
  if (!p || p.id !== pid) return null;
  const toCall = s.currentBet - p.bet;
  const pot = s.players.reduce((n, x) => n + x.total, 0);
  const st = s.street === 0 ? preflopStrength(p.cards) : postStrength(p, s.board);
  const r = Math.random();
  const raiseTo = Math.min(p.bet + p.chips, s.currentBet + Math.max(s.minRaise, Math.round(pot * (0.4 + r * 0.4))));
  const canRaise = p.chips > toCall && (s.raises < 2 || st > 0.88);
  if ((st > 0.75 || (r < 0.06 && toCall === 0)) && canRaise) {
    if (raiseTo >= p.bet + p.chips) return { kind: 'allin' };
    return { kind: 'raise', to: raiseTo };
  }
  if (toCall === 0) return { kind: 'check' };
  const price = toCall / (pot + toCall);
  const big = toCall > p.chips * 0.4;
  if (big && st < 0.7) return { kind: 'fold' };
  if (st > 0.55 || (st > 0.35 && price < 0.3) || (toCall <= s.bb && r < 0.6)) return { kind: 'call' };
  return { kind: 'fold' };
}

function view(s, pid) {
  const me = s.players.find(p => p.id === pid);
  const cur = s.phase === 'bet' ? s.players[s.cur] : null;
  const pot = s.players.reduce((n, p) => n + p.total, 0);
  return {
    phase: s.phase,
    hand: s.hand,
    sb: s.sb, bb: s.bb,
    board: s.board || [],
    pot,
    currentId: cur ? cur.id : null,
    players: s.players.map((p, i) => ({
      id: p.id, name: p.name, chips: p.chips, bet: p.bet, total: p.total, folded: p.folded, allIn: p.allIn, inHand: p.inHand,
      dealer: i === s.dealer, sb: i === s.sbI, bb: i === s.bbI,
      cards: p.id === pid || (s.phase === 'result' && p.shown) ? p.cards : p.inHand ? [null, null] : [],
      handName: s.results && s.results.shown[p.id] ? s.results.shown[p.id].name : null,
      won: s.results ? s.results.payouts[p.id] || 0 : 0,
    })),
    me: me ? {
      toCall: Math.max(0, s.currentBet - me.bet),
      minTo: Math.min(me.bet + me.chips, s.currentBet + s.minRaise),
      maxTo: me.bet + me.chips,
      bet: me.bet,
      chips: me.chips,
      made: me.cards && me.cards.length && s.board.length >= 3 ? CAT_NAMES[best([...me.cards, ...s.board])[0]] : null,
    } : null,
    resultAt: s.resultAt ? s.resultAt + RESULT_MS : null,
    winner: s.winner || null,
    log: s.log.slice(-6),
  };
}

module.exports = {
  minPlayers: 2, maxPlayers: 9, create, action, view, tick, botMove, _best: best, _cmp: cmp,
  info: { name: "Texas Hold'em", emoji: '♣️', blurb: 'No-limit poker with play chips. Last one with chips wins.' },
};
