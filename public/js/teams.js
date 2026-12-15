/* Word Spies and Spy Hunt */

// ---------- Word Spies ----------
const teamLabel = t => (t === 'red' ? '<span class="t-red">Red</span>' : '<span class="t-blue">Blue</span>');

VIEWS.wordspies = g => {
  const top = gameTop('Word Spies');
  if (g.phase === 'setup') {
    const col = t => `
      <div class="teamcol ${t}">
        <h3>${teamLabel(t)} team</h3>
        ${g.roster.filter(id => g.team[id] === t).map(id => `<div>${who(id)}${g.master[t] === id ? ' <span class="pill">spymaster</span>' : ''}</div>`).join('')}
        ${g.myTeam !== t ? `<button class="small-btn" data-act="team" data-t="${t}">Join ${t}</button>` : ''}
      </div>`;
    return `${top}
      <p class="small muted">Spymasters see which words belong to their team and give one-word clues. Everyone else guesses. Avoid the black assassin word!</p>
      <div class="teams">${col('red')}${col('blue')}</div>
      ${g.master[g.myTeam] !== S.you ? `<button class="block" data-act="master">Be ${g.myTeam} spymaster</button>` : ''}
      ${isHost() ? `<button class="block" data-act="shuffle">Shuffle teams</button><button class="primary block" data-act="begin">Start</button>` : `<p class="center muted">Waiting for the host to start…</p>`}`;
  }
  const myTurn = g.turn === g.myTeam;
  let status;
  if (g.phase === 'over') status = `<div class="turnbanner mine ${g.winner}">🏆 ${teamLabel(g.winner)} team wins!</div>`;
  else if (g.phase === 'clue') status = `<div class="turnbanner ${g.turn}">${teamLabel(g.turn)} spymaster ${who(g.master[g.turn])} is thinking…</div>`;
  else status = `<div class="turnbanner ${g.turn}">${teamLabel(g.turn)}: “<b>${esc(g.clue.word)}</b>” for ${g.clue.count}${g.clue.left < 50 ? ` · ${g.clue.left} guess${g.clue.left === 1 ? '' : 'es'} left` : ''}</div>`;
  const canGuess = g.phase === 'guess' && myTurn && !g.isMaster;
  const grid = `<div class="spygrid">${g.cards.map((c, i) => `
    <button class="spycard ${c.revealed ? 'rev ' + c.color : c.color ? 'key-' + c.color : ''}" data-act="pickword" data-i="${i}" ${canGuess && !c.revealed ? '' : 'disabled'}>${esc(c.word)}</button>`).join('')}</div>`;
  const clueBox = g.phase === 'clue' && g.master[g.turn] === S.you ? `
    <div class="panel"><b>Your clue</b>
      <div class="row" style="margin-top:6px"><input id="wsclue" data-enter="giveclue" maxlength="24" placeholder="One word" autocomplete="off" class="grow"/>
        <select id="wscount" style="width:72px">${[1, 2, 3, 4, 5, 6, 0].map(n => `<option value="${n}">${n === 0 ? '0/∞' : n}</option>`).join('')}</select>
        <button class="primary" data-act="giveclue">Give</button></div></div>` : '';
  return `${top}${status}
    <div class="row spread small"><span>${teamLabel('red')} left: <b>${g.left.red}</b></span><span>You: ${teamLabel(g.myTeam)}${g.isMaster ? ' spymaster' : ''}</span><span>${teamLabel('blue')} left: <b>${g.left.blue}</b></span></div>
    ${grid}${clueBox}
    ${canGuess ? `<button class="block" data-act="pass">End our turn</button>` : ''}
    ${g.phase === 'over' && isHost() ? `<button class="primary block" data-act="rematch">Play again</button>` : ''}
    <div class="panel log">${g.log.slice().reverse().map(l => `<div>${esc(l)}</div>`).join('')}</div>`;
};
reg('wordspies', {
  team: d => act({ kind: 'team', team: d.t }),
  master: () => act({ kind: 'master' }),
  shuffle: () => act({ kind: 'shuffle' }),
  begin: () => act({ kind: 'begin' }),
  rematch: () => act({ kind: 'rematch' }),
  pickword: d => act({ kind: 'guess', index: Number(d.i) }),
  pass: () => act({ kind: 'pass' }),
  giveclue: async () => {
    const word = (document.getElementById('wsclue')?.value || '').trim();
    const count = Number(document.getElementById('wscount')?.value || 1);
    if (!word) return toast('Type a clue.');
    await act({ kind: 'clue', word, count });
  },
});

