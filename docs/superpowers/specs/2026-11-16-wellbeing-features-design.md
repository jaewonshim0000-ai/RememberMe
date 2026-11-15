# "What helps", Photo match, and Have a chat — design

**Date:** 2026-11-16
**Status:** Shaped with the user's answers (audience, API key handling, game type, tracking, chat privacy, server hosting); the user then said "stop asking questions and you decide instead", so the remaining details below were decided by Claude.

## Why these three

The user asked for a minigame, a way to see "what was more effective", and a voice AI assistant built on the Claude API. The app's audience stays the same: people living with Alzheimer's disease or another dementia, and the Helper (the guardian) who sets the app up with them.

- **What helps** turns "I feel better now" into a record of which tools actually settle the person, so the Helper can tailor support.
- **Photo match** is a gentle, no-fail memory and reminiscence game using their own photos.
- **Have a chat** is a voice companion for company, reassurance and gentle reorientation, which also notes the person's mood for the Helper.

## Global rules (unchanged, restated)

- Locked screens get only the `LockedPreview`. New data (`wellbeing`, `assistant`) is never read by `buildLockedPreview`. Locked screens may *write* to the activity log through `src/lib/activity.ts` (a write-only event channel); they never read it.
- Plain British English, large targets, a label on every control, `data-screen-heading` on each screen's `h1`, and reduced-motion support.
- No automatic audio. Speech in the chat happens only as the reply to something the person just said.
- Old saved data and old backups load with the new fields at their defaults.
- **One deliberate exception to "everything stays on the phone":** Have a chat sends conversations to the family's own server and on to Anthropic. It is off by default, and the Helper turns it on in Helper setup after reading what is sent.

## Feature A: What helps

### Data

`AppData.wellbeing: Wellbeing` (a new key-value slice, default empty):

```ts
type ToolId = 'home' | 'family' | 'voice' | 'call' | 'you' | 'routine' | 'memories' | 'music' | 'needs' | 'card' | 'game' | 'chat';
interface ToolUse { at: number; tool: ToolId }
interface FeelBetter { id: string; at: number; tools: ToolId[] }   // [] = felt better on their own
interface MoodNote { id: string; at: number; note: string; checkIn: boolean }
interface Wellbeing { uses: ToolUse[]; wins: FeelBetter[]; moodNotes: MoodNote[]; summary: { text: string; at: number } | null }
```

- Entries older than 180 days are dropped whenever the slice is written.
- The same tool opened again within 60 seconds is not logged twice.
- Backups include the slice, because a backup is the whole `AppData`.

### Logging tool use

- **Route-based** (in the app shell): `home`/`places`/locked Home → `home`; `family`/`contact`/locked Family → `family`; `you`/locked You → `you`; `routine`/`routine-play`/locked Routine → `routine`; `memories`; `music`; `needs`; `card`; `game`; `chat`; demo `call` and locked call → `call`.
- **Action-based:** playing a family member's voice message → `voice`; tapping a real Call button → `call`; pressing Play in the music corner or on the Music screen → `music`. Background music that starts by itself is not logged, because the person didn't choose it.

### "I feel better now"

- A full-width button (Smile icon) on Today (under the four tiles), on the unlocked help screen, and on the locked help screen (under "I need…").
- A tap records a `FeelBetter` that credits every tool used in the last 30 minutes, counting only since the previous success. With no tools, it's recorded as "on their own".
- A second tap within 2 minutes doesn't record again; it just shows the thanks.
- Feedback: a calm notice, "That's good to hear, Peggy." It uses the name only when one is available: unlocked, the preferred name; locked, only if `approvals.youName` is on.

### Helper view: Helper setup → What helps (`/setup/insights`)

- **Summary line:** "Felt better 14 times in the last 30 days."
- **What helped most (last 30 days):** horizontal bars, one per tool that was credited, plus "On their own", sorted by count.
- **Week by week (last 8 weeks):** a line chart of successes per week, plus the top 3 tools as separate lines.
- **Mood notes from chats:** the newest first (up to 20), with date and time; notes flagged "worth checking in" are highlighted.
- **Ask Claude for a summary:** shown when Have a chat is turned on. It sends the last 8 weeks of successes, tool-use counts and mood notes (nothing else from the phone) and shows 3–5 plain sentences about patterns, including time-of-day patterns. The latest summary is kept.
- **Clear this history** (with a confirmation).
- The charts are hand-written SVG. No chart library.

## Feature B: Photo match (`/game`, unlocked only)

- **Opened from** a Today tile: "Photo match · A gentle matching game".
- **Pictures:**
  - The person's own photos, each with its label: their own photo (their name), contacts (name), memories (title), the home photo (home label), familiar spaces (label) and songs (title).
  - If there are fewer photos than pairs needed, the gaps are filled from the bundled pictures in `public/demo/` (cat, piano, garden and so on, never people).
  - The deck uses as many personal photos as it can, chosen at random.
- **Sizes:** 4, 6 (default) or 8 cards. The last size picked is saved in `prefs.gameCards`.
- **Play:**
  - Tap a card to turn it face up.
  - Two matching cards stay up, glowing. Their label is announced in a live region, and spoken if Read aloud is on and speech is available.
  - Two different cards stay face up until the next tap, which turns them back and turns over the newly tapped card.
  - No timer, score, move count or losing.
- **Finished:** "You found them all!" shows each picture with its label, plus **Play again**, **More cards** (up to 8) and **Fewer cards** (down to 4).
- **Accessibility:** each card is a `button` labelled "Card 3, face down" or "Card 3, Maya". The flip animation is turned off under reduced motion.

## Feature C: Have a chat

### The person's screen (`/chat`, unlocked only)

