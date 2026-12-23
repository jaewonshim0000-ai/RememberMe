import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  Bandage,
  Bed,
  CloudRain,
  GlassWater,
  LifeBuoy,
  MessageSquareText,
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
import { withFrom } from '../app/paths';
import { Big, CloseButton, Foot, Page, Title } from '../components/Page';
import { CallButton } from '../components/PhoneCall';
import { trustedContact } from '../lib/assistant';
import { claimPlayback, releasePlayback } from '../lib/playback';
import { cancelSpeech, speak, speechAvailable } from '../lib/speech';
import { useStore } from '../lib/store';
import { CallAction } from './companion/FamilyViews';

export interface Need {
  id: string;
  label: string;
  /** The words under its picture. */
  short: string;
  /** A polite sentence shown under the need, for the person reading it. */
  ask: string;
  /** Added by the Helper, so there is no recording of it. */
  own?: boolean;
  Icon: LucideIcon;
  /** Light background and strong colour for this picture. */
  bg: string;
  fg: string;
  /** Offers a call too: there may be nobody nearby to show the screen to. */
  call?: boolean;
}

export const NEEDS: ReadonlyArray<Need> = [
  {
    id: 'cold', label: "I'm cold", short: "I'm cold", ask: 'Could you bring me something warm, please?',
    Icon: Snowflake, bg: '#E3EFFC', fg: '#1F548F',
  },
  {
    id: 'hot', label: "I'm too hot", short: "I'm hot", ask: 'Could you help me cool down, please?',
    Icon: Sun, bg: '#FFF0C7', fg: '#7A5200',
  },
  {
    id: 'loud', label: "It's too loud", short: 'Too loud', ask: 'Could you make it a little quieter, please?',
    Icon: VolumeX, bg: '#F0E6FA', fg: '#5F3789',
  },
  {
    id: 'toilet', label: 'I need the toilet', short: 'Toilet', ask: 'Could you show me where it is, please?',
    Icon: Toilet, bg: '#D7F1EF', fg: '#12605F',
  },
  {
    id: 'thirsty', label: "I'm thirsty", short: 'Thirsty', ask: 'Could I have a drink, please?',
    Icon: GlassWater, bg: '#DDF1FA', fg: '#125F88',
  },
  {
    id: 'hungry', label: "I'm hungry", short: 'Hungry', ask: 'Could I have something to eat, please?',
    Icon: Utensils, bg: '#FFE8D6', fg: '#93400F',
  },
  {
    id: 'tired', label: "I'm tired", short: 'Tired', ask: 'Could you help me find somewhere to rest, please?',
    Icon: Bed, bg: '#E4E7FB', fg: '#363F97',
  },
  {
    id: 'pain', label: "I'm in pain", short: 'In pain', ask: 'Could you come and help me, please?',
    Icon: Bandage, bg: '#FBE3DF', fg: '#A02F20', call: true,
  },
  {
    id: 'worried', label: 'I feel worried', short: 'Worried', ask: 'Could you stay with me for a while, please?',
    Icon: CloudRain, bg: '#E7ECF2', fg: '#3F4D60', call: true,
  },
  {
    id: 'help', label: 'Please help me', short: 'Please help me', ask: 'I need you to come now.',
    Icon: LifeBuoy, bg: '#B93F2E', fg: '#FFFFFF', call: true,
  },
];

function ownNeeds(texts: string[] | undefined): Need[] {
  return (texts ?? [])
    .map((t) => t.trim())
    .filter(Boolean)
    .map((label, i) => ({ id: `own-${i}`, label, short: label, ask: '', own: true, Icon: MessageSquareText, bg: '#FFF0C7', fg: '#7A5200' }));
}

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
      speak(`${need.label}. ${need.ask}`.trim(), finish, { lang: 'en-GB', onError: fail });
    };

    const token = claimPlayback(cancel);
    active.current = cancel;
    audio.onended = finish;
    audio.onerror = fallback;
    setProblem(false);
    setSpeaking(true);
    if (need.own) fallback();
    else void audio.play().catch(fallback);
  };

  return { play, stop, speaking, problem };
}

