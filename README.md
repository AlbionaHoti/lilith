# Lilith

Lilith is a week-one desktop/web app for an always-available adversarial thinking partner: she listens, challenges weak reasoning, and turns raw work into reusable notes, decision traces, and Excalidraw-compatible canvases.

The current product test is a small macOS floating HUD: voice-only interaction, a visible focus timer, and settings for how the HUD and exported thought maps should live locally.

## Current Scope

- Floating macOS HUD through Electron.
- Native macOS-framed audio HUD with only mic, reset, settings controls, and a large focus timer.
- HUD has no text input, claim card, context button, save button, or transcript wall.
- Translucent countdown-card styling with optional user-selected background image.
- Preferences window for HUD opacity, background image, and local mind-map save folder.
- Preferences changes are sent directly to the HUD so background image and card-background opacity apply immediately while timer numbers stay crisp.
- About page links to the user's Twitter/X profile at `https://x.com/albicodes`.
- Separate Thought Trace window at `/trace.html` for a cleaner local vault/timeline.
- The old full-page intake surface is now explicitly treated as an internal debug bench, not the product UI.
- Realtime voice session through the OpenAI Realtime API.
- Soundscape intake: mic + room/environment by default, optional laptop playback audio.
- Text fallback for fast testing without the mic.
- Wispr Shield hotkey path: `F19` or `Cmd Shift F` mutes the live Realtime audio stream while another dictation surface is active.
- Lilith modes: Sharpen, Debate, Story, Revenue, Listen.
- Interrupt toggle for proof gaps, vague language, and lazy framing.
- Local memory panel for quarter goal, projects, and beliefs.
- Card stream for claims, proof gaps, counterarguments, hooks, metaphors, story arcs, revenue checks, project links, and Elocute drills.
- Local thought trace for human thoughts and Lilith notes.
- Focus block events are added to the thought trace when a timer starts/completes.
- Markdown export for the current session cards and trace.
- Excalidraw-compatible mind map export with human thoughts and Lilith notes in different colors.
- Mind maps save to the configured local folder when set; otherwise the export falls back to clipboard copy.

## Run Locally

```bash
npm install
npm run build
npm run start
```

Then open:

```text
http://127.0.0.1:8791
```

Run the floating desktop HUD:

```bash
npm run desktop
```

The desktop HUD opens `http://127.0.0.1:8791/hud.html` inside an always-on-top Electron window. Use `Cmd Shift Space` to show or hide it.

Package a local Mac app:

```bash
npm run pack:mac
open release/mac-arm64/Lilith.app
```

Build a local `.dmg` for sharing with trusted testers:

```bash
npm run dist:mac
```

The current package is ad-hoc signed for local/private beta use only. Apple Developer ID signing and notarization are still required before broad distribution.

## Environment

Lilith is BYO OpenAI key for the privacy beta. In the desktop app, open Preferences and paste the tester's OpenAI API key. Electron writes it only to the local app support folder:

```text
~/Library/Application Support/Lilith/.env.local
```

For development, you can still create `.env.local` in this folder:

```bash
OPENAI_API_KEY=sk-...
```

For local convenience, the server can also read only `OPENAI_API_KEY` from the sibling `../realtime-audio-copilot/.env.local`. It does not inherit that app's `PORT`, `HOST`, or model settings.

Optional settings:

```bash
PORT=8791
HOST=127.0.0.1
OPENAI_REALTIME_MODEL=gpt-realtime-2
OPENAI_REALTIME_VOICE=marin
OPENAI_REALTIME_REASONING_EFFORT=low
```

## Architecture

- `src/server.ts`: small native Node HTTP server, static file serving, health check, and OpenAI Realtime SDP bridge.
- `src/main.ts`: Electron desktop shell, native HUD frame, tray, settings window, local file/folder pickers, and save-to-folder bridge.
- `src/preload.ts`: narrow Electron bridge for settings sync, external links, background picking, and local mind-map writes.
- `src/client.ts`: WebRTC session setup, Realtime event handling, local card generation, localStorage memory, and UI rendering.
- `public/index.html`: product surface.
- `public/trace.html`: quiet local thought-trace vault.
- `public/hud.html`: floating audio/timer-only desktop HUD.
- `public/settings.html`: Preferences and About window.
- `public/styles.css`: dense editorial/war-room UI.

The server keeps the OpenAI key server-side. Electron generates a per-launch local token, verifies it owns the local server, and the renderer sends the SDP offer to `/api/session` through that token-gated path.

HUD mode hides raw intake by design. Voice transcripts are used to generate cards and trace events in the background, but the floating HUD renders only the mic state, reset/settings controls, and a task-bound focus timer. It does not include typed input, visible claims, suggestion cards, context controls, or save controls.

The trace vault keeps a local thought trace in `localStorage`: human thoughts are separate from Lilith notes, with source labels for typed input, voice input, assistant voice, local agent cards, and Wispr Shield markers. The `Mind Map` export produces Excalidraw JSON so the trace can become a two-color map: human thought process versus agent feedback. When a local save folder is configured in Preferences, exports are written there as `.excalidraw` files; otherwise they are copied to the clipboard.

Laptop playback capture uses `getDisplayMedia` because macOS/browser runtimes do not expose pure system audio to ordinary web apps. The app requests a screen/audio source, disables the video track locally, and only mixes the audio into the Realtime input. This gives awareness of what is playing, but it is not speaker diarization; if the source is uncertain, Lilith should say so.

The physical `Fn` key is not a reliable Electron global shortcut on macOS. The current implementation supports the same product behavior through `F19` and `Cmd Shift F`, and can support true `Fn` later through a native Swift event-tap helper with the right macOS permissions.

## Next Build Slice

1. Verify the voice path in a real browser with mic permission.
2. Verify macOS microphone permission inside Electron.
3. Verify optional laptop playback capture in Electron.
4. Add internet context first: paste/share a URL, fetch readable page text server-side, and let Lilith cite/source suggestions.
5. Add browser control later only as an explicit approved action, not ambient access.
6. Make Lilith notes model-generated, not only local heuristic cards.
7. Move thought trace and long-term memory from `localStorage` into a durable local SQLite store.
8. Add a native Swift event-tap helper for true `Fn` press/release detection.
9. Add a small library of user-provided persuasion/storytelling/negotiation books as private reference material.
10. Add exports for tweets, threads, short-form scripts, product notes, and Elocute drills.
11. Replace local ad-hoc signing with Apple Developer ID signing and notarization before broad distribution.
