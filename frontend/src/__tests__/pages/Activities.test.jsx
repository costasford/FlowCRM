import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Activities from '../../pages/Activities';
import { activitiesAPI, contactsAPI } from '../../utils/api';
import { usePermissions } from '../../hooks/usePermissions';

jest.mock('../../utils/api');
jest.mock('../../hooks/usePermissions');

const activity = (overrides = {}) => ({
  id: 'a1', type: 'call', summary: 'Called about parking', description: 'Wants two spaces', outcome: 'positive',
  timestamp: new Date().toISOString(), contact: { id: 'c1', name: 'Dana Whitfield' }, deal: null, ...overrides
});
const answer = (activities, pagination = {}) => activitiesAPI.getAll.mockResolvedValue({
  activities, pagination: { currentPage: 1, totalPages: 1, totalCount: activities.length, limit: 20, ...pagination }
});
const lastRequest = () => activitiesAPI.getAll.mock.calls.at(-1)[0];
const openForm = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Log activity' }));
  return within(await screen.findByRole('dialog'));
};

describe('Activities page', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    usePermissions.mockReturnValue({ ui: { canCreateActivities: true } });
    answer([activity()]);
    activitiesAPI.create.mockResolvedValue({});
    contactsAPI.getAll.mockResolvedValue({ contacts: [{ id: 'c2', name: 'Olive Park', type: 'owner' }] });
  });

  test('groups activities by day', async () => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    answer([
      activity(),
      activity({ id: 'a2', summary: 'Sent the forms', timestamp: yesterday.toISOString() }),
      activity({ id: 'a3', summary: 'First visit', timestamp: new Date(2026, 2, 5, 15, 45).toISOString() })
    ]);
    render(<Activities />, { wrapper: MemoryRouter });

    const today = within(await screen.findByRole('region', { name: 'Today' }));
    expect(today.getByText('Called about parking')).toBeInTheDocument();
    expect(today.getByRole('link', { name: 'Dana Whitfield' })).toHaveAttribute('href', '/contacts/c1');
    expect(today.getByText('Positive')).toBeInTheDocument();
    expect(today.queryByText('Sent the forms')).not.toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Yesterday' })).getByText('Sent the forms')).toBeInTheDocument();
    const older = within(screen.getByRole('region', { name: 'Thursday, March 5, 2026' }));
    expect(older.getByText('First visit')).toBeInTheDocument();
    expect(older.getByText(/^3:45\sPM$/)).toBeInTheDocument();
  });

  test('the type filter and search are sent to the server', async () => {
    render(<Activities />, { wrapper: MemoryRouter });
    await screen.findByText('Called about parking');
    expect(lastRequest()).toEqual({ page: 1, limit: 20 });
    fireEvent.change(screen.getByLabelText('Filter by type'), { target: { value: 'email' } });
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search activities' }), { target: { value: 'dana' } });
    await waitFor(() => expect(lastRequest()).toEqual({ page: 1, limit: 20, type: 'email', search: 'dana' }));
  });

  test('an empty list reads differently when a filter is on', async () => {
    answer([]);
    render(<Activities />, { wrapper: MemoryRouter });
    expect(await screen.findByText('No activities yet')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Filter by type'), { target: { value: 'meeting' } });
    expect(await screen.findByText('No activities match')).toBeInTheDocument();
    expect(screen.queryByText('No activities yet')).not.toBeInTheDocument();
  });

  test('logs a call with the person it was with', async () => {
    render(<Activities />, { wrapper: MemoryRouter });
    const form = await openForm();
    fireEvent.change(form.getByLabelText('Type'), { target: { value: 'call' } });
    fireEvent.change(form.getByLabelText(/Summary/), { target: { value: 'Agreed a visit' } });
    fireEvent.change(form.getByLabelText('Outcome'), { target: { value: 'positive' } });
    fireEvent.change(form.getByLabelText('Who with'), { target: { value: 'oli' } });
    fireEvent.click(await form.findByRole('option', { name: /Olive Park/ }));
    fireEvent.click(form.getByRole('button', { name: 'Log activity' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(activitiesAPI.create).toHaveBeenCalledWith({
      type: 'call', summary: 'Agreed a visit', contactId: 'c2', outcome: 'positive', description: ''
    });
    expect(activitiesAPI.getAll).toHaveBeenCalledTimes(2);
  });

  test('logging from a later page goes back to the first, where the new one is', async () => {
    answer([activity()], { totalPages: 2, totalCount: 21 });
    render(<Activities />, { wrapper: MemoryRouter });
    fireEvent.click(await screen.findByRole('button', { name: 'Next' }));
    await waitFor(() => expect(lastRequest().page).toBe(2));
    const form = await openForm();
    fireEvent.change(form.getByLabelText(/Summary/), { target: { value: 'Left a note' } });
    fireEvent.click(form.getByRole('button', { name: 'Log activity' }));
    await waitFor(() => expect(lastRequest().page).toBe(1));
  });

  test('a failed save keeps what was typed and says why', async () => {
    activitiesAPI.create.mockRejectedValue({ response: { data: { error: 'Failed to create activity' } } });
    render(<Activities />, { wrapper: MemoryRouter });
    const form = await openForm();
    fireEvent.change(form.getByLabelText(/Summary/), { target: { value: 'Left a note' } });
    fireEvent.click(form.getByRole('button', { name: 'Log activity' }));
    expect(await form.findByRole('alert')).toHaveTextContent('Failed to create activity');
    expect(form.getByLabelText(/Summary/)).toHaveValue('Left a note');
  });

  test('someone who cannot log activities gets no button', async () => {
    usePermissions.mockReturnValue({ ui: { canCreateActivities: false } });
    render(<Activities />, { wrapper: MemoryRouter });
    await screen.findByText('Called about parking');
    expect(screen.queryByRole('button', { name: 'Log activity' })).not.toBeInTheDocument();
  });
});
