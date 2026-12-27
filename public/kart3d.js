// Kart do Sofá 3D — pista, cenário e karts modelados em tempo real (Three.js).
import * as THREE from '/vendor/three.module.min.js';

const TRACK_POINTS = [
  [0, -120], [70, -105], [105, -60], [80, -15], [110, 35], [75, 85],
  [15, 70], [-25, 105], [-80, 90], [-105, 35], [-70, -5], [-100, -55], [-55, -100],
];
const ROAD_HALF = 11.5;
const MAX_SPEED = 46;
const LAPS = 3;
const BOT_NAMES = ['Bibo', 'Pipoca', 'Folhinha', 'Soneca', 'Estrela', 'Sardas', 'Maré', 'Asinha'];
const BOT_AVATARS = ['monstro-azul', 'monstro-rosa', 'monstro-verde', 'monstro-vermelho', 'monstro-roxo', 'monstro-laranja', 'monstro-turquesa', 'monstro-asinha'];
const BOT_COLORS = ['#38bdf8', '#e879f9', '#22c55e', '#fb7185', '#a78bfa', '#f97316', '#2dd4bf', '#34d399'];
const ITEM_ICON = { cogumelo: '🍄', banana: '🍌', casco: '🐢', estrela: '⭐' };

let renderer; let scene; let curve; let trackLength = 1;
let racers = []; let inputs = {}; let running = false; let countdown = 0;
let raceTime = 0; let lastFrame = 0; let finished = false; let onFinish = null;
let itemBoxes = []; let coins = []; let hazards = []; let shells = []; let clouds = []; let balloons = [];
let hud; let hudCtx;

function mat(color, rough = 0.75) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.05 });
}

function roadTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#3f4756'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#454e5e';
  for (let i = 0; i < 500; i += 1) g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  g.fillStyle = '#f8fafc'; g.fillRect(8, 0, 8, 256); g.fillRect(240, 0, 8, 256);
  g.fillStyle = 'rgba(0,0,0,.13)';
  g.fillRect(58, 0, 26, 256); g.fillRect(172, 0, 26, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function checkerTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 32;
  const g = c.getContext('2d');
  for (let y = 0; y < 4; y += 1) for (let x = 0; x < 16; x += 1) {
    g.fillStyle = (x + y) % 2 ? '#111827' : '#f8fafc';
    g.fillRect(x * 8, y * 8, 8, 8);
  }
  return new THREE.CanvasTexture(c);
}

function boxTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 128, 128);
  grad.addColorStop(0, '#f0abfc'); grad.addColorStop(0.5, '#38bdf8'); grad.addColorStop(1, '#a78bfa');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  g.strokeStyle = '#fff'; g.lineWidth = 8; g.strokeRect(6, 6, 116, 116);
  g.fillStyle = '#fff'; g.font = '900 76px system-ui'; g.textAlign = 'center';
  g.fillText('?', 64, 94);
  return new THREE.CanvasTexture(c);
}

function frameAt(u) {
  const pos = curve.getPointAt(((u % 1) + 1) % 1);
  const tan = curve.getTangentAt(((u % 1) + 1) % 1);
  const normal = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
  return { pos, tan, normal };
}

