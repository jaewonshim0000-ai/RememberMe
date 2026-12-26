/**
 * Record types for RememberMe.
 *
 * Personal data (everything in AppData) lives in IndexedDB. The lock session
 * (LockSession, see session.ts) lives only in memory and is never written to
 * storage.
 */

export type MediaId = string;

/** A stored photo plus its text alternative. */
export interface PhotoRef {
  id: MediaId;
  alt: string;
}

/** A stored recording plus a transcript as its text alternative. */
export interface AudioRef {
  id: MediaId;
  transcript: string;
}

export interface MediaRecord {
  id: MediaId;
  blob: Blob;
  mime: string;
  createdAt: number;
}

/** A salted PBKDF2-SHA256 hash of a PIN. The PIN itself is never stored. */
export interface PinHash {
  /** base64, 16 random bytes */
  salt: string;
  /** base64, 32 bytes */
  hash: string;
  iterations: number;
}

export interface Profile {
  preferredName: string;
  /** For the helper's pages: "her day", "his day". Missing means "their day". */
  pronoun?: Pronoun;
  photo: PhotoRef | null;
  /** Short personal cue / introduction, written by the person. */
  intro: string;
  /** Optional personal details, one per line. */
  details: string[];
  voice: AudioRef | null;
  /** "YYYY-MM-DD". The year is never shown. */
  birthday?: string;
  /** Their life story, in order. */
  chapters?: Chapter[];
  /** Their own "I need…" buttons, e.g. "I'd like my glasses". Only shown after unlock. */
  needs?: string[];
}

export type Pronoun = 'she' | 'he' | 'they';

export interface Chapter {
  id: string;
  title: string;
  text: string;
  photo: PhotoRef | null;
  /** What the person has added in their own voice, oldest first. */
  stories?: Story[];
}

export interface Hotspot {
  id: string;
  /** Position as a percentage of the photo's width (0–100). */
  x: number;
  /** Position as a percentage of the photo's height (0–100). */
  y: number;
  label: string;
  detail: string;
  /** A step-by-step routine that shows how to use it. Ignored if that routine is gone. */
  routineId?: string;
}

/** A wide photo of a familiar space with tappable highlights. */
export interface FamiliarSpace {
  id: string;
  label: string;
  photo: PhotoRef | null;
  hotspots: Hotspot[];
}

export interface Place {
  label: string;
  photo: PhotoRef | null;
  /** Landmark cue, e.g. "My front door is blue." */
  cue: string;
  /** Optional full address. Before unlock, only on the help card, and only if the helper turns it on. */
  address: string;
  landmarks: string[];
  /** Short facts about living there, e.g. "I've lived here since 1968." */
  facts?: string[];
  spaces: FamiliarSpace[];
}

export interface Contact {
  id: string;
  /** Display name: a first name or a label such as "My helper". */
  name: string;
  relationship: string;
  photo: PhotoRef | null;
  phone: string;
  primary: boolean;
  /**
   * A voice message recorded by this family member, reminding the person who
   * they are, e.g. "Hi Mum, it's Maya, your daughter. You're Peggy…".
   */
  voice: AudioRef | null;
  /** Short facts about them, e.g. "Lives in Leeds with Tom and the twins." */
  about?: string[];
  /** "YYYY-MM-DD". Only the day and month are ever shown. */
  birthday?: string;
  order: number;
}

/** Days of the week, 0 (Sunday) to 6 (Saturday). Missing or empty means every day. */
export type Days = number[];

export interface ScheduleItem {
  id: string;
  /** Local time, "HH:MM" (24-hour). */
  time: string;
  label: string;
  days?: Days;
  /** "YYYY-MM-DD", for something on one day only. Then `days` is left out. */
  date?: string;
  /** How long it lasts. Missing means about half an hour. */
  minutes?: number;
  /** When it was last ticked off (ms since epoch). Only counts on that day. */
  doneAt?: number;
  /** A step-by-step routine to get ready for it. Ignored if that routine is gone. */
  routineId?: string;
}

/** A note for today ("You're at the dentist…", "Maya is coming at 2"), shown until a set time. */
export interface TodayNote {
  text: string;
  /** When the note stops showing (ms since epoch). */
  until: number;
}

export interface Schedule {
  items: ScheduleItem[];
  /** The one cue that may be shown before unlock, e.g. "Lunch at noon". */
  lockedCue: string;
  note: TodayNote | null;
  /** Shown on Today at night. Blank means the app's own words. */
  nightWords?: string;
}

export interface RoutineStep {
  id: string;
  text: string;
  photo: PhotoRef | null;
  audio: AudioRef | null;
  /** Words on the button that finishes it, e.g. "I have my keys". Blank means "I've done this". */
  done?: string;
}

export interface RoutineProgress {
  /** The step they're on. Equal to the number of steps once finished. */
  stepIndex: number;
  updatedAt: number;
}

export interface Routine {
  id: string;
  title: string;
  /** Optional local schedule, "HH:MM". Shown in today's schedule when set. */
  scheduleTime: string | null;
  /** The days `scheduleTime` applies to. */
  days?: Days;
  steps: RoutineStep[];
  progress: RoutineProgress | null;
  order: number;
}

