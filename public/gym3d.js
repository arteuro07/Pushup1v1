// Salle de sport en 3D : textures dessinées par le code, aucun fichier à télécharger.
export function buildGym(THREE, renderer) {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x14110f);
  scene.fog = new THREE.Fog(0x14110f, 11, 22);
  const camera = new THREE.PerspectiveCamera(58, 1, 0.1, 60);

  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const texture = (w, h, draw, rx = 1, ry = 1) => {
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    draw(canvas.getContext("2d"), w, h);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(rx, ry);
    map.anisotropy = 4;
    return map;
  };
  const speckle = (g, w, h, count, colors, size = 2) => {
    for (let i = 0; i < count; i++) { g.fillStyle = colors[i % colors.length]; g.fillRect(random() * w, random() * h, random() * size + 0.5, random() * size + 0.5); }
  };

  const rubber = texture(512, 512, (g, w, h) => {
    g.fillStyle = "#2b2c2f"; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 5200, ["#3b3c40", "#1d1e20", "#55565b", "#232427", "#6d6a62"]);
    g.strokeStyle = "#121314"; g.lineWidth = 3; g.strokeRect(0, 0, w, h);
  }, 14, 12);
  const brick = texture(512, 512, (g, w, h) => {
    g.fillStyle = "#6f655c"; g.fillRect(0, 0, w, h);
    for (let row = 0; row < 16; row++) for (let col = -1; col < 8; col++) {
      const x = col * 64 + (row % 2) * 32, shade = random() * 18 - 9;
      g.fillStyle = `hsl(${13 + random() * 8} ${38 + random() * 12}% ${29 + shade * 0.7}%)`;
      g.fillRect(x + 2, row * 32 + 2, 60, 28);
    }
    speckle(g, w, h, 3500, ["#00000040", "#ffffff18", "#2a140c55"], 3);
  }, 4.5, 2);
  const concrete = texture(512, 512, (g, w, h) => {
    g.fillStyle = "#77746e"; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 6000, ["#65625d", "#86837c", "#59564f", "#929089"], 3);
  }, 4, 2);
  const wood = texture(512, 512, (g, w, h) => {
    for (let i = 0; i < 10; i++) {
      g.fillStyle = `hsl(${28 + random() * 6} 48% ${38 + random() * 12}%)`; g.fillRect(i * 52, 0, 52, h);
      g.strokeStyle = "#4a2a1270"; g.lineWidth = 1;
      for (let k = 0; k < 9; k++) { const x = i * 52 + random() * 52; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + random() * 14 - 7, h / 3, x + random() * 14 - 7, h * 0.66, x + random() * 8 - 4, h); g.stroke(); }
      g.fillStyle = "#2c180a"; g.fillRect(i * 52, 0, 2, h);
    }
  });
  const sky = texture(128, 256, (g, w, h) => {
    const shade = g.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, "#9cc7ee"); shade.addColorStop(0.65, "#e8eef0"); shade.addColorStop(1, "#f6dfba");
    g.fillStyle = shade; g.fillRect(0, 0, w, h);
    g.fillStyle = "#6f746f"; for (let x = 0; x < w; x += 16) { const top = h * (0.74 + random() * 0.16); g.fillRect(x, top, 15, h - top); }
  });

  const standard = (options) => new THREE.MeshStandardMaterial(options);
  const M = {
    floor: standard({ map: rubber, roughness: 0.93 }),
    wood: standard({ map: wood, roughness: 0.55 }),
    brick: standard({ map: brick, roughness: 0.95 }),
    concrete: standard({ map: concrete, roughness: 0.95 }),
    ceiling: standard({ color: 0x1b1917, roughness: 1 }),
    steel: standard({ color: 0x24262a, metalness: 0.85, roughness: 0.42 }),
    chrome: standard({ color: 0xd5d8dd, metalness: 1, roughness: 0.22 }),
    red: standard({ color: 0xa3201c, metalness: 0.5, roughness: 0.4 }),
    rubber: standard({ color: 0x121315, roughness: 0.78 }),
    leather: standard({ color: 0x5e1714, roughness: 0.55 }),
    pad: standard({ color: 0x15161a, roughness: 0.5 }),
    plateRed: standard({ color: 0xb2261f, roughness: 0.55 }),
    plateBlue: standard({ color: 0x1f4f9e, roughness: 0.55 }),
    plateYellow: standard({ color: 0xd7a018, roughness: 0.55 }),
    plateGreen: standard({ color: 0x24753c, roughness: 0.55 }),
    frame: standard({ color: 0x15140f, metalness: 0.6, roughness: 0.5 }),
    glass: new THREE.MeshBasicMaterial({ map: sky, toneMapped: false, fog: false }),
    lamp: new THREE.MeshBasicMaterial({ color: 0xfff3d6, toneMapped: false })
  };

  // Reflets sur les métaux : une petite « pièce » lumineuse sert d'environnement
  const studio = new THREE.Scene();
  studio.add(new THREE.Mesh(new THREE.BoxGeometry(10, 6, 10), new THREE.MeshBasicMaterial({ color: 0x3a332c, side: THREE.BackSide })));
  for (const [x, y, z, w, h, color] of [[0, 2.9, 0, 3, 3, 0xfff2da], [-4.9, 0.6, 0, 3, 2, 0xbfd8ff], [4.9, 0.6, -1, 2, 1.5, 0xffd8a8], [0, 0.8, 4.9, 4, 1.5, 0x8a8078]]) {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
    panel.position.set(x, y, z);
    panel.lookAt(0, 0, 0);
    studio.add(panel);
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(studio, 0.04).texture;
  scene.environmentIntensity = 0.6;
  pmrem.dispose();

  // ---------- Construction ----------
  const parts = [];
  const add = (geometry, material, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    parts.push(mesh);
    return mesh;
  };
  const box = (w, h, d, material, x, y, z, ry = 0, rz = 0) => add(new THREE.BoxGeometry(w, h, d), material, x, y, z, 0, ry, rz);
  const tube = (radius, length, material, x, y, z, axis = "y", sides = 14) => add(new THREE.CylinderGeometry(radius, radius, length, sides), material, x, y, z, axis === "z" ? Math.PI / 2 : 0, 0, axis === "x" ? Math.PI / 2 : 0);
  const flat = (w, h, material, x, y, z, rx = 0, ry = 0) => add(new THREE.PlaneGeometry(w, h), material, x, y, z, rx, ry, 0);

  flat(18, 18, M.floor, 0, 0, 0, -Math.PI / 2);
  box(3.4, 0.05, 2.2, M.wood, 0.1, 0.025, -2.6);
  flat(16, 5.4, M.brick, 0, 2.7, -5.2);
  flat(14, 5.4, M.concrete, -5.6, 2.7, 0, 0, Math.PI / 2);
  flat(14, 5.4, M.concrete, 5.6, 2.7, 0, 0, -Math.PI / 2);
  flat(18, 18, M.ceiling, 0, 5, 0, Math.PI / 2);
  box(16, 0.18, 0.08, M.frame, 0, 0.09, -5.14);
  for (const z of [-4.2, -2.2, -0.2]) box(11.4, 0.16, 0.2, M.frame, 0, 4.55, z);

  // Grandes fenêtres d'atelier
  for (const x of [-3.9, -1.65, 1.65, 3.9]) {
    flat(1.3, 1.75, M.glass, x, 3.2, -5.17);
    for (const dx of [-0.68, -0.23, 0.23, 0.68]) box(0.055, 1.84, 0.08, M.frame, x + dx, 3.2, -5.13);
    for (const dy of [-0.9, -0.3, 0.3, 0.9]) box(1.42, 0.055, 0.08, M.frame, x, 3.2 + dy, -5.13);
    box(1.55, 0.09, 0.2, M.concrete, x, 2.23, -5.08);
  }

  // Haltères sur leur rack
  const dumbbell = (x, y, z, size) => {
    tube(0.022, 0.34, M.chrome, x, y, z, "z", 10);
    for (const side of [-1, 1]) { tube(size, 0.1, M.rubber, x, y, z + side * 0.14, "z", 6); tube(0.034, 0.02, M.chrome, x, y, z + side * 0.2, "z", 10); }
  };
  const rack = (x, z, count) => {
    const width = count * 0.27;
    for (const end of [-width / 2, width / 2]) { box(0.07, 0.98, 0.07, M.steel, x + end, 0.49, z - 0.16); box(0.07, 0.05, 0.55, M.steel, x + end, 0.03, z); }
    for (const [level, back] of [[0.48, 0.05], [0.88, -0.1]]) {
      for (const depth of [-0.11, 0.11]) box(width + 0.1, 0.04, 0.05, M.steel, x, level - 0.07, z + back + depth);
      for (let i = 0; i < count; i++) dumbbell(x - width / 2 + 0.14 + i * 0.268, level + 0.02, z + back, 0.07 + (i / count) * 0.04);
    }
  };
  rack(-0.75, -4.55, 9);
  rack(-4.1, -4.4, 6);

  // Disque de fonte ou « bumper »
  const plate = (x, y, z, radius, material, axis = "x") => {
    tube(radius, 0.055, material, x, y, z, axis, 28);
    tube(radius * 0.32, 0.064, M.chrome, x, y, z, axis, 20);
  };
  // Cage à squat et barre chargée
  const cage = (cx, cz) => {
    for (const dx of [-0.62, 0.62]) for (const dz of [-0.45, 0.45]) { box(0.075, 2.35, 0.075, M.red, cx + dx, 1.175, cz + dz); box(0.2, 0.03, 0.2, M.steel, cx + dx, 0.015, cz + dz); }
    for (const dz of [-0.45, 0.45]) box(1.32, 0.075, 0.075, M.red, cx, 2.33, cz + dz);
    for (const dx of [-0.62, 0.62]) { box(0.075, 0.075, 0.97, M.red, cx + dx, 2.33, cz); box(0.05, 0.05, 0.97, M.steel, cx + dx, 0.62, cz); }
    tube(0.017, 1.24, M.chrome, cx, 2.22, cz + 0.45, "x");
    tube(0.018, 2.05, M.chrome, cx, 1.42, cz + 0.52, "x");
    for (const side of [-1, 1]) {
      plate(cx + side * 0.76, 1.42, cz + 0.52, 0.225, M.plateRed);
      plate(cx + side * 0.825, 1.42, cz + 0.52, 0.225, M.plateBlue);
      plate(cx + side * 0.885, 1.42, cz + 0.52, 0.17, M.plateYellow);
    }
  };
  cage(1.82, -3.95);

  // Banc de musculation
  box(0.34, 0.1, 1.15, M.pad, -1.35, 0.47, -2.75, 0.5);
  box(0.09, 0.07, 1.0, M.steel, -1.35, 0.38, -2.75, 0.5);
  for (const end of [-0.42, 0.42]) {
    const x = -1.35 + Math.sin(0.5) * end, z = -2.75 + Math.cos(0.5) * end;
    box(0.07, 0.36, 0.07, M.steel, x, 0.2, z);
    box(0.46, 0.05, 0.08, M.steel, x, 0.025, z, 0.5);
  }

  // Kettlebells
  [[0.95, -1.75, 0.13, M.rubber], [1.28, -1.9, 0.15, M.plateRed], [1.65, -2.05, 0.175, M.rubber]].forEach(([x, z, r, material]) => {
    add(new THREE.SphereGeometry(r, 24, 16), material, x, r * 0.92, z);
    add(new THREE.TorusGeometry(r * 0.62, r * 0.17, 10, 24, Math.PI), M.steel, x, r * 1.68, z);
  });

  // Barre au sol et arbre à disques
  tube(0.016, 1.75, M.chrome, 0.15, 0.275, -2.55, "x");
  for (const side of [-1, 1]) plate(0.15 + side * 0.7, 0.275, -2.55, 0.225, side > 0 ? M.plateGreen : M.plateBlue);
  box(0.09, 1.1, 0.09, M.steel, 3.05, 0.55, -2.7);
  box(0.6, 0.06, 0.6, M.steel, 3.05, 0.03, -2.7);
  [[0.4, M.plateBlue, 0.21], [0.68, M.plateYellow, 0.17], [0.94, M.plateGreen, 0.13]].forEach(([y, material, r]) => plate(3.05, y, -2.6, r, material, "z"));

  // Plyo-box et médecine-balls
  box(0.7, 0.55, 0.55, M.wood, -2.85, 0.275, -3.3, 0.25);
  box(0.55, 0.4, 0.45, M.wood, -2.8, 0.75, -3.3, -0.1);
  [[3.3, -3.9, M.leather], [3.75, -3.7, M.rubber], [3.5, -3.3, M.plateBlue]].forEach(([x, z, material]) => add(new THREE.SphereGeometry(0.2, 22, 16), material, x, 0.2, z));
  cage(4.1, -2.4);

  // Suspensions
  const lamps = [[-1.7, -3.1], [1.7, -3.1], [0, -0.6], [-3.9, -1.2], [3.9, -1.2]];
  for (const [x, z] of lamps) {
    tube(0.008, 0.85, M.frame, x, 4.55, z, "y", 6);
    add(new THREE.CylinderGeometry(0.1, 0.3, 0.24, 24, 1, true), standard({ color: 0x14130f, metalness: 0.7, roughness: 0.4, side: THREE.DoubleSide }), x, 4.04, z);
    add(new THREE.CircleGeometry(0.25, 24), M.lamp, x, 3.93, z, Math.PI / 2);
  }

  // Fusion par matière : très peu d'appels d'affichage pour le téléphone
  const buckets = new Map();
  for (const mesh of parts) {
    mesh.updateMatrixWorld();
    const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    geometry.applyMatrix4(mesh.matrixWorld);
    if (!buckets.has(mesh.material)) buckets.set(mesh.material, []);
    buckets.get(mesh.material).push(geometry);
  }
  for (const [material, list] of buckets) {
    const merged = new THREE.BufferGeometry();
    for (const [name, size] of [["position", 3], ["normal", 3], ["uv", 2]]) {
      const data = new Float32Array(list.reduce((n, g) => n + g.attributes[name].array.length, 0));
      let at = 0;
      for (const g of list) { data.set(g.attributes[name].array, at); at += g.attributes[name].array.length; }
      merged.setAttribute(name, new THREE.BufferAttribute(data, size));
    }
    const mesh = new THREE.Mesh(merged, material);
    mesh.receiveShadow = true;
    mesh.castShadow = ![M.floor, M.brick, M.concrete, M.ceiling, M.glass, M.lamp].includes(material);
    scene.add(mesh);
  }

  // Enseigne peinte sur le mur
  const sign = texture(1024, 256, (g, w) => {
    g.textAlign = "center";
    g.font = "900 150px 'Chakra Petch', Impact, sans-serif";
    g.fillStyle = "#efe9dc"; g.fillText("PUSHUP 2.0", w / 2, 165);
    g.fillStyle = "#b9d93a"; g.fillRect(150, 195, w - 300, 14);
    g.globalCompositeOperation = "destination-out";
    speckle(g, w, 256, 2600, ["#000000aa"], 4);
  });
  const board = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.575), standard({ map: sign, transparent: true, roughness: 0.9 }));
  board.position.set(0, 1.9, -5.15);
  scene.add(board);

  // ---------- Lumières ----------
  scene.add(new THREE.HemisphereLight(0xfff0dc, 0x26201b, 0.75));
  const sun = new THREE.DirectionalLight(0xfff0d8, 1.7);
  sun.position.set(-2.5, 6, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 18 });
  scene.add(sun);
  const warm = [[-1.7, -3.1], [1.7, -3.1]].map(([x, z]) => {
    const light = new THREE.PointLight(0xffd9a0, 11, 8, 1.8);
    light.position.set(x, 3.75, z);
    scene.add(light);
    return light;
  });
  const accent = new THREE.PointLight(0xffffff, 0, 10, 1.6);
  accent.position.set(0, 2.4, -1.2);
  scene.add(accent);

  // Sac de frappe qui se balance (lui seul bouge, il ne projette pas d'ombre)
  const bag = new THREE.Group();
  const hang = (geometry, material, y) => { const mesh = new THREE.Mesh(geometry, material); mesh.position.y = y; bag.add(mesh); };
  hang(new THREE.CylinderGeometry(0.012, 0.012, 2.9, 6), M.chrome, -1.45);
  hang(new THREE.CapsuleGeometry(0.24, 0.82, 8, 24), M.leather, -3.5);
  hang(new THREE.CylinderGeometry(0.246, 0.246, 0.12, 24), M.pad, -3.27);
  bag.position.set(-1.95, 5, -2.35);
  scene.add(bag);

  // Horloge avec trotteuse
  const clock = new THREE.Group();
  clock.add(new THREE.Mesh(new THREE.CircleGeometry(0.3, 36), standard({ color: 0xe9e6dc, roughness: 0.6 })), new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.028, 10, 40), M.frame));
  const needle = (length, width, color) => {
    const pivot = new THREE.Group(), hand = new THREE.Mesh(new THREE.BoxGeometry(width, length, 0.008), standard({ color }));
    hand.position.set(0, length * 0.4, 0.015);
    pivot.add(hand); clock.add(pivot);
    return pivot;
  };
  needle(0.17, 0.024, 0x16140f).rotation.z = 0.9;
  needle(0.23, 0.016, 0x16140f).rotation.z = -1.1;
  const second = needle(0.25, 0.007, 0xb2261f);
  clock.position.set(0, 3.2, -5.14);
  scene.add(clock);

  // Rayons de lumière et poussière
  const shaft = texture(64, 256, (g, w, h) => {
    const down = g.createLinearGradient(0, 0, 0, h);
    down.addColorStop(0, "rgba(255,236,200,.55)"); down.addColorStop(1, "rgba(255,236,200,0)");
    for (let x = 0; x < w; x++) { g.globalAlpha = Math.sin((x / w) * Math.PI) ** 2; g.fillStyle = down; g.fillRect(x, 0, 1, h); }
  });
  const shafts = [-1.65, 1.65].map((x) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 4.2), new THREE.MeshBasicMaterial({ map: shaft, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    mesh.position.set(x * 0.8, 2.1, -4.1);
    mesh.rotation.set(-0.55, 0, x < 0 ? 0.16 : -0.16);
    scene.add(mesh);
    return mesh;
  });
  const MOTES = 190, motes = new Float32Array(MOTES * 3);
  for (let i = 0; i < MOTES; i++) motes.set([(random() - 0.5) * 7, random() * 3.8, -random() * 5 + 0.5], i * 3);
  const dustGeometry = new THREE.BufferGeometry();
  dustGeometry.setAttribute("position", new THREE.BufferAttribute(motes, 3));
  scene.add(new THREE.Points(dustGeometry, new THREE.PointsMaterial({ color: 0xffe6bd, size: 0.018, transparent: true, opacity: 0.55, depthWrite: false })));

  // Confettis de victoire
  const CONFETTI = 360;
  const confetti = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.055, 0.095), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), CONFETTI);
  const pieces = Array.from({ length: CONFETTI }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), spin: new THREE.Euler(), life: 0 }));
  const dummy = new THREE.Object3D(), tint = new THREE.Color();
  dummy.scale.setScalar(0); dummy.updateMatrix();
  for (let i = 0; i < CONFETTI; i++) { confetti.setMatrixAt(i, dummy.matrix); confetti.setColorAt(i, tint.set([0xc8ff38, 0x39d9ff, 0xffc933, 0xff4d6d, 0xffffff][i % 5])); }
  confetti.frustumCulled = false;
  confetti.visible = false;
  scene.add(confetti);
  let cursor = 0, falling = 0;
  function burst(count) {
    for (let n = 0; n < count; n++) {
      const piece = pieces[cursor++ % CONFETTI], side = n % 2 ? 1 : -1;
      piece.p.set(side * (0.9 + random() * 0.8), 0.7 + random() * 0.5, 0.4 + random() * 1.4);
      piece.v.set(-side * random() * 1.8, 2 + random() * 3.2, (random() - 0.5) * 1.6);
      piece.spin.set(random() * 6, random() * 6, random() * 6);
      piece.life = 3.5 + random() * 2.5;
    }
    falling = 6;
    confetti.visible = true;
  }

  let energy = 0;
  function shock(color) { accent.color.set(color); energy = 1; }

  let pointer = 0;
  addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") pointer = e.clientX / innerWidth - 0.5; }, { passive: true });
  renderer.shadowMap.needsUpdate = true;

  function update(t, dt, state) {
    energy = Math.max(0, energy - dt * 2.2);
    const alarm = state.final ? 0.5 + 0.5 * Math.sin(t * 7) : 0;
    if (state.final) { accent.color.set(0xff2a2a); accent.intensity = 8 + alarm * 24; }
    else accent.intensity = energy * 22;
    warm.forEach((light, i) => { light.intensity = (state.final ? 5 : 11) + Math.sin(t * 2.3 + i * 2) * 0.35 + energy * 4; });
    renderer.toneMappingExposure = 1.05 + energy * 0.12;
    bag.rotation.z = Math.sin(t * 1.25) * 0.035 + energy * 0.03;
    second.rotation.z = -Math.floor(t) * (Math.PI / 30);
    shafts.forEach((mesh, i) => { mesh.material.opacity = 0.26 + Math.sin(t * 0.5 + i * 2.4) * 0.07; });
    for (let i = 0; i < MOTES; i++) {
      motes[i * 3] += Math.sin(t * 0.4 + i) * dt * 0.025;
      motes[i * 3 + 1] += dt * (0.015 + (i % 4) * 0.012);
      if (motes[i * 3 + 1] > 3.9) motes[i * 3 + 1] = 0.05;
    }
    dustGeometry.attributes.position.needsUpdate = true;
    if (falling > 0) {
      falling -= dt;
      pieces.forEach((piece, i) => {
        if (piece.life > 0) {
          piece.life -= dt;
          piece.v.y -= 3 * dt;
          piece.v.multiplyScalar(1 - 1.1 * dt);
          piece.p.addScaledVector(piece.v, dt);
          piece.spin.x += dt * 6; piece.spin.y += dt * 4;
        }
        dummy.position.copy(piece.p); dummy.rotation.copy(piece.spin); dummy.scale.setScalar(piece.life > 0 ? 1 : 0); dummy.updateMatrix();
        confetti.setMatrixAt(i, dummy.matrix);
      });
      confetti.instanceMatrix.needsUpdate = true;
      if (falling <= 0) confetti.visible = false;
    }
    // Caméra à hauteur d'homme, qui respire ; elle avance pendant la recherche d'adversaire
    const walk = state.searching ? (1 - Math.cos(t * 0.8)) * 0.55 : 0;
    camera.position.set(Math.sin(t * 0.16) * 0.38 + pointer * 0.5, 1.68 + Math.sin(t * 0.27) * 0.05, 4.9 - walk - energy * 0.06);
    camera.lookAt(0, 1.5, -3);
  }

  return { scene, camera, update, shock, burst };
}
