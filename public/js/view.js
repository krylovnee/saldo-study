import { categories, dayLabel, ledgerRows, money, weekTotals } from './domain.js';
import { icon } from './icons.js';

export const $ = (selector, root = document) => root.querySelector(selector);

export function element(tag, classes = '', value) {
  const node = document.createElement(tag);
  if (classes) node.className = classes;
  if (value !== undefined) node.textContent = value;
  return node;
}

export function option(value, label) {
  const node = element('option', '', label);
  node.value = value;
  return node;
}

export function symbol(name, classes = '') {
  const node = element('span', classes);
  node.append(icon(name));
  return node;
}

function categorySymbol(category) {
  const { icon: name, soft, color } = categories[category];
  const node = symbol(name, 'category-icon');
  node.style.color = color;
  node.style.backgroundColor = soft;
  return node;
}

export function empty(title, detail, name = 'layers') {
  const node = element('div', 'empty-state');
  node.append(symbol(name, 'empty-icon'), element('strong', '', title), element('p', '', detail));
  return node;
}

export function action(label, name, key, value, danger = false) {
  const button = element('button', 'icon-button row-action' + (danger ? ' delete-action' : ''));
  button.type = 'button';
  button.dataset[key] = value;
  button.title = label;
  button.setAttribute('aria-label', label);
  button.append(icon(name));
  return button;
}

export function renderLedger(host, rows, { filtered = false } = {}) {
  if (!rows.length) {
    host.replaceChildren(empty(
      filtered ? 'Операции не найдены' : 'Пока нет операций',
      filtered ? 'Измените запрос или уберите фильтры.' : 'Добавьте доход или расход за этот месяц.',
      filtered ? 'search' : 'swap',
    ));
    return;
  }
  const table = element('table', 'transactions-table');
  const heading = element('thead');
  const header = element('tr');
  for (const label of ['Операция', 'Категория', 'Дата', 'Сумма', 'Действия']) {
    const cell = element('th', '', label);
    cell.scope = 'col';
    header.append(cell);
  }
  heading.append(header);
  const body = element('tbody');
  for (const row of rows) {
    const entry = element('tr');
    const first = element('td', 'transaction-name');
    const title = element('span', 'transaction-title', row.title);
    const meta = element('small', 'mobile-meta', categories[row.category].label + ' · ' + dayLabel(row.date));
    const text = element('div', 'transaction-text');
    text.append(title, meta);
    first.append(categorySymbol(row.category), text);
    const value = signedAmount(row);
    entry.append(first, element('td', 'category-cell', categories[row.category].label),
      element('td', 'date-cell', dayLabel(row.date)), element('td', 'amount-cell ' + row.type, value));
    const tools = element('td', 'actions-cell');
    tools.append(action('Изменить операцию', 'edit', 'editTransaction', row.id),
      action('Удалить операцию', 'trash', 'deleteTransaction', row.id, true));
    entry.append(tools);
    body.append(entry);
  }
  table.append(heading, body);
  host.replaceChildren(table);
}

const signedAmount = (row) => (row.type === 'income' ? '+' : '−') + money(row.amount);

function renderRecent(rows) {
  const host = $('#recent-transactions');
  if (!rows.length) {
    host.replaceChildren(empty('Пока нет операций', 'Добавьте доход или расход за этот месяц.', 'swap'));
    return;
  }
  const list = element('ul', 'recent-list');
  for (const row of rows) {
    const item = element('li');
    const description = element('div', 'recent-description');
    description.append(element('strong', 'transaction-title', row.title),
      element('span', 'recent-meta', categories[row.category].label + ' · ' + dayLabel(row.date)));
    item.append(categorySymbol(row.category), description,
      element('strong', 'recent-amount ' + row.type, signedAmount(row)));
    list.append(item);
  }
  host.replaceChildren(list);
}

