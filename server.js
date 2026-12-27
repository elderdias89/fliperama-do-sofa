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
  { id: 'quiz', name: 'Quiz Geral' },
  { id: 'stop', name: 'Stop Relâmpago' },
  { id: 'desenha', name: 'Desenha Aí' },
  { id: 'impostor', name: 'Impostor' },
  { id: 'cartas', name: 'Cartas Coloridas' },
  { id: 'ludo', name: 'Ludo' },
  { id: 'velha', name: 'Jogo da Velha' },
  { id: 'kart', name: 'Kart do Sofá' },
  { id: 'arena', name: 'Arena Explosiva' },
  { id: 'golfe', name: 'Mini Golfe' },
  { id: 'boliche', name: 'Boliche do Sofá' },
];
const SIMPLE_GAMES = ['quiz', 'stop', 'desenha', 'impostor', 'cartas', 'ludo', 'velha'];
const QUIZ_BANK = [
  ['Geografia','Qual é a capital da Austrália?','Camberra',['Sydney','Melbourne','Perth']],
  ['Geografia','Qual rio passa pela cidade de Paris?','Sena',['Tamisa','Danúbio','Reno']],
  ['Geografia','Qual é o maior deserto quente do mundo?','Saara',['Gobi','Atacama','Kalahari']],
  ['Geografia','Em qual país fica a Torre de Pisa?','Itália',['França','Espanha','Grécia']],
  ['Geografia','Qual é a capital do Canadá?','Ottawa',['Toronto','Vancouver','Montreal']],
  ['Ciência','Qual planeta é conhecido como planeta vermelho?','Marte',['Vênus','Júpiter','Mercúrio']],
  ['Ciência','Qual é o símbolo químico do ouro?','Au',['Ag','Fe','Pb']],
  ['Ciência','Quantos ossos tem um adulto, aproximadamente?','206',['106','306','406']],
  ['Ciência','Qual gás as plantas absorvem do ar?','Dióxido de carbono',['Oxigênio','Nitrogênio','Hélio']],
  ['Ciência','Qual é a velocidade da luz no vácuo?','300 mil km/s',['150 mil km/s','30 mil km/s','3 mil km/s']],
  ['Animais','Qual é o maior mamífero do mundo?','Baleia-azul',['Elefante africano','Girafa','Hipopótamo']],
  ['Animais','Quantos corações tem um polvo?','Três',['Um','Dois','Quatro']],
  ['Animais','Qual ave não voa, mas nada muito bem?','Pinguim',['Coruja','Andorinha','Beija-flor']],
  ['Animais','Como se chama o filhote do cavalo?','Potro',['Bezerro','Cordeiro','Cabrito']],
  ['Animais','Qual animal tem a mordida mais forte entre os grandes felinos?','Onça-pintada',['Leão','Tigre','Leopardo']],
  ['Brasil','Qual é a maior cidade do Brasil?','São Paulo',['Rio de Janeiro','Brasília','Salvador']],
  ['Brasil','Em que ano o Brasil foi descoberto pelos portugueses?','1500',['1492','1550','1600']],
  ['Brasil','Qual é o rio mais longo do Brasil?','Amazonas',['São Francisco','Paraná','Tocantins']],
  ['Brasil','Qual estado brasileiro tem a maior área?','Amazonas',['Pará','Mato Grosso','Minas Gerais']],
  ['Brasil','Qual é a capital do estado do Paraná?','Curitiba',['Londrina','Maringá','Ponta Grossa']],
  ['Cinema','Quem dirigiu o filme Titanic?','James Cameron',['Steven Spielberg','Christopher Nolan','Ridley Scott']],
  ['Cinema','Qual personagem diz: “Que a Força esteja com você”?','Obi-Wan Kenobi',['Darth Vader','Han Solo','Yoda']],
  ['Cinema','Qual filme tem um leão chamado Simba?','O Rei Leão',['Madagascar','Zootopia','Vida de Inseto']],
  ['Cinema','Quem interpretou o Coringa em O Cavaleiro das Trevas?','Heath Ledger',['Joaquin Phoenix','Jack Nicholson','Jared Leto']],
  ['Esporte','Quantos jogadores de cada time entram em campo no futebol?','11',['9','10','12']],
  ['Esporte','Em qual país nasceu o judô?','Japão',['China','Coreia do Sul','Tailândia']],
  ['Esporte','Quantas argolas tem o símbolo olímpico?','5',['4','6','7']],
  ['Esporte','Qual país sediou a Copa do Mundo de 2014?','Brasil',['Alemanha','África do Sul','Rússia']],
  ['Música','Quantas cordas tem um violão comum?','6',['4','5','7']],
  ['Música','Qual instrumento tem 88 teclas?','Piano',['Órgão','Acordeão','Harpa']],
  ['Música','Quem compôs a Nona Sinfonia?','Beethoven',['Mozart','Bach','Chopin']],
  ['Comida','De qual país é o sushi?','Japão',['China','Coreia do Sul','Tailândia']],
  ['Comida','Qual ingrediente faz o pão crescer?','Fermento',['Sal','Açúcar','Vinagre']],
  ['Comida','Qual fruta é conhecida como “rei das frutas” no Brasil?','Manga',['Abacaxi','Banana','Mamão']],
  ['História','Quem pintou a Mona Lisa?','Leonardo da Vinci',['Michelangelo','Rafael','Rembrandt']],
  ['História','Em que ano o homem pisou na Lua pela primeira vez?','1969',['1959','1979','1989']],
  ['História','Qual civilização construiu as pirâmides de Gizé?','Egípcios',['Romanos','Astecas','Gregos']],
  ['Tecnologia','O que significa a sigla WWW?','World Wide Web',['Web World Wide','World Web Window','Wide World Web']],
  ['Tecnologia','Quantos bits tem um byte?','8',['4','16','32']],
  ['Tecnologia','Quem fundou a Microsoft junto com Paul Allen?','Bill Gates',['Steve Jobs','Elon Musk','Jeff Bezos']],
  ['Corpo humano','Qual é o maior órgão do corpo humano?','Pele',['Fígado','Coração','Pulmão']],
  ['Corpo humano','Qual parte do olho controla a entrada de luz?','Íris',['Retina','Córnea','Cristalino']],
  ['Natureza','Qual é a árvore símbolo do Brasil?','Pau-brasil',['Ipê','Jacarandá','Castanheira']],
  ['Natureza','Qual fenômeno forma o arco-íris?','Refração da luz',['Eclipse','Aurora','Miragem']],
  ['Espaço','Qual é o maior planeta do Sistema Solar?','Júpiter',['Saturno','Netuno','Terra']],
  ['Espaço','Qual estrela é a mais próxima da Terra?','Sol',['Sirius','Próxima Centauri','Vega']],
  ['Literatura','Quem escreveu Dom Casmurro?','Machado de Assis',['José de Alencar','Clarice Lispector','Guimarães Rosa']],
  ['Literatura','Qual personagem viveu aventuras com Sancho Pança?','Dom Quixote',['Dom Juan','Fausto','Ulisses']],
  ['Matemática','Quanto é 15% de 200?','30',['15','25','45']],
  ['Matemática','Qual é a raiz quadrada de 144?','12',['14','16','24']],
  ['Curiosidades','Qual é o metal líquido em temperatura ambiente?','Mercúrio',['Chumbo','Estanho','Zinco']],
  ['Curiosidades','Quantas faces tem um dado comum?','6',['8','10','12']],
  ['Curiosidades','Qual é a língua mais falada do mundo como língua materna?','Mandarim',['Inglês','Espanhol','Hindi']],
  ['Curiosidades','Qual país tem o maior número de fusos horários?','França',['Rússia','Estados Unidos','China']],
  ['Games','Qual personagem é um encanador de chapéu vermelho?','Mario',['Sonic','Link','Kirby']],
  ['Games','Em qual jogo você constrói com blocos e enfrenta creepers?','Minecraft',['Roblox','Terraria','Fortnite']],
  ['Games','Qual é o nome do ouriço azul da Sega?','Sonic',['Tails','Knuckles','Shadow']],
];
function shuffled(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
function publicGame(room) {
  const g = room.game;
  if (!g) return null;
  if (g.id === 'quiz') {
    return {
      id: 'quiz', phase: g.phase, index: g.index, total: g.questions.length,
      category: g.current?.[0] || '', question: g.current?.[1] || '',
      options: g.options, correctIndex: g.phase === 'reveal' || g.phase === 'finished' ? g.correctIndex : null,
      endsAt: g.endsAt, answeredCount: g.answers.size,
      scores: [...g.scores.entries()].map(([playerId, score]) => ({ playerId, score }))
        .sort((a, b) => b.score - a.score),
      lastPoints: g.lastPoints,
    };
  }
  return { id: g.id, phase: g.phase };
}
function quizNext(room) {
  const g = room.game;
  if (!g || g.id !== 'quiz') return;
  g.index += 1;
  if (g.index >= g.questions.length) {
    g.phase = 'finished'; g.endsAt = null; broadcast(room); return;
  }
  g.current = g.questions[g.index];
  const options = shuffled([g.current[2], ...g.current[3]]);
  g.options = options;
  g.correctIndex = options.indexOf(g.current[2]);
  g.answers = new Map();
  g.lastPoints = {};
  g.phase = 'question';
  g.startedAt = Date.now();
  g.endsAt = Date.now() + 15000;
  broadcast(room);
  clearTimeout(g.timer);
  g.timer = setTimeout(() => quizReveal(room), 15000);
}
function quizReveal(room) {
  const g = room.game;
  if (!g || g.id !== 'quiz' || g.phase !== 'question') return;
  clearTimeout(g.timer);
  g.phase = 'reveal';
  g.endsAt = Date.now() + 4500;
  broadcast(room);
  g.timer = setTimeout(() => quizNext(room), 4500);
}
function startQuiz(room) {
  const players = [...room.players.values()].filter((p) => p.connected);
  if (!players.length) return false;
  clearTimeout(room.game?.timer);
  room.game = {
    id: 'quiz', phase: 'question', index: -1,
    questions: shuffled(QUIZ_BANK).slice(0, 10),
    scores: new Map(players.map((p) => [p.id, 0])),
    answers: new Map(), lastPoints: {}, options: [], correctIndex: null, current: null, timer: null, endsAt: null,
  };
  room.mode = 'game';
  quizNext(room);
  return true;
}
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
    simpleGames: SIMPLE_GAMES,
    game: publicGame(room),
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
    selectedGame: 'quiz',
    game: null,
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
        if (message.mode === 'lobby') { clearTimeout(room.game?.timer); room.game = null; }
        broadcast(room);
      }
      if (message.type === 'tv:start-game') {
        if (room.selectedGame === 'quiz') startQuiz(room);
        else if (room.selectedGame === 'kart') { room.mode = 'kart-race'; broadcast(room); }
      }
      if (message.type === 'tv:end-game') {
        clearTimeout(room.game?.timer);
        room.game = null;
        room.mode = 'lobby';
        broadcast(room);
      }
      return;
    }

    const { room, player } = getPlayer(ws);
    if (!room || !player) return;

    if (message.type === 'player:quiz-answer') {
      const g = room.game;
      const choice = Number(message.choice);
      if (g?.id === 'quiz' && g.phase === 'question' && Number.isInteger(choice)
        && choice >= 0 && choice < 4 && !g.answers.has(player.id)) {
        g.answers.set(player.id, choice);
        if (!g.scores.has(player.id)) g.scores.set(player.id, 0);
        if (choice === g.correctIndex) {
          const elapsed = Date.now() - g.startedAt;
          const points = 500 + Math.max(0, Math.round(500 * (1 - elapsed / 15000)));
          g.scores.set(player.id, g.scores.get(player.id) + points);
          g.lastPoints[player.id] = points;
        } else {
          g.lastPoints[player.id] = 0;
        }
        broadcast(room);
        const connected = [...room.players.values()].filter((p) => p.connected).length;
        if (g.answers.size >= connected) setTimeout(() => quizReveal(room), 600);
      }
    }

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
