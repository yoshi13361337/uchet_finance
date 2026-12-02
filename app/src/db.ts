// Хранилище в IndexedDB браузера: данные лежат только на устройстве.
import { openDB, type IDBPDatabase } from 'idb';
import { DEFAULT_SETTINGS, defaultAccounts, defaultCategories, uid, type Account, type Category, type Operation, type Plan, type Settings } from './model';
import { nowTime, today } from './format';
import { monthlyDate, remaining } from './plans';

const DB_NAME = 'uchet';
const DB_VERSION = 1;

type Store = 'accounts' | 'categories' | 'operations' | 'meta';

let dbp: Promise<IDBPDatabase> | null = null;

function db() {
  if (!dbp) {
    dbp = openDB(DB_NAME, DB_VERSION, {
      upgrade(d) {
        if (!d.objectStoreNames.contains('accounts')) d.createObjectStore('accounts', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('categories')) d.createObjectStore('categories', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('operations')) d.createObjectStore('operations', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('meta')) d.createObjectStore('meta');
      },
    });
  }
  return dbp;
}

export async function loadAll() {
  const d = await db();
  const tx = d.transaction(['meta', 'accounts', 'categories', 'operations']);
  const [accounts, categories, operations, settings] = await Promise.all([
    tx.objectStore('accounts').getAll() as Promise<Account[]>,
    tx.objectStore('categories').getAll() as Promise<Category[]>,
    tx.objectStore('operations').getAll() as Promise<Operation[]>,
    tx.objectStore('meta').get('settings') as Promise<Settings | undefined>,
    tx.done,
  ]);
  return { accounts, categories, operations, settings: { ...DEFAULT_SETTINGS, ...settings } };
}

export async function initialize() {
  const d = await db();
  const tx = d.transaction(['meta', 'accounts', 'categories'], 'readwrite');
  const meta = tx.objectStore('meta');
  if (!(await meta.get('settings'))) {
    const accounts = tx.objectStore('accounts');
    const categories = tx.objectStore('categories');
    const [accountCount, categoryCount] = await Promise.all([accounts.count(), categories.count()]);
    await Promise.all([
      ...(!accountCount ? defaultAccounts().map((a) => accounts.add(a)) : []),
      ...(!categoryCount ? defaultCategories().map((c) => categories.add(c)) : []),
      meta.add(DEFAULT_SETTINGS, 'settings'),
    ]);
  }
  await tx.done;
}

export async function put(store: Exclude<Store, 'meta'>, value: Account | Category | Operation) {
  const d = await db();
  await d.put(store, value);
}

async function operationTransaction<T>(work: (tx: Awaited<ReturnType<typeof operationTx>>) => Promise<T>) {
  const tx = await operationTx();
  try {
    const result = await work(tx);
    await tx.done;
    return result;
  } catch (error) {
    try { tx.abort(); } catch { /* транзакция уже завершилась */ }
    await tx.done.catch(() => {});
    throw error;
  }
}

async function operationTx() {
  const d = await db();
  return d.transaction(['meta', 'operations', 'accounts', 'categories'], 'readwrite');
}

async function adjustLinkedOperation(tx: Awaited<ReturnType<typeof operationTx>>, op: Operation, direction: 1 | -1) {
  const link = op.planLink;
  if (!link) return;
  const meta = tx.objectStore('meta');
  const settings = (await meta.get('settings')) as Settings;
  const plans = settings.plans ?? [];
  const plan = plans.find((p) => p.id === link.id);
  if (!plan) return;
  if (plan.kind !== link.kind) throw new Error('Вид связанной записи изменился.');
  let patch: Partial<Plan>;
  if (link.kind === 'regular') {
    const due = link.due ?? op.date;
    const next = monthlyDate(due, 1, plan.anchor);
    if (plan.date !== (direction === -1 ? next : due)) {
      throw new Error('Дата регулярного платежа уже изменилась.');
    }
    patch = { date: direction === -1 ? due : next };
  } else {
    const progress = (plan.progress ?? 0) + direction * op.amount;
    if (progress < 0 || progress > plan.amount) throw new Error('Сумма расходится с текущим остатком плана.');
    patch = { progress };
  }
  await meta.put({ ...settings, plans: plans.map((p) => p.id === plan.id ? { ...p, ...patch, revision: uid() } : p) }, 'settings');
}

