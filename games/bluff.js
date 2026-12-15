// Bluff: fill in the blank with a believable fake, then find the real answer.
const { shuffle, pick, norm, clean } = require('./util');

// [prompt with ___, real answer, decoys bots can use]
const FACTS = [
  ['A group of flamingos is called a ___.', 'flamboyance', ['parade', 'blush', 'fiesta']],
  ['A baby kangaroo is called a ___.', 'joey', ['kipper', 'pouchling', 'hopper']],
  ['The national animal of Scotland is the ___.', 'unicorn', ['stag', 'otter', 'golden eagle']],
  ['Archaeologists have found still-edible ___ in ancient Egyptian tombs.', 'honey', ['dates', 'bread', 'salt']],
  ['A group of crows is called a ___.', 'murder', ['gang', 'choir', 'cloud']],
  ['The dot over a lowercase "i" is called a ___.', 'tittle', ['speck', 'jot', 'pip']],
  ['An octopus has ___ hearts.', 'three', ['two', 'four', 'eight']],
  ['The plastic tip on the end of a shoelace is called an ___.', 'aglet', ['eyelet', 'endcap', 'lacelet']],
  ['Botanically speaking, bananas are ___.', 'berries', ['herbs', 'grasses', 'roots']],
  ['A group of owls is called a ___.', 'parliament', ['council', 'hoot', 'senate']],
  ['Wombat poop is shaped like ___.', 'cubes', ['stars', 'spirals', 'pyramids']],
  ['A "jiffy" is an actual unit of ___.', 'time', ['weight', 'distance', 'speed']],
  ['In Switzerland it is illegal to own just one ___.', 'guinea pig', ['goldfish', 'cow', 'parrot']],
  ['A group of porcupines is called a ___.', 'prickle', ['needle', 'stab', 'pincushion']],
  ['Butterflies taste things with their ___.', 'feet', ['wings', 'eyes', 'tails']],
  ['Peanuts are not nuts; they are ___.', 'legumes', ['roots', 'berries', 'grains']],
  ['Hot water sometimes freezes faster than cold water. This is called the ___ effect.', 'Mpemba', ['Kessler', 'Doppler', 'Coriolis']],
  ['A shrimp\'s heart is located in its ___.', 'head', ['tail', 'back', 'legs']],
  ['The "Hawaiian" pizza was invented in ___.', 'Canada', ['Hawaii', 'Ohio', 'Australia']],
  ['In the 1830s, ketchup was sold in America as a ___.', 'medicine', ['hair dye', 'perfume', 'paint']],
  ['Cleopatra lived closer in time to the ___ than to the building of the Great Pyramid.', 'moon landing', ['printing press', 'Vikings', 'Renaissance']],
  ['A group of jellyfish is called a ___.', 'smack', ['wobble', 'jiggle', 'sting']],
  ['Apples float in water because they are about 25% ___.', 'air', ['sugar', 'oil', 'foam']],
  ['The man who designed the Pringles can had some of his ashes buried in a ___.', 'Pringles can', ['shoebox', 'cereal box', 'soup can']],
  ['A group of ferrets is called a ___.', 'business', ['scramble', 'bandit', 'mischief']],
  ['The fingerprints of a ___ are so similar to humans\' they could confuse a crime scene.', 'koala', ['gorilla', 'raccoon', 'otter']],
  ['The Eiffel Tower can grow about 15 cm taller in ___.', 'summer', ['winter', 'the rain', 'high winds']],
  ['The world\'s oldest known recipe is for ___.', 'beer', ['bread', 'soup', 'cheese']],
];

const ROUNDS = 6;

function create(players, options = {}) {
  const rounds = Math.min(15, Math.max(3, Number(options.rounds) || ROUNDS));
  const s = {
    deck: shuffle(FACTS.map((_, i) => i)).slice(0, rounds),
    i: -1,
    roster: players.map(p => p.id),
    names: Object.fromEntries(players.map(p => [p.id, p.name])),
    scores: Object.fromEntries(players.map(p => [p.id, 0])),
  };
  next(s);
  return s;
}

function next(s) {
  s.i++;
  if (s.i >= s.deck.length) { s.phase = 'over'; return; }
  s.phase = 'write';
  s.lies = {};
  s.votes = {};
  s.options = null;
  s.gained = {};
}

