/* Ludo, Mafia, Texas Hold'em */

// ---------- Ludo ----------
const LUDO_TRACK = (() => {
  const t = [];
  for (let x = 1; x <= 5; x++) t.push([x, 6]);
  for (let y = 5; y >= 0; y--) t.push([6, y]);
  t.push([7, 0]);
  for (let y = 0; y <= 5; y++) t.push([8, y]);
  for (let x = 9; x <= 14; x++) t.push([x, 6]);
  t.push([14, 7]);
  for (let x = 14; x >= 9; x--) t.push([x, 8]);
  for (let y = 9; y <= 14; y++) t.push([8, y]);
  t.push([7, 14]);
  for (let y = 14; y >= 9; y--) t.push([6, y]);
  for (let x = 5; x >= 0; x--) t.push([x, 8]);
  t.push([0, 7], [0, 6]);
  return t;
})();
const LUDO_START = { red: 0, green: 13, yellow: 26, blue: 39 };
const LUDO_SAFE = [0, 8, 13, 21, 26, 34, 39, 47];
const LUDO_HOME = {
  red: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
  green: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
  yellow: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]],
  blue: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
};
const LUDO_BASE = { red: [0, 0], green: [9, 0], yellow: [9, 9], blue: [0, 9] };
const LUDO_DONE = { red: [6.5, 7.5], green: [7.5, 6.5], yellow: [8.5, 7.5], blue: [7.5, 8.5] };
const LUDO_FILL = { red: '#d6453d', green: '#2e9e5b', yellow: '#e8b931', blue: '#2f6fd6' };
const LUDO_LIGHT = { red: '#f6c9c5', green: '#bfe6cf', yellow: '#f8e6a8', blue: '#c3d6f7' };

function ludoPos(color, p, i) {
  if (p === -1) { const [bx, by] = LUDO_BASE[color]; return [bx + [2, 4, 2, 4][i], by + [2, 2, 4, 4][i]]; }
  if (p === 56) return LUDO_DONE[color];
  if (p > 50) { const [x, y] = LUDO_HOME[color][p - 51]; return [x + 0.5, y + 0.5]; }
  const [x, y] = LUDO_TRACK[(LUDO_START[color] + p) % 52];
  return [x + 0.5, y + 0.5];
}

function ludoBoard(g) {
  const cells = [];
  LUDO_TRACK.forEach(([x, y], i) => {
    const startColor = Object.keys(LUDO_START).find(c => LUDO_START[c] === i);
    cells.push(`<rect x="${x}" y="${y}" width="1" height="1" fill="${startColor ? LUDO_FILL[startColor] : '#fff'}" stroke="#999" stroke-width=".03"/>`);
    if (LUDO_SAFE.includes(i) && !startColor) cells.push(`<text x="${x + 0.5}" y="${y + 0.72}" font-size=".6" text-anchor="middle" fill="#999">★</text>`);
  });
  for (const [c, list] of Object.entries(LUDO_HOME)) list.forEach(([x, y]) => cells.push(`<rect x="${x}" y="${y}" width="1" height="1" fill="${LUDO_FILL[c]}" stroke="#999" stroke-width=".03"/>`));
  const bases = Object.entries(LUDO_BASE).map(([c, [x, y]]) => `
    <rect x="${x}" y="${y}" width="6" height="6" fill="${LUDO_FILL[c]}"/>
    <rect x="${x + 0.8}" y="${y + 0.8}" width="4.4" height="4.4" rx=".4" fill="#fff"/>
    ${[[2, 2], [4, 2], [2, 4], [4, 4]].map(([dx, dy]) => `<circle cx="${x + dx}" cy="${y + dy}" r=".55" fill="${LUDO_LIGHT[c]}"/>`).join('')}`).join('');
  const center = `
    <polygon points="6,6 7.5,7.5 6,9" fill="${LUDO_FILL.red}"/><polygon points="6,6 9,6 7.5,7.5" fill="${LUDO_FILL.green}"/>
    <polygon points="9,6 9,9 7.5,7.5" fill="${LUDO_FILL.yellow}"/><polygon points="6,9 9,9 7.5,7.5" fill="${LUDO_FILL.blue}"/>`;
  // tokens, offset when several share a cell
  const spots = {};
  const tokens = [];
  for (const seat of g.seats) seat.tokens.forEach((p, i) => {
    const [x, y] = ludoPos(seat.color, p, i);
    const key = `${x},${y}`;
    const k = (spots[key] = (spots[key] || 0) + 1) - 1;
    const off = p === -1 ? [0, 0] : [[0, 0], [0.22, -0.2], [-0.22, 0.2], [0.22, 0.2]][k % 4];
    const mine = seat.id === S.you;
    const movable = mine && g.movable.includes(i);
    tokens.push(`<g class="ltok ${movable ? 'can' : ''}" ${movable ? `data-act="ltok" data-i="${i}"` : ''}>
      ${movable ? `<circle cx="${x + off[0]}" cy="${y + off[1]}" r=".52" fill="none" stroke="#fff" stroke-width=".12"><animate attributeName="r" values=".45;.6;.45" dur="1s" repeatCount="indefinite"/></circle>` : ''}
      <circle cx="${x + off[0]}" cy="${y + off[1]}" r=".38" fill="${LUDO_FILL[seat.color]}" stroke="#222" stroke-width=".07"/>
      <circle cx="${x + off[0]}" cy="${y + off[1]}" r=".15" fill="#fff8"/>
      ${movable ? `<circle cx="${x + off[0]}" cy="${y + off[1]}" r=".75" fill="transparent"/>` : ''}</g>`);
  });
  return `<svg class="ludo" viewBox="0 0 15 15">${bases}${cells.join('')}${center}${tokens.join('')}</svg>`;
}

