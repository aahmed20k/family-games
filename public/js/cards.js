/* Card games: Color Clash, Crazy Eights, Hearts, Spades */

const SUIT_SYM = { S: '♠', H: '♥', D: '♦', C: '♣' };
const SUIT_NAME = { S: 'Spades', H: 'Hearts', D: 'Diamonds', C: 'Clubs' };
const red = s => s === 'H' || s === 'D';

function shedCard(c, attrs = '', extra = '') {
  if (SUIT_SYM[c.color]) {
    return `<button class="pcard ${red(c.color) ? 'redsuit' : ''} ${extra}" ${attrs}><span>${c.value}</span><span class="suit">${SUIT_SYM[c.color]}</span></button>`;
  }
  const v = { skip: '⊘', reverse: '⇄', draw2: '+2', wild: 'W', wild4: '+4' }[c.value] || c.value;
  return `<button class="ccard cc-${c.color} ${extra}" ${attrs}><span>${v}</span></button>`;
}

function shedView(g) {
  const title = g.variant === 'colorclash' ? 'Color Clash' : 'Crazy Eights';
  const top = gameTop(title, `round ${g.round}`);
  const myTurn = g.turnId === S.you && g.phase === 'play';
  const colorName = SUIT_NAME[g.color] || g.color;
  const others = g.order.filter(id => id !== S.you).map(id => `
    <div class="seat ${id === g.turnId ? 'active' : ''}"><div>${who(id)}</div><div class="backs">${'▮'.repeat(Math.min(g.counts[id], 12))}${g.counts[id] > 12 ? '+' : ''} <b>${g.counts[id]}</b></div></div>`).join('');
  let banner;
  if (g.phase === 'roundover') banner = `<div class="turnbanner mine">🏆 ${esc(nameOf(g.winner))} wins the round!</div>`;
  else banner = `<div class="turnbanner ${myTurn ? 'mine' : ''}">${myTurn ? (g.drew ? 'Play the card you drew, or pass' : 'Your turn') : `${esc(nameOf(g.turnId))}'s turn`} ${g.order.length > 2 ? (g.dir === 1 ? '↻' : '↺') : ''}</div>`;
  return `${top}${banner}
    <div class="seats">${others}</div>
    <div class="pile">
      <button class="deckpile" data-act="draw" ${myTurn && !g.drew ? '' : 'disabled'}>Draw<br><small>${g.deckCount}</small></button>
      ${shedCard(g.top, 'disabled', 'big')}
      <div class="curcolor cc-${g.color} ${SUIT_SYM[g.color] ? 'suitbox ' + (red(g.color) ? 'redsuit' : '') : ''}">${SUIT_SYM[g.color] || ''}<small>${esc(colorName)}</small></div>
    </div>
    ${myTurn && g.drew ? `<button class="block" data-act="pass">Pass</button>` : ''}
    <h3>Your hand (${g.hand.length})</h3>
    <div class="hand">${g.hand.map(c => shedCard(c, `data-act="playcard" data-id="${c.id}" data-wild="${c.wild ? 1 : ''}"`, myTurn ? (c.ok ? 'ok' : 'no') : '')).join('')}</div>
    ${g.phase === 'roundover' ? hostBtn('Deal next round', 'nextround', 'primary') : ''}
    <div class="panel log">${g.log.slice().reverse().map(l => `<div>${esc(l)}</div>`).join('')}</div>
    ${scoresHTML(g.scores, { title: 'Points (from cards left in hands)' })}`;
}
const shedActs = {
  draw: () => act({ kind: 'draw' }),
  pass: () => act({ kind: 'pass' }),
  nextround: () => act({ kind: 'nextround' }),
  playcard: (d, g) => {
    if (g.turnId !== S.you) return toast("It's not your turn.");
    const id = Number(d.id);
    const card = g.hand.find(c => c.id === id);
    if (!card.ok) return toast("That card doesn't match.");
    if (!d.wild) return act({ kind: 'play', id });
    sheet(`<b>Choose a ${g.variant === 'colorclash' ? 'color' : 'suit'}</b>
      <div class="colorpick">${g.colors.map(c => `<button class="${SUIT_SYM[c] ? 'pcard ' + (red(c) ? 'redsuit' : '') : 'ccard cc-' + c}" data-act="wildcolor" data-id="${id}" data-c="${c}">${SUIT_SYM[c] || ''}</button>`).join('')}</div>
      <button class="block" data-act="closesheet">Cancel</button>`);
  },
  wildcolor: d => { sheet(null); act({ kind: 'play', id: Number(d.id), color: d.c }); },
};
VIEWS.colorclash = shedView;
VIEWS.crazy8 = shedView;
reg('colorclash', shedActs);
reg('crazy8', shedActs);

