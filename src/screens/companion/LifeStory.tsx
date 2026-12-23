import { useState } from 'react';
import { BookOpen } from 'lucide-react';
import { useNav } from '../../app/nav';
import { Big, Empty, Foot, Page, Title } from '../../components/Page';
import { Photo } from '../../components/Photo';
import { ReadAloudButton } from '../../components/Sound';
import { StoryList, TellStory } from '../../components/Stories';
import { useTopOn } from '../../components/ui';
import { useStore } from '../../lib/store';

/** The person's life, one chapter per page, with room to tell more in their own voice. */
export function LifeStory() {
  const { data, save } = useStore();
  const { route, navigate } = useNav();
  const chapters = data.profile.chapters ?? [];
  const [index, setIndex] = useState(0);
  const chapter = chapters[Math.min(index, chapters.length - 1)];
  useTopOn(chapter?.id);

  if (!chapter) {
    return (
      <Page tint="you" bar="today" back={{ label: 'Back to You', onClick: () => navigate('/you') }}>
        <Title>My life story</Title>
        <Empty icon={BookOpen} title="No chapters yet">
          The story of your life will be here, a little at a time. A helper can write it with you in Helper setup.
        </Empty>
      </Page>
    );
  }

  if (route.more) {
    return (
      <Page tint="you" bar="today" back={{ label: 'Back to My life story', onClick: () => navigate('/you/story') }}>
        <Title>Stories I've told</Title>
        <p className="words">{chapter.title}</p>
        <StoryList stories={chapter.stories} />
      </Page>
    );
  }

  return (
    <Page
      tint="you"
      bar="today"
      label="My life story"
      back={{ label: 'Back to You', onClick: () => navigate('/you') }}
      more={chapter.stories?.length ? { label: "Stories I've told", onClick: () => navigate('/you/story?more=1') } : undefined}
    >
      {chapter.photo ? <Photo photo={chapter.photo} className="page-photo" /> : null}
      <div className="told" aria-live="polite">
        <Title>{chapter.title}</Title>
        {chapter.text ? <p>{chapter.text}</p> : null}
      </div>
      <Foot>
        <ReadAloudButton text={[chapter.title, chapter.text].filter(Boolean).join('. ')} look="big big-fill snug" />
        <TellStory
          key={chapter.id}
          label="Tell my story"
          beside={
            chapters.length > 1 ? (
              <Big look="line" onClick={() => setIndex((index + 1) % chapters.length)}>
                Next
              </Big>
            ) : undefined
          }
          onAdd={(story) =>
            save((d) => ({
              profile: {
                ...d.profile,
                chapters: d.profile.chapters?.map((c) => (c.id === chapter.id ? { ...c, stories: [...(c.stories ?? []), story] } : c)),
              },
            }))
          }
        />
      </Foot>
    </Page>
  );
}
