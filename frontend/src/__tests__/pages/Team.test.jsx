import React from 'react';
import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import Team from '../../pages/Team';
import * as api from '../../utils/api';
import { usePermissions } from '../../hooks/usePermissions';

jest.mock('../../utils/api');
jest.mock('../../hooks/usePermissions');

const ADA = { id: 'u1', name: 'Ada Admin', email: 'ada@example.com', role: 'admin', isActive: true, lastLoginAt: '2026-12-30T18:00:00.000Z' };
const OLIVE = { id: 'u2', name: 'Olive Park', email: 'olive@example.com', role: 'agent', isActive: true, lastLoginAt: null };
const SAM = { id: 'u3', name: 'Sam Ortiz', email: 'sam@example.com', role: 'manager', isActive: false, lastLoginAt: null };

const signInAs = (role) => usePermissions.mockReturnValue({
  userId: 'u1',
  ui: { canViewUsers: role !== 'agent', canCreateUsers: role === 'admin', canEditUsers: role === 'admin' }
});
const renderPage = () => render(<MemoryRouter><Team /></MemoryRouter>);
// The dialog takes focus a moment after it opens; typing before that loses letters.
const openDialog = async () => {
  await waitFor(() => expect(screen.getByTestId('modal-panel')).toHaveFocus());
  return within(screen.getByRole('dialog'));
};
const row = async (name) => within((await screen.findByRole('rowheader', { name: new RegExp(name) })).closest('tr'));

