/* Family Game Night client */
const socket = io();
const $app = document.getElementById('app');
const COLORS = ['white', 'blue', 'green', 'red', 'black'];
const ALL = [...COLORS, 'gold'];

let S = null; // latest server state
const ui = {
  lobbyGame: 'imposter',
  impOpts: { category: 'Random', imposters: 1, mode: 'spoken', hint: true },
  picks: [],          // gem colors picked from the bank
  discard: {},        // tokens marked to discard
  peek: false,        // imposter: word visible
  joinCode: new URLSearchParams(location.search).get('room') || '',
};

// ---------- helpers ----------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const saved = () => { try { return JSON.parse(localStorage.getItem('fg') || '{}'); } catch { return {}; } };
const save = o => { try { localStorage.setItem('fg', JSON.stringify({ ...saved(), ...o })); } catch {} };
const me = () => S && S.players.find(p => p.id === S.you);
const isHost = () => S && S.hostId === S.you;
const nameOf = id => (S && S.players.find(p => p.id === id)?.name) || '?';

let toastTimer;
function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), 2600);
}
function emit(ev, data) {
  return new Promise(res => socket.emit(ev, data, r => {
    if (r && r.ok === false && r.error) toast(r.error);
    res(r || {});
  }));
}
const act = a => emit('action', a);

function sheet(html) {
  const el = document.getElementById('sheet');
  if (!html) { el.classList.add('hidden'); el.innerHTML = ''; return; }
  el.innerHTML = `<div class="inner">${html}</div>`;
  el.classList.remove('hidden');
}
document.getElementById('sheet').addEventListener('click', e => {
  if (e.target.id === 'sheet') sheet(null);
});

// ---------- socket ----------
socket.on('connect', () => {
  const s = saved();
  if (s.code && s.token) {
    emit('join_room', { code: s.code, token: s.token }).then(r => {
      if (!r.ok) { save({ code: null, token: null }); S = null; render(); }
    });
  }
});
socket.on('state', st => {
  const prevGame = S && S.game;
  S = st;
  // reset per-turn UI bits when the game changes hands
  if (!st.game || !prevGame || prevGame.type !== st.game.type) { ui.picks = []; ui.discard = {}; ui.peek = false; }
  if (st.game?.type === 'gems' && prevGame?.turn !== st.game.turn) { ui.picks = []; ui.discard = {}; sheet(null); }
  if (st.game?.type === 'imposter' && prevGame?.round !== st.game.round) { ui.peek = false; ui.peekedOnce = false; }
  render();
});
socket.on('kicked', () => { save({ code: null, token: null }); S = null; toast('You were removed from the room.'); render(); });
socket.on('disconnect', () => toast('Reconnecting…'));

// ---------- render with focus preservation ----------
function render() {
  const a = document.activeElement;
  const keep = a && a.id ? { id: a.id, v: a.value, s: a.selectionStart } : null;
  const vals = {};
  $app.querySelectorAll('input[id]').forEach(i => (vals[i.id] = i.value));

  if (!S) $app.innerHTML = homeView();
  else if (!S.game) $app.innerHTML = lobbyView();
  else if (S.game.type === 'gems') $app.innerHTML = gemsView();
  else if (S.game.type === 'imposter') $app.innerHTML = imposterView();

  $app.querySelectorAll('input[id]').forEach(i => { if (vals[i.id] != null && !i.dataset.fresh) i.value = vals[i.id]; });
  if (keep) {
    const el = document.getElementById(keep.id);
    if (el) { el.focus(); try { el.setSelectionRange(keep.s, keep.s); } catch {} }
  }
}

