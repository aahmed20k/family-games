// Imposter: everyone gets the same secret word except the imposter, who has to bluff.
const WORDS = {
  Food: ['Pizza', 'Tacos', 'Sushi', 'Pancakes', 'Ice cream', 'Burger', 'Popcorn', 'Spaghetti', 'Shawarma', 'Waffles', 'Hummus', 'Biryani', 'Donut', 'Salad', 'Soup', 'Falafel', 'Kebab', 'Cheesecake'],
  Animals: ['Elephant', 'Penguin', 'Giraffe', 'Shark', 'Kangaroo', 'Owl', 'Camel', 'Dolphin', 'Lion', 'Snake', 'Octopus', 'Parrot', 'Bear', 'Horse', 'Cat', 'Frog', 'Turtle', 'Zebra'],
  Places: ['Beach', 'Airport', 'Hospital', 'Library', 'Mall', 'Gym', 'Zoo', 'School', 'Mosque', 'Stadium', 'Hotel', 'Bakery', 'Desert', 'Farm', 'Museum', 'Bank', 'Park', 'Movie theater'],
  Jobs: ['Doctor', 'Teacher', 'Firefighter', 'Chef', 'Pilot', 'Dentist', 'Plumber', 'Police officer', 'Engineer', 'Farmer', 'Barber', 'Mechanic', 'Nurse', 'Lawyer', 'Astronaut', 'Photographer'],
  Sports: ['Soccer', 'Basketball', 'Tennis', 'Swimming', 'Boxing', 'Golf', 'Baseball', 'Volleyball', 'Bowling', 'Skiing', 'Cricket', 'Wrestling', 'Hockey', 'Cycling', 'Ping pong', 'Football'],
  'Around the house': ['Fridge', 'Couch', 'Toothbrush', 'Microwave', 'Pillow', 'Mirror', 'Remote control', 'Vacuum', 'Lamp', 'Washing machine', 'Blanket', 'Oven', 'Shower', 'Clock', 'Doorbell'],
  Vehicles: ['Bicycle', 'Helicopter', 'Train', 'Submarine', 'Motorcycle', 'Bus', 'Taxi', 'Ambulance', 'Tractor', 'Sailboat', 'Rocket', 'Skateboard', 'Truck', 'Hot air balloon'],
  'Events & holidays': ['Wedding', 'Birthday', 'Graduation', 'Eid', 'Thanksgiving', 'Picnic', 'Road trip', 'Camping', 'Baby shower', 'Sleepover', 'Concert', 'Job interview', 'Family reunion'],
};


