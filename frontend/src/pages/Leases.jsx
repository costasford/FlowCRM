import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PlusIcon, MagnifyingGlassIcon, DocumentTextIcon, ArrowDownTrayIcon } from '@heroicons/react/24/outline';
import { leasesAPI } from '../utils/api';
import { usePermissions } from '../hooks/usePermissions';
import { usePagedList, useDebounced } from '../hooks/usePagedList';
import { useAddressFilters, useKeepInAddress } from '../hooks/useListAddress';
import { formatDate, formatMoney, todayISO, errorMessage, LEASE_STATUS_LABELS } from '../utils/format';
import Badge from '../components/common/Badge';
import { LEASE_TONES } from '../utils/tones';
import { Spinner, LoadError, EmptyState } from '../components/common/Loading';
import Pagination from '../components/common/Pagination';
import LeaseFormModal from '../components/leases/LeaseFormModal';
import LeaseTerm from '../components/leases/LeaseTerm';
import RecordLink from '../components/common/RecordLink';

const FILTERS = [
  { id: 'active', label: 'Active', params: { status: 'active' } },
  { id: 'expiring', label: 'Ending in 60 days', params: { expiringWithinDays: 60 } },
  { id: 'draft', label: 'Drafts', params: { status: 'draft' } },
  { id: 'ended', label: 'Ended', params: { status: 'ended' } },
  { id: 'all', label: 'All', params: {} },
];

const tabClass = (selected) =>
  `px-4 py-2 text-sm font-medium border-b-2 -mb-px ${selected ? 'border-blue-600 text-blue-700 dark:text-blue-400' : 'border-transparent text-gray-600 hover:text-gray-900'}`;

