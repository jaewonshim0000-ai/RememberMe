import { useState } from 'react';
import { Heart } from 'lucide-react';
import { useNav } from '../../app/nav';
import { Big, Page, Title } from '../../components/Page';
import { RestoreDialog } from '../../components/RestoreDialog';
import { CHAT_IN_BUILD } from '../../lib/assistant';

/** The first screen on a new install, and after Erase everything. */
export function Welcome() {
  const { navigate, restart } = useNav();
  const [restoring, setRestoring] = useState(false);
  const base = import.meta.env.BASE_URL ?? '/';

  return (
    <Page tint="helper" label="Welcome" className="is-warm welcome">
      <div className="h-middle">
        <div className="h-faces" aria-hidden>
          {['sam', 'peggy', 'maya'].map((who) => (
            <img key={who} src={`${base}pictures/${who}.svg`} alt="" />
          ))}
        </div>
        <Title>RememberMe</Title>
        <p className="h-sub">If the phone won’t unlock, there’s still a way to get your bearings and reach someone you trust.</p>
      </div>
      <div className="h-end">
        <Big icon={Heart} onClick={() => navigate('/start')}>
          Set up for someone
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
