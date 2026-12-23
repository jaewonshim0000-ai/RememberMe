import { SpeechRecognition as NativeSpeech } from '@capacitor-community/speech-recognition';
import { isIos, isNative } from './native';

/**
 * Voice input for Have a chat. Browsers use the Web Speech API; the Android
 * app uses the phone's own speech recogniser, because Android's WebView has
 * no Web Speech API. The phone only listens after a tap.
 */

export type ListenErrorCode = 'denied' | 'microphone' | 'service' | 'interrupted' | 'failed';

export class ListenError extends Error {
  constructor(readonly code: ListenErrorCode) {
    super(code);
    this.name = 'ListenError';
  }
}

export interface Listening {
  /** What they said, or '' if nothing was heard. */
  result: Promise<string>;
  /** Stops listening and keeps what was heard so far. */
  stop(): void;
  /** Discards the result, for example when leaving the chat. */
  cancel(): void;
}

export interface VoiceInput {
  listen(onReady: () => void): Listening;
  /** Installs the browser's own speech pack, when available. */
  enableOnDevice?: () => Promise<VoiceInput | null>;
}

interface WebRecognitionResultEvent {
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }>;
}

interface WebRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  processLocally?: boolean;
  onstart: (() => void) | null;
  onresult: ((e: WebRecognitionResultEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type LocalSpeechOptions = { langs: string[]; processLocally: true };
type WebRecognitionCtor = {
  new (): WebRecognition;
  available?(options: LocalSpeechOptions): Promise<'available' | 'downloadable' | 'downloading' | 'unavailable'>;
  install?(options: LocalSpeechOptions): Promise<boolean>;
};

function webRecognition(): WebRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: WebRecognitionCtor; webkitSpeechRecognition?: WebRecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const LANGUAGE = 'en-GB';

export async function getVoiceInput(): Promise<VoiceInput | null> {
  // Not in the iPhone app, which leaves Have a chat out of its store build (see capacitor.config.ts).
  if (isIos()) return null;
  if (isNative()) {
    try {
      return (await NativeSpeech.available()).available ? { listen: listenNative } : null;
    } catch {
      return null;
    }
  }
  const Ctor = webRecognition();
  if (!Ctor) return null;
  const browserInput: VoiceInput = { listen: (onReady) => listenWeb(Ctor, LANGUAGE, false, onReady) };
  if (!Ctor.available) return browserInput;

  for (const language of [LANGUAGE, 'en-US']) {
    const options: LocalSpeechOptions = { langs: [language], processLocally: true };
    const status = await Ctor.available(options).catch(() => 'unavailable');
    const onDevice: VoiceInput = { listen: (onReady) => listenWeb(Ctor, language, true, onReady) };
    if (status === 'available') return onDevice;
    if ((status === 'downloadable' || status === 'downloading') && Ctor.install && !browserInput.enableOnDevice) {
      browserInput.enableOnDevice = async () => (await Ctor.install?.(options)) ? onDevice : null;
    }
  }
  return browserInput;
}

function webError(code: string): ListenErrorCode {
  switch (code) {
    case 'not-allowed': return 'denied';
    case 'audio-capture': return 'microphone';
    case 'network':
    case 'service-not-allowed':
    case 'language-not-supported': return 'service';
    case 'aborted': return 'interrupted';
    default: return 'failed';
  }
}

function listenWeb(Ctor: WebRecognitionCtor, language: string, local: boolean, onReady: () => void): Listening {
  const rec = new Ctor();
  rec.lang = language;
  if (local) rec.processLocally = true;
  rec.continuous = true;
  rec.interimResults = false;
  rec.maxAlternatives = 1;
  let heard = '';
  let stop = () => {};
  let cancel = () => {};
  const result = new Promise<string>((resolve, reject) => {
    let settled = false;
    const finish = (error?: ListenError) => {
      if (settled) return;
      settled = true;
      rec.onstart = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      if (error) reject(error);
      else resolve(heard);
    };
    rec.onstart = onReady;
    rec.onresult = (e) => {
      heard = Array.from(e.results)
        .map((r) => r[0]?.transcript ?? '')
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
    };
    rec.onerror = (e) => {
      finish(e.error === 'no-speech' ? undefined : new ListenError(webError(e.error)));
    };
    rec.onend = () => finish();
    stop = () => {
      if (settled) return;
      try {
        rec.stop();
      } catch {
        finish(new ListenError('interrupted'));
      }
    };
    cancel = () => {
      if (settled) return;
      heard = '';
      finish();
      try {
        rec.abort();
      } catch {
        // The browser may already have ended the session.
      }
    };
    try {
      rec.start();
    } catch (error) {
      const code = error instanceof DOMException && error.name === 'NotAllowedError' ? 'denied' : 'failed';
      finish(new ListenError(code));
    }
  });
  return { result, stop, cancel };
}

function listenNative(onReady: () => void): Listening {
  let stopped = false;
  let cancelled = false;
  const result = (async () => {
    const perm = await NativeSpeech.requestPermissions().catch(() => null);
    if (!perm || perm.speechRecognition !== 'granted') throw new ListenError('denied');
    if (stopped) return '';
    try {
      onReady();
      // Without partial results, start() resolves with what was said once they pause.
      const { matches } = await NativeSpeech.start({ language: LANGUAGE, maxResults: 1, partialResults: false, popup: false });
      return cancelled ? '' : (matches?.[0] ?? '').trim();
    } catch {
      // Nothing heard is reported as an error by some recognisers.
      if (stopped) return '';
      throw new ListenError('failed');
    }
  })();
  const stop = () => {
    stopped = true;
    NativeSpeech.stop().catch(() => undefined);
  };

  return {
    result,
    stop,
    cancel: () => {
      cancelled = true;
      stop();
    },
  };
}