export async function deleteOperation(id: string) {
  return operationTransaction(async (tx) => {
    const store = tx.objectStore('operations');
    const op = (await store.get(id)) as Operation | undefined;
    if (op) {
      await adjustLinkedOperation(tx, op, -1);
      await store.delete(id);
    }
    return op;
  });
}

export async function restoreOperation(op: Operation) {
  await operationTransaction(async (tx) => {
    const store = tx.objectStore('operations');
    if (await store.get(op.id)) throw new Error('Операция уже существует.');
    await adjustLinkedOperation(tx, op, 1);
    await store.add(op);
  });
}

export async function saveOperationNote(id: string, note: string) {
  await operationTransaction(async (tx) => {
    const store = tx.objectStore('operations');
    const op = (await store.get(id)) as Operation | undefined;
    if (!op) throw new Error('Операция удалена.');
    await store.put({ ...op, note, updatedAt: Date.now() });
  });
}

export async function patchSettings(patch: Partial<Settings>) {
  const d = await db();
  const tx = d.transaction('meta', 'readwrite');
  const current = await tx.store.get('settings');
  const settings = { ...DEFAULT_SETTINGS, ...current, ...patch } as Settings;
  await Promise.all([tx.store.put(settings, 'settings'), tx.done]);
}

export type PlanChange =
  | { action: 'save'; plan: Plan; previous?: Plan }
  | { action: 'delete'; previous: Plan }
  | { action: 'record'; previous: Plan; operationId: string; accountId: string; toAccountId?: string; amount?: number };

function checkedAmount(amount: number | undefined) {
  if (!amount || !Number.isSafeInteger(amount) || amount <= 0) throw new Error('Введите положительную сумму в рублях и копейках.');
  return amount;
}

const validDate = (date: string | undefined) => !!date && /^\d{4}-\d{2}-\d{2}$/.test(date);

