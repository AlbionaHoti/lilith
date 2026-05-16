# SESSION_HANDOFF - Lilith

## Date

2026-05-13 PT

## Latest Update

- Fixed the HUD opacity semantics after the user reported that lowering opacity made the card turn white. The selected background image now stays on its own stable layer, while the opacity slider controls a separate glass/tint/border/shadow/blur layer so the card can become transparent without washing the image out.
- Removed the Mind Map node-change autosave path. `trace.html` no longer saves a `.excalidraw` file every time prompts/responses change; manual `Save local` still works.
- Added a quit-time session canvas save. On `app.quit()`, the Electron main process asks the HUD renderer to export only trace events captured since this app launch and saves one `lilith-session-*.excalidraw` file containing both human prompts and Lilith responses. If the user picked a Mind Map folder, it writes there; otherwise it falls back to `~/Library/Application Support/Lilith/mind-maps`.
- Changed the tray Quit action from `app.exit()` to `app.quit()` so the shutdown save path is not bypassed.

## Intent

Build a separate one-week product experiment for Lilith, the user's private audio-first thinking companion. The app should reduce the "lonely founder thinking through too many things" feeling by acting like an interrupting debate partner, strategic founder friend, investor brain, and ruthless editor.

Latest product name is `Lilith`. Keep visible app copy on Lilith; keep internal `private-coach` storage, IPC, package path, and server health identifiers stable unless doing an intentional migration.

## Current State

The app lives at `/Users/0xhoti/albicodes/active/mvp/private-coach`. It now has both a full web app and an Electron macOS floating HUD.

The full web app includes voice controls, Lilith modes, an interrupt toggle, source context, typed fallback, local memory, session log, small notes, and Markdown export. The HUD is now the product surface: a compact always-on-top voice timer with only mic/timer/settings controls. Task contracts and thought trace are no longer shown on the HUD; they live in the separate Mind Map window.

## What Changed

- Added a new TypeScript app with native Node server and static frontend.
- Added OpenAI Realtime SDP bridge at `POST /api/session`.
- Added `GET /api/health` for demo checks.
- Added fallback loading for `OPENAI_API_KEY` from `../realtime-audio-copilot/.env.local`, restricted to the key only.
- Added the first UI: Argument Room, Thought Bench, Memory, and session feed.
- Added local heuristic card generation for immediate testing without relying on model-generated cards.
- Added README with run instructions and next build slice.
- Added `public/hud.html`, a suggestion-only desktop HUD surface.
- Added `src/main.ts`, an Electron floating-window shell.
- Added `npm run desktop` to build and launch the HUD.
- Added `electron` as a dev dependency.
- Cleaned up the browser cards and HUD suggestion area after user feedback that the card design was messy.
- Changed static serving to `Cache-Control: no-store` for faster iteration.
- Replaced the busy desktop HUD with a sparse ambient mic HUD after user feedback that the window had too much information. The latest design has three visible actions: listen/stop, context, save.
- The new HUD uses liquid/ambient styling, a breathing mic orb, hidden typed input, and up to three current suggestions.
- Previous whimsical prototype styling was superseded by the ambient mic direction.
- Added soundscape controls: mic + room by default, optional laptop playback capture.
- Mixed mic/environment audio and optional laptop playback audio into the Realtime input stream with Web Audio.
- Added task-contract state for the "room remembered" behavior: current task, previous task, next move, done condition, timer type, and reminder tone.
- Added a translucent side reminder to the HUD that gently recalls the task and next move without showing transcripts.
- Added drift cue detection for phrases such as "what was I doing", "lost my thread", "I got distracted", and "remind me".
- Enlarged the HUD shell slightly so the reminder can live as a side note while the main timer stays dominant.
- Removed the HUD side reminder after user feedback that tasks should not show on the timer card.
- Reworked `trace.html` into a read-only draggable Mind Map: nodes can move, text cannot be edited.
- Renamed Electron tray/menu entries from Thought Trace to Mind Map.
- Patched Electron-only audio setup to request audio output, allow autoplay without user gesture, auto-create semantic VAD responses, and request a short spoken confirmation when Realtime opens.
- Fixed manual timer start so the big timer starts a plain timer even when no task contract exists.
- Added a HUD clock button that cycles preset durations.
- Added custom duration support for voice instructions like "set a 7 minute timer" without requiring a task contract.
- Added Electron-only Realtime diagnostics: renderer logs mic/display/outbound audio tracks, WebRTC connection state, ICE state, data channel lifecycle, Realtime event types, and `response.create` sends. The server logs each OpenAI Realtime `/v1/realtime/calls` attempt and response status.
- Renamed user-facing app copy, docs, security/deployment notes, Realtime persona, HUD/settings/trace titles, and Electron `productName` to Lilith.
- Aligned server and renderer Realtime VAD config to `create_response: false` so Lilith speaks through controlled app-created responses.
- Simplified the Mind Map into an Excalidraw-style `Notes + Lines` canvas: sticky notes and connector lines only, with a tiny status strip and `Save local` action.
- Mind Map local save now writes `.excalidraw` through the configured folder, prompts for a folder when missing, and falls back to a local download if the Electron bridge is unavailable.
- The visible `.excalidraw` export is also simplified to notes and lines while preserving full text, prompt, keywords, and parent ids in `customData`.
- Fixed the visible canvas bug where only the task contract note showed even though counters reported prompts/responses. The map now uses `private-coach:mind-map-positions-v2`, lays prompts left and responses/Lilith notes right, scrolls instead of clipping off-canvas nodes, and shows the actual response body rather than the internal prompt/output wrapper.
- Added `electron-builder` packaging for local Mac builds:
  - `npm run pack:mac` creates `release/mac-arm64/Lilith.app`
  - `npm run dist:mac` creates `release/Lilith-0.1.0-arm64.dmg`
