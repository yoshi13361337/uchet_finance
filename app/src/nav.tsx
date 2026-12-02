import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import type { CatKind, OpType, PlanKind } from './model';

export type Tab = 'home' | 'ops' | 'analytics' | 'plan';
export type PlanSection = PlanKind | 'tags' | 'report';

export type Route =
  | { name: 'settings' }
  | { name: 'accounts' }
  | { name: 'account'; id?: string }
  | { name: 'categories'; kind: CatKind }
  | { name: 'category'; id?: string; kind: CatKind; parentId?: string | null }
  | { name: 'appearance' }
  | { name: 'homeEdit' }
  | { name: 'backup' }
  | { name: 'planSection'; section: PlanSection }
  | { name: 'planEdit'; kind: PlanKind; id?: string }
  | { name: 'planDetail'; id: string }
  | { name: 'planRecord'; id: string }
  | { name: 'planSchedule'; id: string }
  | { name: 'planTag'; tag: string; from: string; to: string };

export type SheetState =
  | { kind: 'op'; id?: string; type?: OpType; accountId?: string; date?: string }
  | { kind: 'adjust'; accountId: string };

export interface OpsFilter {
  accountId?: string;
  categoryId?: string;
}

interface ToastState {
  text: string;
  undo?: () => void;
}

interface NavApi {
  tab: Tab;
  setTab: (t: Tab) => void;
  stack: Route[];
  push: (r: Route) => void;
  pop: () => void;
  sheet: SheetState | null;
  openSheet: (s: SheetState) => void;
  closeSheet: () => void;
  toast: ToastState | null;
  showToast: (t: ToastState) => void;
  hideToast: () => void;
  opsFilter: OpsFilter;
  setOpsFilter: (f: OpsFilter) => void;
}

const Ctx = createContext<NavApi | null>(null);

export function useNav() {
  const v = useContext(Ctx);
  if (!v) throw new Error('NavProvider missing');
  return v;
}

export function NavProvider({ children }: { children: ReactNode }) {
  const [tab, setTabState] = useState<Tab>(() => window.location.hash === '#plan' ? 'plan' : 'home');
  const [stack, setStack] = useState<Route[]>([]);
  const [sheet, setSheet] = useState<SheetState | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [opsFilter, setOpsFilter] = useState<OpsFilter>({});
  const timer = useRef<number | undefined>(undefined);

  const setTab = useCallback((t: Tab) => {
    if (location.hash === '#plan' && t !== 'plan') history.replaceState(null, '', location.pathname + location.search);
    setStack([]);
    setTabState(t);
    window.scrollTo(0, 0);
  }, []);
  const push = useCallback((r: Route) => {
    setStack((s) => [...s, r]);
    window.scrollTo(0, 0);
  }, []);
  const pop = useCallback(() => {
    setStack((s) => s.slice(0, -1));
    window.scrollTo(0, 0);
  }, []);
  const openSheet = useCallback((s: SheetState) => setSheet(s), []);
  const closeSheet = useCallback(() => setSheet(null), []);
  const hideToast = useCallback(() => setToast(null), []);
  const showToast = useCallback((t: ToastState) => {
    window.clearTimeout(timer.current);
    setToast(t);
    timer.current = window.setTimeout(() => setToast(null), 5000);
  }, []);

  const api = useMemo(
    () => ({ tab, setTab, stack, push, pop, sheet, openSheet, closeSheet, toast, showToast, hideToast, opsFilter, setOpsFilter }),
    [tab, setTab, stack, push, pop, sheet, openSheet, closeSheet, toast, showToast, hideToast, opsFilter],
  );
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}
