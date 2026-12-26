# RememberMe

**A gentle phone companion for people living with Alzheimer's or another dementia, set up together with someone they trust.**

> **Our promise:** if you can't unlock, you still have a way to get your bearings and reach someone you trust.

## Why RememberMe exists

For someone living with dementia, one moment can be frightening: the phone in their hand is locked, the PIN won't come back to them, and they aren't sure where they are or who to call. Everything that would help — photos of family, their address, the people they trust — is on that phone, behind the lock that keeps them out.

RememberMe is built around that moment. It keeps a person's world close at hand: who their family are, where home is, what today looks like, and the music and memories that matter to them. And it makes sure that even when they can't unlock, help is still one tap away.

## Who it's for

- **The person living with dementia**, who uses RememberMe every day. Everything is large, calm and simple, with no timers, no scores and nothing to get wrong.
- **Their Helper** — a partner, son, daughter, friend or carer — who sets it up with them, chooses what to share, and keeps it up to date.

## What it's like to use

### When they can't unlock

If the PIN doesn't come, RememberMe never locks them out. After a few wrong tries, or with one tap, four big, clear choices appear:

- **Home** — a photo of home and a few words to recognise it by.
- **Family** — the people they trust, with photos and a Call button.
- **You** — who they are, in their own words and voice.
- **My day** — what's happening today.

Each one shows only what the person and their Helper chose to share before unlock. Nothing else.

Two more tools are always there:

- **"I need…"** — big picture buttons like *I'm cold*, *I'm thirsty*, *I'm in pain* and *Please help me*. They fill the screen and can speak aloud, so they can tell someone nearby what they need. A Helper can add their own, shown after unlock.
- **Show someone a message** — a full-screen card to show a stranger, with a short message and a button to call their trusted person.

### From the phone's own lock screen (Android)

On Android, help doesn't wait for the app to be opened:

- A quiet **"Tap for help"** notification sits on the phone's lock screen and opens help without unlocking the phone.
- If someone types the **wrong phone PIN 4 times in a row**, help opens over the lock screen by itself. RememberMe is only told that a try was wrong or right, never what was typed.

### Every day

Once unlocked, RememberMe becomes a daily companion. Every page is one calm screenful in its own colour, with its main buttons at the bottom, and **Today**, **Enjoy** and **Help** stay at the foot of every page. Anything that doesn't fit is behind **More** at the top.

- **Today** — what day it is, the time, and the one thing that comes next, with **Get ready** when there are steps to follow first. At night it says calmly that it's time to rest.
- **My day** — the whole plan, ticked off as it goes, with guided, step-by-step routines and tomorrow's plan. In the Android and iPhone apps, a Helper can turn on reminders when something in the plan starts.
- **Family** — photos, names, voice messages and one-tap calls. Each person has a page with a few facts about them, their birthday, photos of them, and when they're next in the plan.
- **Memories** — favourite photos and the stories behind them. Browse by who is in them, mark the ones they love, and record their own stories about each photo. **Sit and watch them** shows them one after another, slowly. Enjoy shows a different photo each day.
- **Music** — favourite songs with the memories they bring back, from a YouTube link, a file, or someone's own voice. Ask for something calm or something cheerful, or sing along with the words in large letters.
- **Home** — the front door, the address and landmarks, plus "Where is my…?" to find everyday things on a photo of the room, and step-by-step help to use them.
- **You** — who they are, messages from family, and their life story in chapters they can add to in their own voice.
- **Play** — Photo match, a relaxed pairs game using their own family photos with no timer, no score and no way to lose; old sayings to finish together; and a slow breathing circle for anxious moments.
- **Read it to me** — Home, You, routines, memories and the help screens can be spoken in a clear voice.
- **Chat** *(optional)* — a friendly voice companion powered by Claude. Tap to talk, and the reply appears in large text and is spoken. If they mention pain, a fall or feeling unsafe, a button to call their trusted person appears straight away.

### "I feel better now"

On Enjoy there's an **I feel better now** button. Each tap quietly records which tools they'd used in the half hour before — a family photo, a song, a chat, or nothing at all. Over weeks, the Helper can see what actually calms and orients the person they care for, shown as simple charts. It shows patterns, not diagnoses.

## For Helpers

- **Six-step setup** that a family can finish together in one sitting: their name and photo, one trusted person, home, their PIN (or none), what may show without it, and a helper PIN. Each step shows what it puts on their phone, and saves as you go. A short list then says what's worth adding next.
- **Show me around**, an optional look round the Helper's pages, one thing at a time.
- **Helper setup** behind its own PIN, to add family, memories, music, routines and photos, record voice messages, and see What helps.
- **Encrypted backups** in one file, to move to a new phone or recover from a lost one.

## Privacy and safety, by design

- **Nothing shows before unlock unless someone chose it.** Everything starts hidden, and a Helper turns on what may show. Locked screens are built so they *can't* see anything else.
- **Everything stays on the phone.** Photos, recordings, routines and notes are stored on the device. No accounts, no cloud, no ads, no analytics and no location tracking.
- **The chat is off until a Helper turns it on.** Even then, Claude never receives phone numbers, addresses, PINs, photos or recordings, and only a short mood note is kept on the phone after each chat.
- **No punishing lockouts.** Wrong PINs lead to help, never to a wait.
- **Built for accessibility.** The Atkinson Hyperlegible font (designed for low vision), large high-contrast buttons, screen-reader labels, captions and transcripts, reduced motion, and no surprise sounds.

## Honest limits

- RememberMe makes **no medical claims**. It doesn't diagnose or treat anything.
- **Have a chat is company, not care.** Claude can make mistakes, isn't a doctor, and can't call anyone by itself.
- **The phone's own lock is the real protection.** RememberMe's PIN keeps out casual snooping, not a determined attacker.
- **Android doesn't let apps replace its lock screen**, so RememberMe works alongside it instead. iPhones don't let apps add help there at all, so on an iPhone, help starts from RememberMe itself. Settings → **If the iPhone won’t unlock** walks a Helper through Apple's own ways round that: Assistive Access, which RememberMe is made to fit, and Medical ID.
- It still needs **testing with people living with memory difficulties and their care partners** before any wide rollout.

## Try it

- **On a computer:** `npm install`, then `npm run dev`, and open http://localhost:5173. Choose *Set up for someone*: a name, four numbers and a helper PIN are enough to start, and the rest can be skipped.
- **On a phone:** open it in the phone's browser over your home Wi-Fi, or install the Android app.

Full instructions for running, testing, building the phone apps and setting up Have a chat are in **[docs/DEVELOPING.md](docs/DEVELOPING.md)**. Publishing them is in **[docs/PUBLISHING.md](docs/PUBLISHING.md)**.

## Support

For help with RememberMe, or to report a problem, write to rememberme.companion.help@gmail.com. Say what you tapped and what happened, and leave out private details about the person you care for. We can't see anything that's on the phone.

## Built with

React and TypeScript, packaged for Android and iPhone with Capacitor, with native Java for Android's lock-screen help. Data lives in the phone's own storage, and PINs and backups are protected with the Web Crypto API. Have a chat runs through a small Node server that holds the Claude API key, so the key never ships in the app.

## Pictures and sounds

The illustrations were drawn for this project, and the spoken phrases for *I need…* were generated locally. The people in the store pictures and the tests are fictional, and their phone numbers use the UK range reserved for drama (07700 900xxx).
