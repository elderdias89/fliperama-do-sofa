'use strict';
// Kart do Sofá — protótipo Fase 1: primeira pessoa, bots, tela dividida.
// A TV simula a corrida; o celular só manda direção/freio/turbo.
(function () {
  const SEG_LEN = 200;
  const SEGMENTS = 600;
  const TRACK = SEG_LEN * SEGMENTS;
  const LAPS = 3;
  const MAX_SPEED = 9800;
  const BOT_NAMES = ['Bibo', 'Pipoca', 'Soneca', 'Sardas', 'Maré', 'Faísca', 'Reizinho'];
  const BOT_AVATARS = ['monstro-azul', 'monstro-rosa', 'monstro-vermelho', 'monstro-laranja', 'monstro-turquesa', 'monstro-faisca', 'monstro-reizinho'];
  const BOT_COLORS = ['#38bdf8', '#e879f9', '#fb7185', '#f97316', '#2dd4bf', '#60a5fa', '#fb923c'];

  // Curvas da pista: trechos retos e curvas suaves/fortes.
  const curves = new Float32Array(SEGMENTS);
  const hills = new Float32Array(SEGMENTS);
  (function buildTrack() {
    const sections = [
      [60, 0], [50, 1.6], [40, 0], [55, -2.4], [45, 0], [50, 3.2],
      [40, 0], [55, -1.8], [45, 0], [50, 2.6], [50, 0], [60, -3],
    ];
    let i = 0;
    for (const [len, curve] of sections) {
      for (let n = 0; n < len && i < SEGMENTS; n += 1, i += 1) {
        const ease = Math.sin((n / len) * Math.PI);
        curves[i] = curve * ease;
        hills[i] = Math.sin(i / 55) * 900;
      }
    }
  })();

  const avatarImgs = {};
  function avatarImg(id) {
    if (!avatarImgs[id]) {
      const img = new Image();
      img.src = (window.MONSTER_AVATARS || {})[id] || '';
      avatarImgs[id] = img;
    }
    return avatarImgs[id];
  }

  let canvas = null;
  let ctx = null;
  let racers = [];
  let inputs = {};
  let running = false;
  let countdown = 0;
  let raceTime = 0;
  let lastFrame = 0;
  let finished = false;
  let onFinish = null;

  function makeRacers(players) {
    const humans = players.filter((p) => p.connected).slice(0, 4);
    const list = humans.map((p, i) => ({
      id: p.id, name: p.name, avatar: p.avatar, color: p.color, human: true,
      x: (i % 2 === 0 ? -0.45 : 0.45), z: -Math.floor(i / 2) * 900,
      speed: 0, lap: 1, turboMeter: 60, finishedAt: null, place: 0,
    }));
    const botsNeeded = Math.max(0, 8 - list.length);
    for (let i = 0; i < botsNeeded; i += 1) {
      const slot = list.length;
      list.push({
        id: `bot-${i}`, name: BOT_NAMES[i], avatar: BOT_AVATARS[i], color: BOT_COLORS[i], human: false,
        x: (slot % 2 === 0 ? -0.45 : 0.45), z: -Math.floor(slot / 2) * 900,
        speed: 0, lap: 1, turboMeter: 60, finishedAt: null, place: 0,
        skill: 0.86 + Math.random() * 0.12, wander: Math.random() * Math.PI * 2,
      });
    }
    return list;
  }

  function segmentAt(z) {
    const idx = Math.floor((((z % TRACK) + TRACK) % TRACK) / SEG_LEN);
    return idx;
  }

  function update(dt) {
    if (countdown > 0) { countdown -= dt; return; }
    raceTime += dt;
    for (const r of racers) {
      if (r.finishedAt) { r.speed = Math.max(0, r.speed - MAX_SPEED * dt * 0.4); r.z += r.speed * dt; continue; }
      const seg = segmentAt(r.z);
      const curve = curves[seg];
      let steer = 0;
      let brake = false;
      let turbo = false;
      if (r.human) {
        const input = inputs[r.id] || {};
        steer = Math.max(-1, Math.min(1, Number(input.steer || 0)));
        brake = Boolean(input.brake);
        turbo = Boolean(input.turbo) && r.turboMeter > 0;
      } else {
        r.wander += dt * 0.7;
        const targetX = Math.sin(r.wander) * 0.55 - curve * 0.12;
        steer = Math.max(-1, Math.min(1, (targetX - r.x) * 1.6));
        turbo = r.turboMeter > 70 && Math.abs(curve) < 0.6;
      }
      // Assistência: a curva empurra, mas o kart ajuda a ficar na pista.
      r.x += steer * dt * (r.speed / MAX_SPEED) * 2.1;
      r.x -= curve * dt * (r.speed / MAX_SPEED) * 0.34;
      r.x = Math.max(-1.7, Math.min(1.7, r.x));
      const offRoad = Math.abs(r.x) > 1;
      let target = MAX_SPEED * (r.human ? 1 : r.skill);
      if (offRoad) target *= 0.45;
      if (brake) target *= 0.35;
      if (turbo) { target *= 1.38; r.turboMeter = Math.max(0, r.turboMeter - dt * 45); }
      else r.turboMeter = Math.min(100, r.turboMeter + dt * 7);
      const accel = target > r.speed ? MAX_SPEED * 0.32 : MAX_SPEED * 0.9;
      r.speed += Math.sign(target - r.speed) * Math.min(Math.abs(target - r.speed), accel * dt);
      const prevLapZ = r.z;
      r.z += r.speed * dt;
      if (prevLapZ < (r.lap) * TRACK && r.z >= r.lap * TRACK) {
        if (r.lap >= LAPS) {
          r.finishedAt = raceTime;
          r.place = racers.filter((o) => o.finishedAt).length;
        } else {
          r.lap += 1;
        }
      }
    }
    const sorted = [...racers].sort((a, b) => (b.lap * TRACK + b.z) - (a.lap * TRACK + a.z));
    sorted.forEach((r, i) => { if (!r.finishedAt) r.place = i + 1; });
    if (!finished && racers.filter((r) => r.human).every((r) => r.finishedAt)) {
      finished = true;
      if (onFinish) onFinish(sorted);
    }
  }

  function drawViewport(view, racer) {
    const { x: vx, y: vy, w, h } = view;
    ctx.save();
    ctx.beginPath(); ctx.rect(vx, vy, w, h); ctx.clip();
    // Céu
    const sky = ctx.createLinearGradient(0, vy, 0, vy + h * 0.55);
    sky.addColorStop(0, '#1e1b4b'); sky.addColorStop(0.6, '#7c3aed'); sky.addColorStop(1, '#f472b6');
    ctx.fillStyle = sky; ctx.fillRect(vx, vy, w, h * 0.56);
    // Sol e montanhas
    ctx.fillStyle = '#fde68a';
    ctx.beginPath(); ctx.arc(vx + w * 0.78, vy + h * 0.3, h * 0.07, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(49,46,129,.85)';
    ctx.beginPath();
    ctx.moveTo(vx, vy + h * 0.56);
    for (let i = 0; i <= 8; i += 1) {
      ctx.lineTo(vx + (w / 8) * i, vy + h * (0.56 - (i % 2 ? 0.16 : 0.05)));
    }
    ctx.lineTo(vx + w, vy + h * 0.56); ctx.closePath(); ctx.fill();
    // Chão
    ctx.fillStyle = '#14532d'; ctx.fillRect(vx, vy + h * 0.56, w, h * 0.44);

    const baseSeg = segmentAt(racer.z);
    const camDepth = 0.84;
    const horizon = vy + h * 0.56;
    let dx = 0;
    let xAcc = 0;
    const projected = [];
    for (let n = 0; n < 70; n += 1) {
      const idx = (baseSeg + n) % SEGMENTS;
      const segZ = (Math.floor(racer.z / SEG_LEN) + n) * SEG_LEN;
      const relZ = Math.max(1, segZ - racer.z);
      const scale = camDepth / (relZ / SEG_LEN + 1);
      xAcc += dx; dx += curves[idx] * 0.55;
      const roadHalf = w * 1.05 * scale;
      const centerX = vx + w / 2 + (xAcc - racer.x * 900) * scale * (w / 900);
      const y = horizon + (h * 0.46) * (1 - Math.pow(1 - scale, 2.2)) + hills[idx] * scale * 0.02;
      projected.push({ idx, n, scale, centerX, roadHalf, y, relZ });
    }
    // Pista de trás para frente
    for (let n = projected.length - 2; n >= 0; n -= 1) {
      const p1 = projected[n];
      const p2 = projected[n + 1];
      const alt = Math.floor(p1.idx / 3) % 2 === 0;
      // Grama alternada
      ctx.fillStyle = alt ? '#166534' : '#15803d';
      ctx.fillRect(vx, p2.y, w, Math.max(1, p1.y - p2.y));
      // Zebra
      ctx.fillStyle = alt ? '#ef4444' : '#f8fafc';
      polygon(p1.centerX - p1.roadHalf * 1.12, p1.y, p1.centerX + p1.roadHalf * 1.12, p1.y,
        p2.centerX + p2.roadHalf * 1.12, p2.y, p2.centerX - p2.roadHalf * 1.12, p2.y);
      // Asfalto
      ctx.fillStyle = alt ? '#3f3f46' : '#52525b';
      polygon(p1.centerX - p1.roadHalf, p1.y, p1.centerX + p1.roadHalf, p1.y,
        p2.centerX + p2.roadHalf, p2.y, p2.centerX - p2.roadHalf, p2.y);
      // Faixa central
      if (alt) {
        ctx.fillStyle = 'rgba(255,255,255,.75)';
        polygon(p1.centerX - p1.roadHalf * 0.02, p1.y, p1.centerX + p1.roadHalf * 0.02, p1.y,
          p2.centerX + p2.roadHalf * 0.02, p2.y, p2.centerX - p2.roadHalf * 0.02, p2.y);
      }
      // Linha de chegada
      if (p1.idx === 0) {
        ctx.fillStyle = '#111827';
        polygon(p1.centerX - p1.roadHalf, p1.y, p1.centerX + p1.roadHalf, p1.y,
          p2.centerX + p2.roadHalf, p2.y, p2.centerX - p2.roadHalf, p2.y);
      }
    }
    // Outros karts
    const others = racers.filter((r) => r !== racer)
      .map((r) => ({ r, dz: (r.lap - racer.lap) * TRACK + (r.z - racer.z) }))
      .filter(({ dz }) => dz > -400 && dz < SEG_LEN * 55)
      .sort((a, b) => b.dz - a.dz);
    for (const { r, dz } of others) {
      const scale = camDepth / (Math.max(1, dz) / SEG_LEN + 1);
      const segIdx = segmentAt(racer.z + dz);
      let curveX = 0; let ddx = 0;
      const steps = Math.min(70, Math.max(0, Math.floor(dz / SEG_LEN)));
      for (let n = 0; n < steps; n += 1) { curveX += ddx; ddx += curves[(baseSeg + n) % SEGMENTS] * 0.55; }
      const cx = vx + w / 2 + (curveX + (r.x - racer.x) * 900) * scale * (w / 900);
      const y = horizon + (h * 0.46) * (1 - Math.pow(1 - scale, 2.2));
      const size = Math.max(6, w * 0.16 * scale * 2.4);
      drawKart(cx, y, size, r);
    }
    // Cockpit: bico do kart + monstrinho + volante
    const steer = racer.human ? Math.max(-1, Math.min(1, Number((inputs[racer.id] || {}).steer || 0))) : 0;
    ctx.fillStyle = racer.color;
    ctx.beginPath();
    ctx.moveTo(vx + w * 0.32, vy + h);
    ctx.quadraticCurveTo(vx + w * 0.5, vy + h * 0.8, vx + w * 0.68, vy + h);
    ctx.closePath(); ctx.fill();
    const img = avatarImg(racer.avatar);
    if (img.complete && img.naturalWidth) {
      const s = h * 0.17;
      ctx.drawImage(img, vx + w / 2 - s / 2 + steer * w * 0.02, vy + h - s * 0.78, s, s);
    }
    ctx.save();
    ctx.translate(vx + w / 2, vy + h * 1.01);
    ctx.rotate(steer * 1.5);
    ctx.strokeStyle = '#111827'; ctx.lineWidth = Math.max(5, h * 0.018);
    ctx.beginPath(); ctx.arc(0, 0, h * 0.085, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-h * 0.085, 0); ctx.lineTo(h * 0.085, 0); ctx.stroke();
    ctx.restore();
    // HUD
    ctx.fillStyle = 'rgba(11,18,38,.72)';
    roundRect(vx + 14, vy + 14, w * 0.34, h * 0.13, 14); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = `900 ${Math.max(15, h * 0.045)}px system-ui`;
    ctx.fillText(`${racer.place}º · ${racer.name}`, vx + 28, vy + 14 + h * 0.055);
    ctx.font = `700 ${Math.max(12, h * 0.032)}px system-ui`; ctx.fillStyle = '#cbd5e1';
    ctx.fillText(`Volta ${Math.min(racer.lap, LAPS)}/${LAPS} · ${Math.round(racer.speed / 55)} km/h`, vx + 28, vy + 14 + h * 0.105);
    // Barra de turbo
    ctx.fillStyle = 'rgba(255,255,255,.25)';
    roundRect(vx + w - w * 0.24 - 14, vy + h - 30, w * 0.24, 14, 7); ctx.fill();
    ctx.fillStyle = '#fbbf24';
    roundRect(vx + w - w * 0.24 - 14, vy + h - 30, (w * 0.24) * (racer.turboMeter / 100), 14, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = `900 ${Math.max(11, h * 0.026)}px system-ui`;
    ctx.fillText('TURBO', vx + w - w * 0.24 - 14, vy + h - 38);
    if (racer.finishedAt) {
      ctx.fillStyle = 'rgba(11,18,38,.55)'; ctx.fillRect(vx, vy, w, h);
      ctx.fillStyle = '#fbbf24'; ctx.textAlign = 'center';
      ctx.font = `900 ${h * 0.11}px system-ui`;
      ctx.fillText(`${racer.place}º lugar!`, vx + w / 2, vy + h * 0.48);
      ctx.textAlign = 'left';
    }
    ctx.restore();
  }

  function polygon(x1, y1, x2, y2, x3, y3, x4, y4) {
    ctx.beginPath();
    ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
    ctx.closePath(); ctx.fill();
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawKart(cx, y, size, r) {
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.beginPath(); ctx.ellipse(cx, y, size * 0.55, size * 0.14, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = r.color;
    roundRect(cx - size * 0.5, y - size * 0.42, size, size * 0.42, size * 0.12); ctx.fill();
    ctx.fillStyle = '#111827';
    ctx.beginPath(); ctx.arc(cx - size * 0.42, y - size * 0.05, size * 0.16, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + size * 0.42, y - size * 0.05, size * 0.16, 0, Math.PI * 2); ctx.fill();
    const img = avatarImg(r.avatar);
    if (img.complete && img.naturalWidth) {
      ctx.drawImage(img, cx - size * 0.34, y - size * 1.05, size * 0.68, size * 0.68);
    }
    if (size > 46) {
      ctx.fillStyle = 'rgba(11,18,38,.75)';
      const label = r.name;
      ctx.font = `800 ${Math.max(11, size * 0.2)}px system-ui`;
      const tw = ctx.measureText(label).width + 16;
      roundRect(cx - tw / 2, y - size * 1.32, tw, size * 0.3, 8); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
      ctx.fillText(label, cx, y - size * 1.32 + size * 0.22);
      ctx.textAlign = 'left';
    }
  }

  function draw() {
    if (!ctx) return;
    const W = canvas.width; const H = canvas.height;
    ctx.fillStyle = '#0b1226'; ctx.fillRect(0, 0, W, H);
    const humans = racers.filter((r) => r.human);
    const views = humans.length <= 1
      ? [{ x: 0, y: 0, w: W, h: H }]
      : humans.length === 2
        ? [{ x: 0, y: 0, w: W / 2, h: H }, { x: W / 2, y: 0, w: W / 2, h: H }]
        : [
          { x: 0, y: 0, w: W / 2, h: H / 2 }, { x: W / 2, y: 0, w: W / 2, h: H / 2 },
          { x: 0, y: H / 2, w: W / 2, h: H / 2 }, { x: W / 2, y: H / 2, w: W / 2, h: H / 2 },
        ];
    humans.slice(0, 4).forEach((racer, i) => drawViewport(views[i], racer));
    if (humans.length === 3) {
      // Quarto quadrante: classificação ao vivo
      const v = views[3];
      ctx.fillStyle = '#111827'; ctx.fillRect(v.x, v.y, v.w, v.h);
      ctx.fillStyle = '#fbbf24'; ctx.font = `900 ${v.h * 0.09}px system-ui`;
      ctx.fillText('Classificação', v.x + 28, v.y + v.h * 0.16);
      [...racers].sort((a, b) => a.place - b.place).forEach((r, i) => {
        ctx.fillStyle = r.human ? '#fff' : '#94a3b8';
        ctx.font = `800 ${v.h * 0.065}px system-ui`;
        ctx.fillText(`${r.place}º ${r.name}`, v.x + 28, v.y + v.h * (0.3 + i * 0.085));
      });
    }
    if (countdown > 0) {
      ctx.fillStyle = 'rgba(11,18,38,.45)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
      ctx.font = `900 ${H * 0.24}px system-ui`;
      ctx.fillText(String(Math.ceil(countdown)), W / 2, H * 0.55);
      ctx.font = `800 ${H * 0.045}px system-ui`;
      ctx.fillText('Preparem os polegares…', W / 2, H * 0.65);
      ctx.textAlign = 'left';
    }
  }

  function frame(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - lastFrame) / 1000 || 0.016);
    lastFrame = now;
    update(dt);
    draw();
    requestAnimationFrame(frame);
  }

  window.KartRace = {
    start(players, finishCallback) {
      canvas = document.querySelector('#kartCanvas');
      if (!canvas) return;
      ctx = canvas.getContext('2d');
      const resize = () => { canvas.width = canvas.clientWidth; canvas.height = canvas.clientHeight; };
      resize();
      racers = makeRacers(players);
      [...racers].sort((a, b) => b.z - a.z).forEach((r, i) => { r.place = i + 1; });
      inputs = {};
      countdown = 3;
      raceTime = 0;
      finished = false;
      onFinish = finishCallback || null;
      running = true;
      lastFrame = performance.now();
      requestAnimationFrame(frame);
    },
    stop() { running = false; },
    setInput(playerId, input) { inputs[playerId] = input; },
    isRunning() { return running; },
  };
})();
