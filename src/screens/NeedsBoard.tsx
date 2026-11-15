import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  ArrowLeft,
  Bandage,
  Bed,
  CloudRain,
  GlassWater,
  LifeBuoy,
  Snowflake,
  Square,
  Sun,
  Toilet,
  Utensils,
  Volume2,
  VolumeX,
  type LucideIcon,
} from 'lucide-react';
import { useNav } from '../app/nav';
import { backTarget } from '../app/paths';
import { Heading, Screen, TopBar } from '../components/ui';
import { claimPlayback, releasePlayback } from '../lib/playback';
import { cancelSpeech, speak, speechAvailable } from '../lib/speech';
import { useStore } from '../lib/store';

export interface Need {
  id: string;
  label: string;
  /** A polite sentence shown under the need, for the person reading it. */
  ask: string;
  Icon: LucideIcon;
  /** Light background and strong colour for this picture. */
  bg: string;
  fg: string;
  /** Drawn in the strong colour, for "Please help me". */
  urgent?: boolean;
}

export const NEEDS: ReadonlyArray<Need> = [
  {
    id: 'cold', label: "I'm cold", ask: 'Could you bring me something warm, please?',
    Icon: Snowflake, bg: '#E3EFFC', fg: '#2F6DB5',
  },
  {
    id: 'hot', label: "I'm too hot", ask: 'Could you help me cool down, please?',
    Icon: Sun, bg: '#FFF0C7', fg: '#C77700',
  },
  {
    id: 'loud', label: "It's too loud", ask: 'Could you make it a little quieter, please?',
    Icon: VolumeX, bg: '#F0E6FA', fg: '#7A4BA8',
  },
  {
    id: 'toilet', label: 'I need the toilet', ask: 'Could you show me where it is, please?',
    Icon: Toilet, bg: '#D7F1EF', fg: '#1C7C7D',
  },
  {
    id: 'thirsty', label: "I'm thirsty", ask: 'Could I have a drink, please?',
    Icon: GlassWater, bg: '#DDF1FA', fg: '#1F7FB0',
  },
  {
    id: 'hungry', label: "I'm hungry", ask: 'Could I have something to eat, please?',
    Icon: Utensils, bg: '#FFE8D6', fg: '#C2571A',
  },
  {
    id: 'tired', label: "I'm tired", ask: 'Could you help me find somewhere to rest, please?',
    Icon: Bed, bg: '#E4E7FB', fg: '#4A55B8',
  },
  {
    id: 'pain', label: "I'm in pain", ask: 'Could you come and help me, please?',
    Icon: Bandage, bg: '#FBE3DF', fg: '#C94F3D',
  },
  {
    id: 'worried', label: 'I feel worried', ask: 'Could you stay with me for a while, please?',
    Icon: CloudRain, bg: '#E7ECF2', fg: '#55657A',
  },
  {
    id: 'help', label: 'Please help me', ask: 'I need you to come now.',
    Icon: LifeBuoy, bg: '#C94F3D', fg: '#C94F3D', urgent: true,
  },
];

function needStyle(need: Need): CSSProperties {
  return { '--need-bg': need.bg, '--need-fg': need.fg } as CSSProperties;
}

/** The fixed English phrases use Kokoro-generated clips bundled with the app. */
function useNeedSpeech(enabled: boolean) {
  const active = useRef<(() => void) | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [problem, setProblem] = useState(false);
  const stop = useCallback(() => active.current?.(), []);

  useEffect(() => stop, [stop]);
  useEffect(() => {
    if (!enabled) stop();
  }, [enabled, stop]);

  const play = (need: Need) => {
    if (!enabled) return;
    const audio = new Audio(`${import.meta.env.BASE_URL}needs/${need.id}.mp3`);
    let usingSpeech = false;

    const finish = () => {
      if (active.current !== cancel) return;
      active.current = null;
      audio.onended = null;
      audio.onerror = null;
      releasePlayback(token);
      setSpeaking(false);
    };
    const cancel = () => {
      finish();
      audio.pause();
      if (usingSpeech) cancelSpeech();
    };
    const fail = () => {
      if (active.current !== cancel) return;
      finish();
      setProblem(true);
    };
    const fallback = () => {
      if (active.current !== cancel || usingSpeech) return;
      audio.onended = null;
      audio.onerror = null;
      audio.pause();
      if (!speechAvailable()) {
        fail();
        return;
      }
      usingSpeech = true;
      speak(`${need.label}. ${need.ask}`, finish, { lang: 'en-GB', onError: fail });
    };

    const token = claimPlayback(cancel);
    active.current = cancel;
    audio.onended = finish;
    audio.onerror = fallback;
    setProblem(false);
    setSpeaking(true);
    void audio.play().catch(fallback);
  };

  return { play, stop, speaking, problem };
}

/**
 * Large picture buttons for saying a need when words are hard to find.
 * Nothing personal, so it works before unlock too.
 */
export function NeedsBoard() {
  const { route, session, navigate } = useNav();
  const { data } = useStore();
  const [shown, setShown] = useState<Need | null>(null);
  const back = session.unlocked ? backTarget(route) : { label: 'Back to help', path: '/help' };
  const readAloud = data.prefs.readAloud;
  const speech = useNeedSpeech(readAloud);

  if (shown) {
    const { Icon, label, ask, urgent } = shown;
    return (
      <div className={`screen need-shown${urgent ? ' is-urgent' : ''}`} style={needStyle(shown)} aria-label={label}>
        <span className="need-shown-icon-wrap" aria-hidden>
          <span className="need-shown-icon">
            <Icon size={120} strokeWidth={1.75} />
          </span>
        </span>
        <h1 className="need-shown-title" tabIndex={-1} data-screen-heading>
          {label}
        </h1>
        <p className="need-shown-sub">{ask}</p>
        <div className="need-shown-actions">
          {readAloud ? (
            <button
              type="button"
              className="btn btn-lg btn-block btn-need-say"
              onClick={speech.speaking ? speech.stop : () => speech.play(shown)}
            >
              {speech.speaking ? <Square size={26} aria-hidden /> : <Volume2 size={26} aria-hidden />}
              <span>{speech.speaking ? 'Stop speaking' : 'Say it again'}</span>
            </button>
          ) : null}
          {readAloud && speech.problem ? (
            <p role="status">The sound couldn’t play. You can show someone this screen.</p>
          ) : null}
          <button
            type="button"
            className="btn btn-lg btn-block btn-need-back"
            onClick={() => {
              speech.stop();
              setShown(null);
            }}
          >
            <ArrowLeft size={26} strokeWidth={2.5} aria-hidden />
            <span>Back to the pictures</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <Screen top={<TopBar back={{ label: back.label, onClick: () => navigate(back.path) }} />} label="I need">
      <Heading sub="Tap a picture to show it or say it.">I need…</Heading>
      <div className="need-grid">
        {NEEDS.map((need) => (
          <button
            key={need.id}
            type="button"
            className={`need-button${need.urgent ? ' is-urgent' : ''}`}
            style={needStyle(need)}
            onClick={() => {
              setShown(need);
              speech.play(need);
            }}
          >
            <span className="need-icon" aria-hidden>
              <need.Icon size={34} strokeWidth={2.25} />
            </span>
            <span>{need.label}</span>
          </button>
        ))}
      </div>
    </Screen>
  );
}
