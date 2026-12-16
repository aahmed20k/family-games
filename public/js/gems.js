/* Gem Market client: tabletop layout. The board sits in the middle, your cards and chips in front of you,
   and each opponent's cards and chips on their side of the table. */
const COLORS = ['white', 'blue', 'green', 'red', 'black'];
const ALL = [...COLORS, 'gold'];
const GEM_NAME = { white: 'Diamond', blue: 'Sapphire', green: 'Emerald', red: 'Ruby', black: 'Onyx', gold: 'Gold' };
const GEM_FILL = {
  white: ['#f4f6fb', '#c9d2e3', '#ffffff'], blue: ['#2f6fd6', '#1c4796', '#7fb0ff'], green: ['#25a05b', '#156b3b', '#7ee0a6'],
  red: ['#d8413a', '#8f201b', '#ff9a8f'], black: ['#3b3b44', '#17171c', '#8a8a99'], gold: ['#f0c02f', '#a77d0c', '#fff0a8'],
};
ui.picks = [];
ui.discard = {};

// faceted gem icon
const gemIcon = (c, size = 16) => {
  const [mid, dark, light] = GEM_FILL[c];
  return `<svg class="gemicon" width="${size}" height="${size}" viewBox="0 0 20 20" aria-hidden="true">
    <polygon points="10,1 18,7 10,19 2,7" fill="${mid}" stroke="${dark}" stroke-width="1"/>
    <polygon points="10,1 14,7 10,7 6,7" fill="${light}" opacity=".85"/>
    <polygon points="2,7 6,7 10,19" fill="${dark}" opacity=".35"/>
    <polygon points="18,7 14,7 10,19" fill="#fff" opacity=".15"/></svg>`;
};

// a poker-chip style token
const chip = (c, cls = '') => `<span class="chip chip-${c} ${cls}">${gemIcon(c, 14)}</span>`;

// a pile of chips for one color; shows up to 7 chips stacked, with the count
function pile(c, n, opts = {}) {
  const shown = Math.min(n, opts.max || 7);
  const chips = Array.from({ length: Math.max(shown, 1) }, (_, i) =>
    `<span class="chip chip-${c} ${n ? '' : 'ghost'}" style="bottom:${i * (opts.step || 4)}px">${i === shown - 1 || !n ? gemIcon(c, opts.icon || 14) : ''}</span>`).join('');
  return `<span class="pile ${opts.cls || ''}" style="--c:${opts.chip || 34}px;height:${(opts.chip || 34) + Math.max(0, shown - 1) * (opts.step || 4)}px">${chips}${n ? `<span class="pilecount">${n}</span>` : ''}</span>`;
}

function canAfford(p, card) {
  let gold = 0;
  for (const c of COLORS) gold += Math.max(0, card.cost[c] - p.bonuses[c] - p.tokens[c]);
  return gold <= p.tokens.gold;
}

// a full development card
function cardFace(card, attrs = '', extra = '') {
  if (!card) return `<div class="gcard empty"></div>`;
  if (card.hidden) return `<div class="gcard back t${card.tier} ${extra}"><span>${'•'.repeat(card.tier)}</span></div>`;
  const costs = COLORS.filter(c => card.cost[c] > 0).map(c => `<span class="cost cost-${c}">${card.cost[c]}</span>`).join('');
  return `<button class="gcard face c-${card.color} ${extra}" ${attrs}>
    <span class="gtop"><span class="gpts">${card.points || ''}</span>${gemIcon(card.color, 18)}</span>
    <span class="gart"></span>
    <span class="gcost">${costs}</span>
  </button>`;
}

function nobleTile(n, attrs = '', choose = false) {
  return `<button class="noble2 ${choose ? 'choose' : ''}" ${attrs}>
    <span class="npts">${n.points}</span><span class="crown">👑</span>
    <span class="nreq">${Object.entries(n.req).map(([c, k]) => `<span class="nbar c-${c}">${k}</span>`).join('')}</span></button>`;
}

// the cards a player has bought, stacked by color like on a real table
function tableau(p, size = 'md') {
  return `<div class="tableau ${size}">${COLORS.map(c => {
    const cards = p.cards.filter(x => x.color === c);
    return `<div class="tcol">${cards.length
      ? cards.map((x, i) => `<span class="mini c-${x.color}" style="z-index:${i}"><span>${x.points || ''}</span>${i === cards.length - 1 ? gemIcon(c, size === 'sm' ? 10 : 13) : ''}</span>`).join('')
      : `<span class="mini none">${gemIcon(c, size === 'sm' ? 9 : 12)}</span>`}
      ${cards.length ? `<span class="tcount">${cards.length}</span>` : ''}</div>`;
  }).join('')}</div>`;
}