// ---------- home ----------
function homeView() {
  const s = saved();
  return `
    <h1>Family Game Night</h1>
    <p class="muted">Start a room, share the code, and everyone plays from their phone.</p>
    <div class="panel">
      <label for="name">Your name</label>
      <input id="name" maxlength="16" placeholder="e.g. Ibrahim" value="${esc(s.name || '')}" autocomplete="off" />
      <button class="primary block" data-act="create">Start a new room</button>
    </div>
    <div class="panel">
      <label for="code">Room code</label>
      <input id="code" maxlength="4" placeholder="ABCD" value="${esc(ui.joinCode)}" autocomplete="off" autocapitalize="characters" style="text-transform:uppercase;letter-spacing:.2em" />
      <button class="block" data-act="join">Join room</button>
    </div>`;
}

// ---------- lobby ----------
function lobbyView() {
  const host = isHost();
  const online = S.players.filter(p => p.connected).length;
  const io = ui.impOpts;
  const cats = ['Random', 'Food', 'Animals', 'Places', 'Jobs', 'Sports', 'Around the house', 'Vehicles', 'Events & holidays'];
  return `
    <div class="topbar"><span>Room</span><button class="link" data-act="leave">Leave</button></div>
    <div class="row spread">
      <div class="code">${esc(S.code)}</div>
      <button data-act="share">Share link</button>
    </div>
    <div class="panel">
      <h3>Players (${online})</h3>
      <ul class="plist">
        ${S.players.map(p => `
          <li>
            <span class="dot ${p.connected ? '' : 'off'}"></span>
            <span class="grow">${esc(p.name)}${p.id === S.you ? ' <span class="muted">(you)</span>' : ''}</span>
            ${p.id === S.hostId ? '<span class="pill host">host</span>' : ''}
            ${host && p.id !== S.you ? `<button class="link" data-act="kick" data-id="${p.id}">✕</button>` : ''}
          </li>`).join('')}
      </ul>
    </div>
    ${host ? `
      <h2>Pick a game</h2>
      <button class="gamecard ${ui.lobbyGame === 'imposter' ? 'sel' : ''}" data-act="pickgame" data-g="imposter">
        🕵️ Imposter <small>3–10 players · everyone gets a secret word except the imposter</small>
      </button>
      <button class="gamecard ${ui.lobbyGame === 'gems' ? 'sel' : ''}" data-act="pickgame" data-g="gems">
        💎 Gem Market <small>2–4 players · collect gems, buy cards, first to 15 points</small>
      </button>
      ${ui.lobbyGame === 'imposter' ? `
        <div class="panel">
          <label>Category</label>
          <select data-opt="category">${cats.map(c => `<option ${io.category === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
          <label>Clues</label>
          <select data-opt="mode">
            <option value="spoken" ${io.mode === 'spoken' ? 'selected' : ''}>Say them out loud (same room)</option>
            <option value="typed" ${io.mode === 'typed' ? 'selected' : ''}>Type them in the app (remote)</option>
          </select>
          <label>Imposters</label>
          <select data-opt="imposters">
            <option value="1" ${io.imposters === 1 ? 'selected' : ''}>1</option>
            <option value="2" ${io.imposters === 2 ? 'selected' : ''}>2 (6+ players)</option>
          </select>
          <label>Imposter sees the category?</label>
          <select data-opt="hint">
            <option value="1" ${io.hint ? 'selected' : ''}>Yes (easier for the imposter)</option>
            <option value="0" ${!io.hint ? 'selected' : ''}>No</option>
          </select>
        </div>` : ''}
      <button class="primary block" data-act="start">Start game</button>
    ` : `<p class="center muted">Waiting for ${esc(nameOf(S.hostId))} to start a game…</p>`}
  `;
}

// ---------- Gem Market ----------
function gem(color, n, extra = '') { return `<span class="gem ${color} ${extra}">${n ?? ''}</span>`; }

function canAfford(p, card) {
  let gold = 0;
  for (const c of COLORS) gold += Math.max(0, card.cost[c] - p.bonuses[c] - p.tokens[c]);
  return gold <= p.tokens.gold;
}

function cardHTML(card, attrs = '', mine = null) {
  if (!card) return `<div class="card empty"></div>`;
  if (card.hidden) return `<div class="card hiddencard">T${card.tier}</div>`;
  const can = mine && canAfford(mine, card);
  const costs = COLORS.filter(c => card.cost[c] > 0).map(c => gem(c, card.cost[c], 'sm')).join('');
  return `<button class="card ${can ? 'can' : ''}" ${attrs}>
    <div class="head ${card.color}"><span>${card.points || ''}</span><span class="bonus"></span></div>
    <div class="costs">${costs}</div>
  </button>`;
}

function nobleHTML(n, attrs = '', choose = false) {
  return `<button class="noble ${choose ? 'choose' : ''}" ${attrs}>${n.points}
    <div class="req">${Object.entries(n.req).map(([c, k]) => `<span class="sq-${c}">${k}</span>`).join('')}</div></button>`;
}

function gemsView() {
  const g = S.game;
  const mine = g.players.find(p => p.id === S.you);
  const myTurn = g.currentId === S.you && g.phase !== 'over';
  const cur = g.players.find(p => p.id === g.currentId);
  const pickCounts = {};
  ui.picks.forEach(c => (pickCounts[c] = (pickCounts[c] || 0) + 1));

  let banner;
  if (g.phase === 'over') {
    banner = `<div class="turnbanner mine">🏆 ${g.winners.map(nameOf).map(esc).join(' & ')} wins!</div>`;
  } else if (myTurn && g.phase === 'discard') {
    banner = `<div class="turnbanner mine">Too many tokens — tap yours to return down to 10</div>`;
  } else if (myTurn && g.phase === 'noble') {
    banner = `<div class="turnbanner mine">Two nobles want to visit — tap one</div>`;
  } else {
    banner = `<div class="turnbanner ${myTurn ? 'mine' : ''}">${myTurn ? 'Your turn' : `${esc(cur.name)}'s turn`}${g.finalRound ? ' · final round' : ''}</div>`;
  }

  const tiers = [3, 2, 1].map(t => `
    <div class="tier">
      ${[0, 1, 2, 3].map(i => cardHTML(g.market[t][i], `data-act="mcard" data-t="${t}" data-i="${i}"`, myTurn && g.phase === 'play' ? mine : null)).join('')}
      <button class="card back t${t}" data-act="deck" data-t="${t}">${'I'.repeat(t)}<br>${g.deckCounts[t]}</button>
    </div>`).join('');

  const bank = `<div class="bank">${ALL.map(c => `
      <button data-act="bank" data-c="${c}">
        ${gem(c, g.bank[c], `${pickCounts[c] ? 'sel' : ''} ${g.bank[c] ? '' : 'empty'}`)}
        <span class="pick-count">${pickCounts[c] ? '+' + pickCounts[c] : ''}</span>
      </button>`).join('')}</div>
    ${ui.picks.length ? `<div class="row" style="margin-top:8px">
        <button class="grow" data-act="clearpicks">Clear</button>
        <button class="primary grow" data-act="take">Take ${ui.picks.length}</button></div>` : ''}`;

  const discardTotal = Object.values(ui.discard).reduce((a, b) => a + b, 0);
  const myPanel = mine ? `
    <div class="panel me">
      <div class="row spread"><b>${esc(mine.name)} (you)</b><span><b>${mine.points}</b> pts · ${mine.cardCount} cards</span></div>
      <h3>Tokens (${mine.tokenCount}/10)</h3>
      <div class="stack">${ALL.map(c => {
        const d = ui.discard[c] || 0;
        return `<button class="link" style="padding:2px" data-act="mytoken" data-c="${c}">${gem(c, mine.tokens[c] - d, mine.tokens[c] ? (d ? 'sel' : '') : 'empty')}</button>`;
      }).join('')}</div>
      ${g.phase === 'discard' && myTurn ? `<button class="primary block" data-act="discard" ${mine.tokenCount - discardTotal === 10 ? '' : 'disabled'}>Return ${discardTotal} token${discardTotal === 1 ? '' : 's'}</button>` : ''}
      <h3>Card bonuses</h3>
      <div class="stack">${COLORS.map(c => `<span class="bonusbox sq-${c}">${mine.bonuses[c]}</span>`).join('')}</div>
      ${mine.reserved.length ? `<h3>Reserved</h3><div class="reserved">${mine.reserved.map(c => cardHTML(c, `data-act="rcard" data-id="${c.id}"`, myTurn && g.phase === 'play' ? mine : null)).join('')}</div>` : ''}
      ${mine.nobles.length ? `<h3>Nobles</h3><div class="nobles">${mine.nobles.map(n => nobleHTML(n)).join('')}</div>` : ''}
    </div>` : '';

  const others = g.players.filter(p => p.id !== S.you).map(p => `
    <div class="opp">
      <div><b style="${p.id === g.currentId ? 'color:var(--accent)' : ''}">${esc(p.name)}</b><br>
        <span class="muted small">${p.points} pts · ${p.tokenCount} tokens · ${p.reserved.length} reserved</span></div>
      <div>
        <div class="mini" style="margin-bottom:3px">${COLORS.map(c => `<span class="sq-${c}">${p.bonuses[c]}</span>`).join('')}</div>
        <div class="mini">${ALL.map(c => `<span style="background:var(--${c});${c === 'white' || c === 'gold' ? 'color:#333' : ''};border-radius:50%">${p.tokens[c]}</span>`).join('')}</div>
      </div>
    </div>`).join('');

  return `
    <div class="topbar"><span>Gem Market · ${esc(S.code)}</span>
      <span>${isHost() ? `<button class="link" data-act="endgame">End game</button>` : ''}<button class="link" data-act="help">Rules</button></span></div>
    ${banner}
    <div class="nobles" style="margin-bottom:8px">${g.nobles.map(n => nobleHTML(n, `data-act="noble" data-id="${n.id}"`, g.pendingNobles.includes(n.id))).join('')}</div>
    ${tiers}
    <div class="panel">${bank}</div>
    ${myPanel}
    ${others ? `<div class="panel">${others}</div>` : ''}
    <div class="panel log">${g.log.slice().reverse().map(l => `<div>${esc(l)}</div>`).join('')}</div>
    ${g.phase === 'over' && isHost() ? `<button class="primary block" data-act="endgame">Back to lobby</button>` : ''}
  `;
}

function gemsCardSheet(card, opts) {
  const g = S.game;
  const mine = g.players.find(p => p.id === S.you);
  const can = mine && canAfford(mine, card);
  const costLine = COLORS.filter(c => card.cost[c]).map(c => gem(c, card.cost[c], 'sm')).join(' ');
  sheet(`
    <div class="row spread"><b>${card.color[0].toUpperCase() + card.color.slice(1)} card${card.points ? ` · ${card.points} pts` : ''}</b>
      <button class="link" data-sheet="close">Close</button></div>
    <p class="row">Cost: ${costLine}</p>
    <button class="good block" data-sheet="buy" ${can ? '' : 'disabled'}>${can ? 'Buy' : "Can't afford yet"}</button>
    ${opts.canReserve ? `<button class="block" data-sheet="reserve" ${mine.reserved.length >= 3 ? 'disabled' : ''}>Reserve (+1 gold)</button>` : ''}
  `);
  document.querySelector('#sheet [data-sheet="close"]').onclick = () => sheet(null);
  document.querySelector('#sheet [data-sheet="buy"]').onclick = () => { sheet(null); opts.buy(); };
  const r = document.querySelector('#sheet [data-sheet="reserve"]');
  if (r) r.onclick = () => { sheet(null); opts.reserve(); };
}

function gemsRules() {
  sheet(`<b>How to play Gem Market</b>
    <p class="small">On your turn do <b>one</b> thing:</p>
    <p class="small">• Take 3 gems of different colors, <b>or</b> 2 of the same color (only if 4+ are left).<br>
    • Reserve a card (tap it, or tap a deck for a mystery card) and get 1 gold. Gold is wild. Max 3 reserved.<br>
    • Buy a card from the board or your reserved cards. Green outline = you can afford it.</p>
    <p class="small">Every card you own is a permanent discount of its color. Nobles visit automatically when your card bonuses match them (+3). Max 10 tokens. When someone hits 15 points the round finishes and the most points wins.</p>
    <button class="block" onclick="document.getElementById('sheet').classList.add('hidden')">Got it</button>`);
}

// ---------- Imposter ----------
function imposterView() {
  const g = S.game;
  const y = g.you;
  const host = isHost();
  const top = `<div class="topbar"><span>Imposter · round ${g.round} · ${esc(S.code)}</span>
    ${host ? `<button class="link" data-act="endgame">End game</button>` : ''}</div>`;

  if (!g.inRound) {
    return `${top}<div class="panel center"><p>You joined mid-round. You'll be dealt in next round.</p></div>${scoresHTML(g)}`;
  }

  const secret = ui.peek
    ? (y.imposter
      ? `<div class="secret imp" data-act="peek"><div>You are the</div><div class="big">IMPOSTER</div>
          <div class="muted">${y.category ? `Category: ${esc(y.category)}` : 'No hint this time'}<br>Blend in. Don't get caught.</div></div>`
      : `<div class="secret" data-act="peek"><div class="muted">${esc(y.category)}</div><div class="big">${esc(y.word)}</div>
          <div class="muted small">Tap to hide</div></div>`)
    : `<div class="cover" data-act="peek">Tap to see your word<br><span class="muted small">Don't let anyone see your screen</span></div>`;

  let body = '';
  if (g.phase === 'reveal') {
    body = `${secret}
      ${y.seen ? `<p class="center muted">Waiting for everyone… (${g.seenCount}/${g.roster.length})</p>`
        : `<button class="primary block" data-act="seen" ${ui.peekedOnce ? '' : 'disabled'}>I've got it</button>`}
      ${host ? `<button class="block" data-act="advance">Skip waiting</button>` : ''}`;
  } else if (g.phase === 'clues') {
    const typed = g.options.mode === 'typed';
    const myClueTurn = g.clueTurnId === S.you;
    body = `${secret}
      <h3>${typed ? 'Clues' : 'Clue order — say one word each, out loud'}</h3>
      ${typed
        ? `${g.clues.map(c => `<div class="clue"><b>${esc(g.names[c.id])}</b><span>${esc(c.text)}</span></div>`).join('') || '<p class="muted small">No clues yet.</p>'}
           ${myClueTurn
             ? `<div class="row" style="margin-top:8px"><input id="clue" maxlength="40" placeholder="Your one-word clue" autocomplete="off"/><button class="primary" data-act="clue">Send</button></div>`
             : `<p class="center muted">Waiting for ${esc(g.names[g.clueTurnId])}…</p>`}`
        : `<ol>${g.order.map(id => `<li style="padding:4px 0">${esc(g.names[id])}${id === S.you ? ' (you)' : ''}</li>`).join('')}</ol>
           <p class="muted small">Go around as many times as you like, then the host opens voting.</p>`}
      ${host ? `<button class="good block" data-act="advance">Start voting</button>` : ''}`;
  } else if (g.phase === 'vote') {
    body = `<h2>Who's the imposter?</h2>
      ${g.roster.filter(id => id !== S.you).map(id => `
        <button class="votebtn ${y.voted === id ? 'sel' : ''}" data-act="vote" data-id="${id}">
          <span>${esc(g.names[id])}</span><span>${g.votedIds.includes(id) ? '✓ voted' : ''}</span></button>`).join('')}
      <p class="center muted small">${g.votedIds.length}/${g.roster.length} have voted. You can change your vote until everyone's in.</p>
      ${host ? `<button class="block" data-act="advance">Close voting now</button>` : ''}`;
  } else if (g.phase === 'guess') {
    body = y.imposter
      ? `<div class="secret imp"><div class="big">Caught!</div><div>Last chance — guess the word to steal 2 points.</div></div>
         <div class="row"><input id="guess" maxlength="40" placeholder="Your guess" autocomplete="off"/><button class="primary" data-act="guess">Guess</button></div>`
      : `<div class="secret"><div class="big">${esc(g.names[g.reveal.accused])}</div><div>was caught! Now they get one guess at the word…</div></div>
         ${host ? `<button class="block" data-act="advance">Skip their guess</button>` : ''}`;
  } else if (g.phase === 'results') {
    const r = g.reveal;
    const impNames = r.imposters.map(id => esc(g.names[id])).join(' & ');
    let headline;
    if (!r.accused) headline = `Tie vote — the imposter got away!`;
    else if (!r.caught) headline = `Wrong! ${esc(g.names[r.accused])} was innocent.`;
    else if (r.guessRight) headline = `Caught, but they guessed the word!`;
    else headline = `Caught the imposter!`;
    body = `<div class="secret ${r.caught ? '' : 'imp'}">
        <div class="big" style="font-size:24px">${headline}</div>
        <p>Imposter: <b>${impNames}</b><br>Word: <b>${esc(r.word)}</b> (${esc(r.category)})
        ${r.guess != null ? `<br>Their guess: “${esc(r.guess)}”` : ''}</p></div>
      <h3>Votes</h3>
      ${Object.entries(r.votes).map(([v, t]) => `<div class="clue"><span>${esc(g.names[v])}</span><span>→ ${esc(g.names[t])}</span></div>`).join('')}
      ${host ? `<button class="primary block" data-act="next_round">Next round</button>` : `<p class="center muted">Waiting for host to start the next round…</p>`}`;
  }

  return `${top}${body}${scoresHTML(g)}`;
}

function scoresHTML(g) {
  const rows = Object.entries(g.scores).sort((a, b) => b[1] - a[1]);
  return `<div class="panel"><h3>Scores</h3><ul class="plist scores">
    ${rows.map(([id, n]) => `<li><span>${esc(g.names[id])}</span><b>${n}</b></li>`).join('')}</ul></div>`;
}

// ---------- events ----------
$app.addEventListener('change', e => {
  const opt = e.target.dataset.opt;
  if (!opt) return;
  let v = e.target.value;
  if (opt === 'imposters') v = Number(v);
  if (opt === 'hint') v = v === '1';
  ui.impOpts[opt] = v;
});

$app.addEventListener('keydown', e => {
  if (e.key !== 'Enter') return;
  if (e.target.id === 'clue') click('clue');
  if (e.target.id === 'guess') click('guess');
  if (e.target.id === 'name') click('create');
  if (e.target.id === 'code') click('join');
});

$app.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (el) click(el.dataset.act, el.dataset);
});

async function click(a, d = {}) {
  const val = id => (document.getElementById(id)?.value || '').trim();
  const g = S && S.game;

  switch (a) {
    case 'create': {
      const name = val('name');
      if (!name) return toast('Enter your name first.');
      save({ name });
      const r = await emit('create_room', { name });
      if (r.ok) save({ code: r.code, token: r.token });
      return;
    }
    case 'join': {
      const name = val('name');
      const code = val('code').toUpperCase();
      if (!name) return toast('Enter your name first.');
      if (code.length !== 4) return toast('Room codes are 4 letters.');
      save({ name });
      const r = await emit('join_room', { code, name });
      if (r.ok) { save({ code: r.code, token: r.token }); history.replaceState(null, '', '/'); }
      return;
    }
    case 'leave':
      await emit('leave_room');
      save({ code: null, token: null });
      S = null;
      return render();
    case 'share': {
      const url = `${location.origin}/?room=${S.code}`;
      if (navigator.share) navigator.share({ title: 'Join my game', text: `Room code ${S.code}`, url }).catch(() => {});
      else { navigator.clipboard?.writeText(url); toast('Link copied'); }
      return;
    }
    case 'kick': return emit('kick', { playerId: d.id });
    case 'pickgame': ui.lobbyGame = d.g; return render();
    case 'start': return emit('start_game', { type: ui.lobbyGame, options: ui.lobbyGame === 'imposter' ? ui.impOpts : {} });
    case 'endgame':
      if (g && g.phase !== 'over' && g.phase !== 'results' && !confirm('End the game for everyone?')) return;
      return emit('end_game');
    case 'help': return gemsRules();

    // ---- gems ----
    case 'bank': {
      if (!g || g.currentId !== S.you || g.phase !== 'play') return;
      const c = d.c;
      if (c === 'gold') return toast('Gold only comes from reserving a card.');
      if (!g.bank[c]) return;
      const p = ui.picks;
      if (p.includes(c)) {
        if (p.length === 1 && g.bank[c] >= 4) ui.picks = [c, c];
        else ui.picks = p.filter(x => x !== c);
      } else if (p.length === 2 && p[0] === p[1]) ui.picks = [c];
      else if (p.length < 3) ui.picks = [...p, c];
      else toast('Max 3 different colors.');
      return render();
    }
    case 'clearpicks': ui.picks = []; return render();
    case 'take': return act({ kind: 'take', colors: ui.picks });
    case 'mcard': {
      if (!g || g.currentId !== S.you || g.phase !== 'play') return;
      const t = Number(d.t), i = Number(d.i);
      const card = g.market[t][i];
      if (!card) return;
      return gemsCardSheet(card, {
        canReserve: true,
        buy: () => act({ kind: 'buy', from: 'market', tier: t, index: i }),
        reserve: () => act({ kind: 'reserve', tier: t, index: i }),
      });
    }
    case 'deck': {
      if (!g || g.currentId !== S.you || g.phase !== 'play') return;
      if (confirm(`Reserve the top card of tier ${d.t} without looking? (+1 gold)`)) act({ kind: 'reserve', tier: Number(d.t), index: 'deck' });
      return;
    }
    case 'rcard': {
      if (!g || g.currentId !== S.you || g.phase !== 'play') return;
      const card = g.players.find(p => p.id === S.you).reserved.find(c => c.id === d.id);
      return gemsCardSheet(card, { canReserve: false, buy: () => act({ kind: 'buy', from: 'reserved', id: d.id }) });
    }
    case 'mytoken': {
      if (!g || g.currentId !== S.you || g.phase !== 'discard') return;
      const mine = g.players.find(p => p.id === S.you);
      const cur = ui.discard[d.c] || 0;
      const total = Object.values(ui.discard).reduce((x, y) => x + y, 0);
      if (cur < mine.tokens[d.c] && mine.tokenCount - total > 10) ui.discard[d.c] = cur + 1;
      else ui.discard[d.c] = 0;
      return render();
    }
    case 'discard': return act({ kind: 'discard', tokens: ui.discard });
    case 'noble':
      if (g.pendingNobles.includes(d.id)) return act({ kind: 'noble', id: d.id });
      return;

    // ---- imposter ----
    case 'peek': ui.peek = !ui.peek; ui.peekedOnce = true; return render();
    case 'seen': ui.peek = false; return act({ kind: 'seen' });
    case 'advance': return act({ kind: 'advance' });
    case 'clue': {
      const text = val('clue');
      if (!text) return;
      const r = await act({ kind: 'clue', text });
      if (r.ok) { const i = document.getElementById('clue'); if (i) i.value = ''; }
      return;
    }
    case 'vote': return act({ kind: 'vote', target: d.id });
    case 'guess': return act({ kind: 'guess', text: val('guess') });
    case 'next_round': ui.peekedOnce = false; return act({ kind: 'next_round' });
  }
}

render();
