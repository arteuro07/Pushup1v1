import { DurableObject } from "cloudflare:workers";
import { handleSocial } from "./social.js";

const DUEL_MS = 60000, GRACE_MS = 2500;
const ACTIVITIES = ["pushup", "squat", "reflex"];
const activityOf = (value) => (ACTIVITIES.includes(value) ? value : "pushup");
// Réflexe : 5 manches de 5 s ; le signal tombe entre 1,5 et 3,2 s, avec 1,5 s pour réagir
const ROUNDS = 5, ROUND_MS = 5000, REACT_MIN = 100, REACT_MAX = 1500;
const durationOf = (activity) => (activity === "reflex" ? ROUNDS * ROUND_MS : DUEL_MS);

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
function challengePeriods(now = new Date()) {
  const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const dayEnd = new Date(dayStart.getTime() + 86400000);
  const weekday = (dayStart.getUTCDay() + 6) % 7;
  const weekStart = new Date(dayStart.getTime() - weekday * 86400000);
  const weekEnd = new Date(weekStart.getTime() + 7 * 86400000);
  const sqlTime = (date) => date.toISOString().slice(0, 19).replace("T", " ");
  return {
    daily: { key: "D:" + dayStart.toISOString().slice(0, 10), start: sqlTime(dayStart), end: sqlTime(dayEnd), resetAt: dayEnd.toISOString() },
    weekly: { key: "W:" + weekStart.toISOString().slice(0, 10), start: sqlTime(weekStart), end: sqlTime(weekEnd), resetAt: weekEnd.toISOString() }
  };
}
const CHALLENGE_DEFINITIONS = {
  daily: [
    { id: "daily_duels", title: "Premier affrontement", description: "Termine 1 duel, contre un humain ou une IA.", metric: "duels", target: 1, rewardXp: 40, icon: "⚔️" },
    { id: "daily_wins", title: "À la victoire", description: "Remporte 1 duel, contre un humain ou une IA.", metric: "wins", target: 1, rewardXp: 50, icon: "🏆" },
    { id: "daily_pushups", title: "Série de pompes", description: "Cumule 20 pompes en duel, contre un humain ou une IA.", metric: "pushups", target: 20, rewardXp: 35, icon: "💪" }
  ],
  weekly: [
    { id: "weekly_duels", title: "Régularité", description: "Termine 5 duels, contre des humains ou des IA.", metric: "duels", target: 5, rewardXp: 100, icon: "🛡️" },
    { id: "weekly_wins", title: "Domination", description: "Remporte 3 duels, contre des humains ou des IA.", metric: "wins", target: 3, rewardXp: 120, icon: "🥇" },
    { id: "weekly_pushups", title: "Force de la semaine", description: "Cumule 100 pompes en duel, contre des humains ou des IA.", metric: "pushups", target: 100, rewardXp: 100, icon: "🔥" }
  ]
};
async function getChallengeSnapshot(env, userId, now = new Date()) {
  const periods = challengePeriods(now);
  const [dailyStats, weeklyStats, claims] = await Promise.all([
    env.DB.prepare("SELECT COUNT(*) AS duels, COALESCE(SUM(outcome = 'win'), 0) AS wins, COALESCE(SUM(CASE WHEN activity = 'pushup' THEN score ELSE 0 END), 0) AS pushups FROM duel_results WHERE user_id = ? AND created_at >= ? AND created_at < ?")
      .bind(userId, periods.daily.start, periods.daily.end).first(),
    env.DB.prepare("SELECT COUNT(*) AS duels, COALESCE(SUM(outcome = 'win'), 0) AS wins, COALESCE(SUM(CASE WHEN activity = 'pushup' THEN score ELSE 0 END), 0) AS pushups FROM duel_results WHERE user_id = ? AND created_at >= ? AND created_at < ?")
      .bind(userId, periods.weekly.start, periods.weekly.end).first(),
    env.DB.prepare("SELECT challenge_id, period_key FROM challenge_claims WHERE user_id = ? AND period_key IN (?, ?)")
      .bind(userId, periods.daily.key, periods.weekly.key).all()
  ]);
  const claimed = new Set((claims.results || []).map((row) => row.challenge_id + ":" + row.period_key));
  const build = (type, stats) => CHALLENGE_DEFINITIONS[type].map((definition) => {
    const progress = Number(stats?.[definition.metric]) || 0;
    const period = periods[type];
    const isClaimed = claimed.has(definition.id + ":" + period.key);
    return { ...definition, progress: Math.min(progress, definition.target), completed: progress >= definition.target, claimed: isClaimed, canClaim: progress >= definition.target && !isClaimed, periodKey: period.key, resetAt: period.resetAt };
  });
  return { daily: build("daily", dailyStats), weekly: build("weekly", weeklyStats), resetsAt: { daily: periods.daily.resetAt, weekly: periods.weekly.resetAt } };
}
async function handleChallenges(request, env, pathname) {
  const user = await authenticatedUser(request, env);
  if (!user) return fail("Connexion requise.", 401);
  if (pathname === "/api/me/challenges" && request.method === "GET") {
    return json({ ok: true, ...(await getChallengeSnapshot(env, user.id)) });
  }
  if (pathname === "/api/me/challenges/claim" && request.method === "POST") {
    const body = await readBody(request);
    if (!body || typeof body.id !== "string" || typeof body.periodKey !== "string") return fail("Défi invalide.");
    const snapshot = await getChallengeSnapshot(env, user.id);
    const challenge = [...snapshot.daily, ...snapshot.weekly].find((item) => item.id === body.id && item.periodKey === body.periodKey);
    if (!challenge) return fail("Ce défi n'est plus actif.", 409);
    if (!challenge.completed) return fail("Défi pas encore terminé.", 409);
    if (challenge.claimed) return fail("Récompense déjà récupérée.", 409);
    const result = await env.DB.prepare("INSERT OR IGNORE INTO challenge_claims (user_id, challenge_id, period_key, xp) VALUES (?, ?, ?, ?)")
      .bind(user.id, challenge.id, challenge.periodKey, challenge.rewardXp).run();
    if (!result.meta?.changes) return fail("Récompense déjà récupérée.", 409);
    return json({ ok: true, rewardXp: challenge.rewardXp, challenges: await getChallengeSnapshot(env, user.id) });
  }
  return fail("Route inconnue.", 404);
}
async function chooseAiOpponent(env, userId, activity) {
  const [career, recent] = await Promise.all([
    env.DB.prepare("SELECT COUNT(*) AS duels FROM duel_results WHERE user_id = ?").bind(userId).first(),
    env.DB.prepare(
      "SELECT COUNT(*) AS duels, COALESCE(SUM(outcome = 'win'), 0) AS wins FROM (SELECT outcome FROM duel_results WHERE user_id = ? ORDER BY created_at DESC, match_id DESC LIMIT 10)"
    ).bind(userId).first()
  ]);
  const duels = Number(career?.duels) || 0;
  const recentDuels = Number(recent?.duels) || 0;
  const recentWins = Number(recent?.wins) || 0;
  const winRate = recentDuels ? recentWins / recentDuels : 0;
  let level = "DÉBUTANT";
  if (duels >= 3 && recentWins >= 2) level = "INTERMÉDIAIRE";
  if (duels >= 8 && winRate >= 0.6) level = "DIFFICILE";
  if (duels >= 15 && winRate >= 0.75) level = "EXPERT";
  const profiles = {
    "DÉBUTANT": { detail: "Rythme accessible", reps: 8, squats: 15, ms: 520, names: ["NOVA-742", "PULSE-018", "ECHO-306"] },
    "INTERMÉDIAIRE": { detail: "Rythme équilibré", reps: 15, squats: 24, ms: 430, names: ["IRON-WOLF", "VORTEX-21", "BLAZE-604"] },
    "DIFFICILE": { detail: "Rythme intense", reps: 25, squats: 33, ms: 350, names: ["TITAN-X9", "FURY-808", "RAVEN-77"] },
    "EXPERT": { detail: "Défi d'élite", reps: 35, squats: 42, ms: 290, names: ["SHADOW-51", "APEX-900", "ZERO-13"] }
  };
  const profile = profiles[level];
  const name = profile.names[Math.floor(Math.random() * profile.names.length)];
  return { name, level, detail: profile.detail, reps: profile.reps, squats: profile.squats, ms: profile.ms, activity: activityOf(activity), playerDuels: duels, winRate: Math.round(winRate * 100) };
}
async function handleProfile(request, env, pathname) {
  const user = await authenticatedUser(request, env);
  if (!user) return fail("Connexion requise.", 401);
  if (pathname === "/api/ai/opponent" && request.method === "GET") {
    const activity = activityOf(new URL(request.url).searchParams.get("activity"));
    return json({ ok: true, opponent: await chooseAiOpponent(env, user.id, activity) });
  }
  if (pathname === "/api/me/stats" && request.method === "GET") {
    const stats = await env.DB.prepare("SELECT COUNT(*) AS duels, COALESCE(SUM(outcome = 'win'), 0) AS wins, COALESCE(SUM(outcome = 'loss'), 0) AS losses, COALESCE(SUM(outcome = 'draw'), 0) AS draws, COALESCE(SUM(CASE WHEN activity = 'pushup' THEN score END), 0) AS total, COALESCE(MAX(CASE WHEN activity = 'pushup' THEN score END), 0) AS best, COALESCE(SUM(CASE WHEN activity = 'squat' THEN score END), 0) AS squatTotal, COALESCE(MAX(CASE WHEN activity = 'squat' THEN score END), 0) AS squatBest, COALESCE(SUM(activity = 'reflex' AND outcome = 'win'), 0) AS reflexWins FROM duel_results WHERE user_id = ?").bind(user.id).first();
    const history = await env.DB.prepare("SELECT activity, opponent_name, opponent_type, score, opponent_score, outcome, forfeit, created_at FROM duel_results WHERE user_id = ? ORDER BY created_at DESC LIMIT 20").bind(user.id).all();

    // Progression agrégée en SQL pour éviter de charger tout l'historique d'un joueur.
    // Les duels contre l'IA ne donnent pas d'XP compétitive.
    const competitiveStats = await env.DB.prepare(
      "SELECT COUNT(*) AS duels, COALESCE(SUM(outcome = 'win'), 0) AS wins, COALESCE(SUM(CASE WHEN outcome = 'win' THEN 50 WHEN outcome = 'draw' THEN 25 ELSE 10 END), 0) AS xp, COALESCE(SUM(CASE WHEN activity = 'pushup' THEN score ELSE 0 END), 0) AS pushup_total, MAX(activity = 'pushup') AS has_pushup, MAX(activity = 'squat') AS has_squat, MAX(activity = 'reflex') AS has_reflex FROM duel_results WHERE user_id = ? AND opponent_type = 'human'"
    ).bind(user.id).first();
    const humanDuels = Number(competitiveStats?.duels) || 0;
    const humanWins = Number(competitiveStats?.wins) || 0;
    const pushupTotal = Number(competitiveStats?.pushup_total) || 0;
    const activitiesCount = [competitiveStats?.has_pushup, competitiveStats?.has_squat, competitiveStats?.has_reflex].filter(Boolean).length;
    const recentCompetitive = await env.DB.prepare(
      "SELECT outcome FROM duel_results WHERE user_id = ? AND opponent_type = 'human' ORDER BY created_at DESC, match_id DESC LIMIT 3"
    ).bind(user.id).all();
    let currentWinStreak = 0;
    for (const result of recentCompetitive.results || []) {
      if (result.outcome !== "win") break;
      currentWinStreak++;
    }
    const claimedChallengeXp = await env.DB.prepare("SELECT COALESCE(SUM(xp), 0) AS xp FROM challenge_claims WHERE user_id = ?").bind(user.id).first();
    const xp = (Number(competitiveStats?.xp) || 0) + (Number(claimedChallengeXp?.xp) || 0);
    const achievements = [
      { id: "first_duel", title: "Premier combat", description: "Terminer ton premier duel humain.", icon: "⚔️", progress: Math.min(humanDuels, 1), target: 1 },
      { id: "first_win", title: "Première victoire", description: "Remporter ton premier duel humain.", icon: "🏆", progress: Math.min(humanWins, 1), target: 1 },
      { id: "five_wins", title: "Gagnant confirmé", description: "Remporter 5 duels humains.", icon: "🥇", progress: Math.min(humanWins, 5), target: 5 },
      { id: "ten_duels", title: "Combattant régulier", description: "Terminer 10 duels humains.", icon: "🛡️", progress: Math.min(humanDuels, 10), target: 10 },
      { id: "win_streak_3", title: "En série", description: "Gagner 3 duels humains à la suite.", icon: "🔥", progress: Math.min(currentWinStreak, 3), target: 3 },
      { id: "pushup_100", title: "Force brute", description: "Cumuler 100 pompes en duel humain.", icon: "💪", progress: Math.min(pushupTotal, 100), target: 100 },
      { id: "triple_threat", title: "Athlète complet", description: "Jouer aux 3 activités contre des humains.", icon: "🎯", progress: activitiesCount, target: 3 }
    ].map((item) => ({ ...item, unlocked: item.progress >= item.target }));
    const progression = {
      xp,
      level: Math.floor(xp / 100) + 1,
      levelProgress: xp % 100,
      xpToNextLevel: 100 - (xp % 100),
      humanDuels,
      currentWinStreak,
      achievements
    };
    return json({ ok: true, user: { username: user.username, displayName: user.display_name }, stats, history: history.results, progression });
  }
  if (pathname === "/api/leaderboard" && request.method === "GET") {
    // Seuls les duels contre des humains comptent.
    const rows = await env.DB.prepare("SELECT u.username, SUM(r.outcome = 'win') AS wins, COUNT(*) AS duels, COALESCE(SUM(CASE WHEN r.activity = 'pushup' THEN r.score END), 0) AS total, COALESCE(MAX(CASE WHEN r.activity = 'pushup' THEN r.score END), 0) AS best FROM duel_results r JOIN users u ON u.id = r.user_id WHERE r.opponent_type = 'human' GROUP BY u.id ORDER BY wins DESC, total DESC, u.username LIMIT 20").all();
    return json({ ok: true, you: user.username, players: rows.results });
  }
  if (pathname === "/api/results/ai" && request.method === "POST") {
    const body = await readBody(request);
    const valid = (n) => Number.isInteger(n) && n >= 0 && n <= 100;
    if (!body || !/^[a-zA-Z0-9-]{8,64}$/.test(body.id || "") || !/^[A-Z0-9-]{2,20}$/.test(body.name || "") || !valid(body.score) || !valid(body.opponentScore)) return fail("Résultat invalide.");
    const outcome = body.score > body.opponentScore ? "win" : body.score < body.opponentScore ? "loss" : "draw";
    await env.DB.prepare("INSERT OR IGNORE INTO duel_results (match_id, user_id, opponent_name, opponent_type, score, opponent_score, outcome, activity) VALUES (?, ?, ?, 'ai', ?, ?, ?, ?)").bind("ai-" + body.id, user.id, body.name, body.score, body.opponentScore, outcome, activityOf(body.activity)).run();
    return json({ ok: true });
  }
  return fail("Route inconnue.", 404);
}
async function handleMatchmaking(request, env, pathname) {
  const user = await authenticatedUser(request, env);
  if (!user) return fail("Connexion requise pour jouer contre un humain.", 401);
  const stub = env.MATCHMAKER.getByName("global-human-queue");
  const body = request.method === "POST" ? await readBody(request) : {};
  if (pathname === "/api/matchmaking/join" && request.method === "POST") {
    return json(await stub.join({ userId: user.id, username: user.username, activity: activityOf(body?.activity) }));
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
  if (pathname === "/api/duel/reflex" && request.method === "POST") {
    if (!body || typeof body.matchId !== "string" || !Number.isInteger(body.round) || !Number.isInteger(body.ms)) return fail("Réaction invalide.");
    return json(await stub.reflexTap(user.id, body.matchId, body.round, body.ms));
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
      CREATE TABLE IF NOT EXISTS duel_final (
        match_id TEXT PRIMARY KEY,
        score_one INTEGER NOT NULL,
        score_two INTEGER NOT NULL,
        forfeit_user TEXT,
        saved INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS duel_state (
        match_id TEXT PRIMARY KEY,
        score_one INTEGER NOT NULL DEFAULT 0,
        score_two INTEGER NOT NULL DEFAULT 0,
        started_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS invites (
        invite_id TEXT PRIMARY KEY,
        from_id TEXT NOT NULL,
        from_name TEXT NOT NULL,
        to_id TEXT NOT NULL,
        to_name TEXT NOT NULL,
        activity TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        match_id TEXT,
        created_at INTEGER NOT NULL,
        seen_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS reflex_plan (
        match_id TEXT PRIMARY KEY,
        delays TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS reflex_taps (
        match_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        round INTEGER NOT NULL,
        ms INTEGER NOT NULL,
        PRIMARY KEY (match_id, user_id, round)
      );
    `);
    for (const table of ["queue", "matches"]) {
      const columns = this.ctx.storage.sql.exec("SELECT name FROM pragma_table_info('" + table + "')").toArray().map((c) => c.name);
      if (!columns.includes("activity")) this.ctx.storage.sql.exec("ALTER TABLE " + table + " ADD COLUMN activity TEXT NOT NULL DEFAULT 'pushup'");
    }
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
  async endMatches(userId) {
    const open = this.ctx.storage.sql.exec("SELECT * FROM matches WHERE (player_one = ? OR player_two = ?) AND status IN ('found','ready')", userId, userId).toArray();
    for (const match of open) {
      this.ctx.storage.sql.exec("UPDATE matches SET status = 'done' WHERE match_id = ?", match.match_id);
      const start = this.startRow(match.match_id);
      const now = Date.now();
      // Quitter pendant le chrono = forfait ; après le chrono = résultat normal.
      if (start && now >= start.start_at) await this.finalize(match, now < start.start_at + durationOf(match.activity) ? userId : null);
    }
  }
  finalRow(matchId) {
    return this.ctx.storage.sql.exec("SELECT * FROM duel_final WHERE match_id = ?", matchId).toArray()[0];
  }
  outcome(match, final, userId) {
    if (final.forfeit_user) return final.forfeit_user === userId ? "loss" : "win";
    const mine = match.player_one === userId ? final.score_one : final.score_two;
    const theirs = match.player_one === userId ? final.score_two : final.score_one;
    return mine > theirs ? "win" : mine < theirs ? "loss" : "draw";
  }
  async finalize(match, forfeitUser) {
    const id = match.match_id;
    if (!this.finalRow(id)) {
      this.ctx.storage.sql.exec("INSERT OR IGNORE INTO duel_state (match_id, started_at) VALUES (?, ?)", id, Date.now());
      if (match.activity === "reflex") this.reflexRounds(match);
      this.ctx.storage.sql.exec("INSERT INTO duel_final (match_id, score_one, score_two, forfeit_user) SELECT match_id, score_one, score_two, ? FROM duel_state WHERE match_id = ?", forfeitUser, id);
      this.ctx.storage.sql.exec("UPDATE matches SET status = 'done' WHERE match_id = ?", id);
    }
    await this.saveResult(match);
  }
  async saveResult(match) {
    const final = this.finalRow(match.match_id);
    if (!final || final.saved) return;
    const insert = this.env.DB.prepare("INSERT OR IGNORE INTO duel_results (match_id, user_id, opponent_name, opponent_type, score, opponent_score, outcome, forfeit, activity) VALUES (?, ?, ?, 'human', ?, ?, ?, ?, ?)");
    try {
      await this.env.DB.batch([
        insert.bind(match.match_id, match.player_one, match.username_two, final.score_one, final.score_two, this.outcome(match, final, match.player_one), final.forfeit_user ? 1 : 0, match.activity),
        insert.bind(match.match_id, match.player_two, match.username_one, final.score_two, final.score_one, this.outcome(match, final, match.player_two), final.forfeit_user ? 1 : 0, match.activity)
      ]);
      this.ctx.storage.sql.exec("UPDATE duel_final SET saved = 1 WHERE match_id = ?", match.match_id);
    } catch (error) {
      console.error("Enregistrement du résultat impossible:", error);
      await this.ctx.storage.setAlarm(Date.now() + 30000);
    }
  }
  runningMatches() {
    return this.ctx.storage.sql.exec("SELECT m.*, s.start_at FROM matches m JOIN duel_start s ON s.match_id = m.match_id WHERE m.status = 'ready'").toArray();
  }
  async scheduleAlarm() {
    const ends = this.runningMatches().map((m) => m.start_at + durationOf(m.activity) + GRACE_MS);
    if (ends.length) await this.ctx.storage.setAlarm(Math.max(Date.now() + 1000, Math.min(...ends)));
  }
  // Termine et enregistre les duels même si les deux joueurs ferment la page.
  async alarm() {
    const due = this.runningMatches().filter((m) => Date.now() >= m.start_at + durationOf(m.activity) + GRACE_MS);
    for (const match of due) await this.finalize(match, null);
    const unsaved = this.ctx.storage.sql.exec("SELECT m.* FROM matches m JOIN duel_final f ON f.match_id = m.match_id WHERE f.saved = 0").toArray();
    for (const match of unsaved) await this.saveResult(match);
    await this.scheduleAlarm();
  }
  expireMatches() {
    const now = Date.now();
    this.ctx.storage.sql.exec("UPDATE matches SET status = 'done' WHERE (status = 'found' AND created_at < ?) OR (status = 'ready' AND created_at < ?)", now - 60000, now - 900000);
  }
  async leave(userId) {
    this.ctx.storage.sql.exec("DELETE FROM queue WHERE user_id = ?", userId);
    await this.endMatches(userId);
    return { state: "left" };
  }
  async join(player) {
    const now = Date.now();
    this.expireMatches();
    // Une nouvelle recherche termine toujours l'ancien duel de ce joueur.
    await this.endMatches(player.userId);
    this.ctx.storage.sql.exec("DELETE FROM queue WHERE joined_at < ? OR user_id = ?", now - 30000, player.userId);
    const existing = this.ctx.storage.sql.exec("SELECT user_id FROM queue WHERE user_id = ?", player.userId).toArray()[0];
    if (!existing) {
      const opponent = this.ctx.storage.sql.exec("SELECT user_id, username FROM queue WHERE user_id != ? AND activity = ? ORDER BY joined_at LIMIT 1", player.userId, player.activity).toArray()[0];
      if (opponent) {
        this.ctx.storage.sql.exec("DELETE FROM queue WHERE user_id IN (?, ?)", player.userId, opponent.user_id);
        const matchId = crypto.randomUUID();
        this.ctx.storage.sql.exec(
          "INSERT INTO matches (match_id, player_one, username_one, player_two, username_two, created_at, activity) VALUES (?, ?, ?, ?, ?, ?, ?)",
          matchId, opponent.user_id, opponent.username, player.userId, player.username, now, player.activity
        );
        return { state: "found", matchId, activity: player.activity, opponent: { username: opponent.username, type: "HUMAIN" }, accepted: false };
      }
      this.ctx.storage.sql.exec("INSERT INTO queue (user_id, username, joined_at, activity) VALUES (?, ?, ?, ?)", player.userId, player.username, now, player.activity);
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
    if (!match || match.player_one !== userId && match.player_two !== userId) return { state: "not_ready" };
    const start = this.startRow(matchId);
    if (match.status === "ready" && start && Date.now() >= start.start_at + durationOf(match.activity) + GRACE_MS) await this.finalize(match, null);
    else if (match.status !== "ready" && !this.finalRow(matchId)) return { state: "not_ready" };
    this.ctx.storage.sql.exec("INSERT OR IGNORE INTO duel_state (match_id, started_at) VALUES (?, ?)", matchId, Date.now());
    if (match.activity === "reflex" && !this.finalRow(matchId)) this.reflexRounds(match);
    const state = this.ctx.storage.sql.exec("SELECT * FROM duel_state WHERE match_id = ?", matchId).toArray()[0];
    return this.duelView(match, state, userId);
  }
  // Manches terminées (les deux ont répondu, ou la manche est passée) et score en manches gagnées
  reflexRounds(match, over = false) {
    const start = this.startRow(match.match_id);
    if (!start) return [];
    const taps = this.ctx.storage.sql.exec("SELECT user_id, round, ms FROM reflex_taps WHERE match_id = ?", match.match_id).toArray();
    const done = [], score = [0, 0];
    for (let round = 0; round < ROUNDS; round++) {
      const [one, two] = [match.player_one, match.player_two].map((id) => taps.find((t) => t.user_id === id && t.round === round)?.ms);
      const passed = over || Date.now() >= start.start_at + (round + 1) * ROUND_MS + 1500;
      if (!passed && (one === undefined || two === undefined)) continue;
      const a = one > 0 ? one : Infinity, b = two > 0 ? two : Infinity;
      const winner = a < b ? 1 : b < a ? 2 : 0;
      if (winner) score[winner - 1]++;
      done.push({ round, one: one ?? -2, two: two ?? -2, winner });
    }
    this.ctx.storage.sql.exec("UPDATE duel_state SET score_one = ?, score_two = ? WHERE match_id = ?", score[0], score[1], match.match_id);
    return done;
  }
  async reflexTap(userId, matchId, round, ms) {
    const match = this.ctx.storage.sql.exec("SELECT * FROM matches WHERE match_id = ?", matchId).toArray()[0];
    if (!match || match.activity !== "reflex" || (match.player_one !== userId && match.player_two !== userId)) return { state: "not_ready" };
    const start = this.startRow(matchId), plan = this.ctx.storage.sql.exec("SELECT delays FROM reflex_plan WHERE match_id = ?", matchId).toArray()[0];
    if (match.status === "ready" && start && plan && !this.finalRow(matchId) && round >= 0 && round < ROUNDS) {
      const now = Date.now(), opens = start.start_at + round * ROUND_MS, signal = opens + JSON.parse(plan.delays)[round];
      // -1 = faux départ, -2 = raté. Une vraie réaction ne peut pas arriver avant le signal.
      const valid = ms === -1 || ms === -2 || (ms >= REACT_MIN && ms <= REACT_MAX && now >= signal + ms - 250);
      if (valid && now >= opens - 250 && now < opens + ROUND_MS + 1500) this.ctx.storage.sql.exec("INSERT OR IGNORE INTO reflex_taps (match_id, user_id, round, ms) VALUES (?, ?, ?, ?)", matchId, userId, round, ms);
    }
    return this.duelState(userId, matchId);
  }

  // ---------- Invitations entre amis ----------
  async invite(from, to, activity) {
    const now = Date.now(), id = crypto.randomUUID();
    this.ctx.storage.sql.exec("DELETE FROM invites WHERE created_at < ?", now - 600000);
    this.ctx.storage.sql.exec("UPDATE invites SET status = 'cancelled' WHERE from_id = ? AND status = 'pending'", from.userId);
    this.ctx.storage.sql.exec("INSERT INTO invites (invite_id, from_id, from_name, to_id, to_name, activity, created_at, seen_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)", id, from.userId, from.username, to.userId, to.username, activityOf(activity), now, now);
    return { inviteId: id, status: "pending" };
  }
  inviteRow(id) {
    return this.ctx.storage.sql.exec("SELECT * FROM invites WHERE invite_id = ?", id).toArray()[0];
  }
  // Une invitation vaut 45 s, et seulement si celui qui invite attend toujours
  inviteAlive(row) {
    return row.status === "pending" && Date.now() - row.created_at < 45000 && Date.now() - row.seen_at < 10000;
  }
  async pendingInvite(userId) {
    const row = this.ctx.storage.sql.exec("SELECT * FROM invites WHERE to_id = ? AND status = 'pending' ORDER BY created_at DESC LIMIT 1", userId).toArray()[0];
    return row && this.inviteAlive(row) ? { id: row.invite_id, from: row.from_name, activity: row.activity } : null;
  }
  async inviteStatus(userId, id) {
    const row = this.inviteRow(id);
    if (!row || row.from_id !== userId) return { status: "expired" };
    if (row.status === "pending") {
      if (Date.now() - row.created_at >= 45000) return { status: "expired" };
      this.ctx.storage.sql.exec("UPDATE invites SET seen_at = ? WHERE invite_id = ?", Date.now(), id);
    }
    return { status: row.status, matchId: row.match_id, activity: row.activity };
  }
  async cancelInvite(userId, id) {
    this.ctx.storage.sql.exec("UPDATE invites SET status = 'cancelled' WHERE invite_id = ? AND from_id = ? AND status = 'pending'", id, userId);
    return { status: "cancelled" };
  }
  async respondInvite(userId, id, accept) {
    const row = this.inviteRow(id);
    if (!row || row.to_id !== userId || !this.inviteAlive(row)) return { status: "expired" };
    if (!accept) {
      this.ctx.storage.sql.exec("UPDATE invites SET status = 'declined' WHERE invite_id = ?", id);
      return { status: "declined" };
    }
    this.ctx.storage.sql.exec("UPDATE invites SET status = 'accepting' WHERE invite_id = ?", id);
    for (const player of [row.from_id, row.to_id]) {
      this.ctx.storage.sql.exec("DELETE FROM queue WHERE user_id = ?", player);
      await this.endMatches(player);
    }
    const matchId = crypto.randomUUID();
    // Les deux ont déjà dit oui : le duel est prêt tout de suite
    this.ctx.storage.sql.exec("INSERT INTO matches (match_id, player_one, username_one, player_two, username_two, accepted_one, accepted_two, status, created_at, activity) VALUES (?, ?, ?, ?, ?, 1, 1, 'ready', ?, ?)", matchId, row.from_id, row.from_name, row.to_id, row.to_name, Date.now(), row.activity);
    this.ctx.storage.sql.exec("UPDATE invites SET status = 'accepted', match_id = ? WHERE invite_id = ?", matchId, id);
    return { status: "accepted", matchId, activity: row.activity };
  }
  startRow(matchId) {
    return this.ctx.storage.sql.exec("SELECT start_at FROM duel_start WHERE match_id = ?", matchId).toArray()[0];
  }
  async markReady(userId, matchId) {
    const view = await this.duelState(userId, matchId);
    if (view.state !== "active" || view.result) return view;
    this.ctx.storage.sql.exec("INSERT OR IGNORE INTO duel_ready (match_id, user_id) VALUES (?, ?)", matchId, userId);
    const ready = this.ctx.storage.sql.exec("SELECT user_id FROM duel_ready WHERE match_id = ?", matchId).toArray().length;
    if (ready >= 2) {
      this.ctx.storage.sql.exec("INSERT OR IGNORE INTO duel_start (match_id, start_at) VALUES (?, ?)", matchId, Date.now() + 8000);
      const delays = Array.from(crypto.getRandomValues(new Uint32Array(ROUNDS)), (n) => 1500 + (n % 1700));
      this.ctx.storage.sql.exec("INSERT OR IGNORE INTO reflex_plan (match_id, delays) VALUES (?, ?)", matchId, JSON.stringify(delays));
      await this.scheduleAlarm();
    }
    return this.duelState(userId, matchId);
  }
  async updateDuelScore(userId, matchId, score) {
    if (!Number.isInteger(score) || score < 0 || score > 9999) return { state: "invalid_score" };
    const match = this.ctx.storage.sql.exec("SELECT * FROM matches WHERE match_id = ?", matchId).toArray()[0];
    if (!match || match.status !== "ready" || (match.player_one !== userId && match.player_two !== userId)) return { state: "not_ready" };
    this.ctx.storage.sql.exec("INSERT OR IGNORE INTO duel_state (match_id, started_at) VALUES (?, ?)", matchId, Date.now());
    const start = this.startRow(matchId);
    const now = Date.now();
    // Hors du chrono, ou plus d'une pompe toutes les 0,6 s : refusé.
    if (match.activity === "reflex" || !start || now < start.start_at || now > start.start_at + DUEL_MS + GRACE_MS || this.finalRow(matchId) || score > Math.floor((now - start.start_at) / 600) + 1) return this.duelState(userId, matchId);
    const column = match.player_one === userId ? "score_one" : "score_two";
    this.ctx.storage.sql.exec("UPDATE duel_state SET " + column + " = MAX(" + column + ", ?) WHERE match_id = ?", score, matchId);
    const state = this.ctx.storage.sql.exec("SELECT * FROM duel_state WHERE match_id = ?", matchId).toArray()[0];
    return this.duelView(match, state, userId);
  }
  reflexHistory(match, userId) {
    const first = match.player_one === userId, final = this.finalRow(match.match_id);
    const rounds = this.reflexRounds(match, Boolean(final));
    return rounds.map((r) => ({ round: r.round, you: first ? r.one : r.two, opponent: first ? r.two : r.one, winner: r.winner === 0 ? "none" : (r.winner === 1) === first ? "you" : "opponent" }));
  }
  duelView(match, state, userId) {
    const first = match.player_one === userId;
    const final = this.finalRow(match.match_id);
    if (final) state = { ...state, score_one: final.score_one, score_two: final.score_two };
    const plan = match.activity === "reflex" && this.ctx.storage.sql.exec("SELECT delays FROM reflex_plan WHERE match_id = ?", match.match_id).toArray()[0];
    const rounds = plan ? this.reflexHistory(match, userId) : null;
    return {
      activity: match.activity,
      reflex: plan ? { delays: JSON.parse(plan.delays), rounds } : null,
      result: final ? { outcome: this.outcome(match, final, userId), forfeit: Boolean(final.forfeit_user) } : null,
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
      activity: match.activity,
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
    if (url.pathname === "/api/presence" || url.pathname === "/api/friends" || url.pathname.startsWith("/api/friends/") || url.pathname === "/api/invites" || url.pathname.startsWith("/api/invites/")) {
      if (request.method !== "GET" && request.method !== "POST") return fail("Méthode non autorisée.", 405);
      const user = await authenticatedUser(request, env);
      if (!user) return fail("Connexion requise.", 401);
      const body = request.method === "POST" ? await readBody(request) : null;
      return handleSocial(request, env, url, user, body, { json, fail, matchmaker: env.MATCHMAKER.getByName("global-human-queue") });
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
    if (url.pathname === "/api/me/stats" || url.pathname === "/api/leaderboard" || url.pathname === "/api/results/ai" || url.pathname === "/api/ai/opponent") {
      return handleProfile(request, env, url.pathname);
    }
    if (url.pathname === "/api/me/challenges" || url.pathname === "/api/me/challenges/claim") {
      if (request.method !== "GET" && request.method !== "POST") return fail("Méthode non autorisée.", 405);
      return handleChallenges(request, env, url.pathname);
    }
    if (url.pathname.startsWith("/api/matchmaking/") || url.pathname.startsWith("/api/duel/")) {
      if (request.method !== "GET" && request.method !== "POST") return fail("Méthode non autorisée.", 405);
      return handleMatchmaking(request, env, url.pathname);
    }
    return env.ASSETS.fetch(request);
  }
};
