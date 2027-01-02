import React, { useEffect, useState } from 'react';
import { PlusIcon, MagnifyingGlassIcon, WrenchScrewdriverIcon, PencilIcon, TrashIcon } from '@heroicons/react/24/outline';
import { maintenanceAPI, unitsAPI } from '../utils/api';
import { usePermissions } from '../hooks/usePermissions';
import { usePagedList, useDebounced } from '../hooks/usePagedList';
import { useAddressFilters, useKeepInAddress } from '../hooks/useListAddress';
import { formatDate, formatMoney, errorMessage, PRIORITY_LABELS, MAINTENANCE_STATUS_LABELS } from '../utils/format';
import Badge from '../components/common/Badge';
import { PRIORITY_TONES, MAINTENANCE_TONES } from '../utils/tones';
import { Spinner, LoadError, EmptyState } from '../components/common/Loading';
import FormModal from '../components/common/FormModal';
import Field from '../components/common/Field';
import Pagination from '../components/common/Pagination';
import RecordLink from '../components/common/RecordLink';
import { ContactPicker, PropertyPicker } from '../components/common/RecordPickers';

const EMPTY = {
  propertyId: '', unitId: '', title: '', description: '', priority: 'medium', status: 'open',
  requestedByContactId: '', vendorContactId: '', cost: ''
};

