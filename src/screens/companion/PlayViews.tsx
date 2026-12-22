import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Eye, Quote, Wind } from 'lucide-react';
import { useNav } from '../../app/nav';
import { FeelBetterButton } from '../../components/FeelBetter';
import { ReadAloudButton } from '../../components/Sound';
import { Button, Heading, Screen, Stack, TopBar } from '../../components/ui';
import { pickForDay } from '../../lib/schedule';
import { useStore } from '../../lib/store';
import { SAYINGS } from '../../lib/talk';
import { thumbFor, WideTile } from './Today';

export function PlayView() {
  const { navigate } = useNav();
  const base = import.meta.env.BASE_URL ?? '/';
  return (
    <Screen tone="game" top={<TopBar back={{ label: 'Back to Today', onClick: () => navigate('/today') }} getHelp={() => navigate('/help')} />}>
      <Heading sub="Choose one. There are no scores.">Things to do</Heading>
      <div className="wide-tiles">
        <WideTile
          kind="game"
          label="Photo match"
          hint="Find the pairs"
          thumb={<img className="wide-tile-img" src={`${base}demo/cat.svg`} alt="" />}
          onClick={() => navigate('/game')}
        />
        <WideTile kind="sayings" label="Finish the saying" hint="Old sayings you may know" thumb={thumbFor(null, Quote)} onClick={() => navigate('/sayings')} />
        <WideTile kind="breathe" label="Breathe with me" hint="A slow, calm minute" thumb={thumbFor(null, Wind)} onClick={() => navigate('/breathe')} />
      </div>
    </Screen>
  );
}

function usePlayTop() {
  const { navigate } = useNav();
  return <TopBar back={{ label: 'Back to Things to do', short: 'Back', onClick: () => navigate('/play') }} getHelp={() => navigate('/help')} />;
}

/** The start of an old saying; the ending shows when asked for. Nothing to type, nothing marked. */
export function SayingsView() {
  const top = usePlayTop();
  // Starts somewhere new each day.
  const [index, setIndex] = useState(() => SAYINGS.indexOf(pickForDay(SAYINGS, new Date()) ?? SAYINGS[0]));
  const [shown, setShown] = useState(false);
  const wordsRef = useRef<HTMLParagraphElement>(null);
  const [start, ending] = SAYINGS[index];

  // The button just tapped goes away, so move to the words: screen readers then read the whole saying.
  useEffect(() => {
    if (shown) wordsRef.current?.focus({ preventScroll: true });
  }, [shown]);

  return (
    <Screen
      tone="game"
      top={top}
      footer={
        <Button
          icon={ArrowRight}
          iconEnd
          onClick={() => {
            setIndex((index + 1) % SAYINGS.length);
            setShown(false);
          }}
        >
          Next saying
        </Button>
      }
    >
      <Heading sub="Say the ending out loud, if you like.">Finish the saying</Heading>
      <Stack>
        <p className="saying" ref={wordsRef} tabIndex={-1} aria-live={shown ? undefined : 'polite'}>
          {start} {shown ? <b>{ending}</b> : <span aria-hidden>…</span>}
        </p>
        {shown ? null : (
          <button type="button" className="btn btn-game btn-xl btn-block" onClick={() => setShown(true)}>
            <Eye size={26} strokeWidth={2.5} aria-hidden />
            <span>Show the ending</span>
          </button>
        )}
        <ReadAloudButton text={shown ? `${start} ${ending}` : start} />
      </Stack>
    </Screen>
  );
}

type Breath = 'ready' | 'in' | 'out';
/** The longer breath out is the calming part. Must match .breath-in and .breath-out in styles.css. */
const BREATH_MS: Record<Breath, number> = { ready: 2500, in: 4000, out: 6000 };
const BREATH_WORDS: Record<Breath, string> = { ready: 'Get comfortable', in: 'Breathe in', out: 'Breathe out' };

/** A circle that slowly grows and shrinks to breathe along with. Silent, with no counting and no end. */
export function BreatheView() {
  const top = usePlayTop();
  const { data } = useStore();
  const [breath, setBreath] = useState<Breath>('ready');

  useEffect(() => {
    const id = window.setTimeout(() => setBreath(breath === 'in' ? 'out' : 'in'), BREATH_MS[breath]);
    return () => window.clearTimeout(id);
  }, [breath]);

  return (
    <Screen tone="home" band={false} fill top={top}>
      <Heading sub="Slowly, in and out. Stop whenever you like.">Breathe with me</Heading>
      <div className="breath">
        <span className={`breath-circle breath-${breath}`} aria-hidden />
        <p className="breath-words" role="status">
          {BREATH_WORDS[breath]}
        </p>
      </div>
      <FeelBetterButton name={data.profile.preferredName} />
    </Screen>
  );
}