- Added a local macOS package signing hook at `scripts/sign-local-mac-app.cjs`. Local builds are now ad-hoc signed after packaging so Finder can launch the app bundle from `/Applications` during this private beta.
- Added a macOS activation path for the HUD. If Lilith is already running hidden, clicking the app now ensures the local server is up, recreates the HUD if needed, and focuses it.
- Added a BYO OpenAI key path in Preferences. The key is saved locally to `~/Library/Application Support/Lilith/.env.local`; the renderer can check status but does not receive the saved key back.
- The server now reads `LILITH_CONFIG_DIR/.env.local` before project `.env.local`, so packaged builds can use app-support config instead of repo files.
- Fixed the stuck-mic failure mode: the stop button is now enabled during `connecting`, pending Realtime `/api/session` fetches are abortable, and mic/display/outbound/assistant tracks are assigned to state immediately so Stop can tear them down before the session is fully live.
- Added a Realtime preflight key check before microphone capture. If no valid OpenAI key is saved, Lilith now opens Preferences and does not grab the mic.
- Placeholder keys such as `sk-...` no longer count as configured in health checks or Preferences status.
- Migrated the previous valid OpenAI key from `active/mvp/realtime-audio-copilot/.env.local` into `~/Library/Application Support/Lilith/.env.local` without printing the key. Verified valid shape and suffix `8m4A`.
- Redesigned Preferences away from the rejected "Control Room" framing. The visible settings surface now uses a light cream/yellow Albiona-style palette, ink borders, paper grid texture, compact typography, and canvas-note language.
- Hardened the base Realtime Lilith persona around trust, dynamic focus contracts, and a test-driven builder ritual. Lilith should now ask for the test or observable check during implementation, prompt/personality, trust, security, deployment, hardening, and architecture sessions.
- Added dynamic Pomodoro support for a 7-minute `Brainstorm` block and expanded the planning flow to choose between 7, 12, 15, 25, 30, and 45 minute focus blocks.
- Updated turn-level Realtime prompts so Lilith carries the current task contract, timer state, done condition, dynamic timebox suggestion, and TDD/eval prompt into each spoken response.
- Added production release configuration:
  - `electron-builder.production.json`
  - `build/entitlements.mac.plist`
  - `npm run dist:mac:prod`
