import { useState } from 'react';
import { PlugZap, ShieldCheck } from 'lucide-react';
import { TextField } from '../../components/fields';
import { Switch } from '../../components/Switch';
import { Button, Card, Notice } from '../../components/ui';
import { ASSISTANT_ERRORS, checkConnection } from '../../lib/assistant';
import { isNative } from '../../lib/native';
import { useStore } from '../../lib/store';
import type { AssistantSettings } from '../../lib/types';
import { HelperPage, More, SavesItself, useDraft, useSaver, useWho } from './common';

type TestState = { status: 'idle' | 'testing' } | { status: 'ok' } | { status: 'error'; message: string };

/** Off by default, because it sends conversations off the phone. */
export function SetupChat() {
  const { data } = useStore();
  const { problem, run } = useSaver();
  const who = useWho();
  const { enabled, shareAbout, serverUrl, accessCode } = data.assistant;
  const { draft, setDraft } = useDraft(() => ({ serverUrl, accessCode }));
  const [test, setTest] = useState<TestState>({ status: 'idle' });
  const set = (patch: Partial<AssistantSettings>) => run((d) => ({ assistant: { ...d.assistant, ...patch } }));
  const edit = (patch: Partial<typeof draft>) => {
    setDraft({ ...draft, ...patch });
    setTest({ status: 'idle' });
  };

  const saveAndTest = async () => {
    setTest({ status: 'testing' });
    const server = { serverUrl: draft.serverUrl.trim(), accessCode: draft.accessCode.trim() };
    if (!(await set(server))) return setTest({ status: 'idle' });
    const result = await checkConnection({ ...data.assistant, ...server });
    setTest(result === 'ok' ? { status: 'ok' } : { status: 'error', message: ASSISTANT_ERRORS[result] });
  };

  return (
    <HelperPage
      title="Chat with Claude"
      sub={`A friendly voice for ${who.name} to talk with. It’s company, not care.`}
      back={{ words: `${who.Name}’s pages`, path: '/setup/pages' }}
      tab="pages"
      problem={problem}
    >
      <Card className="is-switches">
        <Switch label={`Let ${who.name} chat`} checked={enabled} onChange={(on) => void set({ enabled: on })} />
        <Switch
          label={`Tell Claude about ${who.them}`}
          description="First names, today’s plan and page titles"
          checked={shareAbout}
          disabled={!enabled}
          onChange={(on) => void set({ shareAbout: on })}
        />
      </Card>

      <Card>
        <h2 className="is-small">What leaves this phone</h2>
        <p className="h-sub">What’s said in a chat goes to your server and to Anthropic, who make Claude.</p>
        {enabled && shareAbout ? (
          <p className="h-sub">
            So do {who.their} name and introduction, who’s in the family, {who.their} door clue, today’s plan and note, and the names of songs and photos.
          </p>
        ) : null}
        <h2 className="is-small">Never sent</h2>
        <p className="h-sub">Phone numbers, {who.their} address, PINs, photos or recordings.</p>
      </Card>

      <More title="Your server" open={isNative() && !serverUrl.trim()}>
        <p className="h-note">
          Chat needs a small server of your own, started with <code>npm run server</code>. It holds the key to Claude, so the key is never on this phone.
        </p>
        <TextField
          label="Server address"
          value={draft.serverUrl}
          onChange={(v) => edit({ serverUrl: v })}
          placeholder="https://chat.example.com"
          hint="Leave this empty only if the app and the server are on the same computer."
          maxLength={300}
        />
        <TextField
          label="Access code"
          type="password"
          value={draft.accessCode}
          onChange={(v) => edit({ accessCode: v })}
          hint="The ACCESS_CODE from the server’s .env file, if it has one."
          maxLength={200}
        />
        <Button icon={PlugZap} onClick={() => void saveAndTest()} disabled={test.status === 'testing'}>
          {test.status === 'testing' ? 'Testing…' : 'Save and test'}
        </Button>
        <div role="status">
          {test.status === 'ok' ? (
            <Notice tone="ok" icon={ShieldCheck}>
              Connected. The server is ready.
            </Notice>
          ) : null}
          {test.status === 'error' ? <Notice tone="warn">{test.message}</Notice> : null}
        </div>
      </More>

      <p className="h-note">
        Claude can make mistakes and isn’t a doctor. It suggests calling family when something sounds wrong, but it can’t call anyone. Chats aren’t kept: only a
        short note on how {who.they} seemed stays on this phone, in What helps.
      </p>
      <SavesItself />
    </HelperPage>
  );
}
