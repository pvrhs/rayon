// deno task build: собирает игру в index.html, его и показывает сайт
import { bundle } from './bundle.js';
import { ensureImages } from './images.js';

await ensureImages();
const html = await bundle();
await Deno.writeTextFile(new URL('../index.html', import.meta.url), html);
console.log(`index.html готов, ${(html.length / 1e6).toFixed(2)} МБ`);
