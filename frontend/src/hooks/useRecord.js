import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage } from '../utils/format';

/**
 * One record, for a page about it.
 *
 *   const { record, error, missing, reload } = useRecord(contactsAPI.getById, id, { key: 'contact' });
 *
 * `missing` means there is no such record, so trying again is pointless.
 * `reload` resolves to the fresh record, or to null if it could not be read;
 * the old one stays, so a page that already has a record keeps showing it, with
 * `error` set if it may be out of date. `fetchRecord` must be a stable function,
 * such as a method of an API object.
 */
export const useRecord = (fetchRecord, id, { key }) => {
  const [record, setRecord] = useState(null);
  const [failure, setFailure] = useState(null); // { error, missing }
  const latest = useRef(0);
  const hasRecord = useRef(false);

  const reload = useCallback(async () => {
    // Answers can arrive out of order; only the newest request counts.
    latest.current += 1;
    const ticket = latest.current;
    // Beside a record the failure stays until it is made good, because until
    // then the record may be out of date.
    if (!hasRecord.current) setFailure(null);
    try {
      const fresh = (await fetchRecord(id))[key];
      if (ticket !== latest.current) return null;
      hasRecord.current = true;
      setRecord(fresh);
      setFailure(null);
      return fresh;
    } catch (error) {
      if (ticket !== latest.current) return null;
      // 404: no such record. 400: the id in the address is not an id at all.
      const missing = [400, 404].includes(error.response?.status);
      setFailure({ missing, error: missing ? `This ${key} does not exist or was removed.` : errorMessage(error, `The ${key} could not be loaded.`) });
      return null;
    }
  }, [fetchRecord, id, key]);

  useEffect(() => {
    reload();
    return () => { latest.current += 1; };
  }, [reload]);

  return { record, error: failure?.error || '', missing: Boolean(failure?.missing), reload };
};

export default useRecord;