function buildScene() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x7dd3fc);
  scene.fog = new THREE.Fog(0xa5ddf7, 140, 420);
  scene.add(new THREE.HemisphereLight(0xdff4ff, 0x3f9e4d, 1.05));
  const sun = new THREE.DirectionalLight(0xfff2cc, 2.1);
  sun.position.set(90, 140, 60);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -170; sun.shadow.camera.right = 170;
  sun.shadow.camera.top = 170; sun.shadow.camera.bottom = -170;
  scene.add(sun);

  curve = new THREE.CatmullRomCurve3(
    TRACK_POINTS.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'catmullrom', 0.65,
  );
  trackLength = curve.getLength();

  // Chão
  const ground = new THREE.Mesh(new THREE.CircleGeometry(340, 48), mat(0x35b558, 1));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.08; ground.receiveShadow = true;
  scene.add(ground);
  const infield = new THREE.Mesh(new THREE.CircleGeometry(95, 40), mat(0x4cc96a, 1));
  infield.rotation.x = -Math.PI / 2; infield.position.y = -0.04; infield.receiveShadow = true;
  scene.add(infield);

  // Pista
  const SEG = 420;
  const positions = []; const uvs = []; const indices = [];
  for (let i = 0; i <= SEG; i += 1) {
    const u = i / SEG;
    const { pos, normal } = frameAt(u);
    const left = pos.clone().addScaledVector(normal, -ROAD_HALF);
    const right = pos.clone().addScaledVector(normal, ROAD_HALF);
    positions.push(left.x, 0, left.z, right.x, 0, right.z);
    uvs.push(0, u * 160, 1, u * 160);
    if (i < SEG) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  roadGeo.setIndex(indices);
  roadGeo.computeVertexNormals();
  const road = new THREE.Mesh(roadGeo, new THREE.MeshStandardMaterial({ map: roadTexture(), roughness: 0.9 }));
  road.receiveShadow = true;
  scene.add(road);

  // Zebras vermelhas/brancas nas bordas
  const curbGeo = new THREE.BoxGeometry(1.5, 0.22, 3.4);
  const curbRed = mat(0xef4444); const curbWhite = mat(0xf8fafc);
  for (let i = 0; i < 150; i += 1) {
    const { pos, normal, tan } = frameAt(i / 150);
    for (const side of [-1, 1]) {
      const curb = new THREE.Mesh(curbGeo, i % 2 ? curbRed : curbWhite);
      curb.position.copy(pos).addScaledVector(normal, side * (ROAD_HALF + 0.7));
      curb.position.y = 0.1;
      curb.rotation.y = Math.atan2(tan.x, tan.z);
      scene.add(curb);
    }
  }

  // Linha de chegada + portal
  const start = frameAt(0);
  const line = new THREE.Mesh(
    new THREE.PlaneGeometry(ROAD_HALF * 2, 4),
    new THREE.MeshStandardMaterial({ map: checkerTexture(), roughness: 0.8 }),
  );
  line.rotation.x = -Math.PI / 2;
  line.rotation.z = -Math.atan2(start.tan.x, start.tan.z);
  line.position.copy(start.pos); line.position.y = 0.03;
  scene.add(line);
  const archMat = mat(0x7c3aed, 0.5);
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 11, 14), archMat);
    pillar.position.copy(start.pos).addScaledVector(start.normal, side * (ROAD_HALF + 1.6));
    pillar.position.y = 5.5; pillar.castShadow = true;
    scene.add(pillar);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(1.5, 18, 14), mat(0xfbbf24, 0.4));
    ball.position.copy(pillar.position); ball.position.y = 11.6; ball.castShadow = true;
    scene.add(ball);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry((ROAD_HALF + 1.6) * 2, 2.2, 1.2), mat(0xe879f9, 0.5));
  beam.position.copy(start.pos); beam.position.y = 10.4;
  beam.rotation.y = Math.atan2(start.normal.x, start.normal.z) + Math.PI / 2;
  beam.castShadow = true;
  scene.add(beam);

  // Árvores, pinheiros e flores
  const trunkGeo = new THREE.CylinderGeometry(0.32, 0.45, 2.2, 8);
  const trunkMat = mat(0x8a5a2b, 1);
  const leafMats = [mat(0x1e9e4a, 0.9), mat(0x27b85c, 0.9), mat(0x178a3e, 0.9)];
  for (let i = 0; i < 130; i += 1) {
    const u = (i * 0.618) % 1;
    const side = i % 2 ? 1 : -1;
    const dist = ROAD_HALF + 6 + (i % 7) * 4.5;
    const { pos, normal } = frameAt(u);
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = 1.1; trunk.castShadow = true;
    tree.add(trunk);
    if (i % 3 === 0) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(2.1, 5.6, 10), leafMats[i % 3]);
      cone.position.y = 4.6; cone.castShadow = true;
      tree.add(cone);
    } else {
      for (let k = 0; k < 3; k += 1) {
        const blob = new THREE.Mesh(new THREE.SphereGeometry(1.9 - k * 0.35, 14, 12), leafMats[(i + k) % 3]);
        blob.position.set((k - 1) * 0.9, 3.4 + k * 0.75, (k % 2) * 0.7 - 0.35);
        blob.castShadow = true;
        tree.add(blob);
      }
      const appleMat = mat(0xef4444, 0.5);
      for (let k = 0; k < 4; k += 1) {
        const apple = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), appleMat);
        apple.position.set(Math.sin(i * 3 + k * 1.7) * 1.7, 3.2 + (k % 3) * 0.7, Math.cos(i * 2 + k) * 1.7);
        tree.add(apple);
      }
    }
    tree.position.copy(pos).addScaledVector(normal, side * dist);
    const s = 0.9 + (i % 5) * 0.22;
    tree.scale.setScalar(s);
    scene.add(tree);
  }

  // Colinas ao fundo
  for (let i = 0; i < 12; i += 1) {
    const angle = (i / 12) * Math.PI * 2;
    const hill = new THREE.Mesh(
      new THREE.ConeGeometry(55 + (i % 3) * 22, 34 + (i % 4) * 9, 9),
      mat(i % 2 ? 0x2fae57 : 0x3fbf68, 1),
    );
    hill.position.set(Math.cos(angle) * 300, 0, Math.sin(angle) * 300);
    scene.add(hill);
  }

  // Nuvens
  clouds = [];
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, opacity: 0.95 });
  for (let i = 0; i < 16; i += 1) {
    const cloud = new THREE.Group();
    for (let k = 0; k < 4; k += 1) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(3.4 - k * 0.5, 14, 12), cloudMat);
      puff.position.set(k * 3.1 - 4.5, (k % 2) * 1.1, 0);
      puff.scale.y = 0.62;
      cloud.add(puff);
    }
    cloud.position.set((i * 67) % 420 - 210, 42 + (i % 4) * 7, (i * 113) % 420 - 210);
    clouds.push(cloud);
    scene.add(cloud);
  }

  // Balões
  balloons = [];
  const balloonColors = [0xef4444, 0xf59e0b, 0xec4899, 0x3b82f6, 0xa855f7, 0x22c55e];
  for (let i = 0; i < 7; i += 1) {
    const { pos, normal } = frameAt(i / 7 + 0.04);
    const group = new THREE.Group();
    const balloon = new THREE.Mesh(
      new THREE.SphereGeometry(2.6, 20, 16),
      new THREE.MeshStandardMaterial({ color: balloonColors[i % 6], roughness: 0.35 }),
    );
    balloon.scale.y = 1.18; balloon.castShadow = true;
    group.add(balloon);
    const basket = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1, 1.3), mat(0x8a5a2b, 0.9));
    basket.position.y = -4.2;
    group.add(basket);
    group.position.copy(pos).addScaledVector(normal, (i % 2 ? 1 : -1) * (ROAD_HALF + 14));
    group.position.y = 17 + (i % 3) * 4;
    group.userData.baseY = group.position.y;
    balloons.push(group);
    scene.add(group);
  }


  // Guard-rails, pilhas de pneus, cones e bandeirinhas colados na pista
  const railMat = mat(0xe2e8f0, 0.35);
  const postGeo = new THREE.BoxGeometry(0.28, 1.15, 0.28);
  for (let i = 0; i < 110; i += 1) {
    const { pos, normal, tan } = frameAt(i / 110);
    for (const side of [-1, 1]) {
      if (i % 2 === 0) {
        const post = new THREE.Mesh(postGeo, mat(i % 4 === 0 ? 0xef4444 : 0x3b82f6, 0.5));
        post.position.copy(pos).addScaledVector(normal, side * (ROAD_HALF + 2.1));
        post.position.y = 0.58; post.castShadow = true;
        scene.add(post);
      }
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 5.4), railMat);
      rail.position.copy(pos).addScaledVector(normal, side * (ROAD_HALF + 2.1));
      rail.position.y = 1.02;
      rail.rotation.y = Math.atan2(tan.x, tan.z);
      scene.add(rail);
    }
  }
  const tireGeo = new THREE.TorusGeometry(0.72, 0.3, 10, 18);
  for (let i = 0; i < 26; i += 1) {
    const { pos, normal } = frameAt(i / 26 + 0.012);
    const side = i % 2 ? 1 : -1;
    for (let k = 0; k < 3; k += 1) {
      const tire = new THREE.Mesh(tireGeo, mat(k === 1 ? 0xf8fafc : (i % 3 ? 0x1f2937 : 0xef4444), 0.85));
      tire.rotation.x = Math.PI / 2;
      tire.position.copy(pos).addScaledVector(normal, side * (ROAD_HALF + 3.6));
      tire.position.y = 0.32 + k * 0.58;
      tire.castShadow = true;
      scene.add(tire);
    }
  }
  for (let i = 0; i < 34; i += 1) {
    const { pos, normal } = frameAt(i / 34 + 0.02);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.05, 12), mat(0xf97316, 0.55));
    cone.position.copy(pos).addScaledVector(normal, (i % 2 ? 1 : -1) * (ROAD_HALF + 1.15));
    cone.position.y = 0.52; cone.castShadow = true;
    scene.add(cone);
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.36, 0.24, 12), mat(0xf8fafc, 0.5));
    stripe.position.copy(cone.position); stripe.position.y = 0.55;
    scene.add(stripe);
  }

  // Arquibancada com torcida colorida perto da largada
  const gs = frameAt(0.965);
  const stand = new THREE.Group();
  for (let row = 0; row < 5; row += 1) {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(46, 1.1, 2.6), mat(row % 2 ? 0x7c3aed : 0x6d28d9, 0.7));
    bench.position.set(0, 1 + row * 1.55, -row * 2.5);
    bench.castShadow = true;
    stand.add(bench);
    for (let seat = 0; seat < 30; seat += 1) {
      const fan = new THREE.Mesh(
        new THREE.SphereGeometry(0.52, 10, 8),
        mat([0xef4444, 0xf59e0b, 0x38bdf8, 0x22c55e, 0xec4899, 0xf8fafc][(seat + row) % 6], 0.8),
      );
      fan.position.set(-21 + seat * 1.45, 2 + row * 1.55 + Math.sin(seat * 2.1) * 0.14, -row * 2.5);
      stand.add(fan);
    }
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(50, 0.7, 15), mat(0xe879f9, 0.5));
  roof.position.set(0, 11.4, -5); roof.rotation.x = 0.16; roof.castShadow = true;
  stand.add(roof);
  stand.position.copy(gs.pos).addScaledVector(gs.normal, -(ROAD_HALF + 17));
  stand.rotation.y = Math.atan2(gs.normal.x, gs.normal.z);
  scene.add(stand);

  // Placas e outdoors do circuito
  function billboard(text, bg, u, side) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 160;
    const g = c.getContext('2d');
    g.fillStyle = bg; g.fillRect(0, 0, 512, 160);
    g.strokeStyle = '#fff'; g.lineWidth = 10; g.strokeRect(8, 8, 496, 144);
    g.fillStyle = '#fff'; g.font = '900 64px system-ui'; g.textAlign = 'center';
    g.fillText(text, 256, 104);
    const tex = new THREE.CanvasTexture(c);
    const { pos, normal, tan } = frameAt(u);
    const group = new THREE.Group();
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(17, 5.3, 0.5),
      [mat(0x334155), mat(0x334155), mat(0x334155), mat(0x334155),
       new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 }), mat(0x334155)],
    );
    board.position.y = 6.4; board.castShadow = true;
    group.add(board);
    for (const off of [-6, 6]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 4.4, 10), mat(0x475569, 0.6));
      leg.position.set(off, 2.2, 0);
      group.add(leg);
    }
    group.position.copy(pos).addScaledVector(normal, side * (ROAD_HALF + 12));
    group.rotation.y = Math.atan2(tan.x, tan.z) + (side > 0 ? Math.PI : 0) + Math.PI / 2;
    scene.add(group);
  }
  billboard('FLIPERAMA', '#7c3aed', 0.16, 1);
  billboard('DO SOFÁ', '#db2777', 0.42, -1);
  billboard('TURBO!', '#ea580c', 0.66, 1);
  billboard('VAI! VAI!', '#0284c7', 0.88, -1);

  // Lago com brilho dentro do circuito
  const lake = new THREE.Mesh(
    new THREE.CircleGeometry(34, 36),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.15, metalness: 0.35, transparent: true, opacity: 0.88 }),
  );
  lake.rotation.x = -Math.PI / 2;
  lake.position.set(-6, 0.02, 8);
  scene.add(lake);
  for (let i = 0; i < 8; i += 1) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.4 + (i % 3) * 0.7), mat(0x94a3b8, 0.95));
    const angle = (i / 8) * Math.PI * 2;
    rock.position.set(-6 + Math.cos(angle) * 33, 0.7, 8 + Math.sin(angle) * 33);
    rock.castShadow = true;
    scene.add(rock);
  }

  // Flores e arbustos espalhados
  const flowerColors = [0xec4899, 0xfacc15, 0xf8fafc, 0xa78bfa, 0xfb7185];
  for (let i = 0; i < 220; i += 1) {
    const { pos, normal } = frameAt((i * 0.377) % 1);
    const side = i % 2 ? 1 : -1;
    const flower = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 8, 7),
      mat(flowerColors[i % 5], 0.7),
    );
    flower.position.copy(pos).addScaledVector(normal, side * (ROAD_HALF + 3.4 + (i % 9) * 1.6));
    flower.position.y = 0.42;
    scene.add(flower);
  }
  for (let i = 0; i < 46; i += 1) {
    const { pos, normal } = frameAt((i * 0.531) % 1);
    const bush = new THREE.Mesh(new THREE.SphereGeometry(1.25 + (i % 3) * 0.4, 12, 10), mat(i % 2 ? 0x22c55e : 0x16a34a, 0.95));
    bush.position.copy(pos).addScaledVector(normal, (i % 2 ? 1 : -1) * (ROAD_HALF + 5 + (i % 5) * 2.4));
    bush.position.y = 0.85; bush.castShadow = true;
    scene.add(bush);
  }

  // Montanhas com neve ao fundo
  for (let i = 0; i < 9; i += 1) {
    const angle = (i / 9) * Math.PI * 2 + 0.3;
    const peak = new THREE.Mesh(new THREE.ConeGeometry(48, 62 + (i % 3) * 18, 7), mat(0x64748b, 1));
    peak.position.set(Math.cos(angle) * 335, 18, Math.sin(angle) * 335);
    scene.add(peak);
    const snow = new THREE.Mesh(new THREE.ConeGeometry(19, 26, 7), mat(0xf8fafc, 0.9));
    snow.position.set(peak.position.x, peak.position.y + 30 + (i % 3) * 9, peak.position.z);
    scene.add(snow);
  }

  // Caixas de item
  itemBoxes = [];
  const boxMat = new THREE.MeshStandardMaterial({
    map: boxTexture(), roughness: 0.35, emissive: 0x6644aa, emissiveIntensity: 0.35,
  });
  for (let row = 0; row < 9; row += 1) {
    const u = row / 9 + 0.05;
    for (const off of [-0.55, 0, 0.55]) {
      const { pos, normal } = frameAt(u);
      const box = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.9, 1.9), boxMat);
      box.position.copy(pos).addScaledVector(normal, off * ROAD_HALF);
      box.position.y = 1.7;
      box.castShadow = true;
      box.userData = { u, off, taken: 0 };
      itemBoxes.push(box);
      scene.add(box);
    }
  }

  coins = [];
}

