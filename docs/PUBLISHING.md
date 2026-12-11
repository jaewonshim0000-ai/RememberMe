# Publishing RememberMe on Google Play

How to build a release and what the Play Console asks for. Building and testing in general is in [DEVELOPING.md](DEVELOPING.md).

## 1. Create an upload key (once)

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

## 2. Build the release

```bash
npm run android:release
```

This type-checks, runs the tests, builds and signs `android/app/build/outputs/bundle/release/app-release.aab`. Upload that file.

Before every upload after the first, raise `versionCode` (and usually `versionName`) in `android/app/build.gradle`. Play refuses a versionCode it has already seen.

A release build differs from `npm run android:build`:

- **No Have a chat.** See [below](#have-a-chat-isnt-in-the-store-version).
- `.env.android` isn't used, so no server address or access code is built in.
- Plain-http traffic is blocked. Debug builds still allow it, for a chat server on the home Wi-Fi.

Android's cloud backup is off in every build, so the phone never copies RememberMe's data to Google Drive. RememberMe's own encrypted backup file covers moving to a new phone.

## 3. Before you submit

- [ ] Fill in `[developer name]` and `[contact email]` in [PRIVACY.md](../PRIVACY.md), then push it. The app links to it from Settings and reset → Your information (`PRIVACY_POLICY_URL` in `src/screens/setup/SetupSettings.tsx`). If the repository is renamed or made private, host the policy somewhere public and update that address.
- [ ] Decide the package name. `com.familiarplace.app` can never change once uploaded. To change it, edit `applicationId` in `android/app/build.gradle` and `appId` in `capacitor.config.ts` before the first upload.
- [ ] Upload to **Internal testing** and install from Play on a real phone. Then go through "Check on the phone" in DEVELOPING.md, skipping step 10 (there's no chat in this build).

## 4. Play Console

**New personal developer accounts** must run a closed test with at least 12 testers for 14 days in a row before they can apply for production. Start that early.

### App content

| Section | Answer |
| --- | --- |
| Privacy policy | The public address of PRIVACY.md |
| Ads | No ads |
| App access | All features work without an account. Instructions for reviewers: "Choose *Look around first*. The sample PIN is 2580 (or tap *Sample family · PIN 2580* on the keypad). Helper setup needs no PIN in sample mode." |
| Content rating | Fill in the questionnaire. There's no violence, user-generated sharing, gambling or purchases. |
| Target audience | 18 and over |
| Data safety | **No data collected, no data shared.** Everything stays on the phone. Calls and maps are opened only when the person taps them and handled by those apps, and the backup file goes only where the Helper sends it. |
| Health apps | Choose the categories that fit. Keep to what the app does: RememberMe makes no medical claims and doesn't diagnose or treat anything. |
| Full-screen intent | Declare it, for opening help over the lock screen after wrong PINs. RememberMe isn't an alarm or calling app, so on Android 14 and later the person allows it in the phone's settings. The app already shows an **Allow full-screen help** button for that. |

### Things reviewers look at closely

- **Device admin.** RememberMe uses only the `watch-login` policy. Android won't uninstall an active device admin app until it's turned off. The app explains this in Settings, and the privacy policy says how. Say it in the store description and the review notes too, so it doesn't look like the app blocks uninstalling.
- **Lock-screen notification and showing over the lock screen.** Its words are generic, and the screen shows only what the Helper chose. Mention this in the review notes.
- **Health wording.** Avoid words like "treats", "improves memory" or "clinically proven" in the listing. The README's "Honest limits" section is a good guide.

### Store listing

- App name (up to 30 characters), short description (up to 80), full description (up to 4,000). The README's "What it's like to use" is a good starting point.
- App icon: 512 × 512 PNG.
- Feature graphic: 1024 × 500 PNG or JPEG.
- At least 2 phone screenshots. The sample family (Peggy) is made up, so its screens are safe to show.

## Have a chat isn't in the store version

`CHAT_IN_BUILD` in `src/lib/assistant.ts` leaves it out of release builds, because a store install has nothing to talk to. To ship it, you'd need:

1. A hosted https chat server (`server/` runs on any Node 24 host).
2. A way to tell real installs apart, instead of the shared access code. A code built into the app is public to anyone who unpacks it, and would let strangers spend your Claude credit.
3. An in-app way to report an offensive reply, which Google Play's policy on AI-generated content requires.
4. Updates to PRIVACY.md and the Data safety form: chats would then be shared with Anthropic.

## iOS

Not set up yet. It needs a Mac with Xcode (`npx cap add ios`) and an Apple Developer account. The phone lock-screen help is Android-only, because iOS doesn't allow it.
