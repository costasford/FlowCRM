import { formatMoney, formatDate, daysUntil, formatAddress, errorMessage, DEAL_STAGES } from '../../utils/format';

describe('formatMoney', () => {
  test('whole amounts have no cents', () => {
    expect(formatMoney(1850)).toBe('$1,850');
    expect(formatMoney('2400.00')).toBe('$2,400');
  });

  test('keeps cents when there are some', () => {
    expect(formatMoney(1850.5)).toBe('$1,850.50');
  });

  test('zero is an amount, empty is a dash', () => {
    expect(formatMoney(0)).toBe('$0');
    expect(formatMoney(null)).toBe('—');
    expect(formatMoney('')).toBe('—');
    expect(formatMoney('abc')).toBe('—');
  });
});

describe('formatDate', () => {
  test('a date-only value is shown as that calendar day', () => {
    // Read as midnight UTC, this would show Mar 4 anywhere west of Greenwich.
    expect(formatDate('2027-03-05')).toBe('Mar 5, 2027');
  });

  test('empty and invalid values are a dash', () => {
    expect(formatDate(null)).toBe('—');
    expect(formatDate('not a date')).toBe('—');
  });
});

describe('daysUntil', () => {
  const iso = (offset) => {
    const date = new Date();
    date.setDate(date.getDate() + offset);
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  };

  test('counts whole days from today', () => {
    expect(daysUntil(iso(0))).toBe(0);
    expect(daysUntil(iso(30))).toBe(30);
    expect(daysUntil(iso(-3))).toBe(-3);
    expect(daysUntil(null)).toBeNull();
  });
});

describe('formatAddress', () => {
  test('joins the parts that exist', () => {
    expect(formatAddress({ addressLine1: '12 Harbor St', addressLine2: null, city: 'Oakland', state: 'CA', postalCode: '94607' }))
      .toBe('12 Harbor St · Oakland, CA 94607');
    expect(formatAddress({ city: 'Oakland', state: 'CA' })).toBe('Oakland, CA');
    expect(formatAddress({})).toBe('');
    expect(formatAddress(null)).toBe('');
  });
});

describe('errorMessage', () => {
  test('prefers the specific validation message', () => {
    const error = { response: { data: { error: 'Validation failed', details: [{ msg: 'Rent must be zero or more' }] } } };
    expect(errorMessage(error)).toBe('Rent must be zero or more');
  });

  test('uses the server error, then the fallback', () => {
    expect(errorMessage({ response: { data: { error: 'This unit already has an active lease' } } })).toBe('This unit already has an active lease');
    expect(errorMessage({}, 'Could not save.')).toBe('Could not save.');
  });
});

test('the pipeline runs from inquiry to leased or lost', () => {
  expect(DEAL_STAGES.map((stage) => stage.id)).toEqual(['inquiry', 'showing', 'application', 'approval', 'leased', 'lost']);
});