- Added `docs/TRUST.md` with the local-first trust model, public trust gates, and behavioral evals for Lilith personality changes.
- Expanded `docs/DEPLOYMENT_PLAN.md` with a direct public deployment walkthrough for `lilith.albiona.dev`, including Developer ID signing, notarization, local verification, checksum, and public trust page requirements.
- Fixed the blank HUD window where only macOS traffic-light dots were visible. The HUD now uses a non-transparent BrowserWindow background, a concrete light fallback CSS background, default CSS variables for the timer card, larger minimum window bounds, and a load-failure log.
- Added a capture-quality filter so Lilith only saves durable user material when it looks like a real prompt, question, task, decision, feedback, idea, insight, pitch, or explicit capture request. Low-signal voice fragments like "right", "okay", "um", "wait", or tiny incomplete fragments are skipped and do not create mind-map notes/cards.
- Capture category/reason are now stored on human trace events and included in exported canvas custom data.
- Added live session timer behavior for all high-signal interactions, typed or voice. A clear prompt/question/task/idea/feedback item starts a dynamic timer immediately; vague input falls back to a 5-minute planning timer. While a timer is running, new high-signal thoughts update the task contract and goal without resetting the timer.
- Added `goal` to the task contract. Lilith's spoken prompt now receives the current task, goal, done condition, next move, timer type, and remaining time.
- Restored real Electron HUD transparency after the blank-window fail-safe. The HUD window is transparent again, while the timer card uses a very light glass layer and stronger button/timer contrast.
- Made HUD buttons more obvious over photos/transparent backgrounds: high-contrast icon buttons, a glass action tray, stronger active mic green state, and stronger timer text shadow/stroke.
- Added automatic disk-backed JSONL event logging. Every captured trace event is appended through Electron IPC to `~/Library/Application Support/Lilith/logs/lilith-events-YYYY-MM-DD.jsonl`, including user problems/prompts, Lilith responses, cards, capture category/reason, keywords, parent ids, and turn ids.
- Added a one-time flush from existing localStorage trace events into the disk event log so current testing traces are not only trapped in the renderer.
- Added Realtime failure visibility: if the data channel closes, errors, is not open when a response is requested, or no response arrives after a request, the HUD enters a reconnect/no-answer state instead of silently looking live.
- Expanded capture intent so phrases like "agent stopped responding", "not responding", "talk to me", "say something", or "can you hear me" are treated as real feedback/pings, not skipped as filler.
- Fixed the Settings transparency slider. It now affects the actual HUD glass shell, card border, shadow, blur, and image layer instead of only the background image layer. The minimum slider value is now `0.02` so the HUD can become genuinely transparent while controls remain readable.
- Updated the transparency implementation again so the slider no longer fades the selected photo into a white fallback. The HUD now has a full-strength image layer plus a separate slider-controlled glass overlay.
- Stopped automatic Mind Map `.excalidraw` saves on every prompt/response render. Visual maps are now saved once per app launch on quit, while JSONL trace logs still stream locally event by event.

## Verification

- `npm install` completed after network approval.
- `npm run build` passes.
- `npm run check` passes.
- Server is running at `http://127.0.0.1:8791`.
- `GET /api/health` returns `ok: true` and `hasOpenAIKey: true`.
- `GET /` returns `200 OK`.
- `GET /hud.html` returns `200 OK`.
- Fresh server now returns `Cache-Control: no-store` for `/hud.html`.
- First Electron launch showed the HUD window with Start/Stop, modes, hidden typed intake, and suggestion area.
- Latest build/check pass after the retro HUD redesign and soundscape controls.
- Fresh HUD/server was relaunched and `GET /api/health` plus `GET /hud.html` passed.
- Latest ambient HUD redesign build/check pass and fresh server route checks pass.
- Latest room-remembered reminder build/check pass:
  - `npm run build`
  - `npm run check`
- Latest HUD-task-removal, Mind Map, and audio patch build/check pass:
  - `npm run build`
  - `npm run check`
- Latest timer start/custom-duration patch build/check pass:
  - `npm run build`
  - `npm run check`
