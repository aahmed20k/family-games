// Same Page: one player secretly sees a spot on a scale and gives a clue.
// Everyone else slides to where they think it is. Closer = more points.
const { shuffle, pick, norm, clean, rand } = require('./util');

// [left, right, examples {thing: position 0-100}]
const SCALES = [
  ['Cold', 'Hot', { 'Snow': 3, 'Ice cream': 8, 'Tap water': 35, 'Room temperature': 45, 'Coffee': 80, 'Sauna': 88, 'Lava': 99 }],
  ['Useless', 'Useful', { 'Pet rock': 5, 'Fax machine': 20, 'Umbrella': 75, 'Phone': 92 }],
  ['Tiny', 'Huge', { 'Ant': 3, 'Cat': 25, 'Car': 50, 'House': 70, 'Mountain': 95 }],
  ['Unhealthy', 'Healthy', { 'Donut': 8, 'Pizza': 30, 'Smoothie': 72, 'Salad': 90 }],
  ['Boring', 'Exciting', { 'Tax forms': 3, 'Museum': 45, 'Wedding': 70, 'Roller coaster': 95 }],
  ['Easy', 'Hard', { 'Tying shoes': 10, 'Parallel parking': 55, "Rubik's cube": 75, 'Brain surgery': 97 }],
  ['Quiet', 'Loud', { 'Library': 5, 'Office': 35, 'Baby crying': 80, 'Rock concert': 95 }],
  ['Cheap', 'Expensive', { 'Gum': 3, 'Coffee': 15, 'Phone': 65, 'Private jet': 99 }],
  ['Sad', 'Happy', { 'Funeral': 3, 'Monday': 30, 'Friday': 75, 'Birthday party': 90 }],
  ['Soft', 'Hard', { 'Pillow': 5, 'Bread': 25, 'Apple': 60, 'Diamond': 99 }],
  ['Rare', 'Common', { 'Unicorn': 1, 'Four-leaf clover': 15, 'Red car': 70, 'Pigeon': 95 }],
  ['Smells bad', 'Smells good', { 'Skunk': 2, 'Gym socks': 10, 'Rain': 75, 'Fresh bread': 95 }],
  ['Bad habit', 'Good habit', { 'Nail biting': 15, 'Hitting snooze': 30, 'Reading': 85, 'Flossing': 90 }],
  ['Slow', 'Fast', { 'Snail': 2, 'Walking': 20, 'Bicycle': 40, 'Cheetah': 95, 'Airplane': 98 }],
  ['Dangerous', 'Safe', { 'Shark': 5, 'Skateboarding': 40, 'Ladder': 60, 'Teddy bear': 98 }],
  ['Kid food', 'Adult food', { 'Chicken nuggets': 5, 'Mac and cheese': 15, 'Sushi': 75, 'Black coffee': 95 }],
  ["Doesn't last", 'Lasts forever', { 'Banana': 10, 'Snowman': 15, 'Car': 60, 'Pyramid': 99 }],
  ['Weird', 'Normal', { 'Socks with sandals': 25, 'Pineapple pizza': 40, 'Toast': 95 }],
  ['Morning', 'Night', { 'Breakfast': 5, 'Lunch': 45, 'Pajamas': 85, 'Stars': 98 }],
  ['Worst chore', 'Best chore', { 'Cleaning toilets': 3, 'Dishes': 30, 'Laundry': 50, 'Cooking': 80 }],
];

function pts(diff) {
  if (diff <= 5) return 4;
  if (diff <= 10) return 3;
  if (diff <= 15) return 2;
  if (diff <= 20) return 1;
  return 0;
}

function create(players, options = {}) {
  const roster = shuffle(players.map(p => p.id));
  const rounds = Math.min(20, Math.max(roster.length, Number(options.rounds) || Math.min(12, roster.length * 2)));
  const s = {
    deck: shuffle(SCALES.map((_, i) => i)),
    rounds,
    i: -1,
    roster,
    names: Object.fromEntries(players.map(p => [p.id, p.name])),
    scores: Object.fromEntries(players.map(p => [p.id, 0])),
  };
  next(s);
  return s;
}

