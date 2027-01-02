import React from 'react';
import { PencilIcon, TrashIcon } from '@heroicons/react/24/outline';
import { tasksAPI } from '../../utils/api';
import { usePermissions } from '../../hooks/usePermissions';
import { formatDate, daysUntil, errorMessage, PRIORITY_LABELS } from '../../utils/format';
import { PRIORITY_TONES } from '../../utils/tones';
import Badge from '../common/Badge';
import RecordLink from '../common/RecordLink';

const isFinished = (task) => task.status === 'completed' || task.status === 'cancelled';

const DueDate = ({ task }) => {
  if (!task.dueDate) return null;
  const days = isFinished(task) ? null : daysUntil(task.dueDate);
  if (days !== null && days < 0) return <span className="font-medium text-red-700">Due {formatDate(task.dueDate)} (overdue)</span>;
  if (days === 0) return <span className="font-medium text-orange-700">Due today</span>;
  return <span>Due {formatDate(task.dueDate)}</span>;
};

/**
 * Tasks with the buttons to complete, reopen, edit and delete them.
 *  - `onEdit(task)`: open the form.
 *  - `onChanged()`: after a change was saved; reload the tasks.
 *  - `onError(message)`: why a change was refused, or '' when one starts.
 *  - `hide`: 'contact' or 'deal', on that record's own page.
 *  - `heading`: the element for each title, to fit the page around it.
 */
const TaskItems = ({ tasks, onEdit, onChanged, onError, hide, heading: Heading = 'h2' }) => {
  const { ui } = usePermissions();

  const change = async (action) => {
    onError('');
    try {
      await action();
      await onChanged();
    } catch (error) {
      onError(errorMessage(error));
    }
  };

  const complete = (task) => change(() => tasksAPI.complete(task.id));
  // Fields left out of an update keep their value; the title is always required.
  const reopen = (task) => change(() => tasksAPI.update(task.id, { title: task.title, status: 'pending' }));
  const remove = (task) => {
    if (window.confirm(`Delete "${task.title}"?`)) change(() => tasksAPI.delete(task.id));
  };

  return (
    <ul className="divide-y divide-gray-200">
      {tasks.map((task) => (
        <li key={task.id} className="py-4 sm:flex sm:items-start sm:justify-between gap-6">
          <div className="min-w-0 break-words">
            <div className="flex items-center gap-2 flex-wrap">
              <Heading className="min-w-0 text-sm font-semibold text-gray-900">{task.title}</Heading>
              <Badge tone={PRIORITY_TONES[task.priority]}>{PRIORITY_LABELS[task.priority]}</Badge>
              {task.status === 'in_progress' && <Badge tone="blue">In progress</Badge>}
              {task.status === 'cancelled' && <Badge>Cancelled</Badge>}
            </div>
            {task.description && <p className="mt-1 text-sm text-gray-700">{task.description}</p>}
            <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">
              <DueDate task={task} />
              {task.status === 'completed' && task.completedAt && <span>Completed {formatDate(task.completedAt)}</span>}
              {task.assignedUser && <span>Assigned to {task.assignedUser.name}</span>}
              {hide !== 'contact' && task.contact && <span>Contact: <RecordLink to="contacts" record={task.contact} /></span>}
              {hide !== 'deal' && task.deal && <span>Deal: <RecordLink to="deals" record={task.deal} /></span>}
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
                  <button type="button" className="text-gray-500 hover:text-gray-700" aria-label={`Edit ${task.title}`} onClick={() => onEdit(task)}>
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
  );
};

export default TaskItems;
