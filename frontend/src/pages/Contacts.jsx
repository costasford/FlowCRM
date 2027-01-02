import React, { useState } from 'react';
import { PlusIcon, MagnifyingGlassIcon, UsersIcon } from '@heroicons/react/24/outline';
import { contactsAPI } from '../utils/api';
import { usePermissions } from '../hooks/usePermissions';
import { usePagedList, useDebounced } from '../hooks/usePagedList';
import { useAddressFilters, useKeepInAddress } from '../hooks/useListAddress';
import { errorMessage, CONTACT_TYPE_LABELS } from '../utils/format';
import Badge from '../components/common/Badge';
import { CONTACT_TONES } from '../utils/tones';
import { Spinner, LoadError, EmptyState } from '../components/common/Loading';
import Pagination from '../components/common/Pagination';
import RecordLink from '../components/common/RecordLink';
import { ActionError } from '../components/common/RecordPage';
import ContactFormModal from '../components/contacts/ContactFormModal';

const FILTER_DEFAULTS = { search: '', type: '' };
const FILTER_CHOICES = { type: Object.keys(CONTACT_TYPE_LABELS) };

const Contacts = () => {
  const { ui, canEditRecord } = usePermissions();
  const kept = useAddressFilters(FILTER_DEFAULTS, FILTER_CHOICES);
  const [search, setSearch] = useState(kept.search);
  const [type, setType] = useState(kept.type);
  const [actionError, setActionError] = useState('');
  const [dialog, setDialog] = useState(null); // { contact } to edit, {} for a new one

  const term = useDebounced(search);
  const list = usePagedList(contactsAPI.getAll, { search: term, type }, { key: 'contacts', startPage: kept.page });
  useKeepInAddress({ search: term, type, page: list.page }, FILTER_DEFAULTS);
  const filtered = Boolean(term.trim() || type);

  const canEdit = (contact) => canEditRecord('contacts', contact);
  const canDelete = (contact) => ui.canDeleteContacts && canEdit(contact);

  const saved = async () => {
    await list.reload();
    setDialog(null);
    setActionError('');
  };

  const remove = async (contact) => {
    if (!window.confirm(`Delete ${contact.name}?`)) return;
    setActionError('');
    try {
      await contactsAPI.delete(contact.id);
      await list.reload();
    } catch (error) {
      setActionError(errorMessage(error));
    }
  };

  return (
    <div className="space-y-6">
      <div className="sm:flex sm:items-center">
        <div className="sm:flex-auto">
          <h1 className="text-2xl font-bold text-gray-900">Contacts</h1>
          <p className="mt-2 text-sm text-gray-700">Prospects, tenants, owners and vendors.</p>
        </div>
        {ui.canCreateContacts && (
          <div className="mt-4 sm:mt-0 sm:ml-16 sm:flex-none">
            <button type="button" className="btn-primary inline-flex items-center" onClick={() => setDialog({})}>
              <PlusIcon className="h-4 w-4 mr-2" aria-hidden="true" />Add contact
            </button>
          </div>
        )}
      </div>

      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" aria-hidden="true" />
          <input type="search" aria-label="Search contacts" placeholder="Search by name, email, phone or company…" className="input-field pl-10"
            value={search} onChange={(event) => setSearch(event.target.value)} />
        </div>
        <select aria-label="Filter by type" className="input-field sm:w-48" value={type} onChange={(event) => setType(event.target.value)}>
          <option value="">All types</option>
          {Object.entries(CONTACT_TYPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>

      <ActionError>{actionError}</ActionError>

      {list.loading ? <Spinner label="Loading contacts" /> : list.error ? <LoadError message={list.error} onRetry={list.reload} /> : (
        <div className="card">
          {list.items.length === 0 ? (
            <EmptyState icon={UsersIcon} title={filtered ? 'No contacts match' : 'No contacts yet'}>
              {filtered ? 'Try a different search or type.' : 'People you add appear here.'}
            </EmptyState>
          ) : (
            <ul className="divide-y divide-gray-200">
              {list.items.map((contact) => (
                <li key={contact.id} className="py-4 sm:flex sm:items-center sm:justify-between gap-6">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-sm font-semibold text-gray-900 break-words min-w-0"><RecordLink to="contacts" record={contact} /></h2>
                      <Badge tone={CONTACT_TONES[contact.type]}>{CONTACT_TYPE_LABELS[contact.type] || contact.type}</Badge>
                    </div>
                    <p className="mt-1 text-sm text-gray-600 break-words">
                      {[contact.companyName, contact.email, contact.phone].filter(Boolean).join(' · ') || 'No contact details'}
                    </p>
                  </div>
                  <div className="mt-2 sm:mt-0 flex items-center gap-4 flex-none text-sm font-medium">
                    {canEdit(contact) && (
                      <button type="button" className="py-1 text-blue-600 hover:text-blue-800" aria-label={`Edit ${contact.name}`}
                        onClick={() => setDialog({ contact })}>Edit</button>
                    )}
                    {canDelete(contact) && (
                      <button type="button" className="py-1 text-red-700 hover:text-red-900" aria-label={`Delete ${contact.name}`}
                        onClick={() => remove(contact)}>Delete</button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {!list.error && <Pagination pagination={list.pagination} onPage={list.setPage} noun={['contact', 'contacts']} />}

      <ContactFormModal isOpen={dialog !== null} contact={dialog?.contact || null} onClose={() => setDialog(null)} onSaved={saved} />
    </div>
  );
};

export default Contacts;
