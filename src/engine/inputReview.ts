export type InputReviewStatus = 'example' | 'saved' | 'reviewed';

export function resolveInputReviewStatus(savedStatus: unknown, savedInputs: unknown): InputReviewStatus {
  if (!savedInputs || typeof savedInputs !== 'object' || Array.isArray(savedInputs)) return 'example';
  const inputs = savedInputs as Record<string, unknown>;
  const hasSavedInput = [inputs.earner1_wages_annual, inputs.home_price].some(
    value => typeof value === 'number' && Number.isFinite(value) && value >= 0,
  );
  if (!hasSavedInput) return 'example';
  if (savedStatus === 'example' || savedStatus === 'saved' || savedStatus === 'reviewed') return savedStatus;
  return 'saved';
}
