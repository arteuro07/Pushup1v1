// Habillage « Néon Arena ». Totalement séparé du jeu : si la 3D échoue, le duel continue normalement.
import { createAthlete, addLights, neonFloor } from "./athlete3d.js";

const LIME = 0xc8ff38, CYAN = 0x39d9ff, PINK = 0xff4d6d;
const $ = (s) => document.querySelector(s);
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const live = { running: false, final: false, searching: false, frozen: false };
const onDuel = location.pathname.startsWith("/duel");
let arena = null;

const restart = (node, cls) => { node.classList.remove(cls); void node.offsetWidth; node.classList.add(cls); };

// ---------- Scores, barre de tir à la corde, compte à rebours ----------
const scores = [["#you-score", "you"], ["#opponent-score", "opp"]];
const last = { you: 0, opp: 0 };
for (const [selector, who] of scores) {
  const node = $(selector);
  if (!node) continue;
  new MutationObserver(() => {
    const value = Number(node.textContent) || 0;
    if (value === last[who]) return;
    const gained = value > last[who];
    last[who] = value;
    const total = last.you + last.opp;
    const bar = $("#tug-you");
    if (bar) bar.style.width = (total ? Math.min(92, Math.max(8, last.you / total * 100)) : 50) + "%";
    if (gained) { restart(node, "bump"); arena?.shock(who === "you" ? LIME : CYAN, who === "you" ? -1.6 : 1.6); }
  }).observe(node, { childList: true, characterData: true, subtree: true });
}

let shown = null;
function bigText(text) {
  if (shown === text) return;
  shown = text;
  let node = $("#countdown");
  if (!node) { node = document.createElement("div"); node.id = "countdown"; node.setAttribute("aria-hidden", "true"); document.body.append(node); }
  node.textContent = text;
  restart(node, "show");
}
// Pendant le match, le décor 3D est figé : toute la puissance va à la détection.
addEventListener("arena:count", (e) => { live.frozen = true; bigText(String(e.detail.n)); arena?.shock(CYAN, 0); });
addEventListener("arena:time", (e) => {
  live.frozen = true;
  if (!live.running) { live.running = true; bigText("GO !"); }
  const final = e.detail.left <= 10000;
  if (final !== live.final) { live.final = final; document.body.classList.toggle("final-seconds", final); }
});
addEventListener("arena:result", (e) => {
  live.running = live.final = live.frozen = false;
  document.body.classList.remove("final-seconds");
  $("#countdown")?.remove();
  if (e.detail.outcome === "win") { arena?.burst(420); arena?.trophy($("#result-overlay .result-icon")); }
});

const search = $("#search-arena");
if (search) new MutationObserver(() => { live.searching = search.classList.contains("is-searching"); }).observe(search, { attributes: true, attributeFilter: ["class"] });

// ---------- Scènes 3D ----------
function renderer3(THREE, canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: !onDuel, powerPreference: "low-power" });
  renderer.setPixelRatio(onDuel ? 1 : Math.min(devicePixelRatio || 1, 1.25));
  return renderer;
}

// Boucle limitée en images par seconde pour laisser la puissance à la détection des pompes.
function runLoop(fps, draw) {
  let previous = 0;
  const frame = (now) => {
    const id = requestAnimationFrame(frame);
    const gap = 1000 / fps();
    if (document.hidden || now - previous < gap - 3) return;
    const dt = Math.min(0.1, previous ? (now - previous) / 1000 : 0.033);
    previous = now;
    if (draw(now / 1000, dt) === false) cancelAnimationFrame(id);
  };
  if (calm) draw(0, 0); else requestAnimationFrame(frame);
}

