function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const pick = a => a[Math.floor(Math.random() * a.length)];
const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const clean = (s, n = 60) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);
const rand = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));

// Simple scoreboard shared by party games
function addScores(players) {
  return Object.fromEntries(players.map(p => [p.id, 0]));
}

module.exports = { shuffle, pick, norm, clean, rand, addScores };
