const dialog = document.querySelector("#duel-dialog");
const $ = (selector) => document.querySelector(selector);
const API = "";
let token = localStorage.getItem("pushup_token") || "";
let searchTimer = null;
let pollTimer = null;
let secondsLeft = 25;
let matchId = null;
let selectedOpponent = null;

// À la première visite, demander l'autorisation caméra du navigateur. Le flux de test est aussitôt arrêté ; dans l'arène, la caméra s'ouvrira automatiquement.
if (!localStorage.getItem("pushup_camera_permission_checked") && navigator.mediaDevices?.getUserMedia) {
  navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "user" } }, audio: false })
    .then((firstStream) => {
      firstStream.getTracks().forEach((track) => track.stop());
      localStorage.setItem("pushup_camera_permission_checked", "1");
    })
    .catch((error) => console.info("Autorisation caméra non accordée à la première visite :", error.name));
}

// reps : objectif de l'IA en 60 s ; ms : temps de réaction moyen au duel de réflexe
const aiOpponents = [
  { name: "NOVA-742", level: "DÉBUTANT", detail: "Rythme accessible", reps: 8, squats: 15, ms: 520 },
  { name: "IRON-WOLF", level: "INTERMÉDIAIRE", detail: "Rythme équilibré", reps: 15, squats: 24, ms: 430 },
  { name: "TITAN-X9", level: "DIFFICILE", detail: "Rythme intense", reps: 25, squats: 33, ms: 350 },
  { name: "SHADOW-51", level: "EXPERT", detail: "Défi avancé", reps: 35, squats: 42, ms: 290 }
];

const { duelUrl, ACTIVITIES } = window.pushupSocial;
let activity = "pushup";
try { activity = ACTIVITIES[localStorage.getItem("pushup_activity")] ? localStorage.getItem("pushup_activity") : "pushup"; } catch {}
function pickActivity(next) {
  activity = next;
  try { localStorage.setItem("pushup_activity", next); } catch {}
  for (const button of document.querySelectorAll("#activity-pick button")) button.setAttribute("aria-pressed", String(button.dataset.activity === next));
}
for (const button of document.querySelectorAll("#activity-pick button")) button.addEventListener("click", () => pickActivity(button.dataset.activity));
pickActivity(activity);

async function api(path, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  if (token) headers.Authorization = "Bearer " + token;
  const response = await fetch(API + path, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error || "Erreur serveur (" + response.status + ")."), { status: response.status });
  return data;
}

function stopTimers() {
  if (searchTimer) clearInterval(searchTimer);
  if (pollTimer) clearInterval(pollTimer);
  searchTimer = null;
  pollTimer = null;
}
function stopSearchVisuals() {
  $("#cancel-search").hidden = true;
  $("#search-arena").classList.remove("is-searching");
}
// L'inscription a son propre écran ; il ramène au duel une fois terminé
function goToSignup() { location.assign("/inscription.html?retour=duel"); }
function forgetSession() {
  token = "";
  localStorage.removeItem("pushup_token");
}
function resetMatch() {
  stopTimers();
  matchId = null;
  selectedOpponent = null;
  secondsLeft = 25;
  stopSearchVisuals();
  $("#match-status").textContent = "PRÊT";
  $("#match-title").innerHTML = "TROUVE TON <em>ADVERSAIRE</em>";
  $("#match-intro").textContent = "Cherche un joueur disponible ou choisis l’IA directement.";
  $("#search-arena").hidden = true;
  $("#opponent-card").hidden = true;
  $("#match-feedback").textContent = "";
  $("#match-actions").hidden = false;
  $("#activity-pick").hidden = false;
  $("#accept-actions").hidden = true;
  $("#accept-opponent").disabled = false;
  $("#find-human").hidden = false;
  $("#choose-ai").hidden = false;
  $("#choose-ai").textContent = "JOUER CONTRE L’IA";
  $("#search-progress").style.width = "0%";
  $("#search-clock").textContent = "00:25";
}
async function openMatch() {
  if (!token) { goToSignup(); return; }
  resetMatch();
  $("#match-content").hidden = false;
  dialog?.showModal();
  try {
    const data = await api("/api/auth/me");
    $("#match-feedback").textContent = "Connecté : " + data.user.displayName + " (@" + data.user.username + ").";
  } catch (error) {
    // Seule une session refusée déconnecte ; une coupure réseau affiche juste l'erreur
    if (error.status !== 401) { $("#match-feedback").textContent = error.message; return; }
    forgetSession();
    goToSignup();
  }
}
$("#start-duel")?.addEventListener("click", openMatch);
$("#create-duel")?.addEventListener("click", openMatch);
$("#close-match")?.addEventListener("click", () => { stopTimers(); dialog.close(); });

