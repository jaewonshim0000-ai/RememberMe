import { IdCard, LifeBuoy, MessageSquareText, Mic, Plus, UserRound } from 'lucide-react';
import { useNav } from '../../app/nav';
import { AudioField, ListField, PhotoField, TextArea, TextField } from '../../components/fields';
import { Big } from '../../components/Page';
import { Card } from '../../components/ui';
import { ownHelpMessage, showing, tidyApprovals } from '../../lib/shows';
import { useStore } from '../../lib/store';
import type { AppData, Profile, Pronoun } from '../../lib/types';
import { quote } from '../../lib/who';
import { EditPage, HelperPage, Lead, ThingList, useDraft, useWho, type Back } from './common';

const useAboutBack = (): Back => ({ words: `About ${useWho().name}`, path: '/setup/you' });

/** Changes the profile, and stops showing anything that has gone from it. */
const withProfile = (patch: Partial<Profile>) => (d: AppData) => {
  const profile = { ...d.profile, ...patch };
  return { profile, approvals: tidyApprovals({ ...d, profile }) };
};
const lines = (items: string[] | undefined) => (items ?? []).map((i) => i.trim()).filter(Boolean);

export function SetupAbout() {
  const { data } = useStore();
  const { navigate } = useNav();
  const who = useWho();
  const { profile, approvals } = data;
  const needs = profile.needs?.length ?? 0;
  const message = ownHelpMessage(approvals);
  return (
    <HelperPage
      className="is-close"
      title={`About ${who.name}`}
      sub={`In ${who.their} own words, where you can.`}
      back={{ words: `${who.Name}’s pages`, path: '/setup/pages' }}
      tab="pages"
    >
      <ThingList
        things={[
          {
            id: 'name',
            lead: <Lead photo={profile.photo} icon={UserRound} shade="purple" />,
            name: 'Name and photo',
            sub: profile.photo ? profile.preferredName.trim() || 'No name yet' : 'No photo yet',
            warn: !profile.photo || !profile.preferredName.trim(),
            path: '/setup/you/name',
          },
          {
            id: 'intro',
            lead: <Lead icon={MessageSquareText} shade="purple" />,
            name: `${who.Their} introduction`,
            sub: profile.intro.trim() ? quote(profile.intro) : 'Not written yet',
            warn: !profile.intro.trim(),
            path: '/setup/you/intro',
          },
          {
            id: 'voice',
            lead: <Lead icon={Mic} shade="purple" />,
            name: `${who.Their} own message`,
            sub: profile.voice ? 'Recorded' : 'Not recorded yet',
            warn: !profile.voice,
            path: '/setup/you/voice',
          },
          {
            id: 'needs',
            lead: <Lead icon={LifeBuoy} shade="purple" />,
            name: `${who.Their} “I need…” buttons`,
            sub: needs ? `${needs} of ${who.their} own` : 'The usual ones',
            path: '/setup/you/needs',
          },
          {
            id: 'message',
            lead: <Lead icon={IdCard} shade="purple" />,
            name: `${who.Their} help message`,
            sub: message ? quote(message) : 'The usual words',
            path: '/setup/card',
          },
        ]}
      />
      <Big icon={Plus} className="is-last" onClick={() => navigate('/setup/you/story')}>
        {profile.chapters?.length ? 'Add to' : 'Start'} {who.their} life story
      </Big>
    </HelperPage>
  );
}

const PRONOUNS: ReadonlyArray<[Pronoun, string]> = [
  ['she', 'She'],
  ['he', 'He'],
  ['they', 'They'],
];