// an opponent's spot at the table
function oppArea(p, g, pos) {
  const active = p.id === g.currentId && g.phase !== 'over';
  const won = g.winners.includes(p.id);
  const vertical = pos === 'left' || pos === 'right';
  if (vertical) {
    // compact: one row per color with their card stack and chip pile
    const rows = ALL.map(c => {
      const n = c === 'gold' ? 0 : p.cards.filter(x => x.color === c).length;
      const t = p.tokens[c];
      return `<div class="srow">
        ${c === 'gold' ? '<span class="scard blank"></span>' : `<span class="scard c-${c} ${n ? '' : 'none'} ${n > 1 ? 'stack' : ''}">${n || ''}</span>`}
        <span class="schip chip-${c} ${t ? '' : 'none'}">${t || ''}</span></div>`;
    }).join('');
    return `<div class="opp ${pos} ${active ? 'active' : ''} ${won ? 'won' : ''}">
      <div class="sname">${esc(p.name)}${isBot(p.id) ? ' 🤖' : ''}</div>
      <div class="center"><span class="ptsbadge">${p.points}</span></div>
      <div class="srows">${rows}</div>
      ${p.reserved.length ? `<div class="oppres">${p.reserved.map(c => `<span class="rback t${c.tier}"></span>`).join('')}</div>` : ''}
      ${p.nobles.length ? `<div class="tiny center">👑×${p.nobles.length}</div>` : ''}
    </div>`;
  }
  const chips = `<div class="oppchips">${ALL.map(c => (p.tokens[c] ? pile(c, p.tokens[c], { chip: vertical ? 20 : 22, step: 2, icon: 9, max: 5, cls: 'sm' }) : '')).join('') || '<span class="muted tiny">no chips</span>'}</div>`;
  const reserved = p.reserved.length ? `<div class="oppres">${p.reserved.map(c => `<span class="rback t${c.tier}"></span>`).join('')}</div>` : '';
  return `<div class="opp ${pos} ${active ? 'active' : ''} ${won ? 'won' : ''}">
    <div class="oppname"><b>${esc(p.name)}${isBot(p.id) ? ' 🤖' : ''}</b><span class="ptsbadge">${p.points}</span></div>
    ${tableau(p, 'sm')}
    ${chips}${reserved}
    ${p.nobles.length ? `<div class="tiny">👑×${p.nobles.length}</div>` : ''}
  </div>`;
}

function gemsView(g) {
  const me = g.players.find(p => p.id === S.you);
  const myTurn = g.currentId === S.you && g.phase !== 'over';
  const cur = g.players.find(p => p.id === g.currentId);
  const playable = myTurn && g.phase === 'play' ? me : null;

  // seat the others around the table, in turn order starting after me
  const idx = me ? g.players.indexOf(me) : -1;
  const others = me ? [...g.players.slice(idx + 1), ...g.players.slice(0, idx)] : g.players;
  const seats = { left: null, top: null, right: null };
  if (others.length === 1) seats.top = others[0];
  if (others.length === 2) { seats.left = others[0]; seats.right = others[1]; }
  if (others.length >= 3) { seats.left = others[0]; seats.top = others[1]; seats.right = others[2]; }

  let banner;
  if (g.phase === 'over') banner = `<div class="turnbanner mine">🏆 ${g.winners.map(nameOf).map(esc).join(' & ')} wins!</div>`;
  else if (myTurn && g.phase === 'discard') banner = `<div class="turnbanner mine">Too many chips. Tap your chips to put some back (down to 10).</div>`;
  else if (myTurn && g.phase === 'noble') banner = `<div class="turnbanner mine">Two nobles want to visit. Tap one.</div>`;
  else banner = `<div class="turnbanner ${myTurn ? 'mine' : ''}">${myTurn ? 'Your turn' : `${esc(cur.name)}'s turn`}${g.finalRound ? ' · final round' : ''}</div>`;

  const pickCounts = {};
  ui.picks.forEach(c => (pickCounts[c] = (pickCounts[c] || 0) + 1));

  const board = `
    <div class="nobles2">${g.nobles.map(n => nobleTile(n, `data-act="noble" data-id="${n.id}"`, g.pendingNobles.includes(n.id))).join('')}</div>
    ${[3, 2, 1].map(t => `<div class="trow">
      <button class="gcard back t${t} deck" data-act="deck" data-t="${t}"><span>${'•'.repeat(t)}</span><small>${g.deckCounts[t]}</small></button>
      ${[0, 1, 2, 3].map(i => cardFace(g.market[t][i], `data-act="mcard" data-t="${t}" data-i="${i}"`, playable && g.market[t][i] && canAfford(playable, g.market[t][i]) ? 'can' : '')).join('')}
    </div>`).join('')}
    <div class="bank2">${ALL.map(c => `<button class="bankpile ${pickCounts[c] ? 'picked' : ''}" data-act="bank" data-c="${c}">
      ${pile(c, g.bank[c] - (pickCounts[c] || 0), { chip: 30, step: 3, icon: 13 })}
      ${pickCounts[c] ? `<span class="pickbadge">+${pickCounts[c]}</span>` : ''}</button>`).join('')}</div>
    ${ui.picks.length ? `<div class="row" style="margin-top:6px"><button class="grow" data-act="clearpicks">Put back</button><button class="primary grow" data-act="take">Take ${ui.picks.map(c => GEM_NAME[c]).join(', ')}</button></div>` : ''}`;

  const discardTotal = Object.values(ui.discard).reduce((a, b) => a + b, 0);
  const mine = me ? `
    <div class="myarea ${myTurn ? 'active' : ''} ${g.winners.includes(me.id) ? 'won' : ''}">
      <div class="row spread"><b>You</b><span><span class="ptsbadge big">${me.points}</span> <span class="muted small">points · ${me.tokenCount}/10 chips</span></span></div>
      ${tableau(me, 'md')}
      <div class="mychips">${ALL.map(c => {
        const d = ui.discard[c] || 0;
        return `<button class="mypile ${d ? 'marked' : ''}" data-act="mytoken" data-c="${c}">${pile(c, me.tokens[c] - d, { chip: 34, step: 4 })}${d ? `<span class="pickbadge out">−${d}</span>` : ''}</button>`;
      }).join('')}</div>
      ${g.phase === 'discard' && myTurn ? `<button class="primary block" data-act="discard" ${me.tokenCount - discardTotal === 10 ? '' : 'disabled'}>Put back ${discardTotal} chip${discardTotal === 1 ? '' : 's'}</button>` : ''}
      ${me.reserved.length || me.nobles.length ? `<div class="row" style="gap:6px;margin-top:8px;align-items:flex-end">
        ${me.reserved.map(c => cardFace(c, `data-act="rcard" data-id="${c.id}"`, `res ${playable && canAfford(playable, c) ? 'can' : ''}`)).join('')}
        ${me.nobles.map(n => nobleTile(n)).join('')}
      </div>` : ''}
    </div>` : '';

  return `
    ${gameTop('Gem Market')}
    <div class="row" style="justify-content:flex-end;margin-top:-6px"><button class="link" data-act="help">Rules</button></div>
    ${banner}
    <div class="gtable">
      ${seats.top ? oppArea(seats.top, g, 'top') : ''}
      <div class="gmid ${seats.left ? 'has-left' : ''} ${seats.right ? 'has-right' : ''}">
        ${seats.left ? oppArea(seats.left, g, 'left') : ''}
        <div class="gboard">${board}</div>
        ${seats.right ? oppArea(seats.right, g, 'right') : ''}
      </div>
      ${mine}
    </div>
    <div class="panel log">${g.log.slice().reverse().map(l => `<div>${esc(l)}</div>`).join('')}</div>
    ${g.phase === 'over' && isHost() ? `<button class="primary block" data-act="endgame">Back to lobby</button>` : ''}`;
}

