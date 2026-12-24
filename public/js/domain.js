export const categories = {
  groceries: { label: 'Продукты', icon: 'basket', color: '#b0a0ff', soft: '#332a50' },
  housing: { label: 'Жильё', icon: 'home', color: '#ffce62', soft: '#453723' },
  transport: { label: 'Транспорт', icon: 'train', color: '#83b4ff', soft: '#25374e' },
  dining: { label: 'Кафе', icon: 'cup', color: '#ff9b80', soft: '#4a2d28' },
  leisure: { label: 'Досуг', icon: 'spark', color: '#8de0c8', soft: '#224139' },
  shopping: { label: 'Покупки', icon: 'bag', color: '#ed9ed8', soft: '#452d40' },
  health: { label: 'Здоровье', icon: 'heart', color: '#a2db86', soft: '#304029' },
  other: { label: 'Прочее', icon: 'dots', color: '#acb8ca', soft: '#343943' },
  salary: { label: 'Зарплата', icon: 'wallet', color: '#91e4b7', soft: '#243e31' },
  freelance: { label: 'Подработка', icon: 'spark', color: '#91e4b7', soft: '#243e31' },
  gift: { label: 'Подарки', icon: 'gift', color: '#91e4b7', soft: '#243e31' },
  'other-income': { label: 'Прочие доходы', icon: 'dots', color: '#91e4b7', soft: '#243e31' },
};

export const expenseCategories = ['groceries', 'housing', 'transport', 'dining', 'leisure', 'shopping', 'health', 'other'];
export const incomeCategories = ['salary', 'freelance', 'gift', 'other-income'];
export const categoriesFor = (type) => type === 'income' ? incomeCategories : expenseCategories;
export const maxAmount = 100_000_000_00;
const currency = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', minimumFractionDigits: 0, maximumFractionDigits: 2 });
const monthFormatter = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric' });
const dayFormatter = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' });
const pad = (value) => String(value).padStart(2, '0');

export const money = (kopecks) => currency.format(kopecks / 100);
export const monthLabel = (month) => monthFormatter.format(new Date(month + '-01T12:00:00')).replace(/\s*г\.$/, '');
export const dayLabel = (date) => dayFormatter.format(new Date(date + 'T12:00:00')).replace('.', '');
export const today = (date = new Date()) => [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-');
export const monthOf = (date) => date.slice(0, 7);
export const currentMonth = () => monthOf(today());

export function shiftMonth(month, offset) {
  const date = new Date(month + '-01T12:00:00');
  date.setMonth(date.getMonth() + offset);
  return monthOf(today(date));
}

export function parseAmount(raw) {
  const normalized = String(raw ?? '').trim().replace(/\s/g, '').replace(',', '.');
  if (!/^\d{1,9}(?:\.\d{1,2})?$/.test(normalized)) return null;
  const [whole, fraction = ''] = normalized.split('.');
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return amount > 0 && amount <= maxAmount ? amount : null;
}

export function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < '1900-01-01' || value > '2100-12-31') return false;
  const date = new Date(value + 'T12:00:00');
  return !Number.isNaN(date.getTime()) && today(date) === value;
}

export function validateTransaction(fields) {
  const { type, category, date } = fields;
  const title = String(fields.title ?? '').trim();
  const amount = parseAmount(fields.amount);
  const errors = {};
  if (!title || title.length > 80) errors.title = 'Введите название от 1 до 80 символов.';
  if (amount === null) errors.amount = 'Введите сумму от 0,01 до 100 000 000 ₽, до двух знаков после запятой.';
  if (!validDate(date)) errors.date = 'Укажите дату с 1900 по 2100 год.';
  if (!['expense', 'income'].includes(type) || !categoriesFor(type).includes(category)) errors.category = 'Выберите категорию операции.';
  return { errors, value: { title, amount, date, category, type } };
}

export function periodRows(transactions, month) {
  return transactions.filter((row) => row.date.startsWith(month + '-'));
}

export function totals(rows) {
  let income = 0;
  let expense = 0;
  const byCategory = {};
  for (const row of rows) {
    if (row.type === 'income') income += row.amount;
    else {
      expense += row.amount;
      byCategory[row.category] = (byCategory[row.category] ?? 0) + row.amount;
    }
  }
  return { income, expense, balance: income - expense, byCategory };
}

export function ledgerRows(rows, { query = '', type = 'all', category = 'all', sort = 'date' } = {}) {
  const search = query.trim().toLocaleLowerCase('ru');
  const compare = (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt || b.id.localeCompare(a.id);
  return rows.filter((row) =>
    (type === 'all' || row.type === type) &&
    (category === 'all' || row.category === category) &&
    (!search || row.title.toLocaleLowerCase('ru').includes(search) ||
      categories[row.category].label.toLocaleLowerCase('ru').includes(search))
  ).sort((a, b) => {
    if (sort === 'amount') return b.amount - a.amount || compare(a, b);
    if (sort === 'oldest') return -compare(a, b);
    return compare(a, b);
  });
}

export function weekTotals(rows, month) {
  const [year, part] = month.split('-').map(Number);
  const days = new Date(year, part, 0).getDate();
  const buckets = Array.from({ length: 5 }, (_, i) => ({
    label: (i * 7 + 1) + '–' + Math.min(i * 7 + 7, days),
    income: 0,
    expense: 0,
  })).slice(0, Math.ceil(days / 7));
  for (const row of rows) buckets[Math.floor((Number(row.date.slice(-2)) - 1) / 7)][row.type] += row.amount;
  return buckets;
}

export function templateLimits(plan, amount, existing) {
  const taken = new Set(existing.map((budget) => budget.category));
  return plan.allocations.map(({ category, percent }) => ({
    category,
    percent,
    limit: amount === null ? 0 : Math.floor(amount * percent / 100),
    exists: taken.has(category),
  }));
}
