import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage } from '../utils/format';

/** `value`, once it has stopped changing for `delay` ms. For search boxes. */
export const useDebounced = (value, delay = 250) => {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return settled;
};

/**
 * One page of a list the server filters and pages.
 *
 *   const list = usePagedList(tasksAPI.getAll, { search, status }, { key: 'tasks' });
 *   list.items, list.pagination, list.setPage, list.loading, list.error, list.reload
 *
 * Empty filters are left out of the request. Changing a filter goes back to
 * page 1; `startPage` is where the first filters start. Until new results arrive the old ones stay, so `loading` is only
 * true before the first answer. If the last row of the last page is removed,
 * the list steps back a page instead of showing an empty one.
 *
 * `reload` always asks for what is on screen when it is called, so it is safe to
 * call after a save during which the person changed the filter or the page.
 *
 * `fetchPage` must be a stable function, such as a method of an API object.
 */
export const usePagedList = (fetchPage, filters, { key, limit = 20, startPage = 1 }) => {
  const filterKey = JSON.stringify(Object.fromEntries(Object.entries(filters)
    .map(([name, value]) => [name, typeof value === 'string' ? value.trim() : value])
    .filter(([, value]) => value !== '' && value !== null && value !== undefined)));

  // The page belongs to the filters it was chosen under; others start at 1.
  const [position, setPosition] = useState({ filterKey, page: startPage });
  const page = position.filterKey === filterKey ? position.page : 1;
  const setPage = useCallback((next) => setPosition({ filterKey, page: next }), [filterKey]);

  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const latest = useRef(0);
  const steppedBackTo = useRef(null); // a page that is already loaded when it is chosen

  const load = useCallback(async () => {
    // Answers can arrive out of order; only the newest request counts.
    latest.current += 1;
    const ticket = latest.current;
    const fetchRows = async (wanted) => {
      const response = await fetchPage({ page: wanted, limit, ...JSON.parse(filterKey) });
      return { items: response?.[key] || [], pagination: response?.pagination || null };
    };
    try {
      let rows = await fetchRows(page);
      if (ticket !== latest.current) return;
      if (rows.items.length === 0 && page > 1) {
        // Fetched here and not by the page change, so that whoever awaits this
        // does not carry on while the old rows are still showing.
        const back = Math.min(page - 1, Math.max(1, rows.pagination?.totalPages || 1));
        rows = await fetchRows(back);
        if (ticket !== latest.current) return;
        steppedBackTo.current = back;
        setPage(back);
      }
      setError('');
      setResult(rows);
    } catch (failure) {
      if (ticket === latest.current) setError(errorMessage(failure, 'The list could not be loaded.'));
    }
  }, [fetchPage, key, limit, page, filterKey, setPage]);

  const currentLoad = useRef(load);
  useEffect(() => {
    currentLoad.current = load;
    const alreadyLoaded = steppedBackTo.current === page;
    steppedBackTo.current = null;
    if (!alreadyLoaded) load();
    return () => { latest.current += 1; };
  }, [load, page]);
  const reload = useCallback(() => currentLoad.current(), []);

  return {
    items: result?.items || [],
    pagination: result?.pagination || null,
    loading: result === null && !error,
    error,
    page,
    setPage,
    reload
  };
};

export default usePagedList;
