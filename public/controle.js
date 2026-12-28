'use strict';
document.addEventListener('click', (e) => {
  if (e.target.closest('button')) window.FliperamaSound?.play('click');
});

const COLORS = ['#38bdf8', '#fbbf24', '#e879f9', '#22c55e', '#fb7185', '#a78bfa', '#f97316', '#2dd4bf', '#34d399', '#fb923c', '#c084fc', '#14b8a6', '#fda4af', '#60a5fa', '#a3e635', '#ec4899'];
const SYMBOLS = ['▲', '●', '■', '◆', '★', '♥', '✦', '⬟'];
const AVATARS = [
  { id: 'monstro-azul', name: 'Bibo', color: '#38bdf8' },
  { id: 'monstro-amarelo', name: 'Dourado', color: '#fbbf24' },
  { id: 'monstro-rosa', name: 'Pipoca', color: '#e879f9' },
  { id: 'monstro-verde', name: 'Folhinha', color: '#22c55e' },
  { id: 'monstro-vermelho', name: 'Soneca', color: '#fb7185' },
  { id: 'monstro-roxo', name: 'Estrela', color: '#a78bfa' },
  { id: 'monstro-laranja', name: 'Sardas', color: '#f97316' },
  { id: 'monstro-turquesa', name: 'Maré', color: '#2dd4bf' },
  { id: 'monstro-asinha', name: 'Asinha', color: '#34d399' },
  { id: 'monstro-reizinho', name: 'Reizinho', color: '#fb923c' },
  { id: 'monstro-orelhudo', name: 'Orelhudo', color: '#c084fc' },
  { id: 'monstro-mergulho', name: 'Mergulho', color: '#14b8a6' },
  { id: 'monstro-florzinha', name: 'Florzinha', color: '#fda4af' },
  { id: 'monstro-faisca', name: 'Faísca', color: '#60a5fa' },
  { id: 'monstro-explorador', name: 'Explorador', color: '#a3e635' },
  { id: 'monstro-coracao', name: 'Coração', color: '#ec4899' },
];
const avatarSrc = (id) => window.MONSTER_AVATARS[id] || window.MONSTER_AVATARS['monstro-azul'];
const GAME_STYLE = {
  kart: { color: '#ef4444', detail: 'Primeira pessoa · 3 voltas' },
  arena: { color: '#7c3aed', detail: 'Bombas e monstros' },
  golfe: { color: '#22c55e', detail: '9 buracos simultâneos' },
  boliche: { color: '#06b6d4', detail: 'Deslize e efeito' },
  desenha: { color: '#ec4899', detail: 'Um desenha, todos adivinham' },
  stop: { color: '#14b8a6', detail: 'Letra e categorias' },
  quiz: { color: '#3b82f6', detail: '10 perguntas rápidas' },
};

const els = {
  status: document.querySelector('#phoneStatus'),
  ping: document.querySelector('#ping'),
  joinPanel: document.querySelector('#joinPanel'),
  lobbyPanel: document.querySelector('#lobbyPanel'),
  testPanel: document.querySelector('#testPanel'),
  gamePanel: document.querySelector('#gamePanel'),
  gameContent: document.querySelector('#gameContent'),
  codeInput: document.querySelector('#codeInput'),
  nameInput: document.querySelector('#nameInput'),
  avatarOptions: document.querySelector('#avatarOptions'),
  joinButton: document.querySelector('#joinButton'),
  joinError: document.querySelector('#joinError'),
  profileAvatar: document.querySelector('#profileAvatar'),
  profileName: document.querySelector('#profileName'),
  profileMeta: document.querySelector('#profileMeta'),
  editProfile: document.querySelector('#editProfile'),
  hostChoice: document.querySelector('#hostChoice'),
  phoneWheel: document.querySelector('#phoneWheel'),
  phoneWheelSymbol: document.querySelector('#phoneWheelSymbol'),
  steerLabel: document.querySelector('#steerLabel'),
  leftButton: document.querySelector('#leftButton'),
  rightButton: document.querySelector('#rightButton'),
  tiltButton: document.querySelector('#tiltButton'),
  brakeButton: document.querySelector('#brakeButton'),
  itemButton: document.querySelector('#itemButton'),
  turboButton: document.querySelector('#turboButton'),
  testTitle: document.querySelector('#testTitle'),
  testChips: document.querySelector('#testChips'),
};

const savedProfile = JSON.parse(localStorage.getItem('fliperama-profile') || '{}');
const profile = {
  name: savedProfile.name || '',
  color: COLORS.includes(savedProfile.color) ? savedProfile.color : COLORS[0],
  symbol: SYMBOLS.includes(savedProfile.symbol) ? savedProfile.symbol : SYMBOLS[0],
  avatar: AVATARS.some((a) => a.id === savedProfile.avatar) ? savedProfile.avatar : 'monstro-azul',
};
let token = localStorage.getItem('fliperama-token') || '';
let socket = null;
let state = null;
let playerId = null;
let joined = false;
let reconnectTimer = null;
let pingTimer = null;
let latencyMs = null;
let inputSeq = 0;
let tiltEnabled = false;
let tiltZero = null;
const input = { steer: 0, brake: false, item: false, turbo: false };
let testGame = 'kart';
const TEST_TITLES = {
  kart: 'Volante do Kart', arena: 'Joystick da Arena', golfe: 'Mira do Mini Golfe',
  boliche: 'Lançamento do Boliche', desenha: 'Desenha Aí', stop: 'Stop Relâmpago', quiz: 'Botões do Quiz',
};
const lab = { joyX: 0, joyY: 0, bomb: false, kick: false, aim: 0, power: 0, shot: false,
  position: 0, spin: 0, throwPower: 0, thrown: false, answer: '', words: [], stopped: false };

const params = new URLSearchParams(location.search);
els.codeInput.value = (params.get('sala') || localStorage.getItem('fliperama-room') || '').replace(/\D/g, '').slice(0, 4);
els.nameInput.value = profile.name;

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[char]));
}

function saveProfile() {
  profile.name = els.nameInput.value.trim().slice(0, 18);
  localStorage.setItem('fliperama-profile', JSON.stringify(profile));
}

function renderOptions() {
  els.avatarOptions.innerHTML = AVATARS.map((avatar) => `
    <button type="button" data-avatar="${avatar.id}" class="${avatar.id === profile.avatar ? 'selected' : ''}" aria-label="Escolher monstrinho"><img src="${avatarSrc(avatar.id)}" alt=""></button>`).join('');

  els.avatarOptions.querySelectorAll('[data-avatar]').forEach((button) => {
    button.addEventListener('click', () => { profile.avatar = button.dataset.avatar; const chosen = AVATARS.find((a) => a.id === profile.avatar); if (chosen) profile.color = chosen.color; saveProfile(); renderOptions(); });
  });
}

