const dialog = document.querySelector("#duel-dialog");
const $ = (selector) => document.querySelector(selector);
let searchTimer = null;
let secondsLeft = 25;
let selectedOpponent = null;

const aiOpponents = [
  { name: "NOVA-742", level: "DÉBUTANT", detail: "Rythme accessible", reps: 8 },
  { name: "IRON-WOLF", level: "INTERMÉDIAIRE", detail: "Rythme équilibré", reps: 15 },
  { name: "TITAN-X9", level: "DIFFICILE", detail: "Rythme intense", reps: 25 },
  { name: "SHADOW-51", level: "EXPERT", detail: "Défi avancé", reps: 35 }
];

function stopSearch() {
  if (searchTimer) clearInterval(searchTimer);
  searchTimer = null;
  $("#cancel-search").hidden = true;
  $("#search-arena").classList.remove("is-searching");
}

function resetMatch() {
  stopSearch();
  secondsLeft = 25;
  selectedOpponent = null;
  $("#match-status").textContent = "PRÊT";
  $("#match-title").innerHTML = "TROUVE TON <em>ADVERSAIRE</em>";
  $("#match-intro").textContent = "Comme dans un matchmaking de jeu : cherche un joueur disponible ou choisis l’IA directement.";
  $("#search-arena").hidden = true;
  $("#opponent-card").hidden = true;
  $("#match-feedback").textContent = "";
  $("#match-actions").hidden = false;
  $("#accept-actions").hidden = true;
  $("#find-human").hidden = false;
  $("#choose-ai").hidden = false;
  $("#search-progress").style.width = "0%";
  $("#search-clock").textContent = "00:25";
}

function openMatch() {
  resetMatch();
  $("#search-arena").hidden = true;
  dialog?.showModal();
}
$("#start-duel")?.addEventListener("click", openMatch);
$("#create-duel")?.addEventListener("click", openMatch);
$("#close-match")?.addEventListener("click", () => { stopSearch(); dialog.close(); });

function showAiOpponent() {
  stopSearch();
  const ai = aiOpponents[Math.floor(Math.random() * aiOpponents.length)];
  selectedOpponent = ai;
  $("#match-status").textContent = "ADVERSAIRE TROUVÉ";
  $("#match-title").innerHTML = "TON PROCHAIN <em>DUEL</em>";
  $("#match-intro").textContent = "Voici ton adversaire. Vérifie son profil et sa difficulté avant de confirmer.";
  $("#search-arena").hidden = true;
  $("#opponent-card").hidden = false;
  $("#opponent-avatar").textContent = "IA";
  $("#opponent-name").textContent = ai.name;
  $("#opponent-type").textContent = "ADVERSAIRE IA · INTELLIGENCE ARTIFICIELLE";
  $("#opponent-level").textContent = "DIFFICULTÉ : " + ai.level + " · " + ai.detail;
  $("#opponent-badge").textContent = "IA";
  $("#match-actions").hidden = true;
  $("#accept-actions").hidden = false;
  $("#match-feedback").textContent = "Adversaire IA sélectionné. Tu peux accepter ou en choisir un autre.";
}

function startHumanSearch() {
  resetMatch();
  $("#match-status").textContent = "RECHERCHE";
  $("#match-title").innerHTML = "RECHERCHE EN <em>COURS</em>";
  $("#match-intro").textContent = "Recherche d’un joueur humain disponible. La recherche dure au maximum 25 secondes.";
  $("#search-arena").hidden = false;
  $("#search-arena").classList.add("is-searching");
  $("#match-actions").hidden = true;
  $("#cancel-search").hidden = false;
  $("#search-label").textContent = "RECHERCHE D’UN JOUEUR HUMAIN";
  $("#search-hint").textContent = "La file de matchmaking humain sera activée avec les comptes joueurs.";
  $("#match-feedback").textContent = "Aucun joueur ne sera inventé ou présenté comme humain.";
  searchTimer = setInterval(() => {
    secondsLeft -= 1;
    $("#search-clock").textContent = "00:" + String(secondsLeft).padStart(2, "0");
    $("#search-progress").style.width = ((25 - secondsLeft) / 25 * 100) + "%";
    if (secondsLeft <= 0) {
      stopSearch();
      $("#match-status").textContent = "RECHERCHE TERMINÉE";
      $("#match-title").innerHTML = "AUCUN HUMAIN <em>DISPONIBLE</em>";
      $("#match-intro").textContent = "Aucun adversaire humain n’a répondu dans le délai.";
      $("#search-arena").hidden = false;
      $("#search-label").textContent = "DÉLAI DE RECHERCHE ÉCOULÉ";
      $("#search-hint").textContent = "Tu peux maintenant choisir un adversaire IA.";
      $("#match-actions").hidden = false;
      $("#find-human").hidden = true;
      $("#choose-ai").textContent = "CHOISIR UN ADVERSAIRE IA";
      $("#match-feedback").textContent = "Le matchmaking humain réel sera disponible après l’activation du serveur et des comptes.";
    }
  }, 1000);
}
$("#find-human")?.addEventListener("click", startHumanSearch);
$("#choose-ai")?.addEventListener("click", showAiOpponent);
$("#cancel-search")?.addEventListener("click", resetMatch);
$("#change-opponent")?.addEventListener("click", showAiOpponent);
$("#accept-opponent")?.addEventListener("click", () => {
  if (!selectedOpponent) return;
  $("#match-feedback").textContent = "Choix confirmé : " + selectedOpponent.name + " (" + selectedOpponent.level + "). Le lancement du duel sera activé avec le moteur de jeu.";
  $("#match-status").textContent = "CHOIX CONFIRMÉ";
  $("#accept-actions").hidden = true;
  $("#match-actions").hidden = false;
  $("#find-human").hidden = true;
  $("#choose-ai").textContent = "REVENIR AU CHOIX";
});

fetch("/api/health")
  .then((response) => response.ok ? response.json() : Promise.reject())
  .then((data) => { document.documentElement.dataset.api = data.ok ? "online" : "offline"; })
  .catch(() => { document.documentElement.dataset.api = "offline"; });
