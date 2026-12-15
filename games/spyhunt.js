// Spy Hunt: everyone knows the location except the spy. Ask each other questions
// out loud, then vote. The spy can try to guess the location at any time.
const { shuffle, pick } = require('./util');

const LOCATIONS = {
  'Airplane': ['Pilot', 'Flight attendant', 'First-class passenger', 'Crying baby', 'Air marshal', 'Mechanic'],
  'Beach': ['Lifeguard', 'Surfer', 'Ice cream seller', 'Tourist', 'Kid building a sandcastle', 'Photographer'],
  'Hospital': ['Doctor', 'Nurse', 'Patient', 'Surgeon', 'Visitor', 'Janitor'],
  'School': ['Teacher', 'Principal', 'Student', 'Lunch lady', 'Janitor', 'Coach'],
  'Restaurant': ['Chef', 'Waiter', 'Food critic', 'Customer', 'Dishwasher', 'Manager'],
  'Movie theater': ['Ticket seller', 'Popcorn seller', 'Moviegoer', 'Projectionist', 'Couple on a date', 'Kid'],
  'Supermarket': ['Cashier', 'Shopper', 'Stock clerk', 'Butcher', 'Security guard', 'Kid begging for candy'],
  'Wedding': ['Bride', 'Groom', 'Photographer', 'Caterer', 'Uncle who dances too much', 'DJ'],
  'Zoo': ['Zookeeper', 'Vet', 'Tourist', 'Kid', 'Ticket seller', 'Photographer'],
  'Space station': ['Commander', 'Engineer', 'Scientist', 'Space tourist', 'Doctor', 'Pilot'],
  'Pirate ship': ['Captain', 'Cook', 'Prisoner', 'Lookout', 'Sailor', 'Parrot keeper'],
  'Bank': ['Teller', 'Manager', 'Robber', 'Security guard', 'Customer', 'Armored truck driver'],
  'Mosque': ['Imam', 'Worshipper', 'Kid', 'Caretaker', 'Visitor', 'Volunteer'],
  'Gym': ['Personal trainer', 'Bodybuilder', 'Beginner', 'Yoga teacher', 'Front desk', 'Cleaner'],
  'Airport security': ['TSA agent', 'Traveler', 'Pilot', 'Dog handler', 'Lost tourist', 'Businessperson'],
  'Amusement park': ['Ride operator', 'Mascot', 'Kid', 'Parent', 'Food vendor', 'Teenager'],
  'Camping trip': ['Scout leader', 'Kid', 'Park ranger', 'Cook', 'Hiker', 'Person scared of bugs'],
  'Hair salon': ['Stylist', 'Customer', 'Receptionist', 'Gossiping client', 'Barber', 'Trainee'],
  'Police station': ['Detective', 'Officer', 'Suspect', 'Lawyer', 'Witness', 'Chief'],
  'Dentist office': ['Dentist', 'Hygienist', 'Patient', 'Receptionist', 'Nervous kid', 'Parent'],
};

function create(players, options = {}, now) {
  if (players.length < 3) throw new Error('Spy Hunt needs at least 3 players.');
  const minutes = Math.min(15, Math.max(3, Number(options.minutes) || 8));
  const s = {
    minutes,
    roster: players.map(p => p.id),
    names: Object.fromEntries(players.map(p => [p.id, p.name])),
    scores: Object.fromEntries(players.map(p => [p.id, 0])),
    round: 0,
  };
  newRound(s, now);
  return s;
}

function newRound(s, now) {
  const loc = pick(Object.keys(LOCATIONS));
  const roles = shuffle([...LOCATIONS[loc]]);
  s.round++;
  s.location = loc;
  s.spy = pick(s.roster);
  s.roles = {};
  s.roster.filter(id => id !== s.spy).forEach((id, i) => (s.roles[id] = roles[i % roles.length]));
  s.phase = 'play'; // play | vote | spyguess | results
  s.deadline = now + s.minutes * 60000;
  s.firstAsker = pick(s.roster);
  s.votes = {};
  s.result = null;
}

function finish(s, spyWins, reason) {
  if (spyWins) s.scores[s.spy] += 2;
  else s.roster.forEach(id => id !== s.spy && (s.scores[id] += 1));
  s.result = { spyWins, reason };
  s.phase = 'results';
}

function tally(s) {
  const counts = {};
  Object.values(s.votes).forEach(t => (counts[t] = (counts[t] || 0) + 1));
  const max = Math.max(...Object.values(counts));
  const top = Object.keys(counts).filter(k => counts[k] === max);
  s.accused = top.length === 1 ? top[0] : null;
  if (s.accused === s.spy) { s.phase = 'spyguess'; return; }
  finish(s, true, s.accused ? `${s.names[s.accused]} was innocent!` : 'The vote was a tie.');
}

function action(s, pid, a, ctx) {
  switch (a.kind) {
    case 'callvote':
      if (s.phase !== 'play') throw new Error('Not now.');
      s.phase = 'vote';
      s.votes = {};
      return;
    case 'vote':
      if (s.phase !== 'vote') throw new Error('Not voting now.');
      if (!s.roster.includes(a.target) || a.target === pid) throw new Error('Pick someone else.');
      s.votes[pid] = a.target;
      if (s.roster.every(id => s.votes[id])) tally(s);
      return;
    case 'spyguess': {
      if (pid !== s.spy || !['play', 'spyguess'].includes(s.phase)) throw new Error('Only the spy can guess.');
      if (!LOCATIONS[a.location]) throw new Error('Pick a location.');
      const right = a.location === s.location;
      s.spyGuess = a.location;
      finish(s, right, right ? `The spy guessed it: ${s.location}!` : `The spy guessed ${a.location}. Wrong!`);
      return;
    }
    case 'advance':
      if (!ctx.isHost) throw new Error('Only the host can do that.');
      if (s.phase === 'vote') { if (!Object.keys(s.votes).length) throw new Error('Nobody voted.'); return tally(s); }
      if (s.phase === 'spyguess') return finish(s, false, 'The spy was caught and gave up.');
      if (s.phase === 'results') return newRound(s, ctx.now);
      return;
  }
  throw new Error('Unknown move.');
}

function tick(s, now) {
  if (s.phase === 'play' && now >= s.deadline) { s.phase = 'vote'; s.votes = {}; return true; }
  return false;
}

function view(s, pid) {
  const isSpy = pid === s.spy;
  return {
    phase: s.phase,
    round: s.round,
    deadline: s.deadline,
    isSpy,
    location: isSpy && s.phase !== 'results' ? null : s.location,
    role: s.roles[pid] || null,
    locations: Object.keys(LOCATIONS),
    firstAsker: s.firstAsker,
    myVote: s.votes[pid] || null,
    votedIds: Object.keys(s.votes),
    accused: s.phase === 'spyguess' || s.phase === 'results' ? s.accused : null,
    spy: s.phase === 'results' ? s.spy : null,
    result: s.result,
    roster: s.roster,
    names: s.names,
    scores: s.scores,
  };
}

module.exports = {
  minPlayers: 3, maxPlayers: 12, create, action, view, tick,
  info: { name: 'Spy Hunt', emoji: '🔎', blurb: 'Everyone knows the place except the spy. Ask questions out loud.' },
};
