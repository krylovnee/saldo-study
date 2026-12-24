import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ledgerRows, monthOf, parseAmount, periodRows, shiftMonth, templateLimits, totals, validDate, validateTransaction, weekTotals,
} from '../public/js/domain.js';
import { initialState, readState, restoreDemoData, saveState, STORAGE_KEY } from '../public/js/storage.js';
import { resolveRequest } from '../server/http.js';
import { loadTemplates } from '../public/js/api.js';

const record = {
  id: 'one',
  title: '<b>Продукты</b>',
  type: 'expense',
  category: 'groceries',
  amount: 125055,
  date: '2024-02-29',
  createdAt: 1,
};
const income = {
  id: 'two',
  title: 'Премия',
  type: 'income',
  category: 'salary',
  amount: 300000,
  date: '2024-02-01',
  createdAt: 2,
};

test('корректный ввод сохраняет копейки и текст названия', () => {
  const result = validateTransaction({ ...record, amount: '1 250,55' });
  assert.deepEqual(result.errors, {});
  assert.equal(result.value.amount, record.amount);
  assert.equal(result.value.title, record.title);
  assert.equal(parseAmount('0,01'), 1);
  assert.equal(parseAmount('100000000'), 10_000_000_000);
});

test('валидация отклоняет дату, пустой заголовок, неверную категорию и сумму', () => {
  const result = validateTransaction({ title: ' ', amount: '-5', date: '2024-02-30', type: 'income', category: 'housing' });
  assert.deepEqual(Object.keys(result.errors).sort(), ['amount', 'category', 'date', 'title']);
  for (const raw of ['', '0', '1e3', '8.123', '100000000.01', '10,0.5']) assert.equal(parseAmount(raw), null);
  assert.equal(validDate('2023-02-29'), false);
  assert.equal(validDate('2024-02-29'), true);
});

test('месяц, баланс и недели используют одни и те же операции', () => {
  const rows = periodRows([record, income, { ...record, date: '2024-03-01' }], '2024-02');
  assert.equal(rows.length, 2);
  assert.deepEqual(totals(rows), { income: 300000, expense: 125055, balance: 174945, byCategory: { groceries: 125055 } });
  assert.equal(weekTotals(rows, '2024-02')[4].expense, record.amount);
  assert.equal(weekTotals([], '2023-02').length, 4);
  assert.equal(shiftMonth('2025-01', -1), '2024-12');
  assert.equal(monthOf(record.date), '2024-02');
});

test('поиск, фильтрация и сортировка журнала', () => {
  assert.deepEqual(ledgerRows([record, income], { query: 'ПРОДУКТЫ', type: 'expense' }), [record]);
  assert.deepEqual(ledgerRows([record, income], { category: 'salary' }), [income]);
  assert.deepEqual(ledgerRows([record, income], { sort: 'amount' }), [income, record]);
  assert.deepEqual(ledgerRows([record, income], { sort: 'date' }), [record, income]);
  assert.deepEqual(ledgerRows([record, income], { query: 'Поезд' }), []);
});

test('хранилище восстанавливает состояние и пропускает повреждённые записи', () => {
  const map = new Map();
  const storage = { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, value) };
  assert.ok(readState(storage).state.transactions.some((entry) => entry.demo));
  assert.ok(initialState('2024-02').transactions.every((entry) => validDate(entry.date)));
  const state = { version: 1, month: '2024-02', transactions: [record], budgets: [{ month: '2024-02', category: 'groceries', limit: 150000 }] };
  saveState(storage, state);
  assert.deepEqual(readState(storage), { state, warning: '' });
  saveState(storage, { ...state, transactions: [record, { ...record, id: 'broken', amount: '0' }] });
  assert.deepEqual(readState(storage).state.transactions, [record]);
  assert.match(readState(storage).warning, /пропущена/);
  map.set(STORAGE_KEY, '{bad');
  assert.match(readState(storage).warning, /Не удалось/);
  assert.equal(readState(storage).state.transactions.length, 0);

  const demo = initialState();
  const ownBudget = { ...demo.budgets[0], limit: 222000, demo: false };
  const ownRecord = { ...record, id: demo.transactions[0].id };
  const restored = restoreDemoData({ ...state, transactions: [ownRecord], budgets: [ownBudget] });
  assert.equal(restored.month, demo.month);
  assert.equal(restored.transactions.length, demo.transactions.length);
  assert.equal(restored.budgets.length, demo.budgets.length);
  assert.deepEqual(restored.transactions[0], ownRecord);
  assert.deepEqual(restored.budgets[0], ownBudget);
  assert.deepEqual(restoreDemoData(restored), restored);
  saveState(storage, { version: 1, ...restored });
  assert.deepEqual(readState(storage).state, { version: 1, ...restored });
});

test('шаблон рассчитывает лимиты в копейках и отмечает занятые категории', () => {
  const plan = { allocations: [{ category: 'groceries', percent: 18 }, { category: 'housing', percent: 35 }] };
  assert.deepEqual(templateLimits(plan, 1000001, [{ category: 'groceries' }]), [
    { category: 'groceries', percent: 18, limit: 180000, exists: true },
    { category: 'housing', percent: 35, limit: 350000, exists: false },
  ]);
});

test('REST-каталог отдаёт JSON, фильтрует поиск и поддерживает пустой результат', async () => {
  const response = await resolveRequest('GET', '/api/budget-templates');
  assert.equal(response.status, 200);
  assert.match(response.headers['Content-Type'], /^application\/json/);
  assert.equal(JSON.parse(response.body).items.length, 3);
  const filtered = await resolveRequest('GET', '/api/budget-templates?q=' + encodeURIComponent('ГИБКИЙ'));
  assert.deepEqual(JSON.parse(filtered.body).items.map(({ id }) => id), ['flexible']);
  const empty = await resolveRequest('GET', '/api/budget-templates?q=unknown');
  assert.deepEqual(JSON.parse(empty.body), { items: [] });
});

test('сервер возвращает 400, 404 и 405 и задаёт CSP', async () => {
  assert.equal((await resolveRequest('GET', '/api/budget-templates?q=' + 'x'.repeat(81))).status, 400);
  assert.equal((await resolveRequest('GET', '/api/no-resource')).status, 404);
  assert.equal((await resolveRequest('POST', '/api/budget-templates')).status, 405);
  const html = await resolveRequest('GET', '/');
  assert.equal(html.status, 200);
  assert.match(html.headers['Content-Security-Policy'], /default-src 'self'/);
  assert.match(String(html.body), /<title>Сальдо/);
  assert.equal((await resolveRequest('GET', '/package.json')).status, 404);
});

test('клиент повторяет запрос после ошибки и кэширует ответ', async (context) => {
  let calls = 0;
  context.mock.method(globalThis, 'fetch', async () => {
    calls += 1;
    return calls === 1 ? new Response('', { status: 503 }) : Response.json({ items: [] });
  });
  await assert.rejects(loadTemplates('нет совпадений'), /503/);
  await Promise.all([loadTemplates('нет совпадений'), loadTemplates('нет совпадений')]);
  assert.deepEqual(await loadTemplates('нет совпадений'), []);
  assert.equal(calls, 2);
});
