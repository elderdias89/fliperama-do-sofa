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

  if (player.testGame && player.testGame !== testGame && state.mode === 'input-test') {
    testGame = player.testGame;
  }
  renderTestGame();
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

function renderTestGame() {
  els.testTitle.textContent = TEST_TITLES[testGame] || 'Teste de controle';
  document.querySelectorAll('[data-test-section]').forEach((section) => {
    section.classList.toggle('hidden', section.dataset.testSection !== testGame);
  });
  els.testChips.innerHTML = Object.keys(TEST_TITLES).map((id) => {
    const style = GAME_STYLE[id];
    return `<button type="button" data-test-game="${id}" class="${id === testGame ? 'selected' : ''}" style="--game:${style.color}">${style.icon}</button>`;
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

// ----- Laboratório de controles (Arena, Golfe, Boliche, Desenha, Stop, Quiz) -----
const joyPad = document.querySelector('#joyPad');
const joyKnob = document.querySelector('#joyKnob');
function moveJoy(event) {
  const rect = joyPad.getBoundingClientRect();
  const x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  const y = ((event.clientY - rect.top) / rect.height) * 2 - 1;
  const len = Math.hypot(x, y) || 1;
  const scale = Math.min(1, len) / len;
  lab.joyX = Math.round(x * scale * 100) / 100;
  lab.joyY = Math.round(y * scale * 100) / 100;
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

const aimRange = document.querySelector('#aimRange');
aimRange.addEventListener('input', () => {
  lab.aim = Number(aimRange.value);
  els.steerLabel.textContent = `${lab.aim}°`;
  sendLab();
});
let golfTimer = null;
const golfButton = document.querySelector('#golfShotButton');
const golfBar = document.querySelector('#golfPowerBar');
bindHold(golfButton,
  () => {
    lab.shot = false; lab.power = 0;
    golfButton.textContent = 'Carregando… solte para tacar';
    clearInterval(golfTimer);
    golfTimer = setInterval(() => {
      lab.power = Math.min(100, lab.power + 4);
      golfBar.style.width = `${lab.power}%`;
      els.steerLabel.textContent = `${lab.power}%`;
      sendLab();
      if (lab.power >= 100) clearInterval(golfTimer);
    }, 50);
  },
  () => {
    clearInterval(golfTimer);
    lab.shot = true;
    golfButton.textContent = `Tacada de ${lab.power}%! Segure para outra`;
    sendLab();
    navigator.vibrate?.(45);
    setTimeout(() => { lab.shot = false; lab.power = 0; golfBar.style.width = '0%'; sendLab(); }, 900);
  });

const bowlPosition = document.querySelector('#bowlPosition');
const bowlSpin = document.querySelector('#bowlSpin');
bowlPosition.addEventListener('input', () => { lab.position = Number(bowlPosition.value) / 100; sendLab(); });
bowlSpin.addEventListener('input', () => { lab.spin = Number(bowlSpin.value) / 100; sendLab(); });
const bowlPad = document.querySelector('#bowlPad');
let bowlStart = null;
bowlPad.addEventListener('pointerdown', (event) => {
  bowlPad.setPointerCapture(event.pointerId);
  bowlStart = { y: event.clientY, time: performance.now() };
  lab.thrown = false;
});
bowlPad.addEventListener('pointerup', (event) => {
  if (!bowlStart) return;
  const dy = Math.max(0, bowlStart.y - event.clientY);
  const dt = Math.max(80, performance.now() - bowlStart.time);
  lab.throwPower = Math.max(10, Math.min(100, Math.round((dy / dt) * 90)));
  lab.thrown = true;
  els.steerLabel.textContent = `${lab.throwPower}%`;
  bowlStart = null;
  sendLab();
  navigator.vibrate?.(45);
  setTimeout(() => { lab.thrown = false; sendLab(); }, 1200);
});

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
document.querySelector('#drawClear').addEventListener('click', () => {
  drawCtx.clearRect(0, 0, drawCanvas.width, drawCanvas.height);
  send({ type: 'player:draw', points: [], color: drawColor, clear: true });
});

const STOP_CATEGORIES = ['Nome', 'Cidade', 'Animal', 'Comida', 'Objeto'];
const stopFields = document.querySelector('#stopFields');
stopFields.innerHTML = STOP_CATEGORIES.map((category, index) => `
  <label>${category}<input data-stop-word="${index}" maxlength="24" autocomplete="off" placeholder="Com S…"></label>`).join('');
document.querySelector('#stopButton').addEventListener('click', () => {
  lab.words = [...stopFields.querySelectorAll('[data-stop-word]')].map((field) => field.value.trim());
  lab.stopped = true;
  els.steerLabel.textContent = 'STOP!';
  sendLab();
  navigator.vibrate?.([40, 40, 80]);
  setTimeout(() => { lab.stopped = false; sendLab(); }, 1500);
});

document.querySelectorAll('[data-answer]').forEach((button) => {
  button.addEventListener('click', () => {
    lab.answer = button.dataset.answer;
    els.steerLabel.textContent = lab.answer;
    document.querySelectorAll('[data-answer]').forEach((b) => b.classList.toggle('selected', b === button));
    sendLab();
    navigator.vibrate?.(30);
  });
});


renderOptions();
renderTestGame();
if (els.codeInput.value.length === 4 && profile.name) {
  // Não entra sozinho: Elder confirma nome/avatar antes de aparecer na TV.
  els.status.textContent = `Sala ${els.codeInput.value} pronta para entrar`;
}