- Clean Electron relaunch after the timer patch succeeded. The app is listening at `http://127.0.0.1:8791`, and `/hud.html` responds from the relaunched process.
- After relaunch, the Electron terminal again showed an upstream `api.openai.com` Realtime `504 Gateway time-out` when voice was triggered. Treat that as separate from the local timer path.
- Latest Realtime-diagnostic build/check pass:
  - `npm run build`
  - `npm run check`
- Clean Electron relaunch after diagnostics succeeded. Current active session at handoff time: `npm run desktop` exec session `43462`.
- Latest Lilith relaunch succeeded. Current active session at handoff time: `npm run desktop` exec session `45572`.
- Latest live Realtime check succeeded: mic track live, system playback audio added as `System audio`, outbound mixed track is `MediaStreamAudioDestinationNode`, OpenAI Realtime returned `201`, assistant audio output played, and first completed user transcription triggered one controlled `response.create`.
- Latest canvas build/check passed, stale Electron lock was cleared, and Lilith was relaunched. Current active session at handoff time: `npm run desktop` exec session `4522`.
- `/trace.html` was fetched from the relaunched local server and returned `200 OK` with the new `Notes + Lines` UI.
- Latest prompt/response visibility build/check passed and Lilith was relaunched. Current active session at handoff time: `npm run desktop` exec session `7384`.
- Latest packaging build/check passed. The unsigned `.app` and `.dmg` were created successfully. The packaged app was launched directly from `release/mac-arm64/Lilith.app/Contents/MacOS/Lilith` and served `/hud.html` at `127.0.0.1:8791`.
- Latest `/Applications` launch fix passed:
  - `npm run check`
  - `npm run pack:mac`
  - `npm run dist:mac`
  - `codesign --verify --deep --strict --verbose=2 release/mac-arm64/Lilith.app`
  - `codesign --verify --deep --strict --verbose=2 /Applications/Lilith.app`
  - Replaced the broken `/Applications/Lilith.app` copy with the rebuilt app.
  - Stopped stale Lilith single-instance processes and removed stale `~/Library/Application Support/Lilith/Singleton*` lock files.
  - Launched `/Applications/Lilith.app`; `lsof` showed the running app from `/Applications/Lilith.app/Contents/MacOS/Lilith`.
  - `curl -sI http://127.0.0.1:8791/hud.html` returned `200 OK` after launching from `/Applications`.
- Latest stuck-mic/key-preflight fix passed:
  - `npm run check`
  - `npm run build`
  - `npm run pack:mac`
  - `npm run dist:mac`
  - Replaced `/Applications/Lilith.app` with the fixed build.
  - Removed the invalid local placeholder key file at `~/Library/Application Support/Lilith/.env.local`.
  - Launched `/Applications/Lilith.app`; `/hud.html` returned `200 OK`.
  - Health correctly reports `hasOpenAIKey:false` until a real key is saved through Preferences.
- Latest Preferences/key migration pass:
  - `npm run check`
  - `npm run build`
  - `npm run pack:mac`
  - `npm run dist:mac`
  - Replaced `/Applications/Lilith.app` with the redesigned settings build.
  - Launched `/Applications/Lilith.app`; `/settings.html` returned `200 OK`.
  - `GET /api/health` reports `hasOpenAIKey:true`.
  - Verified `Control Room` no longer appears in the settings HTML.
- Latest trust/dynamic Pomodoro/deployment pass:
  - `npm run check`
  - `npm run build`
  - `npm run pack:mac`
  - Replaced `/Applications/Lilith.app` with the rebuilt local app bundle.
  - `codesign --verify --deep --strict --verbose=2 /Applications/Lilith.app` passed.
  - Launched `/Applications/Lilith.app`; `lsof` showed `127.0.0.1:8791` listening.
  - Escalated localhost health check returned `ok:true`, `model:gpt-realtime-2`, `voice:marin`, `hasOpenAIKey:true`; `tokenOk:false` is expected for a raw curl without Electron headers.
  - Production notarized build was not run because it requires Apple Developer signing identity plus notarization credentials.
