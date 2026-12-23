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
import { CallPermission } from '../screens/setup/CallPermission';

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

  it('warns a helper until calls are allowed, then says nothing', async () => {
    const { container } = render(<CallPermission />);
    fireEvent.click(await screen.findByRole('button', { name: 'Allow one-tap calls' }));
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  it('points to the phone settings if refused, and notices when it is allowed there', async () => {
    phone.answer = false;
    render(<CallPermission always />);
    fireEvent.click(await screen.findByRole('button', { name: 'Allow one-tap calls' }));
    expect(await screen.findByText(/allow Phone for RememberMe/)).toBeInTheDocument();
    phone.allowed = true;
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    expect(await screen.findByText(/ring straight away/)).toBeInTheDocument();
  });

  it('shows nothing in a browser', async () => {
    phone.native = false;
    const { container } = render(<CallPermission always />);
    await act(() => Promise.resolve());
    expect(container).toBeEmptyDOMElement();
  });
});