function showAiOpponent() {
  stopTimers();
  const ai = aiOpponents[Math.floor(Math.random() * aiOpponents.length)];
  selectedOpponent = { ...ai, type: "IA" };
  $("#activity-pick").hidden = true;
  $("#match-status").textContent = "ADVERSAIRE TROUVÉ";
  $("#match-title").innerHTML = "TON PROCHAIN <em>DUEL</em>";
  $("#match-intro").textContent = "Vérifie le profil et la difficulté de ton adversaire avant de confirmer.";
  $("#search-arena").hidden = true;
  $("#opponent-card").hidden = false;
  $("#opponent-avatar").textContent = "IA";
  $("#opponent-name").textContent = ai.name;
  $("#opponent-type").textContent = "ADVERSAIRE IA · INTELLIGENCE ARTIFICIELLE";
  $("#opponent-level").textContent = ACTIVITIES[activity].label + " · " + ai.level + " · " + ai.detail;
  $("#opponent-badge").textContent = "IA";
  $("#match-actions").hidden = true;
  $("#accept-actions").hidden = false;
  $("#match-feedback").textContent = "Adversaire IA sélectionné. Il ne s'agit pas d'un joueur humain.";
}
function showHumanOpponent(data) {
  stopTimers();
  matchId = data.matchId;
  selectedOpponent = { name: data.opponent.username, type: "HUMAIN" };
  $("#activity-pick").hidden = true;
  stopSearchVisuals();
  $("#match-status").textContent = "JOUEUR TROUVÉ";
  $("#match-title").innerHTML = "ADVERSAIRE <em>TROUVÉ</em>";
  $("#match-intro").textContent = "Un joueur réel t’attend. Les deux joueurs doivent accepter pour préparer le duel.";
  $("#search-arena").hidden = true;
  $("#opponent-card").hidden = false;
  $("#opponent-avatar").textContent = data.opponent.username.slice(0, 2).toUpperCase();
  $("#opponent-name").textContent = data.opponent.username;
  $("#opponent-type").textContent = "JOUEUR HUMAIN";
  $("#opponent-level").textContent = ACTIVITIES[data.activity || activity].label + " · EN ATTENTE D’ACCEPTATION";
  $("#opponent-badge").textContent = "HUMAIN";
  $("#match-actions").hidden = true;
  $("#accept-actions").hidden = false;
  $("#match-feedback").textContent = data.accepted ? "Tu as accepté. En attente de l’autre joueur…" : "Adversaire trouvé. À toi d’accepter le duel.";
}
async function checkMatchStatus() {
  try {
    const data = await api("/api/matchmaking/status");
    if (data.state === "found" || data.state === "ready") {
      if (data.state === "ready") {
        stopTimers();
        $("#match-feedback").textContent = "Match humain confirmé : " + data.opponent.username + ". Ouverture de l’arène…";
        $("#accept-actions").hidden = true;
        window.location.href = duelUrl(data.matchId, data.activity);
      } else if (!matchId || matchId !== data.matchId) {
        showHumanOpponent(data);
      } else if (data.accepted) {
        $("#match-feedback").textContent = "Tu as accepté. En attente de l’autre joueur…";
      }
      return data;
    }
    return data;
  } catch (error) {
    $("#match-feedback").textContent = error.message;
    return null;
  }
}
async function startHumanSearch() {
  resetMatch();
  $("#activity-pick").hidden = true;
  $("#match-status").textContent = "RECHERCHE";
  $("#match-title").innerHTML = "RECHERCHE EN <em>COURS</em>";
  $("#match-intro").textContent = "Recherche d’un joueur humain disponible pendant 25 secondes maximum.";
  $("#search-arena").hidden = false;
  $("#search-arena").classList.add("is-searching");
  $("#match-actions").hidden = true;
  $("#cancel-search").hidden = false;
  $("#search-label").textContent = "RECHERCHE · " + ACTIVITIES[activity].label;
  $("#search-hint").textContent = "Connexion à la file réelle des joueurs…";
  $("#match-feedback").textContent = "Recherche en cours…";
  try {
    const joined = await api("/api/matchmaking/join", { method: "POST", body: JSON.stringify({ activity }) });
    if (joined.state === "found" || joined.state === "ready") {
      showHumanOpponent(joined);
      return;
    }
    let elapsed = 0;
    searchTimer = setInterval(async () => {
      elapsed += 1;
      secondsLeft = Math.max(0, 25 - elapsed);
      $("#search-clock").textContent = "00:" + String(secondsLeft).padStart(2, "0");
      $("#search-progress").style.width = (elapsed / 25 * 100) + "%";
      const status = await checkMatchStatus();
      if (status && (status.state === "found" || status.state === "ready")) return;
      if (elapsed >= 25) {
        stopTimers();
        try { await api("/api/matchmaking/cancel", { method: "POST", body: "{}" }); } catch {}
        $("#match-status").textContent = "RECHERCHE TERMINÉE";
        $("#match-title").innerHTML = "AUCUN HUMAIN <em>DISPONIBLE</em>";
        $("#match-intro").textContent = "Aucun adversaire humain n’a répondu dans le délai.";
        $("#search-arena").hidden = false;
        $("#search-label").textContent = "DÉLAI DE RECHERCHE ÉCOULÉ";
        $("#search-hint").textContent = "Tu peux maintenant choisir un adversaire IA.";
        $("#match-actions").hidden = false;
        $("#activity-pick").hidden = false;
        $("#find-human").hidden = true;
        $("#choose-ai").textContent = "CHOISIR UN ADVERSAIRE IA";
        $("#match-feedback").textContent = "Aucun joueur humain trouvé. Essaie contre l’IA.";
      }
    }, 1000);
  } catch (error) {
    stopSearchVisuals();
    $("#match-status").textContent = "CONNEXION REQUISE";
    $("#match-title").innerHTML = "IMPOSSIBLE DE <em>REJOINDRE</em>";
    $("#match-intro").textContent = "Le serveur n’a pas accepté la recherche.";
    $("#search-arena").hidden = true;
    $("#match-actions").hidden = false;
    $("#activity-pick").hidden = false;
    $("#find-human").hidden = false;
    $("#match-feedback").textContent = error.message;
  }
}
$("#find-human")?.addEventListener("click", startHumanSearch);
$("#choose-ai")?.addEventListener("click", () => {
  if ($("#choose-ai").textContent === "FERMER") { dialog.close(); return; }
  showAiOpponent();
});
$("#cancel-search")?.addEventListener("click", async () => {
  stopTimers();
  try { await api("/api/matchmaking/cancel", { method: "POST", body: "{}" }); } catch {}
  resetMatch();
});
$("#change-opponent")?.addEventListener("click", showAiOpponent);
$("#accept-opponent")?.addEventListener("click", async () => {
  if (!selectedOpponent) return;
  if (selectedOpponent.type === "IA") {
    const params = new URLSearchParams({ mode: "ai", name: selectedOpponent.name, level: selectedOpponent.level });
    if (activity === "reflex") params.set("ms", String(selectedOpponent.ms));
    else params.set("target", String(activity === "squat" ? selectedOpponent.squats : selectedOpponent.reps));
    if (activity === "squat") params.set("activity", "squat");
    window.location.href = (activity === "reflex" ? "/reflexe.html?" : "/duel.html?") + params.toString();
    return;
  }
  if (!matchId) return;
  try {
    const data = await api("/api/matchmaking/accept", { method: "POST", body: JSON.stringify({ matchId }) });
    if (data.state === "ready") {
      await checkMatchStatus();
      return;
    }
    $("#match-status").textContent = "EN ATTENTE";
    $("#match-feedback").textContent = "Tu as accepté. En attente de l’acceptation de " + selectedOpponent.name + "…";
    $("#accept-opponent").disabled = true;
    pollTimer = setInterval(async () => {
      const status = await checkMatchStatus();
      if (status && status.state === "ready") {
        $("#accept-opponent").disabled = false;
        stopTimers();
      }
    }, 1200);
  } catch (error) {
    $("#match-feedback").textContent = error.message;
  }
});

// Visiteur sans compte : l'icône du haut devient un bouton d'inscription
const profileLink = $(".profile-link");
if (!token && profileLink) {
  profileLink.href = "/inscription.html";
  profileLink.textContent = "S’INSCRIRE";
  profileLink.setAttribute("aria-label", "Créer un compte ou se connecter");
  profileLink.classList.add("signup-pill");
}

fetch("/api/health")
  .then((response) => response.ok ? response.json() : Promise.reject())
  .then((data) => { document.documentElement.dataset.api = data.ok ? "online" : "offline"; })
  .catch(() => { document.documentElement.dataset.api = "offline"; });
