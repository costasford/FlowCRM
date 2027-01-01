import React, { useEffect, useState } from 'react';
import FormModal from '../common/FormModal';
import Field from '../common/Field';
import { leasesAPI, unitsAPI, contactsAPI } from '../../utils/api';
import { todayISO, CONTACT_TYPE_LABELS } from '../../utils/format';

const addYear = (isoDate) => {
  const date = new Date(`${isoDate}T00:00:00`);
  date.setFullYear(date.getFullYear() + 1);
  date.setDate(date.getDate() - 1);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

/**
 * Create or edit a lease.
 *  - `lease`: edit this lease (its unit and tenant cannot change).
 *  - `preset`: for a new lease, start with { unitId, tenantContactId, rentAmount }.
 */
const LeaseFormModal = ({ isOpen, onClose, onSaved, lease = null, preset = null }) => {
  const [form, setForm] = useState({});
  const [units, setUnits] = useState([]);
  const [contacts, setContacts] = useState([]);
  const editing = Boolean(lease);

  useEffect(() => {
    if (!isOpen) return;
    const start = todayISO();
    setForm(lease
      ? {
          startDate: lease.startDate, endDate: lease.endDate || '', rentAmount: lease.rentAmount,
          depositAmount: lease.depositAmount ?? '', status: lease.status, notes: lease.notes || ''
        }
      : {
          unitId: preset?.unitId || '', tenantContactId: preset?.tenantContactId || '', startDate: start, endDate: addYear(start),
          rentAmount: preset?.rentAmount ?? '', depositAmount: preset?.rentAmount ?? '', status: 'active', notes: ''
        });
    if (!lease) {
      unitsAPI.getAll({ vacant: true }).then((res) => {
        const vacant = res.units || [];
        setUnits(vacant);
        // A suggested unit that turns out to be occupied cannot be leased again.
        setForm((current) => (current.unitId && !vacant.some((unit) => unit.id === current.unitId) ? { ...current, unitId: '' } : current));
      }).catch(() => setUnits([]));
      contactsAPI.getAll({ limit: 100 }).then((res) => setContacts(res.contacts || [])).catch(() => setContacts([]));
    }
    // `preset` is read once, when the dialog opens. Callers build it inline, so
    // depending on it would reset the form on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, lease]);

  const set = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  // Picking a unit fills in its asking rent, unless a rent was already typed.
  const pickUnit = (event) => {
    const unit = units.find((candidate) => candidate.id === event.target.value);
    setForm((current) => ({
      ...current,
      unitId: event.target.value,
      rentAmount: current.rentAmount || unit?.marketRent || '',
      depositAmount: current.depositAmount || unit?.marketRent || ''
    }));
  };

  const submit = async () => {
    if (editing) await leasesAPI.update(lease.id, form);
    else await leasesAPI.create(form);
    onSaved();
  };

  // Tenants and prospects first; owners and vendors rarely sign leases.
  const people = [...contacts].sort((a, b) =>
    (['prospect', 'tenant'].includes(b.type) - ['prospect', 'tenant'].includes(a.type)) || a.name.localeCompare(b.name));

  return (
    <FormModal isOpen={isOpen} onClose={onClose} onSubmit={submit} title={editing ? 'Edit lease' : 'New lease'} submitLabel={editing ? 'Save lease' : 'Create lease'}>
      {editing ? (
        <p className="text-sm text-gray-600">
          {lease.unit?.property?.name} · {lease.unit?.label} — {lease.tenant?.name}
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="Unit" as="select" required value={form.unitId || ''} onChange={pickUnit}
            hint={units.length === 0 ? 'No vacant units. Add a unit or end a lease first.' : 'Only vacant units are listed.'}>
            <option value="">Select a unit…</option>
            {units.map((unit) => (
              <option key={unit.id} value={unit.id}>{unit.property?.name} · {unit.label}</option>
            ))}
          </Field>
          <Field label="Tenant" as="select" required value={form.tenantContactId || ''} onChange={set('tenantContactId')}
            hint="Add the person under Contacts first if they are not listed.">
            <option value="">Select a contact…</option>
            {people.map((contact) => (
              <option key={contact.id} value={contact.id}>{contact.name} ({CONTACT_TYPE_LABELS[contact.type] || contact.type})</option>
            ))}
          </Field>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Field label="Start date" type="date" required value={form.startDate || ''} onChange={set('startDate')} />
        <Field label="End date" type="date" value={form.endDate || ''} onChange={set('endDate')} min={form.startDate || undefined}
          hint="Leave empty for month-to-month." />
        <Field label="Monthly rent ($)" type="number" min="0" step="0.01" required value={form.rentAmount ?? ''} onChange={set('rentAmount')} />
        <Field label="Security deposit ($)" type="number" min="0" step="0.01" value={form.depositAmount ?? ''} onChange={set('depositAmount')} />
        <Field label="Status" as="select" value={form.status || 'active'} onChange={set('status')}
          hint="A draft does not occupy the unit.">
          <option value="active">Active</option>
          <option value="draft">Draft</option>
          {editing && <option value="ended">Ended</option>}
        </Field>
      </div>
      <Field label="Notes" as="textarea" rows={2} value={form.notes || ''} onChange={set('notes')} />
    </FormModal>
  );
};

export default LeaseFormModal;
