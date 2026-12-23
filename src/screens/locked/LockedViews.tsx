import type { ReactNode } from 'react';
import type { Flash } from '../../app/nav';
import { Big, Foot, LockNote, Page, Title } from '../../components/Page';
import { CallButton, Calling } from '../../components/PhoneCall';
import { Photo } from '../../components/Photo';
import { AudioButton, ReadAloudButton } from '../../components/Sound';
import { supportTiles, Tiles } from '../../components/Tiles';
import { useTodayNote } from '../../components/TodayNote';
import { noteUse } from '../../lib/activity';
import type { LockedPhoto, LockedPreview } from '../../lib/preview';
import type { TileId } from '../../lib/types';

/**
 * Limited views shown while RememberMe is locked.
 *
 * These components receive only the LockedPreview, which is built from
 * explicitly approved values. They never import the store's full records.
 */

export type LockedScreenId = 'help' | TileId | 'call';

export interface LockedProps {
  preview: LockedPreview;
  screen: LockedScreenId;
  go: (screen: LockedScreenId) => void;
  /** Returns to the keypad. Absent in the setup preview. */
  onTryPin?: () => void;
  flash?: Flash;
  /** In the setup preview, a call never leaves the app, even in phone mode. */
  previewMode?: boolean;
  /** Opens another screen that is safe while locked (the "I need…" board, the message). */
  openPath?: (path: string) => void;
}

export function LockedExperience(props: LockedProps) {
  switch (props.screen) {
    case 'home':
      return <LockedHome {...props} />;
    case 'family':
      return <LockedFamily {...props} />;
    case 'you':
      return <LockedYou {...props} />;
    case 'routine':
      return <LockedDay {...props} />;
    case 'call':
      return <LockedCall {...props} />;
    default:
      return <LockedHelp {...props} />;
  }
}

/** The two buttons under the pictures on Help, locked or not. */
export function HelpActions({ onCard, onNeeds }: { onCard: () => void; onNeeds: () => void }) {
  return (
    <div className="help-actions">
      <button type="button" className="big help-need" onClick={onNeeds}>
        I need…
      </button>
      <button type="button" className="big help-show" onClick={onCard}>
        Show someone a message
      </button>
    </div>
  );
}

/** Only photos in the preview's allowlist may appear. */
function approved(preview: LockedPreview, photo: LockedPhoto | null | undefined): LockedPhoto | null {
  return photo && preview.mediaIds.includes(photo.id) ? photo : null;
}

/** Calls the person approved for before unlock, if calling them is allowed. */
function CallThem({ preview, go, previewMode, card = false }: LockedProps & { card?: boolean }) {
  const c = preview.contact;
  if (!c?.call) return null;
  const photo = approved(preview, c.photo);
  return (
    <CallButton
      call={previewMode ? { mode: 'demo' } : c.call}
      name={c.name}
      photo={card && photo ? <Photo photo={{ id: photo.id, alt: '' }} kind="person" /> : undefined}
      onDemo={() => go('call')}
    />
  );
}

const FLASH_WORDS = {
  'auto-help': "Having trouble with your numbers? That's okay. These can help.",
  private: 'That stays private until you type your numbers. You can see these now.',
};

function LockedHelp(props: LockedProps) {
  const { preview, go, onTryPin, flash, openPath } = props;
  const { name } = preview.you;
  const note = useTodayNote(preview.note);
  return (
    <Page tint="help" label="Get help" className="help">
      <Title>Need a hand{name ? `, ${name}` : ''}?</Title>
      {note ? (
        <p className="strip" role="note" aria-label="A note for today">
          {note}
        </p>
      ) : null}
      {!note || flash === 'auto-help' || flash === 'private' ? (
        <p className="help-sub">{flash === 'auto-help' || flash === 'private' ? FLASH_WORDS[flash] : 'Choose one of these.'}</p>
      ) : null}
      <CallThem {...props} card />
      <Tiles
        label="Home, Family, You and My day"
        tiles={supportTiles({ home: approved(preview, preview.home.photo), family: approved(preview, preview.contact?.photo), you: approved(preview, preview.you.photo) })}
        onOpen={go}
      />
      {openPath ? <HelpActions onCard={() => openPath('/card')} onNeeds={() => openPath('/needs')} /> : null}
      {onTryPin ? (
        <Big look="plain" className="help-try" onClick={onTryPin}>
          Try my numbers again
        </Big>
      ) : null}
    </Page>
  );
}

