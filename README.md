# PushUp 2.0

PushUp is a push-up challenge project with two independently maintained clients.

## Project structure
- `app/` — existing Android application (preserved).
- `web/` — PushUp 2.0 web client and current Cloudflare Worker entry.
- `docs/ARCHITECTURE.md` — system boundaries, target structure, privacy rules and release gates.
- `.github/workflows/build.yml` — Android APK build.
- `.github/workflows/pushup-web.yml` — web build and Cloudflare deployment.

## Development lanes
### Android
The Android app remains in its existing Gradle paths. Its build workflow remains separate from web deployment.

### Web
From the `web/` directory:
```sh
npm install
npm run build
npm run dev
```

Cloudflare deployment is configured by `web/wrangler.toml` and runs from the web workflow on branch `web-v2`.

## Product rules
- Human opponents must be real connected users.
- AI opponents must always be explicitly labelled as AI/simulation.
- Camera processing stays local on the device; do not upload camera video.
- Client-generated scores are prototype-only. Ranked scores require server-side validation.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) before adding features.
