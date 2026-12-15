// Family Trivia: multiple choice, faster correct answers score more.
// The host can paste their own questions (e.g. family questions) before starting.
const { shuffle, pick, clean, rand } = require('./util');

// [question, correct, wrong, wrong, wrong]
const BANK = [
  ['What is the largest planet in our solar system?', 'Jupiter', 'Saturn', 'Neptune', 'Earth'],
  ['How many continents are there?', '7', '5', '6', '8'],
  ['What is the capital of Japan?', 'Tokyo', 'Kyoto', 'Osaka', 'Seoul'],
  ['Which animal is the tallest in the world?', 'Giraffe', 'Elephant', 'Camel', 'Moose'],
  ['How many legs does a spider have?', '8', '6', '10', '12'],
  ['What gas do plants take in from the air?', 'Carbon dioxide', 'Oxygen', 'Helium', 'Nitrogen'],
  ['What is the largest ocean on Earth?', 'Pacific', 'Atlantic', 'Indian', 'Arctic'],
  ['How many minutes are in an hour?', '60', '100', '30', '90'],
  ['What is frozen water called?', 'Ice', 'Steam', 'Dew', 'Fog'],
  ['Which planet is known as the Red Planet?', 'Mars', 'Venus', 'Mercury', 'Jupiter'],
  ['What is the capital of France?', 'Paris', 'Lyon', 'Rome', 'Madrid'],
  ['How many sides does a hexagon have?', '6', '5', '7', '8'],
  ['What do bees make?', 'Honey', 'Milk', 'Silk', 'Wax paper'],
  ['Which is the longest river in Africa?', 'Nile', 'Congo', 'Niger', 'Zambezi'],
  ['What is the hardest natural material?', 'Diamond', 'Gold', 'Iron', 'Quartz'],
  ['How many days are in a leap year?', '366', '365', '364', '360'],
  ['Which country has the most people?', 'India', 'USA', 'Russia', 'Brazil'],
  ['What is the boiling point of water at sea level in Celsius?', '100°', '90°', '212°', '50°'],
  ['Who painted the Mona Lisa?', 'Leonardo da Vinci', 'Picasso', 'Van Gogh', 'Michelangelo'],
  ['What is the largest mammal?', 'Blue whale', 'Elephant', 'Giraffe', 'Hippo'],
  ['How many players are on a soccer team on the field?', '11', '9', '10', '12'],
  ['What is the smallest prime number?', '2', '1', '3', '0'],
  ['What color do you get by mixing blue and yellow?', 'Green', 'Purple', 'Orange', 'Brown'],
  ['Which organ pumps blood through the body?', 'Heart', 'Lungs', 'Liver', 'Kidney'],
  ['What is the capital of Egypt?', 'Cairo', 'Alexandria', 'Giza', 'Luxor'],
  ['Which bird is a symbol of peace?', 'Dove', 'Eagle', 'Owl', 'Crow'],
  ['How many hours are in a day?', '24', '12', '20', '36'],
  ['What is the main language spoken in Brazil?', 'Portuguese', 'Spanish', 'English', 'French'],
  ['What is the fastest land animal?', 'Cheetah', 'Lion', 'Horse', 'Greyhound'],
  ['Which shape has three sides?', 'Triangle', 'Square', 'Circle', 'Pentagon'],
  ['What is the capital of Canada?', 'Ottawa', 'Toronto', 'Vancouver', 'Montreal'],
  ['How many strings does a standard guitar have?', '6', '4', '5', '8'],
  ['What is the chemical symbol for gold?', 'Au', 'Ag', 'Go', 'Gd'],
  ['Which planet is closest to the Sun?', 'Mercury', 'Venus', 'Earth', 'Mars'],
  ['What is the largest desert in the world (hot or cold)?', 'Antarctica', 'Sahara', 'Gobi', 'Arabian'],
  ['How many bones are in the adult human body?', '206', '186', '226', '300'],
  ['What is the tallest mountain above sea level?', 'Everest', 'K2', 'Kilimanjaro', 'Denali'],
  ['Which fruit is known for keeping the doctor away?', 'Apple', 'Banana', 'Orange', 'Grape'],
  ['In which country are the pyramids of Giza?', 'Egypt', 'Mexico', 'Peru', 'Sudan'],
  ['How many colors are in a rainbow?', '7', '5', '6', '8'],
  ['What do caterpillars turn into?', 'Butterflies', 'Beetles', 'Bees', 'Dragonflies'],
  ['What is the square root of 81?', '9', '8', '7', '18'],
  ['Which sea creature has eight arms?', 'Octopus', 'Squid', 'Starfish', 'Jellyfish'],
  ['What is the largest country by area?', 'Russia', 'Canada', 'China', 'USA'],
  ['Which instrument has 88 keys?', 'Piano', 'Organ', 'Accordion', 'Harp'],
  ['What is 12 × 12?', '144', '124', '132', '154'],
  ['Which month has the fewest days?', 'February', 'April', 'June', 'November'],
  ['What is the capital of Australia?', 'Canberra', 'Sydney', 'Melbourne', 'Perth'],
  ['What vitamin do we get from sunlight?', 'Vitamin D', 'Vitamin C', 'Vitamin A', 'Vitamin B12'],
  ['Which planet has the most famous rings?', 'Saturn', 'Jupiter', 'Uranus', 'Neptune'],
  ['How many teaspoons are in a tablespoon?', '3', '2', '4', '5'],
  ['Which animal is known as the King of the Jungle?', 'Lion', 'Tiger', 'Gorilla', 'Elephant'],
  ['What do you call a baby cat?', 'Kitten', 'Cub', 'Pup', 'Calf'],
  ['How many weeks are in a year?', '52', '48', '50', '54'],
  ['What is the opposite of "ancient"?', 'Modern', 'Old', 'Historic', 'Antique'],
];

