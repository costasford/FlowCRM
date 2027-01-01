import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PlusIcon, MagnifyingGlassIcon, UserGroupIcon } from '@heroicons/react/24/outline';
import { usersAPI } from '../utils/api';
import { usePermissions } from '../hooks/usePermissions';
import { usePagedList, useDebounced } from '../hooks/usePagedList';
import { formatDate, errorMessage } from '../utils/format';
import { ROLES, getRoleDisplayName } from '../utils/permissions';
import Badge from '../components/common/Badge';
import Field from '../components/common/Field';
import FormModal from '../components/common/FormModal';
import Pagination from '../components/common/Pagination';
import { Spinner, LoadError, EmptyState } from '../components/common/Loading';

const MIN_PASSWORD_LENGTH = 8;

// Kept in step with the table in README.md.
const ROLE_SUMMARIES = [
  [ROLES.ADMIN, 'Can do everything, including adding and changing people on this page.'],
  [ROLES.MANAGER, 'Can do everything except change people; sees this page but cannot edit it.'],
  [ROLES.AGENT, 'Sees every record and can add and edit contacts, deals, tasks, activities and maintenance requests, but cannot change properties, units or leases, or delete anything.'],
];

// Shown as it is typed, because the admin has to pass it on to the person.
const PasswordField = (props) => (
  <Field type="text" required minLength={MIN_PASSWORD_LENGTH} autoComplete="off" autoCapitalize="none" spellCheck={false} {...props} />
);

/** Add someone, or edit `person`. */
const PersonFormModal = ({ isOpen, onClose, onSaved, person }) => {
  const [form, setForm] = useState({});
  const set = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  useEffect(() => {
    if (!isOpen) return;
    setForm(person
      ? { name: person.name, email: person.email, role: person.role }
      : { name: '', email: '', role: ROLES.AGENT, password: '' });
  }, [isOpen, person]);

  const submit = async () => {
    if (person) {
      await usersAPI.update(person.id, form);
      onSaved(`${form.name} is saved.`);
    } else {
      await usersAPI.create(form);
      onSaved(`${form.name} is added. Give them the starting password; they can change it under Account settings.`);
    }
  };

  return (
    <FormModal isOpen={isOpen} onClose={onClose} onSubmit={submit} size="md" title={person ? `Edit ${person.name}` : 'Add person'}
      submitLabel={person ? 'Save person' : 'Add person'}>
      <Field label="Name" required maxLength={255} autoComplete="off" value={form.name || ''} onChange={set('name')} />
      <Field label="Email" type="email" required autoComplete="off" hint="They sign in with this address." value={form.email || ''} onChange={set('email')} />
      <Field label="Role" as="select" value={form.role || ROLES.AGENT} onChange={set('role')}>
        {ROLE_SUMMARIES.map(([role]) => <option key={role} value={role}>{getRoleDisplayName(role)}</option>)}
      </Field>
      {!person && (
        <PasswordField label="Starting password" value={form.password || ''} onChange={set('password')}
          hint={`At least ${MIN_PASSWORD_LENGTH} characters. They can change it themselves under Account settings.`} />
      )}
    </FormModal>
  );
};

const PasswordFormModal = ({ isOpen, onClose, onSaved, person }) => {
  const [password, setPassword] = useState('');

  useEffect(() => {
    if (isOpen) setPassword('');
  }, [isOpen]);

  const submit = async () => {
    await usersAPI.update(person.id, { password });
    onSaved(`${person.name} has a new password and is signed out everywhere.`);
  };

  return (
    <FormModal isOpen={isOpen} onClose={onClose} onSubmit={submit} size="md" title={`New password for ${person?.name}`} submitLabel="Set password">
      <p className="text-sm text-gray-600">
        This signs {person?.name} out everywhere. Give them the new password; they can change it themselves under Account settings.
      </p>
      <PasswordField label="New password" value={password} onChange={(event) => setPassword(event.target.value)}
        hint={`At least ${MIN_PASSWORD_LENGTH} characters.`} />
    </FormModal>
  );
};

const PersonActions = ({ person, onEdit, onSetPassword, onToggleActive }) => {
  const link = 'text-blue-600 hover:text-blue-800 font-medium';
  return (
    <>
      <button type="button" className={link} aria-label={`Edit ${person.name}`} onClick={onEdit}>Edit</button>
      <button type="button" className={`${link} ml-3`} aria-label={`Set a new password for ${person.name}`} onClick={onSetPassword}>Set password</button>
      {person.isActive ? (
        <button type="button" className="text-red-700 hover:text-red-900 font-medium ml-3" aria-label={`Deactivate ${person.name}`} onClick={onToggleActive}>Deactivate</button>
      ) : (
        <button type="button" className={`${link} ml-3`} aria-label={`Reactivate ${person.name}`} onClick={onToggleActive}>Reactivate</button>
      )}
    </>
  );
};

