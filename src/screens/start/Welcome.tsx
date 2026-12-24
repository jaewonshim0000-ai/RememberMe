import { useState } from 'react';
import { Heart } from 'lucide-react';
import { useNav } from '../../app/nav';
import { Big, Page, Title } from '../../components/Page';
import { RestoreDialog } from '../../components/RestoreDialog';
import { Notice } from '../../components/ui';
import { CHAT_IN_BUILD } from '../../lib/assistant';
import { useStore } from '../../lib/store';

/** The first screen on a new install, and after Erase everything. */
export function Welcome() {
  const { startSample } = useStore();
  const { navigate, restart } = useNav();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);
  const base = import.meta.env.BASE_URL ?? '/';

  const sample = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await startSample();
      restart();
    } catch {
      setProblem('The sample family couldn’t be loaded. Please try again.');
      setBusy(false);
    }
  };

  return (
    <Page tint="helper" label="Welcome" className="is-warm welcome">
      <div className="h-middle">
        {/* The made-up sample family, bundled with the app. */}
        <div className="h-faces" aria-hidden>
          {['sam', 'peggy', 'maya'].map((who) => (
            <img key={who} src={`${base}demo/${who}.svg`} alt="" />
          ))}
        </div>
        <Title>RememberMe</Title>
        <p className="h-sub">If the phone won’t unlock, there’s still a way to get your bearings and reach someone you trust.</p>
      </div>
      {problem ? <Notice tone="warn">{problem}</Notice> : null}
      <div className="h-end">
        <Big icon={Heart} onClick={() => navigate('/start')}>
          Set up for someone
        </Big>
        <Big look="line" onClick={() => void sample()} disabled={busy}>
          {busy ? 'Loading the sample family…' : 'Look around first'}
        </Big>
        <button type="button" className="h-link is-grey is-plain" onClick={() => setRestoring(true)}>
          Bring back a backup
        </button>
        <p className="h-note">Everything stays on this phone{CHAT_IN_BUILD ? ', unless you turn on Chat' : ''}.</p>
      </div>
      {restoring ? <RestoreDialog confirmReplace={false} onClose={() => setRestoring(false)} onRestored={() => restart()} /> : null}
    </Page>
  );
}
