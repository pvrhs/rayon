// Склейка игры в одну страницу. Модули находим сами по import, начиная с src/main.js:
// новый файл достаточно импортировать, нигде больше прописывать его не нужно.
const root = new URL('../', import.meta.url);
const read = (path) => Deno.readTextFile(new URL(path, root));

const THREE_DIR = 'node_modules/three/';
const LIBS = {
  'three': THREE_DIR + 'build/three.module.min.js',
  'three/addons/utils/BufferGeometryUtils.js': THREE_DIR + 'examples/jsm/utils/BufferGeometryUtils.js',
};

const IMPORT = /import\s*(?:\*\s*as\s+(\w+)|\{([^}]*)\})\s*from\s*['"]([^'"]+)['"];?/g;
const REEXPORT = /export\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"];?/g;
const EXPORT_LIST = /export\s*\{([^}]*)\};?/g;
const EXPORT_DECL = /^export ((?:async )?function|const|let|class) ([\w$]+)/gm;

// «a as b, c» → [['a', 'b'], ['c', 'c']]
const names = (list) =>
  list.split(',').map((x) => x.trim()).filter(Boolean).map((x) => {
    const [from, to = from] = x.split(/\s+as\s+/);
    return [from, to];
  });

// путь из import → путь от корня проекта
function resolve(spec, from) {
  if (LIBS[spec]) return LIBS[spec];
  if (!spec.startsWith('.')) {
    throw new Error(`${from}: не знаю библиотеку «${spec}», добавь её в LIBS (tools/bundle.js)`);
  }
  return new URL(spec, new URL(from, root)).href.slice(root.href.length);
}

// Модуль превращается в функцию, которая кладёт свои экспорты в общий объект $m
function wrap(path, code, entry) {
  const out = new Map(), mod = (spec) => `$m[${JSON.stringify(resolve(spec, path))}]`;
  const body = code
    .replace(
      IMPORT,
      (_, all, list, spec) =>
        all
          ? `const ${all} = ${mod(spec)};`
          : `const { ${names(list).map(([a, b]) => `${a}: ${b}`).join(', ')} } = ${mod(spec)};`,
    )
    .replace(REEXPORT, (_, list, spec) => {
      for (const [a, b] of names(list)) out.set(b, `${mod(spec)}.${a}`);
      return '';
    })
    .replace(EXPORT_LIST, (_, list) => {
      for (const [a, b] of names(list)) out.set(b, a);
      return '';
    })
    .replace(EXPORT_DECL, (_, kind, name) => {
      out.set(name, name);
      return `${kind} ${name}`;
    });
  const js = entry
    ? `(async () => {${body}\n})();`
    : `$m[${JSON.stringify(path)}] = (() => {${body}\nreturn { ${
      [...out].map(([k, v]) => `${k}: ${v}`).join(', ')
    } };})();`;
  return { js, out };
}

// Комментарии на русском в игру не попадают
const strip = (code) =>
  code.replace(/^\s*\/\/.*$/gm, '')
    .replace(/[ \t]\/\/ [^'"`\n]*[а-яё][^'"`\n]*$/gim, '')
    .replace(/\/\*[^*]*[а-яё][^*]*\*\//gi, '');

// Обходим import вглубь: сначала то, от чего зависят, потом сам модуль
export async function collect(entry = 'src/main.js') {
  const done = new Map(), path = [];
  async function visit(file) {
    if (done.has(file)) return;
    if (path.includes(file)) throw new Error('импорт по кругу: ' + [...path, file].join(' → '));
    path.push(file);
    const own = file.startsWith('src/'), text = await read(file), wants = [];
    // в пояснениях three.js есть примеры с import, их убираем; сжатые файлы не трогаем
    const code = own ? strip(text) : file.endsWith('.min.js') ? text : text.replace(/\/\*\*[\s\S]*?\*\//g, '');
    for (const re of [IMPORT, REEXPORT]) {
      for (const m of code.matchAll(re)) {
        const [list, spec] = re === IMPORT ? [m[2], m[3]] : [m[1], m[2]], to = resolve(spec, file);
        await visit(to);
        if (own && list) { for (const [a] of names(list)) wants.push([to, a]); }
      }
    }
    for (const [to, name] of wants) {
      if (!done.get(to).out.has(name)) throw new Error(`${file}: в ${to} нет экспорта ${name}`);
    }
    done.set(file, wrap(file, code, file === entry));
    path.pop();
  }
  await visit(entry);
  return done;
}

async function images(dir, prefix = '') {
  const all = {};
  for await (const f of Deno.readDir(new URL(dir, root))) {
    if (f.isDirectory) Object.assign(all, await images(`${dir}${f.name}/`, `${prefix}${f.name}/`));
    else if (f.name.endsWith('.webp')) {
      const b = await Deno.readFile(new URL(dir + f.name, root));
      all[prefix + f.name] = 'data:image/webp;base64,' + b.toBase64();
    }
  }
  return Object.fromEntries(Object.entries(all).sort(([a], [b]) => (a < b ? -1 : 1)));
}

export async function bundle() {
  const map = JSON.parse(await read('data/district.json'));
  map.relief = JSON.parse(await read('data/relief.json'));
  map.city = JSON.parse(await read('data/city.json'));
  const js = [
    '"use strict";const $m = {};',
    `globalThis.DISTRICT = ${JSON.stringify(map)};`,
    `globalThis.RAYON_ASSETS = ${JSON.stringify(await images('assets/'))};`,
    ...[...(await collect()).values()].map((m) => m.js),
  ].join('\n').replace(/<\/script/gi, '<\\/script');
  const css = await read('src/style.css');
  return (await read('src/index.html'))
    .replace(/<link rel="stylesheet"[^>]*>/, () => `<style>\n${css}</style>`)
    .replace(/<script type="importmap">.*<\/script>\n/, '')
    .replace(/<script type="module".*<\/script>/, () => `<script>${js}</script>`);
}