- **Opened from** a Today tile, "Have a chat · A friendly voice to talk with", shown only when the Helper has turned it on.
- **Greeting:** written on screen, not spoken: "Hello, Peggy. I'm here for a chat. Tap the big button and tell me how you're getting on."
- **Tap and talk:**
  1. A large round button. A tap starts listening ("Listening… tap when you've finished").
  2. The words appear as the person's bubble, then "Thinking…".
  3. Claude's reply appears in large text and is spoken. **Stop** cuts the speech; **Say it again** repeats it.
  4. Each turn needs a tap; the phone never listens by itself.
- **Type instead:** a text box and Send button. Shown automatically when voice input isn't available or the microphone was refused, and available behind a link otherwise.
- **Call suggestion:** when the server says `callSuggested`, a Call button for the trusted person appears under the reply. The trusted person is the contact approved for before unlock, then the primary contact, then the first contact. It reuses `CallAction` (demo mode for the sample family).
- **Finish chat**, or leaving the screen, ends the conversation. If the person said anything, the app asks the server for a mood note and saves it to `wellbeing.moodNotes`. The transcript is not stored anywhere.
- **Failures:**
  - Can't reach the server: "I can't reach the chat right now." The Call button is shown.
  - Wrong access code: "The chat isn't set up properly. Ask your helper to check Helper setup."
  - Claude declined: a gentle generic reply.
- **History length:** only the last 20 turns are sent with each request.

### Context sent to Claude

- **Always:** the local date and time when the chat started, as words.
- **Only when "Tell Claude about them" is on:**
  - their preferred name and introduction
  - each contact's first name and relationship, and who the trusted person is
  - the home's label and landmark cue
  - today's plan and today's note
  - song titles and memory titles
- **Never:** PINs, phone numbers, addresses, photos, recordings, or the wellbeing log.

### Helper setup → Have a chat (`/setup/chat`)

- **Turn on Have a chat** (off by default). Its description explains that what the person says is sent to the family's server and to Anthropic (Claude) to write replies, and that transcripts aren't kept.
- **Tell Claude about them** (off by default), with a description of what is sent and what never is.
- **Server address:** blank means the same address as the app, which is how `npm run dev` works. On a phone or in the Android app, use the server's full https address.
- **Access code:** a password field.
- **Test connection:** calls `GET /api/health` and reports "Connected", "The access code is wrong", "The server has no Claude API key yet" or "Can't reach the server".
- The page saves with its Save button. The access code is stored only on the phone and in encrypted backups.

### Voice input

- **Browser:** the Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`), language `en-GB`, one result.
- **Android app:** `@capacitor-community/speech-recognition` 7.0.1, because Android's WebView has no Web Speech API. It needs the RECORD_AUDIO permission, which the app may already request for recording.
- **Output:** the existing `speak()` (the phone's text-to-speech on Android, `speechSynthesis` in browsers).

## The server (`server/`)

- **Stack:** Node 24 running TypeScript directly (type stripping), plus the official `@anthropic-ai/sdk`. Started with `npm run server`. It reads `.env` (git-ignored) for `ANTHROPIC_API_KEY`, `ACCESS_CODE`, `PORT` (default 8787) and `ALLOWED_ORIGINS`.
- **Routes:**

  | Route | Body | Returns |
  |---|---|---|
  | `GET /api/health` | — | `{ ok: true, ready: boolean }` (ready = an API key is set) |
  | `POST /api/chat` | `{ messages: [{role, text}], context: string }` | `{ reply, callSuggested }` |
  | `POST /api/mood-note` | `{ messages }` | `{ note, checkIn }` |
  | `POST /api/summary` | `{ wins, uses, moodNotes }` (timestamps and tool ids) | `{ summary }` |

- **Rules:**
  - Every route needs the `x-access-code` header, compared in constant time.
  - Bodies are limited to 64 KB.
  - 30 requests per minute per IP.
  - CORS is limited to `ALLOWED_ORIGINS`, by default the dev ports plus the Capacitor origins `https://localhost` and `capacitor://localhost`.
  - No conversation content is logged or stored.
- **Claude requests:**
  - Model `claude-opus-5-5`, via `client.beta.messages.create`.
  - Beta `server-side-fallback-2026-07-01` with `fallbacks: "default"`, so a safety decline is retried on another model rather than failing.
  - Prompt caching with automatic `cache_control`.
  - **Chat** and **mood note** use effort `low` and structured JSON output (`output_config.format`), checked again on the server.
  - **Summary** uses effort `medium` and returns plain text.
  - A final `stop_reason: "refusal"` returns a gentle default reply rather than an error.
- **Dev wiring:** Vite proxies `/api` to `http://127.0.0.1:8787` in `dev`, `dev:phone` and `preview`, so the browser app needs no server address in development.

## Sample family

- `wellbeing` holds eight weeks of generated history (deterministic, relative to now), where music and family voice messages help most and late afternoons are harder. It also has five mood notes, one flagged.
- Have a chat is turned on, with "Tell Claude about them" on (all fictional). The server address is blank and there's no access code, so it works with `npm run server` in development.

## Testing

- **Unit tests:**
  - wellbeing: crediting, dedupe, pruning, the 30-day and 8-week aggregates
  - game: deck building, fallbacks, the flip reducer
  - router: the new routes and that they are blocked while locked
  - assistant client: error mapping and context building
  - server: access code, validation, CORS, refusal handling, request shape, using a fake Anthropic client
- **Whole-app tests:** "I feel better now" on Today records a success credited to Music after opening Music; the Photo match game finishes; the chat tile shows only when turned on.
- **Browser check:** the full flow against the dev server, with the chat answered by a local stand-in for the Messages API (no real API key in this environment).
- **Phone-only checks:** voice input in the Android app, and spoken replies on a phone.
