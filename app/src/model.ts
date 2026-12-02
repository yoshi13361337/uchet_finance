// Модель данных. Все суммы хранятся в копейках (целые числа), чтобы не было ошибок округления.

export type AccountType = 'card' | 'cash' | 'savings' | 'other';
export type OpType = 'expense' | 'income' | 'transfer' | 'adjust';
export type CatKind = 'expense' | 'income';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  color: string;
  initial: number; // начальный остаток, коп.
  inTotal: boolean; // учитывать в общем балансе
  archived: boolean;
  order: number;
}

export interface Category {
  id: string;
  name: string;
  kind: CatKind;
  color: string;
  icon: string;
  parentId: string | null; // подкатегория, если задан
  archived: boolean;
  order: number;
}

export type PlanKind = 'budget' | 'template' | 'regular' | 'debt' | 'goal' | 'asset';
export type DebtDirection = 'owe' | 'owed' | 'loan';

export interface Plan {
  id: string;
  kind: PlanKind;
  name: string;
  amount: number;
  accountId?: string;
  categoryId?: string;
  date?: string;
  anchor?: number;
  direction?: DebtDirection;
  progress?: number;
  installment?: number;
  firstDue?: string;
  revision?: string;
}

export interface Operation {
  id: string;
  type: OpType;
  amount: number; // коп., всегда > 0, кроме adjust (может быть отрицательной)
  accountId: string;
  toAccountId?: string; // для переводов
  fee?: number; // комиссия перевода, коп.
  categoryId?: string; // для расходов/доходов
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  note: string;
  excluded: boolean; // не учитывать в статистике
  createdAt: number;
  updatedAt: number;
  planLink?: { id: string; kind: 'regular' | 'debt' | 'goal'; due?: string };
}

export type HomeBlock = 'accounts' | 'month' | 'categories' | 'recent';

export interface Settings {
  theme: 'system' | 'light' | 'dark';
  accent: string;
  monthStart: number; // 1..28
  homeBlocks: HomeBlock[]; // показанные блоки по порядку
  lastBackup: number | null;
  onboarded: boolean;
  plans?: Plan[];
}

export const ACCENTS: { name: string; light: string; dark: string }[] = [
  { name: 'Синий', light: '#0060DF', dark: '#5AA2FF' },
  { name: 'Зелёный', light: '#1F8A3B', dark: '#4CD07D' },
  { name: 'Оранжевый', light: '#C25400', dark: '#FF9F45' },
  { name: 'Розовый', light: '#C81E52', dark: '#FF6B8E' },
  { name: 'Фиолетовый', light: '#8944AB', dark: '#C99BF0' },
  { name: 'Графит', light: '#3A3A3C', dark: '#E5E5EA' },
];

// Цвета для иконок-квадратов (белый глиф на цветном фоне, контраст ≥ 3:1).
export const SWATCHES = ['#E86A00', '#E0245E', '#007AFF', '#B7791F', '#FF3B30', '#AF52DE', '#5856D6', '#2A9D48', '#1E90A8', '#8E8E93'];

export const HOME_BLOCKS: { id: HomeBlock; name: string }[] = [
  { id: 'accounts', name: 'Счета' },
  { id: 'month', name: 'Итоги месяца' },
  { id: 'categories', name: 'Расходы по категориям' },
  { id: 'recent', name: 'Последние операции' },
];

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  accent: ACCENTS[0].name,
  monthStart: 1,
  homeBlocks: ['accounts', 'month', 'recent'],
  lastBackup: null,
  onboarded: false,
};

export function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

export function defaultAccounts(): Account[] {
  return [
    { id: uid(), name: 'Основная карта', type: 'card', color: '#007AFF', initial: 0, inTotal: true, archived: false, order: 0 },
    { id: uid(), name: 'Наличные', type: 'cash', color: '#2A9D48', initial: 0, inTotal: true, archived: false, order: 1 },
    { id: uid(), name: 'Накопительный', type: 'savings', color: '#AF52DE', initial: 0, inTotal: true, archived: false, order: 2 },
  ];
}

export function defaultCategories(): Category[] {
  const exp: [string, string, string][] = [
    ['Продукты', 'cart', '#E86A00'],
    ['Кафе', 'coffee', '#E0245E'],
    ['Транспорт', 'car', '#007AFF'],
    ['ЖКХ', 'bolt', '#B7791F'],
    ['Здоровье', 'aid', '#FF3B30'],
    ['Одежда', 'shirt', '#AF52DE'],
    ['Досуг', 'ticket', '#5856D6'],
    ['Связь', 'phone', '#1E90A8'],
    ['Подарки', 'gift', '#C81E52'],
    ['Прочее', 'dots', '#8E8E93'],
  ];
  const inc: [string, string, string][] = [
    ['Зарплата', 'briefcase', '#2A9D48'],
    ['Подработка', 'briefcase', '#007AFF'],
    ['Кэшбэк', 'coins', '#B7791F'],
    ['Проценты', 'percent', '#5856D6'],
    ['Подарки', 'gift', '#E0245E'],
    ['Возврат', 'return', '#1E90A8'],
    ['Прочее', 'dots', '#8E8E93'],
  ];
  const mk = (kind: CatKind) => (c: [string, string, string], i: number): Category => ({
    id: uid(), name: c[0], icon: c[1], color: c[2], kind, parentId: null, archived: false, order: i,
  });
  return [...exp.map(mk('expense')), ...inc.map(mk('income'))];
}

export interface Backup {
  app: 'uchet';
  version: 1;
  exportedAt: string;
  accounts: Account[];
  categories: Category[];
  operations: Operation[];
  settings: Settings;
}
