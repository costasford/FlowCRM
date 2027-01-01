import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Leases from '../../pages/Leases';
import * as api from '../../utils/api';
import { usePermissions } from '../../hooks/usePermissions';

jest.mock('../../utils/api');
jest.mock('../../hooks/usePermissions');

const lease = (overrides = {}) => ({
  id: 'l1', status: 'active', startDate: '2026-03-05', endDate: '2099-03-04', rentAmount: '1800.00',
  tenant: { id: 'c1', name: 'Grace Kim' }, unit: { id: 'u1', label: '1A', property: { id: 'p1', name: 'Harbor View' } },
  ...overrides
});
const page = (leases, currentPage = 1, totalCount = leases.length) =>
  ({ leases, pagination: { currentPage, totalPages: Math.ceil(totalCount / 20), totalCount, limit: 20 } });

const renderPage = () => render(<MemoryRouter><Leases /></MemoryRouter>);

describe('Leases page', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    usePermissions.mockReturnValue({ ui: { canManageLeases: true, canDeleteLeases: true } });
    window.confirm = jest.fn(() => true);
    api.leasesAPI.getAll.mockResolvedValue(page([lease()]));
  });

  test('starts with one request, for active leases, and shows dates as written', async () => {
    renderPage();

    expect(await screen.findByText('Grace Kim')).toBeInTheDocument();
    expect(screen.getByText(/Mar 5, 2026 – Mar 4, 2099/)).toBeInTheDocument();
    expect(api.leasesAPI.getAll.mock.calls).toEqual([[{ page: 1, limit: 20, status: 'active' }]]);
  });

  test('searches within the chosen filter and says when nothing matches', async () => {
    renderPage();
    await screen.findByText('Grace Kim');
    fireEvent.click(screen.getByRole('button', { name: 'Ending in 60 days' }));
    api.leasesAPI.getAll.mockResolvedValue(page([]));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search leases' }), { target: { value: 'nobody' } });

    expect(await screen.findByText('No leases match')).toBeInTheDocument();
    expect(api.leasesAPI.getAll).toHaveBeenLastCalledWith({ page: 1, limit: 20, expiringWithinDays: 60, search: 'nobody' });
  });

  test('goes on to the next page', async () => {
    api.leasesAPI.getAll.mockImplementation(async ({ page: number }) =>
      page([lease({ tenant: { name: number === 1 ? 'Grace Kim' : 'Omar Diaz' } })], number, 21));
    renderPage();
    await screen.findByText('1–20 of 21 leases');
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));

    expect(await screen.findByText('Omar Diaz')).toBeInTheDocument();
    expect(screen.queryByText('Grace Kim')).not.toBeInTheDocument();
  });

  test('ending a lease asks first and then refreshes the list', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'End' }));

    expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining("Grace Kim's lease on 1A"));
    await waitFor(() => expect(api.leasesAPI.getAll).toHaveBeenCalledTimes(2));
    expect(api.leasesAPI.end).toHaveBeenCalledWith('l1');
  });

  test('shows why an action was refused, and keeps the list', async () => {
    api.leasesAPI.end.mockRejectedValueOnce({ response: { status: 409, data: { error: 'Only an active lease can be ended' } } });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'End' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Only an active lease can be ended');
    expect(screen.getByText('Grace Kim')).toBeInTheDocument();
  });

  test('the rent roll is still there, and the search survives a look at it', async () => {
    api.leasesAPI.getRentRoll.mockResolvedValue({
      rows: [{ unitId: 'u2', unitLabel: '1B', propertyId: 'p1', propertyName: 'Harbor View', occupied: false, marketRent: 2300, rentAmount: null }],
      totals: { monthlyRent: 0, annualRent: 0, occupancyRate: 0, occupiedCount: 0, unitCount: 1, vacancyLoss: 2300, vacantCount: 1, depositsHeld: 0 }
    });
    renderPage();
    await screen.findByText('Grace Kim');
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'grace' } });
    fireEvent.click(screen.getByRole('tab', { name: 'Rent roll' }));
    expect(await screen.findByText('Vacant')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Leases' }));
    expect(screen.getByRole('searchbox')).toHaveValue('grace');
  });

  test('someone who cannot manage leases only reads them', async () => {
    usePermissions.mockReturnValue({ ui: { canManageLeases: false, canDeleteLeases: false } });
    renderPage();
    await screen.findByText('Grace Kim');
    for (const name of ['New lease', 'Edit', 'End']) expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
  });
});
