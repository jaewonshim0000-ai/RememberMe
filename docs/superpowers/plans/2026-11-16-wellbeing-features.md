# What helps, Photo match, Have a chat: implementation plan

Spec: `docs/superpowers/specs/2026-11-16-wellbeing-features-design.md`. Executed inline by Claude (the user asked for no further questions).

## 1. Data and logging
- `src/lib/types.ts`: add `ToolId`, `ToolUse`, `FeelBetter`, `MoodNote`, `Wellbeing`, `AssistantSettings`; add `Prefs.gameCards`; add `AppData.wellbeing` and `AppData.assistant`.
- `src/lib/defaults.ts`: add `emptyWellbeing()`, `defaultAssistant()`, and `gameCards: 6`.
- `src/lib/db.ts`: add `wellbeing` and `assistant` to `KV_KEYS`. No IndexedDB version bump, since the kv store is untyped.
- `src/lib/repo.ts`: add both to `ALL_SLICES`, normalise them in `loadAppData`, and default `assistant` and `wellbeing` on restore.
- `src/lib/wellbeing.ts` (pure): `TOOL_LABELS`, `toolForRoute`, `addUse`, `addWin`, `prune`, `helpedMost`, `weekly`.
- `src/lib/activity.ts`: write-only channel with `noteUse(tool)` and `noteFeelBetter()`, plus `setActivitySink`.
- `src/lib/store.tsx`: `updateWellbeing(fn)`, an atomic read-modify-write inside the queue; register the activity sink; keep the `wellbeing` and `assistant` slices out of media cleanup.
- Hooks:
  - `App.tsx` Shell logs tools by route.
  - `PhoneCallButton` logs `call`.
  - `AudioButton` gets an `onPlay` prop, used by the family voice message (unlocked and locked).
  - The music `play()` logs `music`.
- `src/components/FeelBetter.tsx`, placed on Today, `HelpUnlocked` and `LockedHelp`.
- Tests: `src/test/wellbeing.test.ts`.

## 2. What helps page
- Load the dataviz skill before writing chart code.
- `src/components/charts.tsx`: `HBarChart`, `WeeklyLineChart` (SVG).
- `src/screens/setup/SetupInsights.tsx`, the router's `insights` section, and a SetupHub item.

## 3. Photo match
- `src/lib/game.ts` (pure): `gamePictures(data)`, `FALLBACK_PICTURES`, `buildDeck`, `flipCard`.
- `src/screens/companion/GameView.tsx`, the `/game` route, and a Today tile. CSS.
- Tests: `src/test/game.test.ts`.

## 4. Server
- `npm i @anthropic-ai/sdk@1.3.0` (released at least two weeks ago).
- `server/prompts.ts`, `server/claude.ts` (Claude calls + validation), `server/app.ts` (`createHandler`: CORS, access code, limits, routes), `server/index.ts` (env and listen).
- `server/tsconfig.json`; typecheck script; `npm run server`; `.env.example`; `.gitignore` `.env`.
- Vite `/api` proxy for dev, phone and preview.
- Tests: `src/test/server.test.ts` (node environment, fake client).

## 5. Have a chat
- `npm i @capacitor-community/speech-recognition@7.0.1`.
- `src/lib/listen.ts`: web and native speech recognition.
- `src/lib/assistant.ts`: `aboutThem(data, now)`, `callAssistant`, `AssistantError`.
- `src/screens/companion/ChatView.tsx`, the `/chat` route, and a Today tile (only when enabled).
- `src/screens/setup/SetupChat.tsx`, the router's `chat` section, and a SetupHub item.
- Android: RECORD_AUDIO in the manifest, then `cap sync`.
- Tests: `src/test/assistant.test.ts`; router tests.

## 6. Sample family, docs, verification
- `src/lib/seed.ts`: sample wellbeing history and assistant settings.
- README: run the server, the privacy note, phone checks.
- `npm test`, `npm run typecheck`, `npm run build`; browser check with dev server, API server and a local stand-in for the Messages API.
