import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { useNav } from '../../app/nav';
import { HBarChart, WeekChart } from '../../components/charts';
import { ConfirmDialog } from '../../components/Modal';
import { Button, Card, Notice } from '../../components/ui';
import { AssistantError, ASSISTANT_ERRORS, CHAT_IN_BUILD, chatOn, requestSummary } from '../../lib/assistant';
import { emptyWellbeing } from '../../lib/defaults';
import { formatClock, LOCALE } from '../../lib/schedule';
import { useStore } from '../../lib/store';
import type { ToolId } from '../../lib/types';
import {
  byPartOfDay,
  helpedBefore,
  helpedMost,
  mostTapsCome,
  ON_THEIR_OWN,
  summaryPayload,
  TOOL_LABELS,
  weekly,
  type HelpKey,
} from '../../lib/wellbeing';
import { sentence } from '../../lib/who';
import { HelperPage, More, useSaver, useWho } from './common';

const times = (n: number) => `${n} ${n === 1 ? 'time' : 'times'}`;

/** Shorter names where the page is about what someone did, not where they went. */
const USED: Partial<Record<ToolId, string>> = { voice: 'Messages', family: 'Family photos', chat: 'Chatting' };
/** What to put in the day, for the tools that can be planned, with the words that read well after "Add". */
const PLANS: Partial<Record<ToolId, { add: string; label: string }>> = {
  music: { add: 'music', label: 'Listen to music' },
  memories: { add: 'memories', label: 'Look at photos' },
  voice: { add: 'messages', label: 'Listen to family messages' },
  family: { add: 'family photos', label: 'Look at family photos' },
  call: { add: 'a call', label: 'Call family' },
  game: { add: 'Photo match', label: 'Play Photo match' },
  sayings: { add: 'old sayings', label: 'Finish old sayings' },
  breathe: { add: 'a breathing break', label: 'Breathe slowly together' },
};

const used = (key: HelpKey) => (key === ON_THEIR_OWN ? 'Nothing in the app' : (USED[key] ?? TOOL_LABELS[key]));

function when(ms: number): string {
  const d = new Date(ms);
  return `${d.toLocaleDateString(LOCALE, { weekday: 'short', day: 'numeric', month: 'short' })} · ${formatClock(d)}`;
}

