import React, { useState } from 'react';
import { PlusIcon, MagnifyingGlassIcon, ClockIcon } from '@heroicons/react/24/outline';
import { activitiesAPI } from '../utils/api';
import { usePermissions } from '../hooks/usePermissions';
import { usePagedList, useDebounced } from '../hooks/usePagedList';
import { useAddressFilters, useKeepInAddress } from '../hooks/useListAddress';
import { Spinner, LoadError, EmptyState } from '../components/common/Loading';
import Pagination from '../components/common/Pagination';
import ActivityFormModal from '../components/activities/ActivityFormModal';
import Timeline from '../components/activities/Timeline';
import { ACTIVITY_TYPES } from '../components/activities/activityTypes';

const FILTER_DEFAULTS = { search: '', type: '' };
const FILTER_CHOICES = { type: Object.keys(ACTIVITY_TYPES) };

const Activities = () => {
  const { ui } = usePermissions();
  const kept = useAddressFilters(FILTER_DEFAULTS, FILTER_CHOICES);
  const [searchText, setSearchText] = useState(kept.search);
  const [type, setType] = useState(kept.type);
  const [showForm, setShowForm] = useState(false);

  const search = useDebounced(searchText);
  const list = usePagedList(activitiesAPI.getAll, { search, type }, { key: 'activities', startPage: kept.page });
  useKeepInAddress({ search, type, page: list.page }, FILTER_DEFAULTS);
  const filtered = Boolean(search.trim() || type);

  // What was just logged is the newest, so it is on the first page.
  const onSaved = () => {
    setShowForm(false);
    if (list.page === 1) list.reload();
    else list.setPage(1);
  };

  return (
    <div className="space-y-6">
      <div className="sm:flex sm:items-center">
        <div className="sm:flex-auto">
          <h1 className="text-2xl font-bold text-gray-900">Activities</h1>
          <p className="mt-2 text-sm text-gray-700">Calls, emails, meetings and notes, newest first.</p>
        </div>
        {ui.canCreateActivities && (
          <div className="mt-4 sm:mt-0 sm:ml-16 sm:flex-none">
            <button type="button" className="btn-primary inline-flex items-center" onClick={() => setShowForm(true)}>
              <PlusIcon className="h-4 w-4 mr-2" aria-hidden="true" />Log activity
            </button>
          </div>
        )}
      </div>

      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" aria-hidden="true" />
          <input type="search" aria-label="Search activities" placeholder="Search by summary, details or contact…" className="input-field pl-10"
            value={searchText} onChange={(event) => setSearchText(event.target.value)} />
        </div>
        <select aria-label="Filter by type" className="input-field sm:w-48" value={type} onChange={(event) => setType(event.target.value)}>
          <option value="">All types</option>
          {Object.entries(ACTIVITY_TYPES).map(([value, option]) => <option key={value} value={value}>{option.plural}</option>)}
        </select>
      </div>

      {list.error ? <LoadError message={list.error} onRetry={list.reload} /> : list.loading ? <Spinner label="Loading activities" /> : (
        <>
          <div className="card">
            {list.items.length === 0 ? (
              <EmptyState icon={ClockIcon} title={filtered ? 'No activities match' : 'No activities yet'}>
                {filtered ? 'Try a different search or type.' : ui.canCreateActivities ? 'Log a call, email, meeting or note to start the timeline.' : 'Activities appear here as they are logged.'}
              </EmptyState>
            ) : (
              <Timeline activities={list.items} />
            )}
          </div>
          <Pagination pagination={list.pagination} onPage={list.setPage} noun={['activity', 'activities']} />
        </>
      )}

      <ActivityFormModal isOpen={showForm} onClose={() => setShowForm(false)} onSaved={onSaved} />
    </div>
  );
};

export default Activities;
