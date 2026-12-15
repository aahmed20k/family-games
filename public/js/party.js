/* Party games: Would You Rather, Most Likely To, Trivia, Bluff, Same Page */

// ---------- Would You Rather / Most Likely To ----------
function pollView(g) {
  const title = g.kind === 'wyr' ? 'Would You Rather' : 'Most Likely To';
  const top = gameTop(title, `${g.n}/${g.total}`);
  if (g.phase === 'over') return top + overHTML(g.scores) + scoresHTML(g.scores);
  const voted = g.phase !== 'vote';
  let body;
  if (g.kind === 'wyr') {
    const count = k => (g.tally?.counts[k] || 0);
    const total = Object.keys(g.votes || {}).length || 1;
    const opt = k => `
      <button class="wyr ${k} ${g.myVote === k ? 'sel' : ''} ${voted && g.tally.top.length === 1 && g.tally.top[0] === k ? 'win' : ''}" data-act="pick" data-c="${k}" ${voted ? 'disabled' : ''}>
        <span>${esc(g.prompt[k])}</span>
        ${voted ? `<div class="bar"><i style="width:${Math.round(count(k) / total * 100)}%"></i></div>
          <small>${count(k)} · ${Object.entries(g.votes).filter(([, v]) => v === k).map(([id]) => esc(nameOf(id))).join(', ')}</small>` : ''}
      </button>`;
    body = `<h2 class="center">Would you rather…</h2>${opt('a')}<div class="or">or</div>${opt('b')}`;
  } else {
    body = `<h2 class="center">${esc(g.prompt.text)}</h2>
      ${g.roster.map(id => {
        const n = g.tally?.counts[id] || 0;
        const win = voted && g.tally.top.includes(id) && n > 0;
        return `<button class="votebtn ${g.myVote === id ? 'sel' : ''} ${win ? 'win' : ''}" data-act="pick" data-c="${id}" ${voted ? 'disabled' : ''}>
          <span>${who(id)}</span><span>${voted ? (n ? '●'.repeat(n) : '') : ''}</span></button>`;
      }).join('')}`;
  }
  return `${top}${body}
    ${!voted ? waitNote(g.votedIds, g.roster, 'voted') + hostBtn('Show results now') : hostBtn(g.n >= g.total ? 'See final scores' : 'Next question', 'advance', 'primary')}
    ${scoresHTML(g.scores)}`;
}
VIEWS.wyr = pollView;
VIEWS.likely = pollView;
reg('wyr', { pick: d => act({ kind: 'vote', choice: d.c }) });
reg('likely', { pick: d => act({ kind: 'vote', choice: d.c }) });

// ---------- Trivia ----------
VIEWS.trivia = g => {
  const top = gameTop('Trivia', `${Math.min(g.n, g.total)}/${g.total}`);
  if (g.phase === 'over') return top + overHTML(g.scores) + scoresHTML(g.scores);
  const rev = g.phase === 'reveal';
  return `${top}
    <div class="row spread"><span class="muted small">Question ${g.n}</span>${!rev ? timerHTML(g.deadline) : ''}</div>
    <h2>${esc(g.q)}</h2>
    <div class="answers">
      ${g.choices.map((c, i) => {
        const cls = rev ? (i === g.answer ? 'right' : g.myAnswer === i ? 'wrong' : 'dim') : g.myAnswer === i ? 'sel' : '';
        const pickers = rev ? Object.entries(g.picks).filter(([, v]) => v === i).map(([id]) => esc(nameOf(id))) : [];
        return `<button class="answer a${i} ${cls}" data-act="answer" data-i="${i}" ${g.myAnswer != null || rev ? 'disabled' : ''}>
          ${esc(c)}${pickers.length ? `<small>${pickers.join(', ')}</small>` : ''}</button>`;
      }).join('')}
    </div>
    ${rev ? (g.gained[S.you] ? `<p class="center good-text">+${g.gained[S.you]} points!</p>` : `<p class="center muted">${g.myAnswer == null ? 'Too slow!' : 'Not this time.'}</p>`)
      + hostBtn(g.n >= g.total ? 'See final scores' : 'Next question', 'advance', 'primary')
      : waitNote(g.answeredIds, g.roster) + hostBtn('Reveal now')}
    ${scoresHTML(g.scores, { gained: rev ? g.gained : null })}`;
};
reg('trivia', { answer: d => act({ kind: 'answer', choice: Number(d.i) }) });

