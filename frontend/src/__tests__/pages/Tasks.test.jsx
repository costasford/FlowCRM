import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Tasks from '../../pages/Tasks';
import RecentTasks from '../../components/dashboard/RecentTasks';
import { tasksAPI, usersAPI, contactsAPI } from '../../utils/api';
import { usePermissions } from '../../hooks/usePermissions';
import { formatDate, todayISO } from '../../utils/format';

jest.mock('../../utils/api');
jest.mock('../../hooks/usePermissions');

const ME = 'u1';
const task = (overrides = {}) => ({
  id: 't1', title: 'Call about the lease', description: 'Ask about parking', priority: 'high', status: 'pending',
  dueDate: null, completedAt: null, assignedUserId: 'u2', assignedUser: { id: 'u2', name: 'Priya Shah' },
  contactId: 'c1', contact: { id: 'c1', name: 'Dana Whitfield' }, dealId: 'd1', deal: { id: 'd1', title: 'Unit 4B' },
  ...overrides
});
const answer = (tasks, pagination = {}) => tasksAPI.getAll.mockResolvedValue({
  tasks, pagination: { currentPage: 1, totalPages: 1, totalCount: tasks.length, limit: 20, ...pagination }
});
const signInAs = (role) => {
  const manager = role === 'manager';
  usePermissions.mockReturnValue({
    userId: ME,
    ui: { canCreateTasks: true, canEditTasks: true, canDeleteTasks: manager, canAssignTasks: manager }
  });
};
const lastRequest = () => tasksAPI.getAll.mock.calls.at(-1)[0];
const daysFromToday = (days) => {
  const date = new Date(`${todayISO()}T12:00:00`);
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
};
const openTask = async (title = 'Call about the lease') => {
  fireEvent.click(await screen.findByRole('button', { name: `Edit ${title}` }));
  return within(await screen.findByRole('dialog'));
};

