import React from 'react';
import { render, screen, fireEvent, waitFor, within, act } from '@testing-library/react';
import { MemoryRouter, Route, Routes, Link } from 'react-router-dom';
import ContactDetail from '../../pages/ContactDetail';
import * as api from '../../utils/api';
import { usePermissions } from '../../hooks/usePermissions';

jest.mock('../../utils/api');
jest.mock('../../hooks/usePermissions');

const grace = {
  id: 'c1', name: 'Grace Kim', email: 'grace@example.com', phone: '555-0100', type: 'tenant', companyName: 'Kim Design', position: 'Founder',
  notes: 'Prefers texts', lastContacted: null, createdAt: '2026-12-20T18:00:00Z', isActive: true
};
const property = { id: 'p1', name: 'Harbor View' };
const answer = (key, items, pagination = {}) => ({ [key]: items, pagination: { currentPage: 1, totalPages: 1, totalCount: items.length, limit: 10, ...pagination } });
const allow = (ui = {}, canEdit = true) => usePermissions.mockReturnValue({
  userId: 'u1', canEditRecord: () => canEdit,
  ui: { canDeleteContacts: true, canCreateDeals: true, canCreateTasks: true, canEditTasks: true, canDeleteTasks: true, canCreateActivities: true, ...ui }
});
const renderPage = (id = 'c1') => render(
  <MemoryRouter initialEntries={[`/contacts/${id}`]}>
    <Link to="/contacts/c2">Someone else</Link>
    <Routes>
      <Route path="/contacts" element={<p>The contact list</p>} />
      <Route path="/contacts/:id" element={<ContactDetail />} />
    </Routes>
  </MemoryRouter>
);
const section = async (name) => within(await screen.findByRole('region', { name }));

