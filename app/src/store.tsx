import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import * as db from './db';
import {
  type Account, type Backup, type Category, type Operation, type Settings,
  DEFAULT_SETTINGS, defaultAccounts, defaultCategories,
} from './model';
import { today } from './format';

interface State {
  ready: boolean;
  accounts: Account[];
  categories: Category[];
  operations: Operation[];
  settings: Settings;
}

interface Api extends State {
  balances: Map<string, number>;
  total: number;
  catById: Map<string, Category>;
  accById: Map<string, Account>;
  saveOp: (op: Operation) => Promise<void>;
  restoreOp: (op: Operation) => Promise<void>;
  saveOpNote: (id: string, note: string) => Promise<void>;
  deleteOp: (id: string) => Promise<Operation | undefined>;
  saveAccount: (a: Account) => Promise<void>;
  saveCategory: (c: Category) => Promise<void>;
  updateSettings: (patch: Partial<Settings>) => Promise<void>;
  importBackup: (b: Backup) => Promise<void>;
  exportBackup: () => Promise<Backup>;
  changePlan: (change: db.PlanChange) => Promise<void>;
  resetAll: () => Promise<void>;
}

const Ctx = createContext<Api | null>(null);

export function useStore(): Api {
  const v = useContext(Ctx);
  if (!v) throw new Error('StoreProvider missing');
  return v;
}

export function computeBalances(accounts: Account[], ops: Operation[], upTo: string) {
  const m = new Map<string, number>();
  for (const a of accounts) m.set(a.id, a.initial);
  const add = (id: string | undefined, v: number) => {
    if (!id || !m.has(id)) return;
    m.set(id, (m.get(id) || 0) + v);
  };
  for (const o of ops) {
    if (o.date > upTo) continue;
    if (o.type === 'expense') add(o.accountId, -o.amount);
    else if (o.type === 'income') add(o.accountId, o.amount);
    else if (o.type === 'adjust') add(o.accountId, o.amount);
    else if (o.type === 'transfer') {
      add(o.accountId, -(o.amount + (o.fee || 0)));
      add(o.toAccountId, o.amount);
    }
  }
  return m;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [s, setS] = useState<State>({ ready: false, accounts: [], categories: [], operations: [], settings: DEFAULT_SETTINGS });

  const channel = useRef<BroadcastChannel | null>(null);
  const loadVersion = useRef(0);

  const refresh = useCallback(async () => {
    const version = ++loadVersion.current;
    const data = await db.loadAll();
    if (loadVersion.current === version) setS({ ready: true, ...data });
  }, []);

  useEffect(() => {
    let active = true;
    const connection = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('uchet-data') : null;
    channel.current = connection;
    const reload = () => { void refresh(); };
    connection?.addEventListener('message', reload);
    window.addEventListener('focus', reload);
    void db.initialize().then(() => {
      if (active) {
        reload();
        void db.requestPersist();
      }
    });
    return () => {
      active = false;
      connection?.close();
      channel.current = null;
      window.removeEventListener('focus', reload);
    };
  }, [refresh]);

  const committed = useCallback(async () => {
    channel.current?.postMessage('changed');
    await refresh();
  }, [refresh]);

  const saveOp = useCallback(async (op: Operation) => {
    await db.put('operations', op);
    await committed();
  }, [committed]);

  const deleteOp = useCallback(async (id: string) => {
    const removed = await db.deleteOperation(id);
    await committed();
    return removed;
  }, [committed]);

  const restoreOp = useCallback(async (op: Operation) => {
    await db.restoreOperation(op);
    await committed();
  }, [committed]);

  const saveOpNote = useCallback(async (id: string, note: string) => {
    await db.saveOperationNote(id, note);
    await committed();
  }, [committed]);

  const saveAccount = useCallback(async (a: Account) => {
    await db.put('accounts', a);
    await committed();
  }, [committed]);

  const saveCategory = useCallback(async (c: Category) => {
    await db.put('categories', c);
    await committed();
  }, [committed]);

  const updateSettings = useCallback(async (patch: Partial<Settings>) => {
    await db.patchSettings(patch);
    await committed();
  }, [committed]);

  const changePlan = useCallback(async (change: db.PlanChange) => {
    try {
      await db.changePlan(change);
    } catch (error) {
      await refresh();
      throw error;
    }
    await committed();
  }, [committed, refresh]);

  const importBackup = useCallback(async (b: Backup) => {
    const settings = { ...DEFAULT_SETTINGS, ...b.settings, onboarded: true };
    await db.replaceAll({ accounts: b.accounts, categories: b.categories, operations: b.operations, settings });
    await committed();
  }, [committed]);

  const resetAll = useCallback(async () => {
    await db.replaceAll({
      accounts: defaultAccounts(), categories: defaultCategories(), operations: [], settings: DEFAULT_SETTINGS,
    });
    await committed();
  }, [committed]);

  const api = useMemo<Api>(() => {
    const balances = computeBalances(s.accounts, s.operations, today());
    const total = s.accounts.filter((a) => !a.archived && a.inTotal).reduce((t, a) => t + (balances.get(a.id) || 0), 0);
    return {
      ...s,
      balances,
      total,
      catById: new Map(s.categories.map((c) => [c.id, c])),
      accById: new Map(s.accounts.map((a) => [a.id, a])),
      saveOp, deleteOp, restoreOp, saveOpNote, saveAccount, saveCategory, updateSettings, importBackup, resetAll, changePlan,
      exportBackup: async () => ({
        app: 'uchet', version: 1, exportedAt: new Date().toISOString(),
        ...await db.loadAll(),
      }),
    };
  }, [s, saveOp, deleteOp, restoreOp, saveOpNote, saveAccount, saveCategory, updateSettings, importBackup, resetAll, changePlan]);

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}
