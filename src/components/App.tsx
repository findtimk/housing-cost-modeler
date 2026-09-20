import { useAppContext, type ActiveView } from '../context/useAppContext';
import { useBreakpoint } from '../hooks/useBreakpoint';
import { InputPanel } from './InputPanel/InputPanel';
import { BudgetView } from './BudgetView/BudgetView';
import { GridView } from './GridView/GridView';
import { ScenarioView } from './ScenarioView/ScenarioView';
import { AuditDrawer } from './AuditDrawer/AuditDrawer';
import { MobileTabBar } from './MobileTabBar';
import { InputDrawer } from './InputDrawer';
import { ExpenseBuilderModal } from './ExpenseBuilderModal';
import { HomeIcon, AdjustmentsHorizontalIcon } from '@heroicons/react/24/outline';

const VIEW_LABELS: { id: ActiveView; label: string }[] = [
  { id: 'budget', label: 'Your budget' }, { id: 'grid', label: 'Explore' }, { id: 'scenario', label: 'Breakdown' },
];
export function App() {
  const { activeView, setActiveView, setInputDrawerOpen } = useAppContext();
  const desktop = useBreakpoint() === 'desktop';
  return <div className="app-shell">
    {desktop && <aside className="app-sidebar"><div className="app-brand"><div className="brand-mark"><HomeIcon /></div><div><strong>Home Affordability</strong><span>A home that fits your life</span></div></div><InputPanel /></aside>}
    <div className="app-workspace">
      <header className="app-topbar">
        <nav aria-label="Main navigation" className="desktop-tabs">{VIEW_LABELS.map(view => <button key={view.id} aria-current={activeView === view.id ? 'page' : undefined} onClick={() => setActiveView(view.id)}>{view.label}</button>)}</nav>
        <div className="mobile-brand"><HomeIcon /><strong>Home Affordability</strong></div>
        {!desktop ? <button className="button small" onClick={() => setInputDrawerOpen(true)}><AdjustmentsHorizontalIcon />Assumptions</button> : <span className="local-save"><span className="status-dot" />Personal planning workspace</span>}
      </header>
      <main key={activeView} className="app-main" id="main-content">
        {activeView === 'budget' ? <BudgetView /> : activeView === 'grid' ? <GridView /> : <ScenarioView />}
      </main>
      <MobileTabBar />
    </div>
    {!desktop && <InputDrawer />}
    <AuditDrawer /><ExpenseBuilderModal />
  </div>;
}