function wsUrl() {
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${location.host}/ws`;
}

function send(message) {
  if (socket && socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
}

function currentPlayer() {
  return state?.players.find((player) => player.id === playerId) || null;
}

function showPanel(name) {
  els.joinPanel.classList.toggle('hidden', name !== 'join');
  els.lobbyPanel.classList.toggle('hidden', name !== 'lobby');
  els.testPanel.classList.toggle('hidden', name !== 'test');
  els.gamePanel.classList.toggle('hidden', name !== 'game');
}
let quizChoice = null;
let quizQuestionIndex = -1;
let devaneioChoice = null;
let devaneioRoundSeen = -1;
function openCardZoom(card, actionLabel, onChoose) {
  document.querySelector('#cardZoom')?.remove();
  const zoom = document.createElement('div');
  zoom.id = 'cardZoom';
  zoom.className = 'card-zoom';
  zoom.innerHTML = `
    <button class="card-zoom-close" type="button" aria-label="Fechar">✕</button>
    <img src="${window.DEVANEIO_CARDS[card]}" alt="">
    ${actionLabel ? `<button class="primary-button big card-zoom-choose" type="button">${actionLabel}</button>` : ''}`;
  document.body.appendChild(zoom);
  zoom.querySelector('.card-zoom-close').addEventListener('click', () => zoom.remove());
  zoom.addEventListener('click', (e) => { if (e.target === zoom) zoom.remove(); });
  zoom.querySelector('.card-zoom-choose')?.addEventListener('click', () => {
    zoom.remove();
    onChoose();
  });
}
function renderDevaneioPanel(g) {
  if (g.round !== devaneioRoundSeen) { devaneioRoundSeen = g.round; devaneioChoice = null; }
  const nameOf = (id) => state.players.find((p) => p.id === id)?.name || 'Jogador';
  const myScore = g.scores.find((row) => row.playerId === playerId)?.score || 0;
  const isStoryteller = playerId === g.storytellerId;
  const head = `<h2 class="game-title">🌙 Devaneio</h2>
    <p class="hint center">Rodada ${g.round} · seus pontos: <strong>${myScore}</strong></p>`;
  if (g.phase === 'finished') {
    const place = g.scores.findIndex((row) => row.playerId === playerId) + 1;
    els.gameContent.innerHTML = `${head}<p class="quiz-phone-status">${place === 1 ? '🏆 Você sonhou melhor!' : `Você ficou em ${place}º`}</p>
      <p class="hint center">Olhe para a TV para ver o resultado.</p>`;
    return;
  }
  if (g.phase === 'clue') {
    if (!isStoryteller) {
      els.gameContent.innerHTML = `${head}<p class="quiz-phone-status">💭 ${nameOf(g.storytellerId)} está sonhando…</p>
        <p class="hint center">Aguarde a dica aparecer na TV.</p>`;
      return;
    }
    if (els.gameContent.dataset.devaneioClue === String(g.round)
      && document.querySelector('#clueInput')) {
      els.gameContent.querySelectorAll('[data-dream-card]').forEach((b) =>
        b.classList.toggle('selected', Number(b.dataset.dreamCard) === devaneioChoice));
      return;
    }
    els.gameContent.dataset.devaneioClue = String(g.round);
    els.gameContent.innerHTML = `${head}
      <p class="quiz-phone-status">Sua vez de sonhar! Toque numa carta para ver maior.</p>
      <div class="dream-hand">${g.hand.map((card) => `
        <button type="button" data-dream-card="${card}" class="${devaneioChoice === card ? 'selected' : ''}">
          <img src="${window.DEVANEIO_CARDS[card]}" alt=""></button>`).join('')}</div>
      <input id="clueInput" class="clue-input" maxlength="60" placeholder="Sua dica… ex.: domingo de manhã">
      <button id="clueSend" class="primary-button big" type="button">Enviar dica</button>`;
    els.gameContent.querySelectorAll('[data-dream-card]').forEach((b) =>
      b.addEventListener('click', () => {
        const card = Number(b.dataset.dreamCard);
        openCardZoom(card, 'Escolher essa carta', () => {
          devaneioChoice = card;
          navigator.vibrate?.(20);
          renderDevaneioPanel(g);
        });
      }));
    document.querySelector('#clueSend').addEventListener('click', () => {
      if (devaneioChoice === null) { alert('Escolha uma carta primeiro.'); return; }
      const clue = document.querySelector('#clueInput').value.trim();
      if (!clue) { alert('Escreva uma dica.'); return; }
      send({ type: 'player:devaneio-clue', card: devaneioChoice, clue });
    });
    return;
  }
  delete els.gameContent.dataset.devaneioClue;
  if (g.phase === 'decoy') {
    if (isStoryteller || (g.myCards || []).length >= (g.playerCount === 3 ? 2 : 1)) {
      els.gameContent.innerHTML = `${head}<p class="quiz-phone-status">“${g.clue}”</p>
        <p class="hint center">${g.playedCount} de ${g.playerCount} cartas na mesa. Aguardando a turma…</p>`;
      return;
    }
    els.gameContent.innerHTML = `${head}
      <p class="quiz-phone-status">“${g.clue}”</p>
      <p class="hint center">Escolha uma carta sua que combine com a dica:</p>
      <div class="dream-hand">${g.hand.map((card) => `
        <button type="button" data-dream-play="${card}"><img src="${window.DEVANEIO_CARDS[card]}" alt=""></button>`).join('')}</div>`;
    els.gameContent.querySelectorAll('[data-dream-play]').forEach((b) =>
      b.addEventListener('click', () => {
        const card = Number(b.dataset.dreamPlay);
        openCardZoom(card, 'Jogar essa carta', () => {
          navigator.vibrate?.(30);
          send({ type: 'player:devaneio-play', card });
        });
      }));
    return;
  }
  if (g.phase === 'vote') {
    if (isStoryteller || g.myVote !== null) {
      els.gameContent.innerHTML = `${head}<p class="quiz-phone-status">“${g.clue}”</p>
        <p class="hint center">${g.voteCount} de ${g.playerCount - 1} votos. Olhe para a TV!</p>`;
      return;
    }
    els.gameContent.innerHTML = `${head}
      <p class="quiz-phone-status">Qual é a carta de ${nameOf(g.storytellerId)}?</p>
      <div class="dream-hand">${g.table.map((card) => `
        <button type="button" data-dream-vote="${card}" class="${(g.myCards || []).includes(card) ? 'own-card' : ''}">
          <img src="${window.DEVANEIO_CARDS[card]}" alt=""></button>`).join('')}</div>
      <p class="hint center">Toque para ver maior. Sua carta está apagada — não vale votar nela.</p>`;
    els.gameContent.querySelectorAll('[data-dream-vote]').forEach((b) =>
      b.addEventListener('click', () => {
        const card = Number(b.dataset.dreamVote);
        openCardZoom(card, (g.myCards || []).includes(card) ? null : 'Votar nessa carta', () => {
          navigator.vibrate?.(30);
          send({ type: 'player:devaneio-vote', card });
        });
      }));
    return;
  }
  const myPoints = g.lastPoints[playerId] || 0;
  els.gameContent.innerHTML = `${head}
    <p class="quiz-phone-status">${myPoints > 0 ? `✨ +${myPoints} pontos!` : 'Nada dessa vez…'}</p>
    <p class="hint center">Olhe para a TV para ver de quem era cada carta.</p>`;
}
let stopRoundSeen = -1;
let stopSubmitted = false;
let stopContests = new Set();
function renderStopPanel(g) {
  if (g.round !== stopRoundSeen) { stopRoundSeen = g.round; stopSubmitted = false; stopContests = new Set(); }
  const nameOf = (id) => state.players.find((p) => p.id === id)?.name || 'Jogador';
  const myScore = g.scores.find((row) => row.playerId === playerId)?.score || 0;
  const head = `<h2 class="game-title">⚡ Stop Relâmpago</h2>
    <p class="hint center">Rodada ${g.round} de ${g.totalRounds} · letra <strong style="font-size:26px;color:#fbbf24">${g.letter}</strong> · seus pontos: <strong>${myScore}</strong></p>`;
  if (g.phase === 'setup') {
    els.gameContent.innerHTML = `<h2 class="game-title">⚡ Stop Relâmpago</h2>
      <p class="quiz-phone-status">O anfitrião está escolhendo os temas…</p>
      <p class="hint center">Prepare os dedos!</p>`;
    return;
  }
  if (g.phase === 'finished') {
    const place = g.scores.findIndex((row) => row.playerId === playerId) + 1;
    els.gameContent.innerHTML = `${head}<p class="quiz-phone-status">${place === 1 ? '🏆 Você foi o mais rápido!' : `Você ficou em ${place}º`}</p>`;
    return;
  }
  if (g.phase === 'writing') {
    if (stopSubmitted) {
      els.gameContent.innerHTML = `${head}<p class="quiz-phone-status">✅ Entregue!</p>
        <p class="hint center">${g.answeredCount} de ${g.playerCount} já entregaram. Olhe para a TV!</p>`;
      return;
    }
    if (els.gameContent.dataset.stopRound === String(g.round)) return;
    els.gameContent.dataset.stopRound = String(g.round);
    els.gameContent.innerHTML = `${head}
      ${g.categories.map((cat, i) => `
        <div class="stop-field"><label>${cat} com ${g.letter}</label>
        <input data-stop-field="${i}" autocomplete="off" placeholder="${g.letter}…"></div>`).join('')}
      <button id="stopSend" class="stop-big" type="button">STOP!</button>
      <p class="hint center">Preencha tudo e aperte STOP para encerrar a rodada.</p>`;
    const fields = [...els.gameContent.querySelectorAll('[data-stop-field]')];
    fields.forEach((field, i) => {
      field.addEventListener('input', () => field.classList.toggle('filled', field.value.trim().length > 1));
      field.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); if (fields[i + 1]) fields[i + 1].focus(); }
      });
    });
    document.querySelector('#stopSend').addEventListener('click', () => {
      const words = fields.map((f) => f.value.trim());
      const stopped = words.every((w) => w.length > 1);
      stopSubmitted = true;
      delete els.gameContent.dataset.stopRound;
      navigator.vibrate?.([40, 40, 80]);
      send({ type: 'player:stop-submit', words, stopped });
      renderStopPanel(g);
    });
    return;
  }
  delete els.gameContent.dataset.stopRound;
  if (g.phase === 'contest') {
    const others = g.scores.map((r) => r.playerId).filter((pid) => pid !== playerId);
    els.gameContent.innerHTML = `${head}
      <p class="quiz-phone-status">🚫 contesta · ⚠️ fora do dicionário, toque para salvar 💾</p>
      ${others.map((pid) => `<p class="hint"><strong>${nameOf(pid)}</strong></p>
        ${g.categories.map((cat, i) => {
          const word = g.answers[pid]?.[i] || '—';
          const key = `${pid}:${i}`;
          const suspect = (g.suspects || []).includes(key);
          return `<button type="button" class="contest-word ${stopContests.has(key) ? 'mine' : ''}" data-contest="${key}">
            ${cat}: <strong>${word}</strong>${suspect ? ' ⚠️ fora do dicionário — toque para salvar 💾' : ''}${g.contestCounts[key] ? ` · ${suspect ? '💾' : '🚫'}${g.contestCounts[key]}` : ''}</button>`;
        }).join('')}`).join('')}
      <button id="stopReady" class="primary-button big" type="button">${g.myReady ? '✓ Pronto! Toque para voltar' : 'Estou pronto ✓'} (${g.readyCount} de ${g.playerCount})</button>`;
    document.querySelector('#stopReady')?.addEventListener('click', () => {
      navigator.vibrate?.(30);
      send({ type: 'player:stop-ready' });
    });
    els.gameContent.querySelectorAll('[data-contest]').forEach((b) =>
      b.addEventListener('click', () => {
        const key = b.dataset.contest;
        if (stopContests.has(key)) stopContests.delete(key); else stopContests.add(key);
        navigator.vibrate?.(25);
        send({ type: 'player:stop-contest', key });
      }));
    return;
  }
  const myPoints = g.lastPoints[playerId] || 0;
  els.gameContent.innerHTML = `${head}
    <p class="quiz-phone-status">${myPoints > 0 ? `⚡ +${myPoints} pontos!` : 'Nada dessa vez…'}</p>
    <p class="hint center">Olhe para a TV para ver as respostas.</p>`;
}
let desenhaRoundSeen = -1;
let desenhaColor = '#1e293b';
let drawStrokesPhone = [];
function renderDesenhaPanel(g) {
  const nameOf = (id) => state.players.find((p) => p.id === id)?.name || 'Jogador';
  const myScore = g.scores.find((row) => row.playerId === playerId)?.score || 0;
  const isDrawer = playerId === g.drawerId;
  const head = `<h2 class="game-title">✏️ Desenha Aí</h2>
    <p class="hint center">Rodada ${g.round} de ${g.totalRounds} · seus pontos: <strong>${myScore}</strong></p>`;
  if (g.round !== desenhaRoundSeen) {
    desenhaRoundSeen = g.round;
    drawStrokesPhone = [];
    delete els.gameContent.dataset.desenhaDraw;
    delete els.gameContent.dataset.desenhaGuess;
  }
  if (g.phase === 'finished') {
    const place = g.scores.findIndex((row) => row.playerId === playerId) + 1;
    els.gameContent.innerHTML = `${head}<p class="quiz-phone-status">${place === 1 ? '🏆 Você desenhou melhor!' : `Você ficou em ${place}º`}</p>`;
    return;
  }
  if (g.phase === 'choose') {
    if (!isDrawer) {
      els.gameContent.innerHTML = `${head}<p class="quiz-phone-status">✏️ ${nameOf(g.drawerId)} vai desenhar…</p>
        <p class="hint center">Prepare os palpites!</p>`;
      return;
    }
    els.gameContent.innerHTML = `${head}
      <p class="quiz-phone-status">Escolha o que desenhar:</p>
      ${g.choices.map((word) => `<button type="button" class="contest-word" data-draw-word="${word}" style="text-align:center;font-size:22px;font-weight:800">${word}</button>`).join('')}`;
    els.gameContent.querySelectorAll('[data-draw-word]').forEach((b) =>
      b.addEventListener('click', () => send({ type: 'player:desenha-choose', word: b.dataset.drawWord })));
    return;
  }
  if (g.phase === 'reveal') {
    els.gameContent.innerHTML = `${head}
      <p class="quiz-phone-status">Era: <strong>${g.word}</strong></p>
      <p class="hint center">Olhe para a TV!</p>`;
    return;
  }
  if (isDrawer) {
    if (els.gameContent.dataset.desenhaDraw === String(g.round)) return;
    els.gameContent.dataset.desenhaDraw = String(g.round);
    const colors = ['#1e293b', '#ef4444', '#f97316', '#facc15', '#22c55e', '#38bdf8', '#7c3aed', '#ec4899'];
    els.gameContent.innerHTML = `${head}
      <p class="quiz-phone-status">Desenhe: <strong>${g.word}</strong></p>
      <canvas id="phoneDrawCanvas" class="draw-canvas" width="900" height="620"></canvas>
      <div class="draw-tools">
        ${colors.map((c) => `<button type="button" class="draw-color ${c === desenhaColor ? 'active' : ''}" data-draw-color="${c}" style="background:${c}" aria-label="cor"></button>`).join('')}
        <button type="button" class="ghost-button" id="drawUndo">Desfazer</button>
        <button type="button" class="ghost-button" id="drawClear">Limpar</button>
      </div>`;
    const canvas = document.querySelector('#phoneDrawCanvas');
    const ctx = canvas.getContext('2d');
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = 11;
    const redraw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const stroke of drawStrokesPhone) {
        ctx.strokeStyle = stroke.color;
        ctx.beginPath();
        stroke.points.forEach((pt, i) => {
          const x = pt.x * canvas.width; const y = pt.y * canvas.height;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        });
        ctx.stroke();
      }
    };
    redraw();
    let drawing = false; let current = null; let pending = [];
    const pos = (e) => {
      const rect = canvas.getBoundingClientRect();
      return { x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
        y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)) };
    };
    const flush = () => {
      if (pending.length > 1) send({ type: 'player:draw', points: pending, color: desenhaColor });
      pending = pending.length ? [pending[pending.length - 1]] : [];
    };
    canvas.addEventListener('pointerdown', (e) => {
      drawing = true; canvas.setPointerCapture(e.pointerId);
      current = { color: desenhaColor, points: [pos(e)] };
      drawStrokesPhone.push(current);
      pending = [pos(e)];
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!drawing || !current) return;
      const pt = pos(e);
      current.points.push(pt); pending.push(pt);
      redraw();
      if (pending.length >= 8) flush();
    });
    const stop = () => { if (drawing) { flush(); } drawing = false; current = null; };
    canvas.addEventListener('pointerup', stop);
    canvas.addEventListener('pointercancel', stop);
    els.gameContent.querySelectorAll('[data-draw-color]').forEach((b) =>
      b.addEventListener('click', () => {
        desenhaColor = b.dataset.desenhaColor;
        els.gameContent.querySelectorAll('[data-draw-color]').forEach((x) =>
          x.classList.toggle('active', x === b));
      }));
    document.querySelector('#drawClear').addEventListener('click', () => {
      drawStrokesPhone = []; redraw();
      send({ type: 'player:draw', points: [], clear: true });
    });
    document.querySelector('#drawUndo').addEventListener('click', () => {
      drawStrokesPhone.pop(); redraw();
      send({ type: 'player:draw', points: [], clear: true });
      for (const stroke of drawStrokesPhone) {
        send({ type: 'player:draw', points: stroke.points.slice(0, 60), color: stroke.color });
      }
    });
    return;
  }
  if (g.guessed.includes(playerId)) {
    els.gameContent.innerHTML = `${head}<p class="quiz-phone-status">🎉 Você acertou!</p>
      <p class="hint center">${g.guessed.length} já acertaram. Olhe para a TV!</p>`;
    return;
  }
  if (els.gameContent.dataset.desenhaGuess === String(g.round)
    && document.querySelector('#guessInput')) {
    const feed = document.querySelector('#guessFeed');
    if (feed) feed.innerHTML = g.guesses.map((guess) =>
      `<p class="${guess.correct ? 'correct' : ''}"><strong>${nameOf(guess.playerId)}:</strong> ${guess.text}</p>`).join('');
    return;
  }
  els.gameContent.dataset.desenhaGuess = String(g.round);
  els.gameContent.innerHTML = `${head}
    <p class="quiz-phone-status">O que ${nameOf(g.drawerId)} está desenhando?</p>
    <p class="desenha-hint" style="text-align:center">${g.hint}</p>
    <div id="guessFeed" class="desenha-guesses">${g.guesses.map((guess) =>
      `<p class="${guess.correct ? 'correct' : ''}"><strong>${nameOf(guess.playerId)}:</strong> ${guess.text}</p>`).join('')}</div>
    <input id="guessInput" class="clue-input" maxlength="30" placeholder="Seu palpite…" autocomplete="off">
    <button id="guessSend" class="primary-button big" type="button">Palpitar</button>`;
  const sendGuess = () => {
    const input = document.querySelector('#guessInput');
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    navigator.vibrate?.(25);
    send({ type: 'player:desenha-guess', text });
  };
  document.querySelector('#guessSend').addEventListener('click', sendGuess);
  document.querySelector('#guessInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') sendGuess();
  });
}
function renderImpostorPanel(g) {
  const nameOf = (id) => state.players.find((p) => p.id === id)?.name || 'Jogador';
  const myScore = g.scores.find((row) => row.playerId === playerId)?.score || 0;
  const head = `<h2 class="game-title">👁️ Impostor</h2>
    <p class="hint center">Rodada ${g.round} de ${g.totalRounds} · categoria: <strong>${g.category}</strong> · seus pontos: <strong>${myScore}</strong></p>`;
  if (g.phase === 'finished') {
    const place = g.scores.findIndex((row) => row.playerId === playerId) + 1;
    els.gameContent.innerHTML = `${head}<p class="quiz-phone-status">${place === 1 ? '🏆 Você venceu!' : `Você ficou em ${place}º`}</p>`;
    return;
  }
  const secret = g.isImpostor
    ? `<p class="quiz-phone-status">😈 Você é o impostor!</p><p class="hint center">Você só sabe a categoria. Blefe!</p>`
    : `<p class="quiz-phone-status">A palavra é: <strong>${g.word}</strong></p>`;
  if (g.phase === 'clue') {
    if (g.myClue) {
      els.gameContent.innerHTML = `${head}${secret}
        <p class="hint center">Sua dica: “${g.myClue}” · ${g.clueCount} de ${g.playerCount} dicas</p>`;
      return;
    }
    if (els.gameContent.dataset.impostorClue === `${g.round}:${g.clueRound || 1}`
      && document.querySelector('#impostorClue')) return;
    els.gameContent.dataset.impostorClue = `${g.round}:${g.clueRound || 1}`;
    els.gameContent.innerHTML = `${head}${secret}
      <input id="impostorClue" class="clue-input" maxlength="24" placeholder="Sua dica em poucas palavras…" autocomplete="off">
      <button id="impostorClueSend" class="primary-button big" type="button">Enviar dica</button>
      <p class="hint center">Dica boa prova que você sabe, sem entregar para o impostor.</p>`;
    document.querySelector('#impostorClueSend').addEventListener('click', () => {
      const text = document.querySelector('#impostorClue').value.trim();
      if (text) send({ type: 'player:impostor-clue', text });
    });
    return;
  }
  delete els.gameContent.dataset.impostorClue;
  if (g.phase === 'vote') {
    if (g.myVote) {
      els.gameContent.innerHTML = `${head}${secret}
        <p class="hint center">Você votou em ${nameOf(g.myVote)} · ${g.voteCount} de ${g.playerCount} votos</p>`;
      return;
    }
    const others = g.scores.map((r) => r.playerId).filter((pid) => pid !== playerId);
    els.gameContent.innerHTML = `${head}${secret}
      <p class="quiz-phone-status">Quem é o impostor?</p>
      ${others.map((pid) => {
        const p = state.players.find((pl) => pl.id === pid);
        return `<button type="button" class="vote-player" data-impostor-vote="${pid}">
          <img src="${window.MONSTER_AVATARS[p?.avatar] || ''}" alt="">
          <span>${nameOf(pid)}<br><small>“${g.clues[pid] || '…'}”</small></span></button>`;
      }).join('')}`;
    els.gameContent.querySelectorAll('[data-impostor-vote]').forEach((b) =>
      b.addEventListener('click', () => {
        navigator.vibrate?.(30);
        send({ type: 'player:impostor-vote', target: b.dataset.impostorVote });
      }));
    return;
  }
  if (g.phase === 'guess') {
    if (g.isImpostor) {
      if (els.gameContent.dataset.impostorGuess === String(g.round)
        && document.querySelector('#impostorGuess')) return;
      els.gameContent.dataset.impostorGuess = String(g.round);
      els.gameContent.innerHTML = `${head}
        <p class="quiz-phone-status">Você foi pego! Qual era a palavra?</p>
        <input id="impostorGuess" class="clue-input" maxlength="30" placeholder="Seu chute…" autocomplete="off">
        <button id="impostorGuessSend" class="primary-button big" type="button">Chutar</button>`;
      document.querySelector('#impostorGuessSend').addEventListener('click', () => {
        const text = document.querySelector('#impostorGuess').value.trim();
        if (text) send({ type: 'player:impostor-guess', text });
      });
    } else {
      els.gameContent.innerHTML = `${head}
        <p class="quiz-phone-status">Impostor pego! Ele vai chutar a palavra…</p>`;
    }
    return;
  }
  delete els.gameContent.dataset.impostorGuess;
  const myPoints = g.lastPoints[playerId] || 0;
  els.gameContent.innerHTML = `${head}
    <p class="quiz-phone-status">${g.caught ? '🎉 Impostor pego!' : '😈 O impostor escapou!'}</p>
    <p class="hint center">A palavra era <strong>${g.word}</strong> · impostor: ${nameOf(g.impostorId)}${myPoints ? ` · +${myPoints} pontos` : ''}</p>`;
}
function renderVelhaPanel(g) {
  const nameOf = (id) => state.players.find((p) => p.id === id)?.name || 'Jogador';
  const iAmPlayer = g.playerIds.includes(playerId);
  const myMark = playerId === g.playerIds[0] ? '✕' : '○';
  const status = g.phase === 'finished'
    ? (g.winnerId === playerId ? '🏆 Você venceu a partida!' : `${nameOf(g.winnerId)} venceu a partida`)
    : g.phase === 'round-end'
      ? (g.winnerId ? (g.winnerId === playerId ? '🎉 Você venceu a rodada!' : `${nameOf(g.winnerId)} venceu a rodada`) : 'Empate!')
      : !iAmPlayer ? `Assistindo: vez de ${nameOf(g.turnId)}`
        : g.turnId === playerId ? 'Sua vez!' : `Vez de ${nameOf(g.turnId)}…`;
  els.gameContent.innerHTML = `
    <h2 class="game-title"># Jogo da Velha</h2>
    <p class="hint center">${g.playerIds.map((pid, i) => `${nameOf(pid)} ${i === 0 ? '✕' : '○'} ${g.scores.find((r) => r.playerId === pid)?.score || 0}`).join(' · ')} · primeiro a 3</p>
    <p class="quiz-phone-status">${status}</p>
    <div class="velha-board phone">
      ${g.board.map((cell, i) => `<button type="button" class="velha-cell ${g.winLine.includes(i) ? 'win' : ''} ${cell === 'X' ? 'x' : 'o'}" data-velha-cell="${i}" ${cell || g.phase !== 'playing' || g.turnId !== playerId ? 'disabled' : ''}>${cell === 'X' ? '✕' : cell === 'O' ? '○' : ''}</button>`).join('')}
    </div>
    ${iAmPlayer ? `<p class="hint center">Você é o ${myMark}</p>` : ''}`;
  els.gameContent.querySelectorAll('[data-velha-cell]').forEach((b) =>
    b.addEventListener('click', () => {
      navigator.vibrate?.(25);
      send({ type: 'player:velha-move', cell: Number(b.dataset.velhaCell) });
    }));
}
let cartasWildIndex = null;
function renderCartasPanel(g) {
  const nameOf = (id) => state.players.find((p) => p.id === id)?.name || 'Jogador';
  const myTurn = g.turnId === playerId && g.phase === 'playing';
  const HEX = { vermelho: '#ef4444', azul: '#3b82f6', amarelo: '#eab308', verde: '#22c55e', preto: '#1e293b' };
  const LABEL = { pular: '⊘', inverter: '⇄', curinga: '🌈' };
  const playable = (card) => myTurn
    && (card.color === 'preto' || card.color === g.currentColor || card.value === g.top.value);
  const head = `<h2 class="game-title">🃏 Cartas Coloridas</h2>
    <p class="hint center">Mesa: <strong>${LABEL[g.top.value] || g.top.value}</strong> · cor atual: <strong style="color:${HEX[g.currentColor]}">${g.currentColor}</strong></p>`;
  if (g.phase === 'finished') {
    els.gameContent.innerHTML = `${head}
      <p class="quiz-phone-status">${g.winnerId === playerId ? '🏆 Você venceu!' : `${nameOf(g.winnerId)} venceu`}</p>`;
    return;
  }
  els.gameContent.innerHTML = `${head}
    <p class="quiz-phone-status">${myTurn ? 'Sua vez! Toque numa carta' : `Vez de ${nameOf(g.turnId)}…`}</p>
    <div class="hand-cards">
      ${g.hand.map((card, i) => `<button type="button" class="hand-card" data-cartas-index="${i}"
        style="--card:${HEX[card.color]}" ${playable(card) ? '' : 'disabled'}>${LABEL[card.value] || card.value}</button>`).join('')}
    </div>
    <div id="colorPicker"></div>
    <button id="cartasDraw" class="primary-button big" type="button" ${myTurn ? '' : 'disabled'}>${g.drewThisTurn && myTurn ? 'Passar a vez' : 'Comprar carta'}</button>
    <p class="hint center">${g.hand.length === 1 ? 'UNO! 🎉' : `${g.hand.length} carta(s) na sua mão`}</p>`;
  els.gameContent.querySelectorAll('[data-cartas-index]').forEach((b) =>
    b.addEventListener('click', () => {
      const index = Number(b.dataset.cartasIndex);
      const card = g.hand[index];
      navigator.vibrate?.(25);
      if (card.color === 'preto') {
        cartasWildIndex = index;
        document.querySelector('#colorPicker').innerHTML = `
          <p class="hint center">Escolha a cor:</p>
          <div class="color-picker">${['vermelho', 'azul', 'amarelo', 'verde'].map((c) =>
            `<button type="button" data-wild-color="${c}" style="background:${HEX[c]}" aria-label="${c}"></button>`).join('')}</div>`;
        document.querySelectorAll('[data-wild-color]').forEach((cb) =>
          cb.addEventListener('click', () => {
            send({ type: 'player:cartas-play', index: cartasWildIndex, color: cb.dataset.wildColor });
            cartasWildIndex = null;
          }));
      } else {
        send({ type: 'player:cartas-play', index });
      }
    }));
  document.querySelector('#cartasDraw')?.addEventListener('click', () => {
    navigator.vibrate?.(25);
    send({ type: 'player:cartas-draw' });
  });
}
function renderLudoPanel(g) {
  const nameOf = (id) => state.players.find((p) => p.id === id)?.name || 'Jogador';
  const myIndex = g.playerIds.indexOf(playerId);
  const COLORS = ['#ef4444', '#22c55e', '#eab308', '#3b82f6'];
  const DICE = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
  const head = `<h2 class="game-title">🎲 Ludo</h2>`;
  if (g.phase === 'finished') {
    els.gameContent.innerHTML = `${head}
      <p class="quiz-phone-status">${g.winnerId === playerId ? '🏆 Você venceu!' : `${nameOf(g.winnerId)} venceu`}</p>`;
    return;
  }
  if (myIndex < 0) {
    els.gameContent.innerHTML = `${head}<p class="quiz-phone-status">Assistindo… vez de ${nameOf(g.turnId)}</p>`;
    return;
  }
  const myTurn = g.turnId === playerId;
  const pawns = g.pawns[playerId] || [];
  const pawnLabel = (pos) => (pos === -1 ? 'base' : pos === 57 ? 'casa 🏠' : `casa ${pos}`);
  els.gameContent.innerHTML = `${head}
    <p class="quiz-phone-status">${myTurn ? (g.phase === 'roll' ? 'Sua vez! Role o dado' : `Você tirou ${g.dice} — escolha o peão`) : `Vez de ${nameOf(g.turnId)}…`}</p>
    <div class="dice-big">${g.dice ? DICE[g.dice] : '🎲'}</div>
    ${myTurn && g.phase === 'roll' ? '<button id="ludoRoll" class="primary-button big" type="button">🎲 Rolar dado</button>' : ''}
    <div class="pawn-choice">
      ${pawns.map((pos, i) => `<button type="button" data-ludo-pawn="${i}" style="background:${COLORS[myIndex]}"
        ${myTurn && g.phase === 'move' && g.movable.includes(i) ? '' : 'disabled'}>${i + 1}</button>`).join('')}
    </div>
    <p class="hint center">${pawns.map((pos, i) => `Peão ${i + 1}: ${pawnLabel(pos)}`).join(' · ')}</p>
    <p class="hint center">${g.lastAction || ''}</p>`;
  document.querySelector('#ludoRoll')?.addEventListener('click', () => {
    navigator.vibrate?.([30, 30, 30]);
    send({ type: 'player:ludo-roll' });
  });
  els.gameContent.querySelectorAll('[data-ludo-pawn]').forEach((b) =>
    b.addEventListener('click', () => {
      navigator.vibrate?.(25);
      send({ type: 'player:ludo-move', pawn: Number(b.dataset.ludoPawn) });
    }));
}
let telefoneStepSeen = -1;
let telefoneStrokes = [];
function renderTelefonePanel(g) {
  const head = `<h2 class="game-title">📞 Telefone Desenhado</h2>
    <p class="hint center">Passo ${Math.min(g.step + 1, g.totalSteps)} de ${g.totalSteps} · ${g.submittedCount} de ${g.playerCount} enviaram</p>`;
  if (g.phase !== 'playing') {
    els.gameContent.innerHTML = `${head}<p class="quiz-phone-status">📞 Olhe para a TV: o álbum vai abrir!</p>`;
    return;
  }
  if (g.done || !g.myTask) {
    els.gameContent.innerHTML = `${head}<p class="quiz-phone-status">✓ Enviado! Esperando os outros…</p>`;
    return;
  }
  if (g.myTask === 'describe') {
    if (els.gameContent.dataset.telefoneDescribe === String(g.step)
      && document.querySelector('#telefoneText')) return;
    els.gameContent.dataset.telefoneDescribe = String(g.step);
    els.gameContent.innerHTML = `${head}
      <p class="quiz-phone-status">O que é isso?</p>
      <canvas id="telefoneView" class="draw-canvas" width="900" height="620"></canvas>
      <input id="telefoneText" class="clue-input" maxlength="80" placeholder="Descreva o desenho…" autocomplete="off">
      <button id="telefoneSend" class="primary-button big" type="button">Enviar descrição</button>`;
    const canvas = document.querySelector('#telefoneView');
    const ctx = canvas.getContext('2d');
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = 11;
    for (const stroke of g.myDrawing || []) {
      ctx.strokeStyle = stroke.color;
      ctx.beginPath();
      stroke.points.forEach((pt, i) => {
        const x = pt.x * canvas.width; const y = pt.y * canvas.height;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }
    document.querySelector('#telefoneSend').addEventListener('click', () => {
      const text = document.querySelector('#telefoneText').value.trim();
      if (text) send({ type: 'player:telefone-text', text });
    });
    return;
  }
  if (telefoneStepSeen !== g.step) {
    telefoneStepSeen = g.step;
    telefoneStrokes = [];
    delete els.gameContent.dataset.telefoneDraw;
  }
  if (els.gameContent.dataset.telefoneDraw === String(g.step)) return;
  els.gameContent.dataset.telefoneDraw = String(g.step);
  const colors = ['#1e293b', '#ef4444', '#f97316', '#facc15', '#22c55e', '#38bdf8', '#7c3aed', '#ec4899'];
  els.gameContent.innerHTML = `${head}
    <p class="quiz-phone-status">Desenhe: <strong>${g.myPrompt}</strong></p>
    <canvas id="telefoneCanvas" class="draw-canvas" width="900" height="620"></canvas>
    <div class="draw-tools">
      ${colors.map((c, i) => `<button type="button" class="draw-color ${i === 0 ? 'active' : ''}" data-tel-color="${c}" style="background:${c}" aria-label="cor"></button>`).join('')}
      <button type="button" class="ghost-button" id="telefoneUndo">Desfazer</button>
      <button type="button" class="ghost-button" id="telefoneClear">Limpar</button>
    </div>
    <button id="telefoneDrawSend" class="primary-button big" type="button">Enviar desenho</button>`;
  const canvas = document.querySelector('#telefoneCanvas');
  const ctx = canvas.getContext('2d');
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = 11;
  let color = colors[0];
  const redraw = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const stroke of telefoneStrokes) {
      ctx.strokeStyle = stroke.color;
      ctx.beginPath();
      stroke.points.forEach((pt, i) => {
        const x = pt.x * canvas.width; const y = pt.y * canvas.height;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }
  };
  let drawing = false; let current = null;
  const pos = (e) => {
    const rect = canvas.getBoundingClientRect();
    return { x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)) };
  };
  canvas.addEventListener('pointerdown', (e) => {
    drawing = true; canvas.setPointerCapture(e.pointerId);
    current = { color, points: [pos(e)] };
    telefoneStrokes.push(current);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drawing || !current) return;
    current.points.push(pos(e));
    redraw();
  });
  const stopDraw = () => { drawing = false; current = null; };
  canvas.addEventListener('pointerup', stopDraw);
  canvas.addEventListener('pointercancel', stopDraw);
  els.gameContent.querySelectorAll('[data-tel-color]').forEach((b) =>
    b.addEventListener('click', () => {
      color = b.dataset.telColor;
      els.gameContent.querySelectorAll('[data-tel-color]').forEach((x) =>
        x.classList.toggle('active', x === b));
    }));
  document.querySelector('#telefoneUndo').addEventListener('click', () => { telefoneStrokes.pop(); redraw(); });
  document.querySelector('#telefoneClear').addEventListener('click', () => { telefoneStrokes = []; redraw(); });
  document.querySelector('#telefoneDrawSend').addEventListener('click', () => {
    navigator.vibrate?.(30);
    send({ type: 'player:telefone-drawing', strokes: telefoneStrokes });
  });
}
let decryptoGuess = [];
function renderDecryptoPanel(g) {
  const teamName = g.myTeam === 0 ? '🔵 Time Azul' : '🔴 Time Vermelho';
  const head = `<h2 class="game-title">🔐 Decrypto</h2>
    <p class="hint center">${teamName} · Rodada ${g.round}</p>
    <div class="decrypto-words">${(g.myWords || []).map((w, i) =>
      `<div class="decrypto-word">${i + 1}. ${w}</div>`).join('')}</div>
    ${(g.history || []).length ? `<div class="decrypto-notes">
      <p class="hint center">📝 Bloco de anotações — adversário</p>
      ${g.history.filter((h) => h.team === 1 - g.myTeam).map((h) => `<p><strong>Rodada ${h.round}:</strong> ${h.clues.map((c, i) => `${c} (${h.code[i]})`).join(' · ')}</p>`).join('')}
      ${[1, 2, 3, 4].map((n) => {
        const clues = g.history.filter((h) => h.team === 1 - g.myTeam)
          .flatMap((h) => h.code.map((code, i) => code === n ? h.clues[i] : null).filter(Boolean));
        return `<p><strong>${n}.</strong> ${clues.length ? clues.join(' · ') : '—'}</p>`;
      }).join('')}
    </div>` : ''}`;
  if (g.phase === 'clues') {
    if (g.isCodifier) {
      if (els.gameContent.dataset.decryptoClues === String(g.round)
        && document.querySelector('#decryptoClue0')) return;
      els.gameContent.dataset.decryptoClues = String(g.round);
      els.gameContent.innerHTML = `${head}
        <p class="quiz-phone-status">Seu código secreto: <strong>${g.myCode.join('-')}</strong></p>
        ${g.myCode.map((n, i) => `<input id="decryptoClue${i}" class="clue-input" maxlength="30"
          placeholder="Dica para ${n} (${g.myWords[n - 1]})" autocomplete="off">`).join('')}
        <button id="decryptoSendClues" class="primary-button big" type="button">Enviar dicas</button>`;
      document.querySelector('#decryptoSendClues').addEventListener('click', () => {
        const clues = [0, 1, 2].map((i) => document.querySelector(`#decryptoClue${i}`).value.trim());
        if (clues.every(Boolean)) send({ type: 'player:decrypto-clues', clues });
      });
    } else {
      els.gameContent.innerHTML = `${head}
        <p class="quiz-phone-status">🔐 O codificador do seu time está escrevendo as dicas…</p>`;
    }
    return;
  }
  if (g.phase === 'intercept' || g.phase === 'own') {
    const enemy = 1 - g.myTeam;
    const done = g.phase === 'intercept' ? g.doneIntercept[g.myTeam] : g.doneOwn[g.myTeam];
    const clues = g.phase === 'intercept' ? g.clues[enemy] : g.clues[g.myTeam];
    if (g.phase === 'own' && g.isCodifier) {
      els.gameContent.innerHTML = `${head}
        <p class="quiz-phone-status">Seu time está decifrando suas dicas: ${(clues || []).join(' · ')}</p>`;
      return;
    }
    if (done) {
      els.gameContent.innerHTML = `${head}<p class="quiz-phone-status">✓ Chute enviado! Esperando…</p>`;
      return;
    }
    const targetTeam = g.phase === 'intercept' ? enemy : g.myTeam;
    const past = (g.history || []).filter((h) => h.team === targetTeam);
    const pastByNumber = [1, 2, 3, 4].map((n) => {
      const list = past.flatMap((h) => h.code.map((code, i) => code === n ? h.clues[i] : null).filter(Boolean));
      return `<div class="decrypto-past-num"><strong>${n}</strong><span>${list.length ? list.join(' · ') : 'sem dicas ainda'}</span></div>`;
    }).join('');
    const wordsBlock = g.phase === 'own'
      ? `<div class="decrypto-section"><h3>🔑 Palavras do seu time</h3>
          <div class="decrypto-words">${(g.myWords || []).map((w, i) =>
            `<div class="decrypto-word">${i + 1}. ${w}</div>`).join('')}</div></div>`
      : `<div class="decrypto-section"><h3>❓ Palavras do outro time: secretas</h3>
          <p class="hint center">Deduza pelos números das dicas anteriores</p></div>`;
    els.gameContent.innerHTML = `${head}
      <p class="quiz-phone-status">${g.phase === 'intercept'
        ? '🕵️ <strong>Interceptem o outro time!</strong>'
        : '🔓 <strong>Decifrem o código do seu time!</strong>'}</p>
      ${wordsBlock}
      <div class="decrypto-section"><h3>💡 Dicas desta rodada</h3>
        <div class="decrypto-current">${(clues || []).map((c, i) =>
          `<div class="decrypto-current-clue"><small>${i + 1}ª dica</small><strong>${c}</strong>
           <span>${decryptoGuess[i] ? `→ ${decryptoGuess[i]}` : '→ ?'}</span></div>`).join('')}</div>
      </div>
      ${past.length ? `<div class="decrypto-section"><h3>📝 Dicas anteriores por número</h3>${pastByNumber}
        ${past.map((h) => `<p class="hint"><strong>Rodada ${h.round}:</strong> ${h.clues.map((c, i) => `${c} (${h.code[i]})`).join(' · ')}</p>`).join('')}
      </div>` : '<p class="hint center">Primeira rodada: ainda não há dicas anteriores.</p>'}
      <p class="hint center">Conversem e qualquer um do time envia o chute da equipe${g.phase === 'own' ? ' (menos o codificador 🔐)' : ''}.</p>
      <p class="quiz-phone-status">Seu chute: <strong>${decryptoGuess.join('-') || '—'}</strong></p>
      <div class="decrypto-pad">${[1, 2, 3, 4].map((n) =>
        `<button type="button" class="ghost-button" data-decrypto-num="${n}" ${decryptoGuess.includes(n) ? 'disabled' : ''}>${n}</button>`).join('')}
      </div>
      <button id="decryptoClear" class="ghost-button" type="button">Limpar</button>
      <button id="decryptoSendGuess" class="primary-button big" type="button" ${decryptoGuess.length === 3 ? '' : 'disabled'}>Enviar chute</button>`;
    els.gameContent.querySelectorAll('[data-decrypto-num]').forEach((b) =>
      b.addEventListener('click', () => {
        if (decryptoGuess.length < 3) decryptoGuess.push(Number(b.dataset.decryptoNum));
        renderDecryptoPanel(g);
      }));
    document.querySelector('#decryptoClear').addEventListener('click', () => {
      decryptoGuess = []; renderDecryptoPanel(g);
    });
    document.querySelector('#decryptoSendGuess').addEventListener('click', () => {
      send({ type: 'player:decrypto-guess', guess: decryptoGuess });
      decryptoGuess = [];
    });
    return;
  }
  els.gameContent.innerHTML = `${head}
    <p class="quiz-phone-status">${g.phase === 'finished' ? '🏆 Fim de jogo! Olhe para a TV.' : 'Revelação na TV!'}</p>`;
}
function renderGamePanel() {
  const g = state?.game;
  if (!g) { els.gameContent.innerHTML = ''; return; }
  if (g.id === 'devaneio') { renderDevaneioPanel(g); return; }
  if (g.id === 'stop') { renderStopPanel(g); return; }
  if (g.id === 'desenha') { renderDesenhaPanel(g); return; }
  if (g.id === 'impostor') { renderImpostorPanel(g); return; }
  if (g.id === 'velha') { renderVelhaPanel(g); return; }
  if (g.id === 'cartas') { renderCartasPanel(g); return; }
  if (g.id === 'ludo') { renderLudoPanel(g); return; }
  if (g.id === 'telefone') { renderTelefonePanel(g); return; }
  if (g.id === 'decrypto') { renderDecryptoPanel(g); return; }
  if (g.id !== 'quiz') { els.gameContent.innerHTML = ''; return; }
  if (g.index !== quizQuestionIndex) { quizQuestionIndex = g.index; quizChoice = null; }
  const symbols = ['▲', '●', '■', '◆'];
  const colors = ['#ef4444', '#3b82f6', '#eab308', '#22c55e'];
  const myScore = g.scores.find((row) => row.playerId === playerId)?.score || 0;
  const myPoints = g.lastPoints[playerId];
  if (g.phase === 'setup') {
    els.gameContent.innerHTML = `
      <h2 class="game-title">Quiz Geral</h2>
      <p class="quiz-phone-status">O anfitrião está escolhendo os temas…</p>
      <p class="hint center">Prepare os polegares!</p>`;
    return;
  }
  if (g.phase === 'finished') {
    const place = g.scores.findIndex((row) => row.playerId === playerId) + 1;
    els.gameContent.innerHTML = `
      <h2 class="game-title">${place === 1 ? '🏆 Você venceu!' : `Você ficou em ${place}º`}</h2>
      <p class="hint center">Sua pontuação: <strong>${myScore}</strong></p>
      <p class="hint center">Olhe para a TV para ver o pódio.</p>`;
    return;
  }
  els.gameContent.innerHTML = `
    <h2 class="game-title">Quiz Geral</h2>
    <p class="hint center">Pergunta ${g.index + 1} de ${g.total} · seus pontos: <strong>${myScore}</strong></p>
    <p class="quiz-phone-status">${g.phase === 'reveal'
      ? (myPoints > 0 ? `✅ Acertou! +${myPoints}` : quizChoice === null ? '⏰ Sem resposta' : '❌ Não foi dessa vez')
      : quizChoice === null ? 'Olhe para a TV e toque na resposta' : 'Resposta enviada! ✅'}</p>
    <div class="quiz-buttons big">
      ${symbols.slice(0, (g.options || symbols).length).map((symbol, i) => `
        <button type="button" data-quiz-choice="${i}" style="background:${colors[i]}"
          class="${quizChoice === i ? 'selected' : ''} ${g.phase === 'reveal' && i === g.correctIndex ? 'correct' : ''}"
          ${g.phase !== 'question' || quizChoice !== null ? 'disabled' : ''}>${symbol}</button>`).join('')}
    </div>`;
  els.gameContent.querySelectorAll('[data-quiz-choice]').forEach((button) => {
    button.addEventListener('click', () => {
      if (quizChoice !== null) return;
      quizChoice = Number(button.dataset.quizChoice);
      navigator.vibrate?.(30);
      send({ type: 'player:quiz-answer', choice: quizChoice });
      renderGamePanel();
    });
  });
}

