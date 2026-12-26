import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppData } from '../lib/types';

const phone = vi.hoisted(() => ({ added: false, show: vi.fn(), tap: null as null | (() => void) }));
vi.mock('../lib/native', () => ({ isNative: () => true, isAndroid: () => false, isIos: () => true }));
vi.mock('@capacitor/core', async (original) => ({
  ...(await original<object>()),
  registerPlugin: (name: string) =>
    name === 'HelpWidget'
      ? {
          show: (o: unknown) => Promise.resolve(phone.show(o)),
          status: () => Promise.resolve({ added: phone.added }),
          add: () => Promise.resolve({ asked: false }),
          addListener: (_: string, fn: () => void) => {
            phone.tap = fn;
            return Promise.resolve({ remove: () => Promise.resolve() });
          },
        }
      : new Proxy({}, { get: (_, key) => (key === 'then' ? undefined : () => Promise.reject(new Error('not here'))) }),
}));

import { App } from '../App';
import { MemoryBackend } from '../lib/db';
import { writeAll } from '../lib/repo';
import { startList, stillStarting } from '../screens/setup/GettingStarted';
import { emptyAppData } from '../lib/defaults';
import { familyData, FAMILY_PIN, HELPER_PIN, seedFamily } from './family';

afterEach(() => {
  window.location.hash = '';
  phone.show.mockClear();
  phone.added = false;
});

async function open(approvals: Partial<AppData['approvals']> = {}) {
  const backend = new MemoryBackend();
  const data = await seedFamily(backend, []);
  await writeAll(backend, { ...data, approvals: { ...data.approvals, ...approvals } });
  render(<App backend={backend} />);
  await screen.findByRole('button', { name: /I need help/ });
  await waitFor(() => expect(phone.show).toHaveBeenCalled());
  return { user: userEvent.setup(), backend };
}
const type = async (user: ReturnType<typeof userEvent.setup>, pin: string) => {
  for (const d of pin) await user.click(screen.getByRole('button', { name: d }));
};

describe('the Home Screen button', () => {
  it('is told their name only when that may show, and a tap goes to who they are', async () => {
    await open();
    expect(phone.show).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'Peggy' }));
    act(() => phone.tap?.());
    expect(await screen.findByRole('heading', { name: /^You('|’)re Peggy/ })).toBeInTheDocument();
    expect(window.location.hash).toBe('#/help/you');
  });

  it('stays private by default when their name is, and a tap goes to help', async () => {
    await open({ youName: false, youPhoto: false });
    expect(phone.show).toHaveBeenLastCalledWith({ name: '', photo: '' });
    act(() => phone.tap?.());
    expect(await screen.findByRole('heading', { name: /^Need a hand/ })).toBeInTheDocument();
  });

  it('says who they are once a helper switches it on, and forgets when it is off again', async () => {
    const { user } = await open({ youName: false, youPhoto: false });
    await type(user, FAMILY_PIN);
    await screen.findByText(/(Good \w+|rest), Peggy/);
    act(() => {
      window.history.pushState(null, '', '#/setup/widget');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await type(user, HELPER_PIN);
    await user.click(screen.getByRole('button', { name: 'Open' }));
    expect(await screen.findByRole('img', { name: /Who am I/ })).toBeInTheDocument();
    // Tapping the words does the same as tapping the switch.
    await user.click(screen.getByText('Say who she is'));
    expect(await screen.findByRole('img', { name: /You’re Peggy/ })).toBeInTheDocument();
    await waitFor(() => expect(phone.show).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'Peggy' })));
    await user.click(screen.getByRole('switch', { name: 'Say who she is' }));
    await waitFor(() => expect(phone.show).toHaveBeenLastCalledWith({ name: '', photo: '' }));
  });
});

describe('Getting started', () => {
  it('lists what is missing, until one thing is left or it is hidden', () => {
    const empty = emptyAppData();
    expect(startList(empty, null).every((s) => !s.done)).toBe(true);
    expect(startList(empty, false)).toHaveLength(startList(empty, null).length + 1);
    expect(stillStarting(empty, startList(empty, null))).toBe(true);
    expect(stillStarting({ ...empty, setup: { ...empty.setup, startHidden: true } }, startList(empty, null))).toBe(false);
    const family = familyData();
    expect(startList({ ...family, setup: { ...family.setup, lastBackupAt: null } }, null).filter((s) => !s.done).map((s) => s.path)).toEqual(['/setup/backup']);
    expect(stillStarting(family, startList(family, null))).toBe(false);
  });
});
