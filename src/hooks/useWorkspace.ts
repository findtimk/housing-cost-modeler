import { useRef, useState } from 'react';
import { createWorkspace, loadWorkspace, saveWorkspace, type Workspace } from '../engine/workspace.ts';

type History = {
  current: Workspace;
  past: Workspace[];
  future: Workspace[];
  group?: string;
};
type Action = { type: 'edit'; patch: Partial<Workspace>; group?: string } | { type: 'undo' } | { type: 'redo' } | { type: 'end' };

function reduce(history: History, action: Action): History {
  const { past, current, future } = history;
  switch (action.type) {
    case 'undo':
      if (!past.length) return history;
      return { current: past[past.length - 1], past: past.slice(0, -1), future: [current, ...future] };
    case 'redo':
      if (!future.length) return history;
      return { current: future[0], past: [...past, current], future: future.slice(1) };
    case 'end':
      return history.group ? { ...history, group: undefined } : history;
    case 'edit': {
      // All keystrokes in a field or movement in a slider form one undo step.
      const next = { ...current, ...action.patch };
      const grouped = action.group && history.group === action.group;
      return { past: grouped ? past : [...past.slice(-39), current], current: next, future: [], group: action.group };
    }
  }
}

function initial() {
  try { return { current: loadWorkspace(window.localStorage), readable: true }; }
  catch { return { current: createWorkspace(), readable: false }; }
}

export function useWorkspace() {
  const [start] = useState(initial);
  const [history, setHistory] = useState<History>(() => ({ current: start.current, past: [], future: [] }));
  const latest = useRef(history);
  const [saved, setSaved] = useState(start.readable);
  // A blur and a click can be batched. Persist each completed change from the
  // event handler, leaving initial reads, rendering and the reducer side-effect free.
  function dispatch(action: Action) {
    const previous = latest.current;
    const next = reduce(previous, action);
    if (next === previous) return;
    latest.current = next;
    setHistory(next);
    if (next.current !== previous.current && start.readable) {
      try { saveWorkspace(window.localStorage, next.current); setSaved(true); }
      catch { setSaved(false); }
    }
  }
  return {
    workspace: history.current, saved,
    edit: (patch: Partial<Workspace>, group?: string) => dispatch({ type: 'edit', patch, group }),
    finish: () => dispatch({ type: 'end' }),
    undo: history.past.length ? () => dispatch({ type: 'undo' }) : undefined,
    redo: history.future.length ? () => dispatch({ type: 'redo' }) : undefined,
  };
}
export type WorkspaceEditor = ReturnType<typeof useWorkspace>;
