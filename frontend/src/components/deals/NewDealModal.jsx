import React, { useEffect, useState } from 'react';
import FormModal from '../common/FormModal';
import Field from '../common/Field';
import { dealsAPI, contactsAPI, propertiesAPI, unitsAPI } from '../../utils/api';
import { DEAL_STAGES, formatMoney } from '../../utils/format';

const EMPTY = {
  title: '', description: '', stage: 'inquiry', value: '', probability: '50', priority: 'medium',
  closeDate: '', contactId: '', propertyId: '', unitId: ''
};

/** Create or edit a deal: one prospect's interest in a property or unit. */
const NewDealModal = ({ isOpen, onClose, onSuccess, editDeal = null }) => {
  const [form, setForm] = useState(EMPTY);
  const [contacts, setContacts] = useState([]);
  const [properties, setProperties] = useState([]);
  const [units, setUnits] = useState([]);

  useEffect(() => {
    if (!isOpen) return;
    setForm(editDeal
      ? {
          title: editDeal.title || '', description: editDeal.description || '', stage: editDeal.stage || 'inquiry',
          value: editDeal.value ?? '', probability: String(editDeal.probability ?? 50), priority: editDeal.priority || 'medium',
          closeDate: editDeal.closeDate || '', contactId: editDeal.contactId || '', propertyId: editDeal.propertyId || '', unitId: editDeal.unitId || ''
        }
      : EMPTY);
    contactsAPI.getAll({ limit: 100 }).then((res) => setContacts(res.contacts || [])).catch(() => setContacts([]));
    propertiesAPI.getAll({ limit: 100 }).then((res) => setProperties(res.properties || [])).catch(() => setProperties([]));
  }, [isOpen, editDeal]);

  // The unit list follows the chosen property.
  useEffect(() => {
    if (!isOpen || !form.propertyId) {
      setUnits([]);
      return;
    }
    unitsAPI.getAll({ propertyId: form.propertyId }).then((res) => setUnits(res.units || [])).catch(() => setUnits([]));
  }, [isOpen, form.propertyId]);

  const set = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));
  const pickProperty = (event) => setForm((current) => ({ ...current, propertyId: event.target.value, unitId: '' }));

  // Picking a unit suggests a value: a year of its asking rent.
  const pickUnit = (event) => {
    const unit = units.find((candidate) => candidate.id === event.target.value);
    setForm((current) => ({
      ...current,
      unitId: event.target.value,
      value: current.value || (unit?.marketRent ? String(Number(unit.marketRent) * 12) : '')
    }));
  };

  const submit = async () => {
    // The two ends of the pipeline decide the status; everything else is open.
    const status = { leased: 'won', lost: 'lost' }[form.stage] || 'open';
    const data = { ...form, status };
    if (editDeal) await dealsAPI.update(editDeal.id, data);
    else await dealsAPI.create(data);
    onSuccess();
  };

  return (
    <FormModal isOpen={isOpen} onClose={onClose} onSubmit={submit} title={editDeal ? 'Edit deal' : 'New deal'} submitLabel={editDeal ? 'Save deal' : 'Create deal'}>
      <Field label="Title" required value={form.title} onChange={set('title')} maxLength={255} placeholder="e.g. Dana Whitfield - Harbor View 3A" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Field label="Prospect" as="select" value={form.contactId} onChange={set('contactId')}>
          <option value="">Select a contact…</option>
          {contacts.map((contact) => <option key={contact.id} value={contact.id}>{contact.name}</option>)}
        </Field>
        <Field label="Stage" as="select" value={form.stage} onChange={set('stage')}>
          {DEAL_STAGES.map((stage) => <option key={stage.id} value={stage.id}>{stage.title}</option>)}
        </Field>
        <Field label="Property" as="select" value={form.propertyId} onChange={pickProperty}>
          <option value="">Select a property…</option>
          {properties.map((property) => <option key={property.id} value={property.id}>{property.name}</option>)}
        </Field>
        <Field label="Unit" as="select" value={form.unitId} onChange={pickUnit} disabled={!form.propertyId}
          hint={form.propertyId ? 'Optional. Leave empty if they have not picked one.' : 'Choose a property first.'}>
          <option value="">Any unit</option>
          {units.map((unit) => (
            <option key={unit.id} value={unit.id}>
              {unit.label}{unit.activeLease ? ' (occupied)' : ''}{unit.marketRent ? ` · ${formatMoney(unit.marketRent)}/mo` : ''}
            </option>
          ))}
        </Field>
        <Field label="Value ($)" type="number" min="0" step="0.01" value={form.value} onChange={set('value')} hint="Usually a year of rent." />
        <Field label="Chance of leasing (%)" type="number" min="0" max="100" value={form.probability} onChange={set('probability')} />
        <Field label="Priority" as="select" value={form.priority} onChange={set('priority')}>
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
          <option value="urgent">Urgent</option>
        </Field>
        <Field label="Expected move-in" type="date" value={form.closeDate} onChange={set('closeDate')} />
      </div>
      <Field label="Notes" as="textarea" rows={3} value={form.description} onChange={set('description')} />
    </FormModal>
  );
};

export default NewDealModal;
