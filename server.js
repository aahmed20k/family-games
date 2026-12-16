const express = require('express');
const http = require('http');
const crypto = require('crypto');
const path = require('path');
const { Server } = require('socket.io');

const GAMES = require('./games');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { pingInterval: 20000, pingTimeout: 30000, maxHttpBufferSize: 2e6 });

app.use(express.static(path.join(__dirname, 'public')));
app.get('/health', (req, res) => res.send('ok'));
app.get('/games.json', (req, res) => {
  res.json(Object.entries(GAMES).map(([id, g]) => ({ id, ...g.info, minPlayers: g.minPlayers, maxPlayers: g.maxPlayers, bots: !!g.botMove })));
});

// ---------- rooms ----------
const rooms = new Map();
const MAX_PLAYERS = 12;
const BOT_NAMES = ['Robo Rita', 'Beep Bob', 'Chip', 'Pixel', 'Sparky', 'Gizmo', 'Bolt', 'Widget', 'Byte', 'Cog'];

function newCode() {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let code;
  do code = Array.from({ length: 4 }, () => letters[crypto.randomInt(letters.length)]).join('');
  while (rooms.has(code));
  return code;
}
const newId = () => crypto.randomBytes(8).toString('hex');
const cleanName = n => String(n || '').replace(/\s+/g, ' ').trim().slice(0, 16) || 'Player';

function viewFor(room, playerId) {
  let game = null;
  if (room.game) {
    const mod = GAMES[room.game.type];
    game = { type: room.game.type, ...mod.view(room.game.state, playerId, room) };
  }
  return {
    code: room.code,
    you: playerId,
    hostId: room.hostId,
    now: Date.now(),
    players: room.players.map(p => ({ id: p.id, name: p.name, connected: p.connected, bot: !!p.bot })),
    game,
  };
}

function ctxFor(room, player) {
  return {
    isHost: room.hostId === player.id,
    now: Date.now(),
    players: seatable(room, GAMES[room.game.type]).map(p => ({ id: p.id, name: p.name, bot: !!p.bot })),
  };
}

function seatable(room, mod) {
  return room.players.filter(p => p.connected && (!p.bot || mod.botMove));
}

function broadcast(room) {
  room.lastActive = Date.now();
  for (const p of room.players) {
    if (p.socketId) io.to(p.socketId).emit('state', viewFor(room, p.id));
  }
  scheduleBots(room);
}

function ensureHost(room) {
  const host = room.players.find(p => p.id === room.hostId);
  if (host && host.connected && !host.bot) return;
  const next = room.players.find(p => p.connected && !p.bot);
  if (next) room.hostId = next.id;
}

// ---------- chat ----------
const CHAT_MAX = 150;
function chatPush(room, msg) {
  room.chat = room.chat || [];
  const m = { id: (room.chatSeq = (room.chatSeq || 0) + 1), t: Date.now(), ...msg };
  room.chat.push(m);
  if (room.chat.length > CHAT_MAX) room.chat.shift();
  io.to(room.code).emit('chat', m);
}
const sysMsg = (room, text) => chatPush(room, { sys: true, text });

// ---------- bots ----------
function scheduleBots(room) {
  if (!room.game || room.botTimer) return;
  const mod = GAMES[room.game.type];
  if (!mod.botMove || !room.players.some(p => p.bot)) return;
  room.botTimer = setTimeout(() => {
    room.botTimer = null;
    if (!room.game || !rooms.has(room.code)) return;
    const state = room.game.state;
    const bots = room.players.filter(p => p.bot).sort(() => Math.random() - 0.5);
    for (const b of bots) {
      let a = null;
      try { a = mod.botMove(state, b.id, Date.now()); } catch (e) { console.error('botMove', room.game.type, e); }
      if (!a) continue;
      try {
        mod.action(state, b.id, a, ctxFor(room, b));
        broadcast(room);
        return;
      } catch (e) {
        console.error('bot action rejected', room.game.type, JSON.stringify(a), e.message);
      }
    }
    // nothing to do now; check again shortly for timed decisions
    if (mod.botPoll) room.botTimer = setTimeout(() => { room.botTimer = null; scheduleBots(room); }, 1500);
  }, 650 + Math.random() * 900);
}

