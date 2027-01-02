import React from 'react';
import { render, screen, fireEvent, waitFor, within, act } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import DealDetail from '../../pages/DealDetail';
import * as api from '../../utils/api';
import { usePermissions } from '../../hooks/usePermissions';

jest.mock('../../utils/api');
jest.mock('../../hooks/usePermissions');
jest.mock('../../components/leases/LeaseFormModal', () => ({ isOpen, preset }) => (
  isOpen ? <output data-testid="lease-preset">{JSON.stringify(preset)}</output> : null
));

const deal = (overrides = {}) => ({
  id: 'd1', title: 'Dana at 3A', description: 'Has a cat', stage: 'inquiry', status: 'open', value: '22200.00',
  probability: 50, priority: 'high', closeDate: '2020-03-05', createdAt: '2027-01-02T18:00:00.000Z',
  contactId: 'c1', contact: { id: 'c1', name: 'Dana Whitfield', email: 'dana@example.com', phone: '555-0100', isActive: true },
  propertyId: 'p1', property: { id: 'p1', name: 'Harbor View' },
  unitId: 'u1', unit: { id: 'u1', label: '3A', marketRent: '1850.00' },
  ...overrides
});
const serve = (overrides) => api.dealsAPI.getById.mockResolvedValue({ deal: deal(overrides) });
const allow = (ui = {}) => usePermissions.mockReturnValue({
  userId: 'u1',
  ui: { canEditDeals: true, canDeleteDeals: true, canManageLeases: true, canCreateTasks: true, canCreateActivities: true, ...ui }
});
const renderPage = () => render(
  <MemoryRouter initialEntries={['/deals/d1']}>
    <Routes>
      <Route path="/deals" element={<p>The pipeline</p>} />
      <Route path="/deals/:id" element={<DealDetail />} />
    </Routes>
  </MemoryRouter>
);
const stage = () => screen.findByRole('combobox', { name: 'Stage of Dana at 3A' });
const pickStage = async (value) => fireEvent.change(await stage(), { target: { value } });

