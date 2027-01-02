import React, { useState } from 'react';
import LeaseFormModal from '../leases/LeaseFormModal';

/**
 * Offers to write the lease of `deal`, which has just reached Leased, with its
 * unit, tenant and rent filled in. Shows nothing while `deal` is null.
 * `onClose` runs when the offer is taken or turned down.
 */
const LeasePrompt = ({ deal, onClose }) => {
  const [preset, setPreset] = useState(null);

  const accept = () => {
    setPreset({
      unitId: deal.unitId || '',
      tenantContactId: deal.contactId || '',
      tenantName: deal.contact?.name,
      rentAmount: deal.unit?.marketRent ?? ''
    });
    onClose();
  };

  return (
    <>
      {deal && (
        <div role="status" className="bg-green-50 border border-green-200 rounded-lg px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <p className="text-sm text-green-900">
            <span className="font-medium">{deal.title}</span> is marked Leased. Create the lease so the unit shows as occupied.
          </p>
          <div className="flex gap-2 flex-none">
            <button type="button" className="btn-primary" onClick={accept}>Create lease</button>
            <button type="button" className="btn-secondary" onClick={onClose}>Not now</button>
          </div>
        </div>
      )}
      <LeaseFormModal isOpen={preset !== null} preset={preset} onClose={() => setPreset(null)} onSaved={() => setPreset(null)} />
    </>
  );
};

export default LeasePrompt;
