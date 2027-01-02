import React, { useEffect, useState } from 'react';
import { tasksAPI, usersAPI } from '../../utils/api';
import { usePermissions } from '../../hooks/usePermissions';
import { PRIORITY_LABELS, TASK_STATUS_LABELS } from '../../utils/format';
import FormModal from '../common/FormModal';
import Field from '../common/Field';
import { ContactPicker } from '../common/RecordPickers';

const EMPTY = { title: '', description: '', priority: 'medium', status: 'pending', dueDate: '', contactId: '' };

/**
 * Create or edit a task.
 *  - `task`: edit this task.
 *  - `preset`: for a new task, start with { contactId, contactName, dealId, dealTitle }.
 */
const TaskFormModal = ({ isOpen, onClose, onSaved, task = null, preset = null }) => {
  const { ui, userId } = usePermissions();
  const canAssign = Boolean(ui.canAssignTasks);
  const [form, setForm] = useState({ ...EMPTY, assignedUserId: '' });
  const [users, setUsers] = useState([]);
  const [usersFailed, setUsersFailed] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setForm(task
      ? Object.fromEntries([...Object.keys(EMPTY), 'assignedUserId'].map((key) => [key, task[key] ?? '']))
      : { ...EMPTY, contactId: preset?.contactId || '', assignedUserId: userId });
    // `preset` is read once, when the dialog opens. Callers build it inline, so
    // depending on it would reset the form on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
    // The deal cannot be changed here. Leaving it out of an update keeps it.
    const { assignedUserId, ...data } = form;
    if (canAssign) data.assignedUserId = assignedUserId;
    if (task) await tasksAPI.update(task.id, data);
    else await tasksAPI.create(preset?.dealId ? { ...data, dealId: preset.dealId } : data);
    await onSaved();
  };

  // The current assignee may be missing from the list, e.g. after being
  // deactivated. Without their own option the select would show someone else.
  const assignee = task ? { id: task.assignedUserId, name: task.assignedUser?.name || 'Current assignee' } : { id: userId, name: 'Me' };
  const people = users.some((user) => user.id === assignee.id) ? users : [assignee, ...users];

  const dealTitle = task ? task.deal?.title : preset?.dealTitle;

  return (
    <FormModal isOpen={isOpen} onClose={onClose} onSubmit={submit} title={task ? 'Edit task' : 'New task'} submitLabel={task ? 'Save task' : 'Create task'}>
      {dealTitle && <p className="text-sm text-gray-600">For the deal <span className="font-medium text-gray-900">{dealTitle}</span></p>}
      <Field label="Title" required value={form.title} onChange={set('title')} maxLength={255} placeholder="e.g. Call about the lease renewal" />
      <Field label="Description" as="textarea" rows={3} value={form.description} onChange={set('description')} maxLength={2000} />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Field label="Priority" as="select" value={form.priority} onChange={set('priority')}>
          {Object.entries(PRIORITY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Field>
        <Field label="Status" as="select" value={form.status} onChange={set('status')}>
          {Object.entries(TASK_STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Field>
        <Field label="Due date" type="date" value={form.dueDate} onChange={set('dueDate')} />
        {canAssign && (
          <Field label="Assigned to" as="select" value={form.assignedUserId} onChange={set('assignedUserId')}
            hint={usersFailed ? 'The list of people could not be loaded.' : undefined}>
            {people.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}
          </Field>
        )}
      </div>
      <ContactPicker label="Contact" value={form.contactId} selectedLabel={task ? task.contact?.name : preset?.contactName}
        onChange={(id) => setForm((current) => ({ ...current, contactId: id }))} />
    </FormModal>
  );
};

export default TaskFormModal;
