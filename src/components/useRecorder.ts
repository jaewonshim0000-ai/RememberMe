import { useEffect, useRef, useState } from 'react';
import { claimPlayback, releasePlayback } from '../lib/playback';
import { isNative } from '../lib/native';
import { useStore } from '../lib/store';
import type { MediaId } from '../lib/types';

export const DEFAULT_MAX_RECORDING_SECONDS = 60;

/** Records from the microphone and keeps the result on this phone. Stops by itself at `maxSeconds`. */
export function useRecorder({
  maxBytes,
  maxSeconds = DEFAULT_MAX_RECORDING_SECONDS,
  otherwise,
  keepOnLeave = false,
  onSaved,
}: {
  maxBytes: number;
  maxSeconds?: number;
  /** What to suggest when the microphone can't be used, e.g. "choose an audio file". */
  otherwise: string;
  /** Saves what was recorded if the screen closes partway, instead of dropping it. */
  keepOnLeave?: boolean;
  onSaved: (id: MediaId) => void;
}) {
  const { addMedia } = useStore();
  const recRef = useRef<{ recorder: MediaRecorder; stream: MediaStream; timer: number } | null>(null);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const onSavedRef = useRef(onSaved);
  onSavedRef.current = onSaved;
  /** False once the screen has gone, so a late microphone prompt never starts a recording nobody can see. */
  const live = useRef(true);
  const starting = useRef(false);

  /** Claimed while recording so other sounds, and background music, stay quiet. */
  const playbackRef = useRef<symbol | null>(null);

  const cleanupRecording = () => {
    if (playbackRef.current) {
      releasePlayback(playbackRef.current);
      playbackRef.current = null;
    }
    const r = recRef.current;
    if (!r) return;
    window.clearInterval(r.timer);
    r.stream.getTracks().forEach((t) => t.stop());
    recRef.current = null;
  };

  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      const r = recRef.current;
      if (r) {
        if (!keepOnLeave) r.recorder.onstop = null;
        if (r.recorder.state !== 'inactive') r.recorder.stop();
        cleanupRecording();
      }
    };
    // `keepOnLeave` never changes while a screen is open.
  }, []);

  const store = async (blob: Blob) => {
    if (blob.size > maxBytes) {
      setError(`That file is too large. Please choose one under ${Math.round(maxBytes / (1024 * 1024))} MB.`);
      return;
    }
    setBusy(true);
    try {
      onSavedRef.current(await addMedia(blob));
    } catch {
      setError("The recording couldn't be saved on this device.");
    } finally {
      setBusy(false);
    }
  };

  const start = async () => {
    if (starting.current || recRef.current) return;
    starting.current = true;
    setError(null);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) {
      const reason = e instanceof DOMException ? e.name : '';
      setError(
        reason === 'NotAllowedError'
          ? `The microphone is blocked. Allow ${isNative() ? "it for RememberMe in the phone's settings" : "the microphone for this site in the browser's settings"}, then try again. You can also ${otherwise}.`
          : reason === 'NotFoundError'
            ? `No microphone was found on this device. You can ${otherwise} instead.`
            : `The microphone isn't available. You can ${otherwise} instead.`,
      );
      return;
    } finally {
      starting.current = false;
    }
    if (!live.current) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream);
    } catch {
      stream.getTracks().forEach((t) => t.stop());
      setError(`Recording isn't supported here. You can ${otherwise} instead.`);
      return;
    }
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    recorder.onstop = () => {
      const type = recorder.mimeType || chunks[0]?.type || 'audio/webm';
      cleanupRecording();
      setRecording(false);
      if (chunks.length) void store(new Blob(chunks, { type }));
    };
    const started = Date.now();
    const timer = window.setInterval(() => {
      const s = Math.floor((Date.now() - started) / 1000);
      setSeconds(s);
      if (s >= maxSeconds && recorder.state === 'recording') recorder.stop();
    }, 250);
    recRef.current = { recorder, stream, timer };
    playbackRef.current = claimPlayback(stop);
    setSeconds(0);
    setRecording(true);
    recorder.start();
  };

  function stop() {
    const r = recRef.current;
    if (r && r.recorder.state !== 'inactive') r.recorder.stop();
  }

  return { recording, seconds, busy, error, setError, start, stop, store };
}