- Latest blank-HUD visibility fix:
  - `npm run check`
  - `npm run build`
  - `npm run pack:mac`
  - Replaced `/Applications/Lilith.app`.
  - Killed stale old Lilith process and stale local server process after `osascript quit` did not fully stop them.
  - Relaunched `/Applications/Lilith.app`.
  - Computer Use verified the HUD now renders the visible timer, mic/reset/timer/settings buttons, and no longer shows only traffic-light dots.
- Latest capture-quality filter pass:
  - `npm run check`
  - `npm run build`
  - `npm run pack:mac`
  - Replaced `/Applications/Lilith.app`.
  - Relaunched Lilith.
  - Verified `/client.js` served by the launched app contains `assessCaptureSignal`, `Skipped low-signal`, and the new capture policy prompt.
- Latest live timer/transparent HUD pass:
  - `npm run check`
  - `npm run build`
  - `npm run pack:mac`
  - Replaced `/Applications/Lilith.app`.
  - Relaunched Lilith.
  - `GET /api/health` returned `ok:true`, `hasOpenAIKey:true`.
  - Verified the served `/client.js` contains `syncConversationFocus`, `Session focus updated`, and the high-signal timer log.
  - Computer Use verified the HUD now shows the selected picture through the card, transparent rounded edges, readable timer numbers, and more obvious mic/reset/timer/settings buttons.
- Latest event-log/reconnect pass:
  - `npm run check`
  - `npm run build`
  - `npm run pack:mac`
  - Replaced `/Applications/Lilith.app`.
  - Relaunched Lilith.
  - `GET /api/health` returned `ok:true`, `hasOpenAIKey:true`.
  - Verified the served `/client.js` contains `persistTraceEvent`, `flushTraceEventsToDisk`, `appendEventLog`, and `isAgentPingIntent`.
  - Created the local log folder at `/Users/0xhoti/Library/Application Support/Lilith/logs`; today's JSONL file is created on the next captured event.
- Latest Settings transparency pass:
  - `npm run check`
  - `npm run build`
  - `npm run pack:mac`
  - Replaced `/Applications/Lilith.app`.
  - Relaunched Lilith.
  - `GET /api/health` returned `ok:true`, `hasOpenAIKey:true`.
  - Verified launched `/settings.html` exposes `min="0.02"` for HUD transparency.
  - Verified launched `/styles.css` uses `--hud-card-opacity` for card border, background, shadow, blur, and image opacity.
  - Computer Use verified the HUD is visible with the background image and readable controls/timer.
- Latest opacity/session-map-save pass:
  - `npm run check`
  - `npm run build`
  - `npm run pack:mac`
  - Replaced `/Applications/Lilith.app`.
  - Relaunched Lilith.
  - Computer Use verified the installed app opens with the HUD visible, selected photo visible, and readable controls/timer.
  - Dragged the HUD transparency slider down in Preferences; the HUD stayed image-backed instead of fading to a white card.
  - Escalated local health check returned `ok:true`, `model:gpt-realtime-2`, `voice:marin`, `hasOpenAIKey:true`; `tokenOk:false` is expected for raw curl without Electron headers.
  - Verified source and built output contain no `scheduleAutoSave`/`Autosaved` path and do contain `__privateCoachSaveSessionMindMap`, `saveSessionMindMapOnQuit`, and `lilith-session`.

After a later HUD relaunch, Computer Use timed out against Electron accessibility, so the layout fix was verified by build and route checks rather than a second screenshot.

## Key Decisions

