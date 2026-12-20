import { useState, type CSSProperties } from 'react';
import {
  ArrowUturnLeftIcon, BanknotesIcon, BriefcaseIcon, BuildingStorefrontIcon,
  CurrencyDollarIcon, GlobeAmericasIcon, HomeModernIcon, MinusIcon,
  PencilSquareIcon, PlusIcon, ShoppingBagIcon, WalletIcon,
} from '@heroicons/react/24/outline';
import { floorScope } from '../engine/workspace.ts';
import type { WorkspaceEditor } from '../hooks/useWorkspace.ts';
import type { Earner, FlexKey, FlexResult } from '../engine/flexibility.ts';
import { activePlanLabel } from '../engine/familyPlanning.ts';
import { FormattedNumberInput as NumberField } from './shared/FormattedNumberInput.tsx';
import { fmtCurrency, fmtRate, fmtSignedCurrency } from './shared/formatters.ts';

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

function PayRow({ editor, earner }: { editor: WorkspaceEditor; earner: Earner }) {
  const { workspace: { inputs, pay }, edit, finish } = editor;
  const usual = inputs[`earner${earner}_wages_annual`];
  const value = pay[earner];
  // Let either earner cover a single-income household. Keep the range stable
  // during a drag, including after someone types a salary above the initial range.
  const [extent, setExtent] = useState(value);
  const max = Math.min(20_000_000, Math.ceil(Math.max(500_000, usual * 1.25, extent, value) / 50_000) * 50_000);
  function change(amount: number) {
    if (value === amount) return;
    setExtent(Math.max(extent, amount, value));
    edit({ pay: { ...pay, [earner]: amount } }, 'pay-' + earner);
  }
  const label = 'Earner ' + earner + ' what-if annual pay';
  return <div className="pay-row">
    <div>Earner {earner}<small>Usual {fmtCurrency(usual)}</small></div>
    <Slider label={'Adjust ' + label} value={value} max={max} step={1000} change={change} finish={finish} />
    <NumberField aria-label={label} prefix="$" precision={0} max={20_000_000} value={value} onChange={change} />
  </div>;
}

export function HomeAndJob({ editor, result, open }: Props) {
  const { workspace: { inputs, pay, cushion }, edit, finish } = editor;
  const price = inputs.home_price;
  const setPrice = (home_price: number, group?: string) => edit({ inputs: { ...inputs, home_price } }, group);
  const usualPay = { 1: inputs.earner1_wages_annual, 2: inputs.earner2_wages_annual };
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
      <h2><BriefcaseIcon />What-if annual pay</h2>
      <button className="text-button" disabled={usualPay[1] === pay[1] && usualPay[2] === pay[2]}
        onClick={() => edit({ pay: usualPay })}><ArrowUturnLeftIcon />Match usual pay</button>
    </div>
    <PayRow editor={editor} earner={1} />
    <PayRow editor={editor} earner={2} />
    <div className="income-summary">
      <div className="line">
        <span>What-if household income</span>
        <output aria-label="What-if annual household income">{fmtCurrency(result.job.result.tax.wages_annual)}</output>
      </div>
      <div className="line income-context">
        <span>Usual {fmtCurrency(result.usual.result.tax.wages_annual)}/yr</span>
        <span>Take-home change {fmtSignedCurrency(result.job.spendable - result.usual.spendable)}/mo</span>
      </div>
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
    <p className="helper">Set the least you’d keep each month at your what-if pay. Everything else stays at its usual amount.</p>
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
