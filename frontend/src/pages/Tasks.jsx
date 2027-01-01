import React, { useEffect, useState } from 'react';
import { PlusIcon, MagnifyingGlassIcon, ClipboardDocumentListIcon, PencilIcon, TrashIcon } from '@heroicons/react/24/outline';
import { tasksAPI, usersAPI } from '../utils/api';
import { usePermissions } from '../hooks/usePermissions';
import { usePagedList, useDebounced } from '../hooks/usePagedList';
import { formatDate, daysUntil, errorMessage, PRIORITY_LABELS } from '../utils/format';
import { PRIORITY_TONES } from '../utils/tones';
import Badge from '../components/common/Badge';
import { Spinner, LoadError, EmptyState } from '../components/common/Loading';
import FormModal from '../components/common/FormModal';
import Field from '../components/common/Field';
import Pagination from '../components/common/Pagination';
import { ContactPicker } from '../components/common/RecordPickers';

const STATUS_LABELS = { pending: 'Not started', in_progress: 'In progress', completed: 'Completed', cancelled: 'Cancelled' };
const isFinished = (task) => task.status === 'completed' || task.status === 'cancelled';

const EMPTY = { title: '', description: '', priority: 'medium', status: 'pending', dueDate: '', contactId: '' };

const TaskFormModal = ({ isOpen, onClose, onSaved, task = null, userId, canAssign }) => {
  const [form, setForm] = useState({ ...EMPTY, assignedUserId: '' });
  const [users, setUsers] = useState([]);
  const [usersFailed, setUsersFailed] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setForm(task
      ? Object.fromEntries([...Object.keys(EMPTY), 'assignedUserId'].map((key) => [key, task[key] ?? '']))
      : { ...EMPTY, assignedUserId: userId });
  }, [isOpen, task, userId]);

  // Only managers and admins may read the user list.
  useEffect(() => {
    if (!isOpen || !canAssign) return;
    setUsersFailed(false);
    usersAPI.getAll({ isActive: true, limit: 100 })
      .then((res) => setUsers(res.users || []))
      .catch(() => { setUsers([]); setUsersFailed(true); });
  }, [isOpen, canAssign]);

  const set = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  const submit = async () => {
    // The deal link is not on this form. Leaving it out of the request keeps it.
    const { assignedUserId, ...data } = form;
    if (canAssign) data.assignedUserId = assignedUserId;
    if (task) await tasksAPI.update(task.id, data);
    else await tasksAPI.create(data);
    onSaved();
  };

  // The current assignee may be missing from the list, e.g. after being
  // deactivated. Without their own option the select would show someone else.
  const assignee = task ? { id: task.assignedUserId, name: task.assignedUser?.name || 'Current assignee' } : { id: userId, name: 'Me' };
  const people = users.some((user) => user.id === assignee.id) ? users : [assignee, ...users];

  return (
    <FormModal isOpen={isOpen} onClose={onClose} onSubmit={submit} title={task ? 'Edit task' : 'New task'} submitLabel={task ? 'Save task' : 'Create task'}>
      <Field label="Title" required value={form.title} onChange={set('title')} maxLength={255} placeholder="e.g. Call about the lease renewal" />
      <Field label="Description" as="textarea" rows={3} value={form.description} onChange={set('description')} maxLength={2000} />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Field label="Priority" as="select" value={form.priority} onChange={set('priority')}>
          {Object.entries(PRIORITY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Field>
        <Field label="Status" as="select" value={form.status} onChange={set('status')}>
          {Object.entries(STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Field>
        <Field label="Due date" type="date" value={form.dueDate} onChange={set('dueDate')} />
        {canAssign && (
          <Field label="Assigned to" as="select" value={form.assignedUserId} onChange={set('assignedUserId')}
            hint={usersFailed ? 'The list of people could not be loaded.' : undefined}>
            {people.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}
          </Field>
        )}
      </div>
      <ContactPicker label="Contact" value={form.contactId} selectedLabel={task?.contact?.name}
        onChange={(id) => setForm((current) => ({ ...current, contactId: id }))} />
    </FormModal>
  );
};

const STATUS_FILTERS = [
  { id: 'active', label: 'To do' },
  { id: 'completed', label: 'Completed' },
  { id: '', label: 'All' },
];
const OWNER_FILTERS = [
  { id: 'mine', label: 'Mine' },
  { id: 'everyone', label: 'Everyone' },
];

const Pills = ({ label, options, value, onChange }) => (
  <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
    {options.map((option) => (
      <button key={option.id} type="button" aria-pressed={value === option.id} onClick={() => onChange(option.id)}
        className={`px-3 py-1.5 rounded-full text-sm font-medium border ${value === option.id ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}>
        {option.label}
      </button>
    ))}
  </div>
);

const DueDate = ({ task }) => {
  if (!task.dueDate) return null;
  const days = isFinished(task) ? null : daysUntil(task.dueDate);
  if (days !== null && days < 0) return <span className="font-medium text-red-700">Due {formatDate(task.dueDate)} (overdue)</span>;
  if (days === 0) return <span className="font-medium text-orange-700">Due today</span>;
  return <span>Due {formatDate(task.dueDate)}</span>;
};

const emptyMessage = ({ searching, status, mine }) => {
  if (searching) return { title: 'No tasks match', text: status ? 'Try a different search, or look under All.' : 'Try a different search.' };
  if (status === 'active') {
    return { title: 'Nothing to do', text: mine ? 'You have no unfinished tasks.' : 'There are no unfinished tasks.' };
  }
  if (status === 'completed') {
    return { title: 'No completed tasks', text: mine ? 'Tasks assigned to you appear here once they are completed.' : 'Tasks appear here once they are completed.' };
  }
  return mine
    ? { title: 'No tasks of yours', text: 'Tasks assigned to you appear here.' }
    : { title: 'No tasks yet', text: 'Tasks appear here as they are added.' };
};

const Tasks = () => {
  const { ui, userId } = usePermissions();
  const [searchText, setSearchText] = useState('');
  const [status, setStatus] = useState('active');
  const [owner, setOwner] = useState('everyone');
  const [actionError, setActionError] = useState('');
  const [dialog, setDialog] = useState(null); // { task } to edit, {} for a new one

  const search = useDebounced(searchText);
  const mine = owner === 'mine';
  const list = usePagedList(tasksAPI.getAll, { search, status, assignedUserId: mine ? userId : '' }, { key: 'tasks' });

  const change = async (action) => {
    setActionError('');
    try {
      await action();
      await list.reload();
    } catch (error) {
      setActionError(errorMessage(error));
    }
  };

  const complete = (task) => change(() => tasksAPI.complete(task.id));
  // Fields left out of an update keep their value; the title is always required.
  const reopen = (task) => change(() => tasksAPI.update(task.id, { title: task.title, status: 'pending' }));
  const remove = (task) => {
    if (window.confirm(`Delete "${task.title}"?`)) change(() => tasksAPI.delete(task.id));
  };

  const empty = emptyMessage({ searching: Boolean(search.trim()), status, mine });

  return (
    <div className="space-y-6">
      <div className="sm:flex sm:items-center">
        <div className="sm:flex-auto">
          <h1 className="text-2xl font-bold text-gray-900">Tasks</h1>
          <p className="mt-2 text-sm text-gray-700">Follow-ups and jobs for you and your team, soonest due first.</p>
        </div>
        {ui.canCreateTasks && (
          <div className="mt-4 sm:mt-0 sm:ml-16 sm:flex-none">
            <button type="button" className="btn-primary inline-flex items-center" onClick={() => setDialog({})}>
              <PlusIcon className="h-4 w-4 mr-2" aria-hidden="true" />New task
            </button>
          </div>
        )}
      </div>

      <div className="space-y-4">
        <div className="relative">
          <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" aria-hidden="true" />
          <input type="search" aria-label="Search tasks" placeholder="Search by task or contact…" className="input-field pl-10"
            value={searchText} onChange={(event) => setSearchText(event.target.value)} />
        </div>
        <div className="flex flex-wrap justify-between gap-x-6 gap-y-3">
          <Pills label="Filter by status" options={STATUS_FILTERS} value={status} onChange={setStatus} />
          <Pills label="Whose tasks" options={OWNER_FILTERS} value={owner} onChange={setOwner} />
        </div>
      </div>

      {actionError && <div role="alert" className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">{actionError}</div>}

      {list.error ? <LoadError message={list.error} onRetry={list.reload} /> : list.loading ? <Spinner label="Loading tasks" /> : (
        <>
          <div className="card">
            {list.items.length === 0 ? (
              <EmptyState icon={ClipboardDocumentListIcon} title={empty.title}>{empty.text}</EmptyState>
            ) : (
              <ul className="divide-y divide-gray-200">
                {list.items.map((task) => (
                  <li key={task.id} className="py-4 sm:flex sm:items-start sm:justify-between gap-6">
                    <div className="min-w-0 break-words">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="min-w-0 text-sm font-semibold text-gray-900">{task.title}</h2>
                        <Badge tone={PRIORITY_TONES[task.priority]}>{PRIORITY_LABELS[task.priority]}</Badge>
                        {task.status === 'in_progress' && <Badge tone="blue">In progress</Badge>}
                        {task.status === 'cancelled' && <Badge>Cancelled</Badge>}
                      </div>
                      {task.description && <p className="mt-1 text-sm text-gray-700">{task.description}</p>}
                      <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">
                        <DueDate task={task} />
                        {task.status === 'completed' && task.completedAt && <span>Completed {formatDate(task.completedAt)}</span>}
                        {task.assignedUser && <span>Assigned to {task.assignedUser.name}</span>}
                        {task.contact && <span>Contact: {task.contact.name}</span>}
                        {task.deal && <span>Deal: {task.deal.title}</span>}
                      </p>
                    </div>
                    {(ui.canEditTasks || ui.canDeleteTasks) && (
                      <div className="mt-3 sm:mt-0 flex items-center gap-3 flex-none text-sm">
                        {ui.canEditTasks && (
                          <>
                            {isFinished(task) ? (
                              <button type="button" className="text-blue-600 hover:text-blue-800 font-medium" aria-label={`Reopen ${task.title}`} onClick={() => reopen(task)}>Reopen</button>
                            ) : (
                              <button type="button" className="text-green-700 hover:text-green-900 font-medium" aria-label={`Complete ${task.title}`} onClick={() => complete(task)}>Complete</button>
                            )}
                            <button type="button" className="text-gray-500 hover:text-gray-700" aria-label={`Edit ${task.title}`} onClick={() => setDialog({ task })}>
                              <PencilIcon className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </>
                        )}
                        {ui.canDeleteTasks && (
                          <button type="button" className="text-gray-500 hover:text-red-700" aria-label={`Delete ${task.title}`} onClick={() => remove(task)}>
                            <TrashIcon className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <Pagination pagination={list.pagination} onPage={list.setPage} noun={['task', 'tasks']} />
        </>
      )}

      <TaskFormModal isOpen={dialog !== null} task={dialog?.task || null} userId={userId} canAssign={Boolean(ui.canAssignTasks)}
        onClose={() => setDialog(null)} onSaved={() => { setDialog(null); list.reload(); }} />
    </div>
  );
};

export default Tasks;
