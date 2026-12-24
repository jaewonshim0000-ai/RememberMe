import { useEffect, useState } from 'react';
import { Switch } from '../../components/Switch';
import { Button, Card, Notice } from '../../components/ui';
import { GENERIC_REMINDER, openExactSettings, reminderStatus, type ReminderStatus } from '../../lib/reminders';
import { useStore } from '../../lib/store';
import type { AppData, Prefs } from '../../lib/types';
import { useWho } from './common';

/** A notification when something in the day starts. Off until a Helper turns it on. */
export function ReminderSetting({ run }: { run: (change: (d: AppData) => Partial<AppData>) => Promise<boolean> }) {
  const { data } = useStore();
  const who = useWho();
  const { reminders, reminderWords } = data.prefs;
  const [status, setStatus] = useState<ReminderStatus | null>(null);
  const [tried, setTried] = useState(false);
  const example = data.schedule.items.find((i) => i.label.trim())?.label.trim() ?? 'Lunch';

  // Checked again on the way back from Android's own settings pages.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible') void reminderStatus().then(setStatus);
    };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, [reminders]);

  const set = (patch: Partial<Prefs>) => void run((d) => ({ prefs: { ...d.prefs, ...patch } }));

  return (
    <Card className="is-switches">
      <Switch
        label={`Remind ${who.name}`}
        description={`When something in ${who.their} day starts`}
        checked={!!reminders}
        onChange={(on) => {
          setTried(on);
          set({ reminders: on });
        }}
      />
      <Switch
        label="Say what it is"
        description={reminderWords || !reminders ? `“${example}” shows on the locked phone` : `Off: it only says “${GENERIC_REMINDER}”`}
        checked={!!reminderWords}
        disabled={!reminders}
        onChange={(on) => set({ reminderWords: on })}
      />
      {tried && !reminders ? <Notice tone="warn">If this won’t stay on, allow notifications for RememberMe in the phone’s settings.</Notice> : null}
      {reminders && status && !status.exact ? (
        <>
          <Notice tone="warn">Android may hold reminders back for up to an hour. To get them on time, allow alarms and reminders for RememberMe.</Notice>
          <Button onClick={() => void openExactSettings()}>Allow on-time reminders</Button>
        </>
      ) : null}
    </Card>
  );
}
