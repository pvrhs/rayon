// Картинки вещей. При разработке это обычные файлы из папки assets/, а в собранной игре они вшиты
// прямо в страницу (globalThis.RAYON_ASSETS), чтобы index.html открывался без сервера.
const packed = globalThis.RAYON_ASSETS;

// Адрес картинки: asset('clothes/s1.webp')
export const asset = (path) => packed?.[path] ?? `./assets/${path}`;

// Иконка вещи в редакторе персонажа. h, n, f, g, b и так далее лежат в accessories, а s (кофты), p (штаны), t (майки) в clothes
export const itemIcon = (key) => asset(`${/^[spt]\d/.test(key) ? 'clothes' : 'accessories'}/${key}i.webp`);

// Содержимое картинки. Вшитую разбираем сами: некоторые площадки запрещают fetch с адресом data:
export async function bytes(url) {
  if (!url.startsWith('data:')) return new Uint8Array(await (await fetch(url)).arrayBuffer());
  return Uint8Array.from(atob(url.split(',')[1]), (c) => c.charCodeAt(0));
}
