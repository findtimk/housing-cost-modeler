import { useContext } from 'react';
import { AppContext } from './appState.ts';
export type { ActiveView } from './appState.ts';
export function useAppContext() {
  const context = useContext(AppContext);
  if (!context) throw new Error('useAppContext must be inside AppProvider');
  return context;
}
