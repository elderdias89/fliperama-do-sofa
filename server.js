'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer, WebSocket } = require('ws');
const QRCode = require('qrcode');

const PORT = Number(process.env.PORT || 3000);
const PUBLIC_DIR = path.join(__dirname, 'public');
const GAMES = [
  { id: 'kart', name: 'Kart do Sofá' },
  { id: 'arena', name: 'Arena Explosiva' },
  { id: 'golfe', name: 'Mini Golfe' },
  { id: 'boliche', name: 'Boliche do Sofá' },
  { id: 'desenha', name: 'Desenha Aí' },
  { id: 'stop', name: 'Stop Relâmpago' },
  { id: 'quiz', name: 'Quiz Geral' },
];
const GAME_IDS = new Set(GAMES.map((g) => g.id));
const COLORS = ['#38bdf8', '#fbbf24', '#e879f9', '#22c55e', '#fb7185', '#a78bfa', '#f97316', '#2dd4bf', '#34d399', '#fb923c', '#c084fc', '#14b8a6', '#fda4af', '#60a5fa', '#a3e635', '#ec4899'];
const SYMBOLS = ['▲', '●', '■', '◆', '★', '♥', '✦', '⬟'];
const AVATARS = ['monstro-azul', 'monstro-amarelo', 'monstro-rosa', 'monstro-verde', 'monstro-vermelho', 'monstro-roxo', 'monstro-laranja', 'monstro-turquesa', 'monstro-asinha', 'monstro-reizinho', 'monstro-orelhudo', 'monstro-mergulho', 'monstro-florzinha', 'monstro-faisca', 'monstro-explorador', 'monstro-coracao'];
function cleanAvatar(value, fallback = 'monstro-azul') {
  return AVATARS.includes(value) ? value : fallback;
}

const rooms = new Map();

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

function sendJson(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(data);
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

    if (url.pathname === '/healthz') {
      return sendJson(res, 200, { ok: true, rooms: rooms.size, phase: 0 });
    }

    if (url.pathname === '/qr') {
      const text = String(url.searchParams.get('text') || '').slice(0, 512);
      if (!text) return sendJson(res, 400, { error: 'text é obrigatório' });
      const svg = await QRCode.toString(text, { type: 'svg', margin: 1, width: 320 });
      res.writeHead(200, { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(svg);
    }

    let pathname = decodeURIComponent(url.pathname);
    if (pathname === '/') pathname = '/index.html';
    if (pathname === '/controle') pathname = '/controle.html';

    const filePath = path.normalize(path.join(PUBLIC_DIR, pathname));
    if (!filePath.startsWith(PUBLIC_DIR)) return sendJson(res, 403, { error: 'forbidden' });

    fs.readFile(filePath, (err, data) => {
      if (err) return sendJson(res, 404, { error: 'not found' });
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream',
        'Cache-Control': 'no-cache',
      });
      res.end(data);
    });
  } catch (err) {
    console.error(err);
    return sendJson(res, 500, { error: 'internal error' });
  }
});

const wss = new WebSocketServer({ server, path: '/ws' });

function makeRoomCode() {
  for (let i = 0; i < 200; i += 1) {
    const code = String(Math.floor(1000 + Math.random() * 9000));
    if (!rooms.has(code)) return code;
  }
  throw new Error('Não foi possível criar código de sala');
}

function cleanName(value) {
  return String(value || '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, 18) || 'Jogador';
}

function publicPlayer(player) {
  return {
    id: player.id,
    name: player.name,
    color: player.color,
    symbol: player.symbol,
    avatar: player.avatar,
    ready: player.ready,
    vote: player.vote,
    testGame: player.testGame || 'kart',
    host: player.host,
    connected: player.connected,
    latencyMs: player.latencyMs,
    input: player.input,
  };
}

function roomState(room) {
  const players = [...room.players.values()].map(publicPlayer);
  const votes = Object.fromEntries(GAMES.map((g) => [g.id, 0]));
  for (const player of room.players.values()) {
    if (player.vote && votes[player.vote] !== undefined) votes[player.vote] += 1;
  }
  return {
    code: room.code,
    mode: room.mode,
    selectedGame: room.selectedGame,
    games: GAMES,
    players,
    votes,
    readyCount: players.filter((p) => p.ready && p.connected).length,
    connectedCount: players.filter((p) => p.connected).length,
  };
}

function wsSend(ws, message) {
  if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message));
}

