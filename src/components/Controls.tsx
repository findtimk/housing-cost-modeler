import type { CSSProperties } from 'react';
import {
  ArrowRightIcon, ArrowUturnLeftIcon, BanknotesIcon, BriefcaseIcon, BuildingStorefrontIcon,
  ChevronDownIcon, CurrencyDollarIcon, GlobeAmericasIcon, HomeModernIcon, MinusIcon,
  PencilSquareIcon, PlusIcon, ShoppingBagIcon, WalletIcon,
} from '@heroicons/react/24/outline';
import { floorScope } from '../engine/workspace.ts';
import type { WorkspaceEditor } from '../hooks/useWorkspace.ts';
import type { FlexKey, FlexResult } from '../engine/flexibility.ts';
import { activePlanLabel } from '../engine/familyPlanning.ts';
import { FormattedNumberInput as NumberField } from './shared/FormattedNumberInput.tsx';
import { fmtCompactCurrency, fmtCurrency, fmtRate, fmtSignedCurrency } from './shared/formatters.ts';

type Props = { editor: WorkspaceEditor; result: FlexResult; open: () => void };

function Slider({ label, value, max, step, change, finish }: {
  label: string; value: number; max: number; step: number; change: (value: number) => void; finish: () => void;
}) {
  // Round drag movements, preserving the exact endpoints and manually typed amounts.
  return <input className="dial-range" type="range" min={0} max={max || 1} step="any" value={value}
    aria-label={label} aria-valuetext={fmtCurrency(value)} disabled={!max}
    style={{ '--fill': (max ? value / max * 100 : 0) + '%' } as CSSProperties}
    onPointerUp={finish} onPointerCancel={finish} onBlur={finish}
    onKeyDown={e => {
      if (!['ArrowDown', 'ArrowLeft', 'ArrowUp', 'ArrowRight', 'Home', 'End', 'PageDown', 'PageUp'].includes(e.key)) return;
      e.preventDefault();
      const delta = e.key.startsWith('Page') ? 10 * step : step;
      const backwards = ['ArrowLeft', 'ArrowDown', 'PageDown'].includes(e.key);
      const next = e.key === 'End' ? max : e.key === 'Home' ? 0 : value + (backwards ? -delta : delta);
      change(Math.max(0, Math.min(next, max)));
    }}
    onChange={e => {
      const v = e.target.valueAsNumber;
      const next = v === max ? max : Math.min(max, Math.round(v / step) * step);
      if (next !== value) change(next);
    }} />;
}

export function HomeAndJob({ editor, result, open }: Props) {
  const { workspace: { inputs, earner, salary, cushion }, edit, finish } = editor;
  const price = inputs.home_price;
  const setPrice = (home_price: number, group?: string) => edit({ inputs: { ...inputs, home_price } }, group);
  const offer = (next: number) => edit({ salary: next }, 'salary');
  const base = inputs[`earner${earner}_wages_annual`];
  const maxSalary = Math.min(20_000_000, Math.max(100_000, Math.ceil(base * 1.2 / 25_000) * 25_000));
  return <section className="sheet home-controls" aria-label="Home and income" onBlur={finish}>
    <div className="line">
      <h2><HomeModernIcon />Home price</h2>
      <button className="text-button loan-edit" onClick={open} aria-label="Edit mortgage terms">
        {fmtRate(inputs.apr)} · {inputs.term_years} yr <PencilSquareIcon />
      </button>
    </div>
    <div className="price-control">
      <NumberField value={price} prefix="$" aria-label="Home price" precision={0} max={999_999_999}
        onChange={v => setPrice(v, 'home')} />
      <div className="price-steps">
        <button aria-label="Decrease home price by $50,000" title="−$50,000" onClick={() => setPrice(Math.max(0, price - 50_000))} disabled={!price}><MinusIcon /></button>
        <button aria-label="Increase home price by $50,000" title="+$50,000" onClick={() => setPrice(Math.min(999_999_999, price + 50_000))} disabled={price >= 999_999_999}><PlusIcon /></button>
      </div>
    </div>
    <div className="home-cost">
      <span>{fmtRate(inputs.down_payment_pct)} down <b data-testid="down">{fmtCurrency(price * inputs.down_payment_pct)}</b></span>
      <span>Housing <b>{fmtCurrency(result.usual.result.housing.housing_total_monthly)}/mo</b></span>
    </div>
    {inputs.down_payment_pct < .2 && <p className="note-warning">Estimate excludes mortgage insurance below 20% down.</p>}
    <div className="line job-line">
      <h2><BriefcaseIcon />Job change</h2>
      <div className="pick-earner">
        <select aria-label="Earner changing jobs" value={earner}
          onChange={event => {
            const next = event.target.value === '1' ? 1 : 2;
            const change = salary - base;
            edit({ earner: next, salary: Math.max(0, Math.min(20_000_000, inputs[`earner${next}_wages_annual`] + change)) });
          }}>
          {([1, 2] as const).map(i => <option key={i} value={i}>Earner {i} · {fmtCompactCurrency(inputs[`earner${i}_wages_annual`])}</option>)}
        </select>
        <ChevronDownIcon />
      </div>
    </div>
    <div className="line salary-line">
      <span>New annual pay</span>
      <NumberField aria-label="New annual pay" prefix="$" precision={0} max={20_000_000} value={salary} onChange={offer} />
    </div>
    <Slider label="Adjust new annual pay" value={salary} max={Math.max(maxSalary, salary)} step={1000} change={offer} finish={finish} />
    <div className="household-line">
      <span>Household <strong>{fmtCurrency(result.usual.result.tax.wages_annual)}</strong><ArrowRightIcon aria-label="changes to" /><strong>{fmtCurrency(result.job.result.tax.wages_annual)}</strong></span>
      <span>Take-home <strong>{fmtSignedCurrency(result.job.spendable - result.usual.spendable)}/mo</strong></span>
    </div>
    <div className="line cushion-line">
      <div>Monthly cushion<small>Target cash left over</small></div>
      <NumberField aria-label="Monthly cushion" prefix="$" value={cushion} onChange={v => edit({ cushion: v }, 'cushion')} />
    </div>
  </section>;
}

