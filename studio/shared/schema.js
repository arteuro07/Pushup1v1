// Format d'une vidéo, commun au studio (téléphone), à Remotion et au rendu sur GitHub.
export const FPS = 30, WIDTH = 1080, HEIGHT = 1920;

export const THEMES = {
  neon: { label: "Néon sombre", bg: "#070b14", bg2: "#12233f", panel: "#101a30", ink: "#f4f7fb", soft: "#a9b8d3", accent: "#c8ff38", accent2: "#39d9ff", danger: "#ff4d6d", onAccent: "#0b1220" },
  cream: { label: "Crème et orange", bg: "#f6efe2", bg2: "#ffe3bd", panel: "#fffaf0", ink: "#1d1a16", soft: "#6d6255", accent: "#e8590c", accent2: "#0b7285", danger: "#c92a2a", onAccent: "#ffffff" },
  board: { label: "Tableau (style Manim)", bg: "#0c0f14", bg2: "#14202b", panel: "#151c26", ink: "#ece6e2", soft: "#9aa8b5", accent: "#58c4dd", accent2: "#f7d96f", danger: "#fc6255", onAccent: "#08121a" },
  combat: { label: "Rouge combat", bg: "#140607", bg2: "#3d0d10", panel: "#240c0f", ink: "#fff4ec", soft: "#d8a9a0", accent: "#ffb000", accent2: "#ff4d4d", danger: "#ff4d4d", onAccent: "#1c0a00" }
};

export const VOICES = { siwis: "Voix française (femme)", none: "Sans voix off" };

const f = (k, label, type = "text", extra = {}) => ({ k, label, type, ...extra });
const LINES = (help) => ({ help, rows: 5 });

export const TYPES = {
  hook: { label: "Accroche", icon: "🎯", fields: [f("kicker", "Petit titre"), f("title", "Grand titre", "area", { help: "*mot* = mot en couleur" }), f("sub", "Sous-titre")],
    defaults: { kicker: "FREE FIRE", title: "3 *ERREURS* QUI TE FONT PERDRE", sub: "La 3e, presque tout le monde la fait" } },
  list: { label: "Liste", icon: "📋", fields: [f("title", "Titre"), f("items", "Points", "area", LINES("Un point par ligne, 5 au maximum"))],
    defaults: { title: "LES *BONS* RÉFLEXES", items: "Cherche une couverture\nÉcoute les pas\nSurveille la zone" } },
  versus: { label: "Comparaison", icon: "⚔️", fields: [f("title", "Titre"), f("left", "Côté gauche"), f("right", "Côté droit"), f("rows", "Critères", "area", LINES("Critère | note gauche | note droite (4 lignes au maximum)")), f("verdict", "Verdict")],
    defaults: { title: "EXEMPLE : *A* contre B", left: "ARME A", right: "ARME B", rows: "Dégâts | 8 | 6\nCadence | 4 | 9\nPortée | 7 | 5", verdict: "Mets tes propres notes" } },
  stat: { label: "Grand chiffre", icon: "🔢", fields: [f("title", "Titre"), f("value", "Chiffre", "number"), f("max", "Cercle plein à", "number"), f("suffix", "Unité"), f("caption", "Explication", "area")],
    defaults: { title: "EXEMPLE", value: 75, max: 100, suffix: "%", caption: "Remplace par un chiffre que tu as vérifié" } },
  bars: { label: "Graphique", icon: "📊", fields: [f("title", "Titre"), f("rows", "Barres", "area", LINES("Nom | valeur (6 lignes au maximum)")), f("note", "Note")],
    defaults: { title: "EXEMPLE DE *CLASSEMENT*", rows: "Choix A | 90\nChoix B | 70\nChoix C | 45", note: "Valeurs d'exemple" } },
  flow: { label: "Étapes", icon: "🔗", fields: [f("title", "Titre"), f("steps", "Étapes", "area", LINES("Une étape par ligne, 5 au maximum"))],
    defaults: { title: "LE *PLAN* GAGNANT", steps: "Atterris à l'écart\nÉquipe-toi vite\nRejoins la zone tôt\nJoue la couverture" } },
  zones: { label: "Distances", icon: "🎯", fields: [f("title", "Titre"), f("rings", "Cercles", "area", LINES("Du plus proche au plus loin : Distance | conseil (3 lignes)"))],
    defaults: { title: "QUELLE *ARME* ?", rings: "PRÈS | Fusil à pompe\nMOYEN | Fusil d'assaut\nLOIN | Sniper" } },
  tactic: { label: "Schéma tactique", icon: "🗺️", fields: [f("title", "Titre"), f("preset", "Mouvement", "select", { options: { cover: "Se mettre à couvert", flank: "Contourner l'ennemi", zone: "Rejoindre la zone" } }), f("captions", "Explications", "area", LINES("3 phrases, une par ligne"))],
    defaults: { title: "JOUE LA *COUVERTURE*", preset: "cover", captions: "Tu es à découvert\nCours derrière le mur\nTire quand il recharge" } },
  outro: { label: "Fin", icon: "🏁", fields: [f("title", "Titre", "area"), f("action", "Bouton"), f("sub", "Petite phrase")],
    defaults: { title: "TU FAIS *LAQUELLE* ?", action: "SAUVEGARDE LA VIDÉO", sub: "Réponds en commentaire" } }
};