function buildKart(color, avatarId) {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.32, metalness: 0.15 });
  const darkMat = mat(0x1f2937, 0.6);

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.55, 3.1), bodyMat);
  body.position.y = 0.62; body.castShadow = true;
  group.add(body);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.42, 1.15), bodyMat);
  nose.position.set(0, 0.55, 1.95); nose.castShadow = true;
  group.add(nose);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.58, 3.14), mat(0xf8fafc, 0.4));
  stripe.position.y = 0.63;
  group.add(stripe);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.15, 0.42), darkMat);
  seat.position.set(0, 1.15, -0.95); seat.rotation.x = -0.16; seat.castShadow = true;
  group.add(seat);

  const wheelGeo = new THREE.CylinderGeometry(0.52, 0.52, 0.42, 18);
  const hubGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.46, 14);
  const wheels = [];
  for (const [x, z, s] of [[-1.05, 1.45, 0.82], [1.05, 1.45, 0.82], [-1.12, -1.25, 1.12], [1.12, -1.25, 1.12]]) {
    const wheel = new THREE.Group();
    const tire = new THREE.Mesh(wheelGeo, mat(0x111827, 0.85));
    tire.rotation.z = Math.PI / 2; tire.castShadow = true;
    const hub = new THREE.Mesh(hubGeo, mat(0xe5e7eb, 0.35));
    hub.rotation.z = Math.PI / 2;
    wheel.add(tire, hub);
    wheel.position.set(x, 0.52 * s, z);
    wheel.scale.setScalar(s);
    wheels.push(wheel);
    group.add(wheel);
  }

  const spoilerMat = new THREE.MeshStandardMaterial({ color, roughness: 0.4 });
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.85, 0.16), darkMat);
    post.position.set(side * 0.72, 1.25, -1.72);
    group.add(post);
  }
  const wing = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.16, 0.72), spoilerMat);
  wing.position.set(0, 1.72, -1.78); wing.rotation.x = 0.18; wing.castShadow = true;
  group.add(wing);

  const exhausts = [];
  for (const side of [-1, 1]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.55, 12), mat(0x9ca3af, 0.3));
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(side * 0.48, 0.62, -1.78);
    group.add(pipe);
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.34, 1.9, 12),
      new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.9 }),
    );
    flame.rotation.x = -Math.PI / 2;
    flame.position.set(side * 0.48, 0.62, -2.9);
    flame.visible = false;
    exhausts.push(flame);
    group.add(flame);
  }

  // Monstrinho de costas dirigindo
  const img = new Image();
  img.src = (window.MONSTER_BACKS || {})[avatarId] || (window.MONSTER_AVATARS || {})[avatarId] || '';
  const tex = new THREE.Texture(img);
  img.onload = () => { tex.needsUpdate = true; };
  const driver = new THREE.Mesh(
    new THREE.PlaneGeometry(2.7, 2.7),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide }),
  );
  driver.position.set(0, 2.15, -0.45);
  group.add(driver);

  group.userData = { wheels, exhausts, driver };
  return group;
}

