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
        <p className="h-sub">A calm phone companion for someone living with dementia.</p>
        <ol className="h-start">
          <li>
            <b>You set it up</b>
            <span>A name, a photo and someone to call.</span>
          </li>
          <li>
            <b>They tap big, simple buttons</b>
            <span>For their day, family, memories and music.</span>
          </li>
          <li>
            <b>Help is always one tap away</b>
            <span>Even if they forget their numbers.</span>
          </li>
        </ol>
      </div>
      <div className="h-end">
        <Big icon={Heart} onClick={() => navigate('/start')}>
          Set up for someone
        </Big>
        <button type="button" className="h-link is-grey is-plain" onClick={() => setRestoring(true)}>
          Bring back a backup
        </button>
        <p className="h-note">What you add stays on this phone{CHAT_IN_BUILD ? ', unless you turn on Chat' : ''}.</p>
      </div>
      {restoring ? <RestoreDialog confirmReplace={false} onClose={() => setRestoring(false)} onRestored={() => restart()} /> : null}
    </Page>
  );
}
