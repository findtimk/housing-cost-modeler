import type { ChildCare, ChildStage, ExpenseLineItem, FamilyChild } from './types.ts';

export const CHILD_STAGES: Record<ChildStage, string> = {
  unspecified: 'Choose a stage', infant: 'Infant / toddler', preschool: 'Preschool', school: 'School age', teen: 'Teen',
};
export const CHILD_CARE: Record<ChildCare, string> = {
  custom: 'Choose an arrangement', full_time: 'Full-time care', part_time: 'Part-time care',
  after_school: 'After-school / summer care', no_regular_care: 'No regular paid care',
};
export const CHILD_COST_LABELS: Record<string, string> = {
  daycare: 'Regular childcare', child_supplies: 'Food, clothing & supplies', backup_care: 'Backup care / babysitting',
  child_medical: 'Out-of-pocket healthcare', activities_classes: 'Activities & classes', education_savings: 'Education savings',
};

/** New children start without invented market estimates. Costs must be reviewed. */
export function createChild(id: string, label: string): FamilyChild {
  return {
    id, label, stage: 'unspecified', care: 'custom', included: true, reviewed: false,
    items: Object.entries(CHILD_COST_LABELS).map(([id, label]) => ({
      id, label, amount_monthly: 0, enabled: true, is_default: true, is_custom: false,
    })),
  };
}

export function childItemAmount(child: FamilyChild, item: ExpenseLineItem): number {
  return !child.included || !item.enabled || (item.id === 'daycare' && child.care === 'no_regular_care') ? 0 : item.amount_monthly;
}
export function computeChildTotal(child: FamilyChild): number {
  return child.items.reduce((sum, item) => sum + childItemAmount(child, item), 0);
}
