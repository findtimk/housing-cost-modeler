import { useState } from 'react';
import { AdjustmentsHorizontalIcon, ArrowUturnLeftIcon, ArrowUturnRightIcon, CheckIcon } from '@heroicons/react/24/outline';
import { useWorkspace } from '../hooks/useWorkspace.ts';
import { applyWorkspaceInputs, createWorkspace, floorScope } from '../engine/workspace.ts';
import { computeFlexibility } from '../engine/flexibility.ts';
import { getActiveExpenseScenario } from '../engine/expenseBuilder.ts';
import { computeChildTotal } from '../engine/familyCosts.ts';
import { normalizeFamilyInputs } from '../engine/familyPlanning.ts';
import type { ScenarioInputs } from '../engine/types.ts';
import { ExpenseBuilderModal } from './ExpenseBuilderModal.tsx';
import { BudgetSettings } from './BudgetSettings.tsx';
import { HomeAndJob, Lifestyle } from './Controls.tsx';
import { MobileResult, Results } from './Results.tsx';
import { PlanDetails } from './PlanDetails.tsx';

export function App() {
  const editor = useWorkspace();
  const { workspace, undo, redo, saved, edit } = editor;
  const { inputs, earner, salary, floorsByScenario, cushion, example } = workspace;
  const builder = inputs.expense_builder;
  const scenario = builder?.mode === 'categories' ? getActiveExpenseScenario(builder) : undefined;
  const emptyChild = scenario?.children?.some(child => child.included && computeChildTotal(child) === 0);
  const [dialog, setDialog] = useState<'settings' | 'expenses' | null>(null);
  const plan = { earner, salary, floors: floorsByScenario[floorScope(inputs)] ?? {} };
  const result = computeFlexibility(inputs, cushion, plan);

  function saveInputs(next: ScenarioInputs) {
    const updated = applyWorkspaceInputs(workspace, normalizeFamilyInputs(next));
    if (updated !== workspace) edit(updated);
    setDialog(null);
  }
  function choosePlan(id: string) {
    if (builder && scenario?.id !== id) {
      edit({ inputs: normalizeFamilyInputs({ ...inputs, expense_builder: { ...builder, active_scenario_id: id } }) });
    }
  }
  const settings = () => setDialog('settings');
  const close = () => setDialog(null);

  return <>
    <header className="topbar">
      <div className="wrap bar-content">
        <div className="brand"><img width="36" height="36" src="/home.svg" alt="" /><h1>Home Affordability</h1></div>
        <div className="tools">
          {saved && <span className="saved"><CheckIcon />Saved on this device</span>}
          <button className="icon-button" aria-label="Undo last change" title="Undo" disabled={!undo} onClick={undo}><ArrowUturnLeftIcon /></button>
          <button className="icon-button" aria-label="Redo change" title="Redo" disabled={!redo} onClick={redo}><ArrowUturnRightIcon /></button>
          <button className="button small" aria-label="Budget settings" onClick={settings}><AdjustmentsHorizontalIcon /><span>Budget settings</span></button>
        </div>
      </div>
    </header>
    <main className="wrap workspace">
      <div className="line workspace-heading">
        <div><h2>Your home budget</h2>{example && <span className="example">Example inputs</span>}</div>
        {builder && scenario && (builder.scenarios.length > 2
          ? <label className="saved-plan-select">Living cost plan
            <select value={scenario.id} onChange={event => choosePlan(event.target.value)}>
              {builder.scenarios.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </label>
          : <div className="segmented" role="group" aria-label="Living cost plan">
            {builder.scenarios.map(s =>
              <button key={s.id} aria-pressed={scenario.id === s.id} onClick={() => choosePlan(s.id)}>{s.label}</button>)}
          </div>)}
      </div>
      {!saved && <p role="alert" className="notice">Browser storage is unavailable. Changes will last only in this tab.</p>}
      {emptyChild && <p className="notice">A child has no costs entered. Review family expenses before relying on this limit.</p>}
      <div className="planning">
        <HomeAndJob editor={editor} result={result} open={settings} />
        <Results result={result} plan={plan} cushion={cushion} />
        <Lifestyle editor={editor} result={result} open={() => setDialog('expenses')} />
      </div>
      <PlanDetails inputs={inputs} plan={plan} result={result} cushion={cushion} />
      <footer className="model-notes">Monthly planning estimate · Price limits round down to $1,000. Pay thresholds use $1,000 steps and your exact pay. Available cash and lender approval are separate.</footer>
      <MobileResult result={result} />
    </main>
    {dialog === 'settings' && <BudgetSettings inputs={inputs} onSave={saveInputs} onClose={close}
      onReset={() => { edit(createWorkspace()); close(); }} />}
    {dialog === 'expenses' && <ExpenseBuilderModal initial={inputs} cushion={cushion} onSave={saveInputs} onClose={close} />}
  </>;
}
