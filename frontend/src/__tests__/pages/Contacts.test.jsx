import React from 'react';
import { render, screen, fireEvent, waitFor, within, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Contacts from '../../pages/Contacts';
import * as api from '../../utils/api';
import { usePermissions } from '../../hooks/usePermissions';

jest.mock('../../utils/api');
jest.mock('../../hooks/usePermissions');

const grace = { id: 'c1', name: 'Grace Kim', email: 'grace@example.com', phone: '555-0100', type: 'tenant', companyName: null, createdAt: '2026-12-20T18:00:00Z' };
const pat = { id: 'c2', name: 'Pat Pipes', email: null, phone: '555-0111', type: 'vendor', companyName: 'Pipes LLC', createdAt: '2026-12-20T18:00:00Z' };
const page = (contacts, currentPage = 1, totalCount = contacts.length) =>
  ({ contacts, pagination: { currentPage, totalPages: Math.ceil(totalCount / 20), totalCount, limit: 20 } });
const permissions = (canDeleteContacts = true) => ({ ui: { canCreateContacts: true, canDeleteContacts }, canEditRecord: () => true });

describe('Contacts page', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    usePermissions.mockReturnValue(permissions());
    window.confirm = jest.fn(() => true);
    window.alert = jest.fn();
    api.contactsAPI.getAll.mockResolvedValue(page([grace, pat]));
  });

  test('loads the list once', async () => {
    render(<Contacts />, { wrapper: MemoryRouter });
    expect(await screen.findByText('grace@example.com · 555-0100')).toBeInTheDocument();
    expect(screen.getByText('Pipes LLC · 555-0111')).toBeInTheDocument();
    expect(screen.getByText('2 contacts')).toBeInTheDocument();
    // Longer than the pause after typing, when the page used to load again.
    await act(() => new Promise((resolve) => setTimeout(resolve, 400)));
    expect(api.contactsAPI.getAll.mock.calls).toEqual([[{ page: 1, limit: 20 }]]);
  });

  test('a type and a search are combined, and no match says so', async () => {
    render(<Contacts />, { wrapper: MemoryRouter });
    await screen.findByText('Grace Kim');
    api.contactsAPI.getAll.mockResolvedValue(page([]));
    fireEvent.change(screen.getByLabelText('Filter by type'), { target: { value: 'vendor' } });
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search contacts' }), { target: { value: 'zed' } });

    await waitFor(() => expect(api.contactsAPI.getAll).toHaveBeenLastCalledWith({ page: 1, limit: 20, type: 'vendor', search: 'zed' }));
    expect(await screen.findByText('No contacts match')).toBeInTheDocument();
  });

  test('a failed load says why and can be retried', async () => {
    api.contactsAPI.getAll.mockRejectedValueOnce({ response: { data: { error: 'Server is restarting' } } });
    render(<Contacts />, { wrapper: MemoryRouter });
    expect(await screen.findByRole('alert')).toHaveTextContent('Server is restarting');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Grace Kim')).toBeInTheDocument();
  });

  test('someone with only a phone number can be added', async () => {
    render(<Contacts />, { wrapper: MemoryRouter });
    fireEvent.click(await screen.findByRole('button', { name: 'Add contact' }));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByLabelText('Email')).not.toBeRequired();
    fireEvent.change(dialog.getByLabelText(/Name/), { target: { value: 'Walt Walker' } });
    fireEvent.change(dialog.getByLabelText('Phone'), { target: { value: '555-0199' } });
    fireEvent.click(dialog.getByRole('button', { name: 'Add contact' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.contactsAPI.create).toHaveBeenCalledWith({ name: 'Walt Walker', email: '', phone: '555-0199', type: 'prospect', companyName: '', position: '', notes: '' });
    expect(api.contactsAPI.getAll).toHaveBeenCalledTimes(2);
  });

  test('a rejected save keeps the form open with the reason', async () => {
    api.contactsAPI.update.mockRejectedValueOnce({ response: { data: { error: 'Validation failed', details: [{ msg: 'Please provide a valid email' }] } } });
    render(<Contacts />, { wrapper: MemoryRouter });
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Pat Pipes' }));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByLabelText('Company')).toHaveValue('Pipes LLC');
    fireEvent.click(dialog.getByRole('button', { name: 'Save contact' }));

    expect(await dialog.findByRole('alert')).toHaveTextContent('Please provide a valid email');
    expect(dialog.getByLabelText(/Name/)).toHaveValue('Pat Pipes');
  });

  test('each name leads to the page about them', async () => {
    render(<Contacts />, { wrapper: MemoryRouter });
    expect(await screen.findByRole('link', { name: 'Grace Kim' })).toHaveAttribute('href', '/contacts/c1');
  });

  test('a refused delete shows the reason on the page', async () => {
    const reason = 'Grace Kim still has 1 active lease. End the lease or change the owner first.';
    api.contactsAPI.delete.mockRejectedValueOnce({ response: { status: 409, data: { error: reason } } });
    render(<Contacts />, { wrapper: MemoryRouter });
    await screen.findByText('Grace Kim');
    fireEvent.click(screen.getByRole('button', { name: 'Delete Grace Kim' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(reason);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Grace Kim')).toBeInTheDocument();
    expect(window.alert).not.toHaveBeenCalled();
  });

  test('only people who may delete contacts are offered it', async () => {
    usePermissions.mockReturnValue(permissions(false));
    render(<Contacts />, { wrapper: MemoryRouter });
    expect(await screen.findByRole('button', { name: 'Edit Grace Kim' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Delete/ })).not.toBeInTheDocument();
  });
});
