// Shedding card games: Color Clash (Uno-style) and Crazy Eights. First to empty their hand wins the round.
const { shuffle } = require('./util');

const CC_COLORS = ['red', 'yellow', 'green', 'blue'];
const SUITS = ['S', 'H', 'D', 'C'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

function ccDeck() {
  let id = 0;
  const d = [];
  for (const color of CC_COLORS) {
    d.push({ id: id++, color, value: '0' });
    for (const v of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'reverse', 'draw2']) {
      d.push({ id: id++, color, value: v }, { id: id++, color, value: v });
    }
  }
  for (let i = 0; i < 4; i++) d.push({ id: id++, color: 'wild', value: 'wild' }, { id: id++, color: 'wild', value: 'wild4' });
  return shuffle(d);
}
function c8Deck() {
  let id = 0;
  const d = [];
  for (const s of SUITS) for (const r of RANKS) d.push({ id: id++, color: s, value: r });
  return shuffle(d);
}

const VARIANTS = {
  colorclash: {
    deck: ccDeck,
    handSize: () => 7,
    isWild: c => c.color === 'wild',
    colors: CC_COLORS,
    okStart: c => /^\d$/.test(c.value),
    points: c => (/^\d$/.test(c.value) ? +c.value : c.color === 'wild' ? 50 : 20),
  },
  crazy8: {
    deck: c8Deck,
    handSize: n => (n === 2 ? 7 : 5),
    isWild: c => c.value === '8',
    colors: SUITS,
    okStart: c => c.value !== '8',
    points: c => (c.value === '8' ? 50 : ['J', 'Q', 'K', '10'].includes(c.value) ? 10 : c.value === 'A' ? 1 : +c.value),
  },
};

