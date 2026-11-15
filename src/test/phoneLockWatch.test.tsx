import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PhoneLockWatch } from '../lib/lockHelp';

const phone = vi.hoisted(() => ({
  status: null as PhoneLockWatch | null,
  start: vi.fn(),
  stop: vi.fn(),
  openSettings: vi.fn(),
}));

vi.mock('../lib/lockHelp', () => ({
  phoneLockWatch: () => Promise.resolve(phone.status),
  startPhoneLockWatch: () => {
    phone.start();
    return Promise.resolve();
  },
  stopPhoneLockWatch: () => {
    phone.stop();
    if (phone.status) phone.status = { ...phone.status, active: false };
    return Promise.resolve();
  },
  openFullScreenSettings: () => {
    phone.openSettings();
    return Promise.resolve();
  },
}));

import { PhoneLockWatchSetting } from '../screens/setup/PhoneLockWatchSetting';

const SWITCH = { name: 'Open help after wrong phone PINs' };

describe('Open help after wrong phone PINs', () => {
  beforeEach(() => {
    phone.start.mockClear();
    phone.stop.mockClear();
    phone.openSettings.mockClear();
  });

  it('shows nothing when the phone gives no answer (a browser)', async () => {
    phone.status = null;
    const { container } = render(<PhoneLockWatchSetting />);
    await act(() => Promise.resolve());
    expect(container).toBeEmptyDOMElement();
  });

  it("asks Android to turn it on, and shows on only once Android says so", async () => {
    phone.status = { active: false, notifications: true, fullScreen: true };
    render(<PhoneLockWatchSetting />);
    const toggle = await screen.findByRole('switch', SWITCH);
    expect(toggle).toHaveAttribute('aria-checked', 'false');

    await userEvent.click(toggle);
    expect(phone.start).toHaveBeenCalledOnce();
    expect(toggle).toHaveAttribute('aria-checked', 'false');

    // The person chose Activate on Android's screen, then came back to RememberMe.
    phone.status = { ...phone.status, active: true };
    act(() => {
      window.dispatchEvent(new Event('focus'));
    });
    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'true'));
  });

  it('turns off', async () => {
    phone.status = { active: true, notifications: true, fullScreen: true };
    render(<PhoneLockWatchSetting />);
    const toggle = await screen.findByRole('switch', SWITCH);
    await userEvent.click(toggle);
    expect(phone.stop).toHaveBeenCalledOnce();
    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'false'));
  });

  it('points to the missing permission when full-screen notifications are off', async () => {
    phone.status = { active: true, notifications: true, fullScreen: false };
    render(<PhoneLockWatchSetting />);
    await userEvent.click(await screen.findByRole('button', { name: 'Allow full-screen help' }));
    expect(phone.openSettings).toHaveBeenCalledOnce();
  });

  it('says when notifications are off', async () => {
    phone.status = { active: true, notifications: false, fullScreen: true };
    render(<PhoneLockWatchSetting />);
    expect(await screen.findByText(/notifications are allowed/)).toBeInTheDocument();
  });
});