- Keep this separate from Elocute/Inspomic for now so the one-week experiment can optimize for the user's personal thinking loop.
- Use Electron first for the macOS HUD. The risky question is the coaching behavior, not native packaging.
- Keep hackathon Kernel/Northstar/Tzafon/CUA ideas out of this first slice. Lilith is an audio/thinking companion; the browser-agent artifact layer can remain a separate project.
- Start with local heuristic cards so the product can be felt immediately, then move to model-generated cards once the UI loop is right.
- Preserve long-term context in visible editable memory: quarter goal, active projects, and beliefs.
- In HUD mode, do not render raw transcripts or typed thoughts. Show only suggestion cards.
- Keep the HUD minimal. The user explicitly wants max three visible buttons and the feeling that the mic is always listening.
- Add internet context before full browser control. Internet access should mean server-side source fetching and citation/context cards; browser control should be explicit, permissioned, and later.
- For laptop playback, use optional capture only. macOS/Electron may require choosing a screen/source even though the app disables video locally and only mixes audio.
- Soundscape awareness is not the same as diarization. The app can hear combined sources, but should not pretend to know speaker/source when uncertain.
- The HUD should not show task text. The timer card should remain mic/timer/settings only.
- The timer itself must work even without task clarity. Manual timer start and custom timer instructions should not be blocked by task-contract rules.
- The reminder/task layer is now a Mind Map surface. It should show task contracts, user thoughts, and Lilith responses as draggable read-only nodes.
- The task contract should become an agent-facing primitive later. Agents should consume structured task state rather than infer intent from messy transcripts.
- Realtime audio failures observed in Electron were provider 504s from `api.openai.com`, not just a silent local button failure. Watch the attached Electron terminal before changing UI.
- For public distribution, keep the first path direct from `lilith.albiona.dev`: BYO OpenAI key, local-first storage, signed/notarized DMG, checksum, and a plain-language trust page.
- Lilith's focus model should not worship the 25-minute Pomodoro. She should pick the smallest timebox that can create a visible artifact: 7 minutes can be enough for brainstorming if it ends in one conclusion.
- Treat Lilith personality changes like code: define behavioral evals before hardening the meta prompt.
- If the desktop app shows only the traffic-light dots again, first kill stale Lilith processes before assuming the packaged app is still broken. The stale process can survive a normal `open` relaunch and keep the old blank HUD focused.
- Capture should be high-signal by default. Do not save every transcript fragment. Save prompts, ideas, insights, feedback, decisions, objections, tasks, pitch lines, and explicit "capture/save/remember this" moments.
- The timer is now part of the product story: every high-signal interaction should either start a dynamic focus block or update the current task/goal in real time. Avoid resetting the timer when the user simply clarifies the task.
- HUD transparency must remain compatible with user-selected pictures. Do not make the BrowserWindow opaque again unless the blank-window bug returns and there is no better fix.
- Testing logs now have two surfaces: Mind Map for visual review, and JSONL files in `/Users/0xhoti/Library/Application Support/Lilith/logs` for durable inspection/debugging.
- The Settings transparency slider must keep affecting all visible HUD glass layers. Buttons/timer should stay readable by design; do not tie their opacity directly to the slider.

## Next Steps

1. Run a live voice test from `/Applications/Lilith.app`: first spoken thought should start the 5-minute planning timer and negotiate a 7, 12, 15, 25, 30, or 45 minute block.
2. Test the new hardening behavior by saying: "help me deploy this publicly" or "harden the Lilith personality prompt." Lilith should ask for the test/observable check or a behavioral eval before expanding.
3. Test the 7-minute flow by saying: "brainstorm this for 7 minutes and arrive at a conclusion." It should stage/use the `Brainstorm` profile and push toward options plus one conclusion.
4. Open Mind Map from the Electron tray/menu and verify prompts plus Lilith responses still show as simple notes and lines.
5. Click `Save local` and verify a `.excalidraw` file is written to the configured local folder, or that the folder picker appears if no folder exists yet.
6. Before public release, get Apple Developer Program access, install a `Developer ID Application` certificate, set notarization env vars, then run `npm run dist:mac:prod`.
7. Publish only after verifying `codesign`, `spctl`, checksum, first launch, mic stop/start, system audio permission copy, settings key save, and local export.
8. Move task contracts from localStorage into a durable local store before making this multi-session serious.
9. Add URL/source fetching as the first internet-access feature.
10. Replace local heuristic cards with structured model output from the Realtime session or a separate Responses call.
11. Add prompt eval fixtures for Lilith trust/personality behavior.
12. Add persistent saved sessions with selected cards, not raw audio.

## Commands

```bash
cd /Users/0xhoti/albicodes/active/mvp/private-coach
npm install
npm run build
npm run check
npm run start
npm run desktop
npm run dist:mac:prod
```
