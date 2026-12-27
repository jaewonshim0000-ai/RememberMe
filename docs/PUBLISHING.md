# Publishing RememberMe

How to put RememberMe on Apple's App Store and Google Play. Building and testing in general is in [DEVELOPING.md](DEVELOPING.md).

| | App Store | Google Play |
| --- | --- | --- |
| Account | Apple Developer Program, $99 a year | Play Console, $25 once |
| Built on | GitHub's Macs (no Mac needed) | This computer |
| Command | Actions → **iPhone app** → **Run workflow** | `npm run android:release` |
| Pictures | `store/iphone-*.png` | `store/android-*.png`, `store/icon-512.png`, `store/play-banner-1024x500.png` |

Both store builds leave out Have a chat. See [below](#have-a-chat-isnt-in-the-store-version).

## Before either store

- [x] Fill in the name and contact address in [PRIVACY.md](../PRIVACY.md), and the same address under Support in the [README](../README.md). Both must be on the `main` branch: the app links to the policy there (`PRIVACY_POLICY_URL` in `src/screens/setup/SetupSettings.tsx`), and the stores ask for both addresses. If the repository is renamed or made private, host the policy somewhere public and update that address.
- [x] Decide the app's ID: `com.familiarplace.app`. It can never change once a build is uploaded. To change it before that, edit `appId` in `capacitor.config.ts`, `applicationId` in `android/app/build.gradle`, `PRODUCT_BUNDLE_IDENTIFIER` (four times) in `ios/App/App.xcodeproj/project.pbxproj`, the group in `ios/App/HelpWidget.entitlements` and `ios/App/App/HelpWidgetStore.swift`, and `appId` in `ios/smoke.yaml`.
- [ ] Try it on a real phone: "Check on a real phone" in DEVELOPING.md, without the chat step.

## App Store

### 1. Set up the account (once)

1. Join the [Apple Developer Program](https://developer.apple.com/programs/).
2. In [Identifiers](https://developer.apple.com/account/resources/identifiers/list), add an App Group, `group.com.familiarplace.app`, then two App IDs: `com.familiarplace.app`, and `com.familiarplace.app.HelpWidget` for the widget. On both, tick **App Groups** and choose that group, and leave every other capability off. Done. Without them the build fails with "Authentication failed" and "No profiles": the key it signs in with can't set these up by itself.
3. In [App Store Connect](https://appstoreconnect.apple.com) → Apps, add a new app with that bundle ID. Done: it is **RememberMe: Dementia Companion**, Apple ID 6852251389. The name under the icon on the phone stays RememberMe.
4. In App Store Connect → Users and Access → Integrations → App Store Connect API, create a team key with **Admin** access. Signing in the cloud doesn't work with less. The `.p8` file downloads only once, so keep it somewhere safe, such as a password manager. Anyone with it can act on your developer account.
5. On GitHub, in the repository's Settings → Secrets and variables → Actions, add four repository secrets:

| Secret | What it is |
| --- | --- |
| `APPLE_TEAM_ID` | The 10-character Team ID on your developer account's Membership page |
| `APP_STORE_KEY_ID` | The key's ID |
| `APP_STORE_ISSUER_ID` | The issuer ID, above the list of keys |
| `APP_STORE_KEY` | The whole text of the `.p8` file |

### 2. Build and send it

On GitHub: Actions → **iPhone app** → **Run workflow**, on `main`. It runs the tests, builds the app, taps through it in a simulator, then signs it and sends it to App Store Connect. The **Run workflow** button appears once `.github/workflows/iphone.yml` is on `main`. To build another branch, use `gh workflow run iphone.yml --ref gentler-days`.

Add the four secrets before starting a run: GitHub reads them when it starts. If a run fails with "not acquired by Runner", no Mac was free, so choose **Re-run failed jobs**.

Every push to `main` or `gentler-days` does the same without the last step, and leaves screenshots of the real iPhone app on the run's page. Build numbers go up by themselves. For a new version, raise `MARKETING_VERSION` (four times: the app and its widget must match) in `project.pbxproj`.

The job uses Xcode 26. From April 2027 Apple needs Xcode 27: change both `runs-on: macos-26` lines to the GitHub image that has it.

### 3. Test with TestFlight

The build appears in App Store Connect → TestFlight after a few minutes. Add yourself as an internal tester, install Apple's TestFlight app on an iPhone, and go through the checklist in DEVELOPING.md.

### 4. Submit it

These are filled in on the 1.0 draft, with build 9. A newer build has to be chosen there by hand.

| Section | Answer |
| --- | --- |
| Category | Health & Fitness, then Lifestyle. Medical gets stricter checks, and RememberMe makes no medical claims. |
| Price and countries | Free, everywhere except mainland China, which asks for a security assessment and an AI declaration. Not offered on Macs or Apple Vision Pro, where it hasn't been tried. |
| Release | By hand, after Apple approves it |
| Pictures | `store/iphone-*.png`, resized to 1206 × 2622 for the medium iPhone slot. Apple reuses them for the other sizes. |
| Privacy policy | The public address of PRIVACY.md |
| App privacy | Two kinds of data, both collected by YouTube when a song plays from there, never by RememberMe: **Usage Data → Product Interaction** (Apple counts listening and video views) and **Usage Data → Advertising Data** (its adverts). For both: used for App Functionality and Third-Party Advertising, not linked to the user, not used for tracking. The player is YouTube's "privacy-enhanced" one, and the iPhone app keeps none of its cookies. Press **Publish** on that page before submitting. |
| Age rating | 9+. Everything is None or No, except **Health or Wellness Topics**: Yes, for the breathing circle and What helps, and **Advertising**: Yes, for YouTube's. |
| Content rights (App Information) | Yes, it shows third-party content, and you have the rights: YouTube's songs play in YouTube's own player. Apple won't take the app without this answer. |
| Regulated medical device | No |
| Support address | The README's Support section: `https://github.com/jaewonshim0000-ai/RememberMe#support` |
| Encryption | Already answered in the app: only Apple's own, for the PINs and the backup file |
| Sign-in for review | Not needed. Give the notes below. |
| EU trader status | Yours to answer, if you sell in the EU |

**Notes for the reviewer**

> No account is needed. Tap "Set up for someone", type the name Peggy and tap Next, tap "Skip for now" twice, type the 4 numbers 2580 (twice), tap Next, and type the helper PIN 254789 (twice). At the end, "Show me around" gives a short tour of the helper's pages. To return to them later, go to Today → You → For my helper and type the helper PIN. Everything a family adds is stored on the phone. Songs can be added from a YouTube link: they play in YouTube's own player, always in view. The widget says who the person is, only if the helper allows it, and opens help. RememberMe makes no medical claims and doesn't diagnose or treat anything.

### What the iPhone app doesn't have

- **Help from the phone's own lock screen**, and help after wrong phone PINs. Apple doesn't allow either. Help from RememberMe's own keypad works the same, and Settings → **If the iPhone won’t unlock** shows a Helper how to use Assistive Access and Medical ID instead.
- **One-tap calls.** Tapping Call shows the iPhone's own "Call…" question first.
- Recordings made on Android may not play on an older iPhone after moving a backup across.

## Google Play

### 1. Create an upload key (once)

Play only accepts an app bundle signed with your own key. Create one with the JDK's `keytool`, in Git Bash from the project folder:

```bash
keytool -genkeypair -v -keystore android/rememberme-upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
```

Then create `android/keystore.properties`:

```properties
storeFile=rememberme-upload.jks
storePassword=<the keystore password>
keyAlias=upload
keyPassword=<the key password>
```

Git ignores both files. **Back them up somewhere safe**, like a password manager. With Play App Signing (the default), Google holds the key that signs the app people install. If you lose this upload key, Play support can reset it, but that takes days.

### 2. Build the release

```bash
npm run android:release
```

This type-checks, runs the tests, builds and signs `android/app/build/outputs/bundle/release/app-release.aab`. Upload that file, to **Internal testing** first.

Before every upload after the first, raise `versionCode` (and usually `versionName`) in `android/app/build.gradle`. Play refuses a versionCode it has already seen.

A release build differs from `npm run android:build`: there's no Have a chat, `.env.android` isn't used, and plain-http traffic is blocked.

### 3. Play Console

**New personal developer accounts** must run a closed test with at least 12 testers for 14 days in a row before they can apply for production. Start that early.

| Section | Answer |
| --- | --- |
| Privacy policy | The public address of PRIVACY.md |
| Ads | No ads |
| App access | All features work without an account. Use the reviewer notes above. |
| Content rating | Fill in the questionnaire. There's no violence, user-generated sharing, gambling or purchases. |
| Target audience | 18 and over |
| Data safety | RememberMe collects nothing. Declare what YouTube's player collects when a Helper adds a song from there: **App interactions**, for App functionality and Advertising or marketing. Calls and maps are opened only when the person taps them and handled by those apps, and the backup file goes only where the Helper sends it. |
| Health apps | Choose the categories that fit. Keep to what the app does: RememberMe makes no medical claims and doesn't diagnose or treat anything. |
| Full-screen intent | Declare it, for opening help over the lock screen after wrong PINs. RememberMe isn't an alarm or calling app, so on Android 14 and later the person allows it in the phone's settings. The app already shows an **Allow full-screen help** button for that. |

Things reviewers look at closely:

- **Device admin.** RememberMe uses only the `watch-login` policy. Android won't uninstall an active device admin app until it's turned off. The app explains this in Settings, and the privacy policy says how. Say it in the store description and the review notes too, so it doesn't look like the app blocks uninstalling.
- **Lock-screen notification and showing over the lock screen.** Its words are generic, and the screen shows only what the Helper chose. Mention this in the review notes.
- **Calls and exact alarms.** Both are asked for only in Helper setup: calls so that Call works from the lock screen, exact alarms so that reminders come on time.

## Words for both listings

Avoid words like "treats", "improves memory" or "clinically proven". The App Store listing shouldn't mention Android.

**Subtitle (App Store, up to 30 characters):** Family, memories, daily help

**Short description (Play, up to 80):** A calm companion for people living with dementia, set up by someone they trust.

**Keywords (App Store, up to 100):** alzheimer,carer,caregiver,routine,reminders,photos,calm,elderly,senior,music,planner,voice,simple

Apple already searches the name and subtitle, so their words aren't repeated here.

**Description**

> RememberMe keeps a person's world close at hand: who their family are, where home is, what today looks like, and the music and memories that matter to them.
>
> It's made for people living with dementia, and set up together with someone they trust.
>
> HELP THAT'S STILL THERE
> If their RememberMe numbers won't come back, the app never locks them out. Four clear choices appear: Home, Family, You and My day. Each shows only what you chose to share.
>
> A CALM DAY
> • Today: the day, the time and the one thing that comes next
> • Step-by-step help with everyday things, such as getting ready to go out
> • Family, with photos, voice messages and a Call button
> • Memories, music, and gentle things to do, with no scores and no timers
> • A widget that says who they are, and opens help with one tap
> • "I need…" pictures to show someone nearby
> • "Where is my…?" to find everyday things
>
> FOR HELPERS
> • Set up in six short steps, with a look round if you're new to it
> • Add their favourite songs from a YouTube link, a file, or your own voice
> • See what helps them feel better, and when
> • Encrypted backups in one file
>
> PRIVATE
> What you add stays on the phone. No account and no tracking. Songs you add from YouTube play from YouTube, which may show adverts.
>
> RememberMe makes no medical claims. It doesn't diagnose or treat anything.

The people in the `store/` pictures are made up, so they're safe to use.

## Have a chat isn't in the store version

`CHAT_IN_BUILD` in `src/lib/assistant.ts` leaves it out of release builds, because a store install has nothing to talk to. To ship it, you'd need:

1. A hosted https chat server (`server/` runs on any Node 24 host).
2. A way to tell real installs apart, instead of the shared access code. A code built into the app is public to anyone who unpacks it, and would let strangers spend your Claude credit.
3. An in-app way to report an offensive reply, which Google Play's policy on AI-generated content requires.
4. Updates to PRIVACY.md, Data safety and App privacy: chats would then be shared with Anthropic.
5. On an iPhone, a speech recognition plugin that works with Swift packages. The one Android uses doesn't.
