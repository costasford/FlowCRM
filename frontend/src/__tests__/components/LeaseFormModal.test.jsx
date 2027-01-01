import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import LeaseFormModal from '../../components/leases/LeaseFormModal';
import * as api from '../../utils/api';

jest.mock('../../utils/api');

const onSaved = jest.fn();
const open = (props) => render(<LeaseFormModal isOpen onClose={jest.fn()} onSaved={onSaved} {...props} />);
const tenant = () => screen.getByRole('combobox', { name: /Tenant/ });

describe('LeaseFormModal', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    api.unitsAPI.getAll.mockResolvedValue({ units: [{ id: 'u1', label: '1A', marketRent: '1850.00', property: { name: 'Harbor View' } }] });
    api.contactsAPI.getAll.mockResolvedValue({ contacts: [{ id: 'c1', name: 'Grace Kim', type: 'prospect' }] });
  });

  test('searches the server for the tenant and saves the one picked', async () => {
    open();
    fireEvent.change(await screen.findByLabelText(/^Unit/), { target: { value: '' } });
    await screen.findByRole('option', { name: 'Harbor View · 1A' });
    fireEvent.change(screen.getByLabelText(/^Unit/), { target: { value: 'u1' } });
    expect(screen.getByText(/Add the person under Contacts first/)).toBeInTheDocument();
    fireEvent.change(tenant(), { target: { value: 'grace' } });
    fireEvent.click(await screen.findByRole('option', { name: /Grace Kim/ }));
    expect(api.contactsAPI.getAll).toHaveBeenLastCalledWith({ limit: 20, search: 'grace' });
    fireEvent.click(screen.getByRole('button', { name: 'Create lease' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(api.leasesAPI.create).toHaveBeenCalledWith(expect.objectContaining({ unitId: 'u1', tenantContactId: 'c1', rentAmount: '1850.00' }));
  });

  test('a lease cannot be created without a tenant', async () => {
    open({ preset: { unitId: 'u1', rentAmount: '1850.00' } });
    await screen.findByRole('option', { name: 'Harbor View · 1A' });
    expect(tenant()).toBeRequired();
    fireEvent.click(screen.getByRole('button', { name: 'Create lease' }));
    expect(api.leasesAPI.create).not.toHaveBeenCalled();
  });

  test('a suggested tenant is shown by name and saved as is', async () => {
    open({ preset: { unitId: 'u1', tenantContactId: 'c7', tenantName: 'Omar Diaz', rentAmount: '1850.00' } });
    await screen.findByRole('option', { name: 'Harbor View · 1A' });
    expect(tenant()).toHaveValue('Omar Diaz');
    fireEvent.click(screen.getByRole('button', { name: 'Create lease' }));

    await waitFor(() => expect(api.leasesAPI.create).toHaveBeenCalledWith(expect.objectContaining({ unitId: 'u1', tenantContactId: 'c7' })));
  });

  test('editing keeps the tenant and unit as they are', () => {
    open({ lease: { id: 'l1', startDate: '2026-03-05', endDate: null, rentAmount: '1800.00', depositAmount: null, status: 'active', notes: null,
      tenant: { name: 'Grace Kim' }, unit: { label: '1A', property: { name: 'Harbor View' } } } });
    expect(screen.getByText('Harbor View · 1A — Grace Kim')).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: /Tenant/ })).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Start date/)).toHaveValue('2026-03-05');
  });
});
