'use strict';

const GAME_STYLE = {
  kart: { color: '#ef4444', detail: '1ª pessoa · 2–8' },
  arena: { color: '#7c3aed', detail: 'monstros · 2–8' },
  golfe: { color: '#22c55e', detail: '9 buracos · 1–8' },
  boliche: { color: '#06b6d4', detail: '10 frames · 1–8' },
  desenha: { color: '#ec4899', detail: 'desenho · 3–12' },
  stop: { color: '#14b8a6', detail: 'palavras · 2–12' },
  quiz: { color: '#3b82f6', detail: 'trivia · 1–12' },
  impostor: { color: '#6366f1', detail: 'blefe · 4–12' },
  cartas: { color: '#f43f5e', detail: 'cartas · 2–8' },
  ludo: { color: '#f59e0b', detail: 'tabuleiro · 2–4' },
  velha: { color: '#a855f7', detail: 'clássico · 2' },
  devaneio: { color: '#8b5cf6', detail: 'sonhos · 3–12' },
  telefone: { color: '#f59e0b', detail: 'desenho · 3–12' },
  decrypto: { color: '#0ea5e9', detail: 'código · 4–12' },
};
const QUIZ_SYMBOLS = ['▲', '●', '■', '◆'];
const QUIZ_COLORS = ['#ef4444', '#3b82f6', '#eab308', '#22c55e'];

const els = {
  qr: document.querySelector('#qr'),
  joinUrl: document.querySelector('#joinUrl'),
  roomCode: document.querySelector('#roomCode'),
  cabinets: document.querySelector('#cabinets'),
  players: document.querySelector('#players'),
  connectedCount: document.querySelector('#connectedCount'),
  readyCount: document.querySelector('#readyCount'),
  selectedGame: document.querySelector('#selectedGame'),
  modeButton: document.querySelector('#modeButton'),
  playButton: document.querySelector('#playButton'),
  kartRace: document.querySelector('#kartRace'),
  raceResult: document.querySelector('#raceResult'),
  connectionStatus: document.querySelector('#connectionStatus'),
  fps: document.querySelector('#fps'),
  inputPlayer: document.querySelector('#inputPlayer'),
  wheel: document.querySelector('#wheel'),
  wheelSymbol: document.querySelector('#wheelSymbol'),
  steerNeedle: document.querySelector('#steerNeedle'),
  steerValue: document.querySelector('#steerValue'),
  latency: document.querySelector('#latency'),
  inputCount: document.querySelector('#inputCount'),
  btnBrake: document.querySelector('#btnBrake'),
  btnItem: document.querySelector('#btnItem'),
  btnTurbo: document.querySelector('#btnTurbo'),
  inputCard: document.querySelector('#inputCard'),
  inputTitle: document.querySelector('#inputTitle'),
  labStage: document.querySelector('#labStage'),
  kartStage: document.querySelector('#kartStage'),
  metricLabel: document.querySelector('#metricLabel'),
  tvMain: document.querySelector('.tv-main'),
  gameStage: document.querySelector('#gameStage'),
  quizConfig: document.querySelector('#quizConfig'),
};

let socket;
let state = null;
let inputCount = 0;
let activeInputPlayerId = null;
let reconnectTimer = null;

