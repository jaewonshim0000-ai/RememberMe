import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

const phone = vi.hoisted(() => ({ native: true, grant: true, exact: true, set: vi.fn(), openExactSettings: vi.fn() }));
vi.mock('../lib/native', () => ({ isNative: () => phone.native, isAndroid: () => phone.native, isIos: () => false }));
vi.mock('@capacitor/core', () => ({
  registerPlugin: () => ({
    // The Home Screen button, which isn't tested here (widget.test.tsx).
    show: () => Promise.resolve(),
    addListener: () => Promise.resolve({ remove: () => Promise.resolve() }),
    set: (options: { enabled: boolean }) => {
      phone.set(options);
      return Promise.resolve({ enabled: options.enabled && phone.grant });
    },
    status: () => Promise.resolve({ notifications: phone.grant, exact: phone.exact }),
    openExactSettings: () => Promise.resolve(phone.openExactSettings()),
  }),
}));
vi.mock('../lib/lockHelp', () => ({
  lockHelpAvailable: () => false,
  isOverLock: () => Promise.resolve(false),
  setLockHelp: () => Promise.resolve(false),
  requestUnlock: () => Promise.resolve(),
}));

import { App } from '../App';
import { MemoryBackend } from '../lib/db';
import { GENERIC_REMINDER, reminderRules, type ReminderRule } from '../lib/reminders';
import { writeAll } from '../lib/repo';
import { HELPER_PIN, seedFamily } from './family';
import type { Routine, Schedule } from '../lib/types';

const NOON = new Date(2026, 10, 18, 12, 0); // a Wednesday
const schedule: Schedule = {
  lockedCue: '',
  note: null,
  items: [
    { id: 'a', time: '12:00', label: ' Lunch ' },
    { id: 'b', time: '17:30', label: 'Choir', days: [4] },
    { id: 'c', time: '', label: 'No time yet' },
  ],
};
const routine = (patch: Partial<Routine>): Routine => ({
  id: 'r', title: 'Get dressed', scheduleTime: '08:15', order: 0, progress: null,
  steps: [{ id: 's', text: 'Socks', photo: null, audio: null }], ...patch,
});

describe('reminder times', () => {
  it('covers everything with a time, on its own days, and says nothing private unless asked', () => {
    const rules = reminderRules(schedule, [routine({}), routine({ id: 'untimed', scheduleTime: null })], NOON, false);
    expect(rules.map((r) => [r.minutes, [...r.days].sort()])).toEqual([
      [720, [0, 1, 2, 3, 4, 5, 6]],
      [1050, [4]],
      [495, [0, 1, 2, 3, 4, 5, 6]],
    ]);
    expect(rules.every((r) => r.text === GENERIC_REMINDER && r.notBefore === 0)).toBe(true);
    expect(reminderRules(schedule, [routine({})], NOON, true).map((r) => r.text)).toEqual(['Lunch', 'Choir', 'Get dressed']);
  });

  it('leaves out for today what is already done', () => {
    const done = { ...schedule, items: [{ ...schedule.items[0], doneAt: NOON.getTime() - 60_000 }] };
    const finished = routine({ progress: { stepIndex: 1, updatedAt: NOON.getTime() - 60_000 } });
    const tomorrow = new Date(2026, 10, 19).getTime();
    expect(reminderRules(done, [finished], NOON, true).map((r) => r.notBefore)).toEqual([tomorrow, tomorrow]);
    const oneDay = (date: string) => ({ ...schedule, items: [{ id: 'v', time: '15:00', label: 'A visit', date }] });
    // Something for today only rings today and never again; another day's is over.
    expect(reminderRules(oneDay('2026-11-18'), [], NOON, true)).toEqual([{ minutes: 900, days: [3], text: 'A visit', notBefore: 0, until: tomorrow }]);
    expect(reminderRules(oneDay('2026-11-17'), [], NOON, true)).toEqual([]);
    const yesterday = { ...schedule, items: [{ ...schedule.items[0], doneAt: NOON.getTime() - 86_400_000 }] };
    expect(reminderRules(yesterday, [], NOON, true)[0].notBefore).toBe(0);
  });
});

describe('reminders in Settings', () => {
  afterEach(() => {
    Object.assign(phone, { native: true, grant: true, exact: true });
    vi.clearAllMocks();
  });

  async function openSettings() {
    const user = userEvent.setup();
    const backend = new MemoryBackend();
    const data = await seedFamily(backend, []);
    await writeAll(backend, { ...data, security: { ...data.security, lockEnabled: false } });
    render(<App backend={backend} />);
    await screen.findByRole('button', { name: /^Help/ });
    act(() => {
      window.history.pushState(null, '', '#/you');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await user.click(await screen.findByRole('button', { name: 'For my helper' }));
    for (const d of HELPER_PIN) await user.click(await screen.findByRole('button', { name: d }));
    await user.click(screen.getByRole('button', { name: 'Open' }));
    await user.click(await screen.findByRole('button', { name: 'Settings' }));
    await user.click(screen.getByRole('button', { name: /^Reminders and calls/ }));
    return user;
  }
  const last = () => phone.set.mock.calls.slice(-1)[0][0] as { enabled: boolean; rules: ReminderRule[] };
  const reminders = () => screen.getByRole('switch', { name: 'Remind Peggy' });

  it('starts off, then gives the phone the plan, naming things only when chosen', async () => {
    const user = await openSettings();
    expect(reminders()).toHaveAttribute('aria-checked', 'false');
    expect(last()).toEqual({ enabled: false, rules: [] });
    await user.click(reminders());
    await waitFor(() => expect(last().enabled).toBe(true));
    expect(last().rules.length).toBeGreaterThan(2);
    expect(new Set(last().rules.map((r) => r.text))).toEqual(new Set([GENERIC_REMINDER]));
    await user.click(screen.getByRole('switch', { name: 'Say what it is' }));
    await waitFor(() => expect(last().rules.map((r) => r.text)).toContain('Lunch'));
    await user.click(reminders());
    await waitFor(() => expect(last()).toEqual({ enabled: false, rules: [] }));
  });

  it('turns itself back off if notifications are refused', async () => {
    phone.grant = false;
    const user = await openSettings();
    await user.click(reminders());
    await waitFor(() => expect(last().enabled).toBe(false));
    expect(reminders()).toHaveAttribute('aria-checked', 'false');
  });

  it('says when Android may be late, and stops saying so once allowed', async () => {
    phone.exact = false;
    const user = await openSettings();
    await user.click(reminders());
    await user.click(await screen.findByRole('button', { name: 'Allow on-time reminders' }));
    expect(phone.openExactSettings).toHaveBeenCalled();
    phone.exact = true;
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Allow on-time reminders' })).not.toBeInTheDocument());
  });

  it('is not offered in a browser', async () => {
    phone.native = false;
    await openSettings();
    expect(screen.getByText(/need the RememberMe app on a phone/)).toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    expect(phone.set).not.toHaveBeenCalled();
  });
});
