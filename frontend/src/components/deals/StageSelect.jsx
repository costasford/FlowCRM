import React from 'react';
import { getStageColor } from '../../utils/accessibleColors';
import { DEAL_STAGES, DEAL_STAGE_LABELS } from '../../utils/format';

/**
 * A deal's stage: a dropdown for people who may change it, plain text for
 * everyone else. `savingStage` is the stage being saved, if any; it is shown
 * until the save finishes, and then `deal.stage` counts again. The dropdown is
 * not disabled meanwhile, because that would take the keyboard focus away.
 */
const StageSelect = ({ deal, canEdit, savingStage = null, disabled, onChange }) => {
  const stage = savingStage || deal.stage;
  const look = `text-xs font-semibold rounded-full px-2 py-1 ${getStageColor(stage)}`;

  if (!canEdit) return <span className={`inline-block ${look}`}>{DEAL_STAGE_LABELS[stage]}</span>;
  return (
    <select
      aria-label={`Stage of ${deal.title}`} aria-busy={savingStage !== null} disabled={disabled}
      className={`${look} border-0 focus:ring-2 focus:ring-blue-500 disabled:opacity-50`}
      value={stage} onChange={(event) => onChange(event.target.value)}
    >
      {DEAL_STAGES.map((option) => <option key={option.id} value={option.id}>{option.title}</option>)}
    </select>
  );
};

export default StageSelect;