function renderState(nextState) {
  state = nextState;
  const player = currentPlayer();
  if (!player) return;

  els.status.textContent = `Sala ${state.code} · ${state.connectedCount} conectado${state.connectedCount === 1 ? '' : 's'}`;
  els.profileAvatar.innerHTML = `<img src="${avatarSrc(player.avatar)}" alt="">`;
  els.profileAvatar.style.borderColor = player.color;
  els.profileName.textContent = player.name + (player.host ? ' · anfitrião' : '');
  els.profileMeta.textContent = `Sala ${state.code}`;
  els.phoneWheelSymbol.innerHTML = `<img src="${avatarSrc(player.avatar)}" alt="">`;

  const chosen = state.games.find((game) => game.id === state.selectedGame);
  els.hostChoice.textContent = chosen ? chosen.name : 'Aguardando a escolha na TV…';

  const racing = state.mode === 'kart-race';
  if (racing) testGame = 'kart';
  else if (player.testGame && player.testGame !== testGame && state.mode === 'input-test') {
    testGame = player.testGame;
  }
  renderTestGame();
  document.querySelector('#testChips').classList.toggle('hidden', racing);
  document.querySelector('#testTitle').textContent = racing ? 'Kart do Sofá — corrida!' : document.querySelector('#testTitle').textContent;
  if (state.mode === 'game') { renderGamePanel(); showPanel('game'); }
  else showPanel(state.mode === 'input-test' || racing ? 'test' : 'lobby');
}

