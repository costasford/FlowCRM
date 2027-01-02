import React, { useEffect, useState } from 'react';
import { contactsAPI } from '../../utils/api';
import { CONTACT_TYPE_LABELS } from '../../utils/format';
import FormModal from '../common/FormModal';
import Field from '../common/Field';

const EMPTY = { name: '', email: '', phone: '', type: 'prospect', companyName: '', position: '', notes: '' };

/** Add a contact, or edit `contact`. The form stays busy until `onSaved` is done. */
const ContactFormModal = ({ isOpen, onClose, onSaved, contact = null }) => {
  const [form, setForm] = useState(EMPTY);

  useEffect(() => {
    if (!isOpen) return;
    setForm(contact ? Object.fromEntries(Object.keys(EMPTY).map((key) => [key, contact[key] ?? ''])) : EMPTY);
    // By id: a page may read its contact again while this is open, and that must
    // not undo what was typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, contact?.id]);

  const set = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  const submit = async () => {
    if (contact) await contactsAPI.update(contact.id, form);
    else await contactsAPI.create(form);
    await onSaved();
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
      <Field label="Job title" value={form.position} onChange={set('position')} maxLength={100} autoComplete="off" />
      <Field label="Notes" as="textarea" rows={3} value={form.notes} onChange={set('notes')} />
    </FormModal>
  );
};

export default ContactFormModal;
