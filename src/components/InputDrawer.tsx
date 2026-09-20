import { useAppContext } from '../context/useAppContext';
import { InputPanel } from './InputPanel/InputPanel';
import { Dialog } from './shared/Dialog';
import { XMarkIcon } from '@heroicons/react/24/outline';
export function InputDrawer() {
  const { inputDrawerOpen, setInputDrawerOpen } = useAppContext();
  if (!inputDrawerOpen) return null;
  return <Dialog label="Your assumptions" className="input-dialog" onClose={() => setInputDrawerOpen(false)}><div className="dialog-surface"><div className="dialog-heading"><h2>Your assumptions</h2><button className="icon-button" aria-label="Close assumptions" onClick={() => setInputDrawerOpen(false)}><XMarkIcon /></button></div><InputPanel /><button className="button primary input-done" onClick={() => setInputDrawerOpen(false)}>See updated results</button></div></Dialog>;
}
