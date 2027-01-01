import React, { useState } from 'react';
import { PlusIcon, TableCellsIcon, Squares2X2Icon } from '@heroicons/react/24/outline';
import KanbanBoard from '../components/deals/KanbanBoard';
import DealList from '../components/deals/DealList';
import NewDealModal from '../components/deals/NewDealModal';
import LeaseFormModal from '../components/leases/LeaseFormModal';
import { usePermissions } from '../hooks/usePermissions';

const VIEWS = [
  { id: 'board', label: 'Board view', icon: Squares2X2Icon },
  { id: 'list', label: 'List view', icon: TableCellsIcon },
];

const Deals = () => {
  const { ui } = usePermissions();
  const [view, setView] = useState('board');
  const [filters, setFilters] = useState({ search: '', stage: '' });
  const [showNewDeal, setShowNewDeal] = useState(false);
  // Each view loads its own deals when it appears. Raising its number starts
  // it afresh: the board after any change, the list after a deal is added,
  // which belongs at the top of page 1.
  const [boardVersion, setBoardVersion] = useState(0);
  const [listVersion, setListVersion] = useState(0);
  // A deal that just reached Leased: offer to write its lease.
  const [leasedDeal, setLeasedDeal] = useState(null);
  const [leasePreset, setLeasePreset] = useState(null);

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
                key={id} type="button" title={label} aria-label={label} aria-pressed={view === id} onClick={() => setView(id)}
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

      {leasedDeal && (
        <div role="status" className="bg-green-50 border border-green-200 rounded-lg px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <p className="text-sm text-green-900">
            <span className="font-medium">{leasedDeal.title}</span> is marked Leased. Create the lease so the unit shows as occupied.
          </p>
          <div className="flex gap-2 flex-none">
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                setLeasePreset({
                  unitId: leasedDeal.unitId || '',
                  tenantContactId: leasedDeal.contactId || '',
                  tenantName: leasedDeal.contact?.name,
                  rentAmount: leasedDeal.unit?.marketRent ?? ''
                });
                setLeasedDeal(null);
              }}
            >
              Create lease
            </button>
            <button type="button" className="btn-secondary" onClick={() => setLeasedDeal(null)}>Not now</button>
          </div>
        </div>
      )}

      {view === 'board' ? (
        <KanbanBoard key={boardVersion} canEdit={ui.canEditDeals} onStageChange={noteStageChange} />
      ) : (
        <DealList
          key={listVersion} filters={filters} onFilters={setFilters}
          onStageChange={noteStageChange}
          onDeleted={(deal) => setLeasedDeal((current) => (current?.id === deal.id ? null : current))}
          onChanged={reloadBoard}
        />
      )}

      <NewDealModal
        isOpen={showNewDeal}
        onClose={() => setShowNewDeal(false)}
        onSuccess={() => {
          setShowNewDeal(false);
          reloadBoard();
          setListVersion((version) => version + 1);
        }}
      />
      <LeaseFormModal
        isOpen={leasePreset !== null}
        preset={leasePreset}
        onClose={() => setLeasePreset(null)}
        onSaved={() => setLeasePreset(null)}
      />
    </div>
  );
};

export default Deals;
