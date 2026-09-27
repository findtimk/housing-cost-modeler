import { ArrowRightIcon } from '@heroicons/react/24/outline';
import { useAppContext } from '../../context/useAppContext.ts';

export function InputReviewCue({ compact = false }: { compact?: boolean }) {
  const { inputReviewStatus, focusInputs } = useAppContext();
  if (inputReviewStatus === 'reviewed') return null;
  return <div className={`example-cue ${compact ? 'compact-cue' : ''}`}>
    <span>{inputReviewStatus === 'example' ? compact ? 'Example inputs' : 'Using example numbers until you review your inputs.' : compact ? 'Saved inputs · review needed' : 'Your saved numbers are loaded. Check they still fit your life.'}</span>
    <button className="text-button" onClick={() => focusInputs('Household income')}>{inputReviewStatus === 'example' ? 'Enter yours' : 'Review inputs'}<ArrowRightIcon /></button>
  </div>;
}
