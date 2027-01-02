import React from 'react';
import { daysUntil, formatDate } from '../../utils/format';

/** When a lease runs, with a warning when an active one is about to end or is past its end. */
const LeaseTerm = ({ lease }) => {
  if (!lease.endDate) return <>From {formatDate(lease.startDate)} · month-to-month</>;
  const days = daysUntil(lease.endDate);
  const soon = lease.status === 'active' && days <= 60;
  return (
    <>
      {formatDate(lease.startDate)} – {formatDate(lease.endDate)}
      {soon && <span className={days < 0 ? 'text-red-700' : 'text-orange-700'}> · {days < 0 ? 'past its end date' : `${days} day${days === 1 ? '' : 's'} left`}</span>}
    </>
  );
};

export default LeaseTerm;
