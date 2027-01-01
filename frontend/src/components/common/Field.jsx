import React, { useId } from 'react';

/**
 * A labelled form control. Pass `as="select"` or `as="textarea"` for those;
 * anything else is an <input>. The label is tied to the control, and an error
 * is announced with it.
 */
const Field = ({ label, as = 'input', error, hint, required, className = '', children, ...props }) => {
  const id = useId();
  const Control = as;
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;

  return (
    <div className={className}>
      <label htmlFor={id} className="block text-sm font-medium text-gray-700 mb-1">
        {label}
        {required && <span className="text-red-600" aria-hidden="true"> *</span>}
      </label>
      <Control
        id={id}
        required={required}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={describedBy}
        className={`input-field ${error ? 'border-red-400' : ''}`}
        {...props}
      >
        {children}
      </Control>
      {error && <p id={`${id}-error`} className="mt-1 text-sm text-red-600">{error}</p>}
      {!error && hint && <p id={`${id}-hint`} className="mt-1 text-xs text-gray-500">{hint}</p>}
    </div>
  );
};

export default Field;
