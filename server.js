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
  return false; // validação humana: só a letra inicial é automática
  if (!PT_WORDS.size) return false;
  if (STOP_PROPER.some((c) => category.startsWith(c))) return false;
  const first = normalizeWord(word).split(/\s+/)[0];
  return first.length > 1 && !PT_WORDS.has(first) && !STOP_EXTRA_WORDS.has(first);
}

const PORT = Number(process.env.PORT || 3000);
const PUBLIC_DIR = path.join(__dirname, 'public');
const GAMES = [
  { id: 'quiz', name: 'Quiz Geral' },
  { id: 'stop', name: 'Stop Relâmpago' },
  { id: 'desenha', name: 'Desenha Aí' },
  { id: 'impostor', name: 'Impostor' },
  { id: 'cartas', name: 'Cartas Coloridas' },
  { id: 'velha', name: 'Jogo da Velha' },
  { id: 'devaneio', name: 'Devaneio' },
  { id: 'telefone', name: 'Telefone Desenhado' },
  { id: 'decrypto', name: 'Decrypto' },
  { id: 'kart', name: 'Kart do Sofá' },
  { id: 'arena', name: 'Arena Explosiva' },
  { id: 'golfe', name: 'Mini Golfe' },
  { id: 'boliche', name: 'Boliche do Sofá' },
];
const SIMPLE_GAMES = ['quiz', 'stop', 'desenha', 'impostor', 'cartas', 'velha', 'devaneio', 'telefone', 'decrypto'];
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
  ['Geografia','Qual é a capital da Argentina?','Buenos Aires',['Córdoba','Rosário','Mendoza'],'facil'],
  ['Geografia','Qual oceano banha a costa do Brasil?','Atlântico',['Pacífico','Índico','Ártico'],'facil'],
  ['Geografia','Qual é o menor país do mundo?','Vaticano',['Mônaco','Malta','Andorra'],'medio'],
  ['Geografia','Em qual continente fica o Egito?','África',['Ásia','Europa','Oceania'],'medio'],
  ['Geografia','Qual montanha é a mais alta do mundo?','Everest',['K2','Aconcágua','Mont Blanc'],'facil'],
  ['Ciência','Qual força mantém a gente no chão?','Gravidade',['Magnetismo','Atrito','Inércia'],'facil'],
  ['Ciência','Quantos lados tem um hexágono?','6',['5','7','8'],'facil'],
  ['Ciência','Qual é o símbolo químico da água?','H2O',['CO2','O2','NaCl'],'facil'],
  ['Ciência','Qual planeta tem anéis bem visíveis?','Saturno',['Marte','Vênus','Mercúrio'],'medio'],
  ['Ciência','A que temperatura a água ferve ao nível do mar?','100 °C',['90 °C','80 °C','120 °C'],'facil'],
  ['Animais','Qual animal é conhecido como melhor amigo do homem?','Cachorro',['Gato','Cavalo','Papagaio'],'facil'],
  ['Animais','Quantas patas tem uma aranha?','8',['6','10','12'],'facil'],
  ['Animais','Qual é o maior peixe do mundo?','Tubarão-baleia',['Tubarão-branco','Atum','Bacalhau'],'medio'],
  ['Animais','Como se chama a fêmea do cavalo?','Égua',['Vaca','Ovelha','Cabra'],'medio'],
  ['Animais','Qual animal dorme de cabeça para baixo?','Morcego',['Coruja','Preguiça','Coala'],'medio'],
  ['Brasil','Qual é a capital do Brasil?','Brasília',['São Paulo','Rio de Janeiro','Salvador'],'facil'],
  ['Brasil','Qual é o maior estado do Nordeste em área?','Bahia',['Maranhão','Piauí','Ceará'],'dificil'],
  ['Brasil','Em qual cidade fica o Cristo Redentor?','Rio de Janeiro',['São Paulo','Belo Horizonte','Fortaleza'],'facil'],
  ['Brasil','Qual ritmo é símbolo do carnaval carioca?','Samba',['Forró','Frevo','Axé'],'facil'],
  ['Brasil','Qual é a moeda do Brasil?','Real',['Peso','Dólar','Euro'],'facil'],
  ['Cinema','Qual filme tem um peixe-palhaço procurando o filho?','Procurando Nemo',['Procurando Dory','Shark Tale','A Pequena Sereia'],'facil'],
  ['Cinema','Quem é o bruxo protagonista de Hogwarts?','Harry Potter',['Percy Jackson','Frodo','Eragon'],'facil'],
  ['Cinema','Qual herói usa um escudo com uma estrela?','Capitão América',['Homem de Ferro','Thor','Hulk'],'medio'],
  ['Cinema','Em qual filme um navio bate num iceberg?','Titanic',['Avatar','King Kong','Jurassic Park'],'facil'],
  ['Esporte','Quantos minutos dura um jogo de futebol?','90',['60','80','100'],'facil'],
  ['Esporte','Em qual esporte se usa uma raquete e uma bolinha amarela?','Tênis',['Golfe','Beisebol','Hóquei'],'facil'],
  ['Esporte','Qual país é conhecido pelo sumô?','Japão',['China','Mongólia','Coreia'],'medio'],
  ['Esporte','Quantas medalhas de ouro o Brasil ganhou no futebol olímpico masculino até 2024?','2',['0','1','3'],'dificil'],
  ['Música','Qual instrumento de sopro é símbolo do jazz?','Saxofone',['Flauta','Clarinete','Trompa'],'medio'],
  ['Música','Quantas notas tem uma oitava?','8',['7','10','12'],'medio'],
  ['Música','Qual cantor é conhecido como Rei do Rock?','Elvis Presley',['Chuck Berry','Buddy Holly','Little Richard'],'medio'],
  ['Comida','Qual é o prato típico brasileiro com feijão preto?','Feijoada',['Moqueca','Acarajé','Vatapá'],'facil'],
  ['Comida','De qual animal vem o queijo de búfala?','Búfala',['Vaca','Cabra','Ovelha'],'facil'],
  ['Comida','Qual tempero deixa a comida apimentada?','Pimenta',['Canela','Noz-moscada','Cravo'],'facil'],
  ['História','Quem foi o primeiro presidente do Brasil?','Deodoro da Fonseca',['Getúlio Vargas','Floriano Peixoto','Prudente de Morais'],'dificil'],
  ['História','Qual império construiu o Coliseu?','Romano',['Grego','Egípcio','Persa'],'medio'],
  ['História','Em que século foi a Segunda Guerra Mundial?','Século XX',['Século XIX','Século XXI','Século XVIII'],'medio'],
  ['Tecnologia','Qual empresa criou o iPhone?','Apple',['Samsung','Google','Microsoft'],'facil'],
  ['Tecnologia','O que usamos para clicar e mover o cursor?','Mouse',['Teclado','Monitor','Impressora'],'facil'],
  ['Tecnologia','Qual rede social é famosa por vídeos curtos verticais?','TikTok',['LinkedIn','Pinterest','Reddit'],'medio'],
  ['Corpo humano','Quantos dedos tem uma mão?','5',['4','6','10'],'facil'],
  ['Corpo humano','Qual órgão bombeia o sangue?','Coração',['Fígado','Rim','Estômago'],'facil'],
  ['Corpo humano','Qual sentido usamos para ouvir?','Audição',['Visão','Olfato','Paladar'],'facil'],
  ['Natureza','Qual estação vem depois do verão?','Outono',['Inverno','Primavera','Monção'],'facil'],
  ['Natureza','Qual é a maior floresta tropical do mundo?','Amazônia',['Congo','Taiga','Mata Atlântica'],'medio'],
  ['Natureza','O que a lagarta vira?','Borboleta',['Abelha','Joaninha','Grilo'],'facil'],
  ['Espaço','Qual planeta é o mais próximo do Sol?','Mercúrio',['Vênus','Terra','Marte'],'medio'],
  ['Espaço','Como se chama o caminho da Terra ao redor do Sol?','Órbita',['Eixo','Eclipse','Galáxia'],'medio'],
  ['Espaço','Qual é o nome da nossa galáxia?','Via Láctea',['Andrômeda','Triângulo','Sombrero'],'medio'],
  ['Literatura','Quem escreveu o Sítio do Picapau Amarelo?','Monteiro Lobato',['Ziraldo','Mauricio de Sousa','Ana Maria Machado'],'medio'],
  ['Literatura','Qual personagem usa um chapéu e caça o Pica-Pau?','Zeca Urubu',['Leôncio','Meany','Andy Panda'],'dificil'],
  ['Matemática','Quanto é 7 × 8?','56',['54','63','48'],'facil'],
  ['Matemática','Qual número vem depois do 99?','100',['101','90','109'],'facil'],
  ['Matemática','Quanto é metade de 50?','25',['20','30','15'],'facil'],
  ['Curiosidades','Quantas cores tem o arco-íris?','7',['5','6','8'],'medio'],
  ['Curiosidades','Qual animal é o símbolo da paz?','Pomba',['Águia','Leão','Coruja'],'facil'],
  ['Curiosidades','Quantos meses têm 31 dias?','7',['5','6','8'],'dificil'],
  ['Games','Qual jogo tem um personagem que come bolinhas num labirinto?','Pac-Man',['Tetris','Space Invaders','Frogger'],'facil'],
  ['Games','Em qual jogo caem peças para formar linhas?','Tetris',['Snake','Arkanoid','Bomberman'],'facil'],
  ['Games','Qual console é da Nintendo e vira portátil?','Switch',['PlayStation','Xbox','Steam Deck'],'medio'],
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
      lastPoints: g.lastPoints, wordPoints: g.wordPoints || {},
      readyCount: g.ready ? g.ready.size : 0,
      myReady: playerId && g.ready ? g.ready.has(playerId) : false,
    };
  }
  if (g.id === 'telefone') {
    const myChain = playerId ? telefoneChainFor(g, playerId) : null;
    const last = myChain ? myChain.entries[myChain.entries.length - 1] : null;
    return {
      id: 'telefone', phase: g.phase, step: g.step, totalSteps: g.totalSteps,
      submittedCount: g.submitted.size, playerCount: g.playerIds.length,
      myTask: g.phase === 'playing' && playerId && !g.submitted.has(playerId)
        ? (last?.type === 'drawing' ? 'describe' : 'draw') : null,
      myPrompt: g.phase === 'playing' && last?.type !== 'drawing' ? (last?.text || null) : null,
      myDrawing: g.phase === 'playing' && last?.type === 'drawing' ? last.strokes : null,
      done: playerId ? g.submitted.has(playerId) : false,
      chains: g.phase === 'reveal' || g.phase === 'finished'
        ? g.chains.map((c) => ({ ownerId: c.ownerId, entries: c.entries.slice(0, g.revealStep + 1) }))
        : [],
      revealChain: g.revealChain, revealStep: g.revealStep,
      scores: [...g.scores.entries()].map(([pid, score]) => ({ playerId: pid, score })),
      lastPoints: g.lastPoints,
    };
  }
  if (g.id === 'decrypto') {
    const team = playerId ? decryptoTeamOf(g, playerId) : null;
    return {
      id: 'decrypto', phase: g.phase, round: g.round, teams: g.teams,
      codifiers: g.codifiers, tokens: g.tokens, winner: g.winner,
      clues: g.clues, history: g.history,
      myTeam: team,
      myWords: team === null ? null : g.teamWords[team],
      myCode: team !== null && g.codifiers[team] === playerId && g.phase === 'clues' ? g.codes[team] : null,
      isCodifier: team !== null && g.codifiers[team] === playerId,
      codes: g.phase === 'reveal' || g.phase === 'finished' ? g.codes : null,
      intercept: g.phase === 'reveal' || g.phase === 'finished' ? g.intercept : null,
      own: g.phase === 'reveal' || g.phase === 'finished' ? g.own : null,
      doneClues: g.clues.map(Boolean), doneIntercept: g.intercept.map(Boolean), doneOwn: g.own.map(Boolean),
      scores: [...g.scores.entries()].map(([pid, score]) => ({ playerId: pid, score })),
      lastPoints: g.lastPoints,
    };
  }
  if (g.id === 'ludo') {
    return {
      id: 'ludo', phase: g.phase, playerIds: g.playerIds,
      pawns: Object.fromEntries(g.pawns), turnId: g.playerIds[g.turnIndex],
      dice: g.dice, movable: g.movable, winnerId: g.winnerId,
      lastAction: g.lastAction,
      scores: [...g.scores.entries()].map(([pid, score]) => ({ playerId: pid, score })),
      lastPoints: g.lastPoints,
    };
  }
  if (g.id === 'cartas') {
    return {
      id: 'cartas', phase: g.phase, playerIds: g.playerIds,
      hand: playerId ? (g.hands.get(playerId) || []) : [],
      handCounts: Object.fromEntries([...g.hands.entries()].map(([pid, hand]) => [pid, hand.length])),
      top: g.discard[g.discard.length - 1], currentColor: g.currentColor,
      turnId: g.playerIds[g.turnIndex], direction: g.direction,
      deckCount: g.deck.length, winnerId: g.winnerId, lastAction: g.lastAction,
      drewThisTurn: Boolean(g.drewThisTurn),
      turnEndsInMs: g.turnEndsAt ? Math.max(0, g.turnEndsAt - Date.now()) : null,
      scores: [...g.scores.entries()].map(([pid, score]) => ({ playerId: pid, score })),
      lastPoints: g.lastPoints,
    };
  }
  if (g.id === 'velha') {
    return {
      id: 'velha', phase: g.phase, round: g.round, board: g.board, turnId: g.turnId,
      playerIds: g.playerIds, queue: g.queue || [], winnerId: g.winnerId, winLine: g.winLine,
      scores: [...g.scores.entries()].map(([pid, score]) => ({ playerId: pid, score })),
      lastPoints: g.lastPoints,
    };
  }
  if (g.id === 'impostor') {
    const showWord = g.phase === 'reveal' || g.phase === 'finished';
    return {
      id: 'impostor', phase: g.phase, round: g.round, totalRounds: g.totalRounds,
      category: g.category,
      word: showWord || (playerId && playerId !== g.impostorId) ? g.word : null,
      isImpostor: playerId ? playerId === g.impostorId : false,
      impostorId: showWord || g.phase === 'guess' ? g.impostorId : null,
      clues: Object.fromEntries([...g.clues.entries()].map(([pid, list]) => [pid, list.join(' · ')])),
      clueCount: [...g.clues.values()].filter((list) => list.length >= (g.clueRound || 1)).length,
      clueRound: g.clueRound || 1,
      votes: g.phase === 'reveal' || g.phase === 'guess' || g.phase === 'finished'
        ? Object.fromEntries(g.votes) : {},
      voteCount: g.votes.size, playerCount: g.playerIds.length,
      myClue: playerId && (g.clues.get(playerId) || []).length >= (g.clueRound || 1) ? g.clues.get(playerId).at(-1) : null,
      myVote: playerId ? (g.votes.get(playerId) || null) : null,
      accusedId: g.accusedId, caught: g.caught,
      scores: [...g.scores.entries()].map(([pid, score]) => ({ playerId: pid, score }))
        .sort((a, b) => b.score - a.score),
      lastPoints: g.lastPoints,
    };
  }
  if (g.id === 'desenha') {
    const isDrawer = playerId === g.drawerId;
    const hint = g.word ? [...g.word].map((ch, i) =>
      (ch === '-' || ch === ' ' ? ch : (Date.now() - g.startedAt > 30000 && i === 0 ? ch : '_'))).join(' ') : '';
    return {
      id: 'desenha', phase: g.phase, round: g.round, totalRounds: g.totalRounds,
      drawerId: g.drawerId,
      choices: isDrawer && g.phase === 'choose' ? g.choices : [],
      word: isDrawer || g.phase === 'reveal' || g.phase === 'finished' ? g.word : null,
      hint, guessed: [...g.guessed], guesses: g.guesses.slice(-8),
      endsAt: g.endsAt, endsInMs: g.endsAt ? Math.max(0, g.endsAt - Date.now()) : null,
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
      myCards: playerId ? (g.played.get(playerId) || []) : [],
      myCard: playerId ? ((g.played.get(playerId) || [])[0] ?? null) : null,
      myVote: playerId ? (g.votes.get(playerId) ?? null) : null,
      table: g.phase === 'vote' || g.phase === 'reveal' ? g.table : [],
      playedCount: g.played.size, voteCount: g.votes.size,
      playerCount: g.playerIds.length,
      correctCard: g.phase === 'reveal' ? (g.played.get(g.storytellerId) || [])[0] : null,
      owners: g.phase === 'reveal' ? Object.fromEntries([...g.played.entries()].flatMap(([pid, cards]) => cards.map((card) => [card, pid]))) : {},
      votes: g.phase === 'reveal' ? Object.fromEntries(g.votes) : {},
      scores: [...g.scores.entries()].map(([pid, score]) => ({ playerId: pid, score }))
        .sort((a, b) => b.score - a.score),
      lastPoints: g.lastPoints,
    };
  }
  return { id: g.id, phase: g.phase };
}
function devaneioDecoysNeeded(g) { return g.playerIds.length === 3 ? 2 : 1; }
function devaneioTableReady(g) {
  return g.playerIds.every((pid) => pid === g.storytellerId
    ? (g.played.get(pid) || []).length >= 1
    : (g.played.get(pid) || []).length >= devaneioDecoysNeeded(g));
}
function devaneioDraw(room) {
  const g = room.game;
  for (const pid of g.playerIds) {
    const hand = g.hands.get(pid);
    while (hand.length < (g.playerIds.length === 3 ? 7 : 6) && g.deck.length) hand.push(g.deck.pop());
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
  g.endsAt = null;
  g.ready = new Set();
  broadcast(room);
}
function normalizeWord(w) {
  return String(w || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}
function stopScore(room) {
  const g = room.game;
  if (!g || g.id !== 'stop' || g.phase !== 'contest') return;
  clearTimeout(g.timer);
  g.wordPoints = {};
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
      g.wordPoints[pid] = g.wordPoints[pid] || [];
      if (!validLetter || contestedOut) { g.wordPoints[pid][i] = 0; continue; }
      g.wordPoints[pid][i] = counts[w] > 1 ? 5 : 10;
      add(pid, g.wordPoints[pid][i]);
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
const DRAW_WORDS = ['gato','cachorro','peixe','pássaro','cavalo','elefante','borboleta','tartaruga','cobra','aranha',
'casa','carro','avião','barco','trem','bicicleta','ônibus','foguete','castelo','ponte',
'sol','lua','estrela','nuvem','chuva','arco-íris','árvore','flor','montanha','praia',
'banana','maçã','pizza','sorvete','bolo','ovo','queijo','cenoura','morango','abacaxi',
'bola','violão','piano','tambor','livro','óculos','chapéu','sapato','guarda-chuva','relógio',
'robô','fantasma','pirata','palhaço','super-herói','dinossauro','sereia','dragão','unicórnio','zumbi',
'telefone','computador','televisão','geladeira','cadeira','mesa','cama','porta','janela','escada',
'futebol','natação','skate','patins','pipa','balão','dado','xadrez','boliche','tênis'];
function desenhaRound(room) {
  const g = room.game;
  g.drawerId = g.playerIds[(g.round - 1) % g.playerIds.length];
  g.choices = shuffled(DRAW_WORDS).slice(0, 3);
  g.word = null;
  g.guessed = new Set();
  g.guesses = [];
  g.lastPoints = {};
  g.phase = 'choose';
  g.endsAt = null;
  broadcast(room);
}
function desenhaReveal(room) {
  const g = room.game;
  if (!g || g.id !== 'desenha' || g.phase !== 'drawing') return;
  clearTimeout(g.timer);
  g.phase = 'reveal';
  g.endsAt = null;
  broadcast(room);
}
const IMPOSTOR_WORDS = [
  ['Animal', 'elefante'], ['Animal', 'pinguim'], ['Animal', 'jacaré'], ['Animal', 'borboleta'],
  ['Comida', 'pizza'], ['Comida', 'feijoada'], ['Comida', 'sorvete'], ['Comida', 'pipoca'],
  ['Lugar', 'praia'], ['Lugar', 'escola'], ['Lugar', 'cinema'], ['Lugar', 'fazenda'],
  ['Objeto', 'guarda-chuva'], ['Objeto', 'violão'], ['Objeto', 'geladeira'], ['Objeto', 'bicicleta'],
  ['Profissão', 'bombeiro'], ['Profissão', 'dentista'], ['Profissão', 'piloto'], ['Profissão', 'professor'],
  ['Natureza', 'vulcão'], ['Natureza', 'cachoeira'], ['Natureza', 'deserto'], ['Natureza', 'floresta'],
  ['Transporte', 'avião'], ['Transporte', 'submarino'], ['Transporte', 'trem'], ['Transporte', 'helicóptero'],
  ['Esporte', 'futebol'], ['Esporte', 'natação'], ['Esporte', 'skate'], ['Esporte', 'boxe'],
];
function impostorRound(room) {
  const g = room.game;
  const [category, word] = IMPOSTOR_WORDS[Math.floor(Math.random() * IMPOSTOR_WORDS.length)];
  g.category = category;
  g.word = word;
  if (!g.impostorBag || !g.impostorBag.length) {
    g.impostorBag = [...g.playerIds].sort(() => Math.random() - 0.5);
  }
  g.impostorId = g.impostorBag.pop();
  g.clues = new Map(g.playerIds.map((pid) => [pid, []]));
  g.clueRound = 1;
  g.votes = new Map();
  g.lastPoints = {};
  g.phase = 'clue';
  broadcast(room);
}
function impostorReveal(room) {
  const g = room.game;
  if (!g || g.id !== 'impostor' || g.phase !== 'vote') return;
  const counts = {};
  for (const target of g.votes.values()) counts[target] = (counts[target] || 0) + 1;
  const max = Math.max(0, ...Object.values(counts));
  const accused = Object.keys(counts).filter((pid) => counts[pid] === max);
  g.accusedId = accused.length === 1 ? accused[0] : null;
  g.caught = g.accusedId === g.impostorId;
  if (g.caught) {
    for (const [pid, target] of g.votes) {
      if (target === g.impostorId) {
        g.scores.set(pid, (g.scores.get(pid) || 0) + 2);
        g.lastPoints[pid] = 2;
      }
    }
    g.phase = 'guess';
  } else {
    g.scores.set(g.impostorId, (g.scores.get(g.impostorId) || 0) + 3);
    g.lastPoints[g.impostorId] = 3;
    g.phase = 'reveal';
  }
  broadcast(room);
}
const VELHA_LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
function velhaWinner(board) {
  for (const line of VELHA_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[b] === board[c]) return { mark: board[a], line };
  }
  return board.every(Boolean) ? { mark: 'draw', line: [] } : null;
}
const CARD_COLORS = ['vermelho', 'azul', 'amarelo', 'verde'];
function buildCardDeck() {
  const deck = [];
  for (const color of CARD_COLORS) {
    deck.push({ color, value: '0' });
    for (let n = 1; n <= 9; n += 1) {
      deck.push({ color, value: String(n) }, { color, value: String(n) });
    }
    for (const action of ['pular', 'inverter', '+2']) {
      deck.push({ color, value: action }, { color, value: action });
    }
  }
  for (let i = 0; i < 4; i += 1) deck.push({ color: 'preto', value: 'curinga' }, { color: 'preto', value: '+4' });
  return shuffled(deck);
}
function cartasAdvance(g, steps = 1) {
  const n = g.playerIds.length;
  g.turnIndex = ((g.turnIndex + g.direction * steps) % n + n) % n;
}
function cartasDraw(room, playerId, count) {
  const g = room.game;
  for (let i = 0; i < count; i += 1) {
    if (!g.deck.length) {
      const top = g.discard.pop();
      g.deck = shuffled(g.discard);
      g.discard = [top];
    }
    if (g.deck.length) g.hands.get(playerId).push(g.deck.pop());
  }
}
const LUDO_STARTS = [0, 13, 26, 39];
const LUDO_SAFE = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
function ludoGlobal(playerIndex, pos) {
  if (pos < 0 || pos > 50) return null;
  return (LUDO_STARTS[playerIndex] + pos) % 52;
}
const TELEFONE_PROMPTS = ['um gato de óculos de sol', 'um robô tomando café', 'uma casa em cima de uma árvore',
'um peixe andando de bicicleta', 'um dinossauro no dentista', 'uma pizza com asas', 'um fantasma com medo do escuro',
'um pinguim na praia', 'uma girafa de cachecol', 'um astronauta plantando flores', 'um cachorro dirigindo um ônibus',
'uma tartaruga correndo uma maratona', 'um castelo feito de sorvete', 'um polvo tocando bateria',
'uma abelha gigante abraçando uma flor', 'um pirata procurando o controle remoto'];
function startTelefone(room) {
  const players = [...room.players.values()].filter((p) => p.connected);
  if (players.length < 3) return false;
  clearTimeout(room.game?.timer);
  const prompts = shuffled(TELEFONE_PROMPTS);
  room.game = {
    id: 'telefone', phase: 'playing', round: 1,
    playerIds: players.map((p) => p.id),
    step: 0, totalSteps: players.length % 2 === 0 ? players.length : players.length - 1,
    chains: players.map((p, i) => ({
      ownerId: p.id,
      entries: [{ type: 'prompt', authorId: null, text: prompts[i % prompts.length] }],
    })),
    submitted: new Set(), revealChain: 0, revealStep: 0,
    scores: new Map(players.map((p) => [p.id, 0])), lastPoints: {},
    timer: null, endsAt: null,
  };
  room.mode = 'game';
  broadcast(room);
  return true;
}
function telefoneChainFor(g, playerId) {
  const idx = g.playerIds.indexOf(playerId);
  if (idx < 0) return null;
  return g.chains[(idx - g.step + g.playerIds.length) % g.playerIds.length];
}
function telefoneSubmit(room, playerId, entry) {
  const g = room.game;
  if (!g || g.id !== 'telefone' || g.phase !== 'playing' || g.submitted.has(playerId)) return;
  const chain = telefoneChainFor(g, playerId);
  if (!chain) return;
  chain.entries.push({ ...entry, authorId: playerId });
  g.submitted.add(playerId);
  if (g.submitted.size >= g.playerIds.length) {
    g.step += 1;
    g.submitted = new Set();
    if (g.step >= g.totalSteps) {
      g.phase = 'reveal';
      g.revealChain = 0;
      g.revealStep = 0;
    }
  }
  broadcast(room);
}
const DECRYPTO_WORDS = ['praia','relógio','cachorro','montanha','ponte','espelho','jardim','trem','lua','fogo',
'rio','castelo','chave','nuvem','ouro','vento','livro','ilha','estrela','neve','mar','floresta','torre','navio',
'sol','pedra','cristal','asas','coroa','farol','deserto','gelo','vulcão','campo','cidade','porto','trilha','sino',
'avião','barco','bicicleta','boneca','borboleta','botão','brinquedo','cabelo','cachoeira','cadeira','café','caixa',
'calendário','cama','camisa','caneta','capela','carro','carta','casa','cavalo','cenoura','céu','chapéu','chave',
'chocolate','chuva','cinema','circo','cobra','colher','computador','coração','coruja','cozinha','cravo','criança',
'cruz','cubo','dado','dedo','dente','desenho','diamante','dinossauro','dragão','elefante','escada','escola','espada',
'espelho','esporte','estrela','fábrica','fada','fantasma','farmácia','feira','festa','flor','fogão','foguete',
'folha','formiga','foto','fruta','futebol','galinha','garrafa','gato','geladeira','girafa','guitarra','hospital',
'hotel','igreja','ilha','inverno','janela','jardim','jornal','lago','lâmpada','laranja','leão','leite','livro',
'lobo','loja','lua','luva','maçã','madeira','magia','mala','mapa','mar','medalha','mel','mercado','mesa','moeda',
'montanha','morango','moto','museu','música','nave','neve','noite','nuvem','óculos','olho','onda','ônibus','ouro',
'ovo','palácio','palhaço','pão','papel','parque','pássaro','pato','pedra','peixe','pente','perfume','perna','piano',
'pipoca','pirata','piscina','pizza','planeta','planta','ponte','porta','praia','presente','príncipe','quadro',
'queijo','quintal','raio','rainha','rato','rede','relógio','remédio','rio','robô','roda','rosa','roupa','sapato',
'segredo','sereia','serpente','sino','sofá','sombra','sorvete','telefone','televisão','tempestade','tesoura',
'tigre','tijolo','toalha','tomate','torre','trem','trigo','tubarão','túnel','unha','universo','uva','vaca','vela',
'vento','verão','vidro','violão','vulcão','xícara','zebra','zoológico'];
function decryptoCode() {
  const nums = shuffled([1, 2, 3, 4]);
  return nums.slice(0, 3);
}
function startDecrypto(room) {
  const players = [...room.players.values()].filter((p) => p.connected);
  if (players.length < 4) return false;
  clearTimeout(room.game?.timer);
  const words = shuffled(DECRYPTO_WORDS);
  const teams = [[], []];
  players.forEach((p, i) => teams[i % 2].push(p.id));
  room.game = {
    id: 'decrypto', phase: 'clues', round: 1,
    teams, teamWords: [words.slice(0, 4), words.slice(4, 8)],
    codifiers: [teams[0][0], teams[1][0]],
    codes: [decryptoCode(), decryptoCode()],
    clues: [null, null], intercept: [null, null], own: [null, null],
    tokens: [{ intercept: 0, error: 0 }, { intercept: 0, error: 0 }],
    history: [], winner: null, lastPoints: {},
    scores: new Map(players.map((p) => [p.id, 0])),
    playerIds: players.map((p) => p.id), timer: null, endsAt: null,
  };
  room.mode = 'game';
  broadcast(room);
  return true;
}
function decryptoTeamOf(g, playerId) {
  return g.teams[0].includes(playerId) ? 0 : g.teams[1].includes(playerId) ? 1 : null;
}
function decryptoAdvance(room) {
  const g = room.game;
  if (g.phase === 'clues' && g.clues[0] && g.clues[1]) {
    g.phase = g.round === 1 ? 'own' : 'intercept';
  }
  else if (g.phase === 'intercept' && g.intercept[0] && g.intercept[1]) g.phase = 'own';
  else if (g.phase === 'own' && g.own[0] && g.own[1]) {
    for (let t = 0; t < 2; t += 1) {
      const enemy = 1 - t;
      if (g.round > 1 && JSON.stringify(g.intercept[enemy]) === JSON.stringify(g.codes[t])) {
        g.tokens[enemy].intercept += 1;
      }
      if (JSON.stringify(g.own[t]) !== JSON.stringify(g.codes[t])) g.tokens[t].error += 1;
      g.history.push({ round: g.round, team: t, clues: g.clues[t], code: g.codes[t] });
    }
    g.phase = 'reveal';
    const ended = g.tokens.some((t) => t.intercept >= 2 || t.error >= 2) || g.round >= 8;
    if (ended) {
      const points = g.tokens.map((t) => t.intercept - t.error);
      const clearWin = [0, 1].find((t) => g.tokens[t].intercept >= 2 && g.tokens[t].error < 2
        && g.tokens[1 - t].intercept < 2 && g.tokens[1 - t].error < 2);
      const clearLose = [0, 1].find((t) => g.tokens[t].error >= 2 && g.tokens[t].intercept < 2
        && g.tokens[1 - t].intercept < 2 && g.tokens[1 - t].error < 2);
      if (clearWin !== undefined) g.winner = clearWin;
      else if (clearLose !== undefined) g.winner = 1 - clearLose;
      else g.winner = points[0] === points[1] ? -1 : (points[0] > points[1] ? 0 : 1);
      g.phase = 'finished';
    }
  }
  broadcast(room);
}
function startLudo(room) {
  const players = [...room.players.values()].filter((p) => p.connected);
  if (players.length < 2) return false;
  clearTimeout(room.game?.timer);
  const chosen = players.slice(0, 4);
  room.game = {
    id: 'ludo', phase: 'roll', round: 1,
    playerIds: chosen.map((p) => p.id),
    pawns: new Map(chosen.map((p) => [p.id, [-1, -1, -1, -1]])),
    turnIndex: 0, dice: null, movable: [], winnerId: null,
    lastAction: '', scores: new Map(chosen.map((p) => [p.id, 0])),
    lastPoints: {}, timer: null, endsAt: null,
  };
  room.mode = 'game';
  broadcast(room);
  return true;
}
function ludoRoll(room, playerId) {
  const g = room.game;
  if (!g || g.id !== 'ludo' || g.phase !== 'roll') return;
  if (g.playerIds[g.turnIndex] !== playerId) return;
  g.dice = 1 + Math.floor(Math.random() * 6);
  const pawns = g.pawns.get(playerId);
  g.movable = pawns.map((pos, i) => {
    if (pos === 57) return null;
    if (pos === -1) return g.dice === 6 ? i : null;
    return pos + g.dice <= 57 ? i : null;
  }).filter((v) => v !== null);
  const name = [...room.players.values()].find((p) => p.id === playerId)?.name || 'Jogador';
  g.lastAction = `${name} tirou ${g.dice}`;
  if (!g.movable.length) {
    g.lastAction += ' — sem movimento';
    g.turnIndex = (g.turnIndex + 1) % g.playerIds.length;
    g.phase = 'roll';
  } else g.phase = 'move';
  broadcast(room);
}
function ludoMove(room, playerId, pawnIndex) {
  const g = room.game;
  if (!g || g.id !== 'ludo' || g.phase !== 'move') return;
  if (g.playerIds[g.turnIndex] !== playerId || !g.movable.includes(pawnIndex)) return;
  const playerIndex = g.playerIds.indexOf(playerId);
  const pawns = g.pawns.get(playerId);
  pawns[pawnIndex] = pawns[pawnIndex] === -1 ? 0 : pawns[pawnIndex] + g.dice;
  const name = [...room.players.values()].find((p) => p.id === playerId)?.name || 'Jogador';
  let captured = false;
  const global = ludoGlobal(playerIndex, pawns[pawnIndex]);
  if (global !== null && !LUDO_SAFE.has(global)) {
    g.playerIds.forEach((pid, idx) => {
      if (pid === playerId) return;
      const theirs = g.pawns.get(pid);
      theirs.forEach((pos, i) => {
        if (ludoGlobal(idx, pos) === global) { theirs[i] = -1; captured = true; }
      });
    });
  }
  g.lastAction = `${name} andou ${g.dice}${captured ? ' e capturou! 💥' : ''}${pawns[pawnIndex] === 57 ? ' — peão em casa! 🏠' : ''}`;
  if (pawns.every((pos) => pos === 57)) {
    g.phase = 'finished';
    g.winnerId = playerId;
    broadcast(room);
    return;
  }
  if (g.dice !== 6 && !captured && pawns[pawnIndex] !== 57) {
    g.turnIndex = (g.turnIndex + 1) % g.playerIds.length;
  } else g.lastAction += ' — joga de novo';
  g.dice = null;
  g.movable = [];
  g.phase = 'roll';
  broadcast(room);
}
function startCartas(room) {
  const players = [...room.players.values()].filter((p) => p.connected);
  if (players.length < 2) return false;
  clearTimeout(room.game?.timer);
  const deck = buildCardDeck();
  const hands = new Map(players.map((p) => [p.id, deck.splice(0, 7)]));
  let first = deck.pop();
  while (first.value === '+4') { deck.unshift(first); first = deck.pop(); }
  room.game = {
    id: 'cartas', phase: 'playing', round: 1,
    playerIds: players.map((p) => p.id), hands, deck, discard: [first],
    currentColor: first.color, turnIndex: 0, direction: 1,
    winnerId: null, lastAction: '', scores: new Map(players.map((p) => [p.id, 0])),
    lastPoints: {}, timer: null, endsAt: null,
  };
  room.mode = 'game';
  const g = room.game;
  if (first.value === 'pular') cartasAdvance(g, 1);
  else if (first.value === 'inverter') { g.direction = -1; cartasAdvance(g, 1); }
  else if (first.value === '+2') { cartasDraw(room, g.playerIds[0], 2); cartasAdvance(g, 1); }
  else if (first.value === 'curinga') g.currentColor = CARD_COLORS[Math.floor(Math.random() * 4)];
  if (first.value !== 'curinga' && first.color !== 'preto') g.currentColor = first.color;
  g.lastAction = `Primeira carta: ${first.value}`;
  broadcast(room);
  return true;
}
function cartasPlay(room, playerId, cardIndex, chosenColor) {
  const g = room.game;
  if (!g || g.id !== 'cartas' || g.phase !== 'playing') return;
  if (g.playerIds[g.turnIndex] !== playerId) return;
  const hand = g.hands.get(playerId);
  const card = hand?.[cardIndex];
  if (!card) return;
  const top = g.discard[g.discard.length - 1];
  const playable = card.value === '+4'
    ? !hand.some((c) => c.color === g.currentColor)
    : card.color === 'preto' || card.color === g.currentColor || card.value === top.value;
  if (!playable) return;
  g.drewThisTurn = false;
  hand.splice(cardIndex, 1);
  g.discard.push(card);
  g.currentColor = card.color === 'preto'
    ? (CARD_COLORS.includes(chosenColor) ? chosenColor : 'vermelho')
    : card.color;
  const name = room.players.get([...room.players.entries()].find(([, p]) => p.id === playerId)?.[0])?.name || 'Jogador';
  g.lastAction = `${name} jogou ${card.value}${card.color === 'preto' ? ` e escolheu ${g.currentColor}` : ''}`;
  if (!hand.length) {
    g.phase = 'finished';
    g.winnerId = playerId;
    broadcast(room);
    return;
  }
  if (card.value === 'pular') cartasAdvance(g, 2);
  else if (card.value === 'inverter') {
    g.direction *= -1;
    cartasAdvance(g, g.playerIds.length === 2 ? 2 : 1);
  } else if (card.value === '+2' || card.value === '+4') {
    cartasAdvance(g, 1);
    cartasDraw(room, g.playerIds[g.turnIndex], card.value === '+2' ? 2 : 4);
    g.lastAction += ' — próximo compra e perde a vez';
    cartasAdvance(g, 1);
  } else cartasAdvance(g, 1);
  broadcast(room);
}
function startVelha(room) {
  const players = [...room.players.values()].filter((p) => p.connected);
  if (players.length < 2) return false;
  clearTimeout(room.game?.timer);
  room.game = {
    id: 'velha', phase: 'playing', round: 1,
    playerIds: players.slice(0, 2).map((p) => p.id),
    queue: players.slice(2).map((p) => p.id),
    scores: new Map(players.map((p) => [p.id, 0])),
    board: Array(9).fill(null), turnId: players[0].id,
    winnerId: null, winLine: [], lastPoints: {}, timer: null, endsAt: null,
  };
  room.mode = 'game';
  broadcast(room);
  return true;
}
function velhaMove(room, playerId, cell) {
  const g = room.game;
  if (!g || g.id !== 'velha' || g.phase !== 'playing' || g.turnId !== playerId) return;
  if (!Number.isInteger(cell) || cell < 0 || cell > 8 || g.board[cell]) return;
  g.board[cell] = playerId === g.playerIds[0] ? 'X' : 'O';
  const result = velhaWinner(g.board);
  if (result) {
    if (result.mark === 'draw') {
      g.phase = 'round-end'; g.winnerId = null; g.winLine = [];
    } else {
      g.winnerId = result.mark === 'X' ? g.playerIds[0] : g.playerIds[1];
      g.winLine = result.line;
      g.scores.set(g.winnerId, (g.scores.get(g.winnerId) || 0) + 1);
      g.phase = g.scores.get(g.winnerId) >= 3 ? 'finished' : 'round-end';
    }
  } else {
    g.turnId = g.playerIds.find((pid) => pid !== playerId);
  }
  broadcast(room);
}
function startImpostor(room) {
  const players = [...room.players.values()].filter((p) => p.connected);
  if (players.length < 4) return false;
  clearTimeout(room.game?.timer);
  room.game = {
    id: 'impostor', phase: 'clue', round: 1, totalRounds: 5,
    playerIds: players.map((p) => p.id),
    scores: new Map(players.map((p) => [p.id, 0])),
    category: '', word: '', impostorId: null, clues: new Map(), votes: new Map(),
    accusedId: null, caught: false, lastPoints: {}, timer: null, endsAt: null,
  };
  room.mode = 'game';
  impostorRound(room);
  return true;
}
function startDesenha(room) {
  const players = [...room.players.values()].filter((p) => p.connected);
  if (players.length < 3) return false;
  clearTimeout(room.game?.timer);
  room.game = {
    id: 'desenha', phase: 'choose', round: 1, totalRounds: players.length,
    playerIds: players.map((p) => p.id),
    scores: new Map(players.map((p) => [p.id, 0])),
    drawerId: null, choices: [], word: null, guessed: new Set(), guesses: [],
    lastPoints: {}, timer: null, endsAt: null, startedAt: null,
  };
  room.mode = 'game';
  desenhaRound(room);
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
    hands: new Map(players.map((p) => [p.id, deck.splice(0, players.length === 3 ? 7 : 6)])),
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
  const correct = (g.played.get(g.storytellerId) || [])[0];
  const voters = g.playerIds.filter((pid) => pid !== g.storytellerId);
  const hits = voters.filter((pid) => g.votes.get(pid) === correct).length;
  g.wordPoints = {};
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
    const owner = [...g.played.entries()].find(([, cards]) => cards.includes(card))?.[0];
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
const QUIZ_EXTRA = [
  ['Geografia','Qual é a capital da Nova Zelândia?','Wellington',['Auckland','Christchurch','Hamilton'],'dificil'],
  ['Geografia','Qual país tem o maior número de fusos horários?','França',['Rússia','Estados Unidos','China'],'dificil'],
  ['Geografia','O estreito de Gibraltar separa a Espanha de qual país?','Marrocos',['Argélia','Tunísia','Portugal'],'medio'],
  ['Geografia','Qual é o lago mais profundo do mundo?','Baikal',['Vitória','Superior','Tanganica'],'dificil'],
  ['Geografia','Em qual país fica a cidade de Petra?','Jordânia',['Egito','Israel','Síria'],'dificil'],
  ['Ciência','Qual partícula é conhecida como partícula de Deus?','Bóson de Higgs',['Elétron','Fóton','Neutrino'],'dificil'],
  ['Ciência','Qual é o elemento mais abundante no universo?','Hidrogênio',['Hélio','Oxigênio','Carbono'],'medio'],
  ['Ciência','Quantos minutos leva a luz do Sol até a Terra, aproximadamente?','8 minutos',['1 minuto','30 minutos','1 hora'],'medio'],
  ['Ciência','Qual órgão produz a insulina?','Pâncreas',['Fígado','Baço','Rim'],'medio'],
  ['Ciência','Qual é a unidade de força no Sistema Internacional?','Newton',['Joule','Watt','Pascal'],'dificil'],
  ['História','Em que ano caiu o Muro de Berlim?','1989',['1985','1991','1979'],'medio'],
  ['História','Quem foi o primeiro presidente do Brasil?','Deodoro da Fonseca',['Floriano Peixoto','Prudente de Morais','Getúlio Vargas'],'medio'],
  ['História','A Revolução Francesa começou em qual ano?','1789',['1689','1889','1799'],'dificil'],
  ['História','Qual império construiu Machu Picchu?','Inca',['Asteca','Maia','Olmeca'],'medio'],
  ['História','Quem pintou a Capela Sistina?','Michelangelo',['Da Vinci','Rafael','Botticelli'],'medio'],
  ['Brasil','Qual é o menor estado do Brasil?','Sergipe',['Alagoas','Acre','Roraima'],'dificil'],
  ['Brasil','Em qual estado fica a Chapada Diamantina?','Bahia',['Goiás','Minas Gerais','Piauí'],'medio'],
  ['Brasil','Qual rio banha a cidade de Manaus junto ao Negro?','Solimões',['Madeira','Tapajós','Xingu'],'medio'],
  ['Brasil','Quem escreveu Dom Casmurro?','Machado de Assis',['José de Alencar','Aluísio Azevedo','Lima Barreto'],'medio'],
  ['Brasil','Qual é a moeda que antecedeu o real?','Cruzeiro real',['Cruzado','Cruzeiro novo','Mil-réis'],'dificil'],
  ['Cinema','Qual filme venceu o primeiro Oscar de Melhor Filme?','Asas',['O Cantor de Jazz','Aurora','Metrópolis'],'dificil'],
  ['Cinema','Quem dirigiu Pulp Fiction?','Quentin Tarantino',['Martin Scorsese','David Fincher','Guy Ritchie'],'medio'],
  ['Cinema','Qual ator interpretou o Coringa em 2019?','Joaquin Phoenix',['Heath Ledger','Jared Leto','Jack Nicholson'],'medio'],
  ['Cinema','Em qual filme aparece a frase: Houston, temos um problema?','Apollo 13',['Gravidade','Interestelar','Perdido em Marte'],'dificil'],
  ['Esporte','Quantos sets precisa vencer uma final masculina de Grand Slam?','3',['2','4','5'],'medio'],
  ['Esporte','Qual país inventou o tênis de mesa moderno?','Inglaterra',['China','Japão','Coreia do Sul'],'dificil'],
  ['Esporte','Em qual cidade foram as Olimpíadas de 2016?','Rio de Janeiro',['Londres','Tóquio','Pequim'],'facil'],
  ['Esporte','Quantos minutos dura um tempo no basquete da NBA?','12',['10','15','8'],'dificil'],
  ['Música','Quem compôs a Nona Sinfonia?','Beethoven',['Mozart','Bach','Brahms'],'medio'],
  ['Música','Qual banda gravou o álbum Abbey Road?','The Beatles',['The Rolling Stones','Pink Floyd','Led Zeppelin'],'medio'],
  ['Música','Quantas teclas tem um piano padrão?','88',['76','96','104'],'dificil'],
  ['Música','Quem é conhecido como Rei do Baião?','Luiz Gonzaga',['Jackson do Pandeiro','Dominguinhos','Elba Ramalho'],'medio'],
  ['Animais','Qual é o único mamífero que voa?','Morcego',['Esquilo-voador','Colugo','Pterossauro'],'medio'],
  ['Animais','Quantos estômagos tem uma vaca?','Quatro',['Um','Dois','Três'],'medio'],
  ['Animais','Qual pássaro consegue voar para trás?','Beija-flor',['Andorinha','Gaivota','Coruja'],'medio'],
  ['Animais','Qual é o maior roedor do mundo?','Capivara',['Castor','Porco-espinho','Marmota'],'medio'],
  ['Tecnologia','Em que ano foi lançado o primeiro iPhone?','2007',['2005','2009','2010'],'medio'],
  ['Tecnologia','O que significa a sigla WWW?','World Wide Web',['World Web Window','Wide World Web','Web World Wide'],'facil'],
  ['Tecnologia','Quem fundou a Microsoft com Paul Allen?','Bill Gates',['Steve Jobs','Elon Musk','Jeff Bezos'],'facil'],
  ['Tecnologia','Quantos bits formam um byte?','8',['4','16','32'],'medio'],
  ['Comida','De qual país é originário o sushi?','Japão',['China','Coreia','Tailândia'],'facil'],
  ['Comida','Qual tempero é o mais caro do mundo por peso?','Açafrão',['Baunilha','Cardamomo','Canela'],'dificil'],
  ['Comida','A feijoada leva tradicionalmente qual feijão?','Preto',['Carioca','Fradinho','Branco'],'facil'],
  ['Literatura','Quem escreveu Cem Anos de Solidão?','Gabriel García Márquez',['Jorge Luis Borges','Pablo Neruda','Mario Vargas Llosa'],'dificil'],
  ['Literatura','Qual é o nome do navio do Capitão Ahab em Moby Dick?','Pequod',['Nautilus','Beagle','Endeavour'],'dificil'],
  ['Espaço','Qual planeta tem o maior vulcão do sistema solar?','Marte',['Vênus','Terra','Io'],'dificil'],
  ['Espaço','Como se chama a galáxia vizinha mais famosa?','Andrômeda',['Triângulo','Cata-vento','Sombrero'],'medio'],
  ['Espaço','Quem foi a primeira pessoa a viajar ao espaço?','Yuri Gagarin',['Neil Armstrong','Alan Shepard','Valentina Tereshkova'],'medio'],
  ['Games','Em qual jogo o personagem principal é um encanador de chapéu vermelho?','Super Mario Bros',['Sonic','Donkey Kong','Mega Man'],'facil'],
  ['Games','Qual empresa criou o PlayStation?','Sony',['Nintendo','Sega','Microsoft'],'facil'],
  ['Games','No Minecraft, qual material é mais forte que diamante?','Netherita',['Obsidiana','Esmeralda','Ouro'],'medio'],
  ['Curiosidades','Qual é o país mais populoso do mundo atualmente?','Índia',['China','Estados Unidos','Indonésia'],'medio'],
  ['Curiosidades','Quantos lados tem um hexágono?','6',['5','7','8'],'facil'],
  ['Curiosidades','Qual é a língua mais falada do mundo como língua materna?','Mandarim',['Inglês','Espanhol','Hindi'],'medio'],
  ['Corpo humano','Qual é o maior órgão do corpo humano?','Pele',['Fígado','Coração','Pulmão'],'medio'],
  ['Corpo humano','Quantos litros de sangue tem um adulto, em média?','5 litros',['3 litros','7 litros','10 litros'],'dificil'],
  ['Natureza','Qual árvore é símbolo do cerrado e tem tronco torto?','Pequi',['Ipê','Jatobá','Buriti'],'dificil'],
  ['Natureza','Qual gás as plantas liberam na fotossíntese?','Oxigênio',['Nitrogênio','Dióxido de carbono','Hidrogênio'],'facil'],
  ['Matemática','Quanto é 15% de 200?','30',['15','25','45'],'medio'],
  ['Matemática','Qual é o próximo número primo depois de 13?','17',['15','19','21'],'medio'],
];
QUIZ_BANK.push(...QUIZ_EXTRA);
QUIZ_BANK.push(...[
  ['Geografia','Qual é a capital de Portugal?','Lisboa',['Amsterdã', 'Reykjavik', 'Abuja'],'medio'],
  ['Geografia','Qual é a capital de Espanha?','Madri',['Bruxelas', 'Tóquio', 'Nairóbi'],'medio'],
  ['Geografia','Qual é a capital de França?','Paris',['Berna', 'Pequim', 'Pretória'],'medio'],
  ['Geografia','Qual é a capital de Itália?','Roma',['Viena', 'Seul', 'Buenos Aires'],'medio'],
  ['Geografia','Qual é a capital de Alemanha?','Berlim',['Varsóvia', 'Nova Délhi', 'Santiago'],'medio'],
  ['Geografia','Qual é a capital de Inglaterra?','Londres',['Atenas', 'Bangkok', 'Lima'],'medio'],
  ['Geografia','Qual é a capital de Irlanda?','Dublin',['Ancara', 'Hanói', 'Bogotá'],'medio'],
  ['Geografia','Qual é a capital de Holanda?','Amsterdã',['Moscou', 'Jacarta', 'Caracas'],'medio'],
  ['Geografia','Qual é a capital de Bélgica?','Bruxelas',['Estocolmo', 'Manila', 'Cidade do México'],'medio'],
  ['Geografia','Qual é a capital de Suíça?','Berna',['Oslo', 'Kuala Lumpur', 'Havana'],'medio'],
  ['Geografia','Qual é a capital de Áustria?','Viena',['Copenhague', 'Cairo', 'Ottawa'],'medio'],
  ['Geografia','Qual é a capital de Polônia?','Varsóvia',['Helsinque', 'Rabat', 'Camberra'],'medio'],
  ['Geografia','Qual é a capital de Grécia?','Atenas',['Reykjavik', 'Abuja', 'Wellington'],'medio'],
  ['Geografia','Qual é a capital de Turquia?','Ancara',['Tóquio', 'Nairóbi', 'Montevidéu'],'medio'],
  ['Geografia','Qual é a capital de Rússia?','Moscou',['Pequim', 'Pretória', 'Assunção'],'medio'],
  ['Geografia','Qual é a capital de Suécia?','Estocolmo',['Seul', 'Buenos Aires', 'Sucre'],'medio'],
  ['Geografia','Qual é a capital de Noruega?','Oslo',['Nova Délhi', 'Santiago', 'Quito'],'medio'],
  ['Geografia','Qual é a capital de Dinamarca?','Copenhague',['Bangkok', 'Lima', 'Lisboa'],'medio'],
  ['Geografia','Qual é a capital de Finlândia?','Helsinque',['Hanói', 'Bogotá', 'Madri'],'medio'],
  ['Geografia','Qual é a capital de Islândia?','Reykjavik',['Jacarta', 'Caracas', 'Paris'],'medio'],
  ['Geografia','Qual é a capital de Japão?','Tóquio',['Manila', 'Cidade do México', 'Roma'],'medio'],
  ['Geografia','Qual é a capital de China?','Pequim',['Kuala Lumpur', 'Havana', 'Berlim'],'medio'],
  ['Geografia','Qual é a capital de Coreia do Sul?','Seul',['Cairo', 'Ottawa', 'Londres'],'medio'],
  ['Geografia','Qual é a capital de Índia?','Nova Délhi',['Rabat', 'Camberra', 'Dublin'],'medio'],
  ['Geografia','Qual é a capital de Tailândia?','Bangkok',['Abuja', 'Wellington', 'Amsterdã'],'medio'],
  ['Geografia','Qual é a capital de Vietnã?','Hanói',['Nairóbi', 'Montevidéu', 'Bruxelas'],'medio'],
  ['Geografia','Qual é a capital de Indonésia?','Jacarta',['Pretória', 'Assunção', 'Berna'],'medio'],
  ['Geografia','Qual é a capital de Filipinas?','Manila',['Buenos Aires', 'Sucre', 'Viena'],'medio'],
  ['Geografia','Qual é a capital de Malásia?','Kuala Lumpur',['Santiago', 'Quito', 'Varsóvia'],'medio'],
  ['Geografia','Qual é a capital de Egito?','Cairo',['Lima', 'Lisboa', 'Atenas'],'medio'],
  ['Geografia','Qual é a capital de Marrocos?','Rabat',['Bogotá', 'Madri', 'Ancara'],'medio'],
  ['Geografia','Qual é a capital de Nigéria?','Abuja',['Caracas', 'Paris', 'Moscou'],'medio'],
  ['Geografia','Qual é a capital de Quênia?','Nairóbi',['Cidade do México', 'Roma', 'Estocolmo'],'medio'],
  ['Geografia','Qual é a capital de África do Sul?','Pretória',['Havana', 'Berlim', 'Oslo'],'medio'],
  ['Geografia','Qual é a capital de Argentina?','Buenos Aires',['Ottawa', 'Londres', 'Copenhague'],'medio'],
  ['Geografia','Qual é a capital de Chile?','Santiago',['Camberra', 'Dublin', 'Helsinque'],'medio'],
  ['Geografia','Qual é a capital de Peru?','Lima',['Wellington', 'Amsterdã', 'Reykjavik'],'medio'],
  ['Geografia','Qual é a capital de Colômbia?','Bogotá',['Montevidéu', 'Bruxelas', 'Tóquio'],'medio'],
  ['Geografia','Qual é a capital de Venezuela?','Caracas',['Assunção', 'Berna', 'Pequim'],'medio'],
  ['Geografia','Qual é a capital de México?','Cidade do México',['Sucre', 'Viena', 'Seul'],'medio'],
  ['Geografia','Qual é a capital de Cuba?','Havana',['Quito', 'Varsóvia', 'Nova Délhi'],'medio'],
  ['Geografia','Qual é a capital de Canadá?','Ottawa',['Lisboa', 'Atenas', 'Bangkok'],'medio'],
  ['Geografia','Qual é a capital de Austrália?','Camberra',['Madri', 'Ancara', 'Hanói'],'medio'],
  ['Geografia','Qual é a capital de Nova Zelândia?','Wellington',['Paris', 'Moscou', 'Jacarta'],'medio'],
  ['Geografia','Qual é a capital de Uruguai?','Montevidéu',['Roma', 'Estocolmo', 'Manila'],'medio'],
  ['Geografia','Qual é a capital de Paraguai?','Assunção',['Berlim', 'Oslo', 'Kuala Lumpur'],'medio'],
  ['Geografia','Qual é a capital de Bolívia?','Sucre',['Londres', 'Copenhague', 'Cairo'],'medio'],
  ['Geografia','Qual é a capital de Equador?','Quito',['Dublin', 'Helsinque', 'Rabat'],'medio'],
  ['Ciência','Qual é o símbolo químico de ouro?','Au',['Cu', 'Mg', 'S'],'dificil'],
  ['Ciência','Qual é o símbolo químico de prata?','Ag',['Zn', 'O', 'P'],'dificil'],
  ['Ciência','Qual é o símbolo químico de ferro?','Fe',['Al', 'H', 'Cl'],'dificil'],
  ['Ciência','Qual é o símbolo químico de cobre?','Cu',['Na', 'C', 'He'],'dificil'],
  ['Ciência','Qual é o símbolo químico de zinco?','Zn',['K', 'N', 'Hg'],'dificil'],
  ['Ciência','Qual é o símbolo químico de alumínio?','Al',['Ca', 'S', 'Pb'],'dificil'],
  ['Ciência','Qual é o símbolo químico de sódio?','Na',['Mg', 'P', 'Au'],'dificil'],
  ['Ciência','Qual é o símbolo químico de potássio?','K',['O', 'Cl', 'Ag'],'dificil'],
  ['Ciência','Qual é o símbolo químico de cálcio?','Ca',['H', 'He', 'Fe'],'dificil'],
  ['Ciência','Qual é o símbolo químico de magnésio?','Mg',['C', 'Hg', 'Cu'],'dificil'],
  ['Ciência','Qual é o símbolo químico de oxigênio?','O',['N', 'Pb', 'Zn'],'dificil'],
  ['Ciência','Qual é o símbolo químico de hidrogênio?','H',['S', 'Au', 'Al'],'dificil'],
  ['Ciência','Qual é o símbolo químico de carbono?','C',['P', 'Ag', 'Na'],'dificil'],
  ['Ciência','Qual é o símbolo químico de nitrogênio?','N',['Cl', 'Fe', 'K'],'dificil'],
  ['Ciência','Qual é o símbolo químico de enxofre?','S',['He', 'Cu', 'Ca'],'dificil'],
  ['Ciência','Qual é o símbolo químico de fósforo?','P',['Hg', 'Zn', 'Mg'],'dificil'],
  ['Ciência','Qual é o símbolo químico de cloro?','Cl',['Pb', 'Al', 'O'],'dificil'],
  ['Ciência','Qual é o símbolo químico de hélio?','He',['Au', 'Na', 'H'],'dificil'],
  ['Ciência','Qual é o símbolo químico de mercúrio?','Hg',['Ag', 'K', 'C'],'dificil'],
  ['Ciência','Qual é o símbolo químico de chumbo?','Pb',['Fe', 'Ca', 'N'],'dificil'],
  ['Brasil','Qual é a capital do estado Acre?','Rio Branco',['Fortaleza', 'Belo Horizonte', 'Rio de Janeiro'],'medio'],
  ['Brasil','Qual é a capital do estado Alagoas?','Maceió',['Vitória', 'Belém', 'Natal'],'medio'],
  ['Brasil','Qual é a capital do estado Amapá?','Macapá',['Goiânia', 'João Pessoa', 'Porto Alegre'],'medio'],
  ['Brasil','Qual é a capital do estado Amazonas?','Manaus',['São Luís', 'Curitiba', 'Porto Velho'],'medio'],
  ['Brasil','Qual é a capital do estado Bahia?','Salvador',['Cuiabá', 'Recife', 'Boa Vista'],'medio'],
  ['Brasil','Qual é a capital do estado Ceará?','Fortaleza',['Campo Grande', 'Teresina', 'Florianópolis'],'medio'],
  ['Brasil','Qual é a capital do estado Espírito Santo?','Vitória',['Belo Horizonte', 'Rio de Janeiro', 'São Paulo'],'medio'],
  ['Brasil','Qual é a capital do estado Goiás?','Goiânia',['Belém', 'Natal', 'Aracaju'],'medio'],
  ['Brasil','Qual é a capital do estado Maranhão?','São Luís',['João Pessoa', 'Porto Alegre', 'Palmas'],'medio'],
  ['Brasil','Qual é a capital do estado Mato Grosso?','Cuiabá',['Curitiba', 'Porto Velho', 'Rio Branco'],'medio'],
  ['Brasil','Qual é a capital do estado Mato Grosso do Sul?','Campo Grande',['Recife', 'Boa Vista', 'Maceió'],'medio'],
  ['Brasil','Qual é a capital do estado Minas Gerais?','Belo Horizonte',['Teresina', 'Florianópolis', 'Macapá'],'medio'],
  ['Brasil','Qual é a capital do estado Pará?','Belém',['Rio de Janeiro', 'São Paulo', 'Manaus'],'medio'],
  ['Brasil','Qual é a capital do estado Paraíba?','João Pessoa',['Natal', 'Aracaju', 'Salvador'],'medio'],
  ['Brasil','Qual é a capital do estado Paraná?','Curitiba',['Porto Alegre', 'Palmas', 'Fortaleza'],'medio'],
  ['Brasil','Qual é a capital do estado Pernambuco?','Recife',['Porto Velho', 'Rio Branco', 'Vitória'],'medio'],
  ['Brasil','Qual é a capital do estado Piauí?','Teresina',['Boa Vista', 'Maceió', 'Goiânia'],'medio'],
  ['Brasil','Qual é a capital do estado Rio Grande do Norte?','Natal',['São Paulo', 'Manaus', 'Cuiabá'],'medio'],
  ['Brasil','Qual é a capital do estado Rio Grande do Sul?','Porto Alegre',['Aracaju', 'Salvador', 'Campo Grande'],'medio'],
  ['Brasil','Qual é a capital do estado Rondônia?','Porto Velho',['Palmas', 'Fortaleza', 'Belo Horizonte'],'medio'],
  ['Brasil','Qual é a capital do estado Roraima?','Boa Vista',['Rio Branco', 'Vitória', 'Belém'],'medio'],
  ['Brasil','Qual é a capital do estado Santa Catarina?','Florianópolis',['Maceió', 'Goiânia', 'João Pessoa'],'medio'],
  ['Brasil','Qual é a capital do estado Sergipe?','Aracaju',['Manaus', 'Cuiabá', 'Recife'],'medio'],
  ['Brasil','Qual é a capital do estado Tocantins?','Palmas',['Salvador', 'Campo Grande', 'Teresina'],'medio'],
  ['Literatura','Quem escreveu Dom Quixote?','Miguel de Cervantes',['George Orwell', 'Clarice Lispector', 'Homero'],'medio'],
  ['Literatura','Quem escreveu Crime e Castigo?','Fiódor Dostoiévski',['Machado de Assis', 'Luís de Camões', 'Bram Stoker'],'medio'],
  ['Literatura','Quem escreveu Orgulho e Preconceito?','Jane Austen',['Guimarães Rosa', 'William Shakespeare', 'Mary Shelley'],'medio'],
  ['Literatura','Quem escreveu O Pequeno Príncipe?','Antoine de Saint-Exupéry',['Graciliano Ramos', 'Dante Alighieri', 'J.R.R. Tolkien'],'medio'],
  ['Literatura','Quem escreveu 1984?','George Orwell',['Jorge Amado', 'Homero', 'Miguel de Cervantes'],'medio'],
  ['Literatura','Quem escreveu A Revolução dos Bichos?','George Orwell',['Clarice Lispector', 'Bram Stoker', 'Fiódor Dostoiévski'],'medio'],
  ['Literatura','Quem escreveu Memórias Póstumas de Brás Cubas?','Machado de Assis',['Luís de Camões', 'Mary Shelley', 'Jane Austen'],'medio'],
  ['Literatura','Quem escreveu Grande Sertão: Veredas?','Guimarães Rosa',['William Shakespeare', 'J.R.R. Tolkien', 'Antoine de Saint-Exupéry'],'medio'],
  ['Literatura','Quem escreveu Vidas Secas?','Graciliano Ramos',['Dante Alighieri', 'Miguel de Cervantes', 'George Orwell'],'medio'],
  ['Literatura','Quem escreveu Capitães da Areia?','Jorge Amado',['Homero', 'Fiódor Dostoiévski', 'Machado de Assis'],'medio'],
  ['Literatura','Quem escreveu A Hora da Estrela?','Clarice Lispector',['Bram Stoker', 'Jane Austen', 'Guimarães Rosa'],'medio'],
  ['Literatura','Quem escreveu Os Lusíadas?','Luís de Camões',['Mary Shelley', 'Antoine de Saint-Exupéry', 'Graciliano Ramos'],'medio'],
  ['Literatura','Quem escreveu Hamlet?','William Shakespeare',['J.R.R. Tolkien', 'George Orwell', 'Jorge Amado'],'medio'],
  ['Literatura','Quem escreveu Romeu e Julieta?','William Shakespeare',['Miguel de Cervantes', 'Machado de Assis', 'Clarice Lispector'],'medio'],
  ['Literatura','Quem escreveu A Divina Comédia?','Dante Alighieri',['Fiódor Dostoiévski', 'Guimarães Rosa', 'Luís de Camões'],'medio'],
  ['Literatura','Quem escreveu Odisseia?','Homero',['Jane Austen', 'Graciliano Ramos', 'William Shakespeare'],'medio'],
  ['Literatura','Quem escreveu Ilíada?','Homero',['Antoine de Saint-Exupéry', 'Jorge Amado', 'Dante Alighieri'],'medio'],
  ['Literatura','Quem escreveu Drácula?','Bram Stoker',['George Orwell', 'Clarice Lispector', 'Homero'],'medio'],
  ['Literatura','Quem escreveu Frankenstein?','Mary Shelley',['Machado de Assis', 'Luís de Camões', 'Bram Stoker'],'medio'],
  ['Literatura','Quem escreveu O Hobbit?','J.R.R. Tolkien',['Guimarães Rosa', 'William Shakespeare', 'Mary Shelley'],'medio'],
]);
QUIZ_BANK.push(...[
  ['Emojis','O que os emojis representam? 🦁👑🌅','O Rei Leão',['Madagascar', 'A Era do Gelo', 'Tarzan'],'medio'],
  ['Emojis','O que os emojis representam? 🚢🧊💔','Titanic',['Avatar', 'Piratas do Caribe', 'Náufrago'],'medio'],
  ['Emojis','O que os emojis representam? 🕷️🧑🏙️','Homem-Aranha',['Batman', 'Superman', 'Homem de Ferro'],'medio'],
  ['Emojis','O que os emojis representam? 🧙‍♂️💍🌋','O Senhor dos Anéis',['Harry Potter', 'As Crônicas de Nárnia', 'Game of Thrones'],'medio'],
  ['Emojis','O que os emojis representam? ⚡👓🧙','Harry Potter',['Percy Jackson', 'O Senhor dos Anéis', 'Nárnia'],'medio'],
  ['Emojis','O que os emojis representam? 🐠🔍🌊','Procurando Nemo',['A Pequena Sereia', 'Moana', 'Shark Tale'],'medio'],
  ['Emojis','O que os emojis representam? ❄️👸⛄','Frozen',['Moana', 'Enrolados', 'Valente'],'medio'],
  ['Emojis','O que os emojis representam? 🤖❤️🌱','WALL-E',['Robôs', 'Gigante de Ferro', 'Big Hero 6'],'medio'],
  ['Emojis','O que os emojis representam? 🦖🏝️🚙','Jurassic Park',['King Kong', 'Godzilla', 'Avatar'],'medio'],
  ['Emojis','O que os emojis representam? 👽🚲🌕','E.T.',['Contatos Imediatos', 'Homens de Preto', 'Avatar'],'medio'],
  ['Emojis','O que os emojis representam? 🏴‍☠️🦜⚓','Piratas do Caribe',['Peter Pan', 'Moana', 'A Ilha do Tesouro'],'medio'],
  ['Emojis','O que os emojis representam? 🧛🦇🌙','Drácula',['Crepúsculo', 'Blade', 'Entrevista com o Vampiro'],'medio'],
  ['Emojis','O que os emojis representam? 🎈🤡🎪','It: A Coisa',['Coringa', 'O Palhaço', 'Anabelle'],'medio'],
  ['Emojis','O que os emojis representam? 🚀🌌⚔️','Star Wars',['Star Trek', 'Guardiões da Galáxia', 'Duna'],'medio'],
  ['Emojis','O que os emojis representam? 🦇🌃🃏','Batman',['Homem-Aranha', 'Demolidor', 'Arqueiro Verde'],'medio'],
  ['Emojis','O que os emojis representam? 🐢🍕🥷','Tartarugas Ninja',['Kung Fu Panda', 'Power Rangers', 'Ben 10'],'medio'],
  ['Emojis','O que os emojis representam? 🍄👨‍🔧🏰','Super Mario',['Sonic', 'Zelda', 'Donkey Kong'],'medio'],
  ['Emojis','O que os emojis representam? 🦔💨💍','Sonic',['Mario', 'Crash', 'Pac-Man'],'medio'],
  ['Emojis','O que os emojis representam? 👻🚫🔫','Caça-Fantasmas',['Gasparzinho', 'Scooby-Doo', 'Coraline'],'medio'],
  ['Emojis','O que os emojis representam? 🧞🪔🐒','Aladdin',['A Bela e a Fera', 'Mulan', 'Hércules'],'medio'],
  ['Emojis','O que os emojis representam? 🐼🥋🍜','Kung Fu Panda',['Madagascar', 'Mulan', 'Karate Kid'],'medio'],
  ['Emojis','O que os emojis representam? 🦸‍♂️🦸‍♀️🌍','Os Vingadores',['Liga da Justiça', 'X-Men', 'Quarteto Fantástico'],'medio'],
  ['Emojis','O que os emojis representam? 🎸🤘🔥','Rock and roll',['Samba', 'Forró', 'Jazz'],'medio'],
  ['Emojis','O que os emojis representam? ⚽🏆🇧🇷','Copa do Mundo',['Olimpíadas', 'Libertadores', 'Brasileirão'],'medio'],
  ['Emojis','O que os emojis representam? 🎄🎅🎁','Natal',['Ano Novo', 'Páscoa', 'Halloween'],'medio'],
  ['Emojis','O que os emojis representam? 🐰🥚🍫','Páscoa',['Natal', 'Carnaval', 'Festa Junina'],'medio'],
  ['Emojis','O que os emojis representam? 🎃👻🍬','Halloween',['Natal', 'Carnaval', 'Dia das Crianças'],'medio'],
  ['Emojis','O que os emojis representam? 💘🏹❤️','Dia dos Namorados',['Natal', 'Aniversário', 'Casamento'],'medio'],
  ['Emojis','O que os emojis representam? 🌧️☂️💃','Cantando na chuva',['Dançando na chuva de verão', 'Guarda-chuva quebrado', 'Tempestade'],'medio'],
  ['Emojis','O que os emojis representam? 🐝🍯🌻','Abelha fazendo mel',['Formiga trabalhadora', 'Borboleta no jardim', 'Joaninha'],'medio'],
  ['Emojis','O que os emojis representam? 🚗💨🏁','Corrida de carros',['Viagem de férias', 'Trânsito', 'Fórmula 1 de bicicletas'],'medio'],
  ['Emojis','O que os emojis representam? ✈️🌍🧳','Viagem pelo mundo',['Mudança de casa', 'Acampamento', 'Cruzeiro'],'medio'],
  ['Emojis','O que os emojis representam? 🏖️🌊☀️','Praia em dia de sol',['Piscina', 'Deserto', 'Ilha deserta'],'medio'],
  ['Emojis','O que os emojis representam? 🍕🍔🍟','Fast food',['Comida italiana', 'Churrasco', 'Salada'],'medio'],
  ['Emojis','O que os emojis representam? ☕📚🌧️','Café, livro e chuva',['Estudo para prova', 'Biblioteca', 'Manhã de domingo'],'medio'],
  ['Emojis','O que os emojis representam? 🎂🎉🎈','Festa de aniversário',['Casamento', 'Formatura', 'Natal'],'medio'],
  ['Emojis','O que os emojis representam? 💍👰🤵','Casamento',['Namoro', 'Festa de aniversário', 'Formatura'],'medio'],
  ['Emojis','O que os emojis representam? 👶🍼🧸','Bebê',['Criança na escola', 'Aniversário infantil', 'Brinquedos'],'medio'],
  ['Emojis','O que os emojis representam? 🐶🦴🏠','Cachorro em casa',['Gato preguiçoso', 'Pet shop', 'Passeio no parque'],'medio'],
  ['Emojis','O que os emojis representam? 🐱😴💤','Gato dormindo',['Cachorro cansado', 'Soneca da tarde', 'Preguiça'],'medio'],
]);
QUIZ_BANK.push(...[
  ['Verdadeiro ou falso','Verdadeiro ou falso: A Grande Muralha da China é visível a olho nu do espaço.','Falso',['Verdadeiro'],'medio'],
  ['Verdadeiro ou falso','Verdadeiro ou falso: O polvo tem três corações.','Verdadeiro',['Falso'],'medio'],
  ['Verdadeiro ou falso','Verdadeiro ou falso: A Austrália é maior que a Lua.','Verdadeiro',['Falso'],'medio'],
  ['Verdadeiro ou falso','Verdadeiro ou falso: O Brasil já sediou a Copa do Mundo duas vezes.','Verdadeiro',['Falso'],'medio'],
  ['Verdadeiro ou falso','Verdadeiro ou falso: Os morcegos são cegos.','Falso',['Verdadeiro'],'medio'],
  ['Verdadeiro ou falso','Verdadeiro ou falso: A água ferve a 100°C ao nível do mar.','Verdadeiro',['Falso'],'medio'],
  ['Verdadeiro ou falso','Verdadeiro ou falso: O deserto do Saara é o maior deserto do mundo.','Falso',['Verdadeiro'],'medio'],
  ['Verdadeiro ou falso','Verdadeiro ou falso: Humanos usam só 10% do cérebro.','Falso',['Verdadeiro'],'medio'],
  ['Verdadeiro ou falso','Verdadeiro ou falso: A Torre Eiffel fica mais alta no verão.','Verdadeiro',['Falso'],'medio'],
  ['Verdadeiro ou falso','Verdadeiro ou falso: O peixe dourado tem memória de três segundos.','Falso',['Verdadeiro'],'medio'],
  ['Verdadeiro ou falso','Verdadeiro ou falso: A banana é uma fruta radioativa.','Verdadeiro',['Falso'],'medio'],
  ['Verdadeiro ou falso','Verdadeiro ou falso: O Monte Everest é a montanha mais alta da Terra desde a base.','Falso',['Verdadeiro'],'medio'],
  ['Verdadeiro ou falso','Verdadeiro ou falso: Os tubarões existiam antes das árvores.','Verdadeiro',['Falso'],'medio'],
  ['Verdadeiro ou falso','Verdadeiro ou falso: A capital da Austrália é Sydney.','Falso',['Verdadeiro'],'medio'],
  ['Verdadeiro ou falso','Verdadeiro ou falso: O coração humano bate cerca de 100 mil vezes por dia.','Verdadeiro',['Falso'],'medio'],
  ['Verdadeiro ou falso','Verdadeiro ou falso: O vidro é um líquido que escorre lentamente.','Falso',['Verdadeiro'],'medio'],
  ['Verdadeiro ou falso','Verdadeiro ou falso: As abelhas conseguem reconhecer rostos humanos.','Verdadeiro',['Falso'],'medio'],
  ['Verdadeiro ou falso','Verdadeiro ou falso: O Sol é uma estrela.','Verdadeiro',['Falso'],'medio'],
  ['Verdadeiro ou falso','Verdadeiro ou falso: A Lua tem um lado que nunca recebe luz do Sol.','Falso',['Verdadeiro'],'medio'],
  ['Verdadeiro ou falso','Verdadeiro ou falso: Os pinguins vivem no Polo Norte.','Falso',['Verdadeiro'],'medio'],
  ['Verdadeiro ou falso','Verdadeiro ou falso: O Brasil é o maior país da América do Sul.','Verdadeiro',['Falso'],'medio'],
  ['Verdadeiro ou falso','Verdadeiro ou falso: A velocidade do som é maior que a da luz.','Falso',['Verdadeiro'],'medio'],
  ['Verdadeiro ou falso','Verdadeiro ou falso: Os elefantes são os únicos mamíferos que não conseguem pular.','Verdadeiro',['Falso'],'medio'],
  ['Verdadeiro ou falso','Verdadeiro ou falso: O tomate é botanicamente uma fruta.','Verdadeiro',['Falso'],'medio'],
  ['Verdadeiro ou falso','Verdadeiro ou falso: A Antártida é um deserto.','Verdadeiro',['Falso'],'medio'],
  ['Verdadeiro ou falso','Verdadeiro ou falso: Os humanos têm cinco sentidos apenas.','Falso',['Verdadeiro'],'medio'],
  ['Verdadeiro ou falso','Verdadeiro ou falso: O mel nunca estraga.','Verdadeiro',['Falso'],'medio'],
  ['Verdadeiro ou falso','Verdadeiro ou falso: A girafa tem mais vértebras no pescoço que o humano.','Falso',['Verdadeiro'],'medio'],
  ['Verdadeiro ou falso','Verdadeiro ou falso: O oceano Pacífico é o maior oceano.','Verdadeiro',['Falso'],'medio'],
  ['Verdadeiro ou falso','Verdadeiro ou falso: Os gatos têm nove vidas.','Falso',['Verdadeiro'],'medio'],
  ['Qual é maior?','Qual país tem mais habitantes?','Índia',['China'],'medio'],
  ['Qual é maior?','Qual animal é mais pesado?','Elefante africano',['Hipopótamo'],'medio'],
  ['Qual é maior?','Qual é maior em área?','Rússia',['Canadá'],'medio'],
  ['Qual é maior?','Qual rio é mais longo?','Nilo',['Amazonas'],'medio'],
  ['Qual é maior?','Quem nasceu primeiro?','Albert Einstein',['Marie Curie'],'medio'],
  ['Qual é maior?','Quem nasceu primeiro?','Leonardo da Vinci',['Michelangelo'],'medio'],
  ['Qual é maior?','Qual planeta é maior?','Júpiter',['Saturno'],'medio'],
  ['Qual é maior?','Qual oceano é maior?','Pacífico',['Atlântico'],'medio'],
  ['Qual é maior?','Qual animal é mais rápido em terra?','Guepardo',['Leão'],'medio'],
  ['Qual é maior?','Qual montanha é mais alta?','Everest',['K2'],'medio'],
  ['Qual é maior?','Qual país tem mais habitantes?','Estados Unidos',['Indonésia'],'medio'],
  ['Qual é maior?','Quem estreou primeiro no cinema?','Mickey Mouse',['Pato Donald'],'medio'],
  ['Qual é maior?','Qual é mais antigo?','Pirâmides do Egito',['Coliseu de Roma'],'medio'],
  ['Qual é maior?','Qual animal vive mais?','Tartaruga-gigante',['Elefante'],'medio'],
  ['Qual é maior?','Qual cidade tem mais habitantes?','Tóquio',['Nova York'],'medio'],
  ['Qual é maior?','Qual é maior em área?','Brasil',['Austrália'],'medio'],
  ['Qual é maior?','Quem nasceu primeiro?','Pelé',['Maradona'],'medio'],
  ['Qual é maior?','Qual instrumento é maior?','Contrabaixo',['Violoncelo'],'medio'],
  ['Qual é maior?','Qual lago é maior?','Mar Cáspio',['Lago Vitória'],'medio'],
  ['Qual é maior?','Qual deserto é maior?','Antártida',['Saara'],'medio'],
  ['Qual é maior?','Quem foi lançado primeiro?','PlayStation 1',['Nintendo 64'],'medio'],
  ['Qual é maior?','Qual animal é mais alto?','Girafa',['Elefante'],'medio'],
  ['Qual é maior?','Qual país tem maior população?','Japão',['México'],'medio'],
  ['Qual é maior?','Quem nasceu primeiro?','Machado de Assis',['José de Alencar'],'medio'],
  ['Qual é maior?','Qual é mais profundo?','Fossa das Marianas',['Grand Canyon'],'medio'],
  ['Qual é maior?','Qual velocidade é maior?','Velocidade da luz',['Velocidade do som'],'medio'],
  ['Qual é maior?','Quem surgiu primeiro?','Dinossauros',['Tubarões'],'medio'],
  ['Qual é maior?','Qual estado brasileiro é maior?','Amazonas',['Pará'],'medio'],
  ['Qual é maior?','Qual animal tem mordida mais forte?','Crocodilo-do-nilo',['Leão'],'medio'],
  ['Qual é maior?','Quem nasceu primeiro?','Beethoven',['Mozart'],'medio'],
  ['Jogo das pistas','Jogo das pistas: Sou um animal, tenho listras, sou um grande felino e vivo na Ásia.','Tigre',['Leão', 'Onça-pintada', 'Leopardo'],'medio'],
  ['Jogo das pistas','Jogo das pistas: Sou um lugar, fico em Paris, sou de ferro e fui construída para uma feira.','Torre Eiffel',['Big Ben', 'Coliseu', 'Arco do Triunfo'],'medio'],
  ['Jogo das pistas','Jogo das pistas: Sou um objeto, tenho teclas, cordas por dentro e 88 notas.','Piano',['Violão', 'Harpa', 'Órgão'],'medio'],
  ['Jogo das pistas','Jogo das pistas: Sou uma fruta, sou amarela por fora, branca por dentro e cresço em cacho.','Banana',['Manga', 'Abacaxi', 'Melão'],'medio'],
  ['Jogo das pistas','Jogo das pistas: Sou um planeta, sou o maior do sistema solar e tenho uma grande mancha vermelha.','Júpiter',['Saturno', 'Netuno', 'Marte'],'medio'],
  ['Jogo das pistas','Jogo das pistas: Sou um animal marinho, tenho oito braços e três corações.','Polvo',['Lula', 'Água-viva', 'Estrela-do-mar'],'medio'],
  ['Jogo das pistas','Jogo das pistas: Sou uma cidade brasileira, sou a capital do país e fico no Planalto Central.','Brasília',['Goiânia', 'Belo Horizonte', 'Palmas'],'medio'],
  ['Jogo das pistas','Jogo das pistas: Sou um instrumento, tenho seis cordas e sou muito usado no samba e na MPB.','Violão',['Cavaquinho', 'Banjo', 'Viola'],'medio'],
  ['Jogo das pistas','Jogo das pistas: Sou um animal, sou o maior mamífero do mundo e vivo no oceano.','Baleia-azul',['Elefante', 'Tubarão-baleia', 'Orca'],'medio'],
  ['Jogo das pistas','Jogo das pistas: Sou um lugar, sou uma muralha gigante e fico na China.','Grande Muralha',['Muralha de Berlim', 'Muro das Lamentações', 'Muralhas de Ávila'],'medio'],
  ['Jogo das pistas','Jogo das pistas: Sou uma comida, sou redonda, tenho queijo derretido e nasci na Itália.','Pizza',['Lasanha', 'Esfiha', 'Quiche'],'medio'],
  ['Jogo das pistas','Jogo das pistas: Sou um animal, não voo, nado muito bem e vivo em regiões geladas.','Pinguim',['Foca', 'Albatroz', 'Pato'],'medio'],
  ['Jogo das pistas','Jogo das pistas: Sou um objeto, marco as horas e fico no pulso.','Relógio',['Calendário', 'Cronômetro de parede', 'Despertador'],'medio'],
  ['Jogo das pistas','Jogo das pistas: Sou uma planta, sou alta, tenho folhas enormes e dou uma fruta com água dentro.','Coqueiro',['Bananeira', 'Palmeira imperial', 'Mangueira'],'medio'],
  ['Jogo das pistas','Jogo das pistas: Sou um veículo, ando sobre trilhos e carrego muita gente nas cidades.','Metrô',['Ônibus', 'Bonde antigo', 'Teleférico'],'medio'],
  ['Jogo das pistas','Jogo das pistas: Sou um animal, tenho tromba, presas e sou o maior animal terrestre.','Elefante',['Rinoceronte', 'Hipopótamo', 'Girafa'],'medio'],
  ['Jogo das pistas','Jogo das pistas: Sou uma profissão, apago incêndios e resgato pessoas.','Bombeiro',['Policial', 'Paramédico', 'Guarda-vidas'],'medio'],
  ['Jogo das pistas','Jogo das pistas: Sou um lugar, tenho areia, ondas e guarda-sóis no verão.','Praia',['Deserto', 'Lago', 'Piscina'],'medio'],
  ['Jogo das pistas','Jogo das pistas: Sou um animal doméstico, mia, caça ratos e adora dormir.','Gato',['Cachorro', 'Hamster', 'Coelho'],'medio'],
  ['Jogo das pistas','Jogo das pistas: Sou um esporte, uso uma bola oval e muito contato físico.','Rugby',['Futebol americano', 'Handebol', 'Hóquei'],'medio'],
]);
const QUIZ_CATEGORIES = [...new Set(QUIZ_BANK.map((q) => q[0]))];
function startQuiz(room) {
  const players = [...room.players.values()].filter((p) => p.connected);
  if (!players.length) return false;
  clearTimeout(room.game?.timer);
  const cfg = { time: 15, count: 15, difficulty: room.quizConfig?.difficulty || 'misturado', categories: room.quizConfig?.categories || [] };
  let pool = QUIZ_BANK.filter((q) =>
    (!cfg.categories.length || cfg.categories.includes(q[0]))
    && (cfg.difficulty === 'misturado' || q[4] === cfg.difficulty));
  if (!pool.length) pool = QUIZ_BANK.filter((q) => !cfg.categories.length || cfg.categories.includes(q[0]));
  if (!pool.length) pool = QUIZ_BANK;
  room.usedQuiz = room.usedQuiz || new Set();
  let fresh = pool.filter((q) => !room.usedQuiz.has(q[1]));
  if (fresh.length < cfg.count) { room.usedQuiz.clear(); fresh = pool; }
  const picked = shuffled(fresh).slice(0, cfg.count);
  picked.forEach((q) => room.usedQuiz.add(q[1]));
  const rank = { facil: 0, medio: 1, dificil: 2 };
  picked.sort((a, b) => (rank[a[4]] ?? 1) - (rank[b[4]] ?? 1));
  room.game = {
    id: 'quiz', phase: 'question', index: -1, timeLimit: cfg.time,
    questions: picked, streaks: new Map(),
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
      const png = await QRCode.toBuffer(text, { type: 'png', margin: 1, width: 480 });
      res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=3600' });
      return res.end(png);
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


const TURN_LIMIT_MS = 60000;
function turnKey(g) {
  if (!g) return null;
  const active = ['cartas','velha','impostor','devaneio','telefone','decrypto','desenha'];
  const timedPhases = {
    cartas: ['playing'], velha: ['playing'],
    impostor: ['clue'], devaneio: ['clue','decoy'],
    telefone: ['playing'], decrypto: ['clues'], desenha: ['choose'],
  };
  if (!(timedPhases[g.id] || []).includes(g.phase)) return null;
  if (!active.includes(g.id)) return null;
  if (['finished','reveal','round-end','setup'].includes(g.phase)) return null;
  return [g.id, g.phase, g.round || 0, g.step || 0, g.turnIndex ?? '', g.turnId || '',
    g.clueRound || '', g.storytellerId || '', g.drawerId || ''].join(':');
}
function forceTurn(room) {
  const g = room.game;
  if (!g) return;
  const rand = (arr) => arr[Math.floor(Math.random() * arr.length)];
  if (g.id === 'cartas' && g.phase === 'playing') {
    const pid = g.playerIds[g.turnIndex];
    cartasDraw(room, pid, 1);
    g.drewThisTurn = false;
    g.lastAction = 'Tempo esgotado: comprou e passou a vez';
    cartasAdvance(g, 1);
  } else if (g.id === 'velha' && g.phase === 'playing') {
    const empty = g.board.map((v, i) => (v ? null : i)).filter((v) => v !== null);
    if (empty.length) { velhaMove(room, g.turnId, rand(empty)); return; }
  } else if (g.id === 'impostor' && g.phase === 'clue') {
    for (const pid of g.playerIds) {
      const list = g.clues.get(pid) || [];
      while (list.length < (g.clueRound || 1)) list.push('sem dica');
      g.clues.set(pid, list);
    }
    g.phase = 'vote';
  } else if (g.id === 'impostor' && g.phase === 'vote') {
    for (const pid of g.playerIds) if (!g.votes.has(pid)) g.votes.set(pid, rand(g.playerIds.filter((x) => x !== pid)));
    impostorReveal(room); return;
  } else if (g.id === 'devaneio' && g.phase === 'clue') {
    const hand = g.hands.get(g.storytellerId) || [];
    if (hand.length) { g.played.set(g.storytellerId, [hand[0]]); g.clue = g.clue || 'sonho'; g.phase = 'decoy'; }
  } else if (g.id === 'devaneio' && g.phase === 'decoy') {
    const need = g.playerIds.length === 3 ? 2 : 1;
    for (const pid of g.playerIds) if (pid !== g.storytellerId && !(g.played.get(pid) || []).length) {
      g.played.set(pid, (g.hands.get(pid) || []).slice(0, need));
    }
    g.table = shuffled([...g.played.values()].flat());
    g.phase = 'vote';
    broadcast(room); return;
  } else if (g.id === 'devaneio' && g.phase === 'vote') {
    for (const pid of g.playerIds) if (pid !== g.storytellerId && !g.votes.has(pid)) {
      const options = (g.table || []).filter((c) => !(g.played.get(pid) || []).includes(c));
      if (options.length) g.votes.set(pid, rand(options));
    }
    devaneioReveal(room); return;
  } else if (g.id === 'telefone' && g.phase === 'playing') {
    for (const pid of g.playerIds) if (!g.submitted.has(pid)) telefoneSubmit(room, pid, g.step % 2 === 0 ? { type: 'drawing', strokes: [] } : { type: 'text', text: 'sem ideia' });
    return;
  } else if (g.id === 'decrypto' && g.phase === 'clues') {
    for (let t = 0; t < 2; t += 1) if (!g.clues[t]) g.clues[t] = ['tempo','esgotado','dica'];
    decryptoAdvance(room); return;
  } else if (g.id === 'decrypto' && g.phase === 'intercept') {
    for (let t = 0; t < 2; t += 1) if (!g.intercept[t]) g.intercept[t] = decryptoCode();
    decryptoAdvance(room); return;
  } else if (g.id === 'decrypto' && g.phase === 'own') {
    for (let t = 0; t < 2; t += 1) if (!g.own[t]) g.own[t] = decryptoCode();
    decryptoAdvance(room); return;
  } else if (g.id === 'desenha' && g.phase === 'choose') {
    g.word = g.choices?.[0];
    g.phase = 'drawing';
    g.startedAt = Date.now();
    g.endsAt = Date.now() + 60000;
    clearTimeout(g.timer);
    g.timer = setTimeout(() => desenhaReveal(room), 60000);
    broadcast(room); return;
  } else return;
  broadcast(room);
}
function armTurnTimer(room) {
  const g = room.game;
  const key = turnKey(g);
  if (!key) { clearTimeout(room.turnTimer); room.turnKey = null; return; }
  if (room.turnKey === key) return;
  room.turnKey = key;
  clearTimeout(room.turnTimer);
  if (g) g.turnEndsAt = Date.now() + TURN_LIMIT_MS;
  room.turnTimer = setTimeout(() => { room.turnKey = null; forceTurn(room); }, TURN_LIMIT_MS);
}

function broadcast(room) {
  armTurnTimer(room);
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
  if (g.id === 'telefone' && g.phase === 'playing') {
    for (const bot of bots) {
      if (!g.submitted.has(bot.id)) acts.push(() => {
        if (g.phase !== 'playing' || g.submitted.has(bot.id)) return;
        const chain = telefoneChainFor(g, bot.id);
        const last = chain?.entries[chain.entries.length - 1];
        if (last?.type === 'drawing') {
          const guesses = ['um bicho estranho', 'uma casa maluca', 'alguém comemorando', 'um monstro simpático', 'uma festa confusa'];
          telefoneSubmit(room, bot.id, { type: 'text', text: guesses[Math.floor(Math.random() * guesses.length)] });
        } else {
          const strokes = [];
          for (let k = 0; k < 6; k += 1) {
            const pts = [];
            let x = 0.2 + Math.random() * 0.6; let y = 0.2 + Math.random() * 0.6;
            for (let i = 0; i < 14; i += 1) { pts.push({ x, y }); x += (Math.random() - 0.5) * 0.16; y += (Math.random() - 0.5) * 0.16; }
            strokes.push({ color: bot.color, points: pts });
          }
          telefoneSubmit(room, bot.id, { type: 'drawing', strokes });
        }
      });
    }
  }
  if (g.id === 'decrypto') {
    for (const bot of bots) {
      const team = decryptoTeamOf(g, bot.id);
      if (team === null) continue;
      if (g.phase === 'clues' && g.codifiers[team] === bot.id && !g.clues[team]) {
        acts.push(() => {
          if (g.phase !== 'clues' || g.clues[team]) return;
          g.clues[team] = g.codes[team].map((n) => `dica do ${g.teamWords[team][n - 1].length}`);
          decryptoAdvance(room);
        });
      }
      if (g.phase === 'intercept' && !g.intercept[team]) {
        acts.push(() => {
          if (g.phase !== 'intercept' || g.intercept[team]) return;
          g.intercept[team] = decryptoCode();
          decryptoAdvance(room);
        });
      }
      if (g.phase === 'own' && !g.own[team] && g.codifiers[team] !== bot.id) {
        acts.push(() => {
          if (g.phase !== 'own' || g.own[team]) return;
          g.own[team] = Math.random() < 0.6 ? [...g.codes[team]] : decryptoCode();
          decryptoAdvance(room);
        });
      }
    }
  }
  if (g.id === 'stop' && g.phase === 'contest') {
    for (const bot of bots) {
      if (!g.ready?.has(bot.id)) acts.push(() => {
        if (g.phase !== 'contest') return;
        g.ready = g.ready || new Set();
        g.ready.add(bot.id);
        const connected = g.playerIds.filter((pid) =>
          [...room.players.values()].some((p) => p.id === pid && p.connected)).length;
        if (g.ready.size >= connected) stopScore(room);
        else broadcast(room);
      });
    }
  }
  if (g.id === 'ludo') {
    for (const bot of bots) {
      if (g.playerIds[g.turnIndex] === bot.id && g.phase === 'roll') acts.push(() => {
        if (g.phase === 'roll' && g.playerIds[g.turnIndex] === bot.id) ludoRoll(room, bot.id);
      });
      if (g.playerIds[g.turnIndex] === bot.id && g.phase === 'move') acts.push(() => {
        if (g.phase !== 'move' || g.playerIds[g.turnIndex] !== bot.id) return;
        const pawns = g.pawns.get(bot.id);
        const best = [...g.movable].sort((a, b) => pawns[b] - pawns[a])[0];
        ludoMove(room, bot.id, best);
      });
    }
  }
  if (g.id === 'cartas' && g.phase === 'playing') {
    for (const bot of bots) {
      if (g.playerIds[g.turnIndex] === bot.id) acts.push(() => {
        if (g.phase !== 'playing' || g.playerIds[g.turnIndex] !== bot.id) return;
        const hand = g.hands.get(bot.id);
        const top = g.discard[g.discard.length - 1];
        const idx = hand.findIndex((c) => c.color === 'preto' || c.color === g.currentColor || c.value === top.value);
        if (idx >= 0) {
          const counts = {};
          hand.forEach((c) => { if (c.color !== 'preto') counts[c.color] = (counts[c.color] || 0) + 1; });
          const color = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'vermelho';
          cartasPlay(room, bot.id, idx, color);
        } else {
          if (g.drewThisTurn) { g.drewThisTurn = false; cartasAdvance(g, 1); }
          else { cartasDraw(room, bot.id, 1); g.drewThisTurn = true; g.lastAction = `${bot.name} comprou uma carta`; }
          broadcast(room);
        }
      });
    }
  }
  if (g.id === 'velha' && g.phase === 'playing') {
    for (const bot of bots) {
      if (g.turnId === bot.id) acts.push(() => {
        if (g.phase !== 'playing' || g.turnId !== bot.id) return;
        const empty = g.board.map((v, i) => (v ? null : i)).filter((v) => v !== null);
        const mark = bot.id === g.playerIds[0] ? 'X' : 'O';
        const foe = mark === 'X' ? 'O' : 'X';
        const findWin = (m) => empty.find((cell) => {
          const copy = [...g.board]; copy[cell] = m;
          return velhaWinner(copy)?.mark === m;
        });
        const cell = findWin(mark) ?? findWin(foe) ?? (g.board[4] ? empty[Math.floor(Math.random() * empty.length)] : 4);
        velhaMove(room, bot.id, cell);
      });
    }
  }
  if (g.id === 'impostor') {
    for (const bot of bots) {
      if (g.phase === 'clue' && (g.clues.get(bot.id) || []).length < (g.clueRound || 1)) acts.push(() => {
        if (g.phase !== 'clue' || (g.clues.get(bot.id) || []).length >= (g.clueRound || 1)) return;
        const generic = ['grande', 'legal', 'comum', 'conhecido', 'antigo', 'colorido'];
        const list = g.clues.get(bot.id) || [];
        list.push(bot.id === g.impostorId
          ? generic[Math.floor(Math.random() * generic.length)]
          : ['lembra infância', 'todo mundo conhece', 'bem típico', 'fácil de imaginar'][Math.floor(Math.random() * 4)]);
        g.clues.set(bot.id, list);
        if ([...g.clues.values()].every((l) => l.length >= (g.clueRound || 1))) g.phase = 'vote';
        broadcast(room);
      });
      if (g.phase === 'vote' && !g.votes.has(bot.id)) acts.push(() => {
        if (g.phase !== 'vote' || g.votes.has(bot.id)) return;
        const others = g.playerIds.filter((pid) => pid !== bot.id);
        g.votes.set(bot.id, others[Math.floor(Math.random() * others.length)]);
        if (g.votes.size >= g.playerIds.length) impostorReveal(room);
        else broadcast(room);
      });
      if (g.phase === 'guess' && bot.id === g.impostorId) acts.push(() => {
        if (g.phase !== 'guess') return;
        g.phase = 'reveal';
        broadcast(room);
      });
    }
  }
  if (g.id === 'devaneio') {
    for (const bot of bots) {
      if (g.phase === 'clue' && bot.id === g.storytellerId) acts.push(() => {
        const hand = g.hands.get(bot.id) || [];
        if (!hand.length) return;
        const card = hand[Math.floor(Math.random() * hand.length)];
        g.hands.set(bot.id, hand.filter((c) => c !== card));
        g.played.set(bot.id, [...(g.played.get(bot.id) || []), card]);
        g.clue = BOT_CLUES[Math.floor(Math.random() * BOT_CLUES.length)];
        g.phase = 'decoy';
        broadcast(room);
      });
      if (g.phase === 'decoy' && bot.id !== g.storytellerId && (g.played.get(bot.id) || []).length < devaneioDecoysNeeded(g)) acts.push(() => {
        const hand = g.hands.get(bot.id) || [];
        if (!hand.length) return;
        const card = hand[Math.floor(Math.random() * hand.length)];
        g.hands.set(bot.id, hand.filter((c) => c !== card));
        g.played.set(bot.id, [...(g.played.get(bot.id) || []), card]);
        if (devaneioTableReady(g)) {
          g.table = shuffled([...g.played.values()].flat());
          g.phase = 'vote';
        }
        broadcast(room);
      });
      if (g.phase === 'vote' && bot.id !== g.storytellerId && !g.votes.has(bot.id)) acts.push(() => {
        const options = g.table.filter((c) => !(g.played.get(bot.id) || []).includes(c));
        if (!options.length) return;
        g.votes.set(bot.id, options[Math.floor(Math.random() * options.length)]);
        if (g.votes.size >= g.playerIds.length - 1) devaneioReveal(room);
        else broadcast(room);
      });
    }
  }
  if (g.id === 'desenha') {
    for (const bot of bots) {
      if (g.phase === 'choose' && bot.id === g.drawerId) acts.push(() => {
        if (g.phase !== 'choose') return;
        g.word = g.choices[0];
        g.phase = 'drawing';
        g.startedAt = Date.now();
        g.endsAt = Date.now() + 60000;
        wsSend(room.hostSocket, { type: 'player:draw', playerId: bot.id, points: [], clear: true });
        // rabisco do bot
        for (let k = 0; k < 5; k += 1) {
          const pts = [];
          let x = 0.2 + Math.random() * 0.6; let y = 0.2 + Math.random() * 0.6;
          for (let i = 0; i < 12; i += 1) { pts.push({ x, y }); x += (Math.random() - 0.5) * 0.18; y += (Math.random() - 0.5) * 0.18; }
          wsSend(room.hostSocket, { type: 'player:draw', playerId: bot.id, points: pts, color: bot.color });
        }
        broadcast(room);
        clearTimeout(g.timer);
        g.timer = setTimeout(() => desenhaReveal(room), 60000);
      });
      if (g.phase === 'drawing' && bot.id !== g.drawerId && !g.guessed.has(bot.id)) acts.push(() => {
        if (g.phase !== 'drawing' || g.guessed.has(bot.id)) return;
        if (Math.random() < 0.5) {
          g.guessed.add(bot.id);
          const points = 200;
          g.scores.set(bot.id, (g.scores.get(bot.id) || 0) + points);
          g.lastPoints[bot.id] = points;
          g.scores.set(g.drawerId, (g.scores.get(g.drawerId) || 0) + 100);
          g.lastPoints[g.drawerId] = (g.lastPoints[g.drawerId] || 0) + 100;
          g.guesses.push({ playerId: bot.id, text: 'acertou! 🎉', correct: true });
          broadcast(room);
          if (g.guessed.size >= g.playerIds.length - 1) desenhaReveal(room);
        } else {
          g.guesses.push({ playerId: bot.id, text: DRAW_WORDS[Math.floor(Math.random() * DRAW_WORDS.length)], correct: false });
          broadcast(room);
        }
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
          const streak = (g.streaks?.get(player.id) || 0) + 1;
          g.streaks?.set(player.id, streak);
          const diffBonus = g.current[4] === 'dificil' ? 300 : g.current[4] === 'medio' ? 150 : 0;
          const isFinal = g.index === g.questions.length - 1;
          const points = (500 + Math.max(0, Math.round(500 * (1 - elapsed / (g.timeLimit * 1000))))
            + diffBonus + Math.min(400, (streak - 1) * 100)) * (isFinal ? 2 : 1);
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
    setTimeout(() => { if (room.game === g) scheduleBots(room); }, acts.length * 900 + 600);
  }, g.id === 'decrypto' && (g.phase === 'intercept' || g.phase === 'own') ? 12000 : 1400);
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
        else if (room.selectedGame === 'desenha') startDesenha(room);
        else if (room.selectedGame === 'impostor') startImpostor(room);
        else if (room.selectedGame === 'velha') startVelha(room);
        else if (room.selectedGame === 'cartas') startCartas(room);
        else if (room.selectedGame === 'ludo') startLudo(room);
        else if (room.selectedGame === 'telefone') startTelefone(room);
        else if (room.selectedGame === 'decrypto') startDecrypto(room);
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
      if (message.type === 'tv:decrypto-next') {
        const g = room.game;
        if (g?.id === 'decrypto' && g.phase === 'reveal') {
          g.round += 1;
          g.codifiers = [g.teams[0][(g.round - 1) % g.teams[0].length], g.teams[1][(g.round - 1) % g.teams[1].length]];
          g.codes = [decryptoCode(), decryptoCode()];
          g.clues = [null, null]; g.intercept = [null, null]; g.own = [null, null];
          g.phase = 'clues';
          broadcast(room);
        }
      }
      if (message.type === 'tv:telefone-next') {
        const g = room.game;
        if (g?.id === 'telefone' && g.phase === 'reveal') {
          const chain = g.chains[g.revealChain];
          if (g.revealStep < chain.entries.length - 1) g.revealStep += 1;
          else if (g.revealChain < g.chains.length - 1) { g.revealChain += 1; g.revealStep = 0; }
          else g.phase = 'finished';
          broadcast(room);
        }
      }
      if (message.type === 'tv:velha-next') {
        const g = room.game;
        if (g?.id === 'velha' && g.phase === 'round-end') {
          g.round += 1;
          if (g.queue && g.queue.length) {
            const loser = g.winnerId ? g.playerIds.find((pid) => pid !== g.winnerId) : g.playerIds[1];
            const challenger = g.queue.shift();
            g.queue.push(loser);
            g.playerIds = g.winnerId ? [g.winnerId, challenger] : [g.playerIds[0], challenger];
          }
          g.board = Array(9).fill(null);
          g.winnerId = null; g.winLine = [];
          g.turnId = g.playerIds[g.round % 2];
          g.phase = 'playing';
          broadcast(room);
        }
      }
      if (message.type === 'tv:impostor-more-clues') {
        const g = room.game;
        if (g?.id === 'impostor' && g.phase === 'vote' && (g.clueRound || 1) < 3) {
          g.clueRound = (g.clueRound || 1) + 1;
          g.votes = new Map();
          g.phase = 'clue';
          broadcast(room);
        }
      }
      if (message.type === 'tv:impostor-next') {
        const g = room.game;
        if (g?.id === 'impostor' && g.phase === 'reveal') {
          if (g.round >= g.totalRounds) { g.phase = 'finished'; broadcast(room); }
          else { g.round += 1; impostorRound(room); }
        }
      }
      if (message.type === 'tv:desenha-next') {
        const g = room.game;
        if (g?.id === 'desenha' && g.phase === 'reveal') {
          if (g.round >= g.totalRounds) { g.phase = 'finished'; broadcast(room); }
          else { g.round += 1; desenhaRound(room); }
        }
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
        && choice >= 0 && choice < g.options.length && !g.answers.has(player.id)) {
        g.answers.set(player.id, choice);
        if (!g.scores.has(player.id)) g.scores.set(player.id, 0);
        if (choice === g.correctIndex) {
          const elapsed = Date.now() - g.startedAt;
          const streak = (g.streaks?.get(player.id) || 0) + 1;
          g.streaks?.set(player.id, streak);
          const diffBonus = g.current[4] === 'dificil' ? 300 : g.current[4] === 'medio' ? 150 : 0;
          const isFinal = g.index === g.questions.length - 1;
          const points = (500 + Math.max(0, Math.round(500 * (1 - elapsed / (g.timeLimit * 1000))))
            + diffBonus + Math.min(400, (streak - 1) * 100)) * (isFinal ? 2 : 1);
          g.scores.set(player.id, g.scores.get(player.id) + points);
          g.lastPoints[player.id] = points;
        } else {
          g.streaks?.set(player.id, 0);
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
        g.played.set(player.id, [...(g.played.get(player.id) || []), card]);
        g.clue = String(message.clue || '').replace(/[<>]/g, '').trim().slice(0, 60) || '…';
        g.phase = 'decoy';
        broadcast(room);
      }
    }
    if (message.type === 'player:devaneio-play') {
      const g = room.game;
      const card = Number(message.card);
      if (g?.id === 'devaneio' && g.phase === 'decoy' && player.id !== g.storytellerId
        && g.playerIds.includes(player.id) && (g.played.get(player.id) || []).length < devaneioDecoysNeeded(g)
        && g.hands.get(player.id)?.includes(card)) {
        g.hands.set(player.id, g.hands.get(player.id).filter((c) => c !== card));
        g.played.set(player.id, [...(g.played.get(player.id) || []), card]);
        if (devaneioTableReady(g)) {
          g.table = shuffled([...g.played.values()].flat());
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
        && g.table.includes(card) && !(g.played.get(player.id) || []).includes(card)) {
        g.votes.set(player.id, card);
        if (g.votes.size >= g.playerIds.length - 1) devaneioReveal(room);
        else broadcast(room);
      }
    }

    if (message.type === 'player:telefone-text') {
      const text = String(message.text || '').replace(/[<>]/g, '').trim().slice(0, 80);
      if (text) telefoneSubmit(room, player.id, { type: 'text', text });
    }
    if (message.type === 'player:telefone-drawing') {
      const strokes = (Array.isArray(message.strokes) ? message.strokes : []).slice(0, 120).map((stroke) => ({
        color: COLORS.includes(stroke?.color) || /^#[0-9a-f]{6}$/i.test(stroke?.color || '') ? stroke.color : '#1e293b',
        points: (Array.isArray(stroke?.points) ? stroke.points : []).slice(0, 400).map((pt) => ({
          x: Math.max(0, Math.min(1, Number(pt?.x) || 0)),
          y: Math.max(0, Math.min(1, Number(pt?.y) || 0)),
        })),
      })).filter((stroke) => stroke.points.length > 1);
      telefoneSubmit(room, player.id, { type: 'drawing', strokes });
    }
    if (message.type === 'player:decrypto-clues') {
      const g = room.game;
      const team = g?.id === 'decrypto' ? decryptoTeamOf(g, player.id) : null;
      if (g?.id === 'decrypto' && g.phase === 'clues' && team !== null
        && g.codifiers[team] === player.id && !g.clues[team]) {
        const clues = (Array.isArray(message.clues) ? message.clues : [])
          .slice(0, 3).map((c) => String(c || '').replace(/[<>]/g, '').trim().slice(0, 30));
        const used = new Set(g.history.filter((h) => h.team === team)
          .flatMap((h) => h.clues.map((c) => normalizeWord(c))));
        const validClues = clues.length === 3 && clues.every(Boolean)
          && clues.every((c) => !used.has(normalizeWord(c)))
          && clues.every((c) => !g.teamWords[team].some((w) => normalizeWord(w) === normalizeWord(c)));
        if (validClues) {
          g.clues[team] = clues;
          decryptoAdvance(room);
        }
      }
    }
    if (message.type === 'player:decrypto-guess') {
      const g = room.game;
      const team = g?.id === 'decrypto' ? decryptoTeamOf(g, player.id) : null;
      const guess = (Array.isArray(message.guess) ? message.guess : []).slice(0, 3).map(Number);
      const valid = guess.length === 3 && new Set(guess).size === 3
        && guess.every((n) => n >= 1 && n <= 4);
      if (g?.id === 'decrypto' && team !== null && valid) {
        if (g.phase === 'intercept' && g.round > 1 && !g.intercept[team]) {
          g.intercept[team] = guess;
          decryptoAdvance(room);
        } else if (g.phase === 'intercept' && g.round === 1) {
          g.intercept[team] = guess;
          if (g.intercept[0] && g.intercept[1]) { g.phase = 'own'; }
          broadcast(room);
        } else if (g.phase === 'own' && !g.own[team] && g.codifiers[team] !== player.id) {
          g.own[team] = guess;
          decryptoAdvance(room);
        }
      }
    }
    if (message.type === 'player:ludo-roll') ludoRoll(room, player.id);
    if (message.type === 'player:ludo-move') ludoMove(room, player.id, Number(message.pawn));
    if (message.type === 'player:cartas-play') {
      cartasPlay(room, player.id, Number(message.index), message.color);
    }
    if (message.type === 'player:cartas-draw') {
      const g = room.game;
      if (g?.id === 'cartas' && g.phase === 'playing' && g.playerIds[g.turnIndex] === player.id) {
        if (g.drewThisTurn) {
          g.drewThisTurn = false;
          g.lastAction = `${player.name} passou a vez`;
          cartasAdvance(g, 1);
        } else {
          cartasDraw(room, player.id, 1);
          g.drewThisTurn = true;
          g.lastAction = `${player.name} comprou uma carta`;
        }
        broadcast(room);
      }
    }
    if (message.type === 'player:velha-move') {
      velhaMove(room, player.id, Number(message.cell));
    }
    if (message.type === 'player:impostor-clue') {
      const g = room.game;
      const text = String(message.text || '').replace(/[<>]/g, '').trim().slice(0, 24);
      if (g?.id === 'impostor' && g.phase === 'clue' && g.playerIds.includes(player.id)
        && (g.clues.get(player.id) || []).length < (g.clueRound || 1) && text) {
        const list = g.clues.get(player.id) || [];
        list.push(text);
        g.clues.set(player.id, list);
        if ([...g.clues.values()].every((l) => l.length >= (g.clueRound || 1))) g.phase = 'vote';
        broadcast(room);
      }
    }
    if (message.type === 'player:impostor-vote') {
      const g = room.game;
      if (g?.id === 'impostor' && g.phase === 'vote' && g.playerIds.includes(player.id)
        && g.playerIds.includes(message.target) && message.target !== player.id
        && !g.votes.has(player.id)) {
        g.votes.set(player.id, message.target);
        if (g.votes.size >= g.playerIds.length) impostorReveal(room);
        else broadcast(room);
      }
    }
    if (message.type === 'player:impostor-guess') {
      const g = room.game;
      const text = String(message.text || '').trim().slice(0, 30);
      if (g?.id === 'impostor' && g.phase === 'guess' && player.id === g.impostorId && text) {
        if (normalizeWord(text) === normalizeWord(g.word)) {
          g.scores.set(player.id, (g.scores.get(player.id) || 0) + 2);
          g.lastPoints[player.id] = (g.lastPoints[player.id] || 0) + 2;
          g.impostorGuessed = true;
        }
        g.phase = 'reveal';
        broadcast(room);
      }
    }
    if (message.type === 'player:desenha-choose') {
      const g = room.game;
      if (g?.id === 'desenha' && g.phase === 'choose' && player.id === g.drawerId
        && g.choices.includes(message.word)) {
        g.word = message.word;
        g.phase = 'drawing';
        g.startedAt = Date.now();
        g.endsAt = Date.now() + 60000;
        wsSend(room.hostSocket, { type: 'player:draw', playerId: player.id, points: [], clear: true });
        broadcast(room);
        clearTimeout(g.timer);
        g.timer = setTimeout(() => desenhaReveal(room), 60000);
      }
    }
    if (message.type === 'player:desenha-guess') {
      const g = room.game;
      const text = String(message.text || '').replace(/[<>]/g, '').trim().slice(0, 30);
      if (g?.id === 'desenha' && g.phase === 'drawing' && player.id !== g.drawerId
        && g.playerIds.includes(player.id) && !g.guessed.has(player.id) && text) {
        if (normalizeWord(text) === normalizeWord(g.word)) {
          g.guessed.add(player.id);
          const elapsed = Date.now() - g.startedAt;
          const points = 100 + Math.max(0, Math.round(400 * (1 - elapsed / 60000)));
          g.scores.set(player.id, (g.scores.get(player.id) || 0) + points);
          g.lastPoints[player.id] = points;
          g.scores.set(g.drawerId, (g.scores.get(g.drawerId) || 0) + 100);
          g.lastPoints[g.drawerId] = (g.lastPoints[g.drawerId] || 0) + 100;
          g.guesses.push({ playerId: player.id, text: 'acertou! 🎉', correct: true });
          broadcast(room);
          if (g.guessed.size >= g.playerIds.length - 1) desenhaReveal(room);
        } else {
          g.guesses.push({ playerId: player.id, text, correct: false });
          broadcast(room);
        }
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

    if (message.type === 'player:stop-ready') {
      const g = room.game;
      if (g?.id === 'stop' && g.phase === 'contest' && g.playerIds.includes(player.id)) {
        g.ready = g.ready || new Set();
        if (g.ready.has(player.id)) g.ready.delete(player.id); else g.ready.add(player.id);
        const connected = g.playerIds.filter((pid) =>
          [...room.players.values()].some((p) => p.id === pid && p.connected)).length;
        if (g.ready.size >= connected) stopScore(room);
        else broadcast(room);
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
      const g = room.game;
      if (g?.id === 'cartas' && g.phase === 'playing' && g.playerIds[g.turnIndex] === player.id) {
        g.drewThisTurn = false;
        g.lastAction = `${player.name} desconectou — vez passada`;
        cartasAdvance(g, 1);
      }
      if (g?.id === 'velha' && g.phase === 'playing' && g.turnId === player.id) {
        const other = g.playerIds.find((pid) => pid !== player.id);
        g.winnerId = other;
        g.scores.set(other, (g.scores.get(other) || 0) + 1);
        g.phase = g.scores.get(other) >= 3 ? 'finished' : 'round-end';
      }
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
