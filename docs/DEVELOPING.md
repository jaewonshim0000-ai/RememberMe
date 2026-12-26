# Developing RememberMe

How to run, test and build the app. For what the app is and does, see the [README](../README.md).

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
| `npm run android:build` | Builds the Android app (see below) |

## Have a chat (the voice companion)

Have a chat uses Claude, so it needs a Claude API key. The key lives on a small server in `server/`, never in the app.

1. Copy `.env.example` to `.env` (git ignores it) and set `ANTHROPIC_API_KEY`.
2. Run the server alongside the app:

   ```bash
   npm run server
   ```

3. In the app: You → For my helper → Pages → **Chat with Claude** → turn on **Let Peggy chat** (it uses the person's own name), then open **Your server** and tap **Save and test**. With `npm run dev` the app reaches the server by itself, so leave the server address blank.

**Tap to talk** uses the browser's own speech recognition, so try it in Chrome, Edge or Safari, or in the Android app. Browser panes built into desktop apps (Codex, Claude, VS Code and other Electron apps) can't reach a speech service: the microphone fails as soon as it's tapped. Typing still works there, or open the app's address in Chrome.

For a phone or the Android app, set `ACCESS_CODE` in `.env` (without one, the server only listens on this computer). Then either run the server on your home Wi-Fi (see Android app below) or deploy it somewhere with https (any Node 24 host), and enter its address and the access code in Helper setup. Add the app's web address to `ALLOWED_ORIGINS` if it isn't one of the defaults.

The server uses Claude Opus 5.5, with the API's automatic fallback turned on (a request Claude declines on safety grounds is retried on another model rather than failing). It stores and logs no conversation content.

## Try it in a phone's browser

Calling, recording and the camera need a real phone, and phones only allow the microphone and PIN encryption on an https address.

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

## Android app

The Android app is the same app packaged with [Capacitor](https://capacitorjs.com), plus native Java in `android/app/src/main/java/com/familiarplace/app/` for lock-screen help.

To publish it, see [PUBLISHING.md](PUBLISHING.md).

Building needs JDK 21 and the Android SDK, with its path in `android/local.properties` (`sdk.dir=C:/Users/<you>/AppData/Local/Android/Sdk`; this file is git-ignored). Then run:

```bash
npm run android:build
```

To have the Android app reach a chat server on your home Wi-Fi, create `.env.android` (git ignores it) with `VITE_CHAT_SERVER_URL=http://<this computer's IP>:8787` and `VITE_CHAT_ACCESS_CODE=<the ACCESS_CODE from .env>`. The build fills them in under Chat with Claude → Your server, and the app allows that plain-http address. An APK built this way carries the access code, so don't share it publicly.

The app is written to `android/app/build/outputs/apk/debug/app-debug.apk`. To install it, copy that file to the phone (USB, Drive or email), open it, and allow installing apps from that source when asked. With USB debugging on, `adb install -r android/app/build/outputs/apk/debug/app-debug.apk` also works.

## iPhone app

The same app again, in `ios/`. Building it needs a Mac, so `.github/workflows/iphone.yml` does it on GitHub's for every push, taps through it in a simulator (`ios/smoke.yaml`), and keeps the screenshots. Sending it to TestFlight and the App Store is in [PUBLISHING.md](PUBLISHING.md).

With a Mac and Xcode, run `npm run ios:sync`, then `npx cap open ios`. After changing plugins, run `npm run ios:sync` on any computer and commit `ios/App/CapApp-SPM/Package.swift`.

The app has two plugins of its own, in `ios/App/App`, added in `SceneDelegate.swift`: `HelpWidgetPlugin` fills in the widget (`ios/App/HelpWidget`), and `SongPlayerPlugin` plays songs from YouTube. YouTube refuses an app that doesn't say which one it is, and an iPhone app's own page can't, so that player has a web view to itself. Android doesn't need it. `ios/widget.yaml` puts the widget on the simulator's Home Screen to photograph it.

An iPhone ignores a press held for more than about half a second, so the app makes slow presses count (`src/lib/slowPress.ts`).

What differs from Android: no help from the phone's lock screen and no one-tap calls (Apple allows neither), and no Have a chat.

## Check on a real phone

Nothing here can be tested without one. Steps 7 to 9 are for Android only, and on an iPhone Call asks first instead of ringing straight away.

1. Set up with a helper PIN, their PIN, and a trusted person whose number you can call.
2. Family → **Call**: the number pad opens with the number. Then Helper setup → Settings → Reminders and calls → **Call in one tap**, and Call rings straight away. Turn that person on under Settings → If they forget the numbers → **Choose each thing myself**, lock the phone, and check that Call rings from the lock-screen help too.
3. Helper setup → Pages → About them → Their own message → **Record it**: allow the microphone, record, then play it back.
4. Helper setup → Pages → Home → Front door → **Add a photo**: the camera or the gallery opens.
5. Home → **Read it to me**: the phone speaks.
6. Settings → Backup and your PIN → **Save a backup**: the share sheet opens, so save the file to Files or Drive. Then Settings → New phone, or start again → **Erase everything**, and on the first screen **Bring back a backup** → choose that file.
7. Settings → Opening the app → **Show “Tap for help”** is on, so allow notifications. Lock the phone: "RememberMe · Tap for help" appears on the lock screen. Tap it, and help opens without unlocking, showing only what a helper chose to show without the numbers, with no way into Today or Helper setup. **Try my numbers again** asks the phone to unlock, then opens the app. If the notification doesn't appear, check the phone's Settings → Notifications → Lock screen; some phones hide notifications there by default.
8. Restart the phone: the notification comes back.
9. Settings → Opening the app → **Open help by itself**: Android asks to activate RememberMe as a device admin app, so choose Activate. On Android 14 and later, if **Allow full-screen help** appears, tap it and allow it. Lock the phone and type a wrong PIN 4 times: help opens over the lock screen. Unlock with the right PIN, and the count starts again. To uninstall, turn this off first, or remove it under the phone's Settings → Security → Device admin apps.
10. Add something to the day for **Just today**, a few minutes from now, with Settings → Reminders and calls → **Remind** on: the phone reminds you once. It doesn't come again the next day, or the same day next week.
11. With the chat server reachable, Enjoy → **Chat** → **Tap to talk**: allow the microphone, say something, and the reply is spoken.
12. On an iPhone, follow Settings → **If the iPhone won’t unlock** → Show only a few apps. In Assistive Access, RememberMe fills the screen above the Back button, 4 wrong numbers open help, and Call and a reminder both work. Only a real iPhone can show this, and nothing here has confirmed that reminders come through in that mode.

## How it works

**The person's pages** (`src/components/Page.tsx`, `src/person.css`): one page component gives every screen its colour, back button and the Today / Enjoy / Help bar. Pages are laid out to fit a 390 by 844 phone without scrolling; photos shrink first on smaller phones, and pages scroll when the text is very large. What doesn't fit is the same route with `more=1`. `src/styles.css` holds what every page shares.

**Lock** (`src/lib/session.ts`): with a PIN, RememberMe opens at its keypad and locks again after 5 minutes in the background. Only a complete wrong PIN counts. The 4th wrong PIN in a row opens help, once per sequence. There is no lockout. Without a PIN, it opens straight to Today.

**Helper setup** (`src/screens/setup/`, `src/helper.css`) uses the same page component, with three places along the bottom: Overview, Pages and Settings. `common.tsx` has the two kinds of page: `HelperPage`, where each change saves by itself, and `EditPage`, which has a Save button and asks before losing changes. `src/lib/who.ts` picks the words for the person ("her day", or "their day" until a helper says). It is behind the helper PIN, which stays open for 10 minutes. Five wrong tries in a row mean a 30-second wait. A forgotten helper PIN can't be recovered: restore a backup or erase everything.

**Privacy by construction** (`src/lib/preview.ts`): locked screens receive only a `LockedPreview`, built by copying explicitly approved values. Everything starts off. `src/lib/shows.ts` groups those approvals into the few things a helper chooses between, and turns off anything whose value has gone. The router returns any private route to help while locked.

**Phone lock-screen help** (`LockHelpNotifier.java`, `LockHelpActivity.java`, `LockWatchAdmin.java`): a notification and a separate activity allowed to show over the lock screen, which runs the web app in over-lock mode. The device admin receiver uses only the `watch-login` policy and opens help through a full-screen notification after 4 wrong tries in a row.

**Calls** (`src/lib/calls.ts`, `CallsPlugin.java`): Android never shows the number pad over a locked phone, so a plain `tel:` link does nothing from the lock-screen help. With the phone-call permission, asked for only in Helper setup, the app calls directly, which does work there. In a browser, calls stay `tel:` links.

**Backups** (`src/lib/backup.ts`): one `.fpbackup` file holding everything, encrypted on the phone with AES-GCM using a key derived from the helper's password (PBKDF2-SHA256, 600,000 rounds).

**What helps** (`src/lib/wellbeing.ts`, `src/lib/activity.ts`): records which tools were opened and credits those used in the 30 minutes before **I feel better now**. Locked screens can only add to this record; they never read it.

**Photo match** (`src/lib/game.ts`): a pairs game with their own photos and names, filled out with bundled pictures.

**Have a chat** (`src/screens/companion/ChatView.tsx`, `src/lib/assistant.ts`, `server/`): the app talks only to the family's server, which calls Claude.

## Data and storage

- Everything is stored locally in IndexedDB (`src/lib/db.ts`), including photos and recordings. The iPhone app uses its own private files instead (`src/lib/files.ts`), because iOS may clear a web view's IndexedDB when the phone runs low on space.
- After setup the app asks the browser to keep its data. If the browser may still clear it, Settings says so.
- PINs are stored only as salted PBKDF2 hashes. Entered digits are never stored or logged.

## Project layout

```
src/
  lib/          session, router, preview, schedule, db, repo, store, media, playback, pin, backup,
                wellbeing, activity, game, assistant, listen, lockHelp
  app/          navigation context and path helpers
  components/   the person's page and tiles, photos, sound, switches, dialogs, form fields, PIN pad
  screens/      LockScreen, start/, locked/, companion/, setup/
  test/         unit and integration tests
server/         the Have a chat server (Node, holds the Claude API key)
android/        the Android app (Capacitor, plus native lock-screen help)
ios/            the iPhone app (Capacitor)
store/          icon, banner and screenshots for the store listings
public/         pictures that come with the app, and the spoken "I need…" phrases
docs/           design specs and implementation plans
```
