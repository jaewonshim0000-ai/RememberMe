# RememberMe

A phone-first app for people living with Alzheimer's or another dementia, set up together with someone they trust. If they can't get past RememberMe's own lock, four clear choices — **Home, Family, You, Routine** — show only what they chose to share. After unlocking, a daily companion adds the full views, guided routines, memories, favourite music, a gentle Photo match game, an optional voice chat companion, and Helper setup. An "I feel better now" button shows the Helper which tools actually help.

> **Promise:** If you can't unlock, you still have a way to get your bearings and reach someone you trust.

The app makes no medical claims. It does not diagnose anything, treat in any clinical sense, or read meaning into wrong PINs.

## Run it

Requires Node 20.19+ (tested on Node 24).

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:5173.

| Command | What it does |
| --- | --- |
| `npm test` | Runs all tests (Vitest + Testing Library) |
| `npm run typecheck` | Strict TypeScript check |
| `npm run build` | Type-checks, then builds to `dist/` with an offline service worker |
| `npm run preview` | Serves the production build (port 4173) |
| `npm run dev:phone` | Serves the app over https on your home network, so a phone can open it (port 5174) |
| `npm run server` | Starts the Have a chat server, which holds the Claude API key (port 8787) |

### Have a chat (the voice companion)

Have a chat uses Claude, so it needs a Claude API key. The key lives on a small server in `server/`, never in the app.

1. Copy `.env.example` to `.env` (git ignores it) and set `ANTHROPIC_API_KEY`.
2. Run the server alongside the app:

   ```bash
   npm run server
   ```

3. In the app: Helper setup → **Have a chat** → turn it on, then **Test connection**. With `npm run dev` the app reaches the server by itself, so leave the server address blank.

**Tap and talk** uses the browser's own speech recognition, so try it in Chrome, Edge or Safari, or in the Android app. Browser panes built into desktop apps (Codex, Claude, VS Code and other Electron apps) can't reach a speech service: the microphone fails as soon as it's tapped. Typing still works there, or open the app's address in Chrome.

For a phone or the Android app, set `ACCESS_CODE` in `.env` (without one, the server only listens on this computer), deploy the server somewhere with https (any Node 24 host), and enter its address and the access code in Helper setup. Add the app's web address to `ALLOWED_ORIGINS` if it isn't one of the defaults.

The server uses Claude Opus 5.5, with the API's automatic fallback turned on (a request Claude declines on safety grounds is retried on another model rather than failing). It stores and logs no conversation content.

### Try it on a phone

Calling, recording and the camera need a real phone, and phones only allow the microphone and PIN encryption on an https address. Some desktop preview panes block the microphone too, so a computer won't show everything.

1. Create a local certificate once (in Git Bash; it stays in `.cert/`, which git ignores):

   ```bash
   mkdir -p .cert && MSYS_NO_PATHCONV=1 openssl req -x509 -newkey rsa:2048 -nodes -keyout .cert/key.pem -out .cert/cert.pem -days 365 -subj "/CN=RememberMe dev"
   ```

2. Start the phone server:

   ```bash
   npm run dev:phone
   ```

3. With the phone on the same Wi-Fi, open the `https://192.168.…:5174` address it prints. The certificate is self-signed, so the phone warns once: choose **Advanced → Proceed**. If the phone can't connect, Windows Firewall may be blocking Node; allow it on private networks.

Data on the phone is separate from the computer's. Set up again there, or restore a backup.

### Android app

