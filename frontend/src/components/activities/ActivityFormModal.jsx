import React, { useEffect, useState } from 'react';
import { activitiesAPI } from '../../utils/api';
import FormModal from '../common/FormModal';
import Field from '../common/Field';
import { ContactPicker } from '../common/RecordPickers';
import { ACTIVITY_TYPES, ACTIVITY_OUTCOMES } from './activityTypes';

const EMPTY = { type: 'note', summary: '', contactId: '', outcome: '', description: '' };

/** Log an activity. `preset` starts the form with { contactId, contactName, dealId, dealTitle }. */
const ActivityFormModal = ({ isOpen, onClose, onSaved, preset = null }) => {
  const [form, setForm] = useState(EMPTY);

  useEffect(() => {
    if (isOpen) setForm({ ...EMPTY, contactId: preset?.contactId || '' });
    // `preset` is read once, when the dialog opens. Callers build it inline, so
    // depending on it would reset the form on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const set = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  const submit = async () => {
    await activitiesAPI.create(preset?.dealId ? { ...form, dealId: preset.dealId } : form);
    onSaved();
  };

  return (
    <FormModal isOpen={isOpen} onClose={onClose} onSubmit={submit} title="Log activity" submitLabel="Log activity">
      {preset?.dealTitle && <p className="text-sm text-gray-600">For the deal <span className="font-medium text-gray-900">{preset.dealTitle}</span></p>}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Field label="Type" as="select" value={form.type} onChange={set('type')}>
          {Object.entries(ACTIVITY_TYPES).filter(([, type]) => type.log).map(([value, type]) => <option key={value} value={value}>{type.label}</option>)}
        </Field>
        <Field label="Outcome" as="select" value={form.outcome} onChange={set('outcome')}>
          <option value="">Not recorded</option>
          {Object.entries(ACTIVITY_OUTCOMES).map(([value, outcome]) => <option key={value} value={value}>{outcome.label}</option>)}
        </Field>
      </div>
      <Field label="Summary" required value={form.summary} onChange={set('summary')} maxLength={500} placeholder="e.g. Called about the lease terms" />
      <ContactPicker label="Who with" value={form.contactId} selectedLabel={preset?.contactName}
        onChange={(id) => setForm((current) => ({ ...current, contactId: id }))}
        hint="Optional. A call, email or meeting also updates when they were last contacted." />
      <Field label="Details" as="textarea" rows={4} value={form.description} onChange={set('description')} maxLength={2000} />
    </FormModal>
  );
};

export default ActivityFormModal;