/** So these pages can say "her day" or "his day". */
export function PronounField({ value, onChange }: { value: Pronoun | undefined; onChange: (pronoun: Pronoun) => void }) {
  return (
    <div className="field">
      <p className="field-label">She, he or they?</p>
      <div className="segmented" role="group" aria-label="She, he or they?">
        {PRONOUNS.map(([id, label]) => (
          <button key={id} type="button" className="segment" aria-pressed={value === id} onClick={() => onChange(id)}>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function SetupName() {
  const { data, save } = useStore();
  const who = useWho();
  const { draft, setDraft, dirty } = useDraft(() => {
    const { preferredName, pronoun, photo, birthday } = data.profile;
    return { preferredName, pronoun, photo, birthday };
  });
  const name = draft.preferredName.trim();
  return (
    <EditPage
      title="Name and photo"
      back={useAboutBack()}
      dirty={dirty}
      missing={name ? null : 'Add a name first.'}
      onSave={() => save(withProfile({ ...draft, preferredName: name, birthday: draft.birthday || undefined }))}
    >
      <TextField
        label={`The name ${who.they} ${who.verb('like', 'likes')} to be called`}
        value={draft.preferredName}
        maxLength={60}
        onChange={(preferredName) => setDraft({ ...draft, preferredName })}
      />
      <PhotoField
        label={`${who.Their} photo`}
        kind="person"
        name={draft.preferredName}
        value={draft.photo}
        defaultAlt={name ? `${name} smiling` : 'My photo'}
        onChange={(photo) => setDraft({ ...draft, photo })}
      />
      <PronounField value={draft.pronoun} onChange={(pronoun) => setDraft({ ...draft, pronoun })} />
      <TextField
        label={`${who.Their} birthday`}
        type="date"
        hint="Today says “Happy birthday” on the day. The year never shows."
        value={draft.birthday ?? ''}
        onChange={(birthday) => setDraft({ ...draft, birthday })}
      />
    </EditPage>
  );
}

export function SetupIntro() {
  const { data, save } = useStore();
  const who = useWho();
  const { draft, setDraft, dirty } = useDraft(() => ({ intro: data.profile.intro, details: data.profile.details }));
  return (
    <EditPage
      title={`${who.Their} introduction`}
      sub={`${who.Name} reads this on the You page.`}
      back={useAboutBack()}
      dirty={dirty}
      onSave={() => save(withProfile({ intro: draft.intro.trim(), details: lines(draft.details) }))}
    >
      <TextArea
        label={`In ${who.their} own words`}
        placeholder="I’m Peggy. I live at home with my cat."
        value={draft.intro}
        onChange={(intro) => setDraft({ ...draft, intro })}
      />
      <ListField
        label={`Things about ${who.them}`}
        itemLabel="Detail"
        addLabel="Add another"
        items={draft.details}
        placeholder="I grew up by the sea."
        onChange={(details) => setDraft({ ...draft, details })}
      />
    </EditPage>
  );
}

export function SetupVoice() {
  const { data, save } = useStore();
  const who = useWho();
  const { draft, setDraft, dirty } = useDraft(() => data.profile.voice);
  return (
    <EditPage
      title={`${who.Their} own message`}
      sub={`Recorded by ${who.name}, for ${who.name}. It plays only when ${who.they} ${who.verb('tap', 'taps')} it.`}
      back={useAboutBack()}
      dirty={dirty}
      onSave={() => save(withProfile({ voice: draft }))}
    >
      <Card>
        <AudioField
          label={`In ${who.their} voice`}
          hint={`“Hello, it’s me${data.profile.preferredName.trim() ? `, ${who.name}` : ''}. You’re safe. Take a slow breath.”`}
          value={draft}
          onChange={setDraft}
          noun="message"
        />
      </Card>
      {showing(data, 'own').on ? <p className="h-note">This plays without {who.their} numbers too. You can change that in Settings.</p> : null}
    </EditPage>
  );
}

export function SetupNeeds() {
  const { data, save } = useStore();
  const who = useWho();
  const { draft, setDraft, dirty } = useDraft(() => data.profile.needs ?? []);
  return (
    <EditPage
      title={`${who.Their} “I need…” buttons`}
      sub={`These come before the usual ones once ${who.they} ${who.verb('open', 'opens')} the app. Tapping one says it out loud.`}
      back={useAboutBack()}
      dirty={dirty}
      onSave={() => save(withProfile({ needs: lines(draft) }))}
    >
      <ListField label={`${who.Their} own buttons`} itemLabel="Button" addLabel="Add a button" items={draft} placeholder="I’d like my glasses" onChange={setDraft} />
    </EditPage>
  );
}
