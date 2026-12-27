'use strict';

const GAME_STYLE = {
  kart: { icon: '🏎', color: '#ef4444', detail: '1ª pessoa · 2–8' },
  arena: { icon: '💣', color: '#7c3aed', detail: 'monstros · 2–8' },
  golfe: { icon: '⛳', color: '#22c55e', detail: '9 buracos · 1–8' },
  boliche: { icon: '🎳', color: '#06b6d4', detail: '10 frames · 1–8' },
  desenha: { icon: '🎨', color: '#ec4899', detail: 'desenho · 3–12' },
  stop: { icon: 'S', color: '#14b8a6', detail: 'palavras · 2–12' },
  quiz: { icon: '?', color: '#3b82f6', detail: 'trivia · 1–12' },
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
  els.modeButton.textContent = state.mode === 'input-test' ? 'Voltar ao hub' : 'Testar controle';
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
        ${votes ? `<span class="vote-count">${votes}</span>` : ''}
        <span class="screen">${style.icon}</span>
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
        <div class="face" style="border-color:${player.color}"><img src="${window.MONSTER_AVATARS[player.avatar] || window.MONSTER_AVATARS['monstro-azul']}" alt=""><span class="face-symbol" style="background:${player.color}">${escapeHtml(player.symbol)}</span></div>
        <strong>${escapeHtml(player.name)}${player.host ? ' ★' : ''}</strong>
        <span>${player.connected ? (player.latencyMs == null ? 'conectado' : `${player.latencyMs} ms`) : 'reconectando…'}</span>
      </div>`).join('');
  }

  const active = state.players.find((player) => player.id === activeInputPlayerId)
    || state.players.find((player) => player.connected);
  if (active) {
    activeInputPlayerId = active.id;
    els.inputPlayer.textContent = `${active.name} · ${active.symbol}`;
    els.wheelSymbol.textContent = active.symbol;
    els.wheelSymbol.style.background = active.color;
    els.latency.textContent = active.latencyMs == null ? '-- ms' : `${active.latencyMs} ms`;
    renderInput(active.input);
  } else {
    els.inputPlayer.textContent = 'Aguardando jogador…';
    els.latency.textContent = '-- ms';
  }
}

function renderInput(input = { steer: 0, brake: false, item: false, turbo: false }) {
  const steer = Math.max(-1, Math.min(1, Number(input.steer || 0)));
  els.wheel.style.transform = `rotate(${steer * 105}deg)`;
  els.steerNeedle.style.left = `${50 + steer * 46}%`;
  els.steerValue.textContent = `${Math.round(steer * 100)}%`;
  els.btnBrake.classList.toggle('active', Boolean(input.brake));
  els.btnItem.classList.toggle('active', Boolean(input.item));
  els.btnTurbo.classList.toggle('active', Boolean(input.turbo));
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
      activeInputPlayerId = message.playerId;
      inputCount += 1;
      els.inputCount.textContent = inputCount;
      const player = state?.players.find((p) => p.id === message.playerId);
      if (player) {
        els.inputPlayer.textContent = `${player.name} · ${player.symbol}`;
        els.wheelSymbol.textContent = player.symbol;
        els.wheelSymbol.style.background = player.color;
      }
      renderInput(message.input);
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