function makeRacers(players) {
  const humans = players.filter((p) => p.connected).slice(0, 4);
  const list = humans.map((p) => ({
    id: p.id, name: p.name, avatar: p.avatar, color: p.color, human: true,
  }));
  let bot = 0;
  while (list.length < 8) {
    list.push({
      id: `bot-${bot}`, name: BOT_NAMES[bot], avatar: BOT_AVATARS[bot],
      color: BOT_COLORS[bot], human: false, skill: 0.9 + ((bot * 37) % 10) / 90,
    });
    bot += 1;
  }
  return list.map((r, i) => {
    const mesh = buildKart(r.color, r.avatar);
    scene.add(mesh);
    return {
      ...r,
      mesh,
      progress: -i * 9,
      lateral: (i % 2 ? 3.4 : -3.4),
      speed: 0, lap: 1, place: i + 1,
      turboMeter: 60, item: null, coins: 0,
      boostTimer: 0, spinTimer: 0, starTimer: 0, itemTimer: 0,
      prevItem: false, flash: '', flashTimer: 0, finishedAt: null, roulette: 0, lateralVel: 0,
      botLane: (i % 2 ? 3.4 : -3.4), laneTimer: 2 + i,
      camera: r.human ? new THREE.PerspectiveCamera(62, 1.6, 0.1, 600) : null,
    };
  });
}