export const lines = (text, max = 6) => String(text ?? "").split("\n").map((l) => l.trim()).filter(Boolean).slice(0, max);
export const cells = (text, max) => lines(text, max).map((l) => l.split("|").map((c) => c.trim()));
export const number = (value, fallback = 0) => { const n = Number(String(value ?? "").replace(",", ".")); return Number.isFinite(n) ? n : fallback; };

export const makeScene = (type, values = {}) => ({ type, duration: 5, narration: "", ...TYPES[type].defaults, ...values });

// Remet un projet au bon format (sauvegarde, import, ou demande de rendu)
export function normalize(job) {
  const scenes = (Array.isArray(job?.scenes) ? job.scenes : []).filter((s) => s && TYPES[s.type]).slice(0, 20).map((s) => {
    const scene = makeScene(s.type);
    for (const key of ["narration", ...TYPES[s.type].fields.map((x) => x.k)]) if (s[key] !== undefined) scene[key] = typeof s[key] === "number" ? s[key] : String(s[key]).slice(0, 600);
    scene.duration = Math.min(30, Math.max(2, number(s.duration, 5)));
    if (Number.isFinite(s.speech)) scene.speech = s.speech;
    return scene;
  });
  return {
    v: 1,
    title: String(job?.title || "Ma vidéo").slice(0, 80),
    theme: THEMES[job?.theme] ? job.theme : "neon",
    handle: String(job?.handle ?? "@ART_EURO").slice(0, 30),
    voice: VOICES[job?.voice] ? job.voice : "siwis",
    subtitles: job?.subtitles !== false,
    progress: job?.progress !== false,
    sfx: job?.sfx !== false,
    scenes: scenes.length ? scenes : [makeScene("hook")]
  };
}

export const sceneFrames = (scene) => Math.round(scene.duration * FPS);
export const totalFrames = (job) => job.scenes.reduce((sum, s) => sum + sceneFrames(s), 0);
export const totalSeconds = (job) => totalFrames(job) / FPS;

// Nombre d'éléments qui apparaissent un par un, et leur instant (en secondes) dans la scène
export function itemCount(scene) {
  if (scene.type === "list") return lines(scene.items, 5).length;
  if (scene.type === "versus") return lines(scene.rows, 4).length;
  if (scene.type === "bars") return lines(scene.rows, 6).length;
  if (scene.type === "flow") return lines(scene.steps, 5).length;
  if (scene.type === "zones") return lines(scene.rings, 3).length;
  if (scene.type === "tactic") return lines(scene.captions, 3).length;
  return 0;
}
export const itemTime = (scene, index) => 0.55 + (index * Math.max(0.5, scene.duration - 1.6)) / Math.max(1, itemCount(scene));

// Durée conseillée d'après la phrase dite (environ 2,6 mots par seconde)
export function suggestedDuration(scene) {
  const words = String(scene.narration || "").trim().split(/\s+/).filter(Boolean).length;
  return Math.min(30, Math.max(3.5, Math.round((words / 2.6 + 1) * 2) / 2, 1.8 + itemCount(scene) * 1.2));
}
