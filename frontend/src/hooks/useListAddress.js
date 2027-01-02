import { useEffect, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';

// A list keeps its filters and page in the address, such as
// /contacts?search=dana&page=2, so that Back, a reload or a shared link shows
// the same list again. The inputs stay in ordinary state: the router applies a
// new address a moment later, and an input that waited for it would lose letters.

/** The filters and page in the address when the list appears. `defaults` names the filters and what they are when absent. */
export const useAddressFilters = (defaults) => {
  const [params] = useSearchParams();
  const [kept] = useState(() => ({
    ...Object.fromEntries(Object.entries(defaults).map(([name, fallback]) => [name, params.get(name) ?? fallback])),
    page: Math.max(1, parseInt(params.get('page'), 10) || 1)
  }));
  return kept;
};

/** Puts `filters` (with `page`) in the address, leaving out what is at its default. Null leaves the address alone. */
export const useKeepInAddress = (filters, defaults) => {
  const [params, setParams] = useSearchParams();
  const { state } = useLocation();
  const wanted = filters && new URLSearchParams(Object.entries(filters)
    .filter(([name, value]) => String(value) !== String(name === 'page' ? 1 : defaults[name]))).toString();
  useEffect(() => {
    // Replacing means Back leaves the list instead of undoing each keystroke.
    if (wanted !== null && wanted !== params.toString()) setParams(wanted, { replace: true, state });
    // Only a changed filter writes. Following the address here would undo the
    // person's next step while it is still on its way.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted]);
};

/** Where a record's page leads back to: the list at `to` as the person left it, if they came from there. */
export const useReturnAddress = (to) => {
  const from = useLocation().state?.from;
  return from?.startsWith(`${to}?`) ? from : to;
};
