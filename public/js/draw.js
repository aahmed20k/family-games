/* Drawing games: Sketch It and Draw Phone, plus the shared canvas */

const PALETTE = ['#111111', '#e5534b', '#f39c12', '#f1c40f', '#2e9e5b', '#2f6fd6', '#8e44ad', '#8b5a2b', '#ffffff'];
const pad = { el: null, ctx: null, strokes: [], editable: false, color: '#111111', width: 6, cur: null, onStroke: null };

function paintStroke(ctx, st, w, h) {
  if (!st.p.length) return;
  ctx.strokeStyle = st.c;
  ctx.fillStyle = st.c;
  ctx.lineWidth = st.w * (w / 400);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (st.p.length === 1) {
    ctx.beginPath();
    ctx.arc(st.p[0][0] * w, st.p[0][1] * h, ctx.lineWidth / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.beginPath();
  ctx.moveTo(st.p[0][0] * w, st.p[0][1] * h);
  for (const q of st.p.slice(1)) ctx.lineTo(q[0] * w, q[1] * h);
  ctx.stroke();
}
function paintAll(canvas, strokes) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  for (const st of strokes) paintStroke(ctx, st, w, h);
}

function ensurePad() {
  if (pad.el) return pad.el;
  const c = document.createElement('canvas');
  c.className = 'pad';
  pad.el = c;
  pad.ctx = c.getContext('2d');
  const pos = e => {
    const r = c.getBoundingClientRect();
    return [Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))];
  };
  c.addEventListener('pointerdown', e => {
    if (!pad.editable) return;
    e.preventDefault();
    c.setPointerCapture(e.pointerId);
    ui.drawing = true;
    pad.cur = { c: pad.color, w: pad.width, p: [pos(e)] };
    paintStroke(pad.ctx, pad.cur, c.width, c.height);
  });
  c.addEventListener('pointermove', e => {
    if (!pad.cur) return;
    e.preventDefault();
    const p = pos(e);
    const last = pad.cur.p[pad.cur.p.length - 1];
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 0.004) return;
    pad.cur.p.push(p);
    const ctx = pad.ctx;
    ctx.strokeStyle = pad.cur.c; ctx.lineWidth = pad.cur.w * (c.width / 400); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(last[0] * c.width, last[1] * c.height); ctx.lineTo(p[0] * c.width, p[1] * c.height); ctx.stroke();
  });
  const end = () => {
    if (!pad.cur) return;
    const st = { ...pad.cur, p: pad.cur.p.map(q => [Math.round(q[0] * 1000) / 1000, Math.round(q[1] * 1000) / 1000]) };
    pad.cur = null;
    pad.strokes.push(st);
    if (pad.onStroke) pad.onStroke(st);
    ui.drawing = false;
    if (ui.pendingRender) { ui.pendingRender = false; render(); }
  };
  c.addEventListener('pointerup', end);
  c.addEventListener('pointercancel', end);
  return c;
}

// Place the shared canvas into <div id="padslot"> after each render.
AFTER_RENDER.push(() => {
  const slot = document.getElementById('padslot');
  if (slot) {
    const c = ensurePad();
    if (c.parentNode !== slot) slot.appendChild(c);
    const size = Math.round(slot.clientWidth * (window.devicePixelRatio || 1));
    if (c.width !== size) { c.width = size; c.height = size; }
    paintAll(c, pad.strokes);
  }
  document.querySelectorAll('canvas.static').forEach(cv => {
    const strokes = ui.staticStrokes[+cv.dataset.k] || [];
    const size = Math.round(cv.clientWidth * (window.devicePixelRatio || 1));
    cv.width = size; cv.height = size;
    paintAll(cv, strokes);
  });
});
ui.staticStrokes = [];
const staticCanvas = strokes => { ui.staticStrokes.push(strokes); return `<canvas class="static" data-k="${ui.staticStrokes.length - 1}"></canvas>`; };

