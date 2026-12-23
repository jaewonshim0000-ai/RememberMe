import { useId, useState } from 'react';
import { Eye, Heart, RotateCcw } from 'lucide-react';
import { useNav } from '../../app/nav';
import { RestoreDialog } from '../../components/RestoreDialog';
import { CHAT_IN_BUILD } from '../../lib/assistant';
import { Button, Heading, Notice, Screen } from '../../components/ui';
import { useStore } from '../../lib/store';

/** The first screen on a new install, and after Erase everything. */
export function Welcome() {
  const { startSample } = useStore();
  const { navigate, restart } = useNav();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);
  const ids = useId();
  const base = import.meta.env.BASE_URL ?? '/';

  const sample = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await startSample();
      restart();
    } catch {
      setProblem("The sample family couldn't be loaded. Please try again.");
      setBusy(false);
    }
  };

  return (
    <Screen label="Welcome" className="welcome">
      {/* The made-up sample family, bundled with the app. */}
      <div className="welcome-art" aria-hidden>
        <img className="welcome-face welcome-face-left" src={`${base}demo/sam.svg`} alt="" />
        <img className="welcome-face welcome-face-middle" src={`${base}demo/peggy.svg`} alt="" />
        <img className="welcome-face welcome-face-right" src={`${base}demo/maya.svg`} alt="" />
      </div>
      <Heading sub="Set up together with someone you trust. Even if the phone can't be unlocked, there's always a way to get your bearings and reach someone.">
        RememberMe
      </Heading>
      {problem ? <Notice tone="warn">{problem}</Notice> : null}
      <div className="welcome-actions">
        <button
          type="button"
          className="welcome-choice is-main"
          aria-labelledby={`${ids}-setup`}
          aria-describedby={`${ids}-setup-sub`}
          onClick={() => navigate('/start')}
        >
          <Heart size={30} strokeWidth={2.5} aria-hidden />
          <span className="welcome-choice-text">
            <span id={`${ids}-setup`} className="welcome-choice-main">
              Set up for someone
            </span>
            <span id={`${ids}-setup-sub`} className="welcome-choice-sub">
              Six short steps, saved as you go
            </span>
          </span>
        </button>
        <button
          type="button"
          className="welcome-choice"
          aria-labelledby={`${ids}-sample`}
          aria-describedby={`${ids}-sample-sub`}
          onClick={sample}
          disabled={busy}
        >
          <Eye size={30} strokeWidth={2.5} aria-hidden />
          <span className="welcome-choice-text">
            <span id={`${ids}-sample`} className="welcome-choice-main">
              {busy ? 'Loading the sample family…' : 'Look around first'}
            </span>
            <span id={`${ids}-sample-sub`} className="welcome-choice-sub">
              With Peggy, a made-up sample family
            </span>
          </span>
        </button>
        <Button variant="quiet" size="md" icon={RotateCcw} className="welcome-restore" onClick={() => setRestoring(true)}>
          Restore from a backup
        </Button>
        <p className="welcome-note">
          Everything stays on this phone. Nothing is uploaded{CHAT_IN_BUILD ? ' unless you turn on Have a chat' : ''}.
        </p>
      </div>
      {restoring ? <RestoreDialog confirmReplace={false} onClose={() => setRestoring(false)} onRestored={() => restart()} /> : null}
    </Screen>
  );
}