function startPing() {
  clearInterval(pingTimer);
  const ping = () => send({ type: 'ping', clientTime: performance.now() });
  ping();
  pingTimer = setInterval(ping, 2000);
}

function connectAndJoin() {
  saveProfile();
  const code = els.codeInput.value.replace(/\D/g, '').slice(0, 4);
  if (code.length !== 4) {
    els.joinError.textContent = 'Digite o código de 4 números mostrado na TV.';
    return;
  }
  if (!profile.name) {
    els.joinError.textContent = 'Digite seu nome para a turma saber quem é você.';
    els.nameInput.focus();
    return;
  }

  localStorage.setItem('fliperama-room', code);
  els.joinError.textContent = '';
  els.joinButton.disabled = true;
  els.joinButton.textContent = 'Entrando…';
  els.status.textContent = 'Conectando…';

  clearTimeout(reconnectTimer);
  if (socket) socket.close();
  socket = new WebSocket(wsUrl());

  socket.addEventListener('open', () => {
    send({
      type: 'player:join',
      code,
      token,
      name: profile.name,
      color: profile.color,
      symbol: profile.symbol,
      avatar: profile.avatar,
    });
    startPing();
  });

  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.type === 'player:joined') {
      joined = true;
      token = message.token;
      playerId = message.playerId;
      localStorage.setItem('fliperama-token', token);
      els.joinButton.disabled = false;
      els.joinButton.textContent = 'Entrar na sala';
      renderState(message.state);
      navigator.vibrate?.(35);
    }
    if (message.type === 'room:state' && joined) renderState(message.state);
    if (message.type === 'pong') {
      latencyMs = Math.max(0, Math.round(performance.now() - message.clientTime));
      els.ping.textContent = `${latencyMs} ms`;
      send({ type: 'player:latency', latencyMs });
    }
    if (message.type === 'error') {
      els.joinError.textContent = message.message;
      els.joinButton.disabled = false;
      els.joinButton.textContent = 'Entrar na sala';
      showPanel('join');
    }
    if (message.type === 'tv:offline') {
      els.status.textContent = message.message;
    }
  });

  socket.addEventListener('close', () => {
    clearInterval(pingTimer);
    els.ping.textContent = '--';
    if (joined) {
      els.status.textContent = 'Conexão caiu. Reconectando sem perder seu lugar…';
      reconnectTimer = setTimeout(connectAndJoin, 1500);
    }
  });

  socket.addEventListener('error', () => {
    if (!joined) {
      els.joinError.textContent = 'Não consegui conectar. Confira a internet e tente de novo.';
      els.joinButton.disabled = false;
      els.joinButton.textContent = 'Entrar na sala';
    }
  });
}

