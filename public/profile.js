const $ = (s) => document.querySelector(s);
const token = localStorage.getItem("pushup_token") || "";
async function api(path, options = {}) {
  const response = await fetch(path, { ...options, headers: { Authorization: "Bearer " + token, ...(options.headers || {}) } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error || "Erreur serveur (" + response.status + ")."), { status: response.status });
  return data;
}
function row(body, cells, empty, cls) {
  const tr = document.createElement("tr");
  if (cls) tr.className = cls;
  for (const text of cells) {
    const td = document.createElement("td");
    td.textContent = text;
    if (empty) td.colSpan = empty;
    tr.append(td);
  }
  $(body).append(tr);
}
// Sans compte : écran d'inscription, qui ramène ensuite sur le même onglet
function goToSignup() {
  const tab = location.hash.slice(1);
  location.replace("/inscription.html?retour=profil" + (tab ? "&onglet=" + encodeURIComponent(tab) : ""));
}
function formatCountdown(target) {
  const remaining = Math.max(0, new Date(target).getTime() - Date.now());
  const days = Math.floor(remaining / 86400000);
  const hours = Math.floor((remaining % 86400000) / 3600000);
  const minutes = Math.floor((remaining % 3600000) / 60000);
  const seconds = Math.floor((remaining % 60000) / 1000);
  return days ? days + "j " + String(hours).padStart(2, "0") + ":" + String(minutes).padStart(2, "0") + ":" + String(seconds).padStart(2, "0") : String(hours).padStart(2, "0") + ":" + String(minutes).padStart(2, "0") + ":" + String(seconds).padStart(2, "0");
}
let challengeResetTimes = {};
function renderChallengeList(selector, challenges) {
  const list = $(selector);
  list.replaceChildren();
  for (const item of challenges || []) {
    const card = document.createElement("article");
    card.className = "challenge-card" + (item.completed ? " completed" : "");
    const head = document.createElement("div");
    head.className = "challenge-head";
    const icon = document.createElement("span");
    icon.className = "challenge-icon";
    icon.textContent = item.icon || "★";
    const copy = document.createElement("div");
    copy.className = "challenge-copy";
    const title = document.createElement("strong");
    title.textContent = item.title;
    const description = document.createElement("p");
    description.textContent = item.description;
    copy.append(title, description);
    head.append(icon, copy);
    const progressLine = document.createElement("div");
    progressLine.className = "challenge-progress-line";
    const count = document.createElement("span");
    count.textContent = item.progress + " / " + item.target;
    const reward = document.createElement("strong");
    reward.textContent = "+" + item.rewardXp + " XP";
    progressLine.append(count, reward);
    const track = document.createElement("div");
    track.className = "achievement-track";
    const fill = document.createElement("span");
    fill.style.width = Math.max(0, Math.min(100, item.progress / item.target * 100)) + "%";
    track.append(fill);
    card.append(head, progressLine, track);
    if (item.claimed) {
      const status = document.createElement("span");
      status.className = "challenge-status claimed";
      status.textContent = "RÉCOMPENSE RÉCUPÉRÉE";
      card.append(status);
    } else if (item.canClaim) {
      const button = document.createElement("button");
      button.className = "challenge-claim";
      button.type = "button";
      button.textContent = "RÉCLAMER +" + item.rewardXp + " XP";
      button.addEventListener("click", async () => {
        button.disabled = true;
        button.textContent = "VALIDATION…";
        try {
          const result = await api("/api/me/challenges/claim", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: item.id, periodKey: item.periodKey })
          });
          renderChallenges(result.challenges);
          $("#challenge-message").textContent = "Récompense de " + result.rewardXp + " XP ajoutée à ton niveau.";
          const updated = await api("/api/me/stats");
          renderProgression(updated.progression);
          $("#progress-xp").textContent = Number(updated.progression.xp).toLocaleString("fr-FR") + " XP";
        } catch (error) {
          $("#challenge-message").textContent = error.message;
          button.disabled = false;
          button.textContent = "RÉCLAMER +" + item.rewardXp + " XP";
        }
      });
      card.append(button);
    } else {
      const status = document.createElement("span");
      status.className = "challenge-status";
      status.textContent = item.completed ? "TERMINÉ" : "EN COURS";
      card.append(status);
    }
    list.append(card);
  }
}
function renderChallenges(data) {
  challengeResetTimes = data.resetsAt || {};
  renderChallengeList("#daily-challenges", data.daily);
  renderChallengeList("#weekly-challenges", data.weekly);
  $("#daily-countdown").textContent = formatCountdown(challengeResetTimes.daily);
  $("#weekly-countdown").textContent = formatCountdown(challengeResetTimes.weekly);
}
setInterval(() => {
  if (challengeResetTimes.daily) $("#daily-countdown").textContent = formatCountdown(challengeResetTimes.daily);
  if (challengeResetTimes.weekly) $("#weekly-countdown").textContent = formatCountdown(challengeResetTimes.weekly);
}, 1000);

