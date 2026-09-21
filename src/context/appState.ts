import { createContext } from 'react';
import type { ScenarioInputs, GridConfig } from '../engine/types.ts';
import type { PurchasePlan } from '../engine/planningEngine.ts';
import type { InputReviewStatus } from '../engine/inputReview.ts';

export type ActiveView = 'budget' | 'grid' | 'scenario';
export interface AppContextValue {
  inputs: ScenarioInputs;
  gridConfig: GridConfig;
  purchasePlan: PurchasePlan;
  activeView: ActiveView;
  selectedCell: { income: number; price: number; origin: 'budget' | 'grid' } | null;
  auditOpen: boolean;
  inputDrawerOpen: boolean;
  inputFocus: { section: string; request: number } | null;
  focusInputs: (section: string) => void;
  gridConfigOpen: boolean;
  expenseBuilderOpen: boolean;
  cashDialogOpen: boolean;
  inputReviewStatus: InputReviewStatus;
  markInputsReviewed: () => void;
  setCashDialogOpen: (open: boolean) => void;
  setInputs: (inputs: ScenarioInputs) => void;
  updateInput: <K extends keyof ScenarioInputs>(key: K, value: ScenarioInputs[K]) => void;
  setGridConfig: (config: GridConfig) => void;
  updateGridConfig: <K extends keyof GridConfig>(key: K, value: GridConfig[K]) => void;
  setPurchasePlan: (plan: PurchasePlan) => void;
  setActiveView: (view: ActiveView) => void;
  selectCell: (income: number, price: number) => void;
  showBaseline: () => void;
  toggleAudit: () => void;
  resetDefaults: () => void;
  setInputDrawerOpen: (open: boolean) => void;
  toggleGridConfig: () => void;
  setExpenseBuilderOpen: (open: boolean) => void;
}
export const AppContext = createContext<AppContextValue | null>(null);
