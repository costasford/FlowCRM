import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import PropertyDetail from '../../pages/PropertyDetail';
import * as api from '../../utils/api';
import { usePermissions } from '../../hooks/usePermissions';

jest.mock('../../utils/api');
jest.mock('../../hooks/usePermissions');

const property = {
  id: 'p1', name: 'Harbor View Apartments', type: 'residential',
  addressLine1: '12 Harbor St', city: 'Oakland', state: 'CA', postalCode: '94607', notes: null, owner: null,
  stats: { unitCount: 2, occupiedCount: 1, vacantCount: 1, occupancyRate: 50, monthlyRent: 1800, openMaintenanceCount: 0 },
  units: [
    { id: 'u1', label: '1A', bedrooms: 1, bathrooms: '1.0', squareFeet: 640, marketRent: '1850.00',
      activeLease: { id: 'l1', rentAmount: '1800.00', endDate: null, tenant: { name: 'Grace Kim' } } },
    { id: 'u2', label: '1B', bedrooms: 2, bathrooms: '1.5', squareFeet: 820, marketRent: '2300.00', activeLease: null },
  ],
  maintenanceRequests: []
};

const all = { canManageProperties: true, canDeleteProperties: true, canManageUnits: true, canManageLeases: true };
const none = { canManageProperties: false, canDeleteProperties: false, canManageUnits: false, canManageLeases: false };

const renderPage = () => render(
  <MemoryRouter initialEntries={['/properties/p1']}>
    <Routes><Route path="/properties/:id" element={<PropertyDetail />} /></Routes>
  </MemoryRouter>
);

describe('Property page', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    api.propertiesAPI.getById.mockResolvedValue({ property });
  });

  test('shows each unit with its tenant, or as vacant', async () => {
    usePermissions.mockReturnValue({ ui: all });
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Harbor View Apartments' })).toBeInTheDocument();
    expect(screen.getByText('Grace Kim')).toBeInTheDocument();
    expect(screen.getByText('Month-to-month')).toBeInTheDocument();
    expect(screen.getByText('1 bd · 1 ba · 640 sq ft')).toBeInTheDocument();
    expect(screen.getByText('Vacant')).toBeInTheDocument();
  });

  test('a manager can end the lease on an occupied unit and start one on a vacant unit', async () => {
    usePermissions.mockReturnValue({ ui: all });
    renderPage();

    await screen.findByText('Grace Kim');
    expect(screen.getAllByRole('button', { name: 'End lease' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'New lease' })).toHaveLength(1);
    expect(screen.getByRole('button', { name: /Add unit/ })).toBeInTheDocument();
  });

  test('an agent sees the same page with nothing to change', async () => {
    usePermissions.mockReturnValue({ ui: none });
    renderPage();

    await screen.findByText('Grace Kim');
    for (const name of [/End lease/, /New lease/, /Add unit/, /^Edit$/, /^Delete$/, /Edit 1A/, /Remove 1A/]) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
  });

  test.each([404, 400])('a property that is not there (%i) says so, with no retry', async (status) => {
    usePermissions.mockReturnValue({ ui: all });
    api.propertiesAPI.getById.mockRejectedValue({ response: { status, data: { error: 'Invalid value' } } });
    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent('This property does not exist or was removed.');
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /All properties/ })).toHaveAttribute('href', '/properties');
  });

  test('a server error can be retried', async () => {
    usePermissions.mockReturnValue({ ui: all });
    api.propertiesAPI.getById.mockRejectedValue({ response: { status: 500, data: { error: 'Internal server error' } } });
    renderPage();

    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  test.each([
    ['property', /^Delete$/, 'propertiesAPI', 'This property still has 1 open deal and 2 open maintenance requests. Close them first.'],
    ['unit', 'Remove 1B', 'unitsAPI', 'This unit still has 1 draft lease. Close them first.'],
  ])('a %s that cannot be deleted stays, with the reason', async (_what, name, client, reason) => {
    usePermissions.mockReturnValue({ ui: all });
    window.confirm = jest.fn(() => true);
    api[client].delete.mockRejectedValueOnce({ response: { status: 409, data: { error: reason } } });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name }));

    expect(await screen.findByRole('alert')).toHaveTextContent(reason);
    expect(screen.getByRole('heading', { name: 'Harbor View Apartments' })).toBeInTheDocument();
    expect(screen.getByText('1B')).toBeInTheDocument();
  });

  test('editing shows the current owner by name', async () => {
    usePermissions.mockReturnValue({ ui: all });
    api.propertiesAPI.getById.mockResolvedValue({ property: { ...property, ownerContactId: 'c5', owner: { id: 'c5', name: 'Olive Park' } } });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    expect(screen.getByRole('combobox', { name: 'Owner' })).toHaveValue('Olive Park');
  });

  test('a saved form waits for the refresh; if that fails, editing waits for a good one', async () => {
    usePermissions.mockReturnValue({ ui: all });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    let refuse;
    api.propertiesAPI.update.mockResolvedValue({ property });
    api.propertiesAPI.getById.mockReturnValueOnce(new Promise((_, reject) => { refuse = () => reject({ response: { status: 500, data: {} } }); }));
    fireEvent.click(screen.getByRole('button', { name: /^Save/ }));
    await waitFor(() => expect(api.propertiesAPI.getById).toHaveBeenCalledTimes(2));
    await act(async () => {});
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await act(async () => refuse());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Grace Kim')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Edit 1A' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Edit' })).toBeEnabled());
  });
});
