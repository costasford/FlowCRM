import React, { useState } from 'react';
import { CurrencyDollarIcon, MagnifyingGlassIcon, PencilIcon, TrashIcon } from '@heroicons/react/24/outline';
import { dealsAPI } from '../../utils/api';
import { usePagedList, useDebounced } from '../../hooks/usePagedList';
import { useKeepInAddress } from '../../hooks/useListAddress';
import { usePermissions } from '../../hooks/usePermissions';
import { DEAL_STAGES, errorMessage, formatDate, formatMoney } from '../../utils/format';
import { Spinner, LoadError, EmptyState } from '../common/Loading';
import RecordLink from '../common/RecordLink';
import { ActionError } from '../common/RecordPage';
import Pagination from '../common/Pagination';
import { DEAL_FILTER_DEFAULTS } from './dealFilters';
import NewDealModal from './NewDealModal';
import StageSelect from './StageSelect';

const HEADING = 'px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider';

/**
 * The pipeline as a searchable table, with the edit form.
 *  - `filters`, `onFilters`: { search, stage }, kept by the page so they
 *    survive a visit to the board; `startPage`, the page to open at.
 *  - `onStageChange(deal, stage)`: after a stage was saved here.
 *  - `onDeleted(deal)`, `onChanged()`: after a delete; after any change at all.
 */
const DealList = ({ filters, startPage, onFilters, onStageChange, onDeleted, onChanged }) => {
  const { ui } = usePermissions();
  const search = useDebounced(filters.search);
  const list = usePagedList(dealsAPI.getAll, { search, stage: filters.stage }, { key: 'deals', startPage });
  useKeepInAddress({ view: 'list', search, stage: filters.stage, page: list.page }, DEAL_FILTER_DEFAULTS);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(null); // { id, stage } while a change is being saved
  const [actionError, setActionError] = useState('');

  // Runs one change at a time. Reloads even after a failure, because the deal
  // may have been changed or removed by someone else.
  const change = async (deal, stage, action, failed) => {
    if (saving) return;
    setSaving({ id: deal.id, stage });
    setActionError('');
    try {
      await action();
      onChanged();
    } catch (failure) {
      setActionError(`${failed} ${errorMessage(failure)}`);
    }
    await list.reload();
    setSaving(null);
  };

  const changeStage = (deal, stage) => change(deal, stage, async () => {
    await dealsAPI.updateStage(deal.id, stage);
    onStageChange(deal, stage);
  }, `The stage of "${deal.title}" was not changed.`);

  const remove = (deal) => {
    if (!window.confirm(`Delete "${deal.title}"? This cannot be undone. Its tasks and activity are kept.`)) return;
    change(deal, null, async () => {
      await dealsAPI.delete(deal.id);
      onDeleted(deal);
    }, `"${deal.title}" was not deleted.`);
  };

  const savingStage = (deal) => (saving?.id === deal.id ? saving.stage : null);
  const filtered = Boolean(search.trim() || filters.stage);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" aria-hidden="true" />
          <input type="search" aria-label="Search deals" placeholder="Search by title, prospect or property…" className="input-field pl-10"
            value={filters.search} onChange={(event) => onFilters({ ...filters, search: event.target.value })} />
        </div>
        <select aria-label="Filter by stage" className="input-field sm:w-48" value={filters.stage}
          onChange={(event) => onFilters({ ...filters, stage: event.target.value })}>
          <option value="">All stages</option>
          {DEAL_STAGES.map((stage) => <option key={stage.id} value={stage.id}>{stage.title}</option>)}
        </select>
      </div>

      <ActionError>{actionError}</ActionError>

      {list.loading ? <Spinner label="Loading deals" /> : list.error ? <LoadError message={list.error} onRetry={list.reload} /> : list.items.length === 0 ? (
        <div className="card">
          <EmptyState icon={CurrencyDollarIcon} title={filtered ? 'No deals match' : 'No deals yet'}>
            {filtered ? 'Try a different search or stage.' : ui.canCreateDeals ? 'Add a deal when someone asks about a property or unit.' : 'Deals appear here as they are added.'}
          </EmptyState>
        </div>
      ) : (
        <div className="card space-y-4">
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[640px] divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th scope="col" className={HEADING}>Deal</th>
                  <th scope="col" className={HEADING}>Prospect</th>
                  <th scope="col" className={HEADING}>Value</th>
                  <th scope="col" className={HEADING}>Stage</th>
                  <th scope="col" className={HEADING}>Expected move-in</th>
                  <th scope="col" className={HEADING}><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {list.items.map((deal) => (
                  <tr key={deal.id} className="hover:bg-gray-50">
                    <td className="px-4 py-4 max-w-xs">
                      <p className="text-sm font-medium"><RecordLink to="deals" record={deal} /></p>
                      {deal.property && <p className="text-sm text-gray-500">{deal.property.name}{deal.unit ? ` · ${deal.unit.label}` : ''}</p>}
                      {deal.description && <p className="text-sm text-gray-500 truncate">{deal.description}</p>}
                    </td>
                    <td className="px-4 py-4">
                      <p className="text-sm text-gray-900">{deal.contact ? <RecordLink to="contacts" record={deal.contact} /> : 'No prospect'}</p>
                      <p className="text-sm text-gray-500">{deal.contact?.email}</p>
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{formatMoney(deal.value)}</td>
                    <td className="px-4 py-4 whitespace-nowrap">
                      <StageSelect deal={deal} canEdit={ui.canEditDeals} savingStage={savingStage(deal)}
                        disabled={saving !== null && saving.id !== deal.id} onChange={(stage) => changeStage(deal, stage)} />
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm text-gray-500">{formatDate(deal.closeDate)}</td>
                    <td className="px-4 py-4 whitespace-nowrap text-sm">
                      <div className="flex items-center justify-end gap-3">
                        {ui.canEditDeals && (
                          <button type="button" className="text-gray-500 hover:text-gray-700 disabled:opacity-50" aria-label={`Edit ${deal.title}`}
                            disabled={saving !== null} onClick={() => setEditing(deal)}>
                            <PencilIcon className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                        {ui.canDeleteDeals && (
                          <button type="button" className="text-gray-500 hover:text-red-700 disabled:opacity-50" aria-label={`Delete ${deal.title}`}
                            disabled={saving !== null} onClick={() => remove(deal)}>
                            <TrashIcon className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination pagination={list.pagination} onPage={list.setPage} noun={['deal', 'deals']} />
        </div>
      )}

      <NewDealModal
        isOpen={editing !== null} editDeal={editing} onClose={() => setEditing(null)}
        onSuccess={async (saved) => {
          await list.reload();
          if (saved && saved.stage !== editing.stage) onStageChange(saved, saved.stage);
          setEditing(null);
          setActionError('');
          onChanged();
        }}
      />
    </div>
  );
};

export default DealList;
