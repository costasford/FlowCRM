import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Properties from '../../pages/Properties';
import * as api from '../../utils/api';
import { usePermissions } from '../../hooks/usePermissions';

jest.mock('../../utils/api');
jest.mock('../../hooks/usePermissions');

const property = (overrides = {}) => ({
  id: 'p1', name: 'Harbor View Apartments', type: 'residential',
  addressLine1: '12 Harbor St', addressLine2: null, city: 'Oakland', state: 'CA', postalCode: '94607',
  stats: { unitCount: 6, occupiedCount: 5, vacantCount: 1, occupancyRate: 83, monthlyRent: 11200, openMaintenanceCount: 2 },
  ...overrides
});

const renderPage = () => render(<MemoryRouter><Properties /></MemoryRouter>);

describe('Properties page', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    usePermissions.mockReturnValue({ ui: { canManageProperties: true } });
  });

  test('lists each property with its occupancy and rent', async () => {
    api.propertiesAPI.getAll.mockResolvedValue({ properties: [property()] });
    renderPage();

    const link = await screen.findByRole('link', { name: /Harbor View Apartments/ });
    expect(link).toHaveAttribute('href', '/properties/p1');
    expect(screen.getByText('12 Harbor St · Oakland, CA 94607')).toBeInTheDocument();
    expect(screen.getByText('83%')).toBeInTheDocument();
    expect(screen.getByText('$11,200')).toBeInTheDocument();
    expect(screen.getByText('2 open maintenance requests')).toBeInTheDocument();
  });

  test('a property with no units shows a dash for occupancy, not 0%', async () => {
    api.propertiesAPI.getAll.mockResolvedValue({
      properties: [property({ stats: { unitCount: 0, occupiedCount: 0, vacantCount: 0, occupancyRate: null, monthlyRent: 0, openMaintenanceCount: 0 } })]
    });
    renderPage();

    await screen.findByRole('link', { name: /Harbor View Apartments/ });
    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.queryByText(/open maintenance/)).not.toBeInTheDocument();
  });

  test('says so when there are no properties, and offers to add one', async () => {
    api.propertiesAPI.getAll.mockResolvedValue({ properties: [] });
    renderPage();

    expect(await screen.findByText('No properties yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Add property/ })).toBeInTheDocument();
  });

  test('someone who cannot manage properties gets no add button', async () => {
    usePermissions.mockReturnValue({ ui: { canManageProperties: false } });
    api.propertiesAPI.getAll.mockResolvedValue({ properties: [] });
    renderPage();

    await screen.findByText('No properties yet');
    expect(screen.queryByRole('button', { name: /Add property/ })).not.toBeInTheDocument();
  });

  test('a failed load shows the reason and a retry button', async () => {
    api.propertiesAPI.getAll.mockRejectedValue({ response: { data: { error: 'Server is restarting' } } });
    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent('Server is restarting');
    api.propertiesAPI.getAll.mockResolvedValue({ properties: [property()] });
    screen.getByRole('button', { name: 'Try again' }).click();
    await waitFor(() => expect(screen.getByRole('link', { name: /Harbor View Apartments/ })).toBeInTheDocument());
  });
});
