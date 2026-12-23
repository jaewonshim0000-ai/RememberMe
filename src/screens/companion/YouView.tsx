import { Images, Lock, Settings2, UserRound } from 'lucide-react';
import { songTitle } from '../../app/music';
import { useNav } from '../../app/nav';
import { backTarget, withFrom } from '../../app/paths';
import { Big, Empty, Foot, Page, Part, Title } from '../../components/Page';
import { Photo } from '../../components/Photo';
import { PhotoGrid } from '../../components/PhotoGrid';
import { SongRow } from '../../components/SongRow';
import { AudioButton, ReadAloudButton } from '../../components/Sound';
import { useStore } from '../../lib/store';
import { sortContacts, VoiceMessage } from './FamilyViews';

export function YouFull() {
  const { data } = useStore();
  const { route, navigate, lock } = useNav();
  const back = backTarget(route);
  const p = data.profile;
  const name = p.preferredName.trim();
  const greeting = `I'm ${name}.`;
  const savedIntro = p.intro.trim();
  const intro = name && savedIntro.startsWith(greeting) ? savedIntro.slice(greeting.length).trimStart() : savedIntro;
  const details = p.details.map((d) => d.trim()).filter(Boolean);
  const voices = sortContacts(data.contacts).filter((c) => c.voice);
  const loved = data.memories.filter((m) => m.loved && m.photo);
  const chapters = p.chapters ?? [];
  const hasMore = !!(details.length || voices.length || loved.length || data.songs.length);
  const here = withFrom('/you', route);

  if (route.more) {
    return (
      <Page tint="you" bar="today" back={{ label: 'Back to You', onClick: () => navigate(here) }}>
        <Title>More about me</Title>
        {details.length ? (
          <ul className="facts">
            {details.map((d, i) => (
              <li key={i}>{d}</li>
            ))}
          </ul>
        ) : null}
        {voices.length ? (
          <Part title="Messages from my family">
            {voices.map((c) => (c.voice ? <VoiceMessage key={c.id} voice={c.voice} name={c.name.trim() || null} quiet /> : null))}
          </Part>
        ) : null}
        {loved.length ? (
          <Part title="Photos I love">
            <PhotoGrid memories={loved} />
          </Part>
        ) : null}
        {data.songs.length ? (
          <Part title="Songs I love">
            {data.songs.map((s) => (
              <SongRow key={s.id} song={s} title={songTitle(s)} onClick={() => navigate(`/music/${s.id}`)} />
            ))}
          </Part>
        ) : null}
      </Page>
    );
  }

  const empty = !name && !intro && !p.photo && !p.voice && !chapters.length && !hasMore;
  return (
    <Page
      tint="you"
      bar="today"
      label="You"
      back={{ label: back.label, onClick: () => navigate(back.path) }}
      more={hasMore ? { label: 'More about me', onClick: () => navigate(`${here}&more=1`) } : undefined}
    >
      {empty ? (
        <>
          <Title>You</Title>
          <Empty icon={UserRound} title="Nothing here yet">
            Who you are, and what matters to you, will be here. You can fill it in together with someone you trust.
          </Empty>
        </>
      ) : (
        <div className="you-top">
          {p.photo ? <Photo photo={p.photo} kind="person" name={name} /> : null}
          <Title>{name ? `I'm ${name}` : 'You'}</Title>
        </div>
      )}
      {intro ? <p className="words you-words">{intro}</p> : null}
      <Foot>
        {empty ? (
          <Big look="line" onClick={() => navigate('/setup/you')}>
            Fill it in with Helper setup
          </Big>
        ) : null}
        {p.voice ? (
          <AudioButton audio={p.voice} label="Hear my message" look="big big-fill" />
        ) : intro ? (
          <ReadAloudButton text={[name ? `You are ${name}.` : '', intro].filter(Boolean).join(' ')} look="big big-fill" />
        ) : null}
        {chapters.length ? (
          <Big look="line" icon={Images} onClick={() => navigate('/you/story')}>
            My life story
          </Big>
        ) : null}
      </Foot>
      <div className="you-last">
        {data.security.lockEnabled ? (
          <button type="button" onClick={lock}>
            <Lock size={24} strokeWidth={2.4} aria-hidden />
            <span>Lock</span>
          </button>
        ) : null}
        <button type="button" onClick={() => navigate('/setup')}>
          <Settings2 size={24} strokeWidth={2.4} aria-hidden />
          <span>For my helper</span>
        </button>
      </div>
    </Page>
  );
}
