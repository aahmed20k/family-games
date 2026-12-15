/* Family Game Night: core client (connection, home, lobby, shared helpers) */
const socket = io();
const $app = document.getElementById('app');

let S = null;          // latest server state
let GAME_LIST = [];    // from /games.json
let clockOffset = 0;   // server time - local time
const VIEWS = {};      // type -> (g) => html
const ACTS = {};       // data-act name -> (dataset, g) => void
const ON_STATE = [];   // (prev, next) hooks
const AFTER_RENDER = []; // () hooks
// register game-specific actions as "type:act" so names can repeat across games
const reg = (type, map) => Object.entries(map).forEach(([k, f]) => (ACTS[`${type}:${k}`] = f));

const ui = {
  lobbyGame: 'imposter',
  opts: {
    imposter: { category: 'Random', imposters: 1, mode: 'spoken', hint: true },
    wyr: { rounds: 10 }, likely: { rounds: 10 }, trivia: { count: 10, custom: '', onlyCustom: false },
    bluff: { rounds: 6 }, samepage: { rounds: 0 }, spyhunt: { minutes: 8 }, sketch: { rounds: 2 }, spades: { target: 300 },
    mafia: { dayMinutes: 3, reveal: true }, holdem: { chips: 1000 },
  },
  joinCode: new URLSearchParams(location.search).get('room') || '',
  drawing: false,
  pendingRender: false,
};

// ---------- helpers ----------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const saved = () => { try { return JSON.parse(localStorage.getItem('fg') || '{}'); } catch { return {}; } };
const save = o => { try { localStorage.setItem('fg', JSON.stringify({ ...saved(), ...o })); } catch {} };
const isHost = () => S && S.hostId === S.you;
const nameOf = id => (S && S.players.find(p => p.id === id)?.name) || (S?.game?.names?.[id]) || '?';
const isBot = id => !!(S && S.players.find(p => p.id === id)?.bot);
const who = id => `${esc(nameOf(id))}${isBot(id) ? ' 🤖' : ''}${S && id === S.you ? ' <span class="muted">(you)</span>' : ''}`;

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
  if (e.target.id === 'sheet') return sheet(null);
  const b = e.target.closest('[data-act]');
  if (b) { click(b.dataset.act, b.dataset); }
});

// shared bits of game screens
function gameTop(title, sub = '') {
  return `<div class="topbar"><span>${esc(title)}${sub ? ` · ${sub}` : ''} · ${esc(S.code)}</span>
    <button class="link" data-act="menu">Menu</button></div>`;
}
function scoresHTML(scores, opts = {}) {
  if (!scores) return '';
  const rows = Object.entries(scores).sort((a, b) => (opts.low ? a[1] - b[1] : b[1] - a[1]));
  return `<div class="panel"><h3>${opts.title || 'Scores'}</h3><ul class="plist scores">
    ${rows.map(([id, n]) => `<li><span>${opts.label ? opts.label(id) : who(id)}</span><b>${n}${opts.gained && opts.gained[id] ? ` <span class="gain">+${opts.gained[id]}</span>` : ''}</b></li>`).join('')}</ul></div>`;
}
const timerHTML = deadline => (deadline ? `<span class="timer" data-deadline="${deadline}"></span>` : '');
const hostBtn = (label, a = 'advance', cls = '') => (isHost() ? `<button class="block ${cls}" data-act="${a}">${label}</button>` : '');
const waitNote = (doneIds, roster, verb = 'answered') => `<p class="center muted small">${doneIds.length}/${roster.length} ${verb}${roster.filter(id => !doneIds.includes(id)).length <= 3 ? ' · waiting for ' + roster.filter(id => !doneIds.includes(id)).map(nameOf).map(esc).join(', ') : ''}</p>`;
function overHTML(scores, opts = {}) {
  const rows = Object.entries(scores).sort((a, b) => (opts.low ? a[1] - b[1] : b[1] - a[1]));
  const best = rows[0] ? rows[0][1] : 0;
  const winners = rows.filter(r => r[1] === best).map(r => esc(nameOf(r[0])));
  return `<div class="secret"><div class="muted">Game over</div><div class="big">🏆 ${winners.join(' & ')}</div></div>
    ${hostBtn('Back to lobby', 'endgame', 'primary')}`;
}

