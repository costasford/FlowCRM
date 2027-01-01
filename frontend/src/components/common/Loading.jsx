import React from 'react';

export const Spinner = ({ label = 'Loading' }) => (
  <div className="flex items-center justify-center h-64" role="status" aria-label={label}>
    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600" />
  </div>
);

/** Shown in place of a page when its data could not be loaded. */
export const LoadError = ({ message, onRetry }) => (
  <div role="alert" className="card text-center py-12">
    <p className="text-sm text-gray-700">{message}</p>
    {onRetry && <button type="button" className="btn-secondary mt-4" onClick={onRetry}>Try again</button>}
  </div>
);

export const EmptyState = ({ icon: Icon, title, children }) => (
  <div className="text-center py-12">
    {Icon && <Icon className="mx-auto h-12 w-12 text-gray-400" aria-hidden="true" />}
    <h3 className="mt-2 text-sm font-medium text-gray-900">{title}</h3>
    <div className="mt-1 text-sm text-gray-500">{children}</div>
  </div>
);

/** A filled bar for a share out of 100, with the number beside it. */
export const OccupancyBar = ({ rate }) => (
  <div className="flex items-center gap-2">
    <div className="flex-1 h-2 rounded-full bg-gray-200 overflow-hidden" aria-hidden="true">
      <div className="h-full bg-green-600" style={{ width: `${rate ?? 0}%` }} />
    </div>
    <span className="text-xs font-medium text-gray-700 w-10 text-right">{rate === null || rate === undefined ? '—' : `${rate}%`}</span>
  </div>
);
