'use strict';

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
  readyButton: document.querySelector('#readyButton'),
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
    <button type="button" data-avatar="${avatar.id}" class="${avatar.id === profile.avatar ? 'selected' : ''}" aria-label="Avatar ${avatar.name}"><img src="${avatarSrc(avatar.id)}" alt=""><span>${avatar.name}</span></button>`).join('');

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
    if (isStoryteller || g.myCard !== null) {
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
        <button type="button" data-dream-vote="${card}" class="${card === g.myCard ? 'own-card' : ''}">
          <img src="${window.DEVANEIO_CARDS[card]}" alt=""></button>`).join('')}</div>
      <p class="hint center">Toque para ver maior. Sua carta está apagada — não vale votar nela.</p>`;
    els.gameContent.querySelectorAll('[data-dream-vote]').forEach((b) =>
      b.addEventListener('click', () => {
        const card = Number(b.dataset.dreamVote);
        openCardZoom(card, card === g.myCard ? null : 'Votar nessa carta', () => {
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
        }).join('')}`).join('')}`;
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
function renderGamePanel() {
  const g = state?.game;
  if (!g) { els.gameContent.innerHTML = ''; return; }
  if (g.id === 'devaneio') { renderDevaneioPanel(g); return; }
  if (g.id === 'stop') { renderStopPanel(g); return; }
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
      ${symbols.map((symbol, i) => `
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
  els.profileMeta.textContent = `Sala ${state.code} · ${state.readyCount} pronto${state.readyCount === 1 ? '' : 's'}`;
  els.phoneWheelSymbol.innerHTML = `<img src="${avatarSrc(player.avatar)}" alt="">`;
  els.readyButton.textContent = player.ready ? 'Pronto! Toque para cancelar' : 'Estou pronto';
  els.readyButton.classList.toggle('is-ready', player.ready);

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
els.readyButton.addEventListener('click', () => {
  const player = currentPlayer();
  send({ type: 'player:ready', ready: !player?.ready });
  navigator.vibrate?.(25);
});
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
