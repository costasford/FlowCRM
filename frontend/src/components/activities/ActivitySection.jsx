import React, { useState } from 'react';
import { PlusIcon } from '@heroicons/react/24/outline';
import { activitiesAPI } from '../../utils/api';
import { usePermissions } from '../../hooks/usePermissions';
import { usePagedList } from '../../hooks/usePagedList';
import { ListSection } from '../common/RecordPage';
import ActivityFormModal from './ActivityFormModal';
import Timeline from './Timeline';

/** The history of one contact or deal, newest first. Props: see TaskSection. `onLogged()` runs after one is added. */
const ActivitySection = ({ filter, preset, hide, onLogged }) => {
  const { ui } = usePermissions();
  const list = usePagedList(activitiesAPI.getAll, filter, { key: 'activities', limit: 10 });
  const [showForm, setShowForm] = useState(false);

  // What was just logged is the newest, so it is on the first page.
  const saved = () => {
    setShowForm(false);
    if (list.page === 1) list.reload();
    else list.setPage(1);
    onLogged?.();
  };

  return (
    <>
      <ListSection id="activity" title="Activity" list={list} noun={['activity', 'activities']} empty="Nothing logged yet."
        action={ui.canCreateActivities && (
          <button type="button" className="btn-secondary inline-flex items-center text-sm" onClick={() => setShowForm(true)}>
            <PlusIcon className="h-4 w-4 mr-2" aria-hidden="true" />Log activity
          </button>
        )}>
        <Timeline activities={list.items} hide={hide} heading="h3" />
      </ListSection>
      <ActivityFormModal isOpen={showForm} preset={preset} onClose={() => setShowForm(false)} onSaved={saved} />
    </>
  );
};

export default ActivitySection;
