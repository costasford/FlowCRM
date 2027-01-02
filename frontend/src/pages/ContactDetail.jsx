import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { PencilIcon, PlusIcon, TrashIcon } from '@heroicons/react/24/outline';
import { contactsAPI, dealsAPI, leasesAPI, maintenanceAPI, propertiesAPI } from '../utils/api';
import { usePermissions } from '../hooks/usePermissions';
import { usePagedList } from '../hooks/usePagedList';
import { useRecord } from '../hooks/useRecord';
import { useReturnAddress } from '../hooks/useListAddress';
import { usePageTitle } from '../hooks/usePageTitle';
import {
  formatAddress, formatDate, formatMoney, errorMessage, CONTACT_TYPE_LABELS, LEASE_STATUS_LABELS, MAINTENANCE_STATUS_LABELS
} from '../utils/format';
import { CONTACT_TONES, LEASE_TONES, MAINTENANCE_TONES } from '../utils/tones';
import Badge from '../components/common/Badge';
import RecordLink from '../components/common/RecordLink';
import { ActionError, BackLink, Detail, ListSection, RecordFallback, Section, StaleNotice } from '../components/common/RecordPage';
import ActivitySection from '../components/activities/ActivitySection';
import ContactFormModal from '../components/contacts/ContactFormModal';
import LeasePrompt from '../components/deals/LeasePrompt';
import NewDealModal from '../components/deals/NewDealModal';
import StageSelect from '../components/deals/StageSelect';
import LeaseTerm from '../components/leases/LeaseTerm';
import TaskSection from '../components/tasks/TaskSection';

const LIMIT = 10;
const Row = ({ children, side }) => (
  <li className="py-3 flex items-start justify-between gap-4 text-sm">
    <div className="min-w-0 break-words">{children}</div>
    <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1 flex-none">{side}</div>
  </li>
);
const Rows = ({ children }) => <ul className="-my-3 divide-y divide-gray-200">{children}</ul>;

const Leases = ({ contactId }) => {
  const list = usePagedList(leasesAPI.getAll, { tenantContactId: contactId }, { key: 'leases', limit: LIMIT });
  return (
    <ListSection id="leases" title="Leases" list={list} noun={['lease', 'leases']} hideEmpty>
      <Rows>
        {list.items.map((lease) => (
          <Row key={lease.id} side={<><span className="font-medium text-gray-900">{formatMoney(lease.rentAmount)}/mo</span><Badge tone={LEASE_TONES[lease.status]}>{LEASE_STATUS_LABELS[lease.status]}</Badge></>}>
            <RecordLink to="properties" record={lease.unit?.property} /><span className="text-gray-900"> · {lease.unit?.label}</span>
            <p className="text-gray-500"><LeaseTerm lease={lease} /></p>
          </Row>
        ))}
      </Rows>
    </ListSection>
  );
};

const OwnedProperties = ({ contactId }) => {
  const list = usePagedList(propertiesAPI.getAll, { ownerContactId: contactId }, { key: 'properties', limit: LIMIT });
  return (
    <ListSection id="properties" title="Properties owned" list={list} noun={['property', 'properties']} hideEmpty>
      <Rows>
        {list.items.map((property) => (
          <Row key={property.id}>
            <RecordLink to="properties" record={property} />
            <p className="text-gray-500">{formatAddress(property)}</p>
          </Row>
        ))}
      </Rows>
    </ListSection>
  );
};

const Maintenance = ({ contactId }) => {
  const list = usePagedList(maintenanceAPI.getAll, { contactId }, { key: 'requests', limit: LIMIT });
  return (
    <ListSection id="maintenance" title="Maintenance" list={list} noun={['request', 'requests']} hideEmpty>
      <Rows>
        {list.items.map((request) => (
          <Row key={request.id} side={<Badge tone={MAINTENANCE_TONES[request.status]}>{MAINTENANCE_STATUS_LABELS[request.status]}</Badge>}>
            <p className="font-medium text-gray-900">{request.title}</p>
            <p className="text-gray-500">
              <RecordLink to="properties" record={request.property} />{request.unit ? ` · ${request.unit.label}` : ''}
              {' · '}{request.vendorContactId === contactId ? 'hired as vendor' : 'reported by them'}{' · '}opened {formatDate(request.createdAt)}
            </p>
          </Row>
        ))}
      </Rows>
    </ListSection>
  );
};

const Deals = ({ contact, onLeased }) => {
  const { ui } = usePermissions();
  const list = usePagedList(dealsAPI.getAll, { contactId: contact.id }, { key: 'deals', limit: LIMIT });
  const [adding, setAdding] = useState(false);
  const [leasedDeal, setLeasedDeal] = useState(null); // added as Leased, so it needs a lease
  return (
    <>
      <LeasePrompt deal={leasedDeal} onClose={() => setLeasedDeal(null)} onSaved={onLeased} />
      <ListSection id="deals" title="Deals" list={list} noun={['deal', 'deals']} empty="No deals yet."
        action={ui.canCreateDeals && (
          <button type="button" className="btn-secondary inline-flex items-center text-sm" onClick={() => setAdding(true)}>
            <PlusIcon className="h-4 w-4 mr-2" aria-hidden="true" />New deal
          </button>
        )}>
        <Rows>
          {list.items.map((deal) => (
            <Row key={deal.id} side={<><span className="font-medium text-gray-900">{formatMoney(deal.value)}</span><StageSelect deal={deal} canEdit={false} /></>}>
              <RecordLink to="deals" record={deal} />
              {deal.property && <p className="text-gray-500">{deal.property.name}{deal.unit ? ` · ${deal.unit.label}` : ''}</p>}
            </Row>
          ))}
        </Rows>
      </ListSection>
      <NewDealModal isOpen={adding} preset={{ contactId: contact.id, contactName: contact.name }} onClose={() => setAdding(false)}
        onSuccess={(deal) => {
          setAdding(false);
          setLeasedDeal(deal?.stage === 'leased' && ui.canManageLeases ? deal : null);
          list.reload();
        }} />
    </>
  );
};

