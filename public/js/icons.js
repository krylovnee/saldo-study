const paths = {
  logo: 'M4 17.5 9.5 12l4 4L20 9.5M14.5 9.5H20V15M4 6.5h8',
  grid: 'M3.5 3.5h6v6h-6zM14.5 3.5h6v6h-6zM3.5 14.5h6v6h-6zM14.5 14.5h6v6h-6z',
  swap: 'M4 8h15m-4-4 4 4-4 4M20 16H5m4-4-4 4 4 4',
  target: 'M21 12a9 9 0 1 1-9-9m5 9a5 5 0 1 1-5-5m0 5 8-8m-4 0h4v4',
  layers: 'm12 3 9 5-9 5-9-5zm-9 9 9 5 9-5m-18 4 9 5 9-5',
  shield: 'M12 22c5-2 8-6 8-12V5l-8-3-8 3v5c0 6 3 10 8 12zm-3-10 2 2 4-4',
  left: 'm14 6-6 6 6 6', right: 'm10 6 6 6-6 6',
  plus: 'M12 5v14M5 12h14', x: 'm6 6 12 12M18 6 6 18',
  wallet: 'M20 8V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-2m-2-8h3v8h-3a4 4 0 0 1 0-8zm.5 4h.01',
  'down-left': 'M17 7 7 17m0-8v8h8', 'up-right': 'M7 17 17 7m-8 0h8v8',
  basket: 'M3 9h18l-2 11H5zm4 0 3-5m7 5-3-5M9 13v3m6-3v3',
  home: 'm3 11 9-8 9 8M5 10v10h14V10m-9 10v-6h4v6',
  train: 'M5 6a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3zm0 6h14m-7-8v8m-4 7-2 3m10-3 2 3M8 15h.01M16 15h.01',
  cup: 'M4 8h12v5a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zm12 1h2a2 2 0 1 1 0 4h-2M3 21h16M8 5V3m4 2V3',
  spark: 'M12 2c1 6 3 8 9 10-6 1-8 3-9 10-1-7-3-9-9-10 6-2 8-4 9-10z',
  bag: 'M5 8h14l2 13H3zm4 2V6a3 3 0 0 1 6 0v4',
  heart: 'M12 20 4.5 13a5 5 0 0 1 7.5-6.5 5 5 0 0 1 7.5 6.5z',
  dots: 'M5 12h.01M12 12h.01M19 12h.01',
  gift: 'M3 8h18v4H3zm2 4v9h14v-9M12 8v13m0-13c-5 0-7-2-5-4s5 1 5 4c0-3 3-6 5-4s0 4-5 4',
  search: 'M19 11a8 8 0 1 1-16 0 8 8 0 1 1 16 0zm-2 6 4 4',
  edit: 'm4 16-1 5 5-1L20 8l-4-4zM14 6l4 4',
  trash: 'M4 6h16M9 6V3h6v3m3 0-1 15H7L6 6m4 4v7m4-7v7',
  alert: 'M12 8v5m0 4h.01M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0z',
  calendar: 'M4 6h16v15H4zM4 10h16M8 3v5m8-5v5',
};

const namespace = 'http://www.w3.org/2000/svg';

export function icon(name) {
  const shape = document.createElementNS(namespace, 'svg');
  shape.setAttribute('viewBox', '0 0 24 24');
  shape.setAttribute('aria-hidden', 'true');
  shape.setAttribute('fill', 'none');
  shape.setAttribute('stroke', 'currentColor');
  shape.setAttribute('stroke-width', name === 'logo' ? '2.15' : '1.65');
  shape.setAttribute('stroke-linecap', 'round');
  shape.setAttribute('stroke-linejoin', 'round');
  const path = document.createElementNS(namespace, 'path');
  path.setAttribute('d', Object.hasOwn(paths, name) ? paths[name] : paths.layers);
  shape.append(path);
  return shape;
}

export function paintIcons(root = document) {
  for (const host of root.querySelectorAll('[data-icon]')) host.replaceChildren(icon(host.dataset.icon));
}