function cashChart(rows, month) {
  if (!rows.length) return empty('Недостаточно данных', 'График появится после первой операции.', 'wallet');
  const weeks = weekTotals(rows, month);
  const peak = Math.max(...weeks.flatMap(({ income, expense }) => [income, expense]));
  const magnitude = 10 ** Math.floor(Math.log10(peak / 100));
  const top = Math.ceil(peak / (magnitude * 50)) * magnitude * 50;
  const graph = element('div', 'bar-chart');
  const axis = element('div', 'chart-axis');
  for (let index = 3; index >= 0; index--) {
    const amount = Math.round(top * index / 3 / 100);
    const label = amount >= 1000 ? new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(amount / 1000) + ' тыс.' : amount + ' ₽';
    axis.append(element('span', '', label));
  }
  axis.setAttribute('aria-hidden', 'true');
  const plot = element('div', 'chart-plot');
  for (const week of weeks) {
    const weekGroup = element('div', 'week-group');
    const bars = element('div', 'week-bars');
    const summary = week.label + ': доходы ' + money(week.income) + ', расходы ' + money(week.expense);
    bars.tabIndex = 0;
    bars.setAttribute('aria-label', summary);
    bars.setAttribute('role', 'img');
    const tooltip = element('div', 'chart-tooltip');
    tooltip.setAttribute('aria-hidden', 'true');
    tooltip.append(element('span', '', 'Доходы ' + money(week.income)), element('span', '', 'Расходы ' + money(week.expense)));
    for (const kind of ['income', 'expense']) {
      const bar = element('span', 'bar ' + kind);
      bar.style.height = (week[kind] / top * 100) + '%';
      bars.append(bar);
    }
    bars.append(tooltip);
    weekGroup.append(bars, element('span', 'week-label', week.label));
    plot.append(weekGroup);
  }
  graph.append(axis, plot);
  return graph;
}

function expenseChart({ byCategory, expense }) {
  if (!expense) return empty('Пока нет расходов', 'Добавьте расход, чтобы увидеть распределение.', 'target');
  const ranked = Object.entries(byCategory).sort((a, b) => b[1] - a[1]);
  const top = ranked.slice(0, 4).map(([category, amount]) => ({ ...categories[category], amount }));
  if (ranked.length > 4) {
    top.push({ label: 'Остальные', color: '#8995ab', amount: ranked.slice(4).reduce((sum, [, amount]) => sum + amount, 0) });
  }
  const content = element('div', 'spending-content');
  const summary = element('div', 'spending-total');
  summary.append(element('strong', '', money(expense)), element('span', '', 'за месяц'));

  const breakdown = element('div', 'spending-bar');
  breakdown.setAttribute('aria-hidden', 'true');
  const legend = element('ul', 'spending-key');
  for (const { color, label, amount } of top) {
    const share = amount / expense * 100;
    const segment = element('span');
    segment.style.backgroundColor = color;
    segment.style.flexGrow = String(share);
    breakdown.append(segment);

    const row = element('li');
    const dot = element('span', 'legend-dot');
    dot.style.backgroundColor = color;
    const shareLabel = share < 1 ? '<1%' : Math.round(share) + '%';
    row.append(dot, element('span', 'legend-name', label), element('span', 'legend-share', shareLabel),
      element('strong', '', money(amount)));
    legend.append(row);
  }
  content.append(summary, breakdown, legend);
  return content;
}

const countText = (count) => {
  const one = count % 10 === 1 && count % 100 !== 11;
  const few = count % 10 >= 2 && count % 10 <= 4 && !(count % 100 >= 12 && count % 100 <= 14);
  return count + (one ? ' операция' : few ? ' операции' : ' операций');
};

export function renderOverview(rows, summary, month) {
  $('#balance').textContent = money(summary.balance);
  $('#income').textContent = money(summary.income);
  $('#expense').textContent = money(summary.expense);
  const incomeCount = rows.filter(({ type }) => type === 'income').length;
  $('#income-count').textContent = countText(incomeCount);
  $('#expense-count').textContent = countText(rows.length - incomeCount);
  $('#cash-chart').replaceChildren(cashChart(rows, month));
  $('#expense-chart').replaceChildren(expenseChart(summary));
  renderRecent(ledgerRows(rows).slice(0, 4));
}

