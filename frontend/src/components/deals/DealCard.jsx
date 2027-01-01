import React, { forwardRef, memo, useMemo } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  BuildingOfficeIcon,
  UserIcon,
  CurrencyDollarIcon,
  CalendarIcon,
  ExclamationCircleIcon,
} from '@heroicons/react/24/outline';
import { getPriorityColor } from '../../utils/accessibleColors';

// How a deal card looks, with no drag behaviour of its own. The board's drag
// overlay renders this directly: if it rendered the sortable card below, two
// elements would register under the same id and drops would land in the
// wrong place.
export const DealCardView = memo(forwardRef(({ deal, isDragging = false, style, ...dragProps }, ref) => {
  const formattedValue = useMemo(() => {
    if (!deal.value) return null;
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
    }).format(deal.value);
  }, [deal.value]);

  const formattedDate = useMemo(() => {
    if (!deal.closeDate) return null;
    return new Date(deal.closeDate).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
  }, [deal.closeDate]);

  const isOverdue = useMemo(() => {
    return deal.closeDate && new Date(deal.closeDate) < new Date() && deal.status === 'open';
  }, [deal.closeDate, deal.status]);

  return (
    <div
      ref={ref}
      style={style}
      {...dragProps}
      className={`
        bg-white rounded-lg shadow-sm border border-gray-200 p-4 cursor-grab active:cursor-grabbing
        hover:shadow-md transition-shadow duration-200
        ${isDragging ? 'rotate-2 shadow-lg' : ''}
        ${isOverdue ? 'border-l-4 border-l-red-500' : ''}
      `}
    >
      {/* Deal Title */}
      <div className="mb-3">
        <h4 className="font-medium text-gray-900 text-sm line-clamp-2">
          {deal.title}
        </h4>
        {deal.description && (
          <p className="text-xs text-gray-600 mt-1 line-clamp-2">
            {deal.description}
          </p>
        )}
      </div>

      {/* Deal Value */}
      {deal.value && (
        <div className="flex items-center mb-2">
          <CurrencyDollarIcon className="h-4 w-4 text-green-600 mr-1" />
          <span className="text-sm font-semibold text-green-600">
            {formattedValue}
          </span>
          {deal.probability && (
            <span className="text-xs text-gray-500 ml-2">
              ({deal.probability}%)
            </span>
          )}
        </div>
      )}

      {/* Who, and which property and unit */}
      <div className="space-y-1 mb-3">
        {deal.contact && (
          <div className="flex items-center text-xs text-gray-600">
            <UserIcon className="h-3 w-3 mr-1" />
            <span className="truncate">{deal.contact.name}</span>
          </div>
        )}
        {deal.property && (
          <div className="flex items-center text-xs text-gray-600">
            <BuildingOfficeIcon className="h-3 w-3 mr-1" />
            <span className="truncate">{deal.property.name}{deal.unit ? ` · ${deal.unit.label}` : ''}</span>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between pt-2 border-t border-gray-100">
        {/* Priority Badge */}
        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${getPriorityColor(deal.priority)}`}>
          {deal.priority}
        </span>

        {/* Close Date */}
        <div className="flex items-center text-xs text-gray-500">
          {isOverdue && (
            <ExclamationCircleIcon className="h-3 w-3 text-red-500 mr-1" />
          )}
          {deal.closeDate && (
            <>
              <CalendarIcon className="h-3 w-3 mr-1" />
              <span className={isOverdue ? 'text-red-500 font-medium' : ''}>
                {formattedDate}
              </span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}));

DealCardView.displayName = 'DealCardView';

// A card on the board: the view above plus dnd-kit's sortable behaviour.
const DealCard = memo(({ deal }) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: deal.id,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return <DealCardView ref={setNodeRef} deal={deal} style={style} {...attributes} {...listeners} />;
});

DealCard.displayName = 'DealCard';

export default DealCard;