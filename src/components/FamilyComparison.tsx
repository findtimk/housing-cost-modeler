import { ArrowRightIcon, ChevronDownIcon, UserGroupIcon } from '@heroicons/react/24/outline';
import { useAppContext } from '../context/useAppContext.ts';
import { activePlanLabel, compareFamilyPlans, unreviewedChildren } from '../engine/familyPlanning.ts';
import { getActiveExpenseScenario } from '../engine/expenseBuilder.ts';
import { fmtCurrency, fmtPriceCeiling } from './shared/formatters.ts';

export function PlanContext({ compact = false }: { compact?: boolean }) {
  const { inputs, setExpenseBuilderOpen } = useAppContext();
  const pending = inputs.expense_builder?.mode === 'categories' ? unreviewedChildren(getActiveExpenseScenario(inputs.expense_builder)) : 0;
  return <div className={compact ? 'living-context' : 'living-context-block'}>
    <div className={compact ? 'living-context-line' : 'plan-context'}>
      <span><UserGroupIcon /><span>Living costs: <strong>{activePlanLabel(inputs)}</strong>{!compact && ` · ${fmtCurrency(inputs.living_expenses_monthly)}/mo`}</span></span>
      <button className="text-button" aria-label="Edit living costs in Family & lifestyle" onClick={() => setExpenseBuilderOpen(true)}>Edit{!compact && ' living costs'}<ArrowRightIcon /></button>
    </div>
    {pending > 0 && <div className="notice">Draft: {pending} {pending === 1 ? 'child needs' : 'children need'} a cost review. Only entered amounts are included.</div>}
  </div>;
}

export function FamilyComparison() {
  const { inputs, setInputs, gridConfig, purchasePlan, setExpenseBuilderOpen } = useAppContext();
  const comparisons = compareFamilyPlans(inputs, gridConfig.surplus_threshold, purchasePlan);
  const [today, family] = comparisons;
  const delta = today && family ? family.total - today.total : 0;
  const pending = comparisons.some(p => p.pending > 0);
  return <details className="card family-comparison budget-disclosure">
    <summary><div><h2>How family changes affect your budget</h2><p>{comparisons.length === 2 ? `${today.scenario.label} and ${family.scenario.label} · ${activePlanLabel(inputs)} costs in use` : 'Compare living costs today with a future family.'}</p></div><ChevronDownIcon /></summary>
    <div className="disclosure-body">
      {comparisons.length === 2 ? <>
        <div className="section-heading family-comparison-heading"><p>At a <strong>{fmtCurrency(inputs.home_price)} home</strong>, with the same income, savings, and home costs.</p><button className="text-button" onClick={() => setExpenseBuilderOpen(true)}>Edit family & lifestyle<ArrowRightIcon /></button></div>
        <div className="family-comparison-grid">{comparisons.map(({ scenario, budget, total, count, pending }) => {
          const active = inputs.expense_builder?.active_scenario_id === scenario.id;
          return <button className={`family-option ${active ? 'is-active' : ''}`} aria-pressed={active} aria-label={`Use ${scenario.label} living costs`} key={scenario.id} onClick={() => setInputs({ ...inputs, expense_builder: { ...inputs.expense_builder!, active_scenario_id: scenario.id } })}>
            <div className="family-option-heading"><strong>{scenario.label}</strong><span>{active ? 'In use' : 'Use these costs'}</span></div>
            <p>{count} {count === 1 ? 'child' : 'children'} included · {fmtCurrency(total)}/mo living costs</p>
            <dl><div><dt>Home-price limit{pending ? ' · draft' : ''}</dt><dd>{fmtPriceCeiling(budget.ceiling)}</dd></div><div><dt>Left each month at this price</dt><dd>{fmtCurrency(budget.result.surplus_monthly)}</dd></div></dl>
            <span className={`fit-status ${pending || !budget.monthlyFits || budget.cashFits === false ? 'short' : 'fits'}`}>{pending ? 'Child costs need review' : !budget.monthlyFits ? `${fmtCurrency(-budget.monthlyGap)}/mo below cushion` : budget.cashFits === false ? 'Monthly cushion kept · upfront cash short' : 'Monthly cushion preserved'}</span>
          </button>;
        })}</div>
        <div className="family-impact"><p>{pending ? <><strong>Review child costs to finish the comparison.</strong> Draft limits use only entered amounts.</> : delta === 0 ? 'Both living-cost snapshots currently use the same monthly amount.' : <><strong>{family.scenario.label} uses {fmtCurrency(Math.abs(delta))}/mo {delta > 0 ? 'more' : 'less'} for living costs.</strong> That leaves the same amount {delta > 0 ? 'less' : 'more'} for housing or breathing room.</>}</p></div>
        <p className="footnote">Choosing living costs updates Your budget, Explore, and Breakdown.</p>
      </> : <div className="family-intro"><p>Start from your {fmtCurrency(inputs.living_expenses_monthly)}/mo estimate, then add shared costs, children, and care arrangements.</p><button className="button" onClick={() => setExpenseBuilderOpen(true)}>Set up family costs<ArrowRightIcon /></button></div>}
    </div>
  </details>;
}
