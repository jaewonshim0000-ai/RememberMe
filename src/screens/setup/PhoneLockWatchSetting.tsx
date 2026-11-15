import { useCallback, useEffect, useState } from 'react';
import { Switch } from '../../components/Switch';
import { Button, Notice } from '../../components/ui';
import {
  openFullScreenSettings,
  phoneLockWatch,
  startPhoneLockWatch,
  stopPhoneLockWatch,
  type PhoneLockWatch,
} from '../../lib/lockHelp';

/**
 * Android only: help after wrong PINs on the phone's own lock screen.
 * Android holds this setting, so the switch shows what the phone reports, and
 * checks again whenever RememberMe comes back to the front (e.g. from Android's
 * "Activate device admin app?" screen).
 */
export function PhoneLockWatchSetting() {
  const [status, setStatus] = useState<PhoneLockWatch | null>(null);

  const refresh = useCallback(() => {
    void phoneLockWatch().then(setStatus);
  }, []);

  useEffect(() => {
    refresh();
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', refresh);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', refresh);
    };
  }, [refresh]);

  if (!status) return null;

  const toggle = async (on: boolean) => {
    if (on) await startPhoneLockWatch();
    else await stopPhoneLockWatch();
    refresh();
  };

  return (
    <>
      <Switch
        label="Open help after wrong phone PINs"
        description={
          status.active
            ? 'After 4 wrong tries in a row on the phone’s own lock screen, help opens over it. It shows only what is chosen in Before unlock. RememberMe never sees what was typed.'
            : 'Turning this on opens an Android screen: choose Activate. RememberMe will only be told when an unlock try is wrong or right.'
        }
        checked={status.active}
        onChange={(on) => void toggle(on)}
      />
      {status.active && !status.notifications ? (
        <Notice tone="warn">Help can’t open until notifications are allowed for RememberMe in the phone’s settings.</Notice>
      ) : null}
      {status.active && status.notifications && !status.fullScreen ? (
        <>
          <Notice tone="warn">
            This phone needs one more permission to open help by itself: full-screen notifications for RememberMe.
          </Notice>
          <Button size="md" onClick={() => void openFullScreenSettings()}>
            Allow full-screen help
          </Button>
        </>
      ) : null}
    </>
  );
}
