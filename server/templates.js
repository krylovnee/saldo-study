const templates = [
  {
    id: 'balanced',
    title: 'На каждый день',
    description: 'Базовые лимиты на жильё, продукты, дорогу и отдых.',
    icon: 'wallet',
    allocations: [
      { category: 'housing', percent: 35 },
      { category: 'groceries', percent: 18 },
      { category: 'transport', percent: 7 },
      { category: 'dining', percent: 5 },
      { category: 'leisure', percent: 5 },
    ],
  },
  {
    id: 'essentials',
    title: 'Основные расходы',
    description: 'Лимиты для обязательных трат с запасом на другие категории.',
    icon: 'home',
    allocations: [
      { category: 'housing', percent: 40 },
      { category: 'groceries', percent: 20 },
      { category: 'transport', percent: 8 },
      { category: 'health', percent: 7 },
    ],
  },
  {
    id: 'flexible',
    title: 'Гибкий план',
    description: 'Больше места для досуга, покупок и встреч.',
    icon: 'spark',
    allocations: [
      { category: 'housing', percent: 30 },
      { category: 'groceries', percent: 15 },
      { category: 'dining', percent: 10 },
      { category: 'leisure', percent: 10 },
      { category: 'shopping', percent: 10 },
    ],
  },
];

export function searchTemplates(query = '') {
  const term = query.trim().toLocaleLowerCase('ru');
  return templates.filter(({ title, description }) =>
    (title + ' ' + description).toLocaleLowerCase('ru').includes(term));
}
