import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const phone = vi.hoisted(() => ({ native: true, allowed: false, answer: true, call: vi.fn() }));
vi.mock('../lib/native', () => ({ isNative: () => phone.native, isAndroid: () => phone.native, isIos: () => false }));
vi.mock('@capacitor/core', () => ({
  registerPlugin: () => ({
    status: () => Promise.resolve({ allowed: phone.allowed }),
    allow: () => {
      phone.allowed = phone.answer;
      return Promise.resolve({ allowed: phone.allowed });
    },
    call: (options: unknown) => {
      phone.call(options);
      return Promise.resolve();
    },
  }),
}));

import { CallButton } from '../components/PhoneCall';
import { OneTapCallSwitch } from '../screens/setup/CallPermission';

beforeEach(() => {
  Object.assign(phone, { native: true, allowed: false, answer: true });
  phone.call.mockClear();
});

describe('calling', () => {
  it('calls through the phone in the Android app, and by link in a browser', () => {
    render(<CallButton call={{ mode: 'phone', phone: '+44 7700 900123' }} name="Maya" onDemo={() => undefined} />);
    const link = screen.getByRole('link', { name: 'Call Maya' });
    // fireEvent returns false when the link's own action was stopped.
    expect(fireEvent.click(link)).toBe(false);
    expect(phone.call).toHaveBeenCalledWith({ phone: '+447700900123' });
    phone.native = false;
    expect(link).toHaveAttribute('href', 'tel:+447700900123');
    expect(fireEvent.click(link)).toBe(true);
    expect(phone.call).toHaveBeenCalledOnce();
  });

  it('asks Android when a helper turns it on, and says where to turn it off', async () => {
    render(<OneTapCallSwitch whom="Maya" />);
    const toggle = await screen.findByRole('switch', { name: 'Call in one tap' });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(toggle);
    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'true'));
    expect(screen.getByText(/Tapping Call Maya rings them straight away/)).toBeInTheDocument();
    // Only Android can take a permission away, so it stays on.
    fireEvent.click(toggle);
    expect(screen.getByText(/take away the Phone permission/)).toBeInTheDocument();
    expect(toggle).toHaveAttribute('aria-checked', 'true');
  });

  it('points to the phone settings if refused, and notices when it is allowed there', async () => {
    phone.answer = false;
    render(<OneTapCallSwitch whom={null} />);
    fireEvent.click(await screen.findByRole('switch', { name: 'Call in one tap' }));
    expect(await screen.findByText(/allow Phone for RememberMe/)).toBeInTheDocument();
    phone.allowed = true;
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    expect(await screen.findByText(/rings them straight away/)).toBeInTheDocument();
  });

  it('shows nothing in a browser', async () => {
    phone.native = false;
    const { container } = render(<OneTapCallSwitch whom="Maya" />);
    await act(() => Promise.resolve());
    expect(container).toBeEmptyDOMElement();
  });
});
