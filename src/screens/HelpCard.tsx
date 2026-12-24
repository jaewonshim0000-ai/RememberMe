import { useNav } from '../app/nav';
import { HelpCardView, helpCardText } from '../components/HelpCardView';
import { CloseButton, Foot, Page } from '../components/Page';
import { CallButton } from '../components/PhoneCall';
import { ReadAloudButton } from '../components/Sound';
import { useStore } from '../lib/store';

/**
 * A full page to show someone nearby. It is built from the locked preview
 * whether or not the app is unlocked, so a stranger always sees just what the
 * helper chose to share.
 */
export function HelpCard() {
  const { preview } = useStore();
  const { navigate } = useNav();
  const card = preview.helpCard;
  const contact = card.contact;

  return (
    <Page tint="message" label="A message to show someone">
      <CloseButton onClick={() => navigate('/help')} />
      <HelpCardView card={card} asHeading />
      <Foot>
        {contact?.call ? <CallButton call={contact.call} name={contact.name} /> : null}
        <ReadAloudButton text={helpCardText(card)} label="Read it aloud" look="big big-plain" />
      </Foot>
    </Page>
  );
}
