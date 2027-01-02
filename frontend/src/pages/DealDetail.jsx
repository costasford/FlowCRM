import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { PencilIcon, TrashIcon } from '@heroicons/react/24/outline';
import { dealsAPI } from '../utils/api';
import { usePermissions } from '../hooks/usePermissions';
import { useRecord } from '../hooks/useRecord';
import { useReturnAddress } from '../hooks/useListAddress';
import { usePageTitle } from '../hooks/usePageTitle';
import { formatDate, formatMoney, daysUntil, errorMessage, PRIORITY_LABELS } from '../utils/format';
import { PRIORITY_TONES } from '../utils/tones';
import Badge from '../components/common/Badge';
import RecordLink from '../components/common/RecordLink';
import { ActionError, BackLink, Detail, RecordFallback, Section, StaleNotice } from '../components/common/RecordPage';
import ActivitySection from '../components/activities/ActivitySection';
import LeasePrompt from '../components/deals/LeasePrompt';
import NewDealModal from '../components/deals/NewDealModal';
import StageSelect from '../components/deals/StageSelect';
import TaskSection from '../components/tasks/TaskSection';

const DealPage = ({ id }) => {
  const navigate = useNavigate();
  const { ui } = usePermissions();
  const loaded = useRecord(dealsAPI.getById, id, { key: 'deal' });
  const deal = loaded.record;
  const [editing, setEditing] = useState(false);
  const [savingStage, setSavingStage] = useState(null); // the stage being saved
  const [justLeased, setJustLeased] = useState(false);
  const [actionError, setActionError] = useState('');
  const listAddress = useReturnAddress('/deals');
  usePageTitle(deal?.title);

  const back = <BackLink to="/deals">Leasing pipeline</BackLink>;
  if (loaded.missing || !deal) return <RecordFallback loaded={loaded} label="Loading deal" back={back} />;

  // A deal that reaches Leased, by the stage list or the form, needs a lease.
  const noteStage = (stage) => {
    if (stage !== deal.stage) setJustLeased(stage === 'leased' && Boolean(ui.canManageLeases));
  };

  const changeStage = async (stage) => {
    if (savingStage) return;
    setSavingStage(stage);
    setActionError('');
    try {
      await dealsAPI.updateStage(deal.id, stage);
      noteStage(stage);
    } catch (error) {
      setActionError(`The stage was not changed. ${errorMessage(error)}`);
    }
    await loaded.reload();
    setSavingStage(null);
  };

  const remove = async () => {
    if (!window.confirm(`Delete "${deal.title}"? This cannot be undone. Its tasks and activity are kept.`)) return;
    setActionError('');
    try {
      await dealsAPI.delete(deal.id);
      navigate(listAddress);
    } catch (error) {
      setActionError(errorMessage(error));
    }
  };

  const { contact } = deal;
  const late = deal.status === 'open' && deal.closeDate && daysUntil(deal.closeDate) < 0;
  const preset = {
    dealId: deal.id, dealTitle: deal.title,
    ...(contact && contact.isActive !== false && { contactId: contact.id, contactName: contact.name })
  };

  return (
    <div className="space-y-6">
      {back}
      <StaleNotice loaded={loaded} />

      <div className="sm:flex sm:items-start sm:justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-gray-900 break-words">{deal.title}</h1>
          <div className="mt-2 flex items-center gap-3 flex-wrap">
            <StageSelect deal={deal} canEdit={ui.canEditDeals} savingStage={savingStage} onChange={changeStage} />
            {deal.status === 'on_hold' && <Badge tone="yellow">On hold</Badge>}
            {deal.priority && <Badge tone={PRIORITY_TONES[deal.priority]}>{PRIORITY_LABELS[deal.priority]} priority</Badge>}
          </div>
        </div>
        {(ui.canEditDeals || ui.canDeleteDeals) && (
          <div className="mt-4 sm:mt-0 flex gap-2 flex-none">
            {ui.canEditDeals && (
              <button type="button" className="btn-secondary inline-flex items-center disabled:opacity-50" disabled={savingStage !== null || Boolean(loaded.error)} onClick={() => setEditing(true)}>
                <PencilIcon className="h-4 w-4 mr-2" aria-hidden="true" />Edit
              </button>
            )}
            {ui.canDeleteDeals && (
              <button type="button" className="btn-secondary inline-flex items-center text-red-700 disabled:opacity-50" disabled={savingStage !== null} onClick={remove}>
                <TrashIcon className="h-4 w-4 mr-2" aria-hidden="true" />Delete
              </button>
            )}
          </div>
        )}
      </div>

      <ActionError>{actionError}</ActionError>
      {/* Filled in from the deal, so it waits while the deal may be out of date. */}
      <LeasePrompt deal={justLeased && !loaded.error ? deal : null} onClose={() => setJustLeased(false)} />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <Section id="details" title="Details">
          <dl className="space-y-4">
            <Detail label="Prospect">
              {contact && (
                <>
                  <RecordLink to="contacts" record={contact} />
                  {contact.email && <div className="text-gray-600">{contact.email}</div>}
                  {contact.phone && <div className="text-gray-600">{contact.phone}</div>}
                </>
              )}
            </Detail>
            <Detail label="Property">{deal.property && <RecordLink to="properties" record={deal.property} />}</Detail>
            <Detail label="Unit">{deal.unit && `${deal.unit.label}${deal.unit.marketRent ? ` · ${formatMoney(deal.unit.marketRent)}/mo asking` : ''}`}</Detail>
            <Detail label="Value">{formatMoney(deal.value)}</Detail>
            {deal.status === 'open' && <Detail label="Chance of leasing">{deal.probability === null ? '' : `${deal.probability}%`}</Detail>}
            <Detail label="Expected move-in"><span className={late ? 'text-red-700' : ''}>{formatDate(deal.closeDate)}{late ? ' (passed)' : ''}</span></Detail>
            <Detail label="Created">{formatDate(deal.createdAt)}</Detail>
            {deal.description && <Detail label="Notes"><span className="whitespace-pre-line">{deal.description}</span></Detail>}
          </dl>
        </Section>
        <div className="lg:col-span-2 space-y-6 min-w-0">
          <TaskSection filter={{ dealId: deal.id }} preset={preset} hide="deal" />
          <ActivitySection filter={{ dealId: deal.id }} preset={preset} hide="deal" />
        </div>
      </div>

      <NewDealModal isOpen={editing} editDeal={deal} onClose={() => setEditing(false)}
        onSuccess={async (saved) => {
          // First the fresh deal, so that a lease offer is filled in from it.
          await loaded.reload();
          setEditing(false);
          setActionError('');
          if (saved) noteStage(saved.stage);
        }} />
    </div>
  );
};

// The key starts the page afresh when the address changes to another deal.
const DealDetail = () => {
  const { id } = useParams();
  return <DealPage key={id} id={id} />;
};

export default DealDetail;
