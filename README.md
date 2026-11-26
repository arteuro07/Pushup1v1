# PushUp 2.0

PushUp 2.0 is a mobile-first, real-time push-up duel application. The project now focuses exclusively on the web client and its Cloudflare backend. The legacy Android APK application and its Gradle build have been removed from this branch.

## Stack
- React + TypeScript + Vite
- Cloudflare Workers for API and WebSocket entry points
- Durable Objects for real-time matchmaking and duel rooms
- GitHub Actions for validation and deployment

## Project structure
- `web/` — web client, Worker entry point, build and Cloudflare configuration.
- `docs/ARCHITECTURE.md` — system boundaries, privacy rules, roadmap and release gates.
- `.github/workflows/pushup-web.yml` — web build and Cloudflare deployment.

## Development
From `web/`:
```sh
npm install
npm run dev
npm run build
```

Cloudflare deployment is configured in `web/wrangler.toml` and automated through GitHub Actions on branch `web-v2`.

## Product rules
- Human opponents must be real connected users.
- AI opponents must always be explicitly labelled as AI/simulation.
- Camera processing stays on the device; camera video must never be uploaded.
- Client-generated scores are prototype-only. Ranked scores require server-side validation.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) before adding features.
