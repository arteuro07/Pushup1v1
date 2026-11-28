const $ = (s) => document.querySelector(s);
const token = localStorage.getItem("pushup_token") || "";
async function api(path) {
  const response = await fetch(path, { headers: { Authorization: "Bearer " + token } });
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
async function load() {
  if (!token) return goToSignup();
  try {
    const [me, board] = await Promise.all([api("/api/me/stats"), api("/api/leaderboard")]);
    $("#display-name").textContent = me.user.displayName;
    $("#username").textContent = "@" + me.user.username;
    $("#badge").textContent = me.user.displayName.slice(0, 2).toUpperCase();
    const s = me.stats;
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
