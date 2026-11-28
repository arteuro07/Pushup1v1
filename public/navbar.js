// Barre de navigation néon (accueil, amis et profil). Absente du duel pour éviter de le quitter par erreur.
(() => {
  const icons = {
    home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v10h5v-6h3v6h5V10"/>',
    duel: '<path d="M13 2 4.5 13.5H11L10 22l8.5-11.5H12z"/>',
    ranking: '<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M7 6H4v1.5A3.5 3.5 0 0 0 7.5 11M17 6h3v1.5a3.5 3.5 0 0 1-3.5 3.5M12 14v4M8 20h8"/>',
    friends: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.7-3.8 3.2-5.6 6.5-5.6s5.8 1.8 6.5 5.6"/><path d="M15.5 4.8a3.5 3.5 0 0 1 0 6.5M18 14.8c2 .8 3.1 2.6 3.5 5.2"/>',
    profile: '<circle cx="12" cy="8" r="4"/><path d="M4.5 21c.8-4.4 3.8-6.5 7.5-6.5s6.7 2.1 7.5 6.5"/>'
  };
  const items = [["home", "ACCUEIL", "/"], ["ranking", "CLASSEMENT", "/profile.html#ranking"], ["duel", "DUEL", "/#jouer"], ["friends", "AMIS", "/amis.html"], ["profile", "PROFIL", "/profile.html"]];
  const onProfile = location.pathname.startsWith("/profile");
  const onFriends = location.pathname.startsWith("/amis");
  const onHome = !onProfile && !onFriends;
  const nav = document.createElement("nav");
  nav.className = "navbar";
  nav.setAttribute("aria-label", "Navigation principale");
  nav.innerHTML = '<span class="nav-glider" aria-hidden="true"></span>' + items.map(([id, label, href]) =>
    `<a class="nav-item nav-${id}" data-nav="${id}" href="${href}"><span class="nav-icon"><svg viewBox="0 0 24 24" aria-hidden="true">${icons[id]}</svg></span><span class="nav-label">${label}</span></a>`).join("");
  document.body.append(nav);
  document.body.classList.add("has-navbar");

  const link = (id) => nav.querySelector(`[data-nav="${id}"]`);
  function select(id) {
    for (const node of nav.querySelectorAll(".nav-item")) {
      const active = node.dataset.nav === id;
      node.classList.toggle("active", active);
      if (active) node.setAttribute("aria-current", "page"); else node.removeAttribute("aria-current");
    }
    const target = link(id), glider = nav.querySelector(".nav-glider");
    glider.style.width = target.offsetWidth + "px";
    glider.style.transform = `translateX(${target.offsetLeft}px)`;
    glider.classList.toggle("on-duel", id === "duel");
  }
  const tab = (name) => document.querySelector(`.tabs button[data-tab="${name}"]`);
  // Bouton de la barre -> onglet du profil
  const tabs = { profile: "stats", ranking: "ranking" };
  const idOf = (name) => Object.keys(tabs).find((id) => tabs[id] === name);
  const hashOf = (id) => (id === "profile" ? "" : "#" + id);
  let current = onFriends ? "friends" : "home";
  if (onProfile) {
    const asked = location.hash.slice(1);
    current = asked === "ranking" ? "ranking" : "profile";
    if (["ranking", "history"].includes(asked)) tab(asked)?.click();
    for (const button of document.querySelectorAll(".tabs button")) button.addEventListener("click", () => {
      current = idOf(button.dataset.tab) || "profile";
      history.replaceState(null, "", button.dataset.tab === "stats" ? location.pathname : "#" + button.dataset.tab);
      select(current);
    });
  }
  const refresh = () => select(document.querySelector("#duel-dialog")?.open ? "duel" : current);
  refresh();
  addEventListener("resize", refresh);
  document.fonts?.ready.then(refresh);

  function ripple(node, event) {
    const box = node.getBoundingClientRect(), wave = document.createElement("i");
    wave.className = "ripple";
    wave.style.left = (event.clientX ? event.clientX - box.left : box.width / 2) + "px";
    wave.style.top = (event.clientY ? event.clientY - box.top : box.height / 2) + "px";
    node.append(wave);
    setTimeout(() => wave.remove(), 600);
  }
  // Onde au toucher sur tous les boutons principaux
  document.addEventListener("pointerdown", (event) => {
    const node = event.target.closest?.(".button, .nav-item, .tabs button");
    if (node && !node.disabled) ripple(node, event);
  });

  const play = () => { select("duel"); document.querySelector("#start-duel")?.click(); };
  document.querySelector("#duel-dialog")?.addEventListener("close", () => select(current));
  let leaving = 0;
  nav.addEventListener("click", (event) => {
    const node = event.target.closest(".nav-item");
    if (!node || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    const id = node.dataset.nav;
    navigator.vibrate?.(12);
    if (onProfile && tabs[id]) { tab(tabs[id])?.click(); return scrollTo({ top: 0, behavior: "smooth" }); }
    if (onHome && id === "duel") return play();
    if (onFriends && id === "friends") return scrollTo({ top: 0, behavior: "smooth" });
    if (onHome && id === "home") { select("home"); return scrollTo({ top: 0, behavior: "smooth" }); }
    // Le curseur glisse jusqu'au bouton avant de changer de page
    select(id);
    clearTimeout(leaving);
    leaving = setTimeout(() => location.assign(node.getAttribute("href")), 220);
  });
  // Retour arrière du navigateur : on remet le curseur à sa place
  addEventListener("pageshow", (event) => { if (event.persisted) select(current); });

  if (onHome && location.hash === "#jouer") {
    history.replaceState(null, "", location.pathname);
    play();
  }
})();