describe('Tasks page', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    signInAs('manager');
    answer([task()]);
    usersAPI.getAll.mockResolvedValue({ users: [{ id: ME, name: 'Ana Ruiz' }, { id: 'u2', name: 'Priya Shah' }] });
    contactsAPI.getAll.mockResolvedValue({ contacts: [{ id: 'c2', name: 'Olive Park', type: 'owner' }] });
    tasksAPI.create.mockResolvedValue({});
    tasksAPI.update.mockResolvedValue({});
    tasksAPI.complete.mockResolvedValue({});
    tasksAPI.delete.mockResolvedValue({});
  });
  afterEach(() => jest.restoreAllMocks());

  test('starts with unfinished tasks and shows who and what each is about', async () => {
    render(<Tasks />, { wrapper: MemoryRouter });
    expect(await screen.findByText('Call about the lease')).toBeInTheDocument();
    expect(screen.getByText('High')).toBeInTheDocument();
    expect(screen.getByText('Assigned to Priya Shah')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Dana Whitfield' })).toHaveAttribute('href', '/contacts/c1');
    expect(screen.getByRole('link', { name: 'Unit 4B' })).toHaveAttribute('href', '/deals/d1');
    expect(lastRequest()).toEqual({ page: 1, limit: 20, status: 'active' });
  });

  test('the filters and search are sent to the server', async () => {
    render(<Tasks />, { wrapper: MemoryRouter });
    await screen.findByText('Call about the lease');
    fireEvent.click(screen.getByRole('button', { name: 'Completed' }));
    fireEvent.click(screen.getByRole('button', { name: 'Mine' }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search tasks' }), { target: { value: 'boiler' } });
    await waitFor(() => expect(lastRequest()).toEqual({ page: 1, limit: 20, status: 'completed', assignedUserId: ME, search: 'boiler' }));

    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    fireEvent.click(screen.getByRole('button', { name: 'Everyone' }));
    await waitFor(() => expect(lastRequest()).toEqual({ page: 1, limit: 20, search: 'boiler' }));
  });

  test('later pages can be reached', async () => {
    answer([task()], { totalPages: 2, totalCount: 21 });
    render(<Tasks />, { wrapper: MemoryRouter });
    fireEvent.click(await screen.findByRole('button', { name: 'Next' }));
    await waitFor(() => expect(lastRequest().page).toBe(2));
  });

  test('says which unfinished tasks are overdue or due today', async () => {
    const past = daysFromToday(-1);
    answer([
      task({ id: '1', title: 'Late', dueDate: past }),
      task({ id: '2', title: 'Now', dueDate: daysFromToday(0) }),
      task({ id: '3', title: 'Finished late', dueDate: past, status: 'completed' })
    ]);
    render(<Tasks />, { wrapper: MemoryRouter });
    const row = async (title) => within((await screen.findByText(title)).closest('li'));
    expect((await row('Late')).getByText(`Due ${formatDate(past)} (overdue)`)).toBeInTheDocument();
    expect((await row('Now')).getByText('Due today')).toBeInTheDocument();
    expect((await row('Finished late')).getByText(`Due ${formatDate(past)}`)).toBeInTheDocument();
  });

  test('completing a task refreshes the list', async () => {
    render(<Tasks />, { wrapper: MemoryRouter });
    const button = await screen.findByRole('button', { name: 'Complete Call about the lease' });
    answer([]);
    fireEvent.click(button);
    expect(await screen.findByText('Nothing to do')).toBeInTheDocument();
    expect(tasksAPI.complete).toHaveBeenCalledWith('t1');
  });

  test.each(['completed', 'cancelled'])('a %s task can be reopened', async (status) => {
    answer([task({ status })]);
    render(<Tasks />, { wrapper: MemoryRouter });
    fireEvent.click(await screen.findByRole('button', { name: 'Reopen Call about the lease' }));
    await waitFor(() => expect(tasksAPI.update).toHaveBeenCalledWith('t1', { title: 'Call about the lease', status: 'pending' }));
    expect(screen.queryByRole('button', { name: /^Complete / })).not.toBeInTheDocument();
  });

  test('a failed action says why and keeps the task', async () => {
    tasksAPI.complete.mockRejectedValue({ response: { data: { error: 'Task not found' } } });
    render(<Tasks />, { wrapper: MemoryRouter });
    fireEvent.click(await screen.findByRole('button', { name: /^Complete / }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Task not found');
    expect(screen.getByText('Call about the lease')).toBeInTheDocument();
  });

  test('deleting asks first', async () => {
    const confirm = jest.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    render(<Tasks />, { wrapper: MemoryRouter });
    const button = await screen.findByRole('button', { name: 'Delete Call about the lease' });
    fireEvent.click(button);
    expect(tasksAPI.delete).not.toHaveBeenCalled();
    fireEvent.click(button);
    await waitFor(() => expect(tasksAPI.delete).toHaveBeenCalledWith('t1'));
    expect(confirm).toHaveBeenCalledWith('Delete "Call about the lease"?');
  });

  test('a new task belongs to whoever adds it unless they choose someone else', async () => {
    render(<Tasks />, { wrapper: MemoryRouter });
    fireEvent.click(await screen.findByRole('button', { name: 'New task' }));
    const form = within(await screen.findByRole('dialog'));
    const assignee = form.getByRole('combobox', { name: 'Assigned to' });
    await form.findByRole('option', { name: 'Ana Ruiz' });
    expect(assignee).toHaveValue(ME);

    fireEvent.change(form.getByLabelText(/Title/), { target: { value: 'Order filters' } });
    fireEvent.change(form.getByLabelText('Due date'), { target: { value: '2027-03-05' } });
    fireEvent.change(assignee, { target: { value: 'u2' } });
    fireEvent.change(form.getByLabelText('Contact'), { target: { value: 'oli' } });
    fireEvent.click(await form.findByRole('option', { name: /Olive Park/ }));
    fireEvent.click(form.getByRole('button', { name: 'Create task' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(tasksAPI.create).toHaveBeenCalledWith({
      title: 'Order filters', description: '', priority: 'medium', status: 'pending',
      dueDate: '2027-03-05', contactId: 'c2', assignedUserId: 'u2'
    });
    expect(tasksAPI.getAll).toHaveBeenCalledTimes(2);
  });

  test('editing starts from the saved values and leaves the deal alone', async () => {
    answer([task({ dueDate: '2027-03-05' })]);
    render(<Tasks />, { wrapper: MemoryRouter });
    const form = await openTask();
    expect(form.getByLabelText('Due date')).toHaveValue('2027-03-05');
    expect(form.getByLabelText('Contact')).toHaveValue('Dana Whitfield');
    fireEvent.change(form.getByLabelText('Priority'), { target: { value: 'low' } });
    fireEvent.click(form.getByRole('button', { name: 'Save task' }));

    await waitFor(() => expect(tasksAPI.update).toHaveBeenCalled());
    const [id, data] = tasksAPI.update.mock.calls[0];
    expect(id).toBe('t1');
    expect(data).toMatchObject({ title: 'Call about the lease', priority: 'low', contactId: 'c1', assignedUserId: 'u2' });
    expect(data).not.toHaveProperty('dealId');
  });

  test('an assignee who is no longer active stays selected', async () => {
    answer([task({ assignedUserId: 'gone', assignedUser: { id: 'gone', name: 'Former Colleague' } })]);
    render(<Tasks />, { wrapper: MemoryRouter });
    const form = await openTask();
    await form.findByRole('option', { name: 'Ana Ruiz' });
    expect(form.getByRole('combobox', { name: 'Assigned to' })).toHaveDisplayValue('Former Colleague');
  });

  test('an agent can edit but not delete or reassign, and the user list is never requested', async () => {
    signInAs('agent');
    render(<Tasks />, { wrapper: MemoryRouter });
    const form = await openTask();
    expect(form.queryByLabelText('Assigned to')).not.toBeInTheDocument();
    fireEvent.click(form.getByRole('button', { name: 'Save task' }));

    await waitFor(() => expect(tasksAPI.update).toHaveBeenCalled());
    expect(tasksAPI.update.mock.calls[0][1]).not.toHaveProperty('assignedUserId');
    expect(usersAPI.getAll).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /^Delete / })).not.toBeInTheDocument();
  });

  test('a failed save keeps the form open with the reason', async () => {
    tasksAPI.update.mockRejectedValue({ response: { data: { error: 'Failed to update task' } } });
    render(<Tasks />, { wrapper: MemoryRouter });
    const form = await openTask();
    fireEvent.click(form.getByRole('button', { name: 'Save task' }));
    expect(await form.findByRole('alert')).toHaveTextContent('Failed to update task');
    expect(form.getByLabelText(/Title/)).toHaveValue('Call about the lease');
  });

  test('a failed load can be retried', async () => {
    tasksAPI.getAll.mockRejectedValue({ response: { data: { error: 'Server is restarting' } } });
    render(<Tasks />, { wrapper: MemoryRouter });
    expect(await screen.findByRole('alert')).toHaveTextContent('Server is restarting');
    answer([task()]);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Call about the lease')).toBeInTheDocument();
  });
});

test('the dashboard card shows the due date on its own calendar day', () => {
  const wrongDay = () => 'Mar 4';
  render(<MemoryRouter><RecentTasks tasks={[task({ dueDate: '2027-03-05' })]} formatDate={wrongDay} /></MemoryRouter>);
  expect(screen.getByText('Mar 5, 2027')).toBeInTheDocument();
});
