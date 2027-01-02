import React, { useEffect, useState } from 'react';
import FormModal from '../common/FormModal';
import Field from '../common/Field';
import { ContactPicker } from '../common/RecordPickers';
import { propertiesAPI } from '../../utils/api';

const EMPTY = { name: '', type: 'residential', addressLine1: '', addressLine2: '', city: '', state: '', postalCode: '', ownerContactId: '', notes: '' };

const PropertyFormModal = ({ isOpen, onClose, onSaved, property = null }) => {
  const [form, setForm] = useState(EMPTY);

  useEffect(() => {
    if (!isOpen) return;
    setForm(property
      ? Object.fromEntries(Object.keys(EMPTY).map((key) => [key, property[key] ?? '']))
      : EMPTY);
    // By id: the page may read its property again while this is open, and that
    // must not undo what was typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, property?.id]);

  const set = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  const submit = async () => {
    const saved = property ? await propertiesAPI.update(property.id, form) : await propertiesAPI.create(form);
    await onSaved(saved.property);
  };

  return (
    <FormModal isOpen={isOpen} onClose={onClose} onSubmit={submit} title={property ? 'Edit property' : 'Add property'} submitLabel={property ? 'Save property' : 'Add property'}>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Field className="md:col-span-2" label="Name" required value={form.name} onChange={set('name')} maxLength={255} placeholder="e.g. Harbor View Apartments" />
        <Field label="Type" as="select" value={form.type} onChange={set('type')}>
          <option value="residential">Residential</option>
          <option value="commercial">Commercial</option>
          <option value="mixed">Mixed use</option>
        </Field>
      </div>
      <Field label="Street address" value={form.addressLine1} onChange={set('addressLine1')} maxLength={255} autoComplete="off" />
      <Field label="Address line 2" value={form.addressLine2} onChange={set('addressLine2')} maxLength={255} autoComplete="off" />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Field className="col-span-2" label="City" value={form.city} onChange={set('city')} maxLength={100} autoComplete="off" />
        <Field label="State" value={form.state} onChange={set('state')} maxLength={100} autoComplete="off" />
        <Field label="ZIP code" value={form.postalCode} onChange={set('postalCode')} maxLength={20} autoComplete="off" />
      </div>
      <ContactPicker label="Owner" type="owner" value={form.ownerContactId} selectedLabel={property?.owner?.name}
        onChange={(id) => setForm((current) => ({ ...current, ownerContactId: id }))}
        hint="Contacts of type Owner. Add one under Contacts if the owner is not listed." />
      <Field label="Notes" as="textarea" rows={3} value={form.notes} onChange={set('notes')} />
    </FormModal>
  );
};

export default PropertyFormModal;
