import { useEffect, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';

// A list keeps its filters and page in the address, such as
// /contacts?search=dana&page=2, so that Back, a reload or a shared link shows
// the same list again. The inputs stay in ordinary state: the router applies a
// new address a moment later, and an input that waited for it would lose letters.

/**
 * The filters and page in the address when the list appears. `defaults` names
 * the filters and what they are when absent. `choices` lists the values a filter
 * can have, for those that are not free text; anything else means the default,
 * because the person could not see or clear a filter that has no option.
 */
export const useAddressFilters = (defaults, choices = {}) => {
  const [params] = useSearchParams();
  const [kept] = useState(() => ({
    ...Object.fromEntries(Object.entries(defaults).map(([name, fallback]) => {
      const value = params.get(name) ?? fallback;
      return [name, choices[name]?.includes(value) ?? true ? value : fallback];
    })),
    page: Math.max(1, parseInt(params.get('page'), 10) || 1)
  }));
  return kept;
};

/** Puts `filters` (with `page`) in the address, leaving out what is at its default. Null leaves the address alone. */
export const useKeepInAddress = (filters, defaults) => {
  const [params, setParams] = useSearchParams();
  const { state, key } = useLocation();
  const wanted = filters && new URLSearchParams(Object.entries(filters)
    .filter(([name, value]) => String(value) !== String(name === 'page' ? 1 : defaults[name]))).toString();
  useEffect(() => {
    // The browser can be ahead of what is on screen, because the router draws a
    // new address a moment after going there. Writing then would undo the click
    // that led there. If it only was this list's own last change, the key
    // changes when that is drawn, and this runs again.
    const entry = window.history.state;
    if (entry?.idx != null && (entry.key || 'default') !== key) return;
    // Replacing means Back leaves the list instead of undoing each keystroke.
    if (wanted !== null && wanted !== params.toString()) setParams(wanted, { replace: true, state });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, key]);
};

/** Where a record's page leads back to: the list at `to` as the person left it, if they came from there. */
export const useReturnAddress = (to) => {
  const from = useLocation().state?.from;
  return from?.startsWith(`${to}?`) ? from : to;
};