function LockedDetail(props: LockedProps & { tint: 'home' | 'family' | 'you' | 'day'; label: string; foot?: ReactNode; note?: string; children: ReactNode }) {
  const { go, tint, label, foot, note, children } = props;
  return (
    <Page tint={tint} label={label} back={{ label: 'Back to help', onClick: () => go('help') }}>
      {children}
      <Foot>
        {foot}
        {note ? <LockNote>{note}</LockNote> : null}
        <CallThem {...props} />
      </Foot>
    </Page>
  );
}

function LockedHome(props: LockedProps) {
  const { photo, cue } = props.preview.home;
  const shown = approved(props.preview, photo);
  return (
    <LockedDetail {...props} tint="home" label="Home" note={shown || cue ? 'The address shows after your numbers.' : 'Home shows after your numbers.'}>
      {shown ? <Photo photo={shown} className="page-photo is-tall" /> : null}
      <Title className={cue ? 'cue' : undefined}>{cue ?? 'Home'}</Title>
      {cue ? <ReadAloudButton text={cue} /> : null}
    </LockedDetail>
  );
}

function LockedFamily(props: LockedProps) {
  const { preview, previewMode } = props;
  const c = preview.contact;
  const photo = approved(preview, c?.photo);
  return (
    <LockedDetail
      {...props}
      tint="family"
      label="Family"
      note={!c ? 'Your family shows after your numbers.' : !c.call ? 'More about your family shows after your numbers.' : undefined}
      foot={
        c?.voice && preview.mediaIds.includes(c.voice.id) ? (
          <AudioButton
            audio={c.voice}
            label={c.name ? `Hear ${c.name}'s message` : 'Hear their message'}
            look="big big-fill"
            transcriptLabel={c.name ? `What ${c.name} says:` : 'What they say:'}
            onPlay={previewMode ? undefined : () => noteUse('voice')}
          />
        ) : null
      }
    >
      {photo ? <Photo photo={photo} kind="person" name={c?.name ?? undefined} className="page-face is-tall" /> : null}
      <Title className="face-name is-tall">{c ? (c.name ?? 'Someone you trust') : 'Family'}</Title>
      {c?.relationship ? <p className="face-rel">{c.relationship}</p> : null}
    </LockedDetail>
  );
}

function LockedYou(props: LockedProps) {
  const { preview } = props;
  const { name, voice } = preview.you;
  const photo = approved(preview, preview.you.photo);
  return (
    <LockedDetail
      {...props}
      tint="you"
      label="You"
      note="The rest shows after your numbers."
      foot={voice && preview.mediaIds.includes(voice.id) ? <AudioButton audio={voice} label="Hear my message" look="big big-fill" /> : null}
    >
      {photo ? <Photo photo={photo} kind="person" name={name ?? undefined} className="page-face is-tall" /> : null}
      <Title className="face-name">{name ? `You're ${name}` : 'You'}</Title>
    </LockedDetail>
  );
}

function LockedDay(props: LockedProps) {
  const cue = props.preview.routineCue;
  return (
    <LockedDetail {...props} tint="day" label="My day" note="The whole day shows after your numbers.">
      <Title>My day</Title>
      {cue ? (
        <>
          <div className="day-cue">
            <p>Today</p>
            <p className="day-cue-words">{cue}</p>
          </div>
          <ReadAloudButton text={cue} />
        </>
      ) : null}
    </LockedDetail>
  );
}

function LockedCall(props: LockedProps) {
  const { preview, go } = props;
  const c = preview.contact;
  if (!c?.call) return <LockedFamily {...props} />;
  const photo = approved(preview, c.photo);
  return (
    <Calling
      photo={photo ? <Photo photo={photo} kind="person" name={c.name ?? undefined} className="page-face" /> : null}
      name={c.name}
      relationship={c.relationship}
      onEnd={() => go('help')}
    />
  );
}