function background(THREE) {
  const canvas = document.createElement("canvas");
  canvas.id = "arena-bg";
  canvas.setAttribute("aria-hidden", "true");
  const renderer = renderer3(THREE, canvas);
  document.body.prepend(canvas);
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x070b14, 0.055);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 80);

  const grids = [[-1.6, LIME, 0.3], [8.5, CYAN, 0.12]].map(([y, color, opacity]) => {
    const grid = new THREE.GridHelper(80, 50, color, color);
    grid.material.transparent = true;
    grid.material.opacity = opacity;
    grid.position.y = y;
    scene.add(grid);
    return grid;
  });

  const hexes = [0, 1, 2, 3, 4].map((i) => {
    const mesh = new THREE.Mesh(new THREE.RingGeometry(3.2 + i * 1.15, 3.24 + i * 1.15, 6), new THREE.MeshBasicMaterial({ color: i % 2 ? CYAN : LIME, transparent: true, opacity: 0.5 - i * 0.07, side: THREE.DoubleSide, depthWrite: false }));
    mesh.position.set(0, 2, -14 - i * 1.4);
    scene.add(mesh);
    return mesh;
  });

  const beams = [-1, 1].map((side) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 22), new THREE.MeshBasicMaterial({ color: side < 0 ? LIME : CYAN, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
    mesh.position.set(side * 5.2, 2, -7);
    scene.add(mesh);
    return mesh;
  });

  const cloud = (count, size, opacity) => {
    const positions = new Float32Array(count * 3), colors = new Float32Array(count * 3);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const points = new THREE.Points(geometry, new THREE.PointsMaterial({ size, vertexColors: true, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
    points.frustumCulled = false;
    scene.add(points);
    return { positions, colors, geometry };
  };
  const tint = new THREE.Color();
  const paint = (target, i, color) => { tint.set(color); target.colors.set([tint.r, tint.g, tint.b], i * 3); };
  const COUNT = 220, dust = cloud(COUNT, 0.07, 0.8);
  for (let i = 0; i < COUNT; i++) {
    dust.positions.set([(Math.random() - 0.5) * 18, Math.random() * 11 - 2, -Math.random() * 14 + 3], i * 3);
    paint(dust, i, i % 3 ? CYAN : LIME);
  }

  const SPARKS = 480, sparks = cloud(SPARKS, 0.14, 1), motion = Array.from({ length: SPARKS }, () => ({ v: [0, 0, 0], life: 0 }));
  sparks.positions.fill(999);
  let cursor = 0;
  function burst(count) {
    const palette = [LIME, CYAN, 0xffcc33, PINK, 0xffffff];
    for (let n = 0; n < count; n++) {
      const i = cursor++ % SPARKS, origin = n % 3, a = Math.random() * Math.PI * 2, z = Math.random() * 2 - 1, speed = 2 + Math.random() * 5, flat = Math.sqrt(1 - z * z);
      sparks.positions.set([(origin - 1) * 2.1, 1.4 + (origin === 1 ? 1.4 : 0), -3], i * 3);
      motion[i].v = [Math.cos(a) * flat * speed, Math.sin(a) * flat * speed, z * speed];
      motion[i].life = 1.6 + Math.random() * 1.4;
      paint(sparks, i, palette[(origin + (n % 2)) % palette.length]);
    }
    sparks.geometry.attributes.color.needsUpdate = true;
  }

  const waves = Array.from({ length: 6 }, () => {
    const mesh = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 48), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    mesh.rotation.x = -Math.PI / 2.3;
    scene.add(mesh);
    return { mesh, life: 0 };
  });
  let wave = 0, energy = 0;
  function shock(color, x) {
    const w = waves[wave++ % waves.length];
    w.life = 1;
    w.mesh.material.color.set(color);
    w.mesh.position.set(x, -0.9, -2);
    energy = 1;
  }

  let pointer = 0;
  addEventListener("pointermove", (e) => { pointer = e.clientX / innerWidth - 0.5; }, { passive: true });
  const resize = () => {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    for (const [i, beam] of beams.entries()) beam.position.x = (i ? 1 : -1) * Math.max(2.6, 5.4 * camera.aspect);
    if (calm) renderer.render(scene, camera);
  };
  addEventListener("resize", resize);
  resize();

  let travel = 0;
  runLoop(() => (onDuel ? 15 : 30), (t, dt) => {
    if (live.frozen) return;
    energy = Math.max(0, energy - dt * 1.8);
    const speed = live.final ? 5 : live.searching ? 7 : live.running ? 2.2 : 0.7;
    travel = (travel + dt * speed) % 1.6;
    grids[0].position.z = travel;
    grids[1].position.z = travel;
    hexes.forEach((hex, i) => {
      hex.rotation.z += dt * (i % 2 ? -1 : 1) * (live.searching ? 0.9 : 0.07 + i * 0.015);
      hex.scale.setScalar(1 + energy * 0.09 + Math.sin(t * (live.final ? 7 : 1.4) + i) * (live.final ? 0.045 : 0.015));
      hex.material.color.set(live.final && i % 2 === 0 ? PINK : i % 2 ? CYAN : LIME);
    });
    beams.forEach((beam, i) => { beam.material.opacity = 0.22 + energy * 0.4 + Math.sin(t * 2 + i * 3) * 0.08; });
    for (let i = 0; i < COUNT; i++) {
      const y = i * 3 + 1;
      dust.positions[y] += dt * (0.18 + (i % 5) * 0.07) * (live.final ? 4 : 1);
      if (dust.positions[y] > 9) dust.positions[y] = -2;
    }
    dust.geometry.attributes.position.needsUpdate = true;
    motion.forEach((m, i) => {
      if (m.life <= 0) return;
      m.life -= dt;
      m.v[1] -= 2.8 * dt;
      for (let k = 0; k < 3; k++) { m.v[k] *= 1 - 0.7 * dt; sparks.positions[i * 3 + k] += m.v[k] * dt; }
      if (m.life <= 0) sparks.positions.fill(999, i * 3, i * 3 + 3);
    });
    sparks.geometry.attributes.position.needsUpdate = true;
    for (const w of waves) {
      if (w.life > 0) { w.life -= dt * 1.3; w.mesh.scale.setScalar(0.3 + (1 - w.life) * 6); }
      w.mesh.material.opacity = Math.max(0, w.life) * 0.7;
    }
    camera.position.set(Math.sin(t * 0.17) * 0.5 + pointer * 0.8, 1.8 + Math.sin(t * 0.23) * 0.15, 7);
    camera.lookAt(0, 1.4, -5);
    renderer.render(scene, camera);
  });

  return { shock, burst };
}

// Athlète 3D sur l'accueil
function heroStage(THREE, canvas) {
  const renderer = renderer3(THREE, canvas);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, 0.1, 40);
  addLights(THREE, scene, CYAN);
  const athlete = createAthlete(THREE, LIME), floor = neonFloor(THREE, CYAN);
  scene.add(athlete.group, floor);
  let visible = true;
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }).observe(canvas);
  const resize = () => {
    const w = canvas.clientWidth || 300, h = canvas.clientHeight || 220;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (calm) renderer.render(scene, camera);
  };
  new ResizeObserver(resize).observe(canvas);
  resize();
  camera.position.set(0, 1.5, 5.6);
  camera.lookAt(0, 0.5, 0);
  runLoop(() => 30, (t) => {
    if (!visible) return;
    athlete.setDepth((1 - Math.cos(t * 2.4)) / 2);
    athlete.group.rotation.y = -0.45 + Math.sin(t * 0.35) * 0.5;
    floor.rotation.y = t * 0.2;
    floor.scale.setScalar(1 + Math.max(0, Math.cos(t * 2.4)) ** 8 * 0.06);
    renderer.render(scene, camera);
  });
}