function renderTestGame() {
  els.testTitle.textContent = TEST_TITLES[testGame] || 'Teste de controle';
  document.querySelectorAll('[data-test-section]').forEach((section) => {
    section.classList.toggle('hidden', section.dataset.testSection !== testGame);
  });
  els.testChips.innerHTML = Object.keys(TEST_TITLES).map((id) => {
    const style = GAME_STYLE[id];
    const short={kart:'Kart',arena:'Arena',golfe:'Golfe',boliche:'Boliche',desenha:'Desenha',stop:'Stop',quiz:'Quiz'}[id];
    return `<button type="button" data-test-game="${id}" class="${id === testGame ? 'selected' : ''}" style="--game:${style.color}"><span class="chip-icon">${(window.GAME_ICONS || {})[id] || ''}</span><small>${short}</small></button>`;
  }).join('');
  els.testChips.querySelectorAll('[data-test-game]').forEach((button) => {
    button.addEventListener('click', () => {
      testGame = button.dataset.testGame;
      send({ type: 'player:set-test-game', gameId: testGame });
      renderTestGame();
      sendLab();
      navigator.vibrate?.(20);
    });
  });
}

function sendLab() {
  inputSeq += 1;
  send({ type: 'player:input', game: testGame, ...input, ...lab, seq: inputSeq });
}

