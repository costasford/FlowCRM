import React, { useState } from 'react';
import { PlusIcon } from '@heroicons/react/24/outline';
import { tasksAPI } from '../../utils/api';
import { usePermissions } from '../../hooks/usePermissions';
import { usePagedList } from '../../hooks/usePagedList';
import { ActionError, ListSection } from '../common/RecordPage';
import TaskFormModal from './TaskFormModal';
import TaskItems from './TaskItems';

/**
 * The tasks of one contact or deal, unfinished ones first. `filter` is
 * { contactId } or { dealId }; `preset` starts a new task's form; `hide` is the
 * link that would lead back to this same page.
 */
const TaskSection = ({ filter, preset, hide }) => {
  const { ui } = usePermissions();
  const list = usePagedList(tasksAPI.getAll, filter, { key: 'tasks', limit: 10 });
  const [dialog, setDialog] = useState(null); // { task } to edit, {} for a new one
  const [actionError, setActionError] = useState('');

  return (
    <>
      <ListSection id="tasks" title="Tasks" list={list} noun={['task', 'tasks']} empty="No tasks yet."
        action={ui.canCreateTasks && (
          <button type="button" className="btn-secondary inline-flex items-center text-sm" onClick={() => setDialog({})}>
            <PlusIcon className="h-4 w-4 mr-2" aria-hidden="true" />New task
          </button>
        )}>
        {actionError && <div className="mb-6"><ActionError>{actionError}</ActionError></div>}
        {/* The rows' own padding would leave a gap at both ends of the card. */}
        <div className="-my-4">
          <TaskItems tasks={list.items} heading="h3" hide={hide} onEdit={(task) => setDialog({ task })} onChanged={list.reload} onError={setActionError} />
        </div>
      </ListSection>
      <TaskFormModal isOpen={dialog !== null} task={dialog?.task || null} preset={preset} onClose={() => setDialog(null)}
        onSaved={async () => { await list.reload(); setDialog(null); setActionError(''); }} />
    </>
  );
};

export default TaskSection;