function placeRacer(r, dt) {
  const u = ((r.progress / trackLength) % 1 + 1) % 1;
  const { pos, tan, normal } = frameAt(u);
  r.mesh.position.copy(pos).addScaledVector(normal, r.lateral);
  r.mesh.position.y = 0.05 + Math.abs(Math.sin(raceTime * 14 + r.progress)) * 0.035 * (r.speed / MAX_SPEED);
  const steer = r.human ? Number((inputs[r.id] || {}).steer || 0) : 0;
  r.mesh.rotation.y = Math.atan2(tan.x, tan.z) - steer * 0.32 + (r.spinTimer > 0 ? raceTime * 11 : 0);
  r.mesh.rotation.z = -steer * 0.09;
  for (const wheel of r.mesh.userData.wheels) wheel.rotation.x += (r.speed * dt) / 0.52;
  const flames = r.turboOn && r.speed > 8;
  for (const flame of r.mesh.userData.exhausts) {
    flame.visible = flames;
    if (flames) flame.scale.set(1, 0.8 + Math.random() * 0.7, 1);
  }
  r.mesh.userData.driver.rotation.z = -steer * 0.16;
  r.worldPos = r.mesh.position.clone();
  r.tangent = tan; r.normal = normal;
}

function update(dt) {
  if (countdown > 0) {
    countdown -= dt;
    racers.forEach((r) => placeRacer(r, 0));
    return;
  }
  raceTime += dt;

  for (const r of racers) {
    if (r.finishedAt) { r.speed = Math.max(0, r.speed - dt * 12); }
    const input = r.human ? (inputs[r.id] || {}) : {};
    let steer = 0;
    if (r.human) {
      steer = Math.max(-1, Math.min(1, Number(input.steer || 0)));
    } else {
      r.laneTimer -= dt;
      if (r.laneTimer <= 0) { r.botLane = (Math.random() * 2 - 1) * 5.6; r.laneTimer = 2.5 + Math.random() * 3; }
      steer = Math.max(-1, Math.min(1, (r.botLane - r.lateral) * 0.24));
    }
    const offRoad = Math.abs(r.lateral) > ROAD_HALF - 0.6;
    const brake = r.human && input.brake;
    const turbo = r.human && input.turbo && r.turboMeter > 0 && !r.finishedAt;

    r.boostTimer = Math.max(0, r.boostTimer - dt);
    r.starTimer = Math.max(0, r.starTimer - dt);
    r.spinTimer = Math.max(0, r.spinTimer - dt);
    r.flashTimer = Math.max(0, r.flashTimer - dt);
    r.roulette = Math.max(0, (r.roulette || 0) - dt);

    let target = MAX_SPEED * (r.human ? 1 : r.skill);
    if (offRoad) target *= 0.48;
    if (brake) target *= 0.35;
    if (r.spinTimer > 0) target *= 0.22;
    if (r.boostTimer > 0) target *= 1.5;
    if (r.starTimer > 0) target *= 1.28;
    if (turbo) { target *= 1.52; r.turboMeter = Math.max(0, r.turboMeter - dt * 38); }
    else r.turboMeter = Math.min(100, r.turboMeter + dt * 7);
    r.turboOn = turbo || r.boostTimer > 0;

    const accel = target > r.speed ? MAX_SPEED * (r.turboOn ? 0.95 : 0.34) : MAX_SPEED * 1.05;
    r.speed += Math.sign(target - r.speed) * Math.min(Math.abs(target - r.speed), accel * dt);
    if (r.spinTimer <= 0 && !r.finishedAt) {
      const targetVel = steer * (6.2 + r.speed * 0.15);
      r.lateralVel += (targetVel - r.lateralVel) * Math.min(1, dt * 6.5);
      r.lateral += r.lateralVel * dt;
      r.lateral = Math.max(-ROAD_HALF - 5, Math.min(ROAD_HALF + 5, r.lateral));
    } else {
      r.lateralVel *= Math.max(0, 1 - dt * 4);
    }
    const before = r.progress;
    r.progress += r.speed * dt;
    const lapBefore = Math.floor(before / trackLength);
    const lapAfter = Math.floor(r.progress / trackLength);
    if (lapAfter > lapBefore) {
      r.lap = lapAfter + 1;
      if (r.lap > LAPS && !r.finishedAt) {
        r.finishedAt = raceTime;
        if (racers.filter((x) => x.human).every((x) => x.finishedAt) && !finished) {
          finished = true;
          if (onFinish) onFinish(standings());
        }
      }
    }

    // Coleta por proximidade real no mundo 3D
    placeRacer(r, dt);
    if (!r.item) {
      for (const box of itemBoxes) {
        if (box.userData.taken > 0) continue;
        if (box.position.distanceTo(r.worldPos) < 2.6) {
          box.userData.taken = 6;
          box.visible = false;
          const pool = r.place <= 2
            ? ['banana', 'cogumelo', 'casco', 'cogumelo']
            : r.place <= 5
              ? ['cogumelo', 'casco', 'banana', 'estrela', 'cogumelo']
              : ['cogumelo', 'estrela', 'casco', 'cogumelo', 'estrela'];
          r.item = pool[Math.floor(Math.random() * pool.length)];
          r.roulette = 0.85;
          r.itemTimer = 1.2 + Math.random() * 2;
          r.flash = 'ITEM!'; r.flashTimer = 0.9;
          break;
        }
      }
    }

    const wantUse = r.human
      ? Boolean(input.item) && !r.prevItem
      : (r.item && (r.itemTimer -= dt) <= 0);
    r.prevItem = r.human ? Boolean(input.item) : false;
    if (wantUse && r.item && r.spinTimer <= 0 && !r.finishedAt) {
      if (r.item === 'cogumelo') r.boostTimer = 1.7;
      else if (r.item === 'estrela') r.starTimer = 4;
      else if (r.item === 'banana') dropBanana(r);
      else if (r.item === 'casco') {
        const ahead = racers.filter((o) => o !== r && o.progress > r.progress)
          .sort((a, b) => a.progress - b.progress)[0];
        if (ahead) {
          const shellMesh = new THREE.Group();
          const dome = new THREE.Mesh(new THREE.SphereGeometry(0.85, 18, 12), mat(0x22c55e, 0.35));
          dome.scale.y = 0.72; dome.castShadow = true;
          shellMesh.add(dome);
          const rim = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.18, 10, 20), mat(0xf8fafc, 0.4));
          rim.rotation.x = Math.PI / 2;
          shellMesh.add(rim);
          shellMesh.position.copy(r.worldPos).addScaledVector(r.tangent, 3.4);
          shellMesh.position.y = 0.75;
          scene.add(shellMesh);
          shells.push({ mesh: shellMesh, progress: r.progress + 3.4, lateral: ahead.lateral, targetId: ahead.id, life: 4 });
        }
      }
      r.flash = { cogumelo: 'COGUMELO!', estrela: 'ESTRELA!', banana: 'BANANA!', casco: 'CASCO!' }[r.item];
      r.flashTimer = 1;
      r.item = null;
    }

    if (r.starTimer <= 0 && r.spinTimer <= 0) {
      const hit = hazards.findIndex((hz) => hz.owner !== r.id
        && hz.mesh.position.distanceTo(r.worldPos) < 2);
      if (hit >= 0) {
        scene.remove(hazards[hit].mesh);
        hazards.splice(hit, 1);
        r.spinTimer = 1.5; r.flash = 'ESCORREGOU!'; r.flashTimer = 1;
      }
    }
  }

  // Colisão entre karts
  for (let i = 0; i < racers.length; i += 1) {
    for (let j = i + 1; j < racers.length; j += 1) {
      const a = racers[i]; const b = racers[j];
      const dp = a.progress - b.progress;
      const dl = a.lateral - b.lateral;
      if (Math.abs(dp) < 3.6 && Math.abs(dl) < 2.1) {
        const push = (2.1 - Math.abs(dl)) * 0.5 * (dl >= 0 ? 1 : -1);
        a.lateral += push; b.lateral -= push;
        if (a.starTimer > 0 && b.starTimer <= 0) b.spinTimer = Math.max(b.spinTimer, 1.1);
        else if (b.starTimer > 0 && a.starTimer <= 0) a.spinTimer = Math.max(a.spinTimer, 1.1);
        else if (Math.abs(dp) < 2.4) {
          const faster = a.speed > b.speed ? a : b;
          const slower = faster === a ? b : a;
          faster.speed = Math.min(faster.speed, slower.speed * 0.94 + 1.5);
        }
      }
    }
  }

  racers.sort((a, b) => b.progress - a.progress);
  racers.forEach((r, i) => { r.place = i + 1; });

  for (const box of itemBoxes) {
    if (box.userData.taken > 0) {
      box.userData.taken -= dt;
      if (box.userData.taken <= 0) box.visible = true;
    } else {
      box.rotation.y += dt * 2.4;
      box.rotation.x = Math.sin(raceTime * 2.6 + box.position.x) * 0.22;
      box.position.y = 1.7 + Math.sin(raceTime * 3 + box.position.z) * 0.28;
    }
  }
  for (const cloud of clouds) {
    cloud.position.x += dt * 1.6;
    if (cloud.position.x > 260) cloud.position.x = -260;
  }
  for (const hz of hazards) {
    if (hz.mesh.userData.drop > 0) {
      hz.mesh.userData.drop -= dt;
      hz.mesh.position.y = 0.1 + Math.max(0, hz.mesh.userData.drop) * 5;
      hz.mesh.rotation.y += dt * 9;
    } else {
      hz.mesh.position.y = 0.1;
      hz.mesh.rotation.y += dt * 0.8;
    }
  }
  for (let i = shells.length - 1; i >= 0; i -= 1) {
    const shell = shells[i];
    shell.progress += dt * 85;
    const u = ((shell.progress / trackLength) % 1 + 1) % 1;
    const fr = frameAt(u);
    shell.mesh.position.copy(fr.pos).addScaledVector(fr.normal, shell.lateral);
    shell.mesh.position.y = 0.75;
    shell.mesh.rotation.y += dt * 12;
    const target = racers.find((o) => o.id === shell.targetId);
    if (!target || shell.progress >= target.progress - 1 || shell.life <= 0) {
      if (target && target.starTimer <= 0 && shell.life > 0) {
        target.spinTimer = 1.5;
        target.flash = 'CASCO!'; target.flashTimer = 1;
      }
      scene.remove(shell.mesh);
      shells.splice(i, 1);
    }
    shell.life -= dt;
  }
  balloons.forEach((b, i) => {
    b.position.y = b.userData.baseY + Math.sin(raceTime * 0.7 + i * 1.6) * 1.6;
    b.rotation.y += dt * 0.12;
  });
}

