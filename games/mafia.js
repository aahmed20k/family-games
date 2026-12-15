// Mafia: the app is the narrator. At night the mafia picks a target, the doctor protects someone,
// the detective checks someone. By day everyone argues out loud and votes someone out.
const { shuffle, pick } = require('./util');

function rolesFor(n) {
  const mafia = n >= 12 ? 3 : n >= 8 ? 2 : 1;
  const roles = [...Array(mafia).fill('mafia'), 'doctor', 'detective'];
  while (roles.length < n) roles.push('villager');
  return shuffle(roles);
}

function create(players, options = {}, now) {
  if (players.length < 5) throw new Error('Mafia needs at least 5 players (bots can fill in).');
  const ids = players.map(p => p.id);
  const roles = rolesFor(ids.length);
  const s = {
    roster: ids,
    names: Object.fromEntries(players.map(p => [p.id, p.name])),
    bots: players.filter(p => p.bot).map(p => p.id),
    role: Object.fromEntries(ids.map((id, i) => [id, roles[i]])),
    alive: Object.fromEntries(ids.map(id => [id, true])),
    revealRoles: options.reveal !== false,
    dayMinutes: Math.min(10, Math.max(1, Number(options.dayMinutes) || 3)),
    day: 0,
    seen: {},
    phase: 'roles', // roles | night | dawn | day | vote | verdict | over
    history: [],
    checks: {}, // detective results: id -> 'mafia' | 'innocent'
    suspicion: {},
  };
  return s;
}

const living = s => s.roster.filter(id => s.alive[id]);
const livingMafia = s => living(s).filter(id => s.role[id] === 'mafia');

function startNight(s) {
  s.phase = 'night';
  s.night = { kills: {}, save: null, check: null, done: {} };
}

function nightDone(s) {
  return living(s).every(id => s.night.done[id]);
}

function resolveNight(s, now) {
  const votes = Object.values(s.night.kills);
  let target = null;
  if (votes.length) {
    const c = {};
    votes.forEach(v => (c[v] = (c[v] || 0) + 1));
    const max = Math.max(...Object.values(c));
    target = pick(Object.keys(c).filter(k => c[k] === max));
  }
  s.day++;
  const saved = target && s.night.save === target;
  if (target && !saved) s.alive[target] = false;
  if (s.night.check) {
    const det = living(s).find(id => s.role[id] === 'detective') || s.roster.find(id => s.role[id] === 'detective');
    s.checks[s.night.check] = s.role[s.night.check] === 'mafia' ? 'mafia' : 'innocent';
    s.lastCheck = { by: det, id: s.night.check, result: s.checks[s.night.check] };
  } else s.lastCheck = null;
  s.dawn = { victim: saved ? null : target, saved: !!saved };
  s.history.push(saved ? `Night ${s.day}: the doctor saved someone!` : target ? `Night ${s.day}: ${s.names[target]} was taken out.` : `Night ${s.day}: a quiet night.`);
  s.phase = 'dawn';
  checkWin(s);
}

function checkWin(s) {
  const m = livingMafia(s).length;
  const others = living(s).length - m;
  if (m === 0) { s.winner = 'town'; s.phase = 'over'; }
  else if (m >= others) { s.winner = 'mafia'; s.phase = 'over'; }
}

function startDay(s, now) {
  s.phase = 'day';
  s.deadline = now + s.dayMinutes * 60000;
}

function startVote(s) {
  s.phase = 'vote';
  s.votes = {};
}

function tallyVote(s) {
  const c = {};
  Object.values(s.votes).forEach(v => v !== 'skip' && (c[v] = (c[v] || 0) + 1));
  const max = Math.max(0, ...Object.values(c));
  const top = Object.keys(c).filter(k => c[k] === max);
  const majority = max > living(s).length / 2;
  s.verdict = { out: top.length === 1 && max > 0 && (majority || max >= 2) ? top[0] : null, counts: c, votes: { ...s.votes } };
  if (s.verdict.out) {
    s.alive[s.verdict.out] = false;
    s.history.push(`Day ${s.day}: the town voted out ${s.names[s.verdict.out]}${s.revealRoles ? ` (${s.role[s.verdict.out]})` : ''}.`);
  } else s.history.push(`Day ${s.day}: no one was voted out.`);
  s.phase = 'verdict';
  checkWin(s);
}

