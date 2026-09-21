import { useState } from 'react';
import { PlusIcon, MinusIcon, TrashIcon, XMarkIcon, ChevronDownIcon, UserGroupIcon } from '@heroicons/react/24/outline';
import { Dialog } from './shared/Dialog.tsx';
import { FormattedNumberInput } from './shared/FormattedNumberInput.tsx';
import { fmtCurrency } from './shared/formatters.ts';
import { useAppContext } from '../context/useAppContext.ts';
import type { ChildCare, ChildStage, ExpenseLineItem, ExpenseScenario, FamilyChild } from '../engine/types.ts';
import { computeExpenseBucketTotal, computeExpenseScenarioTotal, getActiveExpenseScenario } from '../engine/expenseBuilder.ts';
import { CHILD_CARE, CHILD_COST_LABELS, CHILD_STAGES, computeChildTotal } from '../engine/familyCosts.ts';
import { activePlanLabel, setChildCount, startFamilyPlans, unreviewedChildren, updateFamilyChild } from '../engine/familyPlanning.ts';
import { computeBudget } from '../engine/planningEngine.ts';

function CostItems({ items, onChange, scope, noRegularCare = false }: {
  items: ExpenseLineItem[]; onChange: (items: ExpenseLineItem[]) => void; scope: string; noRegularCare?: boolean;
}) {
  const patch = (id: string, next: Partial<ExpenseLineItem>) => onChange(items.map(item => item.id === id ? { ...item, ...next } : item));
  return <div className="cost-items">
    {items.map(item => {
      const careOff = noRegularCare && item.id === 'daycare';
      const label = scope.startsWith('Child ') ? CHILD_COST_LABELS[item.id] ?? item.label : item.label;
      return <div className={`cost-item ${!item.enabled || careOff ? 'cost-excluded' : ''}`} key={item.id}>
        <label className="cost-name"><input type="checkbox" checked={item.enabled && !careOff} disabled={careOff} onChange={e => patch(item.id, { enabled: e.target.checked })} aria-label={`Include ${scope}: ${label}`} />
          {!item.is_custom && <span>{label}</span>}</label>
        {item.is_custom && <input className="custom-cost-name" value={item.label} aria-label={`${scope} custom expense name`} onChange={e => patch(item.id, { label: e.target.value })} />}
        <div className="cost-amount">{careOff ? <span className="field-help">$0 · no regular care</span> : <FormattedNumberInput aria-label={`${scope}: ${label} monthly amount`} value={item.amount_monthly} onChange={amount_monthly => patch(item.id, { amount_monthly })} prefix="$" />}
          {item.is_custom && <button className="icon-button" aria-label={`Delete ${scope}: ${item.label}`} onClick={() => onChange(items.filter(row => row.id !== item.id))}><TrashIcon /></button>}</div>
      </div>;
    })}
    <button className="text-button" onClick={() => onChange([...items, { id: crypto.randomUUID(), label: 'Other expense', amount_monthly: 0, enabled: true, is_default: false, is_custom: true }])}><PlusIcon />Add an expense</button>
  </div>;
}

