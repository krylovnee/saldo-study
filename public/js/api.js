import { expenseCategories } from './domain.js';

const cache = new Map();
const inFlight = new Map();
const cacheLifetime = 5 * 60 * 1000;

function validPlan(plan) {
  if (typeof plan?.id !== 'string' || !plan.id || typeof plan.title !== 'string' ||
      typeof plan.description !== 'string' || !Array.isArray(plan.allocations) || !plan.allocations.length) return false;
  const seen = new Set();
  let total = 0;
  for (const part of plan.allocations) {
    if (!expenseCategories.includes(part?.category) || seen.has(part.category) ||
        !Number.isInteger(part.percent) || part.percent < 1 || part.percent > 100) return false;
    seen.add(part.category);
    total += part.percent;
  }
  return total <= 100;
}

export async function loadTemplates(query) {
  const key = query.trim().toLocaleLowerCase('ru');
  const cached = cache.get(key);
  if (cached && Date.now() - cached.time < cacheLifetime) return cached.items;
  if (inFlight.has(key)) return inFlight.get(key);

  const search = new URLSearchParams({ q: key });
  const request = (async () => {
    const response = await fetch('/api/budget-templates?' + search, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const data = await response.json();
    if (!Array.isArray(data?.items) || !data.items.every(validPlan)) throw new Error('Некорректный ответ API');
    if (cache.size >= 24) cache.delete(cache.keys().next().value);
    cache.set(key, { time: Date.now(), items: data.items });
    return data.items;
  })();

  inFlight.set(key, request);
  try {
    return await request;
  } finally {
    inFlight.delete(key);
  }
}
