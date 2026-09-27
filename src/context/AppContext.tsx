import { useState, useCallback, useEffect, useMemo, type ReactNode } from 'react';
import { AppContext, type ActiveView } from './appState.ts';
import type { ScenarioInputs, GridConfig } from '../engine/types.ts';
import { DEFAULT_GRID_CONFIG, createDefaultInputs, migrateInputs } from '../components/InputPanel/defaults.ts';
import { normalizeFamilyInputs } from '../engine/familyPlanning.ts';
import { DEFAULT_PURCHASE_PLAN, gridAroundBaseline, migratePurchasePlan, validateGridConfig } from '../engine/planningEngine.ts';
import { resolveInputReviewStatus, type InputReviewStatus } from '../engine/inputReview.ts';
import { EMPTY_INCOME_RANGE, migrateIncomeRange } from '../engine/incomeRange.ts';

function readSaved(key: string): unknown {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; }
}
function save(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Private browsing / full storage: keep the current session usable. */ }
}
export function AppProvider({ children }: { children: ReactNode }) {
  const [inputReviewStatus, setInputReviewStatus] = useState<InputReviewStatus>(() => resolveInputReviewStatus(readSaved('home-affordability-input-review'), readSaved('home-affordability-inputs')));
  const [storedInputs, setInputsState] = useState<ScenarioInputs>(() => migrateInputs(readSaved('home-affordability-inputs')));
  // An open tab may retain a pre-family state across a code update. Every consumer
  // and persistence effect must see the same normalized plan before rendering.
  const inputs = useMemo(() => normalizeFamilyInputs(storedInputs), [storedInputs]);
  const [gridConfig, setGridConfigState] = useState<GridConfig>(() => {
    const saved = readSaved('home-affordability-grid-config');
    const candidate = { ...DEFAULT_GRID_CONFIG, ...(saved && typeof saved === 'object' ? saved : {}) };
    return saved && !validateGridConfig(candidate) ? candidate : gridAroundBaseline(inputs, DEFAULT_GRID_CONFIG.surplus_threshold);
  });
  const [purchasePlan, setPurchasePlan] = useState(() => migratePurchasePlan(readSaved('home-affordability-purchase-plan')));
  const [incomeRange, setIncomeRange] = useState(() => migrateIncomeRange(readSaved('home-affordability-income-range')));
  const [activeView, setView] = useState<ActiveView>('budget');
  const [selectedCell, setSelectedCell] = useState<{ income: number; price: number; origin: 'budget' | 'grid' } | null>(null);
  const [exploreView, setExploreView] = useState<'matrix' | 'curve' | null>(null);
  const setExploreSelection = useCallback((selection: { income: number; price: number } | null) => {
    setSelectedCell(selection ? { ...selection, origin: 'grid' } : null);
  }, []);
  const [auditOpen, setAuditOpen] = useState(false);
  const [inputDrawerOpen, setInputDrawerOpen] = useState(false);
  const [inputFocus, setInputFocus] = useState<{ section: string; request: number } | null>(null);
  const focusInputs = useCallback((section: string) => {
    setInputFocus({ section, request: Date.now() });
    if (window.innerWidth < 1024) setInputDrawerOpen(true);
  }, []);
  const [gridConfigOpen, setGridConfigOpen] = useState(false);
  const [expenseBuilderOpen, setExpenseBuilderOpen] = useState(false);
  const [cashDialogOpen, setCashDialogOpen] = useState(false);
  const markInputsReviewed = useCallback(() => setInputReviewStatus('reviewed'), []);
  useEffect(() => save('home-affordability-input-review', inputReviewStatus), [inputReviewStatus]);
  useEffect(() => save('home-affordability-inputs', inputs), [inputs]);
  useEffect(() => save('home-affordability-grid-config', gridConfig), [gridConfig]);
  useEffect(() => save('home-affordability-purchase-plan', purchasePlan), [purchasePlan]);
  useEffect(() => save('home-affordability-income-range', incomeRange), [incomeRange]);
  const setInputs = useCallback((next: ScenarioInputs) => setInputsState(normalizeFamilyInputs(next)), []);
  const updateInput = useCallback(<K extends keyof ScenarioInputs>(key: K, value: ScenarioInputs[K]) => {
    setInputsState(prev => normalizeFamilyInputs({ ...prev, [key]: value }));
  }, []);
  const setGridConfig = useCallback((next: GridConfig) => { if (!validateGridConfig(next)) setGridConfigState(next); }, []);
  const updateGridConfig = useCallback(<K extends keyof GridConfig>(key: K, value: GridConfig[K]) => {
    setGridConfigState(prev => {
      const next = { ...prev, [key]: value };
      return validateGridConfig(next) ? prev : next;
    });
  }, []);
  const setActiveView = useCallback((view: ActiveView) => { setView(view); setAuditOpen(false); }, []);
  const selectCell = useCallback((income: number, price: number) => {
    setSelectedCell({ income, price, origin: activeView === 'budget' ? 'budget' : 'grid' }); setView('scenario'); setAuditOpen(false);
  }, [activeView]);
  const showBaseline = useCallback(() => { setSelectedCell(null); setView('scenario'); setAuditOpen(false); }, []);
  const toggleAudit = useCallback(() => setAuditOpen(prev => !prev), []);
  const toggleGridConfig = useCallback(() => setGridConfigOpen(prev => !prev), []);
  const resetDefaults = useCallback(() => {
    const next = createDefaultInputs();
    setInputsState(next); setGridConfigState(gridAroundBaseline(next, DEFAULT_GRID_CONFIG.surplus_threshold));
    setPurchasePlan({ ...DEFAULT_PURCHASE_PLAN }); setSelectedCell(null); setAuditOpen(false);
    setIncomeRange({ ...EMPTY_INCOME_RANGE }); setExploreView(null);
    setInputReviewStatus('example');
  }, []);
  return <AppContext.Provider value={{ inputs, gridConfig, purchasePlan, incomeRange, setIncomeRange, activeView, selectedCell, auditOpen, setExploreSelection, exploreView, setExploreView,
    inputDrawerOpen, inputFocus, focusInputs, gridConfigOpen, expenseBuilderOpen, setInputs, updateInput, setGridConfig, updateGridConfig,
    setPurchasePlan, setActiveView, selectCell, showBaseline, toggleAudit, resetDefaults, setInputDrawerOpen,
    toggleGridConfig, setExpenseBuilderOpen, cashDialogOpen, setCashDialogOpen, inputReviewStatus, markInputsReviewed }}>{children}</AppContext.Provider>;
}
