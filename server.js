const express = require('express');
const http = require('http');
const crypto = require('crypto');
const path = require('path');
const { Server } = require('socket.io');

const GAMES = {
  gems: require('./games/gems'),
  imposter: require('./games/imposter'),
};

const app = express();
const server = http.createServer(app);
const io = new Server(server, { pingInterval: 20000, pingTimeout: 30000 });

app.use(express.static(path.join(__dirname, 'public')));
app.get('/health', (req, res) => res.send('ok'));

// ---------- rooms ----------
const rooms = new Map(); // code -> room
const MAX_PLAYERS = 10;

function newCode() {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let code;
  do {
    code = Array.from({ length: 4 }, () => letters[crypto.randomInt(letters.length)]).join('');
  } while (rooms.has(code));
  return code;
}
const newId = () => crypto.randomBytes(8).toString('hex');

function cleanName(name) {
  return String(name || '').replace(/\s+/g, ' ').trim().slice(0, 16) || 'Player';
}

function publicPlayers(room) {
  return room.players.map(p => ({ id: p.id, name: p.name, connected: p.connected }));
}

function viewFor(room, playerId) {
  const game = room.game
    ? { type: room.game.type, ...GAMES[room.game.type].view(room.game.state, playerId, room) }
    : null;
  return {
    code: room.code,
    you: playerId,
    hostId: room.hostId,
    players: publicPlayers(room),
    game,
  };
}

function broadcast(room) {
  room.lastActive = Date.now();
  for (const p of room.players) {
    if (p.socketId) io.to(p.socketId).emit('state', viewFor(room, p.id));
  }
}

function ensureHost(room) {
  const host = room.players.find(p => p.id === room.hostId);
  if (host && host.connected) return;
  const next = room.players.find(p => p.connected);
  if (next) room.hostId = next.id;
}

// Clean up rooms nobody has touched in 3 hours.
setInterval(() => {
  const cutoff = Date.now() - 3 * 60 * 60 * 1000;
  for (const [code, room] of rooms) {
    if (room.lastActive < cutoff && !room.players.some(p => p.connected)) rooms.delete(code);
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

  function attach(room, player) {
    player.socketId = socket.id;
    player.connected = true;
    socket.data.roomCode = room.code;
    socket.data.playerId = player.id;
    socket.join(room.code);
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

    // Rejoin with saved token
    let player = token && room.players.find(p => p.token === token);
    if (player) {
      if (player.socketId && player.socketId !== socket.id) {
        io.sockets.sockets.get(player.socketId)?.disconnect(true);
      }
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
    }
    attach(room, player);
    ensureHost(room);
    reply(cb, { ok: true, code: room.code, token: player.token });
    broadcast(room);
  });

  socket.on('start_game', ({ type, options } = {}, cb) => {
    const { room, player } = current();
    if (!room) return reply(cb, { ok: false, error: 'Not in a room.' });
    if (room.hostId !== player.id) return reply(cb, { ok: false, error: 'Only the host can start.' });
    const mod = GAMES[type];
    if (!mod) return reply(cb, { ok: false, error: 'Unknown game.' });
    const seated = room.players.filter(p => p.connected);
    if (seated.length < mod.minPlayers) return reply(cb, { ok: false, error: `Needs at least ${mod.minPlayers} players.` });
    if (seated.length > mod.maxPlayers) return reply(cb, { ok: false, error: `Max ${mod.maxPlayers} players for this game.` });
    try {
      room.game = { type, state: mod.create(seated.map(p => ({ id: p.id, name: p.name })), options || {}) };
    } catch (e) {
      return reply(cb, { ok: false, error: e.message });
    }
    reply(cb, { ok: true });
    broadcast(room);
  });

  socket.on('action', (action, cb) => {
    const { room, player } = current();
    if (!room || !room.game) return reply(cb, { ok: false, error: 'No game running.' });
    const mod = GAMES[room.game.type];
    try {
      mod.action(room.game.state, player.id, action || {}, {
        isHost: room.hostId === player.id,
        players: room.players.filter(p => p.connected).map(p => ({ id: p.id, name: p.name })),
      });
    } catch (e) {
      return reply(cb, { ok: false, error: e.message });
    }
    reply(cb, { ok: true });
    broadcast(room);
  });

  socket.on('end_game', (_, cb) => {
    const { room, player } = current();
    if (!room) return;
    if (room.hostId !== player.id) return reply(cb, { ok: false, error: 'Only the host can do that.' });
    room.game = null;
    reply(cb, { ok: true });
    broadcast(room);
  });

  socket.on('kick', ({ playerId } = {}, cb) => {
    const { room, player } = current();
    if (!room || room.hostId !== player.id || playerId === player.id) return reply(cb, { ok: false });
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
    if (!room) return reply(cb, { ok: true });
    if (room.game) {
      player.connected = false; // keep their seat so the game isn't broken
      player.socketId = null;
    } else {
      room.players = room.players.filter(p => p.id !== player.id);
    }
    socket.leave(room.code);
    socket.data = {};
    if (!room.players.length) rooms.delete(room.code);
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
