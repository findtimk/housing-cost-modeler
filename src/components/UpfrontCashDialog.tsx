import { useId, useState } from 'react';
import { XMarkIcon } from '@heroicons/react/24/outline';
import type { PurchasePlan } from '../engine/planningEngine.ts';
import { applyCashDraft, createCashDraft, disableCashCheck, previewCashDraft, validateCashDraft, type CashDraft } from '../engine/cashDraft.ts';
import { Dialog } from './shared/Dialog.tsx';
import { fmtCurrency, fmtRate } from './shared/formatters.ts';

interface Props {
  plan: PurchasePlan;
  homePrice: number;
  downPaymentPct: number;
  onApply: (plan: PurchasePlan) => void;
  onClose: () => void;
}

const fields: { key: keyof CashDraft; label: string; help: string; prefix?: string; suffix?: string }[] = [
  { key: 'availableCash', label: 'Available cash', help: 'Include the cash you want to keep in reserve.', prefix: '$' },
  { key: 'closingCostPercent', label: 'Closing costs', help: 'Percentage of the home price.', suffix: '%' },
  { key: 'setupCost', label: 'Moving, repairs & setup', help: 'One-time costs beyond closing.', prefix: '$' },
  { key: 'retainedReserves', label: 'Cash to keep after buying', help: 'Protected reserves, not money to spend.', prefix: '$' },
];

export function UpfrontCashDialog({ plan, homePrice, downPaymentPct, onApply, onClose }: Props) {
  const [draft, setDraft] = useState(() => createCashDraft(plan));
  const [touched, setTouched] = useState<Partial<Record<keyof CashDraft, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);
  const id = useId();
  const errors = validateCashDraft(draft);
  const preview = previewCashDraft(draft, homePrice, downPaymentPct);
  return <Dialog label="Upfront cash" className="upfront-cash-dialog" onClose={onClose}>
    <div className="dialog-surface">
      <div className="dialog-heading"><h2>Upfront cash</h2><button type="button" className="icon-button" aria-label="Close upfront cash" onClick={onClose}><XMarkIcon /></button></div>
      <form className="upfront-cash-form" noValidate onSubmit={event => {
        event.preventDefault();
        const next = applyCashDraft(draft);
        if (!next) {
          setSubmitted(true);
          const firstInvalid = fields.find(field => errors[field.key]);
          if (firstInvalid) event.currentTarget.querySelector<HTMLInputElement>(`[name="${firstInvalid.key}"]`)?.focus();
          return;
        }
        onApply(next);
        onClose();
      }}>
        <div className="upfront-cash-body"><p className="upfront-cash-intro">Check whether your cash covers the purchase while keeping your reserves intact. Your budget stays unchanged until you apply this check.</p>
        <div className="upfront-cash-fields">{fields.map(field => {
          const fieldId = `${id}-${field.key}`;
          const error = (submitted || touched[field.key]) && errors[field.key];
          return <div className="upfront-cash-field" key={field.key}>
            <label htmlFor={fieldId}>{field.label}</label>
            <div className="number-field">
              {field.prefix && <span className="number-affix" aria-hidden="true">{field.prefix}</span>}
              <input id={fieldId} name={field.key} type="text" inputMode="decimal" className="number-control" autoComplete="off" data-dialog-autofocus={field.key === 'availableCash' ? '' : undefined}
                value={draft[field.key]} placeholder={field.key === 'availableCash' ? 'Enter amount' : undefined}
                aria-invalid={error ? true : undefined} aria-describedby={`${fieldId}-help${error ? ` ${fieldId}-error` : ''}`}
                onChange={event => setDraft(current => ({ ...current, [field.key]: event.target.value }))}
                onBlur={event => { if (event.target.value.trim()) setTouched(current => ({ ...current, [field.key]: true })); }} />
              {field.suffix && <span className="number-affix" aria-hidden="true">{field.suffix}</span>}
            </div>
            <p id={`${fieldId}-help`}>{field.help}</p>
            {error && <p id={`${fieldId}-error`} className="upfront-cash-error" role="alert">{error}</p>}
          </div>;
        })}</div>
        <section className="upfront-cash-preview" aria-label="Draft cash check">
          <h3>At a {fmtCurrency(homePrice)} home</h3>
          {preview ? <>
            <dl>
              <div><dt>Down payment · {fmtRate(downPaymentPct)}</dt><dd>{fmtCurrency(preview.downPayment)}</dd></div>
              <div><dt>Closing costs</dt><dd>{fmtCurrency(preview.closingCosts)}</dd></div>
              <div><dt>Moving, repairs & setup</dt><dd>{fmtCurrency(preview.setup)}</dd></div>
              <div><dt>Cash kept after buying</dt><dd>{fmtCurrency(preview.reserves)}</dd></div>
              <div className="upfront-cash-total"><dt>Total cash needed</dt><dd>{fmtCurrency(preview.totalRequired)}</dd></div>
            </dl>
            {preview.cashGap !== null && <p className={`upfront-cash-gap ${preview.cashGap >= 0 ? 'fits' : 'short'}`}>{preview.cashGap >= 0 ? `${fmtCurrency(preview.cashGap)} extra after purchase costs and protected reserves.` : `${fmtCurrency(-preview.cashGap)} more cash needed to cover purchase costs and protected reserves.`}</p>}
          </> : <p>Complete the cost fields to preview the cash needed.</p>}
          <p className="upfront-cash-preview-note">Your down-payment percentage comes from your mortgage inputs. Applying this check can lower your home-price limit.</p>
        </section></div>
        <div className="upfront-cash-actions">
          {plan.enabled && <button type="button" className="text-button" onClick={() => { onApply(disableCashCheck(plan)); onClose(); }}>Turn off check</button>}
          <div className="button-row"><button type="button" className="button" onClick={onClose}>Cancel</button><button type="submit" className="button primary">Apply cash check</button></div>
        </div>
      </form>
    </div>
  </Dialog>;
}
