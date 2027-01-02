import React from 'react';
import Badge from '../common/Badge';
import RecordLink from '../common/RecordLink';
import { ACTIVITY_TYPES, ACTIVITY_OUTCOMES } from './activityTypes';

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

const TimelineEntry = ({ activity, isLast, hide }) => {
  const type = ACTIVITY_TYPES[activity.type] || ACTIVITY_TYPES.other;
  const Icon = type.icon;
  const contact = hide !== 'contact' && activity.contact;
  const deal = hide !== 'deal' && activity.deal;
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
        {(contact || deal || activity.outcome) && (
          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
            {contact && <span>Contact: <RecordLink to="contacts" record={contact} /></span>}
            {deal && <span>Deal: <RecordLink to="deals" record={deal} /></span>}
            {ACTIVITY_OUTCOMES[activity.outcome] && <Badge tone={ACTIVITY_OUTCOMES[activity.outcome].tone}>{ACTIVITY_OUTCOMES[activity.outcome].label}</Badge>}
          </div>
        )}
      </div>
    </li>
  );
};

/**
 * Activities under a heading for each day. `hide` leaves out the 'contact' or
 * 'deal', on that record's own page; `heading` is the element for each day.
 */
const Timeline = ({ activities: all, hide, heading: Heading = 'h2' }) => (
  <div className="space-y-8">
    {groupByDay(all).map(({ day, activities }) => (
      <section key={day} aria-label={dayLabel(day)}>
        <Heading className="mb-4 text-sm font-semibold text-gray-900">{dayLabel(day)}</Heading>
        <ul className="space-y-6">
          {activities.map((activity, index) => (
            <TimelineEntry key={activity.id} activity={activity} isLast={index === activities.length - 1} hide={hide} />
          ))}
        </ul>
      </section>
    ))}
  </div>
);

export default Timeline;
