import React, { useEffect, useState } from 'react';
import FormModal from '../common/FormModal';
import Field from '../common/Field';
import { unitsAPI } from '../../utils/api';

const EMPTY = { label: '', bedrooms: '', bathrooms: '', squareFeet: '', marketRent: '', notes: '' };

const UnitFormModal = ({ isOpen, onClose, onSaved, property, unit = null }) => {
  const [form, setForm] = useState(EMPTY);
  const residential = property?.type !== 'commercial';

  useEffect(() => {
    if (!isOpen) return;
    setForm(unit ? Object.fromEntries(Object.keys(EMPTY).map((key) => [key, unit[key] ?? ''])) : EMPTY);
  }, [isOpen, unit]);

  const set = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  const submit = async () => {
    if (unit) await unitsAPI.update(unit.id, form);
    else await unitsAPI.create({ ...form, propertyId: property.id });
    await onSaved();
  };

  return (
    <FormModal isOpen={isOpen} onClose={onClose} onSubmit={submit} size="md" title={unit ? `Edit ${unit.label}` : 'Add unit'} submitLabel={unit ? 'Save unit' : 'Add unit'}>
      <Field label="Unit" required value={form.label} onChange={set('label')} maxLength={50}
        placeholder={residential ? 'e.g. 4B' : 'e.g. Suite 200'} hint="What people call it. Must be unique within this property." />
      <div className="grid grid-cols-2 gap-4">
        {residential && <Field label="Bedrooms" type="number" min="0" step="1" value={form.bedrooms} onChange={set('bedrooms')} />}
        {residential && <Field label="Bathrooms" type="number" min="0" step="0.5" value={form.bathrooms} onChange={set('bathrooms')} />}
        <Field label="Square feet" type="number" min="0" step="1" value={form.squareFeet} onChange={set('squareFeet')} />
        <Field label="Asking rent ($/month)" type="number" min="0" step="0.01" value={form.marketRent} onChange={set('marketRent')} />
      </div>
      <Field label="Notes" as="textarea" rows={2} value={form.notes} onChange={set('notes')} />
    </FormModal>
  );
};

export default UnitFormModal;
