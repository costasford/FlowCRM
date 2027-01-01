'use strict';

// Due dates and lease dates are calendar days ("2027-03-05"). Which day it is
// depends on where you are: in the evening in the US it is already tomorrow in
// UTC. APP_TIMEZONE says whose day to use. A wrong name stops the server here,
// at start-up, instead of failing later.
const formatter = new Intl.DateTimeFormat('en-US', {
  timeZone: process.env.APP_TIMEZONE || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit'
});

/** Today, as YYYY-MM-DD. */
const today = () => {
  const parts = Object.fromEntries(formatter.formatToParts(Date.now()).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
};

/** The day `days` from today (negative for the past), as YYYY-MM-DD. */
const daysFromNow = (days) => {
  const date = new Date(`${today()}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

module.exports = { today, daysFromNow };
