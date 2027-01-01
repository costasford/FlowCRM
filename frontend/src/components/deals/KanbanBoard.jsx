import React, { useState, useEffect, useCallback } from 'react';
import {
  DndContext,
  DragOverlay,
  closestCenter,
  pointerWithin,
  rectIntersection,
  getFirstCollision,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { restrictToWindowEdges } from '@dnd-kit/modifiers';

import KanbanColumn from './KanbanColumn';
import { DealCardView } from './DealCard';
import { dealsAPI } from '../../utils/api';
import AsyncErrorBoundary from '../common/AsyncErrorBoundary';
import SectionErrorBoundary from '../common/SectionErrorBoundary';

// The leasing pipeline, left to right.
const DEAL_STAGES = [
  { id: 'inquiry', title: 'Inquiry', color: 'bg-gray-100', headerColor: 'bg-gray-500' },
  { id: 'showing', title: 'Showing', color: 'bg-blue-100', headerColor: 'bg-blue-500' },
  { id: 'application', title: 'Application', color: 'bg-yellow-100', headerColor: 'bg-yellow-500' },
  { id: 'approval', title: 'Approval', color: 'bg-orange-100', headerColor: 'bg-orange-500' },
  { id: 'leased', title: 'Leased', color: 'bg-green-100', headerColor: 'bg-green-500' },
  { id: 'lost', title: 'Lost', color: 'bg-red-100', headerColor: 'bg-red-500' },
];

const KanbanBoard = ({ onStageChange }) => {
  const [deals, setDeals] = useState({});
  const [activeId, setActiveId] = useState(null);
  const [originalContainer, setOriginalContainer] = useState(null);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({});

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  useEffect(() => {
    fetchPipelineData();
  }, []);

  // Decides which column or card a dragged card is over. The column under the
  // pointer wins (so a card lands where it is released); inside that column,
  // the nearest card decides the position. Falls back to overlap when the
  // pointer is outside every column, which keeps keyboard dragging working.
  const collisionDetection = useCallback((args) => {
    const underPointer = pointerWithin(args);
    const collisions = underPointer.length > 0 ? underPointer : rectIntersection(args);
    let overId = getFirstCollision(collisions, 'id');
    if (overId == null) return [];

    if (overId in deals) {
      const cardIds = deals[overId].map((deal) => deal.id);
      if (cardIds.length > 0) {
        const nearestCard = closestCenter({
          ...args,
          droppableContainers: args.droppableContainers.filter((container) => cardIds.includes(container.id)),
        })[0];
        overId = nearestCard?.id ?? overId;
      }
    }
    return [{ id: overId }];
  }, [deals]);

  // `silent` refreshes the numbers without swapping the board for a spinner.
  const fetchPipelineData = async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      const response = await dealsAPI.getPipeline();
      setDeals(response.pipeline);
      setStats(response.stats);
    } catch (error) {
      console.error('Failed to fetch pipeline data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDragStart = (event) => {
    const activeId = event.active.id;
    setActiveId(activeId);
    // Store the original container to track stage changes
    setOriginalContainer(findContainer(activeId));
  };

  const handleDragOver = (event) => {
    const { active, over } = event;
    
    if (!over) return;

    const activeId = active.id;
    const overId = over.id;

    // Find the containers
    const activeContainer = findContainer(activeId);
    const overContainer = findContainer(overId) || overId;

    if (!activeContainer || !overContainer || activeContainer === overContainer) {
      return;
    }

    setDeals((prev) => {
      const activeItems = prev[activeContainer];
      const overItems = prev[overContainer];

      // Find the indexes for the items
      const activeIndex = activeItems.findIndex((item) => item.id === activeId);
      const overIndex = overItems.findIndex((item) => item.id === overId);

      let newIndex;
      if (overId in prev) {
        // We're at the root droppable of a container
        newIndex = overItems.length + 1;
      } else {
        const isBelowOverItem = over && overIndex < overItems.length - 1;
        const modifier = isBelowOverItem ? 1 : 0;
        newIndex = overIndex >= 0 ? overIndex + modifier : overItems.length + 1;
      }

      return {
        ...prev,
        [activeContainer]: prev[activeContainer].filter(
          (item) => item.id !== activeId
        ),
        [overContainer]: [
          ...prev[overContainer].slice(0, newIndex),
          { ...prev[activeContainer][activeIndex], stage: overContainer },
          ...prev[overContainer].slice(newIndex, prev[overContainer].length),
        ],
      };
    });
  };

  const handleDragEnd = async (event) => {
    const { active, over } = event;
    
    if (!over) {
      setActiveId(null);
      setOriginalContainer(null);
      return;
    }

    const activeId = active.id;
    const overId = over.id;

    const activeContainer = findContainer(activeId);
    const overContainer = findContainer(overId) || overId;

    if (!activeContainer || !overContainer) {
      setActiveId(null);
      setOriginalContainer(null);
      return;
    }

    const activeIndex = deals[activeContainer].findIndex(
      (item) => item.id === activeId
    );
    const overIndex = deals[overContainer].findIndex((item) => item.id === overId);

    // Handle reordering within the same container
    if (activeContainer === overContainer) {
      const newIndex = overIndex >= 0 ? overIndex : deals[overContainer].length;
      
      setDeals((prev) => ({
        ...prev,
        [overContainer]: arrayMove(prev[overContainer], activeIndex, newIndex),
      }));
    }

    // Update the deal stage in the backend if moved to different container
    if (originalContainer && originalContainer !== overContainer) {
      try {
        const moved = deals[overContainer].find((item) => item.id === activeId);
        await dealsAPI.updateStage(activeId, overContainer);
        if (moved && onStageChange) onStageChange(moved, overContainer);
        // Totals and the win rate depend on which stage each deal is in.
        await fetchPipelineData({ silent: true });
      } catch (error) {
        console.error('Failed to update deal stage:', error);
        // Revert the change on error
        await fetchPipelineData();
      }
    }

    setActiveId(null);
    setOriginalContainer(null);
  };

  const findContainer = (id) => {
    if (id in deals) {
      return id;
    }

    return Object.keys(deals).find((key) =>
      deals[key].some((item) => item.id === id)
    );
  };

  const formatCurrency = (amount) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
    }).format(amount);
  };

  const getActiveItem = () => {
    if (!activeId) return null;
    
    for (const stage of DEAL_STAGES) {
      const deal = deals[stage.id]?.find(item => item.id === activeId);
      if (deal) return deal;
    }
    return null;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Pipeline Stats */}
      <SectionErrorBoundary section="Pipeline Statistics" size="normal">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="bg-white rounded-lg shadow p-4">
            <p className="text-sm font-medium text-gray-600">Open Deals</p>
            <p className="text-2xl font-bold text-gray-900">{stats.totalDeals || 0}</p>
          </div>
          <div className="bg-white rounded-lg shadow p-4">
            <p className="text-sm font-medium text-gray-600">Open Value</p>
            <p className="text-2xl font-bold text-gray-900">
              {formatCurrency(stats.totalValue || 0)}
            </p>
          </div>
          <div className="bg-white rounded-lg shadow p-4">
            <p className="text-sm font-medium text-gray-600">Avg Deal Size</p>
            <p className="text-2xl font-bold text-gray-900">
              {formatCurrency(stats.avgDealSize || 0)}
            </p>
          </div>
          <div className="bg-white rounded-lg shadow p-4">
            <p className="text-sm font-medium text-gray-600">Win Rate</p>
            <p className="text-2xl font-bold text-gray-900">
              {stats.winRate == null ? '—' : `${stats.winRate}%`}
            </p>
          </div>
        </div>
      </SectionErrorBoundary>

      {/* Kanban Board */}
      <AsyncErrorBoundary operation="loading deals pipeline" size="large">
        <DndContext
        sensors={sensors}
        collisionDetection={collisionDetection}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
        modifiers={[restrictToWindowEdges]}
      >
        <div className="flex space-x-4 overflow-x-auto pb-4">
          {DEAL_STAGES.map((stage) => (
            <KanbanColumn
                key={stage.id}
                id={stage.id}
                title={stage.title}
                color={stage.color}
                headerColor={stage.headerColor}
                deals={deals[stage.id] || []}
                count={deals[stage.id]?.length || 0}
                totalValue={
                  deals[stage.id]?.reduce((sum, deal) => 
                    sum + (parseFloat(deal.value) || 0), 0
                  ) || 0
                }
              />
          ))}
        </div>

        <DragOverlay>
          {activeId ? <DealCardView deal={getActiveItem()} isDragging /> : null}
        </DragOverlay>
      </DndContext>
      </AsyncErrorBoundary>
    </div>
  );
};

export default KanbanBoard;