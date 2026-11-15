import { TextToSpeech } from '@capacitor-community/text-to-speech';
import { isNative } from './native';

/**
 * Read aloud. The Android app uses the phone's own text-to-speech, because
 * Android's WebView has no working speechSynthesis. Browsers use speechSynthesis.
 */
export function speechAvailable(): boolean {
  if (isNative()) return true;
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.speechSynthesis?.speak === 'function' &&
    typeof window.SpeechSynthesisUtterance === 'function'
  );
}

/** Speaks the text. By default the completion callback also runs on failure. */
export function speak(text: string, onEnd: () => void, options?: { lang?: string; onError?: () => void }): void {
  const onError = options?.onError ?? onEnd;
  if (isNative()) {
    TextToSpeech.speak({ text, rate: 0.9, ...(options?.lang ? { lang: options.lang } : {}) }).then(onEnd, onError);
    return;
  }
  const synth = window.speechSynthesis;
  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 0.9;
  if (options?.lang) utterance.lang = options.lang;
  utterance.onend = onEnd;
  utterance.onerror = onError;
  synth.speak(utterance);
}

export function cancelSpeech(): void {
  if (isNative()) {
    TextToSpeech.stop().catch(() => undefined);
    return;
  }
  if (speechAvailable()) window.speechSynthesis.cancel();
}
