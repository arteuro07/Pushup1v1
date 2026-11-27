// Amis et présence en ligne (comme la liste d'amis d'un jeu).
// En ligne = le joueur a donné signe de vie depuis moins de ONLINE_MS.
export const ONLINE_MS = 45000;
const MAX_LINKS = 100;

const pair = (a, b) => (a < b ? [a, b] : [b, a]);
const statusOf = (row, now) => (now - row.last_seen > ONLINE_MS ? "offline" : row.in_duel ? "duel" : "online");

const LINKS = `SELECT u.id, u.username, u.display_name, u.last_seen, u.in_duel, f.status, f.requested_by
  FROM friendships f JOIN users u ON u.id = CASE WHEN f.user_low = ?1 THEN f.user_high ELSE f.user_low END
  WHERE f.user_low = ?1 OR f.user_high = ?1`;

const findUser = (env, username) => env.DB.prepare("SELECT id, username, display_name, last_seen, in_duel FROM users WHERE username = ?")
  .bind(String(username || "").trim().toLowerCase()).first();
const findLink = (env, a, b) => env.DB.prepare("SELECT * FROM friendships WHERE user_low = ? AND user_high = ?").bind(...pair(a, b)).first();

export async function handleSocial(request, env, url, user, body, { json, fail, matchmaker }) {
  const path = url.pathname, post = request.method === "POST", now = Date.now();

  if (path === "/api/presence" && post) {
    const state = body?.state;
    const seen = state === "off" ? 0 : now;
    const inDuel = state === "duel" ? 1 : 0;
    // N'écrit dans la base que si quelque chose change vraiment
    await env.DB.prepare("UPDATE users SET last_seen = ?1, in_duel = ?2 WHERE id = ?3 AND (in_duel != ?2 OR ?1 - last_seen > 20000 OR ?1 = 0)")
      .bind(seen, inDuel, user.id).run();
    if (state === "off") return json({ ok: true });
    const pending = await env.DB.prepare("SELECT COUNT(*) AS n FROM friendships WHERE (user_low = ?1 OR user_high = ?1) AND status = 'pending' AND requested_by != ?1").bind(user.id).first();
    const invite = inDuel ? null : await matchmaker.pendingInvite(user.id);
    return json({ ok: true, requests: pending.n, invite });
  }

  if (path === "/api/friends" && !post) {
    const rows = (await env.DB.prepare(LINKS).bind(user.id).all()).results;
    const view = (r) => ({ username: r.username, displayName: r.display_name });
    const order = { online: 0, duel: 1, offline: 2 };
    const friends = rows.filter((r) => r.status === "accepted").map((r) => ({ ...view(r), status: statusOf(r, now) }))
      .sort((a, b) => order[a.status] - order[b.status] || a.username.localeCompare(b.username));
    return json({
      ok: true, you: user.username, friends,
      incoming: rows.filter((r) => r.status === "pending" && r.requested_by !== user.id).map(view),
      outgoing: rows.filter((r) => r.status === "pending" && r.requested_by === user.id).map(view)
    });
  }

  if (path === "/api/friends/search" && !post) {
    const q = String(url.searchParams.get("q") || "").trim().toLowerCase().replace(/^@/, "");
    if (!/^[a-z0-9_]{3,20}$/.test(q)) return json({ ok: true, players: [] });
    // substr plutôt que LIKE : le caractère _ doit rester un caractère normal
    const found = (await env.DB.prepare("SELECT id, username, display_name FROM users WHERE substr(username, 1, ?) = ? AND id != ? ORDER BY length(username), username LIMIT 8")
      .bind(q.length, q, user.id).all()).results;
    const links = new Map((await env.DB.prepare(LINKS).bind(user.id).all()).results.map((r) => [r.id, r]));
    return json({ ok: true, players: found.map((p) => {
      const link = links.get(p.id);
      const relation = !link ? "none" : link.status === "accepted" ? "friend" : link.requested_by === user.id ? "sent" : "received";
      return { username: p.username, displayName: p.display_name, relation };
    }) });
  }

  if (path.startsWith("/api/friends/") && post) {
    const other = await findUser(env, body?.username);
    if (!other) return fail("Joueur introuvable. Vérifie son pseudo.", 404);
    if (other.id === user.id) return fail("C'est ton propre pseudo 🙂");
    const link = await findLink(env, user.id, other.id);
    const keys = pair(user.id, other.id);
    const accept = () => env.DB.prepare("UPDATE friendships SET status = 'accepted' WHERE user_low = ? AND user_high = ?").bind(...keys).run();
    const remove = () => env.DB.prepare("DELETE FROM friendships WHERE user_low = ? AND user_high = ?").bind(...keys).run();

    if (path === "/api/friends/request") {
      if (link?.status === "accepted") return json({ ok: true, relation: "friend" });
      if (link) {
        // L'autre avait déjà envoyé une demande : on devient amis
        if (link.requested_by !== user.id) { await accept(); return json({ ok: true, relation: "friend" }); }
        return json({ ok: true, relation: "sent" });
      }
      const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM friendships WHERE user_low = ?1 OR user_high = ?1").bind(user.id).first();
      if (count.n >= MAX_LINKS) return fail("Liste pleine : 100 amis et demandes au maximum.");
      await env.DB.prepare("INSERT OR IGNORE INTO friendships (user_low, user_high, requested_by) VALUES (?, ?, ?)").bind(...keys, user.id).run();
      return json({ ok: true, relation: "sent" });
    }
    if (path === "/api/friends/respond") {
      if (!link || link.status !== "pending" || link.requested_by === user.id) return fail("Cette demande n'existe plus.", 404);
      await (body.accept ? accept() : remove());
      return json({ ok: true, relation: body.accept ? "friend" : "none" });
    }
    if (path === "/api/friends/remove") { await remove(); return json({ ok: true, relation: "none" }); }
  }

  if (path === "/api/invites" && post) {
    const other = await findUser(env, body?.username);
    const link = other && await findLink(env, user.id, other.id);
    if (!link || link.status !== "accepted") return fail("Tu peux inviter seulement tes amis.", 403);
    const status = statusOf(other, now);
    if (status === "offline") return fail(other.username + " est hors ligne.", 409);
    if (status === "duel") return fail(other.username + " est déjà en duel.", 409);
    return json({ ok: true, ...await matchmaker.invite({ userId: user.id, username: user.username }, { userId: other.id, username: other.username }, body.activity) });
  }
  if (path === "/api/invites/status" && !post) return json({ ok: true, ...await matchmaker.inviteStatus(user.id, url.searchParams.get("id") || "") });
  if (path === "/api/invites/respond" && post) return json({ ok: true, ...await matchmaker.respondInvite(user.id, String(body?.inviteId || ""), Boolean(body?.accept)) });
  if (path === "/api/invites/cancel" && post) return json({ ok: true, ...await matchmaker.cancelInvite(user.id, String(body?.inviteId || "")) });

  return fail("Route inconnue.", 404);
}
