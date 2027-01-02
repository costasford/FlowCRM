import React from 'react';
import { render, screen, fireEvent, waitFor, within, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Maintenance from '../../pages/Maintenance';
import * as api from '../../utils/api';
import { usePermissions } from '../../hooks/usePermissions';

jest.mock('../../utils/api');
jest.mock('../../hooks/usePermissions');

const request = (overrides = {}) => ({
  id: 'm1', title: 'No hot water', description: null, priority: 'high', status: 'open', cost: null, createdAt: '2026-12-20T18:00:00Z', completedAt: null,
  propertyId: 'p1', property: { id: 'p1', name: 'Harbor View' }, unitId: 'u1', unit: { id: 'u1', label: '1A' },
  requestedByContactId: 'c1', requestedBy: { id: 'c1', name: 'Grace Kim' }, vendorContactId: 'c2', vendor: { id: 'c2', name: 'Pat Pipes', companyName: null },
  ...overrides
});
const page = (requests, currentPage = 1, totalCount = requests.length) =>
  ({ requests, pagination: { currentPage, totalPages: Math.ceil(totalCount / 20), totalCount, limit: 20 } });

const pick = async (label, name) => {
  fireEvent.click(screen.getByRole('combobox', { name: label }));
  const option = await screen.findByRole('option', { name });
  await act(async () => fireEvent.click(option));
};

describe('Maintenance page', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    usePermissions.mockReturnValue({ ui: { canEditMaintenance: true, canDeleteMaintenance: true }, hasPermission: () => true });
    api.maintenanceAPI.getAll.mockResolvedValue(page([request()]));
    api.propertiesAPI.getAll.mockResolvedValue({ properties: [{ id: 'p1', name: 'Harbor View' }, { id: 'p2', name: 'Mill House' }] });
    api.unitsAPI.getAll.mockImplementation(async ({ propertyId }) => ({ units: propertyId === 'p1' ? [{ id: 'u1', label: '1A' }] : [{ id: 'u9', label: 'Loft' }] }));
    api.contactsAPI.getAll.mockImplementation(async ({ type }) =>
      ({ contacts: type === 'vendor' ? [{ id: 'c2', name: 'Pat Pipes', type }] : [{ id: 'c1', name: 'Grace Kim', type: 'tenant' }] }));
  });

  test('starts with one request, for work still to do', async () => {
    render(<Maintenance />, { wrapper: MemoryRouter });
    expect(await screen.findByText('No hot water')).toBeInTheDocument();
    expect(screen.getByText('1 request')).toBeInTheDocument();
    expect(api.maintenanceAPI.getAll.mock.calls).toEqual([[{ page: 1, limit: 20, status: 'active' }]]);
  });

  test('searches within the chosen filter and says when nothing matches', async () => {
    render(<Maintenance />, { wrapper: MemoryRouter });
    await screen.findByText('No hot water');
    api.maintenanceAPI.getAll.mockResolvedValue(page([]));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search requests' }), { target: { value: 'roof' } });

    expect(await screen.findByText('No requests match')).toBeInTheDocument();
    expect(api.maintenanceAPI.getAll).toHaveBeenLastCalledWith({ page: 1, limit: 20, status: 'active', search: 'roof' });
  });

  test('an empty to-do list says there is nothing to do', async () => {
    api.maintenanceAPI.getAll.mockResolvedValue(page([]));
    render(<Maintenance />, { wrapper: MemoryRouter });
    expect(await screen.findByText('Nothing to do')).toBeInTheDocument();
  });

  test('completing a request on page 2 refreshes page 2', async () => {
    api.maintenanceAPI.getAll.mockImplementation(async ({ page: number }) => page([request({ title: `Job ${number}` })], number, 21));
    render(<Maintenance />, { wrapper: MemoryRouter });
    fireEvent.click(await screen.findByRole('button', { name: 'Next' }));
    await screen.findByText('Job 2');
    api.maintenanceAPI.getAll.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Complete' }));

    await waitFor(() => expect(api.maintenanceAPI.getAll).toHaveBeenCalledWith({ page: 2, limit: 20, status: 'active' }));
    expect(api.maintenanceAPI.update).toHaveBeenCalledWith('m1', expect.objectContaining({ status: 'completed', unitId: 'u1', vendorContactId: 'c2' }));
  });

  test('shows why an action was refused', async () => {
    api.maintenanceAPI.update.mockRejectedValueOnce({ response: { status: 400, data: { error: 'Contact not found' } } });
    render(<Maintenance />, { wrapper: MemoryRouter });
    fireEvent.click(await screen.findByRole('button', { name: 'Start' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Contact not found');
  });

  test('a new request is made with the property, unit and people that were picked', async () => {
    render(<Maintenance />, { wrapper: MemoryRouter });
    fireEvent.click(await screen.findByRole('button', { name: 'New request' }));
    fireEvent.change(screen.getByLabelText(/What needs doing/), { target: { value: 'Leaky tap' } });
    expect(screen.getByLabelText('Unit')).toBeDisabled();
    await pick(/Property/, 'Mill House');
    await screen.findByRole('option', { name: 'Loft' });
    fireEvent.change(screen.getByLabelText('Unit'), { target: { value: 'u9' } });
    await pick('Reported by', /Grace Kim/);
    await pick('Vendor', 'Pat Pipes');
    fireEvent.click(screen.getByRole('button', { name: 'Create request' }));

    await waitFor(() => expect(api.maintenanceAPI.create).toHaveBeenCalledWith(expect.objectContaining({
      title: 'Leaky tap', propertyId: 'p2', unitId: 'u9', requestedByContactId: 'c1', vendorContactId: 'c2'
    })));
    expect(api.contactsAPI.getAll).toHaveBeenCalledWith({ limit: 20, type: 'vendor' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  test('a unit that was removed is still shown on its old requests', async () => {
    api.unitsAPI.getAll.mockResolvedValue({ units: [{ id: 'u2', label: '2B' }] });
    render(<Maintenance />, { wrapper: MemoryRouter });
    fireEvent.click(await screen.findByRole('button', { name: /^Edit/ }));
    await screen.findByRole('option', { name: '2B' });
    expect(screen.getByRole('combobox', { name: 'Unit' })).toHaveDisplayValue('1A');
  });

  test('editing shows the saved names; another property clears the unit and lists its own', async () => {
    render(<Maintenance />, { wrapper: MemoryRouter });
    fireEvent.click(await screen.findByRole('button', { name: 'Edit No hot water' }));
    expect(screen.getByRole('combobox', { name: /Property/ })).toHaveValue('Harbor View');
    expect(screen.getByRole('combobox', { name: 'Reported by' })).toHaveValue('Grace Kim');
    expect(screen.getByRole('combobox', { name: 'Vendor' })).toHaveValue('Pat Pipes');
    await waitFor(() => expect(screen.getByLabelText('Unit')).toHaveValue('u1'));

    await pick(/Property/, 'Mill House');
    expect(screen.getByLabelText('Unit')).toHaveValue('');
    expect(await within(screen.getByLabelText('Unit')).findByRole('option', { name: 'Loft' })).toBeInTheDocument();
    expect(within(screen.getByLabelText('Unit')).queryByRole('option', { name: '1A' })).not.toBeInTheDocument();
  });
});
