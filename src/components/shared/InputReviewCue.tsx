import { ArrowRightIcon } from '@heroicons/react/24/outline';
import { useAppContext } from '../../context/useAppContext.ts';

export function InputReviewCue() {
  const { inputReviewStatus, focusInputs } = useAppContext();
  if (inputReviewStatus === 'reviewed') return null;
  return <div className="example-cue">
    <span>{inputReviewStatus === 'example' ? 'Using example numbers until you review your inputs.' : 'Your saved numbers are loaded. Check they still fit your life.'}</span>
    <button className="text-button" onClick={() => focusInputs('Household income')}>{inputReviewStatus === 'example' ? 'Enter yours' : 'Review inputs'}<ArrowRightIcon /></button>
  </div>;
}
