// Shared formatting for money, dates and addresses.

const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const currencyCents = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

/** "$1,850" for whole amounts, "$1,850.50" when there are cents. Empty values show a dash. */
export const formatMoney = (value) => {
  if (value === null || value === undefined || value === '') return '—';
  const amount = Number(value);
  if (Number.isNaN(amount)) return '—';
  return Number.isInteger(amount) ? currency.format(amount) : currencyCents.format(amount);
};

/**
 * "Mar 5, 2027". Date-only strings from the API ("2027-03-05") are read as
 * that calendar day, not as midnight UTC, which would show the day before in
 * any timezone west of Greenwich.
 */
export const formatDate = (value) => {
  if (!value) return '—';
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00`) : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

/** Whole days from today until a date-only string; negative when it has passed. */
export const daysUntil = (value) => {
  if (!value) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((new Date(`${value}T00:00:00`) - today) / 86400000);
};

/** Today as "YYYY-MM-DD" in the viewer's timezone, for date inputs. */
export const todayISO = () => {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

export const formatAddress = (property) => {
  if (!property) return '';
  const street = [property.addressLine1, property.addressLine2].filter(Boolean).join(', ');
  const region = [property.state, property.postalCode].filter(Boolean).join(' ');
  return [street, [property.city, region].filter(Boolean).join(', ')].filter(Boolean).join(' · ');
};

export const PROPERTY_TYPE_LABELS = { residential: 'Residential', commercial: 'Commercial', mixed: 'Mixed use' };
export const CONTACT_TYPE_LABELS = { prospect: 'Prospect', tenant: 'Tenant', owner: 'Owner', vendor: 'Vendor', other: 'Other' };
export const LEASE_STATUS_LABELS = { draft: 'Draft', active: 'Active', ended: 'Ended' };
export const MAINTENANCE_STATUS_LABELS = { open: 'Open', in_progress: 'In progress', completed: 'Completed', cancelled: 'Cancelled' };
export const TASK_STATUS_LABELS = { pending: 'Not started', in_progress: 'In progress', completed: 'Completed', cancelled: 'Cancelled' };
export const PRIORITY_LABELS = { low: 'Low', medium: 'Medium', high: 'High', urgent: 'Urgent' };

// The leasing pipeline, in order.
export const DEAL_STAGES = [
  { id: 'inquiry', title: 'Inquiry' },
  { id: 'showing', title: 'Showing' },
  { id: 'application', title: 'Application' },
  { id: 'approval', title: 'Approval' },
  { id: 'leased', title: 'Leased' },
  { id: 'lost', title: 'Lost' },
];
export const DEAL_STAGE_LABELS = Object.fromEntries(DEAL_STAGES.map((stage) => [stage.id, stage.title]));

/** The message to show for a failed request: the server's own reason when it gave one. */
export const errorMessage = (error, fallback = 'Something went wrong. Please try again.') => {
  const data = error?.response?.data;
  const detail = data?.details?.[0]?.msg;
  if (data?.error === 'Validation failed' && detail) return detail;
  return data?.error || error?.userMessage || fallback;
};
