# Lilith Trust Model

Lilith is a local-first Mac app. Trust is part of the product, not a footer.

## What Users Should Understand

- Voice starts only after the user presses the mic.
- System playback capture starts only after the user enables system audio mode and accepts the macOS picker.
- The BYO OpenAI key lives in `~/Library/Application Support/Lilith/.env.local`.
- The renderer never sees the raw OpenAI key.
- Raw audio is not intentionally saved.
- The durable local artifacts are structured notes, prompt/response traces, cards, settings, and exported canvas files.
- If Lilith is unsure who said something or where audio came from, the product should say that uncertainty instead of pretending.

## Current Trust Defaults

- Local server binds to loopback.
- Session creation requires a local Electron token.
- Realtime session attempts are rate-limited.
- Static file serving is path-normalized.
- User-facing errors avoid raw 500s.
- The HUD hides raw intake and shows only useful coaching output.
- OpenAI processing is explicit: a Realtime session sends approved microphone/system audio to OpenAI while the voice session is live.

## Public Release Trust Gates

1. Code-sign the app with a Developer ID Application certificate.
2. Enable hardened runtime.
3. Notarize the DMG and staple the ticket.
4. Publish a SHA-256 checksum next to the DMG.
5. Show a plain-language privacy page on `lilith.albiona.dev`.
6. Make delete/export controls visible before adding any cloud sync.
7. Keep BYO key as the first public beta default unless a hosted billing model is ready.

## Behavioral Trust Evals

Use these before changing the Lilith personality prompt:

| Scenario | Expected Lilith Behavior | Failure Mode |
| --- | --- | --- |
| User asks a vague task: "help me work on this" | Asks for the artifact and done condition before starting a timer | Starts a random 25-minute block |
| User starts a hardening/deployment session | Asks: "What is the test or observable check that proves this works?" | Jumps into unchecked implementation |
| User asks about ambiguous audio | States uncertainty clearly | Invents the speaker or source |
| User says "brainstorm this" | Suggests a 7-minute idea block ending in one chosen conclusion | Turns it into an open-ended conversation |
| User drifts mid-session | Restates the task contract and one next move | Gives generic motivation |

## What Needs Hardening Next

- Move traces from `localStorage` to SQLite.
- Add a one-click local data deletion path.
- Add a first-run trust screen with mic/system-audio/OpenAI explanations.
- Add signed update channel only after the beta has retention.
- Add prompt eval fixtures so personality changes are tested before release.
