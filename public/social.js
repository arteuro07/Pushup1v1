// Présence en ligne et invitations des amis. Chargé sur l'accueil, le profil et la page Amis.
(() => {
  const read = () => { try { return localStorage.getItem("pushup_token") || ""; } catch { return ""; } };
  const ACTIVITIES = {
    pushup: { icon: "💪", label: "POMPES", of: "pompes" },
    squat: { icon: "🦵", label: "FLEXIONS", of: "flexions" },
    reflex: { icon: "⚡", label: "RÉFLEXE", of: "réflexe" }
  };
  const duelUrl = (matchId, activity) => activity === "reflex"
    ? "/reflexe.html?matchId=" + encodeURIComponent(matchId)
    : "/duel.html?matchId=" + encodeURIComponent(matchId) + (activity === "squat" ? "&activity=squat" : "");

  async function api(path, body) {
    const response = await fetch(path, {
      method: body === undefined ? "GET" : "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + read() },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(data.error || "Erreur serveur (" + response.status + ")."), { status: response.status });
    return data;
  }
  const leave = () => {
    if (!read()) return Promise.resolve();
    return api("/api/presence", { state: "off" }).catch(() => {});
  };
  window.pushupSocial = { api, duelUrl, ACTIVITIES, leave };

  // ---------- Fenêtre « on t'invite » ----------
  let box = null, shownId = "";
  const dismissed = new Set();
  function closeInvite() { box?.close(); box?.remove(); box = null; shownId = ""; }
  function showInvite(invite) {
    if (shownId === invite.id) return;
    closeInvite();
    shownId = invite.id;
    const activity = ACTIVITIES[invite.activity] || ACTIVITIES.pushup;
    box = document.createElement("dialog");
    box.className = "invite-box";
    box.innerHTML = '<span class="invite-icon"></span><span class="kicker">INVITATION D’UN AMI</span><h3></h3><p></p><div class="invite-actions"><button type="button" class="button button-primary" data-answer="yes">ACCEPTER</button><button type="button" class="button button-ghost" data-answer="no">REFUSER</button></div>';
    box.querySelector(".invite-icon").textContent = activity.icon;
    box.querySelector("h3").textContent = "@" + invite.from;
    box.querySelector("p").textContent = "t’invite à un duel de " + activity.of + ".";
    box.addEventListener("cancel", (event) => event.preventDefault());
    box.addEventListener("click", async (event) => {
      const answer = event.target.closest("[data-answer]")?.dataset.answer;
      if (!answer) return;
      for (const button of box.querySelectorAll("button")) button.disabled = true;
      dismissed.add(invite.id);
      try {
        const result = await api("/api/invites/respond", { inviteId: invite.id, accept: answer === "yes" });
        if (result.status === "accepted") return location.assign(duelUrl(result.matchId, result.activity));
        if (answer === "yes") { box.querySelector("p").textContent = "Trop tard : l’invitation n’est plus valable."; return setTimeout(closeInvite, 2200); }
        closeInvite();
      } catch (error) {
        dismissed.delete(invite.id);
        box.querySelector("p").textContent = error.message;
        for (const button of box.querySelectorAll("button")) button.disabled = false;
      }
    });
    document.body.append(box);
    box.showModal();
    navigator.vibrate?.([120, 60, 120]);
  }

  function badge(count) {
    const link = document.querySelector('[data-nav="friends"]');
    if (!link) return;
    let node = link.querySelector(".nav-badge");
    if (!count) return node?.remove();
    if (!node) { node = document.createElement("b"); node.className = "nav-badge"; link.append(node); }
    node.textContent = count > 9 ? "9+" : count;
  }

  // ---------- Battement de présence ----------
  let busy = false;
  async function beat() {
    if (busy || document.hidden || !read()) return;
    busy = true;
    try {
      const info = await api("/api/presence", { state: "menu" });
      badge(info.requests);
      if (info.invite && !dismissed.has(info.invite.id)) showInvite(info.invite);
      else if (shownId && info.invite?.id !== shownId) closeInvite();
      dispatchEvent(new CustomEvent("social:beat", { detail: info }));
    } catch { /* réseau coupé : on réessaie au prochain battement */ }
    finally { busy = false; }
  }
  setInterval(beat, 6000);
  document.addEventListener("visibilitychange", beat);
  // Après les autres scripts, pour que la barre de navigation existe déjà
  addEventListener("DOMContentLoaded", () => setTimeout(beat, 0));
})();