function FamilyEditor() {
  const { inputs, setInputs, gridConfig, purchasePlan, setExpenseBuilderOpen } = useAppContext();
  const builder = inputs.expense_builder!;
  const [planId, setPlanId] = useState(builder.active_scenario_id);
  const [pane, setPane] = useState<'children' | 'shared'>('children');
  const [expandedChild, setExpandedChild] = useState<string | null>(null);
  const [bucketId, setBucketId] = useState('food');
  const [confirmCopy, setConfirmCopy] = useState(false);
  const [copyChildId, setCopyChildId] = useState<string | null>(null);
  const scenario = builder.scenarios.find(s => s.id === planId) ?? getActiveExpenseScenario(builder)!;
  const children = (scenario.children ?? []).filter(child => child.included);
  const childTotal = children.reduce((sum, child) => sum + computeChildTotal(child), 0);
  const total = computeExpenseScenarioTotal(scenario);
  const b = computeBudget({ ...inputs, living_expenses_monthly: total }, gridConfig.surplus_threshold, purchasePlan);
  const active = builder.mode === 'categories' && builder.active_scenario_id === scenario.id;
  const pending = unreviewedChildren(scenario);
  const bucket = scenario.buckets.find(b => b.id === bucketId) ?? scenario.buckets[0];
  const savedPlans = builder.scenarios.filter(s => s.id !== 'current' && s.id !== 'with_child');
  const today = builder.scenarios.find(s => s.id === 'current');
  const save = (next: ExpenseScenario) => setInputs({ ...inputs, expense_builder: { ...builder, source: 'user_edited', scenarios: builder.scenarios.map(s => s.id === scenario.id ? next : s) } });
  const patchChild = (child: FamilyChild, patch: Partial<FamilyChild>) => save(updateFamilyChild(scenario, child.id, patch));
  const changeCount = (count: number) => {
    const next = setChildCount(scenario, count, () => crypto.randomUUID());
    if (count > children.length) setExpandedChild(next.children?.filter(c => c.included).at(-1)?.id ?? null);
    save(next);
  };
  const choose = (id: string) => { setPlanId(id); setExpandedChild(null); setConfirmCopy(false); setCopyChildId(null); };
  const close = () => setExpenseBuilderOpen(false);
  return <Dialog label="Family & lifestyle" className="family-dialog" onClose={close}>
    <div className="family-surface">
      <header className="family-heading"><div><h2>Family & lifestyle</h2><p>Compare everyday living costs today and in the future.</p></div><button className="icon-button" aria-label="Close family planner" onClick={close}><XMarkIcon /></button></header>
      {builder.mode === 'manual' ? <div className="family-body manual-start">
        <h3>Start with your current monthly total</h3><strong>{fmtCurrency(inputs.living_expenses_monthly)}<small> / month</small></strong>
        <p>We’ll copy this amount into Today and Future family, so your budget stays the same. You can then separate shared living costs from costs for each child.</p>
        <p className="field-help">Existing category drafts will stay available under Saved snapshots.</p>
        <button className="button primary" onClick={() => { setInputs(startFamilyPlans(inputs)); choose('current'); }}>Create Today & Future family</button>
      </div> : <>
        <div className="family-plan-nav"><div className="segmented" aria-label="Living-cost snapshot to edit">{builder.scenarios.filter(s => s.id === 'current' || s.id === 'with_child').map(s => <button key={s.id} aria-pressed={scenario.id === s.id} onClick={() => choose(s.id)}>{s.label}</button>)}</div>
          {savedPlans.length > 0 && <label className="saved-plan-select">Saved snapshots<select aria-label="Open a saved living-cost snapshot" value={savedPlans.some(s => s.id === planId) ? planId : ''} onChange={e => { if (e.target.value) choose(e.target.value); }}><option value="">Choose…</option>{savedPlans.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>}
          <span className="field-help">Living costs in use: <strong>{activePlanLabel(inputs)}</strong></span>
        </div>
        <div className="family-body" key={scenario.id}>
          <div className="family-total-strip"><div><span>{scenario.label} · living costs / mo</span><strong data-testid="family-editor-total">{fmtCurrency(total)}</strong><small>{fmtCurrency(total - childTotal)} shared + {fmtCurrency(childTotal)} for children</small></div><div><span>Left at a {fmtCurrency(inputs.home_price)} home / mo</span><strong className={b.monthlyFits ? 'fits' : 'short'}>{fmtCurrency(b.result.surplus_monthly)}</strong><small>{pending ? 'Draft · child costs need review' : b.monthlyFits ? `${fmtCurrency(b.monthlyGap)} above your cushion` : `${fmtCurrency(-b.monthlyGap)} below your cushion`}</small></div></div>
          <div className="family-pane-tabs" aria-label="Expense group"><button aria-pressed={pane === 'children'} onClick={() => setPane('children')}>Children & care <span>{children.length}</span></button><button aria-pressed={pane === 'shared'} onClick={() => setPane('shared')}>Shared living costs</button></div>
          {pane === 'children' ? <>
            <div className="child-count-row"><div><h3>{scenario.id === 'current' ? 'Children today' : scenario.id === 'with_child' ? 'Children in your future family' : `Children in ${scenario.label.toLowerCase()}`}</h3><p>Choose a stage and enter costs for each child.</p></div><div className="child-stepper"><button aria-label="One fewer child" disabled={children.length === 0} onClick={() => changeCount(children.length - 1)}><MinusIcon /></button><output aria-label="Number of children">{children.length}</output><button aria-label="One more child" disabled={children.length >= 20} onClick={() => changeCount(children.length + 1)}><PlusIcon /></button></div></div>
            {children.length === 0 && <div className="family-empty"><UserGroupIcon /><h3>No children included in this snapshot</h3><p>Your shared lifestyle budget still applies. Add a child to explore care and everyday costs.</p><button className="button" onClick={() => changeCount(1)}><PlusIcon />Add a child</button></div>}
            <div className="child-list">{children.map((child, index) => {
              const expanded = expandedChild === child.id || (expandedChild === null && index === 0);
              return <section key={child.id} className="child-card">
                <button className="child-summary" aria-expanded={expanded} aria-controls={`child-${child.id}`} onClick={() => setExpandedChild(expanded ? '' : child.id)}><span className="child-avatar">{index + 1}</span><span><strong>{child.label}</strong><small>{CHILD_STAGES[child.stage]} · {child.reviewed ? CHILD_CARE[child.care] : 'Costs to review'}</small></span><span className="child-summary-total">{fmtCurrency(computeChildTotal(child))}<small>/ month</small></span><ChevronDownIcon /></button>
                {expanded && <div className="child-details" id={`child-${child.id}`}>
                  <div className="family-field-grid"><label className="field-label"><span>Life stage</span><select aria-label={`${child.label} life stage`} value={child.stage} onChange={e => patchChild(child, { stage: e.target.value as ChildStage, reviewed: false })}>{Object.entries(CHILD_STAGES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label><label className="field-label"><span>Care arrangement</span><select aria-label={`${child.label} care arrangement`} value={child.care} onChange={e => patchChild(child, { care: e.target.value as ChildCare, reviewed: false })}>{Object.entries(CHILD_CARE).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label></div>
                  <p className="field-help stage-help">Stages describe this snapshot; amounts stay as entered. No regular paid care excludes the regular childcare line and keeps its saved amount.</p>
                  {index > 0 && (copyChildId === child.id ? <div className="notice"><p>Replace {child.label.toLowerCase()}’s costs and care arrangement with {children[0].label.toLowerCase()}’s? Review them for this child’s stage.</p><div className="button-row"><button className="button small" onClick={() => { patchChild(child, { items: structuredClone(children[0].items), care: children[0].care, reviewed: false }); setCopyChildId(null); }}>Copy costs</button><button className="text-button" onClick={() => setCopyChildId(null)}>Cancel</button></div></div> : <button className="text-button copy-child" onClick={() => setCopyChildId(child.id)}>Use {children[0].label.toLowerCase()}’s costs as a starting point</button>)}
                  <CostItems scope={child.label} items={child.items} noRegularCare={child.care === 'no_regular_care'} onChange={items => patchChild(child, { items })} />
                  <p className="field-help">Use additional costs beyond your shared budget. Include education savings here only if it isn’t already in After-tax savings.</p>
                  <label className="check-label child-reviewed"><input type="checkbox" checked={child.reviewed} onChange={e => patchChild(child, { reviewed: e.target.checked })} />I’ve reviewed {child.label.toLowerCase()}’s recurring costs for this stage.</label>
                </div>}
              </section>;
            })}</div>
            {children.length > 0 && <button className="text-button" disabled={children.length >= 20} onClick={() => changeCount(children.length + 1)}><PlusIcon />Add another child</button>}
            <p className="footnote">Reducing the count keeps removed children’s amounts saved. Adding them back restores those amounts. Tax credits and future cost inflation are not modeled.</p>
          </> : <div className="shared-editor">
            <div className="section-heading"><div><h3>One household, one shared budget</h3><p>Travel, groceries, transport, and everyday spending. These costs do not multiply with child count.</p></div></div>
            {scenario.shared_monthly !== undefined ? <><label className="field-label"><span>Shared living costs / month</span><FormattedNumberInput aria-label="Shared living costs monthly amount" prefix="$" value={scenario.shared_monthly} onChange={shared_monthly => save({ ...scenario, shared_monthly })} /></label><p className="notice">Your previous manual total is included here. Subtract any child costs from this amount before entering the same costs under Children & care.</p></> : <>
              <label className="field-label"><span>Category</span><select value={bucket?.id ?? ''} onChange={e => setBucketId(e.target.value)}>{scenario.buckets.map(b => <option key={b.id} value={b.id}>{b.label} · {fmtCurrency(computeExpenseBucketTotal(b))}/mo</option>)}</select></label>
              {bucket ? <CostItems key={bucket.id} scope={bucket.label} items={bucket.items} onChange={items => save({ ...scenario, buckets: scenario.buckets.map(b => b.id === bucket.id ? { ...b, items } : b) })} /> : <button className="button" onClick={() => save({ ...scenario, buckets: [{ id: 'shared', label: 'Shared expenses', expanded: true, items: [] }] })}>Add shared expenses</button>}
            </>}
            {scenario.id === 'with_child' && today && <div className="copy-shared">{confirmCopy ? <div className="notice"><p>Replace {scenario.label}’s shared expenses with {today.label}’s? Child costs stay as entered.</p><div className="button-row"><button className="button small" onClick={() => { save({ ...scenario, buckets: structuredClone(today.buckets), shared_monthly: today.shared_monthly }); setConfirmCopy(false); }}>Replace shared costs</button><button className="text-button" onClick={() => setConfirmCopy(false)}>Cancel</button></div></div> : <button className="text-button" onClick={() => setConfirmCopy(true)}>Copy shared costs from {today.label}</button>}</div>}
            <p className="footnote">These snapshots keep separate living costs. Income, savings, cushion, and home costs use the same budget inputs.</p>
          </div>}
        </div>
        <footer className="family-footer"><p><strong>{pending ? `${pending} ${pending === 1 ? 'child needs' : 'children need'} a cost review` : 'Edits saved on this device'}</strong><span>{active ? `${scenario.label} living costs are used throughout the app.` : `You’re editing ${scenario.label}. Living costs in use: ${activePlanLabel(inputs)}.`}</span></p><button className="button primary" onClick={() => { if (!active) setInputs({ ...inputs, expense_builder: { ...builder, mode: 'categories', active_scenario_id: scenario.id } }); close(); }}>{active ? 'Done' : `Use ${scenario.label} costs`}</button></footer>
      </>}
    </div>
  </Dialog>;
}
export function ExpenseBuilderModal() {
  const { expenseBuilderOpen } = useAppContext();
  return expenseBuilderOpen ? <FamilyEditor /> : null;
}