function renderProgression(data = {}) {
  const progression = data || {};
  const level = Number(progression.level) || 1;
  const xp = Number(progression.xp) || 0;
  const progress = Math.max(0, Math.min(100, Number(progression.levelProgress) || 0));
  $("#progress-level").textContent = "Niveau " + level;
  $("#progress-xp").textContent = xp.toLocaleString("fr-FR") + " XP";
  $("#progress-bar").style.width = progress + "%";
  $("#progress-caption").textContent = progress + " / 100 XP vers le niveau " + (level + 1) + " · XP des duels humains et des récompenses de défis.";
  const list = $("#achievements");
  list.replaceChildren();
  const achievements = Array.isArray(progression.achievements) ? progression.achievements : [];
  for (const item of achievements) {
    const card = document.createElement("article");
    card.className = "achievement" + (item.unlocked ? " unlocked" : "");
    const icon = document.createElement("span");
    icon.className = "achievement-icon";
    icon.textContent = item.icon || "★";
    const body = document.createElement("div");
    body.className = "achievement-body";
    const title = document.createElement("strong");
    title.textContent = item.title || "Succès";
    const description = document.createElement("p");
    description.textContent = item.description || "";
    const footer = document.createElement("div");
    footer.className = "achievement-footer";
    const status = document.createElement("span");
    status.textContent = item.unlocked ? "DÉBLOQUÉ" : "EN COURS";
    const count = document.createElement("span");
    count.textContent = Math.min(Number(item.progress) || 0, Number(item.target) || 1) + " / " + (Number(item.target) || 1);
    const track = document.createElement("div");
    track.className = "achievement-track";
    const fill = document.createElement("span");
    fill.style.width = Math.max(0, Math.min(100, (Number(item.progress) || 0) / Math.max(1, Number(item.target) || 1) * 100)) + "%";
    track.append(fill);
    footer.append(status, count);
    body.append(title, description, footer, track);
    card.append(icon, body);
    list.append(card);
  }
}

async function load() {
  if (!token) return goToSignup();
  try {
    const [me, board, challenges] = await Promise.all([api("/api/me/stats"), api("/api/leaderboard"), api("/api/me/challenges")]);
    renderChallenges(challenges);
    $("#display-name").textContent = me.user.displayName;
    $("#username").textContent = "@" + me.user.username;
    $("#badge").textContent = me.user.displayName.slice(0, 2).toUpperCase();
    const s = me.stats;
    renderProgression(me.progression);
    const cards = [["DUELS", s.duels], ["VICTOIRES", s.wins], ["DÉFAITES", s.losses], ["ÉGALITÉS", s.draws], ["% VICTOIRES", s.duels ? Math.round(s.wins / s.duels * 100) + " %" : "—"], ["RECORD POMPES", s.best], ["RECORD FLEXIONS", s.squatBest], ["VICTOIRES RÉFLEXE", s.reflexWins], ["POMPES TOTALES", s.total], ["FLEXIONS TOTALES", s.squatTotal]];
    for (const [label, value] of cards) {
      const card = document.createElement("article"), name = document.createElement("span"), number = document.createElement("strong");
      name.textContent = label; number.textContent = value; card.append(name, number); $("#stats").append(card);
    }
    const results = { win: "✅ Victoire", loss: "❌ Défaite", draw: "🤝 Égalité" };
    for (const h of me.history) row("#history", [({ squat: "🦵 ", reflex: "⚡ " }[h.activity] || "💪 ") + (h.opponent_type === "ai" ? "🤖 " : "") + h.opponent_name, h.score + " – " + h.opponent_score, results[h.outcome] + (h.forfeit ? " (abandon)" : ""), new Date(h.created_at.replace(" ", "T") + "Z").toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" })]);
    if (!me.history.length) row("#history", ["Aucun duel terminé pour le moment."], 4);
    board.players.forEach((p, i) => row("#ranking", [["🥇", "🥈", "🥉"][i] || i + 1, p.username, p.wins, p.duels, p.total], 0, p.username === board.you ? "me" : ""));
    if (!board.players.length) row("#ranking", ["Aucun duel entre humains terminé."], 5);
    $("#profile-message").hidden = true;
    $("#profile-content").hidden = false;
  } catch (error) {
    if (error.status === 401) { localStorage.removeItem("pushup_token"); return goToSignup(); }
    $("#profile-message").textContent = error.message;
  }
}
document.querySelectorAll(".tabs button").forEach((button) => button.addEventListener("click", () => {
  document.querySelectorAll(".tabs button").forEach((b) => b.classList.toggle("active", b === button));
  document.querySelectorAll(".tab").forEach((t) => { t.hidden = t.id !== "tab-" + button.dataset.tab; });
}));
$("#logout").addEventListener("click", async () => {
  await window.pushupSocial?.leave();
  localStorage.removeItem("pushup_token");
  location.href = "/";
});
load();