// ---------- timers ----------
setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    if (!room.game) continue;
    const mod = GAMES[room.game.type];
    if (!mod.tick) continue;
    try {
      if (mod.tick(room.game.state, now, ctxFor(room, room.players[0]))) broadcast(room);
    } catch (e) { console.error('tick', e); }
  }
}, 1000);

setInterval(() => {
  const cutoff = Date.now() - 3 * 60 * 60 * 1000;
  for (const [code, room] of rooms) {
    if (room.lastActive < cutoff && !room.players.some(p => p.connected && !p.bot)) {
      clearTimeout(room.botTimer);
      rooms.delete(code);
    }
  }
}, 10 * 60 * 1000);

// ---------- sockets ----------
io.on('connection', socket => {
  const reply = (cb, data) => typeof cb === 'function' && cb(data);
  const current = () => {
    const room = rooms.get(socket.data.roomCode);
    const player = room && room.players.find(p => p.id === socket.data.playerId);
    return { room, player };
  };
  const hostOnly = (room, player, cb) => {
    if (!room || !player) { reply(cb, { ok: false, error: 'Not in a room.' }); return false; }
    if (room.hostId !== player.id) { reply(cb, { ok: false, error: 'Only the host can do that.' }); return false; }
    return true;
  };

  function attach(room, player) {
    player.socketId = socket.id;
    player.connected = true;
    player.bot = false; // a returning human takes their seat back from a stand-in bot
    socket.data.roomCode = room.code;
    socket.data.playerId = player.id;
    socket.join(room.code);
    socket.emit('chat_history', room.chat || []);
  }

  socket.on('create_room', ({ name } = {}, cb) => {
    const room = { code: newCode(), hostId: null, players: [], game: null, lastActive: Date.now() };
    const player = { id: newId(), token: newId(), name: cleanName(name), connected: true };
    room.players.push(player);
    room.hostId = player.id;
    rooms.set(room.code, room);
    attach(room, player);
    reply(cb, { ok: true, code: room.code, token: player.token });
    broadcast(room);
  });

  socket.on('join_room', ({ code, name, token } = {}, cb) => {
    const room = rooms.get(String(code || '').toUpperCase().trim());
    if (!room) return reply(cb, { ok: false, error: 'No room with that code.' });
    let player = token && room.players.find(p => p.token === token);
    if (player) {
      if (player.socketId && player.socketId !== socket.id) io.sockets.sockets.get(player.socketId)?.disconnect(true);
      if (name) player.name = cleanName(name);
    } else {
      if (room.players.length >= MAX_PLAYERS) return reply(cb, { ok: false, error: 'Room is full.' });
      let nm = cleanName(name);
      const taken = new Set(room.players.map(p => p.name.toLowerCase()));
      let n = 2;
      const base = nm;
      while (taken.has(nm.toLowerCase())) nm = `${base.slice(0, 13)} ${n++}`;
      player = { id: newId(), token: newId(), name: nm, connected: true };
      room.players.push(player);
      sysMsg(room, `${nm} joined`);
    }
    attach(room, player);
    ensureHost(room);
    reply(cb, { ok: true, code: room.code, token: player.token });
    broadcast(room);
  });

  socket.on('chat_send', ({ text } = {}, cb) => {
    const { room, player } = current();
    if (!room || !player) return reply(cb, { ok: false, error: 'Not in a room.' });
    const clean = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 300);
    if (!clean) return reply(cb, { ok: false });
    const now = Date.now();
    player.chatTimes = (player.chatTimes || []).filter(t => now - t < 10000);
    if (player.chatTimes.length >= 8) return reply(cb, { ok: false, error: 'Slow down a little!' });
    player.chatTimes.push(now);
    chatPush(room, { from: player.id, name: player.name, text: clean });
    reply(cb, { ok: true });
  });

  socket.on('add_bot', (_, cb) => {
    const { room, player } = current();
    if (!hostOnly(room, player, cb)) return;
    if (room.game) return reply(cb, { ok: false, error: 'Add bots between games.' });
    if (room.players.length >= MAX_PLAYERS) return reply(cb, { ok: false, error: 'Room is full.' });
    const used = new Set(room.players.map(p => p.name));
    const name = BOT_NAMES.find(n => !used.has(n)) || `Bot ${room.players.length}`;
    room.players.push({ id: newId(), token: null, name, connected: true, bot: true });
    reply(cb, { ok: true });
    broadcast(room);
  });

  // Host hands a disconnected player's seat to a bot so the game can continue.
  socket.on('botify', ({ playerId } = {}, cb) => {
    const { room, player } = current();
    if (!hostOnly(room, player, cb)) return;
    const t = room.players.find(p => p.id === playerId);
    if (!t || t.connected) return reply(cb, { ok: false, error: 'Only for players who dropped off.' });
    if (room.game && !GAMES[room.game.type].botMove) return reply(cb, { ok: false, error: "Bots can't play this game." });
    t.bot = true;
    t.connected = true;
    t.socketId = null;
    reply(cb, { ok: true });
    broadcast(room);
  });

  socket.on('start_game', ({ type, options } = {}, cb) => {
    const { room, player } = current();
    if (!hostOnly(room, player, cb)) return;
    const mod = GAMES[type];
    if (!mod) return reply(cb, { ok: false, error: 'Unknown game.' });
    const seated = seatable(room, mod);
    if (seated.length < mod.minPlayers) {
      const botNote = !mod.botMove && room.players.some(p => p.bot) ? ' (bots sit this one out)' : '';
      return reply(cb, { ok: false, error: `Needs at least ${mod.minPlayers} players${botNote}.` });
    }
    if (seated.length > mod.maxPlayers) return reply(cb, { ok: false, error: `Max ${mod.maxPlayers} players for this game.` });
    try {
      room.game = { type, state: mod.create(seated.map(p => ({ id: p.id, name: p.name, bot: !!p.bot })), options || {}, Date.now()) };
    } catch (e) {
      return reply(cb, { ok: false, error: e.message });
    }
    reply(cb, { ok: true });
    sysMsg(room, `${player.name} started ${mod.info.name}`);
    broadcast(room);
  });

  socket.on('action', (action, cb) => {
    const { room, player } = current();
    if (!room || !room.game || !player) return reply(cb, { ok: false, error: 'No game running.' });
    const mod = GAMES[room.game.type];
    let result;
    try {
      result = mod.action(room.game.state, player.id, action || {}, ctxFor(room, player));
    } catch (e) {
      return reply(cb, { ok: false, error: e.message });
    }
    reply(cb, { ok: true, result });
    if (result && result.relay) socket.to(room.code).emit(result.relay.event, result.relay.data);
    if (!result || !result.silent) broadcast(room);
  });

  // Drawing games fetch the full canvas when they join or fall behind.
  socket.on('get_strokes', (_, cb) => {
    const { room, player } = current();
    if (!room || !room.game) return reply(cb, { strokes: [] });
    const mod = GAMES[room.game.type];
    reply(cb, { strokes: mod.strokes ? mod.strokes(room.game.state, player.id) : [] });
  });

  socket.on('end_game', (_, cb) => {
    const { room, player } = current();
    if (!hostOnly(room, player, cb)) return;
    room.game = null;
    clearTimeout(room.botTimer);
    room.botTimer = null;
    reply(cb, { ok: true });
    broadcast(room);
  });

  socket.on('kick', ({ playerId } = {}, cb) => {
    const { room, player } = current();
    if (!hostOnly(room, player, cb) || playerId === player.id) return;
    const target = room.players.find(p => p.id === playerId);
    if (!target) return reply(cb, { ok: false });
    if (room.game) return reply(cb, { ok: false, error: 'End the game before removing players.' });
    room.players = room.players.filter(p => p.id !== playerId);
    if (target.socketId) {
      const s = io.sockets.sockets.get(target.socketId);
      if (s) { s.emit('kicked'); s.leave(room.code); s.data = {}; }
    }
    reply(cb, { ok: true });
    broadcast(room);
  });

  socket.on('leave_room', (_, cb) => {
    const { room, player } = current();
    if (!room || !player) return reply(cb, { ok: true });
    if (room.game) { player.connected = false; player.socketId = null; }
    else room.players = room.players.filter(p => p.id !== player.id);
    sysMsg(room, `${player.name} left`);
    socket.leave(room.code);
    socket.data = {};
    if (!room.players.some(p => !p.bot)) { clearTimeout(room.botTimer); rooms.delete(room.code); }
    else { ensureHost(room); broadcast(room); }
    reply(cb, { ok: true });
  });

  socket.on('disconnect', () => {
    const { room, player } = current();
    if (!room || !player || player.socketId !== socket.id) return;
    player.connected = false;
    player.socketId = null;
    ensureHost(room);
    broadcast(room);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Family games running on port ${PORT}`));