/** A favourite piece of music and the memory it brings back. */
export interface Song {
  id: string;
  title: string;
  /** Who sings or plays it, e.g. "The Riverton Dance Band" or "Sung by Peggy". */
  artist: string;
  /** The memory or story it brings back. */
  note: string;
  photo: PhotoRef | null;
  /** The song itself: a file the family owns or a recording. Transcript describes the music. */
  audio: AudioRef | null;
  /** A YouTube video's id, in place of `audio`. It needs the internet, and plays only on the Music page. */
  youtube?: string;
  /** How it feels to hear it, so the person can ask for something calm or cheerful. */
  moods?: Mood[];
  /** Contacts it belongs with, by id. */
  people?: string[];
  /** The words, for singing along. Typed in by the family. */
  words?: string;
  order: number;
}

export type Mood = 'calm' | 'cheerful';

export interface Memory {
  id: string;
  title: string;
  photo: PhotoRef | null;
  caption: string;
  audio: AudioRef | null;
  /** The contact speaking in `audio`, by id. Ignored if that person is gone. */
  voiceOf?: string;
  /** Contacts who are in it, by id. Ids of people since removed are ignored. */
  people?: string[];
  /** Something to talk about while looking at it. Blank means one of the app's own. */
  prompt?: string;
  /** The person tapped "I love this one". */
  loved?: boolean;
  /** Stories the person has told about it, in their own voice, oldest first. */
  stories?: Story[];
  order: number;
}

export interface Story {
  audio: AudioRef;
  at: number;
}

/**
 * The allowlist of fields approved for display before unlock.
 * Every switch defaults to false, and at most one contact is eligible.
 */
export interface Approvals {
  youName: boolean;
  youPhoto: boolean;
  youVoice: boolean;
  homePhoto: boolean;
  homeCue: boolean;
  contact: {
    id: string | null;
    name: boolean;
    relationship: boolean;
    photo: boolean;
    call: boolean;
    /** This person's voice message. */
    voice: boolean;
  };
  routineCue: boolean;
  /** Today's note on the locked help screen. */
  note: boolean;
  /** What the "Show someone a message" card shares with a stranger. */
  helpCard: HelpCardSettings;
}

export interface HelpCardSettings {
  /** Blank means the default message. */
  message: string;
  name: boolean;
  contact: boolean;
  address: boolean;
}

export type TextSize = 'standard' | 'large' | 'xlarge';
export type GameCards = 4 | 6 | 8;

export interface Prefs {
  textSize: TextSize;
  /** Show Read aloud buttons. */
  readAloud: boolean;
  /** Favourite music starts by itself after unlock and plays in the background. */
  backgroundMusic: boolean;
  /** How many cards Photo match deals. The last size picked is remembered. */
  gameCards: GameCards;
  /** Android: a notification when something in the plan starts. */
  reminders?: boolean;
  /** Those notifications name the thing, though anyone can read them on the lock screen. */
  reminderWords?: boolean;
  /** The Home Screen button says who they are. Missing means only if their name already shows without their numbers. */
  widgetWho?: boolean;
}

/** A tool in the app that may help someone settle. Credited by "I feel better now". */
export type ToolId =
  | 'home'
  | 'family'
  | 'voice'
  | 'call'
  | 'you'
  | 'routine'
  | 'memories'
  | 'music'
  | 'needs'
  | 'card'
  | 'game'
  | 'sayings'
  | 'breathe'
  | 'chat';

export interface ToolUse {
  at: number;
  tool: ToolId;
}

/** One "I feel better now" tap. `tools` is empty when they felt better on their own. */
export interface FeelBetter {
  id: string;
  at: number;
  tools: ToolId[];
}

/** Written by Claude after a chat, for the Helper. The chat itself is never stored. */
export interface MoodNote {
  id: string;
  at: number;
  note: string;
  /** Claude thought the Helper should check in soon. */
  checkIn: boolean;
}

/**
 * The "What helps" record. Locked screens only add to it (through
 * activity.ts) and never read it. Entries older than 180 days are dropped.
 */
export interface Wellbeing {
  uses: ToolUse[];
  wins: FeelBetter[];
  moodNotes: MoodNote[];
  /** The latest trend summary written by Claude for the Helper. */
  summary: { text: string; at: number } | null;
}

/** Have a chat. Off by default: turning it on sends conversations to the family's server and Anthropic. */
export interface AssistantSettings {
  enabled: boolean;
  /** Share their name, family first names, home cue, today's plan and titles with Claude. */
  shareAbout: boolean;
  /** Blank means the same address as the app (development). */
  serverUrl: string;
  accessCode: string;
}

export interface Security {
  /** Null when the in-app lock is off. */
  personPin: PinHash | null;
  /** Null only in 'new' mode, before wizard step 1. */
  helperPin: PinHash | null;
  lockEnabled: boolean;
  /** Android: show "Tap for help" on the phone's lock screen (real mode only). */
  lockHelp: boolean;
}

export type AppMode = 'new' | 'real';

export interface SetupState {
  mode: AppMode;
  /** First-run step to resume at (1–6). Null once setup is finished. */
  wizardStep: number | null;
  /** When the last backup file was produced (ms since epoch). */
  lastBackupAt: number | null;
  /** The helper put the Getting started list away. */
  startHidden?: boolean;
}

export interface AppData {
  profile: Profile;
  home: Place;
  contacts: Contact[];
  schedule: Schedule;
  routines: Routine[];
  memories: Memory[];
  songs: Song[];
  approvals: Approvals;
  prefs: Prefs;
  security: Security;
  setup: SetupState;
  wellbeing: Wellbeing;
  assistant: AssistantSettings;
}

export type TileId = 'home' | 'family' | 'you' | 'routine';
