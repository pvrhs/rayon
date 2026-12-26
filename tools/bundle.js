// Обе сборки используют один граф ES-модулей и один набор исходных ассетов.
const read = (file) => Deno.readTextFile(file);
const encode = (s) => new TextEncoder().encode(s);

async function compile(entry) {
  const cmd = new Deno.Command('deno', {
    args: ['bundle', '--platform=browser', '--minify', entry],
    stdout: 'piped',
    stderr: 'inherit',
  });
  const result = await cmd.output();
  if (!result.success) throw Error('Не удалось собрать модули игры');
  return result.stdout;
}

async function assets(dir = 'assets/', prefix = '') {
  const files = [];
  for await (const entry of Deno.readDir(dir)) {
    const path = dir + entry.name, name = prefix + entry.name;
    if (entry.isDirectory) files.push(...await assets(path + '/', name + '/'));
    else if (entry.isFile && /\.(webp|bin)$/.test(name)) files.push([name, await Deno.readFile(path)]);
  }
  return files.sort(([a], [b]) => a < b ? -1 : 1);
}

async function district() {
  const [map, relief, city] = await Promise.all(
    ['district', 'relief', 'city'].map(async (name) => JSON.parse(await read('data/' + name + '.json'))),
  );
  return JSON.stringify({ ...map, relief, city });
}

async function fingerprint(path, bytes) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const tag = Array.from(hash.slice(0, 8), (v) => v.toString(16).padStart(2, '0')).join('');
  return path.replace(/\.(\w+)$/, '-' + tag + '.$1');
}

export async function bundle() {
  const [js, css, html, images, map, notice] = await Promise.all([
    compile('src/main.js'),
    compile('src/style.css'),
    read('src/index.html'),
    assets(),
    district(),
    read('NOTICE.txt'),
  ]);
  function render(head, script) {
    function inject(page, name, value) {
      const start = '<!-- ' + name + ' -->', end = '<!-- /' + name + ' -->';
      const a = page.indexOf(start), b = page.indexOf(end);
      if (a < 0 || b < a) throw Error('Не найдена секция ' + name + ' в src/index.html');
      return page.slice(0, a) + value + page.slice(b + end.length);
    }
    return inject(inject(html, 'styles', head), 'game', script);
  }

  // file:// не требует сети, импорта из соседних файлов или прав на чтение каталога.
  const packed = {};
  for (const [path, bytes] of images) {
    const type = path.endsWith('.webp') ? 'image/webp' : 'application/octet-stream';
    packed[path] = 'data:' + type + ';base64,' + bytes.toBase64();
  }
  const offlineData = 'globalThis.DISTRICT=' + map + ';globalThis.RAYON_ASSETS=' + JSON.stringify(packed) + ';';
  // Встроенные шейдеры Three.js содержат отступы в конце строк.
  const source = new TextDecoder().decode(js).replace(/[ \t]+$/gm, '');
  const code = (offlineData + source).replace(/<\/script/gi, '<\\/script');
  const offline = render(
    '<style>\n' + new TextDecoder().decode(css) + '</style>',
    '<!--\n' + notice + '-->\n<script type="module">' + code + '</script>',
  );

  // Хостинг получает только файлы игры. Неизменившиеся изображения сохраняют URL между релизами.
  const site = new Map([['.nojekyll', new Uint8Array()], ['NOTICE.txt', encode(notice)]]);
  async function add(name, bytes) {
    const file = await fingerprint(name, bytes);
    site.set(file, bytes);
    return './' + file;
  }
  const main = await add('game.js', js), style = await add('game.css', css);
  const urls = { district: await add('district.json', encode(map)) };
  const hints = [
    '<link rel="modulepreload" href="' + main + '">',
    '<link rel="stylesheet" href="' + style + '">',
    '<link rel="license" href="./NOTICE.txt">',
    '<link rel="preload" as="fetch" crossorigin href="' + urls.district + '">',
  ];
  for (const [path, bytes] of images) {
    const url = await add('assets/' + path, bytes);
    urls[path] = url;
    if (/^(facades|portraits)\//.test(path)) {
      hints.push(
        '<link rel="preload" as=' + (path.endsWith('.bin') ? '"fetch" crossorigin' : '"image"') + ' href="' + url +
          '">',
      );
    }
  }
  const config = JSON.stringify(urls).replaceAll('<', '\\u003c');
  const boot = '<script>globalThis.RAYON_ASSETS=' + config + ';</script>\n<script type="module" src="' + main +
    '"></script>';
  site.set('index.html', encode(render(hints.join('\n'), boot)));
  return { offline, site };
}
