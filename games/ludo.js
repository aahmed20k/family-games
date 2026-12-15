// Ludo: roll a 6 to leave base, race your 4 tokens around and into home.
// Landing on an opponent (outside safe squares) sends them back. 6s, captures and getting home earn another roll.
const { shuffle, rand } = require('./util');

const COLORS = ['red', 'green', 'yellow', 'blue'];
const START = { red: 0, green: 13, yellow: 26, blue: 39 };
const SAFE = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
const LAST_MAIN = 50;   // progress 0..50 on the shared track
const FINISH = 56;      // 51..55 home column, 56 = home

function create(players) {
  if (players.length < 2 || players.length > 4) throw new Error('Ludo is for 2-4 players.');
  const ids = shuffle(players.map(p => p.id));
  const colors = ids.length === 2 ? ['red', 'yellow'] : ids.length === 3 ? ['red', 'green', 'yellow'] : COLORS;
  const s = {
    seats: ids.map((id, i) => ({ id, color: colors[i], tokens: [-1, -1, -1, -1] })),
    names: Object.fromEntries(players.map(p => [p.id, p.name])),
    turn: 0,
    phase: 'roll', // roll | move | over
    dice: null,
    sixes: 0,
    finished: [],
    log: ['Roll a 6 to bring a token out.'],
  };
  return s;
}

const abs = (color, p) => (START[color] + p) % 52;

function legalMoves(s, seat, d) {
  const moves = [];
  seat.tokens.forEach((p, i) => {
    if (p === FINISH) return;
    if (p === -1) { if (d === 6) moves.push(i); return; }
    if (p + d <= FINISH) moves.push(i);
  });
  return moves;
}

function log(s, m) { s.log.push(m); if (s.log.length > 20) s.log.shift(); }

function nextTurn(s, again) {
  if (!again) {
    s.sixes = 0;
    do s.turn = (s.turn + 1) % s.seats.length;
    while (s.finished.includes(s.seats[s.turn].id) && s.finished.length < s.seats.length);
  }
  s.phase = 'roll';
}

function move(s, seat, i) {
  const d = s.dice;
  const from = seat.tokens[i];
  let extra = d === 6;
  if (from === -1) seat.tokens[i] = 0;
  else seat.tokens[i] = from + d;
  const p = seat.tokens[i];
  const name = s.names[seat.id];
  if (p <= LAST_MAIN) {
    const cell = abs(seat.color, p);
    if (!SAFE.has(cell)) {
      for (const other of s.seats) {
        if (other === seat) continue;
        other.tokens.forEach((q, j) => {
          if (q >= 0 && q <= LAST_MAIN && abs(other.color, q) === cell) {
            other.tokens[j] = -1;
            extra = true;
            log(s, `${name} captured ${s.names[other.id]}'s token!`);
          }
        });
      }
    }
  }
  if (p === FINISH) {
    extra = true;
    log(s, `${name} got a token home!`);
    if (seat.tokens.every(t => t === FINISH)) {
      s.finished.push(seat.id);
      log(s, `${name} finished #${s.finished.length}!`);
      s.phase = 'over';
      s.winner = seat.id;
      return;
    }
  }
  if (s.sixes >= 3) extra = false;
  nextTurn(s, extra);
}

function action(s, pid, a, ctx) {
  if (s.phase === 'over') throw new Error('Game over.');
  const seat = s.seats[s.turn];
  if (seat.id !== pid) throw new Error("It's not your turn.");
  if (a.kind === 'roll') {
    if (s.phase !== 'roll') throw new Error('Move a token first.');
    s.dice = rand(1, 6);
    s.rollId = (s.rollId || 0) + 1;
    if (s.dice === 6) s.sixes++;
    if (s.sixes >= 3) { log(s, `${s.names[pid]} rolled three 6s in a row and loses the turn.`); return nextTurn(s, false); }
    const moves = legalMoves(s, seat, s.dice);
    if (!moves.length) { log(s, `${s.names[pid]} rolled ${s.dice}, no moves.`); return nextTurn(s, false); }
    s.phase = 'move';
    return;
  }
  if (a.kind === 'move') {
    if (s.phase !== 'move') throw new Error('Roll first.');
    const i = Number(a.token);
    if (!legalMoves(s, seat, s.dice).includes(i)) throw new Error("That token can't move.");
    return move(s, seat, i);
  }
  throw new Error('Unknown move.');
}

function botMove(s, pid) {
  if (s.phase === 'over') return null;
  const seat = s.seats[s.turn];
  if (seat.id !== pid) return null;
  if (s.phase === 'roll') return { kind: 'roll' };
  const d = s.dice;
  const moves = legalMoves(s, seat, d);
  const others = s.seats.filter(x => x !== seat);
  const occupied = cell => others.some(o => o.tokens.some(q => q >= 0 && q <= LAST_MAIN && abs(o.color, q) === cell));
  const danger = cell => !SAFE.has(cell) && others.some(o => o.tokens.some(q => q >= 0 && q <= LAST_MAIN && ((cell - abs(o.color, q) + 52) % 52) >= 1 && ((cell - abs(o.color, q) + 52) % 52) <= 6));
  const score = i => {
    const from = seat.tokens[i];
    const to = from === -1 ? 0 : from + d;
    let v = 0;
    if (to <= LAST_MAIN && !SAFE.has(abs(seat.color, to)) && occupied(abs(seat.color, to))) v += 100;
    if (to === FINISH) v += 80;
    if (from === -1) v += 60;
    if (to > LAST_MAIN) v += 40;
    if (to <= LAST_MAIN && danger(abs(seat.color, to))) v -= 30;
    if (from >= 0 && from <= LAST_MAIN && danger(abs(seat.color, from))) v += 25;
    return v + to * 0.3 + Math.random();
  };
  return { kind: 'move', token: moves.sort((a, b) => score(b) - score(a))[0] };
}

function view(s, pid) {
  const seat = s.seats[s.turn];
  return {
    phase: s.phase,
    seats: s.seats.map(x => ({ id: x.id, color: x.color, tokens: x.tokens, home: x.tokens.filter(t => t === FINISH).length })),
    names: s.names,
    turnId: seat.id,
    turnColor: seat.color,
    dice: s.dice,
    rollId: s.rollId || 0,
    movable: s.phase === 'move' && seat.id === pid ? legalMoves(s, seat, s.dice) : [],
    winner: s.winner || null,
    log: s.log.slice(-5),
  };
}

module.exports = {
  minPlayers: 2, maxPlayers: 4, create, action, view, botMove,
  info: { name: 'Ludo', emoji: '🎲', blurb: 'Roll a 6 to get out, race all 4 tokens home, knock others back to base.' },
};