const ContactPage = ({ id }) => {
  const navigate = useNavigate();
  const { ui, canEditRecord } = usePermissions();
  const loaded = useRecord(contactsAPI.getById, id, { key: 'contact' });
  const contact = loaded.record;
  const [editing, setEditing] = useState(false);
  const [actionError, setActionError] = useState('');
  const [leaseVersion, setLeaseVersion] = useState(0); // raising it reads the leases again
  const listAddress = useReturnAddress('/contacts');
  usePageTitle(contact?.name);

  const back = <BackLink to="/contacts">All contacts</BackLink>;
  if (loaded.missing || !contact) return <RecordFallback loaded={loaded} label="Loading contact" back={back} />;

  const canEdit = canEditRecord('contacts', contact);
  const canDelete = ui.canDeleteContacts && canEdit;
  const preset = { contactId: contact.id, contactName: contact.name };

  const remove = async () => {
    if (!window.confirm(`Delete ${contact.name}?`)) return;
    setActionError('');
    try {
      await contactsAPI.delete(contact.id);
      navigate(listAddress);
    } catch (error) {
      setActionError(errorMessage(error));
    }
  };

  return (
    <div className="space-y-6">
      {back}
      <StaleNotice loaded={loaded} />

      <div className="sm:flex sm:items-start sm:justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="min-w-0 text-2xl font-bold text-gray-900 break-words">{contact.name}</h1>
            <Badge tone={CONTACT_TONES[contact.type]}>{CONTACT_TYPE_LABELS[contact.type] || contact.type}</Badge>
          </div>
          {(contact.position || contact.companyName) && (
            <p className="mt-1 text-sm text-gray-600 break-words">{[contact.position, contact.companyName].filter(Boolean).join(' · ')}</p>
          )}
        </div>
        {(canEdit || canDelete) && (
          <div className="mt-4 sm:mt-0 flex gap-2 flex-none">
            {canEdit && (
              <button type="button" className="btn-secondary inline-flex items-center disabled:opacity-50" disabled={Boolean(loaded.error)} onClick={() => setEditing(true)}>
                <PencilIcon className="h-4 w-4 mr-2" aria-hidden="true" />Edit
              </button>
            )}
            {canDelete && (
              <button type="button" className="btn-secondary inline-flex items-center text-red-700" onClick={remove}>
                <TrashIcon className="h-4 w-4 mr-2" aria-hidden="true" />Delete
              </button>
            )}
          </div>
        )}
      </div>

      <ActionError>{actionError}</ActionError>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <Section id="details" title="Details">
          <dl className="space-y-4">
            <Detail label="Email">{contact.email && <a href={`mailto:${contact.email}`} className="text-blue-600 hover:text-blue-800">{contact.email}</a>}</Detail>
            <Detail label="Phone">{contact.phone && <a href={`tel:${contact.phone}`} className="text-blue-600 hover:text-blue-800">{contact.phone}</a>}</Detail>
            <Detail label="Last contacted">{contact.lastContacted ? formatDate(contact.lastContacted) : 'Not recorded'}</Detail>
            <Detail label="Added">{formatDate(contact.createdAt)}</Detail>
            {contact.notes && <Detail label="Notes"><span className="whitespace-pre-line">{contact.notes}</span></Detail>}
          </dl>
        </Section>
        <div className="lg:col-span-2 space-y-6 min-w-0">
          <Leases key={leaseVersion} contactId={contact.id} />
          <OwnedProperties contactId={contact.id} />
          {/* A lease can turn a prospect into a tenant. */}
          <Deals contact={contact} onLeased={() => { setLeaseVersion((version) => version + 1); loaded.reload(); }} />
          <Maintenance contactId={contact.id} />
          <TaskSection filter={{ contactId: contact.id }} preset={preset} hide="contact" />
          {/* A call, email or meeting changes when they were last contacted. */}
          <ActivitySection filter={{ contactId: contact.id }} preset={preset} hide="contact" onLogged={loaded.reload} />
        </div>
      </div>

      <ContactFormModal isOpen={editing} contact={contact} onClose={() => setEditing(false)}
        onSaved={async () => { await loaded.reload(); setEditing(false); setActionError(''); }} />
    </div>
  );
};

// The key starts the page afresh when the address changes to another contact.
const ContactDetail = () => {
  const { id } = useParams();
  return <ContactPage key={id} id={id} />;
};

export default ContactDetail;
