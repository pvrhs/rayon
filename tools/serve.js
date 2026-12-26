// deno task dev: игра прямо из исходников, без сборки. Поправил файл, обновил страницу.

const PORT = 8792, root = new URL('../', import.meta.url);
const TYPES = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  json: 'application/json',
  webp: 'image/webp',
};
console.log(
  `исходники:       http://localhost:${PORT}/\nсобранная игра:  http://localhost:${PORT}/dist/\nавтономная версия: http://localhost:${PORT}/index.html`,
);

Deno.serve({ port: PORT, hostname: '127.0.0.1', onListen: () => {} }, async (req) => {
  const path = new URL(req.url).pathname;
  const relative = path === '/' ? '/src/index.html' : path;
  if (!/^\/(src\/|assets\/|data\/|tests\/|node_modules\/three\/|dist\/|index\.html$|NOTICE\.txt$)/.test(relative)) {
    return new Response('не найдено', { status: 404 });
  }
  const file = new URL('.' + (relative.endsWith('/') ? relative + 'index.html' : relative), root);
  if (!file.href.startsWith(root.href)) return new Response('нельзя', { status: 403 });
  try {
    const type = TYPES[file.pathname.split('.').pop()] || 'application/octet-stream';
    return new Response(await Deno.readFile(file), { headers: { 'content-type': type, 'cache-control': 'no-store' } });
  } catch {
    return new Response('не найдено', { status: 404 });
  }
});
