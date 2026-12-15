// Word Spies: two teams, 25 words. Spymasters give one-word clues + a number.
const { shuffle, pick, norm, clean } = require('./util');

const THEMES = {
  Animal: ['Lion', 'Bear', 'Shark', 'Eagle', 'Mouse', 'Horse', 'Snake', 'Spider', 'Whale', 'Owl', 'Bat', 'Fox', 'Fish', 'Dragon'],
  Food: ['Apple', 'Bread', 'Cheese', 'Pie', 'Honey', 'Lemon', 'Egg', 'Rice', 'Cookie', 'Pepper'],
  Sport: ['Ball', 'Goal', 'Net', 'Racket', 'Coach', 'Bat', 'Ring', 'Skate', 'Club', 'Bike'],
  Space: ['Star', 'Moon', 'Rocket', 'Planet', 'Comet', 'Sun', 'Mars', 'Alien'],
  Ocean: ['Wave', 'Fish', 'Whale', 'Shark', 'Pirate', 'Anchor', 'Coral', 'Shell', 'Ship', 'Sail', 'Boat'],
  Music: ['Band', 'Drum', 'Piano', 'Note', 'Rock', 'Concert', 'Guitar', 'Opera', 'Ring'],
  Kitchen: ['Pan', 'Knife', 'Oven', 'Fork', 'Plate', 'Pot', 'Cup', 'Spoon', 'Egg'],
  Weather: ['Snow', 'Rain', 'Storm', 'Cloud', 'Wind', 'Thunder', 'Ice', 'Fog', 'Sun'],
  Body: ['Hand', 'Heart', 'Eye', 'Nose', 'Arm', 'Back', 'Head', 'Foot'],
  Vehicle: ['Car', 'Train', 'Plane', 'Truck', 'Bike', 'Bus', 'Boat', 'Jet', 'Rocket', 'Ship'],
  Royal: ['King', 'Queen', 'Crown', 'Castle', 'Prince', 'Throne', 'Knight', 'Dragon'],
  Fire: ['Fire', 'Match', 'Candle', 'Dragon', 'Torch', 'Smoke', 'Volcano', 'Sun'],
  Money: ['Bank', 'Coin', 'Gold', 'Card', 'Check', 'Bill', 'Diamond', 'Ring'],
  School: ['Book', 'Pencil', 'Teacher', 'Test', 'Class', 'Paper', 'Bell', 'Note'],
  Nature: ['Tree', 'Leaf', 'Root', 'Branch', 'Forest', 'Seed', 'Flower', 'Rose', 'Rock'],
  Clothing: ['Shoe', 'Hat', 'Coat', 'Tie', 'Glove', 'Belt', 'Boot', 'Sock', 'Crown'],
};
const WORD_THEMES = {};
for (const [t, ws] of Object.entries(THEMES)) for (const w of ws) (WORD_THEMES[w] = WORD_THEMES[w] || []).push(t);
const WORDS = Object.keys(WORD_THEMES);

const other = t => (t === 'red' ? 'blue' : 'red');

function create(players) {
  if (players.length < 4) throw new Error('Word Spies needs at least 4 players (add bots!).');
  const s = {
    phase: 'setup',
    names: Object.fromEntries(players.map(p => [p.id, p.name])),
    bots: players.filter(p => p.bot).map(p => p.id),
    roster: players.map(p => p.id),
    team: {},
    master: { red: null, blue: null },
    log: [],
  };
  autoTeams(s);
  return s;
}

function autoTeams(s) {
  const ids = shuffle([...s.roster]);
  // put humans as spymasters first when possible (bots make decent spymasters too)
  ids.forEach((id, i) => (s.team[id] = i % 2 ? 'blue' : 'red'));
  for (const t of ['red', 'blue']) {
    const members = ids.filter(id => s.team[id] === t);
    s.master[t] = members.find(id => !s.bots.includes(id)) || members[0];
  }
}

function deal(s) {
  const words = shuffle([...WORDS]).slice(0, 25);
  const first = Math.random() < 0.5 ? 'red' : 'blue';
  const colors = shuffle([...Array(first === 'red' ? 9 : 8).fill('red'), ...Array(first === 'blue' ? 9 : 8).fill('blue'), ...Array(7).fill('neutral'), 'assassin']);
  s.cards = words.map((w, i) => ({ word: w, color: colors[i], revealed: false }));
  s.turn = first;
  s.phase = 'clue';
  s.clue = null;
  s.winner = null;
  s.log = [`${first === 'red' ? 'Red' : 'Blue'} team goes first.`];
}

const left = (s, t) => s.cards.filter(c => c.color === t && !c.revealed).length;

function endTurn(s) {
  s.turn = other(s.turn);
  s.phase = 'clue';
  s.clue = null;
}