function toolsHTML(withUndoClear = true) {
  return `<div class="tools">
    ${PALETTE.map(c => `<button class="swatch ${pad.color === c ? 'sel' : ''}" style="background:${c}" data-act="color" data-c="${c}"></button>`).join('')}
  </div>
  <div class="tools">
    ${[3, 6, 12, 24].map(w => `<button class="size ${pad.width === w ? 'sel' : ''}" data-act="size" data-w="${w}"><i style="width:${w}px;height:${w}px"></i></button>`).join('')}
    ${withUndoClear ? `<button class="small-btn" data-act="undo">Undo</button><button class="small-btn" data-act="clear">Clear</button>` : ''}
  </div>`;
}
const toolActs = {
  color: d => { pad.color = d.c; render(); },
  size: d => { pad.width = +d.w; render(); },
};

// ---------- Sketch It ----------
ui.sk = { sv: null };
function syncStrokes() {
  socket.emit('get_strokes', null, r => {
    if (!r || !r.strokes) return;
    ui.sk.sv = r.strokes.sv;
    pad.strokes = r.strokes.list || [];
    if (pad.el && pad.el.isConnected) paintAll(pad.el, pad.strokes);
  });
}
socket.on('stroke', ({ sv, stroke }) => {
  if (S?.game?.type !== 'sketch' || sv !== ui.sk.sv) return;
  pad.strokes.push(stroke);
  if (pad.el && pad.el.isConnected) paintStroke(pad.ctx, stroke, pad.el.width, pad.el.height);
});
ON_STATE.push((prev, st) => {
  const g = st.game;
  if (g?.type !== 'sketch') return;
  if (g.sv !== ui.sk.sv || (!g.isDrawer && g.strokeCount > pad.strokes.length)) {
    if (g.sv !== ui.sk.sv) { pad.strokes = []; ui.sk.sv = g.sv; }
    syncStrokes();
  }
});

VIEWS.sketch = g => {
  ui.staticStrokes = [];
  const top = gameTop('Sketch It', `turn ${Math.min(g.turn, g.totalTurns)}/${g.totalTurns}`);
  if (g.phase === 'over') { pad.editable = false; return top + overHTML(g.scores) + scoresHTML(g.scores); }
  pad.editable = g.isDrawer && g.phase === 'draw';
  pad.onStroke = st => act({ kind: 'stroke', stroke: st });
  let head;
  if (g.phase === 'choose') {
    head = g.isDrawer
      ? `<h2 class="center">Pick a word to draw</h2>${g.choices.map((w, i) => `<button class="block" data-act="choose" data-i="${i}">${esc(w)}</button>`).join('')}
         <p class="center">${timerHTML(g.deadline)}</p>`
      : `<p class="center muted">${who(g.drawer)} is picking a word… ${timerHTML(g.deadline)}</p>`;
    return `${top}${head}${scoresHTML(g.scores)}`;
  }
  if (g.phase === 'turnend') head = `<div class="turnbanner">The word was <b>${esc(g.word)}</b></div>`;
  else if (g.isDrawer) head = `<div class="turnbanner mine">Draw: <b>${esc(g.word)}</b> ${timerHTML(g.deadline)}</div>`;
  else if (g.word) head = `<div class="turnbanner good">You got it: <b>${esc(g.word)}</b> ${timerHTML(g.deadline)}</div>`;
  else head = `<div class="turnbanner"><span class="hint">${esc(g.hint).split('').map(ch => (ch === ' ' ? '&nbsp;&nbsp;' : ch)).join(' ')}</span> ${timerHTML(g.deadline)}</div>`;

  const chat = `<div class="chat">${g.chat.slice().reverse().map(m => `<div class="${m.ok ? 'good-text' : ''}"><b>${esc(nameOf(m.id))}</b> ${esc(m.text)}</div>`).join('')}</div>`;
  const guessBox = !g.isDrawer && !g.word && g.phase === 'draw'
    ? `<div class="row"><input id="skguess" data-enter="guess" maxlength="40" placeholder="Type your guess" autocomplete="off" autocapitalize="off"/><button class="primary" data-act="guess">Guess</button></div>` : '';
  return `${top}${head}
    <div id="padslot" class="padslot"></div>
    ${pad.editable ? toolsHTML() : ''}
    ${guessBox}${chat}
    ${isHost() ? `<button class="block" data-act="skip">${g.phase === 'turnend' ? 'Next turn' : 'Skip this turn'}</button>` : ''}
    ${scoresHTML(g.scores, { title: `Scores · drawing: ${esc(nameOf(g.drawer))}` })}`;
};
reg('sketch', {
  ...toolActs,
  choose: d => act({ kind: 'choose', index: Number(d.i) }),
  undo: () => act({ kind: 'undo' }),
  clear: () => act({ kind: 'clear' }),
  skip: () => act({ kind: 'skip' }),
  guess: async () => {
    const el = document.getElementById('skguess');
    const text = (el?.value || '').trim();
    if (!text) return;
    el.value = '';
    await act({ kind: 'guess', text });
  },
});

