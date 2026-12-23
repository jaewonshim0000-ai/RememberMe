import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Images, MessageSquareText, Mic, Music, Smile, Wind } from 'lucide-react';
import { useNav } from '../../app/nav';
import { Big, Foot, Page, Title } from '../../components/Page';
import { ReadAloudButton } from '../../components/Sound';
import { Tiles, type Tile } from '../../components/Tiles';
import { noteFeelBetter } from '../../lib/activity';
import { chatOn } from '../../lib/assistant';
import { dayName, partOfDay, pickForDay, plainTime, todayEntries, upNext } from '../../lib/schedule';
import { useStore } from '../../lib/store';
import { SAYINGS } from '../../lib/talk';
import { useNow } from '../../lib/useNow';

const BASE = import.meta.env.BASE_URL ?? '/';
const cat = <img className="photo" src={`${BASE}demo/cat.svg`} alt="" />;

/** Everything there is to enjoy, one tap from anywhere. */
export function Enjoy() {
  const { data } = useStore();
  const { navigate } = useNav();
  // A different photo each day, and the one that opens. Not the sample family's cat, which is on Play.
  const memory = pickForDay(data.memories.filter((m) => m.photo && m.photo.id !== 'demo-cat'), useNow());
  const paths = { memories: memory ? `/memories/${memory.id}` : '/memories', music: '/music', play: '/play', chat: '/chat' };
  const tiles: Array<Tile & { id: keyof typeof paths }> = [
    { id: 'memories', label: 'Memories', photo: memory?.photo, art: <Images size={84} strokeWidth={2} /> },
    { id: 'music', label: 'Music', photo: data.songs.find((s) => s.photo)?.photo, art: <Music size={84} strokeWidth={2} /> },
    { id: 'play', label: 'Play', art: cat },
  ];
  if (chatOn(data)) tiles.push({ id: 'chat', label: 'Chat', art: <Mic size={84} strokeWidth={2} /> });
  return (
    <Page tint="cream" bar="enjoy" label="Enjoy" className="hub">
      <Title>What shall we do?</Title>
      <Tiles label="Things to enjoy" tiles={tiles} onOpen={(id) => navigate(paths[id])} />
      <Big
        look="sun"
        icon={Smile}
        onClick={() => {
          noteFeelBetter();
          navigate('/better');
        }}
      >
        I feel better now
      </Big>
    </Page>
  );
}

/**
 * After "I feel better now": a warm word, what day it is and what comes next.
 * The tools they used just before get the credit (see wellbeing.ts).
 */
export function Better() {
  const { data } = useStore();
  const { navigate } = useNav();
  const now = useNow();
  const name = data.profile.preferredName.trim();
  const { entry, isNow } = upNext(todayEntries(data.schedule, data.routines, now), now);
  const part = partOfDay(now);
  return (
    <Page tint="better" bar={null} className="centred">
      <Smile size={150} strokeWidth={1.8} aria-hidden />
      <Title>I'm glad{name ? `, ${name}` : ''}.</Title>
      <p className="words">
        It's {dayName(now.getDay(), 'long')} {part}.{' '}
        {entry && part !== 'night' ? (isNow ? `It's time for: ${entry.label}.` : `Next, at ${plainTime(entry.time)}: ${entry.label}.`) : null}
      </p>
      <Foot>
        <Big look="dark" onClick={() => navigate('/today')}>
          Back to Today
        </Big>
      </Foot>
    </Page>
  );
}

function PlayCard({ label, hint, art, onClick }: { label: string; hint: string; art: ReactNode; onClick: () => void }) {
  return (
    <button type="button" className="card-row" onClick={onClick}>
      <span className="card-art" aria-hidden>
        {art}
      </span>
      <span>
        <b>{label}</b>
        <span>{hint}</span>
      </span>
    </button>
  );
}

export function PlayView() {
  const { navigate } = useNav();
  return (
    <Page tint="play" bar="enjoy" back={{ label: 'Back to Enjoy', onClick: () => navigate('/enjoy') }}>
      <Title>Things to do</Title>
      <PlayCard label="Photo match" hint="Find two the same" art={cat} onClick={() => navigate('/game')} />
      <PlayCard label="Old sayings" hint="Finish them together" art={<MessageSquareText size={64} strokeWidth={2} />} onClick={() => navigate('/sayings')} />
      <PlayCard label="Breathe with me" hint="Slow and calm" art={<Wind size={64} strokeWidth={2} />} onClick={() => navigate('/breathe')} />
    </Page>
  );
}

/** The start of an old saying; the ending shows when asked for. Nothing to type, nothing marked. */
export function SayingsView() {
  const { navigate } = useNav();
  // Starts somewhere new each day.
  const [index, setIndex] = useState(() => SAYINGS.indexOf(pickForDay(SAYINGS, new Date()) ?? SAYINGS[0]));
  const [shown, setShown] = useState(false);
  const [start, ending] = SAYINGS[index];
  const headingRef = useRef<HTMLHeadingElement>(null);

  // The button just tapped changes, so move to the words: screen readers then read the whole saying.
  useEffect(() => headingRef.current?.focus({ preventScroll: true }), [shown, index]);

  return (
    <Page tint="play" bar="enjoy" back={{ label: 'Back to Things to do', onClick: () => navigate('/play') }}>
      <div className="saying">
        <p>Do you know this one?</p>
        <Title headingRef={headingRef}>
          {start}
          {shown ? '' : '…'} {shown ? <span>…{ending}</span> : null}
        </Title>
      </div>
      <Foot>
        {shown ? (
          <>
            <ReadAloudButton text={`${start} ${ending}`} label="Say it aloud" />
            <Big
              onClick={() => {
                setIndex((index + 1) % SAYINGS.length);
                setShown(false);
              }}
            >
              Another one
            </Big>
          </>
        ) : (
          <Big onClick={() => setShown(true)}>Show me the rest</Big>
        )}
      </Foot>
    </Page>
  );
}

/** A circle that slowly grows and shrinks to breathe along with. Silent, with no counting and no end. */
export function BreatheView() {
  const { route, navigate } = useNav();
  return (
    <Page tint="play" bar="enjoy" label="Breathe with me" className="breathe" back={{ label: 'Stop', onClick: () => navigate(route.from === 'today' ? '/today' : '/enjoy') }}>
      <Title>Breathe in slowly…</Title>
      <p>…and let it go.</p>
      <div className="breath" aria-hidden>
        <span />
      </div>
    </Page>
  );
}