function sendInput() {
  inputSeq += 1;
  send({ type: 'player:input', game: 'kart', ...input, ...lab, seq: inputSeq });
  els.phoneWheel.style.transform = `rotate(${input.steer * 105}deg)`;
  els.steerLabel.textContent = `${Math.round(input.steer * 100)}%`;
}

function setSteer(value) {
  input.steer = Math.max(-1, Math.min(1, value));
  sendInput();
}

function bindHold(button, on, off) {
  const start = (event) => { event.preventDefault(); button.classList.add('active'); on(); };
  const end = (event) => { event.preventDefault(); button.classList.remove('active'); off(); };
  button.addEventListener('pointerdown', start);
  button.addEventListener('pointerup', end);
  button.addEventListener('pointercancel', end);
  button.addEventListener('pointerleave', end);
}

els.joinButton.addEventListener('click', connectAndJoin);
els.codeInput.addEventListener('input', () => { els.codeInput.value = els.codeInput.value.replace(/\D/g, '').slice(0, 4); });
els.nameInput.addEventListener('input', saveProfile);
els.editProfile.addEventListener('click', () => showPanel('join'));
// Direção progressiva: segurar gira cada vez mais, soltar volta ao centro suave.
// Toque rápido = ajuste fino; segurar = curva fechada. Como volante de verdade.
let steerTarget = 0;
let steerTimer = null;
function steerLoop() {
  const step = steerTarget === 0 ? 0.14 : 0.075; // volta ao centro mais rápido
  const diff = steerTarget - input.steer;
  if (Math.abs(diff) <= step) {
    setSteer(steerTarget);
    clearInterval(steerTimer); steerTimer = null;
    return;
  }
  setSteer(input.steer + Math.sign(diff) * step);
}
function holdSteer(target) {
  steerTarget = target;
  if (!steerTimer) steerTimer = setInterval(steerLoop, 33);
}
bindHold(els.leftButton, () => holdSteer(-1), () => holdSteer(0));
bindHold(els.rightButton, () => holdSteer(1), () => holdSteer(0));
bindHold(els.brakeButton, () => { input.brake = true; sendInput(); }, () => { input.brake = false; sendInput(); });
bindHold(els.itemButton, () => { input.item = true; sendInput(); navigator.vibrate?.(20); }, () => { input.item = false; sendInput(); });
bindHold(els.turboButton, () => { input.turbo = true; sendInput(); }, () => { input.turbo = false; sendInput(); });

