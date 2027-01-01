import React, { useState, useEffect, useCallback, useRef } from 'react';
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
import { errorMessage } from '../../utils/format';
import { Spinner, LoadError } from '../common/Loading';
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

const KanbanBoard = ({ onStageChange, canEdit = true }) => {
  const [deals, setDeals] = useState({});
  const [activeId, setActiveId] = useState(null);
  const [originalContainer, setOriginalContainer] = useState(null);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({});
  const [loadError, setLoadError] = useState('');
  const [moveError, setMoveError] = useState('');
  const beforeDrag = useRef(null); // the board as it was, to go back to if a drag is abandoned

  // Fresh data must not replace the board while a card is held or a move is being
  // saved: it would put that card back where it was. It is fetched afterwards.
  const holding = useRef(false);
  const saving = useRef(0);
  const refreshDue = useRef(null); // { silent } once a refresh is waiting
  const latestFetch = useRef(0);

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
    latestFetch.current += 1;
    const ticket = latestFetch.current;
    try {
      if (!silent) setLoading(true);
      const response = await dealsAPI.getPipeline();
      if (ticket !== latestFetch.current) return;
      if (holding.current || saving.current > 0) {
        refreshDue.current = { silent };
        return;
      }
      setDeals(response.pipeline);
      setStats(response.stats);
      setLoadError('');
    } catch (error) {
      // After a saved move the cards are already right; only the totals are old.
      if (!silent) setLoadError(errorMessage(error, 'The pipeline could not be loaded.'));
    } finally {
      setLoading(false);
    }
  };

  // Refreshes now, or once nothing is held or being saved. Silent only if every
  // refresh that was waiting is: after a failed move the board itself is wrong.
  const refresh = async (silent) => {
    const due = { silent: silent && (refreshDue.current?.silent ?? true) };
    refreshDue.current = due;
    if (holding.current || saving.current > 0) return;
    refreshDue.current = null;
    await fetchPipelineData(due);
  };

  const release = () => {
    holding.current = false;
    setActiveId(null);
    setOriginalContainer(null);
  };

  const handleDragStart = (event) => {
    holding.current = true;
    const activeId = event.active.id;
    setActiveId(activeId);
    beforeDrag.current = deals;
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

  // Escape, or letting go outside every column: nothing is saved, so the card goes back.
  const handleDragCancel = () => {
    if (beforeDrag.current) setDeals(beforeDrag.current);
    release();
    if (refreshDue.current) refresh(true);
  };

  const handleDragEnd = async (event) => {
    const { active, over } = event;
    
    if (!over) {
      handleDragCancel();
      return;
    }

    // The drag is over now, not when the save answers: by then the person may
    // already be holding another card.
    release();

    const activeId = active.id;
    const overId = over.id;

    const activeContainer = findContainer(activeId);
    const overContainer = findContainer(overId) || overId;

    if (!activeContainer || !overContainer) {
      if (refreshDue.current) refresh(true);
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
      const moved = deals[overContainer].find((item) => item.id === activeId);
      setMoveError('');
      saving.current += 1;
      let saved = true;
      try {
        await dealsAPI.updateStage(activeId, overContainer);
      } catch (error) {
        saved = false;
        setMoveError(`The stage of "${moved?.title}" was not changed. ${errorMessage(error)}`);
      }
      saving.current -= 1;
      if (saved && moved && onStageChange) onStageChange(moved, overContainer);
      // Totals and the win rate depend on which stage each deal is in. After a
      // failure this also puts the card back where the server has it.
      await refresh(saved);
    } else if (refreshDue.current) {
      refresh(true);
    }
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

  if (loading) return <Spinner label="Loading pipeline" />;

  const moveAlert = moveError && (
    <div role="alert" className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">{moveError}</div>
  );
  if (loadError) {
    return (
      <div className="space-y-6">
        {moveAlert}
        <LoadError message={loadError} onRetry={() => fetchPipelineData()} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {moveAlert}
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
        onDragCancel={handleDragCancel}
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
                canEdit={canEdit}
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