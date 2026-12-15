// Would You Rather + Most Likely To. Everyone votes, results reveal at once,
// and you score a point for being with the majority.
const { shuffle, pick } = require('./util');

const WYR = [
  ['Be able to fly', 'Be invisible'],
  ['Live without music', 'Live without movies'],
  ['Always be 10 minutes late', 'Always be 20 minutes early'],
  ['Eat only pizza forever', 'Never eat pizza again'],
  ['Have a pet dragon', 'Have a pet unicorn'],
  ['Talk to animals', 'Speak every human language'],
  ['Live by the beach', 'Live in the mountains'],
  ['Never use your phone again', 'Never watch TV again'],
  ['Be the funniest person in the room', 'Be the smartest person in the room'],
  ['Have super speed', 'Have super strength'],
  ['Go to the past', 'Go to the future'],
  ['Only whisper', 'Only shout'],
  ['Give up dessert', 'Give up bread'],
  ['Be famous', 'Be rich but unknown'],
  ['Have a rewind button for your life', 'Have a pause button for your life'],
  ['Explore space', 'Explore the deep ocean'],
  ['Never be cold again', 'Never be hot again'],
  ['Have free plane tickets for life', 'Have free food for life'],
  ['Read minds', 'See the future'],
  ['Live in a treehouse', 'Live in a houseboat'],
  ['Have a personal chef', 'Have a personal driver'],
  ['Win the lottery', 'Live twice as long'],
  ['Be stuck in an elevator with your boss', 'Be stuck in an elevator with your ex'],
  ['Eat a spoonful of hot sauce', 'Eat a spoonful of mayonnaise'],
  ['Have no homework/work emails ever', 'Have a 4-day weekend every week'],
  ['Be a famous singer', 'Be a famous athlete'],
  ['Always know when someone is lying', 'Always get away with lying'],
  ['Have a house full of cats', 'Have a house full of dogs'],
  ['Have every road trip be 2x longer', 'Never take a road trip again'],
  ['Eat breakfast for every meal', 'Eat dinner for every meal'],
  ['Be a kid again for a year', 'Skip ahead 10 years'],
  ['Teleport anywhere', 'Never need sleep'],
  ['Have the family group chat be public', 'Have your search history be public'],
  ['Be really good at one thing', 'Be okay at everything'],
  ['Live without AC in summer', 'Live without heat in winter'],
  ['Have your own theme song that plays when you walk in', 'Have a laugh track for your jokes'],
  ['Cook every family dinner', 'Clean up after every family dinner'],
  ['Have a robot butler', 'Have a self-driving car'],
  ['Visit every country', 'Visit the moon once'],
  ['Only eat sweet food', 'Only eat salty food'],
];

const LIKELY = [
  'be late to their own wedding', 'become famous', 'eat the last slice without asking', 'cry at a movie',
  'get lost with GPS on', 'win a reality show', 'adopt 10 pets', 'forget someone\'s birthday',
  'start a business', 'fall asleep first at a sleepover', 'spend all their money in one day', 'become a millionaire',
  'laugh at the wrong moment', 'survive a zombie apocalypse', 'talk their way out of a ticket', 'burn water',
  'win an argument they\'re wrong about', 'move to another country', 'stay up all night gaming', 'be the last to leave a party',
  'text the wrong person', 'go viral online', 'still be in pajamas at noon', 'become a doctor',
  'trip over nothing', 'know all the family gossip', 'take 100 selfies', 'eat something off the floor',
  'plan the family vacation', 'show up with snacks', 'sing in the shower loudly', 'buy something they don\'t need at 2am',
  'forget where they parked', 'give the best advice', 'get scared by a horror movie trailer', 'cheat at board games',
  'be on time to everything', 'run a marathon', 'break something expensive', 'lose their phone while holding it',
];

function makeCreate(kind) {
  return function create(players, options = {}) {
    const rounds = Math.min(30, Math.max(3, Number(options.rounds) || 10));
    const bank = kind === 'wyr' ? WYR : LIKELY;
    return {
      kind,
      deck: shuffle(bank.map((_, i) => i)).slice(0, rounds),
      i: 0,
      phase: 'vote', // vote | reveal | over
      votes: {},
      roster: players.map(p => p.id),
      names: Object.fromEntries(players.map(p => [p.id, p.name])),
      scores: Object.fromEntries(players.map(p => [p.id, 0])),
      tally: null,
    };
  };
}

function reveal(s) {
  const counts = {};
  Object.values(s.votes).forEach(v => (counts[v] = (counts[v] || 0) + 1));
  const max = Math.max(0, ...Object.values(counts));
  const top = Object.keys(counts).filter(k => counts[k] === max);
  for (const [pid, v] of Object.entries(s.votes)) if (top.length === 1 && v === top[0]) s.scores[pid] += 1;
  s.tally = { counts, top };
  s.phase = 'reveal';
}

function action(s, pid, a, ctx) {
  if (a.kind === 'vote') {
    if (s.phase !== 'vote' || !s.roster.includes(pid)) throw new Error('Not voting now.');
    const valid = s.kind === 'wyr' ? ['a', 'b'].includes(a.choice) : s.roster.includes(a.choice);
    if (!valid) throw new Error('Pick an option.');
    s.votes[pid] = a.choice;
    if (s.roster.every(id => s.votes[id])) reveal(s);
    return;
  }
  if (a.kind === 'advance') {
    if (!ctx.isHost) throw new Error('Only the host can do that.');
    if (s.phase === 'vote') { if (!Object.keys(s.votes).length) throw new Error('Nobody voted yet.'); return reveal(s); }
    if (s.phase === 'reveal') {
      if (s.i + 1 >= s.deck.length) { s.phase = 'over'; return; }
      s.i++; s.votes = {}; s.tally = null; s.phase = 'vote';
    }
    return;
  }
  throw new Error('Unknown move.');
}

function botMove(s, pid) {
  if (s.phase !== 'vote' || s.votes[pid] || !s.roster.includes(pid)) return null;
  return { kind: 'vote', choice: s.kind === 'wyr' ? pick(['a', 'b']) : pick(s.roster) };
}

function view(s, pid) {
  const q = s.kind === 'wyr' ? WYR[s.deck[s.i]] : LIKELY[s.deck[s.i]];
  return {
    phase: s.phase,
    kind: s.kind,
    n: s.i + 1,
    total: s.deck.length,
    prompt: s.kind === 'wyr' ? { a: q[0], b: q[1] } : { text: `Who's most likely to ${q}?` },
    roster: s.roster,
    names: s.names,
    myVote: s.votes[pid] || null,
    votedIds: Object.keys(s.votes),
    votes: s.phase !== 'vote' ? s.votes : null,
    tally: s.tally,
    scores: s.scores,
  };
}

const base = { minPlayers: 2, maxPlayers: 12, action, view, botMove };
module.exports = {
  wyr: { ...base, create: makeCreate('wyr'), info: { name: 'Would You Rather', emoji: '🤔', blurb: 'Pick a side. Points for siding with the majority.' } },
  likely: { ...base, minPlayers: 3, create: makeCreate('likely'), info: { name: 'Most Likely To', emoji: '👉', blurb: 'Vote who in the room fits best. No hard feelings.' } },
};