// ---------- Hearts & Spades ----------
ui.passSel = [];
ON_STATE.push((prev, st) => { if (['hearts', 'spades'].includes(st.game?.type) && prev?.game?.hand_no !== st.game.hand_no) ui.passSel = []; });

function trickCard(c, extra = '') {
  return `<span class="pcard sm ${red(c.s) ? 'redsuit' : ''} ${extra}"><span>${c.label.slice(0, -1)}</span><span class="suit">${c.label.slice(-1)}</span></span>`;
}

function tricksView(g) {
  const H = g.variant === 'hearts';
  const top = gameTop(H ? 'Hearts' : 'Spades', `hand ${g.hand_no}`);
  const seatAt = off => g.seats[(g.mySeat + off) % 4];
  const showing = g.phase === 'pause' ? g.trick : g.trick.length ? g.trick : [];
  const played = id => showing.find(t => t.pid === id);
  const winner = g.phase === 'pause' ? null : null;
  const seatBox = (id, pos) => {
    const t = played(id);
    const info = H ? `${g.points[id]} pts this hand` : `bid ${g.bids[id] == null ? '–' : g.bids[id] === 0 ? 'nil' : g.bids[id]} · won ${g.tricks[id]}`;
    return `<div class="tseat ${pos} ${g.turnId === id ? 'active' : ''}">
      <div class="tname">${esc(nameOf(id))}${isBot(id) ? ' 🤖' : ''}</div><div class="muted tiny">${info}</div>
      <div class="tplay">${t ? trickCard(t.card) : ''}</div></div>`;
  };
  const table = `<div class="table">
    ${seatBox(seatAt(2), 'top')}${seatBox(seatAt(1), 'left')}${seatBox(seatAt(3), 'right')}${seatBox(seatAt(0), 'bottom')}
    <div class="tcenter">${g.phase === 'pause' ? '' : g.broken ? (H ? '♥ broken' : '♠ broken') : ''}</div></div>`;

  let banner = '', controls = '';
  if (g.phase === 'pass') {
    banner = g.myPassed ? `<div class="turnbanner">Waiting for others to pass…</div>` : `<div class="turnbanner mine">Pick 3 cards to pass ${g.passDir}</div>`;
    if (!g.myPassed) controls = `<button class="primary block" data-act="sendpass" ${ui.passSel.length === 3 ? '' : 'disabled'}>Pass ${ui.passSel.length}/3</button>`;
  } else if (g.phase === 'bid') {
    const mine = g.turnId === S.you;
    banner = `<div class="turnbanner ${mine ? 'mine' : ''}">${mine ? 'Your bid: how many tricks will you take?' : `${esc(nameOf(g.turnId))} is bidding…`}</div>`;
    if (mine) controls = `<div class="bidgrid">${Array.from({ length: 14 }, (_, n) => `<button data-act="bid" data-n="${n}">${n === 0 ? 'Nil' : n}</button>`).join('')}</div>
      <p class="small muted">Your team: ${esc(g.teams[g.teams.mine])}. Nil = you promise to take zero tricks (+100 / −100).</p>`;
  } else if (g.phase === 'play' || g.phase === 'pause') {
    const mine = g.turnId === S.you;
    banner = `<div class="turnbanner ${mine ? 'mine' : ''}">${g.phase === 'pause' ? 'Trick complete' : mine ? 'Your turn — tap a highlighted card' : `${esc(nameOf(g.turnId))}'s turn`}</div>`;
  } else if (g.phase === 'handover' || g.phase === 'over') {
    let res;
    if (H) res = `<ul class="plist">${g.seats.map(id => `<li><span class="grow">${esc(nameOf(id))}</span><span>+${g.handResult[id]}</span></li>`).join('')}</ul>`;
    else res = `<ul class="plist">${['A', 'B'].map(t => `<li><span class="grow">${esc(g.teams[t])}</span><span>bid ${g.handResult[t].bid}, won ${g.handResult[t].won}: <b>${g.handResult[t].delta >= 0 ? '+' : ''}${g.handResult[t].delta}</b></span></li>`).join('')}</ul>`;
    const win = g.phase === 'over' ? `<div class="turnbanner mine">🏆 ${g.winners.map(w => (H ? esc(nameOf(w)) : esc(g.teams[w]))).join(' & ')} win${g.winners.length > 1 || !H ? '' : 's'}!</div>` : '';
    banner = `${win}<div class="panel"><b>Hand ${g.hand_no} results</b>${res}${(g.summary || []).map(x => `<div class="small">${esc(x)}</div>`).join('')}</div>`;
    controls = g.phase === 'over' ? hostBtn('Back to lobby', 'endgame', 'primary') : hostBtn('Deal next hand', 'nexthand', 'primary');
  }

  const recv = H && g.received.length && g.phase === 'play' && g.hand.length >= 12;
  const hand = `<div class="hand trickhand">${g.hand.map(c => {
    const sel = ui.passSel.includes(c.id);
    const cls = g.phase === 'pass' ? (sel ? 'picked' : '') : g.phase === 'play' && g.turnId === S.you ? (c.ok ? 'ok' : 'no') : '';
    return `<button class="pcard ${red(c.s) ? 'redsuit' : ''} ${cls} ${recv && g.received.includes(c.id) ? 'new' : ''}" data-act="tcard" data-id="${c.id}"><span>${c.label.slice(0, -1)}</span><span class="suit">${c.label.slice(-1)}</span></button>`;
  }).join('')}</div>`;

  const scoreBox = H
    ? scoresHTML(g.scores, { low: true, title: `Scores (game ends at ${g.target}, lowest wins)` })
    : `<div class="panel"><h3>Scores (to ${g.target})</h3><ul class="plist">${['A', 'B'].map(t => `<li><span class="grow">${esc(g.teams[t])}${g.teams.mine === t ? ' <span class="muted">(you)</span>' : ''}</span><b>${g.scores[t]}</b><span class="muted small">&nbsp;· ${g.bags[t]} bags</span></li>`).join('')}</ul></div>`;
  return `${top}${banner}${table}${controls}${hand}${scoreBox}`;
}
const trickActs = {
  tcard: (d, g) => {
    if (g.phase === 'pass') {
      if (g.myPassed) return;
      ui.passSel = ui.passSel.includes(d.id) ? ui.passSel.filter(x => x !== d.id) : ui.passSel.length < 3 ? [...ui.passSel, d.id] : ui.passSel;
      return render();
    }
    if (g.phase !== 'play') return;
    if (g.turnId !== S.you) return toast("It's not your turn.");
    const c = g.hand.find(x => x.id === d.id);
    if (!c.ok) return toast(g.trick.length ? 'You have to follow suit.' : "You can't lead that yet.");
    act({ kind: 'play', id: d.id });
  },
  sendpass: () => act({ kind: 'pass', ids: ui.passSel }),
  bid: d => act({ kind: 'bid', bid: Number(d.n) }),
  nexthand: () => act({ kind: 'nexthand' }),
};
VIEWS.hearts = tricksView;
VIEWS.spades = tricksView;
reg('hearts', trickActs);
reg('spades', trickActs);
