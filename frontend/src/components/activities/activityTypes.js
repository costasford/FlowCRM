import { PhoneIcon, EnvelopeIcon, ChatBubbleLeftIcon, UserGroupIcon, CalendarIcon, CheckCircleIcon } from '@heroicons/react/24/outline';

// `plural` names the type in the filter. Only types with `log` can be picked
// when logging an activity by hand; the others describe changes to records.
export const ACTIVITY_TYPES = {
  call: { label: 'Phone call', plural: 'Calls', icon: PhoneIcon, color: 'bg-blue-100 text-blue-600', log: true },
  email: { label: 'Email', plural: 'Emails', icon: EnvelopeIcon, color: 'bg-green-100 text-green-600', log: true },
  meeting: { label: 'Meeting', plural: 'Meetings', icon: UserGroupIcon, color: 'bg-purple-100 text-purple-600', log: true },
  note: { label: 'Note', plural: 'Notes', icon: ChatBubbleLeftIcon, color: 'bg-gray-100 text-gray-600', log: true },
  task_completed: { label: 'Task completed', plural: 'Completed tasks', icon: CheckCircleIcon, color: 'bg-orange-100 text-orange-600' },
  deal_update: { label: 'Deal update', plural: 'Deal updates', icon: CalendarIcon, color: 'bg-yellow-100 text-yellow-600' },
  other: { label: 'Other', plural: 'Other', icon: ChatBubbleLeftIcon, color: 'bg-gray-100 text-gray-600', log: true },
};

export const ACTIVITY_OUTCOMES = {
  positive: { label: 'Positive', tone: 'green' },
  neutral: { label: 'Neutral', tone: 'gray' },
  negative: { label: 'Negative', tone: 'red' },
  no_response: { label: 'No response', tone: 'yellow' },
};
