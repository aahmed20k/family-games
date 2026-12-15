/* Imposter client */
ui.peek = false;

// ---------- Imposter ----------
function imposterView(g) {
  const y = g.you;
  const host = isHost();
  const top = gameTop('Imposter', `round ${g.round}`);

  if (!g.inRound) {
    return `${top}<div class="panel center"><p>You joined mid-round. You'll be dealt in next round.</p></div>${scoresHTML(g.scores)}`;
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
             ? `<div class="row" style="margin-top:8px"><input id="clue" data-enter="clue" maxlength="40" placeholder="Your one-word clue" autocomplete="off"/><button class="primary" data-act="clue">Send</button></div>`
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
         <div class="row"><input id="guess" data-enter="guess" maxlength="40" placeholder="Your guess" autocomplete="off"/><button class="primary" data-act="guess">Guess</button></div>`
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

  return `${top}${body}${scoresHTML(g.scores)}`;
}


VIEWS.imposter = imposterView;
ON_STATE.push((prev, st) => {
  if (st.game?.type === 'imposter' && prev?.game?.round !== st.game.round) { ui.peek = false; ui.peekedOnce = false; }
});
reg('imposter', {
  peek: () => { ui.peek = !ui.peek; ui.peekedOnce = true; render(); },
  seen: () => { ui.peek = false; act({ kind: 'seen' }); },
  clue: async () => {
    const el = document.getElementById('clue');
    const text = (el?.value || '').trim();
    if (!text) return;
    const r = await act({ kind: 'clue', text });
    if (r.ok && el) el.value = '';
  },
  vote: (d, g) => act({ kind: 'vote', target: d.id }),
  guess: () => act({ kind: 'guess', text: (document.getElementById('guess')?.value || '').trim() }),
  next_round: () => act({ kind: 'next_round' }),
});
