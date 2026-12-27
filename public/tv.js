'use strict';

const GAME_STYLE = {
  kart: { color: '#ef4444', detail: '1ª pessoa · 2–8' },
  arena: { color: '#7c3aed', detail: 'monstros · 2–8' },
  golfe: { color: '#22c55e', detail: '9 buracos · 1–8' },
  boliche: { color: '#06b6d4', detail: '10 frames · 1–8' },
  desenha: { color: '#ec4899', detail: 'desenho · 3–12' },
  stop: { color: '#14b8a6', detail: 'palavras · 2–12' },
  quiz: { color: '#3b82f6', detail: 'trivia · 1–12' },
};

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
  els.modeButton.textContent = state.mode === 'input-test' ? 'Voltar ao hub' : 'Testar os controles';
  els.playButton.classList.toggle('hidden', !(state.selectedGame === 'kart' && state.mode === 'lobby'));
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

  els.cabinets.innerHTML = state.games.map((game) => {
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

els.playButton.addEventListener('click', () => send({ type: 'tv:set-mode', mode: 'kart-race' }));
document.querySelector('#exitRaceButton').addEventListener('click', () => send({ type: 'tv:set-mode', mode: 'lobby' }));
els.modeButton.addEventListener('click', () => {
  if (!state) return;
  send({ type: 'tv:set-mode', mode: state.mode === 'input-test' ? 'lobby' : 'input-test' });
});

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
