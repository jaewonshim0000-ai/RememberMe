import { useCallback, useEffect, useRef, useState } from 'react';
import { Play, Square, Volume2 } from 'lucide-react';
import { claimPlayback, releasePlayback } from '../lib/playback';
import { cancelSpeech, speak as speakText, speechAvailable } from '../lib/speech';
import { useStore } from '../lib/store';
import type { MediaId } from '../lib/types';
import { useMediaUrl } from './Photo';

/**
 * Plays a stored recording only when tapped. The words appear with it as a text
 * alternative, and it says clearly when sound is blocked or missing.
 */
export function AudioButton({
  audio,
  label = 'Play recording',
  look = 'btn btn-secondary btn-lg btn-block',
  icon: Icon = Play,
  showTranscript = true,
  transcriptLabel = 'What it says:',
  onPlay,
}: {
  audio: { id: MediaId; transcript: string };
  label?: string;
  /** Classes for the button. The person's pages use "big big-fill" and the like. */
  look?: string;
  icon?: typeof Play;
  showTranscript?: boolean;
  /** Label before the text alternative, e.g. "What Maya says:". */
  transcriptLabel?: string;
  /** Called when playing starts, e.g. to note a family voice message for "What helps". */
  onPlay?: () => void;
}) {
  const media = useMediaUrl(audio.id);
  const elRef = useRef<HTMLAudioElement | null>(null);
  const tokenRef = useRef<symbol | null>(null);
  const [playing, setPlaying] = useState(false);
  const [heard, setHeard] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const stop = useCallback(() => {
    const el = elRef.current;
    if (el) {
      el.pause();
      el.currentTime = 0;
    }
    if (tokenRef.current) releasePlayback(tokenRef.current);
    tokenRef.current = null;
    setPlaying(false);
  }, []);

  useEffect(() => () => stop(), [stop]);
  useEffect(() => {
    // A different recording: drop the old element.
    stop();
    elRef.current = null;
    setProblem(null);
    setHeard(false);
  }, [media.url, stop]);

  const start = async () => {
    if (!media.url) return;
    setProblem(null);
    if (!elRef.current) {
      const el = new Audio(media.url);
      el.onended = () => stop();
      el.onerror = () => {
        stop();
        setProblem("This recording couldn't be played.");
      };
      elRef.current = el;
    }
    tokenRef.current = claimPlayback(stop);
    setPlaying(true);
    setHeard(true);
    onPlay?.();
    try {
      await elRef.current.play();
    } catch {
      stop();
      setProblem("Sound couldn't start. Check the volume, then tap Play again.");
    }
  };

  const unavailable = media.status === 'missing';

  return (
    <div className="sound">
      <button
        type="button"
        className={look}
        onClick={playing ? stop : start}
        disabled={unavailable || media.status === 'loading'}
        aria-pressed={playing}
      >
        {playing ? <Square size={30} strokeWidth={2.4} aria-hidden /> : <Icon size={30} strokeWidth={2.4} aria-hidden />}
        <span>{playing ? 'Stop' : label}</span>
      </button>
      {unavailable ? <p className="sound-note">This recording is missing.</p> : null}
      {problem ? (
        <p className="sound-note" role="alert">
          {problem}
        </p>
      ) : null}
      {showTranscript && audio.transcript && (heard || unavailable) ? (
        <p className="transcript">
          <span className="transcript-label">{transcriptLabel} </span>“{audio.transcript}”
        </p>
      ) : null}
    </div>
  );
}

/**
 * Reads text aloud using the browser's speech engine when it exists and the
 * person has Read aloud switched on. Renders nothing otherwise, so the screen
 * still works without speech.
 */
export function ReadAloudButton({
  text,
  label = 'Read it to me',
  look = 'big big-line',
}: {
  text: string;
  label?: string;
  /** Classes for the button. */
  look?: string;
}) {
  const { data } = useStore();
  const [speaking, setSpeaking] = useState(false);
  const tokenRef = useRef<symbol | null>(null);
  const supported = speechAvailable();

  const stop = useCallback(() => {
    if (tokenRef.current) {
      releasePlayback(tokenRef.current);
      tokenRef.current = null;
      cancelSpeech();
    }
    setSpeaking(false);
  }, []);

  useEffect(() => () => stop(), [stop]);
  useEffect(() => stop(), [text, stop]);

  if (!supported || !data.prefs.readAloud || !text.trim()) return null;

  const speak = () => {
    tokenRef.current = claimPlayback(stop);
    const token = tokenRef.current;
    const finish = () => {
      if (tokenRef.current === token) {
        releasePlayback(token);
        tokenRef.current = null;
        setSpeaking(false);
      }
    };
    setSpeaking(true);
    speakText(text, finish);
  };

  return (
    <button type="button" className={look} onClick={speaking ? stop : speak} aria-pressed={speaking}>
      {speaking ? <Square size={30} strokeWidth={2.4} aria-hidden /> : <Volume2 size={30} strokeWidth={2.4} aria-hidden />}
      <span>{speaking ? 'Stop reading' : label}</span>
    </button>
  );
}