els.tiltButton.addEventListener('click', async () => {
  try {
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      const permission = await DeviceOrientationEvent.requestPermission();
      if (permission !== 'granted') throw new Error('permissão negada');
    }
    tiltEnabled = !tiltEnabled;
    tiltZero = null;
    els.tiltButton.textContent = tiltEnabled ? 'Inclinação ativa · toque para desligar' : 'Ativar inclinação do celular';
    if (tiltEnabled) navigator.vibrate?.(30);
  } catch {
    els.tiltButton.textContent = 'Inclinação não liberada neste aparelho';
  }
});

window.addEventListener('deviceorientation', (event) => {
  if (!tiltEnabled || !['input-test', 'kart-race'].includes(state?.mode)) return;
  const angle = screen.orientation?.angle || window.orientation || 0;
  const raw = Math.abs(angle) === 90 ? event.beta : event.gamma;
  if (raw == null) return;
  if (tiltZero == null) tiltZero = raw;
  setSteer((raw - tiltZero) / 32);
});

// ----- Laboratório de controles (Arena, Golfe, Boliche, Desenha, Stop, Quiz) -----
const joyPad = document.querySelector('#joyPad');
const joyKnob = document.querySelector('#joyKnob');
function moveJoy(event) {
  const rect = joyPad.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  const y = ((event.clientY - rect.top) / rect.height) * 2 - 1;
  const len = Math.hypot(x, y) || 1;
  const scale = Math.min(1, len) / len;
  let jx = x * scale; let jy = y * scale;
  if (Math.hypot(jx, jy) < 0.22) { jx = 0; jy = 0; }
  else if (Math.abs(jx) > Math.abs(jy) * 1.6) jy = 0;
  else if (Math.abs(jy) > Math.abs(jx) * 1.6) jx = 0;
  lab.joyX = Math.round(jx * 100) / 100;
  lab.joyY = Math.round(jy * 100) / 100;
  const dirKey = `${Math.sign(lab.joyX)},${Math.sign(lab.joyY)}`;
  if (dirKey !== moveJoy.lastDir && dirKey !== '0,0') navigator.vibrate?.(12);
  moveJoy.lastDir = dirKey;
  joyKnob.style.left = `${50 + lab.joyX * 34}%`;
  joyKnob.style.top = `${50 + lab.joyY * 34}%`;
  els.steerLabel.textContent = `${Math.round(Math.hypot(lab.joyX, lab.joyY) * 100)}%`;
  sendLab();
}
joyPad.addEventListener('pointerdown', (event) => { joyPad.setPointerCapture(event.pointerId); moveJoy(event); });
joyPad.addEventListener('pointermove', (event) => { if (event.buttons) moveJoy(event); });
const resetJoy = () => {
  lab.joyX = 0; lab.joyY = 0;
  joyKnob.style.left = '50%'; joyKnob.style.top = '50%';
  els.steerLabel.textContent = '0%';
  sendLab();
};
joyPad.addEventListener('pointerup', resetJoy);
joyPad.addEventListener('pointercancel', resetJoy);
bindHold(document.querySelector('#bombButton'),
  () => { lab.bomb = true; sendLab(); navigator.vibrate?.(40); },
  () => { lab.bomb = false; sendLab(); });
bindHold(document.querySelector('#kickButton'),
  () => { lab.kick = true; sendLab(); },
  () => { lab.kick = false; sendLab(); });

const aimPad = document.querySelector('#aimPad');
const aimArrow = document.querySelector('#aimArrow');
function moveAim(event) {
  const rect = aimPad.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  lab.aim = Math.round(Math.max(-1, Math.min(1, x)) * 70);
  aimArrow.style.transform = `translateX(-50%) rotate(${lab.aim}deg)`;
  els.steerLabel.textContent = `${lab.aim}°`;
  sendLab();
}
aimPad.addEventListener('pointerdown', (event) => { aimPad.setPointerCapture(event.pointerId); moveAim(event); });
aimPad.addEventListener('pointermove', (event) => { if (event.buttons) moveAim(event); });
let golfTimer = null;
const golfButton = document.querySelector('#golfShotButton');
const golfBar = document.querySelector('#golfPowerBar');
bindHold(golfButton,
  () => {
    lab.shot = false; lab.power = 0;
    golfButton.textContent = 'Carregando… solte para tacar';
    clearInterval(golfTimer);
    let golfDir = 1;
    golfTimer = setInterval(() => {
      lab.power += golfDir * 4;
      if (lab.power >= 100) { lab.power = 100; golfDir = -1; }
      if (lab.power <= 0) { lab.power = 0; golfDir = 1; }
      golfBar.style.width = `${lab.power}%`;
      const meters = (lab.power * 0.35).toFixed(1).replace('.', ',');
      document.querySelector('#golfDistance').textContent = `vai a ${meters} m · buraco a 18 m`;
      els.steerLabel.textContent = `${meters} m`;
      sendLab();
    }, 50);
  },
  () => {
    clearInterval(golfTimer);
    lab.shot = true;
    golfButton.textContent = `Tacada de ${(lab.power * 0.35).toFixed(1).replace('.', ',')} m! Segure para outra`;
    sendLab();
    navigator.vibrate?.(45);
    setTimeout(() => { lab.shot = false; lab.power = 0; golfBar.style.width = '0%'; sendLab(); }, 900);
  });

