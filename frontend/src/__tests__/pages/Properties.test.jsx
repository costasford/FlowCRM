import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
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

  test('searches and filters on the server, and says when nothing matches', async () => {
    api.propertiesAPI.getAll.mockResolvedValue({ properties: [property()] });
    renderPage();
    await screen.findByRole('link', { name: /Harbor View Apartments/ });
    expect(api.propertiesAPI.getAll.mock.calls).toEqual([[{ page: 1, limit: 24 }]]);

    api.propertiesAPI.getAll.mockResolvedValue({ properties: [] });
    fireEvent.change(screen.getByLabelText('Filter by type'), { target: { value: 'mixed' } });
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search properties' }), { target: { value: 'mill' } });
    expect(await screen.findByText('No properties match')).toBeInTheDocument();
    await waitFor(() => expect(api.propertiesAPI.getAll).toHaveBeenLastCalledWith({ page: 1, limit: 24, type: 'mixed', search: 'mill' }));
  });

  test('more properties than fit on a page can be reached', async () => {
    api.propertiesAPI.getAll.mockImplementation(async ({ page }) => ({
      properties: [property({ name: `Building ${page}` })], pagination: { currentPage: page, totalPages: 2, totalCount: 30, limit: 24 }
    }));
    renderPage();
    expect(await screen.findByText('1–24 of 30 properties')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByRole('link', { name: /Building 2/ })).toBeInTheDocument();
  });

  test('a new property can be given an owner, found by name', async () => {
    api.propertiesAPI.getAll.mockResolvedValue({ properties: [] });
    api.contactsAPI.getAll.mockResolvedValue({ contacts: [{ id: 'c5', name: 'Olive Park', type: 'owner' }] });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Add property/ }));
    fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: 'Mill House' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Owner' }), { target: { value: 'olive' } });
    fireEvent.click(await screen.findByRole('option', { name: 'Olive Park' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Add property' }).pop());

    await waitFor(() => expect(api.propertiesAPI.create).toHaveBeenCalledWith(expect.objectContaining({ name: 'Mill House', ownerContactId: 'c5' })));
    expect(api.contactsAPI.getAll).toHaveBeenLastCalledWith({ limit: 20, type: 'owner', search: 'olive' });
  });
});