const PIPS = { 1: [[1, 1]], 2: [[0, 0], [2, 2]], 3: [[0, 0], [1, 1], [2, 2]], 4: [[0, 0], [2, 0], [0, 2], [2, 2]], 5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]], 6: [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]] };
const dieSVG = n => `<svg viewBox="0 0 30 30" class="die"><rect x="1" y="1" width="28" height="28" rx="6" fill="#fff"/>${(PIPS[n] || []).map(([x, y]) => `<circle cx="${7 + x * 8}" cy="${7 + y * 8}" r="3" fill="#222"/>`).join('')}</svg>`;

VIEWS.ludo = g => {
  const top = gameTop('Ludo');
  const mine = g.turnId === S.you && g.phase !== 'over';
  const myColor = g.seats.find(x => x.id === S.you)?.color;
  const banner = g.phase === 'over'
    ? `<div class="turnbanner mine">🏆 ${esc(nameOf(g.winner))} wins!</div>`
    : `<div class="turnbanner" style="background:${LUDO_FILL[g.turnColor]};color:${g.turnColor === 'yellow' ? '#222' : '#fff'}">${mine ? (g.phase === 'roll' ? 'Your turn — roll!' : 'Tap a glowing token') : `${esc(nameOf(g.turnId))}'s turn`}</div>`;
  return `${top}${banner}
    ${ludoBoard(g)}
    <div class="row" style="justify-content:center;gap:16px;margin:8px 0">
      <div class="dicebox ${g.rollId ? 'rolled' : ''}" data-roll="${g.rollId}">${g.dice ? dieSVG(g.dice) : dieSVG(0)}</div>
      ${mine && g.phase === 'roll' ? `<button class="primary" style="padding:16px 28px;font-size:18px" data-act="roll">Roll</button>` : ''}
    </div>
    <div class="panel"><div class="ludoseats">${g.seats.map(x => `<div><span class="ldot" style="background:${LUDO_FILL[x.color]}"></span>${who(x.id)} <span class="muted small">${x.home}/4 home</span></div>`).join('')}</div>
      ${myColor ? `<p class="small muted" style="margin:6px 0 0">You're ${myColor}. ★ squares and starting squares are safe.</p>` : ''}</div>
    <div class="panel log">${g.log.slice().reverse().map(l => `<div>${esc(l)}</div>`).join('')}</div>
    ${g.phase === 'over' ? hostBtn('Back to lobby', 'endgame', 'primary') : ''}`;
};
reg('ludo', {
  roll: () => act({ kind: 'roll' }),
  ltok: d => act({ kind: 'move', token: Number(d.i) }),
});

// ---------- Mafia ----------
ui.mafiaPeek = false;
const ROLE_INFO = {
  mafia: ['🔪 Mafia', 'Each night, pick someone to take out. By day, blend in.'],
  doctor: ['🩺 Doctor', 'Each night, protect one person (you can save yourself, just not two nights in a row).'],
  detective: ['🔍 Detective', "Each night, check one person. You'll learn if they're Mafia."],
  villager: ['🏠 Villager', 'Find the Mafia by talking and voting. Trust no one.'],
};
VIEWS.mafia = g => {
  const top = gameTop('Mafia', g.day ? `day ${g.day}` : '');
  const [roleName, roleHelp] = ROLE_INFO[g.myRole];
  const card = ui.mafiaPeek
    ? `<div class="secret ${g.myRole === 'mafia' ? 'imp' : ''}" data-act="peek"><div class="muted">Your role</div><div class="big">${roleName}</div>
        <div class="small">${roleHelp}</div>
        ${g.partners.length ? `<div class="small" style="margin-top:6px">Your partner${g.partners.length > 1 ? 's' : ''}: <b>${g.partners.map(id => esc(nameOf(id))).join(', ')}</b></div>` : ''}
        ${g.myChecks && Object.keys(g.myChecks).length ? `<div class="small" style="margin-top:6px">${Object.entries(g.myChecks).map(([id, r]) => `${esc(nameOf(id))}: <b>${r}</b>`).join(' · ')}</div>` : ''}
        <div class="muted small">Tap to hide</div></div>`
    : `<div class="cover" data-act="peek">Tap to see your role<br><span class="muted small">Keep your screen hidden</span></div>`;
  const others = g.roster.filter(id => g.alive[id] && id !== S.you);
  const status = `<div class="panel"><h3>Players</h3><div class="mafiaroster">${g.roster.map(id => `<span class="${g.alive[id] ? '' : 'dead'}">${esc(nameOf(id))}${g.deadRoles[id] ? ` <small>(${g.deadRoles[id]})</small>` : g.roles ? ` <small>(${g.roles[id]})</small>` : ''}</span>`).join('')}</div></div>`;
  const hist = g.history.length ? `<div class="panel log">${g.history.slice().reverse().map(h => `<div>${esc(h)}</div>`).join('')}</div>` : '';
  let body = '';
  if (g.phase === 'roles') {
    body = `${card}${g.seen ? `<p class="center muted">Waiting for everyone (${g.seenCount}/${g.roster.length})…</p>` : `<button class="primary block" data-act="seen">I know my role</button>`}${hostBtn('Start the night now')}`;
  } else if (!g.amAlive && g.phase !== 'over') {
    body = `<div class="secret"><div class="big">You're out 💀</div><div>Stay quiet and enjoy the show. No hints!</div></div>`;
  } else if (g.phase === 'night') {
    const prompt = { mafia: 'Who should the Mafia take out?', doctor: 'Who will you protect tonight?', detective: 'Who do you want to investigate?', villager: 'Who do you suspect? (Just for show, so nobody can tell who has a night job.)' }[g.myRole];
    const list = g.myRole === 'doctor' ? g.roster.filter(id => g.alive[id]) : g.myRole === 'mafia' ? others.filter(id => !g.partners.includes(id)) : others;
    body = `<div class="night">🌙 Night ${g.day + 1}. Everyone look at your phone.</div>${card}
      ${g.nightDone ? `<p class="center muted">Done. Waiting for the night to end (${g.nightCount}/${g.nightTotal})…</p>`
        : `<h3>${prompt}</h3>${list.map(id => {
          const mates = g.mafiaPicks ? Object.entries(g.mafiaPicks).filter(([, t]) => t === id).map(([m]) => esc(nameOf(m))) : [];
          return `<button class="votebtn" data-act="night" data-id="${id}"><span>${who(id)}</span><span class="small muted">${mates.length ? '🔪 ' + mates.join(', ') : ''}</span></button>`;
        }).join('')}`}
      ${hostBtn('End the night now')}`;
  } else if (g.phase === 'dawn') {
    const d = g.dawn || {};
    body = `<div class="secret ${d.victim ? 'imp' : ''}"><div class="muted">☀️ Morning</div>
      <div class="big" style="font-size:24px">${d.victim ? `${esc(nameOf(d.victim))} was taken out!` : d.saved ? 'The doctor saved someone!' : 'Nobody was hurt.'}</div>
      ${d.victim && g.deadRoles[d.victim] ? `<div>They were: <b>${g.deadRoles[d.victim]}</b></div>` : ''}</div>
      ${g.checkResult ? `<div class="panel">🔍 Your check: <b>${esc(nameOf(g.checkResult.id))}</b> is <b>${g.checkResult.result === 'mafia' ? 'MAFIA' : 'not mafia'}</b>. Keep it to yourself… or not.</div>` : ''}
      ${hostBtn('Start the day', 'advance', 'primary')}`;
  } else if (g.phase === 'day') {
    body = `${card}<div class="row spread"><b>☀️ Discuss out loud: who's Mafia?</b>${timerHTML(g.deadline)}</div>
      <p class="small muted">When the timer runs out (or the host is ready) everyone votes.</p>${hostBtn('Vote now', 'advance', 'primary')}`;
  } else if (g.phase === 'vote') {
    body = `<h2>Vote someone out</h2>
      ${others.map(id => `<button class="votebtn ${g.myVote === id ? 'sel' : ''}" data-act="vote" data-id="${id}"><span>${who(id)}</span><span class="small muted">${g.votedIds.includes(id) ? '✓ voted' : ''}</span></button>`).join('')}
      <button class="votebtn ${g.myVote === 'skip' ? 'sel' : ''}" data-act="vote" data-id="skip"><span>Skip (no one)</span></button>
      ${waitNote(g.votedIds, g.roster.filter(id => g.alive[id]), 'voted')}${hostBtn('Close voting now')}`;
  } else if (g.phase === 'verdict') {
    const v = g.verdict;
    body = `<div class="secret ${v.out ? 'imp' : ''}"><div class="big" style="font-size:24px">${v.out ? `${esc(nameOf(v.out))} is out!` : 'No one was voted out.'}</div>
      ${v.out && g.deadRoles[v.out] ? `<div>They were: <b>${g.deadRoles[v.out]}</b></div>` : ''}</div>
      <h3>Votes</h3>${Object.entries(v.votes).map(([a, b]) => `<div class="clue"><span>${esc(nameOf(a))}</span><span>→ ${b === 'skip' ? 'skip' : esc(nameOf(b))}</span></div>`).join('')}
      ${hostBtn('Night falls…', 'advance', 'primary')}`;
  }
  if (g.phase === 'over') {
    body = `<div class="secret ${g.winner === 'mafia' ? 'imp' : ''}"><div class="big">${g.winner === 'mafia' ? '🔪 The Mafia wins!' : '🏠 The town wins!'}</div></div>
      <h3>Everyone's roles</h3>${g.roster.map(id => `<div class="clue"><span>${esc(nameOf(id))}${g.alive[id] ? '' : ' 💀'}</span><span>${ROLE_INFO[g.roles[id]][0]}</span></div>`).join('')}
      ${hostBtn('Back to lobby', 'endgame', 'primary')}`;
    return `${top}${body}${hist}`;
  }
  return `${top}${body}${status}${hist}`;
};
ON_STATE.push((prev, st) => { if (st.game?.type === 'mafia' && prev?.game?.phase !== st.game.phase) ui.mafiaPeek = false; });
reg('mafia', {
  peek: () => { ui.mafiaPeek = !ui.mafiaPeek; render(); },
  seen: () => act({ kind: 'seen' }),
  night: d => act({ kind: 'night', target: d.id }),
  vote: d => act({ kind: 'vote', target: d.id }),
});

