import { useEffect, useReducer, useRef, useState } from 'react';
import { MusicProvider } from './app/music';
import { NavProvider, useNav } from './app/nav';
import { RestoreDialog } from './components/RestoreDialog';
import { SampleBanner } from './components/SampleBanner';
import { Page, Title } from './components/Page';
import { supportTiles, Tiles } from './components/Tiles';
import { Button } from './components/ui';
import { trustedContact } from './lib/assistant';
import { CHAT_IN_BUILD, chatOn } from './lib/assistant';
import { lockHelpAvailable, requestUnlock, setLockHelp } from './lib/lockHelp';
import { reminderRules, remindersAvailable, setReminders, type ReminderRule } from './lib/reminders';
import { isLockedSafe } from './lib/router';
import { StoreProvider, useStore } from './lib/store';
import type { Backend } from './lib/db';
import type { DemoMediaLoader } from './lib/repo';
import { LockScreen } from './screens/LockScreen';
import { HelpActions, LockedExperience, type LockedScreenId } from './screens/locked/LockedViews';
import { Today } from './screens/companion/Today';
import { HomeFull, WhereIsMy } from './screens/companion/HomeViews';
import { CallAction, ContactDetail, DemoCall, FamilyFull, sortContacts } from './screens/companion/FamilyViews';
import { YouFull } from './screens/companion/YouView';
import { MyDay, RoutinePlayer } from './screens/companion/RoutineViews';
import { MemoriesView } from './screens/companion/MemoriesView';
import { PhotoShow } from './screens/companion/PhotoShow';
import { LifeStory } from './screens/companion/LifeStory';
import { MusicView } from './screens/companion/MusicView';
import { SetupNote, SetupOverview, SetupPages } from './screens/setup/SetupOverview';
import { SetupAbout, SetupIntro, SetupName, SetupNeeds, SetupVoice } from './screens/setup/SetupYou';
import { SetupStory } from './screens/setup/SetupStory';
import { SetupAddress, SetupDoor, SetupHome, SetupSpace } from './screens/setup/SetupHome';
import { SetupContact, SetupFamily } from './screens/setup/SetupFamily';
import { SetupDay, SetupNight, SetupPlanEdit, SetupReminder, SetupRoutineEdit } from './screens/setup/SetupRoutine';
import { SetupMemories, SetupMemoryEdit } from './screens/setup/SetupMemories';
import { SetupMusic, SetupSongEdit } from './screens/setup/SetupMusic';
import { SetupEachThing, SetupPrivacy } from './screens/setup/SetupPrivacy';
import { HelperGate } from './screens/setup/HelperGate';
import { SetupAgain, SetupBackup, SetupIphone, SetupOpening, SetupReminders, SetupSettings, SetupWords } from './screens/setup/SetupSettings';
import { SetupDone, SetupWizard } from './screens/start/SetupWizard';
import { Welcome } from './screens/start/Welcome';
import { useTodayNote } from './components/TodayNote';
import { NeedsBoard } from './screens/NeedsBoard';
import { HelpCard } from './screens/HelpCard';
import { SetupCard } from './screens/setup/SetupCard';
import { SetupInsights } from './screens/setup/SetupInsights';
import { SetupChat } from './screens/setup/SetupChat';
import { GameView } from './screens/companion/GameView';
import { ChatView } from './screens/companion/ChatView';
import { Better, BreatheView, Enjoy, PlayView, SayingsView } from './screens/companion/PlayViews';
import { noteUse } from './lib/activity';
import { helpedBefore, toolForRoute, TOOL_LABELS } from './lib/wellbeing';

export function App({ backend, loader }: { backend?: Backend; loader?: DemoMediaLoader }) {
  return (
    <StoreProvider backend={backend} loader={loader}>
      <NavProvider>
        <MusicProvider>
          <Shell />
        </MusicProvider>
      </NavProvider>
    </StoreProvider>
  );
}

/** Keeps the Android lock-screen notification in step with the saved setting. */
function useLockHelpSync() {
  const { ready, data, save, snapshot } = useStore();
  const applied = useRef<boolean | null>(null);
  const want = data.setup.mode === 'real' && data.security.lockHelp;
  useEffect(() => {
    if (!ready || !lockHelpAvailable() || applied.current === want) return;
    applied.current = want;
    void setLockHelp(want).then((showing) => {
      // Notifications were refused: show the switch as off, so Settings can explain.
      if (want && !showing) save({ security: { ...snapshot().security, lockHelp: false } }).catch(() => undefined);
    });
  }, [ready, want, save, snapshot]);
}