function action(s, pid, a, ctx) {
  switch (a.kind) {
    case 'team':
      if (s.phase !== 'setup') throw new Error('Teams are locked.');
      if (!['red', 'blue'].includes(a.team)) throw new Error('Bad team.');
      if (Object.values(s.master).includes(pid) && s.team[pid] !== a.team) s.master[s.team[pid]] = null;
      s.team[pid] = a.team;
      return;
    case 'master':
      if (s.phase !== 'setup') throw new Error('Teams are locked.');
      s.master[s.team[pid]] = pid;
      return;
    case 'shuffle':
      if (!ctx.isHost || s.phase !== 'setup') throw new Error('Only the host can shuffle teams.');
      autoTeams(s);
      return;
    case 'begin': {
      if (!ctx.isHost || s.phase !== 'setup') throw new Error('Only the host can start.');
      for (const t of ['red', 'blue']) {
        const members = s.roster.filter(id => s.team[id] === t);
        if (members.length < 2) throw new Error(`${t} team needs at least 2 players.`);
        if (!s.master[t] || s.team[s.master[t]] !== t) throw new Error(`${t} team needs a spymaster.`);
      }
      deal(s);
      return;
    }
    case 'clue': {
      if (s.phase !== 'clue' || s.master[s.turn] !== pid) throw new Error("It's not your turn to give a clue.");
      const word = clean(a.word, 24);
      const n = Number(a.count);
      if (!word || /\s/.test(word)) throw new Error('One word only.');
      if (s.cards.some(c => !c.revealed && norm(c.word) === norm(word))) throw new Error("Can't use a word on the board.");
      if (!(n >= 0 && n <= 9)) throw new Error('Pick a number 0-9.');
      s.clue = { word, count: n, left: n === 0 ? 99 : n + 1 };
      s.phase = 'guess';
      s.log.push(`${s.names[pid]}: "${word}" for ${n}`);
      return;
    }
    case 'guess': {
      if (s.phase !== 'guess' || s.team[pid] !== s.turn || s.master[s.turn] === pid) throw new Error('Not your turn to guess.');
      const c = s.cards[a.index];
      if (!c || c.revealed) throw new Error('Pick a hidden word.');
      c.revealed = true;
      c.by = pid;
      s.log.push(`${s.names[pid]} picked ${c.word} (${c.color}).`);
      if (c.color === 'assassin') { s.winner = other(s.turn); s.phase = 'over'; s.log.push('The assassin! Game over.'); return; }
      for (const t of ['red', 'blue']) if (!left(s, t)) { s.winner = t; s.phase = 'over'; return; }
      if (c.color !== s.turn) return endTurn(s);
      s.clue.left--;
      if (s.clue.left <= 0) endTurn(s);
      return;
    }
    case 'pass':
      if (s.phase !== 'guess' || s.team[pid] !== s.turn || s.master[s.turn] === pid) throw new Error('Not your turn.');
      endTurn(s);
      return;
    case 'rematch':
      if (!ctx.isHost) throw new Error('Only the host can do that.');
      s.phase = 'setup';
      return;
  }
  throw new Error('Unknown move.');
}

function botMove(s, pid) {
  if (s.phase === 'clue' && s.master[s.turn] === pid) {
    const mine = s.cards.filter(c => !c.revealed && c.color === s.turn);
    const bad = s.cards.filter(c => !c.revealed && c.color !== s.turn);
    let best = null;
    for (const t of Object.keys(THEMES)) {
      if (s.cards.some(c => !c.revealed && norm(c.word) === norm(t))) continue;
      if (s.cards.some(c => !c.revealed && c.color === 'assassin' && WORD_THEMES[c.word].includes(t))) continue;
      const good = mine.filter(c => WORD_THEMES[c.word].includes(t)).length;
      const risk = bad.filter(c => WORD_THEMES[c.word].includes(t)).length;
      const val = good - risk * 0.8;
      if (good && (!best || val > best.val)) best = { t, good, val };
    }
    if (!best) return { kind: 'clue', word: 'Guess', count: 1 };
    return { kind: 'clue', word: best.t, count: Math.min(best.good, 3) };
  }
  if (s.phase === 'guess' && s.team[pid] === s.turn && s.master[s.turn] !== pid) {
    // Bots only guess when no human teammate is around to do it.
    const humans = s.roster.filter(id => s.team[id] === s.turn && s.master[s.turn] !== id && !s.bots.includes(id));
    if (humans.length) return null;
    const theme = Object.keys(THEMES).find(t => norm(t) === norm(s.clue.word));
    const hidden = s.cards.map((c, i) => ({ c, i })).filter(x => !x.c.revealed);
    if (theme) {
      const match = hidden.filter(x => WORD_THEMES[x.c.word].includes(theme));
      if (match.length && s.clue.left > 1) return { kind: 'guess', index: pick(match).i };
      return { kind: 'pass' };
    }
    const fresh = s.clue.left === (s.clue.count === 0 ? 99 : s.clue.count + 1);
    if (fresh) return { kind: 'guess', index: pick(hidden).i };
    return { kind: 'pass' };
  }
  return null;
}

function view(s, pid) {
  const isMaster = Object.values(s.master).includes(pid);
  return {
    phase: s.phase,
    roster: s.roster,
    names: s.names,
    team: s.team,
    master: s.master,
    myTeam: s.team[pid],
    isMaster,
    turn: s.turn,
    clue: s.clue,
    winner: s.winner,
    left: s.cards ? { red: left(s, 'red'), blue: left(s, 'blue') } : null,
    cards: s.cards ? s.cards.map(c => ({ word: c.word, revealed: c.revealed, color: c.revealed || isMaster || s.phase === 'over' ? c.color : null })) : null,
    log: s.log.slice(-6),
  };
}

module.exports = {
  minPlayers: 4, maxPlayers: 12, create, action, view, botMove,
  info: { name: 'Word Spies', emoji: '🕶️', blurb: 'Two teams. Spymasters give one-word clues to find their agents.' },
};
