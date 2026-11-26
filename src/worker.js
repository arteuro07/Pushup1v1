import { DurableObject } from "cloudflare:workers";

const json = (data, status = 200) => Response.json(data, {
  status,
  headers: { "Cache-Control": "no-store" }
});
const fail = (message, status = 400) => json({ ok: false, error: message }, status);
const randomToken = (bytes = 32) => {
  const data = crypto.getRandomValues(new Uint8Array(bytes));
  return Array.from(data, (v) => v.toString(16).padStart(2, "0")).join("");
};
const hash = async (value) => {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (v) => v.toString(16).padStart(2, "0")).join("");
};
async function passwordHash(password, salt) {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: new TextEncoder().encode(salt), iterations: 100000, hash: "SHA-256" }, material, 256);
  return Array.from(new Uint8Array(bits), (v) => v.toString(16).padStart(2, "0")).join("");
}
async function readBody(request) {
  try { return await request.json(); } catch { return null; }
}
async function authenticatedUser(request, env) {
  const token = request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!token || token.length < 40) return null;
  const tokenHash = await hash(token);
  const row = await env.DB.prepare(
    "SELECT u.id, u.username, u.display_name FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?"
  ).bind(tokenHash, new Date().toISOString()).first();
  return row || null;
}
async function handleAuth(request, env, pathname) {
  const body = await readBody(request);
  if (!body || typeof body !== "object") return fail("Corps JSON invalide.");
  if (pathname === "/api/auth/register") {
    const username = String(body.username || "").trim().toLowerCase();
    const displayName = String(body.displayName || username).trim();
    const password = String(body.password || "");
    if (!/^[a-z0-9_]{3,20}$/.test(username)) return fail("Pseudo : 3 à 20 caractères (lettres, chiffres, _).");
    if (displayName.length < 2 || displayName.length > 32) return fail("Nom affiché : 2 à 32 caractères.");
    if (password.length < 10 || password.length > 128) return fail("Mot de passe : 10 à 128 caractères.");
    const exists = await env.DB.prepare("SELECT id FROM users WHERE username = ?").bind(username).first();
    if (exists) return fail("Ce pseudo est déjà utilisé.", 409);
    const id = crypto.randomUUID();
    const salt = randomToken(16);
    const derived = await passwordHash(password, salt);
    try {
      await env.DB.prepare("INSERT INTO users (id, username, display_name, password_salt, password_hash) VALUES (?, ?, ?, ?, ?)")
        .bind(id, username, displayName, salt, derived).run();
    } catch (error) {
      return fail("Impossible de créer ce compte. Le pseudo est peut-être déjà pris.", 409);
    }
    return createSession(env, { id, username, display_name: displayName });
  }
  if (pathname === "/api/auth/login") {
    const username = String(body.username || "").trim().toLowerCase();
    const password = String(body.password || "");
    const user = await env.DB.prepare("SELECT id, username, display_name, password_salt, password_hash FROM users WHERE username = ?").bind(username).first();
    if (!user || !user.password_salt || !user.password_hash) return fail("Identifiants incorrects.", 401);
    const candidate = await passwordHash(password, user.password_salt);
    if (candidate !== user.password_hash) return fail("Identifiants incorrects.", 401);
    return createSession(env, user);
  }
  return fail("Route inconnue.", 404);
}
async function createSession(env, user) {
  const token = randomToken(32);
  const expires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  await env.DB.prepare("INSERT INTO sessions (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)")
    .bind(crypto.randomUUID(), user.id, await hash(token), expires).run();
  return json({ ok: true, token, expiresAt: expires, user: { id: user.id, username: user.username, displayName: user.display_name } }, 201);
}
async function handleMatchmaking(request, env, pathname) {
  const user = await authenticatedUser(request, env);
  if (!user) return fail("Connexion requise pour jouer contre un humain.", 401);
  const stub = env.MATCHMAKER.getByName("global-human-queue");
  const body = request.method === "POST" ? await readBody(request) : {};
  if (pathname === "/api/matchmaking/join" && request.method === "POST") {
    return json(await stub.join({ userId: user.id, username: user.username }));
  }
  if (pathname === "/api/matchmaking/status" && request.method === "GET") {
    return json(await stub.status(user.id));
  }
  if (pathname === "/api/matchmaking/cancel" && request.method === "POST") {
    return json(await stub.cancel(user.id));
  }
  if (pathname === "/api/matchmaking/accept" && request.method === "POST") {
    if (!body || typeof body.matchId !== "string") return fail("matchId manquant.");
    return json(await stub.accept(user.id, body.matchId));
  }
  if (pathname === "/api/duel/leave" && request.method === "POST") {
    return json(await stub.leave(user.id));
  }
  if (pathname === "/api/duel/state" && request.method === "GET") {
    const matchId = new URL(request.url).searchParams.get("matchId");
    if (!matchId) return fail("matchId manquant.");
    return json(await stub.duelState(user.id, matchId));
  }
  if (pathname === "/api/duel/ready" && request.method === "POST") {
    if (!body || typeof body.matchId !== "string") return fail("matchId manquant.");
    return json(await stub.markReady(user.id, body.matchId));
  }
  if (pathname === "/api/duel/score" && request.method === "POST") {
    if (!body || typeof body.matchId !== "string" || !Number.isInteger(body.score)) return fail("Score ou matchId invalide.");
    return json(await stub.updateDuelScore(user.id, body.matchId, body.score));
  }
  return fail("Route inconnue.", 404);
}

