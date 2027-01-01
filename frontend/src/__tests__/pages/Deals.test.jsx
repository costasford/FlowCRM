import React from 'react';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Deals from '../../pages/Deals';
import { DealCardView } from '../../components/deals/DealCard';
import * as api from '../../utils/api';
import { usePermissions } from '../../hooks/usePermissions';
import { todayISO } from '../../utils/format';

jest.mock('../../utils/api');
jest.mock('../../hooks/usePermissions');
jest.mock('../../components/leases/LeaseFormModal', () => ({ isOpen, preset }) => (
  isOpen ? <output data-testid="lease-preset">{JSON.stringify(preset)}</output> : null
));

// jsdom has no layout to drag across, so the tests call the board's drag handlers.
let mockDrag;
jest.mock('@dnd-kit/core', () => {
  const actual = jest.requireActual('@dnd-kit/core');
  return { ...actual, DndContext: (props) => { mockDrag = props; return <actual.DndContext {...props} />; } };
});

const deal = (overrides = {}) => ({
  id: 'd1', title: 'Dana at 3A', description: 'Has a cat', stage: 'inquiry', status: 'open', value: '22200.00',
  probability: 50, priority: 'medium', closeDate: '2027-03-05', createdAt: '2027-01-02T18:00:00.000Z',
  contactId: 'c1', contact: { id: 'c1', name: 'Dana Whitfield', email: 'dana@example.com' },
  propertyId: 'p1', property: { id: 'p1', name: 'Harbor View' },
  unitId: 'u1', unit: { id: 'u1', label: '3A', marketRent: '1850.00' },
  ...overrides
});

const serveList = (deals, pagination = {}) => api.dealsAPI.getAll.mockResolvedValue({
  deals, pagination: { currentPage: 1, totalPages: 1, totalCount: deals.length, limit: 20, ...pagination }
});
const serveBoard = (pipeline) => api.dealsAPI.getPipeline.mockResolvedValue({
  pipeline: { inquiry: [], showing: [], application: [], approval: [], leased: [], lost: [], ...pipeline }, stats: {}
});
const allow = (ui = {}) => usePermissions.mockReturnValue({
  ui: { canCreateDeals: true, canEditDeals: true, canDeleteDeals: true, canManageLeases: true, ...ui }
});

const openList = async (user) => {
  render(<Deals />);
  await user.click(screen.getByRole('button', { name: 'List view' }));
  return screen.findByRole('row', { name: /Dana at 3A/ });
};

// A dialog takes the focus a moment after it opens, which would interrupt typing.
const dialogReady = () => waitFor(() => expect(screen.getByTestId('modal-panel')).toHaveFocus());

