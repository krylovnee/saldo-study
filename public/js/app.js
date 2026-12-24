import {
  categories, categoriesFor, currentMonth, expenseCategories, incomeCategories, ledgerRows,
  monthLabel, monthOf, parseAmount, periodRows, shiftMonth, templateLimits, today, totals,
  validDate, validateTransaction,
} from './domain.js';
import { loadTemplates } from './api.js';
import { readState, restoreDemoData, saveState, STORAGE_KEY } from './storage.js';
import { paintIcons } from './icons.js';
import {
  $, element, empty, formError, option, renderBudgets, renderLedger, renderOverview,
  renderTemplateCards, renderTemplatePreview, reportErrors,
} from './view.js';

const pageInfo = {
  overview: ['Обзор', 'Доходы и расходы за выбранный месяц'],
  transactions: ['Операции', 'Доходы и расходы в одном журнале'],
  budgets: ['Бюджеты', 'Месячные лимиты и фактические расходы'],
  templates: ['Шаблоны', 'Готовые планы для распределения бюджета'],
};

const storage = {
  getItem: (key) => window.localStorage.getItem(key),
  setItem: (key, value) => window.localStorage.setItem(key, value),
};
const amountError = 'Введите сумму от 0,01 до 100 000 000 ₽, до двух знаков после запятой.';
const storageError = 'Не удалось сохранить изменения. Проверьте доступ к хранилищу браузера.';

const transactionDialog = $('#transaction-dialog');
const transactionForm = $('#transaction-form');
const budgetDialog = $('#budget-dialog');
const budgetForm = $('#budget-form');
const templateDialog = $('#template-dialog');
const templateForm = $('#template-form');
const confirmDialog = $('#confirm-dialog');
const confirmForm = $('#confirm-form');

let { state, warning } = readState(storage);
let page;
let editingTransaction;
let editingBudget;
let budgetMonth;
let activePlan;
let planMonth;
let confirmChange;
let toastTimer;
let filterTimer;
let catalogQuery = '';
let catalogRequest = 0;
let plans = [];
let catalogState = 'idle';

const selectedRows = () => periodRows(state.transactions, state.month);
const monthBudgets = (month = state.month) => state.budgets.filter((budget) => budget.month === month);

function showWarning() {
  const box = $('#storage-warning');
  box.textContent = warning;
  box.hidden = !warning;
}

function toast(message) {
  const status = $('#toast');
  clearTimeout(toastTimer);
  status.textContent = message;
  status.hidden = false;
  toastTimer = setTimeout(() => { status.hidden = true; }, 3400);
}

function commit(changes, form) {
  const next = { ...state, ...changes };
  try {
    saveState(storage, next);
  } catch {
    if (form) formError(form, storageError);
    else {
      warning = storageError;
      showWarning();
      renderMonth();
    }
    return false;
  }
  state = next;
  warning = '';
  showWarning();
  render();
  return true;
}

function renderMonth() {
  $('#month-label').textContent = monthLabel(state.month);
  $('#month-input').value = state.month;
  $('#previous-month').disabled = state.month <= '1900-01';
  $('#next-month').disabled = state.month >= '2100-12';
}

function renderTransactions() {
  const filters = {
    query: $('#transaction-search').value,
    type: $('#type-filter').value,
    category: $('#category-filter').value,
    sort: $('#sort-filter').value,
  };
  const rows = selectedRows();
  const result = ledgerRows(rows, filters);
  $('#transaction-count').textContent = 'Показано ' + result.length + ' из ' + rows.length;
  renderLedger($('#transaction-list'), result, {
    filtered: Boolean(filters.query.trim()) || filters.type !== 'all' || filters.category !== 'all',
  });
}

