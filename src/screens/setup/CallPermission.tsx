import { useEffect, useState } from 'react';
import { Switch } from '../../components/Switch';
import { Notice } from '../../components/ui';
import { allowOneTapCalls, oneTapCalls } from '../../lib/calls';

/**
 * Android only: Call buttons can't work from the lock screen until calls are
 * allowed. `allowed` is null in a browser and on an iPhone, and until the
 * phone has said.
 */
export function useOneTapCalls() {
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

  const ask = () =>
    void allowOneTapCalls().then((ok) => {
      setAllowed(ok);
      setRefused(!ok);
    });
  return { allowed, refused, ask };
}

/** `whom` is who a Call button rings, e.g. "Maya". */
export function OneTapCallSwitch({ whom }: { whom: string | null }) {
  const { allowed, refused, ask } = useOneTapCalls();
  const [turningOff, setTurningOff] = useState(false);
  if (allowed === null) return null;
  return (
    <section className="card is-switches">
      <Switch
        label="Call in one tap"
        description={
          allowed
            ? `Tapping Call ${whom ?? 'someone'} rings them straight away, even from the lock screen`
            : 'Off: calls open the number pad, and don’t work from the phone’s lock screen'
        }
        checked={allowed}
        // Only Android can take a permission away.
        onChange={(on) => (on ? ask() : setTurningOff(true))}
      />
      {allowed && turningOff ? <Notice>To turn this off, take away the Phone permission for RememberMe in the phone’s settings.</Notice> : null}
      {!allowed && refused ? <Notice tone="warn">If Android doesn’t ask, allow Phone for RememberMe in the phone’s settings.</Notice> : null}
    </section>
  );
}