/** Gives the phone the plan's times whenever they change. */
function useReminderSync() {
  const { ready, data, save } = useStore();
  const { prefs, schedule, routines } = data;
  const on = data.setup.mode === 'real' && !!prefs.reminders;
  const rules = ready && remindersAvailable() ? JSON.stringify(on ? reminderRules(schedule, routines, new Date(), !!prefs.reminderWords) : []) : null;
  useEffect(() => {
    if (rules === null) return;
    void setReminders(on, JSON.parse(rules) as ReminderRule[]).then((showing) => {
      // Notifications were refused: show the switch as off, so Settings can explain.
      if (on && !showing) save((d) => ({ prefs: { ...d.prefs, reminders: false } })).catch(() => undefined);
    });
  }, [rules, on, save]);
}

/** Notes each tool the person opens, for "What helps". */
function useToolLog() {
  const { ready } = useStore();
  const { route } = useNav();
  // Once per screen the person moves to.
  const tool = toolForRoute(route);
  const path = route.path;
  useEffect(() => {
    if (ready && tool) noteUse(tool);
  }, [ready, tool, path]);
}

function Shell() {
  const { ready, data } = useStore();
  const { route, session } = useNav();
  useLockHelpSync();
  useReminderSync();
  useToolLog();

  useEffect(() => {
    document.documentElement.dataset.textSize = data.prefs.textSize;
  }, [data.prefs.textSize]);

  // Move focus to the new screen's heading so screen-reader and keyboard users start at the top.
  useEffect(() => {
    if (!ready) return;
    const id = window.requestAnimationFrame(() => {
      // Don't pull focus away from someone who has already started typing.
      if (document.activeElement?.closest('.device-screen input, .device-screen textarea, .device-screen select')) return;
      const heading = document.querySelector<HTMLElement>('.device-screen [data-screen-heading]');
      heading?.focus({ preventScroll: true });
      document.querySelector('.device-screen .screen-scroll')?.scrollTo?.({ top: 0 });
    });
    return () => window.cancelAnimationFrame(id);
  }, [route.path, ready, data.setup.wizardStep]);

  return (
    <div className="stage">
      <div className="device">
        <div className="device-screen">
          {/* Helper setup marks the sample family in its own header instead. */}
          {ready && data.setup.mode === 'sample' && session.unlocked && route.name !== 'setup' ? <SampleBanner /> : null}
          <div className="device-content">{ready ? <Screens /> : <Loading />}</div>
          <div id="modal-root" />
        </div>
      </div>
    </div>
  );
}

function Loading() {
  return (
    <div className="screen">
      <main className="screen-scroll">
        <div className="loading" role="status">
          Getting things ready…
        </div>
      </main>
    </div>
  );
}

function LockedLive({ screen }: { screen: LockedScreenId }) {
  const { preview } = useStore();
  const { navigate, flash, overLock } = useNav();
  return (
    <LockedExperience
      preview={preview}
      screen={screen}
      flash={flash}
      go={(s) => navigate(s === 'help' ? '/help' : `/help/${s}`)}
      openPath={navigate}
      // Over the phone's lock screen, "Try my numbers again" asks the phone to unlock.
      onTryPin={overLock ? () => void requestUnlock() : () => navigate('/lock')}
    />
  );
}

function HelpUnlocked() {
  const { navigate } = useNav();
  const { data } = useStore();
  const name = data.profile.preferredName.trim();
  const familyPhoto = sortContacts(data.contacts).find((c) => c.photo)?.photo ?? null;
  const helped = helpedBefore(data.wellbeing, Date.now(), chatOn(data));
  const note = useTodayNote(data.schedule.note);
  const trusted = trustedContact(data);
  return (
    <Page tint="cream" bar="help" label="Get help" className="help">
      <Title>Need a hand{name ? `, ${name}` : ''}?</Title>
      {note ? (
        <p className="strip" role="note" aria-label="A note for today">
          {note}
        </p>
      ) : helped ? (
        <p className="help-sub">
          <button type="button" onClick={() => navigate(`${helped.path}${helped.path.includes('?') ? '&' : '?'}from=help`)}>
            {TOOL_LABELS[helped.tool]} has helped before
          </button>
        </p>
      ) : (
        <p className="help-sub">Choose one of these.</p>
      )}
      {trusted ? <CallAction contact={trusted} card /> : null}
      <Tiles
        label="Home, Family, You and My day"
        tiles={supportTiles({ home: data.home.photo, family: familyPhoto, you: data.profile.photo })}
        onOpen={(id) => navigate(`/${id}?from=help`)}
      />
      <HelpActions onCard={() => navigate('/card?from=help')} onNeeds={() => navigate('/needs?from=help')} />
    </Page>
  );
}