// Trophée 3D sur l'écran de victoire
function trophy(THREE, slot) {
  if (!slot) return;
  const canvas = document.createElement("canvas");
  canvas.className = "trophy-3d";
  let renderer;
  try { renderer = renderer3(THREE, canvas); } catch { return; }
  slot.replaceChildren(canvas);
  renderer.setSize(150, 150, false);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, 0.1, 20), cup = new THREE.Group();
  addLights(THREE, scene, CYAN);
  const gold = new THREE.MeshStandardMaterial({ color: 0xffd34d, emissive: 0x7a5200, emissiveIntensity: 0.55, metalness: 0.65, roughness: 0.25, side: THREE.DoubleSide });
  const profile = [[0.001, -0.9], [0.5, -0.9], [0.5, -0.74], [0.16, -0.66], [0.11, -0.28], [0.22, -0.16], [0.5, 0.08], [0.64, 0.45], [0.68, 0.82]].map(([x, y]) => new THREE.Vector2(x, y));
  cup.add(new THREE.Mesh(new THREE.LatheGeometry(profile, 36), gold));
  for (const side of [-1, 1]) {
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.055, 10, 24, Math.PI * 1.25), gold);
    handle.position.set(side * 0.66, 0.43, 0);
    handle.rotation.z = side > 0 ? -Math.PI * 0.62 : Math.PI * 0.37;
    cup.add(handle);
  }
  const halo = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.018, 8, 64), new THREE.MeshBasicMaterial({ color: LIME }));
  scene.add(cup, halo);
  camera.position.set(0, 0.35, 4.4);
  camera.lookAt(0, 0, 0);
  runLoop(() => 30, (t) => {
    if (!canvas.isConnected) return false;
    cup.rotation.y = t * 1.8;
    cup.position.y = Math.sin(t * 3) * 0.06;
    halo.rotation.set(1.25 + Math.sin(t) * 0.2, t * 0.9, 0);
    renderer.render(scene, camera);
  });
}

(async () => {
  try {
    const THREE = await import("/vendor/three.module.js");
    const scene = background(THREE);
    arena = { ...scene, trophy: (slot) => trophy(THREE, slot) };
    const hero = $("#athlete-stage");
    if (hero) heroStage(THREE, hero);
  } catch (error) {
    console.warn("Décor 3D indisponible :", error);
    $(".hero-stage")?.remove();
  }
})();
