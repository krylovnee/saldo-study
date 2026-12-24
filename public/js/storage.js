import { categoriesFor, currentMonth, maxAmount, shiftMonth, today, validDate } from './domain.js';

export const STORAGE_KEY = 'saldo-finance:v1';

const demoRows = [
  [1, 'Зарплата', 'salary', 78000, 'income'],
  [2, 'Аренда квартиры', 'housing', 24000],
  [4, 'Продукты на неделю', 'groceries', 3240],
  [6, 'Проездной', 'transport', 1800],
  [8, 'Обед с друзьями', 'dining', 2150],
  [10, 'Пополнение запасов', 'groceries', 4760],
  [12, 'Подписка на музыку', 'leisure', 299],
  [15, 'Оплата проекта', 'freelance', 12500, 'income'],
  [16, 'Заказ в магазине', 'shopping', 5830],
  [18, 'Покупки к ужину', 'groceries', 2690],
  [20, 'Билеты в кино', 'leisure', 1240],
  [21, 'Такси домой', 'transport', 870],
  [23, 'Кофе и десерт', 'dining', 640],
  [24, 'Продукты', 'groceries', 1860],
];

export function initialState(month = currentMonth()) {
  const stamp = Date.now();
  const previous = shiftMonth(month, -1);
  const transactions = [month, previous].flatMap((period, periodIndex) => {
    const lastDay = periodIndex === 0 && period === currentMonth() ? Number(today().slice(-2)) : 31;
    return demoRows.map(([day, title, category, amount, type = 'expense'], index) => ({
      id: 'demo-' + periodIndex + '-' + index,
      title,
      category,
      type,
      amount: (periodIndex === 0 ? amount : Math.round(amount * (type === 'income' ? 0.94 : 1.12))) * 100,
      date: period + '-' + String(Math.min(day, lastDay)).padStart(2, '0'),
      createdAt: stamp + index,
      demo: true,
    }));
  });
  const budgets = [['groceries', 15000], ['housing', 24000], ['dining', 4500], ['transport', 3500]]
    .map(([category, limit]) => ({ month, category, limit: limit * 100, demo: true }));
  return { version: 1, month, transactions, budgets };
}

export function restoreDemoData(state) {
  const demo = initialState();
  const transactionIds = new Set(state.transactions.map(({ id }) => id));
  const budgetKeys = new Set(state.budgets.map(({ month, category }) => month + ':' + category));
  return {
    month: demo.month,
    transactions: [...state.transactions, ...demo.transactions.filter(({ id }) => !transactionIds.has(id))],
    budgets: [...state.budgets, ...demo.budgets.filter(({ month, category }) => !budgetKeys.has(month + ':' + category))],
  };
}

const validMonth = (month) => typeof month === 'string' && /^\d{4}-\d{2}$/.test(month) && validDate(month + '-01');
const validAmount = (value) => Number.isSafeInteger(value) && value > 0 && value <= maxAmount;

function decode(serialized) {
  const state = JSON.parse(serialized);
  if (state?.version !== 1 || !Array.isArray(state.transactions) || !Array.isArray(state.budgets)) {
    throw new Error('Unsupported storage format');
  }
  const ids = new Set();
  const limits = new Set();
  const transactions = state.transactions.filter((row) => {
    const valid = row && typeof row.id === 'string' && row.id && !ids.has(row.id) &&
      typeof row.title === 'string' && row.title.trim() && row.title.length <= 80 &&
      ['expense', 'income'].includes(row.type) && categoriesFor(row.type).includes(row.category) &&
      validDate(row.date) && validAmount(row.amount) && Number.isFinite(row.createdAt);
    if (valid) ids.add(row.id);
    return valid;
  });
  const budgets = state.budgets.filter((budget) => {
    const key = budget?.month + ':' + budget?.category;
    const valid = budget && validMonth(budget.month) && categoriesFor('expense').includes(budget.category) &&
      validAmount(budget.limit) && !limits.has(key);
    if (valid) limits.add(key);
    return valid;
  });
  const issues = transactions.length !== state.transactions.length || budgets.length !== state.budgets.length;
  return { state: { version: 1, month: validMonth(state.month) ? state.month : currentMonth(), transactions, budgets }, issues };
}

export function readState(storage) {
  try {
    const serialized = storage.getItem(STORAGE_KEY);
    if (serialized !== null) {
      const result = decode(serialized);
      return {
        state: result.state,
        warning: result.issues ? 'Часть записей пропущена из-за неверного формата данных.' : '',
      };
    }
    const state = initialState();
    saveState(storage, state);
    return { state, warning: '' };
  } catch {
    return {
      state: { version: 1, month: currentMonth(), transactions: [], budgets: [] },
      warning: 'Не удалось прочитать данные браузера. Проверьте доступ к локальному хранилищу.',
    };
  }
}

export function saveState(storage, state) {
  storage.setItem(STORAGE_KEY, JSON.stringify(state));
}