describe('Deal page', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    allow();
    serve();
    window.confirm = jest.fn(() => true);
    api.contactsAPI.getAll.mockResolvedValue({ contacts: [] });
    api.propertiesAPI.getAll.mockResolvedValue({ properties: [] });
    api.unitsAPI.getAll.mockResolvedValue({ units: [] });
    api.tasksAPI.getAll.mockResolvedValue({ tasks: [], pagination: null });
    api.activitiesAPI.getAll.mockResolvedValue({ activities: [], pagination: null });
  });

  test('shows the deal with links to its prospect and property', async () => {
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Dana at 3A' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Dana Whitfield' })).toHaveAttribute('href', '/contacts/c1');
    expect(screen.getByRole('link', { name: 'Harbor View' })).toHaveAttribute('href', '/properties/p1');
    ['3A · $1,850/mo asking', '$22,200', '50%', 'High priority', 'Has a cat', 'Mar 5, 2020 (passed)'].forEach((text) => {
      expect(screen.getByText(text)).toBeInTheDocument();
    });
    [api.tasksAPI, api.activitiesAPI].forEach((client) => {
      expect(client.getAll).toHaveBeenCalledWith({ page: 1, limit: 10, dealId: 'd1' });
    });
  });

  test('a saved stage is kept, and says nothing about a lease before Leased', async () => {
    renderPage();
    await stage();
    serve({ stage: 'showing' });
    await pickStage('showing');
    expect(api.dealsAPI.updateStage).toHaveBeenCalledWith('d1', 'showing');
    await waitFor(async () => expect(await stage()).toHaveAttribute('aria-busy', 'false'));
    expect(await stage()).toHaveValue('showing');
    expect(screen.queryByText(/is marked Leased/)).not.toBeInTheDocument();
  });

  test('a failed stage change says so and goes back to the true stage', async () => {
    renderPage();
    api.dealsAPI.updateStage.mockRejectedValue({ response: { data: { error: 'Failed to update deal stage' } } });
    await pickStage('leased');
    expect(await screen.findByRole('alert')).toHaveTextContent('The stage was not changed. Failed to update deal stage');
    await waitFor(async () => expect(await stage()).toHaveValue('inquiry'));
    expect(screen.queryByText(/is marked Leased/)).not.toBeInTheDocument();
  });

  test.each(['the stage list', 'the edit form'])('reaching Leased through %s offers a filled-in lease', async (how) => {
    renderPage();
    await stage();
    serve({ stage: 'leased', status: 'won' });
    if (how === 'the stage list') {
      await pickStage('leased');
    } else {
      fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
      api.dealsAPI.update.mockResolvedValue({ deal: deal({ stage: 'leased', status: 'won' }) });
      fireEvent.click(screen.getByRole('button', { name: 'Save deal' }));
    }
    fireEvent.click(await screen.findByRole('button', { name: 'Create lease' }));
    expect(JSON.parse(screen.getByTestId('lease-preset').textContent)).toEqual({
      unitId: 'u1', tenantContactId: 'c1', tenantName: 'Dana Whitfield', rentAmount: '1850.00'
    });
    expect(screen.queryByText(/is marked Leased/)).not.toBeInTheDocument();
  });

  test('a lease offered after an edit is filled in from the edited deal', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    const moved = { stage: 'leased', status: 'won', unitId: 'u2', unit: { id: 'u2', label: '4B', marketRent: '2500.00' } };
    api.dealsAPI.update.mockResolvedValue({ deal: deal(moved) });
    let answer;
    api.dealsAPI.getById.mockReturnValue(new Promise((resolve) => { answer = () => resolve({ deal: deal(moved) }); }));
    fireEvent.click(screen.getByRole('button', { name: 'Save deal' }));
    await waitFor(() => expect(api.dealsAPI.getById).toHaveBeenCalledTimes(2));
    expect(screen.queryByText(/is marked Leased/)).not.toBeInTheDocument();
    await act(async () => answer());
    fireEvent.click(await screen.findByRole('button', { name: 'Create lease' }));
    expect(JSON.parse(screen.getByTestId('lease-preset').textContent)).toMatchObject({ unitId: 'u2', rentAmount: '2500.00' });
  });

  test('a lease is not offered from an outdated deal', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    const moved = { stage: 'leased', status: 'won', unitId: 'u2', unit: { id: 'u2', label: '4B', marketRent: '2500.00' } };
    api.dealsAPI.update.mockResolvedValue({ deal: deal(moved) });
    api.dealsAPI.getById.mockRejectedValueOnce({ response: { status: 500, data: {} } });
    fireEvent.click(screen.getByRole('button', { name: 'Save deal' }));
    await screen.findByText(/may be out of date/);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.queryByText(/is marked Leased/)).not.toBeInTheDocument();
    serve(moved);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Create lease' }));
    expect(JSON.parse(screen.getByTestId('lease-preset').textContent)).toMatchObject({ unitId: 'u2', rentAmount: '2500.00' });
  });

  test('a refresh while the form is open does not undo what was typed', async () => {
    renderPage();
    await stage();
    let answer;
    api.dealsAPI.getById.mockReturnValue(new Promise((resolve) => { answer = () => resolve({ deal: deal({ description: 'Has a dog' }) }); }));
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const title = screen.getByLabelText(/Title/);
    fireEvent.change(title, { target: { value: 'Typed meanwhile' } });
    await act(async () => { fireEvent.change(await stage(), { target: { value: 'showing' } }); });
    await act(async () => answer());
    expect(screen.getByText('Has a dog', { selector: 'span' })).toBeInTheDocument();
    expect(title).toHaveValue('Typed meanwhile');
  });

  test('a deleted prospect is not offered as the tenant', async () => {
    const gone = { contact: { id: 'c1', name: 'Dana Whitfield', isActive: false } };
    serve(gone);
    renderPage();
    await stage();
    serve({ ...gone, stage: 'leased' });
    await pickStage('leased');
    fireEvent.click(await screen.findByRole('button', { name: 'Create lease' }));
    const preset = JSON.parse(screen.getByTestId('lease-preset').textContent);
    expect(preset).toEqual({ unitId: 'u1', tenantContactId: '', rentAmount: '1850.00' });
  });

  test('a saved change whose refresh fails keeps the page, and can be refreshed', async () => {
    renderPage();
    await stage();
    api.dealsAPI.getById.mockRejectedValueOnce({ response: { status: 500, data: {} } });
    await pickStage('showing');
    expect(await screen.findByRole('alert')).toHaveTextContent('this page may be out of date');
    expect(screen.getByRole('heading', { name: 'Dana at 3A' })).toBeInTheDocument();
    serve({ stage: 'showing' });
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(async () => expect(await stage()).toHaveValue('showing'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  test('a deal without a property or unit shows a dash for each', async () => {
    serve({ propertyId: null, property: null, unitId: null, unit: null });
    renderPage();
    await stage();
    ['Property', 'Unit'].forEach((label) => expect(screen.getByText(label).nextSibling).toHaveTextContent(/^—$/));
  });

  test('a deleted property has no link', async () => {
    serve({ property: { id: 'p1', name: 'Harbor View', isActive: false } });
    renderPage();
    expect(await screen.findByText('Harbor View (deleted)')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Harbor/ })).not.toBeInTheDocument();
  });

  test('editing a deal that was already Leased does not offer a lease again', async () => {
    serve({ stage: 'leased', status: 'won' });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    api.dealsAPI.update.mockResolvedValue({ deal: deal({ stage: 'leased', status: 'won' }) });
    fireEvent.click(screen.getByRole('button', { name: 'Save deal' }));
    await waitFor(() => expect(api.dealsAPI.getById).toHaveBeenCalledTimes(2));
    expect(screen.queryByText(/is marked Leased/)).not.toBeInTheDocument();
  });

  test('a task or activity added here belongs to the deal and its prospect', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'New task' }));
    const task = within(screen.getByRole('dialog'));
    expect(task.getByText('Dana at 3A')).toBeInTheDocument();
    fireEvent.change(task.getByLabelText(/Title/), { target: { value: 'Send the lease' } });
    fireEvent.click(task.getByRole('button', { name: 'Create task' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.tasksAPI.create).toHaveBeenCalledWith(expect.objectContaining({ title: 'Send the lease', dealId: 'd1', contactId: 'c1' }));

    fireEvent.click(screen.getByRole('button', { name: 'Log activity' }));
    const activity = within(screen.getByRole('dialog'));
    fireEvent.change(activity.getByLabelText(/Summary/), { target: { value: 'Showed 3A' } });
    fireEvent.click(activity.getByRole('button', { name: 'Log activity' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.activitiesAPI.create).toHaveBeenCalledWith(expect.objectContaining({ summary: 'Showed 3A', dealId: 'd1', contactId: 'c1' }));
  });

  test('a prospect who was deleted has no link', async () => {
    serve({ contact: { id: 'c1', name: 'Dana Whitfield', isActive: false } });
    renderPage();
    expect(await screen.findByText('Dana Whitfield (deleted)')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Dana/ })).not.toBeInTheDocument();
  });

  test('deleting goes back to the pipeline, unless it is refused', async () => {
    api.dealsAPI.delete.mockRejectedValueOnce({ response: { data: { error: 'Failed to delete deal' } } });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to delete deal');
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('The pipeline')).toBeInTheDocument();
  });

  test('someone who can only look gets the stage as text and nothing to change', async () => {
    allow({ canEditDeals: false, canDeleteDeals: false, canCreateTasks: false, canCreateActivities: false });
    renderPage();
    expect(await screen.findByText('Inquiry')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  test('a deal that is not there says so; any other failure can be retried', async () => {
    api.dealsAPI.getById.mockRejectedValueOnce({ response: { status: 500, data: { error: 'Internal server error' } } });
    renderPage();
    api.dealsAPI.getById.mockRejectedValueOnce({ response: { status: 404, data: { error: 'Deal not found' } } });
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('This deal does not exist or was removed.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });
});
