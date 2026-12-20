// @vitest-environment jsdom
/// <reference types="vitest/jsdom" />
import { act, createRef, StrictMode, useImperativeHandle, type Ref } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createWorkspace, loadWorkspace, saveWorkspace } from '../engine/workspace.ts';
import { useWorkspace, type WorkspaceEditor } from '../hooks/useWorkspace.ts';

function Host({ api }: { api: Ref<WorkspaceEditor> }) {
  const editor = useWorkspace();
  useImperativeHandle(api, () => editor, [editor]);
  return null;
}

let root: Root;

function mount() {
  const api = createRef<WorkspaceEditor>();
  act(() => root.render(<StrictMode><Host api={api} /></StrictMode>));
  return () => api.current!;
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  // Node 25 exposes its own localStorage, which shadows jsdom in Vitest.
  vi.stubGlobal('localStorage', jsdom.window.localStorage);
  vi.stubGlobal('Storage', jsdom.window.Storage);
  window.localStorage.clear();
  root = createRoot(document.createElement('div'));
});

afterEach(() => {
  act(() => root.unmount());
  vi.restoreAllMocks();
  window.localStorage.clear();
  vi.unstubAllGlobals();
});

describe('workspace edits and history', () => {
  it('mounts in Strict Mode without saving the example or recording an undo step', () => {
    const writes = vi.spyOn(Storage.prototype, 'setItem');
    const editor = mount();
    expect(editor().workspace).toEqual(createWorkspace());
    expect(editor().saved).toBe(true);
    expect(editor().undo).toBeUndefined();
    expect(editor().redo).toBeUndefined();
    act(() => editor().finish());
    expect(writes).not.toHaveBeenCalled();
  });

  it('groups slider movement, honors finish on the same slider and persists undo and redo', () => {
    const editor = mount();
    const initial = editor().workspace;
    for (const salary of [110_000, 115_000, 120_000]) {
      act(() => editor().edit({ salary }, 'salary'));
      expect(loadWorkspace(window.localStorage).salary).toBe(salary);
    }
    act(() => editor().finish());
    act(() => editor().edit({ salary: 130_000 }, 'salary'));
    act(() => editor().undo!());
    expect(editor().workspace.salary).toBe(120_000);
    expect(loadWorkspace(window.localStorage)).toEqual(editor().workspace);
    act(() => editor().undo!());
    expect(editor().workspace).toEqual(initial);
    expect(editor().undo).toBeUndefined();
    act(() => editor().redo!());
    act(() => editor().redo!());
    expect(editor().workspace.salary).toBe(130_000);
    expect(loadWorkspace(window.localStorage)).toEqual(editor().workspace);
    expect(editor().redo).toBeUndefined();
  });

  it('starts a new step for a different field and drops redo when editing an earlier state', () => {
    const editor = mount();
    act(() => editor().edit({ salary: 150_000 }, 'salary'));
    act(() => editor().edit({ cushion: 975 }, 'cushion'));
    act(() => editor().undo!());
    expect(editor().workspace.salary).toBe(150_000);
    expect(editor().workspace.cushion).toBe(createWorkspace().cushion);
    expect(editor().redo).toBeDefined();
    act(() => editor().edit({ earner: 2 }));
    expect(editor().redo).toBeUndefined();
    expect(loadWorkspace(window.localStorage)).toEqual(editor().workspace);
  });

  it('bounds history to the 40 most recent edits', () => {
    const editor = mount();
    act(() => {
      for (let cushion = 1; cushion <= 45; cushion++) editor().edit({ cushion });
    });
    for (let i = 0; i < 40; i++) act(() => editor().undo!());
    expect(editor().workspace.cushion).toBe(5);
    expect(editor().undo).toBeUndefined();
    expect(loadWorkspace(window.localStorage).cushion).toBe(5);
  });
});

describe('workspace persistence', () => {
  it('keeps the original keys unchanged across import, edits, reset, undo and reload', () => {
    const storage = window.localStorage;
    const original = {
      'home-affordability-inputs': JSON.stringify({ hhi_annual: 204_000, living_expenses_monthly: 4_820 }),
      'home-affordability-grid-config': JSON.stringify({ surplus_threshold: 780 }),
      'home-affordability-purchase-plan': JSON.stringify({ enabled: true, available_cash: 0 }),
      'home-affordability-input-review': JSON.stringify('reviewed'),
      'home-affordability-income-range': JSON.stringify({ dependable1: 180_000, lower1: 102_000, dependable2: 0, lower2: 0 }),
    };
    for (const [key, value] of Object.entries(original)) storage.setItem(key, value);
    const writes = vi.spyOn(Storage.prototype, 'setItem');
    const editor = mount();
    expect(writes).not.toHaveBeenCalled();
    expect(editor().workspace).toMatchObject({ salary: 102_000, cushion: 780, example: false });
    act(() => editor().edit({ floorsByScenario: { manual: { living: 4_320 } }, salary: 0 }));
    const custom = editor().workspace;
    act(() => editor().edit(createWorkspace()));
    expect(loadWorkspace(storage)).toEqual(createWorkspace());
    act(() => editor().undo!());
    expect(loadWorkspace(storage)).toEqual(custom);
    act(() => root.render(null));
    writes.mockClear();
    const reopened = mount();
    expect(reopened().workspace).toEqual(custom);
    expect(reopened().undo).toBeUndefined();
    expect(reopened().redo).toBeUndefined();
    expect(writes).not.toHaveBeenCalled();
    for (const [key, value] of Object.entries(original)) expect(storage.getItem(key)).toBe(value);
  });

  it('keeps unsaved changes in memory and retries the full budget after a quota error', () => {
    const editor = mount();
    act(() => editor().edit({ cushion: 750 }));
    const previous = editor().workspace;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
      throw new DOMException('Full', 'QuotaExceededError');
    });
    act(() => editor().edit({ salary: 87_000 }));
    expect(editor().saved).toBe(false);
    expect(editor().workspace.salary).toBe(87_000);
    expect(loadWorkspace(window.localStorage)).toEqual(previous);
    act(() => editor().edit({ cushion: 1_850 }));
    expect(editor().saved).toBe(true);
    expect(loadWorkspace(window.localStorage)).toEqual({ ...previous, salary: 87_000, cushion: 1_850 });
  });

  it('never writes after a failed read, even if storage later becomes accessible', () => {
    const storage = window.localStorage;
    const previous = { ...createWorkspace(), example: false, salary: 93_000 };
    saveWorkspace(storage, previous);
    const writes = vi.spyOn(Storage.prototype, 'setItem');
    const reads = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('Blocked', 'SecurityError');
    });
    const editor = mount();
    expect(editor().saved).toBe(false);
    expect(editor().workspace).toEqual(createWorkspace());
    reads.mockRestore();
    act(() => editor().edit({ salary: 104_000 }));
    expect(editor().workspace.salary).toBe(104_000);
    act(() => editor().undo!());
    expect(editor().saved).toBe(false);
    expect(writes).not.toHaveBeenCalled();
    expect(loadWorkspace(storage)).toEqual(previous);
  });
});
