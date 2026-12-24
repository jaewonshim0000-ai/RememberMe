import { HelpCardView } from '../../components/HelpCardView';
import { TextArea } from '../../components/fields';
import { Card } from '../../components/ui';
import { DEFAULT_HELP_MESSAGE, buildLockedPreview } from '../../lib/preview';
import { useStore } from '../../lib/store';
import { EditPage, SectionTitle, useDraft, useWho } from './common';

/** The words the person can show someone nearby. What else is on it is chosen with everything that shows without their numbers. */
export function SetupCard() {
  const { data, save } = useStore();
  const who = useWho();
  const { draft, setDraft, dirty } = useDraft(() => data.approvals.helpCard.message);
  const card = buildLockedPreview({ ...data, approvals: { ...data.approvals, helpCard: { ...data.approvals.helpCard, message: draft } } }).helpCard;
  return (
    <EditPage
      title={`${who.Their} help message`}
      sub={`For ${who.name} to show someone nearby when ${who.they} ${who.verb('are', 'is')} lost or stuck. It works without ${who.their} numbers.`}
      back={{ words: `About ${who.name}`, path: '/setup/you' }}
      dirty={dirty}
      onSave={() => save((d) => ({ approvals: { ...d.approvals, helpCard: { ...d.approvals.helpCard, message: draft.trim() } } }))}
    >
      <TextArea label="The words" hint={`Leave this empty to use: “${DEFAULT_HELP_MESSAGE}”`} value={draft} onChange={setDraft} maxLength={200} />
      <SectionTitle>How it looks</SectionTitle>
      <Card className="message-preview">
        <HelpCardView card={card} />
      </Card>
      <p className="h-note">In Settings, under “Without {who.their} numbers”, choose if it also shows {who.their} name, who to call and {who.their} address.</p>
    </EditPage>
  );
}
