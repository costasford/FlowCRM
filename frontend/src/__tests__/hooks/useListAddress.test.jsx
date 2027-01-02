import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { BrowserRouter, MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import Contacts from '../../pages/Contacts';
import Deals from '../../pages/Deals';
import { BackLink } from '../../components/common/RecordPage';
import * as api from '../../utils/api';
import { usePermissions } from '../../hooks/usePermissions';

jest.mock('../../utils/api');
jest.mock('../../hooks/usePermissions');
jest.mock('../../components/deals/KanbanBoard', () => () => <p>The board</p>);

const Address = () => {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  return <><output data-testid="address">{pathname + search}</output><button type="button" onClick={() => navigate(-1)}>Browser back</button></>;
};
const renderAt = (address) => render(
  <MemoryRouter initialEntries={['/', address]} initialIndex={1}>
    <Address />
    <Routes>
      <Route path="/" element={<p>The dashboard</p>} />
      <Route path="/contacts" element={<Contacts />} />
      <Route path="/contacts/:id" element={<BackLink to="/contacts">All contacts</BackLink>} />
      <Route path="/deals" element={<Deals />} />
      <Route path="/deals/:id" element={<BackLink to="/deals">Leasing pipeline</BackLink>} />
    </Routes>
  </MemoryRouter>
);
const address = () => screen.getByTestId('address').textContent;
const shown = (client) => client.getAll.mock.calls.at(-1)[0];

describe('a list keeps its place', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    usePermissions.mockReturnValue({ canEditRecord: () => true, ui: {} });
    const pagination = (page) => ({ currentPage: page, totalPages: 3, totalCount: 50, limit: 20 });
    api.contactsAPI.getAll.mockImplementation(async ({ page }) => ({ contacts: [{ id: 'c1', name: 'Dana Whitfield', type: 'tenant' }], pagination: pagination(page) }));
    api.dealsAPI.getAll.mockImplementation(async ({ page }) => ({ deals: [{ id: 'd1', title: 'Dana at 3A', stage: 'showing' }], pagination: pagination(page) }));
  });

  test.each(['the browser', 'the link on the page'])('contacts: back through %s', async (how) => {
    renderAt('/contacts');
    await screen.findByText('Dana Whitfield');
    expect(address()).toBe('/contacts');
    fireEvent.change(screen.getByLabelText('Filter by type'), { target: { value: 'tenant' } });
    fireEvent.change(screen.getByLabelText('Search contacts'), { target: { value: 'dana & co' } });
    await waitFor(() => expect(address()).toBe('/contacts?search=dana+%26+co&type=tenant'));
    fireEvent.click(screen.getByRole('button', { name: /next/i }));
    await waitFor(() => expect(address()).toBe('/contacts?search=dana+%26+co&type=tenant&page=2'));

    fireEvent.click(screen.getByRole('link', { name: 'Dana Whitfield' }));
    fireEvent.click(how === 'the browser' ? screen.getByText('Browser back') : await screen.findByRole('link', { name: 'All contacts' }));
    expect(await screen.findByLabelText('Search contacts')).toHaveValue('dana & co');
    expect(screen.getByLabelText('Filter by type')).toHaveValue('tenant');
    await waitFor(() => expect(shown(api.contactsAPI)).toEqual({ page: 2, limit: 20, search: 'dana & co', type: 'tenant' }));
    expect(address()).toContain('page=2');
  });

  test('filtering adds no steps to the history', async () => {
    renderAt('/contacts');
    fireEvent.change(screen.getByLabelText('Filter by type'), { target: { value: 'tenant' } });
    await waitFor(() => expect(address()).toBe('/contacts?type=tenant'));
    fireEvent.click(screen.getByText('Browser back'));
    expect(await screen.findByText('The dashboard')).toBeInTheDocument();
  });

  test('deals: the list view and its filters come back; switching view starts at page 1', async () => {
    renderAt('/deals?view=list&stage=showing&page=2');
    await screen.findByRole('link', { name: 'Dana at 3A' });
    expect(shown(api.dealsAPI)).toEqual({ page: 2, limit: 20, stage: 'showing' });
    fireEvent.click(screen.getByRole('link', { name: 'Dana at 3A' }));
    fireEvent.click(await screen.findByRole('link', { name: 'Leasing pipeline' }));
    await screen.findByRole('link', { name: 'Dana at 3A' });
    expect(address()).toBe('/deals?view=list&stage=showing&page=2');

    fireEvent.click(screen.getByRole('button', { name: 'Board view' }));
    await waitFor(() => expect(address()).toBe('/deals?stage=showing'));
    fireEvent.click(screen.getByRole('button', { name: 'List view' }));
    await waitFor(() => expect(shown(api.dealsAPI)).toEqual({ page: 1, limit: 20, stage: 'showing' }));
    await act(async () => {});
    expect(address()).toBe('/deals?view=list&stage=showing');
  });

  test.each(['abc', '-4', ''])('a page of "%s" in the address means page 1', async (page) => {
    renderAt(`/contacts?page=${page}`);
    await screen.findByText('Dana Whitfield');
    expect(shown(api.contactsAPI)).toEqual({ page: 1, limit: 20 });
  });

  test('a filter with no such option is ignored', async () => {
    renderAt('/contacts?type=Tenant&search=dana');
    await screen.findByText('Dana Whitfield');
    expect(shown(api.contactsAPI)).toEqual({ page: 1, limit: 20, search: 'dana' });
    await waitFor(() => expect(address()).toBe('/contacts?search=dana'));
  });

  test('does not write over an address the router has yet to draw', async () => {
    window.history.replaceState(null, '', '/contacts');
    render(<BrowserRouter><Address /><Contacts /></BrowserRouter>);
    await screen.findByText('Dana Whitfield');
    const choose = (value) => fireEvent.change(screen.getByLabelText('Filter by type'), { target: { value } });
    choose('tenant');
    await waitFor(() => expect(window.location.search).toBe('?type=tenant'));
    await waitFor(() => expect(address()).toBe('/contacts?type=tenant'));
    // What a click on a name does, before the router draws it.
    window.history.pushState({ idx: 9, key: 'next' }, '', '/contacts/c1');
    choose('owner');
    await act(async () => {});
    expect(window.location.pathname + window.location.search).toBe('/contacts/c1');
  });
});
