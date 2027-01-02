import { DEAL_STAGES } from '../../utils/format';

/** What the leasing pipeline shows when its address says nothing. */
export const DEAL_FILTER_DEFAULTS = { view: 'board', search: '', stage: '' };
export const DEAL_FILTER_CHOICES = { view: ['board', 'list'], stage: DEAL_STAGES.map(({ id }) => id) };