function broadcast(room) {
  const message = { type: 'room:state', state: roomState(room) };
  wsSend(room.hostSocket, message);
  for (const player of room.players.values()) wsSend(player.socket, message);
}

function createRoom(hostSocket) {
  const code = makeRoomCode();
  const room = {
    code,
    hostSocket,
    hostToken: crypto.randomUUID(),
    players: new Map(),
    mode: 'lobby',
    selectedGame: 'kart',
    createdAt: Date.now(),
    emptySince: null,
  };
  rooms.set(code, room);
  hostSocket.roomCode = code;
  hostSocket.role = 'tv';
  return room;
}

function joinRoom(ws, payload) {
  const code = String(payload.code || '').replace(/\D/g, '').slice(0, 4);
  const room = rooms.get(code);
  if (!room) {
    wsSend(ws, { type: 'error', message: 'Sala não encontrada. Confira o código na TV.' });
    return;
  }

  const token = String(payload.token || '').slice(0, 80) || crypto.randomUUID();
  let player = room.players.get(token);
  const reconnected = Boolean(player);

  if (!player) {
    if (room.players.size >= 12) {
      wsSend(ws, { type: 'error', message: 'Esta sala já tem 12 jogadores.' });
      return;
    }
    const index = room.players.size;
    player = {
      id: crypto.randomUUID(),
      token,
      name: cleanName(payload.name),
      color: COLORS.includes(payload.color) ? payload.color : COLORS[index % COLORS.length],
      symbol: SYMBOLS.includes(payload.symbol) ? payload.symbol : SYMBOLS[index % SYMBOLS.length],
      avatar: cleanAvatar(payload.avatar, AVATARS[index % AVATARS.length]),
      ready: false,
      vote: null,
      testGame: 'kart',
      host: room.players.size === 0,
      connected: true,
      latencyMs: null,
      input: { steer: 0, brake: false, item: false, turbo: false, seq: 0 },
      socket: ws,
      disconnectedAt: null,
    };
    room.players.set(token, player);
  } else {
    if (player.socket && player.socket !== ws && player.socket.readyState === WebSocket.OPEN) {
      player.socket.close(4001, 'Reconectado em outro aparelho');
    }
    player.name = cleanName(payload.name || player.name);
    if (COLORS.includes(payload.color)) player.color = payload.color;
    if (SYMBOLS.includes(payload.symbol)) player.symbol = payload.symbol;
    player.avatar = cleanAvatar(payload.avatar, player.avatar);
    player.connected = true;
    player.socket = ws;
    player.disconnectedAt = null;
  }

  ws.roomCode = code;
  ws.role = 'player';
  ws.playerToken = token;
  room.emptySince = null;

  wsSend(ws, {
    type: 'player:joined',
    token,
    playerId: player.id,
    reconnected,
    state: roomState(room),
  });
  broadcast(room);
}

function getPlayer(ws) {
  const room = rooms.get(ws.roomCode);
  if (!room || ws.role !== 'player') return {};
  return { room, player: room.players.get(ws.playerToken) };
}

wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });

  ws.on('message', (raw) => {
    let message;
    try {
      message = JSON.parse(raw.toString());
    } catch {
      return;
    }

    if (message.type === 'tv:create') {
      const room = createRoom(ws);
      wsSend(ws, { type: 'tv:created', code: room.code, state: roomState(room) });
      return;
    }

    if (message.type === 'player:join') {
      joinRoom(ws, message);
      return;
    }

    if (message.type === 'ping') {
      wsSend(ws, { type: 'pong', clientTime: message.clientTime, serverTime: Date.now() });
      return;
    }

    if (ws.role === 'tv') {
      const room = rooms.get(ws.roomCode);
      if (!room) return;
      if (message.type === 'tv:select-game' && GAME_IDS.has(message.gameId)) {
        room.selectedGame = message.gameId;
        broadcast(room);
      }
      if (message.type === 'tv:set-mode' && ['lobby', 'input-test', 'kart-race'].includes(message.mode)) {
        room.mode = message.mode;
        broadcast(room);
      }
      return;
    }

    const { room, player } = getPlayer(ws);
    if (!room || !player) return;

    if (message.type === 'player:ready') {
      player.ready = Boolean(message.ready);
      broadcast(room);
    }

    if (message.type === 'player:vote' && GAME_IDS.has(message.gameId)) {
      player.vote = player.vote === message.gameId ? null : message.gameId;
      broadcast(room);
    }

    if (message.type === 'player:profile') {
      player.name = cleanName(message.name || player.name);
      if (COLORS.includes(message.color)) player.color = message.color;
      if (SYMBOLS.includes(message.symbol)) player.symbol = message.symbol;
      player.avatar = cleanAvatar(message.avatar, player.avatar);
      broadcast(room);
    }

    if (message.type === 'player:latency') {
      const latency = Number(message.latencyMs);
      if (Number.isFinite(latency)) player.latencyMs = Math.max(0, Math.min(9999, Math.round(latency)));
      broadcast(room);
    }

    if (message.type === 'player:set-test-game' && GAME_IDS.has(message.gameId)) {
      player.testGame = message.gameId;
      broadcast(room);
    }

    if (message.type === 'player:draw') {
      const points = Array.isArray(message.points)
        ? message.points.slice(0, 60).map((point) => ({
          x: Math.max(0, Math.min(1, Number(point?.x) || 0)),
          y: Math.max(0, Math.min(1, Number(point?.y) || 0)),
        }))
        : [];
      wsSend(room.hostSocket, {
        type: 'player:draw',
        playerId: player.id,
        points,
        color: COLORS.includes(message.color) ? message.color : player.color,
        clear: Boolean(message.clear),
      });
    }

    if (message.type === 'player:input') {
      const num = (value, min, max) => {
        const n = Number(value);
        return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : 0;
      };
      player.input = {
        game: GAME_IDS.has(message.game) ? message.game : player.testGame,
        steer: num(message.steer, -1, 1),
        brake: Boolean(message.brake),
        item: Boolean(message.item),
        turbo: Boolean(message.turbo),
        joyX: num(message.joyX, -1, 1),
        joyY: num(message.joyY, -1, 1),
        bomb: Boolean(message.bomb),
        kick: Boolean(message.kick),
        aim: num(message.aim, -70, 70),
        power: num(message.power, 0, 100),
        shot: Boolean(message.shot),
        position: num(message.position, -1, 1),
        spin: num(message.spin, -1, 1),
        throwPower: num(message.throwPower, 0, 100),
        thrown: Boolean(message.thrown),
        answer: SYMBOLS.includes(message.answer) ? message.answer : '',
        words: Array.isArray(message.words)
          ? message.words.slice(0, 5).map((w) => String(w || '').replace(/[<>]/g, '').slice(0, 24))
          : [],
        stopped: Boolean(message.stopped),
        seq: Number(message.seq || 0),
      };
      // Input é frequente: manda só para a TV, sem rebroadcast completo.
      wsSend(room.hostSocket, {
        type: 'player:input',
        playerId: player.id,
        input: player.input,
        receivedAt: Date.now(),
      });
    }
  });

  ws.on('close', () => {
    if (ws.role === 'tv') {
      const room = rooms.get(ws.roomCode);
      if (room && room.hostSocket === ws) {
        room.hostSocket = null;
        room.emptySince = Date.now();
        for (const player of room.players.values()) {
          wsSend(player.socket, { type: 'tv:offline', message: 'A TV desconectou. Aguarde a reconexão.' });
        }
      }
      return;
    }

    const { room, player } = getPlayer(ws);
    if (room && player && player.socket === ws) {
      player.connected = false;
      player.socket = null;
      player.disconnectedAt = Date.now();
      player.ready = false;
      broadcast(room);
    }
  });
});

// Limpeza de salas abandonadas e jogadores desconectados há mais de 30 minutos.
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    for (const [token, player] of room.players) {
      if (!player.connected && player.disconnectedAt && now - player.disconnectedAt > 30 * 60 * 1000) {
        room.players.delete(token);
      }
    }
    const hasConnectedPlayer = [...room.players.values()].some((p) => p.connected);
    if (!room.hostSocket && !hasConnectedPlayer && room.emptySince && now - room.emptySince > 10 * 60 * 1000) {
      rooms.delete(code);
    }
  }
}, 60 * 1000).unref();

setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
}, 30 * 1000).unref();

server.listen(PORT, () => {
  console.log(`Fliperama do Sofá Fase 0 em http://localhost:${PORT}`);
});