// ---------- Bluff ----------
VIEWS.bluff = g => {
  const top = gameTop('Bluff', `${Math.min(g.n, g.total)}/${g.total}`);
  if (g.phase === 'over') return top + overHTML(g.scores) + scoresHTML(g.scores);
  const prompt = `<div class="fact">${esc(g.prompt).replace('___', '<span class="blank">_____</span>')}</div>`;
  let body;
  if (g.phase === 'write') {
    body = g.myLie
      ? `<p class="center">Your fake: <b>${esc(g.myLie)}</b></p>${waitNote(g.wroteIds, g.roster, 'written')}`
      : `<p class="muted small">Write a fake answer that sounds real enough to fool everyone.</p>
         <div class="row"><input id="lie" data-enter="lie" maxlength="40" placeholder="Your fake answer" autocomplete="off"/><button class="primary" data-act="lie">Send</button></div>`;
    body += hostBtn('Start voting now');
  } else if (g.phase === 'vote') {
    body = `<p class="muted small">Which one is the real answer?</p>
      ${g.options.map((o, i) => `<button class="votebtn ${g.myVote === i ? 'sel' : ''}" data-act="pickopt" data-i="${i}" ${o.mine ? 'disabled' : ''}>
        <span>${esc(o.text)}</span><span class="muted small">${o.mine ? 'yours' : ''}</span></button>`).join('')}
      ${waitNote(g.votedIds, g.roster, 'voted')}${hostBtn('Reveal now')}`;
  } else {
    body = g.options.map((o, i) => {
      const pickers = Object.entries(g.votes).filter(([, v]) => v === i).map(([id]) => esc(nameOf(id)));
      return `<div class="clue ${o.truth ? 'truth' : ''}"><div><b>${esc(o.text)}</b><br>
        <small class="muted">${o.truth ? '✅ The truth' : `Fake by ${o.owners.map(id => esc(nameOf(id))).join(' & ')}`}</small></div>
        <small>${pickers.length ? 'Fooled: ' + pickers.join(', ') : ''}</small></div>`;
    }).join('') + hostBtn(g.n >= g.total ? 'See final scores' : 'Next question', 'advance', 'primary');
  }
  return `${top}${prompt}${body}${scoresHTML(g.scores, { gained: g.phase === 'reveal' ? g.gained : null })}`;
};
reg('bluff', {
  lie: async () => {
    const el = document.getElementById('lie');
    const text = (el?.value || '').trim();
    if (!text) return;
    const r = await act({ kind: 'lie', text });
    if (r.ok && el) el.value = '';
  },
  pickopt: d => act({ kind: 'vote', index: Number(d.i) }),
});

// ---------- Same Page ----------
ui.dial = 50;
ON_STATE.push((prev, st) => { if (st.game?.type === 'samepage' && prev?.game?.n !== st.game.n) ui.dial = 50; });
VIEWS.samepage = g => {
  const top = gameTop('Same Page', `${Math.min(g.n, g.total)}/${g.total}`);
  if (g.phase === 'over') return top + overHTML(g.scores) + scoresHTML(g.scores);
  const psychic = g.psychic === S.you;
  const zone = g.target != null ? `<div class="zone" style="left:${g.target}%"><i class="z4"></i><i class="z3"></i><i class="z2"></i><i class="z1"></i></div>` : '';
  const markers = g.guesses ? Object.entries(g.guesses).map(([id, v]) => `<div class="mark" style="left:${v}%"><span>${esc(nameOf(id).slice(0, 6))}</span></div>`).join('') : '';
  const mine = g.phase === 'guess' && !psychic ? `<div class="mark me" style="left:${g.myGuess ?? ui.dial}%"></div>` : '';
  const scale = `
    <div class="scale">
      <div class="ends"><span>⬅ ${esc(g.left)}</span><span>${esc(g.right)} ➡</span></div>
      <div class="track">${zone}${markers}${mine}</div>
    </div>`;
  let body;
  if (g.phase === 'clue') {
    body = psychic
      ? `<p class="center">Give a clue that sits at the <b>target</b> spot between <b>${esc(g.left)}</b> and <b>${esc(g.right)}</b>.</p>
         <div class="row"><input id="spclue" data-enter="clue" maxlength="40" placeholder="e.g. Ice cream" autocomplete="off"/><button class="primary" data-act="clue">Send</button></div>`
      : `<p class="center muted">${who(g.psychic)} is thinking of a clue…</p>${hostBtn('Skip this round')}`;
  } else if (g.phase === 'guess') {
    body = `<div class="cluebig">“${esc(g.clue)}”</div>`;
    if (psychic) body += `<p class="center muted">Everyone's guessing where your clue lands.</p>`;
    else if (g.myGuess != null) body += `<p class="center muted">Locked in at ${g.myGuess}.</p>`;
    else body += `<input type="range" min="0" max="100" value="${ui.dial}" id="dial" data-input="dial" class="dial"/>
      <button class="primary block" data-act="lock">Lock in</button>`;
    body += waitNote(g.guessedIds, g.roster.filter(id => id !== g.psychic), 'guessed') + hostBtn('Reveal now');
  } else {
    body = `<div class="cluebig">“${esc(g.clue || '')}”</div><p class="center">Target was <b>${g.target}</b>.</p>
      ${hostBtn(g.n >= g.total ? 'See final scores' : 'Next round', 'advance', 'primary')}`;
  }
  return `${top}<p class="center small muted">Clue giver: ${who(g.psychic)}</p>${scale}${body}${scoresHTML(g.scores, { gained: g.phase === 'reveal' ? g.gained : null })}`;
};
reg('samepage', {
  dial: (d, g, el) => {
    ui.dial = +el.value;
    const m = document.querySelector('.mark.me');
    if (m) m.style.left = ui.dial + '%';
  },
  lock: () => act({ kind: 'guess', value: ui.dial }),
  clue: async () => {
    const el = document.getElementById('spclue');
    const text = (el?.value || '').trim();
    if (text) await act({ kind: 'clue', text });
  },
});
