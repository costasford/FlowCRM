import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PlusIcon, MagnifyingGlassIcon, BuildingOfficeIcon, WrenchScrewdriverIcon } from '@heroicons/react/24/outline';
import { propertiesAPI } from '../utils/api';
import { usePermissions } from '../hooks/usePermissions';
import { formatAddress, formatMoney, errorMessage, PROPERTY_TYPE_LABELS } from '../utils/format';
import Badge from '../components/common/Badge';
import { PROPERTY_TONES } from '../utils/tones';
import { Spinner, LoadError, EmptyState, OccupancyBar } from '../components/common/Loading';
import PropertyFormModal from '../components/properties/PropertyFormModal';

const Properties = () => {
  const { ui } = usePermissions();
  const [properties, setProperties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [showForm, setShowForm] = useState(false);

  const load = useCallback(async () => {
    setLoadError('');
    try {
      const params = { limit: 100 };
      if (search.trim()) params.search = search.trim();
      if (type) params.type = type;
      const response = await propertiesAPI.getAll(params);
      setProperties(response.properties || []);
    } catch (error) {
      setLoadError(errorMessage(error, 'The properties could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, [search, type]);

  // Wait for a pause in typing before searching.
  useEffect(() => {
    const timer = setTimeout(load, search ? 250 : 0);
    return () => clearTimeout(timer);
  }, [load, search]);

  const filtered = Boolean(search.trim() || type);

  return (
    <div className="space-y-6">
      <div className="sm:flex sm:items-center">
        <div className="sm:flex-auto">
          <h1 className="text-2xl font-bold text-gray-900">Properties</h1>
          <p className="mt-2 text-sm text-gray-700">Buildings you manage, with their units, occupancy and rent.</p>
        </div>
        {ui.canManageProperties && (
          <div className="mt-4 sm:mt-0 sm:ml-16 sm:flex-none">
            <button type="button" className="btn-primary inline-flex items-center" onClick={() => setShowForm(true)}>
              <PlusIcon className="h-4 w-4 mr-2" aria-hidden="true" />
              Add property
            </button>
          </div>
        )}
      </div>

      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" aria-hidden="true" />
          <input type="search" aria-label="Search properties" placeholder="Search by name, street or city…" className="input-field pl-10"
            value={search} onChange={(event) => setSearch(event.target.value)} />
        </div>
        <select aria-label="Filter by type" className="input-field sm:w-48" value={type} onChange={(event) => setType(event.target.value)}>
          <option value="">All types</option>
          <option value="residential">Residential</option>
          <option value="commercial">Commercial</option>
          <option value="mixed">Mixed use</option>
        </select>
      </div>

      {loading ? <Spinner label="Loading properties" /> : loadError ? <LoadError message={loadError} onRetry={load} /> : properties.length === 0 ? (
        <div className="card">
          <EmptyState icon={BuildingOfficeIcon} title={filtered ? 'No properties match' : 'No properties yet'}>
            {filtered ? 'Try a different search or type.' : ui.canManageProperties ? 'Add your first property to start tracking units and leases.' : 'A manager can add the first property.'}
          </EmptyState>
        </div>
      ) : (
        <ul className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {properties.map((property) => (
            <li key={property.id}>
              <Link to={`/properties/${property.id}`} className="card block h-full hover:shadow-md focus:outline-none focus:ring-2 focus:ring-blue-500 transition-shadow">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="text-lg font-semibold text-gray-900">{property.name}</h2>
                  <Badge tone={PROPERTY_TONES[property.type]}>{PROPERTY_TYPE_LABELS[property.type]}</Badge>
                </div>
                <p className="mt-1 text-sm text-gray-600 min-h-[1.25rem]">{formatAddress(property)}</p>

                <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
                  <div>
                    <dt className="text-gray-500">Units</dt>
                    <dd className="font-semibold text-gray-900">{property.stats.unitCount}</dd>
                  </div>
                  <div>
                    <dt className="text-gray-500">Vacant</dt>
                    <dd className="font-semibold text-gray-900">{property.stats.vacantCount}</dd>
                  </div>
                  <div>
                    <dt className="text-gray-500">Rent / month</dt>
                    <dd className="font-semibold text-gray-900">{formatMoney(property.stats.monthlyRent)}</dd>
                  </div>
                </dl>

                <div className="mt-4">
                  <p className="text-xs text-gray-500 mb-1">Occupancy</p>
                  <OccupancyBar rate={property.stats.occupancyRate} />
                </div>

                {property.stats.openMaintenanceCount > 0 && (
                  <p className="mt-4 flex items-center text-sm text-orange-700">
                    <WrenchScrewdriverIcon className="h-4 w-4 mr-1.5" aria-hidden="true" />
                    {property.stats.openMaintenanceCount} open maintenance request{property.stats.openMaintenanceCount === 1 ? '' : 's'}
                  </p>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}

      <PropertyFormModal isOpen={showForm} onClose={() => setShowForm(false)} onSaved={() => { setShowForm(false); load(); }} />
    </div>
  );
};

export default Properties;
