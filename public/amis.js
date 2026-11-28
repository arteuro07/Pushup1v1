// Page « Mes amis » : recherche, demandes, statut en ligne et invitations.
(() => {
  const { api, duelUrl } = window.pushupSocial;
  const $ = (s) => document.querySelector(s);
  const login = () => location.replace("/inscription.html?retour=amis");
  let token = "";
  try { token = localStorage.getItem("pushup_token") || ""; } catch {}
  if (!token) return login();

  const LABELS = { online: "En ligne", duel: "En duel", offline: "Hors ligne" };
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  function person(player, status, buttons) {
    const item = el("li", status ? "is-" + status : "");
    const avatar = el("span", "face", player.displayName.slice(0, 2).toUpperCase());
    if (status) avatar.append(el("i", "dot"));
    const text = el("div", "who-text");
    text.append(el("b", "", player.displayName), el("small", "", "@" + player.username + (status ? " · " + LABELS[status] : "")));
    const actions = el("div", "row-actions");
    actions.append(...buttons);
    item.append(avatar, text, actions);
    return item;
  }
  function button(text, cls, action) {
    const node = el("button", cls, text);
    node.type = "button";
    node.addEventListener("click", async () => {
      node.disabled = true;
      try { await action(node); } catch (error) { fail(error); node.disabled = false; }
    });
    return node;
  }
  function fail(error) {
    if (error.status === 401) { localStorage.removeItem("pushup_token"); return login(); }
    $("#message").textContent = error.message;
    $("#message").hidden = false;
  }
  const act = (path, body) => async () => { await api(path, body); await Promise.all([load(), search(true)]); };

  let signature = "", confirming = "";
  async function load() {
    try {
      const data = await api("/api/friends");
      $("#message").hidden = true;
      $("#me").textContent = "Ton pseudo à partager : @" + data.you;
      $("#friends-card").hidden = false;
      const next = JSON.stringify([data.friends, data.incoming, data.outgoing, confirming]);
      if (next === signature) return;
      signature = next;
      $("#incoming-card").hidden = !data.incoming.length;
      $("#incoming").replaceChildren(...data.incoming.map((p) => person(p, "", [
        button("ACCEPTER", "mini main", act("/api/friends/respond", { username: p.username, accept: true })),
        button("REFUSER", "mini", act("/api/friends/respond", { username: p.username, accept: false }))
      ])));
      $("#outgoing-card").hidden = !data.outgoing.length;
      $("#outgoing").replaceChildren(...data.outgoing.map((p) => person(p, "", [button("ANNULER", "mini", act("/api/friends/remove", { username: p.username }))])));
      const online = data.friends.filter((f) => f.status !== "offline").length;
      $("#online-count").textContent = data.friends.length ? online + " en ligne / " + data.friends.length : "";
      $("#no-friends").hidden = data.friends.length > 0;
      $("#friends").replaceChildren(...data.friends.map((p) => {
        const buttons = [];
        if (confirming === p.username) {
          buttons.push(button("RETIRER", "mini danger", async () => { confirming = ""; await act("/api/friends/remove", { username: p.username })(); }),
            button("NON", "mini", async () => { confirming = ""; await load(); }));
        } else {
          const invite = button("INVITER", "mini main", async (node) => { node.disabled = false; openInvite(p.username); });
          invite.disabled = p.status !== "online";
          const more = button("✕", "mini quiet", async () => { confirming = p.username; await load(); });
          more.setAttribute("aria-label", "Retirer " + p.username + " de mes amis");
          buttons.push(invite, more);
        }
        return person(p, p.status, buttons);
      }));
    } catch (error) { fail(error); }
  }

  // ---------- Recherche ----------
  let lastQuery = "";
  async function search(again = false) {
    const query = again ? lastQuery : $("#search").value.trim().toLowerCase().replace(/^@/, "");
    if (!query) return;
    lastQuery = query;
    if (!/^[a-z0-9_]{3,20}$/.test(query)) { $("#search-message").textContent = "Tape au moins 3 caractères du pseudo (lettres sans accent, chiffres, _)."; $("#results").replaceChildren(); return; }
    try {
      const { players } = await api("/api/friends/search?q=" + encodeURIComponent(query));
      $("#search-message").textContent = players.length ? "" : "Aucun joueur avec ce pseudo.";
      $("#results").replaceChildren(...players.map((p) => {
        const add = (label) => button(label, "mini main", act("/api/friends/request", { username: p.username }));
        const done = (label) => el("span", "tag", label);
        return person(p, "", [{ none: () => add("AJOUTER"), received: () => add("ACCEPTER"), sent: () => done("ENVOYÉE ✓"), friend: () => done("AMI ✓") }[p.relation]()]);
      }));
    } catch (error) { $("#search-message").textContent = error.message; }
  }
  $("#search-form").addEventListener("submit", (event) => { event.preventDefault(); search(); });

  // ---------- Invitation ----------
  const dialog = $("#invite-dialog");
  let target = "", inviteId = "", poll = 0, attempt = 0;
  function openInvite(username) {
    target = username;
    $("#invite-name").textContent = "@" + username;
    $("#invite-status").textContent = "Choisis l’activité.";
    $("#invite-choices").hidden = false;
    $("#wait-bar").hidden = true;
    $("#invite-close").textContent = "ANNULER";
    dialog.showModal();
  }
  function stopWaiting(text) {
    clearTimeout(poll);
    inviteId = "";
    $("#wait-bar").hidden = true;
    if (text) { $("#invite-status").textContent = text; $("#invite-close").textContent = "FERMER"; }
  }
  function watch(id) {
    poll = setTimeout(async () => {
      if (id !== inviteId) return;
      try {
        const result = await api("/api/invites/status?id=" + encodeURIComponent(id));
        if (id !== inviteId) return;
        if (result.status === "accepted") { inviteId = ""; $("#invite-status").textContent = "Accepté ! Ouverture du duel…"; return location.assign(duelUrl(result.matchId, result.activity)); }
        if (result.status === "declined") return stopWaiting("@" + target + " a refusé.");
        if (result.status !== "pending" && result.status !== "accepting") return stopWaiting("Pas de réponse de @" + target + ".");
      } catch { /* on réessaie */ }
      watch(id);
    }, 1500);
  }
  for (const choice of document.querySelectorAll("#invite-choices button")) choice.addEventListener("click", async () => {
    const mine = ++attempt;
    $("#invite-choices").hidden = true;
    $("#invite-status").textContent = "Envoi de l’invitation…";
    try {
      const result = await api("/api/invites", { username: target, activity: choice.dataset.activity });
      // Fenêtre fermée pendant l'envoi : on annule aussitôt
      if (mine !== attempt || !dialog.open) return api("/api/invites/cancel", { inviteId: result.inviteId }).catch(() => {});
      inviteId = result.inviteId;
      $("#invite-status").textContent = "Invitation envoyée. En attente de @" + target + "…";
      $("#wait-bar").hidden = false;
      watch(inviteId);
    } catch (error) { stopWaiting(error.message); }
  });
  function cancel() {
    attempt++;
    if (inviteId) api("/api/invites/cancel", { inviteId }).catch(() => {});
    stopWaiting();
  }
  $("#invite-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", cancel);

  addEventListener("social:beat", load);
  load();
})();