function gemsCardSheet(card, opts) {
  const g = S.game;
  const mine = g.players.find(p => p.id === S.you);
  const can = mine && canAfford(mine, card);
  const owe = COLORS.filter(c => card.cost[c]).map(c => {
    const after = Math.max(0, card.cost[c] - mine.bonuses[c]);
    return `<div class="owe">${gemIcon(c, 18)} ${GEM_NAME[c]}: ${card.cost[c]}${mine.bonuses[c] ? ` <span class="muted">− ${Math.min(mine.bonuses[c], card.cost[c])} from your cards = <b>${after}</b></span>` : ''}</div>`;
  }).join('');
  sheet(`
    <div class="row spread"><b>${GEM_NAME[card.color]} card${card.points ? ` · ${card.points} point${card.points > 1 ? 's' : ''}` : ''}</b>
      <button class="link" data-act="closesheet">Close</button></div>
    <div class="row" style="gap:14px;align-items:flex-start;margin:10px 0">
      <div class="bigcard">${cardFace(card, 'disabled')}</div>
      <div class="small grow">${owe}</div>
    </div>
    <button class="good block" data-act="gemsheet" data-do="buy" ${can ? '' : 'disabled'}>${can ? 'Buy it' : "Can't afford yet"}</button>
    ${opts.canReserve ? `<button class="block" data-act="gemsheet" data-do="reserve" ${mine.reserved.length >= 3 ? 'disabled' : ''}>Reserve it (+1 gold)</button>` : ''}
  `);
  ui.gemSheet = opts;
}

function gemsRules() {
  sheet(`<b>How to play Gem Market</b>
    <p class="small">On your turn do <b>one</b> thing:</p>
    <p class="small">• Take 3 chips of different colors, <b>or</b> 2 of the same color (only if 4+ are in that pile).<br>
    • Reserve a card (tap it, or tap a face-down deck for a mystery card) and get 1 gold. Gold is wild. Max 3 reserved.<br>
    • Buy a card from the board or your reserved cards. A green glow means you can afford it.</p>
    <p class="small">Every card you own is a permanent discount of its color. Nobles visit automatically when your cards match them (+3). Max 10 chips. When someone hits 15 points the round finishes and the most points wins.</p>
    <button class="block" data-act="closesheet">Got it</button>`);
}

VIEWS.gems = gemsView;
AFTER_RENDER.push(() => document.body.classList.toggle('wide', S?.game?.type === 'gems'));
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
    if (confirm(`Reserve the top card of the level ${d.t} deck without looking? (+1 gold)`)) act({ kind: 'reserve', tier: Number(d.t), index: 'deck' });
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