function dropBanana(r) {
  const group = new THREE.Group();
  const peelMat = mat(0xfacc15, 0.5);
  for (let k = 0; k < 4; k += 1) {
    const peel = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.25, 8), peelMat);
    const angle = (k / 4) * Math.PI * 2;
    peel.position.set(Math.cos(angle) * 0.42, 0.42, Math.sin(angle) * 0.42);
    peel.rotation.z = Math.cos(angle) * 0.85;
    peel.rotation.x = -Math.sin(angle) * 0.85;
    peel.castShadow = true;
    group.add(peel);
  }
  const center = new THREE.Mesh(new THREE.SphereGeometry(0.4, 12, 10), mat(0xfde68a, 0.5));
  center.position.y = 0.35;
  group.add(center);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.95, 1.3, 28),
    new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.06;
  group.add(ring);
  group.userData.drop = 0.45;
  group.position.copy(r.worldPos).addScaledVector(r.tangent, -3.4);
  group.scale.setScalar(1.9);
  group.position.y = 0.1;
  scene.add(group);
  hazards.push({ mesh: group, owner: r.id });
}

function standings() {
  return [...racers].sort((a, b) => b.progress - a.progress).map((r, i) => ({
    place: i + 1, name: r.name, human: r.human, time: r.finishedAt,
  }));
}

