'use strict';

const assert = require('assert');
const { spawn } = require('child_process');
const WebSocket = require('ws');

const PORT = 3217;
const base = `http://127.0.0.1:${PORT}`;
const wsBase = `ws://127.0.0.1:${PORT}/ws`;

function connect() {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsBase);
    ws.once('open', () => resolve(ws));
    ws.once('error', reject);
  });
}

function waitFor(ws, predicate, timeoutMs = 5000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timeout esperando mensagem')), timeoutMs);
    const onMessage = (raw) => {
      const message = JSON.parse(raw.toString());
      if (predicate(message)) {
        clearTimeout(timer);
        ws.off('message', onMessage);
        resolve(message);
      }
    };
    ws.on('message', onMessage);
  });
}

function send(ws, message) {
  ws.send(JSON.stringify(message));
}

async function main() {
  const server = spawn(process.execPath, ['server.js'], {
    cwd: require('path').join(__dirname, '..'),
    env: { ...process.env, PORT: String(PORT) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Servidor não iniciou')), 5000);
      server.stdout.on('data', (chunk) => {
        if (chunk.toString().includes('Fase 0')) {
          clearTimeout(timer);
          resolve();
        }
      });
      server.stderr.on('data', (chunk) => process.stderr.write(chunk));
    });

    const health = await fetch(`${base}/healthz`).then((r) => r.json());
    assert.equal(health.ok, true);

    const tv = await connect();
    send(tv, { type: 'tv:create' });
    const created = await waitFor(tv, (m) => m.type === 'tv:created');
    assert.match(created.code, /^\d{4}$/);

    const phone = await connect();
    send(phone, {
      type: 'player:join',
      code: created.code,
      name: 'Elder',
      color: '#38bdf8',
      symbol: '▲',
      avatar: 'monstro-azul',
    });
    const joined = await waitFor(phone, (m) => m.type === 'player:joined');
    assert.equal(joined.state.players.length, 1);
    assert.equal(joined.state.players[0].host, true);

    const tvSawPlayer = await waitFor(tv, (m) => m.type === 'room:state' && m.state.players.length === 1);
    assert.equal(tvSawPlayer.state.players[0].name, 'Elder');

    send(tv, { type: 'tv:select-game', gameId: 'golfe' });
    const chosen = await waitFor(phone, (m) => m.type === 'room:state' && m.state.selectedGame === 'golfe');
    assert.equal(chosen.state.selectedGame, 'golfe');

    send(phone, { type: 'player:ready', ready: true });
    const ready = await waitFor(tv, (m) => m.type === 'room:state' && m.state.readyCount === 1);
    assert.equal(ready.state.players[0].ready, true);

    send(tv, { type: 'tv:set-mode', mode: 'input-test' });
    await waitFor(phone, (m) => m.type === 'room:state' && m.state.mode === 'input-test');
    send(tv, { type: 'tv:set-mode', mode: 'kart-race' });
    await waitFor(phone, (m) => m.type === 'room:state' && m.state.mode === 'kart-race');
    send(tv, { type: 'tv:set-mode', mode: 'lobby' });
    await waitFor(phone, (m) => m.type === 'room:state' && m.state.mode === 'lobby');

    send(phone, { type: 'player:input', steer: 0.75, brake: false, item: true, turbo: true, seq: 1 });
    const input = await waitFor(tv, (m) => m.type === 'player:input');
    assert.equal(input.input.steer, 0.75);
    assert.equal(input.input.turbo, true);

    send(phone, { type: 'player:set-test-game', gameId: 'arena' });
    const arenaState = await waitFor(tv, (m) => m.type === 'room:state' && m.state.players[0].testGame === 'arena');
    assert.equal(arenaState.state.players[0].testGame, 'arena');
    send(phone, { type: 'player:input', game: 'arena', joyX: 0.5, joyY: -0.25, bomb: true, seq: 2 });
    const arenaInput = await waitFor(tv, (m) => m.type === 'player:input' && m.input.game === 'arena');
    assert.equal(arenaInput.input.joyX, 0.5);
    assert.equal(arenaInput.input.bomb, true);
    send(phone, { type: 'player:input', game: 'golfe', aim: 25, power: 70, shot: true, seq: 25 });
    const golfInput = await waitFor(tv, (m) => m.type === 'player:input' && m.input.game === 'golfe');
    assert.equal(golfInput.input.aim, 25);
    assert.equal(golfInput.input.power, 70);
    assert.equal(golfInput.input.shot, true);
    send(phone, { type: 'player:input', game: 'boliche', position: -0.4, spin: 0.6, throwPower: 85, thrown: true, seq: 26 });
    const bowlInput = await waitFor(tv, (m) => m.type === 'player:input' && m.input.game === 'boliche');
    assert.equal(bowlInput.input.position, -0.4);
    assert.equal(bowlInput.input.spin, 0.6);
    assert.equal(bowlInput.input.throwPower, 85);
    assert.equal(bowlInput.input.thrown, true);
    send(phone, { type: 'player:input', game: 'quiz', answer: '▲', seq: 3 });
    const quizInput = await waitFor(tv, (m) => m.type === 'player:input' && m.input.game === 'quiz');
    assert.equal(quizInput.input.answer, '▲');
    send(phone, { type: 'player:input', game: 'stop', words: ['Samuel', 'Santos'], stopped: true, seq: 4 });
    const stopInput = await waitFor(tv, (m) => m.type === 'player:input' && m.input.game === 'stop');
    assert.deepEqual(stopInput.input.words, ['Samuel', 'Santos']);
    send(phone, { type: 'player:draw', points: [{ x: 0.1, y: 0.2 }, { x: 0.4, y: 0.5 }], color: '#38bdf8' });
    const draw = await waitFor(tv, (m) => m.type === 'player:draw');
    assert.equal(draw.points.length, 2);

    send(phone, { type: 'ping', clientTime: 123 });
    const pong = await waitFor(phone, (m) => m.type === 'pong');
    assert.equal(pong.clientTime, 123);

    phone.close();
    await waitFor(tv, (m) => m.type === 'room:state' && m.state.players[0].connected === false);

    const phone2 = await connect();
    send(phone2, {
      type: 'player:join',
      code: created.code,
      token: joined.token,
      name: 'Elder',
      color: '#38bdf8',
      symbol: '▲',
      avatar: 'monstro-azul',
    });
    const rejoined = await waitFor(phone2, (m) => m.type === 'player:joined');
    assert.equal(rejoined.reconnected, true);
    assert.equal(rejoined.playerId, joined.playerId);
    assert.equal(rejoined.state.players.length, 1);

    const qr = await fetch(`${base}/qr?text=${encodeURIComponent(`${base}/controle?sala=${created.code}`)}`);
    assert.equal(qr.status, 200);
    assert.match(await qr.text(), /<svg/);

    tv.close();
    phone2.close();
    console.log('Fase 0 OK: sala, entrada, escolha do anfitrião, pronto, controles dos jogos, desenho, ping, QR e reconexão.');
  } finally {
    server.kill('SIGTERM');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