function Screens() {
  const { route, session } = useNav();
  const { data } = useStore();

  if (data.setup.mode === 'new') return route.name === 'start' ? <SetupWizard /> : <Welcome />;

  // Defence in depth: the router already redirects, but never render a private
  // screen while locked.
  if (!session.unlocked && !isLockedSafe(route.name)) return <LockedLive screen="help" />;

  switch (route.name) {
    case 'lock':
      return <LockScreen />;
    case 'help':
      return session.unlocked ? <HelpUnlocked /> : <LockedLive screen="help" />;
    case 'locked-tile':
      return <LockedLive screen={route.tile ?? 'help'} />;
    case 'locked-call':
      return <LockedLive screen="call" />;
    case 'enjoy':
      return <Enjoy />;
    case 'better':
      return <Better />;
    case 'home':
      return <HomeFull />;
    case 'places':
      return <WhereIsMy />;
    case 'family':
      return <FamilyFull />;
    case 'contact':
      return <ContactDetail />;
    case 'call':
      // Only the sample family uses demo calls; real profiles go to the person's page.
      return data.prefs.callMode === 'demo' ? <DemoCall /> : <ContactDetail />;
    case 'you':
      return <YouFull />;
    case 'story':
      return <LifeStory />;
    case 'needs':
      return <NeedsBoard />;
    case 'card':
      return <HelpCard />;
    case 'routine':
      return <MyDay />;
    case 'routine-play':
      return <RoutinePlayer key={route.id} />;
    case 'memories':
      return <MemoriesView />;
    case 'show':
      return <PhotoShow />;
    case 'music':
    case 'song':
      return <MusicView key={route.id} />;
    case 'play':
      return <PlayView />;
    case 'game':
      return <GameView />;
    case 'sayings':
      return <SayingsView />;
    case 'breathe':
      return <BreatheView />;
    case 'chat':
      return CHAT_IN_BUILD ? <ChatView /> : <Enjoy />;
    case 'setup':
      return <SetupScreens key={route.path.split('?')[0]} />;
    default:
      return <Today />;
  }
}

function GateWithRestore() {
  const { restart } = useNav();
  const [restoring, setRestoring] = useState(false);
  return (
    <>
      <HelperGate
        extraForgotActions={(close) => (
          <Button
            onClick={() => {
              close();
              setRestoring(true);
            }}
          >
            Open a saved backup
          </Button>
        )}
      />
      {restoring ? <RestoreDialog confirmReplace onClose={() => setRestoring(false)} onRestored={() => restart()} /> : null}
    </>
  );
}

function SetupScreens() {
  const { route, isHelperOpen } = useNav();
  const { data } = useStore();
  // Recheck the 10-minute helper window on every tap or key, so it also closes
  // while the helper stays on one page. The tap that finds it closed lands on the gate.
  const [, recheck] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    document.addEventListener('pointerdown', recheck, true);
    document.addEventListener('keydown', recheck, true);
    return () => {
      document.removeEventListener('pointerdown', recheck, true);
      document.removeEventListener('keydown', recheck, true);
    };
  }, []);
  // The sample family has no helper PIN, so it skips the gate.
  if (data.setup.mode === 'real' && !isHelperOpen()) return <GateWithRestore />;
  const id = route.id;
  switch (route.section) {
    case 'note':
      return <SetupNote />;
    case 'insights':
      return <SetupInsights />;
    case 'pages':
      return <SetupPages />;
    case 'routine':
      if (id === 'reminder') return <SetupReminder />;
      if (id === 'night') return <SetupNight />;
      return id ? <SetupRoutineEdit routineId={id} /> : <SetupDay />;
    case 'plan':
      return id ? <SetupPlanEdit itemId={id} /> : <SetupDay />;
    case 'family':
      return id ? <SetupContact contactId={id} /> : <SetupFamily />;
    case 'home':
      if (id === 'door') return <SetupDoor />;
      if (id === 'address') return <SetupAddress />;
      return id ? <SetupSpace spaceId={id} /> : <SetupHome />;
    case 'memories':
      return id ? <SetupMemoryEdit memoryId={id} /> : <SetupMemories />;
    case 'music':
      return id ? <SetupSongEdit songId={id} /> : <SetupMusic />;
    case 'you':
      if (id === 'name') return <SetupName />;
      if (id === 'intro') return <SetupIntro />;
      if (id === 'voice') return <SetupVoice />;
      if (id === 'needs') return <SetupNeeds />;
      return id === 'story' ? <SetupStory /> : <SetupAbout />;
    case 'card':
      return <SetupCard />;
    case 'chat':
      return CHAT_IN_BUILD ? <SetupChat /> : <SetupPages />;
    case 'settings':
      return <SetupSettings />;
    case 'opening':
      return <SetupOpening />;
    case 'iphone':
      return <SetupIphone />;
    case 'privacy':
      return id === 'each' ? <SetupEachThing /> : <SetupPrivacy />;
    case 'words':
      return <SetupWords />;
    case 'reminders':
      return <SetupReminders />;
    case 'backup':
      return <SetupBackup />;
    case 'again':
      return <SetupAgain />;
    case 'done':
      return <SetupDone />;
    default:
      return <SetupOverview />;
  }
}