const bowlPad = document.querySelector('#bowlPad');
const bowlBall = document.querySelector('#bowlBall');
const bowlHint = document.querySelector('#bowlHint');
let bowlGesture = null;
function bowlPoint(event) {
  const rect = bowlPad.getBoundingClientRect();
  return {
    x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
    y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)),
    time: performance.now(),
  };
}
function placeBowlBall(x, y = 0.86) {
  bowlBall.style.left = `${8 + x * 84}%`;
  bowlBall.style.bottom = `${Math.max(4, (1 - y) * 88)}%`;
  const scale = 1 - Math.max(0, 0.86 - y) * 0.55;
  bowlBall.style.transform = `translateX(-50%) scale(${scale})`;
}
const bowlPath = document.querySelector('#bowlPath');
function drawBowlTrail(points) {
  bowlPath.setAttribute('d', points.map((point, i) =>
    `${i === 0 ? 'M' : 'L'} ${(8 + point.x * 84).toFixed(1)} ${(point.y * 100).toFixed(1)}`).join(' '));
}
placeBowlBall(0.5);
bowlPad.addEventListener('pointerdown', (event) => {
  bowlPad.setPointerCapture(event.pointerId);
  const point = bowlPoint(event);
  bowlGesture = { points: [point], startX: point.x };
  drawBowlTrail([point]);
  lab.position = Math.round((point.x * 2 - 1) * 100) / 100;
  lab.thrown = false;
  placeBowlBall(point.x);
  bowlHint.textContent = 'deslize para cima ↑';
  sendLab();
});
bowlPad.addEventListener('pointermove', (event) => {
  if (!bowlGesture) return;
  const point = bowlPoint(event);
  bowlGesture.points.push(point);
  // A bola acompanha o dedo pela pista, com rastro da curva.
  placeBowlBall(point.x, point.y);
  drawBowlTrail(bowlGesture.points);
  if (point.y > 0.72) {
    lab.position = Math.round((point.x * 2 - 1) * 100) / 100;
    bowlGesture.startX = point.x;
  } else {
    const first = bowlGesture.points.find((pt) => pt.y <= 0.72) || bowlGesture.points[0];
    const dy = Math.max(0, first.y - point.y);
    const dt = Math.max(70, point.time - first.time);
    const power = Math.max(0, Math.min(100, Math.round((dy / dt) * 52000)));
    const curve = point.x - bowlGesture.startX;
    bowlHint.textContent = `força ${power}%${curve > 0.08 ? ' · curvando ↪' : curve < -0.08 ? ' · curvando ↩' : ' · reta ↑'}`;
  }
});
bowlPad.addEventListener('pointerup', (event) => {
  if (!bowlGesture) return;
  const points = bowlGesture.points;
  const first = points.find((point) => point.y <= 0.72) || points[0];
  const last = bowlPoint(event);
  const dy = Math.max(0, first.y - last.y);
  const dt = Math.max(70, last.time - first.time);
  if (dy < 0.18) {
    bowlHint.textContent = 'deslize para cima ↑';
    bowlGesture = null;
    sendLab();
    return;
  }
  // Velocidade do deslize = força; desvio lateral = direção; curva do caminho = efeito.
  lab.throwPower = Math.max(15, Math.min(100, Math.round((dy / dt) * 52000)));
  const direction = Math.max(-1, Math.min(1, (last.x - bowlGesture.startX) * 2.4));
  const mid = points[Math.floor(points.length / 2)] || last;
  const straightMidX = bowlGesture.startX + (last.x - bowlGesture.startX) / 2;
  lab.spin = Math.max(-1, Math.min(1, Math.round(((mid.x - straightMidX) * 4 + direction * 0.35) * 100) / 100));
  lab.position = Math.round((bowlGesture.startX * 2 - 1) * 100) / 100;
  lab.thrown = true;
  els.steerLabel.textContent = `${lab.throwPower}%`;
  bowlHint.textContent = lab.spin > 0.18 ? 'efeito para a direita ↪' : lab.spin < -0.18 ? 'efeito para a esquerda ↩' : 'reta! ↑';
  bowlGesture = null;
  sendLab();
  navigator.vibrate?.(45);
  setTimeout(() => { lab.thrown = false; bowlHint.textContent = 'arraste a bola e deslize ↑'; placeBowlBall(0.5); drawBowlTrail([]); sendLab(); }, 1400);
});
bowlPad.addEventListener('pointercancel', () => { bowlGesture = null; });

const drawCanvas = document.querySelector('#drawCanvas');
const drawCtx = drawCanvas.getContext('2d');
drawCtx.lineCap = 'round'; drawCtx.lineJoin = 'round'; drawCtx.lineWidth = 9;
let drawColor = COLORS[0];
let drawing = false;
let lastPoint = null;
let pendingPoints = [];
function drawPoint(event) {
  const rect = drawCanvas.getBoundingClientRect();
  return {
    x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
    y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)),
  };
}
drawCanvas.addEventListener('pointerdown', (event) => {
  drawCanvas.setPointerCapture(event.pointerId);
  drawing = true;
  lastPoint = drawPoint(event);
  pendingPoints = [lastPoint];
});
drawCanvas.addEventListener('pointermove', (event) => {
  if (!drawing) return;
  const point = drawPoint(event);
  drawCtx.strokeStyle = drawColor;
  drawCtx.beginPath();
  drawCtx.moveTo(lastPoint.x * drawCanvas.width, lastPoint.y * drawCanvas.height);
  drawCtx.lineTo(point.x * drawCanvas.width, point.y * drawCanvas.height);
  drawCtx.stroke();
  lastPoint = point;
  pendingPoints.push(point);
  if (pendingPoints.length >= 12) {
    send({ type: 'player:draw', points: pendingPoints, color: drawColor });
    pendingPoints = [point];
  }
});
const endDraw = () => {
  if (!drawing) return;
  drawing = false;
  if (pendingPoints.length > 1) send({ type: 'player:draw', points: pendingPoints, color: drawColor });
  pendingPoints = [];
};
drawCanvas.addEventListener('pointerup', endDraw);
drawCanvas.addEventListener('pointercancel', endDraw);
const drawColors = document.querySelector('#drawColors');
function renderDrawColors() {
  drawColors.innerHTML = COLORS.map((color) =>
    `<button type="button" data-draw-color="${color}" class="${color === drawColor ? 'selected' : ''}" style="background:${color}" aria-label="Cor do pincel"></button>`).join('');
  drawColors.querySelectorAll('[data-draw-color]').forEach((button) => {
    button.addEventListener('click', () => { drawColor = button.dataset.drawColor; renderDrawColors(); });
  });
}
renderDrawColors();
const drawStrokes = [];
let currentStroke = null;
drawCanvas.addEventListener('pointerdown', () => { currentStroke = { color: drawColor, points: [] }; });
drawCanvas.addEventListener('pointermove', (event) => { if (currentStroke) currentStroke.points.push(drawPoint(event)); });
drawCanvas.addEventListener('pointerup', () => { if (currentStroke?.points.length) drawStrokes.push(currentStroke); currentStroke = null; });
document.querySelector('#drawUndo').addEventListener('click', () => {
  drawStrokes.pop();
  drawCtx.clearRect(0, 0, drawCanvas.width, drawCanvas.height);
  send({ type: 'player:draw', points: [], color: drawColor, clear: true });
  for (const stroke of drawStrokes) {
    drawCtx.strokeStyle = stroke.color;
    drawCtx.beginPath();
    stroke.points.forEach((point, i) => {
      const px = point.x * drawCanvas.width; const py = point.y * drawCanvas.height;
      if (i === 0) drawCtx.moveTo(px, py); else drawCtx.lineTo(px, py);
    });
    drawCtx.stroke();
    send({ type: 'player:draw', points: stroke.points.slice(0, 60), color: stroke.color });
  }
  navigator.vibrate?.(20);
});
document.querySelector('#drawClear').addEventListener('click', () => {
  drawStrokes.length = 0;
  drawCtx.clearRect(0, 0, drawCanvas.width, drawCanvas.height);
  send({ type: 'player:draw', points: [], color: drawColor, clear: true });
});

const STOP_CATEGORIES = ['Nome', 'Cidade', 'Animal', 'Comida', 'Objeto'];
const stopFields = document.querySelector('#stopFields');
stopFields.innerHTML = STOP_CATEGORIES.map((category, index) => `
  <label>${category}<input data-stop-word="${index}" maxlength="24" autocomplete="off" placeholder="Com S…"></label>`).join('');
stopFields.querySelectorAll('[data-stop-word]').forEach((field, index, fields) => {
  field.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    if (index < fields.length - 1) fields[index + 1].focus();
    else document.querySelector('#stopButton').click();
  });
  field.addEventListener('input', () => field.classList.toggle('filled', field.value.trim().length > 1));
});
document.querySelector('#stopButton').addEventListener('click', () => {
  lab.words = [...stopFields.querySelectorAll('[data-stop-word]')].map((field) => field.value.trim());
  lab.stopped = true;
  els.steerLabel.textContent = 'STOP!';
  sendLab();
  navigator.vibrate?.([40, 40, 80]);
  setTimeout(() => { lab.stopped = false; sendLab(); }, 1500);
});

let quizLocked = false;
document.querySelectorAll('[data-answer]').forEach((button) => {
  button.addEventListener('click', () => {
    if (quizLocked) return;
    quizLocked = true;
    setTimeout(() => { quizLocked = false; }, 1200);
    lab.answer = button.dataset.answer;
    els.steerLabel.textContent = lab.answer;
    document.querySelectorAll('[data-answer]').forEach((b) => b.classList.toggle('selected', b === button));
    sendLab();
    navigator.vibrate?.(30);
  });
});


let wakeLock = null;
async function keepAwake() {
  try { wakeLock = await navigator.wakeLock?.request('screen'); } catch { /* sem suporte */ }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) keepAwake(); });
keepAwake();
renderOptions();
renderTestGame();
if (els.codeInput.value.length === 4 && profile.name) {
  // Não entra sozinho: Elder confirma nome/avatar antes de aparecer na TV.
  els.status.textContent = `Sala ${els.codeInput.value} pronta para entrar`;
}