describe('Leasing pipeline page', () => {
  let user;
  beforeEach(() => {
    jest.clearAllMocks();
    user = userEvent.setup();
    allow();
    serveBoard({ inquiry: [deal()] });
    serveList([deal()]);
    api.dealsAPI.updateStage = jest.fn().mockResolvedValue({});
    ['create', 'update', 'delete'].forEach((name) => api.dealsAPI[name].mockResolvedValue({}));
    api.contactsAPI.getAll.mockResolvedValue({ contacts: [] });
    api.propertiesAPI.getAll.mockResolvedValue({ properties: [] });
    api.unitsAPI.getAll.mockResolvedValue({ units: [] });
    window.confirm = jest.fn(() => true);
  });

  describe('list', () => {
    test('is only fetched once it is opened, and shows the move-in day as stored', async () => {
      render(<Deals />);
      await screen.findByText('Dana at 3A');
      expect(api.dealsAPI.getAll).not.toHaveBeenCalled();

      await user.click(screen.getByRole('button', { name: 'List view' }));
      const row = await screen.findByRole('row', { name: /Dana at 3A/ });
      expect(screen.getByRole('columnheader', { name: 'Expected move-in' })).toBeInTheDocument();
      expect(row).toHaveTextContent('Mar 5, 2027');
      expect(row).toHaveTextContent('Harbor View · 3A');
      expect(row).toHaveTextContent('$22,200');
    });

    test('pages through deals past the first 20', async () => {
      serveList([deal()], { totalPages: 2, totalCount: 21 });
      await openList(user);
      expect(screen.getByText('1–20 of 21 deals')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Next' }));
      await waitFor(() => expect(api.dealsAPI.getAll).toHaveBeenLastCalledWith({ page: 2, limit: 20 }));
    });

    test('searches and filters by stage on the server, and keeps both across a visit to the board', async () => {
      await openList(user);
      await user.type(screen.getByRole('searchbox', { name: 'Search deals' }), 'harbor');
      await user.selectOptions(screen.getByRole('combobox', { name: 'Filter by stage' }), 'showing');
      await waitFor(() => expect(api.dealsAPI.getAll).toHaveBeenLastCalledWith({ page: 1, limit: 20, search: 'harbor', stage: 'showing' }));

      await user.click(screen.getByRole('button', { name: 'Board view' }));
      await user.click(screen.getByRole('button', { name: 'List view' }));
      expect(screen.getByRole('searchbox', { name: 'Search deals' })).toHaveValue('harbor');
      expect(screen.getByRole('combobox', { name: 'Filter by stage' })).toHaveValue('showing');
    });

    test('says so when nothing matches, and when the list cannot be loaded', async () => {
      await openList(user);
      serveList([]);
      await user.selectOptions(screen.getByRole('combobox', { name: 'Filter by stage' }), 'lost');
      expect(await screen.findByText('No deals match')).toBeInTheDocument();

      api.dealsAPI.getAll.mockRejectedValue({ response: { data: { error: 'Server is restarting' } } });
      await user.selectOptions(screen.getByRole('combobox', { name: 'Filter by stage' }), 'leased');
      expect(await screen.findByRole('alert')).toHaveTextContent('Server is restarting');
    });
  });

  describe('permissions', () => {
    test('someone who cannot delete deals gets no delete buttons', async () => {
      allow({ canDeleteDeals: false });
      await openList(user);
      expect(screen.getByRole('button', { name: 'Edit Dana at 3A' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /^Delete/ })).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'View Dana at 3A' }));
      expect(screen.getByRole('button', { name: 'Edit deal' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /^Delete/ })).not.toBeInTheDocument();
    });

    test('someone who can only look gets no new, edit or stage controls', async () => {
      allow({ canCreateDeals: false, canEditDeals: false, canDeleteDeals: false });
      const row = await openList(user);
      expect(screen.queryByRole('button', { name: 'New deal' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /^Edit/ })).not.toBeInTheDocument();
      expect(within(row).queryByRole('combobox')).not.toBeInTheDocument();
      expect(row).toHaveTextContent('Inquiry');
    });
  });

  describe('changes', () => {
    test('a saved stage change shows the new stage', async () => {
      await openList(user);
      api.dealsAPI.updateStage.mockImplementation(async () => { serveList([deal({ stage: 'showing' })]); });
      await user.selectOptions(screen.getByRole('combobox', { name: 'Stage of Dana at 3A' }), 'showing');

      expect(api.dealsAPI.updateStage).toHaveBeenCalledWith('d1', 'showing');
      await waitFor(() => expect(screen.getByRole('combobox', { name: 'Stage of Dana at 3A' })).toHaveAttribute('aria-busy', 'false'));
      expect(screen.getByRole('combobox', { name: 'Stage of Dana at 3A' })).toHaveValue('showing');
    });

    test('a failed stage change says so and goes back to the true stage', async () => {
      await openList(user);
      api.dealsAPI.updateStage.mockRejectedValue({ response: { data: { error: 'Failed to update deal stage' } } });
      await user.selectOptions(screen.getByRole('combobox', { name: 'Stage of Dana at 3A' }), 'leased');

      expect(await screen.findByRole('alert')).toHaveTextContent('The stage of "Dana at 3A" was not changed. Failed to update deal stage');
      await waitFor(() => expect(screen.getByRole('combobox', { name: 'Stage of Dana at 3A' })).toHaveValue('inquiry'));
      expect(screen.queryByText(/is marked Leased/)).not.toBeInTheDocument();
    });

    test('a failed delete says why and keeps the deal', async () => {
      await openList(user);
      api.dealsAPI.delete.mockRejectedValue({ response: { data: { error: 'Failed to delete deal' } } });
      await user.click(screen.getByRole('button', { name: 'Delete Dana at 3A' }));

      expect(await screen.findByRole('alert')).toHaveTextContent('"Dana at 3A" was not deleted. Failed to delete deal');
      expect(screen.getByRole('row', { name: /Dana at 3A/ })).toBeInTheDocument();
    });

    test('a new deal appears in the list', async () => {
      await openList(user);
      await user.click(screen.getByRole('button', { name: 'New deal' }));
      await dialogReady();
      await user.type(screen.getByRole('textbox', { name: 'Title' }), 'Lee at 2B');
      api.dealsAPI.create.mockImplementation(async () => { serveList([deal({ id: 'd2', title: 'Lee at 2B' }), deal()]); });
      await user.click(screen.getByRole('button', { name: 'Create deal' }));

      expect(await screen.findByRole('row', { name: /Lee at 2B/ })).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    test('a leased deal offers a lease filled in with its unit, tenant and rent', async () => {
      await openList(user);
      await user.selectOptions(screen.getByRole('combobox', { name: 'Stage of Dana at 3A' }), 'leased');
      await user.click(await screen.findByRole('button', { name: 'Create lease' }));

      expect(JSON.parse(screen.getByTestId('lease-preset').textContent)).toEqual({
        unitId: 'u1', tenantContactId: 'c1', tenantName: 'Dana Whitfield', rentAmount: '1850.00'
      });
    });
  });

  describe('details', () => {
    const openDetails = async () => {
      await openList(user);
      await user.click(screen.getByRole('button', { name: 'View Dana at 3A' }));
      return screen.getByRole('dialog');
    };

    test('shows the property, unit and move-in date', async () => {
      const dialog = await openDetails();
      expect(dialog).toHaveTextContent('PropertyHarbor View');
      expect(dialog).toHaveTextContent('Unit3A');
      expect(dialog).toHaveTextContent('Expected move-inMar 5, 2027');
    });

    test('a failed stage change is reported inside the dialog, which keeps the true stage', async () => {
      const dialog = await openDetails();
      api.dealsAPI.updateStage.mockRejectedValue({ response: { data: { error: 'Failed to update deal stage' } } });
      await user.selectOptions(within(dialog).getByRole('combobox'), 'lost');

      expect(await within(dialog).findByRole('alert')).toHaveTextContent('was not changed');
      await waitFor(() => expect(within(dialog).getByRole('combobox')).toHaveValue('inquiry'));
    });

    test('keeps a saved stage when the list cannot be reloaded after it', async () => {
      const row = await openList(user);
      await user.click(within(row).getByRole('button', { name: /^View/ }));
      const dialog = await screen.findByRole('dialog');
      api.dealsAPI.getAll.mockRejectedValue({ response: { status: 503, data: {} } });
      await user.selectOptions(within(dialog).getByRole('combobox', { name: /Stage/ }), 'showing');
      await waitFor(() => expect(within(dialog).getByRole('combobox', { name: /Stage/ })).toBeEnabled());
      expect(within(dialog).getByRole('combobox', { name: /Stage/ })).toHaveValue('showing');
    });

    test('stays open with the new stage when the deal no longer matches the filter', async () => {
      const dialog = await openDetails();
      api.dealsAPI.updateStage.mockImplementation(async () => { serveList([]); });
      await user.selectOptions(within(dialog).getByRole('combobox'), 'showing');

      expect(await screen.findByText('No deals yet')).toBeInTheDocument();
      await waitFor(() => expect(within(dialog).getByRole('combobox')).toHaveAttribute('aria-busy', 'false'));
      expect(within(dialog).getByRole('combobox')).toHaveValue('showing');
    });

    test('deleting closes the dialog and removes the row', async () => {
      const dialog = await openDetails();
      api.dealsAPI.delete.mockImplementation(async () => { serveList([]); });
      await user.click(within(dialog).getByRole('button', { name: 'Delete deal' }));

      expect(await screen.findByText('No deals yet')).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  describe('form', () => {
    const openEdit = async () => {
      await openList(user);
      await user.click(screen.getByRole('button', { name: 'Edit Dana at 3A' }));
      await dialogReady();
    };

    test('shows the saved prospect, property and unit, even when the units cannot be loaded', async () => {
      api.unitsAPI.getAll.mockRejectedValue(new Error('offline'));
      await openEdit();
      expect(screen.getByRole('combobox', { name: 'Prospect' })).toHaveValue('Dana Whitfield');
      expect(screen.getByRole('combobox', { name: 'Property' })).toHaveValue('Harbor View');
      expect(screen.getByRole('combobox', { name: 'Unit' })).toHaveDisplayValue(/3A/);
    });

    test('a suggested value is in whole cents', async () => {
      api.unitsAPI.getAll.mockResolvedValue({ units: [{ id: 'u5', label: '5E', marketRent: '500.10' }] });
      serveList([deal({ value: null, unitId: null, unit: null })]);
      await openList(user);
      await user.click(screen.getByRole('button', { name: /^Edit/ }));
      await screen.findByRole('option', { name: /5E/ });
      await user.selectOptions(screen.getByRole('combobox', { name: 'Unit' }), 'u5');
      expect(screen.getByRole('spinbutton', { name: 'Value ($)' })).toHaveValue(6001.2);
    });

    test('changing the property clears the unit and lists the new property\'s units', async () => {
      api.propertiesAPI.getAll.mockResolvedValue({ properties: [{ id: 'p2', name: 'Mill Court' }] });
      api.unitsAPI.getAll.mockImplementation(async ({ propertyId }) => ({
        units: propertyId === 'p2' ? [{ id: 'u9', label: '9C' }] : [{ id: 'u1', label: '3A' }]
      }));
      await openEdit();
      await user.click(screen.getByRole('combobox', { name: 'Property' }));
      await user.click(await screen.findByRole('option', { name: /Mill Court/ }));

      const unit = screen.getByRole('combobox', { name: 'Unit' });
      expect(await within(unit).findByRole('option', { name: '9C' })).toBeInTheDocument();
      expect(within(unit).queryByRole('option', { name: /3A/ })).not.toBeInTheDocument();
      expect(unit).toHaveValue('');

      await user.click(screen.getByRole('button', { name: 'Save deal' }));
      expect(api.dealsAPI.update).toHaveBeenCalledWith('d1', expect.objectContaining({ contactId: 'c1', propertyId: 'p2', unitId: '' }));
    });
  });

  describe('board', () => {
    test('a failed move says so and puts the card back', async () => {
      render(<Deals />);
      await screen.findByText('Dana at 3A');
      api.dealsAPI.updateStage.mockRejectedValue({ response: { data: { error: 'Failed to update deal stage' } } });

      const active = { id: 'd1' };
      act(() => mockDrag.onDragStart({ active }));
      act(() => mockDrag.onDragOver({ active, over: { id: 'showing' } }));
      await act(() => mockDrag.onDragEnd({ active, over: { id: 'd1' } }));

      expect(api.dealsAPI.updateStage).toHaveBeenCalledWith('d1', 'showing');
      expect(await screen.findByRole('alert')).toHaveTextContent('The stage of "Dana at 3A" was not changed.');
      expect(screen.getAllByText('No deals in this stage')).toHaveLength(5);
      expect(api.dealsAPI.getPipeline).toHaveBeenCalledTimes(2);
    });

    test('a card picked up while another move is being saved is saved too', async () => {
      const second = deal({ id: 'd2', title: 'Lee at 2B' });
      serveBoard({ inquiry: [deal(), second] });
      let finishFirst;
      api.dealsAPI.updateStage.mockImplementation((id) => (id === 'd1' ? new Promise((resolve) => { finishFirst = resolve; }) : Promise.resolve({})));
      render(<Deals />);
      await screen.findByText('Lee at 2B');
      const pickUp = (id) => act(() => mockDrag.onDragStart({ active: { id } }));
      const moveTo = (id, stage) => act(() => mockDrag.onDragOver({ active: { id }, over: { id: stage } }));
      const drop = (id, stage) => act(async () => { mockDrag.onDragEnd({ active: { id }, over: { id: stage } }); });

      pickUp('d1');
      moveTo('d1', 'showing');
      await drop('d1', 'showing');
      pickUp('d2');
      serveBoard({ inquiry: [second], showing: [deal({ stage: 'showing' })] });
      api.dealsAPI.getPipeline.mockClear();
      await act(async () => finishFirst({}));
      expect(api.dealsAPI.getPipeline).not.toHaveBeenCalled(); // it would put the held card back

      moveTo('d2', 'showing');
      await drop('d2', 'showing');
      expect(api.dealsAPI.updateStage.mock.calls).toEqual([['d1', 'showing'], ['d2', 'showing']]);
      expect(api.dealsAPI.getPipeline).toHaveBeenCalledTimes(1);
    });

    test('a pipeline that cannot be loaded is not shown as an empty one', async () => {
      api.dealsAPI.getPipeline.mockRejectedValue({ response: { data: { error: 'Server is restarting' } } });
      render(<Deals />);
      expect(await screen.findByRole('alert')).toHaveTextContent('Server is restarting');
      expect(screen.queryByText('No deals in this stage')).not.toBeInTheDocument();
    });

    test('a card is overdue the day after the move-in date, not on it', () => {
      const { rerender } = render(<DealCardView deal={deal({ closeDate: todayISO() })} />);
      expect(screen.getByTitle('Expected move-in')).toBeInTheDocument();

      rerender(<DealCardView deal={deal({ closeDate: '2020-03-05' })} />);
      expect(screen.getByTitle('Expected move-in has passed')).toHaveTextContent('Mar 5, 2020');
    });
  });
});
