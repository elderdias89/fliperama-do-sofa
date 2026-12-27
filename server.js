'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer, WebSocket } = require('ws');
const QRCode = require('qrcode');
const zlib = require('zlib');
let PT_WORDS = new Set();
try {
  PT_WORDS = new Set(zlib.gunzipSync(Buffer.from(fs.readFileSync(path.join(__dirname, 'words-pt.b64'), 'utf8'), 'base64'))
    .toString('utf8').split('\n'));
} catch { /* sem dicionário, vale só a contestação */ }
const STOP_PROPER = ['Nome', 'CEP', 'Marca', 'FNDS', 'Pessoa famosa', 'Carro'];
function stopSuspect(category, word) {
  if (!PT_WORDS.size) return false;
  if (STOP_PROPER.some((c) => category.startsWith(c))) return false;
  const first = normalizeWord(word).split(/\s+/)[0];
  return first.length > 1 && !PT_WORDS.has(first);
}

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
  { id: 'devaneio', name: 'Devaneio' },
  { id: 'kart', name: 'Kart do Sofá' },
  { id: 'arena', name: 'Arena Explosiva' },
  { id: 'golfe', name: 'Mini Golfe' },
  { id: 'boliche', name: 'Boliche do Sofá' },
];
const SIMPLE_GAMES = ['quiz', 'stop', 'desenha', 'impostor', 'cartas', 'ludo', 'velha', 'devaneio'];
const QUIZ_BANK = [
  ['Geografia','Qual é a capital da Austrália?','Camberra',['Sydney','Melbourne','Perth'],'dificil'],
  ['Geografia','Qual rio passa pela cidade de Paris?','Sena',['Tamisa','Danúbio','Reno'],'medio'],
  ['Geografia','Qual é o maior deserto quente do mundo?','Saara',['Gobi','Atacama','Kalahari'],'dificil'],
  ['Geografia','Em qual país fica a Torre de Pisa?','Itália',['França','Espanha','Grécia'],'facil'],
  ['Geografia','Qual é a capital do Canadá?','Ottawa',['Toronto','Vancouver','Montreal'],'dificil'],
  ['Ciência','Qual planeta é conhecido como planeta vermelho?','Marte',['Vênus','Júpiter','Mercúrio'],'facil'],
  ['Ciência','Qual é o símbolo químico do ouro?','Au',['Ag','Fe','Pb'],'dificil'],
  ['Ciência','Quantos ossos tem um adulto, aproximadamente?','206',['106','306','406'],'medio'],
  ['Ciência','Qual gás as plantas absorvem do ar?','Dióxido de carbono',['Oxigênio','Nitrogênio','Hélio'],'medio'],
  ['Ciência','Qual é a velocidade da luz no vácuo?','300 mil km/s',['150 mil km/s','30 mil km/s','3 mil km/s'],'dificil'],
  ['Animais','Qual é o maior mamífero do mundo?','Baleia-azul',['Elefante africano','Girafa','Hipopótamo'],'facil'],
  ['Animais','Quantos corações tem um polvo?','Três',['Um','Dois','Quatro'],'medio'],
  ['Animais','Qual ave não voa, mas nada muito bem?','Pinguim',['Coruja','Andorinha','Beija-flor'],'facil'],
  ['Animais','Como se chama o filhote do cavalo?','Potro',['Bezerro','Cordeiro','Cabrito'],'facil'],
  ['Animais','Qual animal tem a mordida mais forte entre os grandes felinos?','Onça-pintada',['Leão','Tigre','Leopardo'],'dificil'],
  ['Brasil','Qual é a maior cidade do Brasil?','São Paulo',['Rio de Janeiro','Brasília','Salvador'],'facil'],
  ['Brasil','Em que ano o Brasil foi descoberto pelos portugueses?','1500',['1492','1550','1600'],'medio'],
  ['Brasil','Qual é o rio mais longo do Brasil?','Amazonas',['São Francisco','Paraná','Tocantins'],'medio'],
  ['Brasil','Qual estado brasileiro tem a maior área?','Amazonas',['Pará','Mato Grosso','Minas Gerais'],'dificil'],
  ['Brasil','Qual é a capital do estado do Paraná?','Curitiba',['Londrina','Maringá','Ponta Grossa'],'facil'],
  ['Cinema','Quem dirigiu o filme Titanic?','James Cameron',['Steven Spielberg','Christopher Nolan','Ridley Scott'],'facil'],
  ['Cinema','Qual personagem diz: “Que a Força esteja com você”?','Obi-Wan Kenobi',['Darth Vader','Han Solo','Yoda'],'facil'],
  ['Cinema','Qual filme tem um leão chamado Simba?','O Rei Leão',['Madagascar','Zootopia','Vida de Inseto'],'facil'],
  ['Cinema','Quem interpretou o Coringa em O Cavaleiro das Trevas?','Heath Ledger',['Joaquin Phoenix','Jack Nicholson','Jared Leto'],'dificil'],
  ['Esporte','Quantos jogadores de cada time entram em campo no futebol?','11',['9','10','12'],'facil'],
  ['Esporte','Em qual país nasceu o judô?','Japão',['China','Coreia do Sul','Tailândia'],'facil'],
  ['Esporte','Quantas argolas tem o símbolo olímpico?','5',['4','6','7'],'medio'],
  ['Esporte','Qual país sediou a Copa do Mundo de 2014?','Brasil',['Alemanha','África do Sul','Rússia'],'facil'],
  ['Música','Quantas cordas tem um violão comum?','6',['4','5','7'],'medio'],
  ['Música','Qual instrumento tem 88 teclas?','Piano',['Órgão','Acordeão','Harpa'],'medio'],
  ['Música','Quem compôs a Nona Sinfonia?','Beethoven',['Mozart','Bach','Chopin'],'dificil'],
  ['Comida','De qual país é o sushi?','Japão',['China','Coreia do Sul','Tailândia'],'medio'],
  ['Comida','Qual ingrediente faz o pão crescer?','Fermento',['Sal','Açúcar','Vinagre'],'facil'],
  ['Comida','Qual fruta é conhecida como “rei das frutas” no Brasil?','Manga',['Abacaxi','Banana','Mamão'],'dificil'],
  ['História','Quem pintou a Mona Lisa?','Leonardo da Vinci',['Michelangelo','Rafael','Rembrandt'],'medio'],
  ['História','Em que ano o homem pisou na Lua pela primeira vez?','1969',['1959','1979','1989'],'medio'],
  ['História','Qual civilização construiu as pirâmides de Gizé?','Egípcios',['Romanos','Astecas','Gregos'],'facil'],
  ['Tecnologia','O que significa a sigla WWW?','World Wide Web',['Web World Wide','World Web Window','Wide World Web'],'medio'],
  ['Tecnologia','Quantos bits tem um byte?','8',['4','16','32'],'medio'],
  ['Tecnologia','Quem fundou a Microsoft junto com Paul Allen?','Bill Gates',['Steve Jobs','Elon Musk','Jeff Bezos'],'facil'],
  ['Corpo humano','Qual é o maior órgão do corpo humano?','Pele',['Fígado','Coração','Pulmão'],'dificil'],
  ['Corpo humano','Qual parte do olho controla a entrada de luz?','Íris',['Retina','Córnea','Cristalino'],'dificil'],
  ['Natureza','Qual é a árvore símbolo do Brasil?','Pau-brasil',['Ipê','Jacarandá','Castanheira'],'medio'],
  ['Natureza','Qual fenômeno forma o arco-íris?','Refração da luz',['Eclipse','Aurora','Miragem'],'medio'],
  ['Espaço','Qual é o maior planeta do Sistema Solar?','Júpiter',['Saturno','Netuno','Terra'],'medio'],
  ['Espaço','Qual estrela é a mais próxima da Terra?','Sol',['Sirius','Próxima Centauri','Vega'],'medio'],
  ['Literatura','Quem escreveu Dom Casmurro?','Machado de Assis',['José de Alencar','Clarice Lispector','Guimarães Rosa'],'dificil'],
  ['Literatura','Qual personagem viveu aventuras com Sancho Pança?','Dom Quixote',['Dom Juan','Fausto','Ulisses'],'facil'],
  ['Matemática','Quanto é 15% de 200?','30',['15','25','45'],'medio'],
  ['Matemática','Qual é a raiz quadrada de 144?','12',['14','16','24'],'medio'],
  ['Curiosidades','Qual é o metal líquido em temperatura ambiente?','Mercúrio',['Chumbo','Estanho','Zinco'],'dificil'],
  ['Curiosidades','Quantas faces tem um dado comum?','6',['8','10','12'],'facil'],
  ['Curiosidades','Qual é a língua mais falada do mundo como língua materna?','Mandarim',['Inglês','Espanhol','Hindi'],'medio'],
  ['Curiosidades','Qual país tem o maior número de fusos horários?','França',['Rússia','Estados Unidos','China'],'dificil'],
  ['Games','Qual personagem é um encanador de chapéu vermelho?','Mario',['Sonic','Link','Kirby'],'facil'],
  ['Games','Em qual jogo você constrói com blocos e enfrenta creepers?','Minecraft',['Roblox','Terraria','Fortnite'],'medio'],
  ['Games','Qual é o nome do ouriço azul da Sega?','Sonic',['Tails','Knuckles','Shadow'],'facil'],
];
function shuffled(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
function publicGame(room, playerId = null) {
  const g = room.game;
  if (!g) return null;
  if (g.id === 'quiz') {
    return {
      id: 'quiz', phase: g.phase, index: g.index, total: g.questions.length,
      category: g.current?.[0] || '', question: g.current?.[1] || '',
      options: g.options, correctIndex: g.phase === 'reveal' || g.phase === 'finished' ? g.correctIndex : null,
      endsAt: g.endsAt, endsInMs: g.endsAt ? Math.max(0, g.endsAt - Date.now()) : null,
      answeredCount: g.answers.size, timeLimit: g.timeLimit,
      scores: [...g.scores.entries()].map(([playerId, score]) => ({ playerId, score }))
        .sort((a, b) => b.score - a.score),
      lastPoints: g.lastPoints,
    };
  }
  if (g.id === 'stop') {
    return {
      id: 'stop', phase: g.phase, round: g.round, totalRounds: g.totalRounds,
      letter: g.letter, categories: g.categories, endsAt: g.endsAt,
      endsInMs: g.endsAt ? Math.max(0, g.endsAt - Date.now()) : null,
      answeredCount: g.answers.size, playerCount: g.playerIds.length,
      stopperId: g.stopperId,
      answers: g.phase === 'writing' ? {} : Object.fromEntries(g.answers),
      suspects: g.phase === 'writing' ? [] : g.playerIds.flatMap((pid) =>
        g.categories.map((cat, i) => (stopSuspect(cat, g.answers.get(pid)?.[i] || '') ? `${pid}:${i}` : null))
          .filter(Boolean)),
      contestCounts: [...g.contests.values()].flatMap((set) => [...set])
        .reduce((acc, key) => { acc[key] = (acc[key] || 0) + 1; return acc; }, {}),
      scores: [...g.scores.entries()].map(([pid, score]) => ({ playerId: pid, score }))
        .sort((a, b) => b.score - a.score),
      lastPoints: g.lastPoints,
    };
  }
  if (g.id === 'devaneio') {
    return {
      id: 'devaneio', phase: g.phase, round: g.round, totalRounds: g.totalRounds,
      storytellerId: g.storytellerId, clue: g.clue,
      hand: playerId ? (g.hands.get(playerId) || []) : [],
      myCard: playerId ? (g.played.get(playerId) ?? null) : null,
      myVote: playerId ? (g.votes.get(playerId) ?? null) : null,
      table: g.phase === 'vote' || g.phase === 'reveal' ? g.table : [],
      playedCount: g.played.size, voteCount: g.votes.size,
      playerCount: g.playerIds.length,
      correctCard: g.phase === 'reveal' ? g.played.get(g.storytellerId) : null,
      owners: g.phase === 'reveal' ? Object.fromEntries([...g.played.entries()].map(([pid, card]) => [card, pid])) : {},
      votes: g.phase === 'reveal' ? Object.fromEntries(g.votes) : {},
      scores: [...g.scores.entries()].map(([pid, score]) => ({ playerId: pid, score }))
        .sort((a, b) => b.score - a.score),
      lastPoints: g.lastPoints,
    };
  }
  return { id: g.id, phase: g.phase };
}
function devaneioDraw(room) {
  const g = room.game;
  for (const pid of g.playerIds) {
    const hand = g.hands.get(pid);
    while (hand.length < 6 && g.deck.length) hand.push(g.deck.pop());
  }
}
function devaneioRound(room) {
  const g = room.game;
  g.storytellerId = g.playerIds[(g.round - 1) % g.playerIds.length];
  g.clue = '';
  g.played = new Map();
  g.votes = new Map();
  g.table = [];
  g.lastPoints = {};
  g.phase = 'clue';
  devaneioDraw(room);
  broadcast(room);
}
const STOP_CLASSIC = ['Nome', 'CEP (cidade, estado ou país)', 'Animal', 'Cor', 'Objeto'];
const STOP_ALL = [...STOP_CLASSIC, 'FLV (fruta, legume ou verdura)', 'Comida', 'Profissão', 'Marca', 'FNDS (filme, novela, desenho ou série)', 'MSÉ (minha sogra é…)', 'Parte do corpo', 'Carro', 'Pessoa famosa', 'Esporte', 'Instrumento musical', 'Bebida'];
const STOP_EXTRAS = ['FLV (fruta, legume ou verdura)', 'Comida', 'Profissão', 'Marca',
  'FNDS (filme, novela, desenho ou série)', 'MSÉ (minha sogra é…)', 'Parte do corpo',
  'Carro', 'Pessoa famosa', 'Esporte', 'Instrumento musical', 'Bebida'];
const STOP_LETTERS = 'ABCDEFGHILMNOPRSTV';
function stopRound(room) {
  const g = room.game;
  g.letter = STOP_LETTERS[Math.floor(Math.random() * STOP_LETTERS.length)];
  if (!g.categories.length) g.categories = [...(room.stopChosen?.length >= 5 ? room.stopChosen : STOP_CLASSIC)];
  g.answers = new Map();
  g.contests = new Map();
  g.stopperId = null;
  g.lastPoints = {};
  g.phase = 'writing';
  g.endsAt = Date.now() + 90000;
  broadcast(room);
  clearTimeout(g.timer);
  g.timer = setTimeout(() => stopReveal(room), 90000);
}
function stopReveal(room) {
  const g = room.game;
  if (!g || g.id !== 'stop' || g.phase !== 'writing') return;
  clearTimeout(g.timer);
  g.phase = 'contest';
  g.endsAt = Date.now() + 25000;
  broadcast(room);
  g.timer = setTimeout(() => stopScore(room), 25000);
}
function normalizeWord(w) {
  return String(w || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}
function stopScore(room) {
  const g = room.game;
  if (!g || g.id !== 'stop' || g.phase !== 'contest') return;
  clearTimeout(g.timer);
  const add = (pid, pts) => {
    g.scores.set(pid, (g.scores.get(pid) || 0) + pts);
    g.lastPoints[pid] = (g.lastPoints[pid] || 0) + pts;
  };
  g.categories.forEach((cat, i) => {
    const counts = {};
    for (const pid of g.playerIds) {
      const w = normalizeWord(g.answers.get(pid)?.[i]);
      if (w) counts[w] = (counts[w] || 0) + 1;
    }
    for (const pid of g.playerIds) {
      const raw = g.answers.get(pid)?.[i] || '';
      const w = normalizeWord(raw);
      const validLetter = w && w[0] === g.letter.toLowerCase() && w.length > 1;
      const contestVotes = [...g.contests.values()].filter((set) => set.has(`${pid}:${i}`)).length;
      const suspect = stopSuspect(cat, raw);
      const contestedOut = suspect
        ? contestVotes <= Math.floor((g.playerIds.length - 1) / 2)
        : contestVotes > Math.floor((g.playerIds.length - 1) / 2);
      if (!validLetter || contestedOut) continue;
      add(pid, counts[w] > 1 ? 5 : 10);
    }
  });
  if (g.stopperId) {
    const words = g.answers.get(g.stopperId) || [];
    const allValid = words.every((w) => {
      const n = normalizeWord(w);
      return n && n[0] === g.letter.toLowerCase() && n.length > 1;
    });
    if (allValid) add(g.stopperId, 5);
  }
  g.phase = 'reveal';
  g.endsAt = null;
  broadcast(room);
}
function startStop(room) {
  const players = [...room.players.values()].filter((p) => p.connected);
  if (players.length < 2) return false;
  clearTimeout(room.game?.timer);
  room.game = {
    id: 'stop', phase: 'writing', round: 1, totalRounds: 5,
    playerIds: players.map((p) => p.id),
    scores: new Map(players.map((p) => [p.id, 0])),
    letter: '', categories: [], answers: new Map(), contests: new Map(),
    stopperId: null, lastPoints: {}, timer: null, endsAt: null,
  };
  room.mode = 'game';
  stopRound(room);
  return true;
}
function startDevaneio(room) {
  const players = [...room.players.values()].filter((p) => p.connected);
  if (players.length < 3) return false;
  clearTimeout(room.game?.timer);
  const deck = shuffled(Array.from({ length: 72 }, (_, i) => i));
  room.game = {
    id: 'devaneio', phase: 'clue', round: 1,
    totalRounds: 99,
    playerIds: players.map((p) => p.id),
    hands: new Map(players.map((p) => [p.id, deck.splice(0, 6)])),
    deck, scores: new Map(players.map((p) => [p.id, 0])),
    storytellerId: null, clue: '', played: new Map(), votes: new Map(),
    table: [], lastPoints: {}, timer: null,
  };
  room.mode = 'game';
  devaneioRound(room);
  return true;
}
function devaneioReveal(room) {
  const g = room.game;
  if (!g || g.id !== 'devaneio') return;
  const correct = g.played.get(g.storytellerId);
  const voters = g.playerIds.filter((pid) => pid !== g.storytellerId);
  const hits = voters.filter((pid) => g.votes.get(pid) === correct).length;
  const add = (pid, pts) => {
    g.scores.set(pid, (g.scores.get(pid) || 0) + pts);
    g.lastPoints[pid] = (g.lastPoints[pid] || 0) + pts;
  };
  if (hits === 0 || hits === voters.length) {
    voters.forEach((pid) => add(pid, 2));
  } else {
    add(g.storytellerId, 3);
    voters.filter((pid) => g.votes.get(pid) === correct).forEach((pid) => add(pid, 3));
  }
  for (const [pid, card] of g.votes) {
    const owner = [...g.played.entries()].find(([, c]) => c === card)?.[0];
    if (owner && owner !== pid && owner !== g.storytellerId) add(owner, 1);
  }
  g.phase = 'reveal';
  broadcast(room);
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
  g.endsAt = Date.now() + g.timeLimit * 1000;
  broadcast(room);
  clearTimeout(g.timer);
  g.timer = setTimeout(() => quizReveal(room), g.timeLimit * 1000);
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
const QUIZ_CATEGORIES = [...new Set(QUIZ_BANK.map((q) => q[0]))];
function startQuiz(room) {
  const players = [...room.players.values()].filter((p) => p.connected);
  if (!players.length) return false;
  clearTimeout(room.game?.timer);
  const cfg = { time: 15, count: 10, difficulty: room.quizConfig?.difficulty || 'misturado', categories: room.quizConfig?.categories || [] };
  let pool = QUIZ_BANK.filter((q) =>
    (!cfg.categories.length || cfg.categories.includes(q[0]))
    && (cfg.difficulty === 'misturado' || q[4] === cfg.difficulty));
  if (!pool.length) pool = QUIZ_BANK.filter((q) => !cfg.categories.length || cfg.categories.includes(q[0]));
  if (!pool.length) pool = QUIZ_BANK;
  room.game = {
    id: 'quiz', phase: 'question', index: -1, timeLimit: cfg.time,
    questions: shuffled(pool).slice(0, cfg.count),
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

function roomState(room, playerId = null) {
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
    game: publicGame(room, playerId),
    quizConfig: room.quizConfig,
    quizCategories: QUIZ_CATEGORIES,
    stopCategories: STOP_ALL,
    stopChosen: room.stopChosen,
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
  wsSend(room.hostSocket, { type: 'room:state', state: roomState(room) });
  for (const player of room.players.values()) {
    wsSend(player.socket, { type: 'room:state', state: roomState(room, player.id) });
  }
  scheduleBots(room);
}

const BOT_CLUES = ['domingo de manhã', 'quase lá', 'segredo guardado', 'viagem longa',
  'casa da vovó', 'depois da chuva', 'sonho bom', 'longe daqui', 'festa surpresa', 'calma'];
function scheduleBots(room) {
  const g = room.game;
  if (!g || room.botTimer) return;
  const bots = [...room.players.values()].filter((p) => p.bot && p.connected);
  if (!bots.length) return;
  const acts = [];
  if (g.id === 'devaneio') {
    for (const bot of bots) {
      if (g.phase === 'clue' && bot.id === g.storytellerId) acts.push(() => {
        const hand = g.hands.get(bot.id) || [];
        if (!hand.length) return;
        const card = hand[Math.floor(Math.random() * hand.length)];
        g.hands.set(bot.id, hand.filter((c) => c !== card));
        g.played.set(bot.id, card);
        g.clue = BOT_CLUES[Math.floor(Math.random() * BOT_CLUES.length)];
        g.phase = 'decoy';
        broadcast(room);
      });
      if (g.phase === 'decoy' && bot.id !== g.storytellerId && !g.played.has(bot.id)) acts.push(() => {
        const hand = g.hands.get(bot.id) || [];
        if (!hand.length) return;
        const card = hand[Math.floor(Math.random() * hand.length)];
        g.hands.set(bot.id, hand.filter((c) => c !== card));
        g.played.set(bot.id, card);
        if (g.played.size >= g.playerIds.length) {
          g.table = shuffled([...g.played.values()]);
          g.phase = 'vote';
        }
        broadcast(room);
      });
      if (g.phase === 'vote' && bot.id !== g.storytellerId && !g.votes.has(bot.id)) acts.push(() => {
        const options = g.table.filter((c) => c !== g.played.get(bot.id));
        if (!options.length) return;
        g.votes.set(bot.id, options[Math.floor(Math.random() * options.length)]);
        if (g.votes.size >= g.playerIds.length - 1) devaneioReveal(room);
        else broadcast(room);
      });
    }
  }
  if (g.id === 'quiz' && g.phase === 'question') {
    for (const bot of bots) {
      if (!g.answers.has(bot.id)) acts.push(() => {
        if (g.phase !== 'question' || g.answers.has(bot.id)) return;
        const choice = Math.random() < 0.55 ? g.correctIndex : Math.floor(Math.random() * 4);
        g.answers.set(bot.id, choice);
        if (!g.scores.has(bot.id)) g.scores.set(bot.id, 0);
        if (choice === g.correctIndex) {
          const elapsed = Date.now() - g.startedAt;
          const points = 500 + Math.max(0, Math.round(500 * (1 - elapsed / (g.timeLimit * 1000))));
          g.scores.set(bot.id, g.scores.get(bot.id) + points);
          g.lastPoints[bot.id] = points;
        }
        const connected = [...room.players.values()].filter((p) => p.connected).length;
        if (g.answers.size >= connected) {
          clearTimeout(g.timer);
          g.timer = setTimeout(() => quizReveal(room), 600);
        }
        broadcast(room);
      });
    }
  }
  if (g.id === 'stop' && g.phase === 'writing') {
    for (const bot of bots) {
      if (!g.answers.has(bot.id)) acts.push(() => {
        if (g.phase !== 'writing' || g.answers.has(bot.id)) return;
        const words = g.categories.map(() => `${g.letter}${['bola', 'casa', 'doce', 'festa', 'gato', 'lua', 'mar', 'nuvem'][Math.floor(Math.random() * 8)]}`);
        g.answers.set(bot.id, words);
        broadcast(room);
        if (g.answers.size >= g.playerIds.length) stopReveal(room);
      });
    }
  }
  if (!acts.length) return;
  room.botTimer = setTimeout(() => {
    room.botTimer = null;
    acts.forEach((act, i) => setTimeout(() => { if (room.game === g) act(); }, i * 900));
  }, 1400);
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
    quizConfig: { time: 15, count: 10, difficulty: 'misturado', categories: [] },
    stopChosen: [...STOP_CLASSIC, 'FLV (fruta, legume ou verdura)', 'Comida', 'Profissão'],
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
      if (message.type === 'tv:add-bots') {
        const names = ['Robô Bibo', 'Robô Pipoca', 'Robô Soneca', 'Robô Maré', 'Robô Faísca'];
        let added = 0;
        for (const name of names) {
          if (added >= 3 || room.players.size >= 12) break;
          if ([...room.players.values()].some((p) => p.name === name)) continue;
          const index = room.players.size;
          const bot = {
            id: crypto.randomUUID(), token: `bot-${crypto.randomUUID()}`, name,
            color: COLORS[index % COLORS.length], symbol: SYMBOLS[index % SYMBOLS.length],
            avatar: AVATARS[index % AVATARS.length], ready: true, vote: null,
            testGame: 'kart', host: false, connected: true, latencyMs: null,
            input: { steer: 0, brake: false, item: false, turbo: false, seq: 0 },
            socket: null, disconnectedAt: null, bot: true,
          };
          room.players.set(bot.token, bot);
          added += 1;
        }
        broadcast(room);
      }
      if (message.type === 'tv:remove-bots') {
        for (const [token, player] of room.players) {
          if (player.bot) room.players.delete(token);
        }
        broadcast(room);
      }
      if (message.type === 'tv:select-game' && GAME_IDS.has(message.gameId)) {
        room.selectedGame = message.gameId;
        broadcast(room);
      }
      if (message.type === 'tv:set-mode' && ['lobby', 'input-test', 'kart-race'].includes(message.mode)) {
        room.mode = message.mode;
        if (message.mode === 'lobby') { clearTimeout(room.game?.timer); room.game = null; }
        broadcast(room);
      }
      if (message.type === 'tv:quiz-config') {
        const cfg = room.quizConfig;
        if (['misturado', 'facil', 'medio', 'dificil'].includes(message.difficulty)) cfg.difficulty = message.difficulty;
        if (Array.isArray(message.categories)) {
          cfg.categories = message.categories.filter((c) => QUIZ_CATEGORIES.includes(c)).slice(0, 20);
        }
        broadcast(room);
      }
      if (message.type === 'tv:start-game') {
        if (room.selectedGame === 'quiz') {
          room.mode = 'game';
          room.game = { id: 'quiz', phase: 'setup', index: -1, questions: [], options: [],
            correctIndex: null, current: null, answers: new Map(), scores: new Map(),
            lastPoints: {}, endsAt: null, timeLimit: 15, timer: null };
          broadcast(room);
        }
        else if (room.selectedGame === 'devaneio') startDevaneio(room);
        else if (room.selectedGame === 'stop') {
          room.mode = 'game';
          room.game = { id: 'stop', phase: 'setup', round: 1, totalRounds: 5,
            playerIds: [], scores: new Map(), letter: '', categories: [],
            answers: new Map(), contests: new Map(), stopperId: null,
            lastPoints: {}, timer: null, endsAt: null };
          broadcast(room);
        }
        else if (room.selectedGame === 'kart') { room.mode = 'kart-race'; broadcast(room); }
      }
      if (message.type === 'tv:stop-next') {
        const g = room.game;
        if (g?.id === 'stop' && g.phase === 'contest') stopScore(room);
        else if (g?.id === 'stop' && g.phase === 'reveal') {
          if (g.round >= g.totalRounds) { g.phase = 'finished'; broadcast(room); }
          else { g.round += 1; stopRound(room); }
        }
      }
      if (message.type === 'tv:devaneio-next') {
        const g = room.game;
        if (g?.id === 'devaneio' && g.phase === 'reveal') {
          const top = Math.max(...g.scores.values());
          if (top >= 30 || g.deck.length < g.playerIds.length) { g.phase = 'finished'; broadcast(room); }
          else { g.round += 1; devaneioRound(room); }
        }
      }
      if (message.type === 'tv:stop-config') {
        if (Array.isArray(message.categories)) {
          room.stopChosen = message.categories.filter((c) => STOP_ALL.includes(c)).slice(0, 10);
          broadcast(room);
        }
      }
      if (message.type === 'tv:stop-begin') {
        if (room.game?.id === 'stop' && room.game.phase === 'setup' && room.stopChosen.length >= 5) {
          startStop(room);
        }
      }
      if (message.type === 'tv:quiz-begin') {
        if (room.game?.id === 'quiz' && room.game.phase === 'setup') startQuiz(room);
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
          const points = 500 + Math.max(0, Math.round(500 * (1 - elapsed / (g.timeLimit * 1000))));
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

    if (message.type === 'player:devaneio-clue') {
      const g = room.game;
      const card = Number(message.card);
      if (g?.id === 'devaneio' && g.phase === 'clue' && player.id === g.storytellerId
        && g.hands.get(player.id)?.includes(card)) {
        g.hands.set(player.id, g.hands.get(player.id).filter((c) => c !== card));
        g.played.set(player.id, card);
        g.clue = String(message.clue || '').replace(/[<>]/g, '').trim().slice(0, 60) || '…';
        g.phase = 'decoy';
        broadcast(room);
      }
    }
    if (message.type === 'player:devaneio-play') {
      const g = room.game;
      const card = Number(message.card);
      if (g?.id === 'devaneio' && g.phase === 'decoy' && player.id !== g.storytellerId
        && g.playerIds.includes(player.id) && !g.played.has(player.id)
        && g.hands.get(player.id)?.includes(card)) {
        g.hands.set(player.id, g.hands.get(player.id).filter((c) => c !== card));
        g.played.set(player.id, card);
        if (g.played.size >= g.playerIds.length) {
          g.table = shuffled([...g.played.values()]);
          g.phase = 'vote';
        }
        broadcast(room);
      }
    }
    if (message.type === 'player:devaneio-vote') {
      const g = room.game;
      const card = Number(message.card);
      if (g?.id === 'devaneio' && g.phase === 'vote' && player.id !== g.storytellerId
        && g.playerIds.includes(player.id) && !g.votes.has(player.id)
        && g.table.includes(card) && g.played.get(player.id) !== card) {
        g.votes.set(player.id, card);
        if (g.votes.size >= g.playerIds.length - 1) devaneioReveal(room);
        else broadcast(room);
      }
    }

    if (message.type === 'player:stop-submit') {
      const g = room.game;
      if (g?.id === 'stop' && g.phase === 'writing' && g.playerIds.includes(player.id)
        && !g.answers.has(player.id)) {
        const words = Array.isArray(message.words)
          ? message.words.slice(0, g.categories.length).map((w) => String(w || '').replace(/[<>]/g, '').trim().slice(0, 24))
          : [];
        while (words.length < g.categories.length) words.push('');
        g.answers.set(player.id, words);
        if (message.stopped && words.every((w) => w.length > 1)) {
          g.stopperId = player.id;
          stopReveal(room);
          return;
        }
        broadcast(room);
        if (g.answers.size >= g.playerIds.length) stopReveal(room);
      }
    }
    if (message.type === 'player:stop-contest') {
      const g = room.game;
      const key = String(message.key || '');
      if (g?.id === 'stop' && g.phase === 'contest' && g.playerIds.includes(player.id)
        && !key.startsWith(`${player.id}:`)) {
        if (!g.contests.has(player.id)) g.contests.set(player.id, new Set());
        const set = g.contests.get(player.id);
        if (set.has(key)) set.delete(key); else set.add(key);
        broadcast(room);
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
