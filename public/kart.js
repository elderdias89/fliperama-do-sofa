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
      img.src = (window.MONSTER_BACKS || {})[id] || (window.MONSTER_AVATARS || {})[id] || '';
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
  let hazards = [];

  function makeRacers(players) {
    const humans = players.filter((p) => p.connected).slice(0, 4);
    const list = humans.map((p, i) => ({
      id: p.id, name: p.name, avatar: p.avatar, color: p.color, human: true,
      x: (i % 2 === 0 ? -0.45 : 0.45), z: -Math.floor(i / 2) * 900,
      speed: 0, lap: 1, turboMeter: 60, finishedAt: null, place: 0, item: null, coins: 0, boostTimer: 0, spinTimer: 0, starTimer: 0, itemTimer: 0, prevItem: false, lastPickupSeg: -1, item: null, coins: 0, boostTimer: 0, spinTimer: 0, starTimer: 0, itemTimer: 0, prevItem: false, lastPickupSeg: -1,
    }));
    const botsNeeded = Math.max(0, 8 - list.length);
    for (let i = 0; i < botsNeeded; i += 1) {
      const slot = list.length;
      list.push({
        id: `bot-${i}`, name: BOT_NAMES[i], avatar: BOT_AVATARS[i], color: BOT_COLORS[i], human: false,
        x: (slot % 2 === 0 ? -0.45 : 0.45), z: -Math.floor(slot / 2) * 900,
        speed: 0, lap: 1, turboMeter: 60, finishedAt: null, place: 0, item: null, coins: 0, boostTimer: 0, spinTimer: 0, starTimer: 0, itemTimer: 0, prevItem: false, lastPickupSeg: -1, item: null, coins: 0, boostTimer: 0, spinTimer: 0, starTimer: 0, itemTimer: 0, prevItem: false, lastPickupSeg: -1,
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
      r.boostTimer = Math.max(0, r.boostTimer - dt);
      r.starTimer = Math.max(0, r.starTimer - dt);
      r.spinTimer = Math.max(0, r.spinTimer - dt);
      if (r.spinTimer > 0) target *= 0.25;
      if (r.boostTimer > 0) target *= 1.55;
      if (r.starTimer > 0) target *= 1.3;
      if (turbo) { target *= 1.55; r.turboMeter = Math.max(0, r.turboMeter - dt * 38); }
      else r.turboMeter = Math.min(100, r.turboMeter + dt * 7);
      r.turboOn = turbo || r.boostTimer > 0;
      // Coletar caixas de item e moedas
      const segNow = segmentAt(r.z);
      if (segNow !== r.lastPickupSeg) {
        r.lastPickupSeg = segNow;
        if (segNow % 47 === 0 && !r.item && [-0.5, 0, 0.5].some((off) => Math.abs(r.x - off) < 0.34)) {
          const roll = Math.random();
          r.item = r.place <= 2
            ? (roll < 0.45 ? 'banana' : roll < 0.8 ? 'cogumelo' : 'casco')
            : (roll < 0.4 ? 'cogumelo' : roll < 0.7 ? 'casco' : roll < 0.9 ? 'banana' : 'estrela');
          r.itemTimer = 1.2 + Math.random() * 2;
          r.flash = 'ITEM!';
          r.flashTimer = 0.9;
        }
        if (segNow % 13 === 0 && [-0.35, 0.35].some((off) => Math.abs(r.x - off) < 0.3)) {
          r.coins += 1;
          r.turboMeter = Math.min(100, r.turboMeter + 14);
        }
      }
      // Usar item: botão ITEM no celular, bots usam sozinhos
      const wantUse = r.human
        ? Boolean((inputs[r.id] || {}).item) && !r.prevItem
        : (r.item && (r.itemTimer -= dt) <= 0);
      r.prevItem = r.human ? Boolean((inputs[r.id] || {}).item) : false;
      if (wantUse && r.item && r.spinTimer <= 0) {
        if (r.item === 'cogumelo') r.boostTimer = 1.7;
        else if (r.item === 'estrela') r.starTimer = 4;
        else if (r.item === 'banana') hazards.push({ z: r.z - 500, x: r.x, lap: r.lap, owner: r.id });
        else if (r.item === 'casco') {
          const ahead = racers.filter((o) => o !== r && (o.lap * TRACK + o.z) > (r.lap * TRACK + r.z))
            .sort((a, b) => (a.lap * TRACK + a.z) - (b.lap * TRACK + b.z))[0];
          if (ahead && ahead.starTimer <= 0) ahead.spinTimer = 1.5;
        }
        r.flash = { cogumelo: 'COGUMELO!', estrela: 'ESTRELA!', banana: 'BANANA!', casco: 'CASCO!' }[r.item];
        r.flashTimer = 1;
        r.item = null;
      }
      r.flashTimer = Math.max(0, (r.flashTimer || 0) - dt);
      // Escorregar em banana
      if (r.starTimer <= 0 && r.spinTimer <= 0) {
        const hit = hazards.findIndex((hz) => hz.owner !== r.id && hz.lap === r.lap
          && Math.abs(hz.z - r.z) < 260 && Math.abs(hz.x - r.x) < 0.3);
        if (hit >= 0) { hazards.splice(hit, 1); r.spinTimer = 1.5; r.flash = 'ESCORREGOU!'; r.flashTimer = 1; }
      }
      const accel = target > r.speed ? MAX_SPEED * (r.turboOn ? 0.85 : 0.32) : MAX_SPEED * 0.9;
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
    sky.addColorStop(0, '#38bdf8'); sky.addColorStop(0.65, '#7dd3fc'); sky.addColorStop(1, '#e0f2fe');
    ctx.fillStyle = sky; ctx.fillRect(vx, vy, w, h * 0.56);
    ctx.fillStyle = '#fef08a';
    ctx.beginPath(); ctx.arc(vx + w * 0.85, vy + h * 0.14, h * 0.06, 0, Math.PI * 2); ctx.fill();
    // Nuvens fofas deslizando devagar
    ctx.fillStyle = 'rgba(255,255,255,.95)';
    for (let i = 0; i < 5; i += 1) {
      const cx = vx + ((i * 0.27 + 0.08 - (racer.z / TRACK) * 0.35) % 1.2) * w;
      const cy = vy + h * (0.09 + (i % 3) * 0.07);
      const r = h * 0.035;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.arc(cx + r * 1.1, cy + r * 0.25, r * 0.78, 0, Math.PI * 2);
      ctx.arc(cx - r * 1.05, cy + r * 0.3, r * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
    // Colinas verdes em camadas
    for (const [color, amp, base] of [['#4ade80', 0.13, 0.56], ['#22c55e', 0.08, 0.56]]) {
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.moveTo(vx, vy + h * base);
      for (let i = 0; i <= 10; i += 1) {
        const px = vx + (w / 10) * i;
        const py = vy + h * (base - amp * (0.5 + 0.5 * Math.sin(i * 1.7 + racer.z / 9000)));
        ctx.quadraticCurveTo(px - w / 20, py - h * 0.03, px, py);
      }
      ctx.lineTo(vx + w, vy + h * base); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#16a34a'; ctx.fillRect(vx, vy + h * 0.56, w, h * 0.44);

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
    // Cenário: árvores, balões, placas e caixas de item nas laterais
    for (let n = projected.length - 1; n >= 2; n -= 1) {
      const pr = projected[n];
      const size = w * 0.5 * pr.scale;
      if (size < 4) continue;
      const leftX = pr.centerX - pr.roadHalf * 1.55;
      const rightX = pr.centerX + pr.roadHalf * 1.55;
      if (pr.idx % 6 === 0) { drawTree(leftX, pr.y, size); drawTree(rightX, pr.y, size * 0.9); }
      else if (pr.idx % 23 === 0) drawBalloon(rightX, pr.y - size * 1.7, size * 0.85, pr.idx);
      else if (pr.idx % 31 === 0) drawSign(leftX, pr.y, size);
      if (pr.idx % 47 === 0) {
        // Fileira de caixas de item sobre a pista
        for (const off of [-0.5, 0, 0.5]) drawItemBox(pr.centerX + off * pr.roadHalf, pr.y - size * 0.42, size * 0.34);
      }
      if (pr.idx % 13 === 0) {
        for (const off of [-0.35, 0.35]) drawCoin(pr.centerX + off * pr.roadHalf, pr.y - size * 0.3, size * 0.16);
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
    // Bananas na pista
    for (const hz of hazards) {
      const dz = (hz.lap - racer.lap) * TRACK + (hz.z - racer.z);
      if (dz < 0 || dz > SEG_LEN * 50) continue;
      const scale = camDepth / (dz / SEG_LEN + 1);
      const cx = vx + w / 2 + (hz.x - racer.x) * 900 * scale * (w / 900);
      const y = horizon + (h * 0.46) * (1 - Math.pow(1 - scale, 2.2));
      const size = Math.max(5, w * 0.09 * scale * 2);
      ctx.font = `${size}px system-ui`; ctx.textAlign = 'center';
      ctx.fillText('🍌', cx, y);
      ctx.textAlign = 'left';
    }
    // Seu kart visto de trás, inclinando nas curvas, com fumaça e turbo
    const steer = racer.human ? Math.max(-1, Math.min(1, Number((inputs[racer.id] || {}).steer || 0))) : 0;
    const kartSize = Math.min(w * 0.34, h * 0.42);
    const kartX = vx + w / 2 + racer.x * w * 0.13;
    const kartY = vy + h * 0.985;
    const turboOn = Boolean(racer.turboOn) && racer.speed > 1000;
    if (racer.starTimer > 0) {
      ctx.fillStyle = `hsla(${(performance.now() / 6) % 360},95%,65%,.35)`;
      ctx.beginPath(); ctx.arc(kartX, kartY - kartSize * 0.55, kartSize * 0.72, 0, Math.PI * 2); ctx.fill();
    }
    drawKart(kartX, kartY, kartSize, racer, steer, turboOn);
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
    // Slot de item + moedas + aviso grande
    const slot = Math.max(44, h * 0.11);
    ctx.fillStyle = 'rgba(11,18,38,.72)';
    roundRect(vx + 14, vy + 14 + h * 0.15, slot, slot, 14); ctx.fill();
    ctx.strokeStyle = racer.item ? '#fbbf24' : 'rgba(255,255,255,.35)';
    ctx.lineWidth = 3; ctx.stroke();
    ctx.font = `${slot * 0.58}px system-ui`; ctx.textAlign = 'center';
    ctx.fillText({ cogumelo: '🍄', banana: '🍌', casco: '🐢', estrela: '⭐' }[racer.item] || '?',
      vx + 14 + slot / 2, vy + 14 + h * 0.15 + slot * 0.72);
    ctx.fillStyle = '#fbbf24'; ctx.font = `900 ${Math.max(14, h * 0.038)}px system-ui`;
    ctx.fillText(`🪙 ${racer.coins}`, vx + 14 + slot / 2, vy + 14 + h * 0.15 + slot + h * 0.045);
    ctx.textAlign = 'left';
    if (racer.flashTimer > 0 && racer.flash) {
      ctx.fillStyle = '#fbbf24'; ctx.textAlign = 'center';
      ctx.font = `900 ${h * 0.07}px system-ui`;
      ctx.fillText(racer.flash, vx + w / 2, vy + h * 0.3);
      ctx.textAlign = 'left';
    }
    // Linhas de velocidade do turbo
    if (racer.turboOn && racer.speed > MAX_SPEED * 0.9) {
      ctx.strokeStyle = 'rgba(255,255,255,.55)';
      ctx.lineWidth = Math.max(2, h * 0.006);
      for (let i = 0; i < 14; i += 1) {
        const angle = (i / 14) * Math.PI * 2 + performance.now() / 900;
        const r1 = h * (0.42 + (i % 3) * 0.07);
        const cx = vx + w / 2; const cy = vy + h * 0.52;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(angle) * r1, cy + Math.sin(angle) * r1 * 0.62);
        ctx.lineTo(cx + Math.cos(angle) * (r1 + h * 0.14), cy + Math.sin(angle) * (r1 + h * 0.14) * 0.62);
        ctx.stroke();
      }
    }
    if (racer.spinTimer > 0) {
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
      ctx.font = `${h * 0.08}px system-ui`;
      ctx.fillText('💫', vx + w / 2, vy + h * 0.42);
      ctx.textAlign = 'left';
    }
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

  function drawTree(x, y, size) {
    ctx.fillStyle = '#92400e';
    ctx.fillRect(x - size * 0.05, y - size * 0.42, size * 0.1, size * 0.42);
    ctx.fillStyle = '#15803d';
    ctx.beginPath(); ctx.arc(x, y - size * 0.72, size * 0.34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#22c55e';
    ctx.beginPath(); ctx.arc(x - size * 0.2, y - size * 0.55, size * 0.24, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + size * 0.2, y - size * 0.55, size * 0.24, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ef4444';
    for (const [ox, oy] of [[-0.15, -0.8], [0.12, -0.65], [0, -0.95]]) {
      ctx.beginPath(); ctx.arc(x + ox * size, y + oy * size, size * 0.045, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawBalloon(x, y, size, seed) {
    const colors = ['#ef4444', '#f59e0b', '#ec4899', '#3b82f6', '#a855f7'];
    ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = Math.max(1, size * 0.02);
    ctx.beginPath(); ctx.moveTo(x, y + size * 0.42); ctx.lineTo(x, y + size * 1.1); ctx.stroke();
    ctx.fillStyle = colors[seed % colors.length];
    ctx.beginPath(); ctx.ellipse(x, y, size * 0.34, size * 0.42, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.45)';
    ctx.beginPath(); ctx.ellipse(x - size * 0.12, y - size * 0.16, size * 0.1, size * 0.18, -0.4, 0, Math.PI * 2); ctx.fill();
  }

  function drawSign(x, y, size) {
    ctx.fillStyle = '#78350f';
    ctx.fillRect(x - size * 0.03, y - size * 0.62, size * 0.06, size * 0.62);
    ctx.fillStyle = '#7c3aed';
    roundRect(x - size * 0.42, y - size * 1.02, size * 0.84, size * 0.44, size * 0.08); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
    ctx.font = `900 ${size * 0.2}px system-ui`;
    ctx.fillText('SOFÁ', x, y - size * 0.72);
    ctx.textAlign = 'left';
  }

  function drawItemBox(x, y, size) {
    const bob = Math.sin(performance.now() / 280 + x) * size * 0.08;
    ctx.save(); ctx.translate(x, y + bob); ctx.rotate(0.18);
    const grad = ctx.createLinearGradient(-size / 2, -size / 2, size / 2, size / 2);
    grad.addColorStop(0, '#f0abfc'); grad.addColorStop(0.5, '#38bdf8'); grad.addColorStop(1, '#a78bfa');
    ctx.fillStyle = grad;
    roundRect(-size / 2, -size / 2, size, size, size * 0.16); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = size * 0.06; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
    ctx.font = `900 ${size * 0.62}px system-ui`;
    ctx.fillText('?', 0, size * 0.24);
    ctx.restore(); ctx.textAlign = 'left';
  }

  function drawCoin(x, y, size) {
    const squeeze = Math.abs(Math.sin(performance.now() / 240 + x * 0.05));
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath(); ctx.ellipse(x, y, size * (0.25 + squeeze * 0.55), size, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#d97706'; ctx.lineWidth = Math.max(1, size * 0.14); ctx.stroke();
  }

  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.max(0, Math.min(255, (n >> 16) + amt));
    const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
    const b = Math.max(0, Math.min(255, (n & 255) + amt));
    return `rgb(${r},${g},${b})`;
  }

  // Kart completo visto de trás: rodas, aerofólio, escapamento e o monstrinho dirigindo.
  function drawKart(cx, y, size, r, steer = 0, turboOn = false) {
    ctx.save();
    ctx.translate(cx, y);
    ctx.rotate(steer * 0.06);
    const bounce = Math.sin(performance.now() / 90 + cx) * size * 0.008;
    ctx.translate(0, bounce);
    // Sombra
    ctx.fillStyle = 'rgba(0,0,0,.38)';
    ctx.beginPath(); ctx.ellipse(0, -size * 0.02, size * 0.58, size * 0.13, 0, 0, Math.PI * 2); ctx.fill();
    // Chamas do turbo
    if (turboOn) {
      for (const ox of [-0.2, 0.2]) {
        const flame = size * (0.34 + Math.random() * 0.22);
        const grad = ctx.createLinearGradient(0, -size * 0.12, 0, flame);
        grad.addColorStop(0, '#fef08a'); grad.addColorStop(0.5, '#f97316'); grad.addColorStop(1, 'rgba(239,68,68,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(ox * size - size * 0.07, -size * 0.12);
        ctx.lineTo(ox * size, flame);
        ctx.lineTo(ox * size + size * 0.07, -size * 0.12);
        ctx.closePath(); ctx.fill();
      }
    }
    // Rodas traseiras grandes
    for (const side of [-1, 1]) {
      const wx = side * size * 0.46;
      ctx.fillStyle = '#111827';
      roundRect(wx - size * 0.13, -size * 0.34, size * 0.26, size * 0.34, size * 0.09); ctx.fill();
      ctx.fillStyle = '#374151';
      roundRect(wx - size * 0.09, -size * 0.3, size * 0.18, size * 0.26, size * 0.07); ctx.fill();
      ctx.fillStyle = '#e5e7eb';
      ctx.beginPath(); ctx.arc(wx, -size * 0.17, size * 0.055, 0, Math.PI * 2); ctx.fill();
    }
    // Carroceria
    const bodyGrad = ctx.createLinearGradient(0, -size * 0.62, 0, 0);
    bodyGrad.addColorStop(0, shade(r.color, 45)); bodyGrad.addColorStop(1, shade(r.color, -35));
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(-size * 0.44, -size * 0.08);
    ctx.quadraticCurveTo(-size * 0.5, -size * 0.48, -size * 0.3, -size * 0.56);
    ctx.lineTo(size * 0.3, -size * 0.56);
    ctx.quadraticCurveTo(size * 0.5, -size * 0.48, size * 0.44, -size * 0.08);
    ctx.closePath(); ctx.fill();
    // Faixa e escapamentos
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    ctx.fillRect(-size * 0.07, -size * 0.56, size * 0.14, size * 0.34);
    ctx.fillStyle = '#1f2937';
    for (const ox of [-0.2, 0.2]) {
      ctx.beginPath(); ctx.ellipse(ox * size, -size * 0.13, size * 0.07, size * 0.05, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#9ca3af'; ctx.lineWidth = size * 0.018; ctx.stroke();
    }
    // Aerofólio
    ctx.fillStyle = shade(r.color, -55);
    ctx.fillRect(-size * 0.3, -size * 0.78, size * 0.07, size * 0.24);
    ctx.fillRect(size * 0.23, -size * 0.78, size * 0.07, size * 0.24);
    ctx.fillStyle = shade(r.color, 20);
    roundRect(-size * 0.52, -size * 0.9, size * 1.04, size * 0.15, size * 0.06); ctx.fill();
    // Banco e monstrinho dirigindo (corpo inteiro, inclinando na curva)
    ctx.fillStyle = '#1f2937';
    roundRect(-size * 0.26, -size * 0.72, size * 0.52, size * 0.34, size * 0.1); ctx.fill();
    const img = avatarImg(r.avatar);
    if (img.complete && img.naturalWidth) {
      ctx.save();
      ctx.translate(steer * size * 0.05, 0);
      ctx.rotate(steer * 0.1);
      const s = size * 0.78;
      ctx.drawImage(img, -s / 2, -size * 1.38, s, s);
      ctx.restore();
    }
    ctx.restore();
    if (size > 60 && size < 260) {
      ctx.fillStyle = 'rgba(11,18,38,.78)';
      ctx.font = `800 ${Math.max(11, size * 0.17)}px system-ui`;
      const tw = ctx.measureText(r.name).width + 18;
      roundRect(cx - tw / 2, y - size * 1.62, tw, size * 0.27, 9); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
      ctx.fillText(r.name, cx, y - size * 1.62 + size * 0.2);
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
    start(players, finishCallback, options = {}) {
      canvas = document.querySelector('#kartCanvas');
      if (!canvas) return;
      ctx = canvas.getContext('2d');
      const resize = () => { canvas.width = canvas.clientWidth; canvas.height = canvas.clientHeight; };
      resize();
      racers = makeRacers(players);
      if (options.demo) racers.forEach((r, i) => { r.z = 26000 - i * 1400; r.speed = MAX_SPEED * 0.92; r.x = [-0.4, 0.45, -0.7, 0.2, 0.75, -0.15, 0.55, -0.55][i] || 0; r.item = i === 0 ? 'cogumelo' : i === 1 ? 'estrela' : null; r.coins = i === 0 ? 7 : 3; r.turboOn = i === 0; });
      [...racers].sort((a, b) => b.z - a.z).forEach((r, i) => { r.place = i + 1; });
      inputs = {};
      countdown = options.skipCountdown ? 0 : 3;
      raceTime = 0;
      finished = false;
      hazards = [];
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
