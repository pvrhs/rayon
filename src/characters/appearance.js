// Внешность персонажа: восемнадцать чисел. По сети и в коде персонажа ходят только они, без личных данных.
export const HEADS = [
  ['маска', null],
  ['шапка', { hat: 'beanie', hc: '#1c1d20' }],
  ['кепка', { hat: 'cap', hc: '#1a1c22' }],
  ['ушанка', { hat: 'ushanka', hc: '#3b2d22' }],
  ['балаклава', { hat: 'balaclava', hc: '#17181a' }],
  ['капюшон', { hat: 'hood', hc: '#fff' }],
  ['ничего', { hat: 'none', hc: '#222222' }],
];
export const HOODS = [
  ['родное худи', null],
  ['чёрное', '#33343a'],
  ['серое', '#9b9c9e'],
  ['бордовое', '#7a2c2c'],
  ['синее', '#33507e'],
  ['белое', '#e9e7e0'],
  ['фиолетовое', '#5c4483'],
  ['хаки', '#5d6242'],
  ['песочное', '#b59f78'],
  ['зелёное', '#2f5a41'],
  ['оранжевое', '#b8622c'],
  ['красное', '#a5302c'],
  ['розовое', '#c98a9a'],
  ['голубое', '#7fa0bd'],
  ['шиммер парка 3 в 1', '#263144', 's1'],
  ['камуфляж тай-дай серо-фиолетовый', '#848588', 's2'],
  ['aw2000 нейлон, жёлтая подкладка', '#292b2d', 's3'],
  ['фиштейл парка чёрная', '#2a2a29', 's4'],
  ['камуфляж тай-дай зелёный', '#7c8561', 's5'],
  ['aw96 переливчатый оливковый', '#535e34', 's6'],
  ['красная стёганая', '#9c2f39', 's7'],
  ['парка crinkle reps', '#48474c', 's8'],
  ['lamy ss2012', '#829597', 's9'],
  ['пуховик crinkle reps', '#4f4d52', 's10'],
  ['шерстяная подкладка', '#b5b4a7', 's11'],
  ['шиммер тёмно-синий', '#283043', 's12'],
  ['шиммер y2k фиолетовый', '#333448', 's13'],
  ['diagonal-r', '#272727', 's14'],
  ['ventile фиштейл', '#1f2831', 's15'],
  ['шерсть с жилетом', '#abaa9b', 's16'],
  ['камуфляж перекраска 1/1', '#3a372e', 's17'],
  ['marina парка', '#25222f', 's18'],
  ['стёганый бомбер', '#363539', 's19'],
  ['ламинированный хлопок 2006', '#25292c', 's20'],
];
export const PANTS = [
  ['родные карго', null],
  ['чёрные', '#2c2d31'],
  ['серые', '#85878a'],
  ['джинсы', '#44597a'],
  ['песочные', '#a8926b'],
  ['белые', '#dedbd2'],
  ['хаки', '#5b5f43'],
  ['коричневые', '#5e4636'],
  ['бордовые', '#5f2a2c'],
  ['тёмно-синие', '#2b3a5c'],
  ['d&g карманами назад', '#1f273b', 'p1'],
  ['maharishi с вышивкой', '#2e314d', 'p2'],
  ['just cavalli цветы', '#a1945b', 'p3'],
  ['helmut lang 1997', '#9a9572', 'p4'],
  ['levi’s 551 рваные', '#7f92a0', 'p5'],
  ['карго ralph lauren тай-дай розовые', '#666760', 'p6'],
  ['ralph lauren ржавые', '#8a8653', 'p7'],
  ['ralph lauren хаки', '#6a764f', 'p8'],
  ['helmut lang деним', '#262e3e', 'p9'],
  ['world wide web osti', '#131621', 'p10'],
  ['polo перекраска', '#60523b', 'p11'],
  ['diesel перекраска', '#393625', 'p12'],
  ['polo тай-дай камуфляж', '#4a4826', 'p13'],
  ['c.p. company карго с линзами', '#393435', 'p14'],
  ['armani тай-дай карго', '#655a32', 'p15'],
  ['ralph lauren зелёные', '#68663b', 'p16'],
  ['d&g двойной пояс', '#332c25', 'p17'],
  ['armani двухцветные', '#9b936e', 'p18'],
  ['d&g серые варёные', '#767873', 'p19'],
  ['polo 1/1 охра с чёрным', '#5a4524', 'p20'],
];
export const FACE = [0, 4, 6, 8, 2, 9, 3, 7, 5, 1, 10];
export const SKIN = [['своя', null], ['светлая', '#dfbcaa'], ['обычная', '#cfa38c'], ['загорелая', '#b98a6c'], [
  'смуглая',
  '#93664a',
], ['тёмная', '#6b4630']];
export const HAIR = [
  ['свои', null],
  ['чёрные', '#1d1815'],
  ['тёмно-русые', '#4a3526'],
  ['русые', '#7d5d3d'],
  ['светлые', '#c19c62'],
  ['рыжие', '#9a4a22'],
  ['седые', '#aaa69f'],
  ['зелёные', '#3f7a45'],
  ['красные', '#8f2430'],
];
export const BEARD = ['как есть', 'бритый', 'щетина', 'борода', 'усы'];
export const CUT = ['как есть', 'под ноль', 'длинные'];
export const HATC = [
  ['свой', null],
  ['чёрный', '#17181a'],
  ['серый', '#7f8284'],
  ['белый', '#dedcd5'],
  ['красный', '#8f2a28'],
  ['синий', '#2c4672'],
  ['хаки', '#565b3e'],
  ['бордовый', '#5b2328'],
  ['жёлтый', '#c79a2e'],
];
export const SHOES = [
  ['чёрные берцы', '#1b1a18', 0],
  ['коричневые берцы', '#5a3a24', 0],
  ['песочные берцы', '#a58a5f', 0],
  ['белые кроссовки', '#e6e4dd', 1],
  ['чёрные кроссовки', '#26272b', 1],
  ['серые кроссовки', '#8b8e92', 1],
  ['красные кроссовки', '#94302c', 1],
  ['синие кроссовки', '#304f86', 1],
  ['air max 95 sneakerboot', '#17181a', 0, 1],
  ['берцы stone island', '#0f0f12', 0, 2],
  ['nike 1996 белые с синим', '#d9d6cf', 0, 3],
  ['высокие берцы stone island', '#0c0c0e', 0, 4],
  ['footscape woven голубые', '#5f97a3', 0, 5],
  ['acg lupinek оливковые', '#3f3d22', 0, 6],
  ['maharishi × birkenstock', '#2a2a20', 0, 7],
  ['filling pieces чёрные', '#1c1d1f', 0, 8],
  ['adidas handball 5-plug', '#d6d3c9', 0, 9],
  ['lambretta дезерты', '#c9c3b2', 0, 10],
  ['new balance 998', '#8a7a5c', 0, 11],
  ['prada linea rossa', '#24535c', 0, 12],
];
export const TEES = [
  ['нет', null],
  ['burzum filosofem', '#171f29', 't1'],
  ['darkthrone eternal hails', '#161824', 't2'],
  ['mayhem dead', '#16151a', 't3'],
  ['immortal blizzard beasts', '#1a1d29', 't4'],
  ['burzum det som engang var', '#0a0b0f', 't5'],
  ['dissection', '#0a0b0d', 't6'],
  ['emperor', '#0a0b0f', 't7'],
  ['emperor wrath of the tyrant', '#15151b', 't8'],
  ['emperor nightside eclipse', '#0a0d14', 't9'],
  ['immortal pure holocaust', '#0b0f17', 't10'],
  ['burzum hvis lyset tar oss', '#111116', 't11'],
  ['immortal pure holocaust 2013', '#11151b', 't12'],
  ['summoning', '#18181c', 't13'],
  ['goatblood', '#0c0f19', 't14'],
  ['kekht aräkh', '#0c0d10', 't15'],
  ['beherit', '#0f1013', 't16'],
  ['beherit лонгслив', '#11131a', 't17'],
  ['mayhem buried by time and dust', '#0d1014', 't18'],
  ['darkthrone a blaze in the northern sky', '#09090b', 't19'],
  ['immortal', '#0e1015', 't20'],
];
// с грейлда: шапки, шея, лицо, руки, сумки. Третье: ключ картинки
export const HATS = [
  ['нет', null],
  ['stone island ribbed синяя', '#1b1e35', 'h1'],
  ['stone island шерсть хаки', '#4a3f1f', 'h2'],
  ['stone island y2k тёмная', '#14202a', 'h3'],
  ['stone island reversible', '#191c24', 'h4'],
  ['stone island aw2000', '#141a2a', 'h5'],
  ['stone island кремовая', '#d2c5a0', 'h6'],
  ['stone island серо-зелёная', '#878975', 'h7'],
  ['nike vintage swoosh', '#6f82ad', 'h8'],
  ['nike × undercover gyakusou', '#0c0d0c', 'h9'],
  ['west coast choppers ftw-69', '#a01314', 'h11'],
  ['giorgio armani 30th', '#3a3a3a', 'h12'],
  ['type o negative', '#0d0d0d', 'h13'],
  ['кепка swarovski ржавая', '#6b3d24', 'h14'],
  ['кепка swarovski камуфляж', '#8b8347', 'h15'],
  ['burberrys чёрная', '#33353b', 'h16'],
  ['burberry синяя', '#2b327c', 'h17'],
  ['burberry красная', '#c42c20', 'h18'],
  ['stone island × supreme heat reactive', '#8f8a2c', 'h19'],
  ['norse projects 5 panel', '#20264a', 'h20'],
  ['кожаная панама', '#15191a', 'h21'],
  ['козырёк juicy couture', '#0e0e12', 'h22'],
  ['stone island трапер ripstop', '#3f4045', 'h23'],
  ['балаклава bundeswehr тай-дай', '#b0821d', 'h24'],
  ['наушники burberry', '#a99a72', 'h25'],
];
export const NECKS = [
  ['нет', null],
  ['шарф burberry nova check', '#9c8f7a', 'n1'],
  ['шарф louis vuitton', '#2b35b5', 'n2'],
  ['панк-воротник с цепями', '#8486a0', 'n3'],
  ['скелет vivienne westwood', '#c9cbce', 'n4'],
  ['кулак alchemy 90s', '#a5a49c', 'n5'],
  ['подвеска margiela × h&m', '#26262a', 'n6'],
  ['стальная цепь ручной работы', '#8d8f92', 'n7'],
];
export const FACES2 = [['нет', null], ['очки saint laurent золото', '#caa24c', 'f1'], [
  'маска c.p. company',
  '#17181a',
  'f2',
], ['маска сетка j-mesh', '#1a1b1d', 'f3']];
export const GLOVES = [
  ['нет', null],
  ['stone island tabi нейлон', '#2b2c30', 'g1'],
  ['stone island tabi 2006', '#151b2b', 'g2'],
  ['maharishi tabi шерсть', '#3a3218', 'g3'],
  ['наруч с шипами', '#2a2d33', 'g4'],
];
export const SACKS = [
  ['нет', null],
  ['рюкзак maharishi камуфляж', '#6c6a4a', 'b1'],
  ['рюкзак jean paul gaultier', '#8a4a30', 'b2'],
  ['stone island × ortlieb', '#141616', 'b3'],
  ['prada luna rossa', '#1a1f33', 'b4'],
  ['maharishi через плечо', '#443d36', 'b5'],
  ['шопер gucci перекраска', '#5d6131', 'b6'],
  ['шопер margiela × h&m тай-дай', '#c9c79a', 'b7'],
  ['d&g lily красная', '#a3201c', 'b8'],
];
export const TALL = 7;
export const WIDE = 7;
const SIZE = [
    HEADS.length,
    HOODS.length,
    PANTS.length,
    FACE.length,
    SKIN.length,
    HAIR.length,
    BEARD.length,
    CUT.length,
    TALL,
    WIDE,
    HATC.length,
    SHOES.length,
    TEES.length,
    HATS.length,
    NECKS.length,
    FACES2.length,
    GLOVES.length,
    SACKS.length,
  ],
  BASE = [0, 0, 0, 10, 0, 0, 0, 0, 3, 3, 0, 0, 0, 0, 0, 0, 0, 0];
