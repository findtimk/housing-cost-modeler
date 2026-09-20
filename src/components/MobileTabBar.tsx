import { useAppContext } from '../context/useAppContext';
import { HomeIcon, TableCellsIcon, DocumentTextIcon } from '@heroicons/react/24/outline';
export function MobileTabBar() {
  const { activeView, setActiveView } = useAppContext();
  return <nav className="mobile-tabs" aria-label="Mobile navigation">{([
    ['budget', 'Your budget', HomeIcon], ['grid', 'Explore', TableCellsIcon], ['scenario', 'Breakdown', DocumentTextIcon],
  ] as const).map(([id, label, Icon]) => <button key={id} aria-current={activeView === id ? 'page' : undefined} onClick={() => setActiveView(id)}><Icon /><span>{label}</span></button>)}</nav>;
}
