// В режиме разработки пути ведут к исходникам. При сборке подставляются URL с хешем или data URI.
const packed = globalThis.RAYON_ASSETS;
export const asset = (path) => packed?.[path] ?? './assets/' + path;
export const itemIcon = (key) => asset((/^[spt]\d/.test(key) ? 'clothes' : 'accessories') + '/' + key + 'i.webp');

async function load(url) {
  const res = await fetch(url);
  if (!res.ok) throw Error('Не удалось загрузить ' + url + ' (' + res.status + ')');
  return res;
}

export async function bytes(url) {
  if (!url.startsWith('data:')) return new Uint8Array(await (await load(url)).arrayBuffer());
  return Uint8Array.from(atob(url.split(',')[1]), (c) => c.charCodeAt(0));
}

export async function loadDistrict() {
  if (globalThis.DISTRICT) return globalThis.DISTRICT;
  if (packed?.district) return (await load(packed.district)).json();
  const [map, relief, city] = await Promise.all(['district', 'relief', 'city']
    .map(async (name) => (await load('./data/' + name + '.json')).json()));
  return { ...map, relief, city };
}
