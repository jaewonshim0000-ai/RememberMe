import { useState } from 'react';
import { PlugZap, ShieldCheck } from 'lucide-react';
import { TextField } from '../../components/fields';
import { Switch } from '../../components/Switch';
import { Button, Card, Notice } from '../../components/ui';
import { ASSISTANT_ERRORS, checkConnection } from '../../lib/assistant';
import { useStore } from '../../lib/store';
import type { AssistantSettings } from '../../lib/types';
import { SetupPage, useDraft } from './common';

type TestState = { status: 'idle' | 'testing' } | { status: 'ok' } | { status: 'error'; message: string };

/** Helper setup → Have a chat. Off by default, because it sends conversations off the phone. */
export function SetupChat() {
  const { data, save } = useStore();
  const { draft, setDraft, dirty, markSaved } = useDraft<AssistantSettings>(() => data.assistant);
  const [test, setTest] = useState<TestState>({ status: 'idle' });
  const set = (patch: Partial<AssistantSettings>) => {
    setDraft({ ...draft, ...patch });
    setTest({ status: 'idle' });
  };
  const name = data.profile.preferredName.trim() || 'them';

  const runTest = async () => {
    setTest({ status: 'testing' });
    const result = await checkConnection(draft);
    setTest(result === 'ok' ? { status: 'ok' } : { status: 'error', message: ASSISTANT_ERRORS[result] });
  };

  return (
    <SetupPage
      title="Have a chat"
      sub="A voice companion that talks with them for company and reassurance, using Claude (an AI made by Anthropic)."
      dirty={dirty}
      onSave={async () => {
        const next = { ...draft, serverUrl: draft.serverUrl.trim(), accessCode: draft.accessCode.trim() };
        await save({ assistant: next });
        markSaved(next);
      }}
    >
      <Card>
        <Switch
          checked={draft.enabled}
          onChange={(enabled) => set({ enabled })}
          label="Turn on Have a chat"
          description="Adds Have a chat to Today. What they say, and what Claude replies, is sent to your server and to Anthropic to write each reply. Conversations aren't kept: after each chat only a short mood note stays on this phone, for you."
        />
        <Switch
          checked={draft.shareAbout}
          onChange={(shareAbout) => set({ shareAbout })}
          disabled={!draft.enabled}
          label={`Tell Claude about ${name}`}
          description="Shares their name and introduction, family first names and relationships, the home's name and landmark cue, today's plan and note, and song and memory titles, so replies can be personal. Phone numbers, addresses, PINs, photos and recordings are never sent."
        />
      </Card>

      <Card>
        <h2 className="card-title">Your server</h2>
        <p className="muted">
          The Claude API key stays on your own server (run it with <code>npm run server</code>), never on this phone.
        </p>
        <TextField
          label="Server address"
          value={draft.serverUrl}
          onChange={(serverUrl) => set({ serverUrl })}
          placeholder="https://chat.example.com"
          hint="Leave blank when the app and the server run on the same computer (npm run dev). On a phone or the Android app, enter the server's full address."
          maxLength={300}
        />
        <TextField
          label="Access code"
          type="password"
          value={draft.accessCode}
          onChange={(accessCode) => set({ accessCode })}
          hint="The ACCESS_CODE from the server's .env file. Leave blank only if the server has none."
          maxLength={200}
        />
        <Button icon={PlugZap} onClick={runTest} disabled={test.status === 'testing'}>
          {test.status === 'testing' ? 'Testing…' : 'Test connection'}
        </Button>
        <div role="status">
          {test.status === 'ok' ? (
            <Notice tone="ok" icon={ShieldCheck}>
              Connected. The server is ready.
            </Notice>
          ) : null}
          {test.status === 'error' ? <Notice tone="warn">{test.message}</Notice> : null}
        </div>
      </Card>

      <Notice>
        Claude can make mistakes and is not a doctor. It's there for company, not care: it suggests calling family when
        something sounds wrong, but it can't call anyone itself.
      </Notice>
    </SetupPage>
  );
}
