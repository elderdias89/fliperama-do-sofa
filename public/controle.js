'use strict';

const COLORS = ['#38bdf8', '#fbbf24', '#e879f9', '#22c55e', '#fb7185', '#a78bfa', '#f97316', '#2dd4bf'];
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
];
const avatarSrc = (id) => window.MONSTER_AVATARS[id] || window.MONSTER_AVATARS['monstro-azul'];
const GAME_STYLE = {
  kart: { icon: '🏎', color: '#ef4444', detail: 'Primeira pessoa · 3 voltas' },
  arena: { icon: '💣', color: '#7c3aed', detail: 'Bombas e monstros' },
  golfe: { icon: '⛳', color: '#22c55e', detail: '9 buracos simultâneos' },
  boliche: { icon: '🎳', color: '#06b6d4', detail: 'Deslize e efeito' },
  desenha: { icon: '🎨', color: '#ec4899', detail: 'Um desenha, todos adivinham' },
  stop: { icon: 'S', color: '#14b8a6', detail: 'Letra e categorias' },
  quiz: { icon: '?', color: '#3b82f6', detail: '10 perguntas rápidas' },
};

const els = {
  status: document.querySelector('#phoneStatus'),
  ping: document.querySelector('#ping'),
  joinPanel: document.querySelector('#joinPanel'),
  lobbyPanel: document.querySelector('#lobbyPanel'),
  testPanel: document.querySelector('#testPanel'),
  codeInput: document.querySelector('#codeInput'),
  nameInput: document.querySelector('#nameInput'),
  colorOptions: document.querySelector('#colorOptions'),
  symbolOptions: document.querySelector('#symbolOptions'),
  avatarOptions: document.querySelector('#avatarOptions'),
  joinButton: document.querySelector('#joinButton'),
  joinError: document.querySelector('#joinError'),
  profileAvatar: document.querySelector('#profileAvatar'),
  profileName: document.querySelector('#profileName'),
  profileMeta: document.querySelector('#profileMeta'),
  editProfile: document.querySelector('#editProfile'),
  voteList: document.querySelector('#voteList'),
  readyButton: document.querySelector('#readyButton'),
  phoneWheel: document.querySelector('#phoneWheel'),
  phoneWheelSymbol: document.querySelector('#phoneWheelSymbol'),
  steerRange: document.querySelector('#steerRange'),
  steerLabel: document.querySelector('#steerLabel'),
  leftButton: document.querySelector('#leftButton'),
  centerButton: document.querySelector('#centerButton'),
  rightButton: document.querySelector('#rightButton'),
  tiltButton: document.querySelector('#tiltButton'),
  brakeButton: document.querySelector('#brakeButton'),
  itemButton: document.querySelector('#itemButton'),
  turboButton: document.querySelector('#turboButton'),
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
  els.colorOptions.innerHTML = COLORS.map((color) => `
    <button type="button" data-color="${color}" class="${color === profile.color ? 'selected' : ''}" style="background:${color}" aria-label="Cor ${color}"></button>`).join('');
  els.symbolOptions.innerHTML = SYMBOLS.map((symbol) => `
    <button type="button" data-symbol="${symbol}" class="${symbol === profile.symbol ? 'selected' : ''}">${symbol}</button>`).join('');
  els.avatarOptions.innerHTML = AVATARS.map((avatar) => `
    <button type="button" data-avatar="${avatar.id}" class="${avatar.id === profile.avatar ? 'selected' : ''}" aria-label="Avatar ${avatar.name}"><img src="${avatarSrc(avatar.id)}" alt=""><span>${avatar.name}</span></button>`).join('');

  els.colorOptions.querySelectorAll('[data-color]').forEach((button) => {
    button.addEventListener('click', () => { profile.color = button.dataset.color; saveProfile(); renderOptions(); });
  });
  els.symbolOptions.querySelectorAll('[data-symbol]').forEach((button) => {
    button.addEventListener('click', () => { profile.symbol = button.dataset.symbol; saveProfile(); renderOptions(); });
  });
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
  els.phoneWheelSymbol.textContent = player.symbol;
  els.phoneWheelSymbol.style.background = player.color;
  els.readyButton.textContent = player.ready ? 'Pronto! Toque para cancelar' : 'Estou pronto';
  els.readyButton.classList.toggle('is-ready', player.ready);

  els.voteList.innerHTML = state.games.map((game) => {
    const style = GAME_STYLE[game.id];
    return `
      <button type="button" data-vote="${game.id}" class="${player.vote === game.id ? 'selected' : ''}" style="--game:${style.color}">
        <span class="game-icon">${style.icon}</span>
        <span><strong>${escapeHtml(game.name)}</strong><small>${style.detail}</small></span>
        <b>${state.votes[game.id] || 0}</b>
      </button>`;
  }).join('');
  els.voteList.querySelectorAll('[data-vote]').forEach((button) => {
    button.addEventListener('click', () => {
      send({ type: 'player:vote', gameId: button.dataset.vote });
      navigator.vibrate?.(20);
    });
  });

  showPanel(state.mode === 'input-test' ? 'test' : 'lobby');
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

function sendInput() {
  inputSeq += 1;
  send({ type: 'player:input', ...input, seq: inputSeq });
  els.phoneWheel.style.transform = `rotate(${input.steer * 105}deg)`;
  els.steerLabel.textContent = `${Math.round(input.steer * 100)}%`;
  if (document.activeElement !== els.steerRange) els.steerRange.value = String(Math.round(input.steer * 100));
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
els.steerRange.addEventListener('input', () => setSteer(Number(els.steerRange.value) / 100));
bindHold(els.leftButton, () => setSteer(-1), () => setSteer(0));
bindHold(els.rightButton, () => setSteer(1), () => setSteer(0));
els.centerButton.addEventListener('click', () => setSteer(0));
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
  if (!tiltEnabled || state?.mode !== 'input-test') return;
  const angle = screen.orientation?.angle || window.orientation || 0;
  const raw = Math.abs(angle) === 90 ? event.beta : event.gamma;
  if (raw == null) return;
  if (tiltZero == null) tiltZero = raw;
  setSteer((raw - tiltZero) / 32);
});

renderOptions();
if (els.codeInput.value.length === 4 && profile.name) {
  // Não entra sozinho: Elder confirma nome/avatar antes de aparecer na TV.
  els.status.textContent = `Sala ${els.codeInput.value} pronta para entrar`;
}