const icons = {
  travel: GlobeAmericasIcon, dining: BuildingStorefrontIcon, shopping: ShoppingBagIcon,
  retirement: BanknotesIcon, savings: WalletIcon, living: CurrencyDollarIcon,
};
export function Lifestyle({ editor, result, open }: Props) {
  const { workspace: { inputs, floorsByScenario }, edit, finish } = editor;
  const scope = floorScope(inputs);
  const floors = floorsByScenario[scope] ?? {};
  function adjust(key: FlexKey, minimum: number, usual: number) {
    const next = { ...floors };
    if (minimum >= usual) delete next[key];
    else next[key] = minimum;
    edit({ floorsByScenario: { ...floorsByScenario, [scope]: next } }, key);
  }
  const savingCuts = result.dials.filter(d => d.key === 'retirement' || d.key === 'savings')
    .reduce((total, d) => total + d.usual - d.minimum, 0);
  return <section className="sheet lifestyle" onBlur={finish} aria-label="Lifestyle minimums">
    <div className="line">
      <h2>Lifestyle minimums</h2>
      <button className="text-button" onClick={open}><PencilSquareIcon />Edit expenses</button>
    </div>
    <p className="helper">Set the least you’d keep each month after the job change. Everything else stays at its usual amount.</p>
    <div className="dial-head" aria-hidden="true"><span>Usual / mo</span><span>Keep</span><span>Cash freed</span></div>
    {result.dials.map(d => {
      const Icon = icons[d.key];
      const change = (n: number) => adjust(d.key, n, d.usual);
      return <div className="dial-row" key={scope + d.key}>
        <div className="dial-label"><Icon /><div>{d.label}<small>{fmtCurrency(d.usual)}</small></div></div>
        <Slider label={'Adjust ' + d.label.toLowerCase() + ' minimum'} value={d.minimum} max={d.usual}
          step={d.usual >= 1000 ? 50 : d.usual >= 250 ? 25 : d.usual >= 50 ? 5 : 1} finish={finish} change={change} />
        <NumberField aria-label={d.label + ' minimum'} value={d.minimum} onChange={change} prefix="$" max={d.usual} />
        <span className={d.freed > 0 ? 'gain' : d.freed < 0 ? 'short' : 'kept'}>{d.minimum === d.usual ? 'Kept' : fmtSignedCurrency(d.freed)}</span>
      </div>;
    })}
    {savingCuts > .005 && <p className="note-warning">{fmtCurrency(savingCuts * 12)} less saved per year at these minimums. Cash freed reflects the change in taxes.</p>}
    <div className="line lifestyle-foot">
      <span>{activePlanLabel(inputs)} · {fmtCurrency(inputs.living_expenses_monthly)}/mo living</span>
      <button className="text-button" disabled={!Object.keys(floors).length}
        onClick={() => edit({ floorsByScenario: { ...floorsByScenario, [scope]: {} } })}>
        <ArrowUturnLeftIcon />Keep all
      </button>
    </div>
  </section>;
}
