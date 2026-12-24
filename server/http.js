import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { searchTemplates } from './templates.js';

const root = new URL('../public/', import.meta.url);
const types = { html: 'text/html', css: 'text/css', js: 'text/javascript' };
const securityHeaders = {
  'Content-Security-Policy': "default-src 'self'; style-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; object-src 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};

function reply(status, type, body) {
  return {
    status,
    headers: { ...securityHeaders, 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-cache' },
    body,
  };
}

const json = (status, data) => reply(status, 'application/json', JSON.stringify(data));

export async function resolveRequest(method, requestUrl) {
  const url = new URL(requestUrl, 'http://localhost');
  if (!['GET', 'HEAD'].includes(method)) {
    const response = json(405, { error: 'Метод не поддерживается.' });
    response.headers.Allow = 'GET, HEAD';
    return response;
  }
  if (url.pathname === '/api/budget-templates') {
    const query = url.searchParams.get('q') ?? '';
    if (query.length > 80) return json(400, { error: 'Запрос должен содержать до 80 символов.' });
    return json(200, { items: searchTemplates(query) });
  }
  if (url.pathname.startsWith('/api/')) return json(404, { error: 'Ресурс не найден.' });

  const pathname = url.pathname === '/' ? '/index.html' : url.pathname;
  if (!/^\/(?:index\.html|css\/[a-z-]+\.css|js\/[a-z-]+\.js)$/.test(pathname)) {
    return reply(404, 'text/plain', 'Страница не найдена.');
  }
  try {
    const body = await readFile(new URL(pathname.slice(1), root));
    return reply(200, types[pathname.split('.').at(-1)], body);
  } catch (error) {
    if (error.code === 'ENOENT') return reply(404, 'text/plain', 'Файл не найден.');
    throw error;
  }
}

export function startServer(port = 4173) {
  const server = createServer(async (request, response) => {
    let result;
    try {
      result = await resolveRequest(request.method, request.url);
    } catch (error) {
      console.error(error);
      result = json(500, { error: 'Внутренняя ошибка сервера.' });
    }
    response.writeHead(result.status, result.headers);
    response.end(request.method === 'HEAD' ? undefined : result.body);
  });

  server.listen(port, '127.0.0.1', () => {
    console.log('Сальдо: http://127.0.0.1:' + server.address().port);
  });
  return server;
}