// ---------- Texas Hold'em ----------
ui.raiseTo = null;
const pk = (c, cls = '') => (c ? `<span class="pcard ${cls} ${c.s === 'H' || c.s === 'D' ? 'redsuit' : ''}"><span>${c.label.slice(0, -1)}</span><span class="suit">${c.label.slice(-1)}</span></span>` : `<span class="pcard back ${cls}"></span>`);
ON_STATE.push((prev, st) => {
  const g = st.game;
  if (g?.type !== 'holdem') return;
  if (prev?.game?.currentId !== g.currentId || prev?.game?.hand !== g.hand) ui.raiseTo = g.me ? g.me.minTo : null;
});
VIEWS.holdem = g => {
  const top = gameTop("Hold'em", `hand ${g.hand} · blinds ${g.sb}/${g.bb}`);
  if (g.phase === 'over') return `${top}<div class="secret"><div class="big">🏆 ${esc(nameOf(g.winner))} takes all the chips!</div></div>${hostBtn('Back to lobby', 'endgame', 'primary')}`;
  const me = g.players.find(p => p.id === S.you);
  const myTurn = g.currentId === S.you;
  const board = `<div class="board">${[0, 1, 2, 3, 4].map(i => (g.board[i] ? pk(g.board[i]) : '<span class="pcard slot"></span>')).join('')}</div>
    <div class="center"><span class="potchip">Pot ${g.pot}</span></div>`;
  const seats = g.players.filter(p => p.id !== S.you).map(p => `
    <div class="pseat ${p.id === g.currentId ? 'active' : ''} ${p.folded || !p.inHand ? 'out' : ''} ${p.won ? 'winner' : ''}">
      <div class="row spread"><b>${esc(p.name)}${isBot(p.id) ? ' 🤖' : ''}</b><span>${p.dealer ? '<span class="btn-d">D</span>' : ''}${p.sb ? ' <small>SB</small>' : ''}${p.bb ? ' <small>BB</small>' : ''}</span></div>
      <div class="row spread"><span class="small">${p.inHand ? p.chips : 'out'}${p.allIn ? ' · <b>ALL-IN</b>' : ''}${p.folded ? ' · folded' : ''}</span><span class="small">${p.bet ? `bet ${p.bet}` : ''}</span></div>
      ${p.inHand && !p.folded ? `<div class="mini-cards">${p.cards.map(c => pk(c, 'xs')).join('')}</div>` : ''}
      ${p.handName ? `<div class="small">${esc(p.handName)}${p.won ? ` · <b class="good-text">+${p.won}</b>` : ''}</div>` : p.won ? `<div class="small good-text">+${p.won}</div>` : ''}
    </div>`).join('');
  let actions = '';
  if (myTurn && g.phase === 'bet') {
    const m = g.me;
    const raiseTo = Math.max(m.minTo, Math.min(m.maxTo, ui.raiseTo || m.minTo));
    const canRaise = m.maxTo > g.me.bet + m.toCall;
    actions = `<div class="panel">
      <div class="row">
        <button class="danger grow" data-act="fold">Fold</button>
        ${m.toCall ? `<button class="good grow" data-act="call">Call ${Math.min(m.toCall, m.chips)}</button>` : `<button class="good grow" data-act="check">Check</button>`}
      </div>
      ${canRaise ? `<input type="range" class="dial" id="raise" data-input="raiseslide" min="${m.minTo}" max="${m.maxTo}" step="${g.bb / 2 >= 1 ? Math.floor(g.bb / 2) : 1}" value="${raiseTo}"/>
      <div class="row">
        <button class="primary grow" data-act="raise" id="raisebtn">${m.toCall || g.board.length ? 'Raise to' : 'Raise to'} ${raiseTo}</button>
        <button class="grow" data-act="allin">All-in (${m.maxTo})</button>
      </div>` : ''}
    </div>`;
  }
  const mine = me ? `
    <div class="panel me ${me.won ? 'winner' : ''}">
      <div class="row spread"><b>You${me.dealer ? ' <span class="btn-d">D</span>' : ''}${me.sb ? ' <small>SB</small>' : ''}${me.bb ? ' <small>BB</small>' : ''}</b><span><b>${me.chips}</b> chips${me.bet ? ` · bet ${me.bet}` : ''}</span></div>
      <div class="mycards">${me.inHand ? me.cards.map(c => pk(c, 'big')).join('') : '<span class="muted">Out of chips — watching.</span>'}</div>
      ${me.folded ? '<div class="muted center">You folded.</div>' : g.me && g.me.made ? `<div class="center small">You have: <b>${esc(g.me.made)}</b></div>` : ''}
      ${me.won ? `<div class="center good-text">You win ${me.won}!</div>` : ''}
    </div>` : '';
  const banner = g.phase === 'result'
    ? `<div class="turnbanner">Next hand in ${timerHTML(g.resultAt)}</div>`
    : `<div class="turnbanner ${myTurn ? 'mine' : ''}">${myTurn ? 'Your move' : `${esc(nameOf(g.currentId))} is thinking…`}</div>`;
  return `${top}${banner}${board}<div class="pseats">${seats}</div>${mine}${actions}
    ${g.phase === 'result' ? hostBtn('Deal next hand now', 'nexthand') : ''}
    <div class="panel log">${g.log.slice().reverse().map(l => `<div>${esc(l)}</div>`).join('')}</div>
    <p class="center muted small">Play chips only — just for fun.</p>`;
};
reg('holdem', {
  fold: () => act({ kind: 'fold' }),
  check: () => act({ kind: 'check' }),
  call: () => act({ kind: 'call' }),
  raise: () => act({ kind: 'raise', to: ui.raiseTo || S.game.me.minTo }),
  allin: () => { if (confirm('Go all-in?')) act({ kind: 'allin' }); },
  nexthand: () => act({ kind: 'next' }),
  raiseslide: (d, g, el) => {
    ui.raiseTo = +el.value;
    const b = document.getElementById('raisebtn');
    if (b) b.textContent = `Raise to ${ui.raiseTo}`;
  },
});