function viewports(w, h, count) {
  if (count <= 1) return [{ x: 0, y: 0, w, h }];
  if (count === 2) return [{ x: 0, y: 0, w: w / 2, h }, { x: w / 2, y: 0, w: w / 2, h }];
  return [
    { x: 0, y: h / 2, w: w / 2, h: h / 2 }, { x: w / 2, y: h / 2, w: w / 2, h: h / 2 },
    { x: 0, y: 0, w: w / 2, h: h / 2 }, { x: w / 2, y: 0, w: w / 2, h: h / 2 },
  ];
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function drawHud(w, h, humans, views) {
  hud.width = w; hud.height = h;
  const g = hudCtx;
  g.clearRect(0, 0, w, h);
  humans.forEach((r, i) => {
    const v = views[i];
    const vy = h - v.y - v.h;
    // Placar
    g.fillStyle = 'rgba(11,18,38,.78)';
    roundRect(g, v.x + 14, vy + 14, Math.min(250, v.w * 0.44), 74, 16); g.fill();
    g.fillStyle = '#fff';
    g.font = `900 ${Math.max(19, v.h * 0.045)}px system-ui`;
    g.fillText(`${r.place}º · ${r.name}`, v.x + 30, vy + 48);
    g.fillStyle = '#cbd5e1';
    g.font = `700 ${Math.max(14, v.h * 0.032)}px system-ui`;
    g.fillText(`Volta ${Math.min(r.lap, LAPS)}/${LAPS} · ${Math.round(r.speed * 4.6)} km/h`, v.x + 30, vy + 76);
    // Slot de item + moedas
    const slot = Math.max(46, v.h * 0.11);
    g.fillStyle = 'rgba(11,18,38,.72)';
    roundRect(g, v.x + 14, vy + 100, slot, slot, 14); g.fill();
    g.strokeStyle = r.item ? '#fbbf24' : 'rgba(255,255,255,.35)';
    g.lineWidth = 3; g.stroke();
    g.font = `${slot * 0.58}px system-ui`; g.textAlign = 'center';
    const shownItem = r.roulette > 0
      ? ['cogumelo', 'banana', 'casco', 'estrela'][Math.floor(performance.now() / 90) % 4]
      : r.item;
    g.fillText(ITEM_ICON[shownItem] || '?', v.x + 14 + slot / 2, vy + 100 + slot * 0.74);
    g.fillStyle = '#cbd5e1';
    g.font = `800 ${Math.max(12, v.h * 0.028)}px system-ui`;
    g.textAlign = 'left';
    g.fillText(r.item ? 'ITEM no celular' : 'pegue um ?', v.x + 14, vy + 100 + slot + v.h * 0.04);
    g.textAlign = 'left';
    // Turbo
    const barW = Math.min(230, v.w * 0.36);
    g.fillStyle = 'rgba(11,18,38,.65)';
    roundRect(g, v.x + v.w - barW - 18, vy + v.h - 52, barW, 34, 12); g.fill();
    g.fillStyle = '#fff'; g.font = `900 ${Math.max(12, v.h * 0.026)}px system-ui`;
    g.fillText('TURBO', v.x + v.w - barW - 6, vy + v.h - 40);
    g.fillStyle = 'rgba(255,255,255,.25)';
    roundRect(g, v.x + v.w - barW - 6, vy + v.h - 34, barW - 24, 9, 5); g.fill();
    g.fillStyle = r.turboOn ? '#f97316' : '#fbbf24';
    roundRect(g, v.x + v.w - barW - 6, vy + v.h - 34, (barW - 24) * (r.turboMeter / 100), 9, 5); g.fill();
    // Posição grande + minimapa da pista
    g.fillStyle = 'rgba(11,18,38,.72)';
    roundRect(g, v.x + v.w - 118, vy + 14, 104, 64, 16); g.fill();
    g.fillStyle = '#fbbf24'; g.textAlign = 'center';
    g.font = `900 ${Math.max(30, v.h * 0.075)}px system-ui`;
    g.fillText(`${r.place}º`, v.x + v.w - 66, vy + 62);
    g.textAlign = 'left';
    const mapSize = Math.min(150, v.h * 0.3);
    const mapX = v.x + v.w - mapSize - 16;
    const mapY = vy + 92;
    g.fillStyle = 'rgba(11,18,38,.55)';
    roundRect(g, mapX - 8, mapY - 8, mapSize + 16, mapSize + 16, 16); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.9)';
    g.lineWidth = Math.max(4, mapSize * 0.045);
    g.beginPath();
    for (let i = 0; i <= 60; i += 1) {
      const pt = curve.getPointAt(i / 60);
      const px = mapX + ((pt.x + 125) / 250) * mapSize;
      const py = mapY + ((pt.z + 135) / 260) * mapSize;
      if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
    }
    g.stroke();
    for (const other of racers) {
      const px = mapX + ((other.worldPos.x + 125) / 250) * mapSize;
      const py = mapY + ((other.worldPos.z + 135) / 260) * mapSize;
      g.fillStyle = other === r ? '#fbbf24' : other.color;
      g.beginPath(); g.arc(px, py, other === r ? 6 : 4, 0, Math.PI * 2); g.fill();
      if (other === r) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke(); }
    }
    // Avisos
    if (r.flashTimer > 0 && r.flash) {
      g.fillStyle = '#fbbf24'; g.textAlign = 'center';
      g.font = `900 ${v.h * 0.07}px system-ui`;
      g.fillText(r.flash, v.x + v.w / 2, vy + v.h * 0.3);
      g.textAlign = 'left';
    }
    if (r.spinTimer > 0) {
      g.font = `${v.h * 0.08}px system-ui`; g.textAlign = 'center';
      g.fillText('💫', v.x + v.w / 2, vy + v.h * 0.44);
      g.textAlign = 'left';
    }
    if (r.finishedAt) {
      g.fillStyle = 'rgba(11,18,38,.55)';
      g.fillRect(v.x, vy, v.w, v.h);
      g.fillStyle = '#fbbf24'; g.textAlign = 'center';
      g.font = `900 ${v.h * 0.09}px system-ui`;
      g.fillText('🏁 CHEGOU!', v.x + v.w / 2, vy + v.h * 0.46);
      g.textAlign = 'left';
    }
  });

  if (humans.length === 3) {
    const v = views[3];
    const vy = h - v.y - v.h;
    g.fillStyle = 'rgba(11,18,38,.88)';
    g.fillRect(v.x, vy, v.w, v.h);
    g.fillStyle = '#fbbf24';
    g.font = `900 ${v.h * 0.07}px system-ui`;
    g.fillText('Classificação', v.x + 28, vy + v.h * 0.14);
    standings().forEach((row, i) => {
      g.fillStyle = row.human ? '#fff' : '#cbd5e1';
      g.font = `800 ${v.h * 0.055}px system-ui`;
      g.fillText(`${row.place}º  ${row.name}`, v.x + 28, vy + v.h * (0.26 + i * 0.085));
    });
  }

  if (countdown > 0) {
    g.fillStyle = 'rgba(11,18,38,.4)';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff'; g.textAlign = 'center';
    g.font = `900 ${Math.min(w, h) * 0.24}px system-ui`;
    g.fillText(String(Math.ceil(countdown)), w / 2, h * 0.52);
    g.font = `800 ${Math.min(w, h) * 0.045}px system-ui`;
    g.fillText('Preparem os polegares…', w / 2, h * 0.62);
    g.textAlign = 'left';
  }
}

