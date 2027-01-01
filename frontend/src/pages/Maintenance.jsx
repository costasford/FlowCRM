import React, { useCallback, useEffect, useState } from 'react';
import { PlusIcon, WrenchScrewdriverIcon, PencilIcon, TrashIcon } from '@heroicons/react/24/outline';
import { maintenanceAPI, propertiesAPI, unitsAPI, contactsAPI } from '../utils/api';
import { usePermissions } from '../hooks/usePermissions';
import { formatDate, formatMoney, errorMessage, PRIORITY_LABELS, MAINTENANCE_STATUS_LABELS } from '../utils/format';
import Badge from '../components/common/Badge';
import { PRIORITY_TONES, MAINTENANCE_TONES } from '../utils/tones';
import { Spinner, LoadError, EmptyState } from '../components/common/Loading';
import FormModal from '../components/common/FormModal';
import Field from '../components/common/Field';

const EMPTY = {
  propertyId: '', unitId: '', title: '', description: '', priority: 'medium', status: 'open',
  requestedByContactId: '', vendorContactId: '', cost: ''
};

const RequestFormModal = ({ isOpen, onClose, onSaved, request = null }) => {
  const [form, setForm] = useState(EMPTY);
  const [properties, setProperties] = useState([]);
  const [units, setUnits] = useState([]);
  const [contacts, setContacts] = useState([]);

  useEffect(() => {
    if (!isOpen) return;
    setForm(request ? Object.fromEntries(Object.keys(EMPTY).map((key) => [key, request[key] ?? ''])) : EMPTY);
    propertiesAPI.getAll({ limit: 100 }).then((res) => setProperties(res.properties || [])).catch(() => setProperties([]));
    contactsAPI.getAll({ limit: 100 }).then((res) => setContacts(res.contacts || [])).catch(() => setContacts([]));
  }, [isOpen, request]);

  useEffect(() => {
    if (!isOpen || !form.propertyId) {
      setUnits([]);
      return;
    }
    unitsAPI.getAll({ propertyId: form.propertyId }).then((res) => setUnits(res.units || [])).catch(() => setUnits([]));
  }, [isOpen, form.propertyId]);

  const set = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));
  const pickProperty = (event) => setForm((current) => ({ ...current, propertyId: event.target.value, unitId: '' }));

  const submit = async () => {
    if (request) await maintenanceAPI.update(request.id, form);
    else await maintenanceAPI.create(form);
    onSaved();
  };

  const vendors = contacts.filter((contact) => contact.type === 'vendor');
  const others = contacts.filter((contact) => contact.type !== 'vendor');

  return (
    <FormModal isOpen={isOpen} onClose={onClose} onSubmit={submit} title={request ? 'Edit request' : 'New maintenance request'} submitLabel={request ? 'Save request' : 'Create request'}>
      <Field label="What needs doing" required value={form.title} onChange={set('title')} maxLength={255} placeholder="e.g. No hot water" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Field label="Property" as="select" required value={form.propertyId} onChange={pickProperty}>
          <option value="">Select a property…</option>
          {properties.map((property) => <option key={property.id} value={property.id}>{property.name}</option>)}
        </Field>
        <Field label="Unit" as="select" value={form.unitId} onChange={set('unitId')} disabled={!form.propertyId}
          hint="Leave empty for shared areas or the whole building.">
          <option value="">Whole property</option>
          {units.map((unit) => <option key={unit.id} value={unit.id}>{unit.label}</option>)}
        </Field>
        <Field label="Priority" as="select" value={form.priority} onChange={set('priority')}>
          {Object.entries(PRIORITY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Field>
        <Field label="Status" as="select" value={form.status} onChange={set('status')}>
          {Object.entries(MAINTENANCE_STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Field>
        <Field label="Reported by" as="select" value={form.requestedByContactId} onChange={set('requestedByContactId')}>
          <option value="">Not recorded</option>
          {others.map((contact) => <option key={contact.id} value={contact.id}>{contact.name}</option>)}
        </Field>
        <Field label="Vendor" as="select" value={form.vendorContactId} onChange={set('vendorContactId')}
          hint={vendors.length === 0 ? 'Add contacts of type Vendor to list them here.' : undefined}>
          <option value="">None yet</option>
          {vendors.map((contact) => <option key={contact.id} value={contact.id}>{contact.name}{contact.companyName ? ` (${contact.companyName})` : ''}</option>)}
        </Field>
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

const Maintenance = () => {
  const { ui, hasPermission } = usePermissions();
  const canCreate = hasPermission('maintenance.create');
  const [filter, setFilter] = useState('active');
  const [requests, setRequests] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [dialog, setDialog] = useState(null); // { request } to edit, {} for a new one

  const load = useCallback(async () => {
    setLoadError('');
    try {
      const params = { limit: 100 };
      if (filter) params.status = filter;
      setRequests((await maintenanceAPI.getAll(params)).requests || []);
    } catch (error) {
      setLoadError(errorMessage(error, 'The maintenance requests could not be loaded.'));
    }
  }, [filter]);

  useEffect(() => { load(); }, [load]);

  const change = async (action) => {
    setActionError('');
    try {
      await action();
      await load();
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

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter requests">
        {FILTERS.map((option) => (
          <button key={option.id} type="button" aria-pressed={filter === option.id} onClick={() => setFilter(option.id)}
            className={`px-3 py-1.5 rounded-full text-sm font-medium border ${filter === option.id ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}>
            {option.label}
          </button>
        ))}
      </div>

      {actionError && <div role="alert" className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">{actionError}</div>}

      {loadError ? <LoadError message={loadError} onRetry={load} /> : requests === null ? <Spinner label="Loading maintenance requests" /> : (
        <div className="card">
          {requests.length === 0 ? (
            <EmptyState icon={WrenchScrewdriverIcon} title={filter === 'active' ? 'Nothing to do' : 'No requests here'}>
              {filter === 'active' ? 'Every request is completed or cancelled.' : 'Requests appear here as they are logged.'}
            </EmptyState>
          ) : (
            <ul className="divide-y divide-gray-200">
              {requests.map((request) => {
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
                        {request.property?.name}{request.unit ? ` · ${request.unit.label}` : ' · whole property'}
                      </p>
                      {request.description && <p className="mt-1 text-sm text-gray-700">{request.description}</p>}
                      <p className="mt-1 text-xs text-gray-500">
                        Opened {formatDate(request.createdAt)}
                        {request.requestedBy ? ` · reported by ${request.requestedBy.name}` : ''}
                        {request.vendor ? ` · vendor: ${request.vendor.name}${request.vendor.companyName ? `, ${request.vendor.companyName}` : ''}` : ''}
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

      <RequestFormModal isOpen={dialog !== null} request={dialog?.request || null} onClose={() => setDialog(null)}
        onSaved={() => { setDialog(null); load(); }} />
    </div>
  );
};

export default Maintenance;