function action(s, pid, a, ctx) {
  const alive = s.alive[pid];
  switch (a.kind) {
    case 'seen':
      if (s.phase !== 'roles') return;
      s.seen[pid] = true;
      if (s.roster.every(id => s.seen[id])) startNight(s);
      return;
    case 'night': {
      if (s.phase !== 'night' || !alive) throw new Error('Not now.');
      if (s.night.done[pid]) throw new Error('You already chose.');
      const t = a.target;
      if (!s.alive[t]) throw new Error('Pick someone still in the game.');
      const r = s.role[pid];
      if (r === 'mafia') { if (s.role[t] === 'mafia') throw new Error("That's your teammate."); s.night.kills[pid] = t; }
      else if (r === 'doctor') { if (s.lastSave === t && t === pid) throw new Error("You can't save yourself two nights in a row."); s.night.save = t; s.lastSave = t; }
      else if (r === 'detective') { if (t === pid) throw new Error('Check someone else.'); s.night.check = t; }
      else s.suspicion[pid] = t; // villagers tap too so nobody can tell roles by who's busy
      s.night.done[pid] = true;
      if (nightDone(s)) resolveNight(s, ctx.now);
      return;
    }
    case 'vote':
      if (s.phase !== 'vote' || !alive) throw new Error('Not voting now.');
      if (a.target !== 'skip' && (!s.alive[a.target] || a.target === pid)) throw new Error('Pick someone else who is still in.');
      s.votes[pid] = a.target;
      if (living(s).every(id => s.votes[id])) tallyVote(s);
      return;
    case 'advance':
      if (!ctx.isHost) throw new Error('Only the host can do that.');
      if (s.phase === 'roles') return startNight(s);
      if (s.phase === 'night') { living(s).forEach(id => (s.night.done[id] = true)); return resolveNight(s, ctx.now); }
      if (s.phase === 'dawn') return startDay(s, ctx.now);
      if (s.phase === 'day') return startVote(s);
      if (s.phase === 'vote') return tallyVote(s);
      if (s.phase === 'verdict') return startNight(s);
      return;
  }
  throw new Error('Unknown move.');
}

function tick(s, now) {
  if (s.phase === 'day' && now >= s.deadline) { startVote(s); return true; }
  return false;
}

function botMove(s, pid) {
  if (s.phase === 'roles' && !s.seen[pid]) return { kind: 'seen' };
  if (!s.alive[pid]) return null;
  const others = living(s).filter(id => id !== pid);
  if (s.phase === 'night' && !s.night.done[pid]) {
    const r = s.role[pid];
    if (r === 'mafia') {
      const teamPick = Object.values(s.night.kills)[0];
      return { kind: 'night', target: teamPick || pick(others.filter(id => s.role[id] !== 'mafia')) };
    }
    if (r === 'doctor') return { kind: 'night', target: s.lastSave === pid ? pick(others) : pick([pid, ...others]) };
    if (r === 'detective') {
      const unchecked = others.filter(id => !s.checks[id]);
      return { kind: 'night', target: pick(unchecked.length ? unchecked : others) };
    }
    return { kind: 'night', target: pick(others) };
  }
  if (s.phase === 'vote' && !s.votes[pid]) {
    const r = s.role[pid];
    if (r === 'mafia') return { kind: 'vote', target: pick(others.filter(id => s.role[id] !== 'mafia')) };
    if (r === 'detective') {
      const known = others.find(id => s.checks[id] === 'mafia');
      if (known) return { kind: 'vote', target: known };
      const clean = new Set(Object.keys(s.checks).filter(id => s.checks[id] === 'innocent'));
      return { kind: 'vote', target: pick(others.filter(id => !clean.has(id))) || 'skip' };
    }
    // follow the crowd a little, otherwise random
    const cur = Object.values(s.votes).filter(v => v !== 'skip' && v !== pid && s.alive[v]);
    if (cur.length && Math.random() < 0.5) return { kind: 'vote', target: pick(cur) };
    return { kind: 'vote', target: Math.random() < 0.15 ? 'skip' : pick(others) };
  }
  return null;
}

function view(s, pid) {
  const r = s.role[pid];
  const over = s.phase === 'over';
  const v = {
    phase: s.phase,
    day: s.day,
    roster: s.roster,
    names: s.names,
    alive: s.alive,
    myRole: r,
    amAlive: !!s.alive[pid],
    seen: !!s.seen[pid],
    seenCount: Object.keys(s.seen).length,
    partners: r === 'mafia' ? s.roster.filter(id => s.role[id] === 'mafia' && id !== pid) : [],
    myChecks: r === 'detective' ? s.checks : null,
    deadRoles: s.revealRoles ? Object.fromEntries(s.roster.filter(id => !s.alive[id]).map(id => [id, s.role[id]])) : {},
    history: s.history,
    deadline: s.deadline,
    winner: s.winner || null,
    roles: over ? s.role : null,
  };
  if (s.phase === 'night') {
    v.nightDone = !!s.night.done[pid];
    v.nightCount = Object.keys(s.night.done).length;
    v.nightTotal = living(s).length;
    if (r === 'mafia') v.mafiaPicks = s.night.kills;
  }
  if (s.phase === 'dawn' || (over && s.dawn && s.history.length && s.history[s.history.length - 1].startsWith('Night'))) {
    v.dawn = s.dawn;
    if (r === 'detective' && s.lastCheck) v.checkResult = s.lastCheck;
  }
  if (s.phase === 'vote') { v.myVote = s.votes[pid] || null; v.votedIds = Object.keys(s.votes); }
  if (s.phase === 'verdict' || (over && s.verdict)) v.verdict = s.verdict;
  return v;
}

module.exports = {
  minPlayers: 5, maxPlayers: 12, create, action, view, tick, botMove,
  info: { name: 'Mafia', emoji: '🌙', blurb: 'The app narrates. Mafia strikes at night; the town argues and votes by day.' },
};
