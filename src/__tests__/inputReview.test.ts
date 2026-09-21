import { describe, expect, it } from 'vitest';
import { resolveInputReviewStatus } from '../engine/inputReview.ts';

describe('input review status', () => {
  it.each(['example', 'saved', 'reviewed'] as const)('keeps an explicit %s status when valid saved inputs exist', status => {
    expect(resolveInputReviewStatus(status, { home_price: 1400000 })).toBe(status);
  });

  it.each([null, undefined, '', 'unknown', 1, {}, []])('recognizes existing inputs when status is invalid: %j', status => {
    expect(resolveInputReviewStatus(status, { earner1_wages_annual: 200000 })).toBe('saved');
    expect(resolveInputReviewStatus(status, { home_price: 0 })).toBe('saved');
  });

  it.each([
    null, undefined, [], [{ home_price: 1400000 }], 'saved', 100, {},
    { earner1_wages_annual: '200000', home_price: -1 },
    { earner1_wages_annual: NaN, home_price: Infinity },
    { earner1_wages_annual: -200000 },
  ])('uses the example state for malformed inputs: %j', inputs => {
    expect(resolveInputReviewStatus(null, inputs)).toBe('example');
    expect(resolveInputReviewStatus('saved', inputs)).toBe('example');
    expect(resolveInputReviewStatus('reviewed', inputs)).toBe('example');
  });

  it('accepts a valid income or price without requiring both and does not mutate inputs', () => {
    const inputs = Object.freeze({ earner1_wages_annual: 0, home_price: -1 });
    expect(resolveInputReviewStatus(undefined, inputs)).toBe('saved');
    expect(inputs).toEqual({ earner1_wages_annual: 0, home_price: -1 });
    expect(resolveInputReviewStatus(undefined, { home_price: 1400000 })).toBe('saved');
  });
});
