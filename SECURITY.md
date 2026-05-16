# Lilith Security Notes

Lilith is a local-first Electron app. The default security goal is: microphone input, thought traces, background images, and mind-map exports stay on the user's machine unless a user explicitly starts an OpenAI Realtime session.

## Current Protections

- The OpenAI API key stays server-side in `src/server.ts`; renderer code never receives the raw key.
- The local server binds to `127.0.0.1` by default.
- Electron generates a per-launch local token, verifies `/api/health` with that token, and sends the token through the preload bridge for Realtime session creation.
- `/api/session` rejects missing/invalid local tokens, rejects non-local origins, requires `application/sdp`, and rate-limits session creation.
- Static file serving resolves paths under `public/` and rejects traversal outside that directory.
- HTML responses include a restrictive Content Security Policy, no-sniff, no-referrer, and local permissions headers.
- `style-src` allows inline styles because the HUD applies user settings through CSS custom properties for opacity/background image. Do not add `unsafe-inline` to `script-src`.
- Electron renderers use `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, and a narrow preload bridge.
- External links are limited to `https://` URLs.
- Background images are selected through a native picker and capped at 2 MB because this prototype stores them in local settings.

## Data Boundaries

| Data | Current Storage | Risk | Next Step |
|---|---|---|---|
| Audio stream | In-memory during live Realtime session | Sensitive speech may leave device for inference | Add visible session indicator, consent copy, and local-only transcription mode. |
| Thought trace | `localStorage` | Easy to lose, no encryption, not queryable | Move to encrypted SQLite via SQLCipher or OS keychain-protected app storage. |
| Settings | `localStorage` | Background images can bloat storage | Store image file references or app-private copies instead of data URLs. |
| Mind maps | User-selected local folder | Renderer currently provides target directory | Persist user-approved folder grants in main process and validate writes. |
| OpenAI key | `~/Library/Application Support/Lilith/.env.local`, dev `.env.local`, or environment | Local secret exposure if repo/env mishandled | Keep the BYO-key beta local, avoid packaging secrets, and move to keychain storage before wider beta. |

## Security Backlog

1. Replace `localStorage` with a local database:
   - `app.getPath("userData")/private-coach.db`
   - encrypted-at-rest option
   - migrations
   - retention controls
2. Move persistence into the Electron main process:
   - renderer sends typed events through IPC
   - main process validates schemas
   - main process writes to storage
3. Add a schema layer:
   - settings schema
   - trace event schema
   - card schema
   - export schema
4. Add app-level privacy controls:
   - delete all local data
   - pause all recording
   - export audit
   - clear OpenAI session
   - remove local OpenAI key
5. Package with signed/notarized builds:
   - replace local ad-hoc signing before wider distribution
   - Hardened Runtime
   - microphone entitlement
   - secure timestamp
   - notarization ticket stapling
6. Add automated checks:
   - `npm run check`
   - unit tests for path normalization, origin guard, rate limits, settings sync, and export writer
   - smoke test for Electron window startup

## Non-Goals For The Prototype

- No ambient screen capture by default.
- No automatic cross-app screenshots.
- No cloud account system until the local workflow is proven.
- No public network binding.
