import { bundle } from './bundle.js';

const { offline, site } = await bundle();
await Deno.writeTextFile('index.html', offline);
// Очищаем только предыдущие результаты сборки, перечисленные в манифесте.
const previous = await Deno.readTextFile('dist/.files').catch(() => '');
for (const name of previous.split('\n')) {
  if (!name || site.has(name) || !/^[\w./-]+$/.test(name) || name.includes('..')) continue;
  await Deno.remove('dist/' + name).catch((e) => {
    if (!(e instanceof Deno.errors.NotFound)) throw e;
  });
}
for (const [path, bytes] of site) {
  const file = 'dist/' + path;
  await Deno.mkdir(file.slice(0, file.lastIndexOf('/')), { recursive: true });
  await Deno.writeFile(file, bytes);
}
await Deno.writeTextFile('dist/.files', [...site.keys()].join('\n'));
console.log('Игра для GitHub Pages в dist/, автономная сборка в index.html');
