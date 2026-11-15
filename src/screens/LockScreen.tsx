import { LifeBuoy } from 'lucide-react';
import { useNav } from '../app/nav';
import { Photo } from '../components/Photo';
import { PinPad, type PinResult } from '../components/PinPad';
import { SAMPLE_PIN } from '../lib/seed';
import { PIN_LENGTH } from '../lib/session';
import { useStore } from '../lib/store';

const WRONG = "That PIN didn't match. Try again, or tap I need help.";

/**
 * RememberMe's own lock screen. Digits are checked against a hash and never
 * stored. The greeting uses only the name and photo approved for before unlock.
 */
export function LockScreen() {
  const { submitPin, navigate } = useNav();
  const { data, preview } = useStore();
  const name = preview.you.name;
  const photo = preview.you.photo && preview.mediaIds.includes(preview.you.photo.id) ? preview.you.photo : null;

  const check = async (entry: string): Promise<PinResult | void> => {
    const outcome = await submitPin(entry);
    if (outcome === 'invalid') return { message: WRONG, shake: true };
  };

  return (
    <div className="screen lock">
      <main className="screen-scroll">
        <div className="lock-body">
          <div className="lock-hello">
            {photo ? <Photo photo={photo} kind="person" name={name ?? undefined} className="photo-lock" /> : null}
            <h1 className="lock-title" tabIndex={-1} data-screen-heading>
              {name ? `Hello, ${name}` : 'Hello'}
            </h1>
            <p className="lock-sub">Type your {PIN_LENGTH} numbers</p>
          </div>

          <PinPad length={PIN_LENGTH} onSubmit={check} />

          {data.setup.mode === 'sample' ? (
            <button type="button" className="lock-demo-pin" onClick={() => void submitPin(SAMPLE_PIN)}>
              Sample family · PIN {SAMPLE_PIN}
            </button>
          ) : null}

          <button type="button" className="btn btn-help btn-xl btn-block lock-help" onClick={() => navigate('/help')}>
            <LifeBuoy size={32} strokeWidth={2.5} aria-hidden />
            <span>I need help</span>
          </button>
        </div>
      </main>
    </div>
  );
}
