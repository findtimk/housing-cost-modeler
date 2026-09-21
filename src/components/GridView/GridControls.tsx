import { useState } from 'react';
import { useAppContext } from '../../context/useAppContext.ts';
import { validateGridConfig } from '../../engine/planningEngine.ts';
import { FormattedNumberInput } from '../shared/FormattedNumberInput.tsx';
export function GridControls() {
  const { gridConfig, setGridConfig, toggleGridConfig } = useAppContext();
  const [draft, setDraft] = useState(gridConfig);
  const error = validateGridConfig(draft);
  return <form className="grid-settings-form" onSubmit={e => { e.preventDefault(); if (!error) { setGridConfig({ ...draft, surplus_threshold: gridConfig.surplus_threshold }); toggleGridConfig(); } }}>
    {(['income', 'price'] as const).map(axis => <fieldset key={axis}><legend>{axis === 'income' ? 'Annual household income' : 'Home price'}</legend>{(['min', 'max', 'step'] as const).map(part => {
      const key = `${axis}_${part}` as const;
      return <label className="field-label" key={key}><span>{part === 'min' ? 'From' : part === 'max' ? 'To' : 'Step'}</span><FormattedNumberInput aria-label={`${axis} ${part}`} value={draft[key]} onChange={v => setDraft({ ...draft, [key]: v })} prefix="$" /></label>;
    })}</fieldset>)}
    {error && <p className="notice" role="alert">{error}</p>}
    <p className="field-help">Your monthly cushion is set with Living costs & savings, so every view uses the same goal.</p>
    <button className="button primary full" disabled={!!error} type="submit">Apply range</button>
  </form>;
}
