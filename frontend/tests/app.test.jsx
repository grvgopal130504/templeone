import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import Login from '@/pages/Login';
import { PreferencesProvider } from '@/context/PreferencesContext';
import translations from '@/context/translations.json';
import { formatDate, formatINR } from '@/utils/format';

const login = vi.fn();
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ login }) }));

const renderLogin = () =>
  render(<PreferencesProvider><MemoryRouter><Login /></MemoryRouter></PreferencesProvider>);

describe('login screen', () => {
  it('validates before calling the server, then submits', async () => {
    const user = userEvent.setup();
    renderLogin();
    expect(screen.getByLabelText('Email')).toHaveValue('admin@nexora.com');
    expect(screen.getByLabelText('Password')).toHaveValue('Admin@123');
    await user.clear(screen.getByLabelText('Email'));
    await user.clear(screen.getByLabelText('Password'));
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument();
    expect(login).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText('Email'), 'a@b.co');
    await user.type(screen.getByLabelText('Password'), 'secret');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(login).toHaveBeenCalledWith({ email: 'a@b.co', password: 'secret' });
  });

  it('switches to Tamil', async () => {
    const user = userEvent.setup();
    renderLogin();
    await user.selectOptions(screen.getByLabelText('Language'), 'ta');
    expect(screen.getByRole('button', { name: 'உள்நுழை' })).toBeInTheDocument();
  });
});

describe('translations and formats', () => {
  it('has English and Tamil for every key', () => {
    for (const [key, pair] of Object.entries(translations)) {
      expect(pair.length, key).toBe(2);
      expect(pair.every((s) => s.trim()), key).toBe(true);
    }
  });

  it('formats rupees with lakh grouping and dates as DD-MM-YYYY in IST', () => {
    expect(formatINR('123456')).toBe('₹1,23,456.00');
    expect(formatINR('-12345678.5')).toBe('-₹1,23,45,678.50');
    expect(formatINR('999')).toBe('₹999.00');
    expect(() => formatINR('1e5')).toThrow();
    expect(formatDate('2026-03-31T20:00:00Z')).toBe('01-04-2026');
  });
});
