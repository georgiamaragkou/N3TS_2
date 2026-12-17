import type { NetAttempt, PredictionChoice, SolidId } from '../types/solids';

export const MIN_STAGE_SCALE = 0.5;
export const MAX_STAGE_SCALE = 2.0;
export const SCALE_STEP = 0.25;
export const FOLD_COMPLETE_THRESHOLD = 0.98;

export function clampStageScale(scale: number): number {
  const rounded = Math.round(scale * 100) / 100;
  return Math.max(MIN_STAGE_SCALE, Math.min(MAX_STAGE_SCALE, rounded));
}

export function stepStageScale(current: number, direction: 'in' | 'out'): number {
  return clampStageScale(current + (direction === 'in' ? SCALE_STEP : -SCALE_STEP));
}

export function evaluatePredictionMatch(
  prediction: PredictionChoice,
  isValid: boolean
): boolean {
  return (prediction === 'valid' && isValid) || (prediction === 'invalid' && !isValid);
}

export function countTestedNetsForSolid(
  attempts: Record<string, NetAttempt>,
  netIds: string[]
): number {
  return netIds.reduce((count, id) => (attempts[id]?.completed ? count + 1 : count), 0);
}

export function getNextNetIndex(currentIndex: number, total: number): number {
  if (total <= 0) return 0;
  return (currentIndex + 1) % total;
}

export function getTotalTestedAcrossSolids(
  attempts: Record<string, NetAttempt>,
  solidsNetIds: Record<SolidId, string[]>
): number {
  return Object.values(solidsNetIds).reduce(
    (sum, ids) => sum + countTestedNetsForSolid(attempts, ids),
    0
  );
}
