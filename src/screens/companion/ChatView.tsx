import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Keyboard, Mic, RotateCcw, Send, Square } from 'lucide-react';
import { useNav } from '../../app/nav';
import { CallAction } from './FamilyViews';
import { Button, Heading, Notice, Screen, TopBar } from '../../components/ui';
import { aboutThem, AssistantError, requestMoodNote, sendChat, trustedContact, type ChatTurn } from '../../lib/assistant';
import { newId } from '../../lib/defaults';
import { getVoiceInput, ListenError, type Listening, type VoiceInput } from '../../lib/listen';
import { claimPlayback, releasePlayback } from '../../lib/playback';
import { cancelSpeech, speak, speechAvailable } from '../../lib/speech';
import { useStore } from '../../lib/store';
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
function problemText(e: unknown): { text: string; offerCall: boolean } {
  if (e instanceof AssistantError) {
    if (e.code === 'offline') return { text: "I can't reach the chat right now. You could call someone instead.", offerCall: true };
    if (e.code === 'busy') return { text: 'The chat is busy. Please try again in a minute.', offerCall: false };
    if (e.code === 'auth' || e.code === 'not-ready')
      return { text: "The chat isn't set up properly yet. Ask your helper to check Helper setup.", offerCall: true };
  }
  return { text: 'Something went wrong. Please try again.', offerCall: false };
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
    setShowCall(false);
    setPhase('thinking');
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const { reply, callSuggested } = await sendChat(settings, next, contextRef.current, controller.signal);
      if (controller.signal.aborted) return;
      setTurns((t) => [...t, { role: 'assistant', text: reply }]);
      setShowCall(callSuggested);
      say(reply);
    } catch (e) {
      if (controller.signal.aborted) return;
      const p = problemText(e);
      setProblem(p.text);
      setShowCall(p.offerCall);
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
    idle: 'Tap and talk',
    starting: 'Cancel microphone',
    listening: "I've finished",
    transcribing: 'Getting your words…',
    thinking: 'Thinking…',
  };
  const talkLabel = talkLabels[phase];

  const lastIndex = turns.length - 1;
  // The speaking controls sit inside the latest reply, once it has arrived.
  const replyControls =
    lastReply && phase === 'idle' && speechAvailable() ? (
      <span className="chat-chips">
        {speaking ? (
          <button type="button" className="chat-chip" onClick={stopSpeaking}>
            <Square size={18} fill="currentColor" strokeWidth={2} aria-hidden />
            Stop talking
          </button>
        ) : null}
        <button type="button" className="chat-chip" onClick={() => say(lastReply.text)}>
          <RotateCcw size={20} strokeWidth={2.5} aria-hidden />
          Say it again
        </button>
      </span>
    ) : null;

  return (
    <Screen
      tone="chat"
      className="chat-screen"
      top={<TopBar back={{ label: 'Back to Today', onClick: () => navigate('/today') }} getHelp={() => navigate('/help')} />}
      label="Have a chat"
    >
      <Heading icon={Mic} sub="A computer helper to talk with.">
        Have a chat
      </Heading>

      <ol className="chat-log" aria-label="The conversation" aria-live="polite">
        <li className="chat-bubble chat-assistant">
          Hello{name ? `, ${name}` : ''}. I'm here for a chat. Tap the big button and tell me how you're getting on.
        </li>
        {turns.map((t, i) => {
          const latest = t.role === 'assistant' && i === lastIndex;
          return (
            <li key={i} className={`chat-bubble chat-${t.role}${latest ? ' is-latest' : ''}`}>
              <span>
                <span className="sr-only">{t.role === 'user' ? 'You said: ' : 'Reply: '}</span>
                {t.text}
              </span>
              {latest ? replyControls : null}
            </li>
          );
        })}
        {phase === 'thinking' ? (
          <li className="chat-bubble chat-assistant chat-thinking" aria-label="Thinking">
            <span aria-hidden>…</span>
          </li>
        ) : null}
      </ol>

      {problem ? <div role="alert"><Notice tone="warn">{problem}</Notice></div> : null}
      {showCall && trusted ? <CallAction contact={trusted} /> : null}
      {problem && lastUser && phase === 'idle' ? (
        <Button icon={RotateCcw} onClick={() => void send(turnsRef.current)}>
          Try again
        </Button>
      ) : null}

      <div className="chat-talk-area">
        {voiceInput && !voiceServiceFailed ? (
          <>
            <button
              type="button"
              className={`chat-talk${phase === 'listening' ? ' is-listening' : ''}`}
              onClick={() => void talk()}
              disabled={phase === 'thinking' || phase === 'transcribing'}
              aria-pressed={phase === 'listening'}
              aria-label={talkLabel}
            >
              {phase === 'starting' || phase === 'listening' ? (
                <Square size={56} fill="currentColor" strokeWidth={2} aria-hidden />
              ) : (
                <Mic size={66} strokeWidth={2.25} aria-hidden />
              )}
            </button>
            <p className="chat-talk-label" aria-hidden>
              {talkLabel}
            </p>
            <p className={phase === 'starting' || phase === 'listening' ? 'chat-talk-hint' : 'sr-only'} role="status">
              {phase === 'starting' ? 'Starting microphone…' : phase === 'listening' ? 'Listening…' : ''}
            </p>
          </>
        ) : null}

        {voiceServiceFailed && voiceInput?.enableOnDevice ? (
          <Button icon={Mic} onClick={() => void prepareVoice()} disabled={preparingVoice || phase !== 'idle'}>
            {preparingVoice ? 'Downloading speech support…' : 'Download speech support'}
          </Button>
        ) : null}

        {typing ? (
          <form className="chat-type" onSubmit={onType}>
            <label htmlFor="chat-type-input" className="field-label">
              Type what you'd like to say
            </label>
            <textarea
              id="chat-type-input"
              className="input"
              rows={2}
              maxLength={500}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
            <Button type="submit" variant="primary" icon={Send} disabled={phase !== 'idle' || !draft.trim()}>
              Send
            </Button>
          </form>
        ) : voiceInput ? (
          <button
            type="button"
            className="link-button chat-type-link"
            onClick={() => {
              if (listeningRef.current) {
                cancelListening();
                setPhase('idle');
              }
              setTyping(true);
            }}
          >
            <Keyboard size={20} strokeWidth={2.5} aria-hidden /> Type instead
          </button>
        ) : null}
      </div>

      <button
        type="button"
        className="btn btn-secondary btn-md btn-block btn-finish"
        onClick={() => {
          endChat();
          navigate('/today');
        }}
      >
        <span>Finish chat</span>
      </button>
    </Screen>
  );
}