/** Turn rent-roll rows into a CSV file and hand it to the browser to save. */
const downloadRentRoll = (rows) => {
  const quote = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
  const header = ['Property', 'Unit', 'Status', 'Tenant', 'Monthly rent', 'Asking rent', 'Deposit', 'Lease start', 'Lease end'];
  const lines = rows.map((row) => [
    row.propertyName, row.unitLabel, row.occupied ? 'Occupied' : 'Vacant', row.tenantName, row.rentAmount, row.marketRent,
    row.depositAmount, row.leaseStart, row.leaseEnd
  ].map(quote).join(','));
  const blob = new Blob([[header.map(quote).join(','), ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `rent-roll-${todayISO()}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
};

const FILTER_DEFAULTS = { view: 'leases', search: '', show: 'active' };
const FILTER_CHOICES = { view: ['leases', 'rent-roll'], show: FILTERS.map(({ id }) => id) };

/** The filters and results of the lease list. Lives in the page, so they survive a look at the rent roll. */
const useLeaseList = (kept) => {
  const [filter, setFilter] = useState(kept.show);
  const [search, setSearch] = useState(kept.search);
  const term = useDebounced(search);
  const { params } = FILTERS.find((candidate) => candidate.id === filter);
  const list = usePagedList(leasesAPI.getAll, { ...params, search: term }, { key: 'leases', startPage: kept.page });
  return { ...list, filter, setFilter, search, setSearch, term, searching: Boolean(term.trim()) };
};

const LeaseList = ({ list, canManage, canDelete, onEdit }) => {
  const { filter, setFilter, search, setSearch } = list;
  const [actionError, setActionError] = useState('');

  const attempt = async (question, action) => {
    if (!window.confirm(question)) return;
    setActionError('');
    try {
      await action();
      await list.reload();
    } catch (error) {
      setActionError(errorMessage(error));
    }
  };

  const describe = (lease) => `${lease.tenant?.name || 'the tenant'}'s lease on ${lease.unit?.label}`;

  return (
    <div className="space-y-4">
      <div className="relative">
        <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" aria-hidden="true" />
        <input type="search" aria-label="Search leases" placeholder="Search by tenant, property or unit…" className="input-field pl-10"
          value={search} onChange={(event) => setSearch(event.target.value)} />
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter leases">
        {FILTERS.map((option) => (
          <button key={option.id} type="button" aria-pressed={filter === option.id} onClick={() => setFilter(option.id)}
            className={`px-3 py-1.5 rounded-full text-sm font-medium border ${filter === option.id ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}>
            {option.label}
          </button>
        ))}
      </div>

      {actionError && <div role="alert" className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">{actionError}</div>}

      {list.loading ? <Spinner label="Loading leases" /> : list.error ? <LoadError message={list.error} onRetry={list.reload} /> : (
        <div className="card">
          {list.items.length === 0 ? (
            <EmptyState icon={DocumentTextIcon} title={list.searching ? 'No leases match' : 'No leases here'}>
              {list.searching ? 'Try a different search or filter.' : filter === 'expiring' ? 'Nothing ends in the next 60 days.' : 'Leases you create appear in this list.'}
            </EmptyState>
          ) : (
            <div className="relative overflow-x-auto">
              <table className="min-w-[640px] w-full text-sm">
                <thead>
                  <tr className="text-left text-gray-500 border-b border-gray-200">
                    <th scope="col" className="py-2 pr-4 font-medium">Tenant</th>
                    <th scope="col" className="py-2 pr-4 font-medium">Unit</th>
                    <th scope="col" className="py-2 pr-4 font-medium">Term</th>
                    <th scope="col" className="py-2 pr-4 font-medium text-right">Rent / month</th>
                    <th scope="col" className="py-2 pr-4 font-medium">Status</th>
                    <th scope="col" className="py-2 font-medium"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {list.items.map((lease) => (
                    <tr key={lease.id}>
                      <th scope="row" className="py-3 pr-4 text-left font-medium"><RecordLink to="contacts" record={lease.tenant} /></th>
                      <td className="py-3 pr-4">
                        <RecordLink to="properties" record={lease.unit?.property} />
                        <span className="text-gray-600"> · {lease.unit?.label}</span>
                      </td>
                      <td className="py-3 pr-4 text-gray-600"><LeaseTerm lease={lease} /></td>
                      <td className="py-3 pr-4 text-right font-medium text-gray-900">{formatMoney(lease.rentAmount)}</td>
                      <td className="py-3 pr-4"><Badge tone={LEASE_TONES[lease.status]}>{LEASE_STATUS_LABELS[lease.status]}</Badge></td>
                      <td className="py-3 text-right whitespace-nowrap">
                        {canManage && lease.status !== 'ended' && (
                          <button type="button" className="text-blue-600 hover:text-blue-800 font-medium" onClick={() => onEdit(lease)}>Edit</button>
                        )}
                        {canManage && lease.status === 'active' && (
                          <button type="button" className="text-blue-600 hover:text-blue-800 font-medium ml-3"
                            onClick={() => attempt(`End ${describe(lease)}? The unit becomes vacant and the lease is kept as history.`, () => leasesAPI.end(lease.id))}>End</button>
                        )}
                        {canDelete && lease.status === 'draft' && (
                          <button type="button" className="text-red-700 hover:text-red-900 font-medium ml-3"
                            onClick={() => attempt(`Delete the draft of ${describe(lease)}?`, () => leasesAPI.delete(lease.id))}>Delete</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
      {!list.error && <Pagination pagination={list.pagination} onPage={list.setPage} noun={['lease', 'leases']} />}
    </div>
  );
};

const RentRoll = ({ refreshKey }) => {
  const [roll, setRoll] = useState(null);
  const [loadError, setLoadError] = useState('');

  const load = useCallback(async () => {
    setLoadError('');
    try {
      setRoll(await leasesAPI.getRentRoll());
    } catch (error) {
      setLoadError(errorMessage(error, 'The rent roll could not be loaded.'));
    }
  }, []);

  useEffect(() => { load(); }, [load, refreshKey]);

  if (loadError) return <LoadError message={loadError} onRetry={load} />;
  if (!roll) return <Spinner label="Loading rent roll" />;

  const { rows, totals } = roll;
  const tiles = [
    ['Rent / month', formatMoney(totals.monthlyRent), `${formatMoney(totals.annualRent)} a year`],
    ['Occupancy', totals.occupancyRate === null ? '—' : `${totals.occupancyRate}%`, `${totals.occupiedCount} of ${totals.unitCount} units`],
    ['Vacancy cost / month', formatMoney(totals.vacancyLoss), `${totals.vacantCount} vacant at asking rent`],
    ['Deposits held', formatMoney(totals.depositsHeld), 'on active leases'],
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
        {tiles.map(([label, value, note]) => (
          <div key={label} className="card">
            <p className="text-sm font-medium text-gray-600">{label}</p>
            <p className="mt-1 text-2xl font-bold text-gray-900">{value}</p>
            <p className="text-xs text-gray-500">{note}</p>
          </div>
        ))}
      </div>

      <div className="card">
        <div className="flex items-center justify-between mb-4">
          <p className="text-sm text-gray-600">Expected rent from active leases. Payments received are not tracked here.</p>
          <button type="button" className="btn-secondary inline-flex items-center flex-none ml-4" onClick={() => downloadRentRoll(rows)} disabled={rows.length === 0}>
            <ArrowDownTrayIcon className="h-4 w-4 mr-2" aria-hidden="true" />Download CSV
          </button>
        </div>
        {rows.length === 0 ? (
          <EmptyState icon={DocumentTextIcon} title="No units yet">Add units to a property to see them here.</EmptyState>
        ) : (
          <div className="relative overflow-x-auto">
            <table className="min-w-[640px] w-full text-sm">
              <thead>
                <tr className="text-left text-gray-500 border-b border-gray-200">
                  <th scope="col" className="py-2 pr-4 font-medium">Property</th>
                  <th scope="col" className="py-2 pr-4 font-medium">Unit</th>
                  <th scope="col" className="py-2 pr-4 font-medium">Tenant</th>
                  <th scope="col" className="py-2 pr-4 font-medium">Lease ends</th>
                  <th scope="col" className="py-2 pr-4 font-medium text-right">Asking rent</th>
                  <th scope="col" className="py-2 font-medium text-right">Rent / month</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {rows.map((row) => (
                  <tr key={row.unitId}>
                    <td className="py-2.5 pr-4"><Link to={`/properties/${row.propertyId}`} className="text-blue-600 hover:text-blue-800">{row.propertyName}</Link></td>
                    <th scope="row" className="py-2.5 pr-4 text-left font-medium text-gray-900 whitespace-nowrap">{row.unitLabel}</th>
                    <td className="py-2.5 pr-4">{row.occupied ? <RecordLink to="contacts" record={{ id: row.tenantId, name: row.tenantName }} /> : <Badge tone="yellow">Vacant</Badge>}</td>
                    <td className="py-2.5 pr-4 text-gray-600 whitespace-nowrap">{row.occupied ? (row.leaseEnd ? formatDate(row.leaseEnd) : 'Month-to-month') : '—'}</td>
                    <td className="py-2.5 pr-4 text-right text-gray-600">{formatMoney(row.marketRent)}</td>
                    <td className="py-2.5 text-right font-medium text-gray-900">{formatMoney(row.rentAmount)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-gray-300 font-semibold text-gray-900">
                  <th scope="row" colSpan={5} className="py-3 pr-4 text-left">Total</th>
                  <td className="py-3 text-right">{formatMoney(totals.monthlyRent)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

const Leases = () => {
  const { ui } = usePermissions();
  const kept = useAddressFilters(FILTER_DEFAULTS, FILTER_CHOICES);
  const [tab, setTab] = useState(kept.view);
  const [dialog, setDialog] = useState(null); // { lease } to edit, {} for a new one
  const [rentRollKey, setRentRollKey] = useState(0);
  const list = useLeaseList(kept);
  useKeepInAddress({ view: tab, search: list.term, show: list.filter, page: list.page }, FILTER_DEFAULTS);

  const saved = async () => {
    await list.reload();
    setDialog(null);
    setRentRollKey((key) => key + 1);
  };

  return (
    <div className="space-y-6">
      <div className="sm:flex sm:items-center">
        <div className="sm:flex-auto">
          <h1 className="text-2xl font-bold text-gray-900">Leases</h1>
          <p className="mt-2 text-sm text-gray-700">Who rents what, until when, and the rent it should bring in.</p>
        </div>
        {ui.canManageLeases && (
          <div className="mt-4 sm:mt-0 sm:ml-16 sm:flex-none">
            <button type="button" className="btn-primary inline-flex items-center" onClick={() => setDialog({})}>
              <PlusIcon className="h-4 w-4 mr-2" aria-hidden="true" />New lease
            </button>
          </div>
        )}
      </div>

      <div className="border-b border-gray-200 flex" role="tablist" aria-label="Lease views">
        <button type="button" role="tab" aria-selected={tab === 'leases'} className={tabClass(tab === 'leases')} onClick={() => setTab('leases')}>Leases</button>
        <button type="button" role="tab" aria-selected={tab === 'rent-roll'} className={tabClass(tab === 'rent-roll')} onClick={() => setTab('rent-roll')}>Rent roll</button>
      </div>

      {tab === 'leases'
        ? <LeaseList list={list} canManage={ui.canManageLeases} canDelete={ui.canDeleteLeases} onEdit={(lease) => setDialog({ lease })} />
        : <RentRoll refreshKey={rentRollKey} />}

      <LeaseFormModal isOpen={dialog !== null} lease={dialog?.lease || null} onClose={() => setDialog(null)} onSaved={saved} />
    </div>
  );
};

export default Leases;
