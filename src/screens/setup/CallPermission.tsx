import { useEffect, useState } from 'react';
import { Phone } from 'lucide-react';
import { Button, Notice } from '../../components/ui';
import { allowOneTapCalls, oneTapCalls } from '../../lib/calls';

/**
 * Android only: warns that Call buttons can't work from the lock screen until
 * calls are allowed, and asks for that. Shows nothing in a browser, or once
 * allowed unless `always`.
 */
export function CallPermission({ always = false }: { always?: boolean }) {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [refused, setRefused] = useState(false);

  // Checked again on the way back from the phone's settings.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible') void oneTapCalls().then(setAllowed);
    };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, []);

  if (allowed === null) return null;
  if (allowed) return always ? <p>Call buttons ring straight away, even from the phone’s lock screen.</p> : null;
  return (
    <>
      <Notice tone="warn" icon={Phone}>
        Call buttons don’t work from this phone’s lock screen yet, and open the number pad everywhere else. Allow calls, and one tap rings
        the person straight away.
      </Notice>
      {refused ? <p>If Android doesn’t ask, allow Phone for RememberMe in the phone’s settings.</p> : null}
      <Button
        icon={Phone}
        onClick={() =>
          void allowOneTapCalls().then((ok) => {
            setAllowed(ok);
            setRefused(!ok);
          })
        }
      >
        Allow one-tap calls
      </Button>
    </>
  );
}
