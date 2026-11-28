// Écran d'inscription / connexion. Les règles ci-dessous sont les mêmes que celles du serveur.
(() => {
  const $ = (s) => document.querySelector(s);
  const params = new URLSearchParams(location.search);
  // Destinations autorisées après connexion : jamais une adresse libre venant du lien
  const tab = ["ranking", "history"].includes(params.get("onglet")) ? "#" + params.get("onglet") : "";
  const target = { duel: "/#jouer", profil: "/profile.html" + tab, amis: "/amis.html" }[params.get("retour")] || "/";
  let mode = params.get("mode") === "connexion" ? "login" : "register";
  let busy = false;
  const touched = new Set();

  const fields = {
    username: (v) => {
      if (/^[a-z0-9_]{3,20}$/.test(v)) return [true, mode === "register" ? "Format correct." : ""];
      return [false, "3 à 20 caractères : lettres sans accent, chiffres ou _"];
    },
    display: (v) => {
      const name = v.trim();
      if (!name) return [true, "Vide = ton pseudo sera affiché."];
      return name.length >= 2 ? [true, ""] : [false, "2 caractères minimum."];
    },
    password: (v) => {
      if (mode === "login") return [v.length > 0, v ? "" : "Entre ton mot de passe."];
      if (v.length < 10) return [false, v ? `Encore ${10 - v.length} caractère${10 - v.length > 1 ? "s" : ""}.` : "10 caractères minimum."];
      return [true, ["", "Accepté, mais facile à deviner.", "Correct.", "Solide 💪"][strength(v)]];
    },
    confirm: (v) => {
      if (!v) return [false, "Retape le même mot de passe."];
      return v === $("#password").value ? [true, "Les deux sont identiques."] : [false, "Les mots de passe sont différents."];
    }
  };
  const active = () => (mode === "register" ? ["username", "display", "password", "confirm"] : ["username", "password"]);

  function strength(v) {
    if (v.length < 10) return v ? 1 : 0;
    if (new Set(v).size < 5 || /^\d+$/.test(v)) return 1;
    const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^a-zA-Z0-9]/].filter((r) => r.test(v)).length;
    return v.length >= 14 || kinds >= 3 ? 3 : 2;
  }

  // Affiche l'état d'un champ ; une erreur n'apparaît qu'après être passé dessus
  function paint(name) {
    const input = $("#" + name), box = input.closest(".field");
    const [ok, text] = fields[name](input.value);
    const show = touched.has(name);
    const quiet = mode === "login" || (name === "display" && !input.value.trim());
    box.classList.toggle("ok", show && ok && !quiet);
    box.classList.toggle("bad", show && !ok);
    input.setAttribute("aria-invalid", String(show && !ok));
    const hint = { username: mode === "register" ? "Unique. C’est lui qui sert à te connecter." : "", password: mode === "register" ? "10 caractères minimum." : "", display: "Vide = ton pseudo sera affiché.", confirm: "" }[name];
    $(`#${name}-help`).textContent = show ? text : hint;
    return ok;
  }

  function setMode(next) {
    mode = next;
    touched.clear();
    const register = mode === "register";
    $(".signup").classList.toggle("mode-login", !register);
    for (const button of document.querySelectorAll(".modes button")) button.setAttribute("aria-pressed", String(button.dataset.mode === mode));
    $("#title").innerHTML = register ? "REJOINS <em>L’ARÈNE</em>" : "BON <em>RETOUR</em>";
    $("#intro").textContent = params.get("retour") === "duel" ? (register ? "Crée ton compte, puis ton duel démarre." : "Connecte-toi, puis ton duel démarre.") : (register ? "Un compte gratuit pour défier des joueurs et garder tes scores." : "Retrouve tes scores et repars au combat.");
    $("#submit").textContent = register ? "CRÉER MON COMPTE" : "SE CONNECTER";
    $("#password").autocomplete = register ? "new-password" : "current-password";
    $("#password").enterKeyHint = register ? "next" : "done";
    $("#confirm").value = "";
    $("#error").textContent = "";
    document.title = "PushUp 2.0 — " + (register ? "Inscription" : "Connexion");
    ["username", "display", "password", "confirm"].forEach(paint);
    paintStrength();
  }
  function paintStrength() { $("#strength").dataset.level = strength($("#password").value); }

  for (const name of Object.keys(fields)) {
    const input = $("#" + name);
    input.addEventListener("input", () => {
      if (name === "username" && input.value !== input.value.toLowerCase()) {
        const at = input.selectionStart;
        input.value = input.value.toLowerCase();
        input.setSelectionRange(at, at);
      }
      $("#error").textContent = "";
      if (mode === "register" && (name === "password" || (name === "confirm" && fields.confirm(input.value)[0]))) touched.add(name);
      if (touched.has(name)) paint(name);
      if (name === "password") { paintStrength(); if (touched.has("confirm")) paint("confirm"); }
    });
    input.addEventListener("blur", () => { if (input.value && mode === "register") { touched.add(name); paint(name); } });
  }
  $("#eye").addEventListener("click", () => {
    const show = $("#password").type === "password";
    $("#password").type = $("#confirm").type = show ? "text" : "password";
    $("#eye").textContent = show ? "CACHER" : "VOIR";
    $("#eye").setAttribute("aria-pressed", String(show));
  });
  for (const button of document.querySelectorAll(".modes button")) button.addEventListener("click", () => { if (!busy && button.dataset.mode !== mode) setMode(button.dataset.mode); });

  $("#form").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy) return;
    let first = null;
    for (const name of active()) {
      touched.add(name);
      if (!paint(name) && !first) first = name;
    }
    if (first) return $("#" + first).focus();
    busy = true;
    const label = $("#submit").textContent;
    $("#submit").disabled = true;
    $("#submit").textContent = "UN INSTANT…";
    $("#error").textContent = "";
    try {
      const username = $("#username").value.trim();
      const body = { username, password: $("#password").value };
      if (mode === "register") body.displayName = $("#display").value.trim() || username;
      const response = await fetch("/api/auth/" + mode, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
        .catch(() => { throw new Error("Pas de connexion. Vérifie ton Internet puis réessaie."); });
      const data = await response.json().catch(() => ({}));
      if (response.status === 409) {
        $("#username").closest(".field").classList.remove("ok");
        $("#username").closest(".field").classList.add("bad");
        $("#username-help").textContent = "Ce pseudo est déjà pris. Essaie-en un autre.";
        $("#username").focus();
      } else if (!response.ok || !data.token) {
        throw new Error(data.error || "Erreur du serveur (" + response.status + ").");
      } else {
        try { localStorage.setItem("pushup_token", data.token); }
        catch { throw new Error("Ton navigateur bloque l’enregistrement. Quitte la navigation privée puis réessaie."); }
        $("#submit").textContent = "BIENVENUE ✓";
        // replace : le bouton retour ne ramène pas sur le formulaire
        location.replace(target);
        return;
      }
    } catch (error) {
      $("#error").textContent = error.message;
    }
    busy = false;
    $("#submit").disabled = false;
    $("#submit").textContent = label;
  });

  setMode(mode);

  // Déjà connecté ? On le dit au lieu de proposer un second compte
  let token = "";
  try { token = localStorage.getItem("pushup_token") || ""; } catch {}
  if (token) {
    fetch("/api/auth/me", { headers: { Authorization: "Bearer " + token } }).then(async (response) => {
      if (response.status === 401) return localStorage.removeItem("pushup_token");
      if (!response.ok) return;
      const { user } = await response.json();
      $("#connected-name").textContent = user.displayName + " (@" + user.username + ")";
      $("#continue").href = target;
      $("#connected").hidden = false;
      $("#account").hidden = true;
      $("#intro").hidden = true;
    }).catch(() => {});
  }
  $("#switch-account").addEventListener("click", () => {
    localStorage.removeItem("pushup_token");
    $("#connected").hidden = true;
    $("#account").hidden = false;
    $("#intro").hidden = false;
    setMode("login");
  });
  // Retour arrière : le bouton ne doit pas rester bloqué
  addEventListener("pageshow", (event) => { if (event.persisted) location.reload(); });
})();