setInterval(() => {
  document.querySelectorAll('[data-deadline]').forEach(el => {
    const ms = Math.max(0, +el.dataset.deadline - (Date.now() + clockOffset));
    const sec = Math.ceil(ms / 1000);
    el.textContent = sec >= 60 ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}` : `${sec}s`;
    el.classList.toggle('low', sec <= 10);
  });
}, 250);

// ---------- socket ----------
fetch('/games.json').then(r => r.json()).then(list => { GAME_LIST = list; render(); });

socket.on('connect', () => {
  const s = saved();
  if (s.code && s.token) {
    emit('join_room', { code: s.code, token: s.token }).then(r => {
      if (!r.ok) { save({ code: null, token: null }); S = null; render(); }
    });
  }
});
socket.on('state', st => {
  const prev = S;
  S = st;
  clockOffset = st.now - Date.now();
  if (!st.game || prev?.game?.type !== st.game.type) sheet(null);
  ON_STATE.forEach(f => { try { f(prev, st); } catch (e) { console.error(e); } });
  render();
});
socket.on('kicked', () => { save({ code: null, token: null }); S = null; toast('You were removed from the room.'); render(); });
socket.on('disconnect', () => toast('Reconnecting…'));

// ---------- render ----------
function render() {
  if (ui.drawing) { ui.pendingRender = true; return; }
  const a = document.activeElement;
  const keep = a && a.id ? { id: a.id, s: a.selectionStart } : null;
  const vals = {};
  $app.querySelectorAll('input[id], textarea[id]').forEach(i => (vals[i.id] = i.value));

  if (!S) $app.innerHTML = homeView();
  else if (!S.game) $app.innerHTML = lobbyView();
  else if (VIEWS[S.game.type]) $app.innerHTML = VIEWS[S.game.type](S.game);
  else $app.innerHTML = `<p>Unknown game.</p>`;

  $app.querySelectorAll('input[id], textarea[id]').forEach(i => {
    if (vals[i.id] != null && i.type !== 'range' && !i.dataset.fresh) i.value = vals[i.id];
  });
  if (keep) {
    const el = document.getElementById(keep.id);
    if (el) { el.focus({ preventScroll: true }); try { el.setSelectionRange(keep.s, keep.s); } catch {} }
  }
  AFTER_RENDER.forEach(f => { try { f(); } catch (e) { console.error(e); } });
}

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

const OPTION_SPECS = {
  imposter: [
    ['category', 'Category', ['Random', 'Food', 'Animals', 'Places', 'Jobs', 'Sports', 'Around the house', 'Vehicles', 'Events & holidays'].map(c => [c, c])],
    ['mode', 'Clues', [['spoken', 'Say them out loud (same room)'], ['typed', 'Type them in the app (needed for bots)']]],
    ['imposters', 'Imposters', [[1, '1'], [2, '2 (6+ players)']]],
    ['hint', 'Imposter sees the category?', [[true, 'Yes (easier)'], [false, 'No']]],
  ],
  wyr: [['rounds', 'Questions', [[5, '5'], [10, '10'], [20, '20']]]],
  likely: [['rounds', 'Questions', [[5, '5'], [10, '10'], [20, '20']]]],
  trivia: [['count', 'Questions', [[5, '5'], [10, '10'], [20, '20']]]],
  bluff: [['rounds', 'Rounds', [[4, '4'], [6, '6'], [10, '10']]]],
  samepage: [['rounds', 'Rounds', [[0, 'Auto (2 each)'], [6, '6'], [10, '10'], [16, '16']]]],
  spyhunt: [['minutes', 'Minutes per round', [[5, '5'], [8, '8'], [10, '10']]]],
  sketch: [['rounds', 'Rounds (everyone draws once per round)', [[1, '1'], [2, '2'], [3, '3']]]],
  spades: [['target', 'Play to', [[200, '200'], [300, '300'], [500, '500']]]],
  mafia: [
    ['dayMinutes', 'Daytime discussion', [[2, '2 minutes'], [3, '3 minutes'], [5, '5 minutes'], [8, '8 minutes']]],
    ['reveal', 'Show role when someone is out?', [[true, 'Yes'], [false, 'No (harder)']]],
  ],
  holdem: [['chips', 'Starting chips (play money)', [[500, '500'], [1000, '1,000'], [5000, '5,000']]]],
};

function lobbyView() {
  const host = isHost();
  const humans = S.players.filter(p => !p.bot && p.connected).length;
  const bots = S.players.filter(p => p.bot).length;
  const g = GAME_LIST.find(x => x.id === ui.lobbyGame);
  const o = ui.opts[ui.lobbyGame] || {};
  const seats = g ? humans + (g.bots ? bots : 0) : 0;
  return `
    <div class="topbar"><span>Room</span><button class="link" data-act="leave">Leave</button></div>
    <div class="row spread">
      <div class="code">${esc(S.code)}</div>
      <button data-act="share">Share link</button>
    </div>
    <div class="panel">
      <div class="row spread"><h3>Players (${humans}${bots ? ` + ${bots} bot${bots > 1 ? 's' : ''}` : ''})</h3>
        ${host ? `<button class="small-btn" data-act="addbot">+ Add bot</button>` : ''}</div>
      <ul class="plist">
        ${S.players.map(p => `
          <li>
            <span class="dot ${p.connected ? '' : 'off'}"></span>
            <span class="grow">${esc(p.name)}${p.bot ? ' 🤖' : ''}${p.id === S.you ? ' <span class="muted">(you)</span>' : ''}</span>
            ${p.id === S.hostId ? '<span class="pill host">host</span>' : ''}
            ${host && p.id !== S.you ? `<button class="link" data-act="kick" data-id="${p.id}">✕</button>` : ''}
          </li>`).join('')}
      </ul>
    </div>
    ${host ? `
      <h2>Pick a game</h2>
      <div class="gamegrid">
        ${GAME_LIST.map(x => `<button class="gametile ${x.id === ui.lobbyGame ? 'sel' : ''}" data-act="pickgame" data-g="${x.id}">
          <span class="emoji">${x.emoji}</span><b>${esc(x.name)}</b>
          <small>${x.minPlayers === x.maxPlayers ? x.minPlayers : `${x.minPlayers}–${x.maxPlayers}`} players${x.bots ? ' · 🤖' : ''}</small></button>`).join('')}
      </div>
      ${g ? `<div class="panel">
        <b>${g.emoji} ${esc(g.name)}</b>
        <p class="small muted" style="margin:6px 0 0">${esc(g.blurb)}</p>
        ${!g.bots && bots ? `<p class="small warn">Bots sit this one out.</p>` : ''}
        ${seats < g.minPlayers ? `<p class="small warn">Needs ${g.minPlayers}+ players${g.bots ? ' — add bots to fill seats' : ''}.</p>` : ''}
        ${seats > g.maxPlayers ? `<p class="small warn">Max ${g.maxPlayers} players.</p>` : ''}
        ${(OPTION_SPECS[g.id] || []).map(([key, label, choices]) => `
          <label>${esc(label)}</label>
          <select data-opt="${key}">${choices.map(([v, l]) => `<option value="${esc(JSON.stringify(v))}" ${JSON.stringify(o[key]) === JSON.stringify(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`).join('')}
        ${g.id === 'trivia' ? `
          <label for="custom">Your own questions (optional) — one per line:<br><span class="muted">Question | right answer | wrong | wrong | wrong</span></label>
          <textarea id="custom" rows="4" placeholder="What year did Mom and Dad get married? | 1998 | 2001 | 1995 | 2003">${esc(o.custom || '')}</textarea>
          <label class="check"><input type="checkbox" data-opt-check="onlyCustom" ${o.onlyCustom ? 'checked' : ''}/> Only use my questions</label>` : ''}
      </div>` : ''}
      <button class="primary block" data-act="start">Start ${g ? esc(g.name) : 'game'}</button>
    ` : `<p class="center muted">Waiting for ${esc(nameOf(S.hostId))} to pick a game…</p>`}
  `;
}

function menuSheet() {
  const host = isHost();
  const g = GAME_LIST.find(x => x.id === S.game.type);
  const dropped = S.players.filter(p => !p.connected && !p.bot);
  sheet(`
    <div class="row spread"><b>${g ? g.emoji + ' ' + esc(g.name) : 'Game'}</b><button class="link" data-act="closesheet">Close</button></div>
    <ul class="plist">${S.players.map(p => `<li><span class="dot ${p.connected ? '' : 'off'}"></span><span class="grow">${esc(p.name)}${p.bot ? ' 🤖' : ''}</span>
      ${host && !p.connected && !p.bot && g && g.bots ? `<button class="small-btn" data-act="botify" data-id="${p.id}">Bot plays for them</button>` : ''}</li>`).join('')}</ul>
    ${dropped.length && host && g && !g.bots ? `<p class="small muted">Players who dropped can rejoin with the same link to get their seat back.</p>` : ''}
    ${host ? `<button class="danger block" data-act="endgame">End game for everyone</button>` : ''}
    <button class="block" data-act="leave">Leave room</button>
  `);
}

// ---------- events ----------
$app.addEventListener('change', e => {
  const key = e.target.dataset.opt;
  const ck = e.target.dataset.optCheck;
  const o = (ui.opts[ui.lobbyGame] = ui.opts[ui.lobbyGame] || {});
  if (key) o[key] = JSON.parse(e.target.value);
  if (ck) o[ck] = e.target.checked;
});
$app.addEventListener('input', e => {
  if (e.target.id === 'custom') ui.opts.trivia.custom = e.target.value;
  if (e.target.dataset.input && ACTS[e.target.dataset.input]) ACTS[e.target.dataset.input](e.target.dataset, S?.game, e.target);
});
$app.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || e.target.tagName === 'TEXTAREA') return;
  const enter = e.target.dataset.enter || { name: 'create', code: 'join' }[e.target.id];
  if (enter) { e.preventDefault(); click(enter, e.target.dataset); }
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
      sheet(null);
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
    case 'addbot': return emit('add_bot');
    case 'botify': sheet(null); return emit('botify', { playerId: d.id });
    case 'pickgame':
      ui.lobbyGame = d.g;
      if (d.g === 'imposter' && S.players.some(p => p.bot)) ui.opts.imposter.mode = 'typed';
      return render();
    case 'start': {
      const o = { ...(ui.opts[ui.lobbyGame] || {}) };
      if (ui.lobbyGame === 'trivia') o.custom = val('custom');
      return emit('start_game', { type: ui.lobbyGame, options: o });
    }
    case 'menu': return menuSheet();
    case 'closesheet': return sheet(null);
    case 'endgame':
      sheet(null);
      if (g && !['over'].includes(g.phase) && !confirm('End the game for everyone?')) return;
      return emit('end_game');
    case 'advance': return act({ kind: 'advance' });
  }
  if (g && ACTS[`${g.type}:${a}`]) return ACTS[`${g.type}:${a}`](d, g);
  if (ACTS[a]) return ACTS[a](d, g);
}

render();
