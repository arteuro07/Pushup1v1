export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
      let database = "unavailable";
      try {
        await env.DB.prepare("SELECT 1 AS ok").first();
        database = "connected";
      } catch (error) {
        console.error("D1 health check failed:", error);
      }

      return Response.json({
        ok: database === "connected",
        app: "PushUp 2.0",
        mode: "web-first",
        database,
        timestamp: new Date().toISOString()
      }, {
        headers: { "Cache-Control": "no-store" }
      });
    }

    return env.ASSETS.fetch(request);
  }
};
