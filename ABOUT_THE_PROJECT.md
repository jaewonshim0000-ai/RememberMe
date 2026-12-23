## Inspiration

People living with Alzheimer's or another dementia often hit one moment that is frightening: the phone in their hand is locked, they can't remember the PIN, and they don't know where they are or who to call. The phone holds everything that would help — photos of family, their address, the people they trust — but the lock that protects it also keeps them out.

We wanted to fix that one moment. Our promise for RememberMe: **if you can't unlock, you still have a way to get your bearings and reach someone you trust.**

## What it does

RememberMe is a phone-first app that a person living with dementia sets up together with someone they trust (the "Helper").

- **Help before unlock.** If they can't get past RememberMe's lock, four large, clear choices appear: **Home, Family, You, My day**. Each one shows only what the person and their Helper chose to share. On Android, help is available straight from the phone's lock screen through a notification.
- **"I need…" board.** Big picture buttons ("I'm cold", "I'm thirsty", "I'm in pain", "Please help me") that show full screen and can speak aloud, so they can tell someone nearby what they need.
- **A message to show someone.** A full-screen card to show a stranger, with a short message and a Call button for their trusted person.
- **Daily companion.** After unlocking, every page is one calm screenful in its own colour, with Today, Enjoy and Help always at the bottom. Today shows the day, the time and the one thing that comes next. Behind it: the day's plan with guided steps, family with photos and voice messages, memories, favourite music, and gentle things to do. On Android, a reminder can sound when something in the plan starts. Plan items can be ticked off, so "Have I had lunch?" has an answer. Music can be calm or cheerful on request, with words to sing along. Home answers "Where is my…?" and shows how to use things. You holds their life story, in chapters. Memories can be browsed by who is in them, and the person can record their own stories about each photo. **Photo match** is a pairs game with their own photos, with no timer, no score and no way to lose; there are also old sayings to finish and a slow breathing circle.
- **Have a chat.** An optional voice companion built on Claude. Tap to talk, and the reply appears in large text and is spoken. If they mention pain, a fall or feeling unsafe, a Call button for their trusted person appears.
- **What helps.** An "I feel better now" button records which tools the person used in the previous 30 minutes. Helper setup charts this over 30 days and 8 weeks, so families can see what actually calms and orients their person, and at what time of day. The help screen then offers what has helped before.

## How we built it

- **React 18 + TypeScript (strict)** with Vite, as an installable offline PWA with a service worker.
- **Capacitor** packages the same code as Android and iPhone apps. We wrote native Java for lock-screen help (a notification that survives reboots), and used plugins for text-to-speech, speech recognition, sharing and file saving.
- **IndexedDB** stores everything on the phone, including photos and recordings. There are no accounts, no cloud, no analytics and no location tracking.
- **Privacy by construction.** Locked screens never get the full data. They receive a `LockedPreview` object built by copying only values a Helper explicitly approved, and every "Show before unlock" switch starts off. The router sends any private route back to help while locked.
- **Security.** PINs are stored only as salted PBKDF2 hashes. Backups are a single file encrypted with AES-GCM, using a key derived from the Helper's password with PBKDF2-SHA256 at 600,000 rounds.
- **Have a chat** runs through a small Node server that holds the Claude API key, so the key never ships in the app. The server stores and logs no conversation content.
- **Accessibility first.** We used the Atkinson Hyperlegible font (designed for low vision), large high-contrast targets, visible focus, alt text and transcripts, reduced-motion support, and no surprise audio.
- **Testing.** About 300 automated tests (Vitest + Testing Library) cover the lock, the privacy filter, backups, the router, the game and the chat server.

## Challenges we ran into

- **Designing the lock.** Most apps punish wrong PINs with lockouts. For someone with memory loss that is exactly wrong. We decided that only a *complete* wrong PIN counts, the 4th wrong PIN in a row opens help, and there is never a lockout: help is always one tap away.
- **Privacy vs. help.** Showing a home address or a phone number to anyone who picks up the phone is risky. We solved it by making locked screens structurally unable to see private data. They only receive an approved preview, never the full record.
- **Honest security.** A 4-digit PIN has only $10^4 = 10{,}000$ possibilities, so anyone who copies the app's storage can brute-force it in seconds, however strong the hash. We chose to say so plainly in the app's documentation instead of overclaiming: the phone's own lock is the real protection.
- **Phone-only features.** Calling, the microphone, the camera and PIN encryption need a real phone on an https address, so we set up a local https server for testing on our own phones.
- **Lock-screen help on Android** needed native code: a notification that appears on the lock screen, opens only the "before unlock" items, and comes back after the phone restarts.
- **Making AI safe and kind.** Have a chat had to be warm without pretending to be a doctor. It is off by default, never receives phone numbers, addresses, PINs, photos or recordings, and only keeps a short mood note after each chat.

## Accomplishments that we're proud of

- A complete, working app on both the web and Android, not just a mockup.
- Help that works **without unlocking**, including from the Android lock screen.
- A privacy design where nothing appears before unlock unless someone approved it.
- A guided six-step setup that a family can finish in one sitting, plus a sample family (the fictional Peggy and family) for trying it out.
- "What helps," which turns everyday use into something families can learn from, without making medical claims.
- Accessibility built in from the start rather than added at the end.

## What we learned

- **Designing for dementia means removing things.** Fewer choices, larger targets, no timers, no scores and no failure states made the app better for everyone.
- **Privacy is easier to build into the structure than to bolt on.** Giving locked screens a separate, filtered data object was simpler and safer than checking permissions everywhere.
- **Be honest about limits.** We learned to document what the app can't do: it doesn't diagnose, the chat is company rather than care, and PIN hashes only stop casual snooping.
- Technical skills: React and TypeScript, IndexedDB, the Web Crypto API (PBKDF2, AES-GCM), Capacitor and native Android, service workers, and using the Claude API responsibly.

## What's next for RememberMe

- **Testing with real people** living with memory difficulties and their care partners, and changing the design based on what we learn.
- **More languages.**
- **Optional sync between family members' phones**, so several Helpers can keep things up to date while the data stays private.
