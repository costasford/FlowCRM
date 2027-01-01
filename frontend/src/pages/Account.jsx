import React, { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { usersAPI } from '../utils/api';
import { errorMessage } from '../utils/format';
import { getRoleDisplayName } from '../utils/permissions';
import Field from '../components/common/Field';

const MIN_PASSWORD_LENGTH = 8;
const NO_PASSWORDS = { current: '', next: '', repeat: '' };

/**
 * One section of the page with its own button. `check` returns what is wrong
 * with the form, if anything, before it is sent; `onSubmit` is an async
 * function that saves it and returns the message to show.
 */
const SettingsForm = ({ title, intro, submitLabel, check, onSubmit, children }) => {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    const problem = check?.() || '';
    setError(problem);
    setDone('');
    if (problem) return;
    setSaving(true);
    try {
      setDone(await onSubmit());
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="card" aria-label={title}>
      <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
      {intro && <p className="mt-1 text-sm text-gray-600">{intro}</p>}
      <form className="mt-4 space-y-4" onSubmit={submit} onChange={() => setDone('')}>
        {error && (
          <div role="alert" className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">{error}</div>
        )}
        {children}
        <div className="flex flex-wrap items-center gap-4">
          <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Saving…' : submitLabel}</button>
          {/* Always present, so that screen readers announce the text when it appears. */}
          <p role="status" className="text-sm text-green-700">{done}</p>
        </div>
      </form>
    </section>
  );
};

const DetailsForm = () => {
  const { user, updateUser } = useAuth();
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [currentPassword, setCurrentPassword] = useState('');
  const changesEmail = email.trim() !== user.email;

  const save = async () => {
    const changes = { name };
    if (changesEmail) Object.assign(changes, { email: email.trim(), currentPassword });
    const response = await usersAPI.update(user.id, changes);
    updateUser(response.user);
    setName(response.user.name);
    setEmail(response.user.email);
    setCurrentPassword('');
    return 'Your details are saved.';
  };

  return (
    <SettingsForm title="Your details" submitLabel="Save details" onSubmit={save}>
      <Field label="Name" required maxLength={255} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} />
      <Field label="Email" type="email" required autoComplete="email" hint="You sign in with this address."
        value={email} onChange={(event) => setEmail(event.target.value)} />
      {changesEmail && (
        <Field label="Current password" type="password" required autoComplete="current-password" hint="Needed to change your email."
          value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} />
      )}
      <p className="text-sm text-gray-600">
        Role: <span className="font-medium text-gray-900">{getRoleDisplayName(user.role)}</span>. Only an administrator can change it.
      </p>
    </SettingsForm>
  );
};

const PasswordForm = () => {
  const { user, updateUser } = useAuth();
  const [form, setForm] = useState(NO_PASSWORDS);
  const set = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  const check = () => {
    if (form.next.length < MIN_PASSWORD_LENGTH) return `The new password must be at least ${MIN_PASSWORD_LENGTH} characters long.`;
    if (form.next !== form.repeat) return 'The two new passwords do not match.';
    return '';
  };

  const save = async () => {
    const response = await usersAPI.update(user.id, { currentPassword: form.current, password: form.next });
    updateUser(response.user, response.token);
    setForm(NO_PASSWORDS);
    return 'Your password is changed. Every other device is signed out.';
  };

  return (
    <SettingsForm title="Password" intro="Changing your password signs you out on every other device. You stay signed in here."
      submitLabel="Change password" check={check} onSubmit={save}>
      <Field label="Current password" type="password" required autoComplete="current-password" value={form.current} onChange={set('current')} />
      <Field label="New password" type="password" required autoComplete="new-password" hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}
        value={form.next} onChange={set('next')} />
      <Field label="Repeat new password" type="password" required autoComplete="new-password" value={form.repeat} onChange={set('repeat')} />
    </SettingsForm>
  );
};

const Account = () => (
  <div className="max-w-2xl space-y-6">
    <div>
      <h1 className="text-2xl font-bold text-gray-900">Account settings</h1>
      <p className="mt-2 text-sm text-gray-700">Your name, email and password.</p>
    </div>
    <DetailsForm />
    <PasswordForm />
  </div>
);

export default Account;
