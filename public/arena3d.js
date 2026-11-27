// Décor « salle de sport » et animations. Totalement séparé du jeu : si la 3D échoue, le duel continue normalement.
import { loadAthlete, addLights, gymMat } from "./athlete3d.js";
import { buildGym } from "./gym3d.js";

const LIME = 0xc8ff38, CYAN = 0x39d9ff, PINK = 0xff4d6d;
const $ = (s) => document.querySelector(s);
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const live = { running: false, final: false, searching: false };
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
addEventListener("arena:count", (e) => { bigText(String(e.detail.n)); arena?.shock(CYAN, 0); });
addEventListener("arena:time", (e) => {
  if (!live.running) { live.running = true; bigText("GO !"); arena?.shock(LIME, 0); arena?.burst(60); }
  const final = e.detail.left <= 10000;
  if (final !== live.final) { live.final = final; document.body.classList.toggle("final-seconds", final); }
});
addEventListener("arena:result", (e) => {
  live.running = live.final = false;
  document.body.classList.remove("final-seconds");
  $("#countdown")?.remove();
  if (e.detail.outcome === "win") { arena?.burst(420); arena?.trophy($("#result-overlay .result-icon")); }
});

const search = $("#search-arena");
if (search) new MutationObserver(() => { live.searching = search.classList.contains("is-searching"); }).observe(search, { attributes: true, attributeFilter: ["class"] });

// ---------- Scènes 3D ----------
function renderer3(THREE, canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.25));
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
  const gym = buildGym(THREE, renderer);
  const shade = document.createElement("div");
  shade.id = "arena-shade";
  document.body.prepend(canvas, shade);
  let athlete = null, width = 0, height = 0;
  const draw = (t) => {
    if (athlete) { athlete.pump(t); renderer.shadowMap.needsUpdate = true; }
    renderer.render(gym.scene, gym.camera);
  };
  const resize = () => {
    // Taille du cadre CSS : elle ne change pas quand la barre d'adresse du téléphone se replie
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    if (w === width && h === height) return;
    width = w; height = h;
    renderer.setSize(w, h, false);
    gym.camera.aspect = w / h;
    gym.camera.updateProjectionMatrix();
    athlete?.place(w, h);
    if (calm) { gym.update(0, 0, live); draw(0); }
  };
  addEventListener("resize", resize);
  resize();
  runLoop(() => (live.running ? 24 : 30), (t, dt) => { gym.update(t, dt, live); draw(t); });
  const addAthlete = async (spot) => {
    const loaded = await floorAthlete(THREE, spot);
    gym.scene.add(loaded.stage);
    document.body.classList.add("has-athlete");
    athlete = loaded;
    const place = () => { loaded.place(width, height); if (calm) { gym.update(0, 0, live); draw(0); } };
    place();
    document.fonts?.ready.then(place);
    addEventListener("load", place);
  };
  return { shock: gym.shock, burst: gym.burst, addAthlete };
}

// Athlète de l'accueil : posé sur le sol de la salle, il ne suit pas le défilement de la page
async function floorAthlete(THREE, spot) {
  const model = await loadAthlete(THREE, 0x9cc21f), stage = new THREE.Group();
  stage.add(gymMat(THREE), model.group);
  stage.rotation.y = -0.42;
  // Éclairage au-dessus de son tapis
  const lamp = new THREE.PointLight(0xffe6c4, 7, 4.5, 1.6);
  lamp.position.set(-0.5, 1.9, 1.1);
  stage.add(lamp);
  const view = new THREE.PerspectiveCamera(58, 1, 0.1, 60), ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const point = new THREE.Vector3();
  // L'emplacement est calculé une fois, d'après l'espace libre de la page en haut de l'écran
  function place(w, h) {
    const box = spot.getBoundingClientRect(), bottom = box.bottom + scrollY;
    view.aspect = w / h;
    view.position.set(0, 1.68, 4.9);
    view.lookAt(0, 1.5, -3);
    view.updateProjectionMatrix();
    view.updateMatrixWorld();
    const y = Math.max(0.66, Math.min((bottom - 10) / h, (innerHeight - 135) / h, 0.84));
    ray.setFromCamera(new THREE.Vector2(((box.left + box.width / 2) / w) * 2 - 1, 1 - y * 2), view);
    if (!ray.ray.intersectPlane(ground, point)) return;
    const depth = 4.9 - point.z, pixelsPerMetre = h / (2 * depth * Math.tan((29 * Math.PI) / 180));
    const size = Math.max(0.55, Math.min(0.92, (0.9 * box.width) / (2.75 * pixelsPerMetre)));
    stage.scale.setScalar(size);
    stage.position.set(point.x, 0.063 * size, point.z);
  }
  return { stage, place, pump: (t) => model.setDepth((1 - Math.cos(t * 2.3)) / 2) };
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
  addLights(THREE, scene);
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
    const spot = $(".hero-stage");
    if (spot) scene.addAthlete(spot).catch((error) => { console.warn(error); spot.remove(); });
  } catch (error) {
    console.warn("Décor 3D indisponible :", error);
    $(".hero-stage")?.remove();
  }
})();