function startVote(s) {
  const fact = FACTS[s.deck[s.i]];
  const seen = new Set([norm(fact[1])]);
  const opts = [{ text: fact[1], owners: ['TRUTH'] }];
  for (const [pid, lie] of Object.entries(s.lies)) {
    const k = norm(lie);
    const existing = opts.find(o => norm(o.text) === k);
    if (existing) existing.owners.push(pid);
    else { opts.push({ text: lie, owners: [pid] }); seen.add(k); }
  }
  s.options = shuffle(opts);
  s.phase = 'vote';
}

function score(s) {
  for (const [pid, idx] of Object.entries(s.votes)) {
    const o = s.options[idx];
    if (o.owners.includes('TRUTH')) { s.scores[pid] += 2; s.gained[pid] = (s.gained[pid] || 0) + 2; }
    else o.owners.forEach(owner => { if (owner !== pid) { s.scores[owner] += 1; s.gained[owner] = (s.gained[owner] || 0) + 1; } });
  }
  s.phase = 'reveal';
}

function action(s, pid, a, ctx) {
  const fact = FACTS[s.deck[s.i]];
  switch (a.kind) {
    case 'lie': {
      if (s.phase !== 'write' || !s.roster.includes(pid)) throw new Error('Not writing now.');
      const text = clean(a.text, 40);
      if (!text) throw new Error('Type a fake answer.');
      if (norm(text) === norm(fact[1])) throw new Error("That's actually the real answer! Pick a different fake.");
      s.lies[pid] = text;
      if (s.roster.every(id => s.lies[id])) startVote(s);
      return;
    }
    case 'vote': {
      if (s.phase !== 'vote' || !s.roster.includes(pid)) throw new Error('Not voting now.');
      const idx = Number(a.index);
      const o = s.options[idx];
      if (!o) throw new Error('Pick an answer.');
      if (o.owners.includes(pid)) throw new Error("You can't pick your own fake.");
      s.votes[pid] = idx;
      if (s.roster.every(id => s.votes[id] != null)) score(s);
      return;
    }
    case 'advance':
      if (!ctx.isHost) throw new Error('Only the host can do that.');
      if (s.phase === 'write') { if (!Object.keys(s.lies).length) throw new Error('Nobody has written yet.'); return startVote(s); }
      if (s.phase === 'vote') return score(s);
      if (s.phase === 'reveal') return next(s);
      return;
  }
  throw new Error('Unknown move.');
}

function botMove(s, pid) {
  if (!s.roster.includes(pid)) return null;
  const fact = FACTS[s.deck[s.i]];
  if (s.phase === 'write' && !s.lies[pid]) {
    const used = new Set(Object.values(s.lies).map(norm));
    const free = fact[2].filter(d => !used.has(norm(d)));
    return { kind: 'lie', text: free.length ? pick(free) : pick(fact[2]) + 's' };
  }
  if (s.phase === 'vote' && s.votes[pid] == null) {
    const allowed = s.options.map((o, i) => (o.owners.includes(pid) ? -1 : i)).filter(i => i >= 0);
    const truth = s.options.findIndex(o => o.owners.includes('TRUTH'));
    return { kind: 'vote', index: Math.random() < 0.45 ? truth : pick(allowed) };
  }
  return null;
}

function view(s, pid) {
  const fact = FACTS[s.deck[Math.min(s.i, s.deck.length - 1)]];
  const done = s.phase === 'reveal';
  return {
    phase: s.phase,
    n: s.i + 1,
    total: s.deck.length,
    prompt: fact[0],
    myLie: s.lies ? s.lies[pid] || null : null,
    wroteIds: Object.keys(s.lies || {}),
    options: s.options ? s.options.map(o => ({
      text: o.text,
      mine: o.owners.includes(pid),
      truth: done ? o.owners.includes('TRUTH') : undefined,
      owners: done ? o.owners.filter(x => x !== 'TRUTH') : undefined,
    })) : null,
    myVote: s.votes ? s.votes[pid] ?? null : null,
    votedIds: Object.keys(s.votes || {}),
    votes: done ? s.votes : null,
    gained: done ? s.gained : null,
    roster: s.roster,
    names: s.names,
    scores: s.scores,
  };
}

module.exports = {
  minPlayers: 3, maxPlayers: 10, create, action, view, botMove,
  info: { name: 'Bluff', emoji: '🎭', blurb: 'Write a fake answer to a weird fact. Fool the family, find the truth.' },
};