/** What had just been used when the person felt better. */
export function SetupInsights() {
  const { data, save, updateWellbeing } = useStore();
  const { navigate } = useNav();
  const { problem, setProblem } = useSaver();
  const who = useWho();
  const w = data.wellbeing;
  const now = Date.now();
  const month = helpedMost(w, now, 30);
  const tools = month.counts.filter((c): c is { key: ToolId; count: number } => c.key !== ON_THEIR_OWN);
  const alone = month.counts.find((c) => c.key === ON_THEIR_OWN)?.count ?? 0;
  const top = tools[0];
  // Two that are level, or a single tap, don't make a "most".
  const best = top && top.count > 1 && top.count > (tools[1]?.count ?? 0) ? used(top.key) : null;
  const peak = mostTapsCome(w, now);
  const plan = peak && best ? PLANS[top.key] : undefined;
  const peakTime = peak?.after ? `${peak.after > 12 ? peak.after - 12 : peak.after}:00` : null;
  const weeks = weekly(w, now, 8, 3);
  const offered = helpedBefore(w, now, chatOn(data));
  const [confirmClear, setConfirmClear] = useState(false);
  const [summarising, setSummarising] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const series = [
    { name: 'All times', values: weeks.buckets.map((b) => b.total) },
    ...weeks.top.map((t) => ({ name: used(t), values: weeks.buckets.map((b) => b.byTool[t] ?? 0) })),
  ];
  const notes = [...w.moodNotes].reverse().slice(0, 20);
  const chatReady = chatOn(data);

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

  return (
    <HelperPage
      title={best ? `${best} ${/s$/.test(best) && best !== 'Old sayings' ? 'help' : 'helps'} ${who.name} most` : 'What helps'}
      sub={w.wins.length ? `From ${who.their} taps on “I feel better now”.` : undefined}
      back={{ words: 'Overview', path: '/setup' }}
      tab="overview"
      problem={problem}
    >
      {month.total ? (
        <Card>
          <h2 className="is-label">What {who.they}’d just used, last 30 days</h2>
          {tools.length ? (
            <HBarChart
              label="Times each one had just been used, last 30 days"
              unit={times}
              data={tools.slice(0, 4).map((c) => ({ label: used(c.key), value: c.count }))}
            />
          ) : (
            <p className="h-sub">Nothing in the app each time so far.</p>
          )}
        </Card>
      ) : (
        <Card>
          <h2>{w.wins.length ? 'No taps in the last 30 days' : 'No taps yet'}</h2>
          <p className="h-sub">
            “I feel better now” is on {who.their} Enjoy page. Tap it together the next time something helps, and it shows here.
          </p>
        </Card>
      )}

      {peak ? (
        <Card>
          <h2>Most taps come {peakTime ? `after ${peakTime}` : peak.part === 'night' ? 'at night' : `in the ${peak.part}`}</h2>
          <p className="h-sub">
            {peak.count} of the {peak.total} this month.
            {plan && peakTime ? ` ${sentence(plan.add)} in ${who.their} day at ${peakTime} might be worth a try.` : null}
          </p>
          {plan && peakTime ? (
            <Button onClick={() => navigate(`/setup/plan/new?what=${encodeURIComponent(plan.label)}&time=${peak.after}:00`)}>
              Add {plan.add} at {peakTime}
            </Button>
          ) : null}
        </Card>
      ) : null}

      {offered ? (
        <p className="h-note">
          {who.Their} Help page now says “{TOOL_LABELS[offered.tool]} has helped before”.
        </p>
      ) : null}

      {w.wins.length ? (
        <More title="More about the taps">
          {month.total ? (
            <>
              <h3>Time of day, last 30 days</h3>
              <HBarChart
                label="Taps in each part of the day, last 30 days"
                unit={times}
                data={byPartOfDay(w, now).map((p) => ({ label: sentence(p.part), value: p.count }))}
              />
              {tools.length > 4 ? (
                <>
                  <h3>Everything else {who.they}’d just used</h3>
                  <HBarChart label="Times each of the others had just been used, last 30 days" unit={times} data={tools.slice(4).map((c) => ({ label: used(c.key), value: c.count }))} />
                </>
              ) : null}
              {alone ? (
                <p className="h-note">
                  {alone} of the {month.total} taps came with nothing in the app used in the half hour before.
                </p>
              ) : null}
            </>
          ) : null}
          <h3>Week by week</h3>
          <WeekChart
            label="Taps each week, last 8 weeks"
            tableCaption="Taps each week, and what had just been used"
            weeks={weeks.buckets.map((b) => b.start)}
            series={series}
            unit={times}
          />
        </More>
      ) : null}

      {CHAT_IN_BUILD && (chatReady || notes.length || w.summary) ? (
        <>
          {notes.length ? (
            <Card>
              <h2 className="is-small">How {who.they} seemed in chats</h2>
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
            </Card>
          ) : null}
          <Card>
            <h2 className="is-small">{w.summary ? 'Summary from Claude' : 'Ask Claude to look for patterns'}</h2>
            {w.summary ? (
              <>
                <p>{w.summary.text}</p>
                <p className="h-note">Written {when(w.summary.at)}.</p>
              </>
            ) : (
              <p className="h-sub">Claude looks over the last 8 weeks: the times, what was used and the notes from chats. Nothing else is sent.</p>
            )}
            {summaryError ? <Notice tone="warn">{summaryError}</Notice> : null}
            {chatReady ? (
              <Button icon={Sparkles} onClick={() => void summarise()} disabled={summarising || (!w.wins.length && !w.moodNotes.length)}>
                {summarising ? 'Asking Claude…' : w.summary ? 'Ask Claude again' : 'Ask Claude'}
              </Button>
            ) : null}
          </Card>
        </>
      ) : null}

      <p className="h-note is-last">This shows patterns. It isn’t medical advice.</p>
      {w.wins.length || w.uses.length || w.moodNotes.length ? (
        <button type="button" className="h-link is-grey" onClick={() => setConfirmClear(true)}>
          Clear this history
        </button>
      ) : null}
      {confirmClear ? (
        <ConfirmDialog
          title="Clear this history?"
          confirmLabel="Clear history"
          danger
          onCancel={() => setConfirmClear(false)}
          body={<p>This removes every “I feel better now” tap, the record of what was used, the notes from chats and the summary. It can’t be undone.</p>}
          onConfirm={() => {
            setConfirmClear(false);
            save({ wellbeing: emptyWellbeing() }).then(
              () => setProblem(null),
              () => setProblem('That couldn’t be cleared. Please try again.'),
            );
          }}
        />
      ) : null}
    </HelperPage>
  );
}
