import React, { useState } from 'react';
import AccessibleModal from './AccessibleModal';
import { errorMessage } from '../../utils/format';

/**
 * A modal holding one form. `onSubmit` is an async function; while it runs the
 * buttons are disabled, and if it throws, the reason is shown above the form
 * and the modal stays open so nothing typed is lost. It cannot be closed while
 * saving, because whoever opened it closes it once the save is done.
 */
const FormModal = ({ isOpen, onClose, title, onSubmit, submitLabel = 'Save', size = 'lg', children }) => {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const close = () => {
    if (saving) return;
    setError('');
    onClose();
  };

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await onSubmit();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setSaving(false);
    }
  };

  return (
    <AccessibleModal isOpen={isOpen} onClose={close} title={title} size={size}>
      <form onSubmit={submit} className="space-y-4" noValidate={false}>
        {error && (
          <div role="alert" className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">
            {error}
          </div>
        )}
        {children}
        <div className="flex justify-end space-x-3 pt-4 border-t border-gray-200">
          <button type="button" className="btn-secondary" onClick={close} disabled={saving}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Saving…' : submitLabel}</button>
        </div>
      </form>
    </AccessibleModal>
  );
};

export default FormModal;
