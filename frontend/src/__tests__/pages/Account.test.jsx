import React from 'react';
import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Account from '../../pages/Account';
import * as api from '../../utils/api';
import { AuthProvider, useAuth } from '../../contexts/AuthContext';
import { tokenStorage } from '../../utils/tokenStorage';

jest.mock('../../utils/api');

const DANA = { id: 'u1', name: 'Dana Whitfield', email: 'dana@example.com', role: 'manager', isActive: true };

// The real provider, so that saving is seen to reach the rest of the app.
const Page = () => {
  const { user } = useAuth();
  return user ? <><p data-testid="sidebar-name">{user.name}</p><Account /></> : null;
};

const renderPage = async () => {
  render(<AuthProvider><Page /></AuthProvider>);
  await screen.findByRole('heading', { name: 'Account settings' });
};
const details = () => within(screen.getByRole('region', { name: 'Your details' }));
const password = () => within(screen.getByRole('region', { name: 'Password' }));

const fillPasswords = async (user, current, next, repeat) => {
  await user.type(password().getByLabelText(/^Current password/), current);
  await user.type(password().getByLabelText(/^New password/), next);
  await user.type(password().getByLabelText(/^Repeat new password/), repeat);
  await user.click(password().getByRole('button', { name: 'Change password' }));
};

describe('Account page', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    tokenStorage.setToken('old-token');
    api.authAPI.getCurrentUser.mockResolvedValue({ user: DANA });
    api.usersAPI.update.mockImplementation(async (id, changes) => ({
      user: { ...DANA, name: changes.name ?? DANA.name, email: changes.email ?? DANA.email }
    }));
  });

  test('saves a new name without asking for a password, and the rest of the app shows it', async () => {
    const user = userEvent.setup({ delay: null });
    await renderPage();
    expect(details().getByText('Property Manager')).toBeInTheDocument();
    expect(details().queryByLabelText(/Current password/)).not.toBeInTheDocument();

    const name = details().getByLabelText(/^Name/);
    await user.clear(name);
    await user.type(name, 'Dana Reyes');
    await user.click(details().getByRole('button', { name: 'Save details' }));

    await waitFor(() => expect(details().getByRole('status')).toHaveTextContent('Your details are saved.'));
    expect(api.usersAPI.update).toHaveBeenCalledWith('u1', { name: 'Dana Reyes' });
    expect(screen.getByTestId('sidebar-name')).toHaveTextContent('Dana Reyes');
    expect(tokenStorage.getToken()).toBe('old-token');
  });

  test('changing the email asks for the current password, then hides it again', async () => {
    const user = userEvent.setup({ delay: null });
    await renderPage();
    const email = details().getByLabelText(/^Email/);
    await user.clear(email);
    await user.type(email, 'dana.reyes@example.com');
    await user.type(details().getByLabelText(/^Current password/), 'secret-123');
    await user.click(details().getByRole('button', { name: 'Save details' }));

    await waitFor(() => expect(details().getByRole('status')).toHaveTextContent('saved'));
    expect(api.usersAPI.update).toHaveBeenCalledWith('u1', {
      name: 'Dana Whitfield', email: 'dana.reyes@example.com', currentPassword: 'secret-123'
    });
    expect(details().queryByLabelText(/Current password/)).not.toBeInTheDocument();
  });

  test('a new password keeps this session going with the new token and clears the fields', async () => {
    const user = userEvent.setup({ delay: null });
    api.usersAPI.update.mockResolvedValue({ user: DANA, token: 'new-token' });
    await renderPage();
    await fillPasswords(user, 'secret-123', 'better-secret', 'better-secret');

    await waitFor(() => expect(password().getByRole('status')).toHaveTextContent('Every other device is signed out'));
    expect(api.usersAPI.update).toHaveBeenCalledWith('u1', { currentPassword: 'secret-123', password: 'better-secret' });
    expect(tokenStorage.getToken()).toBe('new-token');
    for (const label of [/^Current password/, /^New password/, /^Repeat new password/]) {
      expect(password().getByLabelText(label)).toHaveValue('');
    }
  });

  test('a short or mistyped new password is caught before anything is sent', async () => {
    const user = userEvent.setup({ delay: null });
    await renderPage();
    await fillPasswords(user, 'secret-123', 'short', 'short');
    expect(password().getByRole('alert')).toHaveTextContent('at least 8 characters');

    await user.type(password().getByLabelText(/^New password/), '-but-longer');
    await user.click(password().getByRole('button', { name: 'Change password' }));
    expect(password().getByRole('alert')).toHaveTextContent('do not match');
    expect(api.usersAPI.update).not.toHaveBeenCalled();
  });

  test('shows why the server refused, and keeps what was typed', async () => {
    const user = userEvent.setup({ delay: null });
    api.usersAPI.update.mockRejectedValue({ response: { status: 403, data: { error: 'The demo account cannot be changed' } } });
    await renderPage();
    await fillPasswords(user, 'user123', 'better-secret', 'better-secret');

    expect(await password().findByRole('alert')).toHaveTextContent('The demo account cannot be changed');
    expect(password().getByLabelText(/^New password/)).toHaveValue('better-secret');
    expect(tokenStorage.getToken()).toBe('old-token');
  });

  test('the fields tell a password manager what they hold', async () => {
    await renderPage();
    expect(details().getByLabelText(/^Name/)).toHaveAttribute('autocomplete', 'name');
    expect(details().getByLabelText(/^Email/)).toHaveAttribute('autocomplete', 'email');
    expect(password().getByLabelText(/^Current password/)).toHaveAttribute('autocomplete', 'current-password');
    expect(password().getByLabelText(/^New password/)).toHaveAttribute('autocomplete', 'new-password');
    expect(password().getByLabelText(/^Repeat new password/)).toHaveAttribute('autocomplete', 'new-password');
  });
});