describe('Team page', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    signInAs('admin');
    api.usersAPI.getAll.mockResolvedValue({
      users: [ADA, OLIVE, SAM], pagination: { currentPage: 1, totalPages: 1, totalCount: 3, limit: 20 }
    });
    for (const method of ['create', 'update', 'activate', 'deactivate']) api.usersAPI[method].mockResolvedValue({ user: {} });
    window.confirm = jest.fn(() => true);
  });

  test('an agent is told who may see the team, and nothing is requested', () => {
    signInAs('agent');
    renderPage();
    expect(screen.getByText('Only managers and admins can see the team')).toBeInTheDocument();
    expect(api.usersAPI.getAll).not.toHaveBeenCalled();
  });

  test('lists each person with role, last sign-in and whether they are inactive', async () => {
    renderPage();
    const ada = await row('Ada Admin');
    expect(ada.getByText('Administrator')).toBeInTheDocument();
    expect(ada.getByText('Dec 30, 2026')).toBeInTheDocument();
    expect(ada.queryByText('Inactive')).not.toBeInTheDocument();
    const sam = await row('Sam Ortiz');
    expect(sam.getByText('Never')).toBeInTheDocument();
    expect(sam.getByText('Inactive')).toBeInTheDocument();
    expect(screen.getByText('3 people')).toBeInTheDocument();
  });

  test('a manager can read the list but not change anyone', async () => {
    signInAs('manager');
    renderPage();
    const olive = await row('Olive Park');
    expect(olive.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add person/ })).not.toBeInTheDocument();
  });

  test('searches on the server', async () => {
    const user = userEvent.setup({ delay: null });
    renderPage();
    await row('Ada Admin');
    await user.type(screen.getByRole('searchbox', { name: 'Search people' }), 'oli');
    await waitFor(() => expect(api.usersAPI.getAll).toHaveBeenLastCalledWith({ page: 1, limit: 20, search: 'oli' }));
  });

  test('on their own row an admin gets only a link to account settings', async () => {
    renderPage();
    const ada = await row('Ada Admin');
    expect(ada.getByRole('link', { name: 'Account settings' })).toHaveAttribute('href', '/account');
    expect(ada.queryByRole('button')).not.toBeInTheDocument();
  });

  test('adds a person with a role and a starting password', async () => {
    const user = userEvent.setup({ delay: null });
    renderPage();
    await user.click(screen.getByRole('button', { name: 'Add person' }));
    const dialog = await openDialog();
    await user.type(dialog.getByLabelText(/^Name/), 'Lee Chan');
    await user.type(dialog.getByLabelText(/^Email/), 'lee@example.com');
    await user.selectOptions(dialog.getByLabelText(/^Role/), 'manager');
    await user.type(dialog.getByLabelText(/^Starting password/), 'welcome-lee');
    await user.click(dialog.getByRole('button', { name: 'Add person' }));

    expect(await screen.findByText(/Lee Chan is added/)).toBeInTheDocument();
    expect(api.usersAPI.create).toHaveBeenCalledWith({ name: 'Lee Chan', email: 'lee@example.com', role: 'manager', password: 'welcome-lee' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.usersAPI.getAll).toHaveBeenCalledTimes(2);
  });

  test('a refused change keeps the form open and says why', async () => {
    const user = userEvent.setup({ delay: null });
    api.usersAPI.update.mockRejectedValue({ response: { data: { error: 'User with this email already exists' } } });
    renderPage();
    await user.click((await row('Olive Park')).getByRole('button', { name: 'Edit Olive Park' }));
    const dialog = await openDialog();
    const email = dialog.getByLabelText(/^Email/);
    await user.clear(email);
    await user.type(email, 'ada@example.com');
    await user.click(dialog.getByRole('button', { name: 'Save person' }));

    expect(await dialog.findByRole('alert')).toHaveTextContent('User with this email already exists');
    expect(api.usersAPI.update).toHaveBeenCalledWith('u2', { name: 'Olive Park', email: 'ada@example.com', role: 'agent' });
    expect(email).toHaveValue('ada@example.com');
  });

  test('sets a new password after explaining that it signs the person out', async () => {
    const user = userEvent.setup({ delay: null });
    renderPage();
    await user.click((await row('Olive Park')).getByRole('button', { name: 'Set a new password for Olive Park' }));
    const dialog = await openDialog();
    expect(dialog.getByText(/signs Olive Park out everywhere/)).toBeInTheDocument();
    await user.type(dialog.getByLabelText(/^New password/), 'fresh-start');
    await user.click(dialog.getByRole('button', { name: 'Set password' }));

    expect(await screen.findByText(/Olive Park has a new password/)).toBeInTheDocument();
    expect(api.usersAPI.update).toHaveBeenCalledWith('u2', { password: 'fresh-start' });
  });

  test('deactivates only after confirming, and reactivates without asking', async () => {
    const user = userEvent.setup({ delay: null });
    renderPage();
    window.confirm.mockReturnValueOnce(false);
    const deactivate = (await row('Olive Park')).getByRole('button', { name: 'Deactivate Olive Park' });
    await user.click(deactivate);
    expect(api.usersAPI.deactivate).not.toHaveBeenCalled();

    await user.click(deactivate);
    expect(window.confirm).toHaveBeenLastCalledWith(expect.stringMatching(/signed out everywhere.*records stay/));
    expect(await screen.findByText('Olive Park is deactivated.')).toBeInTheDocument();
    expect(api.usersAPI.deactivate).toHaveBeenCalledWith('u2');

    window.confirm.mockClear();
    await user.click((await row('Sam Ortiz')).getByRole('button', { name: 'Reactivate Sam Ortiz' }));
    expect(await screen.findByText('Sam Ortiz can sign in again.')).toBeInTheDocument();
    expect(api.usersAPI.activate).toHaveBeenCalledWith('u3');
    expect(window.confirm).not.toHaveBeenCalled();
  });

  test('says why a deactivation failed', async () => {
    const user = userEvent.setup({ delay: null });
    api.usersAPI.deactivate.mockRejectedValue({ response: { data: { error: 'User not found' } } });
    renderPage();
    await user.click((await row('Olive Park')).getByRole('button', { name: 'Deactivate Olive Park' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('User not found');
  });
});
