// Duel de réflexe : 5 manches. L'écran devient vert, le plus rapide à toucher gagne la manche.
(() => {
  const $ = (s) => document.querySelector(s);
  const params = new URLSearchParams(location.search);
  const mode = params.get("mode") === "ai" ? "ai" : "human", matchId = params.get("matchId");
  let token = "";
  try { token = localStorage.getItem("pushup_token") || ""; } catch {}
  if (mode === "human" && (!token || !matchId)) return location.replace("/");

  const ROUNDS = 5, ROUND_MS = 5000, LIMIT = 1500, TOO_FAST = 100;
  const aiName = params.get("name") || "NOVA-742", level = params.get("level") || "DÉBUTANT";
  const aiMean = Math.min(900, Math.max(250, Number(params.get("ms")) || 450));
  const emit = (name, detail) => dispatchEvent(new CustomEvent("arena:" + name, { detail }));
  let delays = null, startAt = null, current = null, selfReady = false, over = false, lastResolved = -1;
  const mine = [], theirs = [], aiRounds = [];

  const api = async (path, body) => {
    const response = await fetch(path, { method: body === undefined ? "GET" : "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token }, body: body === undefined ? undefined : JSON.stringify(body) });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Erreur serveur.");
    return data;
  };
  const say = (text) => { $("#feedback").textContent = text; };
  function pad(state, title, text) {
    $("#pad").className = "pad " + state;
    $("#pad-title").textContent = title;
    $("#pad-text").textContent = text;
  }
  const time = (ms) => (ms === -1 ? "faux départ" : ms === -2 || ms === undefined ? "raté" : ms + " ms");

  // ---------- Manches terminées ----------
  function showRounds(list) {
    const dots = $("#rounds").children;
    for (const r of list) {
      dots[r.round].className = r.winner;
      if (r.round <= lastResolved) continue;
      lastResolved = r.round;
      const verdict = r.winner === "you" ? "Manche pour toi !" : r.winner === "opponent" ? "Manche pour l’adversaire." : "Manche nulle.";
      say(verdict + " Toi : " + time(r.you) + " · Lui : " + time(r.opponent));
    }
  }

  function answer(ms) {
    if (!current || current.answered) return;
    current.answered = true;
    const round = current.i;
    mine[round] = ms;
    pad("done", ms > 0 ? ms + " ms" : ms === -1 ? "TROP TÔT !" : "RATÉ", ms === -1 ? "Attends le vert." : ms > 0 ? "Bien joué, attends la suite." : "Il fallait toucher dans les 1,5 s.");
    if (mode === "human") return send(round, ms);
    const foe = theirs[round];
    const a = ms > 0 ? ms : Infinity, winner = a < foe ? "you" : foe < a ? "opponent" : "none";
    aiRounds.push({ round, you: ms, opponent: foe, winner });
    $("#you-score").textContent = aiRounds.filter((r) => r.winner === "you").length;
    $("#opponent-score").textContent = aiRounds.filter((r) => r.winner === "opponent").length;
    showRounds(aiRounds);
  }
  async function send(round, ms, retry = true) {
    try { render(await api("/api/duel/reflex", { matchId, round, ms })); }
    catch (error) { if (retry) setTimeout(() => send(round, ms, false), 600); else say("Envoi impossible : vérifie ta connexion."); }
  }

  $("#pad").addEventListener("pointerdown", (event) => {
    event.preventDefault();
    if (over || !current || current.answered) return;
    if (current.goAt === null) return answer(-1);
    const ms = Math.round(performance.now() - current.goAt);
    answer(ms < TOO_FAST ? -1 : ms > LIMIT ? -2 : ms);
  });
  // Clavier (ordinateur) : Espace ou Entrée
  addEventListener("keydown", (event) => {
    if ((event.code !== "Space" && event.code !== "Enter") || event.repeat || !current) return;
    event.preventDefault();
    $("#pad").dispatchEvent(new PointerEvent("pointerdown", { cancelable: true }));
  });

  // ---------- Déroulement ----------
  let counted = 0;
  function frame() {
    if (over) return;
    requestAnimationFrame(frame);
    if (startAt === null || !delays) return;
    const t = Date.now() - startAt;
    if (t < 0) {
      const n = Math.ceil(-t / 1000);
      pad("idle", String(n), "Prépare ton doigt…");
      if (n <= 3 && counted !== n) { counted = n; emit("count", { n }); }
      return;
    }
    emit("time", { left: Math.max(11000, ROUNDS * ROUND_MS - t) });
    const i = Math.floor(t / ROUND_MS);
    if (i >= ROUNDS) {
      if (current && !current.answered) answer(-2);
      if (!current?.closing) {
        current = { i: ROUNDS, answered: true, goAt: null, closing: true };
        pad("done", "TERMINÉ", "Calcul du résultat…");
        if (mode === "ai") setTimeout(finishAI, 900);
        else setTimeout(() => { if (!over) say("Résultat en attente : vérifie ta connexion."); }, 12000);
      }
      return;
    }
    const offset = t - i * ROUND_MS;
    if (!current || current.i !== i) {
      if (current && !current.answered) answer(-2);
      current = { i, goAt: null, answered: false };
      $("#round-label").textContent = "MANCHE " + (i + 1) + " / " + ROUNDS;
      for (const [index, dot] of [...$("#rounds").children].entries()) dot.classList.toggle("current", index === i);
      pad("wait", "ATTENDS…", "Ne touche pas encore.");
      // Page restée en arrière-plan : la manche est passée
      if (offset > delays[i] + 200) return answer(-2);
    }
    if (current.answered) return;
    if (current.goAt === null && offset >= delays[i]) {
      pad("go", "TOUCHE !", "Maintenant !");
      current.goAt = performance.now();
    } else if (current.goAt !== null && performance.now() - current.goAt > LIMIT) answer(-2);
  }

  async function finishAI() {
    const you = aiRounds.filter((r) => r.winner === "you").length, foe = aiRounds.filter((r) => r.winner === "opponent").length;
    const note = showResult(you > foe ? "win" : you < foe ? "loss" : "draw", you, foe, false);
    if (!note) return;
    if (!token) { note.textContent = "Connecte-toi pour garder tes résultats."; return; }
    try {
      await api("/api/results/ai", { id: crypto.randomUUID(), activity: "reflex", name: aiName, score: you, opponentScore: foe });
      note.textContent = "Résultat enregistré dans ton profil.";
    } catch (error) { note.textContent = "Résultat non enregistré : " + error.message; }
  }

  function render(data) {
    if (over || data.state !== "active") return;
    $("#you-name").textContent = data.you.username;
    $("#opponent-name").textContent = data.opponent.username;
    $("#you-score").textContent = data.you.score;
    $("#opponent-score").textContent = data.opponent.score;
    if (data.reflex) {
      delays = data.reflex.delays;
      showRounds(data.reflex.rounds);
    }
    if (startAt === null && Number.isFinite(data.startsIn)) { startAt = Date.now() + data.startsIn; $("#ready-button").hidden = true; }
    if (data.result) showResult(data.result.outcome, data.you.score, data.opponent.score, data.result.forfeit);
  }

  function showResult(outcome, you, foe, forfeit) {
    if (over) return null;
    over = true;
    current = null;
    clearInterval(poll);
    $("#ready-button").hidden = true;
    pad("done", "TERMINÉ", "Duel terminé.");
    const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
    const box = el("div", "result-overlay result-" + outcome);
    box.id = "result-overlay";
    const card = el("div", "result-card");
    const winner = outcome === "draw" ? "Aucun vainqueur cette fois." : "Vainqueur : " + $(outcome === "win" ? "#you-name" : "#opponent-name").textContent;
    const note = el("p", "result-note", forfeit ? (outcome === "win" ? "Ton adversaire a abandonné." : "Duel abandonné.") : "");
    const best = Math.min(...mine.filter((ms) => ms > 0));
    const actions = el("div", "result-actions");
    for (const [text, href] of [["REJOUER", "/"], ["MON PROFIL", "/profile.html"]]) { const a = el("a", "", text); a.href = href; actions.append(a); }
    card.append(el("div", "result-icon", { win: "🏆", loss: "💪", draw: "🤝" }[outcome]), el("h2", "", { win: "VICTOIRE !", loss: "DÉFAITE", draw: "ÉGALITÉ" }[outcome]), el("p", "result-winner", winner), el("div", "result-score", you + " – " + foe), el("p", "result-note", Number.isFinite(best) ? "Ton meilleur réflexe : " + best + " ms" : ""), note, actions);
    box.append(card);
    document.body.append(box);
    emit("result", { outcome });
    if (outcome === "win") navigator.vibrate?.([150, 80, 150, 80, 400]);
    return note;
  }

  // ---------- Départ ----------
  $("#ready-button").addEventListener("click", async () => {
    if (selfReady) return;
    selfReady = true;
    $("#ready-button").hidden = true;
    if (mode === "ai") {
      delays = Array.from({ length: ROUNDS }, () => 1500 + Math.floor(Math.random() * 1700));
      for (let i = 0; i < ROUNDS; i++) theirs[i] = Math.round(aiMean - 90 + Math.random() * 180);
      startAt = Date.now() + 3500;
      return;
    }
    say("Tu es prêt. En attente de l’adversaire…");
    try { render(await api("/api/duel/ready", { matchId })); }
    catch (error) { selfReady = false; $("#ready-button").hidden = false; say(error.message); }
  });
  $("#leave-duel").addEventListener("click", async () => {
    over = true;
    clearInterval(poll);
    if (mode === "human") { try { await api("/api/duel/leave", {}); } catch {} }
    location.href = "/";
  });

  const sync = async () => { try { render(await api("/api/duel/state?matchId=" + encodeURIComponent(matchId))); } catch (error) { say(error.message); } };
  let poll = 0;
  if (mode === "ai") {
    $("#you-name").textContent = "TOI";
    $("#opponent-name").textContent = aiName;
    say("Adversaire IA · " + level);
  } else {
    sync();
    poll = setInterval(sync, 700);
  }
  // Les amis voient que je suis en duel
  const present = () => { if (token && !document.hidden) api("/api/presence", { state: over ? "menu" : "duel" }).catch(() => {}); };
  present();
  setInterval(present, 15000);
  requestAnimationFrame(frame);
})();
