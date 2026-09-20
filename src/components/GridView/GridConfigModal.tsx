import { useAppContext } from '../../context/useAppContext.ts';
import { GridControls } from './GridControls.tsx';
import { Dialog } from '../shared/Dialog.tsx';
import { XMarkIcon } from '@heroicons/react/24/outline';
export function GridConfigModal() {
  const { gridConfigOpen, toggleGridConfig } = useAppContext();
  if (!gridConfigOpen) return null;
  return <Dialog label="Grid range" onClose={toggleGridConfig}><div className="dialog-surface"><div className="dialog-heading"><h2>Grid range</h2><button className="icon-button" aria-label="Close grid range" onClick={toggleGridConfig}><XMarkIcon /></button></div><GridControls /></div></Dialog>;
}
