import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Keyboard, Mic, RotateCcw, Send, Square, Volume2 } from 'lucide-react';
import { useNav } from '../../app/nav';
import { CallAction } from './FamilyViews';
import { Big, Page, Title } from '../../components/Page';
import { aboutThem, AssistantError, requestMoodNote, sendChat, trustedContact, type ChatTurn } from '../../lib/assistant';
import { newId } from '../../lib/defaults';
import { getVoiceInput, ListenError, type Listening, type VoiceInput } from '../../lib/listen';
import { claimPlayback, releasePlayback } from '../../lib/playback';
import { cancelSpeech, speak, speechAvailable } from '../../lib/speech';
import { useStore } from '../../lib/store';
import { chatStarters } from '../../lib/talk';
import { prune } from '../../lib/wellbeing';

type Phase = 'idle' | 'starting' | 'listening' | 'transcribing' | 'thinking';

function voiceProblemText(error: unknown): string {
  switch (error instanceof ListenError ? error.code : null) {
    case 'denied': return 'Allow microphone access in your browser or device settings, or type below.';
    case 'microphone': return 'The microphone couldn’t start. Check that it’s connected and available, or type below.';
    case 'service': return 'This browser’s speech service couldn’t start. You can type below.';
    case 'interrupted': return 'Listening stopped. Tap the microphone to try again, or type below.';
    default: return 'Voice input didn’t start properly. Try again or type below.';
  }
}

/** Words for the person: plain, calm, and never blaming them. */
function problemText(e: unknown): string {
  if (e instanceof AssistantError) {
    if (e.code === 'offline') return "I can't reach the chat right now. You could call someone instead.";
    if (e.code === 'busy') return 'The chat is busy. Please try again in a minute.';
    if (e.code === 'auth' || e.code === 'not-ready') return "The chat isn't set up properly yet. Ask your helper to check Helper setup.";
  }
  return 'Something went wrong. Please try again.';
}