describe('Contact page', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    allow();
    window.confirm = jest.fn(() => true);
    api.contactsAPI.getById.mockResolvedValue({ contact: grace });
    api.contactsAPI.getAll.mockResolvedValue({ contacts: [] });
    api.leasesAPI.getAll.mockResolvedValue(answer('leases', []));
    api.propertiesAPI.getAll.mockResolvedValue(answer('properties', []));
    api.maintenanceAPI.getAll.mockResolvedValue(answer('requests', []));
    api.dealsAPI.getAll.mockResolvedValue(answer('deals', []));
    api.tasksAPI.getAll.mockResolvedValue(answer('tasks', []));
    api.activitiesAPI.getAll.mockResolvedValue(answer('activities', []));
  });

  test('shows who they are, and asks each list for this contact only', async () => {
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Grace Kim' })).toBeInTheDocument();
    expect(screen.getByText('Founder · Kim Design')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'grace@example.com' })).toHaveAttribute('href', 'mailto:grace@example.com');
    expect(screen.getByRole('link', { name: '555-0100' })).toHaveAttribute('href', 'tel:555-0100');
    expect(screen.getByText('Prefers texts')).toBeInTheDocument();
    expect(screen.getByText('Not recorded')).toBeInTheDocument();

    const first = { page: 1, limit: 10 };
    expect(api.leasesAPI.getAll).toHaveBeenCalledWith({ ...first, tenantContactId: 'c1' });
    expect(api.propertiesAPI.getAll).toHaveBeenCalledWith({ ...first, ownerContactId: 'c1' });
    [api.maintenanceAPI, api.dealsAPI, api.tasksAPI, api.activitiesAPI].forEach((client) => {
      expect(client.getAll).toHaveBeenCalledWith({ ...first, contactId: 'c1' });
    });
  });

  test('lists that do not apply to them are left out; the others say they are empty', async () => {
    renderPage();
    expect(await screen.findByText('No deals yet.')).toBeInTheDocument();
    expect(await screen.findByText('No tasks yet.')).toBeInTheDocument();
    expect(await screen.findByText('Nothing logged yet.')).toBeInTheDocument();
    ['Leases', 'Properties owned', 'Maintenance'].forEach((name) => {
      expect(screen.queryByRole('region', { name })).not.toBeInTheDocument();
    });
  });

  test('shows their leases, properties, deals and maintenance, with links', async () => {
    api.leasesAPI.getAll.mockResolvedValue(answer('leases', [
      { id: 'l1', status: 'active', rentAmount: '1800.00', startDate: '2026-03-01', endDate: null, unit: { id: 'u1', label: '3A', property } }]));
    api.propertiesAPI.getAll.mockResolvedValue(answer('properties', [{ id: 'p2', name: 'Mill Court', city: 'Oakland', state: 'CA' }]));
    api.dealsAPI.getAll.mockResolvedValue(answer('deals', [{ id: 'd1', title: 'Grace at 4B', stage: 'showing', value: '24000.00', property, unit: { id: 'u2', label: '4B' } }]));
    api.maintenanceAPI.getAll.mockResolvedValue(answer('requests', [
      { id: 'm1', title: 'Leaking tap', status: 'open', createdAt: '2026-12-20T18:00:00Z', requestedByContactId: 'c1', vendorContactId: 'c9', property, unit: { id: 'u1', label: '3A' } }]));
    renderPage();

    const leases = await section('Leases');
    expect(leases.getByRole('link', { name: 'Harbor View' })).toHaveAttribute('href', '/properties/p1');
    expect(leases.getByText('$1,800/mo')).toBeInTheDocument();
    expect(leases.getByText(/month-to-month/)).toBeInTheDocument();
    expect((await section('Properties owned')).getByRole('link', { name: 'Mill Court' })).toHaveAttribute('href', '/properties/p2');
    const deals = await section('Deals');
    expect(deals.getByRole('link', { name: 'Grace at 4B' })).toHaveAttribute('href', '/deals/d1');
    expect(deals.getByText('Showing')).toBeInTheDocument();
    expect((await section('Maintenance')).getByText(/reported by them · opened Dec 20, 2026/)).toBeInTheDocument();
  });

  test('one list that fails can be retried and leaves the rest of the page alone', async () => {
    api.leasesAPI.getAll.mockRejectedValueOnce({ response: { data: { error: 'Server is restarting' } } });
    renderPage();
    const leases = await section('Leases');
    expect(leases.getByRole('alert')).toHaveTextContent('Server is restarting');
    expect(screen.getByRole('heading', { name: 'Grace Kim' })).toBeInTheDocument();
    fireEvent.click(leases.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Leases' })).not.toBeInTheDocument());
  });

  test('logging a call starts with this contact and refreshes when they were last contacted', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Log activity' }));
    const form = within(screen.getByRole('dialog'));
    expect(form.getByLabelText('Who with')).toHaveValue('Grace Kim');
    fireEvent.change(form.getByLabelText('Type'), { target: { value: 'call' } });
    fireEvent.change(form.getByLabelText(/Summary/), { target: { value: 'Agreed a visit' } });
    api.contactsAPI.getById.mockResolvedValue({ contact: { ...grace, lastContacted: '2027-01-02T18:00:00Z' } });
    fireEvent.click(form.getByRole('button', { name: 'Log activity' }));

    expect(await screen.findByText('Jan 2, 2027')).toBeInTheDocument();
    expect(api.activitiesAPI.create).toHaveBeenCalledWith(expect.objectContaining({ type: 'call', summary: 'Agreed a visit', contactId: 'c1' }));
    expect(api.activitiesAPI.create.mock.calls[0][0]).not.toHaveProperty('dealId');
    expect(api.activitiesAPI.getAll).toHaveBeenCalledTimes(2);
  });

  test.each([
    ['New task', 'Contact', 'Create task', 'tasksAPI'],
    ['New deal', 'Prospect', 'Create deal', 'dealsAPI'],
  ])('%s starts with this contact', async (button, field, submit, client) => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: button }));
    const form = within(screen.getByRole('dialog'));
    expect(form.getByLabelText(field)).toHaveValue('Grace Kim');
    fireEvent.change(form.getByLabelText(/Title/), { target: { value: 'Something new' } });
    fireEvent.click(form.getByRole('button', { name: submit }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api[client].create).toHaveBeenCalledWith(expect.objectContaining({ title: 'Something new', contactId: 'c1' }));
    expect(api[client].getAll).toHaveBeenCalledTimes(2);
  });

  test('a task can be completed here, and a refusal says why', async () => {
    api.tasksAPI.getAll.mockResolvedValue(answer('tasks', [{ id: 't1', title: 'Send the forms', priority: 'high', status: 'pending', contact: { id: 'c1', name: 'Grace Kim' } }]));
    api.tasksAPI.complete.mockRejectedValueOnce({ response: { data: { error: 'Task not found' } } });
    renderPage();
    const tasks = await section('Tasks');
    const button = await tasks.findByRole('button', { name: 'Complete Send the forms' });
    expect(tasks.queryByText(/Contact:/)).not.toBeInTheDocument(); // it would lead back here
    fireEvent.click(button);
    expect(await tasks.findByRole('alert')).toHaveTextContent('Task not found');
    fireEvent.click(button);
    await waitFor(() => expect(api.tasksAPI.getAll).toHaveBeenCalledTimes(2));
    expect(tasks.queryByRole('alert')).not.toBeInTheDocument();
  });

  test('saving an edit shows the new details', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    const form = within(screen.getByRole('dialog'));
    expect(form.getByLabelText('Notes')).toHaveValue('Prefers texts');
    fireEvent.change(form.getByLabelText('Notes'), { target: { value: 'Prefers calls' } });
    api.contactsAPI.getById.mockResolvedValue({ contact: { ...grace, notes: 'Prefers calls' } });
    fireEvent.click(form.getByRole('button', { name: 'Save contact' }));
    // The form holds the same text, so look only once it has closed.
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('Prefers calls')).toBeInTheDocument();
    expect(api.contactsAPI.update).toHaveBeenCalledWith('c1', expect.objectContaining({ notes: 'Prefers calls', position: 'Founder' }));
  });

  test('deleting goes back to the list, unless it is refused', async () => {
    const reason = 'Grace Kim still has 1 active lease.';
    api.contactsAPI.delete.mockRejectedValueOnce({ response: { status: 409, data: { error: reason } } });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(reason);
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText('The contact list')).toBeInTheDocument();
  });

  test('someone who can only look gets nothing to change', async () => {
    allow({ canCreateDeals: false, canCreateTasks: false, canCreateActivities: false, canDeleteContacts: false }, false);
    renderPage();
    await screen.findByText('Nothing logged yet.');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  test.each([404, 400])('a contact that is not there (%i) says so, and no lists are requested', async (status) => {
    api.contactsAPI.getById.mockRejectedValue({ response: { status, data: { error: 'Invalid value' } } });
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('This contact does not exist or was removed.');
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'All contacts' })).toHaveAttribute('href', '/contacts');
    expect(api.tasksAPI.getAll).not.toHaveBeenCalled();
  });

  test('moving on to another contact never shows one under the name of the other', async () => {
    api.tasksAPI.getAll.mockResolvedValue(answer('tasks', [{ id: 't1', title: 'Send the forms', priority: 'high', status: 'pending' }]));
    renderPage();
    await screen.findByText('Send the forms');
    let arrive;
    api.contactsAPI.getById.mockReturnValue(new Promise((resolve) => { arrive = resolve; }));
    api.tasksAPI.getAll.mockReturnValue(new Promise(() => {}));
    fireEvent.click(screen.getByRole('link', { name: 'Someone else' }));
    expect(screen.queryByText('Grace Kim')).not.toBeInTheDocument();
    await act(async () => arrive({ contact: { ...grace, id: 'c2', name: 'Pat Pipes' } }));
    expect(screen.getByRole('heading', { name: 'Pat Pipes' })).toBeInTheDocument();
    expect(screen.queryByText('Send the forms')).not.toBeInTheDocument();
  });

  test('a refresh while the form is open does not undo what was typed', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Log activity' }));
    const activity = within(screen.getByRole('dialog'));
    fireEvent.change(activity.getByLabelText(/Summary/), { target: { value: 'Rang her' } });
    let answer;
    api.contactsAPI.getById.mockReturnValue(new Promise((resolve) => { answer = () => resolve({ contact: { ...grace, lastContacted: '2027-01-01T18:00:00Z' } }); }));
    fireEvent.click(activity.getByRole('button', { name: 'Log activity' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const notes = within(screen.getByRole('dialog')).getByLabelText('Notes');
    fireEvent.change(notes, { target: { value: 'Typed meanwhile' } });
    await act(async () => answer());
    expect(screen.queryByText('Not recorded')).not.toBeInTheDocument();
    expect(notes).toHaveValue('Typed meanwhile');
  });

  test('a saved form stays open until the page has the new details', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    let answer;
    api.contactsAPI.getById.mockReturnValue(new Promise((resolve) => { answer = () => resolve({ contact: { ...grace, notes: 'Has a cat' } }); }));
    fireEvent.click(screen.getByRole('button', { name: 'Save contact' }));
    await waitFor(() => expect(api.contactsAPI.getById).toHaveBeenCalledTimes(2));
    await act(async () => {});
    expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled();
    // Closing it now would leave it to close whatever is open when the answer comes.
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await act(async () => answer());
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    expect(within(screen.getByRole('dialog')).getByLabelText('Notes')).toHaveValue('Has a cat');
  });

  test.each([[true], [false]])('a deal added as Leased offers a lease to those who may write one: %s', async (canManageLeases) => {
    allow({ canManageLeases });
    api.dealsAPI.create.mockResolvedValue({ deal: { id: 'd9', title: 'Grace at 4B', stage: 'leased', contact: grace } });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'New deal' }));
    const form = within(screen.getByRole('dialog'));
    fireEvent.change(form.getByLabelText(/Title/), { target: { value: 'Grace at 4B' } });
    fireEvent.click(form.getByRole('button', { name: 'Create deal' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.queryAllByText(/is marked Leased/)).toHaveLength(canManageLeases ? 1 : 0);
  });

  test('after a save whose refresh fails, editing waits for a good one', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    api.contactsAPI.getById.mockRejectedValueOnce({ response: { status: 500, data: {} } });
    fireEvent.click(screen.getByRole('button', { name: 'Save contact' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Anything you saved is kept.');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Edit' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Edit' })).toBeEnabled());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  test('an edited task reopens with its new values, however slow the list is', async () => {
    const task = { id: 't1', title: 'Send the lease', status: 'pending', priority: 'medium', dueDate: '2027-02-01', assignedUserId: 'u1' };
    api.tasksAPI.getAll.mockResolvedValue(answer('tasks', [task]));
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Send the lease' }));
    let reply;
    api.tasksAPI.getAll.mockReturnValue(new Promise((resolve) => { reply = () => resolve(answer('tasks', [{ ...task, title: 'Send the addendum' }])); }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^Save/ }));
    await waitFor(() => expect(api.tasksAPI.getAll).toHaveBeenCalledTimes(2));
    await act(async () => {});
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await act(async () => reply());
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Edit Send the addendum' })).toBeInTheDocument();
  });

  test('the tab carries their name while the page is open', async () => {
    document.title = 'Contacts · FlowCRM';
    const { unmount } = renderPage();
    await screen.findByRole('heading', { name: 'Grace Kim' });
    expect(document.title).toBe('Grace Kim · FlowCRM');
    unmount();
    expect(document.title).toBe('Contacts · FlowCRM');
  });
});
