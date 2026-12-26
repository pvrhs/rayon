// deno task check: ошибки в коде, оформление и свежесть index.html
import { bundle } from './bundle.js';
import { ensureImages } from './images.js';

const ROOT = new URL('../', import.meta.url).pathname;
await ensureImages();
let bad = 0;
const step = (name, ok, note = '') => {
  console.log(`${ok ? 'ок    ' : 'ПЛОХО '} ${name}${ok || !note ? '' : '\n' + note}`);
  if (!ok) bad++;
};
const deno = async (...args) => {
  const { code, stderr, stdout } = await new Deno.Command('deno', { args, stderr: 'piped', stdout: 'piped' }).output();
  const text = new TextDecoder();
  return [code === 0, text.decode(stdout) + text.decode(stderr)];
};

// Deno не знает, что код для браузера, поэтому имена браузера перечислены здесь
const BROWSER = new Set(
  ('document matchMedia screen devicePixelRatio innerWidth innerHeight speechSynthesis SpeechSynthesisUtterance history ' +
    'requestAnimationFrame cancelAnimationFrame AudioContext Image indexedDB Path2D').split(' '),
);
const [, report] = await deno('lint', '--json');
const errors = JSON.parse(report.slice(report.indexOf('{'), report.lastIndexOf('}') + 1)).diagnostics
  .filter((d) => d.code !== 'no-undef' || !BROWSER.has(d.message.split(' ')[0]))
  .map((d) => `  ${d.filename.slice(d.filename.lastIndexOf(ROOT) + ROOT.length)}:${d.range.start.line} ${d.message}`);
step('ошибки в коде', !errors.length, errors.join('\n'));
step('оформление (поправить: deno task fmt)', ...await deno('fmt', '--check', '--quiet'));
try {
  const html = await bundle(),
    live = await Deno.readTextFile(new URL('../index.html', import.meta.url)).catch(() => '');
  step('сборка', true);
  step('index.html собран из этого кода', html === live, 'код новее, чем index.html: запусти deno task build');
} catch (e) {
  step('сборка', false, e.message);
}
Deno.exit(bad ? 1 : 0);