export class Matchmaker extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS queue (
        user_id TEXT PRIMARY KEY,
        username TEXT NOT NULL,
        joined_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS matches (
        match_id TEXT PRIMARY KEY,
        player_one TEXT NOT NULL,
        username_one TEXT NOT NULL,
        player_two TEXT NOT NULL,
        username_two TEXT NOT NULL,
        accepted_one INTEGER NOT NULL DEFAULT 0,
        accepted_two INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'found',
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_matches_players ON matches(player_one, player_two, status);
      CREATE TABLE IF NOT EXISTS duel_ready (
        match_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        PRIMARY KEY (match_id, user_id)
      );
      CREATE TABLE IF NOT EXISTS duel_start (
        match_id TEXT PRIMARY KEY,
        start_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS duel_state (
        match_id TEXT PRIMARY KEY,
        score_one INTEGER NOT NULL DEFAULT 0,
        score_two INTEGER NOT NULL DEFAULT 0,
        started_at INTEGER NOT NULL
      );
    `);
  }
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname !== "/api/duel/signal" || request.headers.get("Upgrade") !== "websocket") return new Response("Not found", { status: 404 });
    const userId = request.headers.get("X-PushUp-User");
    const matchId = url.searchParams.get("matchId");
    const match = this.ctx.storage.sql.exec("SELECT * FROM matches WHERE match_id = ?", matchId || "").toArray()[0];
    if (!userId || !match || match.status !== "ready" || (match.player_one !== userId && match.player_two !== userId)) return new Response("Forbidden", { status: 403 });
    for (const old of this.ctx.getWebSockets()) {
      const info = old.deserializeAttachment();
      if (info && info.matchId === matchId && info.userId === userId) {
        old.serializeAttachment(null);
        try { old.close(1000, "reconnexion"); } catch {}
      }
    }
    const pair = new WebSocketPair();
    const client = pair[0], server = pair[1];
    server.serializeAttachment({ userId, matchId, initiator: match.player_one === userId, ready: false });
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client, headers: { "Sec-WebSocket-Protocol": "pushup" } });
  }
  webSocketMessage(socket, message) {
    let data;
    try { if (typeof message !== "string" || message.length > 120000) return; data = JSON.parse(message); } catch { return; }
    if (!data || !["offer", "answer", "candidate", "hello"].includes(data.type)) return;
    const own = socket.deserializeAttachment();
    if (!own) return;
    const peers = this.ctx.getWebSockets().filter((peer) => {
      if (peer === socket) return false;
      const a = peer.deserializeAttachment();
      return a && a.matchId === own.matchId;
    });
    if (data.type === "hello") {
      socket.serializeAttachment({ ...own, ready: true });
      const other = peers.find((peer) => peer.deserializeAttachment().ready);
      if (other) for (const target of [socket, other]) {
        try { target.send(JSON.stringify({ type: "peer-ready", initiator: target.deserializeAttachment().initiator })); } catch {}
      }
      return;
    }
    if (!data.payload || typeof data.payload !== "object") return;
    const packet = JSON.stringify({ type: data.type, payload: data.payload });
    for (const peer of peers) { try { peer.send(packet); } catch {} }
  }
  webSocketClose(socket) {
    try {
      const own = socket.deserializeAttachment();
      for (const peer of this.ctx.getWebSockets()) {
        const a = peer.deserializeAttachment();
        if (a && own && a.matchId === own.matchId) { try { peer.send(JSON.stringify({ type: "peer-left" })); } catch {} }
      }
    } catch {}
  }
  endMatches(userId) {
    this.ctx.storage.sql.exec("UPDATE matches SET status = 'done' WHERE (player_one = ? OR player_two = ?) AND status IN ('found','ready')", userId, userId);
  }
  expireMatches() {
    const now = Date.now();
    this.ctx.storage.sql.exec("UPDATE matches SET status = 'done' WHERE (status = 'found' AND created_at < ?) OR (status = 'ready' AND created_at < ?)", now - 60000, now - 900000);
  }
  async leave(userId) {
    this.ctx.storage.sql.exec("DELETE FROM queue WHERE user_id = ?", userId);
    this.endMatches(userId);
    return { state: "left" };
  }
  async join(player) {
    const now = Date.now();
    this.expireMatches();
    // Une nouvelle recherche termine toujours l'ancien duel de ce joueur.
    this.endMatches(player.userId);
    this.ctx.storage.sql.exec("DELETE FROM queue WHERE joined_at < ? OR user_id = ?", now - 30000, player.userId);
    const existing = this.ctx.storage.sql.exec("SELECT user_id FROM queue WHERE user_id = ?", player.userId).toArray()[0];
    if (!existing) {
      const opponent = this.ctx.storage.sql.exec("SELECT user_id, username FROM queue WHERE user_id != ? ORDER BY joined_at LIMIT 1", player.userId).toArray()[0];
      if (opponent) {
        this.ctx.storage.sql.exec("DELETE FROM queue WHERE user_id IN (?, ?)", player.userId, opponent.user_id);
        const matchId = crypto.randomUUID();
        this.ctx.storage.sql.exec(
          "INSERT INTO matches (match_id, player_one, username_one, player_two, username_two, created_at) VALUES (?, ?, ?, ?, ?, ?)",
          matchId, opponent.user_id, opponent.username, player.userId, player.username, now
        );
        return { state: "found", matchId, opponent: { username: opponent.username, type: "HUMAIN" }, accepted: false };
      }
      this.ctx.storage.sql.exec("INSERT INTO queue (user_id, username, joined_at) VALUES (?, ?, ?)", player.userId, player.username, now);
    }
    return { state: "searching", timeoutSeconds: 25 };
  }
  async status(userId) {
    this.expireMatches();
    const match = this.ctx.storage.sql.exec(
      "SELECT * FROM matches WHERE (player_one = ? OR player_two = ?) AND status IN ('found','ready') ORDER BY created_at DESC LIMIT 1",
      userId, userId
    ).toArray()[0];
    if (match) return this.matchView(match, userId);
    const queued = this.ctx.storage.sql.exec("SELECT user_id FROM queue WHERE user_id = ?", userId).toArray()[0];
    return { state: queued ? "searching" : "idle" };
  }
  async cancel(userId) {
    this.ctx.storage.sql.exec("DELETE FROM queue WHERE user_id = ?", userId);
    return { state: "cancelled" };
  }
  async accept(userId, matchId) {
    const match = this.ctx.storage.sql.exec("SELECT * FROM matches WHERE match_id = ?", matchId).toArray()[0];
    if (!match || (match.player_one !== userId && match.player_two !== userId)) return { state: "not_found" };
    if (match.status === "ready") return this.matchView(match, userId);
    const column = match.player_one === userId ? "accepted_one" : "accepted_two";
    this.ctx.storage.sql.exec("UPDATE matches SET " + column + " = 1 WHERE match_id = ?", matchId);
    const updated = this.ctx.storage.sql.exec("SELECT * FROM matches WHERE match_id = ?", matchId).toArray()[0];
    if (updated.accepted_one && updated.accepted_two) {
      this.ctx.storage.sql.exec("UPDATE matches SET status = 'ready' WHERE match_id = ?", matchId);
      updated.status = "ready";
    }
    return this.matchView(updated, userId);
  }
  async duelState(userId, matchId) {
    const match = this.ctx.storage.sql.exec("SELECT * FROM matches WHERE match_id = ?", matchId).toArray()[0];
    if (!match || match.status !== "ready" || (match.player_one !== userId && match.player_two !== userId)) return { state: "not_ready" };
    this.ctx.storage.sql.exec("INSERT OR IGNORE INTO duel_state (match_id, started_at) VALUES (?, ?)", matchId, Date.now());
    const state = this.ctx.storage.sql.exec("SELECT * FROM duel_state WHERE match_id = ?", matchId).toArray()[0];
    return this.duelView(match, state, userId);
  }
  startRow(matchId) {
    return this.ctx.storage.sql.exec("SELECT start_at FROM duel_start WHERE match_id = ?", matchId).toArray()[0];
  }
  async markReady(userId, matchId) {
    const view = await this.duelState(userId, matchId);
    if (view.state !== "active") return view;
    this.ctx.storage.sql.exec("INSERT OR IGNORE INTO duel_ready (match_id, user_id) VALUES (?, ?)", matchId, userId);
    const ready = this.ctx.storage.sql.exec("SELECT user_id FROM duel_ready WHERE match_id = ?", matchId).toArray().length;
    if (ready >= 2) this.ctx.storage.sql.exec("INSERT OR IGNORE INTO duel_start (match_id, start_at) VALUES (?, ?)", matchId, Date.now() + 8000);
    return this.duelState(userId, matchId);
  }
  async updateDuelScore(userId, matchId, score) {
    if (!Number.isInteger(score) || score < 0 || score > 9999) return { state: "invalid_score" };
    const match = this.ctx.storage.sql.exec("SELECT * FROM matches WHERE match_id = ?", matchId).toArray()[0];
    if (!match || match.status !== "ready" || (match.player_one !== userId && match.player_two !== userId)) return { state: "not_ready" };
    this.ctx.storage.sql.exec("INSERT OR IGNORE INTO duel_state (match_id, started_at) VALUES (?, ?)", matchId, Date.now());
    const start = this.startRow(matchId);
    if (!start || Date.now() < start.start_at) return this.duelState(userId, matchId);
    const column = match.player_one === userId ? "score_one" : "score_two";
    this.ctx.storage.sql.exec("UPDATE duel_state SET " + column + " = MAX(" + column + ", ?) WHERE match_id = ?", score, matchId);
    const state = this.ctx.storage.sql.exec("SELECT * FROM duel_state WHERE match_id = ?", matchId).toArray()[0];
    return this.duelView(match, state, userId);
  }
  duelView(match, state, userId) {
    const first = match.player_one === userId;
    return {
      state: "active",
      matchId: match.match_id,
      you: { username: first ? match.username_one : match.username_two, score: first ? state.score_one : state.score_two },
      opponent: { username: first ? match.username_two : match.username_one, score: first ? state.score_two : state.score_one, type: "HUMAIN" },
      startedAt: state.started_at,
      startsIn: this.startRow(match.match_id) ? this.startRow(match.match_id).start_at - Date.now() : null
    };
  }
  matchView(match, userId) {
    const first = match.player_one === userId;
    return {
      state: match.status === "ready" ? "ready" : "found",
      matchId: match.match_id,
      opponent: { username: first ? match.username_two : match.username_one, type: "HUMAIN" },
      accepted: first ? Boolean(match.accepted_one) : Boolean(match.accepted_two),
      bothAccepted: Boolean(match.accepted_one && match.accepted_two)
    };
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/health") {
      let database = "unavailable";
      try { await env.DB.prepare("SELECT 1 AS ok").first(); database = "connected"; }
      catch (error) { console.error("D1 health check failed:", error); }
      return json({ ok: database === "connected", app: "PushUp 2.0", mode: "web-first", database, matchmaking: "human-queue-v1", timestamp: new Date().toISOString() });
    }
    if (url.pathname === "/api/auth/register" || url.pathname === "/api/auth/login") {
      if (request.method !== "POST") return fail("Méthode non autorisée.", 405);
      try {
        return await handleAuth(request, env, url.pathname);
      } catch (error) {
        console.error("PushUp auth failure:", url.pathname, error?.stack || error);
        return fail("Erreur interne d'authentification. Réessaie dans un instant.", 500);
      }
    }
    if (url.pathname === "/api/auth/me" && request.method === "GET") {
      const user = await authenticatedUser(request, env);
      return user ? json({ ok: true, user: { id: user.id, username: user.username, displayName: user.display_name } }) : fail("Connexion requise.", 401);
    }
    if (url.pathname === "/api/duel/signal" && request.method === "GET") {
      const protocols = (request.headers.get("Sec-WebSocket-Protocol") || "").split(",").map((p) => p.trim());
      const authRequest = new Request(request.url, { headers: { Authorization: "Bearer " + (protocols[0] === "pushup" ? protocols[1] || "" : "") } });
      const user = await authenticatedUser(authRequest, env);
      if (!user) return fail("Connexion requise.", 401);
      const stub = env.MATCHMAKER.getByName("global-human-queue");
      const headers = new Headers(request.headers);
      headers.set("X-PushUp-User", user.id);
      return stub.fetch(new Request(request, { headers }));
    }
    if (url.pathname.startsWith("/api/matchmaking/") || url.pathname.startsWith("/api/duel/")) {
      if (request.method !== "GET" && request.method !== "POST") return fail("Méthode non autorisée.", 405);
      return handleMatchmaking(request, env, url.pathname);
    }
    return env.ASSETS.fetch(request);
  }
};