export async function changePlan(change: PlanChange) {
  const d = await db();
  const tx = d.transaction(['meta', 'operations', 'accounts', 'categories'], 'readwrite');
  const meta = tx.objectStore('meta');
  const operations = tx.objectStore('operations');
  const activeAccount = async (id?: string) => {
    const account = id && await tx.objectStore('accounts').get(id) as Account | undefined;
    if (!account || account.archived) throw new Error('Выберите действующий счёт.');
  };
  const expenseCategory = async (id?: string) => {
    const category = id && await tx.objectStore('categories').get(id) as Category | undefined;
    if (!category || category.archived || category.kind !== 'expense') throw new Error('Выберите действующую категорию расходов.');
  };

  try {
    const settings = (await meta.get('settings')) as Settings;
    const plans = settings.plans ?? [];
    const shown = change.previous;
    const current = shown && plans.find((p) => p.id === shown.id);
    if (change.action === 'record' && await operations.get(change.operationId)) {
      await tx.done;
      return;
    }
    if (shown && (!current || current.revision !== shown.revision)) {
      throw new Error('Запись уже изменилась. Откройте её снова.');
    }

    let updated: Plan | undefined;
    if (change.action === 'save') {
      const proposed = change.plan;
      const isExpense = proposed.kind === 'template' || proposed.kind === 'regular';
      checkedAmount(proposed.amount);
      if (!current && plans.some((p) => p.id === proposed.id)) throw new Error('Запись уже сохранена.');
      if ((current?.progress ?? 0) > 0 && current?.kind === 'debt' && (current.direction === 'owed') !== (proposed.direction === 'owed')) {
        throw new Error('После погашения нельзя поменять направление долга.');
      }
      if (!proposed.name.trim() || proposed.amount < (current?.progress ?? 0)) throw new Error('Проверьте название и сумму.');
      if (proposed.kind === 'regular' && !validDate(proposed.date)) throw new Error('Укажите дату платежа.');
      if (proposed.kind === 'debt' && proposed.direction === 'loan' && (!validDate(proposed.firstDue) || !proposed.installment)) {
        throw new Error('Укажите первый взнос и дату для графика.');
      }
      if (proposed.kind === 'debt' && proposed.direction === 'loan') {
        const installment = checkedAmount(proposed.installment);
        if (!validDate(monthlyDate(proposed.firstDue!, Math.ceil(proposed.amount / installment) - 1))) {
          throw new Error('Увеличьте взнос, чтобы даты графика помещались в календарь.');
        }
      }
      if (isExpense) {
        await activeAccount(proposed.accountId);
        await expenseCategory(proposed.categoryId);
      } else if (proposed.kind === 'budget' && proposed.categoryId !== current?.categoryId && proposed.categoryId) {
        await expenseCategory(proposed.categoryId);
      }
      updated = { ...current, ...proposed, progress: current?.progress, revision: uid() };
      if (updated.kind === 'regular' && (!current?.anchor || updated.date !== current.date)) {
        updated.anchor = Number(updated.date!.slice(-2));
      }
    } else if (change.action === 'record' && current) {
      const accountId = change.accountId;
      await activeAccount(accountId);
      const now = Date.now();
      const op: Operation = {
        id: change.operationId, type: 'expense', amount: current.amount, accountId,
        date: today(), time: nowTime(), note: current.name, excluded: false,
        createdAt: now, updatedAt: now,
      };
      switch (current.kind) {
        case 'template':
        case 'regular':
          await expenseCategory(current.categoryId);
          op.categoryId = current.categoryId;
          if (current.kind === 'regular') {
            if (!current.date || current.date > op.date) throw new Error('Дата платежа ещё не наступила.');
            op.date = current.date;
            op.id = `plan:${current.id}:${current.date}`;
            if (await operations.get(op.id)) throw new Error('Платёж за эту дату уже записан.');
            op.planLink = { id: current.id, kind: 'regular', due: current.date };
            const nextDate = monthlyDate(current.date, 1, current.anchor);
            updated = { ...current, date: nextDate, anchor: current.anchor ?? Number(current.date.slice(-2)), revision: uid() };
          } else {
            updated = current;
          }
          break;
        case 'debt':
        case 'goal': {
          const amount = checkedAmount(change.amount);
          if (amount > remaining(current)) throw new Error('Сумма превышает остаток.');
          op.amount = amount;
          op.excluded = true;
          op.planLink = { id: current.id, kind: current.kind };
          if (current.kind === 'goal') {
            if (change.toAccountId === accountId) throw new Error('Выберите разные счета.');
            await activeAccount(change.toAccountId);
            op.type = 'transfer';
            op.toAccountId = change.toAccountId;
          } else {
            op.type = current.direction === 'owed' ? 'income' : 'expense';
          }
          updated = { ...current, progress: (current.progress ?? 0) + amount, revision: uid() };
          break;
        }
        default: throw new Error('Для этой записи нет операции.');
      }
      await operations.add(op);
    }

    const next = current
      ? plans.flatMap((p) => p.id !== current.id ? [p] : updated ? [updated] : [])
      : updated ? [...plans, updated] : plans;
    await Promise.all([meta.put({ ...settings, plans: next }, 'settings'), tx.done]);
  } catch (error) {
    try { tx.abort(); } catch { /* транзакция уже завершилась */ }
    await tx.done.catch(() => {});
    throw error;
  }
}

export async function replaceAll(data: { accounts: Account[]; categories: Category[]; operations: Operation[]; settings: Settings }) {
  await operationTransaction(async (tx) => {
    await Promise.all([
      tx.objectStore('accounts').clear(),
      tx.objectStore('categories').clear(),
      tx.objectStore('operations').clear(),
    ]);
    await Promise.all([
      ...data.accounts.map((a) => tx.objectStore('accounts').add(a)),
      ...data.categories.map((c) => tx.objectStore('categories').add(c)),
      ...data.operations.map((o) => tx.objectStore('operations').add(o)),
      tx.objectStore('meta').put(data.settings, 'settings'),
    ]);
  });
}

// Просим браузер не удалять данные при нехватке места.
export async function requestPersist(): Promise<boolean> {
  try {
    if (navigator.storage && navigator.storage.persist) {
      if (await navigator.storage.persisted()) return true;
      return await navigator.storage.persist();
    }
  } catch {
    /* не поддерживается */
  }
  return false;
}