// Two short clues per word, used by bots in typed-clue mode.
const CLUES = {
  Pizza: ['cheesy', 'slice'], Tacos: ['shell', 'Tuesday'], Sushi: ['raw', 'rolls'], Pancakes: ['syrup', 'flip'], 'Ice cream': ['scoop', 'cone'],
  Burger: ['patty', 'bun'], Popcorn: ['movies', 'pop'], Spaghetti: ['noodles', 'meatballs'], Shawarma: ['wrap', 'garlic'], Waffles: ['squares', 'breakfast'],
  Hummus: ['chickpeas', 'dip'], Biryani: ['rice', 'spicy'], Donut: ['glazed', 'hole'], Salad: ['greens', 'dressing'], Soup: ['bowl', 'spoon'],
  Falafel: ['fried', 'balls'], Kebab: ['skewer', 'grill'], Cheesecake: ['creamy', 'dessert'],
  Elephant: ['trunk', 'gray'], Penguin: ['tuxedo', 'ice'], Giraffe: ['neck', 'spots'], Shark: ['fin', 'teeth'], Kangaroo: ['pouch', 'hop'],
  Owl: ['night', 'hoot'], Camel: ['hump', 'desert'], Dolphin: ['smart', 'splash'], Lion: ['mane', 'roar'], Snake: ['slither', 'hiss'],
  Octopus: ['ink', 'arms'], Parrot: ['talks', 'feathers'], Bear: ['honey', 'hibernate'], Horse: ['saddle', 'gallop'], Cat: ['purr', 'whiskers'],
  Frog: ['jump', 'pond'], Turtle: ['shell', 'slow'], Zebra: ['stripes', 'Africa'],
  Beach: ['sand', 'waves'], Airport: ['gate', 'luggage'], Hospital: ['nurse', 'beds'], Library: ['quiet', 'books'], Mall: ['shops', 'escalator'],
  Gym: ['weights', 'sweat'], Zoo: ['cages', 'animals'], School: ['class', 'bell'], Mosque: ['prayer', 'minaret'], Stadium: ['crowd', 'seats'],
  Hotel: ['room', 'checkout'], Bakery: ['bread', 'oven'], Desert: ['dry', 'dunes'], Farm: ['barn', 'tractor'], Museum: ['exhibit', 'history'],
  Bank: ['money', 'vault'], Park: ['swings', 'grass'], 'Movie theater': ['screen', 'tickets'],
  Doctor: ['checkup', 'stethoscope'], Teacher: ['homework', 'class'], Firefighter: ['hose', 'truck'], Chef: ['kitchen', 'knife'], Pilot: ['cockpit', 'wings'],
  Dentist: ['teeth', 'drill'], Plumber: ['pipes', 'leak'], 'Police officer': ['badge', 'siren'], Engineer: ['build', 'math'], Farmer: ['crops', 'cows'],
  Barber: ['haircut', 'clippers'], Mechanic: ['engine', 'wrench'], Nurse: ['scrubs', 'shots'], Lawyer: ['court', 'case'], Astronaut: ['space', 'helmet'],
  Photographer: ['camera', 'smile'],
  Soccer: ['goal', 'kick'], Basketball: ['hoop', 'dribble'], Tennis: ['racket', 'serve'], Swimming: ['pool', 'laps'], Boxing: ['gloves', 'punch'],
  Golf: ['hole', 'club'], Baseball: ['bat', 'innings'], Volleyball: ['net', 'spike'], Bowling: ['pins', 'strike'], Skiing: ['snow', 'slope'],
  Cricket: ['wicket', 'bowler'], Wrestling: ['mat', 'pin'], Hockey: ['puck', 'ice'], Cycling: ['pedal', 'helmet'], 'Ping pong': ['paddle', 'table'],
  Football: ['touchdown', 'helmet'],
  Fridge: ['cold', 'leftovers'], Couch: ['cushions', 'nap'], Toothbrush: ['bristles', 'morning'], Microwave: ['beep', 'reheat'], Pillow: ['soft', 'bed'],
  Mirror: ['reflection', 'glass'], 'Remote control': ['buttons', 'channel'], Vacuum: ['suck', 'carpet'], Lamp: ['light', 'bulb'], 'Washing machine': ['spin', 'laundry'],
  Blanket: ['warm', 'cozy'], Oven: ['bake', 'hot'], Shower: ['water', 'soap'], Clock: ['time', 'tick'], Doorbell: ['ring', 'visitor'],
  Bicycle: ['pedals', 'wheels'], Helicopter: ['blades', 'hover'], Train: ['tracks', 'station'], Submarine: ['underwater', 'periscope'], Motorcycle: ['helmet', 'vroom'],
  Bus: ['stop', 'yellow'], Taxi: ['fare', 'meter'], Ambulance: ['siren', 'emergency'], Tractor: ['farm', 'plow'], Sailboat: ['wind', 'mast'],
  Rocket: ['launch', 'space'], Skateboard: ['tricks', 'ramp'], Truck: ['haul', 'big'], 'Hot air balloon': ['basket', 'float'],
  Wedding: ['vows', 'cake'], Birthday: ['candles', 'presents'], Graduation: ['cap', 'diploma'], Eid: ['moon', 'celebrate'], Thanksgiving: ['turkey', 'grateful'],
  Picnic: ['basket', 'blanket'], 'Road trip': ['snacks', 'highway'], Camping: ['tent', 'campfire'], 'Baby shower': ['gifts', 'diapers'], Sleepover: ['pajamas', 'movies'],
  Concert: ['stage', 'loud'], 'Job interview': ['resume', 'nervous'], 'Family reunion': ['cousins', 'photos'],
};

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const pick = a => a[Math.floor(Math.random() * a.length)];
const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