function next(s) {
  s.i++;
  if (s.i >= s.rounds) { s.phase = 'over'; return; }
  s.phase = 'clue';
  s.scale = s.deck[s.i % s.deck.length];
  s.psychic = s.roster[s.i % s.roster.length];
  s.target = rand(5, 95);
  s.clue = null;
  s.guesses = {};
  s.gained = {};
}

function reveal(s) {
  const gained = {};
  const guessers = s.roster.filter(id => id !== s.psychic);
  let total = 0;
  for (const id of guessers) {
    if (s.guesses[id] == null) continue;
    const p = pts(Math.abs(s.guesses[id] - s.target));
    gained[id] = p;
    s.scores[id] += p;
    total += p;
  }
  const psy = guessers.length ? Math.round(total / guessers.length) : 0;
  gained[s.psychic] = psy;
  s.scores[s.psychic] += psy;
  s.gained = gained;
  s.phase = 'reveal';
}

function action(s, pid, a, ctx) {
  switch (a.kind) {
    case 'clue':
      if (s.phase !== 'clue' || pid !== s.psychic) throw new Error("You're not giving the clue.");
      s.clue = clean(a.text, 40);
      if (!s.clue) throw new Error('Type a clue.');
      s.phase = 'guess';
      return;
    case 'guess': {
      if (s.phase !== 'guess' || pid === s.psychic || !s.roster.includes(pid)) throw new Error('Not guessing now.');
      const v = Math.round(Number(a.value));
      if (!(v >= 0 && v <= 100)) throw new Error('Bad guess.');
      s.guesses[pid] = v;
      if (s.roster.filter(id => id !== s.psychic).every(id => s.guesses[id] != null)) reveal(s);
      return;
    }
    case 'advance':
      if (!ctx.isHost) throw new Error('Only the host can do that.');
      if (s.phase === 'guess') { if (!Object.keys(s.guesses).length) throw new Error('Nobody has guessed yet.'); return reveal(s); }
      if (s.phase === 'clue') return next(s); // skip a stuck psychic
      if (s.phase === 'reveal') return next(s);
      return;
  }
  throw new Error('Unknown move.');
}

function botMove(s, pid) {
  const [, , examples] = SCALES[s.scale];
  if (s.phase === 'clue' && pid === s.psychic) {
    const best = Object.entries(examples).sort((a, b) => Math.abs(a[1] - s.target) - Math.abs(b[1] - s.target))[0];
    return { kind: 'clue', text: best[0] };
  }
  if (s.phase === 'guess' && pid !== s.psychic && s.guesses[pid] == null && s.roster.includes(pid)) {
    const hit = Object.entries(examples).find(([k]) => norm(k) === norm(s.clue));
    const base = hit ? hit[1] : rand(25, 75);
    return { kind: 'guess', value: Math.max(0, Math.min(100, base + rand(-8, 8))) };
  }
  return null;
}

function view(s, pid) {
  const [left, right] = SCALES[s.scale];
  const done = s.phase === 'reveal';
  return {
    phase: s.phase,
    n: s.i + 1,
    total: s.rounds,
    left, right,
    psychic: s.psychic,
    target: pid === s.psychic || done ? s.target : null,
    clue: s.clue,
    myGuess: s.guesses ? s.guesses[pid] ?? null : null,
    guessedIds: Object.keys(s.guesses || {}),
    guesses: done ? s.guesses : null,
    gained: done ? s.gained : null,
    roster: s.roster,
    names: s.names,
    scores: s.scores,
  };
}

module.exports = {
  minPlayers: 2, maxPlayers: 12, create, action, view, botMove,
  info: { name: 'Same Page', emoji: '🎚️', blurb: 'One clue, one secret spot on a scale. How close can everyone get?' },
};
