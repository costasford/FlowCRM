import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeftIcon } from '@heroicons/react/24/outline';
import { Spinner, LoadError } from './Loading';
import Pagination from './Pagination';
import { useReturnAddress } from '../../hooks/useListAddress';

// The pieces a page about one record is built from.

// The buttons can be a screen or more below the message, so bring it into view.
const scrollToMessage = (node) => node?.scrollIntoView?.({ block: 'center' });

/** Why something the person tried was refused. */
export const ActionError = ({ children }) => (
  children ? (
    <div role="alert" ref={scrollToMessage} className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">{children}</div>
  ) : null
);

/** Back to the list at `to`, with the filters it had. */
export const BackLink = ({ to, children }) => (
  <Link to={useReturnAddress(to)} className="inline-flex items-center text-sm text-blue-600 hover:text-blue-800">
    <ArrowLeftIcon className="h-4 w-4 mr-1" aria-hidden="true" />{children}
  </Link>
);

/** What to show instead of the page while `loaded` (from useRecord) has no record, or has learned that it is gone. */
export const RecordFallback = ({ loaded, label, back }) => (
  loaded.error ? (
    <div className="space-y-4">
      {back}
      <LoadError message={loaded.error} onRetry={loaded.missing ? undefined : loaded.reload} />
    </div>
  ) : <Spinner label={label} />
);

/**
 * Says so when a record already on the page could not be read again. Pages also
 * turn off their Edit buttons then: a form filled with old values would undo
 * newer ones when it is saved.
 */
export const StaleNotice = ({ loaded }) => (
  loaded.error ? (
    <div role="alert" className="bg-yellow-50 border border-yellow-200 text-yellow-900 px-4 py-3 rounded-lg text-sm">
      The latest details could not be loaded, so this page may be out of date. Anything you saved is kept.{' '}
      <button type="button" className="font-medium underline" onClick={loaded.reload}>Try again</button>
    </div>
  ) : null
);

/** One row of a definition list. */
export const Detail = ({ label, children }) => (
  <div className="min-w-0">
    <dt className="text-sm font-medium text-gray-500">{label}</dt>
    <dd className="mt-0.5 text-sm text-gray-900 break-words">{children || '—'}</dd>
  </div>
);

/** A titled card. `action` goes beside the title. */
export const Section = ({ id, title, action, children }) => (
  <section className="card" aria-labelledby={`${id}-heading`}>
    <div className="flex items-center justify-between gap-4 mb-4">
      <h2 id={`${id}-heading`} className="text-lg font-semibold text-gray-900">{title}</h2>
      {action}
    </div>
    {children}
  </section>
);

/**
 * A section holding one page of a list from usePagedList. `children` draws the
 * rows. With `hideEmpty` the section only appears once there is something in it,
 * for lists that most records do not have.
 */
export const ListSection = ({ id, title, action, list, empty, hideEmpty = false, noun, children }) => {
  const isEmpty = list.items.length === 0;
  if (hideEmpty && isEmpty && !list.error) return null;
  return (
    <Section id={id} title={title} action={action}>
      {list.error ? (
        <div role="alert" className="text-sm text-gray-700">
          {list.error} <button type="button" className="text-blue-600 hover:text-blue-800 font-medium" onClick={list.reload}>Try again</button>
        </div>
      ) : list.loading ? (
        <p role="status" className="text-sm text-gray-500">Loading…</p>
      ) : isEmpty ? (
        <p className="text-sm text-gray-500">{empty}</p>
      ) : (
        <>
          {children}
          {list.pagination?.totalPages > 1 && (
            <div className="mt-4"><Pagination pagination={list.pagination} onPage={list.setPage} noun={noun} /></div>
          )}
        </>
      )}
    </Section>
  );
};