// ---------- Spy Hunt ----------
ui.spyPeek = false;
ON_STATE.push((prev, st) => { if (st.game?.type === 'spyhunt' && prev?.game?.round !== st.game.round) ui.spyPeek = false; });
VIEWS.spyhunt = g => {
  const top = gameTop('Spy Hunt', `round ${g.round}`);
  const card = ui.spyPeek
    ? (g.isSpy
      ? `<div class="secret imp" data-act="peek"><div class="big">You're the SPY</div><div class="muted">Figure out the location from everyone's questions.<br>Tap to hide</div></div>`
      : `<div class="secret" data-act="peek"><div class="muted">Location</div><div class="big">${esc(g.location)}</div><div>You are: <b>${esc(g.role)}</b></div><div class="muted small">Tap to hide</div></div>`)
    : `<div class="cover" data-act="peek">Tap to see your card<br><span class="muted small">Keep it hidden</span></div>`;
  const locs = `<div class="panel"><h3>Possible locations</h3><div class="locs">${g.locations.map(l =>
    `<button class="loc ${g.isSpy && g.phase !== 'results' ? '' : 'static'}" data-act="spyguess" data-l="${esc(l)}">${esc(l)}</button>`).join('')}</div>
    ${g.isSpy && ['play', 'spyguess'].includes(g.phase) ? `<p class="small muted">Spy: tap a location to guess it. One shot!</p>` : ''}</div>`;
  let body;
  if (g.phase === 'play') {
    body = `${card}
      <div class="row spread"><span>${who(g.firstAsker)} asks first</span>${timerHTML(g.deadline)}</div>
      <p class="small muted">Take turns asking one person a question about the location out loud. The spy has to bluff. When you're suspicious, call a vote.</p>
      <button class="block" data-act="callvote">Call a vote</button>`;
  } else if (g.phase === 'vote') {
    body = `<h2>Who's the spy?</h2>
      ${g.roster.filter(id => id !== S.you).map(id => `<button class="votebtn ${g.myVote === id ? 'sel' : ''}" data-act="vote" data-id="${id}"><span>${who(id)}</span></button>`).join('')}
      ${waitNote(g.votedIds, g.roster, 'voted')}${hostBtn('Close voting now')}`;
  } else if (g.phase === 'spyguess') {
    body = g.isSpy
      ? `<div class="secret imp"><div class="big">Caught!</div><div>Guess the location below to steal the win.</div></div>`
      : `<div class="secret"><div class="big">${esc(nameOf(g.accused))}</div><div>is the spy! Now they get one guess at the location…</div></div>${hostBtn('Skip their guess')}`;
  } else {
    body = `<div class="secret ${g.result.spyWins ? 'imp' : ''}"><div class="big" style="font-size:24px">${g.result.spyWins ? 'The spy wins!' : 'Spy caught!'}</div>
      <p>${esc(g.result.reason)}<br>Spy: <b>${esc(nameOf(g.spy))}</b> · Location: <b>${esc(g.location)}</b></p></div>
      ${hostBtn('Next round', 'advance', 'primary')}`;
  }
  return `${top}${body}${g.phase !== 'results' ? locs : ''}${scoresHTML(g.scores)}`;
};
reg('spyhunt', {
  peek: () => { ui.spyPeek = !ui.spyPeek; render(); },
  callvote: () => { if (confirm('Stop the clock and vote on who the spy is?')) act({ kind: 'callvote' }); },
  vote: d => act({ kind: 'vote', target: d.id }),
  spyguess: (d, g) => {
    if (!g.isSpy || !['play', 'spyguess'].includes(g.phase)) return;
    if (confirm(`Guess "${d.l}"? You only get one try.`)) act({ kind: 'spyguess', location: d.l });
  },
});