function renderCatalog() {
  const host = $('#template-results');
  host.setAttribute('aria-busy', String(catalogState === 'loading'));
  if (catalogState === 'loading') {
    const card = element('div', 'card status-card loading-state');
    const spinner = element('span', 'spinner');
    spinner.setAttribute('aria-hidden', 'true');
    card.append(spinner, element('p', '', 'Загружаем шаблоны…'));
    host.replaceChildren(card);
  } else if (catalogState === 'error') {
    const card = element('div', 'card status-card');
    card.append(empty('Не удалось загрузить шаблоны', 'Проверьте, что сервер приложения запущен, и повторите запрос.', 'alert'));
    const retry = element('button', 'button secondary', 'Повторить запрос');
    retry.type = 'button';
    retry.dataset.retry = 'true';
    card.append(retry);
    host.replaceChildren(card);
  } else if (catalogState === 'ready') {
    if (plans.length) host.replaceChildren(...renderTemplateCards(plans));
    else {
      const card = element('div', 'card status-card');
      card.append(empty('Шаблоны не найдены', 'Попробуйте другое слово или очистите поиск.', 'search'));
      host.replaceChildren(card);
    }
  }
}

async function fetchCatalog() {
  const request = ++catalogRequest;
  catalogState = 'loading';
  renderCatalog();
  try {
    const result = await loadTemplates(catalogQuery);
    if (request !== catalogRequest) return;
    plans = result;
    catalogState = 'ready';
  } catch {
    if (request !== catalogRequest) return;
    plans = [];
    catalogState = 'error';
  }
  renderCatalog();
}

function render() {
  renderMonth();
  const hasDemo = state.transactions.some(({ demo }) => demo) || state.budgets.some(({ demo }) => demo);
  $('#clear-demo').hidden = !hasDemo;
  $('#restore-demo').hidden = hasDemo;
  if (page === 'transactions') renderTransactions();
  else if (page === 'overview') {
    const rows = selectedRows();
    renderOverview(rows, totals(rows), state.month);
  } else if (page === 'budgets') {
    const budgets = monthBudgets();
    $('#add-budget').disabled = budgets.length >= expenseCategories.length;
    renderBudgets(budgets, totals(selectedRows()));
  }
}