The Android app is the same app packaged with [Capacitor](https://capacitorjs.com). It adds what a phone browser can't do: help from the phone's lock screen (including after wrong PINs on the phone's own lock screen), saving backups through the share sheet, and Read aloud with the phone's own voice.

Building needs JDK 21 and the Android SDK, with its path in `android/local.properties` (`sdk.dir=C:/Users/<you>/AppData/Local/Android/Sdk`; this file is git-ignored). Then run:

```bash
npm run android:build
```

To have the Android app reach a chat server on your home Wi-Fi, create `.env.android` (git ignores it) with `VITE_CHAT_SERVER_URL=http://<this computer's IP>:8787` and `VITE_CHAT_ACCESS_CODE=<the ACCESS_CODE from .env>`. The build fills them in under Helper setup → Have a chat, and the app allows that plain-http address.

The app is written to `android/app/build/outputs/apk/debug/app-debug.apk`. To install it, copy that file to the phone (USB, Drive or email), open it, and allow installing apps from that source when asked. With USB debugging on, `adb install -r android/app/build/outputs/apk/debug/app-debug.apk` also works.

**Check on the phone** (nothing here can be tested without one):

1. Set up with a helper PIN, their PIN, and a trusted person whose number you can call.
2. Family → **Call**: the dialer opens with the number.
3. Helper setup → About you → **Record**: allow the microphone, record, then play it back.
4. Helper setup → Home → **Choose photo**: the camera or the gallery opens.
5. Home → **Read aloud**: the phone speaks.
6. Settings → **Save a backup**: the share sheet opens, so save the file to Files or Drive. Then Erase everything → **Restore from a backup** → choose that file.
7. Settings → Lock → **Get help from the lock screen** is on, so allow notifications. Lock the phone: "RememberMe · Tap for help" appears on the lock screen. Tap it, and help opens without unlocking, showing only the Before unlock items, with no way into Today or Helper setup. **Try PIN again** asks the phone to unlock, then opens the app.
8. Restart the phone: the notification comes back.
9. Settings → Lock → **Open help after wrong phone PINs**: Android asks to activate RememberMe as a device admin app, so choose Activate. On Android 14 and later, if **Allow full-screen help** appears, tap it and allow it. Lock the phone and type a wrong PIN 4 times: help opens over the lock screen. Unlock with the right PIN, and the count starts again. (RememberMe only asks Android to tell it when an unlock try is wrong or right. To uninstall, turn this off first, or remove it under the phone's Settings → Security → Device admin apps.)

If the notification doesn't appear on the lock screen, check the phone's Settings → Notifications → Lock screen. Some phones hide notifications there by default.

10. With the chat server reachable (see Have a chat), Today → **Have a chat** → **Tap and talk**: allow the microphone, say something, and the reply is spoken.

## First run

A new install opens on **Welcome**:

- **Set up for someone** — six short steps: a 6-digit helper PIN, their name and photo, their 4-digit PIN (or no PIN), home, one trusted person, and what may show before unlock. Steps save as you go.
- **Look around with a sample family** — the fictional Peggy and family, clearly marked. Sample PIN `2580`. **Start setting up for real** removes it.
- **Restore from a backup** — for a new phone.

## How it works

**Lock** (`src/lib/session.ts`): with a PIN, RememberMe opens at its keypad and locks again after 5 minutes in the background. Only a complete wrong PIN counts. The 4th wrong PIN in a row opens help, once per sequence. There is no lockout: help is always one tap away. Without a PIN, it opens straight to Today.

**Helper setup** is behind the helper PIN, which stays open for 10 minutes. Five wrong tries in a row mean a 30-second wait. A forgotten helper PIN can't be recovered: restore a backup or erase everything.

**Privacy by construction** (`src/lib/preview.ts`): locked screens receive only a `LockedPreview`, built by copying explicitly approved values. Every **Show before unlock** switch starts off. The router returns any private route to help while locked.

**Backups** (`src/lib/backup.ts`): one `.fpbackup` file holding everything, encrypted on the phone with AES-GCM using a key derived from the helper's password (PBKDF2-SHA256, 600,000 rounds). A forgotten password means the backup can't be opened.

**What helps** (`src/lib/wellbeing.ts`): the app quietly notes which tools the person opens (Home, Family, a voice message, a call, Music, Memories, Photo match, Have a chat…). **I feel better now**, on Today and both help screens, records a success and credits the tools used in the previous 30 minutes, or "on their own" if none. Helper setup → What helps charts the last 30 days and the last 8 weeks, lists mood notes from chats, and can ask Claude for a short summary of patterns (it sends the times, the tools and the mood notes, and nothing else from the phone). Locked screens can only add to this record, through `src/lib/activity.ts`; they never read it.

**Photo match** (`src/lib/game.ts`): a pairs game with their own photos and names, filled out with bundled pictures. 4, 6 or 8 cards, no timer, no score and no way to lose.

**Have a chat** (`src/screens/companion/ChatView.tsx`, `server/`): tap to talk, and the reply appears in large text and is spoken. Off by default. When it's on, what's said in a chat goes to the family's server and to Anthropic. With **Tell Claude about them** on, Claude also gets their name, family first names, the home cue, today's plan and song and memory titles; never phone numbers, addresses, PINs, photos or recordings. If they mention pain, a fall or feeling unsafe, a Call button for their trusted person appears. After each chat only a short mood note is kept, on the phone.

**Accessibility**: Atkinson Hyperlegible font, rem sizing, large high-contrast targets, visible focus, keyboard support, focus moved to each screen's heading, labelled switches, alt text and transcripts, no automatic audio except optional background music, reduced-motion support.

## Data and storage

- Everything is stored locally in IndexedDB (`src/lib/db.ts`), including photos and recordings. No upload, analytics, location or automatic messaging. The one exception is Have a chat, which is off until a Helper turns it on: chat messages go to your server and to Anthropic, and nothing stored on the phone goes with them.
- After setup the app asks the browser to keep its data. If the browser may still clear it, Settings says so: keep a recent backup.
- PINs are stored only as salted PBKDF2 hashes. Entered digits are never stored or logged.

## Honest limits

- **PIN hashes stop casual snooping only.** Anyone who can copy the app's storage can brute-force a 4- or 6-digit PIN in seconds. The phone's own lock is the real protection.
- **The lock is RememberMe's own**, not the phone's lock screen. Android doesn't let apps replace its lock screen. On Android, RememberMe can watch it instead: after 4 wrong PINs in a row there, help opens over it.
- **Backups are built in memory**, which is fine up to a few hundred MB.
- It should be tested with people living with memory difficulties and their care partners before any wide rollout.
- **Have a chat is company, not care.** Claude can make mistakes, isn't a doctor, and can't call anyone itself. "What helps" shows patterns in app use, not medical findings.
- **The chat server's access code is a shared secret.** Anyone with the address and the code can use your Claude credit; change it if it leaks.

## Sample content

All sample people, places and numbers are fictional. Phone numbers use the UK range reserved for drama (07700 900xxx). Illustrations in `public/demo/*.svg` were drawn for this project; voice clips were generated locally; the two songs are original music-box melodies.

## Project layout

```
src/
  lib/          session, router, preview, schedule, db, repo, store, seed, media, playback, pin, backup,
                wellbeing, activity, game, assistant, listen
  app/          navigation context and path helpers
  components/   buttons, tiles, photos, sound, switches, dialogs, form fields, PIN pad
  screens/      LockScreen, start/, locked/, companion/, setup/
  test/         unit and integration tests
server/         the Have a chat server (Node, holds the Claude API key)
public/demo/    sample illustrations, voice clips and songs
docs/           design specs and implementation plans
```
