const dialog = document.querySelector("#duel-dialog");
const $ = (selector) => document.querySelector(selector);
const API = "";
let token = localStorage.getItem("pushup_token") || "";
let authMode = "register";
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

const aiOpponents = [
  { name: "NOVA-742", level: "DÉBUTANT", detail: "Rythme accessible", reps: 8 },
  { name: "IRON-WOLF", level: "INTERMÉDIAIRE", detail: "Rythme équilibré", reps: 15 },
  { name: "TITAN-X9", level: "DIFFICILE", detail: "Rythme intense", reps: 25 },
  { name: "SHADOW-51", level: "EXPERT", detail: "Défi avancé", reps: 35 }
];

async function api(path, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  if (token) headers.Authorization = "Bearer " + token;
  const response = await fetch(API + path, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Erreur serveur (" + response.status + ").");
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
function showAuth() {
  $("#auth-panel").hidden = false;
  $("#match-content").hidden = true;
  $("#auth-feedback").textContent = "";
  $("#auth-title").textContent = authMode === "register" ? "REJOINS L’ARÈNE" : "BON RETOUR";
  $("#auth-submit").textContent = authMode === "register" ? "CRÉER MON COMPTE" : "SE CONNECTER";
  $("#auth-display-label").hidden = authMode !== "register";
  $("#auth-display").hidden = authMode !== "register";
  $("#auth-password").autocomplete = authMode === "register" ? "new-password" : "current-password";
  $("#auth-switch").textContent = authMode === "register" ? "Déjà un compte ? Se connecter" : "Nouveau ici ? Créer un compte";
}
function showMatchContent() {
  $("#auth-panel").hidden = true;
  $("#match-content").hidden = false;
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
  $("#accept-actions").hidden = true;
  $("#find-human").hidden = false;
  $("#choose-ai").hidden = false;
  $("#choose-ai").textContent = "JOUER CONTRE L’IA";
  $("#search-progress").style.width = "0%";
  $("#search-clock").textContent = "00:25";
}
async function openMatch() {
  resetMatch();
  dialog?.showModal();
  if (!token) { showAuth(); return; }
  try {
    const data = await api("/api/auth/me");
    showMatchContent();
    $("#match-feedback").textContent = "Connecté : " + data.user.displayName + " (@" + data.user.username + ").";
  } catch {
    token = "";
    localStorage.removeItem("pushup_token");
    showAuth();
  }
}
$("#start-duel")?.addEventListener("click", openMatch);
$("#create-duel")?.addEventListener("click", openMatch);
$("#close-match")?.addEventListener("click", () => { stopTimers(); dialog.close(); });
$("#auth-switch")?.addEventListener("click", () => {
  authMode = authMode === "register" ? "login" : "register";
  showAuth();
});
$("#auth-submit")?.addEventListener("click", async () => {
  const username = $("#auth-username").value.trim();
  const password = $("#auth-password").value;
  const displayName = $("#auth-display").value.trim() || username;
  $("#auth-submit").disabled = true;
  $("#auth-feedback").textContent = "Connexion au serveur…";
  try {
    const endpoint = authMode === "register" ? "/api/auth/register" : "/api/auth/login";
    const data = await api(endpoint, {
      method: "POST",
      body: JSON.stringify({ username, password, displayName })
    });
    token = data.token;
    localStorage.setItem("pushup_token", token);
    showMatchContent();
    $("#match-feedback").textContent = "Bienvenue " + data.user.displayName + " ! Tu peux rejoindre le matchmaking.";
  } catch (error) {
    $("#auth-feedback").textContent = error.message;
  } finally {
    $("#auth-submit").disabled = false;
  }
});

function showAiOpponent() {
  stopTimers();
  const ai = aiOpponents[Math.floor(Math.random() * aiOpponents.length)];
  selectedOpponent = { ...ai, type: "IA" };
  $("#match-status").textContent = "ADVERSAIRE TROUVÉ";
  $("#match-title").innerHTML = "TON PROCHAIN <em>DUEL</em>";
  $("#match-intro").textContent = "Vérifie le profil et la difficulté de ton adversaire avant de confirmer.";
  $("#search-arena").hidden = true;
  $("#opponent-card").hidden = false;
  $("#opponent-avatar").textContent = "IA";
  $("#opponent-name").textContent = ai.name;
  $("#opponent-type").textContent = "ADVERSAIRE IA · INTELLIGENCE ARTIFICIELLE";
  $("#opponent-level").textContent = "DIFFICULTÉ : " + ai.level + " · " + ai.detail;
  $("#opponent-badge").textContent = "IA";
  $("#match-actions").hidden = true;
  $("#accept-actions").hidden = false;
  $("#match-feedback").textContent = "Adversaire IA sélectionné. Il ne s'agit pas d'un joueur humain.";
}
function showHumanOpponent(data) {
  stopTimers();
  matchId = data.matchId;
  selectedOpponent = { name: data.opponent.username, type: "HUMAIN" };
  stopSearchVisuals();
  $("#match-status").textContent = "JOUEUR TROUVÉ";
  $("#match-title").innerHTML = "ADVERSAIRE <em>TROUVÉ</em>";
  $("#match-intro").textContent = "Un joueur réel t’attend. Les deux joueurs doivent accepter pour préparer le duel.";
  $("#search-arena").hidden = true;
  $("#opponent-card").hidden = false;
  $("#opponent-avatar").textContent = data.opponent.username.slice(0, 2).toUpperCase();
  $("#opponent-name").textContent = data.opponent.username;
  $("#opponent-type").textContent = "JOUEUR HUMAIN";
  $("#opponent-level").textContent = "TYPE : HUMAIN · EN ATTENTE D’ACCEPTATION";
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
        window.location.href = "/duel.html?matchId=" + encodeURIComponent(data.matchId);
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
  $("#match-status").textContent = "RECHERCHE";
  $("#match-title").innerHTML = "RECHERCHE EN <em>COURS</em>";
  $("#match-intro").textContent = "Recherche d’un joueur humain disponible pendant 25 secondes maximum.";
  $("#search-arena").hidden = false;
  $("#search-arena").classList.add("is-searching");
  $("#match-actions").hidden = true;
  $("#cancel-search").hidden = false;
  $("#search-label").textContent = "RECHERCHE D’UN JOUEUR HUMAIN";
  $("#search-hint").textContent = "Connexion à la file réelle des joueurs…";
  $("#match-feedback").textContent = "Recherche en cours…";
  try {
    const joined = await api("/api/matchmaking/join", { method: "POST", body: "{}" });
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
    const params = new URLSearchParams({ mode: "ai", name: selectedOpponent.name, level: selectedOpponent.level, target: String(selectedOpponent.reps) });
    window.location.href = "/duel.html?" + params.toString();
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

fetch("/api/health")
  .then((response) => response.ok ? response.json() : Promise.reject())
  .then((data) => { document.documentElement.dataset.api = data.ok ? "online" : "offline"; })
  .catch(() => { document.documentElement.dataset.api = "offline"; });