// ---------- Draw Phone ----------
ON_STATE.push((prev, st) => {
  const g = st.game;
  if (g?.type !== 'drawphone') return;
  if (prev?.game?.type !== 'drawphone' || prev.game.step !== g.step || prev.game.phase !== g.phase) {
    pad.strokes = [];
  }
});
VIEWS.drawphone = g => {
  ui.staticStrokes = [];
  const top = gameTop('Draw Phone', g.phase === 'step' ? `step ${g.step}/${g.steps}` : 'reveal');
  pad.editable = false;
  pad.onStroke = null;
  if (g.phase === 'over') return `${top}<div class="secret"><div class="big">That's a wrap!</div></div>${hostBtn('Back to lobby', 'endgame', 'primary')}`;
  if (g.phase === 'reveal') {
    return `${top}<h2>${esc(nameOf(g.owner))}'s chain <span class="muted small">(${g.chainIndex}/${g.chainCount})</span></h2>
      ${g.entries.map((e, i) => `<div class="entry"><div class="muted small">${esc(nameOf(e.by))} ${e.type === 'draw' ? 'drew' : i === 0 ? 'wrote' : 'guessed'}:</div>
        ${e.type === 'draw' ? staticCanvas(e.strokes) : `<div class="entrytext">${esc(e.text)}</div>`}</div>`).join('')}
      ${isHost() ? `<button class="primary block" data-act="advance">${g.atEnd ? 'Finish' : 'Show next'}</button>` : '<p class="center muted">The host is revealing…</p>'}`;
  }
  if (g.done) return `${top}<p class="center">Done! ${waitNote(g.doneIds, g.roster, 'done')}</p><p class="center">${timerHTML(g.deadline)}</p>${hostBtn('Move on now')}`;
  let body;
  if (g.task === 'draw') {
    pad.editable = true;
    body = `<div class="turnbanner mine">Draw: <b>${esc(g.source ? g.source.text : '')}</b> ${timerHTML(g.deadline)}</div>
      <div id="padslot" class="padslot"></div>${toolsHTML()}
      <button class="primary block" data-act="submitdraw">Done drawing</button>`;
  } else if (g.step === 1) {
    body = `<h2>Write something for the next person to draw</h2> <p class="center">${timerHTML(g.deadline)}</p>
      <div class="row"><input id="dptext" data-enter="submittext" maxlength="80" placeholder="e.g. ${esc(g.suggestion)}" autocomplete="off"/></div>
      <div class="row" style="margin-top:8px"><button class="grow" data-act="suggest" data-s="${esc(g.suggestion)}">Use a suggestion</button><button class="primary grow" data-act="submittext">Send</button></div>`;
  } else {
    body = `<h2>What is this a drawing of?</h2>${staticCanvas(g.source ? g.source.strokes || [] : [])}
      <p class="center">${timerHTML(g.deadline)}</p>
      <div class="row"><input id="dptext" data-enter="submittext" maxlength="80" placeholder="Describe it" autocomplete="off"/><button class="primary" data-act="submittext">Send</button></div>`;
  }
  return `${top}${body}${hostBtn('Move on now (fills in blanks)')}`;
};
reg('drawphone', {
  ...toolActs,
  undo: () => { pad.strokes.pop(); render(); },
  clear: () => { pad.strokes = []; render(); },
  submitdraw: () => act({ kind: 'submit', strokes: pad.strokes }),
  suggest: d => { const el = document.getElementById('dptext'); if (el) el.value = d.s; },
  submittext: () => {
    const text = (document.getElementById('dptext')?.value || '').trim();
    if (!text) return toast('Type something first.');
    act({ kind: 'submit', text });
  },
});
