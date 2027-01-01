import React from 'react';
import AccessibleModal from '../common/AccessibleModal';
import StageSelect from './StageSelect';
import { formatDate, formatMoney } from '../../utils/format';

const Detail = ({ label, wide, children }) => (
  <div className={wide ? 'col-span-2' : 'min-w-0'}>
    <dt className="text-sm font-medium text-gray-700">{label}</dt>
    <dd className="mt-1 text-sm text-gray-900 break-words">{children}</dd>
  </div>
);

/**
 * Everything about one deal; closed when `deal` is null. `error` is shown here
 * because the page behind is covered. `busy` is true while a change is saved.
 */
const DealDetailsModal = ({ deal, error, canEdit, canDelete, savingStage, busy, onStageChange, onEdit, onDelete, onClose }) => (
  <AccessibleModal isOpen={deal !== null} onClose={onClose} title="Deal details">
    {deal && (
      <div className="space-y-4">
        {error && <div role="alert" className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">{error}</div>}
        <dl className="grid grid-cols-2 gap-4">
          <Detail label="Title" wide>{deal.title}</Detail>
          <Detail label="Stage">
            <StageSelect deal={deal} canEdit={canEdit} savingStage={savingStage} onChange={onStageChange} />
          </Detail>
          <Detail label="Value">{formatMoney(deal.value)}</Detail>
          <Detail label="Property">{deal.property?.name || '—'}</Detail>
          <Detail label="Unit">{deal.unit?.label || '—'}</Detail>
          <Detail label="Expected move-in">{formatDate(deal.closeDate)}</Detail>
          <Detail label="Created">{formatDate(deal.createdAt)}</Detail>
          <Detail label="Prospect" wide>{[deal.contact?.name, deal.contact?.email].filter(Boolean).join(' · ') || '—'}</Detail>
          {deal.description && <Detail label="Notes" wide><span className="whitespace-pre-line">{deal.description}</span></Detail>}
        </dl>
        <div className="flex flex-wrap justify-end gap-3 pt-4 border-t border-gray-200">
          {canDelete && (
            <button type="button" className="px-4 py-2 rounded-lg font-medium text-red-700 hover:bg-red-50 disabled:opacity-50" disabled={busy} onClick={onDelete}>Delete deal</button>
          )}
          <button type="button" className="btn-secondary" onClick={onClose}>Close</button>
          {canEdit && <button type="button" className="btn-primary disabled:opacity-50" disabled={busy} onClick={onEdit}>Edit deal</button>}
        </div>
      </div>
    )}
  </AccessibleModal>
);

export default DealDetailsModal;