const QUESTION_MS = 20000;

function parseCustom(text) {
  // One per line: Question | right answer | wrong | wrong | wrong
  return String(text || '').split('\n').map(l => l.split('|').map(x => clean(x, 120))).filter(p => p.length >= 3 && p.every(Boolean)).slice(0, 40);
}

function create(players, options = {}, now) {
  const custom = parseCustom(options.custom);
  const count = Math.min(30, Math.max(3, Number(options.count) || 10));
  let qs = shuffle(BANK.slice()).slice(0, count);
  if (custom.length) qs = options.onlyCustom ? custom : shuffle([...custom, ...qs.slice(0, Math.max(0, count - custom.length))]);
  const s = {
    questions: qs.map(([q, right, ...wrong]) => {
      const choices = shuffle([right, ...wrong.slice(0, 3)]);
      return { q, choices, answer: choices.indexOf(right) };
    }),
    i: -1,
    roster: players.map(p => p.id),
    names: Object.fromEntries(players.map(p => [p.id, p.name])),
    scores: Object.fromEntries(players.map(p => [p.id, 0])),
    bots: players.filter(p => p.bot).map(p => p.id),
  };
  next(s, now);
  return s;
}

function next(s, now) {
  s.i++;
  if (s.i >= s.questions.length) { s.phase = 'over'; return; }
  s.phase = 'question';
  s.started = now;
  s.deadline = now + QUESTION_MS;
  s.answers = {};
  s.gained = {};
  s.botPlan = Object.fromEntries(s.bots.map(id => [id, { at: now + rand(2500, 12000), right: Math.random() < 0.6 }]));
}

function reveal(s) {
  const q = s.questions[s.i];
  for (const [pid, a] of Object.entries(s.answers)) {
    if (a.choice === q.answer) {
      const pts = 500 + Math.round(500 * Math.max(0, 1 - (a.t - s.started) / QUESTION_MS));
      s.scores[pid] += pts;
      s.gained[pid] = pts;
    }
  }
  s.phase = 'reveal';
}

function action(s, pid, a, ctx) {
  if (a.kind === 'answer') {
    if (s.phase !== 'question' || !s.roster.includes(pid)) throw new Error('Too late!');
    if (s.answers[pid]) throw new Error('Already answered.');
    const c = Number(a.choice);
    if (!(c >= 0 && c < s.questions[s.i].choices.length)) throw new Error('Pick an answer.');
    s.answers[pid] = { choice: c, t: ctx.now };
    if (s.roster.every(id => s.answers[id])) reveal(s);
    return;
  }
  if (a.kind === 'advance') {
    if (!ctx.isHost) throw new Error('Only the host can do that.');
    if (s.phase === 'question') return reveal(s);
    if (s.phase === 'reveal') return next(s, ctx.now);
    return;
  }
  throw new Error('Unknown move.');
}

function tick(s, now) {
  if (s.phase === 'question' && now >= s.deadline) { reveal(s); return true; }
  return false;
}

function botMove(s, pid, now) {
  if (s.phase !== 'question' || s.answers[pid]) return null;
  const plan = s.botPlan[pid];
  if (!plan || now < plan.at) return null;
  const q = s.questions[s.i];
  const wrong = q.choices.map((_, i) => i).filter(i => i !== q.answer);
  return { kind: 'answer', choice: plan.right ? q.answer : pick(wrong) };
}

function view(s, pid) {
  const q = s.questions[Math.min(s.i, s.questions.length - 1)];
  return {
    phase: s.phase,
    n: s.i + 1,
    total: s.questions.length,
    q: q.q,
    choices: q.choices,
    answer: s.phase === 'reveal' ? q.answer : null,
    deadline: s.deadline,
    myAnswer: s.answers[pid] ? s.answers[pid].choice : null,
    answeredIds: Object.keys(s.answers || {}),
    picks: s.phase === 'reveal' ? Object.fromEntries(Object.entries(s.answers).map(([k, v]) => [k, v.choice])) : null,
    gained: s.phase === 'reveal' ? s.gained : null,
    roster: s.roster,
    names: s.names,
    scores: s.scores,
  };
}

module.exports = {
  minPlayers: 1, maxPlayers: 12, create, action, view, tick, botMove, botPoll: true,
  info: { name: 'Family Trivia', emoji: '❓', blurb: 'Quick-fire questions. Add your own family questions too.' },
};
