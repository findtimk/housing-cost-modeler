import { useState, type CSSProperties } from 'react';
import {
  ArrowUturnLeftIcon, BanknotesIcon, BriefcaseIcon, BuildingStorefrontIcon,
  CurrencyDollarIcon, GlobeAmericasIcon, HomeModernIcon, MinusIcon,
  PencilSquareIcon, PlusIcon, ShoppingBagIcon, WalletIcon, XMarkIcon, UserGroupIcon,
} from '@heroicons/react/24/outline';
import { Dialog } from './shared/Dialog.tsx';
import { planScope } from '../engine/workspace.ts';
import type { WorkspaceEditor } from '../hooks/useWorkspace.ts';
import type { Earner, FlexKey, FlexResult, FlexDial } from '../engine/flexibility.ts';
import { activePlanLabel } from '../engine/familyPlanning.ts';
import { FormattedNumberInput as NumberField } from './shared/FormattedNumberInput.tsx';
import { fmtCurrency, fmtRate, fmtSignedCurrency, fmtGap } from './shared/formatters.ts';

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
  const label = 'Earner ' + earner + ' what-if annual income';
  return <div className="pay-row">
    <div>Earner {earner}<small>Baseline {fmtCurrency(usual)}</small></div>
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
      <span>Down payment ({fmtRate(inputs.down_payment_pct)}) <b data-testid="down">{fmtCurrency(price * inputs.down_payment_pct)}</b></span>
      <span>Housing <b>{fmtCurrency(result.usual.result.housing.housing_total_monthly)}/mo</b></span>
    </div>
    {inputs.down_payment_pct < .2 && <p className="note-warning">Estimate excludes mortgage insurance below 20% down.</p>}
    <div className="line job-line">
      <h2><BriefcaseIcon />What-if income</h2>
      <button className="text-button" title="Restore both incomes from Budget settings" disabled={usualPay[1] === pay[1] && usualPay[2] === pay[2]}
        onClick={() => edit({ pay: usualPay })}><ArrowUturnLeftIcon />Reset to baseline</button>
    </div>
    <p className="helper income-help">Enter annual pay before tax. Set your baseline in Budget settings.</p>
    <PayRow editor={editor} earner={1} />
    <PayRow editor={editor} earner={2} />
    <div className="income-summary">
      <div className="line">
        <span>What-if household income</span>
        <output aria-label="What-if annual household income">{fmtCurrency(result.job.result.tax.wages_annual)}</output>
      </div>
      <div className="line income-context">
        <span>Baseline {fmtCurrency(result.usual.result.tax.wages_annual)}/yr</span>
        <span>Take-home change {fmtSignedCurrency(result.job.spendable - result.usual.spendable)}/mo</span>
      </div>
    </div>
    <div className="line cushion-line">
      <div>Monthly cushion<small>Target cash left over</small></div>
      <NumberField aria-label="Monthly cushion" prefix="$" value={cushion} onChange={v => edit({ cushion: v }, 'cushion')} />
    </div>
  </section>;
}

const icons: Partial<Record<FlexKey, typeof WalletIcon>> = {
  travel: GlobeAmericasIcon, dining: BuildingStorefrontIcon, shopping: ShoppingBagIcon,
  retirement: BanknotesIcon, savings: WalletIcon,
};

function AdjustmentRow({ row, update, remove, finish }: {
  row: FlexDial; update: (amount: number) => void; remove: () => void; finish: () => void;
}) {
  const { key, label, usual, amount, freed } = row;
  const Icon = icons[key] ?? (key.startsWith('child:') ? UserGroupIcon : CurrencyDollarIcon);
  const [extent, setExtent] = useState(amount);
  const max = Math.max(usual * 2, extent, amount, 100);
  function change(next: number) {
    if (next === amount) return;
    setExtent(Math.max(extent, amount, next));
    update(next);
  }
  return <div className="dial-row">
    <div className="dial-label"><Icon /><div>{label}<small>{fmtCurrency(usual)}</small></div></div>
    <Slider label={'Adjust ' + label.toLowerCase()} value={amount} max={max}
      step={usual >= 1000 ? 50 : usual >= 250 ? 25 : usual >= 50 ? 5 : 1} finish={finish} change={change} />
    <NumberField aria-label={label + ' monthly plan'} value={amount} onChange={change} prefix="$" />
    <span className={freed > .005 ? 'gain' : freed < -.005 ? 'short' : 'kept'}>
      {Math.abs(freed) < .005 ? '—' : (freed > 0 ? '+' : '−') + fmtGap(freed)}
    </span>
    <button className="remove-row" aria-label={'Remove ' + label + ' adjustment'} title="Remove and restore baseline amount" onClick={remove}><XMarkIcon /></button>
  </div>;
}