function frame(now) {
  if (!running) return;
  const dt = Math.min(0.05, (now - lastFrame) / 1000 || 0.016);
  lastFrame = now;
  update(dt);

  const canvas = renderer.domElement;
  const w = canvas.clientWidth; const h = canvas.clientHeight;
  if (canvas.width !== w || canvas.height !== h) renderer.setSize(w, h, false);
  const humans = racers.filter((r) => r.human);
  const views = viewports(w, h, humans.length);
  renderer.setScissorTest(true);
  humans.forEach((r, i) => {
    const v = views[i];
    const cam = r.camera;
    cam.aspect = v.w / v.h;
    cam.fov += (((r.turboOn && r.speed > MAX_SPEED * 0.85) ? 74 : 62) - cam.fov) * Math.min(1, dt * 5);
    cam.updateProjectionMatrix();
    const back = r.worldPos.clone().addScaledVector(r.tangent, -13.5);
    back.y = 7.2;
    cam.position.lerp(back, Math.min(1, dt * 4.2));
    const look = r.worldPos.clone().addScaledVector(r.tangent, 16);
    look.y = 1.6;
    cam.lookAt(look);
    renderer.setViewport(v.x, v.y, v.w, v.h);
    renderer.setScissor(v.x, v.y, v.w, v.h);
    renderer.render(scene, cam);
  });
  if (humans.length === 3) {
    const v = views[3];
    renderer.setViewport(v.x, v.y, v.w, v.h);
    renderer.setScissor(v.x, v.y, v.w, v.h);
    renderer.setClearColor(0x0b1226);
    renderer.clear();
  }
  renderer.setScissorTest(false);
  drawHud(w, h, humans, views);
  requestAnimationFrame(frame);
}

window.KartRace = {
  start(players, finishCallback, options = {}) {
    const canvas = document.querySelector('#kartCanvas');
    if (!renderer) {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
    }
    hud = document.querySelector('#kartHud');
    hudCtx = hud.getContext('2d');
    buildScene();
    hazards = []; shells = [];
    racers = makeRacers(players);
    if (options.demo) {
      racers.forEach((r, i) => {
        r.progress = 240 - i * 13;
        r.speed = MAX_SPEED * 0.94;
        r.lateral = [-3, 3.2, -5, 1.5, 5, -1.5, 4, -4][i] || 0;
        r.item = i === 0 ? 'cogumelo' : i === 1 ? 'estrela' : null;
        r.coins = i === 0 ? 7 : 3;
        r.turboOn = i === 0;
        placeRacer(r, 0);
        if (r.camera) {
          r.camera.position.copy(r.worldPos).addScaledVector(r.tangent, -13.5);
          r.camera.position.y = 7.2;
        }
      });
    } else {
      racers.forEach((r) => {
        placeRacer(r, 0);
        if (r.camera) {
          r.camera.position.copy(r.worldPos).addScaledVector(r.tangent, -13.5);
          r.camera.position.y = 7.2;
        }
      });
    }
    inputs = {};
    raceTime = 0;
    finished = false;
    countdown = options.skipCountdown ? 0 : 3;
    onFinish = finishCallback;
    running = true;
    lastFrame = performance.now();
    requestAnimationFrame(frame);
  },
  stop() { running = false; },
  isRunning() { return running; },
  setInput(playerId, input) { inputs[playerId] = input; },
  standings,
};