function makeModule(kind, info) {
  const V = VARIANTS[kind];

  function create(players) {
    const s = {
      kind,
      order: shuffle(players.map(p => p.id)),
      names: Object.fromEntries(players.map(p => [p.id, p.name])),
      scores: Object.fromEntries(players.map(p => [p.id, 0])),
      round: 0,
      dealer: 0,
    };
    deal(s);
    return s;
  }

  function deal(s) {
    s.round++;
    s.deck = V.deck();
    s.hands = {};
    for (const id of s.order) s.hands[id] = s.deck.splice(0, V.handSize(s.order.length));
    let top;
    while (true) {
      top = s.deck.shift();
      if (V.okStart(top)) break;
      s.deck.push(top);
    }
    s.discard = [top];
    s.color = top.color;
    s.dir = 1;
    s.turn = (s.dealer + 1) % s.order.length;
    s.dealer = (s.dealer + 1) % s.order.length;
    s.drew = false;
    s.phase = 'play';
    s.winner = null;
    s.log = [`Round ${s.round}. ${s.names[s.order[s.turn]]} starts.`];
  }

  const top = s => s.discard[s.discard.length - 1];
  const canPlay = (s, c) => V.isWild(c) || c.color === s.color || c.value === top(s).value;
  const step = (s, n = 1) => (s.turn = (s.turn + s.dir * n + s.order.length * 4) % s.order.length);

  function draw(s, pid, n) {
    const got = [];
    for (let i = 0; i < n; i++) {
      if (!s.deck.length) {
        const t = s.discard.pop();
        s.deck = shuffle(s.discard);
        s.discard = [t];
        if (!s.deck.length) break;
      }
      got.push(s.deck.shift());
    }
    s.hands[pid].push(...got);
    return got;
  }

  function log(s, m) { s.log.push(m); if (s.log.length > 30) s.log.shift(); }

  function action(s, pid, a, ctx) {
    if (a.kind === 'nextround') {
      if (!ctx.isHost) throw new Error('Only the host can deal again.');
      if (s.phase !== 'roundover') throw new Error('Round still going.');
      return deal(s);
    }
    if (s.phase !== 'play') throw new Error('Round is over.');
    if (s.order[s.turn] !== pid) throw new Error("It's not your turn.");
    const hand = s.hands[pid];

    if (a.kind === 'draw') {
      if (s.drew) throw new Error('You already drew. Play it or pass.');
      const [c] = draw(s, pid, 1);
      s.drew = true;
      log(s, `${s.names[pid]} drew a card.`);
      if (!c || !canPlay(s, c)) { s.drew = false; step(s); }
      else s.drawnId = c.id;
      return;
    }
    if (a.kind === 'pass') {
      if (!s.drew) throw new Error('Draw a card first.');
      s.drew = false;
      step(s);
      return;
    }
    if (a.kind !== 'play') throw new Error('Unknown move.');
    const idx = hand.findIndex(c => c.id === a.id);
    if (idx < 0) throw new Error('Not in your hand.');
    const card = hand[idx];
    if (s.drew && card.id !== s.drawnId) throw new Error('You can only play the card you just drew.');
    if (!canPlay(s, card)) throw new Error("That card doesn't match.");
    if (V.isWild(card) && !V.colors.includes(a.color)) throw new Error('Choose a color.');
    hand.splice(idx, 1);
    s.discard.push(card);
    s.color = V.isWild(card) ? a.color : card.color;
    s.drew = false;
    log(s, `${s.names[pid]} played ${label(card)}${V.isWild(card) ? ` → ${a.color}` : ''}.`);

    if (!hand.length) {
      let pts = 0;
      for (const id of s.order) for (const c of s.hands[id]) pts += V.points(c);
      s.scores[pid] += pts;
      s.winner = pid;
      s.phase = 'roundover';
      log(s, `${s.names[pid]} wins the round (+${pts})!`);
      return;
    }

    if (kind === 'colorclash') {
      const n = s.order.length;
      if (card.value === 'reverse') { s.dir *= -1; if (n === 2) step(s); }
      if (card.value === 'skip') step(s);
      if (card.value === 'draw2' || card.value === 'wild4') {
        step(s);
        const victim = s.order[s.turn];
        draw(s, victim, card.value === 'draw2' ? 2 : 4);
        log(s, `${s.names[victim]} draws ${card.value === 'draw2' ? 2 : 4} and is skipped.`);
      }
    }
    step(s);
  }

  function botMove(s, pid) {
    if (s.phase !== 'play' || s.order[s.turn] !== pid) return null;
    const hand = s.hands[pid];
    let options = hand.filter(c => canPlay(s, c));
    if (s.drew) options = options.filter(c => c.id === s.drawnId);
    if (!options.length) return s.drew ? { kind: 'pass' } : { kind: 'draw' };
    const nonWild = options.filter(c => !V.isWild(c));
    const card = (nonWild.length ? nonWild : options).sort((a, b) => V.points(b) - V.points(a))[0];
    const counts = {};
    hand.forEach(c => !V.isWild(c) && (counts[c.color] = (counts[c.color] || 0) + 1));
    const color = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0] || V.colors[0];
    return { kind: 'play', id: card.id, color };
  }

  function view(s, pid) {
    const mine = s.hands[pid] || [];
    return {
      phase: s.phase,
      variant: kind,
      round: s.round,
      order: s.order,
      names: s.names,
      turnId: s.order[s.turn],
      dir: s.dir,
      top: top(s),
      color: s.color,
      colors: V.colors,
      deckCount: s.deck.length,
      drew: s.order[s.turn] === pid ? s.drew : false,
      drawnId: s.order[s.turn] === pid && s.drew ? s.drawnId : null,
      hand: mine.map(c => ({ ...c, ok: s.phase === 'play' && s.order[s.turn] === pid && canPlay(s, c) && (!s.drew || c.id === s.drawnId), wild: V.isWild(c) })),
      counts: Object.fromEntries(s.order.map(id => [id, s.hands[id].length])),
      winner: s.winner,
      scores: s.scores,
      log: s.log.slice(-5),
    };
  }

  return { minPlayers: 2, maxPlayers: kind === 'colorclash' ? 10 : 6, create, action, view, botMove, info };
}

function label(c) {
  const names = { skip: 'Skip', reverse: 'Reverse', draw2: '+2', wild: 'Wild', wild4: 'Wild +4' };
  if (names[c.value]) return c.color === 'wild' ? names[c.value] : `${c.color} ${names[c.value]}`;
  if (SUITS.includes(c.color)) return `${c.value}${{ S: '♠', H: '♥', D: '♦', C: '♣' }[c.color]}`;
  return `${c.color} ${c.value}`;
}

module.exports = {
  colorclash: makeModule('colorclash', { name: 'Color Clash', emoji: '🃏', blurb: 'Match color or number, hit them with +2s and skips. First out wins.' }),
  crazy8: makeModule('crazy8', { name: 'Crazy Eights', emoji: '8️⃣', blurb: 'Classic card game. Match suit or rank; eights are wild.' }),
};
