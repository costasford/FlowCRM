import React, { useState } from 'react';
import { PlusIcon, TableCellsIcon, Squares2X2Icon } from '@heroicons/react/24/outline';
import KanbanBoard from '../components/deals/KanbanBoard';
import DealList from '../components/deals/DealList';
import NewDealModal from '../components/deals/NewDealModal';
import LeasePrompt from '../components/deals/LeasePrompt';
import { usePermissions } from '../hooks/usePermissions';
import { useAddressFilters, useKeepInAddress } from '../hooks/useListAddress';
import { DEAL_FILTER_CHOICES, DEAL_FILTER_DEFAULTS } from '../components/deals/dealFilters';

const VIEWS = [
  { id: 'board', label: 'Board view', icon: Squares2X2Icon },
  { id: 'list', label: 'List view', icon: TableCellsIcon },
];

const Deals = () => {
  const { ui } = usePermissions();
  const kept = useAddressFilters(DEAL_FILTER_DEFAULTS, DEAL_FILTER_CHOICES);
  const [view, setView] = useState(kept.view);
  const [filters, setFilters] = useState({ search: kept.search, stage: kept.stage });
  const [startPage, setStartPage] = useState(kept.page); // where the list opens
  const [showNewDeal, setShowNewDeal] = useState(false);
  // Each view loads its own deals when it appears. Raising its number starts
  // it afresh: the board after any change, the list after a deal is added,
  // which belongs at the top of page 1.
  const [boardVersion, setBoardVersion] = useState(0);
  const [listVersion, setListVersion] = useState(0);
  // A deal that just reached Leased: offer to write its lease.
  const [leasedDeal, setLeasedDeal] = useState(null);

  // The list keeps its own address, because it knows the page.
  useKeepInAddress(view === 'board' ? filters : null, DEAL_FILTER_DEFAULTS);

  const reloadBoard = () => setBoardVersion((version) => version + 1);

  const noteStageChange = (deal, stage) => {
    setLeasedDeal(stage === 'leased' && ui.canManageLeases ? deal : null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Leasing pipeline</h1>
          <p className="text-gray-600">Prospects on their way from first inquiry to a signed lease.</p>
        </div>

        <div className="flex items-center space-x-3">
          <div className="flex bg-gray-100 rounded-lg p-1" role="group" aria-label="View">
            {VIEWS.map(({ id, label, icon: Icon }) => (
              <button
                key={id} type="button" title={label} aria-label={label} aria-pressed={view === id} onClick={() => { setView(id); setStartPage(1); }}
                className={`p-2 rounded-md transition-colors ${view === id ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500 hover:text-gray-700'}`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
              </button>
            ))}
          </div>
          {ui.canCreateDeals && (
            <button type="button" onClick={() => setShowNewDeal(true)} className="btn-primary flex items-center">
              <PlusIcon className="h-5 w-5 mr-2" aria-hidden="true" />
              New deal
            </button>
          )}
        </div>
      </div>

      <LeasePrompt deal={leasedDeal} onClose={() => setLeasedDeal(null)} />

      {view === 'board' ? (
        <KanbanBoard key={boardVersion} canEdit={ui.canEditDeals} onStageChange={noteStageChange} />
      ) : (
        <DealList
          key={listVersion} startPage={startPage} filters={filters} onFilters={setFilters}
          onStageChange={noteStageChange}
          onDeleted={(deal) => setLeasedDeal((current) => (current?.id === deal.id ? null : current))}
          onChanged={reloadBoard}
        />
      )}

      <NewDealModal
        isOpen={showNewDeal}
        onClose={() => setShowNewDeal(false)}
        onSuccess={(deal) => {
          setShowNewDeal(false);
          if (deal?.stage === 'leased') noteStageChange(deal, 'leased');
          reloadBoard();
          setStartPage(1);
          setListVersion((version) => version + 1);
        }}
      />
    </div>
  );
};

export default Deals;