function create(players, options = {}) {
  const s = {
    options: {
      category: WORDS[options.category] ? options.category : 'Random',
      imposters: options.imposters === 2 ? 2 : 1,
      mode: options.mode === 'spoken' ? 'spoken' : 'typed',
      hint: options.hint !== false, // imposter sees the category
    },
    scores: {},
    names: {},
    round: 0,
    usedWords: [],
  };
  if (players.some(p => p.bot) && s.options.mode === 'spoken') throw new Error('Bots can only play Imposter with typed clues. Switch "Clues" to typed.');
  s.bots = players.filter(p => p.bot).map(p => p.id);
  newRound(s, players);
  return s;
}

function newRound(s, players) {
  if (players.length < 3) throw new Error('Imposter needs at least 3 players.');
  const category = s.options.category === 'Random' ? pick(Object.keys(WORDS)) : s.options.category;
  let choices = WORDS[category].filter(w => !s.usedWords.includes(w));
  if (!choices.length) choices = WORDS[category];
  const word = pick(choices);
  s.usedWords.push(word);
  const ids = players.map(p => p.id);
  players.forEach(p => {
    s.names[p.id] = p.name;
    if (s.scores[p.id] == null) s.scores[p.id] = 0;
  });
  const impCount = s.options.imposters === 2 && ids.length >= 6 ? 2 : 1;
  Object.assign(s, {
    round: s.round + 1,
    phase: 'reveal', // reveal | clues | vote | guess | results
    category,
    word,
    roster: ids,
    imposters: shuffle([...ids]).slice(0, impCount),
    order: shuffle([...ids]),
    seen: {},
    clues: [],
    clueTurn: 0,
    votes: {},
    caught: null,
    accused: null,
    guess: null,
    guessRight: false,
  });
}

function startVoting(s) {
  s.phase = 'vote';
  s.votes = {};
}

function tally(s) {
  const counts = {};
  Object.values(s.votes).forEach(t => (counts[t] = (counts[t] || 0) + 1));
  const max = Math.max(...Object.values(counts));
  const top = Object.keys(counts).filter(k => counts[k] === max);
  s.voteCounts = counts;
  s.accused = top.length === 1 ? top[0] : null; // tie = nobody accused
  s.caught = !!(s.accused && s.imposters.includes(s.accused));
  if (s.caught && s.imposters.length === 1) {
    s.phase = 'guess';
  } else {
    score(s);
  }
}

function score(s) {
  if (s.caught) {
    for (const [voter, target] of Object.entries(s.votes)) {
      if (s.imposters.includes(target) && !s.imposters.includes(voter)) s.scores[voter] += 1;
    }
    if (s.guessRight) s.imposters.forEach(id => (s.scores[id] += 2));
  } else {
    s.imposters.forEach(id => (s.scores[id] += 2));
  }
  s.phase = 'results';
}

