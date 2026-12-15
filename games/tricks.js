// Trick-taking card games: Hearts and Spades (always 4 seats; bots fill empty ones).
const { shuffle } = require('./util');

const SUITS = ['C', 'D', 'S', 'H'];
const RANK_NAMES = { 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };
const PAUSE_MS = 1500;

function newDeck() {
  const d = [];
  for (const s of SUITS) for (let r = 2; r <= 14; r++) d.push({ id: s + r, s, r });
  return shuffle(d);
}
const sortHand = h => h.sort((a, b) => SUITS.indexOf(a.s) - SUITS.indexOf(b.s) || a.r - b.r);
const label = c => (RANK_NAMES[c.r] || c.r) + { S: '♠', H: '♥', D: '♦', C: '♣' }[c.s];

function winnerOf(trick, trump) {
  const led = trick[0].card.s;
  let best = trick[0];
  for (const t of trick.slice(1)) {
    const c = t.card, b = best.card;
    if (trump && c.s === trump && b.s !== trump) best = t;
    else if (c.s === b.s && c.r > b.r && (c.s === led || c.s === trump)) best = t;
  }
  return best;
}

function makeModule(kind, info) {
  const HEARTS = kind === 'hearts';
  const trump = HEARTS ? null : 'S';

  function create(players, options = {}) {
    if (players.length !== 4) throw new Error('Needs exactly 4 players. Add bots to fill seats.');
    const seats = HEARTS ? shuffle(players.map(p => p.id)) : players.map(p => p.id);
    const s = {
      seats,
      names: Object.fromEntries(players.map(p => [p.id, p.name])),
      scores: HEARTS ? Object.fromEntries(seats.map(id => [id, 0])) : { A: 0, B: 0 },
      bags: { A: 0, B: 0 },
      target: HEARTS ? 100 : Math.min(500, Math.max(100, Number(options.target) || 300)),
      hand: 0,
      dealer: 3,
      log: [],
    };
    deal(s);
    return s;
  }

  const team = (s, pid) => (s.seats.indexOf(pid) % 2 === 0 ? 'A' : 'B');
  const teamName = (s, t) => (t === 'A' ? `${s.names[s.seats[0]]} & ${s.names[s.seats[2]]}` : `${s.names[s.seats[1]]} & ${s.names[s.seats[3]]}`);

  function deal(s) {
    const d = newDeck();
    s.hands = {};
    s.seats.forEach((id, i) => (s.hands[id] = sortHand(d.slice(i * 13, i * 13 + 13))));
    s.taken = Object.fromEntries(s.seats.map(id => [id, []]));
    s.tricks = Object.fromEntries(s.seats.map(id => [id, 0]));
    s.trick = [];
    s.broken = false;
    s.trickNo = 0;
    s.dealer = (s.dealer + 1) % 4;
    s.lastTrick = null;
    if (HEARTS) {
      s.passDir = ['left', 'right', 'across', 'hold'][s.hand % 4];
      s.hand++;
      s.passes = {};
      if (s.passDir === 'hold') startPlay(s);
      else s.phase = 'pass';
    } else {
      s.hand++;
      s.bids = {};
      s.phase = 'bid';
      s.turn = (s.dealer + 1) % 4;
    }
  }

  function startPlay(s) {
    s.phase = 'play';
    if (HEARTS) s.turn = s.seats.findIndex(id => s.hands[id].some(c => c.id === 'C2'));
    else s.turn = (s.dealer + 1) % 4;
  }

  function legal(s, pid) {
    const hand = s.hands[pid];
    if (!s.trick.length) {
      if (HEARTS && s.trickNo === 0) return hand.filter(c => c.id === 'C2');
      const breakSuit = HEARTS ? 'H' : 'S';
      if (!s.broken) {
        const ok = hand.filter(c => c.s !== breakSuit);
        if (ok.length) return ok;
      }
      return hand;
    }
    const led = s.trick[0].card.s;
    const follow = hand.filter(c => c.s === led);
    if (follow.length) return follow;
    if (HEARTS && s.trickNo === 0) {
      const clean = hand.filter(c => c.s !== 'H' && c.id !== 'S12');
      if (clean.length) return clean;
    }
    return hand;
  }

  function log(s, m) { s.log.push(m); if (s.log.length > 20) s.log.shift(); }

  function finishTrick(s) {
    const w = winnerOf(s.trick, trump);
    const wid = w.pid;
    s.taken[wid].push(...s.trick.map(t => t.card));
    s.tricks[wid]++;
    s.lastTrick = { cards: s.trick, winner: wid };
    s.trick = [];
    s.trickNo++;
    s.turn = s.seats.indexOf(wid);
    if (s.trickNo === 13) scoreHand(s);
    else s.phase = 'play';
  }

  function scoreHand(s) {
    const summary = [];
    if (HEARTS) {
      const pts = Object.fromEntries(s.seats.map(id => [id, s.taken[id].reduce((n, c) => n + (c.s === 'H' ? 1 : c.id === 'S12' ? 13 : 0), 0)]));
      const moon = s.seats.find(id => pts[id] === 26);
      if (moon) { s.seats.forEach(id => (pts[id] = id === moon ? 0 : 26)); summary.push(`${s.names[moon]} shot the moon!`); }
      s.seats.forEach(id => (s.scores[id] += pts[id]));
      s.handResult = pts;
      if (Object.values(s.scores).some(v => v >= s.target)) {
        const low = Math.min(...Object.values(s.scores));
        s.winners = s.seats.filter(id => s.scores[id] === low);
        s.phase = 'over';
      } else s.phase = 'handover';
    } else {
      const res = {};
      for (const t of ['A', 'B']) {
        const members = s.seats.filter((_, i) => (i % 2 === 0) === (t === 'A'));
        let delta = 0, bags = 0;
        const bid = members.filter(id => s.bids[id] > 0).reduce((n, id) => n + s.bids[id], 0);
        const won = members.filter(id => s.bids[id] > 0).reduce((n, id) => n + s.tricks[id], 0);
        for (const id of members) if (s.bids[id] === 0) {
          if (s.tricks[id] === 0) { delta += 100; summary.push(`${s.names[id]} made nil! +100`); }
          else { delta -= 100; bags += s.tricks[id]; summary.push(`${s.names[id]} missed nil. -100`); }
        }
        if (bid > 0) {
          if (won >= bid) { delta += bid * 10 + (won - bid); bags += won - bid; }
          else delta -= bid * 10;
        } else bags += won;
        s.bags[t] += bags;
        if (s.bags[t] >= 10) { s.bags[t] -= 10; delta -= 100; summary.push(`${teamName(s, t)} hit 10 bags. -100`); }
        s.scores[t] += delta;
        res[t] = { bid, won, delta };
      }
      s.handResult = res;
      const top = Math.max(s.scores.A, s.scores.B);
      if (top >= s.target || Math.min(s.scores.A, s.scores.B) <= -200) {
        s.winners = s.scores.A === s.scores.B ? ['A', 'B'] : [s.scores.A > s.scores.B ? 'A' : 'B'];
        s.phase = 'over';
      } else s.phase = 'handover';
    }
    s.summary = summary;
  }

  function play(s, pid, card) {
    const hand = s.hands[pid];
    hand.splice(hand.findIndex(c => c.id === card.id), 1);
    s.trick.push({ pid, card });
    if (card.s === (HEARTS ? 'H' : 'S')) s.broken = true;
    if (s.trick.length === 4) {
      s.phase = 'pause';
      s.pauseUntil = Date.now() + PAUSE_MS;
    } else s.turn = (s.turn + 1) % 4;
  }

  function action(s, pid, a, ctx) {
    switch (a.kind) {
      case 'pass': {
        if (s.phase !== 'pass') throw new Error('Not passing now.');
        if (s.passes[pid]) throw new Error('Already passed.');
        const ids = Array.isArray(a.ids) ? [...new Set(a.ids)] : [];
        if (ids.length !== 3 || !ids.every(id => s.hands[pid].some(c => c.id === id))) throw new Error('Pick exactly 3 cards.');
        s.passes[pid] = ids;
        if (s.seats.every(id => s.passes[id])) {
          const off = { left: 1, right: 3, across: 2 }[s.passDir];
          const moving = {};
          for (const id of s.seats) {
            moving[id] = s.hands[id].filter(c => s.passes[id].includes(c.id));
            s.hands[id] = s.hands[id].filter(c => !s.passes[id].includes(c.id));
          }
          s.seats.forEach((id, i) => {
            const to = s.seats[(i + off) % 4];
            s.hands[to].push(...moving[id]);
            s.received = s.received || {};
          });
          s.received = Object.fromEntries(s.seats.map((id, i) => [s.seats[(i + off) % 4], moving[id].map(c => c.id)]));
          s.seats.forEach(id => sortHand(s.hands[id]));
          startPlay(s);
        }
        return;
      }
      case 'bid': {
        if (s.phase !== 'bid' || s.seats[s.turn] !== pid) throw new Error("It's not your bid.");
        const b = Number(a.bid);
        if (!(b >= 0 && b <= 13) || !Number.isInteger(b)) throw new Error('Bid 0-13.');
        s.bids[pid] = b;
        log(s, `${s.names[pid]} bid ${b === 0 ? 'nil' : b}.`);
        if (Object.keys(s.bids).length === 4) startPlay(s);
        else s.turn = (s.turn + 1) % 4;
        return;
      }
      case 'play': {
        if (s.phase !== 'play' || s.seats[s.turn] !== pid) throw new Error("It's not your turn.");
        const ok = legal(s, pid);
        const card = ok.find(c => c.id === a.id);
        if (!card) throw new Error(s.hands[pid].some(c => c.id === a.id) ? "You can't play that card now." : 'Not in your hand.');
        play(s, pid, card);
        return;
      }
      case 'nexthand':
        if (!ctx.isHost) throw new Error('Only the host can deal.');
        if (s.phase !== 'handover') throw new Error('Hand still going.');
        deal(s);
        return;
    }
    throw new Error('Unknown move.');
  }

  function tick(s, now) {
    if (s.phase === 'pause' && now >= s.pauseUntil) { finishTrick(s); return true; }
    return false;
  }

  // ---------- bots ----------
  function botMove(s, pid) {
    const hand = s.hands[pid];
    if (s.phase === 'pass' && !s.passes[pid]) {
      const danger = c => (c.id === 'S12' ? 100 : c.s === 'S' && c.r > 12 ? 90 : c.s === 'H' ? 40 + c.r : c.r);
      return { kind: 'pass', ids: [...hand].sort((a, b) => danger(b) - danger(a)).slice(0, 3).map(c => c.id) };
    }
    if (s.phase === 'bid' && s.seats[s.turn] === pid) {
      let bid = 0;
      const bySuit = {};
      hand.forEach(c => (bySuit[c.s] = (bySuit[c.s] || 0) + 1));
      for (const c of hand) {
        if (c.r === 14) bid += 1;
        else if (c.r === 13 && bySuit[c.s] >= 2) bid += 0.8;
        else if (c.s === 'S' && c.r === 12 && bySuit.S >= 3) bid += 0.6;
      }
      if ((bySuit.S || 0) > 3) bid += bySuit.S - 3;
      return { kind: 'bid', bid: Math.max(1, Math.min(7, Math.round(bid))) };
    }
    if (s.phase !== 'play' || s.seats[s.turn] !== pid) return null;
    const ok = [...legal(s, pid)].sort((a, b) => a.r - b.r);
    const lowest = ok[0], highest = ok[ok.length - 1];
    if (!s.trick.length) {
      if (HEARTS) return { kind: 'play', id: (ok.find(c => c.s !== 'H' && c.id !== 'S12') || lowest).id };
      const ace = ok.find(c => c.r === 14 && c.s !== 'S');
      return { kind: 'play', id: (ace || ok.find(c => c.s !== 'S') || lowest).id };
    }
    const led = s.trick[0].card.s;
    const best = winnerOf(s.trick, trump);
    const following = ok[0].s === led;
    if (HEARTS) {
      if (following) {
        const under = ok.filter(c => c.r < (best.card.s === led ? best.card.r : 99));
        if (under.length) return { kind: 'play', id: under[under.length - 1].id };
        const last = s.trick.length === 3;
        const pick = last ? ok.filter(c => c.id !== 'S12').pop() || highest : lowest;
        return { kind: 'play', id: pick.id };
      }
      const dump = ok.find(c => c.id === 'S12') || [...ok].filter(c => c.s === 'H').pop() || highest;
      return { kind: 'play', id: dump.id };
    }
    // Spades
    const partner = s.seats[(s.seats.indexOf(pid) + 2) % 4];
    const partnerWinning = best.pid === partner;
    const beats = c => winnerOf([...s.trick, { pid, card: c }], trump).pid === pid;
    if (partnerWinning) return { kind: 'play', id: (ok.find(c => c.s !== 'S') || lowest).id };
    const winners = ok.filter(beats);
    if (winners.length) return { kind: 'play', id: winners[0].id };
    return { kind: 'play', id: (ok.find(c => c.s !== 'S') || lowest).id };
  }

  function view(s, pid) {
    const seat = s.seats.indexOf(pid);
    const playable = s.phase === 'play' && s.seats[s.turn] === pid ? legal(s, pid).map(c => c.id) : [];
    return {
      phase: s.phase,
      variant: kind,
      seats: s.seats,
      mySeat: seat,
      names: s.names,
      hand: (s.hands[pid] || []).map(c => ({ ...c, label: label(c), ok: playable.includes(c.id) })),
      turnId: ['play', 'bid'].includes(s.phase) ? s.seats[s.turn] : null,
      trick: s.trick.map(t => ({ pid: t.pid, card: { ...t.card, label: label(t.card) } })),
      lastTrick: s.lastTrick && { winner: s.lastTrick.winner, cards: s.lastTrick.cards.map(t => ({ pid: t.pid, card: { ...t.card, label: label(t.card) } })) },
      counts: Object.fromEntries(s.seats.map(id => [id, s.hands[id].length])),
      tricks: s.tricks,
      points: HEARTS ? Object.fromEntries(s.seats.map(id => [id, s.taken[id].reduce((n, c) => n + (c.s === 'H' ? 1 : c.id === 'S12' ? 13 : 0), 0)])) : null,
      bids: HEARTS ? null : s.bids,
      passDir: HEARTS ? s.passDir : null,
      passed: HEARTS && s.passes ? Object.keys(s.passes) : [],
      myPassed: HEARTS && s.passes ? !!s.passes[pid] : false,
      received: HEARTS && s.received ? s.received[pid] || [] : [],
      broken: s.broken,
      scores: s.scores,
      bags: s.bags,
      target: s.target,
      teams: HEARTS ? null : { A: teamName(s, 'A'), B: teamName(s, 'B'), mine: team(s, pid) },
      handResult: s.handResult,
      summary: s.summary,
      winners: s.winners || null,
      hand_no: s.hand,
      log: s.log.slice(-4),
    };
  }

  return { minPlayers: 4, maxPlayers: 4, create, action, view, tick, botMove, info };
}

module.exports = {
  hearts: makeModule('hearts', { name: 'Hearts', emoji: '♥️', blurb: 'Avoid hearts and the Queen of Spades. Lowest score wins. 4 seats; bots fill in.' }),
  spades: makeModule('spades', { name: 'Spades', emoji: '♠️', blurb: 'Partners bid how many tricks they’ll take. Spades are trump. 4 seats; bots fill in.' }),
};