// чужое или старое приводим к правильному виду
export function cleanLook(a) {
  if (!Array.isArray(a)) return [...BASE];
  const L = SIZE.map((n, i) => (Number.isInteger(a[i]) && a[i] >= 0 && a[i] < n ? a[i] : BASE[i]));
  if (a.length < 4) L[3] = (L[1] + L[2] * 2 + L[0]) % 4;
  return L;
}
export const randomLook = () => {
  const q = (n) => Math.floor(Math.random() * n), L = SIZE.map(q);
  L[4] = Math.random() < 0.6 ? 0 : L[4];
  L[5] = Math.random() < 0.4 ? 0 : L[5];
  L[8] = 1 + q(5);
  L[9] = 1 + q(5);
  if (Math.random() < 0.65) L[12] = 0;
  for (const [i, k] of [[13, 0.45], [14, 0.35], [15, 0.2], [16, 0.25], [17, 0.35]]) if (Math.random() > k) L[i] = 0;
  if (FACE[L[3]] % 2 && ![9].includes(FACE[L[3]])) L[6] = 0;
  return L;
};
export const cleanName = (
  v,
) => (typeof v === 'string' ? v.replace(/[^\p{L}\p{N} _.\-]/gu, '').trimStart().slice(0, 14) : '');
// код персонажа: перенести на другой телефон без учётки и пароля
const sum = (s) => ([...s].reduce((a, c) => (a * 31 + c.codePointAt(0)) % 1296, 7)).toString(36).padStart(2, '0');
export const toCode = (c) => {
  const L = cleanLook(c.look),
    n0 = Math.max(12, L.reduce((m, v, i) => (v && i > 11 ? i + 1 : m), 0)),
    s = L.slice(0, n0).map((v) => v.toString(36)).join(''),
    n = cleanName(c.name).trim();
  return `${s}${sum(s + n)}-${n}`;
};
export function fromCode(v) {
  const m = /^\s*([0-9a-z]{12,18})([0-9a-z]{2})-(.*?)\s*$/iu.exec(String(v).slice(0, 60));
  if (!m) return null;
  const s = m[1].toLowerCase(), n = cleanName(m[3]).trim();
  if (sum(s + n) !== m[2].toLowerCase()) return null;
  return { look: cleanLook([...s].map((c) => parseInt(c, 36))), name: n };
}
