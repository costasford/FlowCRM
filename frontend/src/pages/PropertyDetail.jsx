import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeftIcon, PlusIcon, PencilIcon, TrashIcon, HomeModernIcon } from '@heroicons/react/24/outline';
import { propertiesAPI, unitsAPI, leasesAPI } from '../utils/api';
import { usePermissions } from '../hooks/usePermissions';
import { formatAddress, formatDate, formatMoney, daysUntil, errorMessage, PROPERTY_TYPE_LABELS, PRIORITY_LABELS, MAINTENANCE_STATUS_LABELS } from '../utils/format';
import Badge from '../components/common/Badge';
import { PROPERTY_TONES, PRIORITY_TONES, MAINTENANCE_TONES } from '../utils/tones';
import { Spinner, LoadError, EmptyState, OccupancyBar } from '../components/common/Loading';
import PropertyFormModal from '../components/properties/PropertyFormModal';
import UnitFormModal from '../components/properties/UnitFormModal';
import LeaseFormModal from '../components/leases/LeaseFormModal';

const Stat = ({ label, value, children }) => (
  <div className="card">
    <p className="text-sm font-medium text-gray-600">{label}</p>
    <p className="mt-1 text-2xl font-bold text-gray-900">{value}</p>
    {children}
  </div>
);

/** "ends Mar 5, 2027", with a warning when that is close. */
const LeaseEnd = ({ endDate }) => {
  if (!endDate) return <span className="text-gray-500">Month-to-month</span>;
  const days = daysUntil(endDate);
  if (days < 0) return <span className="text-red-700">Ended {formatDate(endDate)}, still active</span>;
  if (days <= 60) return <span className="text-orange-700">Ends {formatDate(endDate)} ({days} day{days === 1 ? '' : 's'})</span>;
  return <span className="text-gray-500">Ends {formatDate(endDate)}</span>;
};

// The buttons can be a screen or more below the message, so bring it into view.
const scrollToMessage = (node) => node?.scrollIntoView?.({ block: 'center' });

const PropertyDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { ui } = usePermissions();
  const [property, setProperty] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [missing, setMissing] = useState(false);
  const [actionError, setActionError] = useState('');
  // Which dialog is open: { kind: 'property' | 'unit' | 'lease', unit?, lease? }
  const [dialog, setDialog] = useState(null);

  const load = useCallback(async () => {
    setLoadError('');
    setMissing(false);
    try {
      setProperty((await propertiesAPI.getById(id)).property);
    } catch (error) {
      // 404: no such property. 400: the id in the address is not an id at all.
      const gone = [400, 404].includes(error.response?.status);
      setMissing(gone);
      setLoadError(gone ? 'This property does not exist or was removed.' : errorMessage(error, 'The property could not be loaded.'));
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const saved = () => {
    setDialog(null);
    setActionError('');
    load();
  };

  // Run an action that changes something, and show why if it is refused.
  const attempt = async (question, action) => {
    if (!window.confirm(question)) return;
    setActionError('');
    try {
      await action();
    } catch (error) {
      setActionError(errorMessage(error));
    }
  };

  const removeUnit = (unit) => attempt(`Remove ${unit.label} from ${property.name}?`, async () => {
    await unitsAPI.delete(unit.id);
    await load();
  });

  const endLease = (unit) => attempt(
    `End ${unit.activeLease.tenant?.name || 'the tenant'}'s lease on ${unit.label}? The unit becomes vacant and the lease is kept as history.`,
    async () => {
      await leasesAPI.end(unit.activeLease.id);
      await load();
    }
  );

  const removeProperty = () => attempt(`Delete ${property.name}? Its units and history are hidden along with it.`, async () => {
    await propertiesAPI.delete(property.id);
    navigate('/properties');
  });

  if (loadError) {
    return (
      <div className="space-y-4">
        <Link to="/properties" className="inline-flex items-center text-sm text-blue-600 hover:text-blue-800"><ArrowLeftIcon className="h-4 w-4 mr-1" aria-hidden="true" />All properties</Link>
        <LoadError message={loadError} onRetry={missing ? undefined : load} />
      </div>
    );
  }
  if (!property) return <Spinner label="Loading property" />;

  const { stats, units } = property;
  const residential = property.type !== 'commercial';

  return (
    <div className="space-y-6">
      <Link to="/properties" className="inline-flex items-center text-sm text-blue-600 hover:text-blue-800">
        <ArrowLeftIcon className="h-4 w-4 mr-1" aria-hidden="true" />All properties
      </Link>

      <div className="sm:flex sm:items-start sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold text-gray-900">{property.name}</h1>
            <Badge tone={PROPERTY_TONES[property.type]}>{PROPERTY_TYPE_LABELS[property.type]}</Badge>
          </div>
          <p className="mt-1 text-sm text-gray-600">{formatAddress(property) || 'No address on record'}</p>
          {property.owner && (
            <p className="mt-1 text-sm text-gray-600">
              Owner: <span className="text-gray-900">{property.owner.name}</span>
              {property.owner.companyName ? ` · ${property.owner.companyName}` : ''}
              {property.owner.phone ? ` · ${property.owner.phone}` : ''}
            </p>
          )}
        </div>
        {(ui.canManageProperties || ui.canDeleteProperties) && (
          <div className="mt-4 sm:mt-0 flex gap-2 flex-none">
            {ui.canManageProperties && (
              <button type="button" className="btn-secondary inline-flex items-center" onClick={() => setDialog({ kind: 'property' })}>
                <PencilIcon className="h-4 w-4 mr-2" aria-hidden="true" />Edit
              </button>
            )}
            {ui.canDeleteProperties && (
              <button type="button" className="btn-secondary inline-flex items-center text-red-700" onClick={removeProperty}>
                <TrashIcon className="h-4 w-4 mr-2" aria-hidden="true" />Delete
              </button>
            )}
          </div>
        )}
      </div>

      {actionError && (
        <div role="alert" ref={scrollToMessage} className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">{actionError}</div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
        <Stat label="Units" value={stats.unitCount} />
        <Stat label="Occupancy" value={stats.occupancyRate === null ? '—' : `${stats.occupancyRate}%`}>
          <div className="mt-2"><OccupancyBar rate={stats.occupancyRate} /></div>
        </Stat>
        <Stat label="Rent / month" value={formatMoney(stats.monthlyRent)} />
        <Stat label="Open maintenance" value={stats.openMaintenanceCount} />
      </div>

      {property.notes && <p className="card text-sm text-gray-700 whitespace-pre-line">{property.notes}</p>}

      <section className="card" aria-labelledby="units-heading">
        <div className="flex items-center justify-between mb-4">
          <h2 id="units-heading" className="text-lg font-semibold text-gray-900">Units</h2>
          {ui.canManageUnits && (
            <button type="button" className="btn-primary inline-flex items-center" onClick={() => setDialog({ kind: 'unit' })}>
              <PlusIcon className="h-4 w-4 mr-2" aria-hidden="true" />Add unit
            </button>
          )}
        </div>

        {units.length === 0 ? (
          <EmptyState icon={HomeModernIcon} title="No units yet">
            {ui.canManageUnits ? 'Add the units in this property. A single-family home is one unit.' : 'A manager can add units.'}
          </EmptyState>
        ) : (
          <div className="relative overflow-x-auto">
            <table className="min-w-[640px] w-full text-sm">
              <thead>
                <tr className="text-left text-gray-500 border-b border-gray-200">
                  <th scope="col" className="py-2 pr-4 font-medium">Unit</th>
                  <th scope="col" className="py-2 pr-4 font-medium">{residential ? 'Layout' : 'Size'}</th>
                  <th scope="col" className="py-2 pr-4 font-medium text-right">Asking rent</th>
                  <th scope="col" className="py-2 pr-4 font-medium">Tenant and lease</th>
                  <th scope="col" className="py-2 pr-4 font-medium text-right">Rent</th>
                  <th scope="col" className="py-2 font-medium"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {units.map((unit) => {
                  const lease = unit.activeLease;
                  const layout = [
                    residential && unit.bedrooms !== null ? `${unit.bedrooms} bd` : null,
                    residential && unit.bathrooms !== null ? `${Number(unit.bathrooms)} ba` : null,
                    unit.squareFeet !== null ? `${unit.squareFeet.toLocaleString()} sq ft` : null
                  ].filter(Boolean).join(' · ');
                  return (
                    <tr key={unit.id}>
                      <th scope="row" className="py-3 pr-4 font-medium text-gray-900 text-left whitespace-nowrap">{unit.label}</th>
                      <td className="py-3 pr-4 text-gray-600 whitespace-nowrap">{layout || '—'}</td>
                      <td className="py-3 pr-4 text-gray-600 text-right">{formatMoney(unit.marketRent)}</td>
                      <td className="py-3 pr-4">
                        {lease ? (
                          <>
                            <div className="text-gray-900">{lease.tenant?.name}</div>
                            <div className="text-xs"><LeaseEnd endDate={lease.endDate} /></div>
                          </>
                        ) : <Badge tone="yellow">Vacant</Badge>}
                      </td>
                      <td className="py-3 pr-4 text-right font-medium text-gray-900">{lease ? formatMoney(lease.rentAmount) : '—'}</td>
                      <td className="py-3 text-right whitespace-nowrap">
                        {ui.canManageLeases && !lease && (
                          <button type="button" className="text-blue-600 hover:text-blue-800 font-medium mr-3"
                            onClick={() => setDialog({ kind: 'lease', unit })}>New lease</button>
                        )}
                        {ui.canManageLeases && lease && (
                          <button type="button" className="text-blue-600 hover:text-blue-800 font-medium mr-3" onClick={() => endLease(unit)}>End lease</button>
                        )}
                        {ui.canManageUnits && (
                          <>
                            <button type="button" className="text-gray-500 hover:text-gray-700 mr-2 align-middle" aria-label={`Edit ${unit.label}`}
                              onClick={() => setDialog({ kind: 'unit', unit })}><PencilIcon className="h-4 w-4" aria-hidden="true" /></button>
                            <button type="button" className="text-gray-500 hover:text-red-700 align-middle" aria-label={`Remove ${unit.label}`}
                              onClick={() => removeUnit(unit)}><TrashIcon className="h-4 w-4" aria-hidden="true" /></button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card" aria-labelledby="maintenance-heading">
        <div className="flex items-center justify-between mb-4">
          <h2 id="maintenance-heading" className="text-lg font-semibold text-gray-900">Open maintenance</h2>
          <Link to="/maintenance" className="text-sm text-blue-600 hover:text-blue-800 font-medium">All requests</Link>
        </div>
        {property.maintenanceRequests.length === 0 ? (
          <p className="text-sm text-gray-500">Nothing open for this property.</p>
        ) : (
          <ul className="divide-y divide-gray-200">
            {property.maintenanceRequests.map((request) => (
              <li key={request.id} className="py-3 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-gray-900">{request.title}</p>
                  <p className="text-xs text-gray-500">{request.unit ? request.unit.label : 'Whole property'} · opened {formatDate(request.createdAt)}</p>
                </div>
                <div className="flex gap-2 flex-none">
                  <Badge tone={PRIORITY_TONES[request.priority]}>{PRIORITY_LABELS[request.priority]}</Badge>
                  <Badge tone={MAINTENANCE_TONES[request.status]}>{MAINTENANCE_STATUS_LABELS[request.status]}</Badge>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <PropertyFormModal isOpen={dialog?.kind === 'property'} property={property} onClose={() => setDialog(null)} onSaved={saved} />
      <UnitFormModal isOpen={dialog?.kind === 'unit'} property={property} unit={dialog?.unit || null} onClose={() => setDialog(null)} onSaved={saved} />
      <LeaseFormModal isOpen={dialog?.kind === 'lease'} onClose={() => setDialog(null)} onSaved={saved}
        preset={dialog?.kind === 'lease' ? { unitId: dialog.unit.id, rentAmount: dialog.unit.marketRent } : null} />
    </div>
  );
};

export default PropertyDetail;