function wsUrl() {
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${location.host}/ws`;
}

function send(message) {
  if (socket && socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[char]));
}

function fitGameStage() {
  const wrap = els.gameStage.querySelector('.quiz-wrap');
  if (!wrap || els.gameStage.classList.contains('hidden')) return;
  wrap.style.transform = '';
  const scale = Math.min(1,
    (window.innerWidth - 28) / wrap.scrollWidth,
    (window.innerHeight - 28) / wrap.scrollHeight);
  if (scale < 1) wrap.style.transform = `scale(${scale})`;
}
window.addEventListener('resize', fitGameStage);
function renderState(nextState) {
  state = nextState;
  els.roomCode.textContent = state.code;
  els.connectedCount.textContent = state.connectedCount;
  els.readyCount.textContent = state.readyCount;
  const playable = ['quiz', 'kart', 'devaneio', 'stop', 'desenha', 'impostor', 'velha', 'cartas', 'ludo', 'telefone', 'decrypto'].includes(state.selectedGame);
  els.playButton.classList.toggle('hidden', !(playable && state.mode === 'lobby'));
  const selectedName = state.games.find((g) => g.id === state.selectedGame)?.name || '';
  const MIN_PLAYERS = { quiz: 1, stop: 2, desenha: 3, impostor: 4, cartas: 2, velha: 2, devaneio: 3, telefone: 3, decrypto: 4, kart: 1 };
  const minPlayers = MIN_PLAYERS[state.selectedGame] || 1;
  const connected = state.players.filter((p) => p.connected).length;
  els.playButton.disabled = connected < minPlayers;
  els.playButton.textContent = connected < minPlayers
    ? `${selectedName}: precisa de ${minPlayers} jogadores (${connected} na sala)`
    : `▶ Jogar ${selectedName}`;
  renderGameStage();
  requestAnimationFrame(fitGameStage);
  const racing = state.mode === 'kart-race';
  els.kartRace.classList.toggle('hidden', !racing);
  if (racing && window.KartRace && !window.KartRace.isRunning()) {
    els.raceResult.classList.add('hidden');
    window.KartRace.start(state.players, (sorted) => {
      els.raceResult.innerHTML = `<h2>🏁 Fim da corrida!</h2>` + sorted.map((r) =>
        `<p class="${r.human ? 'human' : ''}">${r.place}º ${escapeHtml(r.name)}${r.finishedAt ? ` · ${r.finishedAt.toFixed(1)}s` : ''}</p>`).join('')
        + '<p class="hint">Toque em ✕ para voltar ao hub</p>';
      els.raceResult.classList.remove('hidden');
    });
  }
  if (!racing && window.KartRace && window.KartRace.isRunning()) window.KartRace.stop();
  els.inputCard.classList.toggle('hidden', state.mode !== 'input-test');
  els.tvMain.classList.toggle('testing', state.mode === 'input-test');

  const joinUrl = `${location.origin}/controle?sala=${state.code}`;
  els.joinUrl.textContent = joinUrl.replace(/^https?:\/\//, '');
  const qrSrc = `/qr?text=${encodeURIComponent(joinUrl)}`;
  if (els.qr.dataset.src !== qrSrc) {
    els.qr.dataset.src = qrSrc;
    els.qr.src = qrSrc;
  }

  const selected = state.games.find((game) => game.id === state.selectedGame);
  els.selectedGame.textContent = selected ? `${selected.name} selecionado` : '';

  els.cabinets.innerHTML = state.games.filter((game) => (state.simpleGames || []).includes(game.id)).map((game) => {
    const style = GAME_STYLE[game.id] || { color: '#64748b', detail: '' };
    const votes = state.votes[game.id] || 0;
    return `
      <button class="cabinet ${game.id === state.selectedGame ? 'selected' : ''}" data-game="${game.id}" style="--game:${style.color}" type="button">
        <span class="screen game-icon">${(window.GAME_ICONS || {})[game.id] || ''}</span>
        <h2>${escapeHtml(game.name)}</h2>
        <p>${style.detail}</p>
        <span class="controls"><i></i><i></i><i></i></span>
      </button>`;
  }).join('');

  els.cabinets.querySelectorAll('[data-game]').forEach((button) => {
    button.addEventListener('click', () => send({ type: 'tv:select-game', gameId: button.dataset.game }));
  });

  if (!state.players.length) {
    els.players.innerHTML = '<div class="empty-players">Aguardando a turma entrar pelo celular…</div>';
  } else {
    els.players.innerHTML = state.players.map((player) => `
      <div class="player ${player.ready ? 'ready' : ''} ${player.connected ? '' : 'offline'}">
        <strong>${escapeHtml(player.name)}</strong>
        <div class="face" style="border-color:${player.color}"><img src="${window.MONSTER_AVATARS[player.avatar] || window.MONSTER_AVATARS['monstro-azul']}" alt=""></div>
      </div>`).join('');
  }

  const active = state.players.find((player) => player.id === activeInputPlayerId)
    || state.players.find((player) => player.connected);
  if (active) {
    activeInputPlayerId = active.id;
    els.inputPlayer.textContent = active.name;
    els.wheelSymbol.innerHTML = `<img src="${window.MONSTER_AVATARS[active.avatar] || window.MONSTER_AVATARS['monstro-azul']}" alt="">`;
    els.latency.textContent = active.latencyMs == null ? '-- ms' : `${active.latencyMs} ms`;
    renderInput(active.input, active);
  } else {
    els.inputPlayer.textContent = 'Aguardando jogador…';
    els.latency.textContent = '-- ms';
  }
}

let gameTimerInterval = null;
let lastSoundKey = '';
function gameSounds(g) {
  if (!g) { lastSoundKey = ''; return; }
  const key = `${g.id}:${g.phase}:${g.round || ''}:${g.index ?? ''}:${g.step ?? ''}`;
  if (key === lastSoundKey) return;
  const first = !lastSoundKey;
  lastSoundKey = key;
  if (first) return;
  if (g.phase === 'finished') window.FliperamaSound?.play('win');
  else if (g.phase === 'reveal' || g.phase === 'round-end') window.FliperamaSound?.play('reveal');
  else if (g.id === 'stop' && g.phase === 'contest') window.FliperamaSound?.play('stop');
  else if (['question', 'writing', 'drawing', 'clue', 'playing'].includes(g.phase)) window.FliperamaSound?.play('start');
}
function renderGameStage() {
  const g = state?.game;
  gameSounds(state?.mode === 'game' ? g : null);
  const show = state?.mode === 'game' && g;
  els.gameStage.classList.toggle('hidden', !show);
  clearInterval(gameTimerInterval);
  if (!show) { els.gameStage.innerHTML = ''; return; }
  if (g.id === 'devaneio') { renderDevaneio(g); return; }
  if (g.id === 'stop') { renderStop(g); return; }
  if (g.id === 'desenha') { renderDesenha(g); return; }
  if (g.id === 'impostor') { renderImpostor(g); return; }
  if (g.id === 'velha') { renderVelha(g); return; }
  if (g.id === 'cartas') { renderCartas(g); return; }
  if (g.id === 'ludo') { renderLudo(g); return; }
  if (g.id === 'telefone') { renderTelefone(g); return; }
  if (g.id === 'decrypto') { renderDecrypto(g); return; }
  if (g.id !== 'quiz') return;
  const nameOf = (id) => state.players.find((p) => p.id === id)?.name || 'Jogador';
  const avatarOf = (id) => {
    const p = state.players.find((pl) => pl.id === id);
    return window.MONSTER_AVATARS[p?.avatar] || window.MONSTER_AVATARS['monstro-azul'];
  };
  const scoreboard = g.scores.map((row, i) => `
    <div class="quiz-score-row ${i === 0 && row.score > 0 ? 'leader' : ''}">
      <span>${i + 1}º</span><img src="${avatarOf(row.playerId)}" alt="">
      <strong>${escapeHtml(nameOf(row.playerId))}</strong>
      ${g.phase === 'reveal' && g.lastPoints[row.playerId] ? `<em>+${g.lastPoints[row.playerId]}</em>` : ''}
      <b>${row.score}</b>
    </div>`).join('');
  if (g.phase === 'setup') {
    const cfg = state.quizConfig || { difficulty: 'misturado', categories: [] };
    const chip = (label, active, attrs) =>
      `<button type="button" class="cfg-chip big ${active ? 'active' : ''}" ${attrs}>${label}</button>`;
    els.gameStage.innerHTML = `
      <div class="quiz-wrap">
        <p class="quiz-eyebrow">Quiz Geral</p>
        <h2 class="quiz-final">Quais temas?</h2>
        <div class="cfg-row center">${(state.quizCategories || []).map((c) =>
          chip(c, cfg.categories.includes(c), `data-cfg-cat="${escapeHtml(c)}"`)).join('')}</div>
        <p class="devaneio-hint">${cfg.categories.length ? `${cfg.categories.length} tema(s) escolhido(s)` : 'Nenhum escolhido = todos os temas'}</p>
        <h2 class="quiz-setup-title">Dificuldade</h2>
        <div class="cfg-row center">${[['misturado', 'Misturado'], ['facil', 'Fácil'], ['medio', 'Médio'], ['dificil', 'Difícil']]
          .map(([v, label]) => chip(label, cfg.difficulty === v, `data-cfg-diff="${v}"`)).join('')}</div>
        <div class="quiz-actions">
          <button class="primary-button" data-game-action="begin" type="button">▶ Começar o Quiz</button>
          <button class="ghost-button" data-game-action="exit" type="button">Voltar ao hub</button>
        </div>
      </div>`;
    els.gameStage.querySelectorAll('[data-cfg-cat]').forEach((b) =>
      b.addEventListener('click', () => {
        const cats = cfg.categories.includes(b.dataset.cfgCat)
          ? cfg.categories.filter((c) => c !== b.dataset.cfgCat)
          : [...cfg.categories, b.dataset.cfgCat];
        send({ type: 'tv:quiz-config', categories: cats });
      }));
    els.gameStage.querySelectorAll('[data-cfg-diff]').forEach((b) =>
      b.addEventListener('click', () => send({ type: 'tv:quiz-config', difficulty: b.dataset.cfgDiff })));
    els.gameStage.querySelectorAll('[data-game-action]').forEach((button) => {
      button.addEventListener('click', () => {
        if (button.dataset.gameAction === 'begin') send({ type: 'tv:quiz-begin' });
        else send({ type: 'tv:end-game' });
      });
    });
    return;
  }
  if (g.phase === 'finished') {
    els.gameStage.innerHTML = `
      <div class="quiz-wrap">
        <p class="quiz-eyebrow">Quiz Geral</p>
        <h2 class="quiz-final">🏆 ${escapeHtml(nameOf(g.scores[0]?.playerId))} venceu!</h2>
        <div class="quiz-scores final">${scoreboard}</div>
        <div class="quiz-actions">
          <button class="primary-button" data-game-action="again" type="button">Jogar de novo</button>
          <button class="ghost-button" data-game-action="exit" type="button">Voltar ao hub</button>
        </div>
      </div>`;
  } else {
    els.gameStage.innerHTML = `
      <div class="quiz-wrap">
        <div class="quiz-top">
          <span>Pergunta ${g.index + 1} de ${g.total} · ${escapeHtml(g.category)}</span>
          <strong id="quizTimer">--</strong>
          <span>${g.answeredCount} responderam</span>
        </div>
        <div class="quiz-bar"><i id="quizBarFill"></i></div>
        <h2 class="quiz-question">${escapeHtml(g.question)}</h2>
        <div class="quiz-options">
          ${g.options.map((option, i) => `
            <div class="quiz-option ${g.phase === 'reveal' ? (i === g.correctIndex ? 'correct' : 'dim') : ''}" style="--opt:${QUIZ_COLORS[i]}">
              <span>${QUIZ_SYMBOLS[i]}</span><strong>${escapeHtml(option)}</strong>
              ${g.phase === 'reveal' && i === g.correctIndex ? '<em>✓ certa</em>' : ''}
            </div>`).join('')}
        </div>
        <div class="quiz-scores">${scoreboard}</div>
        <button class="exit-race" data-game-action="exit" type="button">✕ Sair do jogo</button>
      </div>`;
    const deadline = Date.now() + (g.endsInMs ?? Math.max(0, g.endsAt - Date.now()));
    const tick = () => {
      const left = Math.max(0, (deadline - Date.now()) / 1000);
      const timer = document.querySelector('#quizTimer');
      const fill = document.querySelector('#quizBarFill');
      if (timer) timer.textContent = g.phase === 'question' ? `${Math.ceil(left)}s` : '…';
      if (fill) fill.style.width = `${Math.min(100, left / (g.phase === 'question' ? (g.timeLimit || 15) : 4.5) * 100)}%`;
    };
    tick();
    gameTimerInterval = setInterval(tick, 120);
  }
  els.gameStage.querySelectorAll('[data-game-action]').forEach((button) => {
    button.addEventListener('click', () => {
      if (button.dataset.gameAction === 'again') send({ type: 'tv:start-game' });
      else send({ type: 'tv:end-game' });
    });
  });
}

function renderDevaneio(g) {
  const nameOf = (id) => state.players.find((p) => p.id === id)?.name || 'Jogador';
  const avatarOf = (id) => {
    const p = state.players.find((pl) => pl.id === id);
    return window.MONSTER_AVATARS[p?.avatar] || window.MONSTER_AVATARS['monstro-azul'];
  };
  const scoreboard = g.scores.map((row, i) => `
    <div class="quiz-score-row ${i === 0 && row.score > 0 ? 'leader' : ''}">
      <span>${i + 1}º</span><img src="${avatarOf(row.playerId)}" alt="">
      <strong>${escapeHtml(nameOf(row.playerId))}</strong>
      ${g.phase === 'reveal' && g.lastPoints[row.playerId] ? `<em>+${g.lastPoints[row.playerId]}</em>` : ''}
      <b>${row.score}</b>
    </div>`).join('');
  let body = '';
  if (g.phase === 'finished') {
    body = `<h2 class="quiz-final">🌙 ${escapeHtml(nameOf(g.scores[0]?.playerId))} sonhou melhor!</h2>
      <div class="quiz-scores final">${scoreboard}</div>
      <div class="quiz-actions">
        <button class="primary-button" data-game-action="again" type="button">Sonhar de novo</button>
        <button class="ghost-button" data-game-action="exit" type="button">Voltar ao hub</button>
      </div>`;
  } else if (g.phase === 'clue') {
    body = `<div class="devaneio-center">
      <img class="devaneio-avatar" src="${avatarOf(g.storytellerId)}" alt="">
      <h2>${escapeHtml(nameOf(g.storytellerId))} está sonhando…</h2>
      <p>Escolhendo uma carta e uma dica no celular</p></div>
      <div class="quiz-scores">${scoreboard}</div>`;
  } else if (g.phase === 'decoy') {
    body = `<p class="devaneio-clue">“${escapeHtml(g.clue)}”</p>
      <div class="devaneio-center"><h2>Quem mais sonha com isso?</h2>
      <p>${g.playedCount} de ${g.playerCount} cartas na mesa — escolham uma carta que combine com a dica</p></div>
      <div class="quiz-scores">${scoreboard}</div>`;
  } else {
    body = `<p class="devaneio-clue">“${escapeHtml(g.clue)}”</p>
      <h2 class="devaneio-title">${g.phase === 'vote' ? 'Qual é a carta de ' + escapeHtml(nameOf(g.storytellerId)) + '?' : 'Era essa!'}</h2>
      <div class="devaneio-table">
        ${g.table.map((card) => `
          <figure class="devaneio-card ${g.phase === 'reveal' ? (card === g.correctCard ? 'correct' : 'dim') : ''}">
            <img src="${window.DEVANEIO_CARDS[card]}" alt="">
            ${g.phase === 'reveal' ? `<figcaption>${escapeHtml(nameOf(g.owners[card]))}${card === g.correctCard ? ' · a carta do sonho ✓' : ''}</figcaption>` : ''}
          </figure>`).join('')}
      </div>
      ${g.phase === 'vote' ? `<p class="devaneio-hint">${g.voteCount} de ${g.playerCount - 1} votos — votem no celular</p>` : ''}
      <div class="quiz-scores">${scoreboard}</div>
      ${g.phase === 'reveal' ? `<div class="quiz-actions"><button class="primary-button" data-game-action="next" type="button">Próximo sonho</button></div>` : ''}`;
  }
  els.gameStage.innerHTML = `
    <div class="quiz-wrap">
      <p class="quiz-eyebrow">Devaneio · rodada ${g.round} · primeiro a 30 vence</p>
      ${body}
      <button class="exit-race" data-game-action="exit" type="button">✕ Sair do jogo</button>
    </div>`;
  els.gameStage.querySelectorAll('[data-game-action]').forEach((button) => {
    button.addEventListener('click', () => {
      if (button.dataset.gameAction === 'again') send({ type: 'tv:start-game' });
      else if (button.dataset.gameAction === 'next') send({ type: 'tv:devaneio-next' });
      else send({ type: 'tv:end-game' });
    });
  });
}

function renderStop(g) {
  const nameOf = (id) => state.players.find((p) => p.id === id)?.name || 'Jogador';
  const avatarOf = (id) => {
    const p = state.players.find((pl) => pl.id === id);
    return window.MONSTER_AVATARS[p?.avatar] || window.MONSTER_AVATARS['monstro-azul'];
  };
  const scoreboard = g.scores.map((row, i) => `
    <div class="quiz-score-row ${i === 0 && row.score > 0 ? 'leader' : ''}">
      <span>${i + 1}º</span><img src="${avatarOf(row.playerId)}" alt="">
      <strong>${escapeHtml(nameOf(row.playerId))}</strong>
      ${g.phase === 'reveal' && g.lastPoints[row.playerId] ? `<em>+${g.lastPoints[row.playerId]}</em>` : ''}
      <b>${row.score}</b>
    </div>`).join('');
  let body = '';
  if (g.phase === 'setup') {
    const chosen = state.stopChosen || [];
    const chip = (label, active) =>
      `<button type="button" class="cfg-chip big ${active ? 'active' : ''}" data-stop-cat="${escapeHtml(label)}">${escapeHtml(label)}</button>`;
    els.gameStage.innerHTML = `
      <div class="quiz-wrap">
        <p class="quiz-eyebrow">Stop Relâmpago</p>
        <h2 class="quiz-final">Quais temas?</h2>
        <div class="cfg-row center">${(state.stopCategories || []).map((c) => chip(c, chosen.includes(c))).join('')}</div>
        <p class="devaneio-hint">${chosen.length} tema(s) escolhido(s)${chosen.length < 5 ? ' — escolha pelo menos 5' : ''}</p>
        <div class="quiz-actions">
          <button class="primary-button" data-game-action="begin" type="button" ${chosen.length < 5 ? 'disabled' : ''}>▶ Começar o Stop</button>
          <button class="ghost-button" data-game-action="exit" type="button">Voltar ao hub</button>
        </div>
      </div>`;
    els.gameStage.querySelectorAll('[data-stop-cat]').forEach((b) =>
      b.addEventListener('click', () => {
        const cats = chosen.includes(b.dataset.stopCat)
          ? chosen.filter((c) => c !== b.dataset.stopCat)
          : [...chosen, b.dataset.stopCat];
        send({ type: 'tv:stop-config', categories: cats });
      }));
    els.gameStage.querySelectorAll('[data-game-action]').forEach((button) => {
      button.addEventListener('click', () => {
        if (button.dataset.gameAction === 'begin') send({ type: 'tv:stop-begin' });
        else send({ type: 'tv:end-game' });
      });
    });
    return;
  }
  if (g.phase === 'finished') {
    body = `<h2 class="quiz-final">⚡ ${escapeHtml(nameOf(g.scores[0]?.playerId))} foi o mais rápido!</h2>
      <div class="quiz-scores final">${scoreboard}</div>
      <div class="quiz-actions">
        <button class="primary-button" data-game-action="again" type="button">Jogar de novo</button>
        <button class="ghost-button" data-game-action="exit" type="button">Voltar ao hub</button>
      </div>`;
  } else if (g.phase === 'writing') {
    body = `<div class="stop-letter-big">${g.letter}</div>
      <div class="stop-cats">${g.categories.map((c) => `<span>${escapeHtml(c)}</span>`).join('')}</div>
      <p class="devaneio-hint"><strong id="stopTimer">--</strong> · ${g.answeredCount} de ${g.playerCount} já entregaram</p>
      <div class="quiz-scores">${scoreboard}</div>`;
  } else {
    const rows = g.scores.map((row) => row.playerId);
    body = `${g.stopperId ? `<p class="devaneio-clue">STOP de ${escapeHtml(nameOf(g.stopperId))}! 🛑</p>` : ''}
      <table class="stop-table">
        <tr><th></th>${g.categories.map((c) => `<th>${escapeHtml(c)}</th>`).join('')}</tr>
        ${rows.map((pid) => `<tr>
          <td class="stop-name"><img src="${avatarOf(pid)}" alt=""> ${escapeHtml(nameOf(pid))}</td>
          ${g.categories.map((c, i) => {
            const word = g.answers[pid]?.[i] || '—';
            const contests = g.contestCounts[`${pid}:${i}`] || 0;
            const suspect = (g.suspects || []).includes(`${pid}:${i}`);
            const pts = g.phase === 'reveal' ? (g.wordPoints?.[pid]?.[i] ?? null) : null;
            return `<td class="${contests ? 'contested' : ''}">${escapeHtml(word)}${suspect ? ' <em>⚠️</em>' : ''}${contests ? ` <em>${suspect ? '💾' : '🚫'}${contests}</em>` : ''}${pts !== null ? ` <b class="${pts ? 'pts-ok' : 'pts-zero'}">${pts ? `+${pts}` : '0'}</b>` : ''}</td>`;
          }).join('')}
        </tr>`).join('')}
      </table>
      <p class="devaneio-hint">${g.phase === 'contest'
        ? `Validem no celular sem pressa: 🚫 contesta, 💾 salva a ⚠️. Maioria decide · ${g.readyCount} de ${g.playerCount} prontos`
        : 'Única vale 10 · repetida vale 5 · STOP válido +5'}</p>
      <div class="quiz-scores">${scoreboard}</div>
      <div class="quiz-actions"><button class="primary-button" data-game-action="next" type="button">
        ${g.phase === 'contest' ? 'Contar os pontos' : g.round >= g.totalRounds ? 'Ver o resultado' : 'Próxima letra'}</button></div>`;
  }
  els.gameStage.innerHTML = `
    <div class="quiz-wrap">
      <p class="quiz-eyebrow">Stop Relâmpago · rodada ${g.round} de ${g.totalRounds}</p>
      ${body}
      <button class="exit-race" data-game-action="exit" type="button">✕ Sair do jogo</button>
    </div>`;
  if (g.phase === 'writing') {
    const deadline = Date.now() + (g.endsInMs ?? Math.max(0, g.endsAt - Date.now()));
    const tick = () => {
      const el = document.querySelector('#stopTimer');
      if (el) el.textContent = `${Math.max(0, Math.ceil((deadline - Date.now()) / 1000))}s`;
    };
    tick();
    gameTimerInterval = setInterval(tick, 250);
  }
  els.gameStage.querySelectorAll('[data-game-action]').forEach((button) => {
    button.addEventListener('click', () => {
      if (button.dataset.gameAction === 'again') send({ type: 'tv:start-game' });
      else if (button.dataset.gameAction === 'next') send({ type: 'tv:stop-next' });
      else send({ type: 'tv:end-game' });
    });
  });
}

function renderDesenha(g) {
  const nameOf = (id) => state.players.find((p) => p.id === id)?.name || 'Jogador';
  const avatarOf = (id) => {
    const p = state.players.find((pl) => pl.id === id);
    return window.MONSTER_AVATARS[p?.avatar] || window.MONSTER_AVATARS['monstro-azul'];
  };
  const scoreboard = g.scores.map((row, i) => `
    <div class="quiz-score-row ${i === 0 && row.score > 0 ? 'leader' : ''}">
      <span>${i + 1}º</span><img src="${avatarOf(row.playerId)}" alt="">
      <strong>${escapeHtml(nameOf(row.playerId))}</strong>
      ${g.guessed.includes(row.playerId) ? '<em>✓</em>' : ''}
      <b>${row.score}</b>
    </div>`).join('');
  let body = '';
  if (g.phase === 'finished') {
    body = `<h2 class="quiz-final">✏️ ${escapeHtml(nameOf(g.scores[0]?.playerId))} desenhou melhor!</h2>
      <div class="quiz-scores final">${scoreboard}</div>
      <div class="quiz-actions">
        <button class="primary-button" data-game-action="again" type="button">Jogar de novo</button>
        <button class="ghost-button" data-game-action="exit" type="button">Voltar ao hub</button>
      </div>`;
  } else if (g.phase === 'choose') {
    body = `<div class="devaneio-center">
      <img class="devaneio-avatar" src="${avatarOf(g.drawerId)}" alt="">
      <h2>${escapeHtml(nameOf(g.drawerId))} vai desenhar…</h2>
      <p>Escolhendo a palavra no celular</p></div>
      <div class="quiz-scores">${scoreboard}</div>`;
  } else {
    body = `<div class="desenha-layout">
      <canvas id="tvDrawCanvas" width="900" height="620"></canvas>
      <div class="desenha-side">
        <p class="desenha-hint">${g.phase === 'reveal' ? `Era: <strong>${escapeHtml(g.word || '')}</strong>` : escapeHtml(g.hint)}</p>
        <p class="devaneio-hint">${g.phase === 'drawing' ? `<strong id="desenhaTimer">--</strong> · ` : ''}${g.guessed.length} acertaram</p>
        <div class="desenha-guesses">${g.guesses.map((guess) =>
          `<p class="${guess.correct ? 'correct' : ''}"><strong>${escapeHtml(nameOf(guess.playerId))}:</strong> ${escapeHtml(guess.text)}</p>`).join('')}</div>
        <div class="quiz-scores">${scoreboard}</div>
        ${g.phase === 'reveal' ? `<div class="quiz-actions"><button class="primary-button" data-game-action="next" type="button">${g.round >= g.totalRounds ? 'Ver o resultado' : 'Próximo desenho'}</button></div>` : ''}
      </div>
    </div>`;
  }
  els.gameStage.innerHTML = `
    <div class="quiz-wrap">
      <p class="quiz-eyebrow">Desenha Aí · rodada ${g.round} de ${g.totalRounds} · ${escapeHtml(nameOf(g.drawerId))} desenha</p>
      ${body}
      <button class="exit-race" data-game-action="exit" type="button">✕ Sair do jogo</button>
    </div>`;
  redrawDrawCanvas();
  if (g.phase === 'drawing') {
    const deadline = Date.now() + (g.endsInMs || 60000);
    const tick = () => {
      const el = document.querySelector('#desenhaTimer');
      if (el) el.textContent = `${Math.max(0, Math.ceil((deadline - Date.now()) / 1000))}s`;
    };
    tick();
    gameTimerInterval = setInterval(tick, 250);
  }
  els.gameStage.querySelectorAll('[data-game-action]').forEach((button) => {
    button.addEventListener('click', () => {
      if (button.dataset.gameAction === 'again') send({ type: 'tv:start-game' });
      else if (button.dataset.gameAction === 'next') send({ type: 'tv:desenha-next' });
      else send({ type: 'tv:end-game' });
    });
  });
}

function renderImpostor(g) {
  const nameOf = (id) => state.players.find((p) => p.id === id)?.name || 'Jogador';
  const avatarOf = (id) => {
    const p = state.players.find((pl) => pl.id === id);
    return window.MONSTER_AVATARS[p?.avatar] || window.MONSTER_AVATARS['monstro-azul'];
  };
  const scoreboard = g.scores.map((row, i) => `
    <div class="quiz-score-row ${i === 0 && row.score > 0 ? 'leader' : ''}">
      <span>${i + 1}º</span><img src="${avatarOf(row.playerId)}" alt="">
      <strong>${escapeHtml(nameOf(row.playerId))}</strong>
      ${g.phase === 'reveal' && g.lastPoints[row.playerId] ? `<em>+${g.lastPoints[row.playerId]}</em>` : ''}
      <b>${row.score}</b>
    </div>`).join('');
  const clueCards = state.players.filter((p) => g.scores.some((r) => r.playerId === p.id)).map((p) => `
    <div class="impostor-card ${g.phase !== 'clue' && g.phase !== 'vote' && p.id === g.impostorId ? 'impostor' : ''}">
      <img src="${avatarOf(p.id)}" alt="">
      <strong>${escapeHtml(p.name)}</strong>
      <span>${g.clues[p.id] ? `“${escapeHtml(g.clues[p.id])}”` : '…'}</span>
      ${g.votes && Object.values(g.votes).filter((v) => v === p.id).length
        ? `<em>${Object.values(g.votes).filter((v) => v === p.id).length} voto(s)</em>` : ''}
    </div>`).join('');
  let body = '';
  if (g.phase === 'finished') {
    body = `<h2 class="quiz-final">👁️ ${escapeHtml(nameOf(g.scores[0]?.playerId))} venceu!</h2>
      <div class="quiz-scores final">${scoreboard}</div>
      <div class="quiz-actions">
        <button class="primary-button" data-game-action="again" type="button">Jogar de novo</button>
        <button class="ghost-button" data-game-action="exit" type="button">Voltar ao hub</button>
      </div>`;
  } else if (g.phase === 'clue') {
    body = `<p class="devaneio-clue">Categoria: ${escapeHtml(g.category)}</p>
      <h2 class="devaneio-title">Um de vocês não sabe a palavra…</h2>
      <p class="devaneio-hint">${g.clueCount} de ${g.playerCount} dicas — cada um escreve uma dica no celular</p>
      <div class="impostor-grid">${clueCards}</div>
      <div class="quiz-scores">${scoreboard}</div>`;
  } else if (g.phase === 'vote') {
    body = `<p class="devaneio-clue">Categoria: ${escapeHtml(g.category)}</p>
      <h2 class="devaneio-title">Quem é o impostor?</h2>
      <p class="devaneio-hint">${g.voteCount} de ${g.playerCount} votos — votem no celular</p>
      <div class="impostor-grid">${clueCards}</div>
      <div class="quiz-scores">${scoreboard}</div>
      ${(g.clueRound || 1) < 3 ? '<div class="quiz-actions"><button class="ghost-button" data-game-action="more-clues" type="button">💡 Sem certeza? Mais uma rodada de dicas</button></div>' : ''}`;
  } else if (g.phase === 'guess') {
    body = `<h2 class="quiz-final">👁️ ${escapeHtml(nameOf(g.impostorId))} era o impostor!</h2>
      <p class="devaneio-hint">Última chance: adivinhar a palavra no celular vale +2</p>
      <div class="impostor-grid">${clueCards}</div>
      <div class="quiz-scores">${scoreboard}</div>`;
  } else {
    body = `<h2 class="quiz-final">${g.caught ? '🎉 Impostor pego!' : '😈 O impostor escapou!'}</h2>
      <p class="devaneio-clue">A palavra era: ${escapeHtml(g.word || '')}</p>
      <p class="devaneio-hint">${escapeHtml(nameOf(g.impostorId))} era o impostor</p>
      <div class="impostor-grid">${clueCards}</div>
      <div class="quiz-scores">${scoreboard}</div>
      <div class="quiz-actions"><button class="primary-button" data-game-action="next" type="button">${g.round >= g.totalRounds ? 'Ver o resultado' : 'Próxima rodada'}</button></div>`;
  }
  els.gameStage.innerHTML = `
    <div class="quiz-wrap">
      <p class="quiz-eyebrow">Impostor · rodada ${g.round} de ${g.totalRounds}</p>
      ${body}
      <button class="exit-race" data-game-action="exit" type="button">✕ Sair do jogo</button>
    </div>`;
  els.gameStage.querySelectorAll('[data-game-action]').forEach((button) => {
    button.addEventListener('click', () => {
      if (button.dataset.gameAction === 'again') send({ type: 'tv:start-game' });
      else if (button.dataset.gameAction === 'next') send({ type: 'tv:impostor-next' });
      else if (button.dataset.gameAction === 'more-clues') send({ type: 'tv:impostor-more-clues' });
      else send({ type: 'tv:end-game' });
    });
  });
}

function renderVelha(g) {
  const nameOf = (id) => state.players.find((p) => p.id === id)?.name || 'Jogador';
  const avatarOf = (id) => {
    const p = state.players.find((pl) => pl.id === id);
    return window.MONSTER_AVATARS[p?.avatar] || window.MONSTER_AVATARS['monstro-azul'];
  };
  const scoreOf = (id) => g.scores.find((r) => r.playerId === id)?.score || 0;
  const versus = g.playerIds.map((pid, i) => `
    <div class="velha-player ${g.phase === 'playing' && g.turnId === pid ? 'turn' : ''}">
      <img src="${avatarOf(pid)}" alt="">
      <strong>${escapeHtml(nameOf(pid))}</strong>
      <span class="velha-mark ${i === 0 ? 'x' : 'o'}">${i === 0 ? '✕' : '○'}</span>
      <b>${scoreOf(pid)}</b>
    </div>`).join('<span class="velha-vs">×</span>');
  let status = '';
  if (g.phase === 'playing') status = `Vez de ${escapeHtml(nameOf(g.turnId))}`;
  else if (g.phase === 'round-end') status = g.winnerId ? `${escapeHtml(nameOf(g.winnerId))} venceu a rodada!` : 'Empate!';
  else status = `🏆 ${escapeHtml(nameOf(g.winnerId))} venceu a partida!`;
  els.gameStage.innerHTML = `
    <div class="quiz-wrap">
      <p class="quiz-eyebrow">Jogo da Velha · melhor de 3${g.queue?.length ? ` · fila: ${g.queue.map((pid) => escapeHtml(nameOf(pid))).join(', ')}` : ''}</p>
      <div class="velha-versus">${versus}</div>
      <h2 class="devaneio-title">${status}</h2>
      <div class="velha-board">
        ${g.board.map((cell, i) => `<div class="velha-cell ${g.winLine.includes(i) ? 'win' : ''} ${cell === 'X' ? 'x' : 'o'}">${cell === 'X' ? '✕' : cell === 'O' ? '○' : ''}</div>`).join('')}
      </div>
      ${g.phase === 'round-end' ? '<div class="quiz-actions"><button class="primary-button" data-game-action="next" type="button">Próxima rodada</button></div>' : ''}
      ${g.phase === 'finished' ? `<div class="quiz-actions">
        <button class="primary-button" data-game-action="again" type="button">Jogar de novo</button>
        <button class="ghost-button" data-game-action="exit" type="button">Voltar ao hub</button></div>` : ''}
      <button class="exit-race" data-game-action="exit" type="button">✕ Sair do jogo</button>
    </div>`;
  els.gameStage.querySelectorAll('[data-game-action]').forEach((button) => {
    button.addEventListener('click', () => {
      if (button.dataset.gameAction === 'again') send({ type: 'tv:start-game' });
      else if (button.dataset.gameAction === 'next') send({ type: 'tv:velha-next' });
      else send({ type: 'tv:end-game' });
    });
  });
}

const CARD_HEX = { vermelho: '#ef4444', azul: '#3b82f6', amarelo: '#eab308', verde: '#22c55e', preto: '#1e293b' };
const CARD_LABEL = { pular: '⊘', inverter: '⇄', curinga: '🌈' };
function cardHtml(card, extra = '') {
  return `<div class="playing-card ${extra}" style="--card:${CARD_HEX[card.color]}">
    <span>${CARD_LABEL[card.value] || card.value}</span></div>`;
}
function renderCartas(g) {
  const nameOf = (id) => state.players.find((p) => p.id === id)?.name || 'Jogador';
  const avatarOf = (id) => {
    const p = state.players.find((pl) => pl.id === id);
    return window.MONSTER_AVATARS[p?.avatar] || window.MONSTER_AVATARS['monstro-azul'];
  };
  const players = g.playerIds.map((pid) => `
    <div class="impostor-card ${g.phase === 'playing' && g.turnId === pid ? 'turn-card' : ''}">
      <img src="${avatarOf(pid)}" alt="">
      <strong>${escapeHtml(nameOf(pid))}</strong>
      <span>${g.handCounts[pid]} carta(s)${g.handCounts[pid] === 1 ? ' · UNO!' : ''}</span>
    </div>`).join('');
  els.gameStage.innerHTML = `
    <div class="quiz-wrap">
      <p class="quiz-eyebrow">Cartas Coloridas</p>
      ${g.phase === 'finished'
        ? `<h2 class="quiz-final">🃏 ${escapeHtml(nameOf(g.winnerId))} venceu!</h2>`
        : `<h2 class="devaneio-title">Vez de ${escapeHtml(nameOf(g.turnId))} ${g.direction === 1 ? '↻' : '↺'} · ⏱️ <span id="cartasTimer">60</span>s</h2>`}
      <div class="cartas-table">
        <div class="playing-card deck"><span>🂠</span><small>${g.deckCount} no monte</small></div>
        ${cardHtml(g.top, 'top')}
      </div>
      <p class="devaneio-hint">Cor atual: <strong style="color:${CARD_HEX[g.currentColor]}">${g.currentColor}</strong>${g.lastAction ? ` · ${escapeHtml(g.lastAction)}` : ''}</p>
      <div class="impostor-grid">${players}</div>
      ${g.phase === 'finished' ? `<div class="quiz-actions">
        <button class="primary-button" data-game-action="again" type="button">Jogar de novo</button>
        <button class="ghost-button" data-game-action="exit" type="button">Voltar ao hub</button></div>` : ''}
      <button class="exit-race" data-game-action="exit" type="button">✕ Sair do jogo</button>
    </div>`;
  els.gameStage.querySelectorAll('[data-game-action]').forEach((button) => {
    button.addEventListener('click', () => {
      if (button.dataset.gameAction === 'again') send({ type: 'tv:start-game' });
      else send({ type: 'tv:end-game' });
    });
  });
  clearInterval(window.cartasTimerInt);
  if (g.phase === 'playing' && g.turnEndsInMs != null) {
    const deadline = Date.now() + g.turnEndsInMs;
    const tick = () => {
      const el = document.querySelector('#cartasTimer');
      if (el) el.textContent = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    };
    tick();
    window.cartasTimerInt = setInterval(tick, 500);
  }
}

const LUDO_PATH = [
  [6,1],[6,2],[6,3],[6,4],[6,5],[5,6],[4,6],[3,6],[2,6],[1,6],[0,6],[0,7],[0,8],
  [1,8],[2,8],[3,8],[4,8],[5,8],[6,9],[6,10],[6,11],[6,12],[6,13],[6,14],[7,14],[8,14],
  [8,13],[8,12],[8,11],[8,10],[8,9],[9,8],[10,8],[11,8],[12,8],[13,8],[14,8],[14,7],[14,6],
  [13,6],[12,6],[11,6],[10,6],[9,6],[8,5],[8,4],[8,3],[8,2],[8,1],[8,0],[7,0],[6,0],
];
const LUDO_HOME = [
  [[7,1],[7,2],[7,3],[7,4],[7,5],[7,6]],
  [[1,7],[2,7],[3,7],[4,7],[5,7],[6,7]],
  [[7,13],[7,12],[7,11],[7,10],[7,9],[7,8]],
  [[13,7],[12,7],[11,7],[10,7],[9,7],[8,7]],
];
const LUDO_BASES = [
  [[1,1],[4,1],[1,4],[4,4]],
  [[1,10],[4,10],[1,13],[4,13]],
  [[10,10],[13,10],[10,13],[13,13]],
  [[10,1],[13,1],[10,4],[13,4]],
];
const LUDO_COLORS = ['#ef4444', '#22c55e', '#eab308', '#3b82f6'];
const LUDO_STARTS_TV = [0, 13, 26, 39];
function renderLudo(g) {
  const nameOf = (id) => state.players.find((p) => p.id === id)?.name || 'Jogador';
  const avatarOf = (id) => {
    const p = state.players.find((pl) => pl.id === id);
    return window.MONSTER_AVATARS[p?.avatar] || window.MONSTER_AVATARS['monstro-azul'];
  };
  const cells = new Map();
  const key = (x, y) => `${x},${y}`;
  LUDO_PATH.forEach(([x, y], i) => cells.set(key(x, y), { type: 'path', index: i }));
  LUDO_HOME.forEach((home, pi) => home.forEach(([x, y]) => cells.set(key(x, y), { type: 'home', player: pi })));
  const pawnAt = new Map();
  g.playerIds.forEach((pid, pi) => {
    (g.pawns[pid] || []).forEach((pos, pawnIdx) => {
      let xy;
      if (pos === -1) xy = LUDO_BASES[pi][pawnIdx];
      else if (pos <= 50) xy = LUDO_PATH[(LUDO_STARTS_TV[pi] + pos) % 52];
      else if (pos <= 56) xy = LUDO_HOME[pi][pos - 51];
      else xy = [7, 7];
      const k = key(xy[0], xy[1]);
      if (!pawnAt.has(k)) pawnAt.set(k, []);
      pawnAt.get(k).push({ pi, pid });
    });
  });
  let board = '';
  for (let y = 0; y < 15; y += 1) {
    for (let x = 0; x < 15; x += 1) {
      const cell = cells.get(key(x, y));
      const pawns = pawnAt.get(key(x, y)) || [];
      let bg = 'transparent';
      if (x < 6 && y < 6) bg = 'rgba(239,68,68,.25)';
      else if (x < 6 && y > 8) bg = 'rgba(34,197,94,.25)';
      else if (x > 8 && y > 8) bg = 'rgba(234,179,8,.25)';
      else if (x > 8 && y < 6) bg = 'rgba(59,130,246,.25)';
      else if (cell?.type === 'home') bg = LUDO_COLORS[cell.player];
      else if (cell?.type === 'path') bg = '#e2e8f0';
      if (x === 7 && y === 7) bg = '#fbbf24';
      board += `<div class="ludo-cell" style="background:${bg}">
        ${pawns.map((pawn) => `<span class="ludo-pawn" style="background:${LUDO_COLORS[pawn.pi]}"></span>`).join('')}
      </div>`;
    }
  }
  const players = g.playerIds.map((pid, pi) => `
    <div class="impostor-card ${g.phase !== 'finished' && g.turnId === pid ? 'turn-card' : ''}">
      <img src="${avatarOf(pid)}" alt="">
      <strong>${escapeHtml(nameOf(pid))}</strong>
      <span style="color:${LUDO_COLORS[pi]}">● ${(g.pawns[pid] || []).filter((pos) => pos === 57).length}/4 em casa</span>
    </div>`).join('');
  els.gameStage.innerHTML = `
    <div class="quiz-wrap">
      <p class="quiz-eyebrow">Ludo</p>
      <h2 class="devaneio-title">${g.phase === 'finished'
        ? `🎲 ${escapeHtml(nameOf(g.winnerId))} venceu!`
        : `Vez de ${escapeHtml(nameOf(g.turnId))}${g.dice ? ` · dado: ${g.dice}` : ''}`}</h2>
      <div class="ludo-layout">
        <div class="ludo-board">${board}</div>
        <div>
          <p class="devaneio-hint">${escapeHtml(g.lastAction || 'Role o dado no celular')}</p>
          <div class="impostor-grid">${players}</div>
          ${g.phase === 'finished' ? `<div class="quiz-actions">
            <button class="primary-button" data-game-action="again" type="button">Jogar de novo</button>
            <button class="ghost-button" data-game-action="exit" type="button">Voltar ao hub</button></div>` : ''}
        </div>
      </div>
      <button class="exit-race" data-game-action="exit" type="button">✕ Sair do jogo</button>
    </div>`;
  els.gameStage.querySelectorAll('[data-game-action]').forEach((button) => {
    button.addEventListener('click', () => {
      if (button.dataset.gameAction === 'again') send({ type: 'tv:start-game' });
      else send({ type: 'tv:end-game' });
    });
  });
}

function renderTelefone(g) {
  const nameOf = (id) => state.players.find((p) => p.id === id)?.name || 'Jogador';
  let body = '';
  if (g.phase === 'playing') {
    body = `<h2 class="devaneio-title">📞 Passo ${g.step + 1} de ${g.totalSteps}</h2>
      <p class="devaneio-hint">${g.submittedCount} de ${g.playerCount} já enviaram — ${g.step % 2 === 0 ? 'desenhando…' : 'descrevendo…'}</p>
      <div class="impostor-grid">${state.players.filter((p) => !p.bot || true).slice(0, g.playerCount).map((p) => `
        <div class="impostor-card"><img src="${window.MONSTER_AVATARS[p.avatar] || ''}" alt="">
        <strong>${escapeHtml(p.name)}</strong></div>`).join('')}</div>`;
  } else {
    const chain = g.chains[g.revealChain];
    const entries = chain ? chain.entries : [];
    body = `<h2 class="devaneio-title">📞 Álbum ${g.revealChain + 1} de ${g.chains.length} — começou com ${escapeHtml(nameOf(chain?.ownerId))}</h2>
      <p class="devaneio-hint">Revelando na ordem: frase inicial → desenho → descrição → desenho…</p>
      <div class="telefone-album">
        ${entries.map((entry, i) => `
          <div class="telefone-entry">
            <p class="hint">${i === 0 ? 'Frase inicial' : `${entry.type === 'drawing' ? 'Desenho' : 'Descrição'} de ${escapeHtml(nameOf(entry.authorId))}`}</p>
            ${entry.type === 'drawing'
              ? `<canvas class="telefone-canvas" width="900" height="620" data-strokes='${JSON.stringify(entry.strokes).replace(/'/g, '&#39;')}'></canvas>`
              : `<p class="telefone-text">“${escapeHtml(entry.text)}”</p>`}
          </div>`).join('')}
      </div>
      ${g.phase === 'reveal'
        ? `<div class="quiz-actions"><button class="primary-button" data-game-action="next" type="button">${g.revealStep < entries.length - 1 ? 'Revelar o próximo ▶' : g.revealChain < g.chains.length - 1 ? 'Próximo álbum ▶' : 'Terminar ▶'}</button></div>`
        : `<div class="quiz-actions">
            <button class="primary-button" data-game-action="again" type="button">Jogar de novo</button>
            <button class="ghost-button" data-game-action="exit" type="button">Voltar ao hub</button></div>`}`;
  }
  els.gameStage.innerHTML = `
    <div class="quiz-wrap">
      <p class="quiz-eyebrow">Telefone Desenhado</p>
      ${body}
      <button class="exit-race" data-game-action="exit" type="button">✕ Sair do jogo</button>
    </div>`;
  els.gameStage.querySelectorAll('.telefone-canvas').forEach((canvas) => {
    const ctx = canvas.getContext('2d');
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = 11;
    let strokes = [];
    try { strokes = JSON.parse(canvas.dataset.strokes); } catch { strokes = []; }
    for (const stroke of strokes) {
      ctx.strokeStyle = stroke.color;
      ctx.beginPath();
      stroke.points.forEach((pt, i) => {
        const x = pt.x * canvas.width; const y = pt.y * canvas.height;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
    }
  });
  els.gameStage.querySelectorAll('[data-game-action]').forEach((button) => {
    button.addEventListener('click', () => {
      if (button.dataset.gameAction === 'again') send({ type: 'tv:start-game' });
      else if (button.dataset.gameAction === 'next') send({ type: 'tv:telefone-next' });
      else send({ type: 'tv:end-game' });
    });
  });
}

function renderDecrypto(g) {
  const nameOf = (id) => state.players.find((p) => p.id === id)?.name || 'Jogador';
  const avatarOf = (id) => window.MONSTER_AVATARS[state.players.find((p) => p.id === id)?.avatar] || '';
  const teamName = ['🔵 Time Azul', '🔴 Time Vermelho'];
  const phaseText = {
    clues: 'Os codificadores estão escrevendo as dicas…',
    intercept: g.round === 1 ? 'Primeira rodada: sem interceptação ainda' : '🕵️ Cada time tenta interceptar o código do outro — conversem e enviem um chute por equipe',
    own: '🔓 Agora cada time decifra o próprio código — um chute por equipe, codificador não participa',
    reveal: 'Revelação!',
    finished: g.winner === -1 ? '🤝 Empate! Vitória compartilhada' : g.winner === 0 ? '🔵 O Time Azul venceu!' : '🔴 O Time Vermelho venceu!',
  }[g.phase];
  const teamCard = (t) => `
    <div class="decrypto-team team-${t}">
      <h3>${teamName[t]}</h3>
      <div class="decrypto-members">${g.teams[t].map((id) => `
        <span class="decrypto-member"><img src="${avatarOf(id)}" alt="">${escapeHtml(nameOf(id))}${g.codifiers[t] === id ? ' 🔐' : ''}</span>`).join('')}
      </div>
      <p class="decrypto-tokens">🏆 Interceptações: ${g.tokens[t].intercept}/2 · ❌ Erros: ${g.tokens[t].error}/2</p>
      ${g.clues[t] ? `<p class="decrypto-clues">${g.clues[t].map(escapeHtml).join(' · ')}</p>` : '<p class="hint">aguardando dicas…</p>'}
      ${(g.phase === 'reveal' || g.phase === 'finished') && g.codes ? `
        <p class="hint">Código: <strong>${g.codes[t].join('-')}</strong> ·
        próprio time chutou ${g.own[t]?.join('-') || '—'} ·
        adversário chutou ${g.intercept[1 - t]?.join('-') || '—'}</p>` : ''}
    </div>`;
  els.gameStage.innerHTML = `
    <div class="quiz-wrap">
      <p class="quiz-eyebrow">Decrypto · Rodada ${g.round}</p>
      <h2 class="devaneio-title">${phaseText}</h2>
      <div class="decrypto-grid">${teamCard(0)}${teamCard(1)}</div>
      ${g.history.length ? `<div class="decrypto-history">
        ${[0, 1].map((t) => `<div class="decrypto-history-team">
          <h4>${t === 0 ? '🔵' : '🔴'} Bloco de anotações</h4>
          ${g.history.filter((h) => h.team === t).map((h) => `<p class="decrypto-round"><strong>Rodada ${h.round}:</strong> ${h.clues.map((c, i) => `${escapeHtml(c)} (${h.code[i]})`).join(' · ')}</p>`).join('')}
          ${[1, 2, 3, 4].map((n) => {
            const clues = g.history.filter((h) => h.team === t)
              .flatMap((h) => h.code.map((code, i) => code === n ? h.clues[i] : null).filter(Boolean));
            return `<p><strong>${n}.</strong> ${clues.length ? clues.map(escapeHtml).join(' · ') : '—'}</p>`;
          }).join('')}
        </div>`).join('')}
      </div>` : ''}
      ${g.phase === 'reveal' ? '<div class="quiz-actions"><button class="primary-button" data-game-action="next" type="button">Próxima rodada ▶</button></div>' : ''}
      ${g.phase === 'finished' ? `<div class="quiz-actions">
        <button class="primary-button" data-game-action="again" type="button">Jogar de novo</button>
        <button class="ghost-button" data-game-action="exit" type="button">Voltar ao hub</button></div>` : ''}
      <button class="exit-race" data-game-action="exit" type="button">✕ Sair do jogo</button>
    </div>`;
  els.gameStage.querySelectorAll('[data-game-action]').forEach((button) => {
    button.addEventListener('click', () => {
      if (button.dataset.gameAction === 'again') send({ type: 'tv:start-game' });
      else if (button.dataset.gameAction === 'next') send({ type: 'tv:decrypto-next' });
      else send({ type: 'tv:end-game' });
    });
  });
}

const LAB_TITLES = {
  kart: 'Volante do Kart', arena: 'Joystick da Arena', golfe: 'Mira do Mini Golfe',
  boliche: 'Lançamento do Boliche', desenha: 'Desenha Aí', stop: 'Stop Relâmpago', quiz: 'Botões do Quiz',
};
let drawStrokes = [];

function renderInput(input = {}, player = null) {
  const game = input.game || player?.testGame || 'kart';
  els.inputTitle.textContent = `Teste · ${LAB_TITLES[game] || 'controle'}`;
  const isKart = game === 'kart';
  els.kartStage.classList.toggle('hidden', !isKart);
  document.querySelector('.steer-meter').classList.toggle('hidden', !isKart);
  document.querySelector('.input-buttons').classList.toggle('hidden', !isKart);
  els.labStage.classList.toggle('hidden', isKart);

  if (isKart) {
    const steer = Math.max(-1, Math.min(1, Number(input.steer || 0)));
    els.wheel.style.transform = `rotate(${steer * 105}deg)`;
    els.steerNeedle.style.left = `${50 + steer * 46}%`;
    els.metricLabel.textContent = 'Direção';
    els.steerValue.textContent = `${Math.round(steer * 100)}%`;
    els.btnBrake.classList.toggle('active', Boolean(input.brake));
    els.btnItem.classList.toggle('active', Boolean(input.item));
    els.btnTurbo.classList.toggle('active', Boolean(input.turbo));
    return;
  }

  const color = player?.color || '#38bdf8';
  const symbol = `<img src="${window.MONSTER_AVATARS[player?.avatar] || window.MONSTER_AVATARS['monstro-azul']}" alt="">`;
  if (game === 'arena') {
    const x = 50 + Number(input.joyX || 0) * 38;
    const y = 50 + Number(input.joyY || 0) * 38;
    els.labStage.innerHTML = `
      <div class="lab-arena">
        ${input.bomb ? '<span class="lab-bomb">💣</span>' : ''}
        <span class="lab-monster" style="left:${x}%;top:${y}%;background:${color}">${symbol}</span>
      </div>
      <div class="input-buttons lab-buttons">
        <span class="${input.kick ? 'active' : ''}">CHUTAR</span>
        <span class="${input.bomb ? 'active' : ''}">BOMBA</span>
      </div>`;
    els.metricLabel.textContent = 'Joystick';
    els.steerValue.textContent = `${Math.round(Math.hypot(input.joyX || 0, input.joyY || 0) * 100)}%`;
  } else if (game === 'golfe') {
    els.labStage.innerHTML = `
      <div class="lab-golf">
        <span class="lab-hole">⛳</span>
        <i class="lab-arrow" style="transform:translateX(-50%) rotate(${Number(input.aim || 0)}deg)"></i>
        <span class="lab-ball" style="background:${color}">${symbol}</span>
        ${input.shot ? `<strong class="lab-shot">Tacada ${Math.round(input.power || 0)}%!</strong>` : ''}
      </div>
      <div class="power-meter"><i style="width:${Number(input.power || 0)}%"></i></div>`;
    els.metricLabel.textContent = 'Mira / força';
    els.steerValue.textContent = `${Math.round(input.aim || 0)}° · ${Math.round(input.power || 0)}%`;
  } else if (game === 'boliche') {
    const x = 50 + Number(input.position || 0) * 30;
    els.labStage.innerHTML = `
      <div class="lab-lane">
        <div class="lab-pins">🎳</div>
        <span class="lab-bowl-ball" style="left:${x}%;background:${color}">${symbol}</span>
        ${input.thrown ? `<strong class="lab-shot">Lançamento ${Math.round(input.throwPower || 0)}%!</strong>` : ''}
      </div>`;
    els.metricLabel.textContent = 'Efeito / força';
    els.steerValue.textContent = `${Math.round((input.spin || 0) * 100)}% · ${Math.round(input.throwPower || 0)}%`;
  } else if (game === 'desenha') {
    if (!els.labStage.querySelector('#tvDrawCanvas')) {
      els.labStage.innerHTML = '<canvas id="tvDrawCanvas" class="tv-draw" width="520" height="380"></canvas>';
      redrawDrawCanvas();
    }
    els.metricLabel.textContent = 'Desenho';
    els.steerValue.textContent = `${drawStrokes.length} traços`;
  } else if (game === 'stop') {
    const categories = ['Nome', 'Cidade', 'Animal', 'Comida', 'Objeto'];
    const words = Array.isArray(input.words) ? input.words : [];
    els.labStage.innerHTML = `
      <div class="lab-stop-letter">S</div>
      <ul class="lab-stop">${categories.map((c, i) =>
        `<li><span>${c}</span><strong>${escapeHtml(words[i] || '—')}</strong></li>`).join('')}</ul>
      ${input.stopped ? '<strong class="lab-shot">STOP!</strong>' : ''}`;
    els.metricLabel.textContent = 'Respostas';
    els.steerValue.textContent = `${words.filter(Boolean).length}/5`;
  } else if (game === 'quiz') {
    const answers = [['▲', '#ef4444'], ['●', '#2563eb'], ['■', '#f59e0b'], ['◆', '#22c55e']];
    els.labStage.innerHTML = `<div class="lab-quiz">${answers.map(([sym, bg]) =>
      `<span class="${input.answer === sym ? 'active' : ''}" style="background:${bg}">${sym}</span>`).join('')}</div>`;
    els.metricLabel.textContent = 'Resposta';
    els.steerValue.textContent = input.answer || '—';
  }
}

function redrawDrawCanvas() {
  const canvas = document.querySelector('#tvDrawCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = 9;
  for (const stroke of drawStrokes) {
    ctx.strokeStyle = stroke.color;
    ctx.beginPath();
    stroke.points.forEach((point, index) => {
      const x = point.x * canvas.width;
      const y = point.y * canvas.height;
      if (index === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }
}

function connect() {
  clearTimeout(reconnectTimer);
  els.connectionStatus.textContent = 'Conectando…';
  socket = new WebSocket(wsUrl());

  socket.addEventListener('open', () => {
    els.connectionStatus.textContent = 'TV conectada · sala aberta';
    send({ type: 'tv:create' });
  });

  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.type === 'tv:created' || message.type === 'room:state') {
      renderState(message.state);
    }
    if (message.type === 'player:input') {
      if (window.KartRace) window.KartRace.setInput(message.playerId, message.input);
      activeInputPlayerId = message.playerId;
      inputCount += 1;
      els.inputCount.textContent = inputCount;
      const player = state?.players.find((p) => p.id === message.playerId);
      if (player) {
        els.inputPlayer.textContent = player.name;
        els.wheelSymbol.innerHTML = `<img src="${window.MONSTER_AVATARS[player.avatar] || window.MONSTER_AVATARS['monstro-azul']}" alt="">`;
      }
      renderInput(message.input, player);
    }
    if (message.type === 'player:draw') {
      if (state?.game?.id === 'desenha') {
        if (message.clear) drawStrokes = [];
        else if (message.points?.length > 1) drawStrokes.push({ points: message.points, color: message.color });
        redrawDrawCanvas();
        return;
      }
      activeInputPlayerId = message.playerId;
      inputCount += 1;
      els.inputCount.textContent = inputCount;
      const player = state?.players.find((p) => p.id === message.playerId);
      if (player) {
        els.inputPlayer.textContent = player.name;
        renderInput({ game: 'desenha' }, player);
      }
      if (message.clear) drawStrokes = [];
      else if (message.points?.length > 1) drawStrokes.push({ points: message.points, color: message.color });
      redrawDrawCanvas();
    }
  });

  socket.addEventListener('close', () => {
    els.connectionStatus.textContent = 'Conexão caiu. Tentando reconectar…';
    reconnectTimer = setTimeout(connect, 1500);
  });

  socket.addEventListener('error', () => {
    els.connectionStatus.textContent = 'Erro de conexão. Tentando de novo…';
    socket.close();
  });
}

els.playButton.addEventListener('click', () => send({ type: 'tv:start-game' }));
document.querySelector('#botsButton').addEventListener('click', () => {
  const hasBots = state?.players?.some((p) => p.bot);
  send({ type: hasBots ? 'tv:remove-bots' : 'tv:add-bots' });
});
document.querySelector('#exitRaceButton').addEventListener('click', () => send({ type: 'tv:set-mode', mode: 'lobby' }));

// Medidor de FPS real da TV.
let frames = 0;
let lastFpsTime = performance.now();
function fpsLoop(now) {
  frames += 1;
  if (now - lastFpsTime >= 1000) {
    els.fps.textContent = `${Math.round((frames * 1000) / (now - lastFpsTime))} FPS`;
    frames = 0;
    lastFpsTime = now;
  }
  requestAnimationFrame(fpsLoop);
}
requestAnimationFrame(fpsLoop);

connect();
