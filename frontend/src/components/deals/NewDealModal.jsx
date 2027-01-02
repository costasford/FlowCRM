import React, { useEffect, useState } from 'react';
import FormModal from '../common/FormModal';
import Field from '../common/Field';
import { ContactPicker, PropertyPicker } from '../common/RecordPickers';
import { dealsAPI, unitsAPI } from '../../utils/api';
import { DEAL_STAGES, formatMoney } from '../../utils/format';

const EMPTY = {
  title: '', description: '', stage: 'inquiry', value: '', probability: '50', priority: 'medium',
  closeDate: '', contactId: '', propertyId: '', unitId: ''
};

/**
 * Create or edit a deal: one prospect's interest in a property or unit.
 *  - `editDeal`: edit this deal.
 *  - `preset`: for a new deal, start with { contactId, contactName }.
 *  - `onSuccess(deal)`: gets the deal as it was saved. The form stays busy until it is done.
 */
const NewDealModal = ({ isOpen, onClose, onSuccess, editDeal = null, preset = null }) => {
  const [form, setForm] = useState(EMPTY);
  const [units, setUnits] = useState([]);

  useEffect(() => {
    if (!isOpen) return;
    setForm(editDeal
      ? {
          title: editDeal.title || '', description: editDeal.description || '', stage: editDeal.stage || 'inquiry',
          value: editDeal.value ?? '', probability: String(editDeal.probability ?? 50), priority: editDeal.priority || 'medium',
          closeDate: editDeal.closeDate || '', contactId: editDeal.contactId || '', propertyId: editDeal.propertyId || '', unitId: editDeal.unitId || ''
        }
      : { ...EMPTY, contactId: preset?.contactId || '' });
    // Both are read once, when the dialog opens. Callers build `preset` inline,
    // and a page may read its deal again while this is open; neither may undo
    // what was typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, editDeal?.id]);

  // The unit list follows the chosen property.
  useEffect(() => {
    setUnits([]);
    if (!isOpen || !form.propertyId) return undefined;
    // A slow answer for the previous property must not replace this one's units.
    let cancelled = false;
    unitsAPI.getAll({ propertyId: form.propertyId })
      .then((res) => { if (!cancelled) setUnits(res.units || []); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [isOpen, form.propertyId]);

  const set = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));
  const pickProperty = (propertyId) => setForm((current) => (
    propertyId === current.propertyId ? current : { ...current, propertyId, unitId: '' }));

  // Until the units arrive, the saved one is listed on its own, so the form
  // never shows "Any unit" for a deal that has one.
  const savedUnit = editDeal?.unit;
  const unitOptions = savedUnit && savedUnit.id === form.unitId && !units.some((unit) => unit.id === savedUnit.id)
    ? [savedUnit, ...units] : units;

  // Picking a unit suggests a value: a year of its asking rent, in whole cents.
  const pickUnit = (event) => {
    const unit = units.find((candidate) => candidate.id === event.target.value);
    setForm((current) => ({
      ...current,
      unitId: event.target.value,
      value: current.value || (unit?.marketRent ? String(Math.round(Number(unit.marketRent) * 1200) / 100) : '')
    }));
  };

  const submit = async () => {
    // The two ends of the pipeline decide the status; everything else is open,
    // or stays on hold if it was.
    const status = { leased: 'won', lost: 'lost' }[form.stage] || (editDeal?.status === 'on_hold' ? 'on_hold' : 'open');
    const data = { ...form, status };
    const saved = editDeal ? await dealsAPI.update(editDeal.id, data) : await dealsAPI.create(data);
    await onSuccess(saved?.deal);
  };

  return (
    <FormModal isOpen={isOpen} onClose={onClose} onSubmit={submit} title={editDeal ? 'Edit deal' : 'New deal'} submitLabel={editDeal ? 'Save deal' : 'Create deal'}>
      <Field label="Title" required value={form.title} onChange={set('title')} maxLength={255} placeholder="e.g. Dana Whitfield - Harbor View 3A" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ContactPicker label="Prospect" value={form.contactId} selectedLabel={editDeal ? editDeal.contact?.name : preset?.contactName}
          onChange={(contactId) => setForm((current) => ({ ...current, contactId }))} />
        <Field label="Stage" as="select" value={form.stage} onChange={set('stage')}>
          {DEAL_STAGES.map((stage) => <option key={stage.id} value={stage.id}>{stage.title}</option>)}
        </Field>
        <PropertyPicker label="Property" value={form.propertyId} selectedLabel={editDeal?.property?.name} onChange={pickProperty} />
        <Field label="Unit" as="select" value={form.unitId} onChange={pickUnit} disabled={!form.propertyId}
          hint={form.propertyId ? 'Optional. Leave empty if they have not picked one.' : 'Choose a property first.'}>
          <option value="">Any unit</option>
          {unitOptions.map((unit) => (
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
