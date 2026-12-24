import { startServer } from './http.js';

const port = Number(process.env.PORT ?? 4173);
if (!Number.isInteger(port) || port < 0 || port > 65535) {
  console.error('Укажите корректный порт через переменную PORT.');
  process.exitCode = 1;
} else {
  const server = startServer(port);
  server.on('error', (error) => {
    console.error('Не удалось запустить Сальдо. Проверьте доступность порта.', error.message);
    process.exitCode = 1;
  });
}