function ChooseExpenses({ result, onSave, close }: {
  result: FlexResult; onSave: (keys: FlexKey[]) => void; close: () => void;
}) {
  const [selected, setSelected] = useState(() => new Set(result.dials.map(d => d.key)));
  const groups = new Set(result.choices.map(d => d.group));
  return <Dialog label="Choose expenses to adjust" className="settings-dialog" onClose={close}>
    <div className="settings-surface">
      <header className="dialog-heading">
        <h2>Choose expenses to adjust</h2>
        <button className="icon-button" aria-label="Close expense choices" onClick={close}><XMarkIcon /></button>
      </header>
      <div className="settings-body choice-body">
        <p className="helper">Check the items you want to try changing. Unchecking an item restores its baseline amount.</p>
        {[...groups].map(group => <fieldset key={group}>
          <legend>{group}</legend>
          {result.choices.filter(d => d.group === group).map(row =>
            <label key={row.key} className="choice">
              <input type="checkbox" aria-label={row.label} checked={selected.has(row.key)} onChange={e => {
                const next = new Set(selected);
                if (e.target.checked) next.add(row.key);
                else next.delete(row.key);
                setSelected(next);
              }} />
              <span>{row.label}</span><span>{fmtCurrency(row.usual)}/mo</span>
            </label>)}
        </fieldset>)}
        <p className="helper">Only active costs appear here. Use “Edit budget” to add costs or change childcare arrangements.</p>
      </div>
      <footer className="settings-actions"><button className="button" onClick={close}>Cancel</button>
        <button className="button primary" onClick={() => onSave([...selected])}>Apply choices</button>
      </footer>
    </div>
  </Dialog>;
}

export function Lifestyle({ editor, result, open }: Props) {
  const { workspace: { inputs, changesByScenario, visibleByScenario }, edit, finish } = editor;
  const [choosing, setChoosing] = useState(false);
  const scope = planScope(inputs);
  const changes = changesByScenario[scope] ?? {};
  const keys = result.dials.map(row => row.key);
  function choose(visible: FlexKey[]) {
    setChoosing(false);
    if (keys.length === visible.length && keys.every((key, i) => key === visible[i])) return;
    const next = { ...changes };
    for (const key of keys) if (!visible.includes(key)) delete next[key];
    edit({ visibleByScenario: { ...visibleByScenario, [scope]: visible }, changesByScenario: { ...changesByScenario, [scope]: next } });
  }
  function adjust(row: FlexDial, amount: number) {
    const next = { ...changes };
    if (amount === row.usual) delete next[row.key];
    else next[row.key] = amount;
    edit({ changesByScenario: { ...changesByScenario, [scope]: next } }, row.key);
  }
  const savingChange = result.savingChange;
  return <section className="sheet lifestyle" onBlur={finish} aria-label="Spending and savings">
    <div className="line">
      <h2>Spending & savings</h2>
      <button className="text-button" onClick={() => setChoosing(true)}><PlusIcon />Choose items</button>
    </div>
    <p className="helper">These changes apply only to your what-if budget for {activePlanLabel(inputs)}. A + means more cash left each month.</p>
    {keys.length > 0 && <div className="dial-head" aria-hidden="true"><span>Baseline / mo</span><span>What-if</span><span>Impact</span></div>}
    {result.dials.map(row => <AdjustmentRow key={scope + row.key} row={row} finish={finish}
      update={amount => adjust(row, amount)} remove={() => choose(keys.filter(key => key !== row.key))} />)}
    <div className="line lifestyle-foot">
      <button className="text-button" onClick={open}><PencilSquareIcon />Edit budget</button>
      <button className="text-button" disabled={!result.changesCount}
        onClick={() => edit({ changesByScenario: { ...changesByScenario, [scope]: {} } })}>
        <ArrowUturnLeftIcon />Reset changes
      </button>
    </div>
    {result.changesCount > 0 && <div className="line changes-total">Change in money left
      <strong className={result.available < 0 ? 'short' : 'fits'}>{fmtSignedCurrency(result.available)}/mo</strong></div>}
    {Math.abs(savingChange) > .005 && <p className="note-warning">{fmtCurrency(Math.abs(savingChange) * 12)} {savingChange < 0 ? 'less' : 'more'} saved per year. Cash impact includes the change in taxes.</p>}
    {choosing && <ChooseExpenses result={result} close={() => setChoosing(false)} onSave={choose} />}
  </section>;
}
