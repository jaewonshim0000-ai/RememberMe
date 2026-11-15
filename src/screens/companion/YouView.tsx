import { ChevronRight, Music, Settings, UserRound } from 'lucide-react';
import { useNav } from '../../app/nav';
import { backTarget } from '../../app/paths';
import { Photo } from '../../components/Photo';
import { AudioButton, ReadAloudButton } from '../../components/Sound';
import { Button, Card, Heading, Notice, Screen, Stack, TopBar } from '../../components/ui';
import { noteUse } from '../../lib/activity';
import { useStore } from '../../lib/store';
import { sortContacts } from './FamilyViews';

/** "My daughter" reads as "daughter" after the name: "Maya · daughter". */
function shortRelationship(relationship: string): string {
  return relationship.trim().replace(/^my\s+/i, '');
}

export function YouFull() {
  const { data } = useStore();
  const { route, navigate } = useNav();
  const back = backTarget(route);
  const p = data.profile;
  const name = p.preferredName.trim();
  const greeting = name ? `I'm ${name}.` : '';
  const savedIntro = p.intro.trim();
  const intro = greeting && savedIntro.startsWith(greeting) ? savedIntro.slice(greeting.length).trimStart() : savedIntro;
  const details = p.details.map((d) => d.trim()).filter(Boolean);
  const voices = sortContacts(data.contacts).filter((c) => c.voice);
  const empty = !name && !intro && !details.length && !p.photo && !p.voice && !voices.length;
  const songPhoto = data.songs.find((s) => s.photo)?.photo ?? null;

  return (
    <Screen
      tone="you"
      top={<TopBar back={{ label: back.label, onClick: () => navigate(back.path) }} getHelp={() => navigate('/help')} />}
    >
      <Heading icon={UserRound}>You</Heading>
      {empty ? (
        <Stack>
          <Notice>Nothing has been written here yet. You can fill this in together with someone you trust.</Notice>
          <Button variant="quiet" size="md" icon={Settings} onClick={() => navigate('/setup/you')}>
            Fill it in with Helper setup
          </Button>
        </Stack>
      ) : (
        <Stack>
          <div className="you-hero">
            <Photo photo={p.photo} kind="person" name={name} className="photo-portrait" />
            {greeting ? <p className="big-cue">{greeting}</p> : null}
          </div>
          {intro ? <p className="big-text">{intro}</p> : null}
          {p.voice || intro || name ? (
            <div className="you-actions">
              {p.voice ? <AudioButton audio={p.voice} label="Play my message" className="btn-you" /> : null}
              {intro || name ? (
                <ReadAloudButton text={[name ? `You are ${name}.` : '', intro].filter(Boolean).join(' ')} className="btn-you-outline" />
              ) : null}
            </div>
          ) : null}
          <Card>
            <h2 className="card-title">Messages from my family</h2>
            {voices.length ? (
              <ul className="family-voice-list">
                {voices.map((c) => {
                  const who = c.name.trim();
                  const rel = shortRelationship(c.relationship);
                  return (
                    <li key={c.id} className="family-voice">
                      <div className="family-voice-head">
                        <Photo photo={c.photo} kind="person" name={c.name} className="photo-avatar-sm" />
                        <p className="family-voice-title">
                          {who || 'Someone in your family'}
                          {rel ? <span className="family-voice-rel"> · {rel}</span> : null}
                        </p>
                        {c.voice ? (
                          <AudioButton
                            audio={c.voice}
                            round
                            label={who ? `Play ${who}'s message` : 'Play their message'}
                            showTranscript={false}
                            onPlay={() => noteUse('voice')}
                          />
                        ) : null}
                      </div>
                      {c.voice?.transcript ? (
                        <p className="transcript">
                          <span className="transcript-label">{who ? `What ${who} says: ` : 'What they say: '}</span>“{c.voice.transcript}”
                        </p>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p>No one has recorded a message yet. A helper can add one in Helper setup.</p>
            )}
          </Card>
          {details.length ? (
            <Card>
              <h2 className="card-title">About me</h2>
              <ul className="landmarks about-list">
                {details.map((d, i) => (
                  <li key={i}>{d}</li>
                ))}
              </ul>
            </Card>
          ) : null}
          {data.songs.length ? (
            <button type="button" className="link-row" onClick={() => navigate('/music?from=you')}>
              <span className="link-row-thumb" aria-hidden>
                {songPhoto ? <Photo photo={{ id: songPhoto.id, alt: '' }} /> : <Music size={32} strokeWidth={2.25} />}
              </span>
              <span className="list-button-text">
                <span className="wide-tile-label">Songs I love</span>
                <span className="list-button-sub">
                  {data.songs.length} favourite {data.songs.length === 1 ? 'song' : 'songs'}
                </span>
              </span>
              <ChevronRight size={28} strokeWidth={2.5} aria-hidden />
            </button>
          ) : null}
        </Stack>
      )}
    </Screen>
  );
}
