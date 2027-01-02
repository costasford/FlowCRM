import React, { useState } from 'react';
import { PlusIcon, MagnifyingGlassIcon, ClipboardDocumentListIcon } from '@heroicons/react/24/outline';
import { tasksAPI } from '../utils/api';
import { usePermissions } from '../hooks/usePermissions';
import { usePagedList, useDebounced } from '../hooks/usePagedList';
import { useAddressFilters, useKeepInAddress } from '../hooks/useListAddress';
import { Spinner, LoadError, EmptyState } from '../components/common/Loading';
import Pagination from '../components/common/Pagination';
import TaskFormModal from '../components/tasks/TaskFormModal';
import TaskItems from '../components/tasks/TaskItems';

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

const FILTER_DEFAULTS = { search: '', status: 'active', owner: 'everyone' };
const FILTER_CHOICES = { status: STATUS_FILTERS.map(({ id }) => id), owner: OWNER_FILTERS.map(({ id }) => id) };

const Tasks = () => {
  const { ui, userId } = usePermissions();
  const kept = useAddressFilters(FILTER_DEFAULTS, FILTER_CHOICES);
  const [searchText, setSearchText] = useState(kept.search);
  const [status, setStatus] = useState(kept.status);
  const [owner, setOwner] = useState(kept.owner);
  const [actionError, setActionError] = useState('');
  const [dialog, setDialog] = useState(null); // { task } to edit, {} for a new one

  const search = useDebounced(searchText);
  const mine = owner === 'mine';
  const list = usePagedList(tasksAPI.getAll, { search, status, assignedUserId: mine ? userId : '' }, { key: 'tasks', startPage: kept.page });
  useKeepInAddress({ search, status, owner, page: list.page }, FILTER_DEFAULTS);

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
              <TaskItems tasks={list.items} onEdit={(task) => setDialog({ task })} onChanged={list.reload} onError={setActionError} />
            )}
          </div>
          <Pagination pagination={list.pagination} onPage={list.setPage} noun={['task', 'tasks']} />
        </>
      )}

      <TaskFormModal isOpen={dialog !== null} task={dialog?.task || null}
        onClose={() => setDialog(null)} onSaved={async () => { await list.reload(); setDialog(null); }} />
    </div>
  );
};

export default Tasks;
