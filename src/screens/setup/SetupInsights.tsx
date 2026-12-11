import { useState } from 'react';
import { Sparkles, Smile } from 'lucide-react';
import { useNav } from '../../app/nav';
import { HBarChart, LineChart } from '../../components/charts';
import { ConfirmDialog } from '../../components/Modal';
import { Button, Card, Notice } from '../../components/ui';
import { AssistantError, ASSISTANT_ERRORS, CHAT_IN_BUILD, requestSummary } from '../../lib/assistant';
import { emptyWellbeing } from '../../lib/defaults';
import { useStore } from '../../lib/store';
import { helpedMost, helpLabel, ON_THEIR_OWN, summaryPayload, TOOL_LABELS, weekly } from '../../lib/wellbeing';
import { SetupPage } from './common';

const times = (n: number) => `${n} ${n === 1 ? 'time' : 'times'}`;

function shortDate(ms: number): string {
  return new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function when(ms: number): string {
  const d = new Date(ms);
  const day = d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const time = d.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true }).replace(' ', ' ');
  return `${day} · ${time}`;
}

/** Helper setup → What helps: which tools were in use when the person felt better. */
export function SetupInsights() {
  const { data, save, updateWellbeing } = useStore();
  const { navigate } = useNav();
  const w = data.wellbeing;
  const now = Date.now();
  const month = helpedMost(w, now, 30);
  const weeks = weekly(w, now, 8, 3);
  const [confirmClear, setConfirmClear] = useState(false);
  const [summarising, setSummarising] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const series = [
    { name: 'All times', values: weeks.buckets.map((b) => b.total) },
    ...weeks.top.map((t) => ({ name: TOOL_LABELS[t], values: weeks.buckets.map((b) => b.byTool[t] ?? 0) })),
  ];
  const notes = [...w.moodNotes].reverse().slice(0, 20);
  const chatReady = CHAT_IN_BUILD && data.assistant.enabled;

  const summarise = async () => {
    setSummarising(true);
    setSummaryError(null);
    try {
      const text = await requestSummary(data.assistant, summaryPayload(w, Date.now()));
      await updateWellbeing((current) => ({ ...current, summary: { text, at: Date.now() } }));
    } catch (e) {
      setSummaryError(e instanceof AssistantError ? e.message : ASSISTANT_ERRORS.server);
    } finally {
      setSummarising(false);
    }
  };

  const askButton = chatReady ? (
    <button
      type="button"
      className="btn btn-lg btn-block btn-claude"
      onClick={summarise}
      disabled={summarising || (w.wins.length === 0 && w.moodNotes.length === 0)}
    >
      <Sparkles size={24} strokeWidth={2.5} aria-hidden />
      <span>{summarising ? 'Asking Claude…' : w.summary ? 'Ask Claude again' : 'Ask Claude for a summary'}</span>
    </button>
  ) : (
    <Button onClick={() => navigate('/setup/chat')}>Set up Have a chat</Button>
  );

  return (
    <SetupPage title="What helps" sub={'Patterns in app use, from "I feel better now". Not medical findings.'}>
      {w.wins.length === 0 ? (
        <Notice>
          No "I feel better now" taps yet. The button is on Today and on the help screens. Show them where it is,
          and tap it together the next time something helps.
        </Notice>
      ) : (
        <>
          <section className="insight-callout">
            <Smile size={40} strokeWidth={2.5} aria-hidden />
            <p>
              {month.total
                ? `Felt better ${times(month.total)} in the last 30 days.`
                : 'No "I feel better now" taps in the last 30 days.'}
            </p>
          </section>

          {month.total ? (
            <Card>
              <h2 className="card-title">What helped most · last 30 days</h2>
              <HBarChart
                label="Times each tool was in use when they felt better, last 30 days"
                unit={times}
                data={month.counts.map((c) => ({ label: helpLabel(c.key), value: c.count, muted: c.key === ON_THEIR_OWN }))}
              />
              <p className="muted small">"On their own" means nothing in the app was used in the 30 minutes before.</p>
            </Card>
          ) : null}

          <Card>
            <h2 className="card-title">Week by week · last 8 weeks</h2>
            <LineChart
              label="Times they felt better per week, last 8 weeks"
              tableCaption="Times they felt better per week"
              xLabels={weeks.buckets.map((b) => shortDate(b.start))}
              series={series}
            />
          </Card>
        </>
      )}

      {CHAT_IN_BUILD ? (
        <>
          <Card>
            <h2 className="card-title">Mood notes from chats</h2>
            {notes.length ? (
              <ul className="mood-notes">
                {notes.map((n) => (
                  <li key={n.id} className={`mood-note${n.checkIn ? ' is-check-in' : ''}`}>
                    <p className="mood-note-when">
                      {when(n.at)}
                      {n.checkIn ? <span className="mood-note-flag">Worth checking in</span> : null}
                    </p>
                    <p>{n.note}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">
                {chatReady
                  ? 'After each chat, Claude writes a short note about how they seemed. None yet.'
                  : 'Turn on Have a chat to get a short mood note after each chat.'}
              </p>
            )}
          </Card>

          {w.summary ? (
            <Card>
              <h2 className="card-title">Summary from Claude</h2>
              <p className="insight-summary">{w.summary.text}</p>
              <p className="muted small">Written {when(w.summary.at)}. Patterns only, not medical advice.</p>
              {summaryError ? <Notice tone="warn">{summaryError}</Notice> : null}
              {askButton}
            </Card>
          ) : (
            <>
              <p className="muted small">
                Claude can look over the last 8 weeks (the times, the tools used and the mood notes, nothing else) and point out
                patterns, such as a time of day that is often harder.
              </p>
              {summaryError ? <Notice tone="warn">{summaryError}</Notice> : null}
              {askButton}
            </>
          )}
        </>
      ) : null}

      {w.wins.length || w.uses.length || w.moodNotes.length ? (
        <Button variant="quiet" size="md" onClick={() => setConfirmClear(true)}>
          Clear this history
        </Button>
      ) : null}
      {confirmClear ? (
        <ConfirmDialog
          title="Clear this history?"
          confirmLabel="Clear history"
          danger
          onCancel={() => setConfirmClear(false)}
          body={<p>This removes every "I feel better now" tap, the record of tools used, mood notes and the summary. It can't be undone.</p>}
          onConfirm={async () => {
            await save({ wellbeing: emptyWellbeing() });
            setConfirmClear(false);
          }}
        />
      ) : null}
    </SetupPage>
  );
}
