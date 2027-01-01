import React, { useEffect, useState } from 'react';
import { PlusIcon, MagnifyingGlassIcon, UsersIcon } from '@heroicons/react/24/outline';
import { contactsAPI } from '../utils/api';
import { usePermissions } from '../hooks/usePermissions';
import { usePagedList, useDebounced } from '../hooks/usePagedList';
import { formatDate, errorMessage, CONTACT_TYPE_LABELS } from '../utils/format';
import Badge from '../components/common/Badge';
import { CONTACT_TONES } from '../utils/tones';
import { Spinner, LoadError, EmptyState } from '../components/common/Loading';
import Pagination from '../components/common/Pagination';
import AccessibleModal from '../components/common/AccessibleModal';
import FormModal from '../components/common/FormModal';
import Field from '../components/common/Field';

const EMPTY = { name: '', email: '', phone: '', type: 'prospect', companyName: '' };

const ContactFormModal = ({ isOpen, onClose, onSaved, contact = null }) => {
  const [form, setForm] = useState(EMPTY);

  useEffect(() => {
    if (!isOpen) return;
    setForm(contact ? Object.fromEntries(Object.keys(EMPTY).map((key) => [key, contact[key] ?? ''])) : EMPTY);
  }, [isOpen, contact]);

  const set = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  const submit = async () => {
    if (contact) await contactsAPI.update(contact.id, form);
    else await contactsAPI.create(form);
    onSaved();
  };

  return (
    <FormModal isOpen={isOpen} onClose={onClose} onSubmit={submit} size="md" title={contact ? 'Edit contact' : 'Add contact'} submitLabel={contact ? 'Save contact' : 'Add contact'}>
      <Field label="Name" required value={form.name} onChange={set('name')} maxLength={255} autoComplete="off" />
      <Field label="Email" type="email" value={form.email} onChange={set('email')} maxLength={255} autoComplete="off" />
      <Field label="Phone" type="tel" value={form.phone} onChange={set('phone')} maxLength={20} autoComplete="off" />
      <Field label="Type" as="select" value={form.type} onChange={set('type')}>
        {Object.entries(CONTACT_TYPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </Field>
      <Field label="Company" value={form.companyName} onChange={set('companyName')} maxLength={255} autoComplete="off" placeholder="Where they work, if relevant" />
    </FormModal>
  );
};

const ContactDetailsModal = ({ contact, onClose, onEdit, onDelete }) => {
  const details = contact ? [
    ['Name', contact.name],
    ['Email', contact.email],
    ['Phone', contact.phone],
    ['Type', CONTACT_TYPE_LABELS[contact.type] || contact.type],
    ['Company', contact.companyName],
    ['Added', formatDate(contact.createdAt)]
  ] : [];

  return (
    <AccessibleModal isOpen={contact !== null} onClose={onClose} title="Contact details">
      <dl className="space-y-4">
        {details.map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm font-medium text-gray-700">{label}</dt>
            <dd className="mt-1 text-sm text-gray-900 break-words">{value || '—'}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 flex flex-wrap justify-end gap-3 pt-4 border-t border-gray-200">
        {onDelete && <button type="button" className="btn-secondary text-red-700" onClick={onDelete}>Delete</button>}
        {onEdit && <button type="button" className="btn-secondary" onClick={onEdit}>Edit</button>}
        <button type="button" className="btn-primary" onClick={onClose}>Close</button>
      </div>
    </AccessibleModal>
  );
};

// The buttons can be a screen or more below the message, so bring it into view.
const scrollToMessage = (node) => node?.scrollIntoView?.({ block: 'center' });

const Contacts = () => {
  const { ui, canEditRecord } = usePermissions();
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [actionError, setActionError] = useState('');
  // Which dialog is open: { kind: 'form' | 'details', contact? }
  const [dialog, setDialog] = useState(null);

  const term = useDebounced(search);
  const list = usePagedList(contactsAPI.getAll, { search: term, type }, { key: 'contacts' });
  const filtered = Boolean(term.trim() || type);

  const canEdit = (contact) => canEditRecord('contacts', contact);
  const canDelete = (contact) => ui.canDeleteContacts && canEdit(contact);

  const saved = () => {
    setDialog(null);
    setActionError('');
    list.reload();
  };

  const remove = async (contact) => {
    if (!window.confirm(`Delete ${contact.name}?`)) return;
    setDialog(null);
    setActionError('');
    try {
      await contactsAPI.delete(contact.id);
      await list.reload();
    } catch (error) {
      setActionError(errorMessage(error));
    }
  };

  const viewed = dialog?.kind === 'details' ? dialog.contact : null;

  return (
    <div className="space-y-6">
      <div className="sm:flex sm:items-center">
        <div className="sm:flex-auto">
          <h1 className="text-2xl font-bold text-gray-900">Contacts</h1>
          <p className="mt-2 text-sm text-gray-700">Prospects, tenants, owners and vendors.</p>
        </div>
        {ui.canCreateContacts && (
          <div className="mt-4 sm:mt-0 sm:ml-16 sm:flex-none">
            <button type="button" className="btn-primary inline-flex items-center" onClick={() => setDialog({ kind: 'form' })}>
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

      {actionError && <div role="alert" ref={scrollToMessage} className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">{actionError}</div>}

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
                      <h2 className="text-sm font-semibold text-gray-900 break-words min-w-0">{contact.name}</h2>
                      <Badge tone={CONTACT_TONES[contact.type]}>{CONTACT_TYPE_LABELS[contact.type] || contact.type}</Badge>
                    </div>
                    <p className="mt-1 text-sm text-gray-600 break-words">
                      {[contact.companyName, contact.email, contact.phone].filter(Boolean).join(' · ') || 'No contact details'}
                    </p>
                  </div>
                  <div className="mt-2 sm:mt-0 flex items-center gap-4 flex-none text-sm font-medium">
                    <button type="button" className="py-1 text-blue-600 hover:text-blue-800" aria-label={`View ${contact.name}`}
                      onClick={() => setDialog({ kind: 'details', contact })}>View</button>
                    {canEdit(contact) && (
                      <button type="button" className="py-1 text-blue-600 hover:text-blue-800" aria-label={`Edit ${contact.name}`}
                        onClick={() => setDialog({ kind: 'form', contact })}>Edit</button>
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

      <ContactDetailsModal
        contact={viewed}
        onClose={() => setDialog(null)}
        onEdit={viewed && canEdit(viewed) ? () => setDialog({ kind: 'form', contact: viewed }) : undefined}
        onDelete={viewed && canDelete(viewed) ? () => remove(viewed) : undefined}
      />
      <ContactFormModal isOpen={dialog?.kind === 'form'} contact={dialog?.contact || null} onClose={() => setDialog(null)} onSaved={saved} />
    </div>
  );
};

export default Contacts;
