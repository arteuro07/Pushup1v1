# PushUp 2.0 — Architecture

## Product direction
PushUp 2.0 is a mobile-first, real-time push-up duel product. This repository branch is now dedicated exclusively to the web application and its Cloudflare backend. The legacy Android APK application, Android source and Gradle build files have been removed from this branch.

## Repository boundaries
- `web/`: React + TypeScript + Vite client, deployed as Cloudflare Worker static assets.
- `web/src/worker.ts`: current Cloudflare Worker entry point and Durable Object matchmaking prototype. Keep it here until a modular extraction is tested.
- `.github/workflows/pushup-web.yml`: web validation and Cloudflare deployment.
- `docs/`: architecture, development and release notes.

## Target web source layout
Evolve the web client toward:
- `web/src/app/`: app shell and route composition
- `web/src/components/`: reusable UI
- `web/src/features/matchmaking/`: queue and opponent selection
- `web/src/features/duel/`: timer, score and duel state
- `web/src/features/camera/`: browser camera and local pose inference
- `web/src/services/`: WebSocket and API clients
- `web/src/styles/`: global styles and design tokens

Do not create empty parallel implementations. Move code only with a compiling change and preserve behavior.

## Cloudflare responsibilities
- Static assets: serve the web client.
- Durable Objects: own matchmaking queues and individual duel rooms.
- Worker API: validate messages, room membership, rate limits and match lifecycle.
- AI opponent: explicitly labelled practice/simulation mode. AI scores must never be represented as verified human scores.

The current Worker is a prototype: it uses one global Durable Object and does not yet implement secure room lifecycle, authoritative duel timing or server-validated scores. These are release blockers for ranked play.

## Camera and privacy
Camera frames and pose landmarks stay on the user's device. Only the minimum duel events (join, readiness, validated rep count, presence and result) should reach Cloudflare. Never upload or relay camera video for push-up counting.

## Delivery
1. Web: build and deploy from `web/` on branch `web-v2`.
2. Backend: test Durable Object behavior independently before enabling ranked matches.
3. Mobile packaging: if needed later, package the web app as a PWA or wrapper without reintroducing the removed legacy Android project.

## Current limitations
- Web counter is a manual test button; browser pose detection is not implemented.
- AI score is a client-side simulation and is not competitive/ranked.
- The current WebSocket prototype broadcasts client-supplied counts; this is not cheat-resistant.
- Human matchmaking needs disconnect cleanup, queue expiry, readiness synchronization and room isolation tests.

## Release gates
- GitHub Actions web build passes.
- WebSocket tests cover two-player pairing, queue timeout, disconnect and room isolation.
- Camera permission and local pose counting work on supported mobile browsers.
- Server controls duel start/end and validates score events.
- AI is clearly labelled and excluded from human rankings.
