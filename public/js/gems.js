/* Gem Market client */
const COLORS = ['white', 'blue', 'green', 'red', 'black'];
const ALL = [...COLORS, 'gold'];
ui.picks = [];
ui.discard = {};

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

function gemsView(g) {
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
    ${gameTop('Gem Market')}
    <div class="row" style="justify-content:flex-end;margin-top:-6px"><button class="link" data-act="help">Rules</button></div>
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
      <button class="link" data-act="closesheet">Close</button></div>
    <p class="row">Cost: ${costLine}</p>
    <button class="good block" data-act="gemsheet" data-do="buy" ${can ? '' : 'disabled'}>${can ? 'Buy' : "Can't afford yet"}</button>
    ${opts.canReserve ? `<button class="block" data-act="gemsheet" data-do="reserve" ${mine.reserved.length >= 3 ? 'disabled' : ''}>Reserve (+1 gold)</button>` : ''}
  `);
  ui.gemSheet = opts;
}

function gemsRules() {
  sheet(`<b>How to play Gem Market</b>
    <p class="small">On your turn do <b>one</b> thing:</p>
    <p class="small">• Take 3 gems of different colors, <b>or</b> 2 of the same color (only if 4+ are left).<br>
    • Reserve a card (tap it, or tap a deck for a mystery card) and get 1 gold. Gold is wild. Max 3 reserved.<br>
    • Buy a card from the board or your reserved cards. Green outline = you can afford it.</p>
    <p class="small">Every card you own is a permanent discount of its color. Nobles visit automatically when your card bonuses match them (+3). Max 10 tokens. When someone hits 15 points the round finishes and the most points wins.</p>
    <button class="block" data-act="closesheet">Got it</button>`);
}


VIEWS.gems = gemsView;
ON_STATE.push((prev, st) => {
  const g = st.game, pg = prev && prev.game;
  if (g?.type === 'gems' && (pg?.type !== 'gems' || pg.turn !== g.turn)) { ui.picks = []; ui.discard = {}; if (pg) sheet(null); }
});
const myTurnPlay = g => g && g.currentId === S.you && g.phase === 'play';
reg('gems', {
  help: () => gemsRules(),
  gemsheet: d => { const o = ui.gemSheet; sheet(null); if (o) o[d.do](); },
  bank: (d, g) => {
    if (!myTurnPlay(g)) return;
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
    render();
  },
  clearpicks: () => { ui.picks = []; render(); },
  take: () => act({ kind: 'take', colors: ui.picks }),
  mcard: (d, g) => {
    if (!myTurnPlay(g)) return;
    const t = Number(d.t), i = Number(d.i);
    const card = g.market[t][i];
    if (!card) return;
    gemsCardSheet(card, {
      canReserve: true,
      buy: () => act({ kind: 'buy', from: 'market', tier: t, index: i }),
      reserve: () => act({ kind: 'reserve', tier: t, index: i }),
    });
  },
  deck: (d, g) => {
    if (!myTurnPlay(g)) return;
    if (confirm(`Reserve the top card of tier ${d.t} without looking? (+1 gold)`)) act({ kind: 'reserve', tier: Number(d.t), index: 'deck' });
  },
  rcard: (d, g) => {
    if (!myTurnPlay(g)) return;
    const card = g.players.find(p => p.id === S.you).reserved.find(c => c.id === d.id);
    gemsCardSheet(card, { canReserve: false, buy: () => act({ kind: 'buy', from: 'reserved', id: d.id }) });
  },
  mytoken: (d, g) => {
    if (!g || g.currentId !== S.you || g.phase !== 'discard') return;
    const mine = g.players.find(p => p.id === S.you);
    const cur = ui.discard[d.c] || 0;
    const total = Object.values(ui.discard).reduce((x, y) => x + y, 0);
    if (cur < mine.tokens[d.c] && mine.tokenCount - total > 10) ui.discard[d.c] = cur + 1;
    else ui.discard[d.c] = 0;
    render();
  },
  discard: () => act({ kind: 'discard', tokens: ui.discard }),
  noble: (d, g) => { if (g.pendingNobles.includes(d.id)) act({ kind: 'noble', id: d.id }); },
});