function navigate(moveFocus = false) {
  const requested = location.hash.slice(1);
  page = Object.hasOwn(pageInfo, requested) ? requested : 'overview';
  const [title, description] = pageInfo[page];
  $('#page-title').textContent = title;
  $('#page-description').textContent = description;
  document.title = title + ' · Сальдо';
  for (const section of document.querySelectorAll('.page')) section.hidden = section.id !== 'page-' + page;
  for (const link of document.querySelectorAll('#navigation a')) {
    if (link.dataset.page === page) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  render();
  if (page === 'templates' && catalogState === 'idle') void fetchCatalog();
  if (moveFocus) {
    window.scrollTo(0, 0);
    $('#page-title').focus({ preventScroll: true });
  }
}

function setMonth(month) {
  if (month !== state.month && validDate(month + '-01')) commit({ month });
  else renderMonth();
}

function populateCategories(select, ids, value) {
  select.replaceChildren(...ids.map((id) => option(id, categories[id].label)));
  if (ids.includes(value)) select.value = value;
}

function updateLedgerCategories() {
  const type = $('#type-filter').value;
  const select = $('#category-filter');
  const previous = select.value;
  const ids = type === 'all' ? [...expenseCategories, ...incomeCategories] : categoriesFor(type);
  populateCategories(select, ids, previous);
  select.prepend(option('all', 'Все категории'));
  select.value = ids.includes(previous) ? previous : 'all';
}

function resetForm(form) {
  form.reset();
  reportErrors(form);
  formError(form);
}

function openTransaction(row) {
  resetForm(transactionForm);
  const fields = transactionForm.elements;
  editingTransaction = row?.id;
  $('#transaction-dialog-title').textContent = row ? 'Редактировать операцию' : 'Новая операция';
  fields.type.value = row?.type ?? 'expense';
  fields.title.value = row?.title ?? '';
  fields.amount.value = row ? String(row.amount / 100).replace('.', ',') : '';
  fields.date.value = row?.date ?? (state.month === currentMonth() ? today() : state.month + '-01');
  populateCategories(fields.category, categoriesFor(fields.type.value), row?.category);
  transactionDialog.showModal();
  fields.title.focus();
}

function openBudget(budget) {
  resetForm(budgetForm);
  const fields = budgetForm.elements;
  editingBudget = budget?.category;
  budgetMonth = state.month;
  $('#budget-dialog-title').textContent = budget ? 'Редактировать лимит' : 'Новый лимит';
  $('#budget-dialog-month').textContent = monthLabel(budgetMonth);
  const occupied = new Set(monthBudgets().map(({ category }) => category));
  populateCategories(fields.category, expenseCategories.filter((id) => !occupied.has(id) || id === editingBudget), editingBudget);
  fields.amount.value = budget ? String(budget.limit / 100).replace('.', ',') : '';
  budgetDialog.showModal();
  fields.amount.focus();
}

function openPlan(plan) {
  resetForm(templateForm);
  activePlan = plan;
  planMonth = state.month;
  const income = totals(selectedRows()).income;
  templateForm.elements.amount.value = income ? String(income / 100).replace('.', ',') : '';
  $('#template-dialog-title').textContent = plan.title;
  $('#template-dialog-month').textContent = monthLabel(planMonth) + '. Для категорий с лимитом действует текущая сумма.';
  updatePlanPreview();
  templateDialog.showModal();
  templateForm.elements.amount.focus();
}

function updatePlanPreview() {
  const amount = parseAmount(templateForm.elements.amount.value);
  const limits = templateLimits(activePlan, amount, monthBudgets(planMonth));
  renderTemplatePreview($('#template-preview'), limits, amount !== null);
}

function confirm(title, description, change) {
  $('#confirm-title').textContent = title;
  $('#confirm-description').textContent = description;
  formError(confirmForm);
  confirmChange = change;
  confirmDialog.showModal();
}

transactionForm.addEventListener('change', (event) => {
  if (event.target.name === 'type') populateCategories(transactionForm.elements.category, categoriesFor(transactionForm.elements.type.value));
});

transactionForm.addEventListener('submit', (event) => {
  event.preventDefault();
  formError(transactionForm);
  const { errors, value } = validateTransaction(Object.fromEntries(new FormData(transactionForm)));
  if (reportErrors(transactionForm, errors)) return;
  const previous = state.transactions.find((row) => row.id === editingTransaction);
  if (editingTransaction && !previous) {
    formError(transactionForm, 'Эта операция уже удалена.');
    return;
  }
  const id = previous?.id ?? crypto.randomUUID();
  const record = { ...value, id, createdAt: previous?.createdAt ?? Date.now() };
  const transactions = previous
    ? state.transactions.map((row) => row.id === id ? record : row)
    : [...state.transactions, record];
  if (!commit({ transactions, month: monthOf(record.date) }, transactionForm)) return;
  transactionDialog.close();
  toast(previous ? 'Операция обновлена' : 'Операция добавлена');
});

budgetForm.addEventListener('submit', (event) => {
  event.preventDefault();
  formError(budgetForm);
  const { category, amount } = Object.fromEntries(new FormData(budgetForm));
  const owned = monthBudgets(budgetMonth);
  const errors = {};
  const limit = parseAmount(amount);
  if (limit === null) errors.amount = amountError;
  if (!expenseCategories.includes(category)) errors.category = 'Выберите категорию расходов.';
  else if (category !== editingBudget && owned.some((item) => item.category === category)) {
    errors.category = 'У этой категории уже есть лимит на месяц.';
  }
  if (reportErrors(budgetForm, errors)) return;
  if (editingBudget && !owned.some((item) => item.category === editingBudget)) {
    formError(budgetForm, 'Этот лимит уже удалён.');
    return;
  }
  const budgets = state.budgets.filter((item) => item.month !== budgetMonth || item.category !== editingBudget);
  budgets.push({ month: budgetMonth, category, limit });
  if (!commit({ budgets }, budgetForm)) return;
  budgetDialog.close();
  toast(editingBudget ? 'Лимит обновлён' : 'Лимит добавлен');
});

templateForm.elements.amount.addEventListener('input', updatePlanPreview);
templateForm.addEventListener('submit', (event) => {
  event.preventDefault();
  formError(templateForm);
  const amount = parseAmount(templateForm.elements.amount.value);
  if (reportErrors(templateForm, amount === null ? { amount: amountError } : {})) return;
  const limits = templateLimits(activePlan, amount, monthBudgets(planMonth)).filter(({ exists }) => !exists);
  if (!limits.length) {
    formError(templateForm, 'Для всех категорий шаблона уже заданы лимиты.');
    return;
  }
  if (limits.some(({ limit }) => limit < 1)) {
    formError(templateForm, 'Увеличьте сумму, чтобы каждый новый лимит был от 0,01 ₽.');
    return;
  }
  const additions = limits.map(({ category, limit }) => ({ category, limit, month: planMonth }));
  if (!commit({ budgets: [...state.budgets, ...additions], month: planMonth }, templateForm)) return;
  templateDialog.close();
  location.hash = 'budgets';
  toast('Добавлены лимиты из шаблона');
});

confirmForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const { changes, message } = confirmChange();
  if (!commit(changes, confirmForm)) return;
  confirmDialog.close();
  $('#page-title').focus({ preventScroll: true });
  toast(message);
});

