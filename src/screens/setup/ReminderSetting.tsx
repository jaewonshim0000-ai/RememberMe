import { useEffect, useState } from 'react';
import { Bell } from 'lucide-react';
import { Switch } from '../../components/Switch';
import { Button, Card, Notice } from '../../components/ui';
import { openExactSettings, reminderStatus, type ReminderStatus } from '../../lib/reminders';
import { useStore } from '../../lib/store';
import type { Prefs } from '../../lib/types';

/** Android only: a notification when something in the plan starts. Off until a Helper turns it on. */
export function ReminderSetting() {
  const { data, save } = useStore();
  const { reminders, reminderWords } = data.prefs;
  const [status, setStatus] = useState<ReminderStatus | null>(null);

  // Checked again on the way back from Android's own settings pages.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible') void reminderStatus().then(setStatus);
    };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, [reminders]);

  const set = (patch: Partial<Prefs>) => void save((d) => ({ prefs: { ...d.prefs, ...patch } })).catch(() => undefined);

  return (
    <Card>
      <h2 className="card-title">
        <Bell size={24} strokeWidth={2.5} aria-hidden /> Reminders
      </h2>
      <Switch
        label="Remind them when something starts"
        description={
          reminders
            ? 'The phone makes its usual notification sound at each time in the plan. Anything already ticked off is skipped.'
            : "If this won't stay on, allow notifications for RememberMe in the phone's settings."
        }
        checked={!!reminders}
        onChange={(on) => set({ reminders: on })}
      />
      {reminders ? (
        <Switch
          label="Say what it is"
          description={
            reminderWords
              ? 'Reminders use the words in the plan, such as “Lunch”. Anyone who can see the phone can read them, even when it’s locked.'
              : 'Off: reminders only say “Something is starting now”.'
          }
          checked={!!reminderWords}
          onChange={(on) => set({ reminderWords: on })}
        />
      ) : null}
      {reminders && status && !status.exact ? (
        <>
          <Notice tone="warn">Android may hold reminders back for up to an hour. To get them on time, allow alarms and reminders for RememberMe.</Notice>
          <Button size="md" onClick={() => void openExactSettings()}>
            Allow on-time reminders
          </Button>
        </>
      ) : null}
    </Card>
  );
}
