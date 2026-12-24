import { LifeBuoy } from 'lucide-react';
import { useNav } from '../app/nav';
import { Big, Page, Title } from '../components/Page';
import { Photo } from '../components/Photo';
import { PinPad, type PinResult } from '../components/PinPad';
import { PIN_LENGTH } from '../lib/session';
import { useStore } from '../lib/store';

const WRONG = 'Those numbers were not right. Try again, or tap I need help.';

/**
 * RememberMe's own lock screen. Digits are checked against a hash and never
 * stored. The greeting uses only the name and photo approved for before unlock.
 */
export function LockScreen() {
  const { submitPin, navigate } = useNav();
  const { preview } = useStore();
  const name = preview.you.name;
  const photo = preview.you.photo && preview.mediaIds.includes(preview.you.photo.id) ? preview.you.photo : null;

  const check = async (entry: string): Promise<PinResult | void> => {
    const outcome = await submitPin(entry);
    if (outcome === 'invalid') return { message: WRONG, shake: true };
  };

  return (
    <Page tint="cream" className="lock">
      <header className="hello">
        {photo ? <Photo photo={photo} kind="person" name={name ?? undefined} /> : null}
        <div>
          <Title>{name ? `Hello, ${name}` : 'Hello'}</Title>
          <p>Type your {PIN_LENGTH} numbers</p>
        </div>
      </header>
      <PinPad length={PIN_LENGTH} onSubmit={check} />
      <Big look="stop" icon={LifeBuoy} onClick={() => navigate('/help')}>
        I need help
      </Big>
    </Page>
  );
}
