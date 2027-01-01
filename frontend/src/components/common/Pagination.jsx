import React from 'react';

/**
 * "21–40 of 57 tasks" with Previous and Next. Shows only the count when one
 * page holds everything. `noun` is [singular, plural].
 */
const Pagination = ({ pagination, onPage, noun: [one, many] = ['result', 'results'] }) => {
  if (!pagination || pagination.totalCount === 0) return null;
  const { currentPage, totalPages, totalCount, limit } = pagination;
  const first = (currentPage - 1) * limit + 1;
  const last = Math.min(currentPage * limit, totalCount);
  const button = 'btn-secondary text-sm disabled:opacity-50 disabled:cursor-not-allowed';

  return (
    <nav className="flex items-center justify-between gap-4" aria-label={`Pages of ${many}`}>
      <p className="text-sm text-gray-600" aria-live="polite">
        {totalPages > 1 ? `${first}–${last} of ${totalCount} ${many}` : `${totalCount} ${totalCount === 1 ? one : many}`}
      </p>
      {totalPages > 1 && (
        <div className="flex gap-2 flex-none">
          <button type="button" className={button} disabled={currentPage <= 1} onClick={() => onPage(currentPage - 1)}>Previous</button>
          <button type="button" className={button} disabled={currentPage >= totalPages} onClick={() => onPage(currentPage + 1)}>Next</button>
        </div>
      )}
    </nav>
  );
};

export default Pagination;