const TeamList = () => {
  const { ui, userId } = usePermissions();
  const [search, setSearch] = useState('');
  const settledSearch = useDebounced(search);
  const list = usePagedList(usersAPI.getAll, { search: settledSearch }, { key: 'users' });
  // { type: 'person' | 'password', person }; no person means adding one.
  const [dialog, setDialog] = useState(null);
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');

  const openDialog = (type, person = null) => {
    setNotice('');
    setActionError('');
    setDialog({ type, person });
  };

  const saved = (message) => {
    setDialog(null);
    setNotice(message);
    list.reload();
  };

  const toggleActive = async (person) => {
    if (person.isActive && !window.confirm(
      `Deactivate ${person.name}? They are signed out everywhere and cannot sign in again. Their records stay, and you can reactivate them at any time.`
    )) return;
    setNotice('');
    setActionError('');
    try {
      await (person.isActive ? usersAPI.deactivate(person.id) : usersAPI.activate(person.id));
      saved(person.isActive ? `${person.name} is deactivated.` : `${person.name} can sign in again.`);
    } catch (error) {
      setActionError(errorMessage(error));
    }
  };

  return (
    <div className="space-y-6">
      <div className="sm:flex sm:items-center">
        <div className="sm:flex-auto">
          <h1 className="text-2xl font-bold text-gray-900">Team</h1>
          <p className="mt-2 text-sm text-gray-700">Everyone with a FlowCRM account, and what each of them may do.</p>
        </div>
        {ui.canCreateUsers && (
          <div className="mt-4 sm:mt-0 sm:ml-16 sm:flex-none">
            <button type="button" className="btn-primary inline-flex items-center" onClick={() => openDialog('person')}>
              <PlusIcon className="h-4 w-4 mr-2" aria-hidden="true" />
              Add person
            </button>
          </div>
        )}
      </div>

      <div className="relative">
        <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" aria-hidden="true" />
        <input type="search" aria-label="Search people" placeholder="Search by name or email…" className="input-field pl-10"
          value={search} onChange={(event) => setSearch(event.target.value)} />
      </div>

      {actionError && (
        <div role="alert" className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">{actionError}</div>
      )}
      {/* Always present, so that screen readers announce the text when it appears. */}
      <div role="status" className="!mt-0">
        {notice && <p className="mt-6 bg-green-50 border border-green-200 text-green-900 px-4 py-3 rounded-lg text-sm">{notice}</p>}
      </div>

      {list.loading ? <Spinner label="Loading people" /> : list.error ? <LoadError message={list.error} onRetry={list.reload} /> : (
        <div className="card space-y-4">
          {list.items.length === 0 ? (
            <EmptyState icon={UserGroupIcon} title="Nobody matches">Try a different name or email.</EmptyState>
          ) : (
            <div className="relative overflow-x-auto">
              <table className="min-w-[640px] w-full text-sm">
                <thead>
                  <tr className="text-left text-gray-500 border-b border-gray-200">
                    <th scope="col" className="py-2 pr-4 font-medium">Name</th>
                    <th scope="col" className="py-2 pr-4 font-medium">Email</th>
                    <th scope="col" className="py-2 pr-4 font-medium">Role</th>
                    <th scope="col" className="py-2 pr-4 font-medium">Last sign-in</th>
                    {ui.canEditUsers && <th scope="col" className="py-2 font-medium"><span className="sr-only">Actions</span></th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {list.items.map((person) => (
                    <tr key={person.id}>
                      <th scope="row" className="py-3 pr-4 text-left font-medium text-gray-900">
                        {person.name}
                        {!person.isActive && <span className="ml-2"><Badge>Inactive</Badge></span>}
                      </th>
                      <td className="py-3 pr-4 text-gray-600">{person.email}</td>
                      <td className="py-3 pr-4 text-gray-600 whitespace-nowrap">{getRoleDisplayName(person.role)}</td>
                      <td className="py-3 pr-4 text-gray-600 whitespace-nowrap">{person.lastLoginAt ? formatDate(person.lastLoginAt) : 'Never'}</td>
                      {ui.canEditUsers && (
                        <td className="py-3 text-right whitespace-nowrap">
                          {person.id === userId ? (
                            <Link to="/account" className="text-blue-600 hover:text-blue-800 font-medium">Account settings</Link>
                          ) : (
                            <PersonActions person={person} onEdit={() => openDialog('person', person)}
                              onSetPassword={() => openDialog('password', person)} onToggleActive={() => toggleActive(person)} />
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pagination pagination={list.pagination} onPage={list.setPage} noun={['person', 'people']} />
        </div>
      )}

      <section className="card" aria-labelledby="roles-heading">
        <h2 id="roles-heading" className="text-lg font-semibold text-gray-900">What each role can do</h2>
        <dl className="mt-3 space-y-2 text-sm">
          {ROLE_SUMMARIES.map(([role, summary]) => (
            <div key={role}>
              <dt className="inline font-medium text-gray-900">{getRoleDisplayName(role)}: </dt>
              <dd className="inline text-gray-600">{summary}</dd>
            </div>
          ))}
        </dl>
      </section>

      <PersonFormModal isOpen={dialog?.type === 'person'} person={dialog?.person} onClose={() => setDialog(null)} onSaved={saved} />
      <PasswordFormModal isOpen={dialog?.type === 'password'} person={dialog?.person} onClose={() => setDialog(null)} onSaved={saved} />
    </div>
  );
};

// The list is a separate component so that nothing is requested for people who may not see it.
const Team = () => {
  const { ui } = usePermissions();
  if (ui.canViewUsers) return <TeamList />;
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Team</h1>
      <div className="card">
        <EmptyState icon={UserGroupIcon} title="Only managers and admins can see the team">
          You can change your own name, email and password under <Link to="/account" className="text-blue-600 hover:text-blue-800">Account settings</Link>.
        </EmptyState>
      </div>
    </div>
  );
};

export default Team;