function action(s, pid, a, ctx) {
  const inRound = s.roster.includes(pid);
  switch (a.kind) {
    case 'seen':
      if (!inRound || s.phase !== 'reveal') return;
      s.seen[pid] = true;
      if (s.roster.every(id => s.seen[id])) s.phase = 'clues';
      return;

    case 'clue': {
      if (s.phase !== 'clues' || s.options.mode !== 'typed') throw new Error('Not taking clues right now.');
      const turnId = s.order[s.clueTurn % s.order.length];
      if (turnId !== pid) throw new Error("It's not your turn to give a clue.");
      const text = String(a.text || '').trim().slice(0, 40);
      if (!text) throw new Error('Type a clue.');
      if (norm(text).includes(norm(s.word)) && !s.imposters.includes(pid)) throw new Error("Don't say the word itself!");
      s.clues.push({ id: pid, text });
      s.clueTurn++;
      if (s.clueTurn >= s.order.length * 2) startVoting(s); // two laps of clues, then vote
      return;
    }

    case 'advance': // host moves things along
      if (!ctx.isHost) throw new Error('Only the host can do that.');
      if (s.phase === 'reveal') s.phase = 'clues';
      else if (s.phase === 'clues') startVoting(s);
      else if (s.phase === 'vote') {
        if (!Object.keys(s.votes).length) throw new Error('Nobody has voted yet.');
        tally(s);
      } else if (s.phase === 'guess') score(s);
      else if (s.phase === 'results') newRound(s, ctx.players);
      return;

    case 'vote':
      if (s.phase !== 'vote' || !inRound) throw new Error('Not voting right now.');
      if (!s.roster.includes(a.target) || a.target === pid) throw new Error('Pick someone else.');
      s.votes[pid] = a.target;
      if (s.roster.every(id => s.votes[id])) tally(s);
      return;

    case 'guess':
      if (s.phase !== 'guess' || !s.imposters.includes(pid)) throw new Error('Not your guess.');
      s.guess = String(a.text || '').trim().slice(0, 40);
      s.guessRight = norm(s.guess) === norm(s.word);
      score(s);
      return;

    case 'next_round':
      if (!ctx.isHost) throw new Error('Only the host can start the next round.');
      if (s.phase !== 'results') throw new Error('Finish this round first.');
      newRound(s, ctx.players);
      return;

    default:
      throw new Error('Unknown move.');
  }
}

function botMove(s, pid) {
  if (!s.roster.includes(pid)) return null;
  const isImp = s.imposters.includes(pid);
  if (s.phase === 'reveal' && !s.seen[pid]) return { kind: 'seen' };
  if (s.phase === 'clues' && s.options.mode === 'typed' && s.order[s.clueTurn % s.order.length] === pid) {
    const used = new Set(s.clues.map(c => norm(c.text)));
    let pool;
    if (isImp) {
      const words = s.options.hint ? WORDS[s.category] : Object.values(WORDS).flat();
      pool = words.filter(w => w !== s.word).flatMap(w => CLUES[w] || []);
    } else pool = CLUES[s.word] || [s.category.toLowerCase()];
    const fresh = pool.filter(c => !used.has(norm(c)));
    return { kind: 'clue', text: pick(fresh.length ? fresh : pool) };
  }
  if (s.phase === 'vote' && !s.votes[pid]) return { kind: 'vote', target: pick(s.roster.filter(id => id !== pid)) };
  if (s.phase === 'guess' && isImp) {
    const words = s.options.hint ? WORDS[s.category] : Object.values(WORDS).flat();
    return { kind: 'guess', text: pick(words) };
  }
  return null;
}

function view(s, pid) {
  const inRound = s.roster.includes(pid);
  const isImp = s.imposters.includes(pid);
  const done = s.phase === 'results' || s.phase === 'guess';
  return {
    phase: s.phase,
    round: s.round,
    options: s.options,
    categories: Object.keys(WORDS),
    inRound,
    you: {
      imposter: inRound && isImp,
      word: inRound && !isImp ? s.word : null,
      category: inRound && (!isImp || s.options.hint) ? s.category : null,
      seen: !!s.seen[pid],
      voted: s.votes[pid] || null,
    },
    seenCount: s.roster.filter(id => s.seen[id]).length,
    roster: s.roster,
    names: s.names,
    order: s.order,
    clueTurnId: s.phase === 'clues' ? s.order[s.clueTurn % s.order.length] : null,
    clues: s.clues,
    votedIds: Object.keys(s.votes),
    scores: s.scores,
    reveal: s.phase === 'results'
      ? { word: s.word, category: s.category, imposters: s.imposters, votes: s.votes, accused: s.accused, caught: s.caught, guess: s.guess, guessRight: s.guessRight }
      : done ? { accused: s.accused, caught: s.caught } : null,
  };
}

module.exports = {
  minPlayers: 3, maxPlayers: 12, create, action, view, botMove, WORDS,
  info: { name: 'Imposter', emoji: '🕵️', blurb: 'Everyone gets the secret word except the imposter. Bots need typed clues.' },
};