/** Have a chat: tap, talk, and hear a friendly reply. */
export function ChatView() {
  const { data, updateWellbeing } = useStore();
  const { navigate } = useNav();
  const settings = data.assistant;
  const name = data.profile.preferredName.trim();
  const trusted = trustedContact(data);

  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [phase, setPhase] = useState<Phase>('idle');
  const [speaking, setSpeaking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  /** Once a chat has needed the Call button, it stays until the chat ends. */
  const [showCall, setShowCall] = useState(false);
  const [voiceInput, setVoiceInput] = useState<VoiceInput | null>(null);
  const [voiceServiceFailed, setVoiceServiceFailed] = useState(false);
  const [preparingVoice, setPreparingVoice] = useState(false);
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState('');

  // The person's details as of when the chat started (date, time and, if shared, family and plans).
  const contextRef = useRef<string>('');
  if (!contextRef.current) contextRef.current = aboutThem(data, new Date());
  const turnsRef = useRef<ChatTurn[]>([]);
  turnsRef.current = turns;
  const listeningRef = useRef<Listening | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const endedRef = useRef(false);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const stopSpeaking = useCallback(() => {
    cancelSpeech();
    setSpeaking(false);
  }, []);

  const say = useCallback((text: string) => {
    if (!speechAvailable()) return;
    setSpeaking(true);
    speak(text, () => setSpeaking(false));
  }, []);

  const cancelListening = useCallback(() => {
    const session = listeningRef.current;
    listeningRef.current = null;
    session?.cancel();
  }, []);

  /** Asks for a mood note for the Helper, then forgets the conversation. */
  const endChat = useCallback(() => {
    if (endedRef.current) return;
    endedRef.current = true;
    cancelListening();
    abortRef.current?.abort();
    cancelSpeech();
    const said = turnsRef.current;
    if (!said.some((t) => t.role === 'user')) return;
    requestMoodNote(settingsRef.current, said)
      .then(({ note, checkIn }) =>
        updateWellbeing((w) => prune({ ...w, moodNotes: [...w.moodNotes, { id: newId('mood'), at: Date.now(), note, checkIn }] }, Date.now())),
      )
      .catch(() => undefined);
  }, [cancelListening, updateWellbeing]);

  useEffect(() => {
    let live = true;
    getVoiceInput().then((input) => {
      if (!live) return;
      setVoiceInput(input);
      if (!input) setTyping(true);
    });
    // Background music steps aside for the whole chat, so it doesn't talk over either of them.
    const token = claimPlayback(() => {
      if (listeningRef.current) {
        cancelListening();
        setPhase('idle');
      }
      cancelSpeech();
    });
    endedRef.current = false;
    return () => {
      live = false;
      releasePlayback(token);
      endChat();
    };
  }, [cancelListening, endChat]);

  const submit = async (text: string) => {
    const said = text.trim();
    if (!said) return;
    const next: ChatTurn[] = [...turnsRef.current, { role: 'user', text: said }];
    setTurns(next);
    await send(next);
  };

  /** Sends the conversation so far and adds the reply. */
  const send = async (next: ChatTurn[]) => {
    setProblem(null);
    setPhase('thinking');
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const { reply, callSuggested } = await sendChat(settings, next, contextRef.current, controller.signal);
      if (controller.signal.aborted) return;
      setTurns((t) => [...t, { role: 'assistant', text: reply }]);
      if (callSuggested) setShowCall(true);
      say(reply);
    } catch (e) {
      if (controller.signal.aborted) return;
      setProblem(problemText(e));
      // The message that failed may have been a call for help.
      setShowCall(true);
    } finally {
      if (!controller.signal.aborted) setPhase('idle');
    }
  };

  const talk = async () => {
    if (phase === 'starting') {
      cancelListening();
      setPhase('idle');
      return;
    }
    if (phase === 'listening') {
      setPhase('transcribing');
      listeningRef.current?.stop();
      return;
    }
    if (phase !== 'idle' || !voiceInput) return;
    stopSpeaking();
    setProblem(null);
    setPhase('starting');
    let session: Listening | undefined;
    try {
      session = voiceInput.listen(() => setPhase('listening'));
      listeningRef.current = session;
      const heard = await session.result;
      if (listeningRef.current !== session || endedRef.current) return;
      listeningRef.current = null;
      if (!heard) {
        setPhase('idle');
        setProblem("I didn't catch that. Tap the button and try again.");
        return;
      }
      await submit(heard);
    } catch (error) {
      if (endedRef.current || (session && listeningRef.current !== session)) return;
      listeningRef.current = null;
      setPhase('idle');
      setTyping(true);
      setProblem(voiceProblemText(error));
      if (error instanceof ListenError && error.code === 'service') setVoiceServiceFailed(true);
    }
  };

  const prepareVoice = async () => {
    if (!voiceInput?.enableOnDevice) return;
    setPreparingVoice(true);
    try {
      const input = await voiceInput.enableOnDevice();
      if (endedRef.current) return;
      if (input) {
        setVoiceInput(input);
        setVoiceServiceFailed(false);
        setProblem(null);
        setTyping(false);
        return;
      }
    } catch {
      // Report a declined or unavailable download below.
    } finally {
      if (!endedRef.current) setPreparingVoice(false);
    }
    if (!endedRef.current) setProblem('The voice download didn’t finish. You can try again or type below.');
  };

  const onType = (e: FormEvent) => {
    e.preventDefault();
    if (phase !== 'idle' || !draft.trim()) return;
    const text = draft;
    setDraft('');
    void submit(text);
  };

  const lastReply = [...turns].reverse().find((t) => t.role === 'assistant');
  const lastUser = turns[turns.length - 1]?.role === 'user' ? turns[turns.length - 1] : null;
  const talkLabels: Record<Phase, string> = {
    idle: 'Tap to talk',
    starting: 'Cancel',
    listening: "I've finished",
    transcribing: 'One moment…',
    thinking: 'Thinking…',
  };
  const talkLabel = talkLabels[phase];
  const canTalk = !!voiceInput && !voiceServiceFailed;
  // While they talk there's one thing to tap: the button that stops it.
  const showTyping = typing && (phase === 'idle' || phase === 'thinking');

  const reply = lastReply?.text ?? `Hello${name ? `, ${name}` : ''}. I'm here for a chat.`;
  const said = [...turns].reverse().find((t) => t.role === 'user');
  const quiet = phase === 'idle' || phase === 'thinking';

  return (
    <Page
      tint="chat"
      bar="enjoy"
      label="Chat"
      back={{ label: 'Back to Enjoy', onClick: () => navigate('/enjoy') }}
      corner={
        canTalk && quiet ? (
          <button type="button" className="pill pill-more" onClick={() => setTyping(!typing)}>
            {typing ? <Mic size={26} strokeWidth={2.6} aria-hidden /> : <Keyboard size={26} strokeWidth={2.4} aria-hidden />}
            <span>{typing ? 'Talk' : 'Type'}</span>
          </button>
        ) : undefined
      }
    >
      {said ? (
        <div className="chat-said">
          <p>You said</p>
          <p>{said.text}</p>
        </div>
      ) : null}
      <div className="chat-reply" aria-live="polite">
        <Title>{phase === 'thinking' ? '…' : lastUser ? "I didn't hear back." : reply}</Title>
        {phase === 'thinking' ? <span className="sr-only">Thinking</span> : null}
      </div>
      {/* The keyboard needs the room. */}
      {!turns.length && phase === 'idle' && !(typing && canTalk) ? (
        <div className="chat-starters" role="group" aria-label="Things to say">
          {chatStarters(data, new Date()).map((text) => (
            <button key={text} type="button" onClick={() => void submit(text)}>
              {text}
            </button>
          ))}
        </div>
      ) : null}
      {lastReply && !lastUser && phase === 'idle' && speechAvailable() ? (
        <Big look="line" icon={speaking ? Square : Volume2} className="chat-again" onClick={speaking ? stopSpeaking : () => say(lastReply.text)}>
          {speaking ? 'Stop talking' : 'Say that again'}
        </Big>
      ) : null}
      {problem ? (
        <p className="aside" role="alert">
          {problem}
        </p>
      ) : null}
      {problem && lastUser && phase === 'idle' ? (
        <Big look="line" icon={RotateCcw} className="snug" onClick={() => void send(turnsRef.current)}>
          Try again
        </Big>
      ) : null}
      {showCall && trusted ? <CallAction contact={trusted} /> : null}
      {voiceServiceFailed && voiceInput?.enableOnDevice ? (
        <Big look="line" icon={Mic} className="snug" onClick={() => void prepareVoice()} disabled={preparingVoice || phase !== 'idle'}>
          {preparingVoice ? 'Downloading speech support…' : 'Download speech support'}
        </Big>
      ) : null}
      {showTyping ? (
        <form className="chat-type" onSubmit={onType}>
          <label htmlFor="chat-type-input">Type what you'd like to say</label>
          <textarea id="chat-type-input" rows={2} maxLength={500} value={draft} onChange={(e) => setDraft(e.target.value)} />
          <Big type="submit" icon={Send} disabled={phase !== 'idle' || !draft.trim()}>
            Send
          </Big>
        </form>
      ) : canTalk ? (
        <button
          type="button"
          className={`chat-talk${phase === 'listening' ? ' is-listening' : ''}`}
          onClick={() => void talk()}
          disabled={phase === 'thinking' || phase === 'transcribing'}
          aria-pressed={phase === 'listening'}
        >
          {phase === 'starting' || phase === 'listening' ? <Square size={56} fill="currentColor" strokeWidth={2} aria-hidden /> : <Mic size={64} strokeWidth={2} aria-hidden />}
          <span>{talkLabel}</span>
        </button>
      ) : null}
      <p className="chat-note" role="status">
        {phase === 'starting'
          ? 'Starting the microphone…'
          : phase === 'listening'
            ? "I'm listening. Tap the button when you've finished."
            : "You're talking to a computer helper."}
      </p>
    </Page>
  );
}
