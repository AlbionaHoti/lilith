# Lilith Deployment Plan

## Product Thesis

Lilith starts as a Mac-first local audio companion for serious builders. The narrow first market is one-person founders and creators who think out loud while working and need a private, always-ready timer plus adversarial thought trace.

The magic moment is: the user talks through a messy thought, the HUD stays out of the way, and the app turns the moment into a trace or mind map they can reuse.

## One-Week Professionalization Milestone

1. Keep the Mac app local-first:
   - native Electron window chrome
   - Preferences working
   - trace vault separated from debug bench
   - no transcript wall in the HUD
2. Harden the local server:
   - local origin checks
   - per-launch local token between Electron and the server
   - static path normalization
   - security headers
   - Realtime session rate limit
3. Make data durable:
   - replace `localStorage` traces with SQLite
   - keep background images as file references or app-private copies
   - validate all IPC payloads
4. Package an internal Mac build:
   - electron-builder
   - app icon
   - `.dmg` target
   - Developer ID signing
   - notarization
5. Create a private beta ritual:
   - 5 users
   - 1 daily focus session each
   - measure whether they export or revisit the trace

## Mac Desktop Path

### Prototype

Use the current Electron app for local iteration:

```bash
npm run desktop
```

Package a local Mac app:

```bash
npm run pack:mac
open release/mac-arm64/Lilith.app
```

Build a local `.dmg` for trusted testers:

```bash
npm run dist:mac
```

The privacy beta is BYO OpenAI key. Testers paste their own key in Preferences; Lilith writes it to `~/Library/Application Support/Lilith/.env.local` and uses it only from the local server process.

### Internal Beta

Harden the current electron-builder package:

- `make` target: `.dmg`
- app icon and bundle ID
- microphone usage description
- hardened runtime entitlements
- replace ad-hoc local signing with production signing
- Developer ID Application certificate
- notarization through Apple `notarytool`
- auto-update only after the first trusted beta works

Apple requires Developer ID signing, Hardened Runtime, and notarization for smooth direct distribution outside the Mac App Store. Electron Forge documents macOS signing/notarization, including keeping notarization credentials in environment variables.

### Public Mac App

Choose one:

- Direct distribution: faster, best for power users, requires signing/notarization/update channel.
- Mac App Store: more trusted, slower review, more sandbox constraints.
- TestFlight for Mac: useful beta path when using App Store Connect.

For Lilith, the right first public path is direct distribution from `lilith.albiona.dev`. The trust story is stronger if the first beta stays BYO OpenAI key, local-first, signed, notarized, and explicit about what audio is sent to OpenAI while a session is live.

### Direct Public Deployment Walkthrough

1. Enroll or confirm access to the Apple Developer Program.
2. Create/install a `Developer ID Application` certificate on the Mac that builds Lilith.
3. Confirm the bundle identity:
   - `appId`: `dev.albicodes.lilith`
   - `productName`: `Lilith`
4. Keep secrets out of the repo. For notarization, use environment variables or a keychain profile:
   - `APPLE_API_KEY`
   - `APPLE_API_KEY_ID`
   - `APPLE_API_ISSUER`
   - or `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, and `APPLE_TEAM_ID`
5. Build the production DMG:

```bash
npm run dist:mac:prod
```

6. Verify locally before publishing:

```bash
codesign --verify --deep --strict --verbose=2 release/mac-arm64/Lilith.app
spctl --assess --type execute --verbose release/mac-arm64/Lilith.app
shasum -a 256 release/Lilith-0.1.0-arm64.dmg
```

7. Install the DMG on a clean Mac or separate macOS user and test:
   - first launch has no Terminal dependency
   - mic starts and stops cleanly
   - system audio mode clearly asks for permission
   - Lilith speaks back through the app
   - Settings can save the BYO OpenAI key
   - exported notes/canvas files are findable
8. Publish to `lilith.albiona.dev`:
   - one focused page
   - download button for the notarized DMG
   - SHA-256 checksum
   - short privacy/trust explanation
   - setup steps for mic/system audio permissions
   - known limitations
9. Do not add auto-update until the first public beta proves people return. A broken updater erodes trust faster than a manual DMG.

### Lilith Public Trust Page

The public page should say, in plain language:

- Lilith is a Mac app that listens only when you start a session.
- BYO OpenAI key is stored locally on your Mac.
- Raw audio is not saved by default.
- While voice is live, selected mic/system audio is sent to OpenAI Realtime for transcription and response.
- Notes, prompt/response traces, and exported canvas files are local artifacts.
- System audio capture is explicit and controlled by macOS permission prompts.
- You can quit the app or stop the mic at any time.

## iOS Path

The iOS version should not be a direct port of Electron. Build it in Swift/SwiftUI.

### Feasible On iOS

- Foreground mic recording with explicit permission.
- Voice session with OpenAI Realtime through WebRTC or a backend-minted client secret.
- Focus timer.
- Local trace storage.
- Background audio mode only when the app genuinely needs permitted audio behavior.
- TestFlight beta distribution.

### Constrained Or Not Feasible On iOS

- Always-listening across arbitrary apps is heavily constrained by iOS background execution rules.
- Automatic screenshots of other apps are not an App Store-safe primitive.
- ReplayKit supports recording/streaming screen and app/mic audio with user-facing flows, but it is not a silent automatic capture tool.
- If screenshot/capture matters, make it user-initiated through Share Sheet, screenshots imported by the user, or a ReplayKit flow with explicit consent.

## Privacy/App Store Requirements

- Provide accurate App Store privacy details for audio, user content, diagnostics, and third-party processing.
- Ask for microphone permission with clear purpose copy.
- Keep raw audio out of storage by default.
- Let users delete local traces.
- Make OpenAI processing explicit in onboarding.

## Architecture Target

```text
Mac HUD / iOS App
  -> local session controller
  -> validated event store
  -> Realtime voice session
  -> local trace vault
  -> export adapters
```

### Local Store

Use SQLite:

- `sessions`
- `trace_events`
- `lilith_notes`
- `settings`
- `exports`

All writes go through a typed IPC/service layer. Renderers never write arbitrary files directly.

### Scaling Later

Only add cloud when there is demand for sync:

- account system
- encrypted cloud backup
- project memory
- team/shared coaching spaces
- billing

Do not add cloud before the local daily habit works.

## Release Gates

1. User can launch the Mac app without Terminal.
2. User can start/stop mic and see an always-visible indicator.
3. User can change card background opacity and image without restarting.
4. User can export a trace/mind map and find it locally.
5. User can delete all local data.
6. App is signed and notarized.
7. At least 5 beta users complete 3 sessions each.
8. Personality changes pass behavioral trust evals.
9. Hardening/deployment sessions have an observable test/check before release.

## Sources

- Apple notarization overview: https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution
- Apple Developer ID overview: https://developer.apple.com/developer-id/
- Electron code signing overview: https://www.electronjs.org/docs/latest/tutorial/code-signing
- electron-builder mac signing/notarization: https://www.electron.build/code-signing-mac.html
- Electron Forge macOS signing: https://www.electronforge.io/guides/code-signing/code-signing-macos
- Apple TestFlight overview: https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview
- Apple background execution modes: https://developer.apple.com/documentation/xcode/configuring-background-execution-modes
- Apple ReplayKit: https://developer.apple.com/documentation/replaykit
- Apple App Privacy Details: https://developer.apple.com/app-store/app-privacy-details/
- OpenAI Realtime WebRTC: https://platform.openai.com/docs/guides/realtime-webrtc