const RequestFormModal = ({ isOpen, onClose, onSaved, request = null }) => {
  const [form, setForm] = useState(EMPTY);
  const [units, setUnits] = useState([]);

  useEffect(() => {
    if (!isOpen) return;
    setForm(request ? Object.fromEntries(Object.keys(EMPTY).map((key) => [key, request[key] ?? ''])) : EMPTY);
  }, [isOpen, request]);

  useEffect(() => {
    setUnits([]);
    if (!isOpen || !form.propertyId) return undefined;
    let current = true; // false once another property is chosen, whose units are wanted instead
    unitsAPI.getAll({ propertyId: form.propertyId })
      .then((res) => { if (current) setUnits(res.units || []); })
      .catch(() => {});
    return () => { current = false; };
  }, [isOpen, form.propertyId]);

  const set = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));
  const pick = (field) => (id) => setForm((current) => ({ ...current, [field]: id }));
  // A unit belongs to one property, so choosing another property clears it.
  const pickProperty = (id) => setForm((current) => ({ ...current, propertyId: id, unitId: id === current.propertyId ? current.unitId : '' }));

  // The saved unit is listed on its own until the units arrive, or for good if it
  // was removed since, so the form never says "Whole property" when it is not.
  const savedUnit = request?.unit;
  const unitOptions = savedUnit && savedUnit.id === form.unitId && !units.some((unit) => unit.id === savedUnit.id)
    ? [savedUnit, ...units] : units;

  const submit = async () => {
    if (request) await maintenanceAPI.update(request.id, form);
    else await maintenanceAPI.create(form);
    await onSaved();
  };

  return (
    <FormModal isOpen={isOpen} onClose={onClose} onSubmit={submit} title={request ? 'Edit request' : 'New maintenance request'} submitLabel={request ? 'Save request' : 'Create request'}>
      <Field label="What needs doing" required value={form.title} onChange={set('title')} maxLength={255} placeholder="e.g. No hot water" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <PropertyPicker label="Property" required value={form.propertyId} selectedLabel={request?.property?.name} onChange={pickProperty} />
        <Field label="Unit" as="select" value={form.unitId} onChange={set('unitId')} disabled={!form.propertyId}
          hint="Leave empty for shared areas or the whole building.">
          <option value="">Whole property</option>
          {unitOptions.map((unit) => <option key={unit.id} value={unit.id}>{unit.label}</option>)}
        </Field>
        <Field label="Priority" as="select" value={form.priority} onChange={set('priority')}>
          {Object.entries(PRIORITY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Field>
        <Field label="Status" as="select" value={form.status} onChange={set('status')}>
          {Object.entries(MAINTENANCE_STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Field>
        <ContactPicker label="Reported by" value={form.requestedByContactId} selectedLabel={request?.requestedBy?.name} onChange={pick('requestedByContactId')} />
        <ContactPicker label="Vendor" type="vendor" value={form.vendorContactId} selectedLabel={request?.vendor?.name} onChange={pick('vendorContactId')}
          hint="Contacts of type Vendor." />
        <Field label="Cost ($)" type="number" min="0" step="0.01" value={form.cost} onChange={set('cost')} />
      </div>
      <Field label="Details" as="textarea" rows={3} value={form.description} onChange={set('description')} />
    </FormModal>
  );
};

const FILTERS = [
  { id: 'active', label: 'To do' },
  { id: 'completed', label: 'Completed' },
  { id: 'cancelled', label: 'Cancelled' },
  { id: '', label: 'All' },
];

const FILTER_DEFAULTS = { search: '', status: 'active' };
const FILTER_CHOICES = { status: FILTERS.map(({ id }) => id) };

const Maintenance = () => {
  const { ui, hasPermission } = usePermissions();
  const canCreate = hasPermission('maintenance.create');
  const kept = useAddressFilters(FILTER_DEFAULTS, FILTER_CHOICES);
  const [filter, setFilter] = useState(kept.status);
  const [search, setSearch] = useState(kept.search);
  const [actionError, setActionError] = useState('');
  const [dialog, setDialog] = useState(null); // { request } to edit, {} for a new one

  const term = useDebounced(search);
  const searching = Boolean(term.trim());
  const list = usePagedList(maintenanceAPI.getAll, { status: filter, search: term }, { key: 'requests', startPage: kept.page });
  useKeepInAddress({ search: term, status: filter, page: list.page }, FILTER_DEFAULTS);

  const change = async (action) => {
    setActionError('');
    try {
      await action();
      await list.reload();
    } catch (error) {
      setActionError(errorMessage(error));
    }
  };

  // The status buttons send the whole request back with one field changed.
  const setStatus = (request, status) => change(() => maintenanceAPI.update(request.id, {
    ...Object.fromEntries(Object.keys(EMPTY).map((key) => [key, request[key] ?? ''])), status
  }));

  const remove = (request) => {
    if (window.confirm(`Delete "${request.title}"?`)) change(() => maintenanceAPI.delete(request.id));
  };

  return (
    <div className="space-y-6">
      <div className="sm:flex sm:items-center">
        <div className="sm:flex-auto">
          <h1 className="text-2xl font-bold text-gray-900">Maintenance</h1>
          <p className="mt-2 text-sm text-gray-700">Repairs and upkeep, most urgent first.</p>
        </div>
        {canCreate && (
          <div className="mt-4 sm:mt-0 sm:ml-16 sm:flex-none">
            <button type="button" className="btn-primary inline-flex items-center" onClick={() => setDialog({})}>
              <PlusIcon className="h-4 w-4 mr-2" aria-hidden="true" />New request
            </button>
          </div>
        )}
      </div>

      <div className="relative">
        <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" aria-hidden="true" />
        <input type="search" aria-label="Search requests" placeholder="Search by what needs doing, property, unit or vendor…" className="input-field pl-10"
          value={search} onChange={(event) => setSearch(event.target.value)} />
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter requests">
        {FILTERS.map((option) => (
          <button key={option.id} type="button" aria-pressed={filter === option.id} onClick={() => setFilter(option.id)}
            className={`px-3 py-1.5 rounded-full text-sm font-medium border ${filter === option.id ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}>
            {option.label}
          </button>
        ))}
      </div>

      {actionError && <div role="alert" className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">{actionError}</div>}

      {list.loading ? <Spinner label="Loading maintenance requests" /> : list.error ? <LoadError message={list.error} onRetry={list.reload} /> : (
        <div className="card">
          {list.items.length === 0 ? (
            <EmptyState icon={WrenchScrewdriverIcon} title={searching ? 'No requests match' : filter === 'active' ? 'Nothing to do' : 'No requests here'}>
              {searching ? 'Try a different search or filter.' : filter === 'active' ? 'Every request is completed or cancelled.' : 'Requests appear here as they are logged.'}
            </EmptyState>
          ) : (
            <ul className="divide-y divide-gray-200">
              {list.items.map((request) => {
                const done = request.status === 'completed' || request.status === 'cancelled';
                return (
                  <li key={request.id} className="py-4 sm:flex sm:items-start sm:justify-between gap-6">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-sm font-semibold text-gray-900">{request.title}</h2>
                        <Badge tone={PRIORITY_TONES[request.priority]}>{PRIORITY_LABELS[request.priority]}</Badge>
                        <Badge tone={MAINTENANCE_TONES[request.status]}>{MAINTENANCE_STATUS_LABELS[request.status]}</Badge>
                      </div>
                      <p className="mt-1 text-sm text-gray-600">
                        <RecordLink to="properties" record={request.property} />{request.unit ? ` · ${request.unit.label}` : ' · whole property'}
                      </p>
                      {request.description && <p className="mt-1 text-sm text-gray-700">{request.description}</p>}
                      <p className="mt-1 text-xs text-gray-500">
                        Opened {formatDate(request.createdAt)}
                        {request.requestedBy && <> · reported by <RecordLink to="contacts" record={request.requestedBy} /></>}
                        {request.vendor && <> · vendor: <RecordLink to="contacts" record={request.vendor} />{request.vendor.companyName ? `, ${request.vendor.companyName}` : ''}</>}
                        {request.completedAt ? ` · completed ${formatDate(request.completedAt)}` : ''}
                        {request.cost !== null ? ` · cost ${formatMoney(request.cost)}` : ''}
                      </p>
                    </div>
                    {ui.canEditMaintenance && (
                      <div className="mt-3 sm:mt-0 flex items-center gap-3 flex-none text-sm">
                        {request.status === 'open' && (
                          <button type="button" className="text-blue-600 hover:text-blue-800 font-medium" onClick={() => setStatus(request, 'in_progress')}>Start</button>
                        )}
                        {!done && (
                          <button type="button" className="text-green-700 hover:text-green-900 font-medium" onClick={() => setStatus(request, 'completed')}>Complete</button>
                        )}
                        {done && (
                          <button type="button" className="text-blue-600 hover:text-blue-800 font-medium" onClick={() => setStatus(request, 'open')}>Reopen</button>
                        )}
                        <button type="button" className="text-gray-500 hover:text-gray-700" aria-label={`Edit ${request.title}`} onClick={() => setDialog({ request })}>
                          <PencilIcon className="h-4 w-4" aria-hidden="true" />
                        </button>
                        {ui.canDeleteMaintenance && (
                          <button type="button" className="text-gray-500 hover:text-red-700" aria-label={`Delete ${request.title}`} onClick={() => remove(request)}>
                            <TrashIcon className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
      {!list.error && <Pagination pagination={list.pagination} onPage={list.setPage} noun={['request', 'requests']} />}

      <RequestFormModal isOpen={dialog !== null} request={dialog?.request || null} onClose={() => setDialog(null)}
        onSaved={async () => { await list.reload(); setDialog(null); setActionError(''); }} />
    </div>
  );
};

export default Maintenance;