$('#transaction-list').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  const id = button.dataset.editTransaction ?? button.dataset.deleteTransaction;
  const row = state.transactions.find((entry) => entry.id === id);
  if (!row) return;
  if (button.dataset.editTransaction) openTransaction(row);
  else confirm('Удалить операцию?', 'Запись «' + row.title + '» исчезнет из журнала и сводки.', () => ({
    changes: { transactions: state.transactions.filter((entry) => entry.id !== id) },
    message: 'Операция удалена',
  }));
});

$('#budget-list').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  const category = button.dataset.editBudget ?? button.dataset.deleteBudget;
  const budget = monthBudgets().find((item) => item.category === category);
  if (!budget) return;
  if (button.dataset.editBudget) openBudget(budget);
  else confirm('Удалить лимит?', 'Лимит категории «' + categories[category].label + '» за этот месяц будет удалён.', () => ({
    changes: { budgets: state.budgets.filter((item) => item.month !== budget.month || item.category !== category) },
    message: 'Лимит удалён',
  }));
});

$('#clear-demo').addEventListener('click', (event) => {
  event.currentTarget.closest('details').open = false;
  confirm('Удалить демоданные?', 'Из журнала и бюджетов будут удалены записи с демонстрационной меткой. Ваши операции и лимиты сохранятся.', () => ({
    changes: {
      transactions: state.transactions.filter(({ demo }) => !demo),
      budgets: state.budgets.filter(({ demo }) => !demo),
    },
    message: 'Демоданные удалены',
  }));
});

$('#restore-demo').addEventListener('click', (event) => {
  if (!commit(restoreDemoData(state))) return;
  const menu = event.currentTarget.closest('details');
  menu.open = false;
  $('summary', menu).focus();
  toast('Демоданные восстановлены');
});

$('#template-search-form').addEventListener('submit', (event) => {
  event.preventDefault();
  catalogQuery = event.currentTarget.elements.query.value;
  void fetchCatalog();
});

$('#template-results').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.retry) void fetchCatalog();
  const plan = plans.find((item) => item.id === button.dataset.plan);
  if (plan) openPlan(plan);
});

$('#transaction-search').addEventListener('input', () => {
  clearTimeout(filterTimer);
  filterTimer = setTimeout(renderTransactions, 180);
});
$('#type-filter').addEventListener('change', () => {
  updateLedgerCategories();
  renderTransactions();
});
$('#category-filter').addEventListener('change', renderTransactions);
$('#sort-filter').addEventListener('change', renderTransactions);
$('#previous-month').addEventListener('click', () => setMonth(shiftMonth(state.month, -1)));
$('#next-month').addEventListener('click', () => setMonth(shiftMonth(state.month, 1)));
$('#month-input').addEventListener('change', (event) => setMonth(event.target.value));
$('#month-input').addEventListener('click', (event) => {
  if (typeof event.target.showPicker === 'function') event.target.showPicker();
});
$('#add-transaction').addEventListener('click', () => openTransaction());
$('#add-budget').addEventListener('click', () => openBudget());
$('.skip').addEventListener('click', (event) => {
  event.preventDefault();
  $('#main').focus();
});
for (const button of document.querySelectorAll('[data-close]')) {
  button.addEventListener('click', () => button.closest('dialog').close());
}
window.addEventListener('hashchange', () => navigate(true));
window.addEventListener('storage', (event) => {
  if (event.key !== STORAGE_KEY && event.key !== null) return;
  ({ state, warning } = readState(storage));
  showWarning();
  render();
});

paintIcons();
updateLedgerCategories();
showWarning();
navigate();
