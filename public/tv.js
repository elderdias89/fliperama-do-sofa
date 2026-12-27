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

function renderState(nextState) {
  state = nextState;
  els.roomCode.textContent = state.code;
  els.connectedCount.textContent = state.connectedCount;
  els.readyCount.textContent = state.readyCount;
  const playable = ['quiz', 'kart', 'devaneio', 'stop'].includes(state.selectedGame);
  els.playButton.classList.toggle('hidden', !(playable && state.mode === 'lobby'));
  const selectedName = state.games.find((g) => g.id === state.selectedGame)?.name || '';
  els.playButton.textContent = `▶ Jogar ${selectedName}`;
  renderGameStage();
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
  els.qr.src = `/qr?text=${encodeURIComponent(joinUrl)}`;

  const selected = state.games.find((game) => game.id === state.selectedGame);
  els.selectedGame.textContent = selected ? `${selected.name} selecionado` : '';

  els.cabinets.innerHTML = state.games.filter((game) => (state.simpleGames || []).includes(game.id)).map((game) => {
    const style = GAME_STYLE[game.id];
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
function renderGameStage() {
  const g = state?.game;
  const show = state?.mode === 'game' && g;
  els.gameStage.classList.toggle('hidden', !show);
  clearInterval(gameTimerInterval);
  if (!show) { els.gameStage.innerHTML = ''; return; }
  if (g.id === 'devaneio') { renderDevaneio(g); return; }
  if (g.id === 'stop') { renderStop(g); return; }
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
            return `<td class="${contests ? 'contested' : ''}">${escapeHtml(word)}${suspect ? ' <em>⚠️</em>' : ''}${contests ? ` <em>${suspect ? '💾' : '🚫'}${contests}</em>` : ''}</td>`;
          }).join('')}
        </tr>`).join('')}
      </table>
      <p class="devaneio-hint">${g.phase === 'contest'
        ? '⚠️ = não está no dicionário. Toque no celular: 🚫 contesta, 💾 salva a palavra!'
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
