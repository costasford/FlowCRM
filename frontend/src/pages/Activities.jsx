import React, { useEffect, useState } from 'react';
import {
  PlusIcon, MagnifyingGlassIcon, ClockIcon, PhoneIcon, EnvelopeIcon, ChatBubbleLeftIcon, UserGroupIcon, CalendarIcon, CheckCircleIcon
} from '@heroicons/react/24/outline';
import { activitiesAPI } from '../utils/api';
import { usePermissions } from '../hooks/usePermissions';
import { usePagedList, useDebounced } from '../hooks/usePagedList';
import Badge from '../components/common/Badge';
import { Spinner, LoadError, EmptyState } from '../components/common/Loading';
import FormModal from '../components/common/FormModal';
import Field from '../components/common/Field';
import Pagination from '../components/common/Pagination';
import { ContactPicker } from '../components/common/RecordPickers';

// `plural` names the type in the filter. Only types with `log` can be picked
// when logging an activity by hand; the others describe changes to records.
const TYPES = {
  call: { label: 'Phone call', plural: 'Calls', icon: PhoneIcon, color: 'bg-blue-100 text-blue-600', log: true },
  email: { label: 'Email', plural: 'Emails', icon: EnvelopeIcon, color: 'bg-green-100 text-green-600', log: true },
  meeting: { label: 'Meeting', plural: 'Meetings', icon: UserGroupIcon, color: 'bg-purple-100 text-purple-600', log: true },
  note: { label: 'Note', plural: 'Notes', icon: ChatBubbleLeftIcon, color: 'bg-gray-100 text-gray-600', log: true },
  task_completed: { label: 'Task completed', plural: 'Completed tasks', icon: CheckCircleIcon, color: 'bg-orange-100 text-orange-600' },
  deal_update: { label: 'Deal update', plural: 'Deal updates', icon: CalendarIcon, color: 'bg-yellow-100 text-yellow-600' },
  other: { label: 'Other', plural: 'Other', icon: ChatBubbleLeftIcon, color: 'bg-gray-100 text-gray-600', log: true },
};

const OUTCOMES = {
  positive: { label: 'Positive', tone: 'green' },
  neutral: { label: 'Neutral', tone: 'gray' },
  negative: { label: 'Negative', tone: 'red' },
  no_response: { label: 'No response', tone: 'yellow' },
};

const EMPTY = { type: 'note', summary: '', contactId: '', outcome: '', description: '' };

const ActivityFormModal = ({ isOpen, onClose, onSaved }) => {
  const [form, setForm] = useState(EMPTY);

  useEffect(() => {
    if (isOpen) setForm(EMPTY);
  }, [isOpen]);

  const set = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  const submit = async () => {
    await activitiesAPI.create(form);
    onSaved();
  };

  return (
    <FormModal isOpen={isOpen} onClose={onClose} onSubmit={submit} title="Log activity" submitLabel="Log activity">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Field label="Type" as="select" value={form.type} onChange={set('type')}>
          {Object.entries(TYPES).filter(([, type]) => type.log).map(([value, type]) => <option key={value} value={value}>{type.label}</option>)}
        </Field>
        <Field label="Outcome" as="select" value={form.outcome} onChange={set('outcome')}>
          <option value="">Not recorded</option>
          {Object.entries(OUTCOMES).map(([value, outcome]) => <option key={value} value={value}>{outcome.label}</option>)}
        </Field>
      </div>
      <Field label="Summary" required value={form.summary} onChange={set('summary')} maxLength={500} placeholder="e.g. Called about the lease terms" />
      <ContactPicker label="Who with" value={form.contactId} onChange={(id) => setForm((current) => ({ ...current, contactId: id }))}
        hint="Optional. A call, email or meeting also updates when they were last contacted." />
      <Field label="Details" as="textarea" rows={4} value={form.description} onChange={set('description')} maxLength={2000} />
    </FormModal>
  );
};

const happenedAt = (activity) => new Date(activity.timestamp || activity.createdAt);

/** The activities, newest first as the server sends them, as [{ day, activities }]. */
const groupByDay = (activities) => {
  const days = new Map();
  activities.forEach((activity) => {
    const day = happenedAt(activity).toDateString();
    days.set(day, [...(days.get(day) || []), activity]);
  });
  return [...days].map(([day, entries]) => ({ day, activities: entries }));
};

const dayLabel = (day) => {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  if (day === new Date().toDateString()) return 'Today';
  if (day === yesterday.toDateString()) return 'Yesterday';
  return new Date(day).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
};

const TimelineEntry = ({ activity, isLast }) => {
  const type = TYPES[activity.type] || TYPES.other;
  const Icon = type.icon;
  return (
    <li className="relative flex gap-3">
      {!isLast && <span className="absolute left-4 top-10 -bottom-5 -ml-px w-0.5 bg-gray-200" aria-hidden="true" />}
      <span className={`h-8 w-8 flex-none rounded-full flex items-center justify-center ${type.color}`}>
        <Icon className="h-4 w-4" aria-hidden="true" />
        <span className="sr-only">{type.label}</span>
      </span>
      <div className="min-w-0 flex-1 pt-1.5">
        <div className="flex justify-between gap-3">
          <div className="min-w-0 break-words">
            <p className="text-sm font-medium text-gray-900">{activity.summary}</p>
            {activity.description && <p className="mt-1 text-sm text-gray-600">{activity.description}</p>}
          </div>
          <time dateTime={happenedAt(activity).toISOString()} className="flex-none text-xs text-gray-500">
            {happenedAt(activity).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
          </time>
        </div>
        {(activity.contact || activity.deal || activity.outcome) && (
          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
            {activity.contact && <span>Contact: {activity.contact.name}</span>}
            {activity.deal && <span>Deal: {activity.deal.title}</span>}
            {OUTCOMES[activity.outcome] && <Badge tone={OUTCOMES[activity.outcome].tone}>{OUTCOMES[activity.outcome].label}</Badge>}
          </div>
        )}
      </div>
    </li>
  );
};

const Activities = () => {
  const { ui } = usePermissions();
  const [searchText, setSearchText] = useState('');
  const [type, setType] = useState('');
  const [showForm, setShowForm] = useState(false);

  const search = useDebounced(searchText);
  const list = usePagedList(activitiesAPI.getAll, { search, type }, { key: 'activities' });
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
          {Object.entries(TYPES).map(([value, option]) => <option key={value} value={value}>{option.plural}</option>)}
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
              <div className="space-y-8">
                {groupByDay(list.items).map(({ day, activities }) => (
                  <section key={day} aria-label={dayLabel(day)}>
                    <h2 className="mb-4 text-sm font-semibold text-gray-900">{dayLabel(day)}</h2>
                    <ul className="space-y-6">
                      {activities.map((activity, index) => (
                        <TimelineEntry key={activity.id} activity={activity} isLast={index === activities.length - 1} />
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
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
