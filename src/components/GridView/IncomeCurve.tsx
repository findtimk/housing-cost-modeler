import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import type { ScenarioInputs } from '../../engine/types.ts';
import { computeIncomeCurve, curveDomain } from '../../engine/exploreEngine.ts';
import { fmtCompactCurrency, fmtCurrency, fmtSignedCurrency } from '../shared/formatters.ts';

export function IncomeCurve({ inputs, price, minIncome, maxIncome, income, cushion, onIncome }: {
  inputs: ScenarioInputs; price: number; minIncome: number; maxIncome: number; income: number; cushion: number; onIncome: (income: number) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  const id = useId();
  useEffect(() => {
    const observer = new ResizeObserver(entries => setWidth(Math.max(1, entries[0].contentRect.width)));
    if (container.current) observer.observe(container.current);
    return () => observer.disconnect();
  }, []);
  const points = useMemo(() => computeIncomeCurve(inputs, price, minIncome, maxIncome, income), [inputs, price, minIncome, maxIncome, income]);
  const low = points[0].income, high = points[points.length - 1].income;
  const [bottom, top] = curveDomain(points.map(point => point.surplus), cushion);
  const height = width < 440 ? 260 : 290;
  const left = 68, right = Math.max(left + 1, width - 18), plotTop = 32, plotBottom = height - 48;
  const x = (value: number) => low === high ? (left + right) / 2 : left + 6 + (value - low) / (high - low) * (right - left - 12);
  const y = (value: number) => plotTop + (top - value) / (top - bottom) * (plotBottom - plotTop);
  const chosen = points.find(point => point.income === income)!;
  const tickCount = high - low < 10000 ? 2 : width < 440 ? 3 : 5;
  const ticks = low === high ? [low] : Array.from({ length: tickCount }, (_, i) => low + (high - low) * i / (tickCount - 1));
  const references = cushion === 0 ? [{ value: 0, label: '$0 · Cushion' }] : [{ value: 0, label: '$0' }, { value: cushion, label: `${fmtCompactCurrency(cushion)} cushion` }];
  const referencesClose = cushion > 0 && Math.abs(y(0) - y(cushion)) < 26;
  const selectionNearCushion = Math.abs(y(chosen.surplus) - y(cushion)) < 28;
  const pickIncome = (event: PointerEvent<SVGRectElement>) => {
    if (low === high) return;
    const box = event.currentTarget.ownerSVGElement!.getBoundingClientRect();
    const px = (event.clientX - box.left) * width / box.width;
    onIncome(Math.round(Math.min(high, Math.max(low, low + (px - left - 6) / (right - left - 12) * (high - low)))));
  };
  return <div className="income-curve" ref={container}>
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-labelledby={`${id}-title ${id}-description`}>
      <title id={`${id}-title`}>Income sensitivity at a {fmtCurrency(price)} home</title>
      <desc id={`${id}-description`}>At {fmtCurrency(income)} annual income, {fmtCurrency(chosen.surplus)} is left each month. {cushion === 0 ? 'The solid reference is your $0 cushion.' : `The solid reference is zero and the dashed reference is your ${fmtCurrency(cushion)} cushion.`} Use the income slider below to explore.</desc>
      <text x={left} y={16}>Money left / month</text>
      <rect className="curve-frame" x={left} y={plotTop} width={right - left} height={plotBottom - plotTop} />
      {references.map(reference => <g key={reference.value}>
        <line className={reference.value === cushion && cushion !== 0 ? 'curve-cushion' : 'curve-zero'} x1={left} x2={right} y1={y(reference.value)} y2={y(reference.value)} />
        <text className="curve-reference-label" x={reference.value === 0 && cushion !== 0 ? left - 8 : right - 6} y={y(reference.value) + ((reference.value === 0 && referencesClose) || (reference.value === cushion && selectionNearCushion && chosen.surplus >= cushion) ? 16 : -7)} textAnchor="end">{reference.label}</text>
      </g>)}
      <path className="curve-line" d={points.map((point, i) => `${i ? 'L' : 'M'}${x(point.income)},${y(point.surplus)}`).join(' ')} />
      <line className="curve-selection-line" x1={x(income)} x2={x(income)} y1={plotTop} y2={plotBottom} />
      <circle className="curve-marker" cx={x(income)} cy={y(chosen.surplus)} r={5} />
      <text className="curve-value-label" x={x(income) + (x(income) > (left + right) / 2 ? -10 : 10)} y={y(chosen.surplus) + (selectionNearCushion && chosen.surplus < cushion ? 23 : -12)} textAnchor={x(income) > (left + right) / 2 ? 'end' : 'start'}>{fmtSignedCurrency(chosen.surplus)}</text>
      {ticks.map((tick, i) => <text key={tick} x={x(tick)} y={plotBottom + 20} textAnchor={i === 0 ? 'start' : i === ticks.length - 1 ? 'end' : 'middle'}>{high - low < 10000 ? fmtCurrency(tick) : fmtCompactCurrency(tick)}</text>)}
      <text x={(left + right) / 2} y={height - 5} textAnchor="middle">Annual household income</text>
      <rect className="curve-hit" x={left} y={plotTop} width={right - left} height={plotBottom - plotTop} aria-hidden="true"
        onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); pickIncome(event); }}
        onPointerMove={event => { if (event.buttons === 1) pickIncome(event); }} />
    </svg>
    <label className="curve-income-control" htmlFor={`${id}-income`}><span>Annual income <strong>{fmtCurrency(income)}</strong></span>
      <input id={`${id}-income`} type="range" min={low} max={high} step={1} value={income} disabled={low === high}
        aria-valuetext={`${fmtCurrency(income)} annual income; ${fmtCurrency(chosen.surplus)} left each month`}
        onChange={event => onIncome(Number(event.target.value))}
        onKeyDown={event => {
          if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
          event.preventDefault();
          const delta = ['ArrowRight', 'ArrowUp'].includes(event.key) ? 1000 : -1000;
          onIncome(Math.max(low, Math.min(high, income + delta)));
        }} />
    </label>
  </div>;
}