/** Calls the trusted person. While locked, only someone the helper lets be called before unlock. */
function CallSomeone() {
  const { data, preview } = useStore();
  const { session, navigate } = useNav();
  if (session.unlocked) {
    const contact = trustedContact(data);
    return contact ? <CallAction contact={contact} /> : null;
  }
  const shown = preview.contact?.call ? preview.contact : preview.helpCard.contact;
  if (!shown?.call) return null;
  return <CallButton call={shown.call} name={shown.name} onDemo={() => navigate(shown === preview.contact ? '/help/call' : '/card')} />;
}

/**
 * Large picture buttons for saying a need when words are hard to find.
 * The app's own are nothing personal, so they work before unlock too; the
 * Helper's additions only show after it.
 */
export function NeedsBoard() {
  const { route, session, navigate } = useNav();
  const { data } = useStore();
  const own = session.unlocked ? ownNeeds(data.profile.needs) : [];
  // In the address, so the phone's own Back button returns to the pictures.
  const shown = [...own, ...NEEDS].find((n) => n.id === route.id);
  const readAloud = data.prefs.readAloud;
  const speech = useNeedSpeech(readAloud);
  const board = withFrom('/needs', route);
  const bar = session.unlocked ? 'help' : undefined;

  if (shown) {
    const { Icon, label, ask } = shown;
    return (
      <Page tint="cream" className={shown.id === 'help' ? 'need-shown is-urgent' : 'need-shown'} label={label} style={needStyle(shown)}>
        <CloseButton
          onClick={() => {
            speech.stop();
            navigate(shown.own ? `${board}&more=1` : board, { replace: true });
          }}
        />
        <div>
          <Icon size={180} strokeWidth={1.8} aria-hidden />
          <Title>{label}</Title>
          {ask ? <p>{ask}</p> : null}
        </div>
        {readAloud && speech.problem ? (
          <p role="status" className="aside">
            The sound couldn't play. You can show someone this page.
          </p>
        ) : null}
        <Foot>
          {shown.call ? <CallSomeone /> : null}
          {readAloud ? (
            <Big className="need-say" icon={speech.speaking ? Square : Volume2} onClick={speech.speaking ? speech.stop : () => speech.play(shown)}>
              {speech.speaking ? 'Stop' : 'Say it aloud'}
            </Big>
          ) : null}
        </Foot>
      </Page>
    );
  }

  const open = (need: Need) => {
    navigate(withFrom(`/needs/${need.id}`, route));
    speech.play(need);
  };

  if (route.more && own.length) {
    return (
      <Page tint="cream" bar={bar} back={{ label: 'Back to I need…', onClick: () => navigate(board) }}>
        <Title>I need…</Title>
        {own.map((need) => (
          <button key={need.id} type="button" className="own-need" onClick={() => open(need)}>
            {need.label}
          </button>
        ))}
      </Page>
    );
  }

  const urgent = NEEDS[NEEDS.length - 1];
  return (
    <Page
      tint="cream"
      bar={bar}
      label="I need"
      className="needs"
      back={{ label: 'Back to help', onClick: () => navigate('/help') }}
      more={own.length ? { label: 'More things I need', onClick: () => navigate(`${board}&more=1`) } : undefined}
    >
      <Title>I need…</Title>
      <nav className="need-grid" aria-label="What I need">
        {NEEDS.slice(0, -1).map((need) => (
          <button key={need.id} type="button" style={needStyle(need)} onClick={() => open(need)}>
            <need.Icon size={50} strokeWidth={2.2} aria-hidden />
            <span>{need.short}</span>
          </button>
        ))}
      </nav>
      <Big look="stop" icon={urgent.Icon} className="need-urgent" onClick={() => open(urgent)}>
        {urgent.label}
      </Big>
    </Page>
  );
}