export function renderBudgets(budgets, summary) {
  const total = budgets.reduce((sum, budget) => sum + budget.limit, 0);
  const spent = budgets.reduce((sum, budget) => sum + (summary.byCategory[budget.category] ?? 0), 0);
  $('#budget-summary-text').textContent = budgets.length
    ? 'Потрачено ' + money(spent) + ' из ' + money(total) + ' в категориях с лимитом'
    : 'Установите лимит для одной или нескольких категорий';
  const host = $('#budget-list');
  if (!budgets.length) {
    const card = element('div', 'card budget-empty');
    card.append(empty('Нет лимитов на этот месяц', 'Добавьте свой лимит или выберите готовый шаблон.', 'target'));
    host.replaceChildren(card);
    return;
  }
  host.replaceChildren(...budgets.map((budget) => {
    const used = summary.byCategory[budget.category] ?? 0;
    const remainder = budget.limit - used;
    const ratio = used / budget.limit;
    const percent = Math.floor(ratio * 100);
    const card = element('article', 'card budget-card');
    const top = element('div', 'budget-top');
    const name = element('div', 'budget-name');
    name.append(categorySymbol(budget.category), element('h3', '', categories[budget.category].label));
    const actions = element('div', 'budget-actions');
    const categoryName = categories[budget.category].label;
    actions.append(action('Изменить лимит: ' + categoryName, 'edit', 'editBudget', budget.category),
      action('Удалить лимит: ' + categoryName, 'trash', 'deleteBudget', budget.category, true));
    top.append(name, actions);
    const value = element('div', 'budget-value');
    value.append(element('strong', '', money(used)), element('span', '', 'из ' + money(budget.limit)));
    const meter = element('progress', 'budget-progress' + (remainder < 0 ? ' exceeded' : ''));
    meter.max = budget.limit;
    meter.value = Math.min(used, budget.limit);
    meter.setAttribute('aria-label', 'Использовано ' + percent + '% лимита');
    const foot = element('div', 'budget-foot' + (remainder < 0 ? ' exceeded' : ''));
    foot.append(element('span', '', remainder < 0 ? 'Превышение ' + money(-remainder) : 'Осталось ' + money(remainder)),
      element('strong', '', percent + '%'));
    card.append(top, value, meter, foot);
    return card;
  }));
}

export function renderTemplateCards(items) {
  return items.map((item) => {
    const card = element('article', 'card template-card');
    card.append(symbol(item.icon, 'template-icon'), element('h3', '', item.title), element('p', '', item.description));
    const list = element('ul', 'template-allocations');
    for (const { category, percent } of item.allocations) {
      const entry = element('li');
      entry.append(element('span', '', categories[category].label), element('strong', '', percent + '%'));
      list.append(entry);
    }
    const button = element('button', 'button secondary', 'Рассчитать лимиты');
    button.type = 'button';
    button.dataset.plan = item.id;
    button.append(icon('right'));
    card.append(list, button);
    return card;
  });
}

export function renderTemplatePreview(host, limits, validAmount) {
  const list = element('ul', 'template-allocations preview-allocations');
  for (const limit of limits) {
    const row = element('li');
    row.append(element('span', '', categories[limit.category].label + ' · ' + limit.percent + '%'),
      element('strong', '', limit.exists ? 'Лимит уже задан' : validAmount ? money(limit.limit) : '—'));
    list.append(row);
  }
  host.replaceChildren(list);
}

export function reportErrors(form, errors = {}) {
  let first;
  for (const message of form.querySelectorAll('[data-error]')) {
    const name = message.dataset.error;
    const field = form.elements[name];
    const error = errors[name];
    message.textContent = error ?? '';
    if (error) {
      field.setAttribute('aria-invalid', 'true');
      first ??= field;
    } else {
      field.removeAttribute('aria-invalid');
    }
  }
  first?.focus();
  return Boolean(first);
}

export function formError(form, message = '') {
  const field = $('[data-form-error]', form);
  field.textContent = message;
  field.hidden = !message;
}
